import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { PaymentHistoryItem } from "@/modules/fee-management/types"

/**
 * The student's payment history shows the rows the API sends and nothing
 * else (PAY-12).
 *
 * The API leaves out of a payer's history a checkout that never opened: a
 * gateway payment Credo gave no checkout for, marked FAILED though nothing
 * was charged. The component must not bring such a payment back, either by
 * showing a FAILED row that still arrives with checkoutOpened false or by
 * merging in the checkout this browser initiated.
 *
 * The suite is node-only (no DOM), so the component is rendered through
 * react-dom/server with its data hooks replaced: the history query answers
 * with `api.rows`, and the payment modal's initiate mutation holds a checkout
 * that the API has not listed.
 */
const { api, localCheckout, historyCalls } = vi.hoisted(() => ({
  api: { rows: [] as unknown[] },
  localCheckout: {
    paymentId: 999,
    referenceNumber: "PAY-2026-000999",
    checkoutUrl: "https://pay.credodemo.com/checkout/local",
    status: "PENDING",
  },
  historyCalls: [] as number[],
}))

vi.mock("@/modules/fee-management/hooks/use-payment", () => ({
  useInvoicePaymentHistory: (invoiceId: number) => {
    historyCalls.push(invoiceId)
    return { data: { data: api.rows }, isLoading: false }
  },
  // The checkout the payment modal initiated, as the mutation holds it after
  // POST /fees/payments/initiate answered.
  useInitiatePayment: () => ({
    data: localCheckout,
    isSuccess: true,
    isPending: false,
  }),
  useVerifyPayment: () => ({ data: undefined, isSuccess: false }),
}))

import {
  PaymentHistory,
  payerHistoryRows,
} from "@/modules/fee-management/components/student/payment-history"

const INVOICE_ID = 3

function payment(over: Partial<PaymentHistoryItem> = {}): PaymentHistoryItem {
  return {
    id: 1,
    amount: "50000.00",
    method: "GATEWAY",
    referenceNumber: "PAY-2026-000001",
    status: "COMPLETED",
    checkoutOpened: true,
    paidAt: "2026-09-18T10:00:00.000000Z",
    ...over,
  }
}

/** A gateway payment Credo gave no checkout for (abandonCheckout). */
const neverOpened = payment({
  id: 5,
  referenceNumber: "PAY-2026-000105",
  status: "FAILED",
  checkoutOpened: false,
})

/**
 * What GET /fees/payments/invoice/{id} sends a student, newest first: a
 * never-opened checkout is already left out, and every other row is kept.
 */
const payerRows: PaymentHistoryItem[] = [
  payment({
    id: 14,
    referenceNumber: "PAY-2026-000114",
    status: "PENDING",
    checkoutOpened: false,
  }),
  payment({ id: 13, referenceNumber: "PAY-2026-000113", status: "FAILED" }),
  payment({
    id: 12,
    referenceNumber: "PAY-2026-000112",
    method: "BANK_TRANSFER",
    status: "PENDING",
  }),
  payment({ id: 11, referenceNumber: "PAY-2026-000111", status: "COMPLETED" }),
  payment({ id: 10, referenceNumber: "PAY-2026-000110", status: "REFUNDED" }),
]

function render(rows: PaymentHistoryItem[]): string {
  api.rows = rows
  return renderToStaticMarkup(
    createElement(PaymentHistory, {
      invoiceId: INVOICE_ID,
      invoiceNumber: "INV-2026-000003",
      feeTypeName: "Tuition",
    })
  )
}

/** The reference of every rendered row, in document order. */
function renderedReferences(html: string): string[] {
  return [...html.matchAll(/<p class="font-mono[^"]*">([^<]*)<\/p>/g)].map(
    (m) => m[1] as string
  )
}

/** The status pill of every rendered row, in document order. */
function renderedStatuses(html: string): string[] {
  return [
    ...html.matchAll(/<span class="inline-flex[^"]*">([^<]*)<\/span>/g),
  ].map((m) => m[1] as string)
}

beforeEach(() => {
  api.rows = []
  historyCalls.length = 0
})

describe("PaymentHistory renders the API's rows", () => {
  it("renders exactly the rows the API sends a payer, in the API's order", () => {
    const html = render(payerRows)

    expect(historyCalls).toEqual([INVOICE_ID])
    expect(renderedReferences(html)).toEqual(
      payerRows.map((p) => p.referenceNumber)
    )
    expect(renderedStatuses(html)).toEqual([
      "Pending",
      "Failed",
      "Pending",
      "Completed",
      "Refunded",
    ])
  })

  it("adds no row for the checkout the payment modal initiated", () => {
    const html = render(payerRows)

    expect(renderedReferences(html)).toEqual(
      payerRows.map((p) => p.referenceNumber)
    )
    expect(html).not.toContain(localCheckout.referenceNumber)
  })

  it("shows no payments while the API lists none, whatever this browser initiated", () => {
    const html = render([])

    expect(renderedReferences(html)).toEqual([])
    expect(html).toContain("No payments recorded yet.")
    expect(html).not.toContain(localCheckout.referenceNumber)
  })

  it("takes its rows from the history query and from nothing held locally", () => {
    const code = readFileSync(
      path.resolve(
        process.cwd(),
        "src/modules/fee-management/components/student/payment-history.tsx"
      ),
      "utf8"
    )
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

    expect(code).toContain(
      'import { useInvoicePaymentHistory } from "../../hooks/use-payment"'
    )
    for (const local of [
      "useInitiatePayment",
      "fee-management-ui.store",
      "useQueryClient",
      "getQueryData",
      "localStorage",
      "sessionStorage",
    ]) {
      expect(code).not.toContain(local)
    }
  })
})

describe("PaymentHistory never shows a checkout that never opened", () => {
  it("leaves out a FAILED row that arrives with checkoutOpened false", () => {
    const html = render([
      ...payerRows.slice(0, 2),
      neverOpened,
      ...payerRows.slice(2),
    ])

    expect(html).not.toContain(neverOpened.referenceNumber)
    expect(renderedReferences(html)).toEqual(
      payerRows.map((p) => p.referenceNumber)
    )
  })

  it("shows the empty history, not a Failed row, when that is the only row", () => {
    const html = render([neverOpened])

    expect(html).not.toContain(neverOpened.referenceNumber)
    expect(html).not.toContain(">Failed<")
    expect(html).toContain("No payments recorded yet.")
  })

  it("keeps a PENDING row with checkoutOpened false: it may still open, or be paid", () => {
    const pending = payment({
      id: 20,
      referenceNumber: "PAY-2026-000120",
      status: "PENDING",
      checkoutOpened: false,
    })
    const html = render([pending])

    expect(renderedReferences(html)).toEqual([pending.referenceNumber])
    expect(renderedStatuses(html)).toEqual(["Pending"])
  })

  it("keeps a FAILED row whose checkout opened", () => {
    const declined = payment({
      id: 21,
      referenceNumber: "PAY-2026-000121",
      status: "FAILED",
      checkoutOpened: true,
    })
    const html = render([declined])

    expect(renderedReferences(html)).toEqual([declined.referenceNumber])
    expect(renderedStatuses(html)).toEqual(["Failed"])
  })

  it("keeps a FAILED row from an API that sends no checkoutOpened", () => {
    const { checkoutOpened: _omitted, ...older } = payment({
      id: 22,
      referenceNumber: "PAY-2026-000122",
      status: "FAILED",
    })
    const html = render([older])

    expect(renderedReferences(html)).toEqual([older.referenceNumber])
    expect(renderedStatuses(html)).toEqual(["Failed"])
  })
})

describe("payerHistoryRows", () => {
  it("returns the API's own row objects, in order, without touching the input", () => {
    const rows = [payerRows[0]!, neverOpened, payerRows[1]!]
    const before = [...rows]

    const shown = payerHistoryRows(rows)

    expect(shown).toHaveLength(2)
    expect(shown[0]).toBe(payerRows[0])
    expect(shown[1]).toBe(payerRows[1])
    expect(rows).toEqual(before)
  })

  it("keeps every row the API sends a payer", () => {
    expect(payerHistoryRows(payerRows)).toEqual(payerRows)
  })

  it("never returns a row that is not in the API's answer", () => {
    const answer = [neverOpened, ...payerRows]
    const shown = payerHistoryRows(answer)

    for (const row of shown) expect(answer).toContain(row)
  })
})

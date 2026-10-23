// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { PayPanel } from "@/modules/registration-form/public/PayPanel"
import type { SubmissionReceipt } from "@/modules/registration-form/public/after-submit"

/**
 * THE PAYMENT CARDS AND THE PAY MODAL, MOUNTED — S9B.10.
 *
 * The strings and which invoice a press pays are asserted without a DOM in
 * `pay-modal.test.ts`. What only a mount shows is what the button DOES: that
 * the modal opens on the card that was pressed, that the request carries the
 * capability and that invoice's number, that a checkout sends the payer to
 * the gateway, and that an offline method does not.
 */
;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

const BASE = "https://kasu.qhub.test/api/v1"

const receipt = (over: Partial<SubmissionReceipt> = {}): SubmissionReceipt => ({
  reference: "REG-KASU-00001",
  matric: "KASU/2026/10234",
  version: 1,
  submittedAt: "2026-10-22T13:30:00.000000Z",
  fees: [
    {
      invoiceNumber: "INV-0001",
      name: "Registration fee",
      amount: "7500.00",
      dueDate: "2026-11-15",
      stage: "form",
      destination: "SCHOOL",
      status: "UNPAID",
    },
  ],
  payees: [
    {
      destination: "SCHOOL",
      position: 1,
      of: 1,
      invoiceNumbers: ["INV-0001"],
      total: "7500.00",
      totalMinor: 750000,
      settled: false,
    },
  ],
  payToken: "a-capability-the-submit-response-handed-back",
  feesRaised: true,
  codeApplied: false,
  codeVerdict: "",
  status: "AWAITING_PAYMENT",
  completedAt: null,
  ignoredFields: [],
  ...over,
})

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let went: string[]

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)

  went = []

  // `window.location.assign` is where a gateway checkout sends the payer.
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { assign: (url: string) => went.push(url) },
  })
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const mount = async (
  fetcher: typeof fetch,
  over: Partial<SubmissionReceipt> = {}
) => {
  vi.stubGlobal("fetch", fetcher)

  await act(async () => {
    root.render(
      <PayPanel
        slug="kasu"
        baseUrl={BASE}
        receipt={receipt(over)}
        short="KASU"
        brand="#7A1F2B"
      />
    )
  })
}

const button = (label: string) =>
  Array.from(host.querySelectorAll("button")).find(
    (each) => each.textContent?.trim() === label
  ) as HTMLButtonElement | undefined

const started = (checkoutUrl: string | null) =>
  vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({
      data: {
        paymentId: 41,
        referenceNumber: "PAY-2026-000041",
        checkoutUrl,
        status: "PENDING",
        amount: "7500.00",
        currency: "NGN",
      },
    }),
  }) as unknown as typeof fetch

describe("the cards", () => {
  it("draws the payee, the invoice and the figure", async () => {
    await mount(started(null))

    expect(host.textContent).toContain("Paid to KASU directly")
    expect(host.textContent).toContain("Registration fee")
    expect(host.textContent).toContain("INV-0001")
    expect(host.textContent).toContain("Total ₦7,500")
    expect(host.textContent).toContain("UNPAID")
    expect(button("Pay ₦7,500")).toBeTruthy()
  })

  it("offers nothing to press on a settled card", async () => {
    await mount(started(null), {
      fees: [
        {
          invoiceNumber: "INV-0001",
          name: "Registration fee",
          amount: "7500.00",
          dueDate: null,
          stage: "form",
          destination: "SCHOOL",
          status: "PAID",
        },
      ],
      payees: [
        {
          destination: "SCHOOL",
          position: 1,
          of: 1,
          invoiceNumbers: ["INV-0001"],
          total: "7500.00",
          totalMinor: 750000,
          settled: true,
        },
      ],
    })

    expect(host.textContent).toContain("PAID")
    expect(button("Pay ₦7,500")).toBeUndefined()
  })

  it("draws nothing at all when nothing was billed", async () => {
    await mount(started(null), { payees: [], fees: [] })

    expect(host.textContent).toBe("")
  })
})

describe("paying", () => {
  it("sends the capability and that invoice's number", async () => {
    const fetcher = started("https://gateway.test/checkout/abc")

    await mount(fetcher)
    await act(async () => button("Pay ₦7,500")?.click())
    await act(async () => button("Pay ₦7,500 by card")?.click())

    const calls = (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls

    expect(calls).toHaveLength(1)
    expect(calls[0][0]).toBe(`${BASE}/registration-form/kasu/pay`)

    const sent = JSON.parse(String(calls[0][1].body))

    expect(sent).toEqual({
      reference: "REG-KASU-00001",
      token: "a-capability-the-submit-response-handed-back",
      invoiceNumber: "INV-0001",
      method: "GATEWAY",
    })
  })

  it("sends the payer to the checkout the gateway opened", async () => {
    await mount(started("https://gateway.test/checkout/abc"))

    await act(async () => button("Pay ₦7,500")?.click())
    await act(async () => button("Pay ₦7,500 by card")?.click())

    expect(went).toEqual(["https://gateway.test/checkout/abc"])
  })

  it("waits, rather than navigating, for a method that opens no checkout", async () => {
    await mount(started(null))

    await act(async () => button("Pay ₦7,500")?.click())
    await act(async () => button("Bank transfer")?.click())
    await act(async () => button("Pay ₦7,500 by bank transfer")?.click())

    // THE OFFLINE METHODS HAVE NOWHERE TO SEND ANYBODY. A caller that
    // navigated to a null checkout would reload the page the student is on.
    expect(went).toEqual([])
    expect(host.textContent).toContain("Waiting for your bank…")
  })

  it("says nothing was taken when it does not start", async () => {
    await mount(
      vi.fn().mockResolvedValue({
        ok: false,
        status: 422,
        json: async () => ({ error: { code: "PAY_NOT_ALLOWED" } }),
      }) as unknown as typeof fetch
    )

    await act(async () => button("Pay ₦7,500")?.click())
    await act(async () => button("Pay ₦7,500 by card")?.click())

    expect(host.textContent).toContain("Nothing has been taken")
    expect(went).toEqual([])
  })

  it("names and pays the invoice still owed, not the group's gross total", async () => {
    /*
     * THE CASE THE CANVAS CANNOT REACH. Its `pay()` marks every invoice of a
     * payee bucket PAID in one go, so a group there is wholly paid or wholly
     * unpaid. Production settles one invoice per payment, and
     * `FeePayeeGrouping` serves the group's GROSS total with no outstanding
     * figure — so a card with ₦7,500 paid of ₦10,000 would otherwise offer
     * "Pay ₦10,000" and charge ₦2,500.
     *
     * The two invoices differ in the one dimension the code reads — status —
     * and their amounts differ too, so naming either the gross or the wrong
     * invoice fails this.
     */
    const fetcher = started(null)

    await mount(fetcher, {
      fees: [
        {
          invoiceNumber: "INV-0001",
          name: "Registration fee",
          amount: "7500.00",
          dueDate: null,
          stage: "form",
          destination: "SCHOOL",
          status: "PAID",
        },
        {
          invoiceNumber: "INV-0002",
          name: "Faculty levy",
          amount: "2500.00",
          dueDate: null,
          stage: "form",
          destination: "SCHOOL",
          status: "UNPAID",
        },
      ],
      payees: [
        {
          destination: "SCHOOL",
          position: 1,
          of: 1,
          invoiceNumbers: ["INV-0001", "INV-0002"],
          // The GROSS, which is what the server sends.
          total: "10000.00",
          totalMinor: 1000000,
          settled: false,
        },
      ],
    })

    // The card's own heading is the server's gross, as drawn.
    expect(host.textContent).toContain("Total ₦10,000")

    await act(async () => button("Pay ₦10,000")?.click())

    const modal = host.querySelector('[role="dialog"]')

    // THE MODAL NAMES WHAT THE PRESS CHARGES.
    expect(modal?.textContent).toContain("Pay ₦2,500")
    expect(modal?.textContent).not.toContain("Pay ₦10,000")

    await act(async () => button("Pay ₦2,500 by card")?.click())

    const sent = JSON.parse(
      String(
        (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body
      )
    )

    expect(sent.invoiceNumber).toBe("INV-0002")
  })

  it("opens on the card that was pressed, and closes again", async () => {
    await mount(started(null), {
      fees: [
        {
          invoiceNumber: "INV-0001",
          name: "Access fee",
          amount: "1000.00",
          dueDate: null,
          stage: "form",
          destination: "QVERSE",
          status: "UNPAID",
        },
        {
          invoiceNumber: "INV-0002",
          name: "Registration fee",
          amount: "7500.00",
          dueDate: null,
          stage: "form",
          destination: "SCHOOL",
          status: "UNPAID",
        },
      ],
      payees: [
        {
          destination: "QVERSE",
          position: 1,
          of: 2,
          invoiceNumbers: ["INV-0001"],
          total: "1000.00",
          totalMinor: 100000,
          settled: false,
        },
        {
          destination: "SCHOOL",
          position: 2,
          of: 2,
          invoiceNumbers: ["INV-0002"],
          total: "7500.00",
          totalMinor: 750000,
          settled: false,
        },
      ],
    })

    // THE SECOND CARD, so this cannot pass by always opening the first.
    await act(async () => button("Pay ₦7,500")?.click())

    const modal = host.querySelector('[role="dialog"]')

    expect(modal?.textContent).toContain("Pay ₦7,500")
    expect(modal?.textContent).toContain("To KASU directly")
    expect(modal?.textContent).not.toContain("To Qverse Technologies")

    await act(async () => button("✕")?.click())

    expect(host.querySelector('[role="dialog"]')).toBeNull()
  })
})

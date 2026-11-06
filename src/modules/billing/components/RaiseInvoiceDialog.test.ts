import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  CANCEL,
  DEFAULT_CURRENCY,
  DESCRIPTION_PLACEHOLDER,
  DOWS,
  DUE_DATE_NOTE,
  EMPTY_DRAFT,
  ISSUE_INVOICE,
  type InvoiceDraft,
  PICK_DUE_DATE,
  PICK_INSTITUTION,
  RAISE_INVOICE,
  RAISE_INVOICE_BLURB,
  amountInput,
  currencyOf,
  draftAmountMinor,
  dueCalendar,
  dueLabel,
  institutionSub,
  manualInvoicePayload,
  monthSerial,
  pickDueDay,
  raiseNote,
  raiseReady,
  raiseTargets,
} from "@/modules/billing/components/RaiseInvoiceDialog"
import type { Subscription } from "@/modules/billing/types"

/**
 * The Raise invoice modal says what the draft says (MI:1348-1351,
 * MI:4112-4170, MI:7584-7614; README:203-204), and the two things it gets
 * wrong are both money.
 *
 * An amount typed in whole units has to cross the wire in minor ones — the
 * API takes `amountMinor` and would read a bare 1250 as ₦12.50 — and a due
 * date before today is refused by `after_or_equal:today`, so the picker has to
 * refuse it first rather than let somebody choose one and be told after.
 */

function draft(over: Partial<InvoiceDraft> = {}): InvoiceDraft {
  return {
    tenantId: 7,
    description: "Sep 2026 · proctoring add-on",
    amount: "1,250",
    dueOn: "2026-09-30",
    ...over,
  }
}

function subscription(over: Partial<Subscription> = {}): Subscription {
  return {
    id: 1,
    tenantId: 7,
    institution: "University of Lagos",
    planId: 1,
    plan: "Scale",
    currency: "NGN",
    interval: "MONTHLY",
    status: "ACTIVE",
    inTrial: false,
    portalReadOnly: false,
    startedOn: "2026-01-01",
    trialEndsOn: null,
    cancelledOn: null,
    invoicedThrough: null,
    overdueDays: null,
    perStudentMinor: 100,
    rateSource: "PLAN",
    billedOnDemand: false,
    mrrMinor: 1000,
    contractValueMinor: 1000,
    nextRenewalOn: "2027-02-01",
    ...over,
  }
}

describe("the amount on the wire", () => {
  it("sends minor units, never the whole units that were typed", () => {
    // ₦1,250.00 is 125000 kobo. Sent as 1250 the institution is invoiced
    // ₦12.50 — a hundredth of what the operator agreed — and nothing on the
    // ledger afterwards says the figure was ever anything else.
    const payload = manualInvoicePayload(draft(), "NGN")

    expect(payload).not.toBeNull()
    expect(payload?.amountMinor).toBe(125_000)
    expect(payload?.amountMinor).not.toBe(1250)
  })

  it("asks the currency for its exponent rather than multiplying by 100", () => {
    // A zero-decimal currency has no minor unit to scale into. ¥1,250 is
    // 1250, and 125000 would be a hundred times the charge.
    expect(draftAmountMinor("1,250", "JPY")).toBe(1250)
    expect(draftAmountMinor("1,250", "NGN")).toBe(125_000)
    expect(draftAmountMinor("1,250", "USD")).toBe(125_000)
  })

  it("carries the currency the operator was shown", () => {
    // The server's own default is the tenant's latest subscription plan's
    // currency. Sending the code the dialog printed makes the figure on the
    // screen and the figure on the invoice one fact rather than two reads.
    expect(manualInvoicePayload(draft(), "USD")?.currency).toBe("USD")
  })

  it("puts the trimmed description and the picked day in the body", () => {
    const payload = manualInvoicePayload(
      draft({ description: "  proctoring add-on  " }),
      "NGN"
    )

    expect(payload?.description).toBe("proctoring add-on")
    expect(payload?.tenantId).toBe(7)
    expect(payload?.dueOn).toBe("2026-09-30")
  })

  it("keeps letters and signs out of a money field", () => {
    expect(amountInput("1,250")).toBe("1,250")
    expect(amountInput("-1a2b5,0 USD")).toBe("125,0")
    expect(draftAmountMinor("", "NGN")).toBe(0)
    expect(draftAmountMinor("abc", "NGN")).toBe(0)
  })

  it("issues nothing from a draft that is not ready", () => {
    expect(manualInvoicePayload(EMPTY_DRAFT, "NGN")).toBeNull()
    expect(manualInvoicePayload(draft({ tenantId: null }), "NGN")).toBeNull()
    expect(manualInvoicePayload(draft({ amount: "0" }), "NGN")).toBeNull()
    expect(manualInvoicePayload(draft({ dueOn: "" }), "NGN")).toBeNull()
    expect(manualInvoicePayload(draft({ description: "ab" }), "NGN")).toBeNull()
  })

  it("issues nothing until the currency has been read", () => {
    // The amount is read beside a currency code. Committing before that code
    // is known bills an amount against a currency nobody was shown.
    expect(raiseReady(draft(), null)).toBe(false)
    expect(manualInvoicePayload(draft(), null)).toBeNull()
    expect(raiseReady(draft(), "NGN")).toBe(true)
  })
})

describe("the currency the invoice is raised in", () => {
  it("reads the tenant's latest subscription, as the server does", () => {
    // BillingService::currencyFor() takes latest('id'). The highest id wins
    // here for the same reason it wins there.
    expect(
      currencyOf([
        subscription({ id: 4, currency: "NGN" }),
        subscription({ id: 9, currency: "ZAR" }),
        subscription({ id: 2, currency: "USD" }),
      ])
    ).toBe("ZAR")
  })

  it("falls back to the same default the server falls back to", () => {
    expect(currencyOf([])).toBe("NGN")
    expect(DEFAULT_CURRENCY).toBe("NGN")
    expect(currencyOf([subscription({ currency: null })])).toBe("NGN")
  })
})

describe("the due-date picker", () => {
  const today = "2026-09-19"
  const september = monthSerial(today)

  function cell(day: string) {
    const found = dueCalendar(september, "", today).cells.find(
      (c) => c.day === day
    )

    expect(found).toBeDefined()

    return found as NonNullable<typeof found>
  }

  it("disables every day before today", () => {
    // POST /platform/billing/invoices/manual validates
    // `dueOn: after_or_equal:today`. A past day offered here is a refusal
    // waiting to happen, after the operator has filled the rest of the form.
    expect(cell("2026-09-18").past).toBe(true)
    expect(cell("2026-09-01").past).toBe(true)
    expect(cell("2026-08-31").past).toBe(true)
  })

  it("leaves today and everything after it pickable", () => {
    // after_or_equal:today — an invoice due today is an ordinary thing.
    expect(cell(today).past).toBe(false)
    expect(cell("2026-09-20").past).toBe(false)
    expect(cell("2026-10-01").past).toBe(false)
  })

  it("does not pick a disabled day when one is clicked", () => {
    expect(pickDueDay(cell("2026-09-18"), "")).toBe("")
    expect(pickDueDay(cell("2026-09-18"), "2026-09-30")).toBe("2026-09-30")
    expect(pickDueDay(cell(today), "")).toBe(today)
    expect(pickDueDay(cell("2026-09-25"), "2026-09-30")).toBe("2026-09-25")
  })

  it("never offers a past day on a month behind today either", () => {
    const august = dueCalendar(september - 1, "", today)

    expect(august.label).toBe("Aug 2026")
    expect(august.cells.every((c) => c.past)).toBe(true)
  })

  it("starts its weeks on Monday, six rows deep", () => {
    const month = dueCalendar(september, "", today)

    expect(month.dows).toEqual(["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"])
    expect(DOWS[0]).toBe("Mo")
    expect(month.cells).toHaveLength(42)
    // 1 Sep 2026 is a Tuesday, so the grid opens on Monday 31 August.
    expect(month.cells[0].day).toBe("2026-08-31")
    expect(month.cells[0].inMonth).toBe(false)
    expect(month.cells[1].day).toBe("2026-09-01")
    expect(month.cells[1].inMonth).toBe(true)
  })

  it("marks the picked day and only the picked day", () => {
    const month = dueCalendar(september, "2026-09-30", today)

    expect(month.cells.filter((c) => c.picked).map((c) => c.day)).toEqual([
      "2026-09-30",
    ])
  })

  it("labels the month and steps a month at a time", () => {
    expect(dueCalendar(september, "", today).label).toBe("Sep 2026")
    expect(dueCalendar(september + 1, "", today).label).toBe("Oct 2026")
    expect(dueCalendar(september + 4, "", today).label).toBe("Jan 2027")
  })

  it("prints the picked day first, the way every console date reads", () => {
    expect(dueLabel("2026-09-30")).toBe("Due 30 Sep 2026")
    expect(dueLabel("")).toBe(PICK_DUE_DATE)
    expect(dueLabel("not-a-day")).toBe(PICK_DUE_DATE)
  })
})

describe("what the modal says", () => {
  it("carries the draft's copy word for word", () => {
    expect(RAISE_INVOICE).toBe("Raise invoice")
    expect(RAISE_INVOICE_BLURB).toBe(
      "For one-off charges outside the monthly auto-run — add-ons, overages, professional services."
    )
    expect(DESCRIPTION_PLACEHOLDER).toBe(
      "e.g. Sep 2026 · proctoring add-on, 4,000 exam sessions"
    )
    expect(DUE_DATE_NOTE).toBe(
      "Unpaid invoices past their due date turn OVERDUE automatically and appear in the sidebar badge."
    )
    expect(PICK_DUE_DATE).toBe("Pick a due date")
    expect(PICK_INSTITUTION).toBe("Pick the institution to invoice")
    expect(CANCEL).toBe("Cancel")
    expect(ISSUE_INVOICE).toBe("Issue invoice")
  })

  it("names the institution it will issue against", () => {
    expect(raiseNote("University of Lagos")).toBe(
      "Issues against University of Lagos"
    )
    expect(raiseNote(null)).toBe(PICK_INSTITUTION)
  })

  it("promises no email and no PDF, because neither is sent", () => {
    // The draft's note ends "· the bursary and admin contacts are emailed the
    // invoice PDF". raiseManualInvoice() writes the invoice, its line and an
    // audit entry and sends nothing; there is no invoice-PDF route or renderer
    // in the API at all. Printed, it would tell an operator the institution
    // has already been told, and they would stop chasing it.
    expect(raiseNote("University of Lagos")).not.toContain("emailed")
    expect(raiseNote("University of Lagos")).not.toContain("PDF")
  })

  it("leaves the unrecorded country as the em dash the estate uses", () => {
    // No region or country is recorded against a tenant anywhere in the
    // platform, which is why the estate table's own REGION column reads "—".
    expect(institutionSub(12_480)).toBe("— · 12,480 learners")
    expect(institutionSub(0)).toBe("— · 0 learners")
  })

  it("offers the estate's institutions by name", () => {
    expect(
      raiseTargets([
        { id: 3, name: "University of Cape Town", students: 24_100 },
        { id: 1, name: "University of Lagos", students: 12_480 },
        { id: 9, name: "Ahmadu Bello University", students: 40_000 },
      ]).map((t) => [t.tenantId, t.name, t.students])
    ).toEqual([
      [9, "Ahmadu Bello University", 40_000],
      [3, "University of Cape Town", 24_100],
      [1, "University of Lagos", 12_480],
    ])
  })
})

describe("the dialog's wiring", () => {
  const dir = path.join(process.cwd(), "src/modules/billing/components")
  const dialog = readFileSync(
    path.join(dir, "RaiseInvoiceDialog.tsx"),
    "utf8"
  ).replace(/\/\*[\s\S]*?\*\//g, "")
  const ledger = readFileSync(
    path.join(dir, "BillingLedger.tsx"),
    "utf8"
  ).replace(/\/\*[\s\S]*?\*\//g, "")

  it("posts the built payload rather than the raw draft", () => {
    expect(dialog).toContain(
      "const payload = manualInvoicePayload(draft, currency)"
    )
    expect(dialog).toContain("raise.mutate(payload)")
    expect(dialog).not.toMatch(/mutate\(\s*draft\s*\)/)
  })

  it("prints no currency symbol the estate does not bill in", () => {
    // Revenue here is reported per currency — NGN, USD, ZAR — and there is no
    // FX. A "$" glyph over a naira invoice is a wrong number.
    expect(dialog).not.toContain('">$"')
    expect(dialog).not.toContain(">$<")
  })

  it("opens from a Raise invoice button only a manager is offered", () => {
    expect(ledger).toContain("canManage && (")
    expect(ledger).toContain("onClick={() => setRaising(true)}")
    expect(ledger).toContain("{RAISE_INVOICE}")
    expect(ledger).toContain("<RaiseInvoiceDialog")
  })

  it("drops the ledger's filters when a row has just been raised", () => {
    // The new invoice is the newest row the endpoint holds. A filter left on
    // would leave the operator reading "No invoices match these filters."
    // under a charge they just agreed.
    expect(ledger).toMatch(
      /onRaised=\{\(\) => \{\s*setRaising\(false\)\s*reset\(\)/
    )
  })
})

import { describe, expect, it } from "vitest"

import {
  SUBMISSION_COLUMNS,
  SUBMISSION_EMPTY,
  SUBMISSION_EXPORT,
  SUBMISSION_FILTERS,
  SUBMISSION_INVOICES_HEADING,
  SUBMISSION_SEARCH_PLACEHOLDER,
  nairaFromMinor,
  submissionChips,
  submissionDetailLine,
  submissionInvoiceView,
  submissionKpis,
  submissionRowView,
  submissionStatusChip,
  submissionsExportedToast,
  submissionsFilename,
} from "@/modules/registration-form/components/submissions"
import type {
  SubmissionDetail,
  SubmissionInvoice,
  SubmissionRow,
  SubmissionsSummary,
} from "@/modules/registration-form/components/submissions"

const row = (over: Partial<SubmissionRow> = {}): SubmissionRow => ({
  id: 7,
  reference: "REG-2026-0007",
  name: "Abubakar Amina",
  matric: "KASU/2026/00123",
  programme: "Science · 100 Level · DEGREE",
  submittedAt: "2026-10-22T09:05:00.000000Z",
  status: "AWAITING_PAYMENT",
  feesPaidMinor: 0,
  feesSettledMinor: 0,
  feesTotalMinor: 750000,
  ...over,
})

const summary = (
  over: Partial<SubmissionsSummary> = {}
): SubmissionsSummary => ({
  submitted: 12,
  complete: 5,
  awaiting: 7,
  outstandingMinor: 5250000,
  collectedMinor: 3750000,
  ...over,
})

const invoice = (over: Partial<SubmissionInvoice> = {}): SubmissionInvoice => ({
  invoiceNumber: "INV-0001",
  name: "Registration",
  amountMinor: 750000,
  destination: "SCHOOL",
  status: "UNPAID",
  ...over,
})

const detail = (over: Partial<SubmissionDetail> = {}): SubmissionDetail => ({
  id: 7,
  reference: "REG-2026-0007",
  name: "Abubakar Amina",
  matric: "KASU/2026/00123",
  submittedAt: "2026-10-22T09:05:00.000000Z",
  status: "COMPLETE",
  formVersion: 3,
  contractVersion: 2,
  invoices: [],
  groups: [],
  ...over,
})

describe("money, in the units this read serves", () => {
  it("divides by a hundred, because the figures are kobo", () => {
    expect(nairaFromMinor(750000)).toBe("₦7,500")
  })

  it("is not the public module's formatter", () => {
    // THE WHOLE POINT OF THE SEPARATE FUNCTION. `naira(750000)` — the public
    // reads' formatter, which takes major units — would draw ₦750,000 for the
    // same payload: a hundredfold error that looks like money either way.
    expect(nairaFromMinor(750000)).not.toBe("₦750,000")
  })

  it("draws nothing for a figure that is not one", () => {
    expect(nairaFromMinor(Number.NaN)).toBe("")
  })
})

describe("the four figures above the list", () => {
  it("is the canvas's own four, in its order", () => {
    expect(submissionKpis(summary(), "2026/2027").map((k) => k.label)).toEqual([
      "Submitted",
      "Complete",
      "Awaiting payment",
      "Collected on submit",
    ])
  })

  it("counts the intake and prices what is owed", () => {
    const kpis = submissionKpis(summary(), "2026/2027")

    expect(kpis[0]).toEqual({
      label: "Submitted",
      value: "12",
      sub: "2026/2027",
    })
    expect(kpis[2].value).toBe("7")
    expect(kpis[2].sub).toBe("₦52,500 outstanding")
    expect(kpis[3].value).toBe("₦37,500")
  })

  it("draws no session line when the draft has no session", () => {
    expect(submissionKpis(summary(), "  ")[0].sub).toBe("")
  })

  it("prices the outstanding figure the server sent, not total minus paid", () => {
    /*
     * A WAIVED FEE IS OWED BY NOBODY. This summary has ₦52,500 outstanding
     * against ₦37,500 collected — the two do not add up to any total in the
     * fixture, which is the point: the client must not try to derive either
     * from the other, because the server's `outstandingMinor` is
     * total-minus-SETTLED and settled includes waived and cancelled.
     */
    const kpis = submissionKpis(
      summary({ outstandingMinor: 0, collectedMinor: 3750000 }),
      "2026/2027"
    )

    expect(kpis[2].sub).toBe("₦0 outstanding")
    expect(kpis[3].value).toBe("₦37,500")
  })
})

describe("the chips", () => {
  it("counts each filter and marks the active one", () => {
    const chips = submissionChips("wait", { all: 12, wait: 7, done: 5 })

    expect(chips.map((c) => c.label)).toEqual([
      "All · 12",
      "Awaiting payment · 7",
      "Complete · 5",
    ])
    expect(chips.map((c) => c.active)).toEqual([false, true, false])
  })

  it("colours the active chip as `ch()` does", () => {
    const [all, wait] = submissionChips("wait", { all: 1, wait: 1, done: 0 })

    // The ACTIVE chip keeps ordinary text on an accent-soft ground. Accent
    // text on it is a different chip from the one drawn.
    expect(wait.color).toBe("var(--txt)")
    expect(wait.background).toBe("var(--accent-soft)")
    expect(wait.border).toBe("var(--accent-brd)")
    expect(wait.fontWeight).toBe(600)

    expect(all.color).toBe("var(--txt2)")
    expect(all.background).toBe("var(--panel)")
    expect(all.border).toBe("var(--line-strong)")
    expect(all.fontWeight).toBe(500)
  })

  it("offers exactly the three the API validates", () => {
    expect(SUBMISSION_FILTERS.map((f) => f.key)).toEqual([
      "all",
      "wait",
      "done",
    ])
  })
})

describe("one row", () => {
  it("draws paid over total", () => {
    expect(submissionRowView(row({ feesPaidMinor: 250000 })).fees).toBe(
      "₦2,500 / ₦7,500"
    )
  })

  it("says None when nothing was billed", () => {
    // A school on a contract with no registration fee raises nothing at all,
    // and "₦0 / ₦0" would read as a fee that went unpaid.
    expect(submissionRowView(row({ feesTotalMinor: 0 })).fees).toBe("None")
  })

  it("stamps the submission in the reader's own zone", () => {
    expect(submissionRowView(row()).when).not.toBe("")
    expect(submissionRowView(row({ submittedAt: null })).when).toBe("")
  })

  it("carries the id the detail is opened by", () => {
    expect(submissionRowView(row({ id: 41 })).id).toBe(41)
  })
})

describe("the status pill", () => {
  it("draws COMPLETE for the one positive state", () => {
    expect(submissionStatusChip("COMPLETE")).toEqual({
      text: "COMPLETE",
      color: "var(--accent)",
      background: "var(--accent-soft)",
    })
  })

  it("spells the other state without its underscore", () => {
    const chip = submissionStatusChip("AWAITING_PAYMENT")

    expect(chip.text).toBe("AWAITING PAYMENT")
    expect(chip.text).not.toContain("_")
    expect(chip.color).toBe("var(--warn)")
  })
})

describe("the detail's own line", () => {
  it("names the reference, the matric, the stamp and both versions", () => {
    const line = submissionDetailLine(detail())

    expect(line).toContain("REG-2026-0007")
    expect(line).toContain("KASU/2026/00123")
    expect(line).toContain("form v3")
    expect(line).toContain("contract v2")
    expect(line).toContain("submitted ")
  })

  it("drops the contract clause when nothing was billed", () => {
    // Null is a real state: a registration that raised no invoice has no
    // contract version, and "contract v0" is not a version that exists.
    const line = submissionDetailLine(detail({ contractVersion: null }))

    expect(line).toContain("form v3")
    expect(line).not.toContain("contract")
  })
})

describe("one invoice line", () => {
  it("names the school when the money lands with the school", () => {
    expect(submissionInvoiceView(invoice(), "KASU").line).toBe(
      "INV-0001 · paid to KASU directly"
    )
  })

  it("names Qverse when it does not", () => {
    expect(
      submissionInvoiceView(invoice({ destination: "QVERSE" }), "KASU").line
    ).toBe("INV-0001 · paid to Qverse for KASU")
  })

  it("reads the wire's uppercase value, not the canvas's lowercase one", () => {
    /*
     * THE CANVAS COMPARES `i.dest === "school"`. Production serves
     * `FeeOwnership::DEST_SCHOOL`, which is `'SCHOOL'` — a transcribed
     * comparison is false for every invoice, so every line would read "paid
     * to Qverse" INCLUDING the school's own fees. Both cases are asserted
     * above; this one fails if the comparison is ever lowercased.
     */
    expect(
      submissionInvoiceView(invoice({ destination: "school" }), "KASU").line
    ).toBe("INV-0001 · paid to Qverse for KASU")
  })

  it("prices and tones by whether it was paid", () => {
    expect(submissionInvoiceView(invoice(), "KASU").amount).toBe("₦7,500")
    expect(submissionInvoiceView(invoice(), "KASU").color).toBe("var(--warn)")
    expect(
      submissionInvoiceView(invoice({ status: "PAID" }), "KASU").color
    ).toBe("var(--accent)")
  })
})

describe("the exported file's name", () => {
  it("is the slug and the suffix", () => {
    expect(submissionsFilename("testregsubmit")).toBe(
      "testregsubmit-registrations.csv"
    )
  })

  it("normalises an underscored slug the way Str::slug does", () => {
    // MEASURED AGAINST THE REAL FUNCTION: Str::slug('fed_poly') is
    // 'fed-poly'. A client that joined the raw slug would name the file
    // something the server's own Content-Disposition contradicts.
    expect(submissionsFilename("fed_poly")).toBe("fed-poly-registrations.csv")
    expect(submissionsFilename("Fed Poly ABC")).toBe(
      "fed-poly-abc-registrations.csv"
    )
    expect(submissionsFilename("--x--")).toBe("x-registrations.csv")
  })

  it("falls back to the server's own fallback", () => {
    expect(submissionsFilename("____")).toBe("school-registrations.csv")
  })
})

describe("what the export says when it lands", () => {
  it("is the canvas's sentence", () => {
    expect(submissionsExportedToast(12)).toBe(
      "12 registrations exported · logged"
    )
  })

  it("keeps the canvas's plural for one, rather than inventing a singular", () => {
    // The canvas has no singular form and the copy is Design's. A fix
    // invented here would be a second authority on the sentence; the
    // question is open with Design instead.
    expect(submissionsExportedToast(1)).toBe(
      "1 registrations exported · logged"
    )
  })
})

describe("the copy", () => {
  it("is the canvas's, word for word", () => {
    expect(SUBMISSION_SEARCH_PLACEHOLDER).toBe(
      "Search name, matric or reference"
    )
    expect(SUBMISSION_EXPORT).toBe("Export CSV")
    expect(SUBMISSION_EMPTY).toBe("No submissions match.")
    expect(SUBMISSION_INVOICES_HEADING).toBe("Invoices raised")
    expect(SUBMISSION_COLUMNS).toEqual([
      "REFERENCE",
      "STUDENT",
      "PROGRAMME",
      "FEES",
      "SUBMITTED",
      "STATUS",
    ])
  })
})

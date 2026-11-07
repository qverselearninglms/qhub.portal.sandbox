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
import type { EnrolmentPicks } from "@/modules/registration-form/components/complete-enrolment"
import type {
  SubmissionDetail,
  SubmissionInvoice,
  SubmissionEnrolment,
  SubmissionEnrolmentState,
  SubmissionRow,
  SubmissionsSummary,
} from "@/modules/registration-form/components/submissions"

/**
 * The served enrolment record, defaulting to the state the fixture's own
 * status implies.
 *
 * EACH FIXTURE BELOW TAKES A CONSEQUENTIAL ONE. `row()` is AWAITING_PAYMENT,
 * whose only legal state is PENDING — the server returns it for any status
 * that is not COMPLETE — and `detail()` is COMPLETE, so it takes ENROLLED.
 * A fixture pair that both read PENDING would let the four tagged cells go
 * untested while every assertion still passed.
 */
const enrolment = (
  state: SubmissionEnrolmentState,
  over: Partial<SubmissionEnrolment> = {}
): SubmissionEnrolment => ({
  state,
  studentId: null,
  studentName: null,
  studentMatric: null,
  ...over,
})

/**
 * The four vocabularies the repair panel is drawn from.
 *
 * THE TWO PROGRAMMES DIFFER IN THE DIMENSION THAT MATTERS: one has a ladder
 * and one does not, which is the only fact `levelNeeded()` reads. A pair that
 * both had levels would leave the cohort arm untested while every assertion
 * passed.
 */
const picks = (over: Partial<EnrolmentPicks> = {}): EnrolmentPicks => ({
  programmes: [
    {
      id: 11,
      name: "Laddered Programme",
      levels: [
        { id: 1, name: "100 Level" },
        { id: 2, name: "200 Level" },
      ],
    },
    { id: 12, name: "Cohort Programme", levels: [] },
  ],
  entryModes: ["UTME", "Direct entry", "Transfer"],
  modesOfStudy: ["Full-time", "Part-time", "Sandwich", "Distance"],
  /*
   * THE QUIET CASE IS THE DEFAULT. Almost every registration resolves its
   * own gender and has an open programme, so the fixture defaults to the
   * four-select panel with no note; the tests that want §5 or §6 ask for
   * them by name, which is what makes those cases legible.
   */
  genderNeeded: false,
  unavailableProgramme: null,
  ...over,
})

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
  enrolment: enrolment("PENDING"),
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
  enrolment: enrolment("ENROLLED"),
  picks: picks(),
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
  it("spells a status that is not complete without its underscore", () => {
    const chip = submissionStatusChip("AWAITING_PAYMENT", "PENDING")

    expect(chip.text).toBe("AWAITING PAYMENT")
    expect(chip.text).not.toContain("_")
    expect(chip.color).toBe("var(--warn)")
  })

  it("reads plain COMPLETE while the account is still being provisioned", () => {
    // PENDING WITH A COMPLETE STATUS IS REACHABLE, and the canvas's chain
    // never drew the pair — its `done` branch falls through to "PROGRAMME
    // NEEDED". Tagging it would send a registrar to repair a registration
    // that needs nothing, so the tag is empty and the colour stays positive.
    expect(submissionStatusChip("COMPLETE", "PENDING")).toEqual({
      text: "COMPLETE",
      color: "var(--accent)",
      background: "var(--accent-soft)",
    })
  })

  it("appends each tagged state's own drawn word", () => {
    // VERBATIM — the first four from `:657`, the fifth from B160 §0 — and
    // they are asserted together because the defect this replaced was that
    // ALL OF THEM read the same thing. A test per state would have passed on
    // any four of them.
    expect(submissionStatusChip("COMPLETE", "ENROLLED").text).toBe(
      "COMPLETE · ENROLLED"
    )
    expect(submissionStatusChip("COMPLETE", "LINKED").text).toBe(
      "COMPLETE · LINKED"
    )
    expect(submissionStatusChip("COMPLETE", "PROGRAMME_NEEDED").text).toBe(
      "COMPLETE · PROGRAMME NEEDED"
    )
    expect(submissionStatusChip("COMPLETE", "MATRIC_TAKEN").text).toBe(
      "COMPLETE · MATRIC ALREADY A STUDENT"
    )
    expect(submissionStatusChip("COMPLETE", "GO_LIVE_TEST").text).toBe(
      "COMPLETE · GO-LIVE TEST"
    )
  })

  it("capitalises the go-live tag like its neighbours", () => {
    // B168 §3, reversing what shipped first. B160 §0 gave the bytes as
    // "Go-live test" and the pill applies no text-transform, so the cell
    // read "COMPLETE · Go-live test" beside "COMPLETE · PROGRAMME NEEDED".
    const chip = submissionStatusChip("COMPLETE", "GO_LIVE_TEST")

    expect(chip.text).toContain("GO-LIVE TEST")
    expect(chip.text).not.toContain("Go-live test")
  })

  it("gives the go-live row a third tone, not one of the other two", () => {
    // B168 §4: "the row is neither finished nor broken, so it doesn't use
    // the accent colour." The first lift inferred accent from §0's "isn't in
    // REPAIRABLE" and that inference was wrong — so the claim worth pinning
    // is that this tone is neither of the two the other five states use.
    const test = submissionStatusChip("COMPLETE", "GO_LIVE_TEST")
    const enrolled = submissionStatusChip("COMPLETE", "ENROLLED")
    const needed = submissionStatusChip("COMPLETE", "PROGRAMME_NEEDED")

    expect(test.color).toBe("var(--txt3)")
    expect(test.background).toBe("var(--panel)")

    expect(test.color).not.toBe(enrolled.color)
    expect(test.color).not.toBe(needed.color)
    expect(test.background).not.toBe(enrolled.background)
    expect(test.background).not.toBe(needed.background)
  })

  it("draws three tones over the six states, not two", () => {
    // THE DEFECT IN ONE ASSERTION. Both wrong answers — the shipped accent
    // and a plausible warn — collapse this to two.
    const states: SubmissionEnrolmentState[] = [
      "ENROLLED",
      "LINKED",
      "PROGRAMME_NEEDED",
      "MATRIC_TAKEN",
      "GO_LIVE_TEST",
      "PENDING",
    ]
    const tones = states.map(
      (state) => submissionStatusChip("COMPLETE", state).color
    )

    expect(new Set(tones).size).toBe(3)
  })

  it("does not name MATRIC_TAKEN after its own constant", () => {
    // The one tag whose drawn words are NOT the state name spaced out. A
    // transcription that reached for the obvious would read "MATRIC TAKEN",
    // which is a state name and not a sentence to a registrar.
    const chip = submissionStatusChip("COMPLETE", "MATRIC_TAKEN")

    expect(chip.text).toContain("ALREADY A STUDENT")
    expect(chip.text).not.toContain("MATRIC TAKEN")
  })

  it("gives every tagged state a text of its own", () => {
    // THE DEFECT IN ONE ASSERTION. What shipped had two texts for the whole
    // population, so any mapping that collapses two of them again reddens
    // here even if each individual expectation above were relaxed.
    //
    // THE EXPECTED COUNT IS DERIVED FROM THE LIST, not typed. Written as a
    // literal it would have said 5, and adding B160 §0's sixth state would
    // have left a 5 that equalled the new text count and inverted the claim
    // into "two of the six collapse, as expected".
    const states: SubmissionEnrolmentState[] = [
      "ENROLLED",
      "LINKED",
      "PROGRAMME_NEEDED",
      "MATRIC_TAKEN",
      "GO_LIVE_TEST",
    ]
    const texts = states.map((s) => submissionStatusChip("COMPLETE", s).text)

    expect(new Set([...texts, "AWAITING PAYMENT"]).size).toBe(states.length + 1)
  })

  it("flags the two repairable states with the awaiting-payment colour", () => {
    // THE COLOUR IS TWO-WAY, NOT FIVE-WAY — the canvas's `tone` is accent
    // only for the two that ended in a student. A complete registration that
    // raised no student reads as needing attention, in the SAME warn as a
    // registration nobody has paid for: that equality is the claim.
    const awaiting = submissionStatusChip("AWAITING_PAYMENT", "PENDING")

    for (const state of ["PROGRAMME_NEEDED", "MATRIC_TAKEN"] as const) {
      const chip = submissionStatusChip("COMPLETE", state)

      expect(chip.color).toBe(awaiting.color)
      expect(chip.background).toBe(awaiting.background)
    }
  })

  it("keeps the accent for the two that ended in a student", () => {
    for (const state of ["ENROLLED", "LINKED"] as const) {
      expect(submissionStatusChip("COMPLETE", state)).toEqual({
        text: `COMPLETE · ${state}`,
        color: "var(--accent)",
        background: "var(--accent-soft)",
      })
    }
  })

  it("reads the row's served state and not its status alone", () => {
    // The wiring, at the one call the list makes. A rowView that passed a
    // hardcoded state — or dropped the argument — would still draw a pill.
    const view = submissionRowView(
      row({ status: "COMPLETE", enrolment: enrolment("MATRIC_TAKEN") })
    )

    expect(view.status.text).toBe("COMPLETE · MATRIC ALREADY A STUDENT")
    expect(view.status.color).toBe("var(--warn)")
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

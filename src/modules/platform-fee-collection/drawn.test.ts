import { describe, expect, it } from "vitest"

import {
  bankFieldBody,
  effectsDrawn,
  minorFromTypedNaira,
  modeLine,
  toggleWaysToPay,
  BANK_FIELDS,
  MODE_PILLS,
} from "./drawn"

/**
 * THE FEE-COLLECTION SCREEN'S COMPOSED COPY, pinned against the canvas.
 *
 * Every sentence below is SPELLED OUT in the assertion rather than imported
 * from the subject: a test that compares the module to itself passes whatever
 * the lift typed, which is the one failure this discipline exists to catch.
 * Each string here was read off `qhub_handoff/b137/Fee Collection.dc.html` at
 * the line named beside it.
 *
 * The punctuation is asserted as well as the words. The pills carry U+00B7 and
 * the refusals carry U+2014, and "SCHOOL COLLECTS - API" would read as a lift
 * that went through a keyboard that has no middle dot.
 */

const KASU = "KASU"

describe("the mode pill (:143)", () => {
  it("says who holds the money, in the canvas's words", () => {
    expect(MODE_PILLS.qverse.text).toBe("QVERSE COLLECTS ONLINE")
    expect(MODE_PILLS.manual.text).toBe("SCHOOL COLLECTS · MANUAL")
    expect(MODE_PILLS.api.text).toBe("SCHOOL COLLECTS · API")
  })

  it("separates with a middle dot and not a hyphen", () => {
    for (const pill of [MODE_PILLS.manual, MODE_PILLS.api]) {
      expect(pill.text).toContain("·")
      expect(pill.text).not.toContain(" - ")
    }
  })

  /**
   * THE TONE IS THE CANVAS'S TOO, and it is the warning that matters: a school
   * holding its own fees is the state an operator has to notice, which is why
   * both school-collected modes are drawn in `--warn` and Qverse's own mode in
   * `--accent`.
   */
  it("warns on both school-collected modes and only on those", () => {
    expect(MODE_PILLS.manual.color).toBe("var(--warn)")
    expect(MODE_PILLS.manual.background).toBe("var(--warn-bg)")
    expect(MODE_PILLS.api.color).toBe("var(--warn)")
    expect(MODE_PILLS.api.background).toBe("var(--warn-bg)")

    expect(MODE_PILLS.qverse.color).toBe("var(--accent)")
    expect(MODE_PILLS.qverse.background).toBe("var(--accent-soft)")
  })
})

describe("the mode line (:145)", () => {
  it("says Qverse collects everything, and remits monthly", () => {
    expect(modeLine("qverse", KASU)).toBe(
      "Qverse collects every fee online through the gateway and remits KASU's share monthly in Settlements."
    )
  })

  it("says a paid list on manual, and names the bursary's own two powers", () => {
    expect(modeLine("manual", KASU)).toBe(
      "Students pay KASU directly. KASU sends Qverse a list of students who have paid, and those invoices are marked paid. The bursary can also record or confirm single payments. The LMS lock and held results still apply until then."
    )
  })

  it("says an API on api, and says nothing about a list", () => {
    expect(modeLine("api", KASU)).toBe(
      "Students pay KASU directly. KASU's payment system reports who has paid through an API, and Qverse marks those invoices paid. The LMS lock and held results still apply until then."
    )
    expect(modeLine("api", KASU)).not.toContain("a list of students")
  })

  /**
   * THE GATE IS NAMED IN BOTH SCHOOL-COLLECTED MODES.
   *
   * COLLECTION_B115's user ruling replaced "no gates": the LMS locks and the
   * results are held until the fee is marked paid, in `manual` and `api`
   * exactly as in `qverse`. A line that dropped that clause would read as
   * though a school collecting its own fees also turns the gates off, which is
   * the opposite of what was ruled.
   */
  it("keeps the lock clause wherever the school holds the money", () => {
    for (const mode of ["manual", "api"] as const) {
      expect(modeLine(mode, KASU)).toContain(
        "The LMS lock and held results still apply until then."
      )
    }
  })

  it("uses the school's own short name throughout", () => {
    expect(modeLine("manual", "UNILAG")).toContain("Students pay UNILAG")
    expect(modeLine("manual", "UNILAG")).not.toContain("KASU")
  })
})

describe("the effects (:153)", () => {
  const manualInvoice = {
    mode: "manual",
    accessVia: "invoice",
    accessRateMinor: 750000,
  } as const

  it("draws the canvas's four, in its order", () => {
    expect(effectsDrawn(manualInvoice, KASU).map((e) => e.title)).toEqual([
      "Students pay the school",
      "Payments are recorded here",
      "Gates still apply",
      "No remittance statements",
    ])
  })

  it("names the account and rules out card payments", () => {
    expect(effectsDrawn(manualInvoice, KASU)[0]?.said).toBe(
      "The app shows KASU's account and the bursary. No card payments through Qverse."
    )
  })

  it("excepts the access fee once students pay it online", () => {
    expect(
      effectsDrawn({ ...manualInvoice, accessVia: "online" }, KASU)[0]?.said
    ).toBe(
      "The app shows KASU's account and the bursary. No card payments through Qverse, except the access fee."
    )
  })

  it("says the list on manual and the list or API on api", () => {
    expect(effectsDrawn(manualInvoice, KASU)[2]?.said).toBe(
      "The LMS locks and results are held until the list marks the fee paid."
    )
    expect(effectsDrawn({ ...manualInvoice, mode: "api" }, KASU)[2]?.said).toBe(
      "The LMS locks and results are held until the list or API marks the fee paid."
    )
  })

  /**
   * THE INVOICED RATE IS KOBO ON THE WIRE AND NAIRA IN THE SENTENCE.
   *
   * 750000 kobo is ₦7,500 — the column's own default. The failure mode is a
   * factor of a hundred in a sentence a school is invoiced against, and
   * "a number appears" is true either way, so the whole sentence is asserted.
   */
  it("invoices the school at the drawn naira figure", () => {
    expect(effectsDrawn(manualInvoice, KASU)[3]?.said).toBe(
      "Qverse invoices KASU ₦7,500 per registered student each session."
    )
  })

  it("never prints the minor units", () => {
    for (const effect of effectsDrawn(manualInvoice, KASU)) {
      expect(effect.said).not.toContain("750000")
    }
  })

  it("says Qverse keeps the fee instead, once access is paid online", () => {
    expect(
      effectsDrawn({ ...manualInvoice, accessVia: "online" }, KASU)[3]?.said
    ).toBe(
      "Qverse keeps the access fee students pay online; nothing else passes through Qverse."
    )
  })
})

describe("the bank fields (:148)", () => {
  it("draws the three in the canvas's order, with its labels", () => {
    expect(BANK_FIELDS.map((f) => f.label)).toEqual([
      "Bank",
      "Account number",
      "Account name",
    ])
  })

  /**
   * THE READ AND THE WRITE NAME ARE DIFFERENT, which is the whole reason this
   * table exists: the GET answers `bank.accountNumber` and the PUT takes
   * `bankAccountNumber`. A field that sent the read's name would be accepted
   * (every rule is `sometimes`) and change nothing.
   */
  it("knows both names for each field", () => {
    expect(BANK_FIELDS.map((f) => [f.read, f.wire])).toEqual([
      ["name", "bankName"],
      ["accountNumber", "bankAccountNumber"],
      ["accountName", "bankAccountName"],
    ])
  })

  it("gives the account number the mono face and the other two none", () => {
    expect(BANK_FIELDS.map((f) => f.mono)).toEqual([false, true, false])
  })

  it("sends one key, trimmed", () => {
    expect(bankFieldBody("bankName", "  Zenith Bank  ")).toEqual({
      bankName: "Zenith Bank",
    })
  })

  /**
   * AN EMPTIED FIELD CLEARS THE COLUMN. The rules are `nullable` and the
   * columns are too; "" would store a bank whose name is nothing, and
   * `bankIsNamed()` would then have to decide whether that counts.
   */
  it("clears with null rather than with an empty string", () => {
    expect(bankFieldBody("bankAccountName", "   ")).toEqual({
      bankAccountName: null,
    })
  })
})

describe("the ways-to-pay set (:150)", () => {
  it("refuses to uncheck the last one, in the drawn words", () => {
    const change = toggleWaysToPay(["transfer"], "transfer")

    expect(change.refusal).toBe("Keep at least one way to pay.")
    // And nothing is sendable: a caller that read `ways` would PUT an empty
    // set, which is the exact thing the server refuses as
    // COLLECTION_NO_WAY_TO_PAY.
    expect(change.ways).toBeUndefined()
  })

  it("refuses whichever one is last, not transfer in particular", () => {
    expect(toggleWaysToPay(["pos"], "pos").refusal).toBe(
      "Keep at least one way to pay."
    )
  })

  it("unchecks one while others remain", () => {
    expect(toggleWaysToPay(["transfer", "cash", "pos"], "cash").ways).toEqual([
      "transfer",
      "pos",
    ])
  })

  /**
   * AND IT COMPOSES IN THE CANVAS'S ORDER, not the click's.
   *
   * The controller stores its own constant filtered by what arrived, so
   * `["pos", "transfer"]` and `["transfer", "pos"]` are one stored value — and
   * a client that sent the click order would see a diff against the stored row
   * that was only ordering.
   */
  it("checks one back on in transfer, cash, POS order", () => {
    expect(toggleWaysToPay(["pos"], "transfer").ways).toEqual([
      "transfer",
      "pos",
    ])
    expect(toggleWaysToPay(["pos", "transfer"], "cash").ways).toEqual([
      "transfer",
      "cash",
      "pos",
    ])
  })
})

describe("reading the rate field back as kobo (:152)", () => {
  it("takes the plain naira figure a person types", () => {
    expect(minorFromTypedNaira("7500")).toBe(750000)
  })

  /**
   * AND THE FORMATTED FIGURE THE FIELD IS DRAWN WITH, which is what is
   * actually in it: the field opens holding `naira(accessRateMinor)`, so the
   * naira sign and the thousands separators are there before anybody types.
   */
  it("takes the drawn figure, sign and separators and all", () => {
    expect(minorFromTypedNaira("₦7,500")).toBe(750000)
    expect(minorFromTypedNaira("₦1,000,000")).toBe(100_000_000)
  })

  /**
   * THE KOBO FRACTION SURVIVES, which the canvas's own `\D` strip does not.
   *
   * `naira(750050)` draws "₦7,500.50". Stripping every non-digit out of that
   * reads 750050 NAIRA — 75,005,000 kobo, a hundredfold rise in the access fee
   * written by a field nobody meant to edit. This is the exact inverse of the
   * formatter instead.
   */
  it("round-trips a figure with kobo in it", () => {
    expect(minorFromTypedNaira("₦7,500.50")).toBe(750050)
    expect(minorFromTypedNaira("7500.5")).toBe(750050)
    expect(minorFromTypedNaira("7500.05")).toBe(750005)
  })

  it("reads an emptied field as nothing, not as NaN", () => {
    expect(minorFromTypedNaira("")).toBe(0)
    expect(minorFromTypedNaira("₦")).toBe(0)
    expect(minorFromTypedNaira("abc")).toBe(0)
  })

  it("keeps a waived rate at zero", () => {
    // 0 is a real arrangement — the controller permits it in as many words —
    // so it must not be read as "nothing typed, leave it alone".
    expect(minorFromTypedNaira("₦0")).toBe(0)
  })
})

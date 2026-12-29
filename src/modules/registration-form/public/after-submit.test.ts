import { describe, expect, it } from "vitest"

import {
  type ReceiptFee,
  type SubmissionReceipt,
  codeClauseSaid,
  doneBody,
  doneTitle,
  feesAreMissing,
  helpLineSaid,
  isComplete,
  statusPill,
  whatHappensNext,
} from "@/modules/registration-form/public/after-submit"

/**
 * WHAT A STUDENT IS TOLD ONCE THEY HAVE SUBMITTED — S9B.9.
 *
 * The sentences are the canvas's (`:294-310`) and B101 D3 / B103 item 7's.
 * Where this file asserts a variant the canvas does not draw, it says so: each
 * one is a clause dropped rather than a sentence left trailing off, for a
 * value that is nullable on the wire.
 */

const fee = (over: Partial<ReceiptFee> = {}): ReceiptFee => ({
  invoiceNumber: "INV-0001",
  name: "Registration fee",
  amount: "5000.00",
  dueDate: "2026-11-15",
  stage: "form",
  destination: "school",
  status: "UNPAID",
  ...over,
})

const receipt = (over: Partial<SubmissionReceipt> = {}): SubmissionReceipt => ({
  reference: "REG-2026-00042",
  matric: "KASU/2026/10234",
  version: 2,
  submittedAt: "2026-10-22T13:30:00.000000Z",
  fees: [fee()],
  // S9B.10's two keys. The payee list is what the payment cards are built
  // from, and the token is the capability the pay route takes — both have to
  // be present for the receipt to be the shape the server actually sends.
  payees: [],
  payToken: "a-capability-the-submit-response-handed-back",
  feesRaised: true,
  codeApplied: false,
  codeVerdict: "",
  status: "AWAITING_PAYMENT",
  completedAt: null,
  ignoredFields: [],
  ...over,
})

const done = (over: Partial<SubmissionReceipt> = {}) =>
  receipt({
    status: "COMPLETE",
    completedAt: "2026-10-22T13:30:00.000000Z",
    ...over,
  })

describe("whether the registration is finished", () => {
  /**
   * COMPLETE AT SUBMIT IS ORDINARY, not an edge: a ₦0 registration fee arrives
   * PAID and a school on a no-registration-fee contract raises nothing at all
   * (B95 ruling 8).
   */
  it("reads the server's own status and nothing else", () => {
    expect(isComplete(done())).toBe(true)
    expect(isComplete(receipt())).toBe(false)
  })

  /** A status this client does not know is not "complete". */
  it("treats an unknown status as not complete", () => {
    expect(isComplete(receipt({ status: "SOMETHING_NEW" }))).toBe(false)
  })
})

describe("the pill over the reference", () => {
  it("says what the canvas says, in the canvas's tones", () => {
    expect(statusPill(done())).toEqual({
      text: "REGISTRATION COMPLETE",
      tone: "var(--good)",
      background: "var(--good-bg)",
    })

    expect(statusPill(receipt())).toEqual({
      text: "SUBMITTED · AWAITING PAYMENT",
      tone: "var(--warn)",
      background: "var(--warn-bg)",
    })
  })
})

describe("the heading", () => {
  it("names the session a finished registration is for", () => {
    expect(doneTitle(done(), "2026/2027")).toBe(
      "You're registered for 2026/2027"
    )
  })

  it("says the registration was received when money is still owed", () => {
    expect(doneTitle(receipt(), "2026/2027")).toBe("Registration received")
  })

  /**
   * AND DROPS THE CLAUSE WITH NO SESSION TO NAME, rather than leaving
   * "You're registered for ". `settings.session` is nullable on the wire.
   */
  it("drops the session clause when there is none", () => {
    for (const session of [null, "", "  "]) {
      expect(doneTitle(done(), session)).toBe("You're registered")
    }
  })
})

describe("the sentence under the heading", () => {
  it("promises receipts to the student's own address", () => {
    expect(doneBody(done(), "ada@example.ng", "anything", null)).toBe(
      "Receipts are on their way to ada@example.ng."
    )
  })

  /** A registrar can remove the email field, so the address can be absent. */
  it("makes no promise it has no address for", () => {
    expect(doneBody(done(), null, "anything", null)).toBe(
      "Receipts are on their way."
    )
    expect(doneBody(done(), null, "anything", null)).not.toContain("to .")
  })

  /**
   * THE WAITING BODY IS THE REGISTRAR'S OWN MESSAGE — the one piece of copy on
   * this screen that is theirs rather than the design's.
   */
  it("shows the registrar's after-submit message while money is owed", () => {
    expect(
      doneBody(receipt(), "ada@example.ng", "Pay at the bursary.", null)
    ).toBe("Pay at the bursary.")
  })

  it("says nothing of its own when the registrar wrote nothing", () => {
    expect(doneBody(receipt(), "ada@example.ng", null, null)).toBe("")
  })

  it("appends the code clause to the registrar's message", () => {
    expect(
      doneBody(
        receipt({ codeVerdict: "CODE_EXPIRED" }),
        "ada@example.ng",
        "Pay at the bursary.",
        "EARLY10"
      )
    ).toBe(
      "Pay at the bursary. EARLY10 had stopped working, so it wasn't applied."
    )
  })
})

describe("why a code was not applied", () => {
  /**
   * THE VERDICT IS THE DISCRIMINATOR, which the controller says in as many
   * words: both cases carry `codeApplied` false, "so a client cannot tell them
   * apart from that alone".
   */
  it("tells a code that reduced nothing from one that stopped working", () => {
    expect(
      codeClauseSaid(
        receipt({ codeVerdict: "CODE_REDUCED_NOTHING" }),
        "early10"
      )
    ).toBe(
      "EARLY10 doesn't apply to any fee on this registration, so it wasn't used."
    )

    expect(
      codeClauseSaid(receipt({ codeVerdict: "CODE_EXPIRED" }), "early10")
    ).toBe("EARLY10 had stopped working, so it wasn't applied.")
  })

  /**
   * B101 D3 ANSWERS THE THREE INVALID WAYS WITH ONE SENTENCE, so switched off,
   * expired and used up are deliberately not told apart.
   */
  it("gives the three invalid ways the one drawn sentence", () => {
    for (const verdict of [
      "CODE_SWITCHED_OFF",
      "CODE_EXPIRED",
      "CODE_EXHAUSTED",
      "CODE_NOT_VALID",
    ]) {
      expect(codeClauseSaid(receipt({ codeVerdict: verdict }), "EARLY10")).toBe(
        "EARLY10 had stopped working, so it wasn't applied."
      )
    }
  })

  /** A verdict a later server adds lands on the same safe sentence. */
  it("does not invent a reason for a verdict it does not know", () => {
    expect(
      codeClauseSaid(receipt({ codeVerdict: "CODE_SOMETHING_NEW" }), "EARLY10")
    ).toBe("EARLY10 had stopped working, so it wasn't applied.")
  })

  it("says nothing when the code was applied", () => {
    expect(
      codeClauseSaid(
        receipt({ codeApplied: true, codeVerdict: "CODE_OK" }),
        "EARLY10"
      )
    ).toBe("")
  })

  /** An empty verdict is what "no code was typed" reports, and is not a failure. */
  it("says nothing when no code was typed", () => {
    expect(codeClauseSaid(receipt(), null)).toBe("")
    expect(codeClauseSaid(receipt({ codeVerdict: "CODE_EMPTY" }), "")).toBe("")
    expect(codeClauseSaid(receipt({ codeVerdict: "" }), "EARLY10")).toBe("")
  })
})

describe("what happens next", () => {
  it("numbers its rows from one", () => {
    expect(
      whatHappensNext(receipt(), "ada@example.ng", "KASU").map((r) => r.ordinal)
    ).toEqual(["1", "2"])
  })

  it("tells the student where their copy is going", () => {
    expect(whatHappensNext(receipt(), "ada@example.ng", "KASU")[0]).toEqual({
      ordinal: "1",
      title: "Check your email",
      detail:
        "A copy of this registration and your receipts go to ada@example.ng.",
    })
  })

  it("names no address it has not got", () => {
    const first = whatHappensNext(receipt(), null, "KASU")[0]

    expect(first.detail).toBe(
      "A copy of this registration and your receipts are on their way."
    )
    expect(first.detail).not.toContain("go to .")
  })

  /**
   * THE LMS ROW HAS FOUR FORMS, chosen on two questions: whether an
   * account-stage fee was raised, and whether the registration is already
   * complete.
   */
  it("waits for payment before promising an invitation", () => {
    expect(whatHappensNext(receipt(), "ada@example.ng", "KASU")[1]).toEqual({
      ordinal: "2",
      title: "Watch for your LMS invitation",
      detail:
        "Your LMS invitation is sent once the registration fees are paid.",
    })
  })

  it("sends the invitation now for a finished registration with no account fee", () => {
    expect(whatHappensNext(done(), "ada@example.ng", "KASU")[1]).toEqual({
      ordinal: "2",
      title: "Watch for your LMS invitation",
      detail: "Your invitation to the KASU LMS is sent now.",
    })
  })

  /**
   * AND NAMES THE ACCOUNT-STAGE FEES THAT UNLOCK IT — drawn with a singular
   * verb after a list that can be plural ("The access fee and the id card fee
   * above unlocks it"), which is lifted as drawn and reported rather than
   * re-cut here.
   */
  it("names the fees that unlock the account", () => {
    const withAccount = done({
      fees: [
        fee(),
        fee({ name: "Access fee", stage: "account" }),
        fee({ name: "ID card fee", stage: "account" }),
      ],
    })

    expect(whatHappensNext(withAccount, "ada@example.ng", "KASU")[1]).toEqual({
      ordinal: "2",
      title: "Create your LMS account",
      detail:
        /*
         * "The access fee and id card fee" — ONE "The" BEFORE THE JOINED
         * LIST, which is the canvas's own construction: `"The " + names.join("
         * and ") + " above unlocks it."`. A first draft of this test expected
         * a second "the" before the second fee, which was this file inventing
         * grammar the canvas did not draw.
         */
        "Your LMS invitation is on its way. The access fee and id card fee above unlocks it.",
    })
  })

  it("asks an unpaid student with an account fee to wait", () => {
    const withAccount = receipt({
      fees: [fee({ name: "Access fee", stage: "account" })],
    })

    expect(whatHappensNext(withAccount, "ada@example.ng", "KASU")[1]).toEqual({
      ordinal: "2",
      title: "Create your LMS account",
      detail:
        "Your LMS invitation is sent once the registration fees are paid.",
    })
  })

  it("drops the school's name from the invitation line when there is none", () => {
    expect(whatHappensNext(done(), "ada@example.ng", null)[1].detail).toBe(
      "Your invitation to the LMS is sent now."
    )
  })
})

describe("the help line", () => {
  it("offers the registry's address", () => {
    expect(helpLineSaid("admissions@kasu.edu.ng")).toBe(
      "admissions@kasu.edu.ng"
    )
  })

  it("offers nothing where there is no address", () => {
    for (const address of [null, "", "  "]) {
      expect(helpLineSaid(address)).toBeNull()
    }
  })
})

describe("whether the fees are there", () => {
  /**
   * `feesRaised` FALSE MEANS THE FEES ARE STILL OWED — "NOT that there are
   * none". A caller that drew an empty list on this would be telling a student
   * there is nothing to pay.
   */
  it("reports a raise that did not happen", () => {
    expect(feesAreMissing(receipt({ feesRaised: false, fees: [] }))).toBe(true)
  })

  /** And an empty list with the raise done is a school that bills nothing. */
  it("does not report an empty bill as a failure", () => {
    expect(feesAreMissing(receipt({ feesRaised: true, fees: [] }))).toBe(false)
  })
})

/**
 * B209 §5 · WHAT AN APPLICATION'S CONFIRMATION SAYS.
 *
 * The canvas draws "Application submitted" and stops (`:393`) — there is
 * nothing further for the applicant to do, because no fees are raised on
 * submit and the admissions office is the next actor.
 */
describe("B209 · the heading an application is confirmed with", () => {
  const applied = (over: Partial<SubmissionReceipt> = {}): SubmissionReceipt =>
    receipt({ status: "AWAITING_PAYMENT", ...over })

  it("says 'Application submitted' on an apply form", () => {
    expect(doneTitle(applied(), "2026/2027", "apply")).toBe(
      "Application submitted"
    )
  })

  /**
   * ⚠ THE KIND IS CHECKED BEFORE COMPLETENESS, and this is the case that
   * proves it. An apply submission raises no fees, so it looks INCOMPLETE by
   * the register form's measure — and a complete one must not be relabelled
   * either. Both answer with the application's own heading.
   */
  it("says so whether or not the receipt looks complete", () => {
    expect(
      doneTitle(applied({ status: "COMPLETE" }), "2026/2027", "apply")
    ).toBe("Application submitted")

    expect(
      doneTitle(applied({ status: "AWAITING_PAYMENT" }), null, "apply")
    ).toBe("Application submitted")
  })

  /** A register form is untouched by any of this. */
  it("leaves a registration's two headings alone", () => {
    expect(doneTitle(applied(), "2026/2027", "register")).toBe(
      "Registration received"
    )

    expect(
      doneTitle(receipt({ status: "COMPLETE" }), "2026/2027", "register")
    ).toBe("You're registered for 2026/2027")
  })

  /** A form served no kind is a registration form, here as everywhere. */
  it("treats a kindless form as a registration form", () => {
    expect(doneTitle(applied(), "2026/2027")).toBe("Registration received")
  })
})

/**
 * ===================================================================
 * THE APPLICATION'S DONE SCREEN — B209 §5
 * ===================================================================
 * ⚠ THE RECEIPT THESE READ IS THE ONE THE SERVER REALLY SENDS: an application
 * raises nothing, so `ApplicantApplicationFormController` answers
 * `status: COMPLETE` with `fees: []` and `feesRaised: true`, all three
 * truthfully. That truthful receipt is exactly what sent every one of these
 * helpers down its registration branch, so a fixture with an "incomplete"
 * application receipt would prove nothing.
 *
 * Nothing in this block was covered before: 477 tests in this directory passed
 * while an applicant was being told their registration was complete, receipts
 * were on their way, and their LMS invitation had been sent.
 */
describe("the application's done screen", () => {
  const applied = () =>
    receipt({
      reference: "APP-2026-00007",
      matric: "",
      fees: [],
      feesRaised: true,
      payees: [],
      payToken: null,
      status: "COMPLETE",
    })

  it("draws no status pill, because both of its texts are false", () => {
    expect(statusPill(applied(), "apply")).toBeNull()

    // And the register form is untouched by the clause that does it.
    expect(statusPill(applied())?.text).toBe("REGISTRATION COMPLETE")
  })

  it("draws the registrar's own message rather than a receipts promise", () => {
    const theirs =
      "Your application is with the admissions office; you'll hear from us by 15 March."

    expect(doneBody(applied(), "ada@example.test", theirs, null, "apply")).toBe(
      theirs
    )

    /*
     * THE BUG THIS PINS. Without the apply clause the body took the
     * `isComplete` branch and returned the receipts line, so the registrar's
     * message had no state at all in which it could be drawn on an
     * application.
     */
    expect(doneBody(applied(), "ada@example.test", theirs, null)).toBe(
      "Receipts are on their way to ada@example.test."
    )
  })

  it("promises no receipts and no LMS invitation", () => {
    expect(
      whatHappensNext(applied(), "ada@example.test", "KASU", "apply")
    ).toEqual([])

    // What a student is told, for contrast — and what an applicant was told.
    const student = whatHappensNext(applied(), "ada@example.test", "KASU")

    expect(student).toHaveLength(2)
    expect(student[1]?.detail).toBe(
      "Your invitation to the KASU LMS is sent now."
    )
  })

  it("still names the submission an application", () => {
    expect(doneTitle(applied(), "2026/2027", "apply")).toBe(
      "Application submitted"
    )
  })
})

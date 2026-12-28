import type { ReceiptPayee } from "./payment-cards"

/**
 * WHAT A STUDENT IS TOLD ONCE THEY HAVE SUBMITTED — S9B.9, canvas
 * `Registration Form.dc.html:141-157`, `:294-310`; code clauses from B101 D3
 * and B103 item 7.
 *
 * ===================================================================
 * TWO OUTCOMES, AND THE DIFFERENCE IS WHETHER MONEY IS OWED
 * ===================================================================
 * `submissions.status` is `AWAITING_PAYMENT` or `COMPLETE` and nothing else
 * (`SubmissionCompletion::ALL`). COMPLETE at submit is a real and common case
 * rather than an edge: a ₦0 registration fee arrives PAID, and a school on a
 * no-registration-fee contract raises nothing at all (B95 ruling 8). So the
 * done screen has to say "you're registered" as readily as "we have it, now
 * pay".
 *
 * ===================================================================
 * THE EMAIL IS THE STUDENT'S OWN ANSWER, NOT A RESPONSE KEY
 * ===================================================================
 * The canvas reads `sub.email` and the submit response carries no email —
 * reference, matric, version, fees, payees, status and the code verdict, and
 * no address. It does not need to: the address is one of the answers just
 * posted, on the field whose `locked` key is "email". So the caller passes it
 * in, from the form it has in hand.
 *
 * ===================================================================
 * WHAT IS NOT HERE
 * ===================================================================
 * The payment cards (`dPays`) and every "what happens next" row past the
 * second are composed from the fee quote's own later lines, which is S9B.8.
 * This is the part that is decidable from the submit response alone.
 */

/** One invoice the submission owes, as the submit response lists it. */
export type ReceiptFee = {
  invoiceNumber: string
  name: string
  amount: string | null
  dueDate: string | null
  /** `form` | `account` | `session` | `bursary` — `FeeTriggers`. */
  stage: string
  destination: string
  status: string
}

/** Re-exported so one import gets a caller the whole receipt. */
export type { ReceiptPayee }

/** The submit response's `data`. */
export type SubmissionReceipt = {
  reference: string
  matric: string
  version: number
  submittedAt: string | null
  fees: ReceiptFee[]
  /**
   * The fees grouped by who collects them, each carrying its ordinal.
   *
   * THE SERVER HAS ALWAYS SENT THIS and this type did not declare it, so the
   * `data as SubmissionReceipt` cast in `submit-client` hid the omission: the
   * payment cards are built from `ReceiptPayee[]` and nothing could reach
   * them type-safely. S9B.10 is what needed them.
   */
  payees: ReceiptPayee[]
  /**
   * THE PAY CAPABILITY, AND THIS RESPONSE IS ITS ONLY DELIVERY — S9B.10.
   *
   * Only its hash is stored server-side, so a token not kept from here is
   * gone and the registration is not payable by this route again. It is NOT
   * the reference: `REG-KASU-00001` is a gap-free counter and authorises
   * nothing.
   *
   * It must not be logged, put in a URL, or written to anything that
   * outlives the session — see `saved-progress.ts` for what this module does
   * persist and why this is not in it.
   */
  payToken: string
  /** False means billing did not happen — NOT that nothing is owed. */
  feesRaised: boolean
  codeApplied: boolean
  /** Empty when no code was typed, which is not a failure. */
  codeVerdict: string
  status: string
  completedAt: string | null
  ignoredFields: number[]
}

/** `SubmissionCompletion::COMPLETE`. */
export const COMPLETE = "COMPLETE"

/** The stage an LMS account is unlocked by — `FeeTriggers::ACCOUNT`. */
export const ACCOUNT_STAGE = "account"

/** Whether this registration is finished rather than waiting on money. */
export function isComplete(receipt: SubmissionReceipt): boolean {
  return receipt.status === COMPLETE
}

/** The pill over the reference (`:298`). */
export type StatusPill = { text: string; tone: string; background: string }

export function statusPill(receipt: SubmissionReceipt): StatusPill {
  return isComplete(receipt)
    ? {
        text: "REGISTRATION COMPLETE",
        tone: "var(--good)",
        background: "var(--good-bg)",
      }
    : {
        text: "SUBMITTED · AWAITING PAYMENT",
        tone: "var(--warn)",
        background: "var(--warn-bg)",
      }
}

/**
 * The heading (`:299`).
 *
 * THE SESSION IS NAMED ONLY WHEN THERE IS ONE. The canvas interpolates
 * `form.settings.session` bare and it is nullable on the wire, which would
 * leave "You're registered for " — so the clause drops rather than trailing
 * off. REPORTED to Design as the variant with no session to name.
 */
export function doneTitle(
  receipt: SubmissionReceipt,
  session: string | null,
  kind?: string
): string {
  /*
   * AN APPLY FORM NEVER COMPLETES THE WAY A REGISTRATION DOES — B209 §5. The
   * canvas draws "Application submitted" and stops there (`:393`), because
   * there is nothing further for the applicant to do: no fees are raised on
   * submit, so the "awaiting payment" half of this screen has no apply
   * equivalent and the admissions office is the next actor.
   *
   * ⚠ SO THE KIND IS CHECKED BEFORE `isComplete`, not after. An apply
   * submission carries no fees to settle, which makes its receipt look
   * incomplete by the register form's measure — and "Registration received"
   * on an application is simply the wrong noun.
   */
  if (kind === "apply") {
    return "Application submitted"
  }

  if (!isComplete(receipt)) {
    return "Registration received"
  }

  const named = (session ?? "").trim()

  return named === "" ? "You're registered" : `You're registered for ${named}`
}

/**
 * The sentence under the heading (`:299`).
 *
 * WHEN IT IS DONE the canvas promises receipts to the student's address. When
 * it is not, the body is the REGISTRAR's own after-submit message — the one
 * piece of copy on this screen that is theirs rather than the design's — with
 * the code clause appended where a code did not survive.
 */
export function doneBody(
  receipt: SubmissionReceipt,
  email: string | null,
  afterSubmitMessage: string | null,
  code: string | null
): string {
  if (isComplete(receipt)) {
    const named = (email ?? "").trim()

    /*
     * AND NO ADDRESS MEANS NO PROMISE. "Receipts are on their way to ." is
     * worse than silence, and the address can genuinely be absent — the email
     * field is one a registrar can remove from the form.
     */
    return named === ""
      ? "Receipts are on their way."
      : `Receipts are on their way to ${named}.`
  }

  const registrars = (afterSubmitMessage ?? "").trim()
  const clause = codeClauseSaid(receipt, code)

  return [registrars, clause].filter((each) => each !== "").join(" ")
}

/**
 * Why a code the student was shown as applied was not applied — B103 item 7.
 *
 * TWO SENTENCES, AND THE VERDICT IS THE DISCRIMINATOR. The controller says so:
 * both carry `codeApplied` false, "so a client cannot tell them apart from
 * that alone — the verdict is the discriminator, and the sentences are the
 * client's to compose from it".
 *
 *   - A code that went invalid between Review and submit (switched off,
 *     expired, used up by somebody else) draws B101 D3's sentence.
 *   - A code that was live and reduced nothing draws the other.
 *
 * NOTHING IS SAID WHEN NO CODE WAS TYPED, which `codeVerdict` reports as
 * empty and which is not a failure; and nothing is said when the code WAS
 * applied, because then there is nothing to explain.
 */
export function codeClauseSaid(
  receipt: SubmissionReceipt,
  code: string | null
): string {
  const typed = (code ?? "").trim().toUpperCase()

  if (receipt.codeApplied || typed === "" || receipt.codeVerdict === "") {
    return ""
  }

  if (receipt.codeVerdict === "CODE_REDUCED_NOTHING") {
    return `${typed} doesn't apply to any fee on this registration, so it wasn't used.`
  }

  /*
   * EVERY OTHER VERDICT IS "IT HAD STOPPED WORKING", which is B101 D3's own
   * scope — it answers "for each of the three ways a code can go invalid in
   * that window" with ONE sentence, so switched off, expired and used up are
   * deliberately not told apart. A verdict a later server adds lands here
   * too, which is the safe direction: the student is told their code was not
   * used, and not told something invented about why.
   */
  return `${typed} had stopped working, so it wasn't applied.`
}

/** One row of "What happens next" (`:306-309`). */
export type NextStep = { ordinal: string; title: string; detail: string }

/**
 * The rows this screen can state from the submit response.
 *
 * TWO OF THEM. The canvas's third and later rows are the fee quote's own
 * `later` lines, which is S9B.8 — they carry a `when`, an `unlocks` clause and
 * a disclosure warning that none of this response's keys supply.
 */
export function whatHappensNext(
  receipt: SubmissionReceipt,
  email: string | null,
  short: string | null
): NextStep[] {
  const rows: Array<[string, string]> = []

  const named = (email ?? "").trim()

  rows.push([
    "Check your email",
    named === ""
      ? "A copy of this registration and your receipts are on their way."
      : `A copy of this registration and your receipts go to ${named}.`,
  ])

  rows.push(lmsRow(receipt, short))

  return rows.map(([title, detail], index) => ({
    ordinal: String(index + 1),
    title,
    detail,
  }))
}

/**
 * The LMS row, whose four forms the canvas chooses between on two questions:
 * whether an account-stage fee was raised, and whether the registration is
 * already complete (`:308`).
 *
 * THE "unlocks it" SENTENCE IS DRAWN WITH A SINGULAR VERB after a list that
 * can be plural — "The access fee and the id card fee above unlocks it". Lifted
 * as drawn and REPORTED, because re-cutting a sentence is not this file's to
 * do.
 */
function lmsRow(
  receipt: SubmissionReceipt,
  short: string | null
): [string, string] {
  const account = receipt.fees.filter((fee) => fee.stage === ACCOUNT_STAGE)
  const school = (short ?? "").trim()

  if (account.length === 0) {
    return [
      "Watch for your LMS invitation",
      isComplete(receipt)
        ? school === ""
          ? "Your invitation to the LMS is sent now."
          : `Your invitation to the ${school} LMS is sent now.`
        : "Your LMS invitation is sent once the registration fees are paid.",
    ]
  }

  if (!isComplete(receipt)) {
    return [
      "Create your LMS account",
      "Your LMS invitation is sent once the registration fees are paid.",
    ]
  }

  const named = account
    .map((fee) => fee.name.toLowerCase())
    .filter((name) => name !== "")
    .join(" and ")

  return [
    "Create your LMS account",
    named === ""
      ? "Your LMS invitation is on its way."
      : `Your LMS invitation is on its way. The ${named} above unlocks it.`,
  ]
}

/**
 * The help line under the card (`:158`).
 *
 * Returns null with no address to offer, rather than "Need help?" followed by
 * nothing — the same rule the closed notice follows for the same key.
 */
export function helpLineSaid(helpEmail: string | null): string | null {
  const named = (helpEmail ?? "").trim()

  return named === "" ? null : named
}

/**
 * WHETHER TO WARN THAT THE FEES ARE NOT THERE YET.
 *
 * `feesRaised` false means billing did not happen and the fees are STILL OWED
 * — "NOT that there are none". An empty fee list with it true is a school that
 * bills nothing at this step, which is supported.
 *
 * THERE IS NO DRAWN SENTENCE FOR THE FALSE CASE. The canvas has no notion of
 * a raise that failed, so this reports the fact and the caller decides; what
 * it must NOT do is draw an empty fee list, which reads as "nothing to pay".
 * REPORTED to Design.
 */
export function feesAreMissing(receipt: SubmissionReceipt): boolean {
  return !receipt.feesRaised
}

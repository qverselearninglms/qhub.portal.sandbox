import { naira, nairaFromWire } from "./money"
import { DEST_SCHOOL } from "./payment-cards"
import type { Quote, QuoteAdjustment, QuotedFee } from "./quote-client"

/**
 * WHAT THE REVIEW STEP SAYS A REGISTRATION COSTS — S9B.8, canvas
 * `Registration Form.dc.html:115-120`, `:267`, `:269`.
 *
 * ===================================================================
 * THE ADJUSTMENT LINES ARE WHY THIS IS WORTH DRAWING AT ALL
 * ===================================================================
 * A figure on its own does not tell a student their discount worked. The
 * drawn line is "₦7,500 · EARLY10 −₦750 · Paid to KASU directly" — the base,
 * what came off it, and where the money goes. The quote response carries
 * `baseMinor` and `adjustments` for exactly that.
 *
 * ===================================================================
 * THREE CLAUSES OF THE DRAWN SUB-LINE HAVE NO DATA, AND ARE DROPPED
 * ===================================================================
 * The canvas's `subOf` joins up to three more things, and the quote carries
 * none of them. Each is REPORTED rather than invented:
 *
 *   - "due within N days" / "due now" (`l.dueDays`). The quote serves a due
 *     DATE, and a form-stage fee's date is the form's closing day rather than
 *     a span — so there is no N to put in the sentence, and deriving one from
 *     today would make the same fee read differently on two days.
 *   - what the fee unlocks (`l.unlocks`).
 *   - "each session" / "each semester" (`l.cadence`).
 *
 * What remains — the base, the adjustments and the payee — is the half that
 * carries the money, which is the half a student is checking.
 */

/** The canvas's own kinds, from `FeeAdjustments`. */
export const ADJUSTMENT_CODE = "code"

/** Drawn when submitting bills nothing (`:120`). */
export const NOTHING_TO_PAY = "Nothing to pay when you submit."

/** The total's label (`:118`). */
export const DUE_NOW = "Due now"

export const CODE_PLACEHOLDER = "Discount code (optional)"

/** One fee as the review step lists it. */
export type FeeLine = {
  name: string
  /** "₦7,500". */
  amount: string
  /** The base, the adjustments and the payee, joined — or "" if there is none. */
  sub: string
}

/**
 * One adjustment, as the drawn line writes it: a label, then the figure with
 * its own sign in front of the symbol.
 *
 * THE SIGN IS THE CANVAS'S, `(a.amount < 0 ? "−" : "+")`, and it is a MINUS
 * SIGN rather than a hyphen — U+2212, which is what the drawn source carries
 * and what lines up with digits in the mono face the figures are set in.
 */
export function adjustmentSaid(adjustment: QuoteAdjustment): string {
  const minor = adjustment.amountMinor

  return `${adjustment.label} ${minor < 0 ? "−" : "+"}${naira(Math.abs(minor) / 100)}`
}

/**
 * Where this fee's money goes, as the done screen says it too.
 *
 * THE DESTINATION IS UPPERCASE on this wire, where the canvas compares it in
 * lower case — see `payment-cards.ts`, which pins the same trap.
 */
export function payeeSaid(destination: string, short: string | null): string {
  const school = (short ?? "").trim()

  if (destination === DEST_SCHOOL) {
    return school === ""
      ? "Paid to your school directly"
      : `Paid to ${school} directly`
  }

  return school === ""
    ? "Paid to Qverse Technologies"
    : `Paid to Qverse Technologies for ${school}`
}

/**
 * One fee, drawn.
 *
 * THE BASE IS SHOWN ONLY WHEN SOMETHING CAME OFF IT, which is the canvas's
 * `l.adj.length ? …` — repeating the same figure twice tells a student
 * nothing and reads as a mistake.
 */
export function feeLine(fee: QuotedFee, short: string | null): FeeLine {
  const parts: string[] = []

  if (fee.adjustments.length > 0) {
    parts.push(naira(fee.baseMinor / 100))
    parts.push(...fee.adjustments.map(adjustmentSaid))
  }

  parts.push(payeeSaid(fee.destination, short))

  return {
    name: fee.name,
    amount: nairaFromWire(fee.amount),
    sub: parts.filter((each) => each !== "").join(" · "),
  }
}

export function feeLines(quote: Quote, short: string | null): FeeLine[] {
  return quote.fees.map((fee) => feeLine(fee, short))
}

/**
 * "Due now" — everything this registration bills at submit.
 *
 * SUMMED FROM THE PAYEES' `totalMinor`, which the server has already added up
 * per destination in integer arithmetic. Re-adding the fee lines would be a
 * second sum of the same money, and the two could differ by a kobo.
 */
export function dueNowTotal(quote: Quote): string {
  return naira(
    quote.payees.reduce((sum, payee) => sum + payee.totalMinor, 0) / 100
  )
}

/** Whether there is anything to pay at all (`nowOn` / `nowOff`, `:270`). */
export function billsSomething(quote: Quote): boolean {
  return quote.fees.length > 0
}

/** The button beside the code box (`codeBtn`, `:269`). */
export function codeButtonLabel(applied: boolean): string {
  return applied ? "Remove" : "Apply"
}

/**
 * What the code box says under itself (`codeMsg`, `:269`).
 *
 * TWO SENTENCES WHEN THE CODE IS LIVE, and the difference is whether it
 * actually reduced anything: a code that exists but applies to no fee on this
 * registration has not failed, and telling a student it was rejected would
 * send them looking for a better one.
 *
 * WHICH FEES IT APPLIED TO IS READ FROM THE ADJUSTMENT LINES, not assumed
 * from the verdict — `kind: "code"` is what the server actually put on each
 * fee.
 */
export function codeMessageSaid(
  quote: Quote,
  typed: string | null
): { said: string; good: boolean } | null {
  const code = (typed ?? "").trim().toUpperCase()

  if (code === "") {
    return null
  }

  if (!quote.code.usable) {
    /*
     * THE REFUSAL'S OWN WORDS ARE NOT COMPOSED HERE. The verdict travels, and
     * `codeClauseSaid` in `after-submit.ts` already turns a verdict into a
     * sentence for the done screen — the same vocabulary, so the two surfaces
     * cannot describe one code two ways. Until the Review-time sentences are
     * drawn, this reports that it did not apply and says nothing it was not
     * given. REPORTED to Design.
     */
    return { said: `${code} wasn't applied.`, good: false }
  }

  const reduced = quote.fees
    .filter((fee) =>
      fee.adjustments.some((each) => each.kind === ADJUSTMENT_CODE)
    )
    .map((fee) => fee.name)

  return reduced.length === 0
    ? {
        said: `${code} doesn't apply to any fee on this registration.`,
        good: false,
      }
    : { said: `${code} applied to ${reduced.join(" and ")}.`, good: true }
}

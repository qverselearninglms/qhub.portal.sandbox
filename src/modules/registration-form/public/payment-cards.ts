import type { ReceiptFee } from "./after-submit"
import { naira, nairaFromWire } from "./money"

/**
 * THE PAYMENTS A STUDENT IS ASKED TO MAKE — S9B.9, canvas
 * `Registration Form.dc.html:300-305` (`dPays`).
 *
 * ===================================================================
 * THE GROUPING IS THE SERVER'S, NOT THIS FILE'S
 * ===================================================================
 * A student does not make one payment per invoice: a registration fee Qverse
 * collects and a tuition fee paid to the school are two payees settled
 * through two arrangements. The canvas groups client-side "because it has no
 * server"; `FeePayeeGrouping` says plainly that it is "a backend fact and not
 * a drawing", and serves each group with its own `position`, `of`, `total`
 * and `settled`.
 *
 * SO THE ORDINAL IS READ, NOT COUNTED — the server's own note: "each carrying
 * its ordinal so a client can draw 'Payment 1 of 2' without recounting".
 *
 * ===================================================================
 * THE DESTINATION IS UPPERCASE
 * ===================================================================
 * `FeeOwnership::DEST_SCHOOL` is `'SCHOOL'` and `DEST_QVERSE` is `'QVERSE'`.
 * The canvas tests `g.d === "school"` in lower case, which is its own store's
 * spelling and not this wire's — a comparison lifted verbatim would send
 * every payment down the Qverse branch and tell students their school's fees
 * are collected by somebody else.
 */

/** One payee group, as the submit response serves it. */
export type ReceiptPayee = {
  /** `SCHOOL` or `QVERSE` — `FeeOwnership`'s own constants. */
  destination: string
  position: number
  of: number
  invoiceNumbers: string[]
  /** Major units, as a decimal string. */
  total: string
  totalMinor: number
  settled: boolean
}

export const DEST_SCHOOL = "SCHOOL"

/** One line within a payment card. */
export type PaymentLine = {
  name: string
  /** The invoice number, which is what a student quotes to a bursary. */
  reference: string
  due: string | null
  amount: string
}

export type PaymentCard = {
  title: string
  lines: PaymentLine[]
  /** "Total ₦10,000". */
  total: string
  settled: boolean
  status: string
  tone: string
  background: string
  /** Null once it is settled — there is nothing left to pay. */
  payLabel: string | null
}

/**
 * The card's heading (`:301`).
 *
 * THE "PAYMENT 1 OF 2" PREFIX ONLY WHEN THERE IS MORE THAN ONE, which is the
 * canvas's `groups.length > 1` — a student with one payment is not counting.
 */
export function paymentTitle(
  payee: ReceiptPayee,
  short: string | null
): string {
  const school = (short ?? "").trim()

  const payee_ =
    payee.destination === DEST_SCHOOL
      ? school === ""
        ? "Paid to your school directly"
        : `Paid to ${school} directly`
      : school === ""
        ? "Paid to Qverse Technologies"
        : `Paid to Qverse Technologies for ${school}`

  return payee.of > 1
    ? `Payment ${payee.position} of ${payee.of} · ${payee_}`
    : payee_
}

/**
 * The cards, in the order the payments are asked for.
 *
 * THE LINES ARE THE INVOICES THIS GROUP NAMES, matched by invoice number —
 * the only key the two halves of the response share. A number the fee list
 * does not carry is skipped rather than drawn as a blank row.
 *
 * WHAT IS NOT DRAWN, FOR WANT OF DATA, and reported rather than invented:
 *
 *   - "Paying this {unlocks}" (`:301`). `feeLine()` serves no `unlocks`, and
 *     what a fee unlocks is the sentence's whole content.
 *   - The receipt number on a settled card (`rcpt`, `:304`). Not on this wire
 *     either; the card says it is paid without naming the receipt.
 */
export function paymentCards(
  payees: ReceiptPayee[],
  fees: ReceiptFee[],
  short: string | null
): PaymentCard[] {
  const byNumber = new Map(fees.map((fee) => [fee.invoiceNumber, fee]))

  return payees.map((payee) => {
    const lines: PaymentLine[] = []

    for (const number of payee.invoiceNumbers) {
      const fee = byNumber.get(number)

      if (fee === undefined) {
        continue
      }

      lines.push({
        name: fee.name,
        reference: fee.invoiceNumber,
        due: fee.dueDate,
        amount: nairaFromWire(fee.amount),
      })
    }

    const total = nairaFromWire(payee.total)

    return {
      title: paymentTitle(payee, short),
      lines,
      total: total === "" ? "" : `Total ${total}`,
      settled: payee.settled,
      status: payee.settled ? "PAID" : "UNPAID",
      tone: payee.settled ? "var(--good)" : "var(--warn)",
      background: payee.settled ? "var(--good-bg)" : "var(--warn-bg)",
      /*
       * THE BUTTON NAMES THE FIGURE, which is the canvas's "Pay ₦10,000" —
       * and is null once settled, because the card then shows a paid state
       * instead. A total this client cannot read also yields null: a button
       * saying "Pay " is worse than no button, and the student can still
       * reach the bursary.
       */
      payLabel: payee.settled || total === "" ? null : `Pay ${total}`,
    }
  })
}

/**
 * What every payment on this registration comes to.
 *
 * FROM `totalMinor`, WHICH IS THE ONE FIGURE ON THIS WIRE IN KOBO. The
 * grouping serves both — `total` in major units for display and `totalMinor`
 * beside it — and a sum is the one place to prefer the integer: adding
 * decimal strings and rounding at the end is the arithmetic that loses a kobo
 * per line.
 */
export function everythingOwed(payees: ReceiptPayee[]): string {
  const minor = payees.reduce((sum, payee) => sum + payee.totalMinor, 0)

  return naira(minor / 100)
}

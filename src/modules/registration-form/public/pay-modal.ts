import { naira } from "./money"
import type { ReceiptFee } from "./after-submit"
import { DEST_SCHOOL, type ReceiptPayee } from "./payment-cards"
import { PAY_METHODS, type PayMethod } from "./pay-client"

/**
 * THE PAY MODAL — S9B.10, canvas `Registration Form.dc.html:169-180` with its
 * view model at `:313-316`.
 *
 * ===================================================================
 * ONE CLICK IS ONE INVOICE, AND THE CANVAS NEVER HAS TO KNOW THAT
 * ===================================================================
 * The canvas's `pay(slug, subId, dest)` (`regform.js:274-279`) marks EVERY
 * invoice of a payee bucket PAID in one local mutation, so a payee group in
 * its store is either wholly unpaid or wholly paid. Production cannot do
 * that: `payments.invoice_id` is a NOT NULL foreign key, so one payment
 * settles one invoice, and the ruling is one checkout per payee taken
 * sequentially.
 *
 * SO A PART-PAID GROUP IS A STATE THE CANVAS DOES NOT DRAW. `FeePayeeGrouping`
 * serves the group's GROSS total and a single `settled` boolean — no
 * outstanding figure — so a card whose two invoices are half paid would draw
 * "Pay ₦10,000" over ₦3,000 still owed.
 *
 * THE RULE HERE IS THEREFORE: THE MODAL NAMES WHAT THIS CLICK CHARGES. For a
 * group of one invoice — every case the canvas models — that is the group
 * total to the kobo, so the drawn strings are reproduced exactly. For a group
 * of several it names the invoice about to be paid, which cannot overstate.
 *
 * REPORTED to Design: the part-paid payee card, and whether its heading figure
 * should become the outstanding rather than the gross.
 */

/** `:176`, with an ASCII apostrophe exactly as the canvas has it. */
export const PAY_MODAL_HELP =
  "Through the school's payment gateway. Your receipt is emailed to you."

/** `:179`, with U+2026 and not three full stops. */
export const PAY_MODAL_WAITING = "Waiting for your bank…"

/** `:173` — the close glyph is U+2715, and its title is the accessible name. */
export const PAY_MODAL_CLOSE = "✕"
export const PAY_MODAL_CLOSE_TITLE = "Close"

/** The chips, in the canvas's order (`:315`). */
export { PAY_METHODS }
export type { PayMethod }

export type PayTarget = {
  /** The invoice this click pays. */
  invoiceNumber: string
  /** In kobo, which is the unit the grouping does arithmetic in. */
  amountMinor: number
}

/**
 * The invoice a press of this card's button would pay.
 *
 * THE FIRST UNSETTLED ONE, in the order the group names them — which is
 * invoice id order, so the form-stage fee a student was quoted at submit is
 * asked for before an access fee raised the same instant.
 *
 * NULL WHEN THERE IS NOTHING LEFT. A settled group has no target, and neither
 * does a group whose invoice numbers the fee list does not carry — a button
 * that posted a number the server will not find is worse than no button.
 */
export function payTarget(
  payee: ReceiptPayee,
  fees: ReceiptFee[]
): PayTarget | null {
  const byNumber = new Map(fees.map((fee) => [fee.invoiceNumber, fee]))

  for (const number of payee.invoiceNumbers) {
    const fee = byNumber.get(number)

    if (fee === undefined) {
      continue
    }

    /*
     * SETTLED IS THREE STATUSES AND NOT ONE. `InvoiceSettlement::SETTLED` is
     * PAID, WAIVED and CANCELLED — a waived fee is owed by nobody, and
     * offering to pay one would take money for a fee the school forgave.
     */
    if (["PAID", "WAIVED", "CANCELLED"].includes(fee.status)) {
      continue
    }

    const amountMinor = Math.round(Number(fee.amount) * 100)

    if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
      continue
    }

    return { invoiceNumber: fee.invoiceNumber, amountMinor }
  }

  return null
}

/** `:314` — "Pay ₦10,000". */
export function payModalTitle(amountMinor: number): string {
  return `Pay ${naira(amountMinor / 100)}`
}

/**
 * `:314` — who the money goes to.
 *
 * "Qverse Technologies" IN FULL, which is the modal's own spelling; the cards
 * beside it say the same. The comparison is against the WIRE's uppercase
 * `SCHOOL`, not the canvas's lowercase store — the lesson `payment-cards.ts`
 * carries at the head of the file.
 */
export function payModalSub(payee: ReceiptPayee, short: string | null): string {
  const school = (short ?? "").trim()

  if (payee.destination === DEST_SCHOOL) {
    return school === "" ? "To your school directly" : `To ${school} directly`
  }

  return school === ""
    ? "To Qverse Technologies"
    : `To Qverse Technologies for ${school}`
}

/**
 * `:316` — "Pay ₦10,000 by bank transfer".
 *
 * THE METHOD IS LOWER-CASED WHOLE, which is the canvas's own
 * `P.method.toLowerCase()` and makes USSD read "ussd". Lifted rather than
 * corrected: it is Design's copy, and a client that title-cased one of the
 * three would be a second authority on all of them. OPEN WITH DESIGN.
 */
export function payGoLabel(amountMinor: number, method: PayMethod): string {
  const chip = PAY_METHODS.find((each) => each.method === method)

  return `Pay ${naira(amountMinor / 100)} by ${(chip?.label ?? "").toLowerCase()}`
}

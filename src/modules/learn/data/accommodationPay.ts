import type { AcceptOfferMethod } from "@/services/myAccommodationApi"

/**
 * The student pay dialog's copy — both of them, in one module.
 *
 * B80 #2 is the ruling that puts them here together: "The student app's
 * Payments page (and its pay dialog) IS the design for /learn → Payments —
 * you're authorised to build it as drawn and to lift the refusal copy onto it."
 * The two dialogs are one design with three differences, and all three are
 * copy: the sentence a declined payment shows, the sentence a receipt shows,
 * and whether there is a `held` phase at all. Keeping them in one file is what
 * stops the eight strings they share from drifting into two sets of eight.
 *
 * WHAT IS NOT LIFTED. The canvas's two simulation toggles — "Make the next
 * payment fail · canvas-only" and "Bank sends ₦500 short · canvas-only" — are
 * labelled canvas-only in the drawing and are not controls of this product.
 *
 * WHAT HAS NO SOURCE IN THIS REPO, and is therefore withheld rather than
 * guessed. The canvas reads its method chips, its processing-fee line and its
 * test-mode banner from the school's gateway configuration (`QVPay.studentInfo`
 * over B79's `gateway.js`). There is no gateway-config read in this codebase,
 * so: the three drawn chips are offered as the drawn set rather than narrowed
 * to the school's enabled channels, and the fee line and the test-mode banner
 * are not drawn at all. Both are in the slice report.
 */

/** The four phases the drawn dialog has, plus the Payments page's fifth. */
export type PayPhase = "choose" | "failed" | "paused" | "busy" | "done" | "held"

export type PayVariant = "accommodation" | "invoice"

/**
 * The three method chips, with the value `POST /me/offer/accept` takes.
 *
 * GATEWAY is the enum's fourth value and has no chip, as drawn. Nothing on
 * these surfaces sends it.
 */
export const PAY_METHODS: {
  value: AcceptOfferMethod
  label: string
  note: string
}[] = [
  {
    value: "CARD",
    label: "Card",
    note: "Visa, Mastercard or Verve — through the school's payment gateway",
  },
  {
    value: "BANK_TRANSFER",
    label: "Bank transfer",
    note: "A one-time account number, valid for 30 minutes",
  },
  {
    value: "USSD",
    label: "USSD",
    note: "Dial the code from the phone linked to your bank",
  },
]

/** The note under the chips for the chosen method (js:791). */
export function payMethodNote(method: AcceptOfferMethod): string {
  return PAY_METHODS.find((m) => m.value === method)?.note ?? ""
}

/** "Pay ₦180,000", or "Payment received" once it has landed. */
export function payTitle(phase: PayPhase, amount: string): string {
  return phase === "done" ? "Payment received" : `Pay ${amount}`
}

/**
 * The declined-payment box. Two sentences, one per dialog.
 *
 * The accommodation dialog's carries the deadline clause because an offer has
 * one and a student staring at a failed payment needs to know it has not moved.
 * The Payments page's does not, because an invoice has no lapsing deadline to
 * reassure anybody about.
 */
export function payFailedLine(variant: PayVariant): string {
  return variant === "accommodation"
    ? "Your bank declined the payment — nothing was taken. Try again or use another method; the offer deadline hasn't changed."
    : "Your bank declined the payment — nothing was taken. Try again or use another method."
}

/** The receipt line. Each dialog points at where ITS receipt lives. */
export function payDoneLine(variant: PayVariant, reference: string): string {
  return variant === "accommodation"
    ? `Receipt ${reference} — it's in your notifications and on your allocation slip.`
    : `Receipt ${reference} — download it any time from All invoices.`
}

/** The Payments page's fifth phase: the bank sent an amount that does not match. */
export const PAY_HELD_LINE =
  "The amount your bank sent doesn't match the fee, so the bursary is reviewing it. You'll be told whether it's accepted or refunded — don't pay again."

/** The centred line while the gateway has it (SA pay dialog, `busy`). */
export const PAY_BUSY_LINE = "Waiting for your bank…"

/** The test-mode banner, for the day a gateway-config read exists to drive it. */
export const PAY_TEST_MODE_LINE = "Test mode — no real money moves."

/**
 * The paused box's sentence, as B80 #2 ruled it — character for character.
 *
 * IT IS THE SERVER'S SENTENCE FIRST. `PaymentService` refuses a checkout at an
 * institution whose gateway rows are incomplete with
 * `{ message: <this string>, error: { code: "GATEWAY_NOT_CONFIGURED" } }` —
 * `GatewayPayerRefusal::PAYER_PAUSED`, whose own docblock says the two copies
 * must not drift — so the dialog renders what came back and uses this only
 * when the refusal carried no words.
 *
 * It must not be edited to read better. Three things in the line are
 * load-bearing: payments are PAUSED rather than broken, NOTHING WAS CHARGED,
 * and TRY AGAIN LATER, which is the only remedy a student holds.
 */
export const PAY_PAUSED_LINE =
  "Payments are paused — the school's payment setup isn't complete. Nothing was charged; try again later."

/** The code the paused box is keyed on. */
export const GATEWAY_NOT_CONFIGURED = "GATEWAY_NOT_CONFIGURED"

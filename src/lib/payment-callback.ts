/**
 * Returning from the payment gateway (Credo), for both flows that send a
 * payer there: the student fees flow and the admission payments.
 *
 * Credo sends the payer back to the callbackUrl the initiate call gave it,
 * with its own transaction reference appended as `transRef`
 * (docs.credocentral.com/docs/developers/accept-payments, the callback
 * example). Nothing else on that address is documented — no amount — so a
 * callback page reads the reference and nothing more, and the verify call
 * answers the rest. A link this portal builds itself carries our own
 * reference as `reference`; POST /fees/payments/verify/{reference} takes
 * either.
 */

/** The student fees flow's callback page. */
export const STUDENT_FEES_CALLBACK_PATH = "/student/fees/payment/callback"

/** The admission payments' callback page. */
export const ADMISSION_CALLBACK_PATH = "/verify-payments"

/** The one method of URLSearchParams (and Next's useSearchParams()) read here. */
export interface CallbackSearchParams {
  get(name: string): string | null
}

/**
 * The payment reference on a callback address: Credo's `transRef` first,
 * then our own `reference`. A parameter that is present but blank counts as
 * absent, so `?transRef=&reference=PAY-…` still verifies PAY-…. Null when
 * neither carries a value.
 */
export function callbackReference(params: CallbackSearchParams): string | null {
  for (const name of ["transRef", "reference"]) {
    const value = params.get(name)?.trim()
    if (value) return value
  }
  return null
}

/**
 * The absolute callback URL for `path` on this portal's `origin` — the
 * institution's own host, so the payer comes back to the portal they left.
 * Undefined unless the origin is a plain http(s) origin (an opaque "null"
 * origin, or none at all on the server); the initiate call then leaves
 * callbackUrl out and the gateway's own default applies, as before.
 */
export function gatewayCallbackUrl(
  origin: string | null | undefined,
  path: string
): string | undefined {
  if (!origin || !/^https?:\/\/[^/?#\s]+$/i.test(origin)) return undefined
  return origin + path
}

/** gatewayCallbackUrl() for the page this code is running in. */
export function browserCallbackUrl(path: string): string | undefined {
  return gatewayCallbackUrl(
    typeof window === "undefined" ? undefined : window.location.origin,
    path
  )
}

/**
 * POST /fees/payments/verify/{reference} for either reference. The
 * reference comes from the address bar, so it is sent as one encoded path
 * segment: a crafted `?transRef=../../invoices/resolve` must not become a
 * request to a different endpoint.
 */
export function verifyPaymentPath(reference: string): string {
  return `/fees/payments/verify/${encodeURIComponent(reference)}`
}

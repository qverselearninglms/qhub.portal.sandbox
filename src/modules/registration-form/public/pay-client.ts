/**
 * OPENING A CHECKOUT ON ONE INVOICE OF ONE REGISTRATION — S9B.10.
 *
 * ===================================================================
 * THE CAPABILITY IS THE WHOLE OF THE AUTHORISATION
 * ===================================================================
 * The 64-character token the submit response handed back once is what the
 * server resolves to a submission. There is no bearer, no cookie and no
 * account: the endpoint is outside `auth:api` by design, which is the only
 * way a student who has not become a user can pay what they were just
 * quoted.
 *
 * SO THE TOKEN GOES IN THE BODY, NEVER THE URL. A URL lands in browser
 * history, in access logs and in any proxy between here and the server — the
 * same argument the discount-code endpoint is a POST for, and it matters more
 * here, because this secret opens a payment.
 *
 * ===================================================================
 * NO INVOICE ID AND NO AMOUNT ARE SENT
 * ===================================================================
 * The invoice is named by its NUMBER, which the receipt already carries, and
 * the server scopes the lookup to the submission the capability named. The
 * amount is not sent at all: the server charges the full outstanding balance,
 * so there is no number here for anybody to tamper with.
 *
 * ===================================================================
 * ONE CHECKOUT PER INVOICE, WHICH IS THE RULING
 * ===================================================================
 * `payments.invoice_id` is a NOT NULL foreign key, so a payment settles one
 * invoice. A registration owing two payees is two calls, in sequence — the
 * caller walks the payee cards.
 */

/** The three the canvas offers (`Registration Form.dc.html:315`). */
export type PayMethod = "GATEWAY" | "BANK_TRANSFER" | "USSD"

/**
 * What each drawn chip means on the wire.
 *
 * CARD IS `GATEWAY`, because the gateway is what takes a card. The other two
 * open no checkout and are confirmed by the registry later, which is why they
 * come back with a null `checkoutUrl` rather than somewhere to go.
 */
export const PAY_METHODS: { label: string; method: PayMethod }[] = [
  { label: "Card", method: "GATEWAY" },
  { label: "Bank transfer", method: "BANK_TRANSFER" },
  { label: "USSD", method: "USSD" },
]

export type PayOutcome =
  | {
      ok: true
      paymentId: number
      referenceNumber: string
      /** Null for a method that opens no checkout. */
      checkoutUrl: string | null
      /** Major units, as the payment recorded it. */
      amount: string
      currency: string
    }
  | { ok: false; kind: "refused"; code: string; said: string }
  | { ok: false; kind: "unreachable"; said: string }

type Fetcher = typeof fetch

export type PayRequest = {
  reference: string
  token: string
  invoiceNumber: string
  method: PayMethod
  /** Where the gateway returns the payer. Omitted for the offline methods. */
  callbackUrl?: string | null
}

/**
 * THE CATCH-ALL, AND IT IS THE SHAPE B94 §4 ALREADY RULED.
 *
 * NEITHER REFUSAL IS DRAWN. The canvas's whole payment is a
 * `setTimeout(..., 1200)` (`Registration Form.dc.html:317`) with no failure
 * branch at all — no decline, no retry, no timeout, and no sentence for a
 * capability that has expired. So this says what is true of every refusal
 * here and claims nothing more: the payment did not start, and nothing was
 * taken.
 *
 * OPEN WITH DESIGN: `PAY_NOT_ALLOWED`, `NOTHING_TO_PAY`, a declined card, and
 * what a student sees after choosing Bank transfer or USSD — which the canvas
 * offers as chips and then draws only "Waiting for your bank…" (`:179`) for.
 */
export function payRefusalSaid(): string {
  return "We couldn't start this payment. Nothing has been taken — try again, or contact the registry."
}

/**
 * THE BASE URL IS THE CALLER'S, AND IT IS THE FIRST ARGUMENT.
 *
 * Exactly `submitRegistration` and `fetchQuote`'s shape, and not a default
 * computed here: `resolveApiBaseUrl()` reads the browser's own location and
 * must be called with NO argument — passing it one forces the absolute branch
 * and composes a malformed origin. The screens call it once and hand the
 * answer to every client, which is also what makes these testable with no
 * window at all.
 */
export async function payRegistration(
  baseUrl: string,
  slug: string,
  body: PayRequest,
  fetcher: Fetcher = fetch
): Promise<PayOutcome> {
  let response: Awaited<ReturnType<Fetcher>>
  let payload: unknown

  try {
    response = await fetcher(
      `${baseUrl}/registration-form/${encodeURIComponent(slug)}/pay`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          reference: body.reference,
          token: body.token,
          invoiceNumber: body.invoiceNumber,
          method: body.method,
          ...(body.callbackUrl === null || body.callbackUrl === undefined
            ? {}
            : { callbackUrl: body.callbackUrl }),
        }),
      }
    )

    payload = await response.json()
  } catch {
    return { ok: false, kind: "unreachable", said: payRefusalSaid() }
  }

  if (response.ok) {
    const data = (payload as { data?: unknown })?.data

    /*
     * THE ANSWER IS CHECKED, NOT CAST. `paymentId` is the one key a caller
     * cannot do without — it is what a later verify is asked about — and a
     * 200 this client cannot read is not a payment it may tell a student has
     * started.
     */
    if (
      typeof data !== "object" ||
      data === null ||
      typeof (data as { paymentId?: unknown }).paymentId !== "number"
    ) {
      return { ok: false, kind: "unreachable", said: payRefusalSaid() }
    }

    const answer = data as {
      paymentId: number
      referenceNumber?: unknown
      checkoutUrl?: unknown
      amount?: unknown
      currency?: unknown
    }

    return {
      ok: true,
      paymentId: answer.paymentId,
      referenceNumber:
        typeof answer.referenceNumber === "string"
          ? answer.referenceNumber
          : "",
      // NULL AND NOT THE EMPTY STRING for a method that opens none, so a
      // caller testing truthiness and a caller testing null agree.
      checkoutUrl:
        typeof answer.checkoutUrl === "string" && answer.checkoutUrl !== ""
          ? answer.checkoutUrl
          : null,
      amount: typeof answer.amount === "string" ? answer.amount : "",
      currency: typeof answer.currency === "string" ? answer.currency : "NGN",
    }
  }

  const error = (payload as { error?: { code?: unknown } })?.error
  const code =
    typeof error === "object" &&
    error !== null &&
    typeof error.code === "string"
      ? error.code
      : ""

  /*
   * A REFUSAL WITHOUT A TYPED CODE IS NOT A REFUSAL THIS CLIENT UNDERSTANDS.
   * `throttle` answers 429 with the framework's own body and no `error.code`,
   * and so does a 500 — neither is something to tell a student about in the
   * words of a rule.
   */
  return code === ""
    ? { ok: false, kind: "unreachable", said: payRefusalSaid() }
    : { ok: false, kind: "refused", code, said: payRefusalSaid() }
}

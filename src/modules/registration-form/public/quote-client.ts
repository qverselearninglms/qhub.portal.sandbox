import type { Answer } from "../components/field-renderer"
import type { ReceiptPayee } from "./payment-cards"

/**
 * WHAT WILL THIS REGISTRATION COST — S9B.8,
 * `POST /registration-form/{slug}/quote`.
 *
 * ===================================================================
 * ASKED FROM THE BROWSER, LIKE THE SUBMIT
 * ===================================================================
 * The answers it prices on only exist in the browser, and the figure changes
 * as the student answers — so this is a thing the page does, not a thing the
 * server renders once.
 *
 * ===================================================================
 * IT SHARES THE CODE CHECK'S RATE BUDGET
 * ===================================================================
 * Both routes name one limiter — thirty tries per ten minutes per
 * tenant-and-IP — because this endpoint reports whether a code was usable and
 * would otherwise be a second way to enumerate codes. So a caller must not
 * re-quote on every keystroke: it is asked when a step is left and when a
 * code is applied, and a 429 is a real outcome rather than a theoretical one.
 */

/** One fee as the quote lists it. */
export type QuotedFee = {
  feeTypeId: number
  name: string
  /** Major units, as a decimal string — the same unit the submit serves. */
  amount: string
  amountMinor: number
  /** Before adjustments, so Review can show what a discount took off. */
  baseMinor: number
  dueDate: string | null
  stage: string
  destination: string
  adjustments: QuoteAdjustment[]
}

/** One line of the arithmetic between the base and the figure charged. */
export type QuoteAdjustment = {
  kind: string
  label: string
  /** Signed, in minor units: negative takes money off. */
  amountMinor: number
}

export type Quote = {
  /**
   * FALSE IS NOT "NOTHING TO PAY". The server reports it when it cannot work
   * the figures out — today only when the institution has no active academic
   * session, where quoting would UNDERSTATE a per-semester fee rather than
   * refuse. A caller must not draw an empty fee list from it.
   */
  quotable: boolean
  version: number
  /**
   * Whether these figures are this school's own or the standard ones.
   *
   * TRUE UNTIL A BURSARY PUBLISHES ITS TERMS, which is the common case rather
   * than an edge: the contract row is created on demand, so a school that has
   * never opened Billing has none at all. The drawn form says so in warn
   * colour under the fees.
   */
  assumed: boolean
  /**
   * WHAT THE QUOTE WAS PRICED BY — B219 §30.
   *
   * §30's line reads "From {school}'s fee contract v{n} · for a {state}
   * indigene, {faculty}, {level}:", and this is where those three come from.
   * NOT from the answers this client posted: the form is BUILT, so which
   * question is "faculty" is the school's own configuration, resolved
   * server-side through the locked-field ids. A client that picked an answer
   * by guessing its meaning would name the wrong one on any form whose fields
   * were arranged differently.
   *
   * These are also the values AFTER the server dropped any answer a later
   * answer hid, so the line describes the quote rather than the form.
   *
   * NULL on an unquotable answer, and each field nullable within it: a form
   * that asks no faculty question prices without one. §30's "the card is
   * hidden until those answers exist" is decided by looking at these.
   */
  pricedFor: {
    state: string | null
    faculty: string | null
    level: string | null
    programmeType: string | null
  } | null
  fees: QuotedFee[]
  /**
   * The payments these fees add up to, grouped and numbered by the server.
   *
   * NO `invoiceNumbers` AND NO `settled`, which the submit response's payees
   * carry: nothing has been invoiced yet, so there is no number to quote and
   * nothing to have been paid.
   */
  payees: Array<Omit<ReceiptPayee, "invoiceNumbers" | "settled">>
  code: { verdict: string; usable: boolean }
}

export type QuoteOutcome =
  | { ok: true; quote: Quote }
  /** The window closed, or the form was never published — one banner. */
  | { ok: false; kind: "refused"; code: string }
  /** Asked too often. The shared budget makes this reachable. */
  | { ok: false; kind: "too-many"; retryAfterSeconds: number | null }
  | { ok: false; kind: "unreachable" }

type Fetcher = (
  input: string,
  init: { method: string; headers: Record<string, string>; body: string }
) => Promise<{
  ok: boolean
  status: number
  headers?: { get(name: string): string | null }
  json: () => Promise<unknown>
}>

/**
 * Ask what these answers would cost.
 *
 * NO FILES ARE SENT, matching the endpoint: a quote prices on state, faculty,
 * level and programme type, and none of those is an upload. A student should
 * not have to send their admission letter to be told what registering costs.
 */
export async function fetchQuote(
  baseUrl: string,
  slug: string,
  body: { answers: Map<number, Answer>; code: string | null },
  fetcher: Fetcher = fetch
): Promise<QuoteOutcome> {
  const answers: Record<string, Answer> = {}

  for (const [id, value] of body.answers) {
    /*
     * A FILE ANSWER IS A FILENAME HERE, which is what the form holds for an
     * upload — and it is not a pricing dimension, so sending it changes no
     * figure. It travels because dropping it would mean this client deciding
     * which answers matter to a price, which is the server's to decide.
     */
    answers[String(id)] = value
  }

  let response: Awaited<ReturnType<Fetcher>>
  let payload: unknown

  try {
    response = await fetcher(
      `${baseUrl}/registration-form/${encodeURIComponent(slug)}/quote`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          answers,
          ...(body.code === null ? {} : { code: body.code }),
        }),
      }
    )

    if (response.status === 429) {
      const after = response.headers?.get("Retry-After") ?? null

      return {
        ok: false,
        kind: "too-many",
        retryAfterSeconds:
          after === null || Number.isNaN(Number(after)) ? null : Number(after),
      }
    }

    payload = await response.json()
  } catch {
    return { ok: false, kind: "unreachable" }
  }

  if (!response.ok) {
    const error = (payload as { error?: { code?: unknown } })?.error
    const code =
      typeof error === "object" &&
      error !== null &&
      typeof error.code === "string"
        ? error.code
        : ""

    return code === ""
      ? { ok: false, kind: "unreachable" }
      : { ok: false, kind: "refused", code }
  }

  const data = (payload as { data?: unknown })?.data

  /*
   * `quotable` IS THE KEY THIS CANNOT DO WITHOUT, because every other field
   * is meaningless without knowing whether the server could work the figures
   * out at all. A body without it is not a quote.
   */
  if (
    typeof data !== "object" ||
    data === null ||
    typeof (data as { quotable?: unknown }).quotable !== "boolean"
  ) {
    return { ok: false, kind: "unreachable" }
  }

  return { ok: true, quote: data as Quote }
}

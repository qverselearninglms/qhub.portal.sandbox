/**
 * Reading what the API actually said.
 *
 * `apiClient` normalises every failure into an `ApiClientError`, which carries
 * the whole response body on `.data`, and on `.message` the body's top-level
 * `message` when it had one — otherwise the HTTP status text ("Conflict",
 * "Server error (500)"), or for a string body (an HTML error page) the body
 * itself. It is NOT an axios error and has no `.response`.
 *
 * Eleven modules each kept a private copy of this helper that read
 * `error.response.data.message` — a shape `ApiClientError` does not have — so
 * every one of them silently fell through to its generic fallback. The backend
 * has spent a lot of care on refusals that say exactly what went wrong and
 * what to do next ("No per-student rate is agreed for X. Set the negotiated
 * rate on its subscription first."), and none of it was reaching anybody.
 *
 * There is deliberately one copy of this now.
 */

interface ApiErrorShape {
  message?: unknown
  status?: unknown
  data?: {
    message?: unknown
    // The typed envelope, `{ error: { code, message } }` — or, from a few
    // endpoints, the refusal's words as a bare string
    // (`{ success: false, error: "Feature 'x' not found" }`).
    error?: string | ({ code?: unknown } & Record<string, unknown>)
  }
  // Tolerated so a genuine axios error passed in by mistake still resolves,
  // rather than silently falling back the way the old copies did.
  response?: { data?: { message?: unknown } }
}

/** The `{ error: { … } }` envelope, and never a bare string `error`. */
function envelopeOf(
  error: unknown
): ({ code?: unknown } & Record<string, unknown>) | undefined {
  const envelope = (error as ApiErrorShape | null)?.data?.error

  return typeof envelope === "object" && envelope !== null
    ? envelope
    : undefined
}

/**
 * The words a refusal carried: the envelope's message, then the body's
 * top-level `message`, then a bare string `error`. Never the status text.
 */
function apiWords(error: unknown): string | null {
  const said = envelopeOf(error)?.message
  if (typeof said === "string" && said !== "") return said

  const data = (error as ApiErrorShape | null)?.data

  const body = data?.message
  if (typeof body === "string" && body !== "") return body

  const bare = data?.error
  if (typeof bare === "string" && bare !== "") return bare

  return null
}

/**
 * The per-field refusal sentences a validation failure carried, in order.
 *
 * `FeatureFlagController::update` answers 400 with
 * `{ success: false, error: "Dependency validation failed", fieldErrors: { <key>: sentence } }`
 * and THE SENTENCES ARE IN `fieldErrors` — one per switch refused, each
 * composed from the registry's own labels (the paid-add-on, retired,
 * not-released and dependency refusals). The top-level `error` is a
 * developer's summary and is not what a school should read, so `serverWords`
 * is the wrong reader for this envelope: a bare string `error` is one of the
 * places it looks, and it would return "Dependency validation failed".
 *
 * IT LIVES HERE AND NOT AT THE CALL SITE because api-error.test.ts enforces
 * that nothing outside this module reads `error.response?.data` — one place
 * knows the transport's shape, so a client change moves one file. I wrote
 * this inside a component first and that test caught it.
 *
 * Returns [] when the refusal carried no field sentences, so a caller with no
 * drawn failure state of its own reports the hole rather than filling it.
 */
export function fieldSentences(error: unknown): string[] {
  const e = error as
    | { response?: { data?: unknown }; data?: unknown }
    | null
    | undefined

  const body = e?.response?.data ?? e?.data

  const fields = (body as { fieldErrors?: Record<string, unknown> } | null)
    ?.fieldErrors

  return Object.values(fields ?? {}).filter(
    (v): v is string => typeof v === "string" && v !== ""
  )
}

/**
 * The server's own words, or `fallback` when it did not give any.
 *
 * The envelope's message first (`{ error: { code, message } }`), then the
 * body's top-level `message`, then a bare string `error`. An error that
 * reached the server says nothing else worth showing: when the body had no
 * message, `apiClient` put the HTTP status text on `.message` ("Conflict",
 * "Server error (500)"), or a string body such as an HTML error page. Only an
 * error that never reached it — no status — speaks for itself: one of our own
 * (`new Error("Pick a file first")`), or the network's ("Network Error").
 */
export function errorMessage(error: unknown, fallback: string): string {
  return serverWords(error) ?? fallback
}

/**
 * The same words, and NULL when the refusal carried none — for a caller that
 * has no sentence of its own to put there and must not write one.
 *
 * WHY THIS EXISTS. B81 #5 is explicit about the module-off refusals ("the
 * server sends `message` and clients render it VERBATIM; clients never compose
 * their own"), and every refusal in the accommodation tree follows the same
 * envelope. A generic client sentence for a wordless refusal is authored copy:
 * invisible at review, permanent in the product, and never drawn by Design. So
 * a surface whose canvas has no failure state asks for the words, renders them
 * when they are there, and reports the hole when they are not — rather than
 * filling it.
 *
 * `errorMessage` is this function plus a caller-supplied sentence, which is
 * right wherever that sentence is one Design drew for exactly that refusal.
 */
export function serverWords(error: unknown): string | null {
  const e = error as ApiErrorShape | null

  const words = apiWords(error)
  if (words !== null) return words

  const legacy = e?.response?.data?.message
  if (typeof legacy === "string" && legacy !== "") return legacy

  const top = e?.message
  if (
    typeof e?.status !== "number" &&
    typeof top === "string" &&
    top !== "" &&
    top !== "An unexpected error occurred."
  ) {
    return top
  }

  return null
}

/**
 * The typed code from a `{ error: { code } }` envelope, when there is one.
 *
 * Used to tell one refusal apart from another — a moved roll is handled by
 * re-previewing rather than by shouting at the operator.
 */
export function errorCode(error: unknown): string | null {
  const code = envelopeOf(error)?.code

  return typeof code === "string" ? code : null
}

/** The HTTP status, when the failure reached the server at all. */
export function errorStatus(error: unknown): number | null {
  const status = (error as ApiErrorShape | null)?.status

  return typeof status === "number" ? status : null
}

/**
 * Whether a failure never reached the server at all.
 *
 * ===================================================================
 * WHY IT LIVES HERE AND NOT BESIDE THE SENTENCE IT CHOOSES
 * ===================================================================
 * B144 §A1 gives a dropped connection its own words ("Couldn't reach Qverse.
 * Check your connection and try again."), which means something has to tell a
 * dropped connection from a server that answered. That is a question about
 * the error's SHAPE, like `errorStatus` beside it — and this file is the one
 * place allowed to read a failure's `.message`, which the suite next door
 * enforces across the whole tree.
 *
 * ===================================================================
 * A NULL STATUS IS NOT ENOUGH ON ITS OWN
 * ===================================================================
 * It means "no HTTP response", which covers a dropped connection AND our own
 * client-side throws — `new Error("Pick a file first")`, whose words someone
 * wrote to be read. So the axios code decides it (`apiClient.normalizeError`
 * keeps the raw error on `.original`), and the message is only a fallback for
 * the shapes an older call site or a test hands in.
 */
const OFFLINE_CODES = new Set([
  "ERR_NETWORK",
  "ERR_CONNECTION_REFUSED",
  "ERR_INTERNET_DISCONNECTED",
  "ECONNABORTED",
  "ECONNREFUSED",
  "ETIMEDOUT",
])

export function noConnection(error: unknown): boolean {
  if (errorStatus(error) !== null) return false

  const code = (error as { original?: { code?: unknown } } | null)?.original
    ?.code

  if (typeof code === "string" && OFFLINE_CODES.has(code)) return true

  const said = (error as { message?: unknown } | null)?.message

  return (
    said === "Network Error" ||
    (typeof said === "string" && said.startsWith("timeout of "))
  )
}

/** The typed error envelope itself, for callers that need its other fields. */
export function errorEnvelope<T = Record<string, unknown>>(
  error: unknown
): T | null {
  const envelope = envelopeOf(error)

  return envelope === undefined ? null : (envelope as T)
}

/**
 * The words inside a `{ error: { code, message } }` envelope, or `fallback`.
 *
 * Some refusals carry their words only inside the envelope, with no top-level
 * `message`: the Infrastructure tab's INFRASTRUCTURE_REFUSED ("Writes are not
 * enabled for this institution.") and a provisioning resume's
 * PROVISIONING_NOT_RESUMABLE. For those, `apiClient` has nothing to copy onto
 * `.message` and puts the HTTP status text there instead ("Conflict"). This
 * reads the envelope first, then a top-level body message, then a bare string
 * `error`, and never the status text — not even for an error that never
 * reached the server, which `errorMessage()` would let speak.
 */
export function envelopeMessage(error: unknown, fallback: string): string {
  const e = error as ApiErrorShape | null

  const words = apiWords(error)
  if (words !== null) return words

  // A genuine axios error passed in by mistake, tolerated as errorMessage()
  // tolerates it.
  const legacy = (
    e as { response?: { data?: { error?: { message?: unknown } } } } | null
  )?.response?.data?.error?.message
  if (typeof legacy === "string" && legacy !== "") return legacy

  return fallback
}

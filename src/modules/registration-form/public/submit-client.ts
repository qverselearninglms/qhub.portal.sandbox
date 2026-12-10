import type { Answer } from "../components/field-renderer"
import type { AnswerRefusal } from "./answer-check"
import type { SubmissionReceipt } from "./after-submit"
import {
  NOT_PUBLISHED_NOTICE,
  beforeOpeningNotice,
  closedNotice,
} from "./public-form-state"

/**
 * SENDING A REGISTRATION — S9B.9, `POST /registration-form/{slug}/submissions`.
 *
 * ===================================================================
 * FROM THE BROWSER, UNLIKE THE READ
 * ===================================================================
 * The read is server-side so a student never sees the wrong state for a
 * moment. This is the opposite: it is a thing the student DOES, from the page
 * they are on, with answers that only exist in the browser. A server action
 * would mean posting the whole draft to our own server to post it again.
 *
 * ===================================================================
 * THREE KINDS OF NO
 * ===================================================================
 * The endpoint refuses in two shapes and the network in a third, and they are
 * drawn in different places, so they are typed apart here:
 *
 *   - PER FIELD. `ANSWERS_NEED_FIXING` carries `fields`, a LIST of
 *     `{fieldId, code, …operands}`. Each one belongs under its own field, in
 *     the field's error slot (B94 §4's placement), which is where the inline
 *     check already puts the same codes.
 *
 *   - FOR THE WHOLE FORM. The window closed while they were filling it in,
 *     the form was unpublished, or this matric number has already registered.
 *     One banner on the review step (`:130`).
 *
 *   - NEITHER. A timeout or a 500 is not a refusal and must not be drawn as
 *     one: a student told "this form isn't published" because their connection
 *     dropped would give up on a form that is open.
 *
 * ===================================================================
 * THE REFUSAL ENVELOPE IS `error.code`
 * ===================================================================
 * Not a bare `code`: the controller says a bare one "is flattened to the
 * generic status code before it reaches the client, so the wire shape a client
 * asserts on has to be `error.code`".
 */

/** What the submit answered. */
export type SubmitOutcome =
  | { ok: true; receipt: SubmissionReceipt }
  /** Answers to fix, by field id — drawn in each field's own error slot. */
  | { ok: false; kind: "fields"; refusals: Map<number, AnswerRefusal> }
  /** One sentence for the whole form, drawn as a banner on the review step. */
  | { ok: false; kind: "form"; said: string }
  /** The request did not get an answer. */
  | { ok: false; kind: "unreachable" }

type Fetcher = (
  input: string,
  init: {
    method: string
    headers: Record<string, string>
    /**
     * `FormData` as well as a string, because a submission carrying a file
     * goes out as multipart. A test's fake fetcher reads it with
     * `body instanceof FormData` and `.get("files[12]")`.
     */
    body: string | FormData
  }
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>

/** What the banner needs that the refusal's own operands do not carry. */
export type SubmitContext = {
  /** For the closed notice's contact clause. */
  helpEmail: string | null
}

/**
 * Post these answers.
 *
 * `version` IS SENT, which keeps the design's promise that "students part-way
 * through finish on the version they started" (Registration Form
 * Builder.dc.html:290). Without it the endpoint defaults to the live version,
 * so a student who began before a republish would be checked against a form
 * they were never shown.
 *
 * A MAP GOES OUT AS AN OBJECT keyed by field id as a string, which is what
 * `values()` reads: it keeps any numeric key and drops the rest.
 *
 * FILES ARE SENT, as `files[<field id>]` in a multipart body, beside the name
 * in `answers[<field id>]`.
 *
 * THE COMMENT THAT USED TO BE HERE WAS OUT OF DATE, and it was load-bearing:
 * it said uploads were unruled under S9B.11 and so not sent. R11 was ruled by
 * B116 §1 and §3 and the server half shipped — `RegistrationUploadStore`,
 * `RegistrationSubmissionFile`, `ScanRegistrationUpload`, the registry's read
 * routes, and `files` in this very endpoint's own validation. Meanwhile every
 * seeded form carries four required file fields (`RegistrationFormDefaults`
 * seeds `f_photo`, `f_olevel`, `f_birth` and `f_passport`, and a seeded field
 * is required unless it says otherwise), and the server reads a bare name as
 * nothing given. So the form refused its own submission, for every school,
 * with a sentence the student could not act on.
 *
 * MULTIPART ONLY WHEN THERE IS A FILE. A multipart body cannot carry a JSON
 * boolean, and the server says so itself: `ticked()` reads "1", "true" or "on"
 * as the tick "the wire could not carry". That coercion is there for exactly
 * this request, but a form with no file has no reason to need it, so those
 * submissions keep the JSON body they already had.
 */
const hasFile = (answers: Map<number, Answer>): boolean => {
  for (const value of answers.values()) {
    if (value instanceof File) return true
  }

  return false
}

const jsonBody = (
  body: { version: number; code: string | null },
  answers: Record<string, Answer>
): { headers: Record<string, string>; body: string } => ({
  headers: { Accept: "application/json", "Content-Type": "application/json" },
  body: JSON.stringify({
    version: body.version,
    answers,
    ...(body.code === null ? {} : { code: body.code }),
  }),
})

/**
 * The same submission as a multipart body, for a form that carries a file.
 *
 * NO `Content-Type` HEADER. The boundary is part of that header and only the
 * runtime knows it, so setting it by hand produces a body the server cannot
 * split. This is the one request in the client that must leave it off.
 *
 * A FILE SENDS ITS NAME TOO. `answers[id]` carries the name and `files[id]`
 * the bytes, which is what the server documents: "A FILE BEATS A DECLARED
 * ANSWER FOR THE SAME FIELD... the canvas's own submission carries a file's
 * NAME in the answer map, so a faithful client sends both."
 *
 * A boolean goes as "1" or "0" — `ticked()` reads the first as a tick and the
 * second as not one — and a multi-select repeats its key, which is how PHP
 * reads a list.
 */
const multipartBody = (body: {
  version: number
  answers: Map<number, Answer>
  code: string | null
}): { headers: Record<string, string>; body: FormData } => {
  const form = new FormData()

  form.append("version", String(body.version))

  if (body.code !== null) form.append("code", body.code)

  for (const [id, value] of body.answers) {
    if (value instanceof File) {
      form.append(`files[${id}]`, value)
      form.append(`answers[${id}]`, value.name)
      continue
    }

    if (Array.isArray(value)) {
      for (const each of value) form.append(`answers[${id}][]`, each)
      continue
    }

    if (typeof value === "boolean") {
      form.append(`answers[${id}]`, value ? "1" : "0")
      continue
    }

    // null and undefined are left out rather than sent as "null": an absent
    // key is what the server reads as nothing given, and the string would be
    // an answer.
    if (value === null || value === undefined) continue

    form.append(`answers[${id}]`, value)
  }

  return { headers: { Accept: "application/json" }, body: form }
}

export async function submitRegistration(
  baseUrl: string,
  slug: string,
  body: {
    version: number
    answers: Map<number, Answer>
    code: string | null
  },
  context: SubmitContext,
  fetcher: Fetcher = fetch
): Promise<SubmitOutcome> {
  const answers: Record<string, Answer> = {}

  for (const [id, value] of body.answers) {
    answers[String(id)] = value
  }

  const request = hasFile(body.answers)
    ? multipartBody(body)
    : jsonBody(body, answers)

  let response: Awaited<ReturnType<Fetcher>>
  let payload: unknown

  try {
    response = await fetcher(
      `${baseUrl}/registration-form/${encodeURIComponent(slug)}/submissions`,
      { method: "POST", ...request }
    )

    payload = await response.json()
  } catch {
    return { ok: false, kind: "unreachable" }
  }

  if (response.ok) {
    const data = (payload as { data?: unknown })?.data

    /*
     * THE RECEIPT IS CHECKED, not cast. A 201 whose body this client cannot
     * read is not a registration it can show — and `reference` is the one key
     * the done screen cannot do without, since it is what a student quotes to
     * the registry.
     */
    if (
      typeof data !== "object" ||
      data === null ||
      typeof (data as { reference?: unknown }).reference !== "string"
    ) {
      return { ok: false, kind: "unreachable" }
    }

    return { ok: true, receipt: data as SubmissionReceipt }
  }

  const error = (payload as { error?: { code?: unknown } })?.error

  if (typeof error !== "object" || error === null) {
    return { ok: false, kind: "unreachable" }
  }

  const code = typeof error.code === "string" ? error.code : ""

  if (code === "ANSWERS_NEED_FIXING") {
    return { ok: false, kind: "fields", refusals: byField(error) }
  }

  if (code === "") {
    return { ok: false, kind: "unreachable" }
  }

  return {
    ok: false,
    kind: "form",
    said: formRefusalSaid(code, error, context),
  }
}

/**
 * The per-field refusals, keyed by the field they belong to.
 *
 * A LIST ON THE WIRE AND A MAP HERE. The server emits them "in the order the
 * student meets the fields", which is an order the caller already has from the
 * form; what it needs is to look one up by field. A row without a numeric
 * `fieldId` is dropped rather than keyed to NaN, which no field could match.
 */
function byField(error: Record<string, unknown>): Map<number, AnswerRefusal> {
  const refusals = new Map<number, AnswerRefusal>()

  const rows = (error as { fields?: unknown }).fields

  if (!Array.isArray(rows)) {
    return refusals
  }

  for (const row of rows) {
    if (typeof row !== "object" || row === null) {
      continue
    }

    const held = row as { fieldId?: unknown; code?: unknown }
    const id = Number(held.fieldId)

    if (!Number.isInteger(id) || id <= 0 || typeof held.code !== "string") {
      continue
    }

    refusals.set(id, row as AnswerRefusal)
  }

  return refusals
}

/**
 * The banner for a refusal about the whole form.
 *
 * THE THREE WINDOW STATES REUSE THE NOTICE CARDS' OWN SENTENCES, from the
 * operands the refusal carries. They are the same fact stated in a different
 * place: a student who was filling the form in when it closed is being told
 * the thing the closed card tells a student who arrives after. Composing a
 * second set of words for it would be two sentences for one fact.
 *
 * ALREADY_REGISTERED IS DRAWN (`regform.js:260`).
 *
 * AND ANYTHING ELSE GETS B94 §4's CATCH-ALL SHAPE — a sentence that says the
 * submission did not go through and that their answers are safe, which is
 * true of every refusal here: the answers are still on the device.
 */
export function formRefusalSaid(
  code: string,
  operands: Record<string, unknown>,
  context: SubmitContext
): string {
  const day = (key: string): string | null => {
    const value = operands[key]

    return typeof value === "string" ? value : null
  }

  if (code === "ALREADY_REGISTERED") {
    return "A registration with this matric number was already submitted. Contact the registry to change it."
  }

  if (code === "FORM_NOT_PUBLISHED") {
    return `${NOT_PUBLISHED_NOTICE.title}. ${NOT_PUBLISHED_NOTICE.body}`
  }

  if (code === "BEFORE_OPENING") {
    const notice = beforeOpeningNotice(
      day("opensOn"),
      day("closesOn"),
      day("lateUntil")
    )

    return `${notice.title}. ${notice.body}`
  }

  if (code === "CLOSED") {
    const notice = closedNotice(
      day("closesOn"),
      day("lateUntil"),
      context.helpEmail
    )

    return `${notice.title}. ${notice.body}`
  }

  return "This registration didn't go through. Check it and try again — your answers are saved on this device."
}

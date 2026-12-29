import type { Answer } from "../components/field-renderer"
import { FIELDLESS_REFUSALS, type AnswerRefusal } from "./answer-check"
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
    /* A form carrying files goes as `FormData`; every other one as JSON. */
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
 * FILES GO AS MULTIPART, AND ONLY WHEN THERE ARE SOME. The endpoint reads
 * `files` with `$request->file('files')`, keyed by field id, and overwrites
 * that key's answer with the UploadedFile — so a file field's NAME still rides
 * in `answers` (which is what the drawn form holds, and what the answer row
 * keeps) while the bytes arrive beside it.
 *
 * WHY NOT MULTIPART ALWAYS. A multipart body is strings: a ticked consent box
 * goes from `true` to `"true"` and a checkbox list needs `answers[id][]`
 * bracket notation to arrive as an array. Both survive — `ticked()` is
 * `FILTER_VALIDATE_BOOLEAN`, which takes `"true"`, and PHP builds the array
 * from the brackets — but a form with no file fields has nothing to gain from
 * the conversion and everything to lose if one of those coercions is ever
 * tightened. So the JSON path stays exactly as it was and is still what most
 * forms take.
 */
/**
 * The same submission as a multipart body, for a form that carries files.
 *
 * PHP BUILDS THE NESTING FROM THE NAMES, which is why every part is called
 * `answers[<id>]` rather than sent as JSON in one part: `$request->input(
 * 'answers')` then reads the array the framework assembled, exactly as it does
 * on the JSON path. A list answer takes `answers[<id>][]` once per chosen
 * option, which is how PHP is told it is a list and not a repeated scalar —
 * without the brackets only the last option would arrive, and a student who
 * ticked three boxes would have submitted one.
 *
 * A BLANK PART IS NOT A MISSING ONE, and that distinction matters: the
 * validator reads blank as nothing given and refuses a required field, which
 * is the same answer it gives for `null` on the JSON path. Omitting the part
 * instead would make a cleared answer indistinguishable from a field the
 * student never reached.
 */
function multipartBody({
  version,
  answers,
  files,
  code,
}: {
  version: number
  answers: Record<string, Answer>
  files: Map<number, File>
  code: string | null
}): FormData {
  const form = new FormData()

  form.append("version", String(version))

  if (code !== null) {
    form.append("code", code)
  }

  for (const [id, value] of Object.entries(answers)) {
    if (Array.isArray(value)) {
      for (const one of value) {
        form.append(`answers[${id}][]`, String(one))
      }

      continue
    }

    if (value === null || value === undefined) {
      form.append(`answers[${id}]`, "")

      continue
    }

    form.append(`answers[${id}]`, String(value))
  }

  for (const [id, file] of files) {
    form.append(`files[${id}]`, file, file.name)
  }

  return form
}

export async function submitRegistration(
  baseUrl: string,
  slug: string,
  body: {
    version: number
    answers: Map<number, Answer>
    files?: Map<number, File>
    code: string | null
  },
  context: SubmitContext,
  fetcher: Fetcher = fetch
): Promise<SubmitOutcome> {
  return postAnswers(
    `${baseUrl}/registration-form/${encodeURIComponent(slug)}/submissions`,
    body,
    context,
    fetcher,
    {}
  )
}

/**
 * THE ANSWERS, POSTED — shared by the registration form and the admission
 * application, which differ only in where they post and who they post as.
 *
 * ⚠ EXTRACTED RATHER THAN COPIED, because every branch below is a sentence
 * somebody reads. `ANSWERS_NEED_FIXING` paints the per-field lines, a named
 * code paints the form-wide banner, and anything else paints "we couldn't
 * reach the registry" — and an application that duplicated this would drift
 * into saying something different about the same refusal.
 *
 * @param headers Extra request headers. The application sends the applicant's
 *   bearer token here; the public registration form sends none at all, which
 *   is the whole difference between the two callers.
 */
async function postAnswers(
  url: string,
  body: {
    version: number
    answers: Map<number, Answer>
    files?: Map<number, File>
    code: string | null
  },
  context: SubmitContext,
  fetcher: Fetcher,
  headers: Record<string, string>
): Promise<SubmitOutcome> {
  const answers: Record<string, Answer> = {}

  for (const [id, value] of body.answers) {
    answers[String(id)] = value
  }

  const files = body.files ?? new Map<number, File>()

  let response: Awaited<ReturnType<Fetcher>>
  let payload: unknown

  try {
    response = await fetcher(
      url,
      files.size === 0
        ? {
            method: "POST",
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json",
              ...headers,
            },
            body: JSON.stringify({
              version: body.version,
              answers,
              ...(body.code === null ? {} : { code: body.code }),
            }),
          }
        : {
            method: "POST",
            /* NO `Content-Type`: the boundary is the body's, and naming the
               type here without it makes the parts unparseable. */
            headers: { Accept: "application/json", ...headers },
            body: multipartBody({
              version: body.version,
              answers,
              files,
              code: body.code,
            }),
          }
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
 * THE ADMISSION APPLICATION, SUBMITTED — B209 §5, stage 4.
 *
 * ===================================================================
 * ⚠ NO DISCOUNT CODE, AND THAT IS NOT AN OMISSION
 * ===================================================================
 * `code: null`, always. An application raises no fees — the renderer draws no
 * fee box on `kind === "apply"` — so there is no price for a code to come off.
 * Sending one would also spend the discount-code check's rate budget, which
 * the quote endpoint shares: thirty tries per ten minutes per tenant-and-IP,
 * and an applicant has no use for any of them.
 *
 * ===================================================================
 * POSTED AS THE APPLICANT, NOT ANONYMOUSLY
 * ===================================================================
 * B213 §1A: "the application never answers a public address". The server knows
 * who is applying from the token rather than from a matric number typed into
 * the form, which is why an application has no matric field (§1B drops it from
 * the locked set) and why this takes a token where `submitRegistration` takes
 * a slug.
 */
export async function submitApplication(
  baseUrl: string,
  token: string,
  body: {
    version: number
    answers: Map<number, Answer>
    files?: Map<number, File>
  },
  context: SubmitContext,
  fetcher: Fetcher = fetch
): Promise<SubmitOutcome> {
  return postAnswers(
    `${baseUrl}/admissions/applications/form`,
    { ...body, code: null },
    context,
    fetcher,
    { Authorization: `Bearer ${token}` }
  )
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

  /*
   * ===================================================================
   * THE TWO B224 REFUSALS THE SERVER RAISES WITHOUT A FIELD — ask 3, ask 4
   * ===================================================================
   * Both of these have a RULED sentence, and both arrive here rather than in
   * the per-field map, so without this clause the applicant reads the
   * catch-all below instead of the sentence Design wrote.
   *
   * WHY THEY ARRIVE HERE AND NOT PER FIELD. They are thrown by the mapper,
   * not raised by the validator: `ApplicationFromSubmission::semester()`
   * throws START_TERM_NOT_IN_SESSION and `fromVocabulary()` throws
   * MODE_OF_STUDY_NOT_OFFERED, both bare — the write runs AFTER the submission
   * is stored, so there is no per-field refusal pass left to raise them into.
   * The sentences were added to the per-field table on the assumption they
   * would come through it; they cannot.
   *
   * ⚠ THE SENTENCE IS SHARED, NOT COPIED. `FIELDLESS_REFUSALS` is the one
   * place either sentence is written, and `said()` reads the same constants;
   * composing a second copy here is how the two drift and how a Design
   * revision lands in only one of them.
   *
   * THE BANNER IS THE RIGHT PLACE FOR THEM EITHER WAY. Neither names a field
   * the applicant can go back and fix on its own: the mode and the start term
   * both refuse because the SCHOOL's calendar or programme list changed under
   * a form the applicant already had open.
   */
  if (
    code === "MODE_OF_STUDY_NOT_OFFERED" ||
    code === "START_TERM_NOT_IN_SESSION"
  ) {
    return FIELDLESS_REFUSALS[code]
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

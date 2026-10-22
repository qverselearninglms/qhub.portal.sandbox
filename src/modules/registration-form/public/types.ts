/**
 * THE STUDENT'S VIEW OF A PUBLISHED FORM, as `GET /registration-form/{slug}`
 * answers it — the SINGULAR prefix, which is the student's and needs no
 * token. The registrar's plural `/registration-forms` is a different API and
 * is typed in `../types`.
 *
 * ===================================================================
 * FOUR STATES, AND ONLY ONE OF THEM CARRIES QUESTIONS
 * ===================================================================
 * `PublicRegistrationForm` declares them (`STATE_OPEN`, `STATE_NOT_PUBLISHED`,
 * `STATE_BEFORE_OPENING`, `STATE_CLOSED`) and returns early for three of
 * them: "if ($state !== self::STATE_OPEN) { return $out; }". So `steps` and
 * `consent` exist on OPEN and on nothing else, and NOT_PUBLISHED is a single
 * key — no school, no brand, no dates.
 *
 * MODELLED AS A DISCRIMINATED UNION rather than one shape with everything
 * optional, because the server's shapes genuinely differ and the difference
 * is the point: a caller that reads `steps` must have proved it is looking at
 * an open form, and a caller that reads `school` must have proved the form is
 * published at all. One wide optional shape would let both read `undefined`
 * and render a blank.
 *
 * WHY NOT_PUBLISHED CARRIES NOTHING is the server's own decision, quoted:
 * "reading a title or a welcome paragraph out of it would put an unpublished
 * edit at a public address". That is also why the drawn branded header cannot
 * be rendered over that card — see `public-form-state.ts`.
 */

/** The five brand keys the public read is allowed to serve. */
export type PublicBrand = {
  color: string | null
  logo: string | null
  logoUrl: string | null
  title: string | null
  intro: string | null
}

/** The window and the session, which every published state carries. */
export type PublicSettings = {
  session: string | null
  /** A date-only ISO day, or null. */
  opensOn: string | null
  closesOn: string | null
  /** How long the form stays open after closing — a form setting (B93 §2). */
  lateUntil: string | null
}

/** What every published state carries, whatever the window says. */
type Published = {
  version: number
  school: string | null
  short: string | null
  brand: PublicBrand
  /** A fact, not the sentence drawn from it. */
  late: boolean
  settings: PublicSettings
  footer: string | null
}

/**
 * A field as the student's form is served it.
 *
 * DELIBERATELY NOT REDECLARED. `publicField()` emits the draft field's keys
 * minus four the student has no use for — `lockedBadge`, `lockedReason`,
 * `optionsPinned` and `condition.fieldLabel` — and no key the draft lacks, so
 * the public shape is a strict SUBSET. `RenderableField` is already typed
 * against that subset, which is what lets one renderer serve both the
 * registrar's preview and this form; see `components/field-renderer.ts`,
 * whose docblock says so, and whose claim is now verified field-by-field.
 */
export type { RenderableField as PublicField } from "../components/field-renderer"

export type PublicStep = {
  id: number
  position: number
  title: string
  description: string | null
  fields: import("../components/field-renderer").RenderableField[]
}

/** The form a student can actually fill in. */
export type PublicFormOpen = Published & {
  state: "OPEN"
  /** The format a matric number must take, and an example of it. */
  matricPattern: string | null
  matricExample: string | null
  afterSubmitMessage: string | null
  steps: PublicStep[]
  /** The agreement, which sits outside the steps. */
  consent: import("../components/field-renderer").RenderableField | null
}

/** Published, but the window has not opened. */
export type PublicFormBeforeOpening = Published & { state: "BEFORE_OPENING" }

/** Published, and the window — including any late window — has passed. */
export type PublicFormClosed = Published & { state: "CLOSED" }

/**
 * Nothing has ever been published at this address.
 *
 * ONE KEY, which is the server's whole answer. See the docblock above for
 * why it refuses to serve branding here.
 */
export type PublicFormNotPublished = { state: "NOT_PUBLISHED" }

export type PublicForm =
  | PublicFormOpen
  | PublicFormBeforeOpening
  | PublicFormClosed
  | PublicFormNotPublished

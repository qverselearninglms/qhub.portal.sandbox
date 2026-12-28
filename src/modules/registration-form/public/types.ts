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

/**
 * The six brand keys the public read is allowed to serve.
 *
 * TAKEN FROM `publicBrand()`, KEY BY KEY, and not from the canvas's own brand
 * map — which is where an earlier version of this file got them, and got two
 * wrong. The canvas reads `B.intro` and `B.contact`; the server serves
 * `welcome` and `helpEmail`. A canvas is the spec for the WORDS; the server is
 * the spec for the DATA.
 *
 * `logoUrl` IS DERIVED AND `logo` IS STORED. The snapshot freezes a path at
 * publish time and the URL is resolved on every read, "which is what keeps a
 * published form's logo working across a change of APP_URL or of storage
 * disk".
 */
export type PublicBrand = {
  color: string | null
  logo: string | null
  logoUrl: string | null
  title: string | null
  welcome: string | null
  /** The registry's help address, which the closed notice prints. */
  helpEmail: string | null
}

/** The window and the session, which every published state carries. */
export type PublicSettings = {
  session: string | null
  /** A date-only ISO day, or null. */
  opensOn: string | null
  closesOn: string | null
  /** How long the form stays open after closing — a form setting (B93 §2). */
  lateUntil: string | null

  /**
   * The school's semesters for this session — B223 §4.
   *
   * OPTIONAL, and absent is not the same as empty: the server sends the key
   * only when a field on this form is fed by the calendar, and sends it as an
   * empty list when the session matches no calendar row. Both draw the field
   * with no options; neither may break the page.
   *
   * `{ id, name }` because the application stores the semester, not its name.
   */
  semesters?: Array<{ id: number; name: string }>
}

/** What every published state carries, whatever the window says. */
type Published = {
  version: number

  /**
   * Which of the two forms this is — B209 §1: "register" or "apply".
   *
   * ⚠ THE TWO DIFFER IN WHAT THEY DO, not only in wording. An apply form draws
   * no fee box and raises no fees on submit — the fee, where a school charges
   * one, is paid at the admission hub's Pay step before the form opens — where
   * a register form submits into a payment step. A screen that guessed would
   * either hide a fee a student owes or ask an applicant to pay twice.
   *
   * ON `Published` RATHER THAN THE OPEN STATE, because the server serves it
   * with every published state, not only OPEN.
   *
   * Optional, and absent means "register": that is what every row in
   * production carries today and what a response cached from before this
   * deploy means.
   */
  kind?: string
  school: string | null
  short: string | null
  /**
   * NULLABLE, because `publicBrand()` answers null for a snapshot whose
   * `brand` is not an array — a published version old enough to predate the
   * brand map, or one written without it. A caller drawing the header has to
   * prove there is something to draw it from.
   */
  brand: PublicBrand | null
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

/**
 * The three settings an OPEN form carries and the others do not.
 *
 * UNDER `settings`, WHICH IS WHERE THE SERVER PUTS THEM — "$out['settings']
 * ['matricPattern']", added after the not-open states have already returned.
 * An earlier version of this file declared them at the top level, which would
 * have read `undefined` for all three: no matric format in the refusal, and no
 * registrar's message on the done screen.
 */
export type PublicOpenSettings = PublicSettings & {
  /** The format a matric number must take, and an example of it. */
  matricPattern: string | null
  matricExample: string | null
  /** The only copy the done screen shows that is the registrar's own. */
  afterSubmitMessage: string | null
}

/**
 * One open programme's faculty and type — B167 §4.
 *
 * Both nullable, and the faculty's null is the one that happens: a
 * programme's faculty is derived through `department->faculty`, and
 * `department_id` is nullable, so a programme created without a department
 * has none. The student's select drops it once a faculty is answered, which
 * is what `programmes.js:33` does with it.
 */
export type ProgrammeFacet = {
  faculty: string | null
  type: string | null
}

/** The form a student can actually fill in. */
export type PublicFormOpen = Published & {
  state: "OPEN"
  settings: PublicOpenSettings
  steps: PublicStep[]
  /** The agreement, which sits outside the steps. */
  consent: import("../components/field-renderer").RenderableField | null

  /**
   * Each OPEN programme's faculty and type, keyed by its name — B167 §4.
   *
   * The programme field's options are the names, and the select narrows them
   * by the faculty and programme-type answers before it; a name cannot be
   * filtered on its own.
   *
   * AN EMPTY OBJECT FOR A FORM PUBLISHED BEFORE THE KEY EXISTED. The server
   * answers `{}` rather than null or a missing key, so there is one shape to
   * read and "no facets" means the same as "no programme has one" — the
   * frozen option list is offered whole and nothing is hidden. Declared
   * optional anyway, because a cached response from before this deploy is a
   * real thing a browser can be holding.
   */
  programmeFacets?: Record<string, ProgrammeFacet>

  /**
   * The subjects and grades a results grid is drawn from — B209 §5.
   *
   * NULL WHEN THE FORM HAS NO GRID, which is a form telling you it has nothing
   * to draw rather than a server that cannot. The key is served either way:
   * absent means a server older than B209, and a client that has to tell those
   * apart reads the key rather than its value.
   *
   * ⚠ THE SUBJECTS HAVE NO CLIENT-SIDE FALLBACK, deliberately. The grades do,
   * because nine ranked grades are stable and a missing strip would stop the
   * grid dead. Thirty-six subjects are not: a stale copy would offer one the
   * server does not hold, which is chosen, submitted, and refused against a
   * list the applicant was never shown.
   *
   * Optional for the same reason as `programmeFacets`: a response cached from
   * before this deploy is a real thing a browser can be holding.
   */
  examReference?: {
    subjects: string[]
    grades: string[]
  } | null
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

/**
 * THE REGISTRATION-FORM BUILDER'S DRAFT, as `GET /registration-forms/draft`
 * answers it — Phase 9, S9A.1.
 *
 * ===================================================================
 * A TENANT SURFACE, NOT A CONSOLE ONE
 * ===================================================================
 * The build order heads 9A "builder console screen" and the canvas draws a
 * console breadcrumb, but every one of the twenty-one shipped builder routes
 * is TENANT-host, mounted under `auth:api` and gated in-controller on
 * `admissions.manage` (`GuardsTheRegistry::PERMISSION`). The console cannot
 * reach them: `ResolveTenant` unbinds the tenant connection on the platform
 * host by design, so `RegistrationFormDefaults::forInstitution()` cannot run
 * there at all, and `routes/api/platform.php` carries no registration-form
 * route among its eighty-four tenant subpaths.
 *
 * The console's own admission-list route states the principle in its
 * docblock: "the registrar owns that list, and the two writing verbs stay on
 * the tenant host where the registrar is." The form is the same registrar's
 * tool. The canvas's console chrome is suppressed under `embed=1`, which is
 * how the console mounts it, so the canvas was built to sit in either host.
 *
 * ===================================================================
 * TYPE-GATED KEYS ARE ABSENT, NOT NULL
 * ===================================================================
 * `RegistrationFormSnapshot` prunes a field's rule keys by type rather than
 * emitting them wholesale — "Pruned by type rather than emitted wholesale".
 * So a SHORT_ANSWER field has no `options` key at all, rather than
 * `options: null`. Every pruned key is therefore optional here, and code that
 * reads one must test for its presence and not for its emptiness.
 */

/** A field's rule keys, each present only for the types that take it. */
export type RegistrationFieldRules = {
  placeholder?: string | null
  options?: string[]
  minLength?: number | null
  maxLength?: number | null
  /**
   * STRINGS, NOT NUMBERS. The columns are `string('min_value', 40)` and
   * `string('max_value', 40)`, and the snapshot's own docblock says these are
   * "the strings the registrar typed, not floats".
   *
   * NUMBER FIELDS ONLY. An earlier version of this comment said a date bound
   * shared the pair — that is WRONG: `FieldPalette::takesNumberBounds()` is
   * `$type === self::NUMBER`, so a date field carries neither key on the
   * wire even though it shares the columns.
   */
  min?: string | null
  max?: string | null
  accept?: string[]
  maxMB?: number | null
}

/** One field on a step. */
export type RegistrationField = RegistrationFieldRules & {
  id: number
  position: number
  type: string
  label: string
  help: string | null
  required: boolean
  /** The locked-field key, or null for a field the registrar added. */
  locked: string | null
  lockedBadge: string | null
  lockedReason: string | null
  optionsPinned: boolean

  /**
   * Where a select's options come from, when not from this form — B223 §4.
   *
   * `"semesters"` means the school's academic calendar fills it: the field
   * carries no options of its own and the registrar cannot type any. `null` is
   * every other field.
   *
   * NOT THE SAME AS `optionsPinned`, which is about the FEE CONTRACT's rule
   * dimensions — faculty, level, programme type. Both mean "not the
   * registrar's list", and they are different lists from different places, so
   * the inspector draws a different sentence for each.
   */
  source?: string | null
  condition: null | {
    fieldId: number
    fieldLabel: string | null
    op: string
    value: string | null
  }

  /*
   * B209'S TWO COMPOSITE TYPES. All optional, because a response cached from
   * before this deploy is a real thing a browser can be holding — the same
   * reason `programmeFacets` is optional on the draft.
   *
   * `subFields` holds a group's own questions. They are RegistrationFields
   * themselves, which is what lets the inspector and the renderer reuse every
   * control they already have for a plain field — but they carry no step and
   * never appear in a step's own `fields`.
   */
  itemLabel?: string | null
  minItems?: number | null
  maxItems?: number | null
  subFields?: RegistrationField[]

  exams?: string[]
  sittings?: number | null
  credit?: string | null
  minCredits?: number | null
  mustSubjects?: string[]
}

/**
 * One step. `id` is a number for a stored step and the literal "review" for
 * the appended Review & submit step, which is not a row and is never
 * editable.
 */
export type RegistrationStep = {
  id: number | "review"
  position: number
  title: string
  description: string | null
  editable: boolean
  fields: RegistrationField[]
}

export type RegistrationBrand = {
  color: string
  /**
   * THE STORED PATH, which is not an address and is not what you render.
   *
   * The column holds a path and a published version freezes it, because an
   * absolute URL baked at publish time is wrong for ever after the
   * deployment's storage address changes — and a published version cannot be
   * migrated. `logoUrl` beside it is derived at read time and is what every
   * reader draws.
   */
  logo: string | null
  /** The address the stored logo is served at, derived by the API. */
  logoUrl: string | null
  title: string
  welcome: string
  helpEmail: string
}

export type RegistrationSettings = {
  /**
   * The session's NAME, as the registrar reads it.
   *
   * ⚠ NO LONGER THE ONE THE FORM IS FOR — `sessionId` is, since B224 ask 4.
   * This stays as the readable copy (and as what a form published before the
   * column existed carries), exactly as `semesters` keeps a name beside each
   * id. Written by the SERVER from the chosen row, never sent from here: a
   * client that posted the pair could put a name on one session's id.
   */
  session: string

  /**
   * The academic session this form is for — B224 ask 4.
   *
   * THIS IS WHAT AN APPLICATION IS FILED UNDER. `admission_applications`
   * has a real `session_id` with a foreign key, and before this the form
   * carried only a typed string — so a session with a typo in it resolved to
   * nothing and the semesters dropdown came back empty with no sign of why.
   *
   * NULLABLE, because a form built before b224 has none and publishing it is
   * now gated on choosing one. Null is "not chosen yet", which the publish
   * card says out loud rather than this tab guessing at.
   */
  sessionId?: number | null
  opensOn: string | null
  closesOn: string | null
  lateUntil: string | null
  matricPattern: string
  /** Derived from the pattern at read time, never stored. */
  matricExample: string
  admissionCheck: boolean
  oneSubmissionPerMatric: boolean
  indigeneState: string
  afterSubmitMessage: string
  /**
   * The NAMES of the fees raised on submit — B222 §9.
   *
   * Names only. The registrar has no applicant to price for, so the card that
   * used to draw a contract line and amounts for a sample student now names
   * the fees and sends the pricing to the applicant's own Review step.
   *
   * OPTIONAL, because a version published before the key existed has no entry
   * at all and every reader must treat that as "none named" rather than
   * crashing on an undefined map.
   */
  feesOnSubmit?: string[]

  /**
   * The school's semesters for this session — B223 §4.
   *
   * Served ONLY when a field on the form is fed by the calendar, so a form
   * without one pays no lookup; absent and empty therefore mean different
   * things, and both render the field empty rather than breaking the page.
   *
   * `{ id, name }` BECAUSE THE APPLICATION STORES THE SEMESTER, not its name:
   * the option's value is the id and the name is only what the applicant
   * reads. §4 is explicit that a renamed semester must not orphan an
   * application that chose it.
   */
  semesters?: Array<{ id: number; name: string }>

  /**
   * THE SCHOOL'S ACADEMIC SESSIONS, for the Session select — B224 ask 4.2.
   *
   * ⚠ SERVED WITH THE DRAFT RATHER THAN FETCHED, for the reason `semesters` is:
   * this form answers on TWO hosts, the school's own portal and the platform
   * console, and `/academic-calendar/sessions` is the portal's route alone. A
   * client fetching it directly would work for a registrar and 404 for a Qverse
   * operator standing the school up — which is the reading B143 §5 forbids,
   * since a 404 here draws as an empty list and an empty list reads as "this
   * school has no sessions".
   *
   * OPTIONAL, because a version published before the key existed has none; see
   * `sessionOptions`, which treats absent as "keep the one the form has".
   */
  sessions?: Array<{ id: number; name: string }>
}

export type RegistrationDraft = {
  slug: string
  school: string
  short: string
  brand: RegistrationBrand
  settings: RegistrationSettings
  steps: RegistrationStep[]
  /** The consent field, which sits outside the steps. */
  consent: RegistrationField | null
  footer: { notice: string }

  /**
   * Each OPEN programme's faculty and type, keyed by its name — B167 §4.
   *
   * ON THE DRAFT READ AS WELL AS THE PUBLISHED ONE, because the draft read
   * and the snapshot are built by the same `RegistrationFormSnapshot::build()`
   * — so the preview can filter the programme list exactly as the student's
   * form does. That is the preview's whole purpose: "a preview exists to catch
   * a form that renders wrongly", and a preview that offered every programme
   * where the student sees one faculty's would be the surface hiding the thing
   * it was built to reveal.
   *
   * Optional for the same reason as on `PublicFormOpen`: a response cached
   * from before this deploy is a real thing a browser can be holding.
   */
  programmeFacets?: Record<
    string,
    { faculty: string | null; type: string | null }
  >

  /*
   * THE LISTS B209'S TWO PANELS ARE BUILT FROM, served beside the palette.
   *
   * ⚠ WITHOUT THEM NEITHER PANEL HAS A SOURCE and a grid cannot be configured
   * at all: the palette says a type "takesExams", not which exams. Holding a
   * copy here instead would be a second list to disagree with the server's —
   * and since the server measures the required subjects against its own, a
   * subject offered here but absent there would be chosen, saved, and then
   * refused on publish.
   *
   * No grades: the builder sets the credit from a closed strip of three and
   * never shows a grade. The applicant's form draws those, from the public
   * payload's own `examReference`.
   */
  examReference?: { exams: string[]; subjects: string[] }
}

/**
 * One palette row — what a field type may be given.
 *
 * NINE CAPABILITY FLAGS, NOT SIX. The first version of this type carried six
 * and silently dropped `takesRequired`, `takesCondition` and
 * `canBeConditionSource`, which the controller has always sent. The inspector
 * cannot gate its Required switch or its conditional control without them, so
 * the omission would have surfaced as two controls offered on field types
 * that refuse them.
 *
 * THE API SERVES NO LABELS, by explicit decision: "the labels are drawn copy
 * and belong in the builder; what the API owes it is the set of type keys and
 * what each one accepts, so the inspector and the writes cannot disagree about
 * whether a dropdown has a placeholder."
 */
export type RegistrationPaletteRow = {
  type: string
  addable: boolean
  takesOptions: boolean
  takesPlaceholder: boolean
  takesLengthBounds: boolean
  takesNumberBounds: boolean
  takesFileRules: boolean
  takesRequired: boolean
  takesCondition: boolean
  canBeConditionSource: boolean

  /*
   * B209'S TWO COMPOSITE TYPES, each flag answering a different question the
   * inspector asks. `repeats` is "does it hold a list of entries", which
   * decides the item noun and the entry bounds; `holdsSubFields` is "does it
   * hold questions of its own", which decides the sub-question editor; and
   * `takesExams` is the grid's five attributes. They are separate because a
   * grid repeats WITHOUT holding sub-questions — its rows are subjects, not
   * questions a registrar wrote.
   */
  repeats: boolean
  holdsSubFields: boolean
  takesExams: boolean
}

/**
 * One of the eleven locked fields, as the API serves it.
 *
 * NO `label`. The first version of this type declared one and the server has
 * never sent it — `lockedFields()` answers `key`, `badge`, `reason`,
 * `usedForFees` and `optionsPinned`. That matters beyond this type: B94 §3's
 * LOCKED_FIELD_MISSING sentence interpolates `{label}`, and there is no
 * key-to-label map anywhere in the API, so the sentence cannot be composed
 * from what the wire carries. Escalated rather than hard-coded here.
 */
export type RegistrationLockedField = {
  key: string
  badge: string | null
  reason: string | null
  usedForFees: boolean
  optionsPinned: boolean
}

/**
 * One checklist entry. The API serves codes and operands; the surface draws
 * the words.
 *
 * NO `severity` FIELD. The first version of this type carried one, and the
 * API has never sent it — severity is expressed by WHICH LIST the entry is
 * in, and `RegistrationFormChecklist` names the three lists as constants for
 * that purpose. An entry is `{ code, context }` and nothing else.
 */
export type RegistrationChecklistEntry = {
  code: string
  context?: Record<string, unknown>
}

/**
 * The checklist, as every builder endpoint answers it.
 *
 * AN OBJECT OF THREE LISTS AND A VERDICT, not a flat array. The first version
 * of this type declared `RegistrationChecklistEntry[]`, which is not a shape
 * the API produces anywhere — and because S9A.1's own tests fabricated the
 * response rather than fixturing it from a real payload, nothing caught it.
 * All four step writes and every field write return this, so the error would
 * have surfaced on the first write slice.
 *
 * `canPublish` IS THE PUBLISHER'S OWN LINE: it is `blocks === []`, and
 * `RegistrationFormChecklist` calls it "the one line the publisher reads".
 */
export type RegistrationChecklist = {
  blocks: RegistrationChecklistEntry[]
  warns: RegistrationChecklistEntry[]
  informs: RegistrationChecklistEntry[]
  canPublish: boolean
}

/** `GET /registration-forms/draft`, whole. */
export type RegistrationFormDraftRead = {
  draft: RegistrationDraft
  palette: RegistrationPaletteRow[]
  lockedFields: RegistrationLockedField[]
  checklist: RegistrationChecklist
}

/**
 * What a WRITE answers — narrower than the draft read.
 *
 * `{ draft, checklist }` ONLY: no palette and no locked fields, because
 * neither can change as a result of a write. A client that re-set its whole
 * cache from a write response would blank both.
 */
export type RegistrationFormWriteRead = {
  draft: RegistrationDraft
  checklist: RegistrationChecklist
}

/**
 * What the shell needs from `GET /registration-forms/versions` — the live
 * version number and the public address.
 *
 * THE ADDRESS IS THE SERVER'S AND IS NOT COMPOSED HERE. It is built from
 * `Tenant::hostLabel()`, which normalises a slug into a hostname label, so a
 * client that joined `slug` to the suffix itself would be wrong for every
 * institution whose slug needs normalising (`fed_poly` is reachable at
 * `fed-poly`).
 */
/**
 * One published version, as `GET /registration-forms/versions` lists it.
 *
 * `live` AND NOT `isLive`. The controller emits `'live' => $isLive`, and the
 * first version of the service's inline type said `isLive?: boolean` — unused,
 * so it broke nothing, but it would have read `undefined` the moment anything
 * drew the badge from it.
 *
 * `stepCount` INCLUDES the appended Review & submit step, which is correct
 * about the snapshot it describes and is not what a registrar counts. The
 * subtraction is the reader's (see `versionLine`).
 *
 * `publishedByName` is SNAPSHOTTED at publish time, so a renamed or departed
 * admin does not change what a frozen version says about who published it.
 * Null beside an id means a row written before that column existed.
 */
export type RegistrationVersionRow = {
  version: number
  live: boolean
  publishedAt: string | null
  publishedBy: number | null
  publishedByName: string | null
  stepCount: number
  fieldCount: number
}

export type RegistrationVersionsRead = {
  /** 0 when nothing has been published. */
  liveVersion: number
  publicUrl: string
  /** The recent versions, newest first — the endpoint caps the list. */
  rows: RegistrationVersionRow[]
}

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
   * "the strings the registrar typed, not floats" — a date bound and a
   * numeric bound share the pair.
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
  condition: null | {
    fieldId: number
    fieldLabel: string | null
    op: string
    value: string | null
  }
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
  logo: string | null
  title: string
  welcome: string
  helpEmail: string
}

export type RegistrationSettings = {
  session: string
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
}

/** One palette row — what a field type may be given. */
export type RegistrationPaletteRow = {
  type: string
  addable: boolean
  takesOptions: boolean
  takesPlaceholder: boolean
  takesLengthBounds: boolean
  takesNumberBounds: boolean
  takesFileRules: boolean
}

export type RegistrationLockedField = {
  key: string
  label: string
  badge: string | null
  reason: string | null
}

/** One checklist entry. The API serves codes; the surface draws the words. */
export type RegistrationChecklistEntry = {
  code: string
  severity: string
  context?: Record<string, unknown>
}

/** `GET /registration-forms/draft`, whole. */
export type RegistrationFormDraftRead = {
  draft: RegistrationDraft
  palette: RegistrationPaletteRow[]
  lockedFields: RegistrationLockedField[]
  checklist: RegistrationChecklistEntry[]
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
export type RegistrationVersionsRead = {
  /** 0 when nothing has been published. */
  liveVersion: number
  publicUrl: string
}

import { STAFF_EMAIL_PLACEHOLDER_FALLBACK } from "@/lib/tenant/chrome"
import { instantHost } from "@/lib/tenant/instantHost"
import type {
  Institution,
  InstitutionType,
  ProgramCategory,
  ProvisionInstitutionPayload,
  ProvisioningProgress,
} from "@/modules/institutions/types"
// Neither modal has an off-domain sentence any more: the product owner
// withdrew D12 on 2026-12-03, so `offDomainRefusal` (the lecturer modal's) and
// `adminOffDomain` (B140 §2's, this file's) are both deleted. `domainRule` is
// still shared — the placeholder needs it.
import { categoriesForType } from "@/modules/institutions/components/onboarding-options"
import { domainRule } from "@/modules/portal/data/inviteLecturer"

/** One of the seven drawn level chips, as the request carries it. */
export type InstitutionLevel = ProvisionInstitutionPayload["levels"][number]

/** One of the three drawn onboarding methods, as the request carries it. */
export type RollMethod = ProvisionInstitutionPayload["rollMethod"]

/**
 * The onboarding wizard's primary admin (D8a) — MI39's drawn copy and the pure
 * pieces the dialog is built from.
 *
 * The admin is INVITED: the wizard collects a name and a work email and never
 * a password (bundle 58 D8a), and POST /platform/tenants refuses
 * `adminPassword` by presence. Every sentence below was extracted from the
 * bundle 39 handoff by script (scratchpad/p4wizfe/extract.py) and is pinned
 * code point for code point in the test beside this file.
 *
 * STEPS. The canvas folds the admin into step 1 ("Identity & admin",
 * MI39:8073); production keeps its 5-step split with the admin on its own
 * last step, which bundle 60 WIZARD sanctions ("5 steps is correct (admin
 * fields added a step)").
 *
 * THAT SANCTION IS NARROWER THAN IT READS, re-checked 2026-10-26. The bundle
 * 60 line continues "— canvas count updated next bundle": it was a correction
 * TO a canvas that then had FOUR steps, not a cap at five. The canvas has
 * since been updated to SIX (`Marketing Intelligence.dc.html:8790`:
 * Identity & admin · Academics · Platform · Fees & contract · Website ·
 * Review), so the quote settles the admin's own step and nothing about the
 * two steps added since.
 *
 * BOTH OF THOSE WERE THEN RULED, by the user on 2026-10-26, and neither adds
 * a pane here:
 *  - FEES & CONTRACT stays in the institution drawer, post-provisioning.
 *    `fee_contracts` is a TENANT table, so it does not exist until
 *    provisioning builds the school's database — the canvas hides this
 *    because its step 4 is an <iframe> whose state the wizard never reads.
 *    `contract_published` is a go-live checklist item, so the sequence is
 *    enforced without a wizard step.
 *  - WEBSITE folds into step 3 (`CANVAS_WALKTHROUGH.md:36`, renamed from
 *    `ONBOARDING_GUIDE.md` by B148 §1 so it cannot be read as a production
 *    runbook), not the canvas's
 *    own step 5. The API side ships: `siteTheme` and `siteHiddenSections` on
 *    POST /platform/tenants, applied by `SiteProvisioner` and reported as the
 *    `site_seeded` ("Deploying website") provisioning step.
 *
 *    THIS NOTE USED TO SAY THE PANE WAS NOT DRAWN. It is, and it was when
 *    that was written: B137 §1 drew it at `Marketing Intelligence.dc.html`
 *    :4170-4197, and the first read missed it because the state names are
 *    `wizSiteTheme` / `wizSiteHide` rather than the `wizTemplate` /
 *    `wizSection` the design request had guessed at. It is lifted onto the
 *    BRANDING step, which is the second half of what production splits the
 *    canvas's Platform step into — the block is a theme and a section list,
 *    and Branding is where this wizard keeps how the school looks.
 *
 * So the five below are still right, and they are right for a reason the
 * original note did not state.
 *
 * THE PROVISIONING PANEL DRAWS NO DETAIL FOR THE INVITE STEP. MI39:4772's
 * detail ends "sent/failed lands in your bell either way", and nothing sends
 * a provisioning or invite outcome to the bell. D8 (a) (README39:859-862)
 * blocks provisioning from claiming otherwise — "the wizard says what happens
 * today" — and a ruling beats the canvas, so the clause is not shipped, and
 * the rest of the sentence is not cut down into copy nobody drew. The other
 * drawn detail for the same label (MI39:4776) is the duplicate op awaiting
 * Design's strike, and a failed invite (`primary_admin_invite_failed`) has no
 * drawn row at all (design gaps).
 */

/**
 * The wizard's done state (MI40:3566-3574), extracted by script. Bundle 64's
 * first bullet rewrote the paragraph: "A 7-day invitation went to the primary
 * admin — they can't sign in until they set a password from it." replaces
 * the struck "can sign in at {domain}" claim (README40, Bundle 64).
 */
export const PROVISIONED_BODY =
  "The tenant is live and empty. A 7-day invitation went to the primary admin — they can't sign in until they set a password from it. Nothing else happens until they do, and nobody at QHub can act inside their tenant."

/** MI40:3570's title, "{{ wizName }} is provisioned". */
export function provisionedTitle(name: string): string {
  return `${name} is provisioned`
}

/** MI40:3573. */
export const PROVISIONED_DONE = "Done"

/**
 * The email-failed done state's sentence — README42 "Bundle 65 rulings" 9(b)
 * (README42:1422-1424), CORRECTED by bundle 67 ruling 37 (README:1535-1538).
 *
 * 9(b) sent the operator to "the drawer's People tab", where there was no such
 * control: the institution drawer's Students and Lecturers tabs are read-only
 * and nothing anywhere offered a way to resend the primary admin's invitation.
 * It was lifted verbatim anyway, with the missing control recorded as a design
 * gap. Ruling 37 closes the gap — the invitation row now lives in "drawer →
 * Overview" — and says the phrase "corrects to point there".
 *
 * THE REPLACEMENT WORDING IS AUTHORED, NOT RULED. Ruling 37 supplies no
 * sentence, so it is resolved by precedence rather than invented: every word
 * of 9(b)'s sentence is kept except the location clause, and the location's
 * own words are the ruling's ("drawer → Overview") and the drawer menu's
 * shipped label for that tab ("Overview", drawer/DrawerMenu.tsx:29). The
 * failure clause and "nothing else is lost" are bundle 65 copy and stand.
 */
export const PROVISIONED_INVITE_FAILED_BODY =
  "The tenant is live but the invitation email failed — resend it from the drawer's Overview; nothing else is lost."

/** The run's step that records the primary admin's invitation going out. */
export const PRIMARY_ADMIN_INVITED = "primary_admin_invited"

/**
 * The same step, completed without the mail: it could not be handed over,
 * which does not fail the run (TenantProvisioningRun::STEP_ALTERNATES).
 */
export const PRIMARY_ADMIN_INVITE_FAILED = "primary_admin_invite_failed"

/** Which drawn done state a finished run gets. */
export type ProvisionedPanelVariant = "invited" | "inviteFailed"

/**
 * Which done state the run gets, or null for the panel's plain rendering.
 *
 * - `invited`: SUCCEEDED and the invite step recorded `primary_admin_invited`
 *   — MI40:3566-3574 as drawn (bundle 64).
 * - `inviteFailed`: SUCCEEDED and the step recorded
 *   `primary_admin_invite_failed` — Bundle 65 ruling 9(b)'s amber variant.
 * - null: anything else. `admin_created` (the CLI's typed-password path)
 *   completes the same step with no invitation at all and keeps the plain
 *   done rendering, which claims nothing about one; a run that has not
 *   succeeded is not done.
 */
export function provisionedPanelVariant(
  progress: Pick<ProvisioningProgress, "status" | "steps"> | undefined
): ProvisionedPanelVariant | null {
  if (progress?.status !== "SUCCEEDED") return null

  const invite = progress.steps.find(
    (s) =>
      s.done &&
      (s.key === PRIMARY_ADMIN_INVITED || s.key === PRIMARY_ADMIN_INVITE_FAILED)
  )

  if (invite?.key === PRIMARY_ADMIN_INVITED) return "invited"
  if (invite?.key === PRIMARY_ADMIN_INVITE_FAILED) return "inviteFailed"

  return null
}

/**
 * What each done state paints: the disc behind the tick, the tick's stroke,
 * and the paragraph.
 *
 * `invited` is MI40:3567-3568 and MI40:3572. `inviteFailed` is "an amber
 * variant" (ruling 9(b)) that MI42 does not draw — MI42 is unchanged since
 * bundle 40 — so it is a STAND-IN: the same panel with the console's warn
 * pair in place of the disc's good/accent pair (`--warn-bg` fill, `--warn`
 * stroke, as the paused-run block in ProvisioningPanel pairs them), the
 * drawn tick kept (the console has no warning glyph to reuse), and the
 * ruled sentence in place of the paragraph. Title, host line and Done keep
 * their drawn treatment (design gaps).
 */
export function provisionedPanelTreatment(variant: ProvisionedPanelVariant): {
  disc: string
  glyph: string
  body: string
} {
  return variant === "inviteFailed"
    ? {
        disc: "var(--warn-bg)",
        glyph: "var(--warn)",
        body: PROVISIONED_INVITE_FAILED_BODY,
      }
    : { disc: "var(--good-bg)", glyph: "var(--accent)", body: PROVISIONED_BODY }
}

/**
 * The toast on POST /platform/tenants' 202 — README42 "Bundle 65 rulings"
 * 9(a) (README42:1420-1421), extracted by script. The run is only queued
 * then, so it claims nothing is ready.
 */
export const PROVISIONING_QUEUED_TOAST = "Queued — provisioning starts shortly"

/**
 * The ready toast's title, fired only on the run's completion event (ruling
 * 9(a)). The pre-bundle-65 production title, which used to fire at queue
 * time; no description (bundle 64 struck it).
 */
export function provisioningReadyToast(name: string): string {
  return `${name} is ready`
}

/**
 * Whether this progress is a run's completion event nobody has announced
 * yet — claiming it if so, so the ready toast fires once per run.
 *
 * Keyed on the tenant id: POST /platform/tenants registers the tenant and its
 * one provisioning run together (TenantProvisioningService::register), and
 * the progress endpoint answers for the tenant's latest run, so the id is
 * the run's. `announced` is the page's record (`announcedRunCompletions`),
 * which outlives re-renders, StrictMode's double effects and the panel's
 * remounts; a second observer of the same run finds its id already there.
 */
export function claimRunCompletion(
  announced: Set<number>,
  tenantId: number,
  progress: Pick<ProvisioningProgress, "status"> | undefined
): boolean {
  if (progress?.status !== "SUCCEEDED") return false
  if (announced.has(tenantId)) return false

  announced.add(tenantId)

  return true
}

/** The tenant ids whose run completion this page has announced. */
export const announcedRunCompletions = new Set<number>()

/**
 * The done state's host line (MI40:3571 draws `{slug}.qhub.qverselearning.org`,
 * the canvas's seed pattern): the institution's own primary host, as the POST
 * answered it, the way the institutions table picks it. "" when it has none,
 * and the line collapses rather than drawing an empty one.
 */
export function provisionedHost(
  institution: Pick<Institution, "domains">
): string {
  const primary =
    institution.domains.find((d) => d.isPrimary) ?? institution.domains[0]

  return primary?.domain ?? ""
}

/**
 * THE FOUR STEPS THAT COLLECT ANSWERS — B140 §1's first four, in its words.
 *
 * ===================================================================
 * WHAT THIS REPLACED, AND WHY THE OLD SHAPE WAS A DEFECT
 * ===================================================================
 * Production drew SEVEN chips — Institution · Academic profile ·
 * Infrastructure · Branding · Administrator · Review · Fees & contract — over
 * a footer that read "Step 1 of 6", because the bar and the counter were built
 * from different lists. B140 §1 names five steps and says the footer "is
 * computed from the same list the bar draws, so the two can't disagree again".
 * `STEPS` in ProvisionInstitutionDialog is that one list: this array plus
 * Review, and the bar and the footer both read it.
 *
 * ===================================================================
 * THE TWO MERGES ARE RULED, NOT TIDYING
 * ===================================================================
 *  - §2 puts Administrator INTO step 1, because the admin's email must be on
 *    the official domain and that domain is entered on the same screen: "with
 *    both on one screen, the email can be checked as it's typed. Split across
 *    steps, a mismatch only surfaces at Review."
 *  - §3 puts Branding INTO step 3, because branding IS the website's theme and
 *    sections (B137 §1): "there's one place to choose how the school looks."
 *
 * The labels are §1's table verbatim. "Platform & website" and not the
 * canvas's bare "Platform" (`Marketing Intelligence.dc.html:8890`): §1 says
 * "the labels are exactly as written in the table", and the walkthrough's own
 * tip 3 agrees with the table (:5161).
 */
export const WIZARD_STEPS = [
  "Identity & admin",
  "Academics",
  "Platform & website",
  "Fees & contract",
] as const

/**
 * Which fields each step validates before "Continue" moves on, so an operator
 * is never shown errors for a step they have not reached.
 *
 * `staffEmailDomain` is the drawn "Official domain" (D12: the staff
 * email-domain rule the wizard writes). `domain` is the institution's host,
 * which the API still requires and the canvas no longer draws a field for —
 * the ruled custom-host field is phase 10 (design gap).
 */
export const WIZARD_STEP_FIELDS: ReadonlyArray<
  ReadonlyArray<keyof ProvisionInstitutionPayload>
> = [
  // §2's order within step 1: the institution, then its addresses, then the
  // plan, then the administrator whose address is held to the domain above.
  [
    "name",
    "shortName",
    "slug",
    "staffEmailDomain",
    "domain",
    "plan",
    "adminName",
    "adminEmail",
  ],
  [
    /*
     * B160 §6's institution type, FIRST on this step and not on step 1.
     *
     * An earlier phase put it on step 1, reasoning from §6's prose. THE
     * CANVAS SETTLES IT OTHERWISE: "Institution type" is the first block
     * inside `wizStep2`, immediately above "Programs they run" — which is the
     * only placement that works, because the type is what narrows that list.
     * Asking for it a step earlier would have validated a field whose control
     * the operator had not reached.
     */
    "institutionType",
    "programCategories",
    "awardTypes",
    "regulator",
    "calendarUnit",
    "periodsPerSession",
    "levels",
  ],
  // §3: the modules and the database, then the website block Branding became.
  [
    "dbHost",
    "dbPort",
    "dbUsername",
    "dbSslCa",
    "rollMethod",
    "tagline",
    "websiteUrl",
    "logoUrl",
    "supportEmail",
    "supportPhone",
    "branding",
    "siteTheme",
    "siteHiddenSections",
  ],
  ["contractFees"],
]

/* ── Fees & contract, the canvas's fourth step ───────────────────── */

/**
 * THE CANVAS'S STEP 4, AND WHY IT RUNS WHERE IT DOES.
 *
 * `Marketing Intelligence.dc.html` draws five wizard steps — "Identity &
 * admin", "Academics", "Platform", "Fees & contract", "Review" — and the
 * fourth is an `<iframe>` of the Fees & contract screen, carrying the line
 * below. Production had no equivalent at all.
 *
 * IT CANNOT RUN WHERE IT IS DRAWN. `fee_contracts` is a TENANT table, and the
 * school's database does not exist until provisioning builds it — which the
 * canvas's own Review step triggers AFTER this one ("Provisioning creates a
 * live, empty tenant"). `ContractFeeProvisioner` is what seeds the three fee
 * rows, during that run. So at the moment the canvas draws this step there is
 * nothing to author a contract against.
 *
 * So it runs at the first moment it can: the instant the run SUCCEEDS, still
 * inside the wizard, on the tenant that now exists. The operator sets the fees
 * without leaving the flow, which is what the drawn line promises — and its
 * own second half promises the alternative, publishing later from the drawer,
 * which is exactly what happens if they close instead.
 *
 * Ruled by the user on 2026-10-27 after this was put to them as a choice
 * between running it here, drawing it where the canvas has it and leaving it
 * dead, or reducing it to a signpost.
 */
export const FEES_STEP_LABEL = "Fees & contract"

/** MI:4204, verbatim. `{school}` is the name the operator just typed. */
export function feesStepNote(school: string): string {
  return (
    `Pick the fees Qverse collects for ${school}: whose money each one is, ` +
    "when it's raised and what it unlocks. Publish here, or continue with a " +
    "draft and publish from the institution drawer → Fees & contract."
  )
}

/* ── The school's website, on the Branding step ──────────────────── */

/**
 * THE WEBSITE BLOCK (MI39:4170-4197, handler :8848-8851).
 *
 * ===================================================================
 * THE PANE IS DRAWN NOW, AND THIS FILE SAID OTHERWISE
 * ===================================================================
 * The STEPS note above recorded that "the canvas's step 3 has no theme or
 * section controls at all — so the fields stay unsent until Design treats
 * that block". That was true of bundle 135 and is no longer: B137 §1 drew the
 * block, and it was missed on the first read because the state names differ
 * from the ones the design request guessed — `wizSiteTheme`, not
 * `wizTemplate`. The wire shipped the same day the ruling landed, so what was
 * missing was only this.
 *
 * ===================================================================
 * NO LIVE PREVIEW HERE, AND IT IS NOT AN OMISSION
 * ===================================================================
 * `sites` is a TENANT table and this step runs BEFORE provisioning creates the
 * school's database. The block cannot read or write a site; it collects two
 * choices and `SiteProvisioner` applies them at the `site_seeded` step
 * ("Deploying website"). Any preview drawn here would be of the template with
 * placeholder content, which is not the school's page — so the canvas draws
 * none and says so in the note under the toggles instead.
 *
 * NO TEMPLATE PICKER. One template exists ('campus', B114) and the canvas
 * writes it as a caption, "Template · Campus", not a chooser. A picker with
 * one option claims a decision nobody can make, and `siteTemplate` is not a
 * key the API accepts.
 */

/** MI39:4171's heading and its caption. */
export const SITE_BLOCK_LABEL = "Website"

export const SITE_TEMPLATE_CAPTION = "Template · Campus"

/** MI39:4173. */
export const SITE_THEME_LABEL = "Colour theme"

/** MI39:4186, with the count resolved. */
export function siteSectionsLabel(shown: number, total: number): string {
  return `Sections · ${shown} of ${total} shown`
}

/**
 * MI39:4187's lock row, split at the bolded run so the markup can draw it as
 * drawn: **Header and footer** then the rest of the sentence.
 *
 * The reason is functional and the sentence says so: those two carry the only
 * routes to register and to sign in, so a page without them cannot be
 * published. `setSectionVisible()` refuses to hide them, and an operator who
 * met that refusal from a switch that looked switchable would be right to read
 * it as a bug.
 */
export const SITE_LOCKED_SECTIONS_STRONG = "Header and footer"

export const SITE_LOCKED_SECTIONS_REST =
  " are always on — they carry Apply now and Student login."

/** MI39:4194 — shown when hiding one more would leave the page empty. */
export const SITE_MIN_SECTIONS =
  "Keep at least one section between the header and footer."

/** MI39:4196, the note under the toggles. */
export const SITE_BLOCK_NOTE =
  "The site is set up with template content when provisioning runs, and stays unpublished. Edit the words and photos, then publish, from Websites once the school exists."

/** B114's reference look, and `sites.theme`'s column default. */
export const DEFAULT_SITE_THEME = "harmattan"

/**
 * Whether switching this section off is refused.
 *
 * MI39:8850 does not hide the last remaining one — `if (nh.length >=
 * opt.length) { setState({ wizSiteMin: true }); return; }`: the toggle does
 * NOT move and the warn line appears instead. That is the same rule
 * `SitePublishChecklist` enforces at publish time ("no visible content
 * section"), raised at the moment of the choice rather than days later when
 * somebody tries to publish.
 */
export function siteHidingWouldEmptyThePage(
  hidden: ReadonlyArray<string>,
  type: string,
  hideableCount: number
): boolean {
  return !hidden.includes(type) && hidden.length + 1 >= hideableCount
}

/** MI39:8918's Review row, with the theme's drawn name and the count. */
export function siteReviewValue(
  themeName: string,
  shown: number,
  total: number
): string {
  return `Campus · ${themeName} theme · ${shown} of ${total} sections · set up unpublished — edit and publish from Websites`
}

/* ── Short name, on the Institution step ────────────────────────── */

/**
 * THE SHORT NAME, as step 1 draws it (MI39:4011-4016, handler :8875-8879).
 *
 * ===================================================================
 * THE FACT BEING COLLECTED IS "SOMEBODY CHECKED", NOT "A FIELD HAS A VALUE"
 * ===================================================================
 * B105 §A1 made this a required onboarding field, and §2 makes the prefill a
 * SUGGESTION that does not count until an operator edits it or presses
 * "Use {SHORT}". The reason is one example: the capitals of "Kaduna State
 * University" are KSU, and the institution is KASU. No rule reaches one from
 * the other, so a prefill nobody looked at reproduces exactly the defect this
 * closes — `tenants.short_name` is NULL for all 217 live tenants, and every
 * short name in the estate has been those capitals, printed on statement
 * references and, since B103 §5, pinned onto issued statements.
 *
 * So the drawn field has four states and Continue reads the third: a
 * suggestion (warn pill, grey text, help naming the KASU/KSU trap), a
 * confirmed value (✓ pill), a refusal, and — Continue pressed at a
 * suggestion — a nudge to confirm it.
 */

export const SHORT_NAME_MIN = 2

/** `tenants.short_name` is varchar(40); §A1's shape is narrower. */
export const SHORT_NAME_MAX = 20

/** MI39:4011. */
export const SHORT_NAME_LABEL = "Short name"

/**
 * THE SHORT NAME'S EXAMPLE — B140 §5 (B106 §A1).
 *
 * MI39:4012 drew "KASU" as the grey placeholder. §5 refuses it on two counts:
 * "it reads as a value already entered, and it names a different school."
 *
 * TWO CONSTANTS AND NOT ONE, because the same word is read in two places that
 * need different shapes. The placeholder is prefixed, matching the name field
 * above it ("e.g. University of Lagos"); the statement-reference line quotes
 * the token bare, inside `RS-{SHORT}-{YYYYMM}` — and "RS-e.g. UNILAG-202610"
 * is what one constant would have produced there. Derived from each other so
 * a later change cannot move one and leave the other behind.
 */
export const SHORT_NAME_EXAMPLE = "UNILAG"

/** MI39:4012, with B140 §5's school and §5's "e.g." prefix. */
export const SHORT_NAME_PLACEHOLDER = `e.g. ${SHORT_NAME_EXAMPLE}`

/** MI39:4013's warn pill. */
export const SHORT_NAME_SUGGESTED_PILL = "Suggested — check with the school"

/** MI39:4014's accent pill. */
export const SHORT_NAME_CONFIRMED_PILL = "✓ Confirmed"

/** MI39:4013's button, which is what makes a suggestion count. */
export function shortNameUseLabel(short: string): string {
  return `Use ${short}`
}

/** MI39:8878's `wizShortHelp`, shown only while the value is a suggestion. */
export const SHORT_NAME_SUGGESTION_HELP =
  "Initials of the name. Most schools use their own abbreviation (e.g. KASU, not KSU)."

/**
 * MI39:4015, with `{{ wizShortEx }}` resolved.
 *
 * The example segment is the typed value, or the placeholder while there is
 * none (`wizShortEx: v || "KASU"`), so the line always reads as a reference
 * somebody could quote down a phone line.
 */
export function shortNameHelp(suggested: boolean, example: string): string {
  const prefix = suggested ? `${SHORT_NAME_SUGGESTION_HELP} ` : ""

  return `${prefix}Used on statement references, receipts and reports, e.g. RS-${example}-202610. Can't be changed after the first statement is issued.`
}

/**
 * MI39:8876's two refusals, which are ALSO the API's — `TenantShortName`'s
 * `EMPTY_MESSAGE` and `SHAPE_MESSAGE`, code point for code point, en dash
 * included. Read off the PHP rather than assumed: the whole value of them
 * matching is that a refusal raised here and a 422 raised there read as one
 * rule rather than two.
 */
export const SHORT_NAME_EMPTY = "Enter a short name."

export const SHORT_NAME_SHAPE = "Use 2–20 capital letters or numbers."

/**
 * MI39:8877's `errS` nudge, which has no API counterpart and needs none: the
 * server cannot tell a confirmed value from an unexamined one, because what
 * reaches it is a string either way. Confirmation is the wizard's job alone,
 * which is also why §2 puts it here.
 */
export const SHORT_NAME_UNCONFIRMED = "Confirm the short name to continue."

/**
 * What MI39:8875 upper-cases and strips as the operator types.
 *
 * WHITESPACE ONLY. The handler is `.toUpperCase().replace(/\s/g, "")`, and it
 * leaves punctuation alone on purpose, so `KA-SU` survives to be REFUSED
 * rather than silently becoming KASU — a short name the operator never typed,
 * on a value that locks the moment a statement is issued. The API's
 * `TenantShortName::normalise()` draws the same line for the same reason.
 */
export function typedShortName(raw: string): string {
  return raw.toUpperCase().replace(/\s/g, "")
}

/**
 * The capitals of the institution's name, which is the suggestion.
 *
 * MI39:8876's `((wiz.name||"").match(/\b[A-Z]/g)||[]).join("").slice(0,20)`.
 * Word-initial capitals, so "Kaduna State University" gives KSU — which is
 * wrong for that school, and saying so is the entire purpose of the warn pill
 * drawn beside it.
 */
export function deriveShortName(name: string): string {
  return (name.match(/\b[A-Z]/g) ?? []).join("").slice(0, SHORT_NAME_MAX)
}

/** §A1's shape, which is `TenantShortName::isValid()`'s regex. */
export function shortNameHasShape(value: string): boolean {
  return new RegExp(`^[A-Z0-9]{${SHORT_NAME_MIN},${SHORT_NAME_MAX}}$`).test(
    value
  )
}

/** Everything the drawn field and the Continue button read. */
export interface ShortNameState {
  /** What the input shows: the typed value once touched, else the suggestion. */
  value: string
  /** The `RS-{}-202610` segment in the help line. */
  example: string
  /** Warn pill and "Use {SHORT}" button showing. */
  suggested: boolean
  /** ✓ pill showing. */
  confirmed: boolean
  help: string
  /** The sentence under the field, or "" for none. */
  error: string
  showError: boolean
  /** Red border. The shape refusals only — NOT the confirm nudge. */
  invalid: boolean
  /** Continue does nothing, and pressing it reveals whichever refusal applies. */
  blocksContinue: boolean
}

/**
 * The drawn field's four states, resolved from MI39:8876-8879.
 *
 * Pure, and exported, because the dialog cannot be where this is pinned: the
 * interesting cases are a suggestion nobody confirmed (which must block
 * Continue and must NOT paint the border red) and the same suggestion once
 * confirmed (which must do neither), and those two differ by one boolean that
 * no rendered output distinguishes from the ordinary valid state.
 *
 * `invalid` FOLLOWS `error-from-shape` AND NOT THE NUDGE — MI39:8879's
 * `wizShortBrd` reads `err`, not `errS`, so the confirm nudge is written under
 * the field without colouring it. An unconfirmed suggestion is not a mistake;
 * it is a question.
 */
export function shortNameState(input: {
  /** The institution name, for the suggestion. */
  name: string
  /** What the operator typed, if they have. */
  typed: string
  /** They have edited the field themselves. */
  touched: boolean
  /** They pressed "Use {SHORT}". */
  confirmed: boolean
  /** They have pressed Continue at least once. */
  tried: boolean
}): ShortNameState {
  const value = input.touched ? input.typed : deriveShortName(input.name)
  const shaped = value !== "" && shortNameHasShape(value)

  const refusal =
    value === "" ? SHORT_NAME_EMPTY : shaped ? "" : SHORT_NAME_SHAPE

  const suggested = !input.touched && !input.confirmed && value !== ""

  const nudge = suggested && input.tried ? SHORT_NAME_UNCONFIRMED : ""
  const said = refusal || nudge
  const spoken = input.tried || input.touched

  return {
    value,
    // The typed value, or §5's example while there is none — the EXAMPLE and
    // not the placeholder, which carries an "e.g." the reference cannot hold.
    example: value || SHORT_NAME_EXAMPLE,
    suggested,
    confirmed: !suggested && shaped,
    help: shortNameHelp(suggested, value || SHORT_NAME_EXAMPLE),
    error: said,
    showError: said !== "" && spoken,
    invalid: refusal !== "" && spoken,
    blocksContinue: !shaped || (!input.touched && !input.confirmed),
  }
}

/* ── Levels (groups), on the Academic profile step ─────────────────────── */

/** MI:3641. */
export const LEVELS_LABEL = "Levels (groups) — how their students are grouped"

/**
 * The seven drawn chips (MI:8112-8115), in their drawn order.
 *
 * Label and stored value are the same string: the API's allow-list is these
 * labels (Tenant::LEVELS), each of which becomes a row in the institution's
 * own `levels` table with the drawn ladder as its ordering value.
 */
export const LEVEL_OPTIONS: ReadonlyArray<InstitutionLevel> = [
  "100L",
  "200L",
  "300L",
  "400L",
  "Year 5",
  "Year 6",
  "Postgraduate",
]

/**
 * What the wizard opens with: the canvas's own seed (MI:4703 — `levels: {
 * "100L": true, "200L": true, "300L": true, "400L": true }`), which is
 * README:166-167's "Year 1–4 preselected".
 */
export const DEFAULT_LEVELS: ReadonlyArray<InstitutionLevel> = [
  "100L",
  "200L",
  "300L",
  "400L",
]

/** MI:8116 — the count line under the chips. */
export function levelsNote(count: number): string {
  return `${count} selected · media, announcements and cohort reports target these groups`
}

/**
 * The info note beside the chips (MI:3651), with D-07 applied.
 *
 * The canvas sentence claims the catalogue "arrives from the SIS sync or a
 * bulk import after go-live", which Q26 (course-text SIS survivals purged)
 * and bundle 63 #7 overtook. D-07 rules that Academics carries bundle 63 #7:
 * "The catalogue fills from a bulk import — nothing is typed in by hand."
 * That sentence is lifted whole, so the drawn clause it replaces becomes a
 * sentence of its own rather than being spliced around another em dash; the
 * drawn opening and the drawn closing sentence are untouched.
 */
export const COURSES_NOTE =
  "Courses are not created here. The catalogue fills from a bulk import — nothing is typed in by hand. This step only sets the structures courses hang from: programs and levels."

/* ── Student onboarding method, on the Infrastructure step ─────────────── */

/**
 * MI:3676. Drawn on the canvas's Platform step, which production splits into
 * Infrastructure (README:1302-1303 sanctions the 5-step split).
 */
export const ROLL_METHOD_LABEL =
  "Student onboarding — how the roll arrives after go-live"

/**
 * The three cards (MI:8119-8121), in their drawn order, against the values
 * the API stores (Tenant::ROLL_METHOD_LABELS holds the same pairing, so the
 * drawer's ROLL PENDING method line and this chooser name the method
 * identically).
 *
 * The third sub is drawn as "We pull from their SIS on a schedule — pairs
 * with the connector above." The clause after the dash points at the
 * canvas's "Student information system" chooser, which production does not
 * draw and no slice builds (Q26 purged the course-text SIS survivals and the
 * Review's "Integrations · SIS" row goes with them), so it is WITHHELD: it
 * would send an operator looking for a control that is not there. The rest of
 * every sub is verbatim.
 */
export const ROLL_METHOD_CARDS: ReadonlyArray<{
  value: RollMethod
  label: string
  sub: string
}> = [
  {
    value: "CSV",
    label: "Excel / CSV upload",
    sub: "The REGISTRY owns the import, on their portal's Students screen; this console runs the same flow on their behalf when asked — their primary admin is notified with the run ref and counts.",
  },
  {
    value: "QHUB_API",
    label: "QHub-provided API",
    sub: "We issue keys; their IT pushes students to our enrolment endpoint as they register.",
  },
  {
    value: "SCHOOL_SIS",
    label: "School's own API / SIS",
    sub: "We pull from their SIS on a schedule.",
  },
]

/** MI:3685 — the note under the three cards. */
export const ROLL_METHOD_NOTE =
  "No student data is collected here — provisioning never waits on the registry. The institution lands in ROLL PENDING with this method pre-armed."

/**
 * What the wizard opens with. The canvas seeds `roll: "Excel / CSV upload"`
 * (MI:4703) and its Review row falls back to the same string (MI:8136); the
 * API defaults an absent method to the same value. One card is therefore
 * always selected, and what the operator sees chosen is what gets stored.
 */
export const DEFAULT_ROLL_METHOD: RollMethod = "CSV"

/**
 * The card title for a stored method — so the Review row, the drawer's
 * ROLL PENDING line and anything else that names a method read the drawn
 * string from here rather than retyping it.
 */
/**
 * The categories that survive a change of institution type — B161 §3.
 *
 * Changing the type narrows what the school may run, so a category the
 * operator ticked under the old type and the new type does not offer has to
 * go. Leaving it would carry the combination to the Review row and then to a
 * 422 the operator could not have predicted from the screen.
 *
 * DROPPED SILENTLY RATHER THAN REFUSED, which is the judgement here: picking
 * the type is the more recent and more specific answer — the operator has
 * just said what the school IS — so it wins over an earlier tick.
 *
 * A PURE FUNCTION AND NOT A LINE IN THE CHIP'S `onPick`, because the dialog
 * has no test file of its own and this is the only behaviour in the block
 * that can be wrong in an interesting way.
 */
export function categoriesAfterTypeChange(
  picked: readonly ProgramCategory[] | undefined,
  type: InstitutionType
): ProgramCategory[] {
  const allowed = categoriesForType(type)

  return (picked ?? []).filter((category) => allowed.includes(category))
}

export function rollMethodLabel(method: RollMethod): string {
  return (
    ROLL_METHOD_CARDS.find((card) => card.value === method)?.label ??
    ROLL_METHOD_CARDS[0].label
  )
}

/** MI39:3584-3586 — the D12 rule's field, its placeholder and its caption. */
export const OFFICIAL_DOMAIN_LABEL = "Official domain"
export const OFFICIAL_DOMAIN_PLACEHOLDER = "unilag.edu.ng"
export const OFFICIAL_DOMAIN_CAPTION = "Admin accounts must use this domain."

/**
 * The custom host input (`domain`) — bundle 67 ruling 36 (README:1531-1534),
 * over D-15.
 *
 * The ruling settles the whole field: "Custom host: editable input, default
 * lms.{officialDomain}, sits in the Platform step under the official-domain
 * field, helper ...". The input, its default and its placement under the
 * official-domain field are what D-15 already shipped — D-15 read it as "the
 * wizard's existing text input, label from the Review row ("Custom domain"),
 * default lms.{officialDomain}, in the step that collects the domain; record
 * it and show the Review row" — so the ruling confirms those three and
 * replaces only the hint the input shipped with (see `hostHint`).
 *
 * The input that shipped as a "Host" stand-in IS the custom-domain field: it
 * is what the submit records as the tenant's primary TenantDomain
 * (TenantProvisioningService: `$custom = strtolower($input['domain'])`, with
 * no `state`, so it takes the column default PENDING), and PENDING is exactly
 * the state the ruled helper describes — recorded now, live once the school's
 * IT points the CNAME, with links switching over on their own
 * (Tenant::linkHost()), and the instant host carrying the school until then.
 *
 * The label is therefore the Review row's own, and WizardReview reads it from
 * here so the field and the row cannot drift apart. The placeholder is
 * MI:8132's "lms." over this surface's own seed school, so the empty state
 * shows the shape of the value the field defaults to.
 */
export const HOST_LABEL = "Custom domain"
export const HOST_PLACEHOLDER = `lms.${OFFICIAL_DOMAIN_PLACEHOLDER}`

/**
 * The seed slug the ruled helper falls back to — the slug field's own
 * placeholder (ProvisionInstitutionDialog's step 1), which is this surface's
 * seed school, the same one OFFICIAL_DOMAIN_PLACEHOLDER is an address on.
 */
export const HOST_HINT_SEED_SLUG = "unilag"

/**
 * The helper under the custom host field — bundle 67 ruling 36
 * (README:1531-1534), lifted with its line wraps collapsed to one space.
 *
 * The sentence names the address the school runs on until its IT points the
 * CNAME, so it is a function of the slug rather than the bare constant the
 * hint used to be: `{slug}` resolves through the one slug → host mapping both
 * sides of the wire share (`instantHost`), off what the operator has typed
 * into the slug field. With that field still empty — or holding characters
 * that map to no hostname label — the seed slug stands in, exactly as
 * HOST_PLACEHOLDER's own seed domain stands in for an official domain nobody
 * has typed yet.
 */
export function hostHint(slug: string | null | undefined): string {
  const host = instantHost(slug ?? "") || instantHost(HOST_HINT_SEED_SLUG)

  return `Where staff and students sign in. Your IT points this CNAME later — until then the school runs on ${host}.`
}

/** MI39:3590-3591. */
export const ADMIN_NAME_LABEL = "Primary admin — name"
export const ADMIN_NAME_PLACEHOLDER = "R. Osei"

/** MI39:3594-3596. */
export const ADMIN_EMAIL_LABEL = "Primary admin — work email"
export const ADMIN_EMAIL_PLACEHOLDER = "registrar@unilag.edu.ng"
export const ADMIN_EMAIL_CAPTION =
  "They set their own password from a 7-day invitation — you never see or send one. An address off the official domain is refused."

/**
 * The custom host the wizard offers, from the official domain typed in step 1
 * (D-15: "default lms.{officialDomain}").
 *
 * The canvas composes the Review row itself, as `"lms." + (wiz.domain ||
 * "school.edu.ng")` (MI:8132). D-15 moves that composition into the input, so
 * what the Review reads back is what the operator left there and what the
 * submit records. The canvas's `school.edu.ng` is a fixture for a demo with
 * nothing typed; this field is required AND recorded as the tenant's primary
 * domain, so with no official domain yet there is no host to offer and the
 * field stays empty rather than carrying an address no institution owns.
 */
export function customHostDefault(
  officialDomain: string | null | undefined
): string {
  const rule = domainRule(officialDomain)

  return rule === null ? "" : `lms.${rule}`
}

/**
 * The work-email placeholder, on the official domain the operator typed in
 * step 1.
 *
 * MI39:3595's `registrar@unilag.edu.ng` is an address on the seed school, and
 * bundle 60 D12 FALLBACK rules that "Hard-coded unilag strings are seed data;
 * the lift reads the tenant setting." In the wizard the setting is the
 * "Official domain" field itself, so the drawn local part goes in front of it.
 * With nothing typed there, the ruled placeholder fallback stands in, as it
 * does in the invite modal (`emailPlaceholder`).
 */
export function adminEmailPlaceholder(
  officialDomain: string | null | undefined
): string {
  const rule = domainRule(officialDomain)
  const drawnLocalPart = ADMIN_EMAIL_PLACEHOLDER.slice(
    0,
    ADMIN_EMAIL_PLACEHOLDER.indexOf("@")
  )

  return rule === null
    ? STAFF_EMAIL_PLACEHOLDER_FALLBACK
    : `${drawnLocalPart}@${rule}`
}

/**
 * The API's wire sentence for a mis-shaped official domain.
 *
 * CANONICAL HERE, matched by `CustomDomainCard`'s `domainRefusal()` (which
 * swaps it for the ruling's own words, README:1539-1540) and raised inline by
 * the wizard's schema. The API's constant is
 * `StaffEmailRule::DOMAIN_INVALID`, aliased there by both the provisioning
 * request and the edit endpoint — so there is one string on each side of the
 * wire instead of four.
 */
export const DOMAIN_INVALID = "must contain a dot"

/**
 * The API's shape rule for that domain, transcribed from
 * `ProvisionTenantRequest` / `TenantController::updateStaffEmailDomain`:
 * labels joined by dots, so there is at least one dot and it is neither the
 * first nor the last character.
 *
 * Tested against a LOWERCASED value, because the API normalises before it
 * validates. Duplicated from the backend for the reason the slug pattern above
 * gives: it is validated on both sides rather than the client trusting the
 * server to be the only gate.
 */
export const DOMAIN_SHAPE =
  /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/

/*
 * `adminEmailRefusal` AND `adminOffDomain` STOOD HERE, AND BOTH ARE DELETED.
 *
 * Bundle 60 WIZARD asked for an "off-domain refusal inline under the email
 * field" and B140 §2 drew the sentence for it: "Use an address on {rule} —
 * admin accounts must use the school's domain." The product owner withdrew D12
 * on 2026-12-03 — a staff address "must not be custom mail" — so the API no
 * longer refuses the primary admin's address and this inline mirror has
 * nothing to mirror.
 *
 * WHAT THE FIELD DRAWS INSTEAD IS WHAT IT ALWAYS SHOULD HAVE: MI39:3596's own
 * caption, which this refusal displaced whenever it showed ("design gap", as
 * the deleted docblock put it). Removing the refusal restores the drawn
 * caption rather than leaving a slot empty.
 *
 * `adminEmailPlaceholder` SURVIVES and is the hint the ruling asks for — the
 * official domain still fills the placeholder.
 *
 * AND THE SHAPE CHECK MOVED TO THE DOMAIN FIELD. This comparison was the only
 * thing stopping a mis-shaped rule being stored, so `schemas/index.ts` now
 * checks `staffEmailDomain` against the API's own regex in the console's own
 * four words. See `ProvisionTenantRequest::DOMAIN_INVALID`.
 */

/**
 * The body of POST /platform/tenants from the wizard's values.
 *
 * Optional fields left blank are sent as absent rather than "", which the
 * API's `url` / `email` rules would refuse. The primary admin travels as
 * `adminName` + `adminEmail` beside `staffEmailDomain`; there is no password
 * and no username in the schema to send.
 */
export function provisionPayload(
  values: ProvisionInstitutionPayload
): ProvisionInstitutionPayload {
  return {
    ...values,
    /*
     * A CLEARED CUSTOM-DOMAIN BOX TRAVELS AS ABSENT, not as "".
     *
     * The API's rule is `nullable`, and an empty string would still be put
     * through its hostname regex and its uniqueness check — the second of
     * which only one school could ever pass. Absent is what "this school has
     * no domain of its own" means on the wire, and it is what makes the
     * instant host that school's primary address.
     */
    domain: values.domain || undefined,
    plan: values.plan || undefined,
    tagline: values.tagline || undefined,
    websiteUrl: values.websiteUrl || undefined,
    logoUrl: values.logoUrl || undefined,
    supportEmail: values.supportEmail || undefined,
    supportPhone: values.supportPhone || undefined,
    branding: {
      ...values.branding,
      fontFamily: values.branding.fontFamily || undefined,
    },
  }
}

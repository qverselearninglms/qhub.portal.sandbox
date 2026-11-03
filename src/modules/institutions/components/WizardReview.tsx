import { instantHost } from "@/lib/tenant/instantHost"
import {
  CALENDAR_UNIT_OPTIONS,
  PROGRAM_CATEGORY_OPTIONS,
} from "@/modules/institutions/components/onboarding-options"
import {
  activeFeeRows,
  CONTRACT_DRAFT_AT_REVIEW,
} from "@/modules/institutions/components/wizardContract"
import type { ProvisionInstitutionPayload } from "@/modules/institutions/types"
import type { InstitutionType } from "@/modules/institutions/types"
import type { ProgramCategory } from "@/modules/institutions/types"
import { CATEGORIES_BY_TYPE } from "@/modules/institutions/components/onboarding-options"
import { INSTITUTION_TYPE_OPTIONS } from "@/modules/institutions/components/onboarding-options"
import {
  DEFAULT_SITE_THEME,
  HOST_LABEL,
  rollMethodLabel,
  SITE_BLOCK_LABEL,
  siteReviewValue,
} from "@/modules/institutions/wizardAdmin"
import { REGISTRATION_FORM_AT_REVIEW } from "@/modules/platform-regform/signpost"
import { HIDEABLE_SECTIONS, themeById } from "@/modules/platform-websites/types"

/**
 * The onboarding wizard's Review step (MI:8127-8141, drawn at MI:3739-3747).
 *
 * The last thing an operator sees before a live, empty tenant exists and a
 * university's registrar gets an email. Every row is a read-back of an answer
 * the wizard already holds — nothing here is a control, and nothing here is
 * fetched.
 *
 * WHERE IT SITS. The canvas wizard is four steps and folds the admin into
 * step 1; production splits those into five, which README:1302-1303 sanctions
 * ("the 5-step production split is sanctioned; the canvas folds admin into
 * step 1"). The Review is the canvas's OWN fourth step, so it lifts as a
 * sixth: the final step before submit. Its rail label is the drawn one
 * (MI:8073, "Review").
 *
 * WHAT WAS DROPPED. Two of the canvas's thirteen rows are not here:
 *
 * - "Integrations" ("SIS: {sis}") — Q26 purged the course-text SIS survivals
 *   and the "Student information system" chooser behind this row is not drawn
 *   in production; the same purge already cut the clause pointing at it from
 *   ROLL_METHOD_CARDS[2] (wizardAdmin.ts).
 * - "Hosting · capacity" ("{region} · {size} learners") — bundle 16 dropped
 *   region (README:1577: "PRIMARY ADMIN / ENV / REGION are gone"), and the
 *   wizard collects no learner-count band either, which leaves the row with
 *   nothing at all behind it.
 *
 * WHAT COMES BACK. "Custom domain" (MI:8132) ships: D-15 decided the wizard's
 * existing text input IS the custom-host field, so the submit records the
 * typed host as the tenant's primary TenantDomain
 * (TenantProvisioningService) with the column's default PENDING state, and
 * the DNS watcher takes that row to LIVE once the school's IT points the
 * CNAME. That is the sentence's first half, and it holds either way.
 *
 * Its second half — "links switch automatically" — is Tenant::linkHost(),
 * which hands links the instant address until the primary row is LIVE. That
 * switching only happens while `tenancy.instant_enabled` is on; with it off
 * linkHost() returns the primary host from the first request, so there is
 * nothing to switch FROM. The clause is then a no-op rather than a false
 * promise, and the row ships verbatim either way — the alternative is a
 * second, undrawn wording for the switch-off case (design gap).
 *
 * WHAT IS UNMEASURED. Two of the canvas's slots have no field behind them in
 * production's wizard — ownership and institution type on the "Institution"
 * row, and the whole of "Location" (no city, no country). They are drawn and
 * left unmeasured rather than filled with a guess, which is what the estate
 * table does with REGION (InstitutionsView.tsx: "the column is drawn and left
 * unmeasured rather than filled with a guess") and what the drawer's header
 * does with country (InstitutionDrawer.tsx `UNMEASURED`). A value with SOME
 * slots read keeps its drawn joiner and em-dashes the rest, as `headerMeta`
 * does; a value with nothing behind any of it is one em dash, as the estate
 * table's REGION cell is. Adding the fields, or striking the slots, is
 * Design's call (design gap).
 */

/**
 * The same em dash the estate table draws in its REGION column and the
 * drawer's header meta draws for a country: drawn, left unmeasured, never
 * filled with a guess.
 *
 * TWO OF THE THREE SLOTS IT USED TO FILL ARE SETTLED. The note above recorded
 * ownership and institution type as unmeasured on the "Institution" row, and
 * B160 §6 with B161 §3 resolves both — differently:
 *
 *  - the TYPE is now collected, so it is read rather than em-dashed;
 *  - OWNERSHIP is out of scope ("affiliations are out of scope … onboarded as
 *    two institutions"), and §6 draws the row with the empty slot DROPPED
 *    rather than em-dashed. So the row is two slots now, not three with one
 *    hidden — "{name} · {type}" and, before a type is picked, just the name.
 *
 * "Location" is still unmeasured and still a design gap.
 */
export const UNMEASURED = "—"

/** MI:8073's fourth step label — this step's name on the rail. */
export const REVIEW_STEP_LABEL = "Review"

/**
 * MI:3745 — the paragraph under the rows. Drawn on the REVIEW step, which is
 * why it moved here off the Administrator step it stood on while there was no
 * Review step to draw it on.
 */
export const PROVISIONING_NOTE =
  "Provisioning creates a live, empty tenant and emails the primary admin at the official domain. It does not load any student data — the institution does that itself."

/**
 * Whether the instant address is the host links and chrome may name
 * (`tenancy.instant_enabled`, config/tenancy.php).
 *
 * Serving `*.qhub.qverselearning.org` needs wildcard DNS and a wildcard
 * certificate. Until both are in place Q13's rule stands — the chrome names
 * the host that actually answers — so this wizard does not tell an operator an
 * institution is "reachable today at" an address that does not resolve yet.
 * The backend reads the same switch from `QHUB_INSTANT_ENABLED`; this is its
 * browser-side half, so the two move together when it is thrown.
 *
 * Read as a boolean rather than cast, for the reason the backend config gives:
 * a cast makes "no" and "off" true, and an unrecognisable value must leave the
 * promise unmade rather than make one about a host that does not resolve.
 */
export function parseInstantEnabled(raw: string | undefined | null): boolean {
  const value = (raw ?? "").trim().toLowerCase()

  return value === "1" || value === "true" || value === "on" || value === "yes"
}

/** The switch as this build was compiled with it. Off is the default. */
export const INSTANT_ENABLED = parseInstantEnabled(
  process.env.NEXT_PUBLIC_QHUB_INSTANT_ENABLED
)

/** One drawn row: its label and its read-back value (MI:8128-8141). */
export type ReviewRow = { k: string; v: string }

/** The wizard's answers this step reads back. */
export type WizardReviewValues = Pick<
  ProvisionInstitutionPayload,
  | "name"
  | "slug"
  | "staffEmailDomain"
  | "domain"
  | "adminName"
  | "adminEmail"
  | "programCategories"
  | "levels"
  | "rollMethod"
  | "calendarUnit"
  | "dbHost"
  | "dbPort"
  | "dbSslCa"
  | "siteTheme"
  | "siteHiddenSections"
  | "contractFees"
  | "shortName"
> & {
  /*
   * OPTIONAL HERE ALTHOUGH THE PAYLOAD REQUIRES IT, because this step renders
   * a DRAFT. `reviewRows` is called while the operator is still moving through
   * the wizard, so the type may not have been picked yet — and that state is
   * drawn: the Institution row is then just the name, and the categories row
   * is the em dash. Requiring it here would have forced every caller to
   * invent one.
   */
  institutionType?: InstitutionType
}

/** What a chosen institution type is called, or the em dash. */
function typeLabel(type: InstitutionType | null | undefined): string {
  if (!type) return UNMEASURED

  return (
    INSTITUTION_TYPE_OPTIONS.find((option) => option.value === type)?.label ??
    UNMEASURED
  )
}

/** A value, or the em dash when the wizard holds nothing for it. */
function read(value: string | null | undefined): string {
  const text = (value ?? "").trim()

  return text === "" ? UNMEASURED : text
}

/** A chosen set, in the order the chips are drawn, or the em dash. */
function joined(labels: readonly string[]): string {
  return labels.length === 0 ? UNMEASURED : labels.join(", ")
}

/**
 * THE REVIEW ROW'S OWN CATEGORY WORDS — a third register, and deliberately so.
 *
 * The canvas writes this row's five sentences out by hand, and the words are
 * neither of the two maps already in the codebase: the onboarding chips say
 * "Degree (Undergraduate)", "Certificate / Short courses" and "Secondary
 * School", while the canvas's Review row says "Degree", "Certificate" and
 * "Secondary school". DIPLOMA is the other way round — long here
 * ("Diploma (ND / HND)") where `Program::CATEGORY_LABELS` has the bare
 * "Diploma".
 *
 * So the words come from the canvas and the MEMBERSHIP comes from
 * `CATEGORIES_BY_TYPE`, which is the one copy of the matrix. A test holds the
 * five composed sentences equal to the canvas's verbatim — if the matrix and
 * the drawn copy ever disagree, that test says so rather than the row quietly
 * lying about what a school may run.
 */
const REVIEW_CATEGORY_LABELS: Record<ProgramCategory, string> = {
  DEGREE: "Degree",
  POSTGRADUATE: "Postgraduate",
  CERTIFICATE: "Certificate",
  DIPLOMA: "Diploma (ND / HND)",
  SECONDARY_SCHOOL: "Secondary school",
}

/**
 * What this kind of institution may run, as the row draws it — B161 §3's
 * matrix in its own order, joined with the canvas's " · " and NOT `joined()`'s
 * ", ".
 *
 * The em dash before a type is picked, for the same reason as every other
 * unread slot: drawn, unmeasured, never guessed.
 */
export function categoriesOfferedSentence(
  type: InstitutionType | null | undefined
): string {
  if (!type) return UNMEASURED

  const offered = CATEGORIES_BY_TYPE[type] ?? []

  return offered.length === 0
    ? UNMEASURED
    : offered.map((category) => REVIEW_CATEGORY_LABELS[category]).join(" · ")
}

/**
 * The drawn rows, in the drawn order, for the answers the wizard holds.
 *
 * `dedicated` is the Database segment's position rather than a field: the
 * wizard clears the whole dedicated set when it is switched off, so a host
 * left behind cannot make this row claim a server nobody chose.
 *
 * `instantEnabled` gates the "Reachable today at" row — see INSTANT_ENABLED.
 * The row is also withheld for a slug that maps to no hostname label at all,
 * because a bare suffix names a host that does not exist (instantHost()).
 */
export function reviewRows(
  values: WizardReviewValues,
  options: { dedicated: boolean; instantEnabled: boolean }
): ReviewRow[] {
  const rows: ReviewRow[] = [
    /*
     * "{name} · {type}" — B160 §6. TWO slots, where there were three.
     *
     * "the empty ownership slot dropped" MEANS THE SLOT IS GONE, not that an
     * empty VALUE is omitted. Ownership is out of scope (§3), so it is not
     * drawn at all; the two remaining slots follow this component's own
     * convention, stated in its header — "a value with SOME slots read keeps
     * its drawn joiner and em-dashes the rest, as `headerMeta` does". So an
     * unnamed school reads "— · University" and an unpicked type reads
     * "University of Lagos · —", exactly as `Primary admin` em-dashes its
     * unread slots.
     *
     * A first version dropped ANY em-dashed slot here and rendered an unnamed
     * school as just "University", which is this row quietly changing shape.
     */
    {
      k: "Institution",
      v: [read(values.name), typeLabel(values.institutionType)].join(" · "),
    },
    /*
     * WHAT THAT TYPE MAY RUN — B161 §3, and SECOND, "as drawn": the canvas
     * puts it between Institution and Location, which is where the answer is
     * most use, immediately under the type it follows from.
     */
    {
      k: "Programme categories",
      v: categoriesOfferedSentence(values.institutionType),
    },
    // The whole row is unmeasured: no city and no country is collected here
    // or recorded against a tenant anywhere in the platform.
    { k: "Location", v: UNMEASURED },
    // MI39:3584's "Official domain" is the staff email-domain rule (D12),
    // which the payload carries as `staffEmailDomain`.
    { k: "Official domain", v: read(values.staffEmailDomain) },
  ]

  const host = instantHost(values.slug ?? "")

  if (options.instantEnabled && host !== "") {
    rows.push({
      k: "Reachable today at",
      v: `${host} · instant, certificate-free`,
    })
  }

  rows.push(
    // MI:8132, in its drawn place — after the instant address, before the
    // primary admin. The canvas composes the value as "lms." + the official
    // domain; D-15 put that composition in the input's default instead and
    // this row reads back what the operator actually left there, which is
    // what the submit records.
    //
    // With no host at all the whole value is the one em dash, as "Location"
    // above is: the drawn sentence is a promise ABOUT an address, so with no
    // address there is nothing for it to be a promise about.
    {
      k: HOST_LABEL,
      v:
        read(values.domain) === UNMEASURED
          ? UNMEASURED
          : `${read(values.domain)} — live once their IT points the CNAME; links switch automatically`,
    },
    // Seven days is the invitation's real life: the primary admin's link is
    // issued by InvitationService, whose TTL_DAYS is 7.
    {
      k: "Primary admin",
      v: `${read(values.adminName)} · ${read(values.adminEmail)} · 7-day invitation on success`,
    },
    {
      k: "Programs",
      v: joined(
        PROGRAM_CATEGORY_OPTIONS.filter((option) =>
          (values.programCategories ?? []).includes(option.value)
        ).map((option) => option.label)
      ),
    },
    {
      k: "Levels (groups)",
      v: joined(values.levels ?? []),
    },
    {
      k: "Student onboarding",
      v: `${rollMethodLabel(values.rollMethod)} · roll arrives after go-live`,
    },
    {
      k: "Calendar",
      v: read(
        CALENDAR_UNIT_OPTIONS.find(
          (option) => option.value === values.calendarUnit
        )?.label
      ),
    },
    /*
     * MI39:8918, in its drawn place — after Calendar, before Database.
     *
     * THE THEME IS NAMED BY ITS DRAWN NAME, not by its id: the canvas looks it
     * up in `QVSite.THEMES` and `themeById` is that lookup. An id read back
     * raw would put "harmattan" on a review row whose every other value is
     * written the way a person says it.
     *
     * THE COUNT IS DERIVED FROM THE HIDDEN LIST AND THE HIDEABLE SET, both
     * from the same constant the toggles are drawn from. A literal 10 here
     * would be a second place to change when a thirteenth section ships, and
     * the one most likely to be missed — a stale count that happens to equal
     * the new total reads as "all of them" and inverts the claim.
     */
    {
      k: SITE_BLOCK_LABEL,
      v: siteReviewValue(
        themeById(values.siteTheme ?? DEFAULT_SITE_THEME).name,
        HIDEABLE_SECTIONS.length - (values.siteHiddenSections ?? []).length,
        HIDEABLE_SECTIONS.length
      ),
    },
    /*
     * B140 §4 · THE CONTRACT, IN ITS DRAWN PLACE — after Website, before
     * Database, which is where the canvas lists it (:8971).
     *
     * ONE LINE PER ACTIVE FEE, which is §4's rule and not a layout choice: a
     * fee nobody switched on has no amount, no settled owner and nothing for
     * the operator to confirm, so it is not a choice to list back. With none
     * switched on the publish-state row below is the whole of the section,
     * which is the truthful reading of a contract nobody has priced.
     *
     * §4's four facts are the row: the fee's name in the label column, where
     * every other row puts its subject, and the amount, the owner and the
     * trigger as the value.
     */
    ...activeFeeRows(values.contractFees, values.shortName ?? ""),
    /*
     * THE PUBLISH STATE, and only the half this step can be in.
     *
     * §4 draws a pair — "Contract: published v1" or the draft line — and the
     * published half cannot be true here: publishing writes to a tenant table
     * and this is the step before the tenant exists. §4 settles it in the next
     * sentence: "Provisioning doesn't need a published contract; go-live
     * does."
     */
    { k: "Fees & contract", v: CONTRACT_DRAFT_AT_REVIEW },
    /*
     * THE CANVAS'S "Registration form" ROW, NO LONGER WITHHELD — MI:9019.
     *
     * It was held back because it reads "brand and publish it from the
     * institution drawer → Registration form" and the drawer had no such tab,
     * so the row would have sent an operator looking for a control that was
     * not there. The tab landed in this commit, and the row is lifted verbatim
     * in the same one — a withheld affordance and the thing it waits on have
     * to move together, or one commit ships a row pointing at nothing and the
     * next ships a tab nobody is told about.
     */
    { k: "Registration form", v: REGISTRATION_FORM_AT_REVIEW },
    {
      k: "Database",
      v: options.dedicated
        ? // The port falls back to 3306 as the drawing does, and as the
          // Infrastructure tab's own host:port line does server-side
          // (TenantInfrastructureService: `db_port ?? 3306`) — it is the port
          // the connection actually uses. A blank host is not a fact, so it
          // takes the em dash rather than the drawing's "host" placeholder.
          `Dedicated · ${read(values.dbHost)}:${values.dbPort ?? 3306}${
            read(values.dbSslCa) === UNMEASURED
              ? " · no CA bundle"
              : " · CA verified"
          }`
        : // "Shared cluster · {region}" as drawn; region is gone with bundle
          // 16, which leaves the segment's own label.
          "Shared cluster",
    }
  )

  return rows
}

/** The review block: the drawn rows, then MI:3745's paragraph. */
export function WizardReview({
  values,
  dedicated,
  instantEnabled = INSTANT_ENABLED,
}: {
  values: WizardReviewValues
  dedicated: boolean
  instantEnabled?: boolean
}) {
  return (
    <>
      <div
        style={{
          border: "1px solid var(--line-strong)",
          borderRadius: 14,
          overflow: "hidden",
        }}
      >
        {reviewRows(values, { dedicated, instantEnabled }).map((row) => (
          <div
            key={row.k}
            style={{
              display: "grid",
              gridTemplateColumns: "190px 1fr",
              columnGap: 18,
              padding: "11px 16px",
              borderTop: "1px solid var(--line2)",
              fontSize: 13,
            }}
          >
            <div style={{ color: "var(--txt3)" }}>{row.k}</div>
            <div style={{ fontWeight: 500 }}>{row.v}</div>
          </div>
        ))}
      </div>

      <div
        style={{
          marginTop: 14,
          padding: "13px 15px",
          borderRadius: 11,
          background: "var(--warn-bg)",
          fontSize: 12.5,
          color: "var(--txt2)",
          lineHeight: 1.55,
        }}
      >
        {PROVISIONING_NOTE}
      </div>
    </>
  )
}

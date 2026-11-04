import { dayYearTimeWat } from "@/lib/datetime"
import {
  AUDIT_RECORDED,
  type AuditSentence,
} from "@/modules/platform-team/audit-sentence"

/**
 * The Configuration history card — MI:3753-3767.
 *
 * One row per change QHub staff made to one school, newest first, with an
 * area, a staff filter, a count and a CSV export. The rows come from
 * GET /platform/tenants/{tenant}/config-history, which is the platform audit
 * trail scoped to one school and carrying the payload the sentences are
 * written around.
 *
 * TWO THINGS HERE ARE DRAWN AND ONE IS RULED.
 *
 * The AREAS are drawn: `changelog.js`'s seed writes ten of them and its
 * `add()` defaults an unnamed one to "Settings", so that default is the
 * canvas's own and not a choice made here. No eleventh name is invented — an
 * action the table does not place lands on "Settings", exactly as a canvas
 * `add()` with no area would.
 *
 * The SENTENCES are drawn where the canvas writes them (the seed's own log and
 * `gateway.js`'s `pgAudit` templates) and RULED where it does not: B144 §G3's
 * fallback is "Recorded `{event}`, with the event name in mono", which is the
 * ruling for an audit row whose action has no worded sentence. So nothing is
 * dropped and nothing is invented — `audit-sentence.ts` already ships that
 * fallback as its own kind, and this reuses it rather than writing a second.
 *
 * A dropped row would have been the other option, and the shipped precedent
 * for it (`programme-history.ts`, `readinessRows`) is a surface whose rows are
 * ALL wordable bar a few. Here the platform log writes some ninety actions
 * against a school and the canvas words eleven, so dropping would leave a card
 * that reads as a school nobody has ever configured.
 */

/** What a row says, in the form the row has to draw it. */
export type ConfigSentence = AuditSentence

/**
 * The ten areas the canvas names (`changelog.js`'s seed), sorted as its own
 * select sorts them, with "All areas" first.
 *
 * Not the list the select draws — that is built from the rows actually present
 * (`areas`, MI:7705), so a school whose programmes nobody has touched has no
 * Programmes option. This is the vocabulary the classifier draws from.
 */
export const CONFIG_AREAS = [
  "Fees & contract",
  "Feature flags",
  "Identity",
  "Ownership",
  "Payments",
  "Programmes",
  "Provisioning",
  "Registration form",
  "Settings",
  "Settlements",
] as const

export type ConfigArea = (typeof CONFIG_AREAS)[number]

/** The option that turns the area filter off (MI:7705). */
export const ALL_AREAS = "All areas"

/** The option that turns the staff filter off (MI:7705). */
export const ALL_STAFF = "All staff"

/** One row as the endpoint serves it. */
export type ConfigHistoryRow = {
  id: number
  action: string
  actor: string
  at: string | null
  entityType: string | null
  entityId: string | null
  newValues: Record<string, unknown> | null
  oldValues: Record<string, unknown> | null
}

/**
 * Where an action belongs.
 *
 * Keyed on the action AND the entity type, because the platform log writes
 * bare verbs too: `PUBLISH` on a `FeeContract` is the fee contract being
 * published (`TenantFeeContractService::publish`), and `PUBLISH` on anything
 * else is not. An action the table does not name lands on "Settings", which is
 * the canvas's own default for an unnamed area.
 */
export function configArea(
  action: string,
  entityType: string | null = null
): ConfigArea {
  // The bare verbs, which only the entity type can place.
  if (entityType === "FeeContract") return "Fees & contract"
  if (entityType === "Program" || entityType === "Programme") {
    return "Programmes"
  }
  if (entityType === "FeeWaiver" || entityType === "FeeDiscountCode") {
    return "Fees & contract"
  }
  if (entityType === "RollImportRun") return "Registration form"

  switch (action) {
    // --- Provisioning: everything about standing the school up -----------
    case "TENANT_PROVISIONING_STARTED":
    case "TENANT_PROVISIONED":
    case "TENANT_PROVISIONING_FAILED":
    case "TENANT_PROVISIONING_PAUSED":
    case "TENANT_PROVISIONING_RETRIED":
    case "TENANT_PROVISIONING_ABANDONED":
    case "TENANT_MIGRATIONS_RUN":
    case "TENANT_REGISTRY_CONTACTED":
    case "TENANT_PRIMARY_ADMIN_INVITED":
    case "TENANT_PRIMARY_ADMIN_INVITE_RESENT":
    case "TENANT_PRIMARY_ADMIN_INVITE_REVOKED":
    case "tenant.go_live.marked":
    case "tenant.go_live.undone":
    case "tenant.go_live.test_registration_recorded":
      return "Provisioning"

    // --- Identity: what the school is called and where it answers --------
    case "TENANT_DOMAIN_ADDED":
    case "TENANT_DOMAIN_POINTED":
    case "TENANT_DOMAIN_SECURED":
    case "TENANT_PRIMARY_DOMAIN_CHANGED":
    case "TENANT_STAFF_EMAIL_DOMAIN_SET":
      return "Identity"

    // --- Payments: the gateway and what it is configured with ------------
    case "TENANT_GATEWAY_CONFIG_SET":
    case "TENANT_PAYMENTS_API_CONFIGURED":
    case "TENANT_PAYMENTS_API_KEY_SET":
    case "TENANT_PAYMENTS_API_KEY_REPLACED":
    case "TENANT_PAYMENTS_API_KEY_REMOVED":
    case "TENANT_HELD_PAYMENT_REFUNDED":
      return "Payments"

    // --- Settlements: where the money goes and what left ------------------
    case "TENANT_SETTLEMENT_ACCOUNT_ADDED":
    case "TENANT_SETTLEMENT_ACCOUNT_REMOVED":
    case "TENANT_SETTLEMENT_ACCOUNT_VERIFIED":
    case "TENANT_SETTLEMENT_ROUTING_SET":
    case "TENANT_SETTLEMENT_TERMS_SET":
    case "TENANT_STATEMENT_ISSUED":
    case "TENANT_STATEMENT_REMITTED":
    case "TENANT_STATEMENT_VOIDED":
    case "TENANT_STATEMENT_REFUND_RECORDED":
    case "TENANT_STATEMENT_CSV_DOWNLOADED":
    case "TENANT_STATEMENT_DOCUMENT_OPENED":
      return "Settlements"

    // --- Programmes, and the structure programmes hang off ----------------
    case "TENANT_PROGRAMME_CREATED":
    case "TENANT_PROGRAMME_UPDATED":
    case "TENANT_PROGRAMME_DELETED":
    case "TENANT_PROGRAMME_STATUS_CHANGED":
    case "TENANT_PROGRAMME_LEVELS_NAMED":
    case "TENANT_PROGRAMME_LEVELS_RESET":
    case "TENANT_PROGRAMME_COURSE_ADDED":
    case "TENANT_PROGRAMME_COURSE_CHANGED":
    case "TENANT_PROGRAMME_COURSE_REMOVED":
    case "TENANT_COURSES_IMPORTED":
    case "TENANT_COURSE_LECTURER_ASSIGNED":
    case "TENANT_COURSE_LECTURER_UNASSIGNED":
    case "TENANT_FACULTY_CREATED":
    case "TENANT_FACULTY_REMOVED":
    case "TENANT_DEPARTMENT_CREATED":
    case "TENANT_DEPARTMENT_ACTIVE_SET":
    case "TENANT_LECTURER_INVITED":
      return "Programmes"

    // --- Registration form, and the roll it admits ------------------------
    case "TENANT_ADMISSION_LIST_IMPORTED":
    case "TENANT_ROLL_IMPORTED":
    case "TENANT_ROLL_PREVIEWED":
      return "Registration form"

    case "TENANT_FEATURE_SET":
      return "Feature flags"

    /*
     * Everything else — quotas, secrets, backups, compute, the write window,
     * suspension, offboarding, erasure, exports, support sessions. The
     * canvas's own `add()` defaults an unnamed area to "Settings", so this is
     * its rule and not an eleventh name invented here.
     */
    default:
      return "Settings"
  }
}

/** A payload field as a trimmed string, or null where there is nothing to read. */
function text(
  values: Record<string, unknown> | null,
  key: string
): string | null {
  const raw = values?.[key]

  if (typeof raw !== "string") return null

  const trimmed = raw.trim()

  return trimmed === "" ? null : trimmed
}

/** A payload field as a boolean, or null where it is not one. */
function flag(
  values: Record<string, unknown> | null,
  key: string
): boolean | null {
  const raw = values?.[key]

  return typeof raw === "boolean" ? raw : null
}

/**
 * What a row SAYS.
 *
 * The drawn sentences first — the canvas's seed log and `gateway.js`'s
 * `pgAudit` are the only places this console has words for these events — then
 * B144 §G3's ruled fallback for every action neither of them words. Each
 * drawn case says which canvas line it came from, so the next reader can tell
 * a lifted sentence from a ruled fallback without diffing the canvas.
 *
 * A sentence whose OPERAND is missing from the payload falls back rather than
 * printing half of itself: "Switched on" with nothing after it names no
 * feature, and the ruled fallback at least names the event.
 */
export function configSentence(row: ConfigHistoryRow): ConfigSentence {
  const recorded: ConfigSentence = { kind: "recorded", event: row.action }

  switch (row.action) {
    /*
     * "Switched on Accommodation" · "Switched on Messaging · paid add-on"
     * (changelog.js seed). The label is on the payload
     * (`PlatformTenantActionService`: newValues `{enabled, label}`); the
     * add-on clause is not, so it is left off rather than guessed at.
     */
    case "TENANT_FEATURE_SET": {
      const label = text(row.newValues, "label") ?? row.entityId
      const enabled = flag(row.newValues, "enabled")

      if (label === null || enabled === null) return recorded

      return {
        kind: "said",
        text: `${enabled ? "Switched on" : "Switched off"} ${label}`,
      }
    }

    /*
     * "Chose Global Pay as the payment gateway" (changelog.js seed) for the
     * provider pointer, and `gateway.js`'s own wording for a credential — the
     * same four templates `platform-gateway/changes.ts` already lifted for the
     * Payments tab's Changes card. The KEY is on the payload and the value
     * never is: `TenantGatewayConfigService` writes `'[set]'` or
     * `'[cleared]'`.
     */
    case "TENANT_GATEWAY_CONFIG_SET": {
      const key = text(row.newValues, "key") ?? row.entityId
      const value = text(row.newValues, "value")

      if (key === null) return recorded

      if (key === "payments.gateway.provider") {
        return value === null
          ? recorded
          : { kind: "said", text: `Chose ${value} as the payment gateway` }
      }

      if (value === "[cleared]") {
        return { kind: "said", text: `Cleared ${key}` }
      }

      return { kind: "said", text: `Set ${key}` }
    }

    /*
     * "Published fee contract v1" (changelog.js seed). The version is not on
     * the payload — `TenantFeeContractService::publish` writes the tenant
     * slug and the version is minted after the row — so the sentence stops at
     * the noun rather than naming a version it does not have.
     */
    case "PUBLISH":
      return row.entityType === "FeeContract"
        ? { kind: "said", text: "Published the fee contract" }
        : recorded

    default:
      return recorded
  }
}

/**
 * The stamp in front of every row (`stamp`, MI:7703).
 *
 * "19 Sep 2026 · 09:12" — day first, with the year, on Lagos's clock. The
 * canvas composes exactly that shape by hand; `dayYearTimeWat` is the
 * console's own form of it (bundle 63 ruling 8).
 */
export function configStamp(at: string | null): string {
  return at === null ? "" : dayYearTimeWat(at)
}

/**
 * The " · owner" suffix on a row written by the school's deployment owner
 * (`x.ownTag`, MI:7718).
 *
 * Marked on the row and not only in the subtitle, because the question the
 * card answers is who did a given thing — and the owner is the one person on
 * the list whose acts are theirs by standing rather than by assignment.
 */
export function ownerTag(actor: string, owner: string | null): string {
  if (owner === null) return ""

  return actor.trim() !== "" && actor.trim() === owner.trim() ? " · owner" : ""
}

/** Both filters at once. */
export type ConfigFilters = {
  area: string
  staff: string
}

/** Nothing filtered (MI:7706's fallbacks). */
export const CONFIG_FILTERS_CLEARED: ConfigFilters = {
  area: ALL_AREAS,
  staff: ALL_STAFF,
}

/**
 * The area select's options — "All areas", then the areas actually present,
 * sorted (`areas`, MI:7705).
 */
export function configAreaOptions(rows: ConfigHistoryRow[]): string[] {
  const present = new Set(rows.map((r) => configArea(r.action, r.entityType)))

  return [ALL_AREAS, ...[...present].sort()]
}

/**
 * The staff select's options — "All staff", then the names actually present,
 * sorted (`staff`, MI:7705).
 */
export function configStaffOptions(rows: ConfigHistoryRow[]): string[] {
  const present = new Set(rows.map((r) => r.actor).filter((a) => a !== ""))

  return [ALL_STAFF, ...[...present].sort()]
}

/**
 * A selection that is no longer on its list falls back to "all" (MI:7706).
 *
 * The lists are built from the rows, so a filter can go stale under the
 * reader — picking a staff member and then an area they never touched leaves
 * the staff select pointing at a name with no rows. The canvas resolves that
 * by falling back rather than by showing nothing.
 */
export function resolveConfigFilters(
  filters: ConfigFilters,
  rows: ConfigHistoryRow[]
): ConfigFilters {
  const areas = configAreaOptions(rows)
  const staff = configStaffOptions(rows)

  return {
    area: areas.includes(filters.area) ? filters.area : ALL_AREAS,
    staff: staff.includes(filters.staff) ? filters.staff : ALL_STAFF,
  }
}

/** Whether a row survives both filters (`rows`, MI:7707). */
export function matchesConfigFilters(
  row: ConfigHistoryRow,
  filters: ConfigFilters
): boolean {
  if (
    filters.area !== ALL_AREAS &&
    configArea(row.action, row.entityType) !== filters.area
  ) {
    return false
  }

  return filters.staff === ALL_STAFF || row.actor === filters.staff
}

/** The count beside the selects (`dHistCount`, MI:7708). */
export function configHistoryCount(shown: number): string {
  return `${shown} change${shown === 1 ? "" : "s"}`
}

/** One CSV cell, quoted as the canvas quotes it (`dHistCsv`, MI:7709). */
function cell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`
}

/**
 * What a row reads as in the export.
 *
 * The ruled fallback has no string — it is a word plus a machine name the row
 * draws in mono — so the export writes those two as one cell. A CSV with an
 * empty Change column for every unworded row would be a worse record than the
 * card it was exported from.
 */
export function configCsvText(row: ConfigHistoryRow): string {
  const said = configSentence(row)

  return said.kind === "said" ? said.text : `${AUDIT_RECORDED} ${said.event}`
}

/**
 * The CSV the Export CSV control writes (`dHistCsv`, MI:7709).
 *
 * The canvas's own four columns and its own quoting. The WHEN column is the
 * instant in full — the canvas writes `toISOString()` there, and an export
 * read in a spreadsheet months later wants the unambiguous form rather than
 * the card's Lagos stamp.
 */
export function configHistoryCsv(rows: ConfigHistoryRow[]): string {
  const head = ["When", "Staff", "Area", "Change"].map(cell).join(",")

  const body = rows.map((row) =>
    [
      row.at ?? "",
      row.actor,
      configArea(row.action, row.entityType),
      configCsvText(row),
    ]
      .map(cell)
      .join(",")
  )

  return [head, ...body].join("\n")
}

/** The file the export downloads as (`a.download`, MI:7709). */
export function configHistoryFilename(institution: string): string {
  const slug = institution.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "")

  return `${slug === "" ? "institution" : slug}-change-history.csv`
}

/** What the card says with nothing to show (`dHistEmpty`, MI:3766). */
export const CONFIG_HISTORY_EMPTY = "No changes match."

/** The subtitle, up to the owner's name (MI:3756). */
export const CONFIG_HISTORY_SUBTITLE =
  "every change QHub staff made to this institution, newest first · owner "

/** What the subtitle names where no deployment owner was recorded (MI:7711). */
export const CONFIG_HISTORY_NO_OWNER = "not recorded"

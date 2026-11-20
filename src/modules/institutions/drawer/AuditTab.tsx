"use client"

import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"

import {
  addDays,
  dayTimeWat,
  daysFromToday,
  todayWat,
  watDay,
} from "@/lib/datetime"
import {
  litRow,
  litRowHandlers,
} from "@/modules/institutions/components/PlatformShell"
import apiClient from "@/lib/clients/apiClient"
import {
  DateRangeChip,
  DateRangeModal,
  inDateRange,
  type DateRange,
} from "@/modules/platform-shared/DateRangeModal"
import {
  auditActionLine,
  auditCategoryTone,
} from "@/modules/platform-team/audit-sentence"
import { useInstitutionActivity } from "@/modules/platform-observability/hooks/use-observability"
import type { ActivityEntry } from "@/modules/platform-observability/types"

import { ConfigurationHistoryCard } from "./ConfigurationHistoryCard"
import {
  supportDuration,
  supportWhen,
  type SupportSessionRow,
} from "./support-sessions"

/**
 * Re-exported where this tab's own tests already read it from, so that moving
 * the derivation into support-sessions.ts for the Support sessions card does
 * not move where the Audit tab's contract is asserted.
 */
export { supportDuration }

/** The actor classes drawn on the filter row, in the drawn order (aActors, MI:7295). */
export const AUDIT_ACTORS = ["All", "Tenant", "QHub", "System"] as const
export type AuditActor = (typeof AUDIT_ACTORS)[number]

/** One of the three the log is actually written by. */
export type ActorClass = Exclude<AuditActor, "All">

/** The category chips, in the drawn order (aCats, MI:7291). */
export const AUDIT_CATEGORIES = [
  "All",
  "Data",
  "Sync",
  "Security",
  "Access",
  "Platform",
  "Billing",
] as const
export type AuditCategoryFilter = (typeof AUDIT_CATEGORIES)[number]

/** The category a row carries. */
export type AuditCategory = Exclude<AuditCategoryFilter, "All">

/**
 * How much of the log the tab asks for.
 *
 * Every filter on this row runs in the browser over the rows the endpoint
 * served, because GET /platform/tenants/{id}/activity accepts no filter at all
 * — only `limit`, which it clamps to 200 (PlatformObservabilityController
 * ::activity). So the served window IS the searchable log: an event that
 * matches but sits below it cannot be found, and the drawn empty state says so
 * anyway.
 *
 * Asking for the clamp is not the fix — that is server-side filtering, on a
 * controller this slice may not touch, and it stays escalated. It is the widest
 * window the endpoint will answer with, and the width is the whole of what
 * decides how often the drawn "No audit events match these filters." is false.
 */
export const AUDIT_WINDOW = 200

/** The date presets drawn beside the actors (aDates, MI:7299). */
export const AUDIT_DATE_PRESETS = ["All time", "Today", "Last 7 days"] as const
export type AuditDatePreset = (typeof AUDIT_DATE_PRESETS)[number]

/** How far back each preset reaches, in whole days (MI:5106). */
const PRESET_DAYS: Record<AuditDatePreset, number | null> = {
  "All time": null,
  Today: 0,
  "Last 7 days": 7,
}

/**
 * The tenant-side account QHub staff act as inside an institution
 * (SupportSessionService::PRINCIPAL_USERNAME).
 *
 * A support session runs as a real user of the institution's own database, so
 * its rows arrive here with a username like anybody else's. It is the one
 * username on a tenant that is not the tenant's.
 */
const SUPPORT_PRINCIPAL = "qhub_support"

/**
 * Who a row belongs to (aActorOf, MI:5103).
 *
 * Three classes, as the draft's filter draws them. A support-session action is
 * QHub's whatever the row names, because those rows are written about us; a
 * row with no actor at all is the institution's own scheduler or collector,
 * which is what the platform log already calls System (PlatformTeamController
 * :339 — "a null actor is a collector, the scheduler, an alarm").
 */
/*
 * NO LONGER CALLED BY THIS TAB — B168 §10 moved the actor filter into the
 * query. It is kept, and deliberately, because the server's SQL MIRRORS it:
 * `PlatformObservabilityController::activity()` reproduces these four rules
 * in three WHERE clauses and names this function as what it is matching. The
 * test below is the pin that lets the two be compared.
 *
 * A function kept for that reason can still drift from the thing it
 * documents. If the server's derivation changes, this changes with it.
 */
export function actorClass(
  entry: Pick<ActivityEntry, "action" | "actor">
): ActorClass {
  if (entry.action.startsWith("SUPPORT_SESSION")) return "QHub"

  const actor = entry.actor ?? ""

  if (actor === "") return "System"

  if (actor === SUPPORT_PRINCIPAL) return "QHub"

  return "Tenant"
}

/**
 * The category an action belongs to.
 *
 * A mirror of the backend's AuditCategory::for (app/Modules/Platform/Support/
 * AuditCategory.php), case for case, plus the ten verbs the institution's own
 * log writes (AuditService::VALID_ACTIONS). One action must not read Security
 * in the fleet log and Platform here, so where the backend has already ruled
 * on a string, that ruling is what this returns.
 *
 * Matched on the strings the code actually writes rather than on display
 * names: an action nobody emits classifies nothing, and a near-miss falls
 * through to the default without saying so.
 */
export function auditCategory(action: string): AuditCategory {
  switch (action) {
    // Reading or moving the institution's own records, and the tenant verbs
    // that create and change them.
    case "TENANT_DATA_EXPORT":
    case "TENANT_EXPORT_PREPARED":
    // Taking this school's change history away, written by the Configuration
    // history card's own Export CSV. The backend classifies it Data for the
    // reason the two above are (AuditCategory::for), and this mirror has to
    // agree or one action reads two categories on two surfaces.
    case "TENANT_CONFIG_HISTORY_EXPORTED":
    case "TENANT_DIRECTORY_VIEWED":
    case "TENANT_ERASED":
    case "REPORT_GENERATED":
    case "REPORT_DOWNLOAD":
    case "CREATE":
    case "UPDATE":
    case "DELETE":
    case "ENROLL":
    case "BULK_IMPORT":
    case "APPROVE":
    case "REJECT":
      return "Data"

    case "TENANT_COURSES_IMPORTED":
    case "SYNC":
      return "Sync"

    // Anything that grants, removes or bypasses access, plus the credential
    // events. Support sessions belong here: someone at QHub acting inside a
    // customer's tenant is a security fact first.
    case "SUPPORT_SESSION_OPENED":
    case "SUPPORT_SESSION_ENDED":
    case "SUPPORT_SESSION_WRITE_BLOCKED":
    case "PLATFORM_MFA_DISABLED":
    case "PLATFORM_MFA_ENROLLED":
    case "PLATFORM_MFA_REQUIRED_BLOCKED":
    case "MFA_POLICY_SCAN":
    case "PLATFORM_PASSWORD_CHANGED":
    case "PLATFORM_RESET_REQUESTED":
    case "INCIDENT_OPENED":
      return "Security"

    // Who may act, and — for the tenant's own log — who did. A sign-in is the
    // access event the institution's log records most; the fleet log never
    // sees one, so the backend has no case for it to contradict.
    case "PLATFORM_INVITE_ISSUED":
    case "PLATFORM_USER_CREATED":
    case "PLATFORM_USER_UPDATED":
    case "PLATFORM_ROLE_CREATED":
    case "PLATFORM_ROLE_UPDATED":
    case "PLATFORM_ROLE_DELETED":
    case "PLATFORM_ROLE_PERMISSIONS_UPDATED":
    case "LOGIN":
    case "LOGOUT":
      return "Access"

    case "INVOICE_RAISED_MANUALLY":
    case "INVOICE_REMINDER_SENT":
    case "INVOICE_VOID":
    case "PAYMENT_RECORD":
    case "PAYMENT":
    case "SUBSCRIPTION_CANCELLED":
    case "SUBSCRIPTION_PLAN_CHANGED":
      return "Billing"

    // Lifecycle, tickets, announcements, tasks and anything new. Defaulting
    // here rather than to no category means an action added later is still
    // filterable, just coarsely.
    default:
      return "Platform"
  }
}

/** The tab's date filter: a preset pill, or a custom range — never both. */
export type AuditDateFilter = {
  preset: AuditDatePreset
  range: DateRange | null
}

/** Picking a preset clears the custom range (aDates, MI:7299). */
export function chooseAuditPreset(preset: AuditDatePreset): AuditDateFilter {
  return { preset, range: null }
}

/** Applying a range resets the preset to "All time" (rgApply, MI:7233). */
export function chooseAuditRange(range: DateRange): AuditDateFilter {
  return { preset: "All time", range }
}

/** Clearing the chip leaves the preset where it is. */
export function clearAuditRange(filter: AuditDateFilter): AuditDateFilter {
  return { preset: filter.preset, range: null }
}

/** Every filter on this row at once. */
export type AuditFilters = {
  query: string
  actor: AuditActor
  category: AuditCategoryFilter
  dates: AuditDateFilter
}

/**
 * What Reset puts back (aClear, MI:7290).
 *
 * The draft's Reset clears the search, the actor, the category and the date
 * back to "All time"; here the date filter is one value, so setting it back to
 * "All time" drops the custom range with it — the same rule the draft's own
 * preset pills follow (aDates sets aRange null whenever it sets aDate). A
 * Reset that left a range chip lit would be a filter the reader cannot turn
 * off with the control named after turning filters off.
 */
export const AUDIT_FILTERS_CLEARED: AuditFilters = {
  query: "",
  actor: "All",
  category: "All",
  dates: { preset: "All time", range: null },
}

/**
 * Whether an event happened inside the date filter.
 *
 * Read on the Lagos day it was written, like every other date the console
 * shows. An event whose time cannot be read passes only when nothing is being
 * filtered for: it cannot be claimed for a range it might not be in.
 */
/*
 * ALSO NO LONGER CALLED BY THIS TAB — §10 moved the date filter into the
 * query, and `auditQueryParams()` turns a preset into the span it means.
 *
 * UNLIKE `actorClass` ABOVE, the server does NOT mirror this: the query
 * filters on `created_at` between two whole Lagos days, where this had a rule
 * of its own for a row whose time cannot be read ("it cannot be claimed for a
 * range it might not be in"). Nothing reads that rule now. Left in place
 * rather than deleted in the same change that altered behaviour, and flagged
 * so the next pass either finds it a caller or removes it.
 */
export function withinAuditDates(
  entry: Pick<ActivityEntry, "createdAt">,
  dates: AuditDateFilter,
  now: Date = new Date()
): boolean {
  const day = entry.createdAt === null ? "" : watDay(entry.createdAt)

  if (day === "") return dates.preset === "All time" && dates.range === null

  const days = PRESET_DAYS[dates.preset]

  if (days !== null && -daysFromToday(day, now) > days) return false

  return inDateRange(day, dates.range)
}

/**
 * The four filters as the endpoint takes them — B168 §10.
 *
 * ===================================================================
 * WHY THIS IS A FUNCTION AND NOT FOUR EXPRESSIONS AT THE CALL SITE
 * ===================================================================
 * Three of the four need translating and each has a wrong answer that fails
 * quietly:
 *
 *   - "All" is ABSENCE, not a value. The endpoint reads an unrecognised
 *     `category` or `actorClass` as a filter matching NOTHING — deliberately,
 *     so a typo cannot read as "no filter" — so sending "All" would empty the
 *     log rather than fill it.
 *   - The chips are capitalised and the classes are lower case.
 *   - A preset is a span, not a date. "Today" and "Last 7 days" have to
 *     become the `from`/`to` the query filters on, in the same Lagos day the
 *     rows are read in.
 *
 * `undefined` is what the service strips, so every "no filter" answer here is
 * the same one value.
 */
export function auditQueryParams(
  filters: AuditFilters,
  now: Date = new Date()
): {
  from?: string
  to?: string
  category?: string
  actorClass?: string
  q?: string
} {
  const days = PRESET_DAYS[filters.dates.preset]

  /*
   * THE CUSTOM RANGE WINS over the preset, which is the same precedence the
   * drawn chips have: picking a range lights the range chip and leaves the
   * presets unlit, and `chooseAuditPreset()` clears the range whenever a
   * preset is picked. They cannot both be set from the UI; if they ever were,
   * the explicit one is the one the reader chose.
   */
  /*
   * THROUGH `todayWat()` AND `addDays()`, which do the arithmetic on a Lagos
   * DAY STRING rather than on a Date.
   *
   * The first version shifted a `Date` with `setDate(getDate() + n)`, which
   * reads the BROWSER's zone — so an operator in London asking for "Last 7
   * days" just after midnight WAT would have sent a window a day out, and
   * silently. `console-dates.test.ts` is a repo-wide guard against exactly
   * that getter and it caught this on the first run.
   */
  const today = todayWat(now)

  const range =
    filters.dates.range !== null
      ? filters.dates.range
      : days === null
        ? null
        : { from: addDays(today, -days), to: today }

  return {
    from: range?.from,
    to: range?.to,
    category: filters.category === "All" ? undefined : filters.category,
    actorClass:
      filters.actor === "All" ? undefined : filters.actor.toLowerCase(),
    /*
     * B169 §3's `q`. The last of the four to move: the endpoint had no
     * parameter for it, and its haystack includes the DERIVED category, which
     * the server now composes with `AuditCategory::for()` — "one function to
     * port", and it is read there rather than copied.
     */
    q: filters.query.trim() === "" ? undefined : filters.query.trim(),
  }
}

/**
 * Whether a row survives the SEARCH BOX — B168 §10 left this one here.
 *
 * ===================================================================
 * THE OTHER THREE ARE THE SERVER'S NOW, AND KEEPING THEM HERE TOO WOULD
 * BREAK THE COUNT
 * ===================================================================
 * §10 moves actor, category and date into the query. Re-applying them here
 * would change no row — they are the same predicates over the same values —
 * but the count beside the filters is `shown of served`, so a second pass
 * that removes nothing makes it read "20 of 20 events" under every filter.
 *
 * WHAT THE SECOND FIGURE NOW MEANS HAS CHANGED, and it is worth saying
 * plainly: it used to be the size of the whole log, because the whole log (up
 * to the window) was in the browser. It is now the number of rows that
 * matched the chips. "3 of 20 events" reads as three of twenty matches rather
 * than three of twenty events ever recorded. §10 did not rule on the count,
 * and this is raised rather than re-worded here.
 *
 * THE SEARCH STAYS IN THE BROWSER because the endpoint has no parameter for
 * it, and because its haystack includes the DERIVED category — the server
 * would have to compose the same string to match it. §10 says "all four
 * filters move server-side"; three of them have somewhere to go. The fourth
 * is raised with Design.
 */
export function matchesAuditFilters(
  entry: ActivityEntry,
  filters: AuditFilters
): boolean {
  /*
    THE SAME WIRE-FIRST READ AS THE ROW, because this is the same projection.
    The query searches the category, so a row the server calls Data has to be
    findable by typing "data" — deriving it from the shorter client map here
    while the row's chip reads the server's answer would make the search
    disagree with the label beside it.
  */
  const category = entry.category ?? auditCategory(entry.action)
  const q = filters.query.trim().toLowerCase()

  if (q !== "") {
    const haystack = [
      entry.action,
      entry.actor ?? "",
      category,
      entry.ipAddress ?? "",
    ]
      .join(" ")
      .toLowerCase()

    if (!haystack.includes(q)) return false
  }

  return true
}

/**
 * The count beside the filters (aCount, MI:7287).
 *
 * Both figures, because "12 events" under a filter reads as the size of the
 * log rather than the size of the answer.
 */
export function auditCount(
  shown: number,
  total: number | null,
  filtered: boolean
): string {
  /*
   * NOTHING FILTERED: the log's own size, and no "match" — there is nothing
   * to have matched.
   */
  if (!filtered) {
    return `${total ?? shown} events`
  }

  /*
   * FILTERED WITH NO TOTAL: the server did not send `meta.total`. §3's third
   * form says the sentence drops the whole-log figure rather than
   * substituting one — `shown of shown` would read as "everything matched",
   * which is the degeneration §3 reworded this to avoid.
   */
  if (total === null) {
    return `${shown} events match`
  }

  return `${shown} of ${total} events match`
}

/** Whether any filter is set at all — which of §3's three forms to draw. */
export function auditIsFiltered(filters: AuditFilters): boolean {
  return (
    filters.query.trim() !== "" ||
    filters.actor !== "All" ||
    filters.category !== "All" ||
    filters.dates.preset !== "All time" ||
    filters.dates.range !== null
  )
}

/*
 * THE CATEGORY CHIP'S TONE MOVED to `auditCategoryTone` in
 * `platform-team/audit-sentence`, and the local copy it replaced is why.
 *
 * It lived here as a second, byte-identical copy of the fleet log's table,
 * under a comment reading "as the fleet log already draws it" — which was
 * true, and was the bug: the fleet log had never matched the canvas, so
 * copying it propagated three wrong tones rather than lifting them. Data,
 * Access and Sync are now the drawn values, counted across every instance
 * in the canvas; the composer carries the counts and says why Platform is
 * left on the default.
 */

/** The five drawn columns (MI:3326). */
const COLUMNS = "150px 150px minmax(0,1.6fr) 110px 120px"

/**
 * The drawer's Audit tab, lifted from the draft.
 *
 * Support access sits ABOVE the audit log, not inside it. The draft's line is
 * that every session QHub staff opened into this tenant is "theirs to see
 * too" — putting it first is what makes that a promise rather than a row
 * somebody has to go looking for.
 */
export function AuditTab({
  tenantId,
  institution,
  owner,
}: {
  tenantId: number
  /** The school's display name — the export's file name is built from it. */
  institution: string
  /**
   * The operator who deployed this school, or null where no provisioning run
   * recorded one (`deployedBy`, TenantController::deployedBy). The card names
   * them in its subtitle and marks their own rows.
   */
  owner: string | null
}) {
  const [filters, setFilters] = useState<AuditFilters>(AUDIT_FILTERS_CLEARED)
  const [picking, setPicking] = useState(false)
  /*
   * TWO SOURCES, NOT ONE — `litRow`'s rule. The wash is painted out of React
   * state because an inline style has no `:hover` rule behind it, and state
   * written for the pointer alone leaves a keyboard sitting on a row that
   * stays flat while every mouse user watches it light up. Tracked
   * separately so taking the pointer off a row the keyboard is still on does
   * not put the row out.
   */
  const [hovered, setHovered] = useState<string | null>(null)
  const [focused, setFocused] = useState<string | null>(null)

  const { data: sessions } = useQuery({
    queryKey: ["platform", "support-sessions", tenantId],
    queryFn: async () =>
      (
        await apiClient.get<{ data: SupportSessionRow[] }>(
          `/platform/tenants/${tenantId}/support-sessions`,
          { access_token: true }
        )
      ).data,
  })

  /*
   * THE SERVER NARROWS THE QUERY NOW — B168 §10. The window applies to the
   * ANSWER rather than to the haystack, so a match older than AUDIT_WINDOW
   * rows is findable, which it was not.
   */
  const { data: activity, isPending } = useInstitutionActivity(
    tenantId,
    AUDIT_WINDOW,
    auditQueryParams(filters)
  )

  const all = useMemo(() => activity?.rows ?? [], [activity])

  /*
   * THE WHOLE LOG'S SIZE — §3's `meta.total`, null when the server did not
   * send one, which is a case §3 words separately.
   */
  const total = activity?.total ?? null

  // THE SEARCH BOX IS THE ONLY ONE LEFT IN THE BROWSER — B168 §10 moved the
  // actor, the category and the dates into the query, so `all` is already
  // the rows that matched the chips rather than the newest AUDIT_WINDOW of
  // the whole log.
  //
  // The one-clock note that stood here went with the date filter: nothing in
  // this pass reads the time any more, so there is no midnight to straddle.
  /*
   * NOTHING IS FILTERED IN THE BROWSER ANY MORE — B169 §3 moved the last of
   * the four, the search box, into the query. `all` IS the answer.
   */
  const rows = all

  return (
    <>
      <ConfigurationHistoryCard
        tenantId={tenantId}
        institution={institution}
        owner={owner}
      />

      <div
        style={{
          background: "var(--card)",
          borderRadius: 18,
          boxShadow: "var(--shadow-card)",
          padding: "16px 22px",
          marginBottom: 16,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ fontSize: 14.5, fontWeight: 600, color: "var(--txt)" }}>
            Support access
          </div>
          <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
            every session QHub staff opened into this tenant — theirs to see too
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: 8 }}>
          {/*
            NO EMPTY STATE HERE, and its absence is deliberate on the
            canvas's part. `supHist` (:3788-3805) is the one list in this pane
            the canvas does NOT give an explicit empty branch — both
            neighbours get one (`dHist` has "No changes match.", `dAudit` has
            "No audit events match these filters.") — so the sentence that
            used to fill this slot was authored here. Grepped across all 119
            files in the handoff directory: the string and its distinctive
            fragments appear nowhere.

            A school with no support sessions reads the card's own subtitle,
            which already says what the list is, above nothing — which is
            what the canvas draws.
          */}
          {(sessions ?? []).map((s) => (
            <div
              key={s.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "10px 0",
                borderBottom: "1px solid var(--line2)",
                fontSize: 12.5,
              }}
            >
              <div
                style={{
                  fontWeight: 500,
                  width: 110,
                  flex: "0 0 110px",
                  color: "var(--txt)",
                }}
              >
                {s.by ?? "—"}
              </div>
              <div
                style={{
                  color: "var(--txt3)",
                  minWidth: 0,
                  flex: 1,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                &quot;{s.reason}&quot;
              </div>
              <div style={{ color: "var(--txt4)", whiteSpace: "nowrap" }}>
                {supportWhen(s)}
              </div>
              <div
                className="qhub-mono"
                style={{
                  fontSize: 11,
                  color: s.live ? "var(--neg)" : "var(--txt4)",
                  whiteSpace: "nowrap",
                  width: 120,
                  textAlign: "right",
                }}
              >
                {supportDuration(s)}
              </div>
              {s.live && (
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 999,
                    background: "var(--neg)",
                    flex: "0 0 7px",
                  }}
                  title="Live now"
                />
              )}
            </div>
          ))}
        </div>
      </div>

      <div
        style={{
          background: "var(--card)",
          borderRadius: 18,
          boxShadow: "var(--shadow-card)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            padding: "16px 22px 0",
          }}
        >
          <div style={{ fontSize: 15, fontWeight: 600, color: "var(--txt)" }}>
            System audit log
          </div>
          <div
            style={{ marginLeft: "auto", fontSize: 12, color: "var(--txt3)" }}
          >
            Append-only · exports are themselves logged
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "14px 22px 0",
            flexWrap: "wrap",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: "var(--card)",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "8px 12px",
              width: 230,
            }}
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--txt4)"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              value={filters.query}
              onChange={(e) =>
                setFilters({ ...filters, query: e.target.value })
              }
              placeholder="Search actor, action, IP…"
              aria-label="Search the audit log"
              style={{
                flex: 1,
                minWidth: 0,
                background: "transparent",
                // Drawn borderless inside the bordered search box, so the ruled
                // ring — "2px accent outline, 2px offset" (bundle 65 ruling #8,
                // README:1418-1419) — is the only focus state this field has,
                // and the inline `outline: "none"` that sat here beat it
                // outright. The border stays gone; the defeat does not.
                border: "none",
                fontSize: 12.5,
                color: "var(--txt)",
                fontFamily: "inherit",
              }}
            />
          </div>

          <div
            style={{
              display: "flex",
              background: "var(--panel)",
              borderRadius: 10,
              padding: 3,
            }}
          >
            {AUDIT_ACTORS.map((actor) => {
              const on = filters.actor === actor

              return (
                <button
                  key={actor}
                  type="button"
                  onClick={() => setFilters({ ...filters, actor })}
                  style={{
                    fontSize: 12,
                    fontWeight: on ? 600 : 400,
                    color: on ? "var(--txt)" : "var(--txt3)",
                    background: on ? "var(--card)" : "transparent",
                    boxShadow: on ? "var(--shadow-sm)" : "none",
                    padding: "6px 11px",
                    borderRadius: 8,
                    border: "none",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    fontFamily: "inherit",
                  }}
                >
                  {actor}
                </button>
              )
            })}
          </div>

          <div
            style={{
              display: "flex",
              background: "var(--panel)",
              borderRadius: 10,
              padding: 3,
            }}
          >
            {AUDIT_DATE_PRESETS.map((preset) => {
              // Never lit while a range has taken the date filter over.
              const on =
                filters.dates.preset === preset && filters.dates.range === null

              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    setFilters({ ...filters, dates: chooseAuditPreset(preset) })
                  }
                  style={{
                    fontSize: 12,
                    fontWeight: on ? 600 : 400,
                    color: on ? "var(--txt)" : "var(--txt3)",
                    background: on ? "var(--card)" : "transparent",
                    boxShadow: on ? "var(--shadow-sm)" : "none",
                    padding: "6px 11px",
                    borderRadius: 8,
                    border: "none",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    fontFamily: "inherit",
                  }}
                >
                  {preset}
                </button>
              )
            })}
          </div>

          <DateRangeChip
            range={filters.dates.range}
            onOpen={() => setPicking(true)}
            onClear={() =>
              setFilters({ ...filters, dates: clearAuditRange(filters.dates) })
            }
          />

          <div
            style={{
              marginLeft: "auto",
              fontSize: 11.5,
              color: "var(--txt4)",
              whiteSpace: "nowrap",
            }}
          >
            {auditCount(rows.length, total, auditIsFiltered(filters))}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "10px 22px 0",
            flexWrap: "wrap",
          }}
        >
          {AUDIT_CATEGORIES.map((category) => {
            const on = filters.category === category

            return (
              <button
                key={category}
                type="button"
                onClick={() => setFilters({ ...filters, category })}
                style={{
                  fontSize: 11.5,
                  fontWeight: 500,
                  color: on ? "var(--accent)" : "var(--txt3)",
                  border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
                  background: on ? "var(--accent-soft)" : "transparent",
                  padding: "5px 11px",
                  borderRadius: 999,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  fontFamily: "inherit",
                }}
              >
                {category}
              </button>
            )
          })}

          <button
            type="button"
            onClick={() => setFilters(AUDIT_FILTERS_CLEARED)}
            style={{
              fontSize: 11.5,
              color: "var(--txt4)",
              padding: "5px 8px",
              cursor: "pointer",
              border: "none",
              background: "transparent",
              fontFamily: "inherit",
            }}
          >
            Reset
          </button>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: COLUMNS,
            columnGap: 16,
            padding: "14px 22px 8px",
            fontSize: 10.5,
            letterSpacing: ".09em",
            color: "var(--txt4)",
          }}
        >
          <div>WHEN</div>
          <div>ACTOR</div>
          <div>ACTION</div>
          <div>CATEGORY</div>
          <div>SOURCE IP</div>
        </div>

        {isPending && (
          <div
            style={{
              padding: "26px 22px",
              borderTop: "1px solid var(--line2)",
              fontSize: 13,
              color: "var(--txt3)",
            }}
          >
            Loading…
          </div>
        )}

        {!isPending && rows.length === 0 && (
          <div
            style={{
              padding: "26px 22px",
              borderTop: "1px solid var(--line2)",
              fontSize: 13,
              color: "var(--txt3)",
            }}
          >
            No audit events match these filters.
          </div>
        )}

        {rows.map((a) => {
          /*
            THE SERVER'S ANSWER WINS, and `auditCategory()` is now only the
            fallback for a wire that did not carry one.

            Because the CHIP FILTER is server-side and the CHIP LABEL was
            not, the two could disagree on one screen: the endpoint selects
            rows with `AuditCategory::for($action)` — 87 arms — while this
            file re-derived the label from 42, whose keys are a strict subset.
            So lighting "Data" returned a row the client then painted
            "Platform", and lighting "Platform" hid a row whose own label read
            Platform. The server already serves `category` for exactly this
            reason ("Served rather than mapped again in the browser: one
            action must not read Security in the fleet log and Platform
            here") and the fleet log already consumes it; this surface was
            dropping it on the floor because `ActivityEntry` did not declare
            it.

            READING IT RATHER THAN PORTING THE MISSING ARMS is the point. A
            hand-synced mirror is the defect, not its absence — it would be
            correct until the 88th verb. The `??` keeps the old map as the
            wire-absent path, so a stale deploy degrades to today's behaviour
            instead of a blank chip, and `auditCategoryTone()` takes a plain
            string and defaults to grey, so an unrecognised server value
            cannot throw.
          */
          const category = a.category ?? auditCategory(a.action)
          const tone = auditCategoryTone(category)

          return (
            <div
              key={a.id}
              /*
               * THE DRAWN HOVER, and NOT an amber wash on our own rows.
               *
               * The row used to tint every SUPPORT_SESSION row
               * `var(--warn-bg)` so a school could tell our activity apart.
               * The canvas draws these rows uniformly (:3850) and
               * distinguishes nothing by actor inside the table — the actor
               * distinction is what the `aActors` filter segment is for
               * (:3821-3823), which ships. Which rows to wash, in which
               * colour and how strongly, were three decisions nobody drew,
               * and amber reads as a warning about the row rather than a
               * statement about who wrote it.
               *
               * What the row DOES draw is `style-hover="background:
               * var(--row-hover)"`, and it had none. Pointer handlers rather
               * than a CSS rule — through `litRow` and `litRowHandlers`,
               * the console shell's own answer, which `focus-ring.test.ts`
               * holds this whole module to. State written for the POINTER
               * ALONE leaves a keyboard sitting on a row that stays flat
               * while every mouse user watches it light up. The token is the
               * canvas's own, already in `platform-tokens.css`.
               */
              {...litRowHandlers(String(a.id), setHovered, setFocused)}
              style={{
                display: "grid",
                gridTemplateColumns: COLUMNS,
                columnGap: 16,
                alignItems: "center",
                padding: "11px 22px",
                fontSize: 12.5,
                borderTop: "1px solid var(--line2)",
                background:
                  litRow(hovered, focused) === String(a.id)
                    ? "var(--row-hover)"
                    : "transparent",
              }}
            >
              {/*
                THE FIVE CELLS AS DRAWN — canvas:3851-3855. Three of them had
                drifted, all in the same direction: the mono face had spread
                to cells the canvas sets in the body font, and the emphasis
                had moved from ACTOR to ACTION.

                  WHEN   mono 11.5px var(--txt3)   — was 11px var(--txt4)
                  ACTOR  font-weight 500, inherited colour
                                                   — was var(--txt2), no weight
                  ACTION var(--txt2), body font    — was mono 11.5px, and
                                                     amber on our own rows
              */}
              <div
                className="qhub-mono"
                style={{ fontSize: 11.5, color: "var(--txt3)" }}
              >
                {a.createdAt ? dayTimeWat(a.createdAt) : "—"}
              </div>
              <div
                style={{
                  fontWeight: 500,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {a.actor ?? "—"}
              </div>
              {/*
                THE ACTION COLUMN — B171 §12.

                It drew `{a.action}`, the raw machine verb, so this column
                read LOGIN fifty-two times down one school's own log and
                `TENANT_DEPARTMENT_CREATED` where it had anything longer to
                say. §12: "a row the server doesn't send a sentence for reads
                'Recorded {event}', for example 'Recorded login' … Raw verbs
                in capitals are never shown."

                B172 §1 completes it with the suffix: " · {entity}", the
                `entityType` in the same readable form — "Recorded create ·
                fee type" — and NO `entityId`, because "Database ids aren't
                shown to a registrar." The fleet log keeps its own §G3 suffix
                for Qverse staff, so two readers get two suffixes off one
                verb rule.

                AND NO MONO HERE: "On this per-institution log the school
                reads it too, so no mono and no capitals." This cell never
                had it; the sibling history cards still carry §G3's mono
                shape, which B172 scopes its removal away from.

                EVERY ROW ON THIS WIRE IS THE NO-SENTENCE CASE. The read
                serves `action`, `actor`, `actorDisplay`, `category`,
                `entityType`, `entityId`, `createdAt` and `ip`, and no
                sentence — so §12's first clause is the whole of this column.
                (This list said six fields against a wire that serves eight.
                `category` is now read at the row; `actorDisplay` still is
                not — this cell draws the raw handle — and which name a
                registrar should see is a drawn-copy question for Design.)

                AND `auditSentence()` IS DELIBERATELY NOT CALLED HERE. That is
                the fleet log's composer, written for B144 §G3 and for a
                Qverse-staff reader; §12 answered the question "should this
                surface borrow it" by giving this wording instead. B132 §3
                makes this log the school's own to read, which is why the
                ruling says the same words serve both.
              */}
              <div
                style={{
                  color: "var(--txt2)",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {auditActionLine(a.action, a.entityType)}
              </div>
              <div>
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 500,
                    padding: "3px 8px",
                    borderRadius: 6,
                    color: tone.color,
                    background: tone.background,
                  }}
                >
                  {category}
                </span>
              </div>
              <div
                className="qhub-mono"
                style={{ fontSize: 11, color: "var(--txt4)" }}
              >
                {a.ipAddress ?? "—"}
              </div>
            </div>
          )
        })}
      </div>

      {picking && (
        <DateRangeModal
          target="audit"
          value={filters.dates.range}
          onCancel={() => setPicking(false)}
          onApply={(range) => {
            setFilters({ ...filters, dates: chooseAuditRange(range) })
            setPicking(false)
          }}
        />
      )}
    </>
  )
}

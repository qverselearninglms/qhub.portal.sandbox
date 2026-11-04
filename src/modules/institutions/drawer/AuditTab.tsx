"use client"

import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"

import { dayTimeWat, daysFromToday, watDay } from "@/lib/datetime"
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
import { useInstitutionActivity } from "@/modules/platform-observability/hooks/use-observability"
import type { ActivityEntry } from "@/modules/platform-observability/types"

import { ConfigurationHistoryCard } from "./ConfigurationHistoryCard"
import { SupportSessionsCard } from "./SupportSessionsCard"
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

/** Whether a row survives all four filters (auditShown, MI:5104-5109). */
export function matchesAuditFilters(
  entry: ActivityEntry,
  filters: AuditFilters,
  now: Date = new Date()
): boolean {
  const category = auditCategory(entry.action)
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

  if (filters.actor !== "All" && actorClass(entry) !== filters.actor) {
    return false
  }

  if (filters.category !== "All" && category !== filters.category) return false

  return withinAuditDates(entry, filters.dates, now)
}

/**
 * The count beside the filters (aCount, MI:7287).
 *
 * Both figures, because "12 events" under a filter reads as the size of the
 * log rather than the size of the answer.
 */
export function auditCount(shown: number, total: number): string {
  return `${shown} of ${total} events`
}

/** The category chip's tone, as the fleet log already draws it. */
function categoryTone(category: AuditCategory): {
  color: string
  background: string
} {
  switch (category) {
    case "Security":
      return { color: "var(--neg)", background: "var(--neg-bg)" }
    case "Data":
      return { color: "var(--warn)", background: "var(--warn-bg)" }
    case "Access":
      return { color: "var(--accent)", background: "var(--accent-soft)" }
    default:
      return { color: "var(--txt3)", background: "var(--panel)" }
  }
}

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

  const { data: activity, isPending } = useInstitutionActivity(
    tenantId,
    AUDIT_WINDOW
  )

  const all = useMemo(() => activity ?? [], [activity])

  // The activity endpoint takes no filters at all, so all four are applied to
  // the window it served (AUDIT_WINDOW rows) rather than to the whole log.
  //
  // One clock for the whole pass: a render that straddled midnight in Lagos
  // would otherwise read "Today" as two different days down the same list.
  const rows = useMemo(() => {
    const now = new Date()

    return all.filter((a) => matchesAuditFilters(a, filters, now))
  }, [all, filters])

  return (
    <>
      <ConfigurationHistoryCard
        tenantId={tenantId}
        institution={institution}
        owner={owner}
      />

      <SupportSessionsCard sessions={sessions ?? []} />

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
            {auditCount(rows.length, all.length)}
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
          const category = auditCategory(a.action)
          const tone = categoryTone(category)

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
              <div
                style={{
                  color: "var(--txt2)",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {a.action}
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

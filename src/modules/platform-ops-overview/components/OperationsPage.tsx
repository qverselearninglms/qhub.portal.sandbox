"use client"

import { noConnection } from "@/lib/api-error"
import {
  NO_CONNECTION,
  READ_FAILED,
  writeFailure,
} from "@/modules/platform-fee-collection/drawn"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { dayTimeWat, dayWat, relDayTimeWat } from "@/lib/datetime"
import apiClient from "@/lib/clients/apiClient"
import {
  useConfirm,
  type ConfirmRequest,
} from "@/modules/platform-shared/ConfirmProvider"
import {
  TableFooter,
  useTablePage,
} from "@/modules/platform-shared/TableFooter"

import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import {
  useEstateOverview,
  useEstateTrends,
} from "@/modules/platform-observability/hooks/use-observability"
import { healthLabel } from "@/modules/platform-observability/health"
import type {
  EstateInstitution,
  HealthStatus,
} from "@/modules/platform-observability/types"
import { NoteDialog } from "@/modules/institutions/drawer/NoteDialog"
import { EscalateDialog } from "@/modules/institutions/drawer/EscalateDialog"
import { ProvisioningPanel } from "@/modules/institutions/components/ProvisioningPanel"
import { useProvisioningProgress as useRunProgress } from "@/modules/institutions/hooks/use-institution-mutations"
import {
  provisioningRunKeys,
  provisioningRunsService,
  type ProvisioningRunSummary,
} from "@/modules/institutions/services/provisioningRuns.service"
import {
  SupportSessionDialog,
  SupportSessionFrame,
  type SupportSession,
} from "@/modules/platform-shared/SupportSessionDialog"
import { TrendsChart } from "@/modules/platform-ops-overview/components/TrendsChart"
import { useProvisioningProgress } from "@/modules/platform-ops-overview/hooks/use-provisioning-progress"
import {
  useAcknowledgeAnomaly,
  useAnomalies,
  useIncidents,
  useUpgrades,
} from "@/modules/platform-ops-overview/hooks/use-ops-overview"
import type {
  Incident,
  Upgrade,
  UsageAnomaly,
} from "@/modules/platform-ops-overview/types"
import { LogIncidentDialog } from "@/modules/platform-ops-overview/components/LogIncidentDialog"
import { LogUpgradeDialog } from "@/modules/platform-ops-overview/components/LogUpgradeDialog"

type Tab = "health" | "incidents" | "provisioning" | "upgrades" | "anomalies"

const TABS: readonly Tab[] = [
  "health",
  "incidents",
  "provisioning",
  "upgrades",
  "anomalies",
] as const

/**
 * The tab a `?tab=` in the URL asks for, or the default.
 *
 * ADDED FOR A LINK THAT ALREADY NAMED A TAB: the institution drawer's
 * DEPLOYMENT card draws "Systems Overview → Provisioning" inside its
 * provisioning-failure line (MI:2506), and a link to this page that landed on
 * Tenant Health would be a pointer that names a destination it does not
 * reach.
 *
 * VALIDATED AGAINST THE LIST rather than cast: `?tab=` is whatever somebody
 * typed, and an unrecognised value falls back to the default instead of
 * rendering no panel at all.
 */
export function tabFromQuery(value: string | null): Tab {
  return TABS.includes(value as Tab) ? (value as Tab) : "health"
}

/**
 * Incidents, upgrades and usage anomalies — the operational half of Systems
 * Overview.
 *
 * Anomalies are auto-flagged against each institution's OWN baseline, never
 * hand-entered, and acknowledging one records "seen and judged expected"
 * rather than "fixed".
 */
export function SystemsOverviewPage() {
  const query = useSearchParams()
  const [tab, setTab] = useState<Tab>(() => tabFromQuery(query.get("tab")))
  const [logging, setLogging] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  /*
   * The file comes from the server, not from the rows on screen.
   *
   * The audit entry is written in the same request that produces the CSV, so
   * the log and the file cannot describe different rows — and the log is the
   * half somebody relies on months later.
   */
  const exportView = async () => {
    try {
      const blob = await apiClient.get<Blob>("/platform/overview/export", {
        access_token: true,
        responseType: "blob",
      })

      // A plain window.open cannot carry the Authorization header, and the
      // endpoint requires it — so the file is fetched, then handed to the
      // browser as an object URL.
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")

      link.href = url
      link.download = `tenant-health-${new Date().toISOString().slice(0, 10)}.csv`
      link.click()

      URL.revokeObjectURL(url)

      toast.success("Exported as CSV", {
        description: "Rows as filtered · the download is in the audit log.",
      })
    } catch (error) {
      /* B144 §A1's READ arm — an export that failed is a file that did not
       * arrive, not a change that did not land. */
      toast.error(noConnection(error) ? NO_CONNECTION : READ_FAILED)
    }
  }
  // 3M, as the draft opens on — a quarter is where a trend becomes visible.
  const [days, setDays] = useState(90)

  const { data: overview, isPending: overviewLoading } = useEstateOverview()
  const { data: trends, isFetching: trendsLoading } = useEstateTrends(days)
  const { data: incidents } = useIncidents("open")
  const { data: anomalies } = useAnomalies(false)
  const { data: upgrades } = useUpgrades()

  const needingAttention =
    (overview?.health.failing ?? 0) + (overview?.health.warning ?? 0)

  const { data: runs } = useProvisioningRuns()

  const provisioning = provisioningRows(
    overview?.institutions ?? [],
    runs?.data ?? []
  )
  const inFlight = inFlightCount(provisioning)

  const tabs: Array<[Tab, string, number | undefined]> = [
    ["health", "Tenant Health", needingAttention || undefined],
    ["incidents", "Incidents", incidents?.openCount || undefined],
    ["provisioning", "Provisioning", inFlight || undefined],
    [
      "upgrades",
      "Upgrades",
      (upgrades ?? []).filter((u) => u.status !== "COMPLETED").length ||
        undefined,
    ],
    ["anomalies", "Usage Anomalies", anomalies?.length || undefined],
  ]

  const note: Record<Tab, string> = {
    health:
      "Fed automatically by platform probes and sync results — nothing here is entered by hand.",
    incidents: "Logged by staff, or opened automatically by monitoring alarms.",
    provisioning:
      "Rows appear when a tenant is created via New institution on the Institutions page.",
    upgrades: "Rollouts logged here post to affected tenants' consoles.",
    anomalies:
      "Detected hourly against each tenant's own baseline. Acknowledge to silence — an acknowledged anomaly that then doubles is un-acknowledged and re-alerts.",
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          padding: 4,
          boxShadow: "var(--shadow-card)",
          display: "grid",
          gridTemplateColumns: "repeat(6, 1fr)",
        }}
      >
        <Kpi
          label="Institutions live"
          value={compact(overview?.totals.active ?? 0)}
          note={`of ${overview?.totals.institutions ?? 0}`}
          loading={overviewLoading}
        />
        <Kpi
          label="Active learners"
          value={compact(overview?.totals.students ?? 0)}
          note="estate-wide"
          loading={overviewLoading}
        />
        <Kpi
          label="Sessions now"
          value={compact(overview?.totals.sessionsNow ?? 0)}
          note="last 15 minutes"
          loading={overviewLoading}
        />
        <Kpi
          label="Uptime (30d)"
          // Null until something has been served. "—" says nothing has been
          // measured; "100%" would claim an estate that answered nothing was
          // perfectly available.
          value={
            overview?.totals.uptime30d === null ||
            overview?.totals.uptime30d === undefined
              ? "—"
              : `${overview.totals.uptime30d}%`
          }
          note="of requests served"
          loading={overviewLoading}
        />
        <Kpi
          label="Open tickets"
          value={compact(overview?.totals.openTickets ?? 0)}
          note="unresolved"
          tone={(overview?.totals.openTickets ?? 0) > 0 ? "warn" : undefined}
          loading={overviewLoading}
        />
        <Kpi
          label="Failed jobs · 24h"
          value={compact(overview?.totals.failedJobs24h ?? 0)}
          note="on the queue"
          tone={(overview?.totals.failedJobs24h ?? 0) > 0 ? "neg" : undefined}
          last
          loading={overviewLoading}
        />
      </div>

      <TrendsChart
        points={trends ?? []}
        days={days}
        onDaysChange={setDays}
        isLoading={trendsLoading}
      />

      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          boxShadow: "var(--shadow-card)",
          overflow: "hidden",
        }}
      >
        {/*
         * Folder tabs, not pills.
         *
         * They sit on the page background and the active one is painted
         * var(--card) so it merges into the card below — the 22px wedge
         * skewed 18 degrees is what gives each tab its angled right edge and
         * makes the active one read as continuous with the panel.
         */}
        <div
          style={{
            display: "flex",
            alignItems: "stretch",
            background: "var(--bg)",
            paddingTop: 8,
          }}
        >
          {tabs.map(([value, label, count], i) => {
            const on = tab === value
            const activeIdx = tabs.findIndex(([v]) => v === tab)

            return (
              <div
                key={value}
                style={{ display: "flex", alignItems: "stretch" }}
              >
                {/* Suppressed beside the active tab so nothing crosses the
                    seam where it joins the card. */}
                <div
                  style={{
                    width: 1,
                    alignSelf: "center",
                    height: 16,
                    background:
                      i === 0 || on || i === activeIdx + 1
                        ? "transparent"
                        : "var(--divider)",
                  }}
                />

                <button
                  type="button"
                  onClick={() => setTab(value)}
                  style={{
                    position: "relative",
                    zIndex: 1,
                    padding: "13px 12px 15px 20px",
                    fontSize: 13.5,
                    fontWeight: on ? 600 : 400,
                    color: on ? "var(--txt)" : "var(--txt3)",
                    cursor: "pointer",
                    background: on ? "var(--card)" : "transparent",
                    border: "none",
                    borderRadius: 0,
                    whiteSpace: "nowrap",
                    display: "flex",
                    alignItems: "center",
                    gap: 7,
                    fontFamily: "inherit",
                  }}
                >
                  {label}
                  {count !== undefined && (
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: "var(--neg)",
                        background: "var(--neg-bg)",
                        padding: "2px 7px",
                        borderRadius: 999,
                      }}
                    >
                      {count}
                    </span>
                  )}
                </button>

                <div
                  style={{
                    width: 22,
                    alignSelf: "stretch",
                    position: "relative",
                  }}
                >
                  <div
                    style={{
                      position: "absolute",
                      top: 0,
                      bottom: 0,
                      left: -11,
                      width: 22,
                      background: on ? "var(--card)" : "transparent",
                      transform: "skewX(18deg)",
                      transformOrigin: "top left",
                      borderRadius: "0 10px 0 0",
                    }}
                  />
                </div>
              </div>
            )
          })}

          <div
            style={{
              flex: "1 1 auto",
              display: "flex",
              justifyContent: "flex-end",
              alignItems: "center",
              padding: "0 18px 6px",
              position: "relative",
            }}
          >
            {menuOpen && (
              <div
                style={{
                  position: "absolute",
                  top: "calc(100% + 4px)",
                  right: 18,
                  zIndex: 55,
                  width: 250,
                  background: "var(--surface-solid)",
                  border: "1px solid var(--line-strong)",
                  borderRadius: 13,
                  boxShadow: "var(--shadow-pop)",
                  padding: 6,
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    void exportView()
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 9,
                    width: "100%",
                    fontSize: 12.5,
                    color: "var(--txt2)",
                    padding: "9px 11px",
                    borderRadius: 9,
                    cursor: "pointer",
                    border: "none",
                    background: "transparent",
                    fontFamily: "inherit",
                    textAlign: "left",
                  }}
                >
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="var(--icon)"
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3" />
                  </svg>
                  Download this view (CSV)
                </button>

                <div
                  style={{
                    fontSize: 10.5,
                    color: "var(--txt4)",
                    padding: "6px 11px 7px",
                    borderTop: "1px solid var(--line)",
                    marginTop: 4,
                  }}
                >
                  Exports the rows as filtered · the download is written to the
                  audit log
                </div>
              </div>
            )}

            {/*
              The control at the end of the tab strip, lifted as drawn.
              
              It carries no handler in the draft either — the only onClick in
              that block is the tab itself — so what it opens is a question for
              Design rather than something to invent. Rendered as a plain icon
              rather than a button until then: the draft's own product rule is
              that a control which reports success and does nothing is worse
              than no control, and a clickable-looking thing that opens nothing
              is exactly that.
            */}
            <button
              type="button"
              aria-label="View menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              style={{
                width: 32,
                height: 32,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                borderRadius: 9,
                border: "none",
                background: menuOpen ? "var(--panel)" : "transparent",
              }}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                strokeWidth={1.8}
                strokeLinecap="round"
                style={{ stroke: "var(--icon3)" }}
              >
                <path d="M5 7h14M8 12h11M11 17h8" />
                <circle
                  style={{ fill: "var(--icon3)" }}
                  cx="5"
                  cy="12"
                  r="1.2"
                />
                <circle
                  style={{ fill: "var(--icon3)" }}
                  cx="8"
                  cy="17"
                  r="1.2"
                />
              </svg>
            </button>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "12px 24px 2px",
          }}
        >
          <div style={{ fontSize: 12, color: "var(--txt3)" }}>{note[tab]}</div>

          {(tab === "incidents" || tab === "upgrades") && (
            <button
              type="button"
              onClick={() => setLogging(true)}
              style={{
                marginLeft: "auto",
                display: "flex",
                alignItems: "center",
                gap: 7,
                background: "var(--accent)",
                color: "#fff",
                fontSize: 12,
                fontWeight: 500,
                fontFamily: "inherit",
                border: "none",
                padding: "7px 13px",
                borderRadius: 9,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                strokeLinecap="round"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              {tab === "incidents" ? "Log incident" : "Log upgrade"}
            </button>
          )}
        </div>

        {logging && tab === "incidents" && (
          <LogIncidentDialog onClose={() => setLogging(false)} />
        )}
        {logging && tab === "upgrades" && (
          <LogUpgradeDialog onClose={() => setLogging(false)} />
        )}

        <div style={{ paddingBottom: 4 }}>
          {tab === "health" && <HealthTab />}
          {tab === "incidents" && <IncidentsTab />}
          {tab === "provisioning" && (
            <ProvisioningTab rows={provisioning} inFlight={inFlight} />
          )}
          {tab === "upgrades" && <UpgradesTab />}
          {tab === "anomalies" && <AnomaliesTab />}
        </div>
      </div>
    </div>
  )
}

// --- Tenant health ----------------------------------------------------------

const HEALTH_GRID = "150px 1.5fr 110px 110px 150px 110px 40px"
const INCIDENT_GRID = "120px minmax(0,1.9fr) minmax(0,1.2fr) 80px 120px 130px"
const PROVISIONING_GRID =
  "90px minmax(0,1.3fr) minmax(0,1.6fr) 130px 80px 130px"
const UPGRADE_GRID = "110px minmax(0,1.9fr) 110px 90px 120px 120px"
const ANOMALY_GRID =
  "110px minmax(0,1.2fr) minmax(0,1.4fr) 150px minmax(0,1.3fr) 170px"

function HealthTab() {
  const { data, isPending } = useEstateOverview()
  const all = data?.institutions ?? []
  const { rows, footer } = useTablePage(all)

  const [openId, setOpenId] = useState<number | null>(null)

  // The three surfaces the expanded row opens. Held here rather than in the
  // panel so only one can ever be open at a time.
  const [noting, setNoting] = useState<EstateInstitution | null>(null)
  const [console_, setConsole] = useState<EstateInstitution | null>(null)
  const [escalating, setEscalating] = useState<EstateInstitution | null>(null)

  const [session, setSession] = useState<SupportSession | null>(null)
  const [reason, setReason] = useState("")

  const confirm = useConfirm()
  const queryClient = useQueryClient()

  /*
   * Suspend and resume, on the same endpoint the institution drawer uses.
   * The draft puts these on the health panel as well, which is the point:
   * whoever is reading a degraded institution's row is the person who decides
   * to close its portal, and making them go and find another surface to do it
   * is how the decision gets postponed.
   */
  const lifecycle = useMutation({
    mutationFn: ({
      id,
      action,
    }: {
      id: number
      action: "suspend" | "resume"
    }) =>
      apiClient.post(
        `/platform/tenants/${id}/${action}`,
        {},
        { access_token: true }
      ),
    onSuccess: (_data, { action }) => {
      toast.success(action === "suspend" ? "Portal closed" : "Portal reopened")
      void queryClient.invalidateQueries({ queryKey: ["platform"] })
      void queryClient.invalidateQueries({
        queryKey: ["platform-observability"],
      })
    },
    onError: (error) => toast.error(writeFailure(error)),
  })

  return (
    <>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: HEALTH_GRID,
          columnGap: 18,
          padding: "14px 24px 10px",
          fontSize: 10.5,
          letterSpacing: ".09em",
          color: "var(--txt4)",
        }}
      >
        <div>LAST CAPTURE</div>
        <div>INSTITUTION</div>
        <div>PLAN</div>
        <div>LEARNERS</div>
        <div>TENANT HEALTH</div>
        <div>OPEN ISSUES</div>
        <div />
      </div>

      {isPending && <Loading />}

      {!isPending && all.length === 0 && (
        <Empty>No institutions on the estate yet.</Empty>
      )}

      {rows.map((r) => (
        <div key={r.id}>
          <div
            onClick={() => setOpenId(openId === r.id ? null : r.id)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                setOpenId(openId === r.id ? null : r.id)
              }
            }}
            style={{
              display: "grid",
              gridTemplateColumns: HEALTH_GRID,
              columnGap: 18,
              alignItems: "center",
              padding: "13px 24px",
              fontSize: 13.5,
              borderTop: "1px solid var(--line2)",
              cursor: "pointer",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 9,
                color: "var(--txt2)",
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 999,
                  background: healthDot(r.health),
                }}
              />
              <span style={{ fontSize: 12.5 }}>
                {r.capturedAt ? dayWat(r.capturedAt) : "never"}
              </span>
            </div>
            <div style={{ fontWeight: 500, color: "var(--txt)" }}>{r.name}</div>
            <div style={{ color: "var(--txt2)" }}>{r.plan ?? "—"}</div>
            <div
              className="qhub-mono"
              style={{ fontSize: 12.5, color: "var(--txt2)" }}
            >
              {r.students.toLocaleString()}
            </div>
            <div>
              <span
                className="qhub-mono"
                style={{
                  fontSize: 10.5,
                  letterSpacing: ".06em",
                  padding: "4px 9px",
                  borderRadius: 7,
                  ...healthTone(r.health),
                }}
              >
                {healthLabel(r.health)}
              </span>
            </div>
            {/* An em-dash at zero, not the word "none" — the column is a
                count, and a healthy institution should read as blank rather
                than as something to parse. */}
            <div
              style={{
                color: r.issues === 0 ? "var(--txt4)" : "var(--neg)",
                fontWeight: r.issues === 0 ? 400 : 600,
              }}
            >
              {r.issues === 0 ? "—" : r.issues}
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                color: "var(--txt4)",
              }}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
                style={{
                  transform: openId === r.id ? "rotate(180deg)" : "none",
                  transition: "transform .18s",
                }}
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            </div>
          </div>

          {openId === r.id && (
            <HealthRowPanel
              institution={r}
              onNote={() => setNoting(r)}
              onOpenConsole={() => setConsole(r)}
              onEscalate={() => setEscalating(r)}
              onSuspend={async () => {
                const ok = await confirm(suspendConfirm(r.name, r.students))

                if (ok) lifecycle.mutate({ id: r.id, action: "suspend" })
              }}
              onResume={async () => {
                const ok = await confirm(resumeConfirm(r.name))

                if (ok) lifecycle.mutate({ id: r.id, action: "resume" })
              }}
            />
          )}
        </div>
      ))}

      {all.length > 0 && (
        <TableFooter
          {...footer}
          summary={`${rows.length} of ${all.length} ${all.length === 1 ? "institution" : "institutions"} · health recomputed every 5 minutes`}
        />
      )}

      {noting !== null && (
        <NoteDialog
          tenantId={noting.id}
          institution={noting.name}
          onClose={() => setNoting(null)}
        />
      )}

      {console_ !== null && (
        <SupportSessionDialog
          tenantId={console_.id}
          name={console_.name}
          slug={console_.slug}
          onReason={setReason}
          onClose={() => setConsole(null)}
          onOpened={setSession}
        />
      )}

      {session !== null && (
        <SupportSessionFrame
          session={session}
          institution={console_?.name ?? ""}
          slug={console_?.slug ?? ""}
          reason={reason}
          onEnd={() => setSession(null)}
        />
      )}

      {escalating !== null && (
        <EscalateDialog
          tenantId={escalating.id}
          name={escalating.name}
          onClose={() => setEscalating(null)}
        />
      )}
    </>
  )
}

/**
 * The expanded institution row, lifted from the draft.
 *
 * A bordered panel inset from the row, not a nested table — it is a detail
 * view of one institution, and the three actions along the bottom are the
 * whole reason to open it: look inside, escalate, or write down what the next
 * person needs to know.
 */
/**
 * The marker the draft puts beside a figure QHub derived rather than measured.
 *
 * Storage consumed and the health score are both rolled up by the collector,
 * and the draft labels them so nobody reads them as a direct reading off the
 * institution's own database.
 */
function AiBadge() {
  return (
    <span
      style={{
        fontSize: 9.5,
        letterSpacing: ".06em",
        border: "1px solid var(--line-strong)",
        borderRadius: 5,
        padding: "1px 5px",
        color: "var(--icon2)",
      }}
    >
      AI
    </span>
  )
}

/** 1.24M rather than 1,240,000 — the strip has six columns to fit. */
function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 10_000) return `${(n / 1000).toFixed(1)}k`

  return n.toLocaleString()
}

/** 1.8 TB, not 1980000000000. */
function formatBytes(n: number): string {
  if (n <= 0) return "0 MB"

  const units = ["B", "KB", "MB", "GB", "TB"]
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)))
  const value = n / 1024 ** i

  return `${value >= 10 || i === 0 ? Math.round(value) : value.toFixed(1)} ${units[i]}`
}

/**
 * An internal note, as GET /platform/tenants/{id}/notes returns it
 * (PlatformTenantControlController::notes).
 *
 * The relation is ordered by id descending, so the first row is the latest —
 * which is the one the panel shows (README 131-133).
 */
export type TenantNote = {
  id: number
  body: string
  /** Null where the author's account is gone. */
  author: string | null
  createdAt: string | null
}

/**
 * Which ceiling the storage figure is measured against (D16b: README
 * 1159-1161, canvas MI:463-464).
 *
 * The number above it counts FILE bytes, and the database has a ceiling of
 * its own; printing one figure against one unnamed limit read as a single
 * quota that neither of them is. So the sentence names its own limit and says
 * where the other one lives.
 *
 * A quota nobody has set is "—" — the unmeasured mark this console uses
 * everywhere — never a ceiling of zero and never a silent blank.
 */
export function storageQuotaLine(quotaBytes: number | null): string {
  const quota = quotaBytes === null ? "—" : formatBytes(quotaBytes)

  return `(files · of ${quota} file-storage quota — the database quota is separate, in the drawer)`
}

/**
 * What no quota actually means, drawn with the Addis Ababa seed (README
 * 1311-1313; canvas MI:7070).
 *
 * The drawn no-quota state is usage, a quota of "—", and this sentence on its
 * own line — so it is rendered that way here too, under the line that names
 * the limit.
 */
export const NO_QUOTA_NOTE =
  "no quota set — nothing warns before the disk does; set one from Named operations"

/**
 * The dated header over the latest note: "(3 Aug · 15:17)" (canvas MI:469).
 *
 * Empty when there is no note to date, because an undated header would be a
 * heading over nothing.
 */
export function noteStamp(note: TenantNote | null): string {
  if (note === null || note.createdAt === null) return ""

  return `(${dayTimeWat(note.createdAt)})`
}

/**
 * The latest note itself: "{text} — {who}, {when}" (canvas MI:473).
 *
 * Same discipline as the re-alert line — a fact the API has not sent is left
 * out rather than guessed at, so a note whose author's account is gone still
 * says the true half.
 */
export function latestNoteLine(
  note: TenantNote,
  now: Date = new Date()
): string {
  const who = note.author ?? ""
  const when = note.createdAt === null ? "" : relDayTimeWat(note.createdAt, now)
  const by = [who, when].filter((part) => part !== "").join(", ")

  return by === "" ? note.body : `${note.body} — ${by}`
}

/**
 * The beat before suspending, from the health panel (canvas MI:4884-4885).
 *
 * The panel's body is the short form of the drawer's: it still says who loses
 * access and that nothing is lost, and it still names the two facts an
 * operator is accountable for — the act is logged, and the institution's
 * primary admin hears about it. Both are true of the endpoint this calls:
 * PlatformTenantControlController::suspend writes the TENANT_SUSPENDED audit
 * entry and notifies the primary admin on the transition into suspension.
 */
export function suspendConfirm(
  institution: string,
  students: number
): ConfirmRequest {
  return {
    title: `Suspend ${institution}?`,
    body:
      "Suspension closes the tenant portal on its very next request — " +
      `${students.toLocaleString()} learners and all staff lose access ` +
      "mid-session. Data, billing and history are untouched; resuming is " +
      "immediate. Logged, and the primary admin is notified.",
    label: "Suspend tenant",
    danger: true,
  }
}

/**
 * The beat before reopening, in the drawer's own words (InstitutionDrawer.tsx
 * :860, drawn MI:6478-6484).
 *
 * The panel's Resume reopens the same tenant through the same endpoint as the
 * drawer's, so it asks the same question — one reopening, one wording — and
 * the words are the drawer's shipped ConfirmRequest lifted character for
 * character, not a second draft of it. The beat for that act is drawn in the
 * drawer (MI:6478-6484); the health row is drawn reopening straight away
 * (MI:5029-5030), and a portal that reopens without asking here while the
 * drawer asks is the same act answered two ways, so this surface adopts the
 * drawn beat.
 *
 * It is written out on this surface rather than imported from the drawer for
 * the same reason suspendConfirm above it is: importing InstitutionDrawer.tsx
 * pulls its whole tab graph into this route, and with it InfrastructureTab ->
 * use-platform-settings -> backendAuth, which calls apiClient.setRefreshHandler
 * at module scope. That edge reds both of this page's test suites at import
 * time. confirm-sweep.test.ts pins the two wordings equal, so the copy cannot
 * drift apart while the duplication stands.
 *
 * Not drawn in the danger tone: reopening a portal is not the dangerous
 * direction.
 */
export function resumeConfirm(institution: string): ConfirmRequest {
  return {
    title: `Resume ${institution}?`,
    body: "The portal reopens immediately for all learners and staff. The suspension stays in the audit history.",
    label: "Resume tenant",
  }
}

function HealthRowPanel({
  institution,
  onNote,
  onOpenConsole,
  onEscalate,
  onSuspend,
  onResume,
}: {
  institution: EstateInstitution
  onNote: () => void
  onOpenConsole: () => void
  onEscalate: () => void
  onSuspend: () => void
  onResume: () => void
}) {
  const suspended = institution.status === "SUSPENDED"

  /*
   * The notes for the row that is open, and only that row.
   *
   * The panel mounts when its row is expanded and unmounts when it closes, so
   * this asks for one institution's notes at a time rather than every
   * institution's up front. The key sits under ["platform"], which is what
   * NoteDialog invalidates when a note is saved, so writing one puts it
   * straight into this panel.
   */
  const notes = useQuery({
    queryKey: ["platform", "tenant-notes", institution.id],
    queryFn: async () =>
      (
        await apiClient.get<{ data: TenantNote[] }>(
          `/platform/tenants/${institution.id}/notes`,
          { access_token: true }
        )
      ).data,
  })

  const latestNote = notes.data?.[0] ?? null

  return (
    <div
      style={{
        margin: "0 16px 14px",
        border: "1.5px solid var(--accent)",
        borderRadius: 16,
        background: "var(--panel-open)",
        padding: "20px 22px",
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1.35fr 1fr 150px",
          gap: 28,
          alignItems: "start",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "auto 1fr",
            gap: "12px 22px",
            fontSize: 13.5,
            alignItems: "center",
            whiteSpace: "nowrap",
          }}
        >
          <div style={{ color: "var(--txt3)" }}>Modules Enabled</div>
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
            {institution.modules.length === 0 && (
              <span style={{ color: "var(--txt3)" }}>None enabled</span>
            )}
            {institution.modules.map((module) => (
              <span
                key={module}
                style={{
                  fontSize: 12,
                  padding: "4px 10px",
                  borderRadius: 8,
                  border: "1px solid var(--accent-brd)",
                  color: "var(--accent)",
                  whiteSpace: "nowrap",
                }}
              >
                {module}
              </span>
            ))}
          </div>

          {/* The SIS Integration row is gone with the rest of the SIS
              survivals (README Q26): QHub runs no student-information-system
              sync, so a row naming one — "Banner ERP (nightly sync · last
              02:14)" in the draft — described a thing that does not exist. */}

          <div
            style={{
              color: "var(--txt3)",
              display: "flex",
              alignItems: "center",
              gap: 7,
            }}
          >
            Storage Consumed <AiBadge />
          </div>
          <div>
            <div>
              <b style={{ fontWeight: 600 }}>
                {formatBytes(institution.storage.usedBytes)}
              </b>{" "}
              <span style={{ color: "var(--txt3)" }}>
                {storageQuotaLine(institution.storage.quotaBytes)}
              </span>
            </div>
            {institution.storage.quotaBytes === null && (
              <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 4 }}>
                {NO_QUOTA_NOTE}
              </div>
            )}
          </div>

          <div
            style={{
              color: "var(--txt3)",
              display: "flex",
              alignItems: "center",
              gap: 7,
            }}
          >
            Health Score <AiBadge />
          </div>
          <div>
            {institution.healthScore === null ? (
              /* Never scored is not zero: the collector has not run for this
                 institution yet, and 0 would read as "in trouble". The mark
                 for it is the em dash this console uses for everything
                 unmeasured — the same one the OPEN ISSUES column shows — not
                 a sentence of its own. */
              <span style={{ color: "var(--txt3)" }}>—</span>
            ) : (
              <>
                <b style={{ fontWeight: 600 }}>{institution.healthScore}</b>{" "}
                <span style={{ color: "var(--txt3)" }}>
                  ({healthLabel(institution.health)})
                </span>
              </>
            )}
          </div>
        </div>

        <div style={{ fontSize: 13.5 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontWeight: 600 }}>Note</span>
            {latestNote !== null && (
              <span style={{ color: "var(--txt3)" }}>
                {noteStamp(latestNote)}
              </span>
            )}
          </div>
          <p
            style={{
              margin: "8px 0 14px",
              color: "var(--txt2)",
              lineHeight: 1.55,
              textWrap: "pretty",
            }}
          >
            Internal and timestamped. The institution never sees these.
          </p>
          {/* The latest note, drawn (MI:471-474) as the panel's memory: what
              the last person who touched this institution wrote, with their
              name and the day against it. Nothing stands here until the notes
              have arrived, because a placeholder note is a note. */}
          {latestNote !== null && (
            <div
              style={{
                fontSize: 12,
                color: "var(--txt3)",
                marginBottom: 10,
                borderLeft: "2px solid var(--accent-brd)",
                paddingLeft: 10,
                lineHeight: 1.55,
                textWrap: "pretty",
              }}
            >
              {latestNoteLine(latestNote)}
            </div>
          )}
          <button
            type="button"
            onClick={onNote}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 7,
              color: "var(--accent)",
              fontWeight: 500,
              cursor: "pointer",
              background: "none",
              border: "none",
              padding: 0,
              fontSize: 13.5,
              fontFamily: "inherit",
            }}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <rect x="4" y="4" width="16" height="16" rx="4" />
              <path d="M12 9v6M9 12h6" />
            </svg>
            New Note
          </button>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 6,
          }}
        >
          <HealthDonut
            score={institution.healthScore}
            health={institution.health}
          />
        </div>
      </div>

      {suspended && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginTop: 16,
            background: "var(--neg-bg)",
            border: "1px solid var(--neg)",
            borderRadius: 11,
            padding: "10px 14px",
            fontSize: 12.5,
            color: "var(--txt)",
          }}
        >
          This tenant is suspended &mdash; the portal is closed to all learners
          and staff. Data and billing are untouched.
        </div>
      )}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginTop: 20,
        }}
      >
        <button
          type="button"
          onClick={onOpenConsole}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 9,
            background: "var(--accent)",
            color: "#fff",
            fontSize: 13.5,
            fontWeight: 500,
            padding: "11px 18px",
            borderRadius: 11,
            border: "none",
            cursor: "pointer",
            whiteSpace: "nowrap",
            fontFamily: "inherit",
          }}
        >
          Open Tenant Console
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M7 17L17 7M9 7h8v8" />
          </svg>
        </button>

        <button
          type="button"
          onClick={onEscalate}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 9,
            background: "var(--accent-soft)",
            color: "var(--accent)",
            fontSize: 13.5,
            fontWeight: 500,
            padding: "11px 18px",
            borderRadius: 11,
            border: "none",
            cursor: "pointer",
            whiteSpace: "nowrap",
            fontFamily: "inherit",
          }}
        >
          Escalate to Engineering
        </button>

        {suspended ? (
          <button
            type="button"
            onClick={onResume}
            style={{
              marginLeft: "auto",
              display: "flex",
              alignItems: "center",
              gap: 9,
              border: "1px solid var(--accent)",
              background: "transparent",
              color: "var(--accent)",
              fontSize: 13.5,
              fontWeight: 500,
              fontFamily: "inherit",
              padding: "11px 18px",
              borderRadius: 11,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            Resume Tenant
          </button>
        ) : (
          <button
            type="button"
            onClick={onSuspend}
            style={{
              marginLeft: "auto",
              display: "flex",
              alignItems: "center",
              gap: 9,
              border: "1px solid var(--line-strong)",
              background: "transparent",
              color: "var(--txt2)",
              fontSize: 13.5,
              fontFamily: "inherit",
              padding: "11px 18px",
              borderRadius: 11,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            Suspend Tenant
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
            >
              <rect x="3.5" y="5" width="17" height="4" rx="1.5" />
              <path d="M5.5 9v9.5h13V9M10 13h4" />
            </svg>
          </button>
        )}
      </div>
    </div>
  )
}

/** The draft's ring, drawn from the institution's own health. */
function HealthDonut({
  score,
  health,
}: {
  score: number | null
  health: HealthStatus
}) {
  /*
   * The ring is the score, not the issue count.
   *
   * The draft draws it as `stroke-dasharray="224 264"` against r=42 — 85% of
   * the circumference for a score of 85. An earlier version filled it from
   * open issues instead, which meant a perfectly healthy institution with one
   * stale check drew the same ring as one scoring 83.
   */
  const circumference = 2 * Math.PI * 42

  const tone =
    health === "OK"
      ? "var(--accent)"
      : health === "WARN"
        ? "var(--warn)"
        : "var(--neg)"

  // Never scored is not zero. An empty ring reading 0 says "this institution
  // is in trouble"; the truth is that the collector has not reached it.
  const filled = score === null ? 0 : Math.min(100, Math.max(0, score)) / 100

  return (
    <div style={{ position: "relative", width: 96, height: 96 }}>
      <svg width="96" height="96" viewBox="0 0 96 96">
        <circle
          style={{ stroke: "var(--donut-track)" }}
          cx="48"
          cy="48"
          r="42"
          fill="none"
          strokeWidth="6"
        />
        <circle
          style={{ stroke: tone }}
          cx="48"
          cy="48"
          r="42"
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={`${Math.round(circumference * filled)} ${Math.round(circumference)}`}
          transform="rotate(-90 48 48)"
        />
      </svg>
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em" }}
        >
          {score === null ? "—" : score}
        </div>
        <div style={{ fontSize: 10.5, color: "var(--txt3)" }}>Health</div>
      </div>
    </div>
  )
}

// --- Provisioning -----------------------------------------------------------

/**
 * The runs the estate list cannot show.
 *
 * Bundle 67 ruling 26 (README:1512-1514) puts two states on this tab, and the
 * institutions list reaches neither honestly. A PAUSED run's tenant keeps the
 * PROVISIONING it was created with (TenantProvisioningService.php:104; the
 * pause at :277-300 writes the run, never the tenant's status), so it arrived
 * here indistinguishable from a build in flight; a TIMED OUT run has had its
 * tenant record deleted (:554-557), so it arrived here not at all. Both come off
 * /platform/provisioning-runs, which returns exactly those two statuses
 * (PlatformProvisioningRunsController::index) with pausedAt, answersKeptUntil
 * and the kept answers beside them.
 *
 * The same options the wizard reads it with: a minute of staleness, and no
 * retry, because the list takes institutions.create rather than the reading
 * permission the rest of this tab takes — an operator who lacks it sees the
 * in-flight rows and nothing else, which is what this tab showed before the
 * endpoint existed.
 */
function useProvisioningRuns() {
  return useQuery({
    queryKey: provisioningRunKeys.list(),
    queryFn: () => provisioningRunsService.list(),
    staleTime: 60_000,
    retry: false,
  })
}

/**
 * One row of the Provisioning tab: a run the endpoint named, or a tenant the
 * estate list says is still being built.
 */
export type ProvisioningTabRow =
  | { kind: "run"; run: ProvisioningRunSummary }
  | { kind: "tenant"; id: number; name: string; slug: string }

/**
 * The tab's rows, from both of its sources, in the order they can be acted on.
 *
 * The runs endpoint is not a replacement for the estate list — it answers with
 * PAUSED and TIMED OUT only, so a queued or running build appears in the
 * institutions list and nowhere else. It is not a supplement either: a paused
 * run's tenant is in BOTH, and a row drawn from the tenant is the one that
 * cannot say what the run is waiting for. So the run wins wherever they
 * overlap, and the tenant row is dropped rather than shown twice.
 *
 * The controller's own ordering principle carried across the merged list:
 * "the ones somebody can still act on first". A paused run has a deadline
 * running against it, a build in flight is running on its own, and a timed-out
 * run is finished and is read to start again from.
 */
export function provisioningRows(
  institutions: EstateInstitution[],
  runs: ProvisioningRunSummary[]
): ProvisioningTabRow[] {
  const covered = new Set(
    runs
      .map((run) => run.tenantId)
      .filter((id): id is number => typeof id === "number")
  )

  const paused = runs.filter((run) => !run.timedOut)
  const timedOut = runs.filter((run) => run.timedOut)

  const building = institutions
    .filter((i) => i.status === "PROVISIONING" && !covered.has(i.id))
    .map(
      (i): ProvisioningTabRow => ({
        kind: "tenant",
        id: i.id,
        name: i.name,
        slug: i.slug,
      })
    )

  return [
    ...paused.map((run): ProvisioningTabRow => ({ kind: "run", run })),
    ...building,
    ...timedOut.map((run): ProvisioningTabRow => ({ kind: "run", run })),
  ]
}

/**
 * How many of those rows are still onboardings in flight.
 *
 * The drawn footer counts "onboardings in flight" (MI:6000) and the tab's
 * badge counts the same thing. A timed-out run is listed — that is the whole
 * point of ruling 26's second row — but it is not in flight, and counting it
 * as one would make the drawn sentence false.
 */
export function inFlightCount(rows: ProvisioningTabRow[]): number {
  return rows.filter((row) => row.kind === "tenant" || !row.run.timedOut).length
}

function ProvisioningTab({
  rows: all,
  inFlight,
}: {
  rows: ProvisioningTabRow[]
  inFlight: number
}) {
  const { rows, footer } = useTablePage(all)

  if (all.length === 0) {
    return <Empty>Nothing being provisioned right now.</Empty>
  }

  return (
    <>
      <TableHead
        grid={PROVISIONING_GRID}
        cols={["STARTED", "INSTITUTION", "STAGE", "OWNER", "ENV", "STATUS"]}
      />
      {rows.map((r) =>
        r.kind === "run" ? (
          <ProvisioningRunRow key={`run-${r.run.id}`} run={r.run} />
        ) : (
          <ProvisioningRow
            key={r.id}
            tenantId={r.id}
            name={r.name}
            slug={r.slug}
          />
        )
      )}
      <TableFooter
        {...footer}
        summary={`${inFlight} ${inFlight === 1 ? "onboarding" : "onboardings"} in flight`}
      />
    </>
  )
}

/**
 * One onboarding in flight, followed to the last of its steps.
 *
 * Not "ten of ten", which this said while the catalogue held eleven and now
 * holds twelve. The row's own rendering has always been data-driven
 * (`Stage {completed + 1} of {total}`), so only the sentence was ever wrong —
 * but it is the sentence a reader would trust when deciding whether the
 * numbers below need touching after a step is added. They do not.
 *
 * Polls only while it is still running — a finished build that keeps asking is
 * just noise on the server.
 */
function ProvisioningRow({
  tenantId,
  name,
}: {
  tenantId: number
  name: string
  slug: string
}) {
  const { data } = useProvisioningProgress(tenantId)

  // "Stage 3 of 7" is what the draft shows, and it is the useful phrasing:
  // a bare percentage does not say what is happening right now.
  const stage =
    data === undefined
      ? "…"
      : data.status === "FAILED"
        ? `Failed at ${data.failedAt ?? "an unknown step"}`
        : data.status === "QUEUED"
          ? "Waiting to start"
          : (data.steps.find((step) => !step.done)?.label ?? "Finishing up")

  /*
   * The same run, arriving the long way round.
   *
   * A paused run is normally a row of its own, off the runs endpoint — but
   * that endpoint takes institutions.create, and a reader who only has
   * institutions.read gets this row instead, built from the tenant that is
   * still PROVISIONING. It wears ruling 26's dot and sentence rather than a
   * chip, because the alternative is pillFor printing the stored
   * PAUSED_AWAITING_CREDENTIAL at them in the neutral tone a finished run
   * wears. No Resume: reaching the credential takes the permission this
   * reader has just been refused, and a control that cannot act is withheld.
   *
   * The hours clause is not here either. This row is the tenant's progress,
   * not the run's; it carries no pausedAt to count from, and ruling 26's
   * count is a fact about a clock rather than a phrase.
   */
  const paused = data?.status === "PAUSED_AWAITING_CREDENTIAL"

  return (
    <TableRow grid={PROVISIONING_GRID}>
      <WhenCell>{shortWhen(data?.startedAt ?? null)}</WhenCell>
      <TitleCell>{name}</TitleCell>
      {paused ? (
        <StateCell dot="var(--warn)">{PAUSED_ROW_LINE}</StateCell>
      ) : (
        <MutedCell>
          {data === undefined
            ? "…"
            : `Stage ${Math.min(data.completed + 1, data.total)} of ${data.total} — ${stage}`}
        </MutedCell>
      )}
      <MutedCell>{data?.owner ?? "Unassigned"}</MutedCell>
      <MutedCell mono>{data?.environment ?? "—"}</MutedCell>
      <div>
        {!paused && (
          <StatusPill
            pill={pillFor(PROVISIONING_STATUS, data?.status ?? "QUEUED")}
          />
        )}
      </div>
    </TableRow>
  )
}

/*
 * Ruling 26's two rows, character for character (README:1512-1514).
 *
 * It overturns decision D-29, which gave both states a status pill on the
 * shape every other table here uses. A pill carries a word; these rows carry a
 * sentence and a way out of it, and the ruling replaces the chip with a dot
 * for exactly that reason. What D-29 said that the ruling does not touch —
 * that the row opens the drawn block — still holds, and is how Resume reaches
 * the credential prompt below.
 */
const PAUSED_ROW_LINE = "PAUSED · waiting for credential"
const TIMED_OUT_ROW_LINE = "TIMED OUT · cleaned up · answers kept 30 days"
const RESUME_RUN = "Resume"
const START_AGAIN = "Start again (prefilled)"

/**
 * How long the run has been waiting, in whole hours.
 *
 * Null when the API has not said, which is the one case the ruled "· {n}h"
 * cannot be written: an hour count is a fact about a clock, and there is no
 * honest number to put there. A run paused in the future — a console whose
 * clock is behind the server's — is the same case rather than a negative age.
 */
export function pausedHours(
  run: ProvisioningRunSummary,
  now: Date = new Date()
): number | null {
  if (run.pausedAt === null) return null

  const paused = Date.parse(run.pausedAt)

  if (Number.isNaN(paused)) return null

  const hours = Math.floor((now.getTime() - paused) / 3_600_000)

  return hours < 0 ? null : hours
}

/**
 * The line ruling 26 puts on the row, for whichever of the two states it is.
 *
 * The hours clause is dropped rather than filled with a guess when there is no
 * pausedAt to count from — the rest of the sentence is still true, and "· 0h"
 * on a run that has been waiting since yesterday would not be.
 */
export function provisioningRunLine(
  run: ProvisioningRunSummary,
  now: Date = new Date()
): string {
  if (run.timedOut) return TIMED_OUT_ROW_LINE

  const hours = pausedHours(run, now)

  return hours === null ? PAUSED_ROW_LINE : `${PAUSED_ROW_LINE} · ${hours}h`
}

/** Amber while somebody can still end the wait; muted once nobody did. */
export function provisioningRunDot(run: ProvisioningRunSummary): string {
  return run.timedOut ? "var(--txt3)" : "var(--warn)"
}

/**
 * A run row: the four columns the canvas draws from the run's own fields, and
 * ruling 26's dot, sentence and control in place of the stage and the pill.
 *
 * The sentence sits in the STAGE cell because that is the cell this table
 * already uses for what the run is doing right now, and it is the only track
 * wide enough to hold a sentence; the control takes the STATUS cell, beside
 * the row's end, where the Usage Anomalies table already puts a row's one
 * action. The drawn grid is untouched, and so is every row that is neither
 * paused nor lapsed.
 */
function RunRow({
  run,
  action,
}: {
  run: ProvisioningRunSummary
  action: React.ReactNode
}) {
  return (
    <TableRow grid={PROVISIONING_GRID}>
      <WhenCell>{shortWhen(run.startedAt)}</WhenCell>
      {/* Null once a lapsed run's answers have been pruned, and then null on
          purpose: the row still says an onboarding timed out on that date. */}
      <TitleCell>{run.name ?? "—"}</TitleCell>
      <StateCell dot={provisioningRunDot(run)} muted={run.timedOut}>
        {provisioningRunLine(run)}
      </StateCell>
      <MutedCell>{run.owner ?? "Unassigned"}</MutedCell>
      <MutedCell mono>{run.environment ?? "—"}</MutedCell>
      <div>{action}</div>
    </TableRow>
  )
}

/**
 * Ruling 26's dot and sentence where this table used to put a chip.
 *
 * The dot is the health table's, 6px on its own row (:650-657); the sentence
 * is the STAGE cell's own size and colour. Nothing new is drawn — the ruling
 * moves what a status looks like on these two rows, not what this console's
 * parts are.
 */
function StateCell({
  dot,
  muted,
  children,
}: {
  dot: string
  muted?: boolean
  children: React.ReactNode
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 9,
        minWidth: 0,
        fontSize: 12.5,
        color: muted === true ? "var(--txt3)" : "var(--txt2)",
      }}
    >
      <span
        style={{
          flex: "0 0 auto",
          width: 6,
          height: 6,
          borderRadius: 999,
          background: dot,
        }}
      />
      <span
        style={{
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {children}
      </span>
    </div>
  )
}

/** The ghost control the Usage Anomalies row already uses for its one action. */
function RowAction({
  onClick,
  children,
}: {
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        border: "1px solid var(--line-strong)",
        background: "transparent",
        color: "var(--txt2)",
        fontSize: 11,
        fontWeight: 500,
        fontFamily: "inherit",
        padding: "4px 9px",
        borderRadius: 8,
        cursor: "pointer",
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </button>
  )
}

function ProvisioningRunRow({ run }: { run: ProvisioningRunSummary }) {
  if (run.timedOut) return <TimedOutRunRow run={run} />

  // A paused run's tenant record exists — that is what the pause is holding
  // open — so this is the null the type allows and the data does not produce.
  // Without an id there is nothing to resume, and a control that cannot act is
  // withheld rather than drawn dead.
  if (run.tenantId === null) return <RunRow run={run} action={null} />

  return <PausedRunRow run={run} tenantId={run.tenantId} />
}

/**
 * What the Resume control and the block under it are each looking at.
 *
 * Two facts, not one. RESUMED is "the run has stopped waiting on a person",
 * which is what closes the block; OPEN is "the block is on screen". They come
 * apart for exactly as long as it takes the row to hear about the resume, and
 * collapsing them into the single derived flag the block is rendered from
 * left the control setting a flag that was already set — a no-op React bails
 * out of, which is a Resume button that never opens anything again. So the
 * caller names both: it renders on OPEN, and clears its own flag on RESUMED.
 *
 * The flag is WHEN the prompt was opened rather than whether it is, and both
 * facts fall out of it against the moment the progress in hand was fetched:
 *
 *   - a reading older than the click is the previous prompt's, left in the
 *     cache under this run's key; a run is still waiting until its own answer
 *     says otherwise, so the block opens on the click and not on the round
 *     trip, and `undefined` — nothing fetched at all — reads the same way;
 *   - a reading newer than the click is this prompt's own, and it decides.
 *
 * A boolean could not do either. Opening again would have asked for a flag
 * that a self-close left standing, which React drops — a Resume that never
 * opens anything again — and the stale reading would have shut the block a
 * second time before its own fetch landed. A fresh timestamp is never the
 * value already there, and is always newer than the reading that closed the
 * last prompt.
 */
export function resumePromptState(
  openedAt: number | null,
  awaitingCredential: boolean | undefined,
  dataUpdatedAt: number
): { open: boolean; resumed: boolean } {
  const resumed =
    openedAt !== null &&
    dataUpdatedAt > openedAt &&
    awaitingCredential === false

  return { open: openedAt !== null && !resumed, resumed }
}

/**
 * The paused row, and the credential prompt behind its Resume.
 *
 * "Anyone with the onboarding permission can supply the credential from the
 * Provisioning tab" (README:1718-1719, drawn MI:3678) — this row is that
 * sentence kept. Resume opens the drawn block rather than posting anything:
 * the credential IS the resume, and the one-time masked prompt the design
 * rules for it (README:1716-1717) is the block's own, wired to
 * useResumeProvisioning there. Re-drawing that prompt beside this table would
 * be a second place a database password exists in a browser, which is the one
 * thing its own copy promises it is not.
 *
 * The block closes itself the moment the run stops waiting on a person, so
 * the wizard-only exits inside it — "Back to the form", "Retry as-is", the
 * done state's button — are unreachable from here, and all three are the same
 * act on this surface: close. The progress query is the one the block polls,
 * read under the same key, so watching it costs no second request.
 *
 * And the row goes with the block. A resumed run is neither of the two states
 * the endpoint answers with, so the list is refetched on the same beat that
 * closes the prompt: the operator who just supplied the credential is not
 * left reading "PAUSED · waiting for credential" about a build that is now
 * running. It comes back as a build in flight, off the estate list, once the
 * run stops covering its tenant.
 */
function PausedRunRow({
  run,
  tenantId,
}: {
  run: ProvisioningRunSummary
  tenantId: number
}) {
  const queryClient = useQueryClient()
  // When Resume was last pressed, not whether: see resumePromptState.
  const [openedAt, setOpenedAt] = useState<number | null>(null)
  const { data, dataUpdatedAt } = useRunProgress(
    openedAt === null ? null : tenantId
  )

  const { open, resumed } = resumePromptState(
    openedAt,
    data?.awaitingCredential,
    dataUpdatedAt
  )

  useEffect(() => {
    if (!resumed) return

    // A resumed run is neither of the two states the endpoint answers with,
    // so the list this row was built from is stale the moment it resumes —
    // and that list is read once a minute and polls nothing, while the resume
    // itself invalidates only the progress. Without this the operator who
    // just supplied the credential goes on being told it is waited on.
    void queryClient.invalidateQueries({ queryKey: provisioningRunKeys.list() })
  }, [resumed, queryClient])

  const toggle = () => setOpenedAt(open ? null : Date.now())
  const close = () => setOpenedAt(null)

  return (
    <>
      <RunRow
        run={run}
        action={
          // Opening writes a new moment rather than a flag that a self-close
          // may already have left standing — the difference between a control
          // that comes back and one React has nothing to re-render for.
          <RowAction onClick={toggle}>{RESUME_RUN}</RowAction>
        }
      />
      {open && (
        <div style={{ padding: "0 24px 16px" }}>
          <ProvisioningPanel
            tenantId={tenantId}
            name={run.name ?? ""}
            // The summary carries neither. The prompt names the server so
            // nobody pastes the wrong one's secret and falls back to "the
            // dedicated server" when it cannot; the done state withholds its
            // address line on an empty domain. Both are the drawn behaviour
            // for a fact that is not there, so neither is invented here.
            host={null}
            domain=""
            onDone={close}
            onBackToForm={close}
            onRetry={close}
          />
        </div>
      )}
    </>
  )
}

/**
 * The lapsed row, and the way back into the wizard.
 *
 * Starting the wizard again IS the prefill — openWizard() reads this same list
 * and applies the newest lapsed run's kept answers as it opens
 * (ProvisionInstitutionDialog.tsx:224-262) — so the control's job is to put
 * the operator in front of it. The wizard lives on the Institutions page, and
 * opening it from here in one click would need a way in that the dialog does
 * not expose yet; until it does, this lands on the page that owns it.
 *
 * So ruling 26's control is drawn and lands somewhere true, and its promise —
 * a prefilled restart from this row — is still one undirected click short.
 * What closes it: an external-open signal on ProvisionInstitutionDialog
 * calling the openWizard() it already has, threaded through InstitutionsView,
 * and an intent carried on this navigation for that page to consume. Both of
 * those files belong to other slices of this wave, so the wiring is deferred
 * rather than improvised, and B67-26 stays open until it lands.
 */
function TimedOutRunRow({ run }: { run: ProvisioningRunSummary }) {
  const router = useRouter()

  return (
    <RunRow
      run={run}
      action={
        <RowAction onClick={() => router.push("/platform")}>
          {START_AGAIN}
        </RowAction>
      }
    />
  )
}

function TableHead({ grid, cols }: { grid: string; cols: string[] }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: grid,
        columnGap: 18,
        padding: "14px 24px 10px",
        fontSize: 10.5,
        letterSpacing: ".09em",
        color: "var(--txt4)",
      }}
    >
      {cols.map((c) => (
        <div key={c}>{c}</div>
      ))}
    </div>
  )
}

/** A table row, ruled and spaced as the draft has it. */
function TableRow({
  grid,
  children,
}: {
  grid: string
  children: React.ReactNode
}) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: grid,
        columnGap: 18,
        alignItems: "center",
        padding: "13px 24px",
        fontSize: 13.5,
        borderTop: "1px solid var(--line2)",
      }}
    >
      {children}
    </div>
  )
}

/** The muted first column every table starts with: when it happened. */
function WhenCell({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>{children}</div>
}

/** The one column that carries the weight: what the row is about. */
function TitleCell({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontWeight: 500,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
      }}
    >
      {children}
    </div>
  )
}

function MutedCell({
  children,
  mono,
}: {
  children: React.ReactNode
  mono?: boolean
}) {
  return (
    <div
      className={mono ? "qhub-mono" : undefined}
      style={{
        fontSize: mono ? 11.5 : 12.5,
        color: mono ? "var(--txt3)" : "var(--txt2)",
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
      }}
    >
      {children}
    </div>
  )
}

function IncidentsTab() {
  /*
   * Unfiltered, as drawn. The draft pages this list rather than filtering it,
   * and the Open/All chips that were here defaulted to "open" — so a resolved
   * incident vanished from the tab that is supposed to be the record of what
   * happened.
   */
  const { data, isLoading } = useIncidents("")

  const all = data?.data ?? []
  const { rows, footer } = useTablePage(all)

  return (
    <>
      {isLoading && <Loading />}

      {!isLoading && all.length === 0 && <Empty>No incidents logged.</Empty>}

      {all.length > 0 && (
        <>
          <TableHead
            grid={INCIDENT_GRID}
            cols={[
              "STARTED",
              "INCIDENT",
              "AFFECTED",
              "SEVERITY",
              "STATUS",
              "OWNER",
            ]}
          />
          {rows.map((incident) => (
            <IncidentRow key={incident.id} incident={incident} />
          ))}
          <TableFooter
            {...footer}
            summary={`${all.length} ${all.length === 1 ? "incident" : "incidents"} in the last 30 days`}
          />
        </>
      )}
    </>
  )
}

function IncidentRow({ incident }: { incident: Incident }) {
  const sev =
    incident.severity === "SEV1"
      ? NEG
      : incident.severity === "SEV2"
        ? WARN
        : MUTED

  return (
    <TableRow grid={INCIDENT_GRID}>
      <WhenCell>{shortWhen(incident.openedAt)}</WhenCell>
      <TitleCell>{incident.title}</TitleCell>
      <MutedCell>
        {/* Platform-wide is not "every institution listed" — it is a
            different kind of incident, and it says so. */}
        {incident.isPlatformWide
          ? "Platform-wide"
          : incident.institutions.length > 0
            ? incident.institutions.join(", ")
            : "None attached"}
      </MutedCell>
      <div>
        <span
          className="qhub-mono"
          style={{
            fontSize: 10,
            letterSpacing: ".05em",
            padding: "4px 8px",
            borderRadius: 7,
            color: sev.c,
            background: sev.bg,
          }}
        >
          {SEVERITY_LABEL[incident.severity] ?? incident.severity}
        </span>
      </div>
      <div>
        <StatusPill pill={pillFor(INCIDENT_STATUS, incident.status)} />
      </div>
      <MutedCell>{incident.owner ?? "Unassigned"}</MutedCell>
    </TableRow>
  )
}

/**
 * "3 Aug · 15:17" — the draft's parts, not a full timestamp, day first on the
 * Lagos clock (bundle 63 ruling 8).
 */
function shortWhen(iso: string | null): string {
  if (iso === null) return "—"

  return dayTimeWat(iso)
}

/**
 * A chip as the draft draws it: the words somebody reads, and the pair of
 * colours behind them (MI:5361-5364, the SEVC/INCS/UPS/PRS maps).
 *
 * The word a table stores is not the word a row shows. "ROLLING_OUT" is a
 * column in a database; "Rolling out" is what the console writes. Each table
 * maps its own values, so nothing reaches a reader as an enum — and the tones
 * are per-status rather than guessed from the letters in it, which is how
 * Investigating came out warn when the draft has it red.
 */
export type Pill = { label: string; c: string; bg: string }

const NEG = { c: "var(--neg)", bg: "var(--neg-bg)" }
const WARN = { c: "var(--warn)", bg: "var(--warn-bg)" }
const GOOD = { c: "var(--accent)", bg: "var(--good-bg)" }
const SOFT = { c: "var(--accent)", bg: "var(--accent-soft)" }
const MUTED = { c: "var(--txt3)", bg: "var(--panel)" }

/** "SEV-1", hyphenated, not the stored "SEV1" (MI:5345-5348). */
export const SEVERITY_LABEL: Record<string, string> = {
  SEV1: "SEV-1",
  SEV2: "SEV-2",
  SEV3: "SEV-3",
}

export const INCIDENT_STATUS: Record<string, Pill> = {
  INVESTIGATING: { label: "Investigating", ...NEG },
  // IDENTIFIED is still not in the rows the draft ships — MI:5502 maps only
  // the three the seed uses — so bundle 67 ruling 15 (README:1490-1491) is the
  // authority, and it overturns decision D-02: accent, because the cause is
  // known and the fix is coming. That is SOFT, the accent pill ROLLING_OUT
  // already wears, not GOOD: GOOD is the chip a closed incident gets, and an
  // incident somebody has diagnosed is not resolved.
  IDENTIFIED: { label: "Identified", ...SOFT },
  MONITORING: { label: "Monitoring", ...WARN },
  RESOLVED: { label: "Resolved", ...GOOD },
}

export const UPGRADE_STATUS: Record<string, Pill> = {
  SCHEDULED: { label: "Scheduled", ...WARN },
  ROLLING_OUT: { label: "Rolling out", ...SOFT },
  COMPLETE: { label: "Complete", ...MUTED },
  // Also undrawn — MI:5503 stops at Complete — and ruled by the other half of
  // bundle 67 ruling 15 (README:1490-1491), against the same decision D-02:
  // warn, not the red this table keeps for a thing that broke. A rollout that
  // was reversed is a rollout that was caught.
  ROLLED_BACK: { label: "Rolled back", ...WARN },
}

export const PROVISIONING_STATUS: Record<string, Pill> = {
  // An onboarding that is queued has not stopped being an onboarding in
  // flight: the draft writes both states "In progress" and only distinguishes
  // them in the stage column beside it.
  QUEUED: { label: "In progress", ...WARN },
  RUNNING: { label: "In progress", ...WARN },

  // PAUSED_AWAITING_CREDENTIAL is deliberately absent. It used to sit here
  // under a label this console invented for it — "Waiting for the database
  // password", borrowed off the wizard's panel because the row was undrawn —
  // and bundle 67 ruling 26 (README:1512-1514) draws it: a paused run is an
  // amber dot and a sentence with a way out of it, not a chip. It no longer
  // reaches this map either, because a paused run is now read off
  // /platform/provisioning-runs and rendered by RunRow above.
  SUCCEEDED: { label: "Live", ...GOOD },
  FAILED: { label: "Failed", ...NEG },
}

/** The scopes the "Log upgrade" dialog offers, spelled as that dialog spells them. */
export const ROLLOUT_SCOPE_LABEL: Record<string, string> = {
  FLEET_WIDE: "Fleet-wide",
  COHORT: "Cohort",
  SINGLE_TENANT: "Single tenant",
}

/**
 * A stored value no map covers — a status added to the API and not yet drawn.
 * It gets the neutral chip and its own word, which is honest, rather than a
 * colour that would claim something about it.
 */
export function pillFor(map: Record<string, Pill>, value: string): Pill {
  return map[value] ?? { label: value, ...MUTED }
}

/**
 * The ROLLOUT column: "Fleet-wide", or how far it reaches — the draft writes
 * a cohort as "3 tenants" rather than listing them (MI:5350-5353).
 */
export function rolloutLabel(upgrade: Upgrade): string {
  if (upgrade.rolloutScope === "FLEET_WIDE") {
    return ROLLOUT_SCOPE_LABEL.FLEET_WIDE
  }

  const reach = upgrade.institutions.length

  if (reach > 0) return `${reach} ${reach === 1 ? "tenant" : "tenants"}`

  return upgrade.rolloutScope === null
    ? "—"
    : (ROLLOUT_SCOPE_LABEL[upgrade.rolloutScope] ?? upgrade.rolloutScope)
}

/** The status chip every table's last-but-one column uses. */
function StatusPill({ pill }: { pill: Pill }) {
  return (
    <span
      style={{
        fontSize: 10.5,
        fontWeight: 500,
        padding: "4px 9px",
        borderRadius: 7,
        color: pill.c,
        background: pill.bg,
        whiteSpace: "nowrap",
      }}
    >
      {pill.label}
    </span>
  )
}

function UpgradesTab() {
  const { data, isLoading } = useUpgrades()

  const all = data ?? []
  // Called before any early return: a hook behind a condition is a hook that
  // runs a different number of times between renders.
  const { rows, footer } = useTablePage(all)

  if (isLoading) return <Loading />

  if (all.length === 0) return <Empty>No upgrades logged.</Empty>

  return (
    <>
      <TableHead
        grid={UPGRADE_GRID}
        cols={["DATE", "UPGRADE", "COMPONENT", "VERSION", "ROLLOUT", "STATUS"]}
      />
      {rows.map((u) => (
        <UpgradeRow key={u.id} upgrade={u} />
      ))}
      <TableFooter
        {...footer}
        summary={`${all.length} ${all.length === 1 ? "upgrade" : "upgrades"} tracked`}
      />
    </>
  )
}

function UpgradeRow({ upgrade }: { upgrade: Upgrade }) {
  return (
    <TableRow grid={UPGRADE_GRID}>
      {/* The date the draft shows is when it is happening, which for a
          scheduled upgrade is the scheduled date, not when it was logged. */}
      <WhenCell>
        {shortWhen(
          upgrade.startedAt ?? upgrade.scheduledFor ?? upgrade.completedAt
        )}
      </WhenCell>
      <TitleCell>{upgrade.title}</TitleCell>
      <MutedCell>{upgrade.component ?? "—"}</MutedCell>
      <MutedCell mono>{upgrade.version ?? "—"}</MutedCell>
      <MutedCell>{rolloutLabel(upgrade)}</MutedCell>
      <div>
        <StatusPill pill={pillFor(UPGRADE_STATUS, upgrade.status)} />
      </div>
    </TableRow>
  )
}

function AnomaliesTab() {
  /*
   * Every anomaly, acknowledged ones included, as the draft has it: its
   * footer counts new against re-alerted across the whole set, which only
   * reads as a sentence if the whole set is on the table.
   *
   * The "include acknowledged" toggle and the manual detect button that were
   * here are not in the draft. Detection is hourly and automatic — the note
   * above the table says so — and a toggle that hides acknowledged rows hides
   * exactly the ones a re-alert would come from.
   */
  const { data, isLoading } = useAnomalies(true)
  const { can } = usePlatformPermissions()
  const canManage = can("anomalies.manage")

  const all = data ?? []
  const { rows, footer } = useTablePage(all)

  // The three statuses are exclusive, so BOTH counts go through
  // anomalyStatus rather than through the raw columns. A re-alerted anomaly
  // is unacknowledged on the server, so counting "new" by acknowledged_at
  // would report five rows as six; and a re-alert that has since been
  // acknowledged keeps re_alerted_at forever, so counting "re-alerted" by
  // that column would never let the tally fall. The draft counts by status
  // for the same reason (MI:5862).
  const newCount = all.filter((a) => anomalyStatus(a).label === "New").length
  const reAlerted = all.filter(
    (a) => anomalyStatus(a).label === "Re-alerted"
  ).length

  return (
    <>
      {isLoading && <Loading />}

      {!isLoading && all.length === 0 && (
        <Empty>Nothing has deviated from baseline.</Empty>
      )}

      {all.length > 0 && (
        <>
          <TableHead
            grid={ANOMALY_GRID}
            cols={[
              "DETECTED",
              "INSTITUTION",
              "ANOMALY",
              "MAGNITUDE",
              "LIKELY CAUSE",
              "STATUS",
            ]}
          />
          {rows.map((a) => (
            <AnomalyRow key={a.id} anomaly={a} canManage={canManage} />
          ))}
          <TableFooter
            {...footer}
            summary={`${newCount} new · ${reAlerted} re-alerted`}
          />
        </>
      )}
    </>
  )
}

/**
 * A magnitude that keeps its sign: a collapse in sign-ins and a spike in
 * storage are both anomalies and are not the same problem.
 */
export function signedPct(pct: number): string {
  return `${pct > 0 ? "+" : ""}${pct.toFixed(0)}%`
}

/**
 * The MAGNITUDE cell.
 *
 * A re-alert carries both numbers — what the deviation is now, and what
 * somebody judged expected — because the second is the reason the first is
 * back in front of anybody (MI:5352, "+310% · was +140% when acknowledged").
 */
export function anomalyMagnitude(anomaly: UsageAnomaly): string {
  const now = signedPct(anomaly.deviationPct)

  if (
    anomaly.reAlertedAt === null ||
    anomaly.acknowledgedDeviationPct === null
  ) {
    return now
  }

  return `${now} · was ${signedPct(anomaly.acknowledgedDeviationPct)} when acknowledged`
}

/**
 * The line under a re-alerted anomaly's name: who signed it off, when, and at
 * what magnitude (MI:5352 prevAck).
 *
 * A fact the API has not sent is left out rather than guessed at — an older
 * row acknowledged before those columns existed still says the true half.
 */
export function reAlertLine(anomaly: UsageAnomaly): string {
  const who =
    anomaly.previouslyAcknowledgedBy === null
      ? "previously acknowledged"
      : `Acknowledged by ${anomaly.previouslyAcknowledgedBy}`

  const when =
    anomaly.previouslyAcknowledgedAt === null
      ? ""
      : dayWat(anomaly.previouslyAcknowledgedAt)

  const at =
    anomaly.acknowledgedDeviationPct === null
      ? ""
      : `at ${signedPct(anomaly.acknowledgedDeviationPct)}`

  // "24 Aug, at +140%" is one clause about one judgement, so the date and the
  // magnitude are separated by a comma and the rest by the row's dot.
  const judged = when !== "" && at !== "" ? `${when}, ${at}` : when + at

  return ["Came back worse", who, judged].filter((p) => p !== "").join(" · ")
}

/**
 * New / Acknowledged / Re-alerted, with the draft's tones (MI:584).
 *
 * "New", not "Open": a re-alert clears the acknowledgement on the server, so
 * an unacknowledged row is either one nobody has looked at or one that came
 * back worse, and those two must not read the same.
 *
 * The acknowledgement is tested FIRST, and that order is load-bearing. The
 * server never clears the re-alert flag — acknowledgeAnomaly() writes only
 * acknowledged_at / acknowledged_by / acknowledged_deviation_pct
 * (PlatformOperationsService.php:398-404) and the presenter emits
 * re_alerted_at unconditionally — so a re-alert somebody has since signed off
 * carries BOTH timestamps. Reading the re-alert first would leave that row
 * red and still offering its Acknowledge button for good, and the second
 * click 409s on "already acknowledged". The draft resolves the same pair the
 * same way: acknowledging swaps the status to "Acknowledged" outright
 * (MI:5360).
 */
export function anomalyStatus(anomaly: UsageAnomaly): Pill {
  if (anomaly.acknowledgedAt !== null) {
    return { label: "Acknowledged", ...MUTED }
  }

  if (anomaly.reAlertedAt !== null) return { label: "Re-alerted", ...NEG }

  return { label: "New", ...WARN }
}

/**
 * The beat before acknowledging (MI:5844-5854).
 *
 * Acknowledging is not a harmless click: it stops the alerting and it writes
 * somebody's name against the judgement. The dialog says both, and says what
 * acknowledging does not mean.
 */
export function acknowledgeConfirm(anomaly: UsageAnomaly): {
  title: string
  body: string
  label: string
} {
  const where = anomaly.institution ?? "Unknown institution"

  return {
    title: "Acknowledge this anomaly?",
    body:
      `“${anomaly.metric}” at ${where} (${anomalyMagnitude(anomaly)}) stops ` +
      "alerting. Acknowledging records your name against it — it means “seen " +
      "and judged expected”, not “fixed”. It re-alerts if the deviation " +
      "doubles.",
    label: "Acknowledge",
  }
}

function AnomalyRow({
  anomaly,
  canManage,
}: {
  anomaly: UsageAnomaly
  canManage: boolean
}) {
  const acknowledge = useAcknowledgeAnomaly()
  const confirm = useConfirm()

  // Only while it is still outstanding. Acknowledging a re-alert does not
  // clear re_alerted_at on the server, so gating the sub-line on that column
  // alone would keep "Came back worse" under a row somebody has since judged
  // — the draft blanks that line on acknowledge (MI:5360, `prevAck: ""`).
  const reAlerted =
    anomaly.reAlertedAt !== null && anomaly.acknowledgedAt === null
  const status = anomalyStatus(anomaly)

  return (
    <TableRow grid={ANOMALY_GRID}>
      <WhenCell>{shortWhen(anomaly.detectedAt)}</WhenCell>
      <TitleCell>{anomaly.institution ?? "Unknown institution"}</TitleCell>
      <div style={{ minWidth: 0 }}>
        <div
          style={{
            color: "var(--txt2)",
            fontSize: 12.5,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {anomaly.metric}
        </div>
        {/* A re-alert must never read like a first sighting: somebody already
            looked at this one and judged it expected, and it came back
            worse. */}
        {reAlerted && (
          <div
            style={{
              fontSize: 10.5,
              color: "var(--neg)",
              marginTop: 2,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {reAlertLine(anomaly)}
          </div>
        )}
      </div>
      <div className="qhub-mono" style={{ fontSize: 11.5, color: status.c }}>
        {anomalyMagnitude(anomaly)}
      </div>
      <MutedCell>{anomaly.likelyCause ?? "—"}</MutedCell>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <StatusPill pill={status} />
        {/* One condition, because acknowledged_at is the column the endpoint
            itself guards on: it 409s when it is already set. The draft offers
            the button on exactly New and Re-alerted (MI:5847). */}
        {canManage && anomaly.acknowledgedAt === null && (
          <button
            type="button"
            onClick={async () => {
              if (await confirm(acknowledgeConfirm(anomaly))) {
                acknowledge.mutate(anomaly.id)
              }
            }}
            disabled={acknowledge.isPending}
            style={{
              border: "1px solid var(--line-strong)",
              background: "transparent",
              color: "var(--txt2)",
              fontSize: 11,
              fontWeight: 500,
              fontFamily: "inherit",
              padding: "4px 9px",
              borderRadius: 8,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            Acknowledge
          </button>
        )}
      </div>
    </TableRow>
  )
}

function healthTone(health: HealthStatus) {
  if (health === "FAIL") {
    return { color: "var(--neg)", background: "var(--neg-bg)" }
  }
  if (health === "WARN") {
    return { color: "var(--warn)", background: "var(--warn-bg)" }
  }

  return { color: "var(--accent)", background: "var(--accent-soft)" }
}

function Kpi({
  label,
  value,
  note,
  tone,
  last,
  loading,
}: {
  label: string
  value: string
  note: string
  tone?: "neg" | "warn"
  last?: boolean
  loading?: boolean
}) {
  return (
    <div
      style={{
        padding: "18px 20px",
        borderRight: last ? "none" : "1px solid var(--line)",
      }}
    >
      <div style={{ fontSize: 13, color: "var(--txt3)", marginBottom: 7 }}>
        {label}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 8,
          whiteSpace: "nowrap",
        }}
      >
        <div
          className="qhub-mono"
          style={{
            fontSize: 23,
            fontWeight: 600,
            letterSpacing: "-0.02em",
            opacity: loading ? 0.5 : 1,
            color:
              tone === "neg"
                ? "var(--neg)"
                : tone === "warn"
                  ? "var(--warn)"
                  : "var(--txt)",
          }}
        >
          {value.toLocaleString()}
        </div>
        <div style={{ fontSize: 12.5, fontWeight: 500, color: "var(--txt4)" }}>
          {note}
        </div>
      </div>
    </div>
  )
}

function Loading() {
  // Inset to match the rows it stands in for. Without it the placeholder sits
  // flush against the card edge and the table appears to shift when it loads.
  return (
    <div style={{ fontSize: 13, color: "var(--txt3)", padding: "20px 24px" }}>
      Loading…
    </div>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 13, color: "var(--txt3)", padding: "20px 24px" }}>
      {children}
    </div>
  )
}

function healthDot(health: HealthStatus): string {
  if (health === "FAIL") return "var(--neg)"
  if (health === "WARN") return "var(--warn)"

  return "var(--accent)"
}

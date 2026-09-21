"use client"

import { dayTimeWat, dayWat, monthWat } from "@/lib/datetime"
import { OffboardingTracker } from "@/modules/institutions/drawer/OffboardingTracker"
import { useInfrastructure } from "@/modules/platform-infrastructure/hooks/use-infrastructure"
import type { Infrastructure } from "@/modules/platform-infrastructure/types"
import {
  useInstitutionActivity,
  useInstitutionObservability,
} from "@/modules/platform-observability/hooks/use-observability"
import type {
  HealthCheck,
  HealthStatus,
  InstitutionObservability,
  MetricPoint,
} from "@/modules/platform-observability/types"
import { useTicketQueue } from "@/modules/tickets/hooks/use-tickets"
import type { Institution } from "@/modules/institutions/types"

/**
 * The drawer's Overview, lifted from the draft.
 *
 * Offboarding tracker, the six-up stat strip, then a 2.1fr/1fr grid: charts
 * on the left, the standing state of the institution on the right. The
 * lifecycle controls are NOT here — they live in the drawer's footer bar,
 * where the draft puts them.
 */
export function OverviewTab({ institution }: { institution: Institution }) {
  const { data: detail } = useInstitutionObservability(institution.id)
  const { data: activity } = useInstitutionActivity(institution.id)

  // The Storage tile reads the school's FILE storage, which is where the
  // header's quota chip reads from too — same query key, so the strip and the
  // chip cannot disagree and the drawer asks once.
  const { data: infrastructure } = useInfrastructure(institution.id)

  // The same count the drawer's nav badge carries: counted by the API for
  // THIS tenant, not by filtering a page of the estate-wide queue.
  const { data: tickets } = useTicketQueue({
    status: "active",
    tenantId: institution.id,
  })

  const series = detail?.series ?? []

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <OffboardingTracker tenantId={institution.id} />

      <div
        style={{
          background: "var(--card)",
          borderRadius: 18,
          padding: 4,
          boxShadow: "var(--shadow-card)",
          display: "grid",
          gridTemplateColumns: "repeat(6, 1fr)",
        }}
      >
        {statStrip({
          current: detail?.current,
          series,
          storage: infrastructure?.fileStorage,
          openTickets: tickets?.meta.total,
          health: detail?.health,
        }).map((tile) => (
          <Stat key={tile.label} tile={tile} />
        ))}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0,2.1fr) minmax(0,1fr)",
          gap: 16,
          alignItems: "start",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 16,
            minWidth: 0,
          }}
        >
          <HealthAndUsage series={series} />
          <LearnerGrowth series={series} />
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 16,
            minWidth: 0,
          }}
        >
          <OpenIssues checks={detail?.checks ?? []} />
          <Integrations checks={detail?.checks ?? []} />
          <RecentActivity
            entries={(activity ?? []).slice(0, 6).map((a) => ({
              id: a.id,
              what: `${a.action}${a.actor ? ` · ${a.actor}` : ""}`,
              when: relative(a.createdAt),
            }))}
          />
        </div>
      </div>
    </div>
  )
}

/* ── left column ─────────────────────────────────────────────────────── */

/**
 * Health, sign-ins and activity over the captured window.
 *
 * The draft's third series is "Video minutes". QHub has no video subsystem to
 * measure, and bundle 13's rule is that only measured figures are shown — the
 * same call it made turning "API p95" into "Failed jobs · 24h". So the series
 * is activity events, which is real.
 */
function HealthAndUsage({ series }: { series: MetricPoint[] }) {
  // Captures taken before the score existed carry null. They are dropped
  // rather than zeroed — a zero reads as "totally broken", and a run of them
  // would draw a flat line along the floor and then jump.
  const health = series
    .map((p) => p.healthScore)
    .filter((v): v is number => v !== null)
  const logins = series.map((p) => p.logins24h)
  const events = series.map((p) => p.activity24h)

  const healthNow = health.length > 0 ? health[health.length - 1] : null
  const healthDelta = delta(health)

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        padding: "20px 22px 10px",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ fontSize: 15.5, fontWeight: 600 }}>
          Health &amp; usage — 30 days
        </div>
        <div style={{ color: "var(--dots)", fontSize: 17, letterSpacing: 1 }}>
          ···
        </div>
        <div
          style={{ marginLeft: "auto", fontSize: 11.5, color: "var(--txt4)" }}
        >
          vs fleet median
        </div>
      </div>

      <div
        style={{
          display: "flex",
          gap: 20,
          margin: "12px 0 2px",
          flexWrap: "wrap",
        }}
      >
        <Legend
          color="var(--accent)"
          label="Health"
          value={healthNow === null ? "—" : `${healthNow}%`}
          delta={healthDelta === null ? "" : `${signed(healthDelta)}%`}
          deltaColor={
            healthDelta !== null && healthDelta < 0
              ? "var(--neg)"
              : "var(--accent)"
          }
        />
        <Legend
          color="var(--series2)"
          label="Sign-ins · 24h"
          value={compact(sum(logins))}
          delta={pct(delta(logins))}
          deltaColor="var(--accent)"
        />
        <Legend
          color="var(--series3)"
          label="Activity events"
          value={compact(sum(events))}
          delta={pct(delta(events))}
          deltaColor="var(--accent)"
        />
      </div>

      <svg
        viewBox="0 0 1000 230"
        preserveAspectRatio="none"
        style={{
          width: "100%",
          height: 172,
          display: "block",
          overflow: "visible",
          marginTop: 6,
        }}
        aria-hidden="true"
      >
        <line
          style={{ stroke: "var(--grid-line)" }}
          x1="0"
          y1="115"
          x2="1000"
          y2="115"
          strokeWidth="1"
        />
        <line
          style={{ stroke: "var(--grid-line2)" }}
          x1="333"
          y1="0"
          x2="333"
          y2="230"
          strokeWidth="1"
        />
        <line
          style={{ stroke: "var(--grid-line2)" }}
          x1="666"
          y1="0"
          x2="666"
          y2="230"
          strokeWidth="1"
        />
        {/* Health 80% — below this the institution is in warning territory. */}
        <path
          style={{ stroke: "var(--warn)" }}
          d="M0 60 L1000 60"
          strokeWidth="1"
          strokeDasharray="4 5"
          fill="none"
        />
        <path
          style={{ stroke: "var(--series3)" }}
          d={line(events, 230)}
          fill="none"
          strokeWidth="1.6"
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
        <path
          style={{ stroke: "var(--series2)" }}
          d={line(logins, 230)}
          fill="none"
          strokeWidth="1.8"
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
        <path
          style={{ stroke: "var(--accent)" }}
          d={fixedScale(health, 230, 100)}
          fill="none"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
      </svg>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 11,
          letterSpacing: ".08em",
          color: "var(--txt4)",
          padding: "6px 2px 10px",
        }}
      >
        {axis(series).map((label, i) => (
          <span key={`${label}-${i}`}>{label}</span>
        ))}
      </div>
    </div>
  )
}

function LearnerGrowth({ series }: { series: MetricPoint[] }) {
  const students = series.map((p) => p.students)
  const now = students.length > 0 ? students[students.length - 1] : 0

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        padding: "18px 22px 12px",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ fontSize: 14.5, fontWeight: 600 }}>
          Learner growth since onboarding
        </div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 7 }}>
          <span className="qhub-mono" style={{ fontSize: 17, fontWeight: 600 }}>
            {now.toLocaleString()}
          </span>
          <span style={{ fontSize: 11.5, color: "var(--txt3)" }}>
            cumulative
          </span>
        </div>
      </div>

      <svg
        viewBox="0 0 1000 120"
        preserveAspectRatio="none"
        style={{
          width: "100%",
          height: 92,
          display: "block",
          overflow: "visible",
          marginTop: 12,
        }}
        aria-hidden="true"
      >
        <line
          style={{ stroke: "var(--grid-line)" }}
          x1="0"
          y1="60"
          x2="1000"
          y2="60"
          strokeWidth="1"
        />
        <path
          style={{ fill: "var(--accent-soft)" }}
          d={area(students, 120)}
          stroke="none"
        />
        <path
          style={{ stroke: "var(--accent)" }}
          d={line(students, 120)}
          fill="none"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {students.length > 1 && (
          <circle
            cx="1000"
            cy={endY(students, 120)}
            r="4.5"
            style={{ stroke: "var(--accent)", fill: "var(--marker-fill)" }}
            strokeWidth="2.4"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>

      <div
        style={{
          display: "flex",
          gap: 7,
          marginTop: 8,
          paddingBottom: 6,
        }}
      >
        {months(series).map((m, i) => (
          <div
            key={`${m}-${i}`}
            style={{
              flex: 1,
              textAlign: "center",
              fontSize: 10,
              color: "var(--txt4)",
            }}
          >
            {m}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ── right column ────────────────────────────────────────────────────── */

function OpenIssues({ checks }: { checks: HealthCheck[] }) {
  const issues = checks.filter((c) => c.status !== "OK")

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        padding: "18px 20px",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <div style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 10 }}>
        Open issues
      </div>

      {issues.length === 0 && (
        <div
          style={{
            fontSize: 12.5,
            color: "var(--txt3)",
            paddingTop: 9,
            borderTop: "1px solid var(--line2)",
          }}
        >
          Every check passing as of the last capture.
        </div>
      )}

      {issues.map((issue) => (
        <div
          key={issue.key}
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 10,
            padding: "9px 0",
            borderTop: "1px solid var(--line2)",
            fontSize: 13,
          }}
        >
          <span
            className="qhub-mono"
            style={{
              fontSize: 10,
              letterSpacing: ".05em",
              padding: "3px 7px",
              borderRadius: 6,
              color: issue.status === "FAIL" ? "var(--neg)" : "var(--warn)",
              background:
                issue.status === "FAIL" ? "var(--neg-bg)" : "var(--warn-bg)",
              whiteSpace: "nowrap",
              marginTop: 1,
            }}
          >
            {issue.status === "FAIL" ? "CRITICAL" : "WARN"}
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 500, lineHeight: 1.4 }}>
              {issue.summary ?? issue.key}
            </div>
            <div
              style={{
                fontSize: 11.5,
                color: "var(--txt3)",
                marginTop: 2,
              }}
            >
              {issue.key}
              {issue.failingSince
                ? ` · failing since ${relative(issue.failingSince)}`
                : ""}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

/**
 * The institution's integrations.
 *
 * The draft names SIS sync, SSO/SAML, Webhooks and Video CDN. QHub's actual
 * integration checks are the ones the collector runs, so those are what this
 * reads — an integration row invented to fill a slot would report a health it
 * never measured.
 */
function Integrations({ checks }: { checks: HealthCheck[] }) {
  const rows: Array<{ label: string; key: string }> = [
    { label: "Moodle / LMS bridge", key: "moodle" },
    { label: "Payment gateway", key: "payments" },
    { label: "Database", key: "database" },
    { label: "Migrations", key: "migrations" },
  ]

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        padding: "18px 20px",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <div style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 10 }}>
        Integrations
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr auto",
          gap: "9px 0",
          fontSize: 13,
        }}
      >
        {rows.map((row) => {
          const check = checks.find((c) => c.key === row.key)
          const status = check?.status ?? null

          return (
            <Row
              key={row.key}
              label={row.label}
              value={
                status === "OK"
                  ? "Healthy"
                  : status === "WARN"
                    ? "Degraded"
                    : status === "FAIL"
                      ? "Failing"
                      : "Not measured"
              }
              color={
                status === "OK"
                  ? "var(--accent)"
                  : status === "WARN"
                    ? "var(--warn)"
                    : status === "FAIL"
                      ? "var(--neg)"
                      : "var(--txt4)"
              }
            />
          )
        })}
      </div>
    </div>
  )
}

function Row({
  label,
  value,
  color,
}: {
  label: string
  value: string
  color: string
}) {
  return (
    <>
      <div style={{ color: "var(--txt2)" }}>{label}</div>
      <div style={{ fontWeight: 500, color }}>{value}</div>
    </>
  )
}

function RecentActivity({
  entries,
}: {
  entries: Array<{ id: number; what: string; when: string }>
}) {
  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        padding: "18px 20px",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <div style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 10 }}>
        Recent activity
      </div>

      {entries.length === 0 && (
        <div
          style={{
            fontSize: 12.5,
            color: "var(--txt3)",
            paddingTop: 8,
            borderTop: "1px solid var(--line2)",
          }}
        >
          Nothing in this institution&apos;s audit log yet.
        </div>
      )}

      {entries.map((a) => (
        <div
          key={a.id}
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 10,
            padding: "8px 0",
            borderTop: "1px solid var(--line2)",
            fontSize: 12.5,
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: 999,
              background: "var(--accent)",
              flex: "0 0 7px",
              marginTop: 5,
            }}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ lineHeight: 1.4, color: "var(--txt)" }}>{a.what}</div>
            <div style={{ fontSize: 11, color: "var(--txt3)", marginTop: 1 }}>
              {a.when}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

/* ── pieces ──────────────────────────────────────────────────────────── */

function Legend({
  color,
  label,
  value,
  delta,
  deltaColor,
}: {
  color: string
  label: string
  value: string
  delta: string
  deltaColor: string
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        fontSize: 12.5,
        color: "var(--txt2)",
      }}
    >
      <span
        style={{
          width: 11,
          height: 11,
          borderRadius: 999,
          border: `3.5px solid ${color}`,
          background: "var(--marker-fill)",
          boxSizing: "border-box",
        }}
      />
      {label}
      <b style={{ fontWeight: 600, color: "var(--txt)" }}>{value}</b>
      <span style={{ fontSize: 11.5, color: deltaColor, fontWeight: 500 }}>
        {delta}
      </span>
    </div>
  )
}

/* ── the stat strip (MI:2274-2285, 8031-8037) ────────────────────── */

/** One of the six tiles across the top of the Overview. */
export type StatTile = {
  label: string
  value: string
  /**
   * Empty when nothing measures it.
   *
   * The shipped treatment for a figure that cannot be read beside one that
   * can: the health chart drops its trend span rather than print a blank
   * percentage, and the file-storage card drops its 30-day movement rather
   * than claim none.
   */
  delta: string
  deltaColor: string
  color: string
}

/**
 * A slot that is drawn but has nothing measuring it — the same em dash the
 * estate table draws in its REGION column.
 */
const UNMEASURED = "—"

/**
 * The six tiles, as drawn (MI:8031-8037): Learners, Educators, Active
 * courses, Storage, Uptime (30d), Open tickets.
 *
 * Four of the six deltas are drawn against figures this platform measures and
 * are computed from the captured window. Two are withheld rather than
 * invented:
 *
 * · "this term" under Active courses would claim a scope the count does not
 *   have — the metric is every course the tenant holds, not the ones running
 *   this term.
 * · "SLA 99.9" under Uptime would name a threshold that does not exist:
 *   bundle 13 settled that there is no per-institution SLA, which is why the
 *   chart beside this strip is annotated "vs fleet median". Uptime itself is
 *   the tile the survey marked ⚠ verify, and the verification came back
 *   negative: nothing on the platform measures a per-tenant uptime (the
 *   estate rollup's uptime30d is the whole estate's), so the tile is the em
 *   dash rather than a fleet figure wearing one school's name.
 */
export function statStrip(read: {
  current: InstitutionObservability["current"] | undefined
  series: MetricPoint[]
  storage: Infrastructure["fileStorage"] | undefined
  openTickets: number | undefined
  health: HealthStatus | undefined
}): StatTile[] {
  const learners = delta(read.series.map((p) => p.students))
  const educators = change(read.series.map((p) => p.lecturers))
  const storage = read.storage ?? null

  return [
    {
      label: "Learners",
      value: figure(read.current?.students),
      delta: pct(learners),
      deltaColor: trendTone(learners),
      color: "var(--txt)",
    },
    {
      label: "Educators",
      value: figure(read.current?.lecturers),
      delta: educators === null ? "" : signed(educators),
      deltaColor: trendTone(educators),
      color: "var(--txt)",
    },
    {
      label: "Active courses",
      value: figure(read.current?.courses),
      delta: "",
      deltaColor: "var(--txt4)",
      color: "var(--txt)",
    },
    {
      label: "Storage",
      value: storage === null ? UNMEASURED : bytes(storage.bytesUsed),
      delta:
        storage === null || storage.quotaBytes === null
          ? ""
          : `of ${bytes(storage.quotaBytes)}`,
      // Warn-coloured over the warning line, which is where the drawn tile
      // sits — a school at a tenth of its quota is not a warning.
      deltaColor:
        storage !== null && storage.overWarningLine
          ? "var(--warn)"
          : "var(--txt4)",
      color: "var(--txt)",
    },
    {
      label: "Uptime (30d)",
      value: UNMEASURED,
      delta: "",
      deltaColor: "var(--txt4)",
      color: "var(--txt)",
    },
    {
      label: "Open tickets",
      value: figure(read.openTickets),
      delta: "",
      deltaColor: "var(--neg)",
      // Drawn red on a degraded institution, which here is a failing health
      // check — the same reading the estate table's issue count takes.
      color: read.health === "FAIL" ? "var(--neg)" : "var(--txt)",
    },
  ]
}

/** A read figure with its thousands separators, or the em dash for none. */
function figure(value: number | undefined): string {
  return value === undefined ? UNMEASURED : value.toLocaleString()
}

/** Last value against first, in whole units. Null when there is no window. */
function change(values: number[]): number | null {
  if (values.length < 2) return null

  return values[values.length - 1] - values[0]
}

/**
 * The colour a movement wears: up is the accent, down is negative, unread is
 * dimmed — the reading the drawer's health delta already takes (MI:8060).
 */
function trendTone(value: number | null): string {
  if (value === null) return "var(--txt4)"

  return value < 0 ? "var(--neg)" : "var(--accent)"
}

/** The same formatter the file-storage card uses for the same figure. */
function bytes(n: number): string {
  if (n <= 0) return "0 MB"

  const units = ["B", "KB", "MB", "GB", "TB"]
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)))
  const value = n / 1024 ** i

  return `${value >= 10 || i === 0 ? Math.round(value) : value.toFixed(1)} ${units[i]}`
}

function Stat({ tile }: { tile: StatTile }) {
  return (
    <div
      style={{
        padding: "16px 18px",
        borderRight: "1px solid var(--line)",
      }}
    >
      <div style={{ fontSize: 12.5, color: "var(--txt3)", marginBottom: 6 }}>
        {tile.label}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 7,
          whiteSpace: "nowrap",
        }}
      >
        <div
          className="qhub-mono"
          style={{
            fontSize: 21,
            fontWeight: 600,
            letterSpacing: "-0.02em",
            color: tile.color,
          }}
        >
          {tile.value}
        </div>
        {tile.delta !== "" && (
          <div
            style={{
              fontSize: 12,
              fontWeight: 500,
              color: tile.deltaColor,
            }}
          >
            {tile.delta}
          </div>
        )}
      </div>
    </div>
  )
}

/* ── maths ───────────────────────────────────────────────────────────── */

/** A path scaled to the series' own range, so flat data still reads as flat. */
function line(values: number[], height: number): string {
  if (values.length < 2) return ""

  const top = Math.max(...values)
  const bottom = Math.min(...values)
  const span = top - bottom || 1

  return values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * 1000
      const y = height - 12 - ((v - bottom) / span) * (height - 30)

      return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(" ")
}

/** A path on a fixed 0–max scale, so the dashed threshold line means something. */
function fixedScale(values: number[], height: number, max: number): string {
  if (values.length < 2) return ""

  return values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * 1000
      const y = height - (Math.min(v, max) / max) * height

      return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(" ")
}

function area(values: number[], height: number): string {
  const path = line(values, height)

  return path === "" ? "" : `${path} L1000 ${height} L0 ${height} Z`
}

function endY(values: number[], height: number): number {
  const top = Math.max(...values)
  const bottom = Math.min(...values)
  const span = top - bottom || 1
  const last = values[values.length - 1]

  return height - 12 - ((last - bottom) / span) * (height - 30)
}

function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0)
}

/** Last value against first, as a percentage. Null when there is no window. */
function delta(values: number[]): number | null {
  if (values.length < 2) return null

  const first = values[0]
  const last = values[values.length - 1]

  if (first === 0) return null

  return Math.round(((last - first) / first) * 100)
}

function pct(value: number | null): string {
  return value === null ? "" : `${signed(value)}%`
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`
}

function compact(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}m`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`

  return value.toLocaleString()
}

/** Four evenly-spaced dates across the captured window. */
function axis(series: MetricPoint[]): string[] {
  if (series.length === 0) return ["", "", "", ""]

  return [0, 1, 2, 3].map((i) => {
    const point = series[Math.round((i / 3) * (series.length - 1))]

    if (!point?.capturedAt) return ""

    return dayWat(point.capturedAt).toUpperCase()
  })
}

/** One label per distinct month in the window. */
function months(series: MetricPoint[]): string[] {
  const seen: string[] = []

  for (const point of series) {
    if (!point.capturedAt) continue

    const label = monthWat(point.capturedAt)

    if (seen[seen.length - 1] !== label) seen.push(label)
  }

  return seen
}

function relative(iso: string | null): string {
  if (iso === null) return "—"

  return dayTimeWat(iso)
}

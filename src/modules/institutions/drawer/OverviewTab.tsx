"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"

import { errorCode, errorMessage } from "@/lib/api-error"
import { RECOVERY_LINES } from "@/lib/auth/recovery"
import { dayTimeWat, dayWat, monthWat } from "@/lib/datetime"
import { OffboardingTracker } from "@/modules/institutions/drawer/OffboardingTracker"
import {
  primaryAdminKey,
  primaryAdminService,
  type PrimaryAdminAccountStatus,
} from "@/modules/institutions/services"
import { useInfrastructure } from "@/modules/platform-infrastructure/hooks/use-infrastructure"
import type { Infrastructure } from "@/modules/platform-infrastructure/types"
import {
  useInstitutionActivity,
  useInstitutionObservability,
} from "@/modules/platform-observability/hooks/use-observability"
import { healthLabel } from "@/modules/platform-observability/health"
import type {
  HealthCheck,
  HealthStatus,
  InstitutionObservability,
  MetricPoint,
} from "@/modules/platform-observability/types"
import {
  MissingPermissionBanner,
  missingPermission,
} from "@/modules/platform-shared/MissingPermissionBanner"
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
import { GoLiveChecklistCard } from "@/modules/institutions/drawer/GoLiveChecklistCard"
import type {
  GoLiveClause,
  GoLiveJump,
} from "@/modules/institutions/drawer/go-live-jumps"
import { goLiveSchoolName } from "@/modules/institutions/drawer/go-live-school-name"
import { ShortNameCard } from "@/modules/institutions/drawer/ShortNameCard"
import { DeploymentCard } from "@/modules/institutions/drawer/DeploymentCard"
import {
  NO_ISSUES_SEVERITY,
  NO_OPEN_INCIDENTS,
  lastIncidentResolved,
} from "@/modules/institutions/drawer/deployment-owner"

export function OverviewTab({
  institution,
  onAudit,
  onGoLiveJump,
}: {
  institution: Institution
  /**
   * Where "Full change history →" goes — `dOwnHist` is
   * `setState({ dTab: "audit" })`, so the destination is the Audit tab and
   * the drawer owns the tab state. Passed in rather than read from a context
   * for the same reason the header's own owner row takes `setTab` directly.
   */
  onAudit: () => void
  /**
   * B206 §1's jump, owned by the drawer — the tab it switches and the body it
   * scrolls are both the drawer's, so this tab only carries it through.
   */
  onGoLiveJump: (clause: GoLiveClause, jump: GoLiveJump) => void
}) {
  const { data: detail } = useInstitutionObservability(institution.id)
  /* `.rows`: the read answers the log AND its size since B169 §3. */
  const { data: activityRead } = useInstitutionActivity(institution.id)
  const activity = activityRead?.rows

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
      {/*
        THE DRAWN ORDER, FULL WIDTH — canvas:2457-2526.

        The pane opens `flex-direction:column; gap:16px` and reads GO-LIVE
        (:2459), DEPLOYMENT (:2489), IDENTITY (:2511), the offboarding card
        (:2527), the stat strip (:2575) and only then the 2.1fr/1fr split
        (:2589). GO-LIVE and IDENTITY used to sit inside the 1fr sidebar,
        where both lost about two-thirds of their drawn width — the go-live
        checklist's rows and the short-name field are the two widest things on
        this tab and were the two most squeezed.
      */}
      {/*
       * ASK 11, now in full: the short name when a human confirmed it, the
       * full name otherwise.
       *
       * The first half of this shipped as "always the full name", because the
       * payload carried no way to tell a confirmed short name from one the
       * server derived from the capitals of the school's name. It carries one
       * now. See `goLiveSchoolName` for why the check is `=== true` and why an
       * absent flag has to mean unconfirmed.
       */}
      <GoLiveChecklistCard
        tenantId={institution.id}
        schoolName={goLiveSchoolName(institution)}
        onJump={onGoLiveJump}
      />

      <DeploymentCard
        tenantId={institution.id}
        owner={institution.deployedBy ?? null}
        lastRun={institution.provisioningRuns?.[0] ?? null}
        onFullHistory={onAudit}
      />

      <ShortNameCard
        tenantId={institution.id}
        school={goLiveSchoolName(institution)}
      />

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
          {/*
            GO-LIVE AND IDENTITY MOVED OUT OF THIS COLUMN, to the full-width
            stack above, which is where canvas:2459 and :2511 draw them. The
            note that used to sit here was right about the ORDER — GO-LIVE
            above IDENTITY — and wrong about the column; the order is kept up
            there, with DEPLOYMENT between them as drawn.
          */}
          {/*
            THE PRIMARY ADMIN LINE IS NOT HERE ANY MORE — B144 §G12: "the
            Primary admin line sits under the domain card on Infrastructure."
            See `PrimaryAdminCard`'s own note for the whole of why it was here
            and why it moved. The card is still exported from this file, which
            is now a misnomer; moving the file is a mechanical step of its own.
          */}
          <OpenIssues
            checks={detail?.checks ?? []}
            lastIncidentResolvedAt={detail?.lastIncidentResolvedAt ?? null}
          />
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

/**
 * The card's heading, which is the line's own name (README:1535-1536).
 */
const PRIMARY_ADMIN = "Primary admin"

/** Ruling 37's two controls (README:1536-1537). */
export const RESEND = "Resend"
export const REVOKE = "Revoke"

/**
 * The third control, which the ruling does not name and the rows it points at
 * do.
 *
 * "Same rules as lecturer rows" (README:1535-1538), and a REVOKED row's only
 * control there is "Invite again" (portal/data/lecturers.ts, IP39:626) — the
 * state is reachable from this very row's Revoke, so a row that offered
 * nothing after one would be a dead end of its own making. The label is the
 * shipped string, not a coinage.
 */
export const INVITE_AGAIN = "Invite again"

export type PrimaryAdminControl =
  | typeof RESEND
  | typeof REVOKE
  | typeof INVITE_AGAIN

/**
 * What each control says while its own request is out (ruling 42,
 * README:1562-1563).
 *
 * Both shipped surfaces of the same ruling already resolved these three words
 * — RolesView's `INVITATION_PENDING_LABELS` and lecturers.ts's — so this row
 * reuses them rather than coining a fourth set for the same press.
 */
const PENDING_LABELS: Record<PrimaryAdminControl, string> = {
  [RESEND]: "Resending…",
  [REVOKE]: "Revoking…",
  [INVITE_AGAIN]: "Inviting again…",
}

/**
 * A control's label while its own request is out: the control says what it is
 * doing and is disabled, with no spinner (ruling 42).
 */
export function primaryAdminControlLabel(
  control: PrimaryAdminControl,
  pending: boolean
): string {
  return pending ? PENDING_LABELS[control] : control
}

/**
 * Which controls the row offers, by the lecturer rows' own branch table
 * (portal/data/lecturers.ts `lastCell`, IP39:616-627).
 *
 * INVITED and EXPIRED get Resend + Revoke — ruling 37's pair. ACTIVE gets
 * none: the invitation was spent, and both writes are refused on it
 * (PlatformTenantControlController::guardPrimaryAdminInvitation). REVOKED gets
 * "Invite again", which resends while the revoked link stays dead. A null
 * state is not an invitation row at all — a school still provisioning, or one
 * onboarded before D8a — so it offers nothing rather than a control the API
 * would refuse.
 */
export function primaryAdminControls(
  status: PrimaryAdminAccountStatus | null
): PrimaryAdminControl[] {
  if (status === "INVITED" || status === "EXPIRED") return [RESEND, REVOKE]
  if (status === "REVOKED") return [INVITE_AGAIN]

  return []
}

/**
 * The state chip's four colours, from the lecturer rows' own table (IP39:2925-
 * 2926, portal/data/lecturers.ts `statusTone`): ACTIVE accent · EXPIRED neg ·
 * REVOKED muted · INVITED warn.
 *
 * The console's own pair (RolesView `invitationTone`) branches on EXPIRED
 * alone, because the rows it paints are only ever INVITED or EXPIRED. This
 * row's read reports four states, so it takes the four-state table the ruling
 * points at rather than colouring ACTIVE and REVOKED as INVITED.
 */
export function primaryAdminTone(status: PrimaryAdminAccountStatus): {
  color: string
  background: string
} {
  if (status === "ACTIVE") {
    return { color: "var(--accent)", background: "var(--accent-soft)" }
  }
  if (status === "EXPIRED") {
    return { color: "var(--neg)", background: "var(--neg-bg)" }
  }
  if (status === "REVOKED") {
    return { color: "var(--txt4)", background: "var(--panel)" }
  }

  return { color: "var(--warn)", background: "var(--warn-bg)" }
}

/**
 * The one sentence this row says for the one code, however the refusal was
 * reached.
 *
 * THIS ENDPOINT'S WIRE MESSAGE IS NOT OPERATOR COPY, and says so:
 * PlatformTenantControlController::noInvitation — "The wire message is
 * developer-facing and never rendered; it names the cause, and never the
 * address." Its four reachable sentences name a bracketed slug and a raw
 * status enum ("Institution [unilag] is PROVISIONING and has no database
 * yet, so it has invited nobody."), which is why the same docblock rules
 * that "the console maps one code to one sentence however the refusal was
 * reached". The sibling refusals the same code is raised with say it too
 * (InvitationService::notPending, PlatformAccountSecurityService::notPending:
 * "the portal maps INVITATION_NOT_PENDING to its own copy").
 *
 * THE SENTENCE IS SHIPPED, NOT COINED. It is the string both shipped surfaces
 * of this same pair of controls already render for this same code — the
 * lecturer rows (TeachingStaff, `NOT_PENDING`) and the console's team rows
 * (RolesView, `invitationRowFailure`), where it answers "a second press, or a
 * second operator who revoked first". It is true of every state this row can
 * reach it from: an ACTIVE admin, a second Revoke, a school with no database
 * yet, a school with no primary admin recorded. Its pair on those surfaces
 * ("This account has already been set up.") is true of only the first, so it
 * is not the one code's one sentence.
 */
export const NO_PENDING_INVITATION =
  "There is no pending invitation on this account."

/**
 * What a press that came back an error leaves on the row — or null, when the
 * banner is answering it instead.
 *
 * RolesView's division (`invitationRowFailure`), which is the shipped half of
 * this same pair of controls: a missing permission is not a fault and not
 * correctable here — the answer is a box ticked on a role, which is what the
 * drawer's banner names.
 *
 * WHERE IT PARTS FROM THAT PRECEDENT, AND WHY. Those rows repeat the API's own
 * sentence because the endpoints behind them author operator sentences. This
 * one states that it does not (see NO_PENDING_INVITATION), so the refusal it
 * names by code is answered by code. Everything else these two writes can
 * raise does carry words meant to be read — the 429 both share on
 * `staff-invite` carries RouteServiceProvider's `tooManyTries` — so the rest
 * falls through to the server's own sentence, with RECOVERY_LINES.FAILED for
 * the errors that carried none.
 */
export function primaryAdminRowFailure(error: unknown): string | null {
  if (missingPermission(error) !== null) return null
  if (errorCode(error) === "INVITATION_NOT_PENDING")
    return NO_PENDING_INVITATION

  return errorMessage(error, RECOVERY_LINES.FAILED)
}

/**
 * The primary admin's invitation, worked from the drawer (bundle 67 ruling 37,
 * README:1535-1538): "a 'Primary admin' line … email · INVITED/EXPIRED/ACTIVE
 * · Resend · Revoke (same rules as lecturer rows)".
 *
 * ===================================================================
 * WHERE IT SITS — B144 §G12 SETTLED THE CONTRADICTION THIS NOTE RECORDED
 * ===================================================================
 * §G12: "the Primary admin line sits under the domain card on
 * Infrastructure." It is mounted there now
 * (`InfrastructureTab.tsx`, under `CustomDomainCard`).
 *
 * The note here used to say: ruling 37 puts the line on Overview, under the
 * domain card; the domain card is NOT on Overview — it is drawn on
 * Infrastructure (MI:2931) and shipped there, and ruling 38 works it in that
 * same place; so the line took the top of Overview's right-hand column and
 * "the tab is the ruling's; the position inside it is authored."
 *
 * §G12 answers it the other way round. The NEIGHBOUR won: the line follows
 * the domain card rather than the domain card following the line, which is
 * the reading that leaves both rulings' own surfaces untouched.
 *
 * THE COMPONENT STILL LIVES IN THIS FILE, which is now a misnomer — its
 * suite is here too. Moving the file is a mechanical step of its own and is
 * not worth entangling with a copy slice.
 *
 * WHY IT READS ITS OWN ROUTE. `GET /tenants/{tenant}` already carries the
 * address, and nothing else: the state can only be had by opening the
 * institution's own database, which on the estate list would be a connection
 * per row. The API answers it separately for that reason, and the chip
 * therefore re-reads that route after every press rather than being patched
 * from the answer — the writes return the fresh state too, but a row patched
 * locally is a row that can disagree with the school.
 *
 * NOTHING IS SAID ABOUT A MESSAGE THAT DID NOT GO. A resend answers 200 with
 * `invitationSent: false` when the link was minted and the mail did not queue.
 * The shipped rule for exactly that answer is the lecturer rows'
 * (`rowResendNotice`): the drawn lines claim an invitation went out, so they
 * are said only when one did, and nothing is said when one did not. There is
 * no line drawn for this row at all, so there is nothing here to withhold —
 * the state chip still redraws, because the old link is dead either way.
 */
export function PrimaryAdminCard({
  tenantId,
  initialFailed = null,
  initialRefused = null,
}: {
  tenantId: number
  /**
   * Two render seams, each defaulted to the state the row opens in. The tab
   * mounts the card with neither, so nothing an operator sees depends on them.
   *
   * They exist for the reason CustomDomainCard's do: this suite renders to a
   * string and has no DOM to click, so without them the failed line and the
   * refusal banner are unreachable from any assertion — and a write surface no
   * test renders is one that can be deleted or reworded with the suite green.
   */
  initialFailed?: string | null
  initialRefused?: string | null
}) {
  const queryClient = useQueryClient()

  /** Which control's request is out; every control on the row waits for it. */
  const [busy, setBusy] = useState<PrimaryAdminControl | null>(null)
  /** The sentence the last press came back with, while it shows. */
  const [failed, setFailed] = useState<string | null>(initialFailed)
  /** The permission a refusal named, which the drawer's banner reads. */
  const [refused, setRefused] = useState<string | null>(initialRefused)
  const [dismissed, setDismissed] = useState(false)

  const { data, isError, error } = useQuery({
    queryKey: primaryAdminKey(tenantId),
    queryFn: () => primaryAdminService.read(tenantId),
    enabled: Number.isFinite(tenantId) && tenantId > 0,
  })

  /*
   * Resend, Revoke and "Invite again", one mutation — RolesView's shape, on
   * the pair the same ruling gave that surface. They differ only in the
   * endpoint they call: "Invite again" is a resend, which re-invites while the
   * revoked link stays dead.
   *
   * No toast. Ruling 42 makes both states row states — the pressed control's
   * label swaps while its request is out, and a press that did not land leaves
   * its sentence inline under the row.
   */
  const invitation = useMutation({
    mutationFn: (control: PrimaryAdminControl) =>
      control === REVOKE
        ? primaryAdminService.revoke(tenantId)
        : primaryAdminService.resend(tenantId),
    onMutate: (control: PrimaryAdminControl) => {
      setBusy(control)
      // A new press answers the old failure: that line was about the press
      // before it and is no longer true of anything on screen.
      setFailed(null)
    },
    onError: (thrown: unknown) => {
      const line = primaryAdminRowFailure(thrown)

      if (line === null) {
        setRefused(missingPermission(thrown))
        setDismissed(false)

        return
      }

      setFailed(line)
    },
    onSettled: () => {
      setBusy(null)
      /*
       * Re-read rather than patch, and after a refusal as well as after a
       * success: a resend moves EXPIRED back to INVITED, a revoke moves an
       * INVITED row to REVOKED, and a refusal means the row on screen is stale
       * in some way the console cannot guess.
       */
      void queryClient.invalidateQueries({
        queryKey: primaryAdminKey(tenantId),
      })
    },
  })

  /*
   * A read that was REFUSED reaches the same banner a refused press reaches.
   * SUPPORT, BILLING and READ_ONLY hold institutions.read and not
   * institutions.update, so the common refusal here is a press; but a reader
   * without institutions.read at all is refused the row itself, and an em dash
   * would tell them this school has no primary admin recorded.
   */
  const readRefusal = isError ? missingPermission(error) : null
  const banner = dismissed ? null : (refused ?? readRefusal)

  const status = data?.accountStatus ?? null
  const controls = primaryAdminControls(status)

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
        {PRIMARY_ADMIN}
      </div>

      {/* The address, in the treatment the console's own people rows give one
          (RolesView.tsx:2510-2518) — and the em dash this tab marks every
          figure it could not read with, rather than a blank where an address
          belongs. */}
      <div
        style={{
          fontSize: 11.5,
          color: "var(--txt4)",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {data?.primaryAdmin?.email ?? "—"}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 7,
          flexWrap: "wrap",
          marginTop: 9,
        }}
      >
        {status !== null && (
          <span
            className="qhub-mono"
            style={{
              fontSize: 9,
              letterSpacing: ".07em",
              padding: "3px 8px",
              borderRadius: 999,
              color: primaryAdminTone(status).color,
              background: primaryAdminTone(status).background,
            }}
          >
            {status}
          </span>
        )}

        {controls.map((control) => (
          <button
            key={control}
            type="button"
            disabled={busy !== null}
            onClick={() => invitation.mutate(control)}
            style={{
              fontSize: 11,
              fontWeight: control === REVOKE ? undefined : 500,
              color: control === REVOKE ? "var(--txt3)" : "var(--accent)",
              border:
                control === REVOKE
                  ? "1px solid var(--line-strong)"
                  : "1px solid var(--accent-brd)",
              borderRadius: 7,
              padding: "4px 10px",
              cursor: "pointer",
              background: "none",
              fontFamily: "inherit",
            }}
          >
            {primaryAdminControlLabel(control, busy === control)}
          </button>
        ))}
      </div>

      {/* A press that did not land, in the words it came back with (ruling
          42), in the chrome the shipped rows put a failed line in. */}
      {failed !== null && (
        <div
          style={{
            fontSize: 12,
            color: "var(--neg)",
            lineHeight: 1.55,
            marginTop: 9,
          }}
        >
          {failed}
        </div>
      )}

      {banner !== null && (
        <div style={{ marginTop: 10 }}>
          <MissingPermissionBanner
            permission={banner}
            onDismiss={() => setDismissed(true)}
          />
        </div>
      )}
    </div>
  )
}

/**
 * Open issues — canvas:2644-2655.
 *
 * THE HEALTHY CASE IS A ROW, NOT AN EMPTY STATE. `dIssues` (canvas:9016) is
 * never empty: a healthy school draws
 * `{ sev: "NONE", what: "No open incidents", meta: "Last incident resolved
 * 11 days ago" }` through the same loop as a failing one. The card used to
 * filter every passing check out and then print an authored sentence into
 * the gap, which is the improvisation the fidelity audit names.
 */
function OpenIssues({
  checks,
  lastIncidentResolvedAt,
}: {
  checks: HealthCheck[]
  lastIncidentResolvedAt: string | null
}) {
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
              color: "var(--accent)",
              background: "var(--good-bg)",
              whiteSpace: "nowrap",
              marginTop: 1,
            }}
          >
            {NO_ISSUES_SEVERITY}
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 500, lineHeight: 1.4 }}>
              {NO_OPEN_INCIDENTS}
            </div>
            {/*
              The drawn meta is "Last incident resolved {n} days ago". A
              school that has never had one resolved has no such clause and
              the row carries the headline alone — the same rule the owner
              sub-line follows, rather than a date nobody recorded.
            */}
            {lastIncidentResolvedAt !== null && (
              <div
                style={{
                  fontSize: 11.5,
                  color: "var(--txt3)",
                  marginTop: 2,
                }}
              >
                {lastIncidentResolved(lastIncidentResolvedAt)}
              </div>
            )}
          </div>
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
              /*
                B144 §B6's FOUR WORDS, through the shared composer — except
                the no-verdict case, which keeps its own drawn one.

                This row used to hold a fourth copy of the health vocabulary,
                and the worst of the four: it mapped WARN to "Degraded", the
                word §B6 withdraws, while the Operations page mapped FAIL to
                "DEGRADED". One word for two different statuses on two
                surfaces of one console is exactly the drift §B6 names.

                "Not measured" is NOT replaced by "Unknown". It is drawn for a
                check that has never run (README:1538-1539, and the portal's
                own Settings card cites it), and it is the more precise of the
                two for a row whose value is null rather than unrecognised.
              */
              value={status === null ? "Not measured" : healthLabel(status)}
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
        {/*
          NO `.qhub-mono` HERE. canvas:2580 sets font-size, weight,
          letter-spacing and colour on this div and nothing else, and the
          canvas is explicit about where it DOES want mono — it writes
          `font-family:'Geist Mono', monospace` inline on the issue severity
          chip (:2648) and on the change-history stamp (:2509). A face the
          canvas names elsewhere and not here is a face it did not ask for,
          and `.qhub-mono` also brings `font-variant-numeric: tabular-nums`
          (platform-tokens.css:233-236), which changes the figure's own
          width.
        */}
        <div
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

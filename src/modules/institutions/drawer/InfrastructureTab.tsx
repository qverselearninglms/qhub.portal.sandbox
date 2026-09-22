"use client"

import { useEffect, useRef, useState } from "react"

import { dayTimeWat } from "@/lib/datetime"
import {
  useInfrastructure,
  useMigrateStorage,
  useRetryDomain,
  useInfrastructureOperation,
  useSetStorageQuota,
} from "@/modules/platform-infrastructure/hooks/use-infrastructure"
import {
  useConfirm,
  type ConfirmRequest,
} from "@/modules/platform-shared/ConfirmProvider"
import { useMfaStatus } from "@/modules/platform-settings/hooks/use-platform-settings"
import { ComputeCard } from "@/modules/institutions/drawer/ComputeCard"
import type {
  InfraBackup,
  Infrastructure,
} from "@/modules/platform-infrastructure/types"
import { CustomDomainCard } from "@/modules/institutions/drawer/CustomDomainCard"
import { FileStorageCard } from "@/modules/institutions/drawer/FileStorageCard"
import { SecretsCard } from "@/modules/institutions/drawer/SecretsCard"

type Op = {
  kind: "backup" | "migrate" | "rotate" | "quota"
  label: string
  mark: "✓ existing" | "+ net-new"
  note: string
}

/**
 * Named on its own because the quota is the one operation that carries a
 * value, so its confirm is the one that asks for it (D-30).
 */
const QUOTA_OP: Op = {
  kind: "quota",
  label: "Set storage quota",
  mark: "+ net-new",
  note: "soft ceiling with a warning at 85%",
}

const OPS: Op[] = [
  {
    kind: "backup",
    label: "Take backup now",
    mark: "+ net-new",
    note: "snapshot to the backup store; appears in history below",
  },
  {
    kind: "migrate",
    label: "Re-run migrations",
    mark: "✓ existing",
    note: "runs pending migrations only — never rolls back",
  },
  {
    kind: "rotate",
    label: "Rotate DB credentials",
    mark: "+ net-new",
    // The vault IS the encrypted tenant record (bundle 15): the promise the
    // copy makes has to match the mechanism that keeps it.
    note: "new secret to encrypted storage; old one valid 24h",
  },
  QUOTA_OP,
]

/**
 * Opening the write window is itself a consequential act, so it takes the
 * same beat every operation behind it takes. Without this the switch is the
 * one unconfirmed thing on a tab whose whole point is that nothing here
 * happens by accident.
 */
export function enableWritesConfirm(institution: string): ConfirmRequest {
  return {
    title: "Enable writes for this session?",
    body: `Infrastructure operations open read-only, like a support session. Enabling writes lets the named operations below run against ${institution}'s live database for the next 30 minutes. The switch, and every operation, is written to the audit trail.`,
    label: "Enable writes · 30 min",
    danger: true,
  }
}

/**
 * Each operation states its own effect, not a generic one.
 *
 * "This runs against the live database" is true of all four and therefore
 * tells an operator nothing about the one they are about to run — what a
 * rotation does to open connections is the thing worth reading.
 */
export function operationConfirm(
  op: Op,
  institution: string,
  databaseName: string
): ConfirmRequest {
  const body: Record<Op["kind"], string> = {
    backup: `A full snapshot of ${databaseName} is written to the backup store. The tenant is not interrupted.`,
    migrate:
      "Pending migrations run in order and stop at the first failure. Nothing is rolled back — a failed migration leaves the schema where it stopped, logged.",
    rotate:
      "A new secret is generated into encrypted storage and the tenant's connections cut over on their next cycle. The old credential stays valid for 24 hours, then dies.",
    quota:
      "The quota is a soft ceiling: the tenant is warned at 85% and blocked from new uploads at 100%. Existing data is never touched.",
  }

  return {
    title: `${op.label} — ${institution}?`,
    body: body[op.kind],
    label: op.label,
    danger: false,
  }
}

type ConfirmFn = (request: ConfirmRequest) => Promise<boolean>

export type QuotaInstruction = { set: number } | { clear: true }

/**
 * What a typed quota means.
 *
 * Empty clears the ceiling — `null` on the wire, which is what the API's
 * nullable `bytes` has always meant. Anything that is not a positive number
 * is not an instruction at all: zero would mean "allowed nothing", which is
 * never what anyone means by removing a quota.
 */
export function quotaInstruction(raw: string): QuotaInstruction | null {
  const trimmed = raw.trim()

  if (trimmed === "") return { clear: true }

  const gb = Number(trimmed)

  if (!Number.isFinite(gb) || gb <= 0) return null

  return { set: Math.round(gb * 1_000_000_000) }
}

/**
 * The quota is the one operation that carries a value, so its confirm is the
 * one that collects it (D-30). Title, body and label are the drawn per-
 * operation confirm, unchanged — the input is the only addition.
 *
 * An empty field clears the ceiling. A quota that can be set but never lifted
 * is a trap: a school that buys more capacity would stay blocked at 100% with
 * no control on this screen able to help it.
 */
export function quotaConfirm(
  institution: string,
  databaseName: string,
  initialGb: string,
  onChange: (value: string) => void
): ConfirmRequest {
  return {
    ...operationConfirm(QUOTA_OP, institution, databaseName),
    field: {
      label: "Storage quota in gigabytes",
      unit: "GB",
      hint: "Leave empty to clear it.",
      initial: initialGb,
      numeric: true,
      onChange,
    },
  }
}

/**
 * The one place an operation is allowed to start.
 *
 * Two conditions, in this order and never either one alone: the write window
 * is open, and the operator has read what this particular operation does and
 * said yes. Keeping both in a single function is what stops a later control
 * from being wired straight to its mutation — the way the migrate button
 * was.
 *
 * The window is read as a function rather than a boolean because a confirm
 * can sit open for longer than the window has left. Re-reading it once the
 * dialog settles is what puts the read-only band in front of the operator
 * rather than a generic failure toast from a refusal they could not predict.
 */
export async function permitted(
  writesEnabled: () => boolean,
  request: ConfirmRequest,
  confirm: ConfirmFn,
  onBlocked: () => void
): Promise<boolean> {
  if (!writesEnabled()) {
    // The API refuses and logs this anyway. Saying so here saves a round
    // trip and explains what to do about it.
    onBlocked()

    return false
  }

  const ok = await confirm(request)

  if (!ok) return false

  if (!writesEnabled()) {
    onBlocked()

    return false
  }

  return true
}

/**
 * Which way the write switch moves, and what it costs to move it.
 *
 * Closing the window takes no beat — it can only ever make the tab safer.
 * Opening one takes the confirm, so there is no path from a single click to
 * an open window.
 */
export async function nextWritesOperation(
  writesEnabled: boolean,
  institution: string,
  confirm: ConfirmFn
): Promise<"enableWrites" | "disableWrites" | null> {
  if (writesEnabled) return "disableWrites"

  const ok = await confirm(enableWritesConfirm(institution))

  return ok ? "enableWrites" : null
}

/** The file move is a named operation too, and asks like one. */
export function migrateStorageConfirm(institution: string): ConfirmRequest {
  return {
    title: `Migrate ${institution}'s files to object storage?`,
    body: "A one-time move. During it the school's files exist in two places and reads keep serving from local disk — nothing goes missing mid-move. Local copies are deleted only after every file verifies at the destination. It can be safely retried from where it stopped.",
    label: "Start migration",
    danger: false,
  }
}

/**
 * What the toggle says.
 *
 * An open window counts down rather than naming a clock time: "12 min left"
 * is the fact an operator acts on, and it is the reason the query refetches.
 */
export function writesToggleLabel(
  writes: Infrastructure["writes"] | undefined,
  now: number = Date.now()
): string {
  if (writes?.enabled !== true) {
    return "Read-only · enable writes for this session"
  }

  return `Writes enabled · ${minutesLeft(writes.expiresAt, now)} min left · turn off`
}

/**
 * Whether the write window is open right now — not whether it was open when
 * the click happened.
 *
 * A confirm dialog can sit on screen for longer than the window has left, and
 * the 30 minutes are the point of the window.
 */
export function writesStillOpen(
  writes: Infrastructure["writes"] | undefined,
  now: number = Date.now()
): boolean {
  if (writes?.enabled !== true) return false
  if (writes.expiresAt === null) return true

  const expiry = Date.parse(writes.expiresAt)

  // An unreadable expiry is not evidence the window shut; the API is the
  // authority on that and refuses anything it should.
  if (!Number.isFinite(expiry)) return true

  return expiry > now
}

function minutesLeft(expiresAt: string | null, now: number): number {
  if (expiresAt === null) return 0

  const remaining = Date.parse(expiresAt) - now

  if (!Number.isFinite(remaining) || remaining <= 0) return 0

  return Math.ceil(remaining / 60_000)
}

/**
 * What one institution runs on, lifted from the draft.
 *
 * Opens read-only. Every operation is gated behind a deliberate, expiring
 * write window — the same rule a support session follows, for the same
 * reason. There is deliberately no raw-SQL tier: the surface is these
 * operations and nothing else.
 */
export function InfrastructureTab({
  tenantId,
  institution,
  slug,
}: {
  tenantId: number
  institution: string
  /** Passed through to the domain card, which names the instant address (D5). */
  slug: string
}) {
  const confirm = useConfirm()

  const { data, isPending } = useInfrastructure(tenantId)
  const retryDomain = useRetryDomain(tenantId)
  const migrateStorage = useMigrateStorage(tenantId)
  const { data: mfa } = useMfaStatus()
  const run = useInfrastructureOperation(tenantId)
  const setQuota = useSetStorageQuota(tenantId)

  const [blocked, setBlocked] = useState(false)
  const quotaGb = useRef("")

  const writes = data?.writes
  const enabled = writes?.enabled === true

  // A click handler holds the `writes` of the render it was created in, so a
  // dialog left open across a refetch would answer from a stale window. The
  // ref is what the gate reads instead.
  const writesRef = useRef(writes)

  useEffect(() => {
    writesRef.current = writes
  }, [writes])

  const windowOpen = () => writesStillOpen(writesRef.current)

  const blockedBanner = () => setBlocked(true)
  const databaseName = data?.database.name ?? "—"
  const opBusy = run.isPending || setQuota.isPending

  // The value is typed into the confirm that explains what a quota does, not
  // into a browser prompt beside it — a prompt cannot be styled, and it asks
  // for the number before saying what the number will do.
  const onSetQuota = async () => {
    const inForce = data?.quota.bytes

    quotaGb.current =
      inForce === null || inForce === undefined
        ? ""
        : String(Math.round(inForce / 1_000_000_000))

    const ok = await permitted(
      windowOpen,
      quotaConfirm(institution, databaseName, quotaGb.current, (value) => {
        quotaGb.current = value
      }),
      confirm,
      blockedBanner
    )

    if (!ok) return

    const instruction = quotaInstruction(quotaGb.current)

    if (instruction === null) return

    setQuota.mutate("clear" in instruction ? null : instruction.set)
  }

  const onOp = async (op: Op) => {
    if (op.kind === "quota") {
      await onSetQuota()

      return
    }

    const ok = await permitted(
      windowOpen,
      operationConfirm(op, institution, databaseName),
      confirm,
      blockedBanner
    )

    if (ok) run.mutate({ kind: op.kind })
  }

  // Since the window closed this by default, an ungated click here only ever
  // earned a 409 toast. It asks the same two questions everything else does.
  const onMigrateStorage = async () => {
    const ok = await permitted(
      windowOpen,
      migrateStorageConfirm(institution),
      confirm,
      blockedBanner
    )

    if (ok) migrateStorage.mutate()
  }

  const onToggleWrites = async () => {
    setBlocked(false)

    const next = await nextWritesOperation(enabled, institution, confirm)

    if (next !== null) run.mutate({ kind: next })
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>Infrastructure</div>
        <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
          markers: <span style={{ color: "var(--accent)" }}>✓ existing</span> ·{" "}
          <span style={{ color: "var(--series2)" }}>+ net-new</span> ·{" "}
          <span style={{ color: "var(--txt3)" }}>
            ⚠ needs an infrastructure decision
          </span>
        </div>

        <button
          type="button"
          onClick={() => void onToggleWrites()}
          style={{
            marginLeft: "auto",
            display: "flex",
            alignItems: "center",
            gap: 8,
            border: `1px solid ${enabled ? "var(--neg)" : "var(--line-strong)"}`,
            color: enabled ? "var(--neg)" : "var(--txt2)",
            background: "transparent",
            fontSize: 12,
            fontWeight: 500,
            padding: "8px 14px",
            borderRadius: 10,
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          {writesToggleLabel(writes)}
        </button>
      </div>

      {blocked && !enabled && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            background: "var(--warn-bg)",
            border: "1px solid var(--warn)",
            borderRadius: 11,
            padding: "10px 14px",
            fontSize: 12.5,
            color: "var(--txt)",
          }}
        >
          This tab opens read-only — the same rule as a support session. Enable
          writes for this session to run an operation; the attempt was logged.
          <button
            type="button"
            onClick={() => setBlocked(false)}
            aria-label="Dismiss"
            style={{
              marginLeft: "auto",
              color: "var(--txt4)",
              cursor: "pointer",
              padding: "0 4px",
              background: "none",
              border: "none",
              fontFamily: "inherit",
            }}
          >
            ✕
          </button>
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1.4fr 1fr",
          gap: 14,
          alignItems: "start",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <CustomDomainCard
            domain={data?.customDomain ?? null}
            slug={slug}
            tenantId={tenantId}
            onRetry={() => retryDomain.mutate()}
            retrying={retryDomain.isPending}
          />
          {/* The card dims its own migrate and retry controls while the
              window is shut, and hands the press back so exactly one
              read-only band is raised. */}
          <FileStorageCard
            storage={data?.fileStorage ?? null}
            onMigrate={() => void onMigrateStorage()}
            migrating={migrateStorage.isPending}
            writesEnabled={enabled}
            onBlocked={blockedBanner}
          />
          <DatabaseCard data={data} loading={isPending} />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {/* Above the named operations, as drawn (MI:2882) — and outside
              the write window on purpose: a credential that can only be
              replaced during an open 30-minute window is a credential nobody
              can replace at three in the morning (Q23). The served host is
              the one this tab already reads; the webhook URLs are built on
              it (Q13, until D5's instant address is switched on).

              The host is passed whatever state the domain is in, decided
              rather than left open: `state` on this read is the onboarding
              tracker CustomDomainCard draws in the very same column, three
              cards up, so an operator looking at these URLs is already being
              told in drawn copy whether the hostname resolves yet. Gating the
              block on LIVE would withhold the one place in the product that
              names these URLs from every school whose certificate has not
              landed — and the URL is not wrong in the meantime, only early:
              it is the same URL the moment the host comes up. What the drawn
              line over-claims for a PENDING domain is the word "live", and
              there is no drawn sub-state to say otherwise; that gap is
              carried, not improvised around. */}
          <SecretsCard
            tenantId={tenantId}
            host={data?.customDomain?.host ?? null}
          />

          <div
            style={{
              background: "var(--card)",
              borderRadius: 18,
              boxShadow: "var(--shadow-card)",
              padding: "16px 20px",
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 600 }}>
              Named operations
            </div>
            <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 3 }}>
              The surface is these operations and nothing else — no raw SQL from
              a browser, deliberately.
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
                marginTop: 12,
              }}
            >
              {OPS.map((op) => (
                <button
                  key={op.kind}
                  type="button"
                  onClick={() => void onOp(op)}
                  // Two accepted confirms on a rotation are two rotations,
                  // and the second one silently breaks the 24-hour promise
                  // the first one made. The server does not deduplicate.
                  disabled={opBusy}
                  style={{
                    border: `1px solid ${enabled ? "var(--line-strong)" : "var(--line2)"}`,
                    borderRadius: 11,
                    padding: "10px 13px",
                    cursor: opBusy ? "default" : "pointer",
                    background: "transparent",
                    textAlign: "left",
                    fontFamily: "inherit",
                  }}
                >
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 8 }}
                  >
                    <div
                      style={{
                        fontSize: 12.5,
                        fontWeight: 500,
                        color: enabled ? "var(--txt)" : "var(--txt4)",
                      }}
                    >
                      {op.label}
                    </div>
                    <span
                      style={{
                        marginLeft: "auto",
                        fontSize: 10,
                        color:
                          op.mark === "✓ existing"
                            ? "var(--accent)"
                            : "var(--series2)",
                      }}
                    >
                      {op.mark}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--txt4)",
                      marginTop: 2,
                    }}
                  >
                    {op.note}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <BackupsCard backups={data?.backups ?? []} />
        </div>
      </div>

      <ComputeCard
        tenantId={tenantId}
        institution={institution}
        compute={data?.compute}
        mfaEnrolled={mfa?.enabled === true}
        onGoToSettings={() => {
          window.location.href = "/platform/settings"
        }}
      />

      <NotProvisioned />
    </div>
  )
}

function DatabaseCard({
  data,
  loading,
}: {
  data: Infrastructure | undefined
  loading: boolean
}) {
  const db = data?.database
  const migrations = db?.migrations

  // While this is loading nothing is known yet, and "UNREACHABLE" /
  // "UNKNOWN" would read as a broken institution rather than a pending
  // request. A loading state that looks like a failure state is worse than
  // no state at all.
  const migrationLabel = loading
    ? "CHECKING"
    : migrations?.pending === null || migrations?.pending === undefined
      ? "UNKNOWN"
      : migrations.pending === 0
        ? "CURRENT"
        : `${migrations.pending} PENDING`

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "16px 20px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>Database</div>
        <span style={{ fontSize: 10, color: "var(--accent)" }}>✓ existing</span>
        <span
          className="qhub-mono"
          style={{
            marginLeft: "auto",
            fontSize: 9.5,
            letterSpacing: ".05em",
            padding: "3px 8px",
            borderRadius: 6,
            color:
              migrations?.current === true ? "var(--accent)" : "var(--warn)",
            background:
              migrations?.current === true
                ? "var(--good-bg)"
                : "var(--warn-bg)",
          }}
        >
          MIGRATIONS {migrationLabel}
        </span>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr auto",
          gap: "8px 0",
          fontSize: 13,
          marginTop: 12,
        }}
      >
        <Key>Name</Key>
        <Mono>{db?.name ?? "—"}</Mono>

        <Key>Where</Key>
        <Value>
          {db?.dedicated === true
            ? `Dedicated server${db.sslVerified ? " · CA verified" : " · no CA bundle"}`
            : "Shared cluster"}
        </Value>

        <Key>Host</Key>
        <Mono>{db?.host ?? "—"}</Mono>

        <Key>Size · trend</Key>
        <Value>
          {bytes(db?.bytes ?? 0)}{" "}
          <span style={{ fontSize: 11.5, color: "var(--accent)" }}>
            {db?.trendPct === null || db?.trendPct === undefined
              ? ""
              : `${db.trendPct > 0 ? "+" : ""}${db.trendPct}% · 30d`}
          </span>
        </Value>

        <Key>Connection</Key>
        <div
          style={{
            fontSize: 12,
            color: loading
              ? "var(--txt4)"
              : db?.reachable === true
                ? "var(--accent)"
                : "var(--neg)",
          }}
        >
          {loading
            ? "Checking…"
            : db?.reachable === true
              ? "Reachable"
              : "Unreachable"}
        </div>

        <Key>Volume share</Key>
        <div style={{ fontSize: 12, color: "var(--txt2)" }}>
          {data === undefined
            ? "—"
            : `${data.volume.sharePct}% of ${bytes(data.volume.usedBytes)} used · shared volume`}
        </div>

        {data?.quota.bytes !== null && data?.quota.bytes !== undefined && (
          <>
            <Key>Quota</Key>
            <div
              style={{
                fontSize: 12,
                color: data.quota.warning ? "var(--warn)" : "var(--txt2)",
              }}
            >
              {bytes(data.quota.bytes)}
              {data.quota.warning ? " · past 85%" : ""}
            </div>
          </>
        )}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0,1fr) 90px 90px",
          columnGap: 12,
          padding: "12px 0 6px",
          marginTop: 8,
          borderTop: "1px solid var(--line2)",
          fontSize: 10,
          letterSpacing: ".09em",
          color: "var(--txt4)",
        }}
      >
        <div>TABLE</div>
        <div style={{ textAlign: "right" }}>ROWS</div>
        <div style={{ textAlign: "right" }}>BYTES</div>
      </div>

      {(db?.tables ?? []).map((t) => (
        <div
          key={t.table}
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0,1fr) 90px 90px",
            columnGap: 12,
            padding: "6px 0",
            fontSize: 12.5,
            borderTop: "1px solid var(--line2)",
          }}
        >
          <div
            className="qhub-mono"
            style={{ fontSize: 11, color: "var(--txt2)" }}
          >
            {t.table}
          </div>
          <div style={{ textAlign: "right", color: "var(--txt3)" }}>
            {t.rows.toLocaleString()}
          </div>
          <div style={{ textAlign: "right", fontWeight: 500 }}>
            {bytes(t.bytes)}
          </div>
        </div>
      ))}

      <div style={{ fontSize: 10.5, color: "var(--txt4)", marginTop: 9 }}>
        Row counts are InnoDB&rsquo;s own estimate, not a count — exact totals
        are on the Students and Lecturers tabs.
      </div>
    </div>
  )
}

function BackupsCard({ backups }: { backups: InfraBackup[] }) {
  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "16px 20px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>Backups</div>
        <span style={{ fontSize: 10, color: "var(--series2)" }}>+ net-new</span>
        <div style={{ marginLeft: "auto", fontSize: 11, color: "var(--txt4)" }}>
          retention 30 days
        </div>
      </div>

      {backups.length === 0 && (
        <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 10 }}>
          None taken yet.
        </div>
      )}

      {backups.map((b) => (
        <div
          key={b.id}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "8px 0",
            fontSize: 12.5,
            borderBottom: "1px solid var(--line2)",
          }}
        >
          <div style={{ color: "var(--txt2)", width: 120 }}>
            {stamp(b.createdAt)}
          </div>
          <div
            className="qhub-mono"
            style={{ fontSize: 11, color: "var(--txt3)" }}
          >
            {b.status === "READY" ? bytes(b.bytes) : b.status}
          </div>
          <div style={{ fontSize: 11, color: "var(--txt4)" }}>
            {b.isPreRestore ? "pre-restore" : b.where}
          </div>
        </div>
      ))}

      <div style={{ fontSize: 11, color: "var(--txt4)", marginTop: 9 }}>
        Restore is a named operation: typed confirmation naming the institution,
        then a fresh backup is taken before the restore runs.
      </div>
    </div>
  )
}

/**
 * What is still open, said plainly.
 *
 * Dimmed and dashed rather than absent, because the honest answer to "which
 * region is this school's data in" is that it is not settled — and a blank
 * space would read as a screen that failed to load.
 *
 * The provider row is gone: files are AWS S3 and compute is DigitalOcean.
 * What remains open is a legal read, a commercial decision and an account
 * move, none of which a button on this screen can close.
 */
function NotProvisioned() {
  return (
    <div
      style={{
        border: "1.5px dashed var(--line-strong)",
        borderRadius: 16,
        padding: "16px 20px",
        opacity: 0.75,
      }}
    >
      <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--txt3)" }}>
        Provider decided — files AWS S3, compute DigitalOcean. Three opens
        remain:
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gap: 14,
          marginTop: 12,
          fontSize: 12,
          color: "var(--txt4)",
          lineHeight: 1.55,
        }}
      >
        <div>
          <b style={{ color: "var(--txt3)" }}>Region ⚠</b>
          <br />
          Cape Town is the candidate, shown above as a displayed fact — never a
          chooser. Pending an NDPA legal read.
        </div>
        <div>
          <b style={{ color: "var(--txt3)" }}>Who pays</b>
          <br />
          {
            "Per-school storage appears on someone's invoice. Commercial decision, unresolved."
          }
        </div>
        <div>
          <b style={{ color: "var(--txt3)" }}>Accounts</b>
          <br />
          The current DO account is temporary; production moves. Nothing on
          these screens names an account, deliberately.
        </div>
      </div>
    </div>
  )
}

function Key({ children }: { children: React.ReactNode }) {
  return <div style={{ color: "var(--txt2)" }}>{children}</div>
}

function Value({ children }: { children: React.ReactNode }) {
  return <div style={{ fontWeight: 500 }}>{children}</div>
}

function Mono({ children }: { children: React.ReactNode }) {
  return (
    <div className="qhub-mono" style={{ fontSize: 11.5 }}>
      {children}
    </div>
  )
}

function bytes(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)} GB`
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)} MB`
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)} KB`

  return `${value} B`
}

function stamp(iso: string | null): string {
  if (iso === null) return "—"

  return dayTimeWat(iso)
}

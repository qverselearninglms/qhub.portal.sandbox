"use client"

import type { Infrastructure } from "@/modules/platform-infrastructure/types"

type Storage = NonNullable<Infrastructure["fileStorage"]>

/**
 * Where a school's uploaded files live, lifted from the draft.
 *
 * Four states, and the interesting one is the middle: a school being moved to
 * object storage has its files in TWO places at once, for minutes, and reads
 * still serve from local disk until every file verifies. A card that could not
 * show that would be lying during exactly the window when somebody is watching.
 */
export function FileStorageCard({
  storage,
  onMigrate,
  migrating,
  writesEnabled = true,
  onBlocked,
}: {
  storage: Storage | null
  onMigrate: () => void
  migrating: boolean
  /**
   * Whether this drawer session has its 30-minute writes window open.
   *
   * Migrating is an operation like the named ones beside it, and the API
   * refuses it with a 409 while the window is shut. Optional, and open by
   * default: a card that has not been told about the window must not claim a
   * read-only session it cannot see.
   */
  writesEnabled?: boolean
  /** Raises the tab's read-only band when a gated control is pressed. */
  onBlocked?: () => void
}) {
  if (storage === null) {
    return null
  }

  const press = () => pressMigrate({ writesEnabled, onMigrate, onBlocked })

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "16px 20px",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <div style={{ fontSize: 14, fontWeight: 600 }}>File storage</div>
        <span style={{ fontSize: 10, color: "var(--series2)" }}>+ net-new</span>
        {/* The provider is decided, so this line states the decision rather
            than reading config back: AWS S3, one prefix per school, Cape Town
            — a displayed fact, never a chooser. */}
        <span
          style={{
            marginLeft: "auto",
            fontSize: 10,
            color: "var(--txt3)",
          }}
        >
          AWS S3 · per-school prefix{" "}
          <span style={{ color: "var(--series2)" }}>+ net-new</span> · region
          Cape Town{" "}
          <span style={{ color: "var(--txt3)" }}>
            ⚠ pending NDPA legal read
          </span>
        </span>
      </div>

      {storage.state === "LOCAL" && (
        <>
          <div style={{ fontSize: 12.5, color: "var(--txt2)", marginTop: 10 }}>
            {bytes(storage.bytesUsed)} · on the server&apos;s own disk
          </div>

          {/* The button is offered only when there is somewhere to move TO.
              A migrate control that always refuses is a control that teaches
              people to ignore controls. */}
          {storage.providerConfigured ? (
            <button
              type="button"
              onClick={press}
              disabled={migrating}
              style={writesEnabled ? ghost : gatedGhost}
            >
              {migrating ? "Starting…" : "Migrate to object storage…"}
            </button>
          ) : (
            <div
              style={{
                fontSize: 11.5,
                color: "var(--txt4)",
                marginTop: 10,
                lineHeight: 1.55,
              }}
            >
              Object storage has no bucket or credential yet, so there is
              nowhere to move these to. Uploads stay closed until there is —
              lecture video on this disk would fill the volume the database sits
              on.
            </div>
          )}
        </>
      )}

      {storage.state === "MIGRATING" && (
        <>
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              gap: 8,
              marginTop: 10,
            }}
          >
            <span
              className="qhub-mono"
              style={{
                fontSize: 9.5,
                letterSpacing: ".05em",
                padding: "3px 8px",
                borderRadius: 6,
                color: "var(--series2)",
                background: "var(--warn-bg)",
              }}
            >
              MIGRATING
            </span>
            <div style={{ fontSize: 12, color: "var(--txt3)" }}>
              moving {bytes(storage.migration.totalBytes ?? 0)}
            </div>
            <div
              className="qhub-mono"
              style={{
                marginLeft: "auto",
                fontSize: 12,
                fontWeight: 600,
                color: "var(--series2)",
              }}
            >
              {storage.migration.percent ?? 0}%
            </div>
          </div>

          <Bar
            percent={storage.migration.percent ?? 0}
            colour="var(--series2)"
          />

          <div
            style={{
              fontSize: 11,
              color: "var(--txt4)",
              marginTop: 8,
              lineHeight: 1.55,
            }}
          >
            {bytes(storage.migration.movedBytes ?? 0)} moved — files exist in
            two places right now; reads serve from local disk until every file
            verifies. Nothing is deleted mid-move.
          </div>
        </>
      )}

      {storage.state === "FAILED" && (
        <>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginTop: 10,
              flexWrap: "wrap",
            }}
          >
            <span
              className="qhub-mono"
              style={{
                fontSize: 9.5,
                letterSpacing: ".05em",
                padding: "3px 8px",
                borderRadius: 6,
                color: "var(--neg)",
                background: "var(--neg-bg)",
              }}
            >
              MIGRATION FAILED · PARTIAL
            </span>
            <div style={{ fontSize: 11.5, color: "var(--txt3)" }}>
              {bytes(storage.migration.movedBytes ?? 0)} already moved
            </div>
          </div>

          <div
            style={{
              fontSize: 12,
              color: "var(--txt2)",
              lineHeight: 1.55,
              marginTop: 8,
            }}
          >
            {storage.migration.failedReason ??
              "The move stopped without saying why."}
          </div>

          {/* Resumes rather than restarts — the batch number is why. */}
          <button
            type="button"
            onClick={press}
            disabled={migrating}
            style={
              writesEnabled
                ? {
                    ...ghost,
                    background: "var(--accent)",
                    color: "#fff",
                    border: "1px solid var(--accent)",
                  }
                : {
                    ...ghost,
                    background: "var(--line-strong)",
                    color: "var(--txt4)",
                    border: "1px solid var(--line-strong)",
                  }
            }
          >
            {migrating
              ? "Retrying…"
              : `Retry from batch ${storage.migration.batch + 1}`}
          </button>
        </>
      )}

      {storage.state === "DONE" && (
        <>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr auto",
              gap: "7px 0",
              fontSize: 12.5,
              marginTop: 10,
            }}
          >
            <div style={{ color: "var(--txt2)" }}>Usage · trend</div>
            <div style={{ fontWeight: 500 }}>
              {bytes(storage.bytesUsed)}{" "}
              {storage.trendBytes !== null && (
                <span style={{ fontSize: 11, color: "var(--accent)" }}>
                  {storage.trendBytes >= 0 ? "+" : "−"}
                  {bytes(Math.abs(storage.trendBytes))} · 30d
                </span>
              )}
            </div>

            <div style={{ color: "var(--txt2)" }}>Prefix</div>
            <div
              className="qhub-mono"
              style={{ fontSize: 11, color: "var(--txt2)" }}
            >
              {storage.prefix === null
                ? "—"
                : `s3://qhub-tenants/${storage.prefix.replace(/\/+$/, "")}/`}
            </div>

            <div style={{ color: "var(--txt2)" }}>Region</div>
            <div style={{ fontSize: 12, color: "var(--txt2)" }}>
              af-south-1 · Cape Town{" "}
              <span style={{ fontSize: 10, color: "var(--txt4)" }}>
                ⚠ pending legal read
              </span>
            </div>

            <div style={{ color: "var(--txt2)" }}>Quota</div>
            <div
              style={{
                fontSize: 12,
                fontWeight: 500,
                color: quotaTone(storage),
              }}
            >
              {/* No ceiling is not 0% full — a bar drawn at zero and no bar at
                  all say opposite things. The usage still shows, and the row
                  says what having no ceiling actually costs. */}
              {storage.quotaBytes === null
                ? `${bytes(storage.bytesUsed)} / — · no quota set — nothing warns before the disk does; set one from Named operations`
                : `${bytes(storage.bytesUsed)} / ${bytes(storage.quotaBytes)} · ${storage.usedPercent}%`}
            </div>
          </div>

          {storage.quotaBytes !== null && (
            <Bar
              percent={storage.usedPercent ?? 0}
              colour={quotaTone(storage)}
            />
          )}

          {storage.overWarningLine && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginTop: 9,
                background: "var(--neg-bg)",
                borderRadius: 9,
                padding: "8px 11px",
                fontSize: 11.5,
                color: "var(--txt)",
                lineHeight: 1.5,
              }}
            >
              {/*
                THE DRAWN CLAUSE "the school's admin was notified;" IS
                WITHHELD, AND THAT IS NOT AN OMISSION — canvas:3308 draws it
                and nothing on this platform does it.

                Grepped the whole API: not one of the code paths that touch
                `quota` touches a notification, a mail or `notifyHolders`.
                Nothing warns a school's admin at 85% — the quota is read on
                this card and nowhere else. Carrying the clause through would
                put a false statement in front of an operator deciding
                whether anyone at the school already knows, which is exactly
                the question the clause exists to answer.

                Closing it properly means building the notification, not
                lifting the sentence. Recorded in `DEFERRED_BACKLOG.md`
                beside the Overview stat tiles, for the same reason.
              */}
              Over the {storage.warnAtPercent}% warning line — uploads are
              blocked at 100%. Raise the quota or help them prune.
            </div>
          )}
        </>
      )}

      <div
        style={{
          fontSize: 11,
          color: "var(--txt4)",
          marginTop: 10,
          borderTop: "1px solid var(--line2)",
          paddingTop: 9,
          lineHeight: 1.5,
        }}
      >
        One IAM credential per school, scoped to its prefix — S3 policy, not
        convention. The database-per-school rule, applied to files.
      </div>
    </div>
  )
}

function Bar({ percent, colour }: { percent: number; colour: string }) {
  return (
    <div
      style={{
        height: 6,
        borderRadius: 999,
        background: "var(--panel)",
        marginTop: 9,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          height: "100%",
          width: `${Math.min(100, Math.max(0, percent))}%`,
          background: colour,
          borderRadius: 999,
        }}
      />
    </div>
  )
}

function quotaTone(storage: Storage): string {
  if (storage.full) return "var(--neg)"
  if (storage.overWarningLine) return "var(--series2)"
  // Nothing to be a percentage of, so the row carries no weight.
  if (storage.quotaBytes === null) return "var(--txt4)"

  return "var(--txt2)"
}

/**
 * What a press on a migrate control does.
 *
 * Exported because the gate is the behaviour worth pinning, and the suite
 * renders to a string with no DOM to click.
 */
export function pressMigrate({
  writesEnabled,
  onMigrate,
  onBlocked,
}: {
  writesEnabled: boolean
  onMigrate: () => void
  onBlocked?: () => void
}): void {
  // Shut window: the API refuses this and logs the attempt anyway. Raising
  // the tab's read-only band says so without the round trip — the same thing
  // a press on a named operation does.
  //
  // A tab that dims the control without handing over a way to raise the band
  // gets the press back rather than a dead button: the tab holds the same
  // gate in front of the mutation.
  if (!writesEnabled && onBlocked !== undefined) {
    onBlocked()

    return
  }

  onMigrate()
}

const ghost: React.CSSProperties = {
  display: "inline-block",
  marginTop: 10,
  border: "1px solid var(--line-strong)",
  background: "transparent",
  color: "var(--txt2)",
  fontSize: 12,
  fontWeight: 500,
  padding: "7px 13px",
  borderRadius: 9,
  cursor: "pointer",
  fontFamily: "inherit",
}

/** The dimmed treatment the named operations wear while writes are shut. */
const gatedGhost: React.CSSProperties = {
  ...ghost,
  border: "1px solid var(--line2)",
  color: "var(--txt4)",
}

function bytes(n: number): string {
  if (n <= 0) return "0 MB"

  const units = ["B", "KB", "MB", "GB", "TB"]
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)))
  const value = n / 1024 ** i

  return `${value >= 10 || i === 0 ? Math.round(value) : value.toFixed(1)} ${units[i]}`
}

"use client"

import { useRef, useState } from "react"

import { Modal } from "@/modules/portal/components/Modal"
import {
  usersApi,
  type RollPreview,
  type RollRejectedRow,
  type RollRun,
} from "@/services/usersApi"

/**
 * "Import roll" — PICK · PREVIEW · INGESTING · RESULT (IP:503-592).
 *
 * D2: the REGISTRY owns student onboarding, and this is where it is done. The
 * console's assisted cards run the same parser against the same run record on
 * a school's behalf; this is the school doing it themselves, so the copy, the
 * rules and the four states are the same ones.
 *
 * The four states are one modal because the canvas draws them as one: the file
 * is picked, described, written and reported on without the dialog ever going
 * away. What it is NOT is four screens — the phase is derived from what is in
 * hand (a preview, a run, a run that has finished), never set twice from two
 * places, which is why `rollPhase` below is a function of the data rather than
 * a fifth piece of state that could disagree with it.
 *
 * The run is deliberately NOT owned here. INGESTING promises "this continues
 * if you close this window; the result lands in your bell", and a run polled
 * by the modal would stop being watched the moment the modal was dismissed.
 * The page holds the ref and the poll; this draws whatever run it is handed.
 *
 * Three states this does not draw: unreadable file, refused preview and failed
 * run. README 1237-1238 defers all three to the next bundle ("result-card
 * pattern"), and the console's shipped cards withhold them for the same
 * reason. They are not silent here: the refusal goes to `onRefused`, which is
 * where this page says every other refusal it meets, in the server's own words
 * (UploadMedia does the same with the same handler).
 */

/** What the dialog is showing. */
export type RollPhase = "pick" | "preview" | "busy" | "done"

/**
 * The file types the roll takes, which is the API's own validation list
 * (`mimes:csv,txt,xlsx,xls`) narrowed to the three the card names — so the
 * picker never offers a file the upload would refuse.
 */
export const ROLL_ACCEPT = ".xlsx,.xls,.csv"

/** A run that can still change is one worth asking about again. */
const OPEN_STATUSES = ["QUEUED", "RUNNING"]

/** The one status whose result card is drawn. */
const COMPLETED = "COMPLETED"

/** Said where this page says its refusals, when the server gave no words. */
export const ROLL_PREVIEW_REFUSED = "That roll could not be read."
export const ROLL_IMPORT_REFUSED = "That roll could not be imported."

export function isOpenRollRun(run: RollRun | null | undefined): boolean {
  return run !== null && run !== undefined && OPEN_STATUSES.includes(run.status)
}

/**
 * The most recent run still worth watching, out of the recent-runs list.
 *
 * What lets a registrar close the tab, come back, and find the import still
 * going. Finished runs are not adopted: "Import roll" opens on the picker, as
 * the canvas's own riOpen does, and a result from this morning reopening over
 * a registrar trying to import this afternoon's sheet would be in the way.
 */
export function openRollRun(runs: RollRun[] | undefined): RollRun | null {
  return (runs ?? []).find((run) => isOpenRollRun(run)) ?? null
}

/**
 * Which of the four states is on screen.
 *
 * A run outranks a preview because a run has already been started from one:
 * once the file is on the queue, the description of it is history.
 */
export function rollPhase(state: {
  run: RollRun | null
  preview: RollPreview | null
}): RollPhase {
  if (isOpenRollRun(state.run)) return "busy"
  if (state.run !== null && state.run.status === COMPLETED) return "done"
  if (state.preview !== null) return "preview"

  // A FAILED run has no drawn card (README 1237-1238), so the dialog is back
  // at the file it started from rather than sitting on an empty panel.
  return "pick"
}

/** The preview's sub-line: the file, its length and how it mapped. */
export function previewLine(preview: RollPreview): string {
  return [
    preview.file.name,
    `${preview.stats.rowsInSheet.toLocaleString()} rows read`,
    `${preview.file.columnsMatched.toLocaleString()} columns matched, ${preview.file.columnsUnmatched.toLocaleString()} unmatched`,
  ].join(" · ")
}

/** The commit button, which says how much it is about to write. */
export function commitLabel(preview: RollPreview): string {
  return `Import ${preview.stats.rowsInSheet.toLocaleString()} rows`
}

/** A stat tile: a label, a figure and the tone the figure is drawn in. */
export type RollStat = { label: string; value: string; color: string }

/** An unmeasured figure is "—", never a nought. */
const figure = (value: number | null): string =>
  value === null ? "—" : value.toLocaleString()

/** PREVIEW's four-stat strip (IP:519-524). */
export function previewStats(preview: RollPreview): RollStat[] {
  return [
    {
      label: "Rows in sheet",
      value: figure(preview.stats.rowsInSheet),
      color: "var(--txt)",
    },
    {
      label: "Look valid",
      value: figure(preview.stats.lookValid),
      color: "var(--accent)",
    },
    {
      label: "Will be checked",
      value: figure(preview.stats.willBeChecked),
      color: "var(--warn)",
    },
    {
      label: "Already on the roll",
      value: figure(preview.stats.alreadyOnRoll),
      color: "var(--txt)",
    },
  ]
}

/**
 * RESULT's four-stat strip (IP:564-569).
 *
 * The fourth is "Rows updated", not the canvas's "duplicates skipped": a
 * matric already on the roll is an UPDATE (Q21), and README 1235-1236
 * relabels it. The strip's own arithmetic holds — rows in sheet = accepted +
 * rejected + rows updated.
 */
export function resultStats(run: RollRun): RollStat[] {
  return [
    {
      label: "Rows in sheet",
      value: figure(run.stats.rowsInSheet),
      color: "var(--txt)",
    },
    {
      label: "Accepted",
      value: figure(run.stats.accepted),
      color: "var(--accent)",
    },
    {
      label: "Rejected",
      value: figure(run.stats.rejected),
      color: "var(--neg)",
    },
    {
      label: "Rows updated",
      value: figure(run.stats.rowsUpdated),
      color: "var(--txt)",
    },
  ]
}

/**
 * INGESTING's reading of the bar.
 *
 * Null until the worker has opened the sheet and knows how long it is: that
 * reads "—" and sweeps, never 0%, which claims a measurement of no progress
 * rather than no measurement.
 */
export function progressReading(run: RollRun | null): {
  label: string
  percent: number | null
} {
  const percent = run?.progress.percent ?? null

  return { label: percent === null ? "—" : `${percent}%`, percent }
}

/** The result banner's headline (IP:560). */
export function resultHeadline(run: RollRun): string {
  return `Roll imported — ${run.stats.accepted.toLocaleString()} students now live`
}

/** The line under it (IP:561). */
export function resultSub(run: RollRun): string {
  return `Accepted rows stay regardless of the rejects · run ${run.ref} · written to the audit log`
}

/**
 * The bell line a finished run leaves (IP:2928, with README 1235-1236
 * applied — "2 duplicates skipped" is "2 rows updated").
 */
export function importedNotice(run: RollRun): string {
  return `Roll imported — ${run.stats.accepted.toLocaleString()} accepted, ${run.stats.rejected.toLocaleString()} rejected, ${run.stats.rowsUpdated.toLocaleString()} rows updated · run ${run.ref} · the rejected rows stay downloadable here`
}

/**
 * The bell line a run that broke down leaves.
 *
 * Not a card: README 1237-1238 defers the failed-run card to the next bundle
 * with the result-card pattern, and the console's shipped cards withhold it
 * too. What is not deferred is telling a registrar that the import they are
 * waiting on is not coming — so it is said where this page says every other
 * refusal, and it carries the ref, which is the only thing anybody can quote
 * back about a run.
 */
export function failedNotice(run: RollRun): string {
  return `${ROLL_IMPORT_REFUSED} Run ${run.ref}.`
}

/** The bell line the download leaves (IP:2938). */
export function csvNotice(rows: RollRejectedRow[]): string {
  return `rejected-rows.csv downloading — ${rows.length.toLocaleString()} rows with their reasons and fixes · re-upload just these once corrected`
}

/** Named after the run, so three afternoon imports leave three files. */
export function rejectedRowsFileName(ref: string): string {
  return `${ref}-rejected-rows.csv`
}

/** REGISTRY is the school's move, QHUB is ours (IP:2934-2935). */
export function ownerTone(owner: string): {
  color: string
  background: string
} {
  return owner === "QHUB"
    ? { color: "var(--accent)", background: "var(--accent-soft)" }
    : { color: "var(--warn)", background: "var(--warn-bg)" }
}

/**
 * One line of the "Sample of parsed rows" block (IP:554).
 *
 * The cells arrive in the answer's own `sampleColumns` order, and a null is a
 * column the sheet does not carry at all — which is not the same as carrying
 * a blank, and prints as the portal's unmeasured "—".
 */
export function sampleLine(row: (string | null)[]): string {
  return row
    .map((cell) => (cell === null || cell === "" ? "—" : cell))
    .join(" · ")
}

const STAT_STRIP = "repeat(4, 1fr)"
const MAPPING_GRID = "180px 20px 180px 1fr"
const REJECTED_GRID = "70px minmax(0,1.6fr) minmax(0,1.4fr) 90px"

export function ImportRollDialog({
  run,
  onStarted,
  onForget,
  onClose,
  onNotice,
  onRefused,
}: {
  /** The run the page is watching, or none. */
  run: RollRun | null
  /** A run has been opened — the page takes over watching it. */
  onStarted: (run: RollRun) => void
  /** Let go of the run being watched, without closing the dialog. */
  onForget: () => void
  onClose: () => void
  onNotice: (text: string) => void
  onRefused: (error: unknown, fallback: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)

  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<RollPreview | null>(null)
  const [reading, setReading] = useState(false)
  const [writing, setWriting] = useState(false)

  const phase = rollPhase({ run, preview })

  const choose = () => {
    // Cleared before the picker opens, so choosing the SAME file again is a
    // change the input reports: a corrected sheet usually has the name the
    // rejected one had.
    if (input.current) input.current.value = ""

    input.current?.click()
  }

  const onChoose = async (chosen: File) => {
    setFile(chosen)
    setReading(true)

    try {
      setPreview(await usersApi.previewRoll(chosen))
    } catch (thrown) {
      setFile(null)
      onRefused(thrown, ROLL_PREVIEW_REFUSED)
    } finally {
      setReading(false)
    }
  }

  const commit = async () => {
    if (file === null || writing) return

    setWriting(true)

    try {
      const started = await usersApi.startRollImport(file)

      setPreview(null)
      onStarted(started)
    } catch (thrown) {
      onRefused(thrown, ROLL_IMPORT_REFUSED)
    } finally {
      setWriting(false)
    }
  }

  /** Back to the file, keeping nothing of the last one. */
  const again = () => {
    setFile(null)
    setPreview(null)
    onForget()
  }

  const download = async () => {
    if (run === null) return

    const rows = run.rejectedRows ?? []

    try {
      const blob = await usersApi.rejectedRowsCsv(run.ref)
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")

      link.href = url
      link.download = rejectedRowsFileName(run.ref)
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)

      onNotice(csvNotice(rows))
    } catch (thrown) {
      onRefused(thrown, ROLL_IMPORT_REFUSED)
    }
  }

  const { label, percent } = progressReading(run)
  const rejected = run?.rejectedRows ?? []

  return (
    <Modal onClose={onClose} width={680} label="Import the student roll">
      <input
        ref={input}
        type="file"
        accept={ROLL_ACCEPT}
        aria-label="Choose the roll to import"
        style={{ display: "none" }}
        onChange={(e) => {
          const chosen = e.target.files?.[0]

          if (chosen) void onChoose(chosen)
        }}
      />

      {phase === "pick" && (
        <>
          <div style={{ fontSize: 17, fontWeight: 600 }}>
            Import the student roll
          </div>
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              margin: "4px 0 16px",
              lineHeight: 1.55,
            }}
          >
            An Excel or CSV export from whatever you already run. Rows are
            validated server-side against your programmes, levels and existing
            accounts — a row must reference someone who already registered and
            holds an accepted admission.
          </div>

          <button
            type="button"
            onClick={choose}
            disabled={reading}
            style={{
              display: "block",
              width: "100%",
              boxSizing: "border-box",
              border: "1.5px dashed var(--line-strong)",
              borderRadius: 13,
              padding: 28,
              textAlign: "center",
              cursor: reading ? "default" : "pointer",
              background: "transparent",
              fontFamily: "inherit",
            }}
          >
            <div
              style={{ fontSize: 13, color: "var(--txt2)", fontWeight: 500 }}
            >
              {reading && file !== null
                ? `Reading ${file.name}…`
                : "Choose a file — .xlsx, .xls or .csv"}
            </div>
            <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 4 }}>
              Columns: email · matric no · name · programme · level · status ·
              admission ref — header names don&apos;t need to match; you map
              them next
            </div>
          </button>

          <div
            style={{
              fontSize: 11.5,
              color: "var(--txt4)",
              marginTop: 14,
              lineHeight: 1.6,
            }}
          >
            Uploading the same file twice never duplicates a student — rows
            match on matric number; an existing student is updated, not
            recreated.
          </div>
        </>
      )}

      {phase === "preview" && preview !== null && (
        <>
          <div style={{ fontSize: 17, fontWeight: 600 }}>
            Preview — nothing is written yet
          </div>
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              margin: "4px 0 14px",
            }}
          >
            {previewLine(preview)}
          </div>

          <StatStrip stats={previewStats(preview)} marginBottom={14} />

          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
            Column mapping
          </div>
          {preview.mapping.map((row, i) => (
            <div
              key={`${row.theirs}-${i}`}
              style={{
                display: "grid",
                gridTemplateColumns: MAPPING_GRID,
                columnGap: 10,
                alignItems: "center",
                padding: "7px 0",
                borderBottom: "1px solid var(--line)",
                fontSize: 12.5,
              }}
            >
              <div
                className="portal-mono"
                style={{ fontSize: 11.5, color: "var(--txt3)" }}
              >
                {row.theirs}
              </div>
              <div style={{ color: "var(--txt4)" }}>→</div>
              {/*
                The unmatched column's picker (Ignore · status · admission
                ref) is not offered. The endpoint takes a mapping and stores
                it, but RunRollImport does not honour one yet — it logs a
                warning and uses the automatic mapping — so a picker here
                would be a control that changes nothing, which is the same
                lie as a button the server refuses. The automatic case is
                what bundle 60 drew, and it stands until the parser takes the
                override in the same commit as the picker.
              */}
              <div
                style={{
                  fontWeight: 500,
                  color: row.matched ? "var(--txt)" : "var(--txt4)",
                }}
              >
                {row.ours ?? "—"}
              </div>
              <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
                {row.note}
              </div>
            </div>
          ))}

          <div style={{ fontSize: 12, fontWeight: 600, margin: "14px 0 6px" }}>
            Sample of parsed rows
          </div>
          <div
            className="portal-mono"
            style={{
              background: "var(--panel)",
              borderRadius: 11,
              padding: "10px 14px",
              fontSize: 11,
              lineHeight: 1.9,
              color: "var(--txt2)",
              overflowX: "auto",
              whiteSpace: "nowrap",
            }}
          >
            {preview.sample.map((row, i) => (
              <div key={i}>{sampleLine(row)}</div>
            ))}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginTop: 18,
            }}
          >
            <button
              type="button"
              onClick={again}
              style={{
                fontSize: 13,
                color: "var(--txt2)",
                padding: "10px 6px",
                cursor: "pointer",
                border: "none",
                background: "transparent",
                fontFamily: "inherit",
              }}
            >
              Different file
            </button>
            <button
              type="button"
              onClick={() => void commit()}
              disabled={writing}
              style={{
                marginLeft: "auto",
                background: writing ? "var(--line-strong)" : "var(--accent)",
                color: writing ? "var(--txt4)" : "#fff",
                fontSize: 13,
                fontWeight: 500,
                padding: "11px 20px",
                borderRadius: 11,
                cursor: writing ? "default" : "pointer",
                border: "none",
                fontFamily: "inherit",
              }}
            >
              {commitLabel(preview)}
            </button>
          </div>
        </>
      )}

      {phase === "busy" && run !== null && (
        <>
          <div style={{ fontSize: 17, fontWeight: 600 }}>Importing…</div>
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              margin: "4px 0 16px",
            }}
          >
            Validating each row against programmes, levels and registered
            accounts — this continues if you close this window; the result lands
            in your bell.
          </div>

          <div
            style={{
              height: 8,
              borderRadius: 999,
              background: "var(--panel)",
              overflow: "hidden",
            }}
          >
            {/* No denominator yet, so the bar sweeps rather than claiming a
                nought — the console's own ingesting card does the same. */}
            <div
              style={{
                height: "100%",
                width: percent === null ? "40%" : `${percent}%`,
                background:
                  "linear-gradient(90deg, var(--accent), var(--series2))",
                transition: "width .16s linear",
                ...(percent === null
                  ? { animation: "portal-roll-sweep 1.1s ease-in-out infinite" }
                  : {}),
              }}
            />
            <style>{`
              @keyframes portal-roll-sweep {
                0%   { transform: translateX(-100%); }
                100% { transform: translateX(250%); }
              }
              @media (prefers-reduced-motion: reduce) {
                @keyframes portal-roll-sweep {
                  0%, 100% { transform: translateX(0); }
                }
              }
            `}</style>
          </div>

          <div
            className="portal-mono"
            style={{
              display: "flex",
              gap: 18,
              fontSize: 12,
              color: "var(--txt3)",
              marginTop: 10,
            }}
          >
            <div>{label}</div>
            <div style={{ color: "var(--accent)" }}>
              {run.stats.accepted.toLocaleString()} accepted
            </div>
            <div style={{ color: "var(--neg)" }}>
              {run.stats.rejected.toLocaleString()} rejected
            </div>
          </div>
        </>
      )}

      {phase === "done" && run !== null && (
        <>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              background: "var(--good-bg)",
              borderRadius: 13,
              padding: "14px 16px",
            }}
          >
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 999,
                background: "var(--accent)",
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flex: "0 0 34px",
              }}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#fff"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M20 6L9 17l-5-5" />
              </svg>
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>
                {resultHeadline(run)}
              </div>
              <div
                style={{
                  fontSize: 12,
                  color: "var(--txt3)",
                  marginTop: 2,
                }}
              >
                {resultSub(run)}
              </div>
            </div>
          </div>

          <StatStrip stats={resultStats(run)} margin="14px 0" />

          {rejected.length > 0 && (
            <>
              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                Rejected rows — each names whose move it is
              </div>
              {rejected.map((row) => {
                const tone = ownerTone(row.owner)

                return (
                  <div
                    key={`${row.row}-${row.rowNumber}`}
                    style={{
                      display: "grid",
                      gridTemplateColumns: REJECTED_GRID,
                      columnGap: 12,
                      alignItems: "baseline",
                      padding: "8px 0",
                      borderBottom: "1px solid var(--line)",
                      fontSize: 12,
                    }}
                  >
                    <div
                      className="portal-mono"
                      style={{ fontSize: 11, color: "var(--txt4)" }}
                    >
                      {row.row}
                    </div>
                    <div style={{ color: "var(--txt2)", lineHeight: 1.5 }}>
                      {row.reason}
                    </div>
                    <div style={{ color: "var(--txt4)", lineHeight: 1.5 }}>
                      {row.fix}
                    </div>
                    <div>
                      <span
                        className="portal-mono"
                        style={{
                          fontSize: 9,
                          letterSpacing: ".07em",
                          padding: "3px 8px",
                          borderRadius: 999,
                          color: tone.color,
                          background: tone.background,
                        }}
                      >
                        {row.owner}
                      </span>
                    </div>
                  </div>
                )
              })}
            </>
          )}

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginTop: 16,
            }}
          >
            {rejected.length > 0 && (
              <button
                type="button"
                onClick={() => void download()}
                style={ghost}
              >
                Download rejected rows (.csv)
              </button>
            )}
            <button type="button" onClick={again} style={ghost}>
              Re-upload the fixed rows
            </button>
            <button
              type="button"
              onClick={() => {
                onForget()
                onClose()
              }}
              style={{
                marginLeft: "auto",
                background: "var(--accent)",
                color: "#fff",
                fontSize: 13,
                fontWeight: 500,
                padding: "10px 18px",
                borderRadius: 10,
                cursor: "pointer",
                border: "none",
                fontFamily: "inherit",
              }}
            >
              Done
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}

const ghost = {
  border: "1px solid var(--line-strong)",
  color: "var(--txt2)",
  fontSize: 12.5,
  fontWeight: 500,
  padding: "9px 15px",
  borderRadius: 10,
  cursor: "pointer",
  background: "transparent",
  fontFamily: "inherit",
} as const

/** The four-tile strip both the preview and the result draw. */
function StatStrip({
  stats,
  margin,
  marginBottom,
}: {
  stats: RollStat[]
  margin?: string
  marginBottom?: number
}) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: STAT_STRIP,
        gap: 10,
        margin,
        marginBottom,
      }}
    >
      {stats.map((stat) => (
        <div
          key={stat.label}
          style={{
            background: "var(--panel)",
            borderRadius: 12,
            padding: "12px 14px",
          }}
        >
          <div style={{ fontSize: 11, color: "var(--txt4)" }}>{stat.label}</div>
          <div
            className="portal-mono"
            style={{
              fontSize: 19,
              fontWeight: 600,
              marginTop: 3,
              color: stat.color,
            }}
          >
            {stat.value}
          </div>
        </div>
      ))}
    </div>
  )
}

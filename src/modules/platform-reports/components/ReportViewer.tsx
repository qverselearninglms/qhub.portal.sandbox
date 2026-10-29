"use client"

import {
  NO_CONNECTION,
  READ_FAILED,
} from "@/modules/platform-fee-collection/drawn"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { errorMessage, noConnection } from "@/lib/api-error"
import { dayYearWat } from "@/lib/datetime"
import {
  useReportRun,
  useRerunReport,
} from "@/modules/platform-reports/hooks/use-platform-reports"
import { formatPeriod } from "@/modules/platform-reports/period"
import { platformReportsService } from "@/modules/platform-reports/services/platform-reports.service"
import type {
  ReportRun,
  ReportRunDetail,
} from "@/modules/platform-reports/types"

/**
 * How long the drawer takes to leave, in milliseconds — the .26s the draft
 * gives its transform (MI:4359), and the same 260ms the draft waits before
 * taking the panel out of the tree (MI:6143).
 */
export const VIEWER_EXIT_MS = 260

/**
 * A generated report, rendered, lifted from the draft.
 *
 * What appears here is what downloads — the same artefact, not a summary of
 * it. A preview that showed something else would make the download a surprise,
 * and the whole point of a preview is that it is not.
 *
 * Opening it is written to the audit log, which the footer says out loud
 * rather than leaving somebody to discover.
 *
 * A read that fails says so. The drawer used to show only `data` and
 * `isPending`, so a 403, a 500 or a dropped connection sat on "Building the
 * report…" through react-query's three silent retries and then for ever —
 * under a footer promising that what was on screen is what downloads, with
 * nothing on screen at all.
 */
export function ReportViewer({
  runId,
  onClose,
}: {
  runId: number
  onClose: () => void
}) {
  const { data, isPending, error } = useReportRun(runId)
  const failure = viewerFailure(error)
  const rerun = useRerunReport()

  const [shown, setShown] = useState(false)
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Mounted off the right edge, then slid in on the next frame: setting the
  // final transform in the same paint as the mount would show no movement.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(true))

    return () => cancelAnimationFrame(frame)
  }, [])

  useEffect(
    () => () => {
      if (leaving.current !== null) clearTimeout(leaving.current)
    },
    []
  )

  // Guarded: a second click during the exit would queue a second unmount.
  const close = () => {
    if (leaving.current !== null) return

    leaving.current = scheduleClose(() => setShown(false), onClose)
  }

  /*
   * NO ESCAPE, AND NO BACKDROP CLICK — Bundle 75: "the institution drawer,
   * ticket drawer and report viewer no longer close on a scrim click."
   *
   * Q114 ("every dismissible overlay takes Escape") used to put `useEscape`
   * here, and it is not being overruled so much as no longer reaching this
   * file: its sweep requires the key of an overlay whose full-bleed scrim has
   * an onClick, and this one's does not any more. The viewer leaves the
   * sweep's WIRED list on the same ground.
   *
   * `close()` stays the only way out and the ✕ is its only caller, so the exit
   * still slides over the drawn .26s and the guard above still swallows a
   * second press mid-exit.
   */

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 290 }}>
      {/* The dim is decoration now, not a control. */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(8,12,18,.45)",
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Report"
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          bottom: 0,
          width: "min(880px, 92vw)",
          background: "var(--surface-solid)",
          borderLeft: "1px solid var(--line-strong)",
          boxShadow: "-30px 0 80px rgba(8,12,18,.35)",
          transform: shown ? "translateX(0)" : "translateX(105%)",
          transition: "transform .26s cubic-bezier(.32,.72,.28,1)",
          padding: 26,
          overflowY: "auto",
          color: "var(--txt)",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: 18,
                fontWeight: 600,
                letterSpacing: "-0.015em",
              }}
            >
              {data?.title ?? data?.template ?? "Report"}
            </div>
            <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 4 }}>
              {viewerMeta(data)}
            </div>
          </div>

          <div
            style={{
              marginLeft: "auto",
              display: "flex",
              gap: 8,
              flex: "0 0 auto",
            }}
          >
            {/* Withheld until the run is loaded: the file is named from the
                run's own reference and format, and a download offered before
                those are known would be a promise about a file we cannot
                name. Withheld on a failure for the same reason — the run we
                could not read is the run we cannot name a file for. */}
            {data !== undefined && failure === null && (
              <button
                type="button"
                onClick={() => void downloadRun(data)}
                style={link}
              >
                Download
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                rerun.mutate(runId, {
                  // The draft leaves on a re-run: the answer is the new run in
                  // the list behind, not this one, which has not changed.
                  onSuccess: () => close(),
                })
              }
              disabled={rerun.isPending}
              style={ghost}
            >
              {rerun.isPending ? "Re-running…" : "Re-run now"}
            </button>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              style={dismiss}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Read before the building state: a read that failed is not a report
            still being built. There is no second failure panel — the sentence
            takes the drawer's own accent-barred note treatment, the one the
            backend's "contents were not kept" sentence already arrives in. */}
        {failure !== null && (
          <div style={{ ...note, marginTop: 20 }}>{failure}</div>
        )}

        {failure === null && isPending && (
          <div style={{ fontSize: 13, color: "var(--txt4)", marginTop: 20 }}>
            Building the report…
          </div>
        )}

        {failure === null && data !== undefined && (
          <>
            {(data.sections ?? []).length > 0 && (
              <div
                style={{
                  display: "flex",
                  gap: 6,
                  flexWrap: "wrap",
                  marginTop: 14,
                }}
              >
                {(data.sections ?? []).map((s) => (
                  <span
                    key={s}
                    style={{
                      fontSize: 11,
                      fontWeight: 500,
                      color: "var(--txt3)",
                      background: "var(--panel)",
                      padding: "5px 11px",
                      borderRadius: 999,
                    }}
                  >
                    {s}
                  </span>
                ))}
              </div>
            )}

            {data.kpis.length > 0 && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(4, 1fr)",
                  gap: 10,
                  marginTop: 18,
                }}
              >
                {data.kpis.map((k) => (
                  <div
                    key={k.label}
                    style={{
                      border: "1px solid var(--line2)",
                      borderRadius: 14,
                      background: "var(--panel)",
                      padding: "14px 16px",
                    }}
                  >
                    <div style={{ fontSize: 11.5, color: "var(--txt3)" }}>
                      {k.label}
                    </div>
                    <div
                      style={{
                        fontSize: 20,
                        fontWeight: 600,
                        letterSpacing: "-0.02em",
                        marginTop: 5,
                      }}
                    >
                      {k.value}
                    </div>
                    {k.sub !== undefined && k.sub !== null && (
                      <div
                        style={{
                          fontSize: 11,
                          color: "var(--txt4)",
                          marginTop: 2,
                        }}
                      >
                        {k.sub}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {data.tables.map((table, i) => (
              <div
                key={i}
                style={{
                  border: "1px solid var(--line2)",
                  borderRadius: 14,
                  overflow: "hidden",
                  marginTop: 16,
                }}
              >
                {table.title !== undefined && table.title !== null && (
                  <div
                    style={{
                      fontSize: 12.5,
                      fontWeight: 600,
                      padding: "12px 18px 0",
                    }}
                  >
                    {table.title}
                  </div>
                )}

                <div style={{ overflowX: "auto" }}>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: `repeat(${table.columns.length}, minmax(120px, 1fr))`,
                      columnGap: 14,
                      padding: "12px 18px 8px",
                      fontSize: 10,
                      letterSpacing: ".09em",
                      color: "var(--txt4)",
                    }}
                  >
                    {table.columns.map((c) => (
                      <div key={c}>{c}</div>
                    ))}
                  </div>

                  {table.rows.map((row, r) => (
                    <div
                      key={r}
                      style={{
                        display: "grid",
                        gridTemplateColumns: `repeat(${table.columns.length}, minmax(120px, 1fr))`,
                        columnGap: 14,
                        padding: "10px 18px",
                        fontSize: 12.5,
                        borderTop: "1px solid var(--line2)",
                      }}
                    >
                      {row.map((cell, c) => (
                        <div
                          key={c}
                          style={{
                            color: "var(--txt2)",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {cell}
                        </div>
                      ))}
                    </div>
                  ))}

                  {table.rows.length === 0 && (
                    <div
                      style={{
                        padding: "18px",
                        fontSize: 12.5,
                        color: "var(--txt4)",
                        borderTop: "1px solid var(--line2)",
                      }}
                    >
                      Nothing in this period.
                    </div>
                  )}
                </div>
              </div>
            ))}

            {data.notes.length > 0 && (
              <div
                style={{
                  marginTop: 16,
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                {data.notes.map((n, i) => (
                  <div key={i} style={note}>
                    {n}
                  </div>
                ))}
              </div>
            )}

            <div style={{ marginTop: 22 }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>
                Delivery &amp; retention
              </div>

              {data.deliveries.length === 0 ? (
                <div
                  style={{
                    fontSize: 12.5,
                    color: "var(--txt4)",
                    padding: "9px 0",
                  }}
                >
                  Not sent to anybody — generated and read here only.
                </div>
              ) : (
                data.deliveries.map((d, i) => (
                  <div
                    key={i}
                    style={{
                      display: "flex",
                      gap: 14,
                      padding: "9px 0",
                      borderBottom: "1px solid var(--line2)",
                      fontSize: 12.5,
                    }}
                  >
                    <div style={{ flex: "0 0 90px", color: "var(--txt4)" }}>
                      {when(d.occurredAt)}
                    </div>
                    <div style={{ color: "var(--txt2)" }}>
                      {d.channel}
                      {d.recipient !== null ? ` · ${d.recipient}` : ""}
                    </div>
                  </div>
                ))
              )}

              {data.expiresOn !== null && (
                <div
                  style={{
                    fontSize: 11.5,
                    color: "var(--txt4)",
                    marginTop: 10,
                  }}
                >
                  Kept until {when(data.expiresOn)}.
                </div>
              )}
            </div>

            {/* Said out loud rather than left to be discovered — and only as
                far as it is true of what is on screen. */}
            <div
              style={{
                fontSize: 11.5,
                color: "var(--txt4)",
                marginTop: 16,
                lineHeight: 1.6,
              }}
            >
              {viewerFooter(rendersArtefact(data))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/**
 * What the drawer says when the read gave no words of its own.
 *
 * Reached only then: a refusal from this endpoint carries a sentence written
 * for whoever is reading it, and `errorMessage` prefers that sentence.
 */
export const VIEWER_FAILED = "That report could not be opened."

/**
 * The failure to show in place of the report, or null while nothing is wrong.
 *
 * `errorMessage` rather than the module's `envelopeMessage`: the reads this
 * drawer makes include ones that never reach the server at all, and
 * api-error.ts rules globally that those speak for themselves ("Only an error
 * that never reached it — no status — speaks for itself"). W2-TEAM-7 made the
 * same call on the console's People rows for the same reason, so a dead
 * network reads alike on both surfaces. Refusals that did reach the server are
 * unaffected: both helpers answer those with the envelope's own message.
 */
export function viewerFailure(error: unknown): string | null {
  if (error === null || error === undefined) return null

  return errorMessage(error, VIEWER_FAILED)
}

/** The drawn footer (MI:4410), written for a drawer showing the report. */
export const VIEWER_FOOTER =
  "This preview renders the HTML artefact itself — what you download is exactly this (XLSX/CSV runs carry the same tables as data). Opening it was logged."

/**
 * All of the footer that survives when the report is not on screen.
 *
 * Opening the run is still recorded — PlatformReportController::show()
 * records the PREVIEW delivery whatever it found — so that half stays true.
 */
export const VIEWER_FOOTER_UNRENDERED = "Opening it was logged."

/**
 * The footer, as far as it is true.
 *
 * The drawn sentence is unconditional and is false of a finished run whose
 * contents were not kept: the drawer shows the backend's sentence explaining
 * that, and underneath it claimed that what was on screen is exactly what
 * downloads. The claim is dropped rather than reworded — there is no drawn
 * variant of it, and the half that is still true is drawn copy already.
 */
export function viewerFooter(rendered: boolean): string {
  return rendered ? VIEWER_FOOTER : VIEWER_FOOTER_UNRENDERED
}

/**
 * Is the report itself on screen?
 *
 * `contentsStored` is the backend's own answer: true when the preview is the
 * run's stored contents, false when a finished run kept none, null when the
 * run never finished and so has none either way. Only true is the artefact.
 */
export function rendersArtefact(
  run:
    | (Pick<ReportRunDetail, "kpis" | "tables"> & {
        contentsStored?: boolean | null
      })
    | undefined
): boolean {
  if (run === undefined) return false

  // An answer with no such field is read off what did arrive, so a server that
  // does not send it never silently strips the drawn sentence from a drawer
  // that is in fact rendering a report.
  if (run.contentsStored === undefined) {
    return run.kpis.length > 0 || run.tables.length > 0
  }

  return run.contentsStored === true
}

/**
 * Slide out, then unmount.
 *
 * The exit is a transition on the panel's own transform, so the parent has to
 * keep it mounted until the transition has run: unmounting on the click would
 * make the drawer vanish rather than leave.
 */
export function scheduleClose(
  hide: () => void,
  onClose: () => void
): ReturnType<typeof setTimeout> {
  hide()

  return setTimeout(onClose, VIEWER_EXIT_MS)
}

/**
 * The artefact, fetched with the bearer token and handed to the browser.
 *
 * The same call the list's Download makes rather than a second one, so both
 * are audited the same way and both name the file the same way.
 */
export async function downloadRun(
  run: Pick<ReportRun, "id" | "reference" | "format">
): Promise<void> {
  try {
    await platformReportsService.download(run)
  } catch (error) {
    /* B144 §A1's READ arm. The error is bound now because the composer needs
     * it: a download that never left the laptop earns §A1's connection
     * sentence, not a report about our side. */
    toast.error(noConnection(error) ? NO_CONNECTION : READ_FAILED)
  }
}

/**
 * The line under the title: what was run, over what, for when, for whom, in
 * what format (MI:6143).
 *
 * Scope and requester fall back the way the list's own columns fall back — a
 * run with no scope is the whole estate, and an unattributed one prints the
 * unmeasured dash — so the drawer and the row behind it never disagree.
 */
export function viewerMeta(
  run:
    | Pick<
        ReportRun,
        | "template"
        | "scope"
        | "periodStart"
        | "periodEnd"
        | "requestedBy"
        | "format"
      >
    | undefined
): string {
  if (run === undefined) return ""

  return [
    run.template,
    run.scope ?? "All institutions",
    formatPeriod(run.periodStart, run.periodEnd),
    `requested by ${run.requestedBy ?? "—"}`,
    run.format,
  ].join(" · ")
}

const ghost: React.CSSProperties = {
  border: "1px solid var(--line-strong)",
  background: "transparent",
  color: "var(--txt2)",
  fontSize: 12,
  fontWeight: 500,
  padding: "7px 13px",
  borderRadius: 9,
  cursor: "pointer",
  fontFamily: "inherit",
  whiteSpace: "nowrap",
}

const dismiss: React.CSSProperties = {
  border: "1px solid var(--line-strong)",
  background: "transparent",
  color: "var(--txt3)",
  fontSize: 13,
  padding: "7px 11px",
  borderRadius: 9,
  cursor: "pointer",
  fontFamily: "inherit",
}

/**
 * The accent-barred note, drawn once.
 *
 * The analyst notes and a failure both wear it: a failure is a sentence about
 * the report in the slot the report's own sentences use, not a second panel.
 */
const note: React.CSSProperties = {
  fontSize: 12.5,
  color: "var(--txt2)",
  lineHeight: 1.6,
  borderLeft: "2px solid var(--accent-brd)",
  paddingLeft: 12,
}

const link: React.CSSProperties = {
  alignSelf: "center",
  background: "none",
  border: "none",
  color: "var(--accent)",
  fontSize: 12.5,
  padding: 0,
  cursor: "pointer",
  fontFamily: "inherit",
  whiteSpace: "nowrap",
}

function when(iso: string | null): string {
  if (iso === null) return "—"

  return dayYearWat(iso)
}

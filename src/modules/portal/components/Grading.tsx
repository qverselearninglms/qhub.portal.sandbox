"use client"

import { useRef, useState } from "react"

import {
  columnHead,
  courseChips,
  departedLabel,
  statusLabel,
} from "@/modules/portal/data/gradebook"
import { useDelayed } from "@/modules/portal/useDelayed"
import {
  GRADE_SCALE,
  initialsOf,
  type GradebookRow,
  type GradeStatus,
  type GradeTone,
} from "@/modules/portal/seed"
import type { WireCourseAggregate, WireTerm } from "@/services/gradebookApi"

/**
 * Grading, lifted from the bundle 37 canvas.
 *
 * A roster: one row per enrolment, so a lecturer opening a fresh course sees
 * their whole class rather than an empty table. NOT ENTERED is what an absent
 * grade looks like, and the first mark typed into a cell is what creates the
 * draft behind it — no ceremony, and no row created from a stray click.
 *
 * Marks are continuous assessment plus exam, bounded by the programme's
 * scheme: the weights are caps rather than multipliers, so the cells clamp to
 * them and the total is their plain sum. The release is the registry's, once a
 * semester; the lecturer enters and submits, the head of department approves.
 *
 * Edits persist. A cell writes through onMark when it is left, and the submit
 * sends a whole course's drafts; the server owns the status that comes back.
 * Only a changed mark is written — focusing a cell and leaving it writes
 * nothing, so tabbing across the roster creates no empty drafts and clears no
 * head of department's reason. A write that fails leaves the cell as it was
 * and is sent again the next time the same cell is left.
 */

const GRID = "minmax(0,1.6fr) 90px 110px 110px 80px 70px 130px"

/** Tones by the band's position in its own scale, never by its letter. */
const GRADE_TONE: Record<GradeTone, { color: string; background: string }> = {
  top: { color: "var(--accent)", background: "var(--accent-soft)" },
  fail: { color: "var(--neg)", background: "var(--neg-bg)" },
  plain: { color: "var(--txt2)", background: "var(--panel)" },
  none: { color: "var(--txt4)", background: "var(--panel)" },
}

const STATUS_TONE: Record<GradeStatus, { color: string; background: string }> =
  {
    PUBLISHED: { color: "var(--accent)", background: "var(--accent-soft)" },
    APPROVED: { color: "var(--accent)", background: "var(--good-bg)" },
    RETURNED: { color: "var(--neg)", background: "var(--neg-bg)" },
    SUBMITTED: { color: "var(--warn)", background: "var(--warn-bg)" },
    DRAFT: { color: "var(--txt3)", background: "var(--panel)" },
    NOT_ENTERED: { color: "var(--txt4)", background: "var(--panel)" },
  }

const INPUT: React.CSSProperties = {
  width: 64,
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 8,
  padding: "6px 9px",
  fontSize: 12,
  color: "var(--txt)",
  outline: "none",
}

type Edit = { ca?: number | null; exam?: number | null }

type Field = "ca" | "exam"

/**
 * A mark, clamped to the cap — a mark above its bound cannot be saved.
 *
 * Digits and one decimal point: marks are held to two decimals, so a filter
 * that dropped the point turned a cell holding 12.5 into 125 the moment
 * anyone typed in it, and 125 clamps to the cap. Everything else is dropped,
 * and so are a second point and any figure past the second decimal.
 */
export function clamp(raw: string, cap: number | null): number | null {
  const [whole = "", ...rest] = raw.replace(/[^0-9.]/g, "").split(".")
  const digits = whole.slice(0, 3)
  const decimals = rest.join("").slice(0, 2)

  if (digits === "" && decimals === "") return null

  const n = Number(rest.length === 0 ? digits : `${digits}.${decimals}`)

  return cap === null ? n : Math.min(cap, n)
}

const capOf = (r: GradebookRow, k: Field) => (k === "ca" ? r.caCap : r.examCap)

/** The mark the server last returned for a cell — what an edit is read against. */
const savedOf = (r: GradebookRow, k: Field) =>
  k === "ca" ? r.caScore : r.examScore

/**
 * Whether a cell's value is a write at all (Q47: no row created if nothing is
 * typed).
 *
 * A blur fires on every tab through the roster, so a cell left at the mark it
 * already holds is not an edit. Writing it anyway put an empty DRAFT behind
 * every NOT ENTERED cell tabbed across — marks with nothing in them that could
 * travel on to PUBLISHED — and on a RETURNED row cleared the head of
 * department's reason without a mark having changed (Q58). An empty cell with
 * no grade behind it has nothing to create either.
 *
 * `base` is the mark the server holds for the cell, or is about to hold;
 * `created` is whether a grade stands behind it, or is about to.
 */
function writes(
  base: number | null,
  created: boolean,
  next: number | null
): boolean {
  return next !== base && !(!created && next === null)
}

/**
 * What each cell last sent, keyed by enrolment and field, until a refetch
 * shows that value landed.
 */
export type SentMarks = Map<string, number | null>

/**
 * Commits one cell on blur, sending only a value the server does not already
 * hold.
 *
 * The rows lag a write by two round trips — the write, then the refetch it
 * triggers — so a cell read only against them would take a mark put back
 * inside that window for no change: the server would keep the mark in between
 * while the cell showed the one put back, and a cleared cell on a new grade
 * would leave the grade it had just created. So a cell is read against what
 * it last sent until the rows catch up with it.
 *
 * A write that fails is dropped from the ledger again, so the cell falls back
 * to the mark the server holds and leaving it on the same value sends it
 * again. Nothing is drawn for the failure: the cell keeps what was typed, and
 * the saved mark is unchanged underneath it.
 */
export function commitMark(
  sent: SentMarks,
  r: GradebookRow,
  k: Field,
  raw: string,
  onMark: (
    row: GradebookRow,
    field: Field,
    value: number | null
  ) => void | Promise<unknown>
): void {
  const key = `${r.enrollmentId}:${k}`
  const saved = savedOf(r, k)

  // The rows have caught up: the saved mark is the one sent.
  if (sent.has(key) && sent.get(key) === saved) sent.delete(key)

  const pending = sent.has(key)
  const base = pending ? (sent.get(key) ?? null) : saved
  // A cell left exactly as it reads is not an edit at all, whatever it holds,
  // so it is taken as it stands rather than put through the filter — the
  // filter is for what somebody typed.
  const next = raw === String(base ?? "") ? base : clamp(raw, capOf(r, k))

  if (!writes(base, r.gradeId !== null || pending, next)) return

  sent.set(key, next)

  // Only this cell's own entry is dropped, and only while it is still the one
  // that failed: a later mark on the same cell is the newer truth.
  void Promise.resolve(onMark(r, k, next)).catch(() => {
    if (sent.get(key) === next) sent.delete(key)
  })
}

/**
 * A row becomes DRAFT the moment a mark is typed.
 *
 * Optimistic only until the write lands — the server owns the status, and a
 * refetch replaces this. "Typed" is read against the saved mark: a value
 * brought back to it cannot have made the row a DRAFT, so a RETURNED row keeps
 * its reason. While a write is still on its way this can be a round trip
 * behind the server, and the refetch that follows the write corrects it.
 */
export function shownStatus(r: GradebookRow, e: Edit | undefined): GradeStatus {
  const touched = (["ca", "exam"] as const).some((k) => {
    const edited = k === "ca" ? e?.ca : e?.exam

    return (
      edited !== undefined && writes(savedOf(r, k), r.gradeId !== null, edited)
    )
  })

  return touched && (r.status === "NOT_ENTERED" || r.status === "RETURNED")
    ? "DRAFT"
    : r.status
}

export function Grading({
  rows,
  courses,
  caps,
  terms,
  termLabel,
  termReadOnly,
  search,
  onSearch,
  course,
  onCourse,
  onTerm,
  onMark,
  onSubmitCourse,
  saving = false,
  loading = false,
}: {
  rows: GradebookRow[]
  /** Per course, over the whole term — never the page and never the search. */
  courses: WireCourseAggregate[]
  caps: { k: string; v: string }[]
  terms: WireTerm[]
  termLabel: string
  termReadOnly: boolean
  search: string
  onSearch: (q: string) => void
  course: string
  onCourse: (c: string) => void
  onTerm: (id: number) => void
  /**
   * Persists one cell. The row's status comes back from the server.
   *
   * Returning the write's promise is what lets a failed mark be sent again:
   * a rejection drops the cell from the ledger — see commitMark.
   */
  onMark: (
    row: GradebookRow,
    field: "ca" | "exam",
    value: number | null
  ) => void | Promise<unknown>
  /** Sends a whole course's drafts, and reports what it skipped. */
  onSubmitCourse: (courseId: number) => void
  saving?: boolean
  loading?: boolean
}) {
  const slowLoad = useDelayed(loading)

  const [termOpen, setTermOpen] = useState(false)
  const [edits, setEdits] = useState<Record<number, Edit>>({})
  // Read and written by the blur only — see commitMark.
  const sent = useRef<SentMarks>(new Map())
  const [confirm, setConfirm] = useState<{
    course: string
    n: number
    hidden: number
    skipped: number
  } | null>(null)

  const valueOf = (r: GradebookRow, k: Field) => {
    const e = edits[r.enrollmentId]
    const edited = k === "ca" ? e?.ca : e?.exam

    if (edited !== undefined) return edited

    return k === "ca" ? r.caScore : r.examScore
  }

  /**
   * See shownStatus. Submitting is not guessed at here at all: the server says
   * how many it took and how many it skipped.
   */
  const statusOf = (r: GradebookRow): GradeStatus =>
    shownStatus(r, edits[r.enrollmentId])

  const totalOf = (r: GradebookRow) => {
    const ca = valueOf(r, "ca")
    const exam = valueOf(r, "exam")

    return ca === null || exam === null ? null : ca + exam
  }

  const capBreached = rows.some((r) => {
    const ca = valueOf(r, "ca")
    const exam = valueOf(r, "exam")

    return (
      (ca !== null && r.caCap !== null && ca > r.caCap) ||
      (exam !== null && r.examCap !== null && exam > r.examCap)
    )
  })

  // Q49: the submit is per course and IGNORES the search, so its numbers come
  // from the server's course aggregate rather than from the rows on screen.
  // Counting what is displayed would offer to submit four while flipping
  // forty — the whole reason the confirm has to name the true scope.
  const forSubmit = course === "All" ? null : course
  const aggregate = courses.find((c) => c.courseCode === forSubmit)
  const submitCount = aggregate?.draftCount ?? 0
  const skipped = aggregate?.departedDraftCount ?? 0
  const visibleDrafts = rows.filter(
    (r) => statusOf(r) === "DRAFT" && r.enrollmentStatus === "ENROLLED"
  )
  const hidden = Math.max(0, submitCount - visibleDrafts.length)

  const chip = (c: string) => {
    const on = course === c

    return (
      <button
        key={c}
        type="button"
        onClick={() => onCourse(c)}
        style={{
          fontSize: 12,
          fontWeight: on ? 600 : 400,
          color: on ? "var(--txt)" : "var(--txt3)",
          background: on ? "var(--card)" : "transparent",
          boxShadow: on ? "var(--shadow-sm)" : "none",
          padding: "6px 12px",
          borderRadius: 8,
          cursor: "pointer",
          border: "none",
          fontFamily: "inherit",
        }}
      >
        {c}
      </button>
    )
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            background: "var(--panel)",
            borderRadius: 10,
            padding: 3,
          }}
        >
          {["All", ...courseChips(courses)].map(chip)}
        </div>

        {/* Q51: the active term plus the ended ones. A term that has not
            started is not listed — a gradebook for a term that has not
            happened is fiction. */}
        <div style={{ position: "relative" }}>
          <button
            type="button"
            onClick={() => setTermOpen((v) => !v)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: "var(--card)",
              boxShadow: "var(--shadow-sm)",
              borderRadius: 10,
              padding: "8px 13px",
              fontSize: 12.5,
              color: "var(--txt2)",
              cursor: "pointer",
              border: "none",
              fontFamily: "inherit",
            }}
          >
            <span className="portal-mono" style={{ fontSize: 11.5 }}>
              {termLabel}
            </span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
              <path
                d="M6 9l6 6 6-6"
                stroke="var(--txt4)"
                strokeWidth={2}
                strokeLinecap="round"
              />
            </svg>
          </button>

          {termOpen && (
            <div
              style={{
                position: "absolute",
                top: "calc(100% + 6px)",
                left: 0,
                zIndex: 55,
                width: 250,
                background: "var(--surface-solid)",
                border: "1px solid var(--line-strong)",
                borderRadius: 13,
                boxShadow: "var(--shadow-pop)",
                padding: 6,
              }}
            >
              {terms.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTermOpen(false)
                    onTerm(t.id)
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
                    background: "transparent",
                    border: "none",
                    fontFamily: "inherit",
                    textAlign: "left",
                  }}
                >
                  {t.sessionName === null
                    ? t.name
                    : `${t.sessionName} · ${t.name}`}
                  {t.readOnly && (
                    <span
                      className="portal-mono"
                      style={{
                        marginLeft: "auto",
                        fontSize: 9,
                        letterSpacing: ".07em",
                        color: "var(--txt4)",
                        background: "var(--panel)",
                        padding: "2px 7px",
                        borderRadius: 999,
                      }}
                    >
                      READ-ONLY
                    </span>
                  )}
                </button>
              ))}
              <div
                style={{
                  fontSize: 10.5,
                  color: "var(--txt4)",
                  padding: "7px 11px 6px",
                  borderTop: "1px solid var(--line)",
                  marginTop: 4,
                }}
              >
                Past terms are read-only · terms that have not started are not
                listed
              </div>
            </div>
          )}
        </div>

        <input
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search name or matric no…"
          style={{
            width: 220,
            background: "var(--panel)",
            border: "1px solid var(--line-strong)",
            borderRadius: 10,
            padding: "8px 12px",
            fontSize: 12.5,
            color: "var(--txt)",
            fontFamily: "inherit",
            outline: "none",
          }}
        />

        <div
          className="portal-mono"
          style={{
            marginLeft: "auto",
            fontSize: 10.5,
            color: "var(--txt4)",
          }}
        >
          {GRADE_SCALE}
        </div>
      </div>

      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          boxShadow: "var(--shadow-card)",
          padding: "20px 22px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            marginBottom: 2,
          }}
        >
          <div>
            <div style={{ fontSize: 15, fontWeight: 600 }}>
              Gradebook — {termLabel}
            </div>
            <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
              Continuous assessment plus exam, bounded by the programme&apos;s
              grading scheme — the letter derives from the total
            </div>
          </div>

          {!termReadOnly && forSubmit !== null && submitCount > 0 && (
            <button
              type="button"
              onClick={() =>
                setConfirm({
                  course: forSubmit,
                  n: submitCount,
                  hidden,
                  skipped,
                })
              }
              style={{
                marginLeft: "auto",
                background: "var(--accent)",
                color: "#fff",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "9px 16px",
                borderRadius: 10,
                cursor: "pointer",
                whiteSpace: "nowrap",
                border: "none",
                fontFamily: "inherit",
              }}
            >
              Submit {forSubmit} for approval
            </button>
          )}
        </div>

        <div
          style={{
            fontSize: 12,
            color: "var(--txt3)",
            margin: "8px 0 12px",
            display: "flex",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          {caps.map((w) => (
            <div key={w.k}>
              {w.k}{" "}
              <span style={{ fontWeight: 600, color: "var(--txt)" }}>
                {w.v}
              </span>
            </div>
          ))}
          <div style={{ color: "var(--txt4)" }}>
            A row becomes DRAFT the moment a mark is typed — cells are editable
            while DRAFT or RETURNED
          </div>
        </div>

        {/* Q48/Q53: a programme with no grading scheme has no cap to bound a
            mark by, so those rows take none — and the absence is stated in
            words rather than left as a silent blank. Above the table while it
            applies to every row shown; it moves onto the course separator once
            separators land. */}
        {!loading && rows.length > 0 && rows.every((r) => r.caCap === null) && (
          <div
            style={{
              fontSize: 12,
              color: "var(--txt4)",
              margin: "8px 0 4px",
            }}
          >
            No grading scheme is attached to these students&apos; programmes ·
            marks cannot be entered until the registry sets one
          </div>
        )}

        {/* Bundle 33's rule: blank while the request is in flight, and a
            single centred "Loading…" once it passes the threshold. */}
        {slowLoad && (
          <div
            style={{
              padding: "26px 4px",
              fontSize: 13,
              color: "var(--txt4)",
              textAlign: "center",
            }}
          >
            Loading…
          </div>
        )}

        {!loading && rows.length === 0 && (
          <div
            style={{
              padding: "30px 4px",
              fontSize: 13,
              color: "var(--txt4)",
              textAlign: "center",
            }}
          >
            {course === "All"
              ? "You hold no course offerings this term."
              : "No rows for this course yet."}
          </div>
        )}

        {rows.length > 0 && (
          <>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: GRID,
                columnGap: 12,
                padding: "8px 4px",
                borderBottom: "1px solid var(--line-strong)",
                fontSize: 10.5,
                letterSpacing: ".09em",
                color: "var(--txt4)",
                fontWeight: 600,
              }}
            >
              <div>STUDENT</div>
              <div>COURSE</div>
              <div>{columnHead("CA", rows[0]?.caCap ?? undefined)}</div>
              <div>{columnHead("EXAM", rows[0]?.examCap ?? undefined)}</div>
              <div>TOTAL</div>
              <div>GRADE</div>
              <div>STATUS</div>
            </div>

            {rows.map((r) => {
              const status = statusOf(r)
              const sum = totalOf(r)
              const left = departedLabel(r.enrollmentStatus)
              const editing = r.editable && !termReadOnly

              return (
                <div
                  key={r.enrollmentId}
                  style={{
                    display: "grid",
                    gridTemplateColumns: GRID,
                    columnGap: 12,
                    alignItems: "center",
                    padding: "9px 4px",
                    fontSize: 13,
                    borderBottom: "1px solid var(--line)",
                    // A departed student stays on the roster, muted.
                    opacity: left === null ? 1 : 0.55,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 9,
                      minWidth: 0,
                    }}
                  >
                    <div
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 999,
                        background: "var(--accent-soft)",
                        color: "var(--accent)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 10,
                        fontWeight: 600,
                        flex: "0 0 26px",
                      }}
                    >
                      {initialsOf(r.name)}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 7,
                        }}
                      >
                        <div
                          style={{
                            fontWeight: 500,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {r.name}
                        </div>
                        {left !== null && (
                          <span
                            className="portal-mono"
                            style={{
                              fontSize: 8.5,
                              letterSpacing: ".07em",
                              padding: "2px 7px",
                              borderRadius: 999,
                              color: "var(--txt4)",
                              background: "var(--panel)",
                            }}
                          >
                            {left}
                          </span>
                        )}
                      </div>
                      <div
                        className="portal-mono"
                        style={{ fontSize: 10, color: "var(--txt4)" }}
                      >
                        {r.matric}
                      </div>
                      {/* The reason travels with the row: a returned mark that
                          does not say why is a dead end. */}
                      {status === "RETURNED" && r.remarks !== null && (
                        <div
                          style={{
                            fontSize: 11,
                            color: "var(--txt4)",
                            marginTop: 2,
                          }}
                        >
                          Returned: {r.remarks}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="portal-mono" style={{ fontSize: 11.5 }}>
                    {r.course}
                  </div>

                  {(["ca", "exam"] as const).map((k) => {
                    const v = valueOf(r, k)

                    return (
                      <div key={k}>
                        {editing ? (
                          <input
                            className="portal-mono"
                            value={v === null ? "" : String(v)}
                            placeholder="—"
                            onChange={(e) =>
                              setEdits((all) => ({
                                ...all,
                                [r.enrollmentId]: {
                                  ...all[r.enrollmentId],
                                  [k]: clamp(e.target.value, capOf(r, k)),
                                },
                              }))
                            }
                            // Committed on blur rather than per keystroke: a
                            // mark is one act, and a request per digit would
                            // write "2" on the way to "25". Only a changed
                            // value is sent — see commitMark().
                            onBlur={(e) =>
                              commitMark(
                                sent.current,
                                r,
                                k,
                                e.target.value,
                                onMark
                              )
                            }
                            style={INPUT}
                          />
                        ) : (
                          <div
                            className="portal-mono"
                            style={{ fontSize: 12, color: "var(--txt3)" }}
                          >
                            {k === "ca" ? r.ca : r.exam}
                          </div>
                        )}
                      </div>
                    )
                  })}

                  <div
                    className="portal-mono"
                    style={{ fontSize: 12.5, fontWeight: 600 }}
                  >
                    {sum === null ? "—" : String(sum)}
                  </div>

                  <div>
                    <span
                      className="portal-mono"
                      style={{
                        fontSize: 10.5,
                        fontWeight: 500,
                        padding: "3px 10px",
                        borderRadius: 999,
                        ...GRADE_TONE[r.tone],
                      }}
                    >
                      {r.grade}
                    </span>
                  </div>

                  <div>
                    <span
                      className="portal-mono"
                      style={{
                        fontSize: 9,
                        letterSpacing: ".07em",
                        padding: "3px 8px",
                        borderRadius: 999,
                        ...STATUS_TONE[status],
                      }}
                    >
                      {statusLabel(status)}
                    </span>
                  </div>
                </div>
              )
            })}

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                paddingTop: 12,
              }}
            >
              {/* The rows actually shown. The course chip narrows client
                  side, so a server total would say four above one row — the
                  same disagreement the Overview badge was fixed for. */}
              <div style={{ fontSize: 12, color: "var(--txt4)" }}>
                {rows.length} row{rows.length === 1 ? "" : "s"} · sorted by
                surname ·{" "}
                {termReadOnly ? "read-only — past term" : "current term"}
              </div>
              {capBreached && (
                <div style={{ fontSize: 12, color: "var(--neg)" }}>
                  A mark exceeds its scheme cap — it cannot be saved above the
                  bound.
                </div>
              )}
            </div>
          </>
        )}

        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 12 }}>
          Marks enter through the registry; the head of department approves; the
          registry releases the semester&apos;s results — every step is logged,
          none is automatic.
        </div>
      </div>

      {confirm !== null && (
        <div
          role="presentation"
          onClick={() => setConfirm(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 70,
            background: "rgba(10,14,20,.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            role="presentation"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: 460,
              background: "var(--surface-solid)",
              borderRadius: 20,
              boxShadow: "var(--shadow-pop)",
              padding: "26px 28px",
              color: "var(--txt)",
            }}
          >
            <div style={{ fontSize: 17, fontWeight: 600 }}>
              Submit {confirm.course} for approval
            </div>
            <div
              style={{
                fontSize: 12.5,
                color: "var(--txt2)",
                margin: "10px 0 4px",
                lineHeight: 1.6,
              }}
            >
              {confirm.n} draft mark{confirm.n === 1 ? "" : "s"} will go to the
              head of department
              {confirm.hidden > 0
                ? `, including ${confirm.hidden} not shown by your current search`
                : ""}
              .
            </div>
            {confirm.skipped > 0 && (
              <div
                style={{
                  fontSize: 12,
                  color: "var(--txt4)",
                  lineHeight: 1.55,
                }}
              >
                {confirm.skipped} row{confirm.skipped === 1 ? "" : "s"} for
                students who left the course{" "}
                {confirm.skipped === 1 ? "is" : "are"} not included — their
                drafts stay as they are.
              </div>
            )}
            <div
              style={{
                fontSize: 11.5,
                color: "var(--txt4)",
                marginTop: 10,
              }}
            >
              Submitted marks lock until the head of department approves or
              returns them.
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
                onClick={() => setConfirm(null)}
                style={{
                  fontSize: 13,
                  color: "var(--txt2)",
                  padding: "10px 6px",
                  cursor: "pointer",
                  background: "transparent",
                  border: "none",
                  fontFamily: "inherit",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  const target = courses.find(
                    (c) => c.courseCode === confirm.course
                  )

                  if (target !== undefined) onSubmitCourse(target.courseId)

                  setConfirm(null)
                }}
                style={{
                  marginLeft: "auto",
                  background: "var(--accent)",
                  color: "#fff",
                  fontSize: 13,
                  fontWeight: 500,
                  padding: "11px 20px",
                  borderRadius: 11,
                  cursor: "pointer",
                  border: "none",
                  fontFamily: "inherit",
                }}
              >
                Submit {confirm.n} marks
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

"use client"

import { useRef, useState } from "react"

import { useEscape } from "@/modules/learn/useEscape"
import { panelKeyDown } from "@/modules/portal/components/Modal"
import {
  columnHead,
  courseChips,
  departedLabel,
  headCap,
  NO_SCHEME_SENTENCE,
  roster,
  statusLabel,
  type RosterItem,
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

/**
 * Rows a page of the roster holds.
 *
 * README 508-511 rules the gradebook "search + pagination + surname sort";
 * the canvas pages only the student roll, at ten (IP:2050), so that is the
 * size the product draws and this is the same table's sibling. The server
 * decides what a page contains — course, search, status and page all travel
 * as parameters — so this number is the request, not a slice of rows already
 * in hand.
 */
export const GRADEBOOK_PAGE_SIZE = 10

/**
 * The gradebook's third empty: no term is running (README 1550-1551).
 *
 * README 508-509 rules three empty sentences onto this surface — no term, no
 * offerings, no rows for this course — and only the last two shipped. The
 * first is the registry's calendar, not the lecturer's timetable, so it has
 * to win over "You hold no course offerings this term.": a lecturer holding
 * a full load reads that sentence as an accusation when the truth is simply
 * that the session has not opened.
 */
export const NO_TERM_SENTENCE =
  "No term is running — the gradebook opens with the session."

/**
 * The card's title. README 1550-1551 rules it BARE while no term is running.
 *
 * With a term it reads "Gradebook — {term}". With none the label is empty and
 * the separator was printed anyway: the card headed itself "Gradebook — " and
 * left the em dash hanging on nothing.
 */
export const GRADEBOOK_TITLE = "Gradebook"

/**
 * Whether no term is running, read off the term label.
 *
 * The fact is already on the wire — gradebookApi's `semester` is null exactly
 * when no term is running, and the portal hub turns that null into an empty
 * label — so this is a reading of what the component already holds rather than
 * a second prop. The hub (app/(portal)/portal/page.tsx) is contended, and a
 * prop would buy nothing the empty label does not already say.
 */
export function noTermRunning(termLabel: string): boolean {
  return termLabel.trim() === ""
}

/** The card's title, with the separator only where there is a term to name. */
export function gradebookTitle(termLabel: string): string {
  return noTermRunning(termLabel)
    ? GRADEBOOK_TITLE
    : `${GRADEBOOK_TITLE} — ${termLabel}`
}

/** Pages the server's count divides into, at the size the roster asks for. */
export function gradebookPages(total: number): number {
  return Math.max(1, Math.ceil(total / GRADEBOOK_PAGE_SIZE))
}

/**
 * Drafts the search is keeping out of sight, which the submit confirm names.
 *
 * The canvas computes it only under a search (IP:2701 — hiddenN when q2), and
 * only against the whole filtered set. The roster pages now, so the rows in
 * hand are one page of it: subtracting the drafts among them from the
 * course's server-side count would count the pages as well as the search and
 * quote a number that is simply wrong — and README 527-528 rules that a
 * confirm naming a count must read a true server-side total.
 *
 * So it is named only while this page IS the whole filtered set, where the
 * subtraction is exact. Otherwise it is nothing, and the confirm keeps the
 * sentence that is always true: the course's own server-side count, which is
 * the scope the submit honours whatever is typed in the search box.
 *
 * @param search  what is in the search box
 * @param rows    rows on this page
 * @param total   rows the server holds under the active filter
 * @param drafts  the course's own server-side draft count
 * @param shown   drafts among the rows on this page
 */
export function hiddenDrafts({
  search,
  rows,
  total,
  drafts,
  shown,
}: {
  search: string
  rows: number
  total: number
  drafts: number
  shown: number
}): number {
  if (search.trim() === "" || rows < total) return 0

  return Math.max(0, drafts - shown)
}

/**
 * The pager's label — the canvas's own form (IP:1960, "Page n of m").
 *
 * `m` comes from the server's total under the active filter, so it is the
 * whole filtered roster rather than the page in hand; the number shown is
 * clamped into that range, because a page left behind by a narrowing filter
 * would otherwise read "Page 5 of 1".
 */
export function gradebookPageLabel(page: number, total: number): string {
  const pages = gradebookPages(total)

  return `Page ${Math.min(Math.max(1, page), pages)} of ${pages}`
}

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
  total,
  page,
  onPage,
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
  /** One page of the roster, as the server answered it. */
  rows: GradebookRow[]
  /**
   * Rows the server holds under the active filter — course, search and term.
   * It is what the count line and the pager are built from, so neither ever
   * describes the ten rows in hand as the whole roster.
   */
  total: number
  /** One-based, as the API counts pages. */
  page: number
  onPage: (page: number) => void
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

  // README 1550-1551's third empty. See noTermRunning: the empty label IS the
  // signal, so nothing new has to travel down from the hub to say it.
  const noTerm = noTermRunning(termLabel)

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

  // Q114 (README:663), "every dismissible overlay takes Escape." The submit
  // confirm was backdrop-click only. This calls the same setter its backdrop
  // already calls, so the key and the click are one close path and cannot
  // drift apart.
  useEscape(() => setConfirm(null), confirm !== null)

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

  // D19/Q52: the "All" view is a GROUPED table — a separator opens every
  // course group and carries that course's caps, so the caps leave both the
  // column heads and the weights strip: the separator is the only place they
  // are stated. A single course chip is one course's table again, and keeps
  // them — from the cap its own rows share, never from row 0's.
  const grouped = course === "All"
  const items: RosterItem[] = grouped
    ? roster(rows, courses)
    : rows.map((r) => ({
        kind: "row",
        key: String(r.enrollmentId),
        row: r,
      }))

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
  const hidden = hiddenDrafts({
    search,
    rows: rows.length,
    total,
    drafts: submitCount,
    shown: visibleDrafts.length,
  })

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
            {/* With no term running there is no term to name, and the chip
                drew an empty mono label beside the chevron. The control
                itself stays — README 508-509 rules a term selector onto this
                surface, and a past term is what a reader standing in the
                no-term empty would reach for. */}
            {!noTerm && (
              <span className="portal-mono" style={{ fontSize: 11.5 }}>
                {termLabel}
              </span>
            )}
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
              {gradebookTitle(termLabel)}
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
          {!grouped &&
            caps.map((w) => (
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
            applies to every row shown; on the grouped table it has moved onto
            the course's own separator, which is where a course without a
            scheme now says so. Never per row. */}
        {!grouped &&
          !loading &&
          rows.length > 0 &&
          rows.every((r) => r.caCap === null) && (
            <div
              style={{
                fontSize: 12,
                color: "var(--txt4)",
                margin: "8px 0 4px",
              }}
            >
              {NO_SCHEME_SENTENCE}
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

        {/* The server's total, not the page in hand. A page past the end of
            a roster that has shrunk holds no rows and is not empty: gating
            this on `rows.length` printed "No rows for this course yet." over
            a footer reading "4 rows · Page 1 of 1", which is the same fault
            the course chip's client-side filter used to cause. When `total`
            is 0 the roster is genuinely empty; when it is not, the reader is
            merely standing past the end and the footer's Prev is the way
            back. */}
        {!loading && total === 0 && (
          <div
            style={{
              padding: "30px 4px",
              fontSize: 13,
              color: "var(--txt4)",
              textAlign: "center",
            }}
          >
            {/* The no-term branch comes FIRST (README 1550-1551). With no
                session open there are no offerings to hold, so the offerings
                sentence would otherwise read as the lecturer's fault for the
                registry's calendar. */}
            {noTerm
              ? NO_TERM_SENTENCE
              : course === "All"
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
              <div>
                {columnHead("CA", grouped ? undefined : headCap(rows, "ca"))}
              </div>
              <div>
                {columnHead(
                  "EXAM",
                  grouped ? undefined : headCap(rows, "exam")
                )}
              </div>
              <div>TOTAL</div>
              <div>GRADE</div>
              <div>STATUS</div>
            </div>

            {items.map((item) => {
              if (item.kind === "separator") {
                return (
                  <div
                    key={item.key}
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      gap: 10,
                      padding: "12px 4px 6px",
                      borderBottom: "1px solid var(--line-strong)",
                    }}
                  >
                    <div
                      className="portal-mono"
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        letterSpacing: ".06em",
                      }}
                    >
                      {item.course}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--txt4)" }}>
                      {item.line}
                    </div>
                  </div>
                )
              }

              const r = item.row
              const status = statusOf(r)
              const sum = totalOf(r)
              const left = departedLabel(r.enrollmentStatus)
              const editing = r.editable && !termReadOnly

              return (
                <div
                  key={item.key}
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
          </>
        )}

        {/* Outside the rows, as the roll's own footer is (IP:409-416, drawn
            right after its empty sentence): a page the roster has since
            shrunk past would otherwise be a table with nothing in it and no
            Prev to come back with. Not while a fetch is out, though — this
            table's answer to that is the single "Loading…" line above. */}
        {!loading && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
              paddingTop: 12,
              flexWrap: "wrap",
            }}
          >
            {/* The server's count under the active filter, not the rows in
                hand: the course chip and the search are both parameters of
                the read now (README 656-658), so the number above ten rows
                is the size of the roster they are ten of. */}
            <div style={{ fontSize: 12, color: "var(--txt4)" }}>
              {total} row{total === 1 ? "" : "s"} · sorted by surname ·{" "}
              {termReadOnly ? "read-only — past term" : "current term"}
            </div>
            <div style={{ fontSize: 12, color: "var(--txt4)" }}>
              {gradebookPageLabel(page, total)}
            </div>
            {capBreached && (
              <div style={{ fontSize: 12, color: "var(--neg)" }}>
                A mark exceeds its scheme cap — it cannot be saved above the
                bound.
              </div>
            )}
            <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
              <PageButton
                enabled={page > 1}
                onClick={() => onPage(page - 1)}
                label="Prev"
              />
              <PageButton
                enabled={page < gradebookPages(total)}
                onClick={() => onPage(page + 1)}
                label="Next"
              />
            </div>
          </div>
        )}

        {/* The interim wording said marks ENTER through the registry, which
            was true while the cells were read-only. They write now, so the
            footer names who does what: the lecturer enters and submits. */}
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 12 }}>
          You enter and submit marks; the head of department approves; the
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
            onKeyDown={panelKeyDown}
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

/**
 * One step of the pager, in the chrome the canvas draws for the student
 * roll's (IP:413-414) — the only pager the product draws, and this is the
 * roll's sibling table. Disabled at each end rather than hidden, so the pair
 * keeps its place.
 */
function PageButton({
  enabled,
  onClick,
  label,
}: {
  enabled: boolean
  onClick: () => void
  label: string
}) {
  return (
    <button
      type="button"
      disabled={!enabled}
      onClick={onClick}
      style={{
        fontSize: 12.5,
        fontWeight: 500,
        padding: "7px 14px",
        borderRadius: 9,
        border: "1px solid var(--line-strong)",
        cursor: enabled ? "pointer" : "default",
        color: enabled ? "var(--txt2)" : "var(--txt4)",
        background: "transparent",
        fontFamily: "inherit",
      }}
    >
      {label}
    </button>
  )
}

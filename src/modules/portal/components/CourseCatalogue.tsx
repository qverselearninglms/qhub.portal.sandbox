"use client"

import { useState } from "react"

import { dayWat } from "@/lib/datetime"
import { catalogueEmptyLine } from "@/modules/portal/data/courses"
import { useDelayed } from "@/modules/portal/useDelayed"

import type { Course } from "@/modules/portal/seed"

/**
 * The course catalogue, lifted from the bundle 25 canvas.
 *
 * Both roles read the same table, and both can open a row — an admin any row,
 * a lecturer one that is theirs. What is inside differs, because what the two
 * of them can do to a course differs: for a lecturer the expansion is where
 * teaching starts (create a lesson, schedule a class, open the gradebook), and
 * for an admin it holds the one control bundle 67 ruling 42 puts on the course
 * row — "Assign lecturer" (README45:1555) — and nothing else.
 *
 * The admin half is new. This component read `expandable = !isAdmin && mine`,
 * on the reasoning that an admin does none of the teaching and so wanted no
 * expander at all; the ruling then named a control that lives on the admin's
 * row, and a row that never opens has nowhere to draw one. The old reasoning
 * survives as the reason the admin's expansion stays as small as it is.
 *
 * The footer says where rows come from: a bulk import, never typed in here.
 * An admin hunting for an "add course" button should find that sentence
 * instead — and, until a tenant-side import endpoint exists, an admin hunting
 * for "Import courses (CSV)" finds it too. That button uploaded nothing and
 * announced a validation report that was never coming; it is withheld rather
 * than disabled, the way the media upload is.
 */

const GRID =
  "100px minmax(0,1.8fr) minmax(0,1.2fr) 90px minmax(0,1.2fr) 90px 70px"

export type CourseAction = { label: string; run: () => void }

/**
 * This product's settled mark for a figure nobody has measured yet. It is not
 * a zero: an unread offering and an offering with nothing on it are different
 * facts, and the dash is the one that does not claim the second.
 */
const UNMEASURED = "—"

/**
 * What the server has said about the expanded course.
 *
 * Four separate reads, held apart rather than flattened, because each can be
 * missing on its own — `null` means "not read", which is the dash, and an
 * empty list means "read, and there is nothing", which is a zero.
 *
 * Deliberately structural rather than the wire types themselves: the page
 * hands the wire rows straight in, and the stats can be tested without
 * building four whole payloads.
 */
export type CourseDetail = {
  /** The gradebook's own enrolment count for this course, over the term. */
  enrolled: number | null
  /** Every lesson authored on the offering, drafts included. */
  lessons: { status: string }[] | null
  /** Every discussion on the offering — drafts and closed threads included. */
  discussions: { status: string; closed: boolean }[] | null
  /** Every paper authored on the offering. */
  papers: AuthoredPaper[] | null
}

type AuthoredPaper = {
  id: number
  kind: "QUIZ" | "EXAM"
  status: string
  opensAt: string | null
  closesAt: string | null
}

/** Nothing read yet — every figure a dash. */
export const NO_COURSE_DETAIL: CourseDetail = {
  enrolled: null,
  lessons: null,
  discussions: null,
  papers: null,
}

/**
 * Enrolled: the gradebook's count for this course over the whole term, which
 * is the roll a lecturer marks.
 *
 * The catalogue row's own `studentsEnrolled` stands in where the gradebook has
 * no aggregate for the course — a course with no term running has an enrolment
 * and no gradebook — and a zero there is the STUDENTS column's dash for the
 * reason that column gives: the list endpoint reports neither "nobody" nor
 * "not counted", so it cannot be read as either.
 */
export function enrolledStat(
  enrolled: number | null,
  rowCount: number
): string {
  if (enrolled !== null) return enrolled.toLocaleString()

  return rowCount > 0 ? rowCount.toLocaleString() : UNMEASURED
}

/**
 * Lessons: what is published, and what is still being written.
 *
 * The canvas draws both forms — "3 published" when there is nothing in draft,
 * "1 + 1 draft" when there is — and they are the two forms here, counted off
 * the authored list rather than off the course code. The plural follows the
 * portal's own "1 student / 2 students" shape; the canvas only ever drew one
 * draft.
 */
export function lessonsStat(lessons: { status: string }[] | null): string {
  if (lessons === null) return UNMEASURED

  const published = lessons.filter((l) => l.status === "PUBLISHED").length
  const draft = lessons.length - published

  return draft === 0
    ? `${published} published`
    : `${published} + ${draft} draft${draft === 1 ? "" : "s"}`
}

/**
 * Open discussions: threads a student can post in today.
 *
 * A draft is not open — nobody can see it — and neither is one whose closing
 * day has gone by, which is the `closed` the server derives from the clock
 * rather than from a stored flag.
 */
export function openDiscussionsStat(
  discussions: { status: string; closed: boolean }[] | null
): string {
  if (discussions === null) return UNMEASURED

  return String(
    discussions.filter((d) => d.status === "PUBLISHED" && !d.closed).length
  )
}

/** "Quiz" / "Exam" — the canvas's own capitalisation. */
function paperKind(kind: AuthoredPaper["kind"]): string {
  return kind === "QUIZ" ? "Quiz" : "Exam"
}

/**
 * Next assessment: the soonest paper on this offering that students have not
 * reached yet, as "Quiz · 3 Sep" — day-first Lagos (README bundle 60).
 *
 * A published paper is dated by when it opens, or by when it closes where it
 * opens the moment it is published. One already past is not next. With nothing
 * scheduled, the canvas's second form names a paper still being written —
 * "Exam · draft" — and the one named is the oldest, which is the one that has
 * been waiting longest to go out.
 */
export function nextAssessmentStat(
  papers: AuthoredPaper[] | null,
  now: Date = new Date()
): string {
  if (papers === null) return UNMEASURED

  const soonest = papers
    .filter((p) => p.status === "PUBLISHED")
    .map((p) => ({ p, at: p.opensAt ?? p.closesAt }))
    .filter(
      (x): x is { p: AuthoredPaper; at: string } =>
        x.at !== null && Date.parse(x.at) >= now.getTime()
    )
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .at(0)

  if (soonest !== undefined) {
    return `${paperKind(soonest.p.kind)} · ${dayWat(soonest.at)}`
  }

  const draft = papers
    .filter((p) => p.status === "DRAFT")
    .sort((a, b) => a.id - b.id)
    .at(0)

  return draft === undefined ? UNMEASURED : `${paperKind(draft.kind)} · draft`
}

/**
 * The six figures in the expansion, in the canvas's own order (IP:3033-3038).
 *
 * Every one of them was keyed on the course CODE until now — `c.code === "CSC
 * 201" ? "78%" : "64%"` and four more like it — so every real course in the
 * estate read 64% / 1 + 1 draft / 1 / Exam · draft whatever was on it. They
 * are counted off the offering's own records here.
 *
 * Engagement is the one that stays a dash: nothing measures it. A figure
 * nobody computes is not 64%.
 */
export function courseStats(
  course: Course,
  detail: CourseDetail,
  now: Date = new Date()
): { k: string; v: string }[] {
  return [
    { k: "Enrolled", v: enrolledStat(detail.enrolled, course.students) },
    { k: "Engagement", v: UNMEASURED },
    { k: "Lessons", v: lessonsStat(detail.lessons) },
    { k: "Media", v: String(course.media) },
    { k: "Open discussions", v: openDiscussionsStat(detail.discussions) },
    { k: "Next assessment", v: nextAssessmentStat(detail.papers, now) },
  ]
}

export function CourseCatalogue({
  courses,
  title,
  sub,
  footer,
  isAdmin,
  myCodes,
  open,
  onOpen,
  detail,
  onImport,
  actionsFor,
  loading = false,
}: {
  courses: Course[]
  /** True while the list request is in flight — see useDelayed. */
  loading?: boolean
  title: string
  sub: string
  footer: string
  isAdmin: boolean
  /** The codes this lecturer teaches; empty for an admin. */
  myCodes: string[]
  /**
   * Which row is expanded. Held by the page rather than here, because the
   * figures inside the expansion are reads addressed to THAT course's
   * offering — the table cannot ask for them and the page can.
   */
  open: string | null
  onOpen: (code: string | null) => void
  /** What those reads answered for the open course. */
  detail: CourseDetail
  /**
   * Absent while there is no tenant-side course-import endpoint. Withheld
   * rather than disabled, as the media upload is: a control that cannot work
   * should not occupy the slot.
   */
  onImport?: () => void
  actionsFor: (course: Course) => CourseAction[]
}) {
  const slowLoad = useDelayed(loading)

  const [query, setQuery] = useState("")

  const q = query.trim().toLowerCase()
  const shown = courses.filter(
    (c) =>
      q === "" || `${c.code} ${c.title} ${c.dept}`.toLowerCase().includes(q)
  )

  return (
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
          gap: 10,
          marginBottom: 14,
        }}
      >
        <div>
          <div style={{ fontSize: 15, fontWeight: 600 }}>{title}</div>
          <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
            {sub}
          </div>
        </div>

        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search code or title…"
            style={{
              width: 230,
              background: "var(--panel)",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "8px 12px",
              fontSize: 12.5,
              color: "var(--txt)",
              fontFamily: "inherit",
            }}
          />
          {isAdmin && onImport !== undefined && (
            <button
              type="button"
              onClick={onImport}
              style={{
                border: "1px solid var(--line-strong)",
                color: "var(--txt2)",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "9px 16px",
                borderRadius: 10,
                cursor: "pointer",
                whiteSpace: "nowrap",
                background: "transparent",
                fontFamily: "inherit",
              }}
            >
              Import courses (CSV)
            </button>
          )}
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: GRID,
          columnGap: 14,
          padding: "8px 4px",
          borderBottom: "1px solid var(--line-strong)",
          fontSize: 10.5,
          letterSpacing: ".09em",
          color: "var(--txt4)",
          fontWeight: 600,
        }}
      >
        <div>CODE</div>
        <div>TITLE</div>
        <div>DEPARTMENT</div>
        <div>LEVEL</div>
        <div>LECTURER</div>
        <div>STUDENTS</div>
        <div>MEDIA</div>
      </div>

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

      {!loading && shown.length === 0 && (
        <div
          style={{
            padding: "26px 4px",
            fontSize: 13,
            color: "var(--txt4)",
            textAlign: "center",
          }}
        >
          {catalogueEmptyLine(q, isAdmin)}
        </div>
      )}

      {shown.map((c) => {
        const mine = myCodes.includes(c.code)
        /*
          Bundle 67 ruling 42 (README45:1555): "Assign lecturer: control on the
          course row (admin)". A row's actions live in its expansion, and this
          read `!isAdmin && mine` — an admin's row never opened, so the ruled
          control had nowhere to be drawn at all. Both roles open a row now;
          what is INSIDE it still differs, because what the two of them can do
          to a course differs.
        */
        const expandable = isAdmin || mine
        const isOpen = expandable && open === c.code

        const row = (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: GRID,
              columnGap: 14,
              alignItems: "center",
              padding: "11px 4px",
              fontSize: 13,
              borderBottom: "1px solid var(--line)",
              cursor: expandable ? "pointer" : "default",
            }}
          >
            <div
              className="portal-mono"
              style={{ fontSize: 11.5, fontWeight: 500 }}
            >
              {c.code}
            </div>
            <div
              style={{
                fontWeight: 500,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {c.title}
            </div>
            <div
              style={{
                color: "var(--txt2)",
                fontSize: 12.5,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {c.dept}
            </div>
            <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
              {c.level}
            </div>
            <div
              style={{
                fontSize: 12.5,
                color: "var(--txt2)",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {c.lect}
            </div>
            <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
              {/* Zero enrolled and "not reported" are different facts; the
                  endpoint reports neither, so this stays an em-dash. */}
              {c.students > 0 ? c.students.toLocaleString() : "—"}
            </div>
            {/* No media is an em-dash, not a zero — nothing has been counted
                wrong, there is simply nothing there yet. */}
            <div
              style={{
                fontSize: 12.5,
                color: c.media === 0 ? "var(--txt4)" : "var(--txt2)",
              }}
            >
              {c.media === 0 ? "—" : String(c.media)}
            </div>
          </div>
        )

        return (
          <div key={c.code}>
            {expandable ? (
              <div
                role="button"
                tabIndex={0}
                aria-expanded={isOpen}
                onClick={() => onOpen(isOpen ? null : c.code)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    onOpen(isOpen ? null : c.code)
                  }
                }}
              >
                {row}
              </div>
            ) : (
              row
            )}

            {isOpen && (
              <div
                style={{
                  borderBottom: "1px solid var(--line)",
                  background: "var(--row-hover)",
                  padding: "16px 4px 18px",
                }}
              >
                {/*
                  The six figures are the teaching reads, and the page does not
                  issue them for an admin: openCoursewareQuery (page.tsx:808),
                  openDiscussionsQuery (:813) and authoredQuery (:599) are each
                  `enabled: … && !admin`, so Lessons, Open discussions and Next
                  assessment are null for an admin — three em-dashes reading
                  "nobody has measured this" about reads nobody ASKED. A fourth
                  joins them: Engagement is UNMEASURED for every reader.

                  The other two are worse than blank, because they are not.
                  Enrolled falls back to the row's own student count
                  (enrolledStat, :93) and Media is the row's `media` cell, so
                  the panel an admin would get is four blanks plus two figures
                  already on the line they just clicked. The admin's expansion
                  is the ruled control and nothing else.
                */}
                {!isAdmin && (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(6, 1fr)",
                      gap: 10,
                      marginBottom: 14,
                    }}
                  >
                    {courseStats(c, detail).map((k) => (
                      <div
                        key={k.k}
                        style={{
                          background: "var(--card)",
                          border: "1px solid var(--line)",
                          borderRadius: 11,
                          padding: "11px 13px",
                        }}
                      >
                        <div
                          style={{
                            fontSize: 11,
                            color: "var(--txt4)",
                            marginBottom: 4,
                          }}
                        >
                          {k.k}
                        </div>
                        <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                          {k.v}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {actionsFor(c).map((a) => (
                    <button
                      key={a.label}
                      type="button"
                      onClick={(e) => {
                        // Without this the row's own handler collapses the
                        // expansion the moment an action inside it is clicked.
                        e.stopPropagation()
                        a.run()
                      }}
                      style={{
                        fontSize: 12.5,
                        fontWeight: 500,
                        color: "var(--accent)",
                        background: "var(--accent-soft)",
                        padding: "9px 15px",
                        borderRadius: 10,
                        cursor: "pointer",
                        border: "none",
                        fontFamily: "inherit",
                      }}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )
      })}

      <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 12 }}>
        {footer}
      </div>
    </div>
  )
}

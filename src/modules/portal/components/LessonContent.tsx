"use client"

import { BLOCK_TONE, type Lesson } from "@/modules/portal/seed"
import { useDelayed } from "@/modules/portal/useDelayed"
import {
  WHOLE_COURSE,
  type WireAuthoredCourseware,
} from "@/services/coursewareApi"

/**
 * A lecturer's lesson content, lifted from the bundle 25 canvas.
 *
 * Grouped by course rather than listed flat, because the question this screen
 * answers is "what does CSC 201 have and what is still missing", not "what did
 * I make most recently".
 *
 * The rows are what the lecturer has written on the course — GET
 * /courseware/offerings/{id}/authored, drafts included. They were a five-row
 * fixture until now, which meant every lecturer in the estate read the same
 * two courses' lessons and nobody's own: a lesson published here was prepended
 * to that list and lost on reload, because nothing was written.
 *
 * The footer draws the line that stops completion being read as a mark: it
 * counts students who reached the end, and feeds engagement metrics, not the
 * grade.
 */

const GRID = "100px minmax(0,1.8fr) 130px minmax(0,1.2fr) 110px 110px"

/** Nothing has counted it — the estate's em dash, never a zero or a guess. */
const UNMEASURED = "—"

/**
 * Bundle 67 ruling 42 (README:1550-1554) strikes the Moodle residual at
 * IP:711 and names the replacement rather than leaving the strike to the
 * lift: the lesson publishes to the course's lessons, not to another
 * system's page. D-17 read the strike as "the rest of the drawn line
 * stands" and dropped the possessive; the ruling overturns that reading,
 * and the copy of record is the redrawn canvas line, IP:720.
 */
export const LESSON_CONTENT_SUB =
  "Published to the course's lessons, module by module — students work through them in order"

/**
 * One authored lesson as the table draws it.
 *
 * Two of the six columns are unmeasured rather than filled in. `layout` is a
 * composer choice nothing stores — course_lessons has no layout column — and
 * `done` is a completion figure the author's read does not carry; the
 * student's read counts completions, this one counts lessons. Both take the
 * em dash the surface already uses for a draft nobody has worked through,
 * because a plausible value in either would be a figure this screen invented.
 *
 * The chip column carries the lesson's own kind. That is the one thing the
 * row knows about its shape — the same vocabulary the block chips are drawn
 * from, so it reads with them rather than beside them — and the page kinds
 * themselves are not in this response, only how many there are.
 */
export function toLessonRow(
  lesson: WireAuthoredCourseware["lessons"][number],
  modules: WireAuthoredCourseware["modules"],
  course: string
): Lesson {
  const under = modules.find((m) => m.id === lesson.moduleId)

  return {
    course,
    module: under?.title ?? WHOLE_COURSE,
    title: lesson.title,
    layout: UNMEASURED,
    blocks: [lesson.kind],
    done: UNMEASURED,
    status: lesson.status,
  }
}

/** One course's authored lessons, in the order the server sorted them. */
export function toLessonRows(
  authored: WireAuthoredCourseware,
  course: string
): Lesson[] {
  return authored.lessons.map((l) => toLessonRow(l, authored.modules, course))
}

export function LessonContent({
  lessons,
  courses,
  loading = false,
  failed = false,
  onRetry,
  onCreate,
}: {
  lessons: Lesson[]
  /** The lecturer's course codes, in nav order. */
  courses: string[]
  /**
   * The reads are in flight. The groups are held back rather than drawn
   * empty: "0 lessons · 0 published" over a course that has six is a
   * statement, and it would be wrong for as long as the request takes.
   */
  loading?: boolean
  failed?: boolean
  onRetry?: () => void
  onCreate: () => void
}) {
  const slowLoad = useDelayed(loading)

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
          <div style={{ fontSize: 15, fontWeight: 600 }}>Lesson content</div>
          <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
            {LESSON_CONTENT_SUB}
          </div>
        </div>
        <button
          type="button"
          onClick={onCreate}
          style={{
            marginLeft: "auto",
            background: "var(--accent)",
            color: "#fff",
            fontSize: 12.5,
            fontWeight: 500,
            padding: "9px 16px",
            borderRadius: 10,
            cursor: "pointer",
            border: "none",
            fontFamily: "inherit",
            whiteSpace: "nowrap",
          }}
        >
          Create lesson
        </button>
      </div>

      {/* Bundle 33's loading rule, as the marking queue draws it: a table in
          flight shows nothing at all, and only a slow request earns the word. */}
      {slowLoad && (
        <div
          style={{ padding: "16px 0 8px", fontSize: 13, color: "var(--txt4)" }}
        >
          Loading…
        </div>
      )}

      {!loading && failed && (
        <div
          style={{ padding: "16px 0 8px", fontSize: 13, color: "var(--txt4)" }}
        >
          Lesson content could not be loaded.{" "}
          <button
            type="button"
            onClick={onRetry}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              font: "inherit",
              color: "var(--accent)",
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </div>
      )}

      {!loading &&
        !failed &&
        courses.map((code) => {
          const rows = lessons.filter((l) => l.course === code)
          const published = rows.filter((l) => l.status === "PUBLISHED").length

          return (
            <div key={code} style={{ marginBottom: 6 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  gap: 9,
                  padding: "10px 4px 6px",
                }}
              >
                <div
                  className="portal-mono"
                  style={{
                    fontSize: 11,
                    letterSpacing: ".06em",
                    color: "var(--txt4)",
                  }}
                >
                  {code}
                </div>
                <div style={{ fontSize: 12, color: "var(--txt3)" }}>
                  {rows.length} lessons · {published} published
                </div>
              </div>

              {rows.map((l, i) => (
                <div
                  key={`${l.title}-${i}`}
                  style={{
                    display: "grid",
                    gridTemplateColumns: GRID,
                    columnGap: 14,
                    alignItems: "center",
                    padding: "11px 4px",
                    fontSize: 13,
                    borderTop: "1px solid var(--line)",
                  }}
                >
                  <div
                    className="portal-mono"
                    style={{ fontSize: 10.5, color: "var(--txt4)" }}
                  >
                    {l.module.toUpperCase()}
                  </div>
                  <div
                    style={{
                      fontWeight: 500,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {l.title}
                  </div>
                  <div>
                    <span
                      className="portal-mono"
                      style={{
                        fontSize: 9.5,
                        letterSpacing: ".06em",
                        padding: "3px 9px",
                        borderRadius: 999,
                        color: "var(--txt3)",
                        background: "var(--panel)",
                      }}
                    >
                      {l.layout}
                    </span>
                  </div>

                  {/* The blocks are the lesson's shape at a glance — a reading
                    with one TEXT chip reads differently from a mixed lesson. */}
                  <div style={{ display: "flex", gap: 6 }}>
                    {l.blocks.map((b) => {
                      const [tone, background] =
                        BLOCK_TONE[b] ?? BLOCK_TONE.TEXT!

                      return (
                        <span
                          key={b}
                          className="portal-mono"
                          style={{
                            fontSize: 9.5,
                            padding: "3px 8px",
                            borderRadius: 999,
                            color: tone,
                            background,
                          }}
                        >
                          {b}
                        </span>
                      )
                    })}
                  </div>

                  <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
                    {l.done}
                  </div>
                  <div>
                    <span
                      className="portal-mono"
                      style={{
                        fontSize: 9.5,
                        letterSpacing: ".07em",
                        padding: "3px 9px",
                        borderRadius: 999,
                        color:
                          l.status === "PUBLISHED"
                            ? "var(--accent)"
                            : "var(--series2)",
                        background:
                          l.status === "PUBLISHED"
                            ? "var(--accent-soft)"
                            : "var(--warn-bg)",
                      }}
                    >
                      {l.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )
        })}

      <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 10 }}>
        Completion counts students who reached the end of the lesson · it feeds
        the engagement metrics, not the grade.
      </div>
    </div>
  )
}

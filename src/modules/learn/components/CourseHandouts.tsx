"use client"

import { formatNaira } from "@/modules/fee-management/components/shared/currency-display"
import type { WireCourseHandout } from "@/services/handoutsApi"

/**
 * The handouts section of a student's course page, lifted from the B213
 * canvas (`qhub_handoff/b213/Handout Sales.dc.html`, the STUDENT block).
 *
 * Inline styles against `var(--token)`, which is this module's convention and
 * the canvas's own: `CourseHub` beside it is written the same way, so the port
 * is the drawn declarations moved into JSX rather than translated into
 * classes.
 *
 * === WHAT THE SERVER DECIDES ===
 *
 * Which rows arrive, and whether each is owned. A student who left the course
 * still receives what they paid for — access outlives the enrolment — so an
 * owned row here may belong to a handout that is no longer on sale, and
 * nothing in this file should treat that as a mistake.
 *
 * === THREE PLACES THE CANVAS DREW ONE SCHOOL'S DEMO ===
 *
 * The drawn subheading names a single lecturer ("who pay Dr. Adeyemi") and the
 * drawn footnote a single course ("registered on CSC 301"). Both are seed
 * data: a course can carry handouts from more than one lecturer, and the API
 * returns a lecturer per row. The course code is interpolated; the lecturer is
 * NOT named in the subheading, because naming one of several would be wrong
 * for the others and naming all of them is a sentence Design has not drawn.
 * Raised with Design rather than invented here.
 *
 * The third is `pages`. It is nullable — a handout has no page count until the
 * server renders it — and the drawn row interpolates it unconditionally. There
 * is no drawn treatment for an uncounted handout, so the clause is omitted for
 * those rather than filled with a dash or a zero.
 */

export type CourseHandoutsProps = {
  /** Shown in the footnote, which is the drawn place a course is named. */
  courseCode: string
  handouts: WireCourseHandout[]
  onBuy: (handout: WireCourseHandout) => void
  onRead: (handout: WireCourseHandout) => void
}

/**
 * "12 pages · Dr. F. Adeyemi", or just the lecturer when the count is absent.
 */
function subtitleOf(handout: WireCourseHandout): string {
  return handout.pages === null
    ? handout.lecturer
    : `${handout.pages} pages · ${handout.lecturer}`
}

/**
 * "Bought 12 Nov". The drawn string is a short date beside a tick, not a
 * timestamp — a student checking whether they already own something does not
 * need the hour.
 */
function boughtOn(iso: string | null): string {
  if (iso === null) {
    return ""
  }

  const at = new Date(iso)

  return Number.isNaN(at.getTime())
    ? ""
    : at.toLocaleDateString("en-NG", { day: "numeric", month: "short" })
}

export function CourseHandouts({
  courseCode,
  handouts,
  onBuy,
  onRead,
}: CourseHandoutsProps) {
  return (
    <>
      <div
        style={{
          maxWidth: 860,
          marginTop: 16,
          background: "var(--card)",
          borderRadius: 18,
          boxShadow: "var(--shadow-card)",
          padding: "18px 20px",
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 600 }}>
          Handouts from your lecturer
        </div>
        <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
          Optional. Paid to Qverse Technologies, who pay your lecturer. You read
          it here, any time, with your name on every page.
        </div>

        {handouts.map((handout) => (
          <div
            key={handout.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
              padding: "14px 0",
              borderTop: "1px solid var(--line)",
              marginTop: 10,
            }}
          >
            <div
              className="mono"
              style={{
                width: 42,
                height: 52,
                flex: "0 0 42px",
                borderRadius: 7,
                background: "var(--panel)",
                border: "1px solid var(--line-strong)",
                display: "flex",
                alignItems: "flex-end",
                justifyContent: "center",
                paddingBottom: 6,
                fontSize: 9,
                fontWeight: 600,
                color: "var(--txt2)",
              }}
            >
              PDF
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 500 }}>
                {handout.title}
              </div>
              <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
                {subtitleOf(handout)}
              </div>
            </div>

            {handout.bought ? (
              <>
                <span style={{ fontSize: 12, color: "var(--good)" }}>
                  ✓ Bought {boughtOn(handout.boughtAt)}
                </span>
                <button
                  type="button"
                  onClick={() => onRead(handout)}
                  style={{
                    border: "1px solid var(--accent-brd)",
                    background: "var(--accent-soft)",
                    color: "var(--accent)",
                    borderRadius: 10,
                    padding: "8px 14px",
                    fontSize: 13,
                    fontWeight: 500,
                    cursor: "pointer",
                  }}
                >
                  Read
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onBuy(handout)}
                style={{
                  border: 0,
                  background: "var(--accent)",
                  color: "#fff",
                  borderRadius: 10,
                  padding: "9px 15px",
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                Buy · {formatNaira(handout.priceMinor / 100)}
              </button>
            )}
          </div>
        ))}

        {handouts.length === 0 && (
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt3)",
              padding: "14px 0",
            }}
          >
            Your lecturer hasn&apos;t put any handouts on sale for this course.
          </div>
        )}
      </div>

      <div
        style={{
          maxWidth: 860,
          fontSize: 11.5,
          color: "var(--txt4)",
          marginTop: 10,
          lineHeight: 1.5,
        }}
      >
        Only students registered on {courseCode} see this section. Students on
        other courses never see these handouts.
      </div>
    </>
  )
}

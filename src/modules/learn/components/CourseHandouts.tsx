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
 * === WHAT B214 SETTLED ===
 *
 * Four questions were put to Design and answered in
 * `RULINGS_B214_STUDENT_HANDOUT_SURFACES.md`:
 *
 * §7 MORE THAN ONE LECTURER. The heading pluralises off the distinct authors
 * in the list, and the line under it no longer names anybody — each row names
 * its own lecturer instead. The earlier "who pay your lecturer" was a stopgap
 * and is replaced by the drawn sentence.
 *
 * §4 NO PAGE COUNT. The clause is dropped and the lecturer shown alone, which
 * is what shipped. Design added that the case should not reach a student at
 * all — a handout only goes on sale after rendering, which is when the count
 * is known — so this is a floor, not an expected row.
 *
 * §5 KOBO. The portals use the house formatter, two decimals, which is what
 * shipped; B212 §7b is amended to whole naira in the console only. The canvas
 * now appends `.00` outside the console view.
 *
 * §8 PHONE. There is no separate drawing: below 640px the tile and text stay
 * on one line and the actions wrap to their own full-width line beneath. That
 * is `flex-wrap` on the row and a `min-width` on the text column, both of
 * which are now in the drawn markup.
 *
 * ONE DRAWN CLAUSE IS DELIBERATELY OMITTED. The redrawn footnote ends "Pay →
 * you come back to 'Confirming payment' until the server has checked it with
 * the gateway." That sentence describes the §2 flow, which is not built yet;
 * shipping it now would tell a student what happens when they pay on a surface
 * where paying does nothing. It goes in with the pay sheet.
 *
 * === WHAT IS NOT HERE YET ===
 *
 * B214 §2, §3 and §9 add a CONFIRMING PAYMENT panel, a PAYMENT DIDN'T GO
 * THROUGH panel, a "Check now" button and a Receipt dialog to this row. All
 * four need state this read does not return — an open attempt, its reference
 * and its clock — and one needs an endpoint that does not exist. They belong
 * with the pay sheet, not with the list.
 */

export type CourseHandoutsProps = {
  /** Shown in the footnote, which is the drawn place a course is named. */
  courseCode: string
  handouts: WireCourseHandout[]
  onBuy: (handout: WireCourseHandout) => void
  onRead: (handout: WireCourseHandout) => void
}

/**
 * "Handouts from your lecturer", or "…lecturers" when more than one person
 * wrote the handouts on this course — B214 §7, counted off the distinct
 * authors actually in the list rather than off a flag.
 */
function headingFor(handouts: WireCourseHandout[]): string {
  const authors = new Set(handouts.map((h) => h.lecturer))

  return authors.size > 1
    ? "Handouts from your lecturers"
    : "Handouts from your lecturer"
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
          {headingFor(handouts)}
        </div>
        <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
          Optional. You pay Qverse Technologies, who pay the lecturer who wrote
          it. You read it here, any time, with your name on every page.
        </div>

        {handouts.map((handout) => (
          <div
            key={handout.id}
            style={{
              display: "flex",
              // flex-start, not center: once the actions wrap to their own
              // line the tile must stay level with the title rather than
              // float against a two-line block.
              alignItems: "flex-start",
              gap: 14,
              padding: "14px 0",
              borderTop: "1px solid var(--line)",
              marginTop: 10,
              // B214 §8 — the phone rule IS this, and not a media query: the
              // actions drop to their own line when the text column can no
              // longer hold its floor width.
              flexWrap: "wrap",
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

            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontSize: 13.5, fontWeight: 500 }}>
                {handout.title}
              </div>
              <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
                {subtitleOf(handout)}
              </div>
            </div>

            {/*
             * THE ACTIONS ARE THEIR OWN ROW, which is what wraps. B214 §8
             * puts the tile and the text on one line on a phone and drops
             * the buttons beneath; that only works if they are one flex
             * child rather than three siblings of the text column.
             */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                paddingTop: 4,
              }}
            >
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
            No handouts are on sale for this course.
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
        Only students registered on {courseCode} see this section.
      </div>
    </>
  )
}

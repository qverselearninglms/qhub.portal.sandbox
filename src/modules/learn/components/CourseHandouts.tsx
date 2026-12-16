"use client"

import { formatNaira } from "@/modules/fee-management/components/shared/currency-display"
import type {
  WireCourseHandout,
  WireHandoutAttempt,
} from "@/services/handoutsApi"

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
  /** "Check now" — ask the gateway about this one attempt. B214 §2. */
  onCheck: (attempt: WireHandoutAttempt) => void
  /** The Receipt link beside Read on a bought row. B214 §9. */
  onReceipt: (handout: WireCourseHandout) => void
  /**
   * References whose check is in flight or inside the server's 30-second
   * limit. B214 §2: while limited the button reads "Checked just now" rather
   * than an error, because the student did nothing wrong and the sweep is
   * asking anyway.
   */
  checking: ReadonlySet<string>
}

/**
 * B214 §2/§3 — the sentence under CONFIRMING PAYMENT.
 *
 * NO TIME IS PROMISED, and that is the point of B215 §4. This used to measure
 * the grace off the two timestamps the server sent and tell the student "it
 * shows here within {n} minutes … you can try again from {HH:MM}", which was
 * the canvas's own shape with the real figure substituted for its hardcoded
 * 15. Both halves are now gone.
 *
 * WHY THE TIME WENT. Naming a moment to retry is only honest if Buy comes
 * back at that moment, and it does not: Buy returns when the ATTEMPT IS
 * RESOLVED, by the sweep or by Check now, not when a clock passes. A student
 * who paid at T, closed the tab and came back at T+15 to a live Buy button
 * would be charged a second time for a handout that is never refunded. B215 §4
 * confirmed that case and ruled Buy stays hidden until the attempt actually
 * resolves — so the sentence stops implying otherwise.
 *
 * TIMES ARE RENDERED IN THE READER'S OWN ZONE. The server sends ISO-8601 with
 * an offset, so `toLocaleTimeString` puts it on the clock the student is
 * actually looking at — which is the one detail in this sentence they can
 * check against their phone.
 */
function confirmingLine(attempt: WireHandoutAttempt): string {
  const clock = (iso: string) =>
    new Date(iso).toLocaleTimeString("en-NG", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })

  /*
   * A SHORTER SENTENCE WHEN THE SERVER SENT NO CLOCK. `openedAt` is written on
   * create and nothing clears it, so this is unreachable today — but the
   * alternative is a student reading "You started paying at Invalid Date",
   * and a payment panel is the worst place to find that out.
   */
  if (attempt.openedAt === null) {
    return (
      `We are confirming your payment — ref ${attempt.ref}. ` +
      `If you paid, it shows here shortly, and we'll email you. ` +
      `If you didn't finish, this clears once we've checked with the bank, ` +
      `and Buy comes back.`
    )
  }

  return (
    `You started paying at ${clock(attempt.openedAt)} · ref ${attempt.ref}. ` +
    `If you paid, it shows here shortly, and we'll email you. ` +
    `You don't need to stay on this page. If you didn't finish, this clears ` +
    `once we've checked with the bank, and Buy comes back.`
  )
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
  onCheck,
  onReceipt,
  checking,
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

        {handouts.map((handout) => {
          /*
           * HOISTED so the narrowing survives into the click handler.
           * `handout.attempt` is a property of a mutable object as far as the
           * compiler is concerned, so a `?.state === "INITIATED"` guard does
           * not narrow it inside a closure — hence a local the guard can
           * actually refine.
           */
          const attempt = handout.attempt

          return (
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
                <div
                  style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}
                >
                  {subtitleOf(handout)}
                </div>

                {/*
                 * B214 §2 — CONFIRMING PAYMENT.
                 *
                 * The student has come back from the gateway, or closed the tab
                 * mid-payment. Design's answer was that those two are the SAME
                 * state: from the server's side they are one row and nothing can
                 * tell them apart, so there is no separate "you abandoned this"
                 * panel to draw.
                 *
                 * THE TIMES ARE THE SERVER'S; the sentence is assembled here from
                 * them. The read sends `openedAt` and `retryFrom` rather than a
                 * finished line, so the wording lives with the drawing — but the
                 * grace between those two timestamps is never re-derived here.
                 * See `confirmingLine()`.
                 */}
                {attempt?.state === "INITIATED" && (
                  <div
                    role="status"
                    style={{
                      marginTop: 8,
                      background: "var(--warn-bg)",
                      borderRadius: 10,
                      padding: "9px 11px",
                      fontSize: 12.5,
                      color: "var(--txt2)",
                      lineHeight: 1.5,
                    }}
                  >
                    <div
                      className="mono"
                      style={{
                        fontSize: 9.5,
                        letterSpacing: ".07em",
                        color: "var(--warn)",
                        fontWeight: 600,
                        marginBottom: 3,
                      }}
                    >
                      CONFIRMING PAYMENT
                    </div>
                    {confirmingLine(attempt)}
                  </div>
                )}

                {/*
                 * B214 §2 — PAYMENT DIDN'T GO THROUGH. "Nothing was taken" is the
                 * first thing it says, which is the point: a student whose card
                 * was refused needs to know the money is still theirs before they
                 * are asked to try again.
                 */}
                {attempt?.state === "FAILED" && (
                  <div
                    role="alert"
                    style={{
                      marginTop: 8,
                      background: "var(--neg-bg)",
                      borderRadius: 10,
                      padding: "9px 11px",
                      fontSize: 12.5,
                      color: "var(--txt2)",
                      lineHeight: 1.5,
                    }}
                  >
                    <div
                      className="mono"
                      style={{
                        fontSize: 9.5,
                        letterSpacing: ".07em",
                        color: "var(--neg)",
                        fontWeight: 600,
                        marginBottom: 3,
                      }}
                    >
                      PAYMENT DIDN&apos;T GO THROUGH
                    </div>
                    Nothing was taken. Ref {attempt.ref} if you contact support.
                    You can try again now.
                  </div>
                )}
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

                    {/*
                     * B214 §9 — A TEXT LINK, NOT A BUTTON, and before Read in
                     * the canvas's own order. Reading is what a student came
                     * for; the receipt is what they come back for once, so it
                     * takes the quieter treatment of the two.
                     */}
                    <button
                      type="button"
                      onClick={() => onReceipt(handout)}
                      style={{
                        border: 0,
                        background: "none",
                        color: "var(--accent)",
                        fontSize: 12.5,
                        cursor: "pointer",
                        padding: 0,
                      }}
                    >
                      Receipt
                    </button>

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
                ) : attempt?.state === "INITIATED" ? (
                  /*
                   * NO BUY BUTTON WHILE A PAYMENT IS OPEN, which is the point of
                   * §2: the money may already be in flight, and the server
                   * refuses a second attempt anyway. Offering Buy here would be
                   * a button whose only outcome is a refusal.
                   */
                  <button
                    type="button"
                    onClick={() => onCheck(attempt)}
                    disabled={checking.has(attempt.ref)}
                    style={{
                      border: "1px solid var(--line-strong)",
                      background: "var(--field)",
                      borderRadius: 10,
                      padding: "8px 13px",
                      fontSize: 13,
                      cursor: checking.has(attempt.ref) ? "default" : "pointer",
                    }}
                  >
                    {checking.has(attempt.ref)
                      ? "Checked just now"
                      : "Check now"}
                  </button>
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
                    {/*
                     * "Try again" AFTER A REFUSAL, the price otherwise — `buyL`
                     * in the canvas. A student whose card was just declined does
                     * not need the price again; they need to know the button
                     * still works.
                     */}
                    {handout.attempt?.state === "FAILED"
                      ? "Try again"
                      : `Buy · ${formatNaira(handout.priceMinor / 100)}`}
                  </button>
                )}
              </div>
            </div>
          )
        })}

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

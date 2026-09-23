"use client"

/**
 * The student home's "Recent activity" card, lifted from the bundle 45 canvas
 * (SA:375-387, fixture SA:1538-1543).
 *
 * Bundle 67 ruling 43 (README:1567-1568): "Recent activity = the student's
 * in-app notifications, newest 5, no new feed." That closes design request
 * D-18, and the second half of it is the part with teeth — this card adds no
 * endpoint, no query and no notification kind. It is a second VIEW of the
 * bell's own list, which the home page already holds
 * (learn/page.tsx, notificationsQueryOptions.mine(20)), so the card and the
 * bell can never be a request apart from each other.
 *
 * The rows' words are never authored here. Each row shows the notification's
 * own subject and its own relative time, exactly as the bell renders them —
 * `toNotice` in src/modules/learn/data/bell.ts is the single mapper for both.
 * A card that rewrote a notice would be a third producer of the same sentence.
 */

import { isUnread, toNotice } from "@/modules/learn/data/bell"
import {
  TableError,
  TableSkeleton,
} from "@/modules/learn/components/TableStates"
import type { WireNotification } from "@/services/notificationsApi"

/** Ruling 43: five. Not "about five", and not the bell's twenty. */
export const RECENT_ACTIVITY_LIMIT = 5

export type ActivityRow = {
  /** The notification's own subject. Never composed here. */
  text: string
  /** "Today · 08:00", "Yesterday", "28 Aug" — `noticeWhen`'s three forms. */
  when: string
  /** One of the three tones the fixture draws. See `activityDot`. */
  dot: string
}

/**
 * The 7px dot's tone.
 *
 * The fixture draws three tones — var(--accent), var(--series2), var(--txt4)
 * (SA:1539-1542) — against four invented rows that carry no topic, so neither
 * the ruling nor the drawing says which of a REAL student's notifications
 * takes which. Resolved by the brief's precedence rule, at "reuse a drawn
 * pattern on the same surface":
 *
 *  - var(--series2) is already what unread means on this exact surface. The
 *    bell's badge is a 7px round dot in that colour (LearnShell.tsx), and the
 *    home strip's "Unread" stat takes the same tone (learn/page.tsx). Same
 *    dot, same screen, same meaning — so unread is series2 here too.
 *  - var(--accent) is the surface's "this was addressed to you" tone, and
 *    ANNOUNCEMENT is the one kind the wire actually names: it is the topic the
 *    fan-out writes and the only one with its own badge beside the bell.
 *  - var(--txt4) is the surface's quiet tone (the "when" line below, the stat
 *    with no value), and takes everything the wire does not distinguish.
 *
 * Keying the whole of it on `topic` was considered and rejected on the data: a
 * student only ever receives ANNOUNCEMENT and null — MARKING is written to the
 * marker, ROLL_IMPORT to the registry — so a topic-only map would render two
 * of the three drawn tones and never the third.
 */
export function activityDot(n: WireNotification): string {
  if (isUnread(n)) return "var(--series2)"

  if (n.topic === "ANNOUNCEMENT") return "var(--accent)"

  return "var(--txt4)"
}

/**
 * The newest five of the reader's own notifications, newest first.
 *
 * Sorted on `id` descending rather than trusted to arrive that way, because
 * "newest 5" is the ruling and a card that took whatever order it was handed
 * would only accidentally obey it. That is the server's own ordering —
 * NotificationController::index() pages `orderByDesc('id')` — so this sort
 * agrees with the bell rather than reshuffling the same list a second way.
 */
export function toActivityRows(
  notifications: readonly WireNotification[]
): ActivityRow[] {
  return [...notifications]
    .sort((a, b) => b.id - a.id)
    .slice(0, RECENT_ACTIVITY_LIMIT)
    .map((n) => ({ ...toNotice(n), dot: activityDot(n) }))
}

/**
 * The skeleton's grid, mirroring the row above it: the dot's own 7px basis
 * and the text taking the rest.
 */
const SKELETON = "7px 1fr"

export function RecentActivity({
  rows,
  loading = false,
  failed = false,
  onRetry,
}: {
  rows: ActivityRow[]
  loading?: boolean
  failed?: boolean
  onRetry?: () => void
}) {
  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "18px 22px",
      }}
    >
      <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 2 }}>
        Recent activity
      </div>
      <div style={{ fontSize: 11.5, color: "var(--txt4)", marginBottom: 10 }}>
        Across your courses
      </div>

      {/* Q100, the rule the card beside this one in the same grid already
          obeys: loading and error replace the BODY only, never the heading
          and never the sub-line. A fetch still in flight, or one that failed,
          must not render as a card with no rows in it — on this card that
          reads as "nothing has happened on your courses", which is a claim
          about the student's week made by a network error. */}
      {loading && <TableSkeleton columns={SKELETON} />}
      {!loading && failed && <TableError onRetry={onRetry ?? (() => {})} />}

      {/* No empty state is drawn for this card (SA:375-387 draws the rows and
          nothing else). A student with no notifications yet gets the heading
          and its sub-line — honest emptiness, and the same treatment the
          Latest marks card takes for the same reason, rather than copy nobody
          wrote. Reported as a design gap. */}
      {!loading &&
        !failed &&
        rows.map((a, i) => (
          <div
            key={i}
            style={{
              display: "flex",
              gap: 10,
              padding: "8px 0",
              borderBottom: "1px solid var(--line)",
            }}
          >
            <div
              style={{
                width: 7,
                height: 7,
                borderRadius: 999,
                background: a.dot,
                marginTop: 5,
                flex: "0 0 7px",
              }}
            />
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 12.5,
                  color: "var(--txt2)",
                  lineHeight: 1.5,
                }}
              >
                {a.text}
              </div>
              <div
                style={{ fontSize: 10.5, color: "var(--txt4)", marginTop: 2 }}
              >
                {a.when}
              </div>
            </div>
          </div>
        ))}
    </div>
  )
}

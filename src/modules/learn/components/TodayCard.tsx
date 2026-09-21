"use client"

/**
 * The home page's one long "today" card, lifted from the bundle 43 canvas
 * (SA:270-298, README:437-441).
 *
 * Three lanes on one card — the paper closing today, the next live class, the
 * next graded discussion closing — split by dashed dividers rather than drawn
 * as three cards, because they are one question ("what does today ask of
 * me?") answered from three sources.
 *
 * The card decides nothing: which lane has anything to say is read in
 * src/modules/learn/data/today.ts, and a lane with nothing to say is simply
 * not passed. All three empty and the card is not drawn at all (D-21) — an
 * empty "today" card is furniture that claims a student has been told
 * something.
 */

import type { ReactNode } from "react"

import type {
  TodayCloses,
  TodayDue,
  TodayLive,
  TodaySegment,
} from "@/modules/learn/data/today"

/** Pill colour and ground per lane: [colour, background]. */
const TONE: Record<TodaySegment["tone"], [string, string]> = {
  neg: ["var(--neg)", "var(--neg-bg)"],
  accent: ["var(--accent)", "var(--accent-soft)"],
  warn: ["var(--warn)", "var(--warn-bg)"],
}

export function TodayCard({
  due,
  live,
  closes,
  onStart,
  onOpenThread,
}: {
  due: TodayDue | null
  live: TodayLive | null
  closes: TodayCloses | null
  /** Start or resume the paper. Carries the lane so it acts on its own ids. */
  onStart: (paper: TodayDue) => void
  onOpenThread: (threadId: string) => void
}) {
  const lanes: { lane: TodaySegment; body: ReactNode }[] = []

  if (due !== null) {
    lanes.push({
      lane: due,
      body:
        due.cta === undefined ? null : (
          <button
            type="button"
            // "Submitted ✓" is a state, not an offer: the canvas keeps the
            // control and takes the action off it. No ids, no handler — which
            // is also what a paper whose window has shut carries.
            disabled={
              due.paperId === undefined && due.resumeAttemptId === undefined
            }
            onClick={() => onStart(due)}
            style={{
              background: "var(--accent)",
              color: "#fff",
              border: "none",
              fontSize: 12,
              fontWeight: 500,
              fontFamily: "inherit",
              padding: "8px 16px",
              borderRadius: 9,
              cursor: "pointer",
              marginTop: 12,
            }}
          >
            {due.cta}
          </button>
        ),
    })
  }

  if (live !== null) {
    lanes.push({
      lane: live,
      body: (
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 12 }}>
          {live.note}
        </div>
      ),
    })
  }

  if (closes !== null) {
    lanes.push({
      lane: closes,
      body: (
        <button
          type="button"
          onClick={() => onOpenThread(closes.threadId)}
          style={{
            background: "transparent",
            border: "1px solid var(--line-strong)",
            color: "var(--txt2)",
            fontSize: 12,
            fontWeight: 500,
            fontFamily: "inherit",
            padding: "8px 16px",
            borderRadius: 9,
            cursor: "pointer",
            marginTop: 12,
          }}
        >
          Open thread
        </button>
      ),
    })
  }

  if (lanes.length === 0) return null

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        display: "grid",
        // The canvas's three columns, minus the ones with nothing in them:
        // a lane that drops takes its column with it rather than leaving a
        // third of the card blank.
        gridTemplateColumns: `repeat(${lanes.length}, 1fr)`,
      }}
    >
      {lanes.map(({ lane, body }, i) => {
        const [colour, ground] = TONE[lane.tone]

        return (
          <div
            key={lane.pill}
            style={{
              padding: "18px 20px",
              // The dashed rule SEPARATES lanes, so the last one has nothing
              // to be separated from.
              ...(i < lanes.length - 1
                ? { borderRight: "1.5px dashed var(--line-strong)" }
                : {}),
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span
                className="learn-mono"
                style={{
                  fontSize: 9.5,
                  letterSpacing: ".08em",
                  color: colour,
                  background: ground,
                  padding: "3px 9px",
                  borderRadius: 999,
                }}
              >
                {lane.pill}
              </span>

              {lane.mono !== "" && (
                <span
                  className="learn-mono"
                  style={{
                    marginLeft: "auto",
                    fontSize: 11,
                    color: "var(--txt4)",
                  }}
                >
                  {lane.mono}
                </span>
              )}
            </div>

            <div style={{ fontSize: 14, fontWeight: 600, marginTop: 10 }}>
              {lane.title}
            </div>

            {lane.meta !== "" && (
              <div
                style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 3 }}
              >
                {lane.meta}
              </div>
            )}

            {body}
          </div>
        )
      })}
    </div>
  )
}

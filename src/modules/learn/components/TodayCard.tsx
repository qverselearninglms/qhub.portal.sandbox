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
 * not passed. All three empty and the card is still drawn, carrying one
 * sentence (README:1568-1569) — the ruling corrects D-21, which withheld the
 * card entirely: a day that asks nothing of a student is a fact worth
 * stating, and a hole where the card was states it to nobody.
 *
 * That sentence is a CLAIM about the three sources, so it waits for them:
 * `sourcesAnswered` is false while any of the three is still in flight or
 * has failed, and then nothing is drawn rather than "nothing is scheduled"
 * — the same rule the home strip's stats already obey one screen up
 * (learn/page.tsx:1302-1305). Three empty lanes and three unanswered ones
 * look identical from in here; only the caller knows which it is.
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
  sourcesAnswered,
  onStart,
  onOpenThread,
}: {
  due: TodayDue | null
  live: TodayLive | null
  closes: TodayCloses | null
  /**
   * Have all three sources answered? Only then may the all-empty sentence be
   * stated: a null lane is either "nothing there" or "not asked yet", and the
   * second one is not a quiet day.
   */
  sourcesAnswered: boolean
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

  // Nothing in any of the three sources. The card keeps its ground and says
  // so once (README:1568-1569), in the canvas's muted body treatment
  // (12.5px / var(--txt3), SA:399): no pill, because there is no lane to
  // name, and no dashed rule, because there is nothing to separate.
  //
  // Unless the sources have not answered — then the day is unknown, not
  // clear, and the card withholds rather than asserting a quiet day over a
  // paper that may well be due tonight.
  if (lanes.length === 0) {
    if (!sourcesAnswered) {
      return null
    }

    return (
      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          boxShadow: "var(--shadow-card)",
        }}
      >
        <div
          style={{
            padding: "18px 20px",
            fontSize: 12.5,
            color: "var(--txt3)",
          }}
        >
          Nothing scheduled today — your week is on the calendar.
        </div>
      </div>
    )
  }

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

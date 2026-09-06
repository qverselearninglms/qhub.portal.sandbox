"use client"

import { useState } from "react"

import { JoinLiveClass } from "@/modules/learn/components/JoinLiveClass"
import type { RoomStage } from "@/modules/learn/components/LiveRoom"
import { LiveRoom } from "@/modules/learn/components/LiveRoom"
import { KIND_ICON, KIND_TONE } from "@/modules/learn/types"

/**
 * Live classes, lifted from the bundle 25 canvas.
 *
 * Four states in one list, and the distinctions carry weight: a recording is
 * not attendance, and a class you can see is not always one you can join yet.
 */

export type LiveClass = {
  title: string
  meta: string
  badge: "LIVE NOW" | "UPCOMING" | "PRESENT" | "ABSENT"
  /** Present when there is a join, even if it is not open yet. */
  join?: { label: string; open: boolean }
  /** A past class with a recording to watch. */
  recording?: boolean
  /**
   * What the room's own header shows. Both optional and both degrade to
   * nothing: the row's `meta` line is prose and parsing a course code out of
   * it would be reading a sentence as data.
   */
  course?: string
  lecturer?: string
}

const BADGE_TONE: Record<LiveClass["badge"], [string, string]> = {
  "LIVE NOW": ["var(--neg)", "var(--neg-bg)"],
  UPCOMING: ["var(--accent)", "var(--accent-soft)"],
  PRESENT: ["var(--accent)", "var(--accent-soft)"],
  ABSENT: ["var(--neg)", "var(--neg-bg)"],
}

export function LiveClasses({
  classes,
  attendancePercent,
  attendanceNote,
  onWatchRecording,
  matric,
  onLeft,
}: {
  classes: LiveClass[]
  attendancePercent: number
  /** "9 of 11 classes · the register feeds this figure" */
  attendanceNote: string
  /** Bundle 31: opens the media library, and the open is logged. */
  onWatchRecording: (title: string) => void
  /** The identity the room shows. Not editable — that is the whole point. */
  matric: string
  /** Called on leaving with the minutes in the room, for the bell receipt. */
  onLeft: (minutes: number) => void
}) {
  const [joining, setJoining] = useState<string | null>(null)
  // Null means the join dialog; a stage means the room has been entered.
  const [stage, setStage] = useState<RoomStage | null>(null)

  // What the room shows about the class being joined. The presenter and the
  // course come off the row the student tapped; the minutes come from the
  // server once the session is live, and there is nothing to read them from
  // until the credentials land, so the room opens at zero rather than at an
  // invented figure.
  const joined = classes.find((c) => c.title === joining) ?? null
  const courseCode = joined?.course ?? ""
  const presenter = joined?.lecturer ?? ""
  const minutes = 0

  const [tileBg, tileTone] = KIND_TONE.live

  return (
    <>
      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          boxShadow: "var(--shadow-card)",
          padding: "20px 22px",
        }}
      >
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 2 }}>
          Live classes
        </div>
        {/* The two rules that decide whether a class counts, said before the
            list rather than discovered afterwards. */}
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginBottom: 12 }}>
          Runs here in Qverse · the room opens 15 minutes before · you count
          present after 10 minutes in the room
        </div>

        {classes.map((l, i) => {
          const [tone, background] = BADGE_TONE[l.badge]

          return (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 13,
                padding: "12px 0",
                borderBottom: "1px solid var(--line)",
              }}
            >
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  background: tileBg,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flex: "0 0 34px",
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke={tileTone}
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d={KIND_ICON.live} />
                </svg>
              </div>

              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 500 }}>{l.title}</div>
                <div
                  style={{
                    fontSize: 11.5,
                    color: "var(--txt4)",
                    marginTop: 2,
                  }}
                >
                  {l.meta}
                </div>
              </div>

              {/* A join that is not open yet is shown, not hidden: knowing it
                  opens at 09:45 is the answer to "can I get in?". */}
              {l.join !== undefined &&
                (l.join.open ? (
                  <button
                    type="button"
                    onClick={() => setJoining(l.title)}
                    style={{
                      background: "var(--accent)",
                      color: "#fff",
                      fontSize: 12,
                      fontWeight: 500,
                      fontFamily: "inherit",
                      border: "none",
                      padding: "8px 15px",
                      borderRadius: 9,
                      cursor: "pointer",
                    }}
                  >
                    {l.join.label}
                  </button>
                ) : (
                  <div
                    style={{
                      border: "1px solid var(--line-strong)",
                      color: "var(--txt4)",
                      fontSize: 12,
                      fontWeight: 500,
                      padding: "8px 15px",
                      borderRadius: 9,
                    }}
                  >
                    {l.join.label}
                  </div>
                ))}

              {/* Bundle 31 gave this an action, so it is a real button now:
                  it opens the media library, and the open is logged. */}
              {l.recording === true && (
                <button
                  type="button"
                  onClick={() => onWatchRecording(l.title)}
                  style={{
                    border: "1px solid var(--line-strong)",
                    color: "var(--txt2)",
                    fontSize: 12,
                    fontWeight: 500,
                    padding: "8px 15px",
                    borderRadius: 9,
                    cursor: "pointer",
                    background: "transparent",
                    fontFamily: "inherit",
                  }}
                >
                  Watch recording
                </button>
              )}

              <span
                className="learn-mono"
                style={{
                  fontSize: 9.5,
                  letterSpacing: ".07em",
                  padding: "4px 10px",
                  borderRadius: 999,
                  color: tone,
                  background,
                }}
              >
                {l.badge}
              </span>
            </div>
          )
        })}

        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 10,
            marginTop: 14,
            background: "var(--panel)",
            borderRadius: 12,
            padding: "12px 16px",
          }}
        >
          <div style={{ fontSize: 12.5, color: "var(--txt2)" }}>
            Your attendance this semester
          </div>
          <div
            className="learn-mono"
            style={{
              marginLeft: "auto",
              fontSize: 14,
              fontWeight: 600,
              color: "var(--accent)",
            }}
          >
            {attendancePercent}%
          </div>
          <div style={{ fontSize: 11, color: "var(--txt4)" }}>
            {attendanceNote}
          </div>
        </div>
      </div>

      {/* The dialog and the room are alternatives, never stacked: entering
          the room replaces the dialog rather than sitting on top of it. */}
      {joining !== null && stage === null && (
        <JoinLiveClass
          title={joining}
          onContinue={() => setStage("wait")}
          onClose={() => setJoining(null)}
        />
      )}

      {joining !== null && stage !== null && (
        <LiveRoom
          title={joining}
          stage={stage}
          courseCode={courseCode}
          matric={matric}
          presenter={presenter}
          minutes={minutes}
          onLeave={() => {
            const held = minutes
            setJoining(null)
            setStage(null)
            // The receipt names the minutes, because the whole reason the
            // class runs here is that the minutes are ours to name.
            onLeft(held)
          }}
        />
      )}
    </>
  )
}

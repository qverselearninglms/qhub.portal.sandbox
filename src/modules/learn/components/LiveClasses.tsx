"use client"

import { useState } from "react"

import {
  JoinLiveClass,
  ROOM_FAILED,
} from "@/modules/learn/components/JoinLiveClass"
import { LiveRoom } from "@/modules/learn/components/LiveRoom"
import { useLiveRoom } from "@/modules/learn/useLiveRoom"
import {
  TableError,
  TableSkeleton,
} from "@/modules/learn/components/TableStates"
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
  /**
   * The em dash is Q99's unmeasured face: a class swept with no evidence
   * has no verdict, and ABSENT would be one the student never earned.
   */
  badge: "LIVE NOW" | "UPCOMING" | "PRESENT" | "ABSENT" | "EXCUSED" | "—"
  /** Present when there is a join, even if it is not open yet. */
  join?: { label: string; open: boolean }
  /** A past class with a recording to watch. */
  recording?: boolean
  /** The live session's uuid. Absent on a row with no room to enter. */
  sessionId?: string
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
  // The register's own chip, lifted from where it is drawn (IP:2843):
  // excused is neither attendance nor a class missed, and it wears the
  // warn pair on the lecturer's screen.
  EXCUSED: ["var(--warn)", "var(--warn-bg)"],
  // Not a verdict at all. The neutral pill this app already draws for a
  // row that has nothing to claim (SA:1682, the closed discussion).
  "—": ["var(--txt4)", "var(--panel)"],
}

/**
 * The skeleton's grid, on the row it stands in for: the kind tile's 34px, the
 * title and its meta line, then the badge's pill.
 */
const SKELETON = "34px 1fr 76px"

export function LiveClasses({
  classes,
  attendancePercent,
  attendanceNote,
  onWatchRecording,
  onOpenLecture,
  matric,
  onLeft,
  onRoomUnavailable,
  loading = false,
  failed = false,
  onRetry,
}: {
  classes: LiveClass[]
  /**
   * Q99: null is not zero. A semester with no register taken has measured
   * nothing, and a nought here is a figure the institution never computed.
   */
  attendancePercent: number | null
  /** "9 of 11 classes · the register feeds this figure" */
  attendanceNote: string
  /** Bundle 31: opens the media library, and the open is logged. */
  onWatchRecording: (title: string) => void
  /**
   * Open one lecture at its own address — B125 §1's "tapping a lecture
   * navigates to the route, and Back returns to the list".
   *
   * Optional, so the list renders unchanged anywhere that has no router to
   * hand; a row with no `sessionId` is never openable either way, because
   * there is no address to open.
   */
  onOpenLecture?: (sessionId: string) => void
  /** The identity the room shows. Not editable — that is the whole point. */
  matric: string
  /**
   * Called on leaving, for the bell receipt. Q107 took the minutes off it:
   * the figure this side holds is the browser's, and a receipt is exactly
   * where a number gets believed.
   */
  onLeft: (receipt: string) => void
  /** Called when the room refused to open, with the sentence to show. */
  onRoomUnavailable: (reason: string) => void
  loading?: boolean
  /** The SCHEDULE could not be read. Not the room — that is `roomFailed`. */
  failed?: boolean
  onRetry?: () => void
}) {
  // The title of the class whose join dialog is open. The room itself is the
  // hook's business — it owns the connection, so it owns the stage.
  const [joining, setJoining] = useState<string | null>(null)
  // Q103: the dialog stays up and says so, rather than closing on a student
  // who pressed Continue and watched nothing happen. Named for the ROOM: the
  // `failed` prop is the schedule's own fetch, and the two are different
  // failures with different copy.
  const [roomFailed, setRoomFailed] = useState(false)
  const room = useLiveRoom()

  const joined = classes.find((c) => c.title === joining) ?? null
  const courseCode = joined?.course ?? ""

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

        {/* Q100. Loading and error replace the LIST only — the header, the
            two rules and the attendance strip stay, exactly as they do for
            Q105's empty state. A schedule that has not arrived, or could not
            be read, must not say no classes are scheduled. */}
        {loading && <TableSkeleton columns={SKELETON} />}
        {!loading && failed && <TableError onRetry={onRetry ?? (() => {})} />}

        {/* Q105. The header, the two rules and the attendance strip all stay:
            what is missing is the schedule, not the page. */}
        {!loading && !failed && classes.length === 0 && (
          <div
            style={{
              padding: "24px 4px",
              textAlign: "center",
              fontSize: 13,
              color: "var(--txt4)",
            }}
          >
            No classes are scheduled — when a lecturer schedules one, it appears
            here and the room opens 15 minutes before it starts.
          </div>
        )}

        {!loading &&
          !failed &&
          classes.map((l, i) => {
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
                  {/*
                    THE TITLE IS THE TAP TARGET, not the whole row. The row
                    already carries up to three controls — Join, Watch
                    recording, the badge — and making the container clickable
                    would put a navigation under all of them, so a missed tap
                    on Join would leave the class instead of entering it.
                    B125 §1 asks for "tapping a lecture"; this is the lecture.

                    A <button> and not a <div onClick>: it is reachable by
                    keyboard and announced as an action, and the UA chrome is
                    reset so the row looks exactly as it did.
                  */}
                  {l.sessionId !== undefined && onOpenLecture !== undefined ? (
                    <button
                      type="button"
                      onClick={() => onOpenLecture(l.sessionId as string)}
                      style={{
                        background: "none",
                        border: "none",
                        padding: 0,
                        margin: 0,
                        font: "inherit",
                        fontSize: 13.5,
                        fontWeight: 500,
                        color: "inherit",
                        textAlign: "left",
                        cursor: "pointer",
                      }}
                    >
                      {l.title}
                    </button>
                  ) : (
                    <div style={{ fontSize: 13.5, fontWeight: 500 }}>
                      {l.title}
                    </div>
                  )}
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
              // Q99: the em dash goes in --txt4, so an unmeasured semester
              // does not wear the accent a real figure earns.
              color:
                attendancePercent === null ? "var(--txt4)" : "var(--accent)",
            }}
          >
            {attendancePercent === null ? "—" : `${attendancePercent}%`}
          </div>
          <div style={{ fontSize: 11, color: "var(--txt4)" }}>
            {attendanceNote}
          </div>
        </div>
      </div>

      {/* The dialog and the room are alternatives, never stacked: entering
          the room replaces the dialog rather than sitting on top of it. */}
      {joining !== null && room.stage === null && (
        <JoinLiveClass
          title={joining}
          failed={roomFailed}
          onContinue={() => {
            // The row carries the session's id; without one there is no room
            // to enter, and the dialog simply closes rather than opening an
            // empty one.
            if (joined?.sessionId === undefined) {
              setJoining(null)

              return
            }

            setRoomFailed(false)

            void room.enter(joined.sessionId).then(() => {
              // Q103. The dialog holds and shows the panel — the student is
              // told inside the surface they are already looking at, and
              // Continue becomes the retry the copy asks them to make. The
              // bell gets the same sentence, so the answer survives closing
              // the dialog.
              //
              // The server's own reason is deliberately not shown. It is
              // either an SDK error code or a 503 body, and neither belongs
              // in front of a student who cannot act on it.
              if (room.errorRef.current !== null) {
                // The bell gets the sentence once. Retrying a room that is
                // still broken is the copy's own instruction, and it must not
                // cost a line in the bell each time.
                if (!roomFailed) onRoomUnavailable(ROOM_FAILED)
                setRoomFailed(true)
              }
            })
          }}
          onClose={() => {
            setJoining(null)
            setRoomFailed(false)
          }}
        />
      )}

      {joining !== null && room.stage !== null && (
        <LiveRoom
          title={joining}
          stage={room.stage}
          courseCode={courseCode}
          matric={matric}
          // The name the SERVER put on the ticket, when it had one. The prop
          // that used to feed this was a fixture's idea of a lecturer.
          presenter={room.hostName}
          minutes={room.minutes}
          hostVideoOn={room.hostVideoOn}
          audioBlocked={room.audioBlocked}
          onEnableAudio={room.enableAudio}
          playerRef={room.playerRef}
          onLeave={() => {
            void room.leave().then(() => {
              setJoining(null)
              // Q107: no browser minutes on the receipt. The ledger closes
              // the interval from the server's own clock and the sweep
              // decides what it was worth, so the receipt says that is
              // happening rather than quoting a figure that may not survive
              // it.
              onLeft(
                "Left the class — the register has your time in the room · your attendance is finalised when the class ends"
              )
            })
          }}
        />
      )}
    </>
  )
}

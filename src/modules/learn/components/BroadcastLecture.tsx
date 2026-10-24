"use client"

import { clockInZone, dayTimeWat } from "@/lib/datetime"
import {
  attendanceLine,
  attendancePromise,
  byline,
  catchUp,
  endedAtLine,
  ENDED_PROCESSING,
  headerFor,
  MISSED_TITLE,
  missedBody,
  NO_JUMP_POINTS,
  NO_REGISTER_LINE,
  NOT_AVAILABLE,
  notStartedYet,
  recordingUnavailable,
  WAITING_CARD,
  watchedSoFar,
} from "@/modules/learn/data/broadcastCopy"
import { broadcastView } from "@/modules/learn/data/broadcastSession"
import type { WireStudentSession } from "@/services/liveApi"

/**
 * ONE BROADCAST LECTURE, AS ONE STUDENT SEES IT — B86 2a–2e, S10.9.
 *
 * Lifted from `qhub_handoff/b126/Broadcast Lectures.dc.html`, frames 2a
 * (L73-79), 2b (L82-99), 2c (L102-110), 2d (L113-123), 2e (L128-143) and 2f's
 * ended variants. Every sentence comes from `broadcastCopy`, which pins each
 * to its canvas line; nothing here composes copy.
 *
 * WHICH SCREEN is `broadcastView`'s answer, not this component's — the
 * derivation has three branches B126 §2 rules individually and is tested
 * separately. This renders what it is told.
 *
 * ===================================================================
 * WHAT THIS DELIBERATELY DOES NOT DRAW
 * ===================================================================
 * The canvas's 2b carries a player, a question composer and a vote list, and
 * 2d carries a scrubber with answered-question jump points. Those are the
 * LIVE ROOM and the RECORDING PLAYER, which already exist (`LiveRoom.tsx`)
 * or need a provider this build has no credentials for in every environment.
 *
 * What is here is the frame every state shares — the header, the state's own
 * sentences and the attendance card — plus the two states that are ENTIRELY
 * text: 2a's waiting screen and 2e's unavailable one. A player dropped into
 * the live and missed frames is a separate slice against a real stream; the
 * copy around it is settled and lifted now so that slice is a player and not
 * a player plus five revisions of wording.
 */

const SHELL: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 12,
}

const CARD: React.CSSProperties = {
  background: "var(--card)",
  borderRadius: 16,
  boxShadow: "var(--shadow-card)",
  padding: "12px 14px",
}

const EYEBROW: React.CSSProperties = {
  fontFamily: "var(--mono, monospace)",
  fontSize: 10.5,
  letterSpacing: ".08em",
  color: "var(--txt3)",
}

/** The dark block the canvas puts the state's headline in (L107, L133, L140). */
const BANNER: React.CSSProperties = {
  background: "#0B0F15",
  color: "#fff",
  borderRadius: 16,
  padding: "22px 26px",
  display: "flex",
  flexDirection: "column",
  gap: 6,
  textAlign: "center",
}

export type BroadcastLectureProps = {
  session: WireStudentSession
  /** The caller owns the tick, as `toLiveClass` does — see data/live.ts:81. */
  now: number
  onBack: () => void
}

export function BroadcastLecture({
  session,
  now,
  onBack,
}: BroadcastLectureProps) {
  const view = broadcastView(session, now)
  const { attendance, recording } = session

  const failed = recording.state === "FAILED"
  const card =
    view.card === null
      ? null
      : attendanceLine(
          view.card,
          attendance.minutes,
          attendance.neededMinutes,
          attendance.presentAt === null
            ? null
            : (clockInZone(attendance.presentAt, session.timezone).split(
                " "
              )[0] ?? null),
          session.courseCode,
          failed
        )

  return (
    <div style={SHELL}>
      <div>
        <div style={{ fontSize: 15, fontWeight: 600 }}>
          {headerFor(view.screen)}
        </div>
        <div style={{ fontSize: 11.5, color: "var(--txt3)" }}>
          {[session.courseCode, session.title]
            .filter((p): p is string => p !== null && p !== "")
            .join(" · ")}
        </div>
      </div>

      {view.screen === "waiting" && <Waiting session={session} />}

      {view.screen === "live" && (
        <div style={BANNER}>
          <div style={{ ...EYEBROW, color: "rgba(255,255,255,.6)" }}>LIVE</div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>
            {watchedSoFar(attendance.minutes, attendance.neededMinutes)}
          </div>
        </div>
      )}

      {view.screen === "ended" && (
        <div style={BANNER}>
          {session.endedAt !== null && (
            <div style={{ ...EYEBROW, color: "rgba(255,255,255,.6)" }}>
              {endedAtLine(
                clockInZone(session.endedAt, session.timezone).split(" ")[0] ??
                  ""
              )}
            </div>
          )}
          <div style={{ fontSize: 16, fontWeight: 600 }}>
            {ENDED_PROCESSING.title}
          </div>
          <div
            style={{
              fontSize: 12,
              color: "rgba(255,255,255,.75)",
              lineHeight: 1.5,
            }}
          >
            {ENDED_PROCESSING.body}
          </div>
        </div>
      )}

      {view.screen === "missed" && (
        <div style={CARD}>
          <div style={{ fontSize: 15, fontWeight: 600 }}>{MISSED_TITLE}</div>
          <div
            style={{
              fontSize: 12,
              color: "var(--txt2)",
              marginTop: 4,
              lineHeight: 1.5,
            }}
          >
            {missedBody(
              session.startsAt === null
                ? "this lecture"
                : dayTimeWat(session.startsAt)
            )}
          </div>
        </div>
      )}

      {view.screen === "unavailable" && <Unavailable session={session} />}

      {/*
        The attendance card, which 2c and 2e BOTH carry — B125 §5 keeps it on
        the failed screen precisely so "Your attendance isn't affected." has
        something true to sit beside.
      */}
      {card !== null && (
        <div style={CARD}>
          <div
            style={{ fontSize: 14, fontWeight: 600, color: "var(--accent)" }}
          >
            {card.title}
          </div>
          {card.body !== "" && (
            <div style={{ fontSize: 12, color: "var(--txt2)", marginTop: 4 }}>
              {card.body}
            </div>
          )}
        </div>
      )}

      {/* No card AND no register: the line replaces it (canvas 2f). */}
      {view.card === "none" && (
        <div style={{ ...CARD, fontSize: 13, color: "var(--txt2)" }}>
          {NO_REGISTER_LINE}
        </div>
      )}

      <button
        type="button"
        onClick={onBack}
        style={{
          alignSelf: "flex-start",
          background: "none",
          border: "none",
          padding: 0,
          font: "inherit",
          fontSize: 13,
          color: "var(--accent)",
          cursor: "pointer",
        }}
      >
        Back to Live classes
      </button>
    </div>
  )
}

/** 2a — canvas L73-79. Entirely text, so it is lifted whole. */
function Waiting({ session }: { session: WireStudentSession }) {
  const starts =
    session.startsAt === null
      ? ""
      : clockInZone(session.startsAt, session.timezone)

  return (
    <>
      <div style={BANNER}>
        {starts !== "" && (
          <div style={{ ...EYEBROW, color: "rgba(255,255,255,.6)" }}>
            STARTS {starts}
          </div>
        )}
        <div style={{ fontSize: 13, lineHeight: 1.5 }}>
          {notStartedYet(session.lecturer.short)}
        </div>
      </div>

      <div style={CARD}>
        <div style={{ fontSize: 12, color: "var(--txt3)" }}>
          {byline(
            session.lecturer.full,
            session.mode === "BROADCAST",
            session.enrolled
          )}
        </div>
      </div>

      {WAITING_CARD.map((promise) => (
        <div key={promise.title} style={CARD}>
          <div style={{ fontSize: 12.5, fontWeight: 600 }}>{promise.title}</div>
          <div
            style={{
              fontSize: 12,
              color: "var(--txt2)",
              marginTop: 4,
              lineHeight: 1.5,
            }}
          >
            {promise.body}
          </div>
        </div>
      ))}

      <div style={CARD}>
        <div style={{ fontSize: 12.5, fontWeight: 600 }}>Attendance</div>
        <div
          style={{
            fontSize: 12,
            color: "var(--txt2)",
            marginTop: 4,
            lineHeight: 1.5,
          }}
        >
          {attendancePromise(session.attendance.neededMinutes)}
        </div>
      </div>
    </>
  )
}

/** 2e — canvas L128-143, the same title and body on either ending. */
function Unavailable({ session }: { session: WireStudentSession }) {
  const { title, body } = recordingUnavailable(session.lecturer.short)
  // The Missed ending adds the catch-up ask; the Ended one does not, because
  // the student was there (canvas L134 is on the Missed phone only).
  const missed = session.attendance.verdict === "ABSENT"

  return (
    <>
      <div style={BANNER}>
        {session.endedAt !== null && (
          <div style={{ ...EYEBROW, color: "rgba(255,255,255,.6)" }}>
            {endedAtLine(
              clockInZone(session.endedAt, session.timezone).split(" ")[0] ?? ""
            )}
          </div>
        )}
        <div style={{ fontSize: 16, fontWeight: 600 }}>{title}</div>
        <div
          style={{
            fontSize: 12,
            color: "rgba(255,255,255,.75)",
            lineHeight: 1.5,
          }}
        >
          {body}
        </div>
      </div>

      {missed && (
        <div
          style={{
            background: "var(--warn-bg)",
            borderRadius: 14,
            padding: "12px 14px",
            fontSize: 12,
            lineHeight: 1.5,
          }}
        >
          {catchUp(session.lecturer.short)}
        </div>
      )}

      <div style={{ ...CARD, fontSize: 11, color: "var(--txt4)" }}>
        {NO_JUMP_POINTS}
      </div>
    </>
  )
}

/** B125 §1's refusal — a page with a way back, never a blank screen. */
export function LectureNotAvailable({ onBack }: { onBack: () => void }) {
  return (
    <div style={{ ...SHELL, maxWidth: 420 }}>
      <div style={EYEBROW}>NOT AVAILABLE</div>
      <div style={{ fontSize: 17, fontWeight: 600 }}>{NOT_AVAILABLE.title}</div>
      <div style={{ fontSize: 13, color: "var(--txt2)", lineHeight: 1.5 }}>
        {NOT_AVAILABLE.body}
      </div>
      <button
        type="button"
        onClick={onBack}
        style={{
          alignSelf: "flex-start",
          background: "var(--accent)",
          color: "#fff",
          fontSize: 13,
          fontWeight: 500,
          padding: "10px 16px",
          borderRadius: 10,
          border: "none",
          cursor: "pointer",
        }}
      >
        {NOT_AVAILABLE.action}
      </button>
    </div>
  )
}

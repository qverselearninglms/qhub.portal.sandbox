"use client"

import { useEscape } from "@/modules/learn/useEscape"

/**
 * The join confirmation for a live class, lifted from the bundle 25 canvas and
 * corrected to the bundle 67 redraw (ruling 42, README:1550-1554; SA:1221).
 *
 * The class runs here, and the dialog says the two things that decide whether
 * a student is marked present: they appear under their matric number and
 * cannot rename themselves out of it, and the ten minutes is counted from
 * inside the room. Neither is recoverable once the class has ended, which is
 * why they are said before rather than after.
 *
 * Ruling 42 strikes the residual clause that named the old meeting client: it
 * described a migration no student ever saw, and both facts that decide
 * attendance survive without it. Where the ruling's prose gloss and the canvas
 * order the sentence differently, the canvas line is the copy of record.
 */
/**
 * Q103: the one sentence the room is allowed to say about its own failure.
 *
 * It is fixed rather than the server's message on purpose. The two things a
 * student needs are that this is not theirs to fix and that somebody who can
 * fix it knows — and neither of those is in a stack trace, a 503 body, or an
 * SDK error code. It is exported because the bell receipt is the same
 * sentence, and two copies of a sentence drift.
 */
export const ROOM_FAILED =
  "The room couldn't open — this isn't about your connection or your account. " +
  "Your lecturer has been told; check back in a few minutes."

export function JoinLiveClass({
  title,
  failed = false,
  onContinue,
  onClose,
}: {
  title: string
  /**
   * The room refused to open. The dialog stays up and says so rather than
   * closing on a student who pressed Continue and watched nothing happen.
   */
  failed?: boolean
  /** Enters the room — the class is held in Qverse, so nothing hands off. */
  onContinue: () => void
  onClose: () => void
}) {
  useEscape(onClose)

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 70,
        background: "rgba(10,14,20,.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        role="dialog"
        aria-label="Joining the live class"
        onClick={(e) => e.stopPropagation()}
        // Defence in depth, and deliberately NOT claimed as bundle 65 #8
        // (README:1419): that ruling is about controls, and this is a
        // role="dialog" container with no tabIndex and no action of its own.
        // Nothing dismisses this dialog from the keyboard today — the
        // backdrop above carries onClick and no key handler, and Enter or
        // Space on Continue (a real <button>) already arrives here as a
        // bubbling click that the onClick above stops. The twin costs
        // nothing and keeps the guard honest if the backdrop ever listens
        // for keys. No preventDefault: a container must not swallow the
        // activation of the control inside it. Escape is left out on purpose
        // — it has to reach the document listener useEscape installs, or
        // this dialog stops closing on it.
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") e.stopPropagation()
        }}
        style={{
          width: 460,
          maxWidth: "calc(94vw / var(--zoom, 1))",
          background: "var(--surface-solid)",
          borderRadius: 20,
          boxShadow: "var(--shadow-pop)",
          padding: "26px 28px",
          color: "var(--txt)",
          textAlign: "center",
        }}
      >
        <div
          style={{
            width: 52,
            height: 52,
            borderRadius: 999,
            background: "var(--accent-soft)",
            margin: "0 auto 14px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="var(--accent)"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M23 7l-7 5 7 5V7zM14 5H3a2 2 0 00-2 2v10a2 2 0 002 2h11a2 2 0 002-2V7a2 2 0 00-2-2z" />
          </svg>
        </div>

        <div style={{ fontSize: 16, fontWeight: 600 }}>Joining — {title}</div>

        <div
          style={{
            fontSize: 12.5,
            color: "var(--txt3)",
            margin: "10px auto 0",
            maxWidth: 340,
            lineHeight: 1.6,
          }}
        >
          The class runs right here in Qverse — you join under your matric
          number, no renaming. Attendance counts after{" "}
          <b>10 minutes in the room</b> and is recorded automatically.
        </div>

        {/* The canvas keeps Continue below this panel rather than removing
            it, and that is the right shape: "check back in a few minutes" is
            an instruction to try again, and a dialog whose only exit is the
            backdrop is a dead end. */}
        {failed && (
          <div
            role="alert"
            style={{
              marginTop: 14,
              padding: "12px 16px",
              borderRadius: 11,
              background: "var(--neg-bg)",
              fontSize: 12.5,
              color: "var(--neg)",
              lineHeight: 1.55,
            }}
          >
            {ROOM_FAILED}
          </div>
        )}

        <button
          type="button"
          onClick={onContinue}
          style={{
            display: "inline-block",
            background: "var(--accent)",
            color: "#fff",
            fontSize: 13,
            fontWeight: 500,
            padding: "10px 22px",
            borderRadius: 11,
            cursor: "pointer",
            marginTop: 18,
            border: "none",
            fontFamily: "inherit",
          }}
        >
          Continue
        </button>
      </div>
    </div>
  )
}

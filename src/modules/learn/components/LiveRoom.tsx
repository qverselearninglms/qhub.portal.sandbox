"use client"

/**
 * The live class, running inside Qverse.
 *
 * Lifted from the bundle 43 canvas. It replaces a dialog that used to hand the
 * student off to the Zoom client, and the reason it exists is attendance: a
 * class we own gives a presence signal we observed, rather than a report we
 * reconcile afterwards against display names a student can change.
 *
 * The room is dark in BOTH themes. Every colour below is a literal from the
 * canvas rather than a token, deliberately — a room does not follow the app's
 * light mode. The one exception is the Leave control, which the canvas draws
 * with `var(--neg)`, so it does change with the theme.
 */

export type RoomStage = "wait" | "live" | "lost" | "ended"

const DIM = "rgba(232,236,242,.6)"
const MUTED = "rgba(232,236,242,.55)"
const HAIRLINE = "rgba(255,255,255,.09)"

const DOT: Record<RoomStage, string> = {
  wait: "rgba(232,236,242,.35)",
  live: "#4C9F70",
  lost: "#E8A13C",
  ended: "rgba(232,236,242,.35)",
}

const BODY: React.CSSProperties = {
  fontSize: 12.5,
  color: DIM,
  marginTop: 8,
  lineHeight: 1.6,
}

const PANEL: React.CSSProperties = { textAlign: "center", maxWidth: 380 }

export function LiveRoom({
  title,
  stage,
  courseCode,
  matric,
  presenter,
  minutes,
  onLeave,
  hostVideoOn,
  audioBlocked,
  onEnableAudio,
  playerRef,
}: {
  title: string
  stage: RoomStage
  courseCode: string
  /** The identity the room shows. It is not editable — that is the point. */
  matric: string
  /**
   * The host's name, or empty when the ticket did not carry one.
   *
   * Empty is a real case rather than a bug: the tag then reads the role alone
   * and the avatar an em dash, because an invented lecturer must never reach
   * a student.
   */
  presenter: string
  /** Minutes in the room so far. */
  minutes: number
  onLeave: () => void
  /** Whether the host's camera is up. Drives opacity, never a mount. */
  hostVideoOn: boolean
  /** The browser refused to start audio until somebody clicks. */
  audioBlocked: boolean
  /**
   * Start audio, FROM the click.
   *
   * The SDK's documented recovery is a user gesture, and starting audio from
   * an effect the click merely schedules is what caused the block to begin
   * with — so this runs inside the handler, not after it.
   */
  onEnableAudio: () => void
  /** The element the SDK attaches the host's video to. */
  playerRef: React.Ref<HTMLElement>
}) {
  // The course segment drops with its separator when the row does not carry
  // one, the way every other line in this product does.
  const meta =
    stage === "wait"
      ? "NOT STARTED · the window opens when your lecturer arrives"
      : stage === "live"
        ? ["LIVE", courseCode].filter((p) => p !== "").join(" · ")
        : stage === "lost"
          ? "RECONNECTING"
          : "ENDED"

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 80,
        background: "#0C1118",
        display: "flex",
        flexDirection: "column",
        color: "#E8ECF2",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "14px 20px",
          borderBottom: `1px solid ${HAIRLINE}`,
        }}
      >
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: 999,
            background: DOT[stage],
          }}
        />
        <span style={{ fontSize: 14, fontWeight: 600 }}>{title}</span>
        <span className="learn-mono" style={{ fontSize: 11, color: MUTED }}>
          {meta}
        </span>
        <span
          className="learn-mono"
          style={{ marginLeft: "auto", fontSize: 11, color: MUTED }}
        >
          {matric} · you appear under your matric number
        </span>
      </div>

      <div
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
        }}
      >
        {stage === "wait" && (
          <div style={PANEL}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>
              Your lecturer hasn&apos;t arrived yet
            </div>
            <div style={BODY}>
              The class — and your attendance — starts when they do. You can
              stay here or come back; nothing is counted against you while the
              room is empty.
            </div>
          </div>
        )}

        {/* The stage, in the tree for as long as the room is — whatever the
            stage — and shown only while it is live (bundle 55).

            Mounted once and toggled with opacity — never conditionally
            unmounted. The SDK holds the element it attached to, and destroying
            it mid-session drops the stream rather than hiding it: a reconnect
            (live → lost → live) or a host drop (live → wait → live) used to
            remount the player, and the new element was never attached to, so
            the host's video stayed blank behind the avatar card.

            While hidden it leaves the flow, so the wait, lost and ended panels
            sit exactly where they always did, and it is inert — the audio
            button inside it must not be reachable while nobody can see it. */}
        <div
          inert={stage !== "live"}
          style={{
            width: "100%",
            maxWidth: 860,
            position: stage === "live" ? "static" : "absolute",
            opacity: stage === "live" ? 1 : 0,
            pointerEvents: stage === "live" ? "auto" : "none",
          }}
        >
          {/* The SDK's attach target. `<video-player-container>` and
              `<video-player>` are checked BY TAG NAME at runtime, so a styled
              <video> is refused however it looks. The chrome lives on this
              outer div; the player carries no background of its own, which
              would paint over the video. */}
          <div
            style={{
              position: "relative",
              aspectRatio: "16/9",
              background: "#131A24",
              borderRadius: 14,
              border: "1px solid rgba(255,255,255,.08)",
              overflow: "hidden",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <video-player-container
              style={{
                position: "absolute",
                inset: 0,
                opacity: hostVideoOn ? 1 : 0,
              }}
            >
              <video-player
                ref={playerRef}
                style={{ width: "100%", height: "100%" }}
              />
            </video-player-container>

            {/* VIDEO-OFF: over the empty player, never in place of it. */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                opacity: hostVideoOn ? 0 : 1,
                pointerEvents: "none",
              }}
            >
              <div style={{ textAlign: "center" }}>
                <div
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: 999,
                    background: "rgba(88,151,242,.18)",
                    color: "#5897F2",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 20,
                    fontWeight: 600,
                    margin: "0 auto 10px",
                  }}
                >
                  {hostInitials(presenter)}
                </div>
                <div style={{ fontSize: 13, color: "rgba(232,236,242,.75)" }}>
                  {offLine(presenter, audioBlocked)}
                </div>
              </div>
            </div>

            {/* The third state. A real button: the SDK's documented recovery
                  for auto-play-audio-failed is a user gesture, so this has to
                  be one rather than a notice. */}
            {audioBlocked && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: "rgba(12,17,24,.55)",
                }}
              >
                <button
                  type="button"
                  onClick={onEnableAudio}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 9,
                    background: "#5897F2",
                    color: "#fff",
                    fontSize: 13,
                    fontWeight: 500,
                    padding: "11px 20px",
                    borderRadius: 11,
                    cursor: "pointer",
                    border: "none",
                    fontFamily: "inherit",
                  }}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#fff"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 010 7" />
                  </svg>
                  Tap to enable audio — your browser paused it
                </button>
              </div>
            )}

            {/* The role always; the name only when the ticket carried one. */}
            <div
              style={{
                position: "absolute",
                left: 12,
                bottom: 12,
                display: "flex",
                alignItems: "center",
                gap: 7,
                background: "rgba(12,17,24,.72)",
                borderRadius: 8,
                padding: "5px 11px",
                fontSize: 11,
                color: "rgba(232,236,242,.85)",
                zIndex: 2,
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 999,
                  background: "#4C9F70",
                }}
              />
              {hostTag(presenter)}
            </div>
          </div>

          {/* The line is the live state's, not the stage's: it says
              attendance is being recorded, which is only true while the host
              is here. */}
          {stage === "live" && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginTop: 12,
                fontSize: 11.5,
                color: MUTED,
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 999,
                  background: "#4C9F70",
                }}
              />
              {/* Q107: "about", because this figure is the browser's own
                  clock — it starts when the SDK admitted us, not when the
                  server opened our interval, and it keeps counting through a
                  reconnect the ledger will discount. Naming the register in
                  the same breath is what makes the approximation honest.

                  Q110: and under a minute it says so in words. "about 0 min"
                  is what an approximation reads like when there is nothing yet
                  to approximate. */}
              Attendance is being recorded · {minutesLine(minutes)} · counts
              once you pass 10 minutes · the register keeps the official time
            </div>
          )}
        </div>

        {stage === "lost" && (
          <div style={PANEL}>
            <div style={{ fontSize: 15, fontWeight: 600, color: "#E8A13C" }}>
              Connection lost — reconnecting
            </div>
            {/* The reassurance is the point: the ledger closes an interval on
                leaving, so time already in the room is already banked. */}
            <div style={BODY}>
              Your time in the room up to now is already saved. If you rejoin,
              the clock resumes — the minutes you were away don&apos;t count,
              and the ones you attended aren&apos;t lost.
            </div>
          </div>
        )}

        {stage === "ended" && (
          <div style={PANEL}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>
              The class has ended
            </div>
            {/* Q107: no browser minutes here. The number this side holds is
                an estimate that has just stopped being updatable, and the
                register's own figure is not back yet — so the honest thing to
                say is that it is being worked out.

                Q108: and it no longer opens by repeating the heading directly
                above it. */}
            <div style={BODY}>
              Your attendance is being finalised from the register — the
              recording lands in Media once it&apos;s processed.
            </div>
            <button
              type="button"
              onClick={onLeave}
              style={{
                display: "inline-block",
                marginTop: 16,
                background: "#5897F2",
                color: "#fff",
                fontSize: 13,
                fontWeight: 500,
                padding: "10px 20px",
                borderRadius: 10,
                cursor: "pointer",
                border: "none",
                fontFamily: "inherit",
              }}
            >
              Back to Live classes
            </button>
          </div>
        )}
      </div>

      {(stage === "live" || stage === "lost") && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "12px 20px",
            borderTop: `1px solid ${HAIRLINE}`,
          }}
        >
          {/* Leave only (Q16). The canvas still draws the mic and raise-hand
              controls as the target; the pilot withholds both until the
              hand/grant backend exists (D20), because a control that does
              nothing is a dead one.

              The one token-driven colour in the room: the canvas draws Leave
              with var(--neg), so it follows the app's theme on a fixed dark
              ground. */}
          <button
            type="button"
            onClick={onLeave}
            style={{
              marginLeft: "auto",
              background: "var(--neg)",
              color: "#fff",
              fontSize: 12.5,
              fontWeight: 500,
              padding: "9px 18px",
              borderRadius: 10,
              cursor: "pointer",
              border: "none",
              fontFamily: "inherit",
            }}
          >
            Leave class
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * The minutes clause, which reads differently before there are any.
 *
 * Q110. Every student sees this for the first minute of every class, and
 * "about 0 min in the room" is what an approximation reads like when there is
 * nothing yet to approximate.
 */
function minutesLine(minutes: number): string {
  return minutes < 1 ? "you've just joined" : `about ${minutes} min in the room`
}

/**
 * "FA", or an em dash when there is no name.
 *
 * No honorific stripping: the ticket carries a plain first and last name, and
 * a title in the string would be the server's to remove, not this component's.
 */
export function hostInitials(name: string): string {
  const trimmed = name.trim()

  if (trimmed === "") return "\u2014"

  return trimmed
    .split(/\s+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()
}

/** "Folake Adeyemi · host", or the role alone when no name came with the ticket. */
export function hostTag(name: string): string {
  const trimmed = name.trim()

  return trimmed === "" ? "Your lecturer · host" : `${trimmed} · host`
}

/**
 * What the video-off card says.
 *
 * The tail flips with the audio state. Saying "audio continues" while the
 * browser has it paused is the one sentence this card must never show — it is
 * the difference between a camera being off and nothing working at all.
 */
export function offLine(name: string, audioBlocked: boolean): string {
  const who = name.trim() === "" ? "" : `${name.trim()} · `
  const audio = audioBlocked
    ? "audio is paused by your browser"
    : "audio continues"

  return `${who}camera is off — ${audio}`
}

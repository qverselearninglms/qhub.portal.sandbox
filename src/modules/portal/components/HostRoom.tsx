"use client"

import { hostInitials } from "@/modules/learn/components/LiveRoom"
import { ConfirmBeat } from "@/modules/portal/components/ConfirmBeat"

import type { WireLiveParticipant } from "@/services/liveApi"

/**
 * The room a lecturer holds a class in, lifted from the bundle 43 canvas
 * (IP:434-503).
 *
 * The host's side of the same room the student sees, and it exists for the
 * same reason: a class held inside Qverse gives attendance we observed rather
 * than a report reconciled afterwards. Entering is not a way of watching the
 * class — it IS the class starting (D7a), which is why the meta says LIVE
 * from the first frame and the attendance window is already open by the time
 * anything here renders.
 *
 * Two blocks the canvas draws are deliberately not here:
 *
 * - RAISED HANDS, withheld for the pilot (Q16) — the same seam as the
 *   student's raise-hand control. The panel stays in the canvas as the target
 *   drawing; a queue nobody can join is a dead control.
 * - Any row-level End (Q17). End lives only inside this room.
 *
 * The room is dark in BOTH themes. Every colour below is a literal from the
 * canvas rather than a token, deliberately — a room does not follow the app's
 * light mode. The one exception is the reconnecting dot, which the canvas
 * draws as `var(--warn, #C9913A)`, fallback and all.
 */

/**
 * The three states this side can honestly be in.
 *
 * No `wait`: the host arriving is what makes a class live, so a host in the
 * room is in a live one. `lost` is the SDK reconnecting, `ended` the session
 * closed — after which nothing about this room is true any more, and the
 * caller takes it down.
 */
export type HostStage = "live" | "lost" | "ended"

const MUTED = "rgba(232,236,242,.55)"
const HAIRLINE = "rgba(255,255,255,.08)"
const PANEL = "#131A24"

/**
 * The dot beside the title.
 *
 * Live is the canvas's #C24C3F — the recording red of a class that is on air,
 * not the app's accent. Reconnecting takes the warn token as drawn. Ended
 * reuses the student room's shipped dim, the only one of the three the host
 * canvas does not draw: it is drawn on the sibling surface, so it is lifted
 * rather than invented.
 */
const DOT: Record<HostStage, string> = {
  live: "#C24C3F",
  lost: "var(--warn, #C9913A)",
  ended: "rgba(232,236,242,.35)",
}

export function HostRoom({
  title,
  courseCode,
  hostName,
  stage,
  alone,
  people,
  micOn,
  cameraOn,
  selfVideoOn,
  onToggleMic,
  onToggleCamera,
  onLeave,
  confirmingEnd,
  endFailed,
  onEndAsk,
  onEndCancel,
  onEndConfirm,
  playerRef,
}: {
  title: string
  /** The course this class belongs to, or "" — the segment drops with it. */
  courseCode: string
  /** The signed-in host, whose initials the camera-off card carries. */
  hostName: string
  stage: HostStage
  /**
   * Nobody else is in the room (Q19) — from an empty roster ARRAY, never a
   * falsy one. The overlay says the window opened on arrival, which is a
   * claim about the server's state and must not be made on a guess.
   */
  alone: boolean
  /**
   * Who is in the room, from the server's presence ledger — the same figures
   * the register is finalised from, never a count the browser kept.
   *
   * Null is "we were not told", not "the room is empty": every count this
   * room prints is dropped while it holds, because a zero nobody answered is
   * the one number a lecturer would act on.
   */
  people: WireLiveParticipant[] | null
  /** What the microphone actually is, as far as the SDK has told us. */
  micOn: boolean
  /** What the host asked for: the camera is on, or coming up. */
  cameraOn: boolean
  /** What the SDK actually attached. Drives opacity, never a mount. */
  selfVideoOn: boolean
  onToggleMic: () => void
  onToggleCamera: () => void
  /** Leave WITHOUT ending — the class stays LIVE and the window stays open. */
  onLeave: () => void
  /** The one beat between End class and a disconnected room. */
  confirmingEnd: boolean
  /** The server refused the end — nothing happened, and the confirm says so. */
  endFailed: boolean
  onEndAsk: () => void
  onEndCancel: () => void
  onEndConfirm: () => void
  /** The element the SDK attaches the host's own video to. */
  playerRef: React.Ref<HTMLElement>
}) {
  // The course segment drops with its separator when the class does not carry
  // one, the way every other line in this product does.
  const meta = [
    courseCode,
    "LIVE since you arrived · present after 10 min in the room",
  ]
    .filter((part) => part !== "")
    .join(" · ")

  // The stage shows when the capture is actually attached, and never over a
  // reconnect: while the connection is gone the frame on screen is a frozen
  // one, and the overlay behind this is the truthful thing to show instead.
  const onStage = selfVideoOn && stage !== "lost"

  // How many people are in the room, or null while nobody has told us. The
  // header count, the column heading and the confirm all read this one value,
  // so they can never disagree in front of the person about to end a class.
  const count = people === null ? null : people.length

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 75,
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
          padding: "14px 22px",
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
        <div style={{ fontSize: 14, fontWeight: 600 }}>{title}</div>
        <div className="portal-mono" style={{ fontSize: 11, color: MUTED }}>
          {meta}
        </div>

        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            alignItems: "center",
            gap: 9,
          }}
        >
          {count !== null && (
            <div
              className="portal-mono"
              style={{ fontSize: 11, color: "rgba(232,236,242,.65)" }}
            >
              {count} in the room
            </div>
          )}
          {/* The ONLY End class in the product (Q17): the row's is behind the
              seam until provider credentials land, because a row End that
              disconnects nobody is a false control. */}
          <button
            type="button"
            onClick={onEndAsk}
            style={{
              background: "#C24C3F",
              color: "#fff",
              fontSize: 12,
              fontWeight: 500,
              padding: "8px 16px",
              borderRadius: 9,
              cursor: "pointer",
              border: "none",
              fontFamily: "inherit",
            }}
          >
            End class
          </button>
        </div>
      </div>

      <div
        style={{
          flex: 1,
          display: "flex",
          gap: 16,
          padding: "18px 22px",
          minHeight: 0,
        }}
      >
        <div
          style={{
            flex: 1,
            position: "relative",
            background: PANEL,
            borderRadius: 14,
            border: `1px solid ${HAIRLINE}`,
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {/* The self-view, in the tree for as long as the room is — whatever
              the stage — and shown only once the SDK has attached the capture
              to it (bundle 55).

              Mounted once and toggled with opacity, never conditionally
              unmounted. The SDK holds the element it attached to, and
              destroying it mid-session drops the capture rather than hiding
              it: a reconnect (live → lost → live) would remount the player,
              and the new element was never attached to, so the host would
              watch their own avatar card for the rest of the class.

              `<video-player-container>` and `<video-player>` are checked BY
              TAG NAME at runtime, so a styled <video> is refused however it
              looks. The chrome lives on the panel above; the player carries no
              background of its own, which would paint over the video. */}
          <video-player-container
            style={{ position: "absolute", inset: 0, opacity: onStage ? 1 : 0 }}
          >
            <video-player
              ref={playerRef}
              style={{ width: "100%", height: "100%" }}
            />
          </video-player-container>

          {/* CAMERA OFF: over the empty player, never in place of it. */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              opacity: onStage ? 0 : 1,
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
                {hostInitials(hostName)}
              </div>
              <div style={{ fontSize: 13, color: "rgba(232,236,242,.75)" }}>
                {offLine(cameraOn)}
              </div>
            </div>
          </div>

          {/* Who the stage belongs to. The host is not on their own roster —
              they are here instead, which is what lets IN THE ROOM be empty
              and "You're first" be true. */}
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
            You · host
          </div>

          {alone && (
            <div
              style={{
                position: "absolute",
                top: 14,
                left: "50%",
                transform: "translateX(-50%)",
                background: "rgba(12,17,24,.72)",
                borderRadius: 999,
                padding: "6px 16px",
                fontSize: 11.5,
                color: "rgba(232,236,242,.8)",
                zIndex: 2,
              }}
            >
              You&apos;re first — the class is LIVE and the attendance window
              opened when you arrived
            </div>
          )}

          {stage === "lost" && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "rgba(12,17,24,.62)",
                zIndex: 3,
              }}
            >
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>
                  Connection lost — reconnecting…
                </div>
                {/* The student-side truth, said out loud: the class does not
                    end because the lecturer's connection did, and nobody's
                    time is lost while they are away. */}
                <div
                  style={{
                    fontSize: 12,
                    color: "rgba(232,236,242,.65)",
                    marginTop: 6,
                    maxWidth: 360,
                    lineHeight: 1.6,
                  }}
                >
                  Students see “your lecturer hasn&apos;t arrived yet” while
                  you&apos;re gone — the class stays LIVE and everyone&apos;s
                  time up to now is already on the register.
                </div>
              </div>
            </div>
          )}
        </div>

        {/* The side column, holding IN THE ROOM alone: the RAISED HANDS card
            the canvas draws above it is withheld for the pilot (Q16), so the
            column's own gap has nothing to separate — kept as drawn, because
            the hands card is the target drawing and returns here. */}
        <div
          style={{
            width: 250,
            display: "flex",
            flexDirection: "column",
            gap: 12,
            minHeight: 0,
          }}
        >
          <div
            style={{
              background: PANEL,
              borderRadius: 13,
              border: `1px solid ${HAIRLINE}`,
              padding: "13px 15px",
              flex: 1,
              minHeight: 0,
              overflow: "auto",
            }}
          >
            <div
              style={{
                fontSize: 11,
                letterSpacing: ".07em",
                color: "rgba(232,236,242,.5)",
                fontWeight: 600,
              }}
            >
              {/* The count drops with its separator when we were not told
                  one, the way the meta above drops the course. */}
              {count === null ? "IN THE ROOM" : `IN THE ROOM · ${count}`}
            </div>

            {(people ?? []).map((person, index) => (
              <div
                key={
                  person.studentId === null
                    ? `${index}:${person.name}`
                    : `s${person.studentId}`
                }
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "6px 0",
                  fontSize: 12,
                  color: "rgba(232,236,242,.8)",
                }}
              >
                {/* The canvas turns this dot green for somebody holding a
                    granted mic. Granting is the RAISED HANDS seam (Q16), so
                    nobody in a pilot room can hold one and the dot stays the
                    drawing's other colour. */}
                <span
                  style={{
                    width: 5,
                    height: 5,
                    borderRadius: 999,
                    background: "rgba(232,236,242,.35)",
                  }}
                />
                {person.name}
                {/* The server's minutes, printed rather than counted here: the
                    register is finalised from this same ledger, and a second
                    clock in the browser would disagree with it in front of
                    the lecturer. */}
                <span
                  className="portal-mono"
                  style={{
                    marginLeft: "auto",
                    fontSize: 10,
                    color: "rgba(232,236,242,.4)",
                  }}
                >
                  {person.minutesInRoom}m
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          padding: "14px 22px",
          borderTop: `1px solid ${HAIRLINE}`,
        }}
      >
        {/* Both toggles draw what the MEDIA is, never what the last click
            asked for: a failed mute leaves a live microphone, and the hook
            walks the state back to it. A bar that kept its own optimistic
            copy of the click would put the lie back at this layer. */}
        <button type="button" onClick={onToggleMic} style={barStyle(micOn)}>
          {micOn ? "Mic · on" : "Mic · muted"}
        </button>
        <button
          type="button"
          onClick={onToggleCamera}
          style={barStyle(cameraOn)}
        >
          {cameraOn ? "Camera · on" : "Camera · off"}
        </button>

        {/* The canvas's "simulate drop" beside this is demo chrome — it exists
            to show the reconnect state in a drawing, and there is nothing for
            it to simulate in a real room. */}
        <button
          type="button"
          onClick={onLeave}
          style={{
            border: "1px solid rgba(255,255,255,.25)",
            color: "rgba(232,236,242,.85)",
            background: "transparent",
            fontSize: 12,
            fontWeight: 500,
            padding: "9px 18px",
            borderRadius: 10,
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          Leave without ending — the class stays LIVE
        </button>
      </div>

      {/* Inside the room's own stacking context, which is what puts it over
          the room: the shared modal shell sits at z-index 70 and this surface
          at 75, so a confirm rendered beside the room would be painted
          underneath the class it is about to end. */}
      {confirmingEnd && (
        <ConfirmBeat
          {...endConfirmCopy(title, count)}
          failure={endFailed ? END_FAILED : null}
          onCancel={onEndCancel}
          onConfirm={onEndConfirm}
        />
      )}
    </div>
  )
}

/**
 * The receipt for arriving (IP:2457).
 *
 * The host's arrival is the act that flips the class LIVE and opens the
 * attendance window, so it is the one with the most standing behind it — a
 * lecturer who walked in by mistake learns from this line that the window is
 * now counting. Same shape as its two siblings: a course nobody named drops
 * its segment with its separator rather than printing a bare dash.
 */
export function enteredRoomNotice(courseCode: string): string {
  return [
    courseCode,
    "you entered the room · the class is LIVE and the attendance window is open",
  ]
    .filter((part) => part !== "")
    .join(" — ")
}

/**
 * The receipt for leaving a room that is still running (IP:2886).
 *
 * Leaving without ending is the one exit with nothing left on screen to show
 * for it — the room closes and the list looks exactly as it did — so the
 * notice carries the whole of what just happened, including the sentence the
 * students are now reading.
 */
export function leftRoomNotice(courseCode: string): string {
  return [
    courseCode,
    "you left the room without ending · the class stays LIVE; students see “your lecturer hasn't arrived yet” until you return",
  ]
    .filter((part) => part !== "")
    .join(" — ")
}

/**
 * The receipt for ending one (IP:2893).
 *
 * The count is who WAS in the room, taken before the end emptied it. A count
 * nobody answered drops its segment rather than printing a zero — the same
 * rule the confirm above follows, for the same reason.
 */
export function endedClassNotice(
  courseCode: string,
  count: number | null
): string {
  const what = [
    "class ended",
    count === null ? "" : `${count} disconnected`,
    "the register is finalised from everyone's time in the room",
  ]
    .filter((part) => part !== "")
    .join(" · ")

  return [courseCode, what].filter((part) => part !== "").join(" — ")
}

/**
 * A control in the bar, on or off.
 *
 * One function for both toggles because the canvas draws them identically
 * (IP:499-500) — the accent wash when the media is on, the room's own faint
 * fill when it is not.
 */
function barStyle(on: boolean): React.CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    gap: 7,
    background: on ? "rgba(88,151,242,.18)" : "rgba(255,255,255,.08)",
    color: on ? "#5897F2" : "rgba(232,236,242,.7)",
    fontSize: 12,
    fontWeight: 500,
    padding: "9px 18px",
    borderRadius: 10,
    cursor: "pointer",
    border: "none",
    fontFamily: "inherit",
  }
}

/**
 * The end that did not happen (README:1216).
 *
 * The server goes first and it refused, so the class is still live, everyone
 * is still in the room and the register is still open — which is why this
 * says nothing changed rather than apologising for a half-finished act.
 */
export const END_FAILED = "Nothing changed — try again."

/**
 * The one beat between End class and a disconnected room (IP:2890).
 *
 * The count is the whole point of the sentence: a lecturer ending a class at
 * the hour cannot see who is still working, and "4 people are in the room" is
 * the fact that makes the click a decision rather than a reflex. Q18 keeps it
 * here and nowhere else — the row cannot know a count, so the row never
 * names one.
 *
 * Two departures from the drawn literal, both to keep the sentence true:
 *
 * - One person is a person. The canvas's template reads "1 people are in the
 *   room"; the repo's own convention is to pluralise a counted noun against
 *   its count (CourseImportPanel:120, page.tsx:1155), and this applies it to
 *   an irregular one.
 * - A count nobody answered is left out entirely, clause and dash together.
 *   The rest of the sentence is still true without it, and inventing a zero
 *   in a confirm about disconnecting people is not a rounding error.
 */
export function endConfirmCopy(
  title: string,
  count: number | null
): { title: string; body: string; label: string } {
  const who =
    count === null
      ? ""
      : ` — ${count} ${count === 1 ? "person is" : "people are"} in the room`

  return {
    title: `End ${title}?`,
    body: `Everyone is disconnected on the spot${who}. The register is finalised from each person's time inside your window, and the row moves to ENDED. This is not reversible.`,
    label: "End class for everyone",
  }
}

/**
 * What the camera-off card says.
 *
 * Two sentences for two different facts. A camera the host has asked for but
 * that has not reached the stage yet is CONNECTING — saying it is off would
 * send them hunting for a toggle that is already on. A camera that is off
 * says so, and says in the same breath that the room can still hear them,
 * because the one fear a lecturer has at that moment is teaching to silence.
 */
export function offLine(cameraOn: boolean): string {
  return cameraOn
    ? "Connecting your camera…"
    : "Your camera is off — audio continues to the room"
}

import type { WireStudentSession } from "@/services/liveApi"

/**
 * WHICH BROADCAST SCREEN ONE LECTURE GETS — B125 §2, §5.
 *
 * The server answers WAITING, LIVE or ENDED, and B86 draws five screens over
 * those three. The difference is not a missing server state: it is what the
 * STUDENT did, and the server deliberately serves the facts rather than a
 * screen name so the choice of screen is not frozen into the API.
 *
 * This is where the choice is made, and it is pure: no fetching, no clock
 * beyond the `now` the caller passes, so every branch is reachable from a
 * literal payload in a test.
 */

/**
 * The five drawn screens.
 *
 * `missed` is NOT a server state. B125 §2: "Missed (2d) = ENDED && verdict ===
 * 'ABSENT'", and the three neighbouring verdicts each go somewhere else, which
 * is the whole reason this is a function and not a field.
 */
export type BroadcastScreen =
  /** 2a — scheduled, lecturer not yet arrived. */
  | "waiting"
  /** 2b — the lecturer is in and the stream is running. */
  | "live"
  /** 2c — finished, and the student watched it. */
  | "ended"
  /** 2d — finished, and the register says they were absent. */
  | "missed"
  /** 2e — finished, and the recording is terminally gone. */
  | "unavailable"

/**
 * How the attendance card reads, which B125 §2 rules per verdict.
 *
 * A separate axis from the screen, because 2c and 2e both carry one and the
 * card does not decide which screen is drawn — a lecture whose recording
 * failed still shows the student's own attendance, and B125 §5 adds "Your
 * attendance isn't affected." to it precisely so the two facts are not
 * confused for each other.
 */
export type AttendanceCard =
  /** Marked present, on time. */
  | "present"
  /** Marked present, having joined late. B125: draws as PRESENT, not missed. */
  | "late"
  /** Short of the threshold. */
  | "short"
  /** Excused by the register. */
  | "excused"
  /** The class took no register at all. */
  | "none"
  /** Ended, but the verdict has not been computed yet. */
  | "pending"

export type BroadcastView = {
  screen: BroadcastScreen
  /** Null while the lecture has not ended — there is nothing to report yet. */
  card: AttendanceCard | null
  /**
   * Whether a player may be offered. Distinct from `recording.state === "READY"`
   * only in that a live lecture is also watchable.
   */
  watchable: boolean
}

/**
 * B125 §2's table, and the reason each neighbour of ABSENT is named.
 *
 * - **ABSENT** is the only verdict that draws `missed`.
 * - **LATE** draws `ended` and the card reads "Marked present · late". B125
 *   is explicit that this "agrees with the list row (live.test.ts:205)", where
 *   a LATE verdict already draws as PRESENT because the semester rate counts
 *   it — so drawing it as missed here would have the detail screen contradict
 *   the row the student tapped to reach it.
 * - **null** means the class took NO REGISTER. B125: "Never show it as missed,
 *   and never imply credit was earned." Both halves matter, and they pull in
 *   opposite directions, which is why this is its own card rather than either
 *   of the two adjacent ones.
 * - **a verdict not yet computed** draws "Working out your attendance…" and
 *   "doesn't flip to Missed until the verdict says ABSENT" — so an in-flight
 *   sweep must not be read as an absence.
 */
function cardFor(
  verdict: WireStudentSession["attendance"]["verdict"],
  settled: boolean
): AttendanceCard {
  if (!settled) {
    return "pending"
  }

  switch (verdict) {
    case "PRESENT":
      return "present"
    case "LATE":
      return "late"
    case "ABSENT":
      return "short"
    case "EXCUSED":
      return "excused"
    case null:
      return "none"
  }
}

/**
 * Has the register finished deciding?
 *
 * `verdict === null` is TWO different facts on the wire — "this class took no
 * register" and "the sweep has not run yet" — and B125 draws them differently
 * ("This lecture didn't take attendance." versus "Working out your
 * attendance…"). The discriminator is time: `live:sweep` closes a session
 * within five minutes of its end, so a null verdict inside that window is
 * still being worked out and one outside it is a class that measured nothing.
 *
 * Erring towards "pending" inside the window is the safe direction: it asks
 * the student to wait rather than telling them a lecture they attended took no
 * register.
 *
 * FIFTEEN MINUTES, NOT FIVE — B126 §3 ratified this rule and widened it:
 * "3× the 5-minute sweep, to cover a missed run." My original 5 assumed the
 * sweep always runs on time, which makes a single skipped run look to the
 * student like a lecture that took no register.
 *
 * AND IT IS A STOPGAP, which B126 says outright: the read "should gain
 * `registerTaken: boolean` so the two cases stop sharing a value." A timer
 * infers from WHEN what the server could simply state. Until that field
 * exists this is the only discriminator available, and it is wrong for any
 * sweep delayed beyond the window.
 */
const SWEEP_GRACE_MS = 15 * 60_000

function registerSettled(session: WireStudentSession, now: number): boolean {
  if (session.attendance.verdict !== null) {
    return true
  }

  const endedAt = session.endedAt === null ? null : Date.parse(session.endedAt)

  // No end instant recorded: nothing to measure the grace window from, so the
  // register is as settled as it is going to get.
  if (endedAt === null || Number.isNaN(endedAt)) {
    return true
  }

  return now - endedAt > SWEEP_GRACE_MS
}

export function broadcastView(
  session: WireStudentSession,
  now: number
): BroadcastView {
  if (session.state === "WAITING") {
    return { screen: "waiting", card: null, watchable: false }
  }

  if (session.state === "LIVE") {
    return { screen: "live", card: null, watchable: true }
  }

  const settled = registerSettled(session, now)
  const card = cardFor(session.attendance.verdict, settled)

  /*
   * 2e OUTRANKS BOTH ENDED SCREENS. B125 §5 draws the recording-failed state
   * on the Ended screen AND the Missed screen, with the same title and body,
   * so a terminally-lost recording is one screen rather than a banner on two —
   * and the attendance card still rides along, which is what keeps "your
   * attendance isn't affected" truthful.
   */
  if (session.recording.state === "FAILED") {
    return { screen: "unavailable", card, watchable: false }
  }

  /*
   * Missed only on a SETTLED absence. An unsettled register reads "Working out
   * your attendance…" on the Ended screen, because flipping to Missed and back
   * would accuse a student of absence for the minutes between the lecture
   * ending and the sweep running.
   */
  if (settled && session.attendance.verdict === "ABSENT") {
    return { screen: "missed", card, watchable: session.recording.playable }
  }

  return { screen: "ended", card, watchable: session.recording.playable }
}

import { describe, expect, it } from "vitest"

import {
  broadcastView,
  type BroadcastScreen,
} from "@/modules/learn/data/broadcastSession"
import type { WireStudentSession } from "@/services/liveApi"

/**
 * B125 §2 AND §5's TABLE, which is where every subtle case in S10.9 lives.
 *
 * The server answers three states and B86 draws five screens, so two of the
 * five are decided here. Getting either wrong is not a cosmetic bug: drawing
 * "You missed this lecture live" over a student who attended, or implying
 * credit for a class that took no register, are both things the student will
 * take to their lecturer.
 */

const ENDED_AT = "2026-10-14T10:58:00.000Z"
/** Well past the sweep's five-minute window. */
const LATER = Date.parse("2026-10-14T11:30:00.000Z")
/** Inside it. */
const JUST_AFTER = Date.parse("2026-10-14T11:00:00.000Z")
/**
 * TEN MINUTES after the end — inside B126 §3's 15-minute window and OUTSIDE
 * the 5-minute one I originally chose. The only instant that tells the
 * ratified rule from the rule it replaced.
 */
const TEN_MINUTES_AFTER = Date.parse("2026-10-14T11:08:00.000Z")

const BASE: WireStudentSession = {
  id: "8f14e45f-ea2a-4e1b-9c3d-7b0a1f2e5d6c",
  title: "Lecture 6 — Reported speech",
  courseCode: "GST 101",
  lecturer: { short: "Dr. Adebayo", full: "Dr. T. Adebayo" },
  mode: "BROADCAST",
  enrolled: 24180,
  state: "ENDED",
  startsAt: "2026-10-14T09:00:00.000Z",
  endsAt: "2026-10-14T11:00:00.000Z",
  timezone: "Africa/Lagos",
  hostJoinedAt: "2026-10-14T09:02:00.000Z",
  endedAt: ENDED_AT,
  attendance: {
    neededMinutes: 10,
    minutes: 41,
    presentAt: "2026-10-14T09:14:00.000Z",
    verdict: "PRESENT",
  },
  recording: {
    state: "PROCESSING",
    playable: false,
    rungs: [],
    pending: ["240p", "360p", "720p"],
  },
}

const session = (over: Partial<WireStudentSession>): WireStudentSession => ({
  ...BASE,
  ...over,
})

const ended = (
  verdict: WireStudentSession["attendance"]["verdict"],
  over: Partial<WireStudentSession> = {}
) =>
  session({
    state: "ENDED",
    attendance: { ...BASE.attendance, verdict },
    ...over,
  })

describe("before it ends", () => {
  it("is waiting while the lecturer has not arrived", () => {
    const view = broadcastView(
      session({ state: "WAITING", hostJoinedAt: null, endedAt: null }),
      LATER
    )

    expect(view.screen).toBe<BroadcastScreen>("waiting")
    expect(view.watchable).toBe(false)
  })

  it("is live once they have", () => {
    const view = broadcastView(session({ state: "LIVE", endedAt: null }), LATER)

    expect(view.screen).toBe<BroadcastScreen>("live")
    expect(view.watchable).toBe(true)
  })

  it("reports no attendance card before the lecture ends", () => {
    // There is nothing to report yet, and a card reading "short" mid-lecture
    // would tell a student they had failed with half the class still to run.
    for (const state of ["WAITING", "LIVE"] as const) {
      expect(
        broadcastView(session({ state, endedAt: null }), LATER).card
      ).toBeNull()
    }
  })
})

describe("B125 §2 · which verdict draws which screen", () => {
  it("draws missed ONLY for a settled absence", () => {
    expect(broadcastView(ended("ABSENT"), LATER).screen).toBe<BroadcastScreen>(
      "missed"
    )
  })

  it("draws a LATE verdict as ended and present, agreeing with the list row", () => {
    /*
     * THE CASE MOST LIKELY TO BE GOT WRONG. "Late" sounds like a partial
     * absence, and B125 is explicit that it is not: it draws as Ended with
     * "Marked present · late", because live.test.ts:205 already has the LIST
     * row drawing LATE as PRESENT. Drawing it as missed here would make the
     * detail screen contradict the row the student tapped to reach it.
     */
    const view = broadcastView(ended("LATE"), LATER)

    expect(view.screen).toBe<BroadcastScreen>("ended")
    expect(view.screen).not.toBe<BroadcastScreen>("missed")
    expect(view.card).toBe("late")
  })

  it("draws no register taken as ended, neither missed nor credited", () => {
    /*
     * B125: "Never show it as missed, and never imply credit was earned."
     * Both halves, and they pull opposite ways — which is why this is its own
     * card rather than either neighbour. Asserted as both negatives, because
     * either single assertion passes under the wrong one of the two.
     */
    const view = broadcastView(ended(null), LATER)

    expect(view.screen).toBe<BroadcastScreen>("ended")
    expect(view.card).toBe("none")
    expect(view.card).not.toBe("present")
    expect(view.card).not.toBe("short")
  })

  it("draws an excused verdict as ended", () => {
    expect(broadcastView(ended("EXCUSED"), LATER).card).toBe("excused")
  })

  it("draws a present verdict as ended", () => {
    const view = broadcastView(ended("PRESENT"), LATER)

    expect(view.screen).toBe<BroadcastScreen>("ended")
    expect(view.card).toBe("present")
  })
})

describe("B125 §2 · the register that has not finished", () => {
  it("says it is still working it out rather than flipping to missed", () => {
    /*
     * "It doesn't flip to Missed until the verdict says ABSENT." A null
     * verdict inside the sweep's window is an in-flight sweep, not an
     * absence, and accusing a student for the minutes between the lecture
     * ending and the sweep running is the failure this prevents.
     */
    const view = broadcastView(ended(null, { endedAt: ENDED_AT }), JUST_AFTER)

    expect(view.screen).toBe<BroadcastScreen>("ended")
    expect(view.card).toBe("pending")
  })

  it("settles to no-register once the window has passed", () => {
    /*
     * THE SAME PAYLOAD, A LATER CLOCK — which is what makes this pair
     * discriminating. A mapper that hardcoded either answer would pass one of
     * these two cases and fail the other; neither case alone can tell a
     * correct implementation from a constant.
     */
    const payload = ended(null, { endedAt: ENDED_AT })

    expect(broadcastView(payload, JUST_AFTER).card).toBe("pending")
    expect(broadcastView(payload, LATER).card).toBe("none")
  })

  it("still waits ten minutes after the end, which five would not have", () => {
    /*
     * THE CASE THAT DISCRIMINATES B126 §3's WINDOW from the one it replaced.
     * At ten minutes past the end a 5-minute grace has elapsed and a
     * 15-minute one has not, so this is the only instant where the two rules
     * disagree — every other case in this file passes under either.
     *
     * B126 widened it "to cover a missed run": my 5 minutes assumed the sweep
     * always runs on time, and a single skipped run would show a student who
     * attended the sentence for a lecture that took no register.
     */
    expect(
      broadcastView(ended(null, { endedAt: ENDED_AT }), TEN_MINUTES_AFTER).card
    ).toBe("pending")
  })

  it("does not wait on a verdict that already arrived", () => {
    // A real verdict inside the window is settled: the sweep clearly ran.
    expect(
      broadcastView(ended("ABSENT", { endedAt: ENDED_AT }), JUST_AFTER).screen
    ).toBe<BroadcastScreen>("missed")
  })

  it("treats a missing end instant as settled rather than waiting forever", () => {
    // Nothing to measure a grace window from. Waiting on a window that can
    // never elapse would leave "Working out your attendance…" on screen
    // permanently.
    expect(broadcastView(ended(null, { endedAt: null }), LATER).card).toBe(
      "none"
    )
  })
})

describe("B125 §5 · the recording that never arrives", () => {
  it("outranks both ended screens", () => {
    /*
     * B125 draws 2e on the Ended screen AND the Missed screen with the same
     * title and body, so a terminally-lost recording is one screen rather
     * than a banner on two. Asserted from BOTH sides, since a rule that only
     * caught the ended path would leave a missed lecture drawing 2d with no
     * recording behind its player.
     */
    const failed: WireStudentSession["recording"] = {
      state: "FAILED",
      playable: false,
      rungs: [],
      pending: [],
    }

    expect(
      broadcastView(ended("PRESENT", { recording: failed }), LATER).screen
    ).toBe<BroadcastScreen>("unavailable")
    expect(
      broadcastView(ended("ABSENT", { recording: failed }), LATER).screen
    ).toBe<BroadcastScreen>("unavailable")
  })

  it("keeps the attendance card, so 'your attendance isn't affected' is true", () => {
    // The sentence B125 §5 adds to 2e only means anything if the card it sits
    // beside is still the student's real verdict.
    const view = broadcastView(
      ended("PRESENT", {
        recording: {
          state: "FAILED",
          playable: false,
          rungs: [],
          pending: [],
        },
      }),
      LATER
    )

    expect(view.card).toBe("present")
    expect(view.watchable).toBe(false)
  })

  it("does not draw 2e while the recording is merely processing", () => {
    /*
     * The distinction the whole server-side fact exists for. Both of these
     * have playable:false and no ready rungs; only `recording.state` separates
     * them, so a mapper reading `playable` alone draws 2e over a recording
     * that is still coming.
     */
    const processing = broadcastView(ended("PRESENT"), LATER)

    expect(processing.screen).toBe<BroadcastScreen>("ended")
    expect(processing.screen).not.toBe<BroadcastScreen>("unavailable")
  })

  it("does not draw 2e when no recording was ever expected", () => {
    // NONE is "nothing is coming", which is not a failure and draws no error.
    const view = broadcastView(
      ended("PRESENT", {
        recording: {
          state: "NONE",
          playable: false,
          rungs: [],
          pending: [],
        },
      }),
      LATER
    )

    expect(view.screen).toBe<BroadcastScreen>("ended")
  })

  it("offers the player once a rung has settled", () => {
    const view = broadcastView(
      ended("ABSENT", {
        recording: {
          state: "READY",
          playable: true,
          rungs: ["360p"],
          pending: ["720p"],
        },
      }),
      LATER
    )

    expect(view.screen).toBe<BroadcastScreen>("missed")
    expect(view.watchable).toBe(true)
  })
})

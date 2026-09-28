import { describe, expect, it } from "vitest"

import {
  armSession,
  CONSOLE_SESSION_WHY,
  endSession,
  formatSessionCountdown,
  idleSession,
  noteSessionActivity,
  PORTAL_SESSION_WHY,
  type SessionPolicy,
  SESSION_ENDED_TITLE,
  type SessionEngine,
  sessionArms,
  sessionExpiredBody,
  sessionExpiredTitle,
  sessionKeepsStart,
  SESSION_POLICIES,
  sessionTick,
  SESSION_WARNING_SECONDS,
  SESSION_WARNING_SIGN_OUT,
  SESSION_WARNING_STAY,
  SESSION_WARNING_TITLE,
  sessionWarningBody,
  sessionWatchesActivity,
  SESSION_WHERE_FALLBACK,
} from "@/lib/session/policy"

/**
 * The ruling's arithmetic, proved without a browser.
 *
 * Bundle 46 README §"Bundle 71 (session timeout — the ruling)": console 8h
 * absolute / 30 min idle / warning at 28; institution portal 12h absolute /
 * 60 min idle / warning at 58; student app 30-day refresh (a CLIENT rule as
 * well as the server's, per bundle 47 README §"Bundle 73"), no idle and no cap.
 *
 * Every rule here is a function of `now`, so the 28th and 58th minute, the
 * 2:00 countdown, the eighth and twelfth hour and the cap-before-idle ordering
 * are all decided by arithmetic rather than by waiting — which is the only way
 * the eighth hour is testable at all.
 */

const codePoints = (s: string) => [...s].map((c) => c.codePointAt(0))

const MIN = 60000
const HOUR = 3600000
const DAY = 86400000
const T0 = 1_760_000_000_000

const console_ = SESSION_POLICIES.console
const portal = SESSION_POLICIES.portal
const student = SESSION_POLICIES.student

describe("SESSION_POLICIES", () => {
  it("carries the ruled numbers for the console", () => {
    expect(console_.idleMinutes).toBe(30)
    expect(console_.capHours).toBe(8)
    expect(console_.refreshDays).toBe(0)
    expect(console_.key).toBe("qv-sx-console")
  })

  it("carries the ruled numbers for the institution portal", () => {
    expect(portal.idleMinutes).toBe(60)
    expect(portal.capHours).toBe(12)
    expect(portal.refreshDays).toBe(0)
    expect(portal.key).toBe("qv-sx-portal")
  })

  it("gives the student app no idle timeout and no cap", () => {
    expect(student.idleMinutes).toBe(0)
    expect(student.capHours).toBe(0)
    expect(student.key).toBe("qv-sx-student")
  })

  it("gives the student app the ruled 30-day refresh window", () => {
    // SA:1511 — `refreshDays: 30`, which the canvas's ticker enforces at
    // MI:5023 · IP:2056 · SA:1382. A client rule as well as a server one; the
    // API's refusal is still the authority and this only gets there first.
    expect(student.refreshDays).toBe(30)
  })

  it("ticks for all three apps, and watches the pointer for only two", () => {
    // Two questions, two predicates. The student ticks because it has a rule
    // measured from sign-in; it watches nothing because it has no idle timeout.
    expect(sessionArms(console_)).toBe(true)
    expect(sessionArms(portal)).toBe(true)
    expect(sessionArms(student)).toBe(true)

    expect(sessionWatchesActivity(console_)).toBe(true)
    expect(sessionWatchesActivity(portal)).toBe(true)
    expect(sessionWatchesActivity(student)).toBe(false)
  })

  it("writes down a session start wherever a rule runs from sign-in", () => {
    // The cap on two apps, the refresh window on the third.
    expect(sessionKeepsStart(console_)).toBe(true)
    expect(sessionKeepsStart(portal)).toBe(true)
    expect(sessionKeepsStart(student)).toBe(true)

    expect(sessionKeepsStart({ ...student, refreshDays: 0 })).toBe(false)
  })
})

describe("the drawn copy", () => {
  it("pins the warning title code point for code point", () => {
    expect(SESSION_WARNING_TITLE).toBe("Still there? You'll be signed out soon")
    // A straight ASCII apostrophe (U+0027), as the canvases draw it.
    expect(codePoints(SESSION_WARNING_TITLE)).toContain(0x27)
    expect(codePoints(SESSION_WARNING_TITLE)).not.toContain(0x2019)
  })

  it("pins the two actions", () => {
    expect(SESSION_WARNING_SIGN_OUT).toBe("Sign out now")
    expect(SESSION_WARNING_STAY).toBe("Stay signed in")
  })

  it("pins the console warning body as it renders", () => {
    expect(sessionWarningBody(console_)).toBe(
      "You've been inactive for 28 minutes. Console sessions end after 30 minutes idle and 8 hours total — staff accounts can erase institutions, so the console signs out first. Anything you'd saved stays saved; open drafts are kept on this device."
    )
    // The em dash in the console's why is U+2014, not a hyphen.
    expect(codePoints(CONSOLE_SESSION_WHY)).toContain(0x2014)
  })

  it("pins the portal warning body as it renders", () => {
    expect(sessionWarningBody(portal)).toBe(
      "You've been inactive for 58 minutes. Portal sessions end after 60 minutes idle and 12 hours total, so a shared registry PC doesn't stay signed in. Anything you'd saved stays saved; open drafts are kept on this device."
    )
    expect(codePoints(PORTAL_SESSION_WHY)).not.toContain(0x2019)
  })

  it("has no warning body for the student app, whose modal never opens", () => {
    expect(sessionWarningBody(student)).toBe("")
  })

  it("titles the idle banner with the app's own minute", () => {
    expect(sessionExpiredTitle(console_, "idle")).toBe(
      "You were signed out after 30 minutes idle"
    )
    expect(sessionExpiredTitle(portal, "idle")).toBe(
      "You were signed out after 60 minutes idle"
    )
  })

  it("titles the absolute-cap banner with the app's own hour", () => {
    expect(sessionExpiredTitle(console_, "cap")).toBe(
      "Your session reached its 8-hour limit"
    )
    expect(sessionExpiredTitle(portal, "cap")).toBe(
      "Your session reached its 12-hour limit"
    )
  })

  it("titles the student banner with its own sentence", () => {
    expect(sessionExpiredTitle(student, "refresh")).toBe(
      "Your session ended — please sign in again"
    )
    expect(SESSION_ENDED_TITLE).toBe(
      "Your session ended — please sign in again"
    )
    expect(codePoints(SESSION_ENDED_TITLE)).toContain(0x2014)
  })

  it("never claims idleness over a session the server refused to refresh", () => {
    // The canvas branches straight from `cap` to `pol.idle`, because in-canvas
    // the console can only end for idle or cap. A refused refresh is the third
    // way out in production, and it takes the generic drawn sentence.
    expect(sessionExpiredTitle(console_, "refresh")).toBe(SESSION_ENDED_TITLE)
    expect(sessionExpiredTitle(portal, "refresh")).toBe(SESSION_ENDED_TITLE)
  })

  it("pins the banner body and its screen-name fallback", () => {
    expect(sessionExpiredBody("Students", "idle")).toBe(
      "Nothing you'd saved was lost. Sign in and you'll land back on Students — with any open draft restored."
    )
    expect(sessionExpiredBody(null, "cap")).toBe(
      "Nothing you'd saved was lost. Sign in and you'll land back on the screen you were on — with any open draft restored."
    )
    expect(sessionExpiredBody("Students", null)).toBe(
      "Nothing you'd saved was lost. Sign in and you'll land back on Students."
    )
    expect(SESSION_WHERE_FALLBACK).toBe("the screen you were on")
  })
})

describe("formatSessionCountdown", () => {
  it("counts 2:00 down to 0:00", () => {
    expect(formatSessionCountdown(SESSION_WARNING_SECONDS)).toBe("2:00")
    expect(formatSessionCountdown(119)).toBe("1:59")
    expect(formatSessionCountdown(61)).toBe("1:01")
    expect(formatSessionCountdown(60)).toBe("1:00")
    expect(formatSessionCountdown(9)).toBe("0:09")
    expect(formatSessionCountdown(0)).toBe("0:00")
  })

  it("never shows a negative countdown", () => {
    expect(formatSessionCountdown(-5)).toBe("0:00")
  })
})

describe("sessionTick · idle", () => {
  const armed = armSession(T0)

  it("says nothing at all before the 28th minute, on the console", () => {
    expect(sessionTick(armed, console_, T0 + 27 * MIN + 59000)).toEqual({
      kind: "none",
    })
  })

  it("opens the warning at 28 minutes idle, on 2:00", () => {
    expect(sessionTick(armed, console_, T0 + 28 * MIN)).toEqual({
      kind: "warn",
      secondsLeft: 120,
    })
  })

  it("counts down while the warning is up", () => {
    expect(sessionTick(armed, console_, T0 + 29 * MIN)).toEqual({
      kind: "warn",
      secondsLeft: 60,
    })
    expect(sessionTick(armed, console_, T0 + 29 * MIN + 59000)).toEqual({
      kind: "warn",
      secondsLeft: 1,
    })
  })

  it("expires at zero — exactly 30 minutes idle", () => {
    expect(sessionTick(armed, console_, T0 + 30 * MIN)).toEqual({
      kind: "expired",
      reason: "idle",
    })
  })

  it("opens the portal's warning at 58 and expires it at 60", () => {
    expect(sessionTick(armed, portal, T0 + 57 * MIN + 59000)).toEqual({
      kind: "none",
    })
    expect(sessionTick(armed, portal, T0 + 58 * MIN)).toEqual({
      kind: "warn",
      secondsLeft: 120,
    })
    expect(sessionTick(armed, portal, T0 + 60 * MIN)).toEqual({
      kind: "expired",
      reason: "idle",
    })
  })

  it("is late rather than wrong when the ticker stalls", () => {
    // A backgrounded tab is throttled to about one tick a minute. The deadline
    // is read off last activity, not decremented, so the first tick after the
    // stall expires the session instead of showing time it does not have.
    expect(sessionTick(armed, console_, T0 + 45 * MIN)).toEqual({
      kind: "expired",
      reason: "idle",
    })
  })
})

describe("sessionTick · activity", () => {
  it("dismisses an open warning when another tab reports activity", () => {
    const armed = armSession(T0)
    const at = T0 + 28 * MIN + 30000

    expect(sessionTick(armed, console_, at).kind).toBe("warn")

    // The channel's `{ t: "act", at }`, from a tab someone is working in.
    const bumped = noteSessionActivity(armed, at)

    expect(sessionTick(bumped, console_, at)).toEqual({ kind: "none" })
    expect(sessionTick(bumped, console_, at + 28 * MIN - 1)).toEqual({
      kind: "none",
    })
    expect(sessionTick(bumped, console_, at + 28 * MIN)).toEqual({
      kind: "warn",
      secondsLeft: 120,
    })
  })

  it("never ages a session on an out-of-order message", () => {
    const armed = noteSessionActivity(armSession(T0), T0 + 10 * MIN)
    const stale = noteSessionActivity(armed, T0 + 2 * MIN)

    expect(stale.lastActivityAt).toBe(T0 + 10 * MIN)
  })

  it("ignores activity while no session is armed", () => {
    expect(noteSessionActivity(idleSession(), T0)).toEqual(idleSession())
  })
})

describe("sessionTick · the absolute cap", () => {
  /** Activity every minute, from sign-in until `now`. */
  const busy = (from: number, now: number): SessionEngine => {
    let engine = armSession(from)
    for (let at = from; at <= now; at += MIN) {
      engine = noteSessionActivity(engine, at)
    }

    return engine
  }

  it("fires at the eighth hour on the console however much activity there was", () => {
    const justBefore = T0 + 8 * HOUR - 1000
    expect(sessionTick(busy(T0, justBefore), console_, justBefore)).toEqual({
      kind: "none",
    })

    const atCap = T0 + 8 * HOUR
    const engine = busy(T0, atCap)

    expect(engine.lastActivityAt).toBe(atCap)
    expect(sessionTick(engine, console_, atCap)).toEqual({
      kind: "expired",
      reason: "cap",
    })
  })

  it("fires at the twelfth hour on the portal, likewise", () => {
    const atCap = T0 + 12 * HOUR

    expect(sessionTick(busy(T0, atCap), portal, atCap)).toEqual({
      kind: "expired",
      reason: "cap",
    })
  })

  it("gets no warning of its own — the cap expires straight to the banner", () => {
    // 2 minutes before the cap, with someone actively working, nothing is
    // drawn. That is the ruling, not an omission.
    const twoToGo = T0 + 8 * HOUR - 2 * MIN

    expect(sessionTick(busy(T0, twoToGo), console_, twoToGo)).toEqual({
      kind: "none",
    })
  })

  it("names the cap, not idleness, when a session is over both", () => {
    const engine = armSession(T0)

    expect(sessionTick(engine, console_, T0 + 9 * HOUR)).toEqual({
      kind: "expired",
      reason: "cap",
    })
  })

  it("measures the cap from THIS sign-in, not the tab's first", () => {
    // The canvas's own sign-out handler leaves its session start stamped, so a
    // second session in that tab would inherit the first one's cap and could be
    // cut short within minutes. endSession clears it.
    const first = armSession(T0)
    const after = endSession(null)

    expect(first.signedInAt).toBe(T0)
    expect(after.signedInAt).toBeNull()

    // Signed in again an hour before the first session's cap would have hit,
    // and working steadily past it.
    const second = busy(T0 + 7 * HOUR, T0 + 8 * HOUR + 5 * MIN)

    expect(sessionTick(second, console_, T0 + 8 * HOUR + 5 * MIN)).toEqual({
      kind: "none",
    })
    // Its own cap is eight hours from ITS sign-in.
    expect(sessionTick(second, console_, T0 + 15 * HOUR)).toEqual({
      kind: "expired",
      reason: "cap",
    })
  })
})

describe("sessionTick · the student app", () => {
  it("never warns and never caps, however long it sits", () => {
    const engine = armSession(T0)

    // Every interval that would have meant something on the console or the
    // portal, and means nothing here: the 28th minute, the 30th, the 8th and
    // 12th hour. A phone was ruled out of all of them.
    for (const elapsed of [28 * MIN, 30 * MIN, 8 * HOUR, 12 * HOUR, 29 * DAY]) {
      expect(sessionTick(engine, student, T0 + elapsed)).toEqual({
        kind: "none",
      })
    }
  })

  it("holds right up to the last second of the 30th day", () => {
    const engine = armSession(T0)

    expect(sessionTick(engine, student, T0 + 30 * DAY - 1000)).toEqual({
      kind: "none",
    })
  })

  it("ends at exactly 30 days, and calls it a refused refresh", () => {
    // SA:1382 — `if (REFRESH_DAYS && now - this._sxAt >= REFRESH_DAYS *
    // 86400000) { expire("refresh"); return; }`. The reason is what puts the
    // student's own sentence on the banner, tested below.
    const engine = armSession(T0)

    expect(sessionTick(engine, student, T0 + 30 * DAY)).toEqual({
      kind: "expired",
      reason: "refresh",
    })
    expect(sessionTick(engine, student, T0 + 45 * DAY)).toEqual({
      kind: "expired",
      reason: "refresh",
    })
  })

  it("names the ending with the sentence the ruling gives verbatim", () => {
    expect(sessionExpiredTitle(student, "refresh")).toBe(
      "Your session ended — please sign in again"
    )
  })

  it("measures the 30 days from sign-in, not from the last thing tapped", () => {
    // A student who opens the app every single day still signs in again on the
    // 30th: the window runs from the session's start, and activity does not
    // push it out. The server's refresh token expires on the same terms.
    let engine = armSession(T0)
    for (let day = 1; day < 30; day += 1) {
      engine = noteSessionActivity(engine, T0 + day * DAY)
    }

    expect(sessionTick(engine, student, T0 + 30 * DAY)).toEqual({
      kind: "expired",
      reason: "refresh",
    })
  })

  it("enforces nothing at all once signed out", () => {
    expect(sessionTick(idleSession(), student, T0 + 60 * DAY)).toEqual({
      kind: "none",
    })
  })
})

describe("sessionTick · the branch order, as the canvas writes it", () => {
  /**
   * The canvas checks cap, then the refresh window, then idleness, each branch
   * returning before the next can run (MI:5022-5027 · IP:2055-2060 ·
   * SA:1381-1386). No shipped app carries all three numbers, so the ordering is
   * proved against a policy made here — which is the point: the order is a
   * property of the engine, not an accident of which app happens to use it.
   */
  const all: SessionPolicy = {
    key: "qv-sx-test",
    idleMinutes: 30,
    capHours: 8,
    refreshDays: 30,
    why: "",
    expTitle: null,
  }

  it("names the cap over a refresh window that has also elapsed", () => {
    expect(sessionTick(armSession(T0), all, T0 + 31 * DAY)).toEqual({
      kind: "expired",
      reason: "cap",
    })
  })

  it("names the refresh window over idleness, and opens no warning first", () => {
    const engine = armSession(T0)
    const capless: SessionPolicy = { ...all, capHours: 0 }

    // Idle for the whole 30 days, so the idle branch would have fired on the
    // 30th minute had it run first. It does not: the refresh branch returns.
    expect(sessionTick(engine, capless, T0 + 30 * DAY)).toEqual({
      kind: "expired",
      reason: "refresh",
    })
    // And the refresh window gets no countdown before it, exactly as the cap
    // gets none. Two minutes before the 30th day is an ordinary moment.
    expect(
      sessionTick(
        noteSessionActivity(engine, T0 + 30 * DAY - 3 * MIN),
        capless,
        T0 + 30 * DAY - 2 * MIN
      )
    ).toEqual({ kind: "none" })
  })
})

describe("sessionTick · signed out", () => {
  it("enforces nothing while no session is armed", () => {
    expect(sessionTick(idleSession(), console_, T0 + 9 * HOUR)).toEqual({
      kind: "none",
    })
    expect(sessionTick(endSession("idle"), console_, T0 + 9 * HOUR)).toEqual({
      kind: "none",
    })
  })
})

describe("armSession · a resumed session", () => {
  it("measures the cap from the original sign-in, not from the resume", () => {
    // A reload seven hours in: the cap is one hour away, not eight.
    const reloadAt = T0 + 7 * HOUR
    const resumed = armSession(reloadAt, T0)

    expect(resumed.signedInAt).toBe(T0)
    expect(sessionTick(resumed, console_, T0 + 8 * HOUR)).toEqual({
      kind: "expired",
      reason: "cap",
    })
  })

  it("starts idleness again from the resume, since loading the page IS activity", () => {
    const reloadAt = T0 + 7 * HOUR
    const resumed = armSession(reloadAt, T0)

    expect(resumed.lastActivityAt).toBe(reloadAt)
    expect(sessionTick(resumed, console_, reloadAt + 28 * MIN)).toEqual({
      kind: "warn",
      secondsLeft: 120,
    })
  })

  it("is the ordinary sign-in when no start is handed to it", () => {
    expect(armSession(T0)).toEqual(armSession(T0, T0))
  })
})

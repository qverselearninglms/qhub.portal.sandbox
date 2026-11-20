// @vitest-environment happy-dom
import { act, type ReactElement, StrictMode, useEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  readKeptSessionDrafts,
  resetKeptSessionDrafts,
  resetSessionDrafts,
  seedSessionDrafts,
  setSessionDraft,
} from "@/lib/session/drafts"
import {
  type SessionApp,
  type SessionEndReason,
  sessionExpiredBody,
  sessionExpiredTitle,
  sessionPolicy,
} from "@/lib/session/policy"
import {
  type SessionEndRecord,
  sessionDraftsAreMine,
  writeSessionEnd,
} from "@/lib/session/store"
import {
  type SessionEndBannerVals,
  type SessionTimeoutVals,
  useSessionEndBanner,
  useSessionTimeout,
} from "@/lib/session/useSessionTimeout"

/**
 * The engine as the browser runs it: listeners, the channel, the ticker.
 *
 * policy.test.ts proves the arithmetic — this proves the plumbing around it.
 * The ruling's cross-tab clauses ("one active tab keeps the others alive and
 * dismisses their warnings", "a sign-out in one tab signs out every tab") are
 * only true if the channel is actually joined, actually listened to and
 * actually closed again, and none of that is provable from a pure function.
 *
 * `BroadcastChannel` is replaced with a deterministic in-memory one so the test
 * can BE the other tab, and so delivery does not depend on what happy-dom's own
 * implementation chooses to do between two channels in one process.
 */

const T0 = 1_760_000_000_000
const MIN = 60000

type Sent = { readonly name: string; readonly data: unknown }

class FakeChannel {
  static live: FakeChannel[] = []
  static sent: Sent[] = []

  onmessage: ((event: { data: unknown }) => void) | null = null
  closed = false

  constructor(readonly name: string) {
    FakeChannel.live.push(this)
  }

  postMessage(data: unknown) {
    FakeChannel.sent.push({ name: this.name, data })

    for (const channel of FakeChannel.live) {
      if (channel === this || channel.closed) continue
      if (channel.name !== this.name) continue
      channel.onmessage?.({ data })
    }
  }

  close() {
    this.closed = true
    FakeChannel.live = FakeChannel.live.filter((c) => c !== this)
  }
}

/** Everything the hook posted, in order. */
const sentTypes = () => FakeChannel.sent.map((m) => (m.data as { t: string }).t)

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }

let host: HTMLElement
let root: ReturnType<typeof createRoot>

const mount = async (element: ReactElement) => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(element)
  })
}

const advance = async (ms: number) => {
  await act(async () => {
    vi.advanceTimersByTime(ms)
  })
}

/**
 * A phone that was asleep, or a tab the browser backgrounded: the clock moved,
 * the ticker did not get two and a half million turns.
 *
 * `advance` fires the hook's 1s ticker once per second of the span it is given,
 * which is right for a span measured in minutes and ruinous for one measured in
 * days. The student app's 30-day window is 2,592,000 ticks; the three cases
 * that crossed it spent ~800ms each firing them, against 13ms for the slowest
 * other case in this file, and that was enough to blow vitest's 5s default
 * whenever the machine was busy with the rest of the suite.
 *
 * None of those ticks were buying coverage. policy.ts §1 states the engine's
 * countdown is DERIVED from a deadline rather than decremented, expressly so
 * that "a throttled or stalled ticker can only ever be late to notice — never
 * wrong about the time" — so the NUMBER of ticks taken to cross a span is the
 * one property this port is designed not to have. Firing all of them tests the
 * canvas's decrementing counter, which is the thing §1 refused to port.
 *
 * So: move the clock the whole way, then let ONE tick observe it. The jump
 * carries the pending tick with it, so that tick lands on `T0 + ms` exactly.
 * Asserted rather than assumed — a case that advanced a non-multiple of a
 * second beforehand would land early and quietly move every boundary
 * assertion written against it.
 *
 * `advance` stays the right call for a span a real ticker would really tick
 * through, and "expires once, not once per tick" still fires 2,700 of them.
 */
const sleepUntil = async (ms: number) => {
  // A canary on the hook's own 1s cadence, installed immediately before the
  // jump, because landing the clock correctly is only half of what this helper
  // claims — the other half is that ONE tick ran and looked. Those two are not
  // the same assertion, and a `setSystemTime(T0 + ms)` + `advance(0)` form
  // lands the clock in exactly the right place while firing nothing at all,
  // which would leave every "nothing had happened yet" assertion below passing
  // vacuously, including the one second short of the 30-day boundary.
  let canary = 0
  const id = window.setInterval(() => {
    canary += 1
  }, 1000)

  vi.setSystemTime(T0 + ms - 1000)
  await advance(1000)
  window.clearInterval(id)

  expect({ at: Date.now() - T0, canary }).toEqual({ at: ms, canary: 1 })
}

/* --------------------------------------------------------------- harness -- */

/**
 * What the harness saw, in a holder rather than in bare module variables: a
 * component may not reassign anything declared outside it, and the lint rule
 * that says so is right — this is a side effect of rendering.
 */
const seen: {
  vals: SessionTimeoutVals | null
  banner: SessionEndBannerVals | null
  ended: (SessionEndReason | null)[]
  restored: SessionEndRecord[]
  /** Sign in again in the SAME tab, without remounting the hook. */
  signIn: (() => void) | null
  /**
   * Name the account a commit LATER than `authed` — what a shell that resolves
   * its identity from a second source does, and what the hook's one-shot restore
   * used to lose the words of.
   */
  setAccount: ((account: string | null) => void) | null
} = {
  vals: null,
  banner: null,
  ended: [],
  restored: [],
  signIn: null,
  setAccount: null,
}

const Harness = ({
  app,
  view = "students",
  where = "Students",
  drafts = { msgDraft: "Dear parents," },
  account: initialAccount = null,
  seedKept = false,
}: {
  app: SessionApp
  view?: string | null
  where?: string | null
  drafts?: Record<string, string>
  account?: string | null
  /**
   * What the two production shells do in `onRestore` and this harness otherwise
   * does not: put the kept record's drafts into the registry the composers claim
   * from, gated on the same strict account match. Opt-in, so the tests that only
   * watch `seen.restored` are unaffected.
   */
  seedKept?: boolean
}) => {
  const [authed, setAuthed] = useState(true)
  const [account, setAccount] = useState(initialAccount)

  const values = useSessionTimeout({
    app,
    authed,
    view,
    where,
    drafts,
    account,
    onEnd: (reason) => {
      seen.ended.push(reason)
      setAuthed(false)
    },
    onRestore: (record) => {
      seen.restored.push(record)
      if (seedKept && sessionDraftsAreMine(record.account, account)) {
        seedSessionDrafts(app, record.drafts)
      }
    },
  })

  useEffect(() => {
    seen.vals = values
    seen.signIn = () => setAuthed(true)
    seen.setAccount = (next) => setAccount(next)
  })

  return null
}

const BannerHarness = ({ app }: { app: SessionApp }) => {
  const values = useSessionEndBanner(app)

  useEffect(() => {
    seen.banner = values
  })

  return null
}

const stored = (key: string) => {
  const raw = localStorage.getItem(key)

  return raw ? (JSON.parse(raw) as Record<string, unknown>) : null
}

beforeEach(() => {
  actEnv.IS_REACT_ACT_ENVIRONMENT = true
  vi.useFakeTimers()
  vi.setSystemTime(T0)
  vi.stubGlobal("BroadcastChannel", FakeChannel)
  FakeChannel.live = []
  FakeChannel.sent = []
  localStorage.clear()
  // AND sessionStorage, which holds the per-tab screen (`writeSessionView`).
  // Without this a case that expired on its default view leaves
  // `qv-sx-{app}-view` behind, and the next case's seeded record is overlaid
  // by the previous one's screen. In a real tab the key is taken on restore
  // and dies with the tab; in one JSDOM window every case shares it.
  sessionStorage.clear()
  resetSessionDrafts("console")
  resetSessionDrafts("portal")
  resetSessionDrafts("student")
  resetKeptSessionDrafts("console")
  resetKeptSessionDrafts("portal")
  resetKeptSessionDrafts("student")
  seen.vals = null
  seen.banner = null
  seen.ended = []
  seen.restored = []
  seen.signIn = null
  seen.setAccount = null
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  host.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/* ----------------------------------------------------------------- tests -- */

describe("the console, idle", () => {
  it("opens the warning on 2:00 at the 28th minute and expires at zero", async () => {
    await mount(<Harness app="console" />)

    await advance(27 * MIN + 59000)
    expect(seen.vals?.sxWarnOn).toBe(false)

    await advance(1000)
    expect(seen.vals?.sxWarnOn).toBe(true)
    expect(seen.vals?.sxLeft).toBe("2:00")

    await advance(60000)
    expect(seen.vals?.sxLeft).toBe("1:00")

    await advance(59000)
    expect(seen.vals?.sxLeft).toBe("0:01")
    expect(seen.ended).toEqual([])

    await advance(1000)
    expect(seen.ended).toEqual(["idle"])
    expect(seen.vals?.sxWarnOn).toBe(false)
  })

  it("keeps the screen and the open draft the banner promises", async () => {
    await mount(
      <Harness app="console" view="institutions" where="Institutions" />
    )

    await advance(30 * MIN)

    expect(stored("qv-sx-console")).toEqual({
      view: "institutions",
      drafts: { msgDraft: "Dear parents," },
      at: T0 + 30 * MIN,
      reason: "idle",
      where: "Institutions",
    })
  })

  it("expires once, not once per tick", async () => {
    await mount(<Harness app="console" />)

    await advance(45 * MIN)

    expect(seen.ended).toEqual(["idle"])
  })

  it("is held open by activity in this tab", async () => {
    await mount(<Harness app="console" />)

    await advance(20 * MIN)
    window.dispatchEvent(new Event("mousemove"))

    await advance(20 * MIN)
    expect(seen.vals?.sxWarnOn).toBe(false)
    expect(seen.ended).toEqual([])

    await advance(8 * MIN)
    expect(seen.vals?.sxWarnOn).toBe(true)
  })

  it("same-tab activity dismisses the warning", async () => {
    // The ruling's "any activity also dismisses". Worth its own test because
    // it is the one place the port goes FURTHER than the canvas: there, a bump
    // only posts to the channel, which never delivers to the sender, so the
    // tab being touched kept counting down. Here the deadline moves and the
    // warning recomputes from it.
    await mount(<Harness app="console" />)

    await advance(28 * MIN + 30000)
    expect(seen.vals?.sxWarnOn).toBe(true)

    await act(async () => {
      window.dispatchEvent(new Event("pointerdown"))
    })

    expect(seen.vals?.sxWarnOn).toBe(false)
    expect(seen.ended).toEqual([])

    // And the 30 minutes runs again from the press, not from sign-in.
    await advance(28 * MIN - 1000)
    expect(seen.vals?.sxWarnOn).toBe(false)

    await advance(1000)
    expect(seen.vals?.sxWarnOn).toBe(true)
  })

  it("throttles activity to one broadcast a second", async () => {
    await mount(<Harness app="console" />)

    await advance(5 * MIN)
    window.dispatchEvent(new Event("mousemove"))
    window.dispatchEvent(new Event("keydown"))
    window.dispatchEvent(new Event("wheel"))

    expect(sentTypes()).toEqual(["act"])

    await advance(1000)
    window.dispatchEvent(new Event("pointerdown"))

    expect(sentTypes()).toEqual(["act", "act"])
  })
})

describe("across the tabs of one app", () => {
  it("dismisses the warning when another tab reports activity", async () => {
    await mount(<Harness app="console" />)
    const other = new BroadcastChannel("qv-sx-console")

    await advance(28 * MIN + 30000)
    expect(seen.vals?.sxWarnOn).toBe(true)

    await act(async () => {
      other.postMessage({ t: "act", at: Date.now() })
    })
    expect(seen.vals?.sxWarnOn).toBe(false)

    // And the clock restarted from that activity, not from sign-in.
    await advance(28 * MIN - 1000)
    expect(seen.vals?.sxWarnOn).toBe(false)

    await advance(1000)
    expect(seen.vals?.sxWarnOn).toBe(true)
    expect(seen.ended).toEqual([])
  })

  it("does not hear its own activity twice", async () => {
    await mount(<Harness app="console" />)
    // Another tab of a DIFFERENT app must not keep this one alive.
    const elsewhere = new BroadcastChannel("qv-sx-portal")

    await advance(28 * MIN)
    await act(async () => {
      elsewhere.postMessage({ t: "act", at: Date.now() })
    })

    expect(seen.vals?.sxWarnOn).toBe(true)
  })

  it("ends this session when another tab expires, keeping the banner", async () => {
    await mount(<Harness app="console" />)
    const other = new BroadcastChannel("qv-sx-console")

    await act(async () => {
      other.postMessage({ t: "out", reason: "cap" })
    })

    expect(seen.ended).toEqual(["cap"])
    expect(stored("qv-sx-console")?.reason).toBe("cap")
    // It answers with no broadcast of its own — two tabs cannot bounce it.
    expect(sentTypes()).toEqual(["out"])
  })

  /**
   * THE SCREEN KEPT IS THIS TAB'S, NOT WHICHEVER TAB EXPIRED FIRST.
   *
   * Reported by QHub staff: "On the Institution drawer, if I spend some time
   * without being active there, I would be redirected to the home page that
   * lists out all the institutions."
   *
   * `expire()` reads any existing record and, when it HAS a view, keeps it —
   * `first && first.view ? { ...first, drafts } : { view: latest.current.view,
   * ... }`. First writer wins. That rule is right for `reason` (a network
   * blip must not overwrite a real cap) and wrong for `view`: a console
   * operator with the estate list in one tab and an institution open in
   * another gets whichever tab expired first, and the list is the likelier
   * one — it is where every session starts. On sign-in the shell does
   * `router.replace(record.view)`, so the drawer they were working in is
   * replaced by the list, which reads exactly like being redirected home.
   *
   * Seeded AFTER mount, deliberately: a record present at mount is taken by
   * the sign-in restore (`takeSessionEnd`) and would never reach `expire()`.
   * That is also why this needs two tabs to show up at all.
   */
  it("restores the screen THIS tab was on, not the one another tab expired from", async () => {
    await mount(
      <Harness app="console" view="/platform/123" where="Kano Poly" />
    )

    // The other tab, on the estate list, reached its deadline first and wrote
    // the shared record. Seeded AFTER mount on purpose: a record present at
    // mount is consumed by the sign-in restore and would never reach expire().
    localStorage.setItem(
      "qv-sx-console",
      JSON.stringify({
        view: "/platform",
        drafts: {},
        at: Date.now(),
        reason: "idle",
        where: "Institutions",
      })
    )

    await advance(30 * MIN)
    expect(seen.ended).toEqual(["idle"])

    // The SHARED record still keeps the first view, deliberately — `reason`
    // depends on that rule and nothing here changes it.
    expect(stored("qv-sx-console")?.view).toBe("/platform")

    await act(async () => {
      seen.signIn?.()
    })

    // What the shell acts on (`router.replace(record.view)`) is this tab's own
    // screen, which is the whole point: the operator goes back to the drawer
    // they were in, not to the estate list another tab expired from.
    expect(seen.restored).toHaveLength(1)
    expect(seen.restored[0]?.view).toBe("/platform/123")
    expect(seen.restored[0]?.where).toBe("Kano Poly")

    // And the drafts still come from the shared record, which is where they
    // belong — a person's half-typed words are theirs in any tab.
    expect(seen.restored[0]?.drafts).toEqual({ msgDraft: "Dear parents," })

    // Taken exactly once: a second sign-in restores nothing.
    expect(sessionStorage.getItem("qv-sx-console-view")).toBeNull()
  })

  it("ends this session when another tab signs out deliberately, keeping nothing", async () => {
    await mount(<Harness app="console" />)
    const other = new BroadcastChannel("qv-sx-console")

    await act(async () => {
      other.postMessage({ t: "out", reason: null })
    })

    expect(seen.ended).toEqual([null])
    expect(stored("qv-sx-console")).toBeNull()
  })
})

describe("the two actions on the warning", () => {
  it("Stay signed in dismisses it here and in every other tab", async () => {
    await mount(<Harness app="console" />)

    await advance(28 * MIN)
    expect(seen.vals?.sxWarnOn).toBe(true)

    await act(async () => {
      seen.vals?.sxStay()
    })

    expect(seen.vals?.sxWarnOn).toBe(false)
    expect(sentTypes()).toEqual(["act"])
    expect(seen.ended).toEqual([])
  })

  it("Sign out now keeps nothing", async () => {
    await mount(<Harness app="console" />)

    await advance(28 * MIN)
    // A record from an earlier expiry, which a deliberate sign-out must clear.
    localStorage.setItem("qv-sx-console", JSON.stringify({ view: "tickets" }))

    await act(async () => {
      seen.vals?.sxNow()
    })

    expect(seen.ended).toEqual([null])
    expect(stored("qv-sx-console")).toBeNull()
    expect(sentTypes()).toEqual(["out"])
  })

  /**
   * "Sign out now keeps nothing" HAS TO INCLUDE THIS TAB'S SCREEN.
   *
   * `clearSessionEnd` clears the per-tab view alongside the shared record, and
   * nothing asserted it: dropping that line left all 199 cases green, which is
   * a surviving mutation and the reason this exists.
   *
   * The key is SEEDED first, deliberately. Asserting it is null without ever
   * writing it passes whatever the code does — the predicate has to be able to
   * flip before the assertion means anything.
   */
  it("Sign out now clears this tab's screen too", async () => {
    await mount(<Harness app="console" />)

    sessionStorage.setItem(
      "qv-sx-console-view",
      JSON.stringify({ view: "/platform/123", where: "Kano Poly" })
    )
    // The premise: it really is there before the sign-out.
    expect(sessionStorage.getItem("qv-sx-console-view")).not.toBeNull()

    await advance(28 * MIN)
    await act(async () => {
      seen.vals?.sxNow()
    })

    expect(seen.ended).toEqual([null])
    expect(stored("qv-sx-console")).toBeNull()
    expect(sessionStorage.getItem("qv-sx-console-view")).toBeNull()
  })

  it("signs the other tabs out when the shell's own control is used", async () => {
    await mount(<Harness app="console" />)

    await act(async () => {
      seen.vals?.signOutEverywhere()
    })

    // The shell's existing handler does its own teardown, so this does not.
    expect(seen.ended).toEqual([])
    expect(FakeChannel.sent).toEqual([
      { name: "qv-sx-console", data: { t: "out", reason: null } },
    ])
  })
})

describe("the institution portal", () => {
  it("opens the warning at the 58th minute and expires at the 60th", async () => {
    await mount(<Harness app="portal" />)

    await advance(57 * MIN + 59000)
    expect(seen.vals?.sxWarnOn).toBe(false)

    await advance(1000)
    expect(seen.vals?.sxWarnOn).toBe(true)
    expect(seen.vals?.sxLeft).toBe("2:00")

    await advance(2 * MIN)
    expect(seen.ended).toEqual(["idle"])
    expect(stored("qv-sx-portal")?.reason).toBe("idle")
  })
})

describe("the student app", () => {
  const DAY = 24 * 60 * MIN

  it("watches nothing — no listeners and no warning, for 29 days", async () => {
    await mount(<Harness app="student" view="learn" where="Courses" />)

    // Past `bump`'s one-second throttle FIRST. A pointer dispatched in the same
    // millisecond as the sign-in is swallowed by that throttle whether a
    // listener is bound or not, so asserting on it proves nothing — which is
    // exactly how this assertion used to pass on a build that bound the
    // student's listeners. The console's counterpart above posts an "act" from
    // this same sequence; here nothing is bound, so nothing is posted.
    await advance(2000)
    window.dispatchEvent(new Event("mousemove"))
    window.dispatchEvent(new Event("keydown"))
    expect(sentTypes()).toEqual([])

    // Sampled ACROSS the span, not only at its end. The single
    // `advance(29 * DAY)` this replaces observed the 29th day and no day
    // before it; four samples cost the same as one and say WHICH day a wrong
    // deadline first bites on. Written out as four literal rows rather than
    // computed from a loop, so that a build which breaks the invariant cannot
    // also supply the expectation.
    const sampled: unknown[] = []

    for (const day of [1, 14, 28, 29]) {
      await sleepUntil(day * DAY)

      sampled.push({
        day,
        ended: [...seen.ended],
        warnOn: seen.vals?.sxWarnOn,
        body: seen.vals?.sxBody,
        record: stored("qv-sx-student"),
      })
    }

    expect(sampled).toEqual([
      { day: 1, ended: [], warnOn: false, body: "", record: null },
      { day: 14, ended: [], warnOn: false, body: "", record: null },
      { day: 28, ended: [], warnOn: false, body: "", record: null },
      { day: 29, ended: [], warnOn: false, body: "", record: null },
    ])
  })

  it("does tick, and signs out at 30 days with the refresh reason", async () => {
    await mount(<Harness app="student" view="learn" where="Courses" />)

    // The boundary as a pair of adjacent ticks one second apart: the clock
    // jumps to a second short of the window and ONE tick looks, then a real
    // second passes and the next tick looks again. What the jump drops is
    // 2,591,999 ticks that could only have answered "none".
    await sleepUntil(30 * DAY - 1000)
    expect(seen.ended).toEqual([])

    await advance(1000)

    expect(seen.ended).toEqual(["refresh"])
    expect(stored("qv-sx-student")?.reason).toBe("refresh")
    // And still no warning was ever opened: the 30 days expires straight to the
    // banner, exactly as the cap does.
    expect(seen.vals?.sxWarnOn).toBe(false)
  })

  it("names the ending with the student's own drawn sentence", async () => {
    await mount(<Harness app="student" view="learn" where="Courses" />)
    // Reaching the expiry is setup here, not the claim; the claim is the
    // sentence the banner then carries.
    await sleepUntil(30 * DAY)

    const first = host
    await act(async () => {
      root.unmount()
    })
    first.remove()

    await mount(<BannerHarness app="student" />)

    expect(seen.banner?.sxExpOn).toBe(true)
    expect(seen.banner?.sxExpTitle).toBe(
      "Your session ended — please sign in again"
    )
  })

  it("keeps its 30 days across reloads rather than restarting them", async () => {
    // Signed in 29 days and 23 hours ago; the app is reopened now. An hour
    // later it is the 30th day, and a reopened phone does not get a fresh
    // month — which is the whole reason the start is written down.
    localStorage.setItem("qv-sx-student-at", String(T0 - (30 * DAY - 60 * MIN)))

    await mount(<Harness app="student" view="learn" where="Courses" />)

    await advance(60 * MIN - 1000)
    expect(seen.ended).toEqual([])

    await advance(1000)
    expect(seen.ended).toEqual(["refresh"])
  })

  it("still signs out in every tab", async () => {
    await mount(<Harness app="student" view="learn" where="Courses" />)
    const other = new BroadcastChannel("qv-sx-student")

    await act(async () => {
      other.postMessage({ t: "out", reason: "refresh" })
    })

    expect(seen.ended).toEqual(["refresh"])
    expect(stored("qv-sx-student")?.where).toBe("Courses")
  })
})

describe("signing in again", () => {
  it("takes back the view and the drafts, and clears the key", async () => {
    localStorage.setItem(
      "qv-sx-portal",
      JSON.stringify({
        view: "grading",
        drafts: { msgDraft: "half a sentence" },
        at: T0 - MIN,
        reason: "idle",
        where: "Grading",
      })
    )

    await mount(<Harness app="portal" />)

    expect(seen.restored).toHaveLength(1)
    expect(seen.restored[0]?.view).toBe("grading")
    expect(seen.restored[0]?.drafts).toEqual({ msgDraft: "half a sentence" })
    expect(localStorage.getItem("qv-sx-portal")).toBeNull()
  })
})

describe("what the canvas leaks", () => {
  it("expires exactly once under StrictMode's double mount", async () => {
    await mount(
      <StrictMode>
        <Harness app="console" />
      </StrictMode>
    )

    await advance(30 * MIN)

    expect(seen.ended).toEqual(["idle"])
  })

  it("stops ticking, listening and hearing the channel on unmount", async () => {
    await mount(<Harness app="console" />)
    const other = new BroadcastChannel("qv-sx-console")

    await act(async () => {
      root.unmount()
    })

    await advance(2 * 60 * MIN)
    window.dispatchEvent(new Event("mousemove"))
    await act(async () => {
      other.postMessage({ t: "out", reason: "cap" })
    })

    expect(seen.ended).toEqual([])
    expect(sentTypes()).toEqual(["out"])
    expect(stored("qv-sx-console")).toBeNull()
  })
})

describe("the banner an ended session leaves", () => {
  it("names the reason and the screen", async () => {
    localStorage.setItem(
      "qv-sx-portal",
      JSON.stringify({
        view: "students",
        drafts: {},
        at: T0,
        reason: "idle",
        where: "Students",
      })
    )

    await mount(<BannerHarness app="portal" />)

    expect(seen.banner?.sxExpOn).toBe(true)
    expect(seen.banner?.sxExpTitle).toBe(
      "You were signed out after 60 minutes idle"
    )
    expect(seen.banner?.sxExpBody).toBe(
      "Nothing you'd saved was lost. Sign in and you'll land back on Students — with any open draft restored."
    )
  })

  it("shows nothing when the session ended deliberately", async () => {
    await mount(<BannerHarness app="portal" />)

    expect(seen.banner?.sxExpOn).toBe(false)
  })
})

describe("two tabs of one app, both reaching the deadline", () => {
  /**
   * The ruling's central case — a shared registry PC with the app open twice —
   * and the one where a plain write loses data: both tabs share
   * `lastActivityAt`, so both reach the same deadline in the same second, and
   * the second one to write would otherwise replace the first one's record.
   */
  it("keeps every tab's draft, not just the last writer's", async () => {
    await mount(
      <>
        <Harness
          app="console"
          view="institutions"
          where="Institutions"
          drafts={{ nkBody: "half an announcement" }}
        />
        <Harness
          app="console"
          view="tickets"
          where="Tickets"
          drafts={{ tDraft: "a ticket reply" }}
        />
      </>
    )

    await advance(30 * MIN)

    // Both ended, and the banner's promise holds for both of them.
    expect(seen.ended).toEqual(["idle", "idle"])
    expect(stored("qv-sx-console")?.drafts).toEqual({
      nkBody: "half an announcement",
      tDraft: "a ticket reply",
    })
  })

  it("returns the user to the screen of the tab that reached the deadline", async () => {
    await mount(
      <>
        <Harness app="console" view="institutions" where="Institutions" />
        <Harness app="console" view="tickets" where="Tickets" />
      </>
    )

    await advance(30 * MIN)

    // The first tab's ticker got there first, so its screen is the one kept —
    // not whichever tab happened to write last.
    const record = stored("qv-sx-console")
    expect(record?.view).toBe("institutions")
    expect(record?.where).toBe("Institutions")
    expect(record?.at).toBe(T0 + 30 * MIN)
    expect(record?.reason).toBe("idle")
  })
})

describe("a record written by something that does not know the screen", () => {
  /**
   * `performPlatformRefresh` writes one: when the server refuses to rotate a
   * refresh token it records WHY before the tokens go, because otherwise the
   * refusal reaches the sign-in card as a blank screen. It knows the reason and
   * nothing else — no view, no screen name, no drafts — and it does not itself
   * end the session, so the record sits in storage while the console runs on.
   *
   * `sessionEndReasonFromRefusal` reads `error.reason` out of the 401
   * `SESSION_EXPIRED` envelope (B73), so a plain network failure carries
   * neither and the reason comes out "refresh". A wifi drop or a laptop
   * sleeping and waking during an eight-hour console day is enough.
   *
   * The merge must not defer to it. If it did, the ending that really happened
   * would be titled with the blip's reason, and — the record having no view —
   * the ruling's "after sign-in the app RETURNS to that screen" would silently
   * stop working.
   */
  const blip = () =>
    writeSessionEnd("console", {
      view: null,
      drafts: {},
      at: Date.now(),
      reason: "refresh",
      where: null,
    })

  /** Unmount this tab and open the sign-in screen, as signing out does. */
  const reopen = async (element: ReactElement) => {
    await act(async () => {
      root.unmount()
    })
    host.remove()
    await mount(element)
  }

  it("still names the ending that really happened, and the screen", async () => {
    await mount(
      <Harness app="console" view="/platform/tickets" where="Tickets" />
    )

    await advance(5 * MIN)
    blip()
    await advance(25 * MIN)

    expect(seen.ended).toEqual(["idle"])
    expect(stored("qv-sx-console")).toEqual({
      view: "/platform/tickets",
      drafts: { msgDraft: "Dear parents," },
      at: T0 + 30 * MIN,
      reason: "idle",
      where: "Tickets",
    })
  })

  it("leaves the sign-in banner reading the idle sentences", async () => {
    await mount(
      <Harness app="console" view="/platform/tickets" where="Tickets" />
    )

    await advance(5 * MIN)
    blip()
    await advance(25 * MIN)

    await reopen(<BannerHarness app="console" />)

    expect(seen.banner?.sxExpTitle).toBe(
      "You were signed out after 30 minutes idle"
    )
    expect(seen.banner?.sxExpBody).toBe(
      "Nothing you'd saved was lost. Sign in and you'll land back on Tickets — with any open draft restored."
    )
    // The same sentences the policy builds, so a change to either is caught.
    expect(seen.banner?.sxExpTitle).toBe(
      sessionExpiredTitle(sessionPolicy("console"), "idle")
    )
    expect(seen.banner?.sxExpBody).toBe(sessionExpiredBody("Tickets", "idle"))
  })

  it("still returns the person to that screen on the next sign-in", async () => {
    await mount(
      <Harness app="console" view="/platform/tickets" where="Tickets" />
    )

    await advance(5 * MIN)
    blip()
    await advance(25 * MIN)

    await reopen(
      <Harness app="console" view="/platform" where="Institutions" />
    )

    expect(seen.restored).toHaveLength(1)
    expect(seen.restored[0]?.view).toBe("/platform/tickets")
    expect(seen.restored[0]?.drafts).toEqual({ msgDraft: "Dear parents," })
  })

  it("keeps the drafts it does carry, when it carries any", async () => {
    await mount(<Harness app="console" view="/platform" where="Institutions" />)

    await advance(5 * MIN)
    writeSessionEnd("console", {
      view: null,
      drafts: { tDraft: "a sibling's half-typed reply" },
      at: Date.now(),
      reason: "refresh",
      where: null,
    })
    await advance(25 * MIN)

    expect(stored("qv-sx-console")?.drafts).toEqual({
      tDraft: "a sibling's half-typed reply",
      msgDraft: "Dear parents,",
    })
  })
})

describe("drafts a composer registered for itself", () => {
  /**
   * The console's composers live inside dialogs the shell cannot see, so they
   * register their own text (./drafts) and the engine reads the registry when it
   * expires. Without this the warning's "open drafts are kept on this device" is
   * a sentence with nothing behind it on the console.
   */
  it("are kept, though the shell passed none", async () => {
    setSessionDraft("console", "tDraft", "a half-typed reply")
    setSessionDraft("console", "nkTitle", "Reconcile UNILAG's invoices")

    await mount(<Harness app="console" drafts={{}} />)
    await advance(30 * MIN)

    expect(stored("qv-sx-console")?.drafts).toEqual({
      tDraft: "a half-typed reply",
      nkTitle: "Reconcile UNILAG's invoices",
    })
  })

  it("are read at the expiry, not at the mount", async () => {
    await mount(<Harness app="console" drafts={{}} />)

    // The dialog is opened and typed into after the shell was already running,
    // which is the only order this ever happens in.
    await advance(10 * MIN)
    setSessionDraft("console", "nkBody", "What done looks like")
    await advance(20 * MIN)

    expect(stored("qv-sx-console")?.drafts).toEqual({
      nkBody: "What done looks like",
    })
  })

  it("are dropped again when the composer closes", async () => {
    setSessionDraft("console", "tDraft", "a half-typed reply")
    setSessionDraft("console", "tDraft", "")

    await mount(<Harness app="console" drafts={{}} />)
    await advance(30 * MIN)

    expect(stored("qv-sx-console")?.drafts).toEqual({})
  })

  it("give way to what the shell enumerated under the same name", async () => {
    setSessionDraft("console", "msgDraft", "the registry's")

    await mount(<Harness app="console" drafts={{ msgDraft: "the shell's" }} />)
    await advance(30 * MIN)

    expect(stored("qv-sx-console")?.drafts).toEqual({ msgDraft: "the shell's" })
  })
})

describe("whose drafts an ended session kept", () => {
  /**
   * The ruling's reason for the idle rule is that the machine is SHARED — "so a
   * shared registry PC doesn't stay signed in" — and a draft is somebody's
   * unsaved words. So the record says whose session ended, and the union of two
   * tabs' drafts is a union over one person's tabs.
   *
   * The match itself is the shell's, at `onRestore`: this hook is never told
   * which account signs in next. What is proved here is the writing-down, and
   * that two accounts' words are not run together before anybody can match them.
   */
  it("writes the account down, when the shell names one", async () => {
    await mount(<Harness app="portal" account="8812" />)
    await advance(60 * MIN)

    expect(stored("qv-sx-portal")).toEqual({
      view: "students",
      drafts: { msgDraft: "Dear parents," },
      at: T0 + 60 * MIN,
      reason: "idle",
      where: "Students",
      account: "8812",
    })
  })

  it("writes no account at all for a shell that names none", async () => {
    await mount(<Harness app="console" />)
    await advance(30 * MIN)

    expect(stored("qv-sx-console")).not.toHaveProperty("account")
  })

  /**
   * The sibling tab's record, written while this one is still running — which is
   * the only order it happens in, and the only order a test can use: a record
   * already in storage at the mount is TAKEN by the sign-in transition instead.
   */
  const siblingEnded = (account: string) =>
    writeSessionEnd("portal", {
      view: "billing",
      drafts: { "fsDraft:11": "45000" },
      at: Date.now(),
      reason: "idle",
      where: "Billing",
      account,
    })

  it("does not add this account's words to another account's record", async () => {
    // The bursar's tab reached its own deadline first and wrote the record. The
    // registrar's tab, signed in as somebody else on the same PC, reaches its own
    // — and contributes nothing, because a draft restored under the wrong name is
    // a leak and not a courtesy.
    await mount(
      <Harness
        app="portal"
        account="8812"
        drafts={{ "msgDraft:t-4": "Your resit is on the" }}
      />
    )

    await advance(5 * MIN)
    siblingEnded("9017")
    await advance(55 * MIN)

    expect(stored("qv-sx-portal")?.drafts).toEqual({ "fsDraft:11": "45000" })
    expect(stored("qv-sx-portal")?.account).toBe("9017")
  })

  it("unions the words of two tabs of the same account", async () => {
    await mount(
      <Harness
        app="portal"
        account="8812"
        drafts={{ "msgDraft:t-4": "Your resit is on the" }}
      />
    )

    await advance(5 * MIN)
    siblingEnded("8812")
    await advance(55 * MIN)

    expect(stored("qv-sx-portal")?.drafts).toEqual({
      "fsDraft:11": "45000",
      "msgDraft:t-4": "Your resit is on the",
    })
  })

  it("still keeps its own words beside a record nobody signed", async () => {
    // The refused-refresh path writes one of these: it knows why the server
    // said no and nothing about who was signed in. The idle ticker arriving
    // afterwards must not read that as somebody else and drop the draft.
    await mount(<Harness app="portal" account="8812" />)

    await advance(5 * MIN)
    writeSessionEnd("portal", {
      view: null,
      drafts: {},
      at: Date.now(),
      reason: "refresh",
      where: null,
    })
    await advance(55 * MIN)

    expect(stored("qv-sx-portal")?.drafts).toEqual({
      msgDraft: "Dear parents,",
    })
    expect(stored("qv-sx-portal")?.account).toBe("8812")
  })
})

describe("the session start's clock across a reload", () => {
  const HOUR = 60 * MIN

  it("stamps the session start where a reload can find it", async () => {
    await mount(<Harness app="console" />)

    expect(localStorage.getItem("qv-sx-console-at")).toBe(String(T0))
  })

  it("resumes the cap rather than granting a fresh eight hours", async () => {
    // Signed in 7h59m ago, and the shell remounts now — F5, a hard navigation,
    // a route change. The cap is one minute away, not eight hours.
    localStorage.setItem("qv-sx-console-at", String(T0 - (8 * HOUR - MIN)))

    await mount(<Harness app="console" />)

    await advance(MIN - 1000)
    expect(seen.ended).toEqual([])

    await advance(1000)
    expect(seen.ended).toEqual(["cap"])
    expect(stored("qv-sx-console")?.reason).toBe("cap")
    // And the clock is gone, so the next sign-in measures its own cap.
    expect(localStorage.getItem("qv-sx-console-at")).toBeNull()
  })

  it("keeps the same start across a remount, and idleness starts again", async () => {
    await mount(<Harness app="console" />)

    await advance(10 * MIN)

    const firstHost = host
    await act(async () => {
      root.unmount()
    })
    firstHost.remove()

    await mount(<Harness app="console" />)

    expect(localStorage.getItem("qv-sx-console-at")).toBe(String(T0))
    // The reload is itself activity, so the 28th minute is counted from it.
    await advance(28 * MIN - 1000)
    expect(seen.vals?.sxWarnOn).toBe(false)

    await advance(1000)
    expect(seen.vals?.sxWarnOn).toBe(true)
  })

  it("discards a start in the future, so a clock moved back cannot defeat it", async () => {
    localStorage.setItem("qv-sx-console-at", String(T0 + 4 * HOUR))

    await mount(<Harness app="console" />)

    expect(localStorage.getItem("qv-sx-console-at")).toBe(String(T0))
  })

  it("forgets the start on a deliberate sign-out", async () => {
    await mount(<Harness app="console" />)

    await act(async () => {
      seen.vals?.sxNow()
    })

    expect(localStorage.getItem("qv-sx-console-at")).toBeNull()
  })

  it("keeps one for the student app too, whose 30 days runs from sign-in", async () => {
    await mount(<Harness app="student" view="learn" where="Courses" />)

    expect(localStorage.getItem("qv-sx-student-at")).toBe(String(T0))
  })
})

/* ---------------------------------------------- the live draft autosave -- */

const MINE = "8812"
const SOMEBODY_ELSE = "9017"

/** A `{KEY}-drafts` written by a session this test is not running. */
const liveDrafts = (account: string | null, drafts: Record<string, string>) =>
  localStorage.setItem(
    "qv-sx-portal-drafts",
    JSON.stringify(account === null ? { drafts } : { account, drafts })
  )

describe("the live draft autosave", () => {
  /**
   * §73: "every tick (1s), open composer drafts (…Draft, nkTitle, nkBody,
   * msgDraft, tDraft) are written to `{KEY}-drafts` when they change and removed
   * when empty — so a crash, closed tab or reload keeps them, not only an
   * expiry."
   *
   * The expiry snapshot in `{KEY}` only ever exists because a session ENDED. A
   * tab that is killed, closed, or reloaded never runs `expire`, so before this
   * key there was exactly one way to keep a half-typed reply and it was the one
   * way that needs the app to still be running.
   */
  it("writes the open composers down on the tick, with whose they are", async () => {
    await mount(
      <Harness
        app="portal"
        account={MINE}
        drafts={{ "msgDraft:t-4": "The mark was released on" }}
      />
    )

    // Not at the mount: it is the ticker that writes, as drawn.
    expect(localStorage.getItem("qv-sx-portal-drafts")).toBeNull()

    await advance(1000)

    expect(stored("qv-sx-portal-drafts")).toEqual({
      account: MINE,
      drafts: { "msgDraft:t-4": "The mark was released on" },
    })
  })

  it("writes only when they have CHANGED, not once a second", async () => {
    await mount(<Harness app="portal" account={MINE} />)
    await advance(1000)

    const setItem = vi.spyOn(localStorage, "setItem")
    await advance(30_000)

    expect(
      setItem.mock.calls.filter(([key]) => key === "qv-sx-portal-drafts")
    ).toEqual([])
    setItem.mockRestore()

    // And it does write again the moment a composer changes.
    setSessionDraft("portal", "fsDraft:11", "45000")
    await advance(1000)

    expect(stored("qv-sx-portal-drafts")?.drafts).toEqual({
      msgDraft: "Dear parents,",
      "fsDraft:11": "45000",
    })
  })

  it("removes the key when the composers are all empty", async () => {
    await mount(<Harness app="portal" account={MINE} drafts={{}} />)

    setSessionDraft("portal", "msgDraft:t-4", "The mark was released on")
    await advance(1000)
    expect(stored("qv-sx-portal-drafts")?.drafts).toEqual({
      "msgDraft:t-4": "The mark was released on",
    })

    // Cleared on purpose: a key left holding the sentence would restore text the
    // registrar had just deleted.
    setSessionDraft("portal", "msgDraft:t-4", "")
    await advance(1000)

    expect(localStorage.getItem("qv-sx-portal-drafts")).toBeNull()
  })

  it("keeps nothing at all when the shell cannot say whose words they are", async () => {
    // Words that cannot be shown to belong to anybody could never be handed back
    // under the scoping rule, so rather than leave unattributable text on a
    // shared machine, nothing is written. All three shipped shells do name an
    // account; this is the rule a fourth would meet.
    await mount(<Harness app="console" />)

    await advance(5 * MIN)

    expect(localStorage.getItem("qv-sx-console-drafts")).toBeNull()
  })

  it("survives a tab that never got to end", async () => {
    await mount(<Harness app="portal" account={MINE} />)
    await advance(1000)

    const firstHost = host
    await act(async () => {
      root.unmount()
    })
    firstHost.remove()

    // No expiry happened, so there is no `{KEY}` at all — and the words are
    // still here.
    expect(localStorage.getItem("qv-sx-portal")).toBeNull()
    expect(stored("qv-sx-portal-drafts")?.drafts).toEqual({
      msgDraft: "Dear parents,",
    })

    await mount(<Harness app="portal" account={MINE} />)
  })

  it("hands the words to the expiry snapshot and stops holding them", async () => {
    await mount(<Harness app="portal" account={MINE} />)
    await advance(1000)
    expect(localStorage.getItem("qv-sx-portal-drafts")).not.toBeNull()

    await advance(60 * MIN)

    expect(stored("qv-sx-portal")?.drafts).toEqual({
      msgDraft: "Dear parents,",
    })
    // Removed as the canvas's own `expire` removes it, which is also what makes
    // the merge on the way back in unambiguous: a session that ENDED leaves one
    // key or the other, never both.
    expect(localStorage.getItem("qv-sx-portal-drafts")).toBeNull()
  })

  it("writes the next session's words down, not the last one's", async () => {
    // The change-detection ref is what makes the autosave cheap, and a ref left
    // holding the last session's JSON would read this session's identical first
    // draft as unchanged — so it would never be written down at all, and the
    // crash net would be missing for exactly as long as nobody typed anything
    // new.
    await mount(<Harness app="portal" account={MINE} />)
    await advance(1000)

    await act(async () => {
      seen.vals?.sxNow()
    })
    expect(localStorage.getItem("qv-sx-portal-drafts")).toBeNull()

    // Signed in again in the SAME tab — the same hook instance, so the same ref
    // — with the same words still open.
    await act(async () => {
      seen.signIn?.()
    })
    await advance(1000)

    expect(stored("qv-sx-portal-drafts")?.drafts).toEqual({
      msgDraft: "Dear parents,",
    })
  })

  it("keeps what a restore seeded and no composer has claimed yet", async () => {
    // The window between "with any open draft restored" and the moment the
    // person opens the thread it belongs to. The drafts live only in the
    // registry then; left out of the autosave, a reload in that window would
    // find the key empty and drop them.
    liveDrafts(MINE, { "msgDraft:t-4": "The mark was released on" })

    await mount(<Harness app="portal" account={MINE} drafts={{}} />)
    await advance(5 * MIN)

    expect(stored("qv-sx-portal-drafts")?.drafts).toEqual({
      "msgDraft:t-4": "The mark was released on",
    })
  })
})

describe("restoring the live drafts on the way in", () => {
  it("restores them with no expiry record at all", async () => {
    // The crash, the closed tab, the reload: `{KEY}` was never written, so
    // before §73 this session came back to an empty box.
    liveDrafts(MINE, { "msgDraft:t-4": "The mark was released on" })

    await mount(<Harness app="portal" account={MINE} />)

    expect(readKeptSessionDrafts("portal")).toEqual({
      "msgDraft:t-4": "The mark was released on",
    })
    // And no banner-shaped record is invented to carry them: there is no screen
    // to return to and no reason to name.
    expect(seen.restored).toEqual([])
  })

  it("MERGES them with the expiry snapshot rather than choosing one", async () => {
    // The canvas falls back — `getItem(KEY) || getItem(DR)` — and the README
    // says merged. Merged loses nothing: the two keys can only differ by words
    // one of them does not have.
    writeSessionEnd("portal", {
      view: "billing",
      drafts: { "fsDraft:11": "45000" },
      at: T0 - MIN,
      reason: "idle",
      where: "Billing",
      account: MINE,
    })
    liveDrafts(MINE, { "msgDraft:t-4": "The mark was released on" })

    await mount(<Harness app="portal" account={MINE} seedKept />)

    expect(readKeptSessionDrafts("portal")).toEqual({
      "fsDraft:11": "45000",
      "msgDraft:t-4": "The mark was released on",
    })
    // The screen still comes from the expiry record, which is the only one that
    // knows it.
    expect(seen.restored[0]?.view).toBe("billing")
  })

  it("lets the live key win a collision, being the later write", async () => {
    writeSessionEnd("portal", {
      view: "billing",
      drafts: { "fsDraft:11": "45000" },
      at: T0 - MIN,
      reason: "idle",
      where: "Billing",
      account: MINE,
    })
    liveDrafts(MINE, { "fsDraft:11": "45000000" })

    await mount(<Harness app="portal" account={MINE} seedKept />)

    expect(readKeptSessionDrafts("portal")["fsDraft:11"]).toBe("45000000")
  })

  it("refuses another account's words", async () => {
    // The whole reason the key is scoped: the bursar's half-typed fee amount
    // must not be pre-filled under the registrar's name on the same registry PC.
    liveDrafts(SOMEBODY_ELSE, { "fsDraft:11": "45000" })

    await mount(<Harness app="portal" account={MINE} />)

    expect(readKeptSessionDrafts("portal")).toEqual({})
  })

  it("fails closed on words nobody signed", async () => {
    liveDrafts(null, { "fsDraft:11": "45000" })

    await mount(<Harness app="portal" account={MINE} />)

    expect(readKeptSessionDrafts("portal")).toEqual({})
  })

  it("fails closed when the shell itself names no account", async () => {
    liveDrafts(MINE, { "fsDraft:11": "45000" })

    await mount(<Harness app="portal" />)

    expect(readKeptSessionDrafts("portal")).toEqual({})
  })

  it("does not consume the key, so a second reload still finds them", async () => {
    // `{KEY}` is taken and cleared, because a screen restored twice would be
    // wrong. This is the crash net: a reload between the restore and the moment
    // the owning card is opened has to find it still there.
    liveDrafts(MINE, { "msgDraft:t-4": "The mark was released on" })

    await mount(<Harness app="portal" account={MINE} />)

    expect(stored("qv-sx-portal-drafts")?.drafts).toEqual({
      "msgDraft:t-4": "The mark was released on",
    })
  })

  it("waits for a shell that names its account a commit later", async () => {
    // Both shipped shells happen to name the account in the same commit that
    // flips `authed` — the portal sets `meId` and `role` in one callback, /learn
    // derives both from one piece of state — which is an accident of two call
    // sites and not a property of the hook. A one-shot restore refuses such a
    // shell's words once and never offers them again, and the first tick after
    // the account arrives then serialises an empty set over them.
    liveDrafts(MINE, { "msgDraft:t-4": "The mark was released on" })

    await mount(<Harness app="portal" drafts={{}} />)
    await advance(1000)

    // Neither handed back nor destroyed: they cannot be shown to be anybody's
    // yet, and nothing has been written this session to be emptied over them.
    expect(readKeptSessionDrafts("portal")).toEqual({})
    expect(stored("qv-sx-portal-drafts")?.drafts).toEqual({
      "msgDraft:t-4": "The mark was released on",
    })

    await act(async () => {
      seen.setAccount?.(MINE)
    })

    expect(readKeptSessionDrafts("portal")).toEqual({
      "msgDraft:t-4": "The mark was released on",
    })

    // And the autosave carries them on from there rather than emptying the key.
    await advance(1000)
    expect(stored("qv-sx-portal-drafts")?.drafts).toEqual({
      "msgDraft:t-4": "The mark was released on",
    })
  })

  it("asks again for the NEXT session in this tab, having answered for the last", async () => {
    // The restore is answered once per session, and `{KEY}-drafts` is shared by
    // every tab of the app — so a sibling tab still signed in goes on autosaving
    // into it while this one sits on the sign-in card. A second sign-in here has
    // to put the question again rather than stand on the answer it gave the
    // session before, which is what the arming reset is for.
    await mount(<Harness app="portal" account={MINE} drafts={{}} />)
    await act(async () => {
      seen.vals?.sxNow()
    })
    expect(readKeptSessionDrafts("portal")).toEqual({})

    liveDrafts(MINE, { "msgDraft:t-4": "The mark was released on" })
    await act(async () => {
      seen.signIn?.()
    })

    expect(readKeptSessionDrafts("portal")).toEqual({
      "msgDraft:t-4": "The mark was released on",
    })
  })

  it("does not delete the words it refused to hand over", async () => {
    // Refused is refused, not destroyed. They are somebody else's — which is why
    // they are not handed over, and equally why they are not this session's to
    // throw away. The first thing this account types replaces the record anyway.
    liveDrafts(SOMEBODY_ELSE, { "fsDraft:11": "45000" })

    await mount(<Harness app="portal" account={MINE} drafts={{}} />)
    await advance(5 * MIN)

    expect(readKeptSessionDrafts("portal")).toEqual({})
    expect(stored("qv-sx-portal-drafts")).toEqual({
      account: SOMEBODY_ELSE,
      drafts: { "fsDraft:11": "45000" },
    })
  })
})

describe("what the kept-drafts registry may outlive", () => {
  /**
   * The half of the device that is not `localStorage`.
   *
   * A restore hands words to a MODULE-LEVEL registry (../session/drafts,
   * `seedSessionDrafts`) and they wait there for the card that owns them, which
   * may never be opened. Nothing unmounts that the way a composer's own effect
   * cleanup unmounts the open half — and both shipped shells sign out IN PAGE,
   * with no reload to reset the module: the portal drops `role`/`meId`,
   * /learn drops `session`.
   *
   * So the registry is per page instance, the session is not, and a
   * restored-but-unclaimed draft would be gathered by `openDrafts` long after the
   * session it belonged to had ended — and written down under the NEXT account's
   * name, at which point the strict gate PASSES, because the record now
   * truthfully names them. That is the account scoping defeated by the helper
   * added to serve it, so every boundary here empties the registry.
   */
  it("hands nothing of one registrar's to the next person at the machine", async () => {
    liveDrafts(MINE, { "fsDraft:11": "45000 registrar digits" })

    await mount(<Harness app="portal" account={MINE} drafts={{}} />)
    await advance(1000)
    expect(stored("qv-sx-portal-drafts")).toEqual({
      account: MINE,
      drafts: { "fsDraft:11": "45000 registrar digits" },
    })

    // The registrar signs out and walks away. Their words go with the session.
    await act(async () => {
      seen.vals?.sxNow()
    })
    expect(localStorage.getItem("qv-sx-portal-drafts")).toBeNull()

    const firstHost = host
    await act(async () => {
      root.unmount()
    })
    firstHost.remove()

    // The bursar arrives. The module has not been reloaded — this is the same
    // page instance the registrar was signed in on.
    await mount(<Harness app="portal" account={SOMEBODY_ELSE} drafts={{}} />)
    await advance(1000)

    expect(localStorage.getItem("qv-sx-portal-drafts")).toBeNull()
    expect(readKeptSessionDrafts("portal")).toEqual({})
  })

  it("does not carry a registry the LAST session left into this one", async () => {
    // Two production endings pass through none of this hook's boundaries:
    // /learn's 401 handler and the console's MFA refusal both end the session at
    // the shell. Seeded and then left, as those leave it.
    seedSessionDrafts("portal", { "fsDraft:11": "45000 registrar digits" })

    await mount(<Harness app="portal" account={SOMEBODY_ELSE} drafts={{}} />)
    await advance(1000)

    expect(readKeptSessionDrafts("portal")).toEqual({})
    expect(localStorage.getItem("qv-sx-portal-drafts")).toBeNull()
  })

  it("holds nothing in memory once this tab has signed out", async () => {
    liveDrafts(MINE, { "fsDraft:11": "45000" })

    await mount(<Harness app="portal" account={MINE} drafts={{}} />)
    expect(readKeptSessionDrafts("portal")).toEqual({ "fsDraft:11": "45000" })

    await act(async () => {
      seen.vals?.signOutEverywhere()
    })

    expect(readKeptSessionDrafts("portal")).toEqual({})
  })

  it("holds nothing in memory when another tab signs out deliberately", async () => {
    liveDrafts(MINE, { "fsDraft:11": "45000" })

    await mount(<Harness app="portal" account={MINE} drafts={{}} />)
    expect(readKeptSessionDrafts("portal")).toEqual({ "fsDraft:11": "45000" })
    const other = new BroadcastChannel("qv-sx-portal")

    await act(async () => {
      other.postMessage({ t: "out", reason: null })
    })

    expect(readKeptSessionDrafts("portal")).toEqual({})
  })

  it("holds nothing in memory after an expiry, which moved the words", async () => {
    // The expiry gathers them into `{KEY}`, where the next sign-in reads them
    // back THROUGH the account gate. Left in the registry they would be read back
    // around it.
    liveDrafts(MINE, { "fsDraft:11": "45000" })

    await mount(<Harness app="portal" account={MINE} drafts={{}} />)
    await advance(60 * MIN)

    expect(seen.ended).toEqual(["idle"])
    expect(stored("qv-sx-portal")?.drafts).toEqual({ "fsDraft:11": "45000" })
    expect(readKeptSessionDrafts("portal")).toEqual({})
  })
})

describe("what a deliberate sign-out keeps", () => {
  /**
   * §73: "DELIBERATE SIGN-OUT KEEPS NOTHING: any sign-out that isn't an expiry
   * removes `{KEY}`, `{KEY}-at` and `{KEY}-drafts`." Two of the three production
   * paths are in this hook; the third is pinned at the shell that owns it
   * (PlatformShell.test.ts, the console's MFA refusal, which reaches neither).
   */
  const allThree = () => [
    localStorage.getItem("qv-sx-portal"),
    localStorage.getItem("qv-sx-portal-at"),
    localStorage.getItem("qv-sx-portal-drafts"),
  ]

  it("removes all three keys on Sign out now", async () => {
    await mount(<Harness app="portal" account={MINE} />)
    await advance(1000)
    expect(localStorage.getItem("qv-sx-portal-drafts")).not.toBeNull()

    await act(async () => {
      seen.vals?.sxNow()
    })

    expect(allThree()).toEqual([null, null, null])
  })

  it("removes all three on the shell's own Sign out control", async () => {
    await mount(<Harness app="portal" account={MINE} />)
    await advance(1000)

    await act(async () => {
      seen.vals?.signOutEverywhere()
    })

    expect(allThree()).toEqual([null, null, null])
  })

  it("removes all three when another tab signs out deliberately", async () => {
    await mount(<Harness app="portal" account={MINE} />)
    await advance(1000)
    const other = new BroadcastChannel("qv-sx-portal")

    await act(async () => {
      other.postMessage({ t: "out", reason: null })
    })

    expect(seen.ended).toEqual([null])
    expect(allThree()).toEqual([null, null, null])
  })
})

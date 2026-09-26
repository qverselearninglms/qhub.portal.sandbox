// @vitest-environment happy-dom
import { act, type ReactElement, StrictMode, useEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { resetSessionDrafts, setSessionDraft } from "@/lib/session/drafts"
import {
  type SessionApp,
  type SessionEndReason,
  sessionExpiredBody,
  sessionExpiredTitle,
  sessionPolicy,
} from "@/lib/session/policy"
import { type SessionEndRecord, writeSessionEnd } from "@/lib/session/store"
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
} = { vals: null, banner: null, ended: [], restored: [] }

const Harness = ({
  app,
  view = "students",
  where = "Students",
  drafts = { msgDraft: "Dear parents," },
  account = null,
}: {
  app: SessionApp
  view?: string | null
  where?: string | null
  drafts?: Record<string, string>
  account?: string | null
}) => {
  const [authed, setAuthed] = useState(true)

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
    },
  })

  useEffect(() => {
    seen.vals = values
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
  resetSessionDrafts("console")
  resetSessionDrafts("portal")
  resetSessionDrafts("student")
  seen.vals = null
  seen.banner = null
  seen.ended = []
  seen.restored = []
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
  it("arms neither rule — no listeners, no ticker, no expiry", async () => {
    await mount(<Harness app="student" view="learn" where="Courses" />)

    window.dispatchEvent(new Event("mousemove"))
    expect(sentTypes()).toEqual([])

    await advance(31 * 24 * 60 * MIN)

    expect(seen.ended).toEqual([])
    expect(seen.vals?.sxWarnOn).toBe(false)
    expect(seen.vals?.sxBody).toBe("")
    expect(stored("qv-sx-student")).toBeNull()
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
   * `errorCode()` reads a `{ error: { code } }` envelope, so a plain network
   * failure gives null and the reason comes out "refresh". A wifi drop or a
   * laptop sleeping and waking during an eight-hour console day is enough.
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

describe("the cap's clock across a reload", () => {
  const HOUR = 60 * MIN

  it("stamps the session start where a reload can find it", async () => {
    await mount(<Harness app="console" />)

    expect(localStorage.getItem("qv-sx-console-sat")).toBe(String(T0))
  })

  it("resumes the cap rather than granting a fresh eight hours", async () => {
    // Signed in 7h59m ago, and the shell remounts now — F5, a hard navigation,
    // a route change. The cap is one minute away, not eight hours.
    localStorage.setItem("qv-sx-console-sat", String(T0 - (8 * HOUR - MIN)))

    await mount(<Harness app="console" />)

    await advance(MIN - 1000)
    expect(seen.ended).toEqual([])

    await advance(1000)
    expect(seen.ended).toEqual(["cap"])
    expect(stored("qv-sx-console")?.reason).toBe("cap")
    // And the clock is gone, so the next sign-in measures its own cap.
    expect(localStorage.getItem("qv-sx-console-sat")).toBeNull()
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

    expect(localStorage.getItem("qv-sx-console-sat")).toBe(String(T0))
    // The reload is itself activity, so the 28th minute is counted from it.
    await advance(28 * MIN - 1000)
    expect(seen.vals?.sxWarnOn).toBe(false)

    await advance(1000)
    expect(seen.vals?.sxWarnOn).toBe(true)
  })

  it("discards a start in the future, so a clock moved back cannot defeat it", async () => {
    localStorage.setItem("qv-sx-console-sat", String(T0 + 4 * HOUR))

    await mount(<Harness app="console" />)

    expect(localStorage.getItem("qv-sx-console-sat")).toBe(String(T0))
  })

  it("forgets the start on a deliberate sign-out", async () => {
    await mount(<Harness app="console" />)

    await act(async () => {
      seen.vals?.sxNow()
    })

    expect(localStorage.getItem("qv-sx-console-sat")).toBeNull()
  })

  it("keeps no clock for the student app, which has no cap", async () => {
    await mount(<Harness app="student" view="learn" where="Courses" />)

    expect(localStorage.getItem("qv-sx-student-sat")).toBeNull()
  })
})

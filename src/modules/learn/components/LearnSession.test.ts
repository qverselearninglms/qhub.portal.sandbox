import { readFileSync } from "node:fs"
import path from "node:path"

import { beforeEach, describe, expect, it } from "vitest"

import {
  resetKeptSessionDrafts,
  scopedDraftKey,
  seedSessionDrafts,
  takeScopedSessionDraft,
} from "@/lib/session/drafts"
import {
  sessionArms,
  sessionExpiredBody,
  sessionExpiredTitle,
  sessionKeepsStart,
  sessionPolicy,
  sessionWarningBody,
  sessionWatchesActivity,
} from "@/lib/session/policy"
import {
  learnScreenKey,
  learnScreenLabel,
  parseLearnScreen,
  type LearnView,
} from "@/modules/learn/components/LearnShell"

/**
 * The student app's half of the session ruling (bundle 46 README §"Bundle 71" /
 * §"Bundle 72", bundle 47 §"Bundle 73"): a 30-day refresh window, NO idle
 * timeout and NO absolute cap.
 *
 * The engine itself is proved in lib/session. What is proved here is the part
 * that is this app's and nobody else's — that it watches no pointer and opens no
 * warning, that the one rule it does keep is the 30 days, that the banner it
 * draws carries the student's own wording, and the screen it promises to return
 * somebody to.
 *
 * Every sentence asserted below is quoted from "Student App.dc.html" character
 * for character. A paraphrase is the failure this file exists to catch.
 */

const read = (...parts: string[]) =>
  readFileSync(path.join(process.cwd(), ...parts), "utf8")

const page = read("src", "app", "(learn)", "learn", "page.tsx")
const shell = read("src", "modules", "learn", "components", "LearnShell.tsx")
const signIn = read(
  "src",
  "modules",
  "learn",
  "components",
  "StudentSignIn.tsx"
)
const messages = read("src", "modules", "learn", "components", "Messages.tsx")
const discussions = read(
  "src",
  "modules",
  "learn",
  "components",
  "Discussions.tsx"
)
const tokens = read("src", "modules", "learn", "components", "learn-tokens.css")

const VIEWS: LearnView[] = [
  "home",
  "course",
  "lessons",
  "live",
  "disc",
  "assess",
  "medialib",
  "grades",
  "announce",
  "msgs",
]

describe("the student app's ruled session numbers", () => {
  const policy = sessionPolicy("student")

  it("has no idle timeout and no cap, which IS the ruling", () => {
    // README:1638-1639 — "STUDENT APP: 30-day refresh, NO idle timeout
    // (phones; friction > risk). Sign out stays one tap away." The canvas
    // passes `{ idle: 0, cap: 0 }` (SA:1511) and its ticker's idle and cap
    // branches are both dead as a result. A number appearing in either of these
    // later is a policy change, not a fix.
    expect(policy.idleMinutes).toBe(0)
    expect(policy.capHours).toBe(0)
    // So the engine binds no activity listeners for it, and never opens the
    // "Still there?" warning.
    expect(sessionWatchesActivity(policy)).toBe(false)
    // SA:1348 — one string is both the localStorage key and the channel name.
    expect(policy.key).toBe("qv-sx-student")
  })

  it("keeps the 30 days as a client rule, with the ticker to enforce it", () => {
    // SA:1511 — `refreshDays: 30`, enforced by the canvas's own ticker at
    // SA:1382. The server is still the authority (it issues the refresh token
    // with that lifetime and refuses to rotate it afterwards); this side gets
    // there first, which is what lets the banner name the reason rather than
    // leaving a phone to meet a bare failed request.
    expect(policy.refreshDays).toBe(30)
    // Watching no pointer does NOT mean running no clock: this app ticks.
    expect(sessionArms(policy)).toBe(true)
    // And the 30 days is measured from sign-in, so the start is written down —
    // 30 days is a great many reloads to survive.
    expect(sessionKeepsStart(policy)).toBe(true)
  })

  it("has no warning to draw, because nothing here expires on a clock", () => {
    // SA:1383's `pol.idle ? … : ""`. The modal is drawn in this canvas and
    // never opened by its engine; the body is the empty string.
    expect(sessionWarningBody(policy)).toBe("")
  })

  it("never claims a timeout it does not have", () => {
    // SA:1511's `expTitle`, with a literal em dash (U+2014). The reason a
    // student's session ends is the 30 days closing — noticed here by
    // `refreshDays`, or by the server refusing to rotate — or a revocation, and
    // this is the sentence for all of them.
    expect(sessionExpiredTitle(policy, "refresh")).toBe(
      "Your session ended — please sign in again"
    )
    // And the same sentence even if an idle or cap reason reached this app,
    // because it has neither number to name: "You were signed out after 0
    // minutes idle" is the bug this branch exists to prevent.
    expect(sessionExpiredTitle(policy, "idle")).toBe(
      "Your session ended — please sign in again"
    )
    expect(sessionExpiredTitle(policy, "cap")).toBe(
      "Your session ended — please sign in again"
    )
    expect(sessionExpiredTitle(policy, null)).toBe(
      "Your session ended — please sign in again"
    )
  })

  it("promises the screen back, with the draft", () => {
    // SA:1390, as it always renders in practice — a reason is set on every
    // expiry.
    expect(sessionExpiredBody("your course", "refresh")).toBe(
      "Nothing you'd saved was lost. Sign in and you'll land back on your " +
        "course — with any open draft restored."
    )
    // SA:1390's fallback, for a screen with no drawn name.
    expect(sessionExpiredBody(null, "refresh")).toBe(
      "Nothing you'd saved was lost. Sign in and you'll land back on the " +
        "screen you were on — with any open draft restored."
    )
  })
})

describe("the screen the banner names", () => {
  it("is the label this app's own rail draws", () => {
    expect(learnScreenLabel("home")).toBe("Home")
    expect(learnScreenLabel("grades")).toBe("Grades")
    expect(learnScreenLabel("announce")).toBe("Announcements")
  })

  it("says what the rail says, not what the shared canvas map says", () => {
    // SA:1351 is one map for all three canvases: it calls `assess`
    // "Assessments" and `media` "Media", and it has no entry at all for
    // `lessons`, `medialib` or `msgs`. The rail is the drawn list of screen
    // names, so these three are the rail's.
    expect(learnScreenLabel("assess")).toBe("Quizzes & exams")
    expect(learnScreenLabel("medialib")).toBe("Media library")
    expect(learnScreenLabel("lessons")).toBe("Courses")
    expect(learnScreenLabel("msgs")).toBe("Messages")
  })

  it("names a single course the way the canvas does", () => {
    // SA:1351's `course: "your course"` — the one label not in the rail,
    // because a course is opened FROM the rail rather than listed in it.
    expect(learnScreenLabel("course")).toBe("your course")
  })

  it("covers every screen this app has", () => {
    for (const view of VIEWS) {
      expect(learnScreenLabel(view), view).not.toBeNull()
    }
  })
})

describe("the screen an ended session writes down", () => {
  it("carries the course, because 'your course' needs to know which", () => {
    // Without the code a restored session lands on `courses.at(0)` — a real
    // screen under a course nobody asked for.
    expect(learnScreenKey("course", "CSC 201")).toBe("course:CSC 201")
    expect(learnScreenKey("grades", "CSC 201")).toBe("grades")
    expect(learnScreenKey("home", null)).toBe("home")
  })

  it("reads back the view and the course together", () => {
    expect(parseLearnScreen("course:CSC 201")).toEqual({
      view: "course",
      courseCode: "CSC 201",
    })
    expect(parseLearnScreen("msgs")).toEqual({
      view: "msgs",
      courseCode: null,
    })
  })

  it("round-trips every screen", () => {
    for (const view of VIEWS) {
      const code = view === "course" ? "CSC 201" : null
      expect(parseLearnScreen(learnScreenKey(view, code)), view).toEqual({
        view,
        courseCode: code,
      })
    }
  })

  it("refuses a remembered screen that is no longer one", () => {
    // The value comes out of this browser's own storage, so a union that
    // changed between releases must not be set as a view.
    expect(parseLearnScreen("media")).toBeNull()
    expect(parseLearnScreen("overview")).toBeNull()
    expect(parseLearnScreen("")).toBeNull()
    expect(parseLearnScreen(null)).toBeNull()
    expect(parseLearnScreen(undefined)).toBeNull()
  })

  it("refuses a course screen with no course on it", () => {
    // "course" alone names no course, so there is nothing to return anybody
    // to — better the ruled fallback than the wrong course.
    expect(parseLearnScreen("course")).toBeNull()
    expect(parseLearnScreen("course:")).toBeNull()
  })
})

describe("the drafts an ended session keeps", () => {
  beforeEach(() => resetKeptSessionDrafts("student"))

  it("scopes each drawn key to what it was typed against", () => {
    // SA:2071's `msgDraft`, SA:1742's `discDraft`, SA:1743's `replyDraft`.
    expect(scopedDraftKey("msgDraft", "th1")).toBe("msgDraft:th1")
    expect(scopedDraftKey("discDraft", "d1")).toBe("discDraft:d1")
    expect(scopedDraftKey("replyDraft", "d1|p2")).toBe("replyDraft:d1|p2")
  })

  it("hands each kept draft to the composer that owns it, once", () => {
    seedSessionDrafts("student", {
      "msgDraft:th1": "Could I resit the",
      "discDraft:d1": "An AVL rotation keeps",
    })

    expect(takeScopedSessionDraft("student", "msgDraft")).toEqual({
      scope: "th1",
      value: "Could I resit the",
    })
    // Spent: reopening the conversation offers an empty box, not yesterday's
    // sentence a second time.
    expect(takeScopedSessionDraft("student", "msgDraft")).toBeNull()
    expect(takeScopedSessionDraft("student", "discDraft")).toEqual({
      scope: "d1",
      value: "An AVL rotation keeps",
    })
  })
})

describe("the learn page's session wiring", () => {
  it("mounts the engine on the student's own policy", () => {
    expect(page).toMatch(/useSessionTimeout\(\{\s*app: "student",/)
  })

  it("treats the session object as the session, which is what this page has", () => {
    expect(page).toMatch(/authed: signedIn,/)
  })

  it("reports the screen, the course on it, and its drawn label", () => {
    expect(page).toMatch(/view: learnScreenKey\(view, courseCode\),/)
    expect(page).toMatch(/where: learnScreenLabel\(view\),/)
  })

  it("runs one teardown for a sign-out and for an expiry alike", () => {
    expect(page).toMatch(/onEnd: endStudentSession,/)
    expect(page).toMatch(
      /sx\.signOutEverywhere\(\)\s*\n\s*endStudentSession\(\)/
    )
    // And exactly one copy of it. The bearer has to go either way: state
    // cleared without it, and the rehydrate signs the student straight back in.
    expect(page.match(/void logoutFromBackend\(\)/g)).toHaveLength(1)
  })

  it("leaves no banner behind a deliberate sign-out", () => {
    // The logout request can itself 401, try to refresh and be refused, and a
    // refused refresh writes down that the session ended — which would explain
    // an ending to somebody who chose it. An expiry's record is left alone.
    //
    // The RECORD, and nothing else. §73's "any sign-out that isn't an expiry
    // removes `{KEY}`, `{KEY}-at` and `{KEY}-drafts`" is true of this app through
    // the engine, not through here: every path that reaches this branch has
    // already had `useSessionTimeout` clear all three synchronously — the Sign
    // out button calls `signOutEverywhere` immediately before this, and a
    // sign-out arriving over the channel is cleared in the channel's own branch.
    // `clearSessionEnd` is here because it has to run AFTER the logout request
    // settles, which is the one thing the engine cannot do; `{KEY}-drafts` needs
    // no such copy, because `noteRefusedRefresh` writes `{KEY}` alone. Asserted
    // NEGATIVELY on purpose: a second clear here is a line nothing can make fire,
    // and a test that asserted its presence would pass on dead code.
    expect(page).toMatch(
      /if \(reason === null\) \{\s*clearSessionEnd\("student"\)\s*\}/
    )
  })

  it("claims this tab's bearers for the student app, and lets go", () => {
    // /portal and /learn share one pair of localStorage keys on one host, so
    // this is what puts the STUDENT wording on the banner rather than the
    // portal's.
    expect(page).toMatch(
      /setTabSessionApp\("student"\)\s*\n\s*\n\s*return \(\) => setTabSessionApp\(null\)/
    )
  })

  it("returns to the kept screen, and to the course that was open", () => {
    expect(page).toMatch(/const kept = parseLearnScreen\(record\.view\)/)
    expect(page).toMatch(/setView\(kept\.view\)/)
    expect(page).toMatch(
      /if \(kept\.courseCode !== null\) setCourseCode\(kept\.courseCode\)/
    )
  })

  it("hands the kept drafts back to that student and to no other", () => {
    expect(page).toMatch(
      /if \(studentId !== null && record\.account === String\(studentId\)\) \{\s*\n\s*seedSessionDrafts\("student", record\.drafts\)\s*\n\s*\}/
    )
    expect(page).toMatch(
      /account: studentId === null \? null : String\(studentId\),/
    )
  })

  it("names the screen and the open drafts on a refused refresh", () => {
    // `noteRefusedRefresh` writes the reason and cannot know either: a request
    // failing in the background has no view, and it cannot see this tab's
    // composers.
    expect(page).toMatch(/onUnauthorized: \(\) => \{/)
    expect(page).toMatch(
      /const refused = readSessionEnd\("student"\)\s*\n\s*if \(refused === null\) return/
    )
    expect(page).toMatch(
      /drafts: \{ \.\.\.refused\.drafts, \.\.\.readSessionDrafts\("student"\) \},/
    )
    // And the words having MOVED into `{KEY}`, the key that was holding them a
    // second at a time goes — exactly as the engine's own `expire` does it, and
    // here because this is the one ending that passes through no engine path. The
    // EFFECT is pinned in ../../../app/(learn)/learn/session-refusal.test.tsx,
    // which mounts the page and reads the key back; this is the placement, which
    // has to be after the write and inside this handler.
    const wrote = page.indexOf('writeSessionEnd("student", {')
    const cleared = page.indexOf('clearSessionLiveDrafts("student")')
    const ended = page.indexOf('endStudentSession(refused.reason ?? "refresh")')

    expect(wrote).toBeGreaterThan(-1)
    expect(cleared).toBeGreaterThan(wrote)
    expect(ended).toBeGreaterThan(cleared)
    // And exactly one of it in this file: the sign-out branch's copy was removed
    // as unreachable, and a second one there would silently make this ordering
    // assertion pass against the wrong call.
    expect(page.match(/clearSessionLiveDrafts\("student"\)/g)).toHaveLength(1)
    // And it ends the session, rather than leaving a signed-in shell whose
    // every request answers 401 until the student happens to reload — WITH the
    // refusal's own reason. `endStudentSession`'s default is null, which it
    // reads as a deliberate sign-out and answers by clearing the record written
    // two statements above; an argumentless call here deletes this app's only
    // expiry artefact. The behaviour is pinned in
    // ../../../app/(learn)/learn/session-refusal.test.tsx; this is the shape.
    expect(page).toMatch(
      /endStudentSession\(refused\.reason \?\? "refresh"\)\s*\n\s*\},\s*\}\)\s*\n\s*\n\s*return \(\) => apiClient\.setHooks\(\{ onUnauthorized: undefined \}\)/
    )
  })
})

describe("what this app deliberately does NOT draw", () => {
  it("never opens the idle warning, in any of its surfaces", () => {
    // The modal is drawn in this canvas (SA:160-171) and its engine never opens
    // it, because the student app has no idle timeout. Mounting it here would
    // be a state the ruling does not give this app.
    for (const source of [page, shell, signIn, messages, discussions]) {
      expect(source).not.toContain("SessionWarningDialog")
      // The drawn sentence itself, in case the modal is ever rebuilt here by
      // hand rather than mounted.
      expect(source).not.toContain("Still there? You'll be signed out soon")
    }
  })

  it("keeps the canvas's preview trigger out of the product", () => {
    // SA:258 is canvas chrome for demonstrating the engine, not a control
    // anybody here should be handed.
    for (const source of [page, shell, signIn, messages, discussions]) {
      expect(source).not.toContain("Preview session expiry")
      expect(source).not.toContain("Preview idle timeout")
    }
  })
})

describe("where the expired banner mounts", () => {
  it("is the student's own sign-in card", () => {
    // SA:173-178, and it is true of that card whichever refusal it is showing,
    // so it is chrome over it rather than a state inside it.
    expect(signIn).toMatch(/useSessionEndBanner\("student"\)/)
    expect(signIn).toMatch(/<SessionEndedBanner \{\.\.\.expired\} \/>/)
  })

  it("resolves the app's tokens, which that card does not define", () => {
    // The card is its own `data-theme="light"` root OUTSIDE the shell, so
    // learn-tokens.css's `.qhub-learn` block does not reach it and the banner
    // would paint with --surface-solid, --line-strong and --warn all undefined.
    //
    // And the scope is PINNED light where it appears: `.dark .qhub-learn` is an
    // ancestor selector and next-themes puts `.dark` on <html> for every
    // dark-OS phone, so an unmarked scope hands the banner the charcoal set on
    // a card that is fixed light. Both halves are asserted — the attribute
    // here, the stylesheet's `:not()` below — because neither works alone.
    expect(signIn).toMatch(
      /<div className="qhub-learn" data-theme="light">\s*\n\s*<SessionEndedBanner/
    )
    expect(tokens).toMatch(
      /\.dark \.qhub-learn:not\(\[data-theme="light"\]\),\s*\n\s*\[data-theme="dark"\] \.qhub-learn:not\(\[data-theme="light"\]\) \{/
    )
  })
})

describe("the composers that name their own drafts", () => {
  it("keeps a half-written reply against its conversation", () => {
    // SA:2071's `msgDraft`, scoped: the canvas has one open thread, production
    // has a list, and half a sentence to one lecturer must never turn up
    // addressed to another.
    expect(messages).toMatch(
      /useSessionDraft\(\s*"student",\s*scopedDraftKey\("msgDraft", openId \?\? ""\),\s*openId === null \? "" : draft,?\s*\)/
    )
    // Taken on the first render rather than in an effect, so the box is never
    // painted empty and then filled.
    expect(messages).toMatch(
      /useState\(\(\) => takeScopedSessionDraft\("student", "msgDraft"\)\)/
    )
    expect(messages).toMatch(/useState\(kept\?\.value \?\? ""\)/)
  })

  it("keeps a post and a reply against the thread and the post", () => {
    // SA:1742-1743. The reply's key is `thread|post`, so its thread is what
    // opens when a reply is all that was kept.
    expect(discussions).toMatch(
      /takeScopedSessionDraft\("student", "discDraft"\)/
    )
    expect(discussions).toMatch(
      /takeScopedSessionDraft\("student", "replyDraft"\)/
    )
    expect(discussions).toMatch(/keptReply\?\.scope\.split\("\|"\)\[0\]/)
    expect(discussions).toMatch(
      /useSessionDraft\(\s*"student",\s*scopedDraftKey\("discDraft", openId \?\? ""\),/
    )
    expect(discussions).toMatch(
      /useSessionDraft\(\s*"student",\s*scopedDraftKey\("replyDraft", replyTo \?\? ""\),/
    )
  })
})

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
  sessionExpiredBody,
  sessionExpiredTitle,
  sessionPolicy,
  sessionWarningBody,
} from "@/lib/session/policy"
import {
  isPortalView,
  NAV_ADMIN,
  NAV_LECTURER,
  portalScreenLabel,
  type PortalView,
} from "@/modules/portal/types"

/**
 * The institution portal's half of the session ruling (bundle 46 README
 * §"Bundle 71" / §"Bundle 72"): 12 hours from sign-in, 60 minutes idle, the
 * warning at 58, and the expired banner on its own sign-in card.
 *
 * The engine itself is proved in lib/session; what is proved here is the part
 * that is the portal's and nobody else's — its two ruled numbers, the sentences
 * they build, the screen name the banner promises to return someone to, and the
 * wiring that connects the shipped page to all of it.
 *
 * Every sentence asserted below is quoted from "Institution Portal.dc.html"
 * character for character. A paraphrase is the failure this file exists to
 * catch.
 */

const read = (...parts: string[]) =>
  readFileSync(path.join(process.cwd(), ...parts), "utf8")

const page = read("src", "app", "(portal)", "portal", "page.tsx")
const shell = read("src", "modules", "portal", "components", "PortalShell.tsx")
const signIn = read(
  "src",
  "modules",
  "portal",
  "components",
  "PortalSignIn.tsx"
)
const messages = read("src", "modules", "portal", "components", "Messages.tsx")
const fees = read("src", "modules", "portal", "components", "FeeSchedule.tsx")

describe("the portal's ruled session numbers", () => {
  const policy = sessionPolicy("portal")

  it("is 60 minutes idle, 12 hours from sign-in, under the ruled key", () => {
    expect(policy.idleMinutes).toBe(60)
    expect(policy.capHours).toBe(12)
    // IP:2022 — one string is both the localStorage key and the channel name.
    expect(policy.key).toBe("qv-sx-portal")
  })

  it("opens the warning at 58 minutes, in the drawn sentence", () => {
    // IP:2057 with IP:2330's `why`, rendered.
    expect(sessionWarningBody(policy)).toBe(
      "You've been inactive for 58 minutes. Portal sessions end after 60 " +
        "minutes idle and 12 hours total, so a shared registry PC doesn't " +
        "stay signed in. Anything you'd saved stays saved; open drafts are " +
        "kept on this device."
    )
  })

  it("names idleness, the 12-hour cap and a refused refresh apart", () => {
    // IP:2063, both of its branches.
    expect(sessionExpiredTitle(policy, "idle")).toBe(
      "You were signed out after 60 minutes idle"
    )
    expect(sessionExpiredTitle(policy, "cap")).toBe(
      "Your session reached its 12-hour limit"
    )
    // The server refusing to rotate is a third ending the canvas's branch does
    // not reach, and it must not borrow the idle sentence: it takes the generic
    // one the student app draws (SA:1503), em dash and all.
    expect(sessionExpiredTitle(policy, "refresh")).toBe(
      "Your session ended — please sign in again"
    )
  })

  it("promises the screen back, with the draft", () => {
    // IP:2064, as it always renders in practice.
    expect(sessionExpiredBody("Billing", "cap")).toBe(
      "Nothing you'd saved was lost. Sign in and you'll land back on Billing" +
        " — with any open draft restored."
    )
    // IP:5007's fallback, for a screen with no drawn name.
    expect(sessionExpiredBody(null, "idle")).toBe(
      "Nothing you'd saved was lost. Sign in and you'll land back on the " +
        "screen you were on — with any open draft restored."
    )
  })
})

describe("the screen the banner names", () => {
  it("is the label that shell's own sidebar draws", () => {
    expect(portalScreenLabel("admin", "billing")).toBe("Billing")
    expect(portalScreenLabel("lect", "grades")).toBe("Grading")
  })

  it("says what THAT role calls it, not what the other one does", () => {
    // The same view, two labels: an admin looks at the institution's courses
    // and a lecturer at their own.
    expect(portalScreenLabel("admin", "courses")).toBe("Courses")
    expect(portalScreenLabel("lect", "courses")).toBe("My courses")
    expect(portalScreenLabel("admin", "overview")).toBe("Overview")
    expect(portalScreenLabel("lect", "overview")).toBe("My teaching")
  })

  it("has no name for a screen that role cannot reach", () => {
    // Which is what makes it usable as the return-to gate: a lecturer signing
    // in after a registrar's session lapsed must not land on Billing.
    expect(portalScreenLabel("lect", "billing")).toBeNull()
    expect(portalScreenLabel("lect", "settings")).toBeNull()
    expect(portalScreenLabel("admin", "msgs")).toBeNull()
  })

  it("covers every screen the portal has, in one role or the other", () => {
    // The canvas's own `names` map (IP:2025) does not: it has no entry for
    // msgs, results, lessons or support, and it calls `lect` "lecturers".
    const views: PortalView[] = [
      "overview",
      "students",
      "lect",
      "courses",
      "lessons",
      "live",
      "disc",
      "assess",
      "grades",
      "results",
      "media",
      "msgs",
      "announce",
      "support",
      "billing",
      "settings",
    ]

    for (const view of views) {
      const named =
        portalScreenLabel("admin", view) ?? portalScreenLabel("lect", view)
      expect(named, view).not.toBeNull()
      expect(isPortalView(view)).toBe(true)
    }

    expect(NAV_ADMIN.concat(NAV_LECTURER).length).toBeGreaterThan(views.length)
  })

  it("refuses a remembered screen that is no longer one", () => {
    // The value comes out of this browser's own storage, and a union that
    // changed between releases must not be set as a view.
    expect(isPortalView("lecturers")).toBe(false)
    expect(isPortalView("")).toBe(false)
    expect(isPortalView(null)).toBe(false)
    expect(isPortalView(undefined)).toBe(false)
  })
})

describe("the drafts an ended session keeps", () => {
  beforeEach(() => resetKeptSessionDrafts("portal"))

  it("scopes the drawn key to the row it was typed against", () => {
    expect(scopedDraftKey("msgDraft", "t-4")).toBe("msgDraft:t-4")
    expect(scopedDraftKey("fsDraft", 11)).toBe("fsDraft:11")
  })

  it("hands a kept draft to the composer that owns it, once", () => {
    seedSessionDrafts("portal", {
      "msgDraft:t-4": "Your resit is on the",
      "fsDraft:11": "45000",
    })

    expect(takeScopedSessionDraft("portal", "msgDraft")).toEqual({
      scope: "t-4",
      value: "Your resit is on the",
    })
    // Spent: reopening the thread afterwards offers an empty box, not
    // yesterday's sentence a second time.
    expect(takeScopedSessionDraft("portal", "msgDraft")).toBeNull()
    // And taking one draft leaves the other one alone.
    expect(takeScopedSessionDraft("portal", "fsDraft")).toEqual({
      scope: "11",
      value: "45000",
    })
  })

  it("keeps nothing for a composer that had nothing open", () => {
    seedSessionDrafts("portal", { "msgDraft:t-4": "" })

    expect(takeScopedSessionDraft("portal", "msgDraft")).toBeNull()
    expect(takeScopedSessionDraft("portal", "fsDraft")).toBeNull()
  })

  it("does not answer one prefix with another's draft", () => {
    seedSessionDrafts("portal", { "fsDraft:11": "45000" })

    expect(takeScopedSessionDraft("portal", "msgDraft")).toBeNull()
  })
})

describe("the portal page's session wiring", () => {
  it("mounts the engine on the portal's own policy", () => {
    expect(page).toMatch(/useSessionTimeout\(\{\s*app: "portal",/)
  })

  it("treats the role as the session, which is what this page has", () => {
    expect(page).toMatch(/authed: role !== null,/)
  })

  it("reports the screen and the label that role draws for it", () => {
    expect(page).toMatch(
      /view,\s*\n\s*where: role === null \? null : portalScreenLabel\(role, view\),/
    )
  })

  it("runs one teardown for a sign-out and for an expiry alike", () => {
    expect(page).toMatch(/onEnd: endPortalSession,/)
    expect(page).toMatch(
      /sx\.signOutEverywhere\(\)\s*\n\s*endPortalSession\(\)/
    )
    // And exactly one copy of the teardown, not a shorter second one for the
    // expiry: the roll's search term and a stranger's permission list have to
    // go either way.
    expect(page.match(/cardsDispatch\(\{ type: "signOut" \}\)/g)).toHaveLength(
      1
    )
    expect(page.match(/^\s*qc\.clear\(\)$/gm)).toHaveLength(1)
  })

  it("starts the twelve hours again at a sign-in, not at a remount", () => {
    expect(page).toMatch(
      /storeAuthTokens\(\{[\s\S]*?\}\)\s*\n\s*(\/\/[^\n]*\n\s*)*clearSessionStart\("portal"\)/
    )
  })

  it("returns to the kept screen, and only one this role can reach", () => {
    expect(page).toMatch(/seedSessionDrafts\("portal", record\.drafts\)/)
    expect(page).toMatch(
      /isPortalView\(record\.view\) &&\s*\n\s*portalScreenLabel\(role, record\.view\) !== null/
    )
  })

  it("hands the kept drafts back to that account and to no other", () => {
    // The screen is a place and the role gate above is the right gate for it; a
    // draft is somebody's unsaved words, and this machine is shared — which is
    // the ruling's own reason for the 60-minute rule. Fee ids are
    // institution-wide, so ungated the registrar's half-typed amount opens
    // pre-filled under the bursar who signs in next on the same PC.
    expect(page).toMatch(
      /if \(meId !== "" && record\.account === meId\) \{\s*\n\s*seedSessionDrafts\("portal", record\.drafts\)\s*\n\s*\}/
    )
    // The server's own id, not the name the top bar draws beside it: two people
    // can be called the same thing.
    expect(page).toMatch(/account: meId === "" \? null : meId,/)
    expect(page).toMatch(/setMeId\(user\.id\)/)
    // And gone with the session, so a stale id cannot make the last person's
    // drafts look like the next one's.
    expect(page).toMatch(/setMe\(""\)\s*\n(\s*\/\/[^\n]*\n)*\s*setMeId\(""\)/)
  })

  it("claims this tab's bearers for the portal, and lets go on unmount", () => {
    expect(page).toMatch(
      /setTabSessionApp\("portal"\)\s*\n\s*\n\s*return \(\) => setTabSessionApp\(null\)/
    )
  })

  it("hands the countdown to the shell that draws it", () => {
    expect(page).toMatch(/sessionWarning=\{sx\}/)
  })
})

describe("where the two drawn states mount", () => {
  it("draws the warning over the app, inside the portal's own zoom", () => {
    // IP:204-216 draws it over the app, not over the sign-in card — and every
    // overlay the portal opens is inside this same root, the highest of them at
    // z-index 75.
    expect(shell).toMatch(/<SessionWarningDialog \{\.\.\.sessionWarning\} \/>/)
    expect(shell).toMatch(
      /<\/main>\s*<\/div>\s*\n[\s\S]*?<SessionWarningDialog/
    )
  })

  it("draws the expired banner on the sign-in card", () => {
    // IP:217-222, and it is true of every step of that card rather than a step
    // inside it.
    expect(signIn).toMatch(/useSessionEndBanner\("portal"\)/)
    expect(signIn).toMatch(/<SessionEndedBanner \{\.\.\.expired\} \/>/)
  })

  it("keeps the canvas's preview triggers out of the product", () => {
    // IP:306-307 are canvas chrome for demonstrating the engine, not controls
    // anybody here should be handed.
    for (const source of [page, shell, signIn, messages, fees]) {
      expect(source).not.toContain("Preview idle timeout")
      expect(source).not.toContain("Preview 12-hour limit")
    }
  })
})

describe("the composers that name their own drafts", () => {
  it("keeps a half-written reply against its thread", () => {
    // IP:1975's `msgDraft`, scoped: a reply restored into another student's
    // conversation is worse than one not restored at all.
    expect(messages).toMatch(
      /useSessionDraft\(\s*"portal",\s*scopedDraftKey\("msgDraft", open \?\? ""\),\s*open === null \? "" : draft,?\s*\)/
    )
    expect(messages).toMatch(/takeScopedSessionDraft\("portal", "msgDraft"\)/)
    // Taken on the first render rather than in an effect, so the box is never
    // painted empty and then filled.
    expect(messages).toMatch(/useState\(\(\) => takeScopedSessionDraft/)
    expect(messages).toMatch(
      /useState<string \| null>\(kept\?\.scope \?\? null\)/
    )
    expect(messages).toMatch(/useState\(kept\?\.value \?\? ""\)/)
  })

  it("keeps a half-typed fee against its fee", () => {
    // IP:3308-3312's `fsDraft`. Reopened rather than merely remembered, which
    // has to wait for the schedule's own read to bring the row back.
    expect(fees).toMatch(/takeScopedSessionDraft\("portal", "fsDraft"\)/)
    // And only for somebody who may still set a fee: the row was opened by an
    // account holding fees.manage and the one signing in now need not be it.
    expect(fees).toMatch(
      /if \(kept === null \|\| !canManage \|\| card\.groups === null\) return/
    )
    expect(fees).toMatch(
      /setEditor\(typeDraft\(openEditor\(row\), kept\.value\)\)/
    )
    expect(fees).toMatch(
      /useSessionDraft\(\s*"portal",\s*scopedDraftKey\("fsDraft", editor\?\.feeId \?\? ""\),\s*editor\?\.draft \?\? "",?\s*\)/
    )
  })

  it("spends the fee draft as it restores it, once and for all", () => {
    // The effect's dependency is only "are there rows", and there being rows is
    // not a one-way door: a failed READ reports none while React Query still
    // holds the old ones cached, so a background refetch that fails and then
    // succeeds flips it. Unspent, the restore fires again over whatever the
    // bursar has typed since. Proved as behaviour in FeeSchedule.session.test.
    expect(fees).toMatch(
      /const \[kept, setKept\] = useState\(\(\) =>\s*\n?\s*takeScopedSessionDraft\("portal", "fsDraft"\)\s*\n?\s*\)/
    )
    expect(fees).toMatch(/setKept\(null\)/)
  })
})

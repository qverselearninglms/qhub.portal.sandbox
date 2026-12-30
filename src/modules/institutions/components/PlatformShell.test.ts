import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it, vi } from "vitest"

import {
  NAV,
  accountSubLine,
  consoleNavGroups,
  consoleNavItems,
  consoleScreenLabel,
  consoleSearchHref,
  isConsoleReturnPath,
  isMacPlatform,
  isSearchShortcut,
  platformForbiddenHandler,
  searchShortcutHandler,
  searchSubmitHandler,
} from "@/modules/institutions/components/PlatformShell"

/** Sees everything, so a missing item is the nav's doing and not a grant's. */
const ALL = () => true

const MAC = true
const NOT_MAC = false

/** A keydown as the document listener receives it. */
function keydown(
  key: string,
  mods: Partial<
    Record<
      "metaKey" | "ctrlKey" | "altKey" | "shiftKey" | "defaultPrevented",
      boolean
    >
  > = {}
) {
  return {
    key,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    defaultPrevented: false,
    ...mods,
    preventDefault: vi.fn(),
  }
}

describe("the top-bar search's ⌘K shortcut", () => {
  it("focuses the search box on ⌘K", () => {
    const input = { focus: vi.fn() }
    const e = keydown("k", { metaKey: true })

    searchShortcutHandler(() => input, MAC)(e)

    expect(input.focus).toHaveBeenCalledTimes(1)
    expect(e.preventDefault).toHaveBeenCalledTimes(1)
  })

  it("focuses the search box on Ctrl+K, and with caps lock on", () => {
    const input = { focus: vi.fn() }
    const handler = searchShortcutHandler(() => input, NOT_MAC)

    handler(keydown("k", { ctrlKey: true }))
    handler(keydown("K", { ctrlKey: true }))

    expect(input.focus).toHaveBeenCalledTimes(2)
  })

  it("leaves plain typing and other chords alone", () => {
    const input = { focus: vi.fn() }
    const handler = searchShortcutHandler(() => input, NOT_MAC)
    const events = [
      keydown("k"),
      keydown("j", { ctrlKey: true }),
      keydown("k", { ctrlKey: true, shiftKey: true }),
      keydown("k", { ctrlKey: true, altKey: true }),
    ]

    for (const e of events) handler(e)

    expect(input.focus).not.toHaveBeenCalled()
    for (const e of events) expect(e.preventDefault).not.toHaveBeenCalled()
  })

  it("leaves Ctrl+K to the system on a Mac, where it deletes to end of line", () => {
    const input = { focus: vi.fn() }
    const e = keydown("k", { ctrlKey: true })

    searchShortcutHandler(() => input, MAC)(e)

    expect(input.focus).not.toHaveBeenCalled()
    expect(e.preventDefault).not.toHaveBeenCalled()
  })

  it("leaves an event another handler has already acted on alone", () => {
    const input = { focus: vi.fn() }
    const mac = keydown("k", { metaKey: true, defaultPrevented: true })
    const other = keydown("k", { ctrlKey: true, defaultPrevented: true })

    searchShortcutHandler(() => input, MAC)(mac)
    searchShortcutHandler(() => input, NOT_MAC)(other)

    expect(input.focus).not.toHaveBeenCalled()
    expect(mac.preventDefault).not.toHaveBeenCalled()
    expect(other.preventDefault).not.toHaveBeenCalled()
  })

  it("reads ⌘ as the modifier on Apple platforms only", () => {
    expect(isMacPlatform("MacIntel")).toBe(true)
    expect(isMacPlatform("iPhone")).toBe(true)
    expect(isMacPlatform("iPad")).toBe(true)
    expect(isMacPlatform("Win32")).toBe(false)
    expect(isMacPlatform("Linux x86_64")).toBe(false)
  })

  it("leaves the browser's own Ctrl+K alone when no search box is on screen", () => {
    const e = keydown("k", { ctrlKey: true })

    searchShortcutHandler(() => null, NOT_MAC)(e)

    expect(e.preventDefault).not.toHaveBeenCalled()
  })

  it("does not throw on the key-less keydown Chrome's autofill dispatches", () => {
    const e = { ...keydown("k", { metaKey: true }), key: undefined }

    expect(isSearchShortcut(e as unknown as KeyboardEvent, MAC)).toBe(false)
  })
})

describe("the top-bar search's Enter", () => {
  it("pushes the typed query to the institutions list as ?q=", () => {
    const push = vi.fn()

    searchSubmitHandler(push)({
      key: "Enter",
      currentTarget: { value: "  unilag " },
    })

    expect(push).toHaveBeenCalledExactlyOnceWith("/platform?q=unilag")
  })

  it("encodes the query", () => {
    expect(consoleSearchHref("Yaba Tech & co")).toBe(
      "/platform?q=Yaba%20Tech%20%26%20co"
    )
  })

  it("sends an empty query to the unfiltered list, not to ?q=", () => {
    expect(consoleSearchHref("   ")).toBe("/platform")
  })

  it("does not navigate on keys other than Enter", () => {
    const push = vi.fn()

    searchSubmitHandler(push)({ key: "u", currentTarget: { value: "u" } })

    expect(push).not.toHaveBeenCalled()
  })
})

/**
 * This suite has no JSX runner (vitest.config.ts), so nothing renders the
 * shell. The functions above are tested directly; this guards the other half —
 * that the shell still hands them the search box and the router.
 */
describe("the shell's wiring of the search box", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/institutions/components/PlatformShell.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  it("listens for ⌘K on the document and points it at the search box", () => {
    expect(code).toMatch(
      /searchShortcutHandler\(\s*\(\)\s*=>[\s\S]*?searchRef\.current,\s*isMac,?\s*\)[\s\S]*?document\.addEventListener\("keydown", onKeyDown\)/
    )
    expect(code).toMatch(
      /document\.removeEventListener\("keydown", onKeyDown\)/
    )
    expect(code).toMatch(/<input\s+ref=\{searchRef\}/)
  })

  it("refuses the search box while an aria-modal dialog is open", () => {
    expect(code).toMatch(
      /searchShortcutHandler\(\s*\(\)\s*=>\s*document\.querySelector\('\[aria-modal="true"\]'\)\s*\?\s*null\s*:\s*searchRef\.current,/
    )
  })

  it("asks the platform which modifier to bind", () => {
    expect(code).toMatch(/const isMac = isMacPlatform\(navigator\.platform\)/)
  })

  it("keeps the drawn footer label when the build arg arrives empty", () => {
    expect(code).toMatch(
      /process\.env\.NEXT_PUBLIC_CONSOLE_VERSION \|\|\s*"estate console"/
    )
  })

  it("routes Enter through the router", () => {
    expect(code).toMatch(
      /onKeyDown=\{searchSubmitHandler\(\(href\) => router\.push\(href\)\)\}/
    )
  })

  it("keeps the placeholder D-04 rules in, not the drawn one", () => {
    expect(code).toContain('placeholder="Search institutions…"')
    expect(code).not.toContain("Search institutions, admins, incidents")
  })

  it("seeds the box from ?q and remounts it when the query changes", () => {
    expect(code).toMatch(/const q = useSearchParams\(\)\.get\("q"\) \?\? ""/)
    expect(code).toMatch(/key=\{q\}\s*\n\s*defaultValue=\{q\}/)
  })

  it("keeps the layout prerenderable by suspending only the box", () => {
    expect(code).toMatch(/<Suspense fallback=\{null\}>\s*<ConsoleSearchBox/)
  })

  it("names the lockup files' alt text as the brand writes it", () => {
    expect(code.match(/alt="Qverse Technologies"/g)).toHaveLength(2)
    expect(code).not.toMatch(/alt="Qverse"/)
  })

  it("draws Sign out in the negative tone, with the negative wash on it", () => {
    // `lit` rather than `hovered`: the wash now answers the keyboard as well
    // as the pointer (README:1418-1419, proved in focus-ring.test.ts). The
    // tone and the colour it washes in are unchanged.
    expect(code).toMatch(
      /color: "var\(--neg\)",\s*background: lit === "signout" \? "var\(--neg-bg\)" : "transparent",/
    )
  })

  it("ends the session on the enrolment refusal, and only once", () => {
    expect(code).toMatch(
      /platformForbiddenHandler\(\(\) => \{[\s\S]*?if \(ended\) return[\s\S]*?signOut\(\{ callbackUrl: SIGNIN_PATH \}\)/
    )
    expect(code).toMatch(/apiClient\.setHooks\(\{ onForbidden: undefined \}\)/)
  })

  it("never puts the server's enrolment sentence on screen", () => {
    expect(code).not.toContain("QHub staff accounts require MFA")
  })
})

describe("the console sidebar", () => {
  it("carries the drawn labels, in the drawn order, through every group", () => {
    expect(NAV.map((item) => item.label)).toEqual([
      "Systems Overview",
      "Institutions",
      "Tickets",
      "Announcements",
      "Billing",
      "My Tasks",
      "Reports",
      "Roles & Permissions",
      "Media library",
      // The ungrouped head still stops here (MI:247). What follows is under a
      // caption and a rule, which is a different thing from a longer nav.
      "Audit log",
      // ACADEMICS (MI:271-275), then FINANCE (MI:276-288) — the drawn order.
      // Websites sits beside Programmes under ACADEMICS (B114), and must stay
      // adjacent to it: the groups are runs, so a gap draws the caption twice.
      "Programmes & lecturers",
      "Websites",
      "Settlements & revenue",
      // B210 §4's pay-day console, appended to the FINANCE run and so to the
      // nav. It stays last for the reason the Websites note above gives: the
      // groups are runs, and an ungrouped item after it would draw the
      // FINANCE caption twice.
      "Handout sales",
    ])
  })

  it("offers no sidebar door to Notifications or Settings", () => {
    const hrefs = NAV.map((item) => item.href)

    expect(hrefs).not.toContain("/platform/notifications")
    expect(hrefs).not.toContain("/platform/settings")
  })

  it("shows only what this account may open", () => {
    const labels = consoleNavItems(
      (permission) => permission === "tickets.read"
    ).map((item) => item.label)

    // Institutions is ungated; the rest need their grant.
    expect(labels).toEqual(["Institutions", "Tickets"])
  })

  it("keeps Media library whatever the estate's storage is doing", () => {
    // Ruling 27 (README:1515-1518) overturns D-42: the item stays and the
    // library carries the placard. Storage is not an argument here at all —
    // this nav cannot take the item away on any reading of the flag.
    const labels = consoleNavItems(ALL).map((item) => item.label)

    expect(labels).toContain("Media library")
    expect(labels).toContain("Audit log")
    expect(consoleNavItems).toHaveLength(1)
  })
})

/**
 * S7.1 — the captioned groups at the foot of the nav (MI:270-288).
 *
 * `shell` below is the component's own source. Two of these assertions are on
 * it rather than on a render, because what they pin is a drawn CONSTANT — the
 * canvas's caption type scale and the rule's colour — and a mounted test
 * would read back the computed style rather than the figure that was lifted.
 */
describe("the console sidebar's captioned groups", () => {
  const shell = readFileSync(
    path.join(
      process.cwd(),
      "src/modules/institutions/components/PlatformShell.tsx"
    ),
    "utf8"
  )

  it("opens with an ungrouped head, then ACADEMICS, then FINANCE", () => {
    expect(consoleNavGroups(ALL).map((group) => group.caption)).toEqual([
      null,
      "ACADEMICS",
      "FINANCE",
    ])
  })

  /**
   * EACH CAPTION APPEARS EXACTLY ONCE, which is the thing the contiguity rule
   * exists for. `consoleNavGroups` builds runs rather than buckets, so an
   * ungrouped item slipped between two ACADEMICS items — or between ACADEMICS
   * and FINANCE in a way that splits one of them — would draw a caption
   * twice. With two groups rather than one that is now a real possibility.
   */
  it("draws no caption twice", () => {
    const captions = consoleNavGroups(ALL)
      .map((group) => group.caption)
      .filter((caption) => caption !== null)

    expect(captions).toEqual([...new Set(captions)])
  })

  it("keeps the whole drawn head in the ungrouped run", () => {
    const [head] = consoleNavGroups(ALL)

    expect(head.caption).toBeNull()
    expect(head.items.map((item) => item.label)).toEqual([
      "Systems Overview",
      "Institutions",
      "Tickets",
      "Announcements",
      "Billing",
      "My Tasks",
      "Reports",
      "Roles & Permissions",
      "Media library",
      "Audit log",
    ])
  })

  it("puts Settlements & revenue under FINANCE and nowhere else", () => {
    const finance = consoleNavGroups(ALL).find(
      (group) => group.caption === "FINANCE"
    )

    expect(finance?.items.map((item) => item.label)).toEqual([
      "Settlements & revenue",
      "Handout sales",
    ])

    // And it is not ALSO in the head, which a bucketing implementation that
    // forgot to exclude grouped items would do.
    const head = consoleNavGroups(ALL)[0]
    expect(head.items.map((item) => item.label)).not.toContain(
      "Settlements & revenue"
    )
  })

  /**
   * RULINGS_B105 §B1 — "Hide. A nav group the role can't read is hidden."
   *
   * The account below holds `audit.read` and nothing else, so FINANCE loses
   * its only item. The group must not survive as an empty caption over a
   * rule: the caption and the rule are drawn FROM the group, so a group that
   * is never built draws neither.
   */
  it("never builds a group whose every item was filtered out", () => {
    const groups = consoleNavGroups((permission) => permission === "audit.read")

    expect(groups.map((group) => group.caption)).toEqual([null])
    expect(groups.every((group) => group.items.length > 0)).toBe(true)
  })

  it("keeps FINANCE when its grant is the only one held", () => {
    const groups = consoleNavGroups(
      (permission) => permission === "settlements.read"
    )

    // Institutions is ungated, so the head survives on its own account.
    expect(groups.map((group) => group.caption)).toEqual([null, "FINANCE"])
    expect(groups[1].items.map((item) => item.label)).toEqual([
      "Settlements & revenue",
    ])
  })

  /**
   * The contiguity `NavItem.group` documents. `consoleNavGroups` builds RUNS,
   * so a grouped item separated from its fellows by an ungrouped one would
   * draw the same caption twice — and nothing in the type system stops a
   * later hand from inserting one in the wrong place.
   */
  it("draws each caption once, because grouped items are contiguous", () => {
    const captions = consoleNavGroups(ALL)
      .map((group) => group.caption)
      .filter((caption) => caption !== null)

    expect(new Set(captions).size).toBe(captions.length)
  })

  /**
   * THE GRANT STRING IS THE WHOLE ITEM.
   *
   * `can` is a literal `includes` with no wildcard, so a permission the seeder
   * does not mint hides the item from every account, owner included — the item
   * would simply never appear and nothing would say why. The canvas draws
   * `prog.read` (MI:8347), which is minted by nothing; the seeder mints
   * `programmes.read`. Both halves are asserted because both mutations
   * otherwise pass: a fictional grant and an over-strict one are invisible to
   * every other test here.
   */
  it("gates Programmes on the grant the seeder actually mints", () => {
    const item = NAV.find((entry) => entry.label === "Programmes & lecturers")

    expect(item?.permission).toBe("programmes.read")
    expect(item?.href).toBe("/platform/programmes")
    expect(item?.group).toBe("ACADEMICS")
  })

  /**
   * AND IT IS `read`, NOT `manage`. Support and Read-only hold the read and
   * not the write (PlatformRbacSeeder.php:249, :287); gating the nav on
   * `programmes.manage` would hide a school's programmes from the two roles
   * whose job is looking at them. The surface itself gates its controls.
   */
  it("shows Programmes to a reader who cannot write", () => {
    const groups = consoleNavGroups(
      (permission) => permission === "programmes.read"
    )

    expect(groups.map((group) => group.caption)).toEqual([null, "ACADEMICS"])
    expect(groups[1].items.map((item) => item.label)).toEqual([
      "Programmes & lecturers",
    ])
  })

  /** And hides it from an account holding neither. */
  it("hides Programmes from an account without the grant", () => {
    const groups = consoleNavGroups((permission) => permission === "audit.read")

    expect(groups.map((group) => group.caption)).toEqual([null])
  })

  it("gates Settlements on the grant the seeder actually mints", () => {
    const item = NAV.find((entry) => entry.label === "Settlements & revenue")

    // PlatformRbacSeeder.php:101-103 mints settlements.read|issue|remit. The
    // canvas gates the view on `settlements.read` (MI:8325) and that one
    // string happens to agree — the other three canvas grants do not, which
    // is why the other three items are not here yet. `can` is a literal
    // `includes`, so a string the seeder does not mint hides the item from
    // every account, owner included.
    expect(item?.permission).toBe("settlements.read")
    expect(item?.href).toBe("/platform/settlements")
  })

  it("writes the console prefix on every href", () => {
    // The lift bug that has bitten twice: an app mounted at root gets written
    // a conceptual `/<key>` that production does not serve. Institutions is
    // the console root itself and so is `/platform` exactly; everything else
    // is a section under it.
    for (const item of NAV) {
      expect(
        item.href === "/platform" || item.href.startsWith("/platform/")
      ).toBe(true)
    }

    expect(
      NAV.find((item) => item.label === "Settlements & revenue")?.href
    ).toBe("/platform/settlements")
  })

  it("draws the caption at the canvas's own type scale", () => {
    // MI:271 — 10.5px, .09em tracking, --txt4, 600.
    expect(shell).toMatch(/fontSize: 10\.5,/)
    expect(shell).toMatch(/letterSpacing: "\.09em",/)
    expect(shell).toMatch(/color: "var\(--txt4\)",/)
  })

  it("rules the group off with the canvas's hairline", () => {
    // MI:270 — 1px of --line, inset 14px.
    expect(shell).toMatch(/height: 1,\s*\n\s*background: "var\(--line\)",/)
  })
})

describe("the avatar menu's sub-line", () => {
  it("reads '{email} · {role}'", () => {
    expect(accountSubLine("a.rivera@qhub.io", ["owner"])).toBe(
      "a.rivera@qhub.io · owner"
    )
  })

  it("lower-cases the role as the canvas writes it", () => {
    expect(accountSubLine("a.rivera@qhub.io", ["OWNER"])).toBe(
      "a.rivera@qhub.io · owner"
    )
  })

  it("shows the email alone rather than the inert GUEST placeholder", () => {
    expect(accountSubLine("a.rivera@qhub.io", ["GUEST"])).toBe(
      "a.rivera@qhub.io"
    )
    expect(accountSubLine("a.rivera@qhub.io", [])).toBe("a.rivera@qhub.io")
    expect(accountSubLine("a.rivera@qhub.io", undefined)).toBe(
      "a.rivera@qhub.io"
    )
  })

  it("is empty when the session has neither", () => {
    expect(accountSubLine(null, [])).toBe("")
    expect(accountSubLine(undefined, ["GUEST"])).toBe("")
  })

  it("is fed the session's platformRole, not the inert tenant roles", () => {
    const code = readFileSync(
      path.resolve(
        process.cwd(),
        "src/modules/institutions/components/PlatformShell.tsx"
      ),
      "utf8"
    )

    expect(code).toMatch(
      /accountSubLine\(\s*session\?\.user\?\.email,\s*session\?\.user\?\.platformRole\s*\?\s*\[session\.user\.platformRole\]\s*:\s*\[\],?\s*\)/
    )
    // The inert tenant roles never reach this line.
    expect(code).not.toMatch(/accountSubLine\([\s\S]{0,120}user\?\.roles/)
  })
})

describe("a console request refused for want of an authenticator", () => {
  const refusal = {
    status: 403,
    message: "QHub staff accounts require MFA.",
    data: { error: { code: "MFA_ENROLMENT_REQUIRED" } },
  }

  it("ends the session", () => {
    const endSession = vi.fn()

    platformForbiddenHandler(endSession)(refusal)

    expect(endSession).toHaveBeenCalledTimes(1)
  })

  it("leaves every other refusal to the screen that made the request", () => {
    const endSession = vi.fn()
    const handle = platformForbiddenHandler(endSession)

    handle({ status: 403, data: { error: { code: "MISSING_PERMISSION" } } })
    handle({ status: 403, data: { message: "Forbidden." } })
    handle(new Error("Network Error"))
    handle(null)

    expect(endSession).not.toHaveBeenCalled()
  })
})

describe("consoleScreenLabel", () => {
  it("names each section with the label the sidebar draws", () => {
    expect(consoleScreenLabel("/platform")).toBe("Institutions")
    expect(consoleScreenLabel("/platform/overview")).toBe("Systems Overview")
    expect(consoleScreenLabel("/platform/tickets")).toBe("Tickets")
    expect(consoleScreenLabel("/platform/tasks")).toBe("My Tasks")
    expect(consoleScreenLabel("/platform/team")).toBe("Roles & Permissions")
    expect(consoleScreenLabel("/platform/media")).toBe("Media library")
    expect(consoleScreenLabel("/platform/audit")).toBe("Audit log")
  })

  it("names a nested screen by the section it is inside", () => {
    expect(consoleScreenLabel("/platform/tickets/8821")).toBe("Tickets")
    expect(consoleScreenLabel("/platform/reports/usage")).toBe("Reports")
  })

  it("names Settings, which is reached from the avatar menu", () => {
    expect(consoleScreenLabel("/platform/settings")).toBe("Settings")
  })

  /*
   * The banner's own fallback — "the screen you were on" — is the drawn
   * answer for a screen with no name, and inventing one here would put a
   * label in the banner that appears nowhere else in the console.
   */
  it("has no name for a screen the design never named", () => {
    expect(consoleScreenLabel("/platform/4821")).toBeNull()
    expect(consoleScreenLabel("/platform/notifications")).toBeNull()
    expect(consoleScreenLabel("/platform/operations")).toBeNull()
  })
})

describe("isConsoleReturnPath", () => {
  it("returns to a console screen", () => {
    expect(isConsoleReturnPath("/platform")).toBe(true)
    expect(isConsoleReturnPath("/platform/billing")).toBe(true)
  })

  it("refuses anything that is not one", () => {
    expect(isConsoleReturnPath("//evil.example.com")).toBe(false)
    expect(isConsoleReturnPath("https://evil.example.com/platform")).toBe(false)
    expect(isConsoleReturnPath("/portal")).toBe(false)
    expect(isConsoleReturnPath("")).toBe(false)
    expect(isConsoleReturnPath(null)).toBe(false)
    expect(isConsoleReturnPath(undefined)).toBe(false)
  })
})

/**
 * The session the ruling asks for is MOUNTED, not merely available.
 *
 * Everything above proves the helpers the shell hands the engine; none of it
 * would fail if the `useSessionTimeout` call were deleted. The trunk is the
 * wiring: where the hook is mounted, what counts as authed, what a sign-out
 * does to the other tabs, and the two places that forget the absolute cap's
 * start. Each of those is one line, and losing any of them is silent — the
 * console goes on working and simply stops signing anybody out.
 *
 * So the wiring is pinned by reading the source, the way escape-overlays.test
 * pins its sweep: this suite has no JSX runner, so a render test of the shell
 * is a larger lift than the gap warrants, while a regex over the module catches
 * exactly the silent removal.
 */
describe("the shell's wiring of the session (bundle 46 §71)", () => {
  const strip = (file: string) =>
    readFileSync(path.resolve(process.cwd(), file), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  const shell = strip("src/modules/institutions/components/PlatformShell.tsx")
  const signin = strip("src/app/(platform)/platform/signin/page.tsx")

  it("mounts the engine on the shell, under the console's policy", () => {
    expect(shell).toMatch(/const sx = useSessionTimeout\(\{\s*app: "console",/)
  })

  /*
   * The clause that stops a restore firing on the way in: a NextAuth session
   * exists on the sign-in and set-password routes, and without this the hook
   * would arm there and try to return somebody to a console screen from the
   * card they are still signing in on.
   */
  it("does not tick on the unauthenticated routes", () => {
    expect(shell).toMatch(/authed: isPlatformUser && !isUnauthenticatedRoute,/)
  })

  it("tells the engine the screen, by path and by drawn name", () => {
    expect(shell).toMatch(/view: pathname,/)
    expect(shell).toMatch(/where: consoleScreenLabel\(pathname\),/)
  })

  it("ends the session the way the console's other refusal does", () => {
    expect(shell).toMatch(
      /onEnd: \(\) => \{\s*void signOut\(\{ callbackUrl: SIGNIN_PATH \}\)\s*\},/
    )
  })

  it("returns to the kept screen, and only to a console one", () => {
    expect(shell).toMatch(
      /if \(!isConsoleReturnPath\(record\.view\)[\s\S]*?router\.replace\(record\.view\)/
    )
  })

  /*
   * §73 names the console's own composers among the keys the live autosave keeps
   * ("open composer drafts (…Draft, nkTitle, nkBody, msgDraft, tDraft)"), and
   * `{KEY}-drafts` is account-scoped and fails closed on BOTH sides — so a shell
   * that names nobody can neither write the key nor read it back, and the
   * console's half of §73 would be permanently dead code with a teardown
   * guarding a state it could never reach. The rule is that drafts be SCOPED.
   *
   * The id is the server's own, off the NextAuth session, and it is the same
   * value the record's `account` is matched against — a match made here, at the
   * shell, because the hook is never told who signs in next. The gate itself is
   * `sessionDraftsAreMine`, proved in lib/session/store.test.ts; that it is the
   * STRICT one, and not the lenient write-side rule, is the whole of the scoping.
   */
  it("tells the engine whose console session this is", () => {
    expect(shell).toMatch(/account: session\?\.user\?\.id \?\? null,/)
  })

  it("hands the kept drafts back to that account and to no other", () => {
    expect(shell).toMatch(
      /if \(sessionDraftsAreMine\(record\.account, session\?\.user\?\.id \?\? null\)\) \{\s*seedSessionDrafts\("console", record\.drafts\)\s*\}/
    )
  })

  /*
   * BEFORE the screen gate, which returns early: a draft kept on a screen this
   * console will not return to is still that account's to have back when they
   * reopen the dialog that owns it.
   */
  it("seeds them before the screen gate can return early", () => {
    const seed = shell.indexOf('seedSessionDrafts("console"')
    const gate = shell.indexOf("if (!isConsoleReturnPath(record.view)")

    expect(seed).toBeGreaterThan(-1)
    expect(gate).toBeGreaterThan(seed)
  })

  /* "A sign-out in one tab signs out every tab" (§72) — true for the console
     only because the avatar menu's own Sign out goes through the engine. */
  it("hands the avatar menu the cross-tab sign-out", () => {
    expect(shell).toMatch(/onSignOut=\{sx\.signOutEverywhere\}/)
  })

  /*
   * Both halves of the absolute cap's clock. The start is ADOPTED on every
   * mount, which is what makes a reload resume the session it interrupted — so
   * the only thing that distinguishes a new session from a resumed one is
   * these two clears. Without the signin one the cap is not enforced at all:
   * the next sign-in inherits the last session's eight hours.
   */
  it("forgets the cap's start on the MFA refusal and on a fresh sign-in", () => {
    expect(shell).toMatch(/clearSessionStart\("console"\)/)
    expect(signin).toMatch(/clearSessionStart\("console"\)/)
    expect(signin).toMatch(/case "console":\s*clearSessionStart\("console"\)/)
  })

  /*
   * §73's third key, on the FOURTH of the four production teardown paths: "any
   * sign-out that isn't an expiry removes `{KEY}`, `{KEY}-at` and
   * `{KEY}-drafts`." This handler reaches neither sign-out, so nothing else in
   * the console will do it — a console left holding a ticket reply typed by
   * whoever was refused here is a console keeping words it cannot attribute.
   *
   * NOT on the fresh sign-in, deliberately: that is where the drafts are handed
   * BACK, and a clear there would make the autosave write-only.
   */
  it("forgets the live drafts on the MFA refusal, and not on the way in", () => {
    expect(shell).toMatch(
      /clearSessionStart\("console"\)[\s\S]{0,600}?clearSessionLiveDrafts\("console"\)/
    )
    expect(signin).not.toMatch(/clearSessionLiveDrafts/)
  })

  /*
   * Mounted as a sibling of the confirm overlay rather than inside the zoomed
   * shell — the placement its z-index depends on, since `zoom` makes the shell
   * a stacking context that no descendant can escape. Pinned as "the last thing
   * inside ConfirmProvider" because that is exactly the property that matters.
   */
  it("puts the warning outside the zoomed root, beside the confirm", () => {
    expect(shell).toMatch(
      /<SessionWarningDialog \{\.\.\.sx\} className="qhub-console qhub-zoomed" \/>\s*<\/ConfirmProvider>/
    )
  })

  it("leaves the expired banner on the sign-in screen, as drawn", () => {
    expect(signin).toMatch(/useSessionEndBanner\("console"\)/)
    expect(signin).toMatch(/<SessionEndedBanner \{\.\.\.expired\} \/>/)
  })
})

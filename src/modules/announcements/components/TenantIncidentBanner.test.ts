import { readFileSync } from "node:fs"
import path from "node:path"

import { afterEach, describe, expect, it } from "vitest"

import {
  dismissLabel,
  INCIDENT_DISMISS_KEY,
  INCIDENT_SENTENCE_TAIL,
  readDismissed,
  rememberDismissed,
  visibleIncidents,
} from "@/modules/announcements/components/TenantIncidentBanner"
import type { TenantBranding, TenantIncident } from "@/lib/tenant/types"

/**
 * The platform incident strip in the portal shell (B67-16, IP:206-213).
 *
 * The API has served /tenant/public's `incidents` since the platform-operations
 * work landed and the portal read none of them: TenantBranding declared no such
 * field, so the cast in branding.server.ts dropped the payload, and the console's
 * promise that "the institutions are told" was kept nowhere a member could see.
 *
 * There is no JSX runner here (vitest.config.ts), so what the strip decides is
 * tested through the pure functions it renders from, and what it draws by
 * scanning the source that renders them.
 */

const read = (file: string) =>
  readFileSync(path.join(process.cwd(), file), "utf8")

const BANNER = read(
  "src/modules/announcements/components/TenantIncidentBanner.tsx"
)
const SHELL = read("src/components/layout/DashboardLayoutTemplate.tsx")
const PORTAL = read("src/modules/portal/components/PortalShell.tsx")
const TYPES = read("src/lib/tenant/types.ts")

/** The shell with its comments removed, so only code is scanned. */
const strip = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

const SHELL_CODE = strip(SHELL)
const PORTAL_CODE = strip(PORTAL)
const BANNER_CODE = strip(BANNER)

const incident = (over: Partial<TenantIncident> = {}): TenantIncident => ({
  reference: "INC-2026-004",
  title: "Intermittent slowness on media playback",
  severity: "SEV2",
  status: "INVESTIGATING",
  startedAt: "2026-09-19T08:12:00.000Z",
  ...over,
})

const SLOW = incident()
const SIGN_IN = incident({
  reference: "INC-2026-005",
  title: "Sign-in is failing for some staff",
  severity: "SEV1",
})

/**
 * A browser store that can be told to fail, because a private window, blocked
 * site data and a server render all reach this code.
 */
function fakeStorage(options: { throws?: boolean } = {}) {
  const entries = new Map<string, string>()

  return {
    entries,
    store: {
      get length() {
        return entries.size
      },
      clear: () => entries.clear(),
      key: (index: number) => [...entries.keys()][index] ?? null,
      getItem(key: string) {
        if (options.throws) throw new Error("site data is blocked")
        return entries.get(key) ?? null
      },
      setItem(key: string, value: string) {
        if (options.throws) throw new Error("site data is blocked")
        entries.set(key, value)
      },
      removeItem(key: string) {
        entries.delete(key)
      },
    } as Storage,
  }
}

function useStorage(store: Storage | undefined) {
  if (store === undefined) {
    delete (globalThis as { localStorage?: Storage }).localStorage
    return
  }
  ;(globalThis as { localStorage?: Storage }).localStorage = store
}

afterEach(() => useStorage(undefined))

describe("the ruled sentence", () => {
  it("is the drawn one, character for character", () => {
    // README:1492-1494 · IP:209. The title is the <b>; this is everything
    // after it, em dash and middle dot included.
    expect(INCIDENT_SENTENCE_TAIL).toBe(
      " — QHub is investigating · updates in Announcements"
    )
    // Pinned by codepoint so a look-alike hyphen or interpunct cannot pass.
    expect(INCIDENT_SENTENCE_TAIL.codePointAt(1)).toBe(0x2014)
    expect(INCIDENT_SENTENCE_TAIL).toContain("·")
    expect(INCIDENT_SENTENCE_TAIL).not.toContain("--")
  })

  it("is the only sentence the strip prints, with the title bolded", () => {
    expect(BANNER_CODE).toContain(
      "<b style={{ fontWeight: 600 }}>{incident.title}</b>"
    )
    expect(BANNER_CODE).toContain("{INCIDENT_SENTENCE_TAIL}")
    // No second wording of the promise anywhere in the file.
    expect(BANNER.match(/QHub is investigating/g)).toHaveLength(1)
  })
})

describe("one strip per open incident", () => {
  it("renders every undismissed incident, severest first as served", () => {
    expect(visibleIncidents([SIGN_IN, SLOW], [])).toEqual([SIGN_IN, SLOW])
  })

  it("maps over the visible list, keyed on the incident's reference", () => {
    expect(BANNER_CODE).toContain("visible.map((incident) => (")
    expect(BANNER_CODE).toContain("key={incident.reference}")
  })

  it("renders nothing — not an empty strip — with no incidents", () => {
    expect(visibleIncidents([], [])).toEqual([])
    expect(visibleIncidents(undefined, [])).toEqual([])
    expect(BANNER_CODE).toMatch(
      /if \(visible\.length === 0\) \{\s*return null\s*\}/
    )
  })

  it("reads the incidents off the tenant record, not a new endpoint", () => {
    expect(BANNER_CODE).toContain("useTenant()?.incidents")
    expect(BANNER_CODE).not.toMatch(/fetch\(|apiClient/)
  })
})

describe("dismissal is per incident", () => {
  it("dismissing one leaves the other standing", () => {
    const dismissed = rememberDismissed(SLOW.reference, [])

    expect(dismissed).toEqual([SLOW.reference])
    expect(visibleIncidents([SIGN_IN, SLOW], dismissed)).toEqual([SIGN_IN])
  })

  it("never records the same reference twice", () => {
    const once = rememberDismissed(SLOW.reference, [])
    const twice = rememberDismissed(SLOW.reference, once)

    expect(twice).toEqual([SLOW.reference])
  })

  it("keeps a dismissed reference dismissed across a remount", () => {
    const { store } = fakeStorage()
    useStorage(store)

    rememberDismissed(SLOW.reference, [])

    // What the next mount starts from: the component seeds its state with
    // readDismissed() rather than an effect, so nothing flashes back first.
    expect(readDismissed()).toEqual([SLOW.reference])
    expect(visibleIncidents([SIGN_IN, SLOW], readDismissed())).toEqual([
      SIGN_IN,
    ])
    expect(BANNER_CODE).toContain("useState<string[]>(() => readDismissed())")
    expect(store.getItem(INCIDENT_DISMISS_KEY)).toBe(
      JSON.stringify([SLOW.reference])
    )
  })

  it("holds the dismissal in the browser, with no dismiss endpoint", () => {
    // None is drawn or ruled; the canvas's dismiss is client state (IP:3259).
    expect(BANNER_CODE).not.toMatch(/useMutation|POST|\/incidents/)
  })
})

describe("when storage will not have it", () => {
  it("still shows both strips when reading throws", () => {
    const { store } = fakeStorage({ throws: true })
    useStorage(store)

    expect(readDismissed()).toEqual([])
    expect(visibleIncidents([SIGN_IN, SLOW], readDismissed())).toEqual([
      SIGN_IN,
      SLOW,
    ])
  })

  it("still closes the strip the viewer just closed when writing throws", () => {
    const { store } = fakeStorage({ throws: true })
    useStorage(store)

    expect(() => rememberDismissed(SLOW.reference, [])).not.toThrow()
    expect(rememberDismissed(SLOW.reference, [])).toEqual([SLOW.reference])
  })

  it("treats no storage at all as nothing dismissed", () => {
    useStorage(undefined)

    expect(readDismissed()).toEqual([])
    expect(() => rememberDismissed(SLOW.reference, [])).not.toThrow()
  })

  it("ignores a stored value that is not a list of references", () => {
    const { store, entries } = fakeStorage()
    useStorage(store)

    entries.set(INCIDENT_DISMISS_KEY, '{"INC-2026-004":true}')
    expect(readDismissed()).toEqual([])

    entries.set(INCIDENT_DISMISS_KEY, "not json at all")
    expect(readDismissed()).toEqual([])

    entries.set(INCIDENT_DISMISS_KEY, '["INC-2026-004", 7, null]')
    expect(readDismissed()).toEqual(["INC-2026-004"])
  })
})

describe("the drawn geometry", () => {
  it("lifts the strip, the dot and the dismiss from IP:207-210", () => {
    // Outer strip (IP:207).
    expect(BANNER_CODE).toContain('gap: "10px"')
    expect(BANNER_CODE).toContain('background: "var(--warn-bg)"')
    expect(BANNER_CODE).toContain('borderBottom: "1px solid var(--line)"')
    expect(BANNER_CODE).toContain('padding: "9px 24px"')
    // Dot (IP:208).
    expect(BANNER_CODE).toContain('borderRadius: "999px"')
    expect(BANNER_CODE).toContain('background: "var(--warn)"')
    expect(BANNER_CODE).toContain('flex: "0 0 7px"')
    // Sentence (IP:209).
    expect(BANNER_CODE).toContain(
      'style={{ fontSize: "12.5px", color: "var(--txt2)" }}'
    )
    // Dismiss (IP:210).
    expect(BANNER_CODE).toContain('marginLeft: "auto"')
    expect(BANNER_CODE).toContain('color: "var(--txt4)"')
    expect(BANNER_CODE).toContain('padding: "2px 6px"')
    expect(BANNER).toContain("✕")
  })

  it("scopes the canvas tokens the way the portal's own surfaces do", () => {
    expect(BANNER_CODE).toContain('className="qhub-portal"')
    expect(BANNER_CODE).toContain(
      'import "@/modules/portal/components/portal-tokens.css"'
    )
  })

  it("takes the tokens off that class without taking its typeface", () => {
    // portal-tokens.css:95-99 is not tokens-only — `.qhub-portal` also sets
    // the console's family. The strip's own background and colours override
    // the rest of that rule, so the family is the one declaration that would
    // land, and it would land on a 12.5px band sitting in an Outfit page
    // (layout.tsx:12-13: "The platform console is set in Geist... The
    // institution portals keep Outfit."). The canvas strip declares no family
    // of its own — IP:207 inherits IP:204 — so the strip inherits too.
    expect(BANNER_CODE).toContain('fontFamily: "inherit"')
    expect(BANNER_CODE).not.toMatch(/fontFamily: "(?!inherit)/)
  })

  it("names the dismiss control, since ✕ alone names nothing", () => {
    expect(dismissLabel(SLOW.title)).toBe(
      'Dismiss "Intermittent slowness on media playback"'
    )
    expect(BANNER_CODE).toContain("aria-label={dismissLabel(incident.title)}")
    // A real button, so it can be reached and fired from the keyboard.
    expect(BANNER_CODE).toContain('type="button"')
  })
})

describe("where the strip sits in the shell", () => {
  it("is a sibling of the sidebar+content row, not a child of <main>", () => {
    const banner = SHELL_CODE.indexOf("<TenantIncidentBanner />")
    const row = SHELL_CODE.indexOf(
      '<div className="flex min-h-0 flex-1 overflow-hidden">'
    )
    const main = SHELL_CODE.indexOf("<main")

    expect(banner).toBeGreaterThan(-1)
    expect(row).toBeGreaterThan(-1)
    // Above the row the sidebar and the content share, and so above <main>.
    expect(banner).toBeLessThan(row)
    expect(banner).toBeLessThan(main)

    // The row is now a column's child, so the strip can be full-bleed above it.
    expect(SHELL_CODE).toContain(
      '<div className="flex h-screen flex-col overflow-hidden bg-background">'
    )
  })

  it("leaves the announcements notices where they are, inside the page", () => {
    // A published announcement of type INCIDENT is a different record from an
    // open platform incident; both can be live at once.
    const main = SHELL_CODE.indexOf("<main")
    const notices = SHELL_CODE.indexOf("<PlatformNoticeBanner />")

    expect(notices).toBeGreaterThan(main)
    expect(SHELL_CODE).toContain(
      "<FeatureRouteGuard>{children}</FeatureRouteGuard>"
    )
  })
})

describe("where the strip sits in the drawn portal shell", () => {
  /*
   * IP:204-215 is the Institution Portal's app root, and PortalShell is what
   * implements it: b43 opened that root straight into the flex row, b45 splits
   * it into ground + strip + padded row. The dashboard shell carries the same
   * strip for the pages that still render there, but the drawn surface is this
   * one, so the ruling is not kept until the strip is here.
   */
  it("mounts the same strip, from the same component", () => {
    expect(PORTAL_CODE).toContain("<TenantIncidentBanner />")
    expect(PORTAL_CODE).toContain(
      'import { TenantIncidentBanner } from "@/modules/announcements/components/TenantIncidentBanner"'
    )
  })

  it("puts it above the padded row, as IP:206-213 splits the root", () => {
    const banner = PORTAL_CODE.indexOf("<TenantIncidentBanner />")
    const row = PORTAL_CODE.indexOf(
      '<div style={{ display: "flex", gap: 22, padding: 22 }}>'
    )

    expect(banner).toBeGreaterThan(-1)
    expect(row).toBeGreaterThan(-1)
    expect(banner).toBeLessThan(row)
    // And so above the sidebar it used to sit beside.
    expect(banner).toBeLessThan(PORTAL_CODE.indexOf("<aside"))
  })

  it("leaves the root carrying only the canvas's ground (IP:204)", () => {
    const root = PORTAL_CODE.slice(
      PORTAL_CODE.indexOf('className="qhub-portal"'),
      PORTAL_CODE.indexOf("<TenantIncidentBanner />")
    )

    // The row's own layout moved down to the row; a strip inside a flex row
    // would be a column beside the sidebar rather than a band across the top.
    expect(root).not.toContain("padding: 22")
    expect(root).not.toContain("gap: 22")
    expect(root).not.toContain('display: "flex"')
    // What IP:204 does draw on it stays put.
    expect(root).toContain('minHeight: "calc(100vh / var(--zoom))"')
    expect(root).toContain('background: "var(--bg)"')
    expect(root).toContain("minWidth: 1400")
  })

  it("keeps the aside exactly as drawn inside that row (IP:215)", () => {
    expect(PORTAL_CODE).toMatch(/width: 236,\s*flex: "0 0 236px",/)
    expect(PORTAL_CODE).toMatch(/position: "sticky",\s*top: 22,/)
    expect(PORTAL_CODE).toContain('height: "calc(100vh / var(--zoom) - 44px)"')
  })
})

describe("the payload the shell was dropping", () => {
  it("is declared on the tenant record, optional like staffEmailDomain", () => {
    const branding: TenantBranding = {
      name: "University of Lagos",
      slug: "unilag",
      logoUrl: null,
      supportEmail: null,
      supportPhone: null,
      incidents: [SLOW],
    }

    expect(branding.incidents).toEqual([SLOW])
    // An older cached /tenant/public response carries no such field at all.
    const stale: TenantBranding = { ...branding, incidents: undefined }
    expect(visibleIncidents(stale.incidents, [])).toEqual([])

    expect(TYPES).toContain("incidents?: TenantIncident[]")
    expect(TYPES).toMatch(/startedAt: string \| null/)
  })
})

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  NEEDS_SCHOOLS_OK,
  STUDENT_COMPARISON,
  YOUTUBE_FIXED_RULES,
  YOUTUBE_TOGGLE_RULES_UNBUILT,
} from "@/modules/institutions/drawer/streaming-drawn"

/**
 * THE STREAMING TAB — `qhub_handoff/b163/Streaming Settings.dc.html`, which
 * the drawer mounts (`MI:3413` iframes `dStreamSrc`, `MI:7767`).
 *
 * ===================================================================
 * WHAT THE FIRST LIFT OF THIS PANE DID, AND WHAT THIS SUITE NOW HOLDS
 * ===================================================================
 * Six drawn elements were missing or rewritten and the backlog had the pane
 * deferred as "blocked on which drawn source applies" — a premise that fails
 * in one grep (see `streaming-drawn.ts`). Three cases in the previous version
 * of this file asserted the deviations themselves, which is the cost of
 * pinning a lift against what the lift happened to type:
 *
 *   - `"has not allowed YouTube yet, so it can't be the default."` — an
 *     authored sentence that REPLACED the platform's own drawn sub-line. The
 *     drawn answer is the readiness line, "NEEDS SCHOOL'S OK".
 *   - `"2026-10-26"` — a raw ISO slice where the canvas composes
 *     "Allowed 26 Oct 2026 by {who}", and on the Lagos clock at that.
 *   - `"Live streaming"` — a 15px head the canvas draws only at `:25` inside
 *     `<sc-if value="{{ full }}">`, i.e. exactly the element the embedded view
 *     the drawer mounts hides.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), put: vi.fn() },
}))

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn(), message: vi.fn() },
}))

let grants: string[] = ["infrastructure.manage"]

vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({
    permissions: grants,
    can: (p: string) => grants.includes(p),
  }),
}))

let payload: unknown
let readFailed: unknown = null

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({
    data: readFailed === null ? payload : undefined,
    isLoading: false,
    isError: readFailed !== null,
    error: readFailed,
  }),
  useMutation: () => ({
    mutate: vi.fn(),
    isPending: false,
    isError: false,
    error: null,
  }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

const settings = (over: Record<string, unknown> = {}) => ({
  data: {
    defaultPlatform: "bunny",
    platforms: ["bunny", "youtube"],
    lecturerMayChoose: false,
    youtubeAllowed: false,
    youtubeAllowedBy: null,
    youtubeAllowedAt: null,
    ...over,
  },
})

/** Consent granted, which is what opens the channel row and the rule rows. */
const allowed = (over: Record<string, unknown> = {}) =>
  settings({
    youtubeAllowed: true,
    youtubeAllowedBy: "Prof. A. Nwankwo · Registrar",
    youtubeAllowedAt: "2026-10-26T09:12:00+01:00",
    ...over,
  })

async function render(
  state: unknown,
  can: string[] = ["infrastructure.manage"]
) {
  payload = state
  grants = can

  const { StreamingTab } = await import("./StreamingTab")

  return renderToStaticMarkup(
    createElement(StreamingTab, { tenantId: 7, schoolShortName: "EBSU" })
  )
}

beforeEach(() => {
  readFailed = null
})

describe("the streaming tab", () => {
  /**
   * THE BOUND, stated before anything else: this governs broadcasts only, and
   * a reader who took it for all streaming would think seated classes were
   * affected too.
   */
  it("says which classes this governs and which it does not", async () => {
    const html = await render(settings())

    expect(html).toContain("classes above 800 students")
    expect(html).toContain("Seated classes under 800 are unaffected")
  })

  /**
   * AND NOT UNDER A "Live streaming" HEAD. That head is `:25`, inside
   * `<sc-if value="{{ full }}">` where `full` is `!embed` — the drawer mounts
   * `embed=1`, so it is precisely the element the drawn screen hides there.
   * The pane's own head is `MI:3412`'s, which `DrawerPaneHeader` draws.
   */
  it("heads the pane as the drawer draws it, not as the standalone page does", async () => {
    const html = await render(settings())

    expect(html).toContain(">Streaming<")
    expect(html).toContain("Which platform carries this school")
    expect(html).not.toContain("Live streaming")
  })

  /* ─────────────────────────── the picker ──────────────────────────── */

  /**
   * ALL FOUR DRAWN STRINGS (`P` at `:95`). The names had become "Qverse
   * delivery" and "YouTube on Qverse's channels" — the second being a string
   * that IS drawn, but at `:49` as the CONSENT CARD's head, so it had been
   * moved onto a different control.
   *
   * The sub-lines matter as much: the replacements dropped "data saver (up to
   * 360p)", "Qverse pays delivery per GB" and "YouTube delivers the video at
   * no cost", which are the whole basis on which an operator picks.
   */
  it("names both platforms and keeps the facts their sub-lines carry", async () => {
    const html = await render(settings())

    expect(html).toContain(">Qverse player<")
    expect(html).toContain(">YouTube Live<")
    expect(html).toContain("data saver (up to 360p)")
    expect(html).toContain("Qverse pays delivery per GB")
    expect(html).toContain("YouTube delivers the video at no cost")

    // And not the re-authored names, either of them.
    expect(html).not.toContain("Qverse delivery")
  })

  /**
   * THE READINESS LINE (`:100`), which was dropped entirely and replaced by a
   * 0.55-opacity disabled state plus an authored sentence. The drawn line
   * answers two questions at once — which platform is in force, and whether
   * the other one could be.
   */
  it("draws the readiness line, with DEFAULT on the chosen one only", async () => {
    const html = await render(settings())

    expect(html).toContain("DEFAULT · READY")
    expect(html).toContain(NEEDS_SCHOOLS_OK.replace("'", "&#x27;"))
    // The authored sentence that stood in for it is gone.
    expect(html).not.toContain("has not allowed YouTube yet")
  })

  it("moves DEFAULT onto YouTube when YouTube is the default", async () => {
    const html = await render(allowed({ defaultPlatform: "youtube" }))

    expect(html).toContain("DEFAULT · READY")
    // Exactly one option carries the prefix — a school has one default.
    expect((html.match(/DEFAULT · /g) ?? []).length).toBe(1)
  })

  /**
   * THE DRAWN RADIO INDICATOR (`:35`) — a 16px ring with an 8px centre. It
   * was dropped, leaving selection signalled by a wash and a weight bump; on
   * a picker where one option is also disabled, the wash is doing two jobs.
   *
   * Matched on the DOT's own style, not on `background:var(--accent)` alone:
   * the Allow button carries that too, so the loose pattern would pass on a
   * picker with no dot at all.
   */
  it("marks the chosen platform with the drawn radio dot", async () => {
    const html = await render(settings())

    const dot = /width:8px;height:8px;border-radius:99px;background:([^"]+?)"/g
    const centres = [...html.matchAll(dot)].map((m) => m[1])

    expect(centres).toEqual(["var(--accent)", "transparent"])
  })

  /** `:34` — the drawn grid, not the vertical stack that shipped. */
  it("lays the platforms out as the drawn auto-fitting grid", async () => {
    expect(await render(settings())).toContain(
      "repeat(auto-fit, minmax(230px, 1fr))"
    )
  })

  /**
   * THE SERVER'S REFUSAL IS STILL HONOURED. The control is disabled to match
   * `BROADCAST_YOUTUBE_NOT_ALLOWED` rather than to replace it — but what
   * explains it is now the drawn readiness line, not an authored sentence in
   * place of the platform's description.
   */
  it("will not offer YouTube until the school has allowed it", async () => {
    const before = await render(settings())

    expect(before).toContain('aria-checked="false" disabled=""')
    expect(before).toContain("cursor:not-allowed")

    const after = await render(allowed())

    expect(after).not.toContain("cursor:not-allowed")
  })

  it("draws the per-lecture switch with its state", async () => {
    const off = await render(settings())
    expect(off).toContain('role="switch" aria-checked="false"')

    const on = await render(settings({ lecturerMayChoose: true }))
    expect(on).toContain('role="switch" aria-checked="true"')
  })

  /* ──────────────────────── the consent card ───────────────────────── */

  /**
   * `:49`'s STATE PILL, which was dropped — leaving consent status inferrable
   * only from which body variant rendered. B121 §2 names these two words as
   * the card's states, so the pill is a ruling as much as a drawing.
   */
  it("draws the consent pill in both of its drawn states", async () => {
    expect(await render(settings())).toContain("NOT ALLOWED YET")
    expect(await render(allowed())).toContain(">ALLOWED<")
  })

  it("says what the school is agreeing to", async () => {
    const html = await render(settings())

    expect(html).toContain("YouTube on Qverse&#x27;s channels")
    expect(html).toContain("doesn&#x27;t need a Google account")
    expect(html).toContain("a channel Qverse owns")
  })

  /**
   * THE DRAWN PRIMARY BUTTON (`:53`), which had been demoted to a 12px grey
   * caption with a ghost button reading "Allow" beside it — a word nobody
   * drew. B121 §2 names the control too: "Button **Allow YouTube for
   * {short}** / **Withdraw**".
   */
  it("carries the whole drawn sentence on the primary button", async () => {
    const html = await render(settings())

    expect(html).toContain(
      '<button type="button" disabled="" style="appearance:none;font:inherit;background:var(--accent);color:#fff'
    )
    expect(html).toContain("Allow YouTube for EBSU</button>")
    expect(html).not.toContain(">Allow</button>")
  })

  /**
   * `ytMeta` at `:106` — "Allowed {date} by {who} · each lecture gets a
   * channel from the pool when it's scheduled". The raw ISO slice that shipped
   * put a wire value on screen, and the composed sentence it belongs to was
   * missing along with the channel row around it.
   */
  it("records and then shows who agreed, in the drawn sentence", async () => {
    const html = await render(allowed())

    expect(html).toContain("Qverse Lectures · shared pool")
    expect(html).toContain(
      "Allowed 26 Oct 2026 by Prof. A. Nwankwo · Registrar"
    )
    expect(html).toContain("each lecture gets a channel from the pool")
    expect(html).toContain("Withdraw</button>")
    // Not the wire value.
    expect(html).not.toContain("2026-10-26")
  })

  /** A consent with no name recorded drops the clause, never "by " alone. */
  it("never prints 'by' with nothing after it", async () => {
    const html = await render(allowed({ youtubeAllowedBy: null }))

    expect(html).toContain("Allowed 26 Oct 2026 ·")
    expect(html).not.toContain("by  ·")
    expect(html).not.toContain("by ·")
  })

  /* ───────────────────── the six YouTube rule rows ─────────────────── */

  /**
   * THREE OF THE SIX SHIP, and the three that do not are the live toggles —
   * no column, no request key, no verb for any of them. A switch with nothing
   * behind it is the failure this project's discipline exists to prevent.
   */
  it("draws the three stated constraints with their value chips", async () => {
    const html = await render(allowed())

    for (const rule of YOUTUBE_FIXED_RULES) {
      expect(html, rule.title).toContain(rule.title)
      expect(html, rule.value).toContain(`>${rule.value}<`)
    }
  })

  /**
   * AND OFFERS NONE OF THE THREE TOGGLES, asserted by TITLE against the
   * enumerated list rather than by a count: a count would pass if the three
   * fixed rows were dropped and the toggles built instead.
   */
  it("offers no switch the backend has no column for", async () => {
    const html = await render(allowed())

    for (const rule of YOUTUBE_TOGGLE_RULES_UNBUILT) {
      expect(html, `${rule.title} needs ${rule.needs}`).not.toContain(
        rule.title
      )
    }

    // Two switches would mean a rule toggle shipped; the per-lecture one is
    // the only `role="switch"` on this pane.
    expect((html.match(/role="switch"/g) ?? []).length).toBe(1)
  })

  /**
   * THE WARNING BANNER IS WITHHELD, and this is the guard that says why
   * rather than a comment.
   *
   * `Streaming Settings.dc.html:28` draws it behind `warnOn: s.provider ===
   * "youtube" && !ytReady` (`:101`) — a state the API refuses. The
   * controller's one refusal is `needsConsent($platform) && ! $allowed` → 422
   * BROADCAST_YOUTUBE_NOT_ALLOWED, asked of the SETTLED state so that a call
   * which both revokes consent and keeps YouTube is caught too, and pinned by
   * two tests in `HowASchoolsBroadcastsReachStudentsTest`. There is no
   * optimistic write here either, so the state cannot appear transiently.
   *
   * Its second clause is the sharper reason: "Broadcasts use the Qverse player
   * until it does" promises a delivery-time fallback nobody performs.
   * `default_platform` has no readers at all outside its own model,
   * controller, migration and test, and `BroadcastEdge`'s only implementer is
   * a test fake.
   *
   * THIS CONFLICTS WITH A USER RULING — `RULINGS_B121.md:18` pins the sentence
   * verbatim and the file outranks B86 R7 and B120 §1 — so the open question
   * is whether the 422 should exist, which is not a question this card can
   * answer. Raised in
   * `DESIGN_NOTE_streaming_banner_contradicts_the_shipped_refusal.md`.
   *
   * ASSERTED ON THE STATE THAT WOULD TRIGGER IT, so this case fails the moment
   * the backend starts allowing the combination and the banner becomes real.
   */
  it("withholds a warning about a state the API refuses", async () => {
    const wouldWarn = await render(
      settings({ defaultPlatform: "youtube", youtubeAllowed: false })
    )

    expect(wouldWarn).not.toContain("hasn&#x27;t allowed lectures")
    expect(wouldWarn).not.toContain("lecturers aren&#x27;t blocked")
    expect(wouldWarn).not.toContain("var(--warn-bg)")
  })

  /* ─────────────────── what changes for students ───────────────────── */

  /**
   * THE WHOLE RIGHT-HAND COLUMN of the drawn screen, which did not ship at
   * all and which nothing on screen said was missing. Every one of the eight
   * rows is a static drawn fact, so nothing was ever in the way of it.
   */
  it("draws all eight student comparisons, with their columns", async () => {
    const html = await render(settings())

    expect(html).toContain("What changes for students")
    expect(html).toContain(">QVERSE PLAYER<")
    expect(html).toContain(">YOUTUBE<")

    for (const row of STUDENT_COMPARISON) {
      expect(html, row.key).toContain(row.key)
    }
  })

  /**
   * THE TONE IS THE CANVAS'S THIRD VALUE AND IS NOT DECORATIVE: accent marks
   * where YouTube wins, warn marks the four trade-offs a school accepts, txt2
   * marks the three that are the same either way. A card rendering these in
   * one colour would lose the reason it exists, so the distribution is pinned.
   */
  it("keeps the drawn tone on each comparison", async () => {
    const html = await render(settings())

    const warned = STUDENT_COMPARISON.filter(
      (row) => row.tone === "var(--warn)"
    )

    expect(warned.map((row) => row.key)).toEqual([
      "Branding",
      "Leaving the app",
      "Who can watch",
    ])

    for (const row of warned) {
      expect(html).toContain(`style="color:var(--warn)">${row.youtube}<`)
    }
  })

  /* ───────────────────────── the pane's chrome ─────────────────────── */

  /**
   * THE DRAWN CARD TREATMENT (`:32`, `:48`, `:74`): an 18px radius and the
   * card shadow, and NO border. The shipped constant was
   * `1px solid var(--line-strong)` with no radius and no shadow — three of
   * four properties inverted on every card in the pane.
   */
  it("draws its cards with the radius and shadow, and no border", async () => {
    const html = await render(settings())

    const cards = html.match(/background:var\(--card\);[^"]*/g) ?? []

    // Three on an unallowed school: the picker, the consent card and the
    // comparison. Counted, because asserting the properties are present
    // somewhere would pass on one card out of three.
    expect(cards.length).toBe(3)

    for (const card of cards) {
      expect(card).toContain("border-radius:18px")
      expect(card).toContain("box-shadow:var(--shadow-card)")
      expect(card).not.toContain("border:")
    }
  })

  /** `:30` — the wrapping two-column flex row, which the pane shipped without. */
  it("lays the pane out in the drawn two columns", async () => {
    const html = await render(settings())

    expect(html).toContain("flex:999 1 520px")
    expect(html).toContain("flex:1 1 360px")
  })

  it("lets a reader look without offering a change", async () => {
    const html = await render(allowed(), ["institutions.read"])

    expect(html).toContain(">Qverse player<")
    expect(html).toContain("What changes for students")
    expect(html).not.toContain("Withdraw</button>")
    // Every control disabled, none of them absent: a reader sees the setting.
    expect(html).toContain('role="switch" aria-checked="false" aria-label')
  })

  /* ────────────────────────── the read states ──────────────────────── */

  /**
   * §6a's SENTENCES, through the estate's own helper. Two authored ones stood
   * here — "Reading the settings…" and "Those settings could not be read." —
   * neither drawn.
   */
  it("says §6a's sentence when the read fails, with its retry", async () => {
    readFailed = { status: 500, data: {} }

    const html = await render(settings())

    expect(html).toContain("This didn&#x27;t load. Try again.")
    expect(html).toContain("Try again</button>")
    expect(html).not.toContain("Reading the settings")
    expect(html).not.toContain("could not be read")
  })

  it("names the grant on a refusal instead of offering a retry", async () => {
    readFailed = {
      status: 403,
      data: {
        error: {
          code: "MISSING_PERMISSION",
          permission: "infrastructure.read",
        },
      },
    }

    const html = await render(settings())

    expect(html).toContain("Infrastructure · view")
    expect(html).not.toContain("Try again</button>")
  })

  /**
   * A PAYLOAD THINNER THAN ITS TYPE PROMISED must not take the pane down, and
   * the picker is intersected with what the API serves — so a platform it
   * stops serving disappears rather than being drawn from this module's own
   * table.
   */
  it("survives a payload with no platforms key", async () => {
    const html = await render({ data: { defaultPlatform: "bunny" } })

    expect(html).toContain("Default broadcast platform")
    expect(html).toContain("What changes for students")
    expect(html).not.toContain(">Qverse player<")
  })
})

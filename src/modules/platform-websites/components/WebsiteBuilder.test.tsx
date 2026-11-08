// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * THE WEBSITE BUILDER — B114, in the console.
 *
 * What this suite is answerable for is the rules an operator can be hurt by:
 * the pill's three states in B114's own words, that publishing is refused
 * while the SERVER says it must be, that a section the server marks
 * `alwaysOn` has no switch to hide it with, and that a reader can change
 * nothing. The wire shape itself is the API's, and the hooks are mocked.
 */
const mocks = vi.hoisted(() => ({
  site: vi.fn(),
  can: vi.fn(),
  reorder: vi.fn(),
  visibility: vi.fn(),
  publish: vi.fn(),
  saveSection: vi.fn(),
  saveSettings: vi.fn(),
  copyToDraft: vi.fn(),
  uploadLogo: vi.fn(),
  removeLogo: vi.fn(),
  uploads: vi.fn(),
  uploadPhoto: vi.fn(),
  toasts: [] as string[],
}))

vi.mock("sonner", () => ({
  toast: Object.assign(
    (message: string) => {
      mocks.toasts.push(message)
    },
    { success: vi.fn(), error: vi.fn() }
  ),
}))

vi.mock("../hooks/use-site", () => ({
  useSite: () => mocks.site(),
}))

/**
 * `useIsMutating`, which the shell reads to gate Publish while a photo is in
 * flight (B137 §2(c)).
 *
 * MOCKED RATHER THAN PROVIDED. It is the one thing in this tree that reaches
 * react-query directly — every hook around it is already mocked here, so
 * there is no `QueryClientProvider` to answer it, and standing one up would
 * mean giving this suite a real cache for a single count. Neither
 * `SitePreview` nor `SiteIdentity` imports the module, so replacing it whole
 * is safe; `mocks.uploads` is the count.
 */
vi.mock("@tanstack/react-query", () => ({
  useIsMutating: () => mocks.uploads(),
}))

vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({ can: mocks.can }),
}))

vi.mock("../hooks/use-site-mutations", () => ({
  useReorderSections: () => ({ mutate: mocks.reorder, isPending: false }),
  useSetSectionVisibility: () => ({
    mutate: mocks.visibility,
    isPending: false,
  }),
  uploadKey: ["platform", "site", "upload"],
  useSaveSection: () => ({ mutate: mocks.saveSection, isPending: false }),
  useSaveSettings: () => ({ mutate: mocks.saveSettings, isPending: false }),
  useUploadLogo: () => ({ mutate: mocks.uploadLogo, isPending: false }),
  useRemoveLogo: () => ({ mutate: mocks.removeLogo, isPending: false }),
  usePublishSite: () => ({ mutate: mocks.publish, isPending: false }),
  useCopyVersionToDraft: () => ({
    mutate: mocks.copyToDraft,
    isPending: false,
  }),
  useUploadPhoto: () => ({
    mutateAsync: mocks.uploadPhoto,
    isPending: false,
  }),
}))

import { WebsiteBuilder } from "./WebsiteBuilder"
import { themeById } from "../types"
import { addressNote } from "../drawn"

const section = (
  type: string,
  position: number,
  extra: Record<string, unknown> = {}
) => ({
  type,
  position,
  visible: true,
  alwaysOn: false,
  pinned: false,
  data: {},
  ...extra,
})

/** The shape `TenantSiteService::show()` answers, trimmed to what is drawn. */
const site = (over: Record<string, unknown> = {}) => ({
  template: "campus",
  templates: ["campus"],
  theme: "harmattan",
  themes: ["harmattan", "savanna"],
  logoPath: null,
  logoUrl: null,
  shortName: "SCF",
  schoolName: "Site Console Fixture",
  contact: { phone: "0803 000 1122", email: "a@b.ng", address: "Kaduna" },
  socials: {},
  liveVersion: null,
  status: "DRAFT_NOT_LIVE",
  draftSavedAt: null,
  hasUnpublishedChanges: false,
  sections: [
    section("topbar", 1, { pinned: true }),
    section("header", 2, { alwaysOn: true }),
    section("hero", 3),
    section("about", 4),
    section("footer", 5, { alwaysOn: true }),
  ],
  domain: {
    instant: { host: "kasu.qhub.qverselearning.org", enabled: true },
    custom: null,
    status: "none",
  },
  checklist: [],
  versions: [],
  ...over,
})

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

async function mount(over: Record<string, unknown> = {}) {
  mocks.site.mockReturnValue({
    data: site(over),
    isLoading: false,
    isError: false,
  })

  await act(async () => {
    root.render(<WebsiteBuilder tenantId={11} />)
  })
}

const text = () => host.textContent ?? ""

const buttonsNamed = (name: string) =>
  Array.from(host.querySelectorAll("button")).filter((b) =>
    (b.getAttribute("aria-label") ?? b.textContent ?? "").includes(name)
  )

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  mocks.can.mockReturnValue(true)
  mocks.reorder.mockReset()
  mocks.visibility.mockReset()
  mocks.publish.mockReset()
  mocks.saveSection.mockReset()
  mocks.saveSettings.mockReset()
  mocks.copyToDraft.mockReset()
  mocks.uploadLogo.mockReset()
  mocks.removeLogo.mockReset()
  mocks.uploads.mockReset()
  mocks.uploadPhoto.mockReset()
  mocks.uploads.mockReturnValue(0)
  mocks.toasts.length = 0
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.clearAllMocks()
})

describe("the status pill", () => {
  it("says DRAFT · NOT LIVE before anything is published", async () => {
    await mount()

    expect(text()).toContain("DRAFT · NOT LIVE")
  })

  it("names the live version, and says so when the draft has moved past it", async () => {
    await mount({ status: "LIVE_WITH_UNPUBLISHED_CHANGES", liveVersion: 3 })

    expect(text()).toContain("V3 LIVE · CHANGES UNPUBLISHED")
  })

  it("says only the version when the draft and the live site agree", async () => {
    await mount({ status: "LIVE", liveVersion: 4 })

    expect(text()).toContain("V4 LIVE")
    expect(text()).not.toContain("CHANGES UNPUBLISHED")
  })
})

describe("publishing", () => {
  it("is refused while the server reports a blocker, and says what it is", async () => {
    await mount({
      checklist: [{ level: "block", text: "The hero needs a headline." }],
    })

    await act(async () => {
      buttonsNamed("Publish")[0].click()
    })

    expect(text()).toContain("The hero needs a headline.")

    /*
     * THE VERB IS ABSENT, NOT DISABLED — `okOn: !blk.length`
     * (Website Builder.dc.html:227) puts the button behind an `sc-if`, so a
     * blocked dialog offers Cancel and nothing else.
     *
     * This case used to assert a DISABLED Publish existed inside the dialog,
     * which pinned the authored structure: a disabled control with a `title`
     * tooltip, invisible to a keyboard and offering a press that cannot
     * succeed. Only the header's own Publish remains, and that is the one
     * that opened this dialog.
     */
    expect(buttonsNamed("Publish").length).toBe(1)
    expect(
      buttonsNamed("Publish").some((b) => (b as HTMLButtonElement).disabled)
    ).toBe(false)

    // The title names the count, so the dialog says what it is for before the
    // list is read.
    expect(text()).toContain("Fix 1 thing before publishing")
    // `text()` is `textContent`, so the entity is decoded by the time it is
    // read — assert the glyph the operator sees.
    expect(text()).toContain("The site can't go live until these are done.")

    // The drawn marker, in place of a bullet under an authored heading.
    expect(text()).toContain("\u2715The hero needs a headline.")

    // And the marker is the drawn one, not a bullet under an authored heading.
    expect(text()).not.toContain("MUST BE FIXED FIRST")
    expect(text()).not.toContain("WORTH KNOWING")

    expect(mocks.publish).not.toHaveBeenCalled()
  })

  it("goes ahead on a warning, which is not a refusal", async () => {
    await mount({ checklist: [{ level: "warn", text: "No logo yet." }] })

    await act(async () => {
      buttonsNamed("Publish")[0].click()
    })

    expect(text()).toContain("No logo yet.")

    const confirm = buttonsNamed("Publish").filter(
      (b) => !(b as HTMLButtonElement).disabled
    )

    await act(async () => {
      ;(confirm[confirm.length - 1] as HTMLButtonElement).click()
    })

    expect(mocks.publish).toHaveBeenCalled()
  })

  it("offers no Publish at all without the publish grant", async () => {
    mocks.can.mockImplementation((p: string) => p !== "sites.publish")

    await mount()

    expect(buttonsNamed("Publish")).toHaveLength(0)
  })
})

describe("the section list", () => {
  /*
   * B114: "Every section except the header and footer has a show/hide switch."
   * The switch is ABSENT rather than disabled, because a disabled switch
   * implies a state an operator could reach by getting permission — and no
   * permission hides the header.
   */
  it("gives an always-on section no switch to hide it with", async () => {
    await mount()

    expect(buttonsNamed("Hide Header & navigation")).toHaveLength(0)
    expect(buttonsNamed("Hide Footer")).toHaveLength(0)
    expect(buttonsNamed("Hide Hero & news")).toHaveLength(1)
  })

  /* The top bar can be hidden but not moved: B114 says it stays first. */
  it("lets the pinned top bar be hidden but not reordered", async () => {
    await mount()

    expect(buttonsNamed("Hide Top bar")).toHaveLength(1)
    expect(buttonsNamed("Move Top bar")).toHaveLength(0)
  })

  /*
   * THE WHOLE ORDER GOES UP, fixed rows included. `PUT /site/order` takes a
   * sequence and reconciles positions from it, so an order that mentioned only
   * the movable rows would be an order that omits sections the site holds.
   */
  it("sends the complete order, with the fixed sections in place", async () => {
    await mount()

    await act(async () => {
      buttonsNamed("Move Hero & news down")[0].click()
    })

    expect(mocks.reorder).toHaveBeenCalledWith([
      "topbar",
      "header",
      "about",
      "hero",
      "footer",
    ])
  })
})

describe("a reader", () => {
  it("can see the builder and change nothing", async () => {
    mocks.can.mockImplementation((p: string) => p === "sites.view")

    await mount()

    expect(text()).toContain("DRAFT · NOT LIVE")

    const switches = buttonsNamed("Hide Hero & news")

    expect(switches).toHaveLength(1)
    expect((switches[0] as HTMLButtonElement).disabled).toBe(true)
    expect(buttonsNamed("Move Hero & news")).toHaveLength(0)
  })
})

/* ──────────────── the press, and the button's own tone — :177, :226 ──────── */

describe("pressing Publish with nothing to publish", () => {
  const press = async () => {
    await act(async () => {
      buttonsNamed("Publish")[0].click()
    })
  }

  /*
   * :226 refuses the press and does NOT open the dialog:
   *
   *   if (L && !changed) {
   *     this.say("Nothing to publish — the draft matches v" + L.v + "."); return;
   *   }
   *
   * What shipped opened the dialog unconditionally, so an operator with no
   * changes was asked to confirm a publish that would do nothing.
   */
  it("refuses, names the version, and opens no dialog", async () => {
    mocks.toasts.length = 0

    await mount({
      liveVersion: 3,
      status: "LIVE",
      hasUnpublishedChanges: false,
    })

    await press()

    expect(mocks.toasts).toEqual(["Nothing to publish — the draft matches v3."])
    // The dialog's own title would be here if it had opened.
    expect(text()).not.toContain("Publish v4?")
    expect(mocks.publish).not.toHaveBeenCalled()
  })

  it("opens the dialog when the draft has moved", async () => {
    mocks.toasts.length = 0

    await mount({
      liveVersion: 3,
      status: "LIVE_WITH_UNPUBLISHED_CHANGES",
      hasUnpublishedChanges: true,
    })

    await press()

    expect(mocks.toasts).toEqual([])
    expect(text()).toContain("Publish v4?")
  })

  /*
   * AND IT OPENS BEFORE THE FIRST PUBLISH, dirty or not. The canvas asks about
   * the live version first (`if (L && !changed)`), so a site that has never
   * been published is never refused — which is the one school that most needs
   * to publish.
   */
  it("opens the dialog on a site that has never been published", async () => {
    mocks.toasts.length = 0

    await mount({ liveVersion: null, hasUnpublishedChanges: false })

    await press()

    expect(mocks.toasts).toEqual([])
    expect(text()).toContain("Publish v1?")
  })

  it("greys the button when there is nothing to publish", async () => {
    // `pubBg` (:177) — the visual half of the refusal, so the button looks
    // inert before it is pressed rather than only answering afterwards.
    await mount({
      liveVersion: 3,
      status: "LIVE",
      hasUnpublishedChanges: false,
    })

    expect(buttonsNamed("Publish")[0].getAttribute("style")).toContain(
      "var(--txt4)"
    )
  })

  it("lights it when the draft has moved", async () => {
    await mount({
      liveVersion: 3,
      status: "LIVE_WITH_UNPUBLISHED_CHANGES",
      hasUnpublishedChanges: true,
    })

    expect(buttonsNamed("Publish")[0].getAttribute("style")).toContain(
      "var(--accent)"
    )
  })
})

/* ─────────── the sections row's geometry, and the warning that was absent ── */

describe("the section row, as :48-51 draws it", () => {
  /*
   * THE ARROWS MOVED SIDES. :48 puts a VERTICAL `▲`/`▼` stack at the row's
   * LEFT EDGE, before the label. What shipped used `↑`/`↓` — different glyphs
   * — as two bordered buttons laid out horizontally on the RIGHT, so the
   * control that reorders sat where the control that hides sits, on the far
   * side of the row from the thing it moves.
   */
  it("draws the drawn glyphs, not arrows of its own choosing", async () => {
    await mount()

    expect(text()).toContain("▲")
    expect(text()).toContain("▼")
    expect(text()).not.toContain("↑")
    expect(text()).not.toContain("↓")
  })

  it("stacks them vertically", async () => {
    await mount()

    const up = Array.from(host?.querySelectorAll("button") ?? []).find((b) =>
      b.getAttribute("aria-label")?.startsWith("Move Hero")
    )

    expect(up?.parentElement?.getAttribute("style")).toContain(
      "flex-direction: column"
    )
  })

  it("greys the glyph itself at the ends, not a button around it", async () => {
    await mount()

    const up = Array.from(host?.querySelectorAll("button") ?? []).find(
      (b) => b.getAttribute("aria-label") === "Move Hero & news up"
    )

    // The first movable section cannot go up, and :48 tones the glyph
    // `var(--line-strong)` rather than fading a bordered control.
    const style = up?.getAttribute("style") ?? ""

    expect(style).toContain("var(--line-strong)")
    expect(style).toContain("border: none")
  })

  it("pills the ALWAYS ON marker and says what it means", async () => {
    await mount()

    const pill = Array.from(host?.querySelectorAll("span") ?? []).find(
      (el) => el.textContent === "ALWAYS ON"
    )

    // :50 — a pill on `var(--panel)` at radius 999, with the drawn `title`.
    expect(pill?.getAttribute("title")).toBe("Always shown")
    expect(pill?.getAttribute("style")).toContain("var(--panel)")
    expect(pill?.getAttribute("style")).toContain("border-radius: 999px")
  })

  it("draws the switch at 32×18 with no border", async () => {
    await mount()

    const toggle = Array.from(host?.querySelectorAll("button") ?? []).find(
      (b) => b.getAttribute("aria-label")?.startsWith("Hide Hero")
    )
    const style = toggle?.getAttribute("style") ?? ""

    // :51. The shipped 38×22 carried a border the canvas does not draw, which
    // on a panel ground read as a third state.
    expect(style).toContain("width: 32px")
    expect(style).toContain("height: 18px")
    expect(style).toContain("border: none")
  })
})

describe("the inspector's hidden-section warning", () => {
  const openHero = async (over: Record<string, unknown> = {}) => {
    await mount(over)

    await act(async () => {
      const row = Array.from(host?.querySelectorAll("div") ?? []).find(
        (d) =>
          // `includes`, not `startsWith`: the row's text now OPENS with the
          // reorder glyphs, because :48 puts that stack at the left edge
          // before the label. A `startsWith` here was the first thing to
          // notice the arrows had moved.
          d.textContent?.includes("Hero & news") &&
          d.getAttribute("role") === "button"
      )

      ;(row as HTMLElement | undefined)?.click()
    })
  }

  /*
   * :59, GATED ON `offOn: !cur.on` — ABSENT ENTIRELY BEFORE THIS. An operator
   * could fill in a hero, save it, look at the preview and see nothing, with
   * the explanation one tab away in a list they had just left.
   */
  it("says so, and says where to fix it", async () => {
    await openHero({
      sections: [
        section("topbar", 1, { pinned: true }),
        section("header", 2, { alwaysOn: true }),
        section("hero", 3, { visible: false }),
        section("footer", 4, { alwaysOn: true }),
      ],
    })

    expect(text()).toContain(
      "Hidden on the site. Switch it on in the section list to show it."
    )
  })

  it("stays quiet on a section that is switched on", async () => {
    await openHero()

    expect(text()).not.toContain("Hidden on the site")
  })
})

/* ───────────────────── the dialog chrome the canvas draws once ─────────── */

describe("the confirm dialog, as :125-135 draws it", () => {
  const open = async () => {
    await mount({
      liveVersion: 3,
      status: "LIVE_WITH_UNPUBLISHED_CHANGES",
      hasUnpublishedChanges: true,
    })

    await act(async () => {
      buttonsNamed("Publish")[0].click()
    })
  }

  const dialog = () => host.querySelector('[role="alertdialog"]')

  /*
   * ONE CHROME, TWO USES. `cf` is a single object shape at :227 (publish) and
   * :206 (remove a list item), rendered by one element at :126. These cases
   * pin that element's drawn geometry, so the second use arrives inside the
   * same treatment rather than beside it.
   */
  it("announces itself as a decision, not a region on top", async () => {
    await open()

    // Both attributes were absent: a screen reader was told a region had
    // appeared, not that the surface behind it was blocked on an answer.
    expect(dialog()).not.toBeNull()
    expect(dialog()?.getAttribute("aria-modal")).toBe("true")
    expect(dialog()?.getAttribute("aria-labelledby")).toBe("wb-t")

    // And the label it names is the title that is actually on screen — the
    // shipped `aria-label` was a second, fixed string that stopped agreeing
    // with the heading the moment the heading named a count.
    expect(host.querySelector("#wb-t")?.textContent).toContain("Publish v4?")
  })

  it("is the drawn panel, not this file's card at 520", async () => {
    await open()

    const style = dialog()?.getAttribute("style") ?? ""

    expect(style).toContain("max-width: 440px")
    expect(style).toContain("var(--surface-solid)")
    expect(style).toContain("border-radius: 18px")
    expect(style).toContain("var(--shadow-pop)")

    // What shipped: `PANEL` — the card's ground, its 1px line and radius 10,
    // under `--shadow-card`, at a fixed 520px.
    expect(style).not.toContain("var(--card)")
    expect(style).not.toContain("var(--shadow-card)")
    expect(style).not.toContain("520")
  })

  it("scrims at the drawn tone, above everything on the pane", async () => {
    await open()

    const scrim = dialog()?.parentElement?.getAttribute("style") ?? ""

    // happy-dom re-serialises the function, so assert its own spelling of the
    // drawn `rgba(10,14,20,.42)`.
    expect(scrim).toContain("rgba(10, 14, 20, .42)")
    expect(scrim).toContain("z-index: 90")
    expect(scrim).toContain("padding: 24px")
  })

  it("gives the confirm the drawn button, which is not Btn", async () => {
    await open()

    const confirm = Array.from(
      dialog()?.querySelectorAll("button") ?? []
    ).filter((b) => b.textContent === "Publish")

    expect(confirm).toHaveLength(1)

    const style = confirm[0].getAttribute("style") ?? ""

    // :133 — radius 10 at padding 9/14, weight 500, and no border at all.
    // `Btn` is radius 8 at padding 7/13, weight 600, with a 1px accent edge.
    expect(style).toContain("border-radius: 10px")
    expect(style).toContain("padding: 9px 14px")
    expect(style).toContain("font-weight: 500")
    expect(style).toContain("var(--accent)")
    expect(style).not.toContain("var(--accent-brd)")
    expect(style).not.toContain("border-radius: 8px")
  })

  it("gives Cancel the drawn quiet button at the same geometry", async () => {
    await open()

    const cancel = Array.from(
      dialog()?.querySelectorAll("button") ?? []
    ).filter((b) => b.textContent === "Cancel")

    expect(cancel).toHaveLength(1)

    const style = cancel[0].getAttribute("style") ?? ""

    expect(style).toContain("border-radius: 10px")
    expect(style).toContain("padding: 9px 14px")
    expect(style).toContain("var(--line-strong)")
    expect(style).toContain("var(--txt2)")
  })
})

/* ───────────── a section's repeating list, as :69-80 and :200-206 draw it ─ */

describe("the inspector's repeating list", () => {
  /** The hero, whose list is `news` at min 1 / max 4. */
  const openHero = async (over: Record<string, unknown> = {}) => {
    await mount(over)

    await act(async () => {
      const row = Array.from(host?.querySelectorAll("div") ?? []).find(
        (d) =>
          d.textContent?.includes("Hero & news") &&
          d.getAttribute("role") === "button"
      )

      ;(row as HTMLElement | undefined)?.click()
    })
  }

  const heroWith = (news: Array<Record<string, unknown>>) => ({
    sections: [
      section("topbar", 1, { pinned: true }),
      section("header", 2, { alwaysOn: true }),
      section("hero", 3, { data: { news } }),
      section("footer", 4, { alwaysOn: true }),
    ],
  })

  const press = async (label: string) => {
    await act(async () => {
      const button = Array.from(host.querySelectorAll("button")).find(
        (b) => b.getAttribute("aria-label") === label
      )

      ;(button as HTMLButtonElement | undefined)?.click()
    })
  }

  const pressText = async (exact: string) => {
    await act(async () => {
      const button = Array.from(host.querySelectorAll("button")).find(
        (b) => b.textContent === exact
      )

      ;(button as HTMLButtonElement | undefined)?.click()
    })
  }

  const story = (headline: string) => ({ t: headline, d: "12 Oct" })

  /**
   * The inspector's own row headers, in order, carets included.
   *
   * `text()` cannot stand in for this. The preview rendered beside the
   * inspector draws the SERVER's sections, so a story's words are on screen
   * whether or not the draft still holds the row — and the hero's top-level
   * fields include their own "Headline", so that word is there either way.
   * These buttons are the editor's list and nothing else.
   */
  const rowTitles = () =>
    Array.from(host.querySelectorAll("button"))
      .map((b) => b.textContent ?? "")
      .filter((t) => t.startsWith("▸ ") || t.startsWith("▾ "))

  /* ── the rows are named and collapsed ─────────────────────────────────── */

  /*
   * :202 — `title: String(it[LL.fields[0][0]] || "Untitled").slice(0, 60)`
   * with `caret` and `tog`. The shipped rows were numbered 1, 2, 3 with every
   * field open beneath each, so a seven-item menu was a wall of inputs.
   */
  it("names each row by its own first field, collapsed", async () => {
    await openHero(heroWith([story("Matriculation"), story("Convocation")]))

    expect(rowTitles()).toEqual(["\u25b8 Matriculation", "\u25b8 Convocation"])

    // Collapsed. "Date" is the signal, not "Headline": the hero's own
    // top-level fields include a "Headline" too, so that word is on screen
    // either way and an assertion on it cannot fail.
    expect(text()).not.toContain("Date")
  })

  it("opens one row at a time, and closes it again", async () => {
    await openHero(heroWith([story("Matriculation"), story("Convocation")]))

    await pressText("▸ Matriculation")
    expect(text()).toContain("Date")

    // `tog: open: S.open === i ? -1 : i` — opening the second closes the
    // first, so the body on screen is only ever one row's.
    await pressText("▸ Convocation")
    expect(rowTitles()).toEqual(["▸ Matriculation", "▾ Convocation"])

    await pressText("▾ Convocation")
    expect(rowTitles()).toEqual(["▸ Matriculation", "▸ Convocation"])
    expect(text()).not.toContain("Date")
  })

  /* ── the cap ──────────────────────────────────────────────────────────── */

  it("states the cap beside the label before anything is pressed", async () => {
    await openHero(heroWith([story("One"), story("Two")]))

    expect(text()).toContain("2 of 4")
  })

  /*
   * :201 — the press is ACCEPTED at the cap and answered. What shipped
   * disabled the control and hung the sentence in a `title` tooltip, which a
   * keyboard user never reads.
   */
  it("refuses the fifth story by name, and adds nothing", async () => {
    await openHero(
      heroWith([story("One"), story("Two"), story("Three"), story("Four")])
    )

    mocks.toasts.length = 0

    await pressText("+ Add")

    expect(mocks.toasts).toEqual(["News rail: up to 4."])
    expect(text()).toContain("4 of 4")

    // And the control answered rather than sat inert.
    const add = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent === "+ Add"
    )

    expect((add as HTMLButtonElement).disabled).toBe(false)
    expect(add?.getAttribute("style")).toContain("var(--txt4)")
  })

  it("adds a seeded row below the cap, and opens it", async () => {
    await openHero(heroWith([story("One")]))

    mocks.toasts.length = 0

    await pressText("+ Add")

    expect(mocks.toasts).toEqual([])
    expect(text()).toContain("2 of 4")

    // `add` seeds every field and opens the new row — :201. An empty object,
    // which is what shipped, gives the row no title to collapse under.
    expect(text()).toContain("▾ New")
    expect(text()).toContain("Headline")
  })

  /* ── the floor ────────────────────────────────────────────────────────── */

  /*
   * :206 — and the sentence names the SECTION, because that is what stops
   * rendering. The shipped sentence named the list and sat permanently on
   * screen beside the add button whether or not anyone had pressed anything.
   */
  it("refuses the last story, naming the section", async () => {
    await openHero(heroWith([story("Only one")]))

    mocks.toasts.length = 0

    await press("Remove News rail 1")

    expect(mocks.toasts).toEqual(["Hero & news needs at least 1."])
    expect(text()).toContain("Only one")

    // No dialog: the refusal is the whole answer.
    expect(host.querySelector('[role="alertdialog"]')).toBeNull()
  })

  it("does not say the floor sentence until the press", async () => {
    await openHero(heroWith([story("Only one")]))

    expect(text()).not.toContain("needs at least")
  })

  /*
   * TWO CASES, NOT ONE. A second `mount()` in the same case re-renders the
   * SAME component instance: the inspector stays open on the hero, so the
   * click finds no section row, and `forType` is unchanged so the draft is
   * not re-seeded. The second tone was being read off the first site.
   */
  it("tints the remove glyph at the floor", async () => {
    await openHero(heroWith([story("Only one")]))

    const glyph = Array.from(host.querySelectorAll("button")).find(
      (b) => b.getAttribute("aria-label") === "Remove News rail 1"
    )

    expect(glyph?.getAttribute("style")).toContain("var(--line-strong)")
  })

  it("lights it as soon as there is one to spare", async () => {
    await openHero(heroWith([story("One"), story("Two")]))

    const glyph = Array.from(host.querySelectorAll("button")).find(
      (b) => b.getAttribute("aria-label") === "Remove News rail 1"
    )

    expect(glyph?.getAttribute("style")).toContain("var(--neg)")
  })

  /* ── the confirm ──────────────────────────────────────────────────────── */

  /*
   * :206 builds a `cf` — the same dialog shape the publish confirm uses. What
   * shipped removed the row on a single click, on a surface whose every other
   * destructive press asks first.
   */
  it("asks before removing, naming the row", async () => {
    await openHero(heroWith([story("Matriculation"), story("Convocation")]))

    await press("Remove News rail 1")

    const dialog = host.querySelector('[role="alertdialog"]')

    expect(dialog).not.toBeNull()
    expect(dialog?.textContent).toContain("Remove “Matriculation”?")
    expect(dialog?.textContent).toContain(
      "It comes off the draft. The live site keeps it until you publish."
    )

    // Still there — asking is not doing.
    expect(rowTitles()).toEqual(["▸ Matriculation", "▸ Convocation"])
  })

  it("removes it on the confirm, and keeps it on Cancel", async () => {
    await openHero(heroWith([story("Matriculation"), story("Convocation")]))

    await press("Remove News rail 1")
    await pressText("Cancel")

    expect(host.querySelector('[role="alertdialog"]')).toBeNull()
    expect(rowTitles()).toEqual(["▸ Matriculation", "▸ Convocation"])

    await press("Remove News rail 1")
    await pressText("Remove")

    // `rowTitles()`, not `text()`: the PREVIEW beside the inspector renders
    // the SERVER's sections, so the removed story is still on screen until
    // the section is saved. A `text()` assertion here would be reading the
    // preview and calling it the editor.
    expect(rowTitles()).toEqual(["▸ Convocation"])
    expect(text()).toContain("1 of 4")
  })

  it("gives the confirm the drawn destructive ground", async () => {
    await openHero(heroWith([story("Matriculation"), story("Convocation")]))

    await press("Remove News rail 1")

    const confirm = Array.from(
      host.querySelector('[role="alertdialog"]')?.querySelectorAll("button") ??
        []
    ).find((b) => b.textContent === "Remove")

    // `okBg: "var(--neg)"` — the same chrome as the publish confirm, a
    // different ground, which is what `cf.okBg` is for.
    expect(confirm?.getAttribute("style")).toContain("var(--neg)")
    expect(confirm?.getAttribute("style")).toContain("border-radius: 10px")
  })

  /* ── reordering ───────────────────────────────────────────────────────── */

  /*
   * :204-205 — SILENT NO-OPS at the ends, not disabled controls, and the open
   * row travels with the item it moves.
   */
  it("moves a row and carries the open body with it", async () => {
    await openHero(heroWith([story("Matriculation"), story("Convocation")]))

    await pressText("▸ Convocation")
    await press("Move News rail 2 up")

    // Convocation is now first AND still the open one.
    expect(text()).toContain("▾ Convocation")
    expect(text()).toContain("▸ Matriculation")
  })

  it("does nothing at the ends rather than refusing", async () => {
    await openHero(heroWith([story("Matriculation"), story("Convocation")]))

    mocks.toasts.length = 0

    const up = Array.from(host.querySelectorAll("button")).find(
      (b) => b.getAttribute("aria-label") === "Move News rail 1 up"
    )

    expect((up as HTMLButtonElement).disabled).toBe(false)

    await press("Move News rail 1 up")

    expect(mocks.toasts).toEqual([])
    expect(text()).toContain("▸ Matriculation")
  })

  /* ── the row's own chrome ─────────────────────────────────────────────── */

  /*
   * SIX VALUES THAT NOTHING WAS READING. Each of these mutated cleanly green
   * on the first pass, which means the drawn row could have been undone by
   * the next edit in this file without a single case noticing. They are
   * geometry, so they are asserted off the style attribute rather than
   * inferred from behaviour.
   */
  it("gives the row the drawn edge, radius and ground", async () => {
    await openHero(heroWith([story("Matriculation")]))

    const title = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent === "▸ Matriculation"
    )
    const header = title?.parentElement
    const row = header?.parentElement
    const style = row?.getAttribute("style") ?? ""

    // :71 — `--line-strong` at radius 11, not `PANEL`'s `--line` at 10.
    //
    // happy-dom SPLITS a `border` shorthand whose colour is a custom
    // property into width/style/colour longhands, so the shorthand string is
    // never in the attribute. The colour longhand is the discriminating half:
    // `--line` does not contain `-strong`.
    expect(style).toContain("border-color: var(--line-strong)")
    expect(style).toContain("border-radius: 11px")
    expect(style).toContain("var(--panel)")

    // :72 — the padding is on the HEADER, not the row, so a collapsed row is
    // the header's height and nothing more.
    expect(header?.getAttribute("style")).toContain("padding: 8px 10px")
    expect(header?.getAttribute("style")).toContain("gap: 6px")

    // :70 — the rows are a 6px column, not an 8px margin on each.
    expect(row?.parentElement?.getAttribute("style")).toContain("gap: 6px")
  })

  it("insets the open body as drawn, tight to the header", async () => {
    await openHero(heroWith([story("Matriculation")]))

    await pressText("▸ Matriculation")

    const title = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent === "▾ Matriculation"
    )
    const body = title?.parentElement?.parentElement?.lastElementChild
    const style = body?.getAttribute("style") ?? ""

    // :73 — `padding:2px 10px 10px`, which closes the gap under the header
    // rather than repeating it.
    expect(style).toContain("padding: 2px 10px 10px")
    expect(style).toContain("gap: 8px")
  })

  it("puts the add control on the label's line, pushed right", async () => {
    await openHero(heroWith([story("Matriculation")]))

    const add = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent === "+ Add"
    )
    const style = add?.getAttribute("style") ?? ""

    // :69 — `margin-left:auto` inside the label's own row. What shipped put
    // it on a line BELOW every row, so on a seven-item menu the way to add
    // an eighth was off the bottom of the list.
    expect(style).toContain("margin-left: auto")
    expect(style).toContain("border-color: var(--line-strong)")
    expect(style).toContain("border-radius: 8px")
    expect(style).toContain("padding: 5px 10px")
    expect(style).toContain("font-size: 12px")

    // The label and the count are its siblings, not a `space-between` row
    // with the count at the far edge.
    const header = add?.parentElement

    expect(header?.children).toHaveLength(3)
    expect(header?.getAttribute("style")).not.toContain("space-between")
    expect(header?.firstElementChild?.textContent).toBe("News rail")
  })

  it("draws the glyphs bare, not as bordered cells", async () => {
    await openHero(heroWith([story("Matriculation"), story("Convocation")]))

    const up = Array.from(host.querySelectorAll("button")).find(
      (b) => b.getAttribute("aria-label") === "Move News rail 1 up"
    )
    const style = up?.getAttribute("style") ?? ""

    // :72 — 10px, `--txt3`, `padding:2px 4px`, no border. `IconBtn` was a
    // bordered 24×24 cell on `--panel`, inside a row already on `--panel`.
    expect(style).toContain("font-size: 10px")
    expect(style).toContain("var(--txt3)")
    expect(style).toContain("padding: 2px 4px")
    expect(style).toContain("border: none")
    expect(style).not.toContain("width: 24px")
    expect(up?.textContent).toBe("▲")
  })
})

/* ────────────── the two field editors the canvas draws, :61-66 / :73-79 ── */

describe("a section's own fields against a list row's", () => {
  const openSection = async (type: string, label: string, data = {}) => {
    await mount({
      sections: [
        section("topbar", 1, { pinned: true }),
        section("header", 2, { alwaysOn: true }),
        section(type, 3, { data }),
        section("footer", 4, { alwaysOn: true }),
      ],
    })

    await act(async () => {
      const row = Array.from(host?.querySelectorAll("div") ?? []).find(
        (d) =>
          d.textContent?.includes(label) && d.getAttribute("role") === "button"
      )

      ;(row as HTMLElement | undefined)?.click()
    })
  }

  const openTile = async (data = {}) => {
    await openSection("tiles", "Programme tiles", data)

    await act(async () => {
      const first = Array.from(host.querySelectorAll("button")).find((b) =>
        (b.textContent ?? "").startsWith("▸ ")
      )

      ;(first as HTMLButtonElement | undefined)?.click()
    })
  }

  const labelled = (text: string) =>
    Array.from(host.querySelectorAll("div")).find((d) => d.textContent === text)

  /**
   * The photo thumbnail, found by its drawn width.
   *
   * THE HATCH CANNOT BE ASSERTED DIRECTLY HERE. happy-dom's CSSOM cannot
   * parse a comma-separated multi-layer `background`, and React sets styles
   * through the CSSOM — so the drawn
   * `repeating-linear-gradient(135deg, …), var(--panel)` comes back out of the
   * attribute as `var(--panel) var(--panel) var(--panel) …`. The hatch's own
   * value is pinned in `drawn.test.ts`, where it is a string and not a style
   * declaration; here the discriminating signal is the SIZE plus the absence
   * of a `url(`.
   */
  const thumbAt = (width: number) =>
    Array.from(host.querySelectorAll("div")).find((d) =>
      (d.getAttribute("style") ?? "").includes(`width: ${width}px`)
    )

  /**
   * The slot's PICTURE layer, found by the photo it paints.
   *
   * TWO LAYERS SINCE B137 §2(c): the slot holds the geometry and the
   * `overflow:hidden`, and an absolutely-positioned child inside it paints
   * the photo — so the 50% dimming while uploading applies to the picture
   * and not to the "Uploading…" over it. Its own geometry is its PARENT's,
   * which is what `.parentElement` below reads.
   */
  const pictureOf = (url: string) =>
    Array.from(host.querySelectorAll("div")).find((d) =>
      (d.getAttribute("style") ?? "").includes(url)
    )

  /* ── the photo field ──────────────────────────────────────────────────── */

  /*
   * :65 — THE PHOTO, NOT ITS URL. What shipped printed the stored value as
   * text ("No photo — a placeholder is shown" when empty) beside a button
   * marked "Choose", so the console could not tell an operator which photo
   * was on their own front page.
   */
  it("draws the hero's photo field as a thumbnail at the drawn size", async () => {
    await openSection("hero", "Hero & news", {
      img: "https://api.example.ng/storage/site/9/a.jpg",
      news: [{ t: "One", d: "12 Oct" }],
    })

    const picture = pictureOf("site/9/a.jpg")
    const slot = picture?.parentElement?.getAttribute("style") ?? ""

    expect(picture?.getAttribute("style")).toContain("center / cover no-repeat")
    expect(slot).toContain("width: 84px")
    expect(slot).toContain("height: 56px")
    expect(slot).toContain("border-radius: 8px")

    // The URL is no longer printed at an operator.
    expect(text()).not.toContain("storage/site/9/a.jpg")
    expect(text()).not.toContain("No photo — a placeholder is shown")
  })

  it("hatches the field while it is empty", async () => {
    await openSection("hero", "Hero & news", {
      news: [{ t: "One", d: "12 Oct" }],
    })

    const thumb = thumbAt(84)

    expect(thumb).not.toBeUndefined()
    expect(thumb?.getAttribute("style")).toContain("height: 56px")
    expect(thumb?.getAttribute("style")).not.toContain("url(")
  })

  it("says Upload on an empty field and Replace on a full one", async () => {
    await openSection("hero", "Hero & news", {
      news: [{ t: "One", d: "12 Oct" }],
    })

    expect(text()).toContain("Upload")
    expect(text()).not.toContain("Replace")
    expect(text()).not.toContain("Choose")
  })

  /*
   * TWO CASES. A second `mount()` in one case re-renders the SAME component
   * instance, so the inspector stays open and `forType` is unchanged — the
   * draft is not re-seeded and the second half reads the first site.
   */
  it("offers no Remove on an empty field", async () => {
    await openSection("hero", "Hero & news", {
      news: [{ t: "One", d: "12 Oct" }],
    })

    expect(
      Array.from(host.querySelectorAll("button")).filter(
        (b) => b.textContent === "Remove"
      )
    ).toHaveLength(0)
  })

  it("offers it once there is a photo", async () => {
    await openSection("hero", "Hero & news", {
      img: "https://api.example.ng/storage/site/9/a.jpg",
      news: [{ t: "One", d: "12 Oct" }],
    })

    expect(text()).toContain("Replace")
    expect(
      Array.from(host.querySelectorAll("button")).filter(
        (b) => b.textContent === "Remove"
      )
    ).toHaveLength(1)
  })

  it("clears the field back to the hatch on Remove", async () => {
    await openSection("hero", "Hero & news", {
      img: "https://api.example.ng/storage/site/9/a.jpg",
      news: [{ t: "One", d: "12 Oct" }],
    })

    await act(async () => {
      const remove = Array.from(host.querySelectorAll("button")).find(
        (b) => b.textContent === "Remove"
      )

      ;(remove as HTMLButtonElement | undefined)?.click()
    })

    expect(text()).toContain("Upload")
    expect(thumbAt(84)?.getAttribute("style")).not.toContain("url(")
  })

  /* ── the icon field ───────────────────────────────────────────────────── */

  /*
   * :66 — AN EIGHT-COLUMN GRID OF THE ARTWORK. What shipped was a `<select>`
   * of raw slugs, so choosing a tile's icon meant reading
   * "square-academic-cap-2" and "users-group-rounded" and guessing which
   * drawing each one was.
   */
  it("draws the icon picker as a grid of the artwork", async () => {
    await openTile({ items: [{ label: "Engineering", icon: "diploma" }] })

    const grid = Array.from(host.querySelectorAll("div")).find((d) =>
      (d.getAttribute("style") ?? "").includes("repeat(8, 1fr)")
    )

    expect(grid).not.toBeUndefined()
    expect(grid?.getAttribute("style")).toContain("gap: 3px")

    // One pressable cell per name the picker offers, and no select left.
    expect(grid?.querySelectorAll("button")).toHaveLength(23)
    expect(host.querySelectorAll("select")).toHaveLength(0)

    // The slug is the cell's accessible name and its tooltip, not its text.
    const cell = Array.from(grid?.querySelectorAll("button") ?? []).find(
      (b) => b.getAttribute("aria-label") === "diploma"
    )

    expect(cell?.getAttribute("title")).toBe("diploma")
    expect(cell?.textContent).toBe("")
  })

  it("marks the chosen icon and reserves the edge on the rest", async () => {
    await openTile({ items: [{ label: "Engineering", icon: "diploma" }] })

    const cells = Array.from(host.querySelectorAll("button")).filter((b) =>
      b.hasAttribute("aria-pressed")
    )
    const chosen = cells.find((b) => b.getAttribute("aria-label") === "diploma")
    const other = cells.find((b) => b.getAttribute("aria-label") === "global")

    expect(chosen?.getAttribute("aria-pressed")).toBe("true")
    expect(chosen?.getAttribute("style")).toContain("var(--accent-soft)")
    expect(other?.getAttribute("aria-pressed")).toBe("false")

    // 1.5px on EVERY cell, so selecting one does not move the grid. happy-dom
    // splits the shorthand when its colour is a custom property, so the width
    // survives only in the shorthand half.
    expect(chosen?.getAttribute("style")).toContain("border: 1.5px solid")
    expect(chosen?.getAttribute("style")).toContain(
      "border-color: var(--accent)"
    )
    // `transparent` is a plain keyword, so happy-dom keeps THAT shorthand
    // whole — only the custom-property one above splits.
    expect(other?.getAttribute("style")).toContain(
      "border: 1.5px solid transparent"
    )
  })

  it("chooses on a press", async () => {
    await openTile({ items: [{ label: "Engineering", icon: "diploma" }] })

    await act(async () => {
      const cell = Array.from(host.querySelectorAll("button")).find(
        (b) =>
          b.getAttribute("aria-label") === "stethoscope" &&
          b.hasAttribute("aria-pressed")
      )

      ;(cell as HTMLButtonElement | undefined)?.click()
    })

    const after = Array.from(host.querySelectorAll("button")).find(
      (b) =>
        b.getAttribute("aria-label") === "stethoscope" &&
        b.hasAttribute("aria-pressed")
    )

    expect(after?.getAttribute("aria-pressed")).toBe("true")
  })

  it("masks the artwork so it takes the console's text tone", async () => {
    await openTile({ items: [{ label: "Engineering", icon: "diploma" }] })

    const glyph = Array.from(host.querySelectorAll("span")).find((sp) =>
      (sp.getAttribute("style") ?? "").includes("site-icons/diploma.svg")
    )
    const style = glyph?.getAttribute("style") ?? ""

    // A mask over `--txt2`, not an `<img>`: the artwork is monochrome line
    // work and has to work on both grounds.
    expect(style).toContain("var(--txt2)")
    expect(style).toContain("width: 16px")
    expect(host.querySelectorAll("img")).toHaveLength(0)
  })

  /* ── the two scales ───────────────────────────────────────────────────── */

  /*
   * THE CANVAS HAS TWO RENDERERS AND THIS FILE HAD ONE. Every size differs,
   * and a row's inputs sit on `--card` because the row is already on
   * `--panel` — where a `--panel` input would have no edge of its own.
   */
  it("gives a section's field the drawn section geometry", async () => {
    await openSection("hero", "Hero & news", {
      news: [{ t: "One", d: "12 Oct" }],
    })

    const label = labelled("Rail label")
    const input = label?.parentElement?.querySelector("input")

    expect(label?.getAttribute("style")).toContain("font-size: 12px")
    expect(label?.getAttribute("style")).toContain("margin-bottom: 5px")

    const style = input?.getAttribute("style") ?? ""

    expect(style).toContain("font-size: 13px")
    expect(style).toContain("padding: 8px 10px")
    expect(style).toContain("border-radius: 9px")
    expect(style).toContain("var(--panel)")

    // A section's fields carry their own 10px, because the inspector panel's
    // drawn `gap:10px` (:40) is not reproduced on this container.
    expect(label?.parentElement?.getAttribute("style")).toContain(
      "margin-top: 10px"
    )
  })

  it("gives a row's field the smaller one, on card", async () => {
    await openTile({ items: [{ label: "Engineering", icon: "diploma" }] })

    const label = labelled("Label")
    const input = label?.parentElement?.querySelector("input")

    expect(label?.getAttribute("style")).toContain("font-size: 11.5px")
    expect(label?.getAttribute("style")).toContain("margin-bottom: 4px")

    const style = input?.getAttribute("style") ?? ""

    expect(style).toContain("font-size: 12.5px")
    expect(style).toContain("padding: 7px 9px")
    expect(style).toContain("border-radius: 8px")
    expect(style).toContain("var(--card)")
    expect(style).not.toContain("var(--panel)")

    // And inside a row it carries NONE: the body supplies `gap:8` (:73), so a
    // field adding its own 10px would space the row's fields at 18.
    expect(label?.parentElement?.getAttribute("style")).toContain(
      "margin-top: 0px"
    )
  })

  it("gives a row's photo field the smaller thumbnail", async () => {
    await openTile({
      items: [
        {
          label: "Engineering",
          img: "https://api.example.ng/storage/site/9/t.jpg",
          icon: "diploma",
        },
      ],
    })

    const slot =
      pictureOf("site/9/t.jpg")?.parentElement?.getAttribute("style") ?? ""

    // :77 — 64×42 at radius 7, against the section's 84×56 at radius 8.
    expect(slot).toContain("width: 64px")
    expect(slot).toContain("height: 42px")
    expect(slot).toContain("border-radius: 7px")
  })

  it("sets a textarea's rows per scale, 3 and 2", async () => {
    await openSection("hero", "Hero & news", {
      news: [{ t: "One", d: "12 Oct" }],
    })

    // `rows` comes back as a STRING in happy-dom, so it is coerced here
    // rather than compared against a number that can never match.
    expect(
      Number(
        labelled("Headline")?.parentElement?.querySelector("textarea")?.rows
      )
    ).toBe(3)

    await act(async () => {
      const first = Array.from(host.querySelectorAll("button")).find((b) =>
        (b.textContent ?? "").startsWith("▸ ")
      )

      ;(first as HTMLButtonElement | undefined)?.click()
    })

    // The news row's own "Headline" is an `area` too, at `rows: 2`.
    const areas = Array.from(host.querySelectorAll("textarea"))

    expect(areas.map((a) => Number(a.rows))).toEqual([3, 3, 2])
  })
})

/* ──────────────── the Settings pane's own two treatments, :99 / :102 ───── */

describe("the Settings pane's own fields", () => {
  /*
   * THIS CASE USED TO HOLD THE PANE STILL, and said so: a third `settings`
   * scale carried its shipped numbers unchanged while the inspector's were
   * lifted, and the case pinned 7/9 at radius 7 against the inspector's 8/10
   * at radius 9.
   *
   * The pane is lifted now, and the third scale is gone — because it was
   * nobody's drawing. `:99` gives a contact row the SECTION scale value for
   * value (13px at `padding:8px 10px`, radius 9, under a 12px label with
   * `margin-bottom:5px`), and `:102` gives a social row a LAYOUT rather than
   * a scale, with its 76px label beside the input at 12.5px and 7/9. One
   * renderer trying to be both matched neither.
   *
   * So the assertions invert: the contact row must now be exactly what the
   * inspector's fields are, and the social row must not be.
   */
  const openSettings = async () => {
    await mount()

    await act(async () => {
      const tab = Array.from(host.querySelectorAll("button")).find(
        (b) => b.textContent === "Settings"
      )

      ;(tab as HTMLButtonElement | undefined)?.click()
    })
  }

  it("gives a contact row :99's treatment, which is the section scale", async () => {
    await openSettings()

    const label = Array.from(host.querySelectorAll("div")).find(
      (d) => d.textContent === "Phone"
    )
    const input = label?.parentElement?.querySelector("input")

    // `not.toBeNull()` alone passes on `undefined`, which is what a missed
    // click leaves behind — so the field has to be shown to EXIST first.
    expect(label).not.toBeUndefined()
    expect(input).not.toBeNull()
    expect(label?.getAttribute("style")).toContain("margin-bottom: 5px")

    const style = input?.getAttribute("style") ?? ""

    expect(style).toContain("font-size: 13px")
    expect(style).toContain("padding: 8px 10px")
    expect(style).toContain("border-radius: 9px")

    // The undrawn numbers the third scale held.
    expect(style).not.toContain("padding: 7px 9px")
    expect(style).not.toContain("border-radius: 7px")

    // :215's placeholder, which settles what "Address" means on a pane whose
    // next heading is also "Address".
    expect(input?.getAttribute("placeholder")).toBe("0803 000 1122")
  })

  /*
   * AND A SOCIAL ROW IS NOT THAT. `:102` puts a 76px label BESIDE its input
   * — a tighter row, because four of them sit together and none needs a line
   * to itself. Its own numbers, asserted against the contact row's above.
   */
  it("gives a social row :102's layout, beside its label", async () => {
    await openSettings()

    const label = Array.from(host.querySelectorAll("span")).find(
      (d) => d.textContent === "Facebook"
    )
    const row = label?.parentElement
    const input = row?.querySelector("input")

    expect(label).not.toBeUndefined()
    expect(input).not.toBeNull()

    // BESIDE, not above: the row is a flex line and the label is 76px of it.
    expect(row?.getAttribute("style")).toContain("display: flex")
    expect(row?.getAttribute("style")).toContain("align-items: center")
    expect(label?.getAttribute("style")).toContain("width: 76px")

    const style = input?.getAttribute("style") ?? ""

    expect(style).toContain("font-size: 12.5px")
    expect(style).toContain("padding: 7px 9px")
    expect(style).toContain("flex-grow: 1")
    // Not the contact row's own size beside it.
    expect(style).not.toContain("font-size: 13px")
  })
})

/* ───────── the Versions empty state, asserted as an operator READS it ───── */

describe("the Versions tab with nothing published", () => {
  /*
   * THE RENDERED SENTENCE, not a slice of the source.
   *
   * This element shipped reading "…until you publish the first version is
   * published." for as long as it has existed, under two guards that both
   * claimed verbatim: the component's own comment and a `drawn.test.ts`
   * assertion titled "verbatim, subject and all". Both were green, because
   * both read the SOURCE, where the formatter had wrapped the sentence and the
   * residue sat on the line after the one being matched.
   *
   * `textContent` is what the operator gets: the entity is decoded, the JSX
   * line break is whitespace, and a half-applied edit anywhere in the
   * sentence fails it.
   */
  const openVersions = async (over: Record<string, unknown> = {}) => {
    await mount(over)

    await act(async () => {
      const tab = Array.from(host.querySelectorAll("button")).find(
        (b) => b.textContent === "Versions"
      )

      ;(tab as HTMLButtonElement | undefined)?.click()
    })
  }

  /**
   * The empty-state block's own rendered text, whitespace collapsed.
   *
   * Read off the BLOCK rather than matched out of the page: a regex over the
   * whole `textContent` has to guess where the sentence ends, and a lazy one
   * stops at the first full stop — which here is the second word of a
   * two-sentence string, so it would have passed over the defect too.
   */
  const sentence = () => {
    const block = Array.from(host.querySelectorAll("div")).find((d) =>
      (d.textContent ?? "").startsWith("Nothing published yet.")
    )

    return (block?.textContent ?? "").replace(/\s+/g, " ").trim()
  }

  it("says the drawn sentence, and no residue of the clause it replaced", async () => {
    await openVersions({ versions: [] })

    expect(sentence()).toBe(
      // `&apos;` is U+0027, the STRAIGHT apostrophe — which is also what
      // :111 draws, verified against the canvas byte rather than assumed
      // from the entity's name.
      "Nothing published yet. The site isn't live until you publish the first version."
    )

    // The residue, named so a half-applied edit cannot come back quietly.
    expect(host.textContent).not.toContain("first version is published")
    expect(host.textContent).not.toContain("The public site")
  })

  it("carries :111's geometry, which was never lifted", async () => {
    await openVersions({ versions: [] })

    const block = Array.from(host.querySelectorAll("div")).find((d) =>
      (d.textContent ?? "").startsWith("Nothing published yet.")
    )
    const style = block?.getAttribute("style") ?? ""

    // :111 — 12.5px with `padding:10px 4px` and `line-height:1.5`. What
    // shipped was 13px with neither.
    expect(style).toContain("font-size: 12.5px")
    expect(style).toContain("padding: 10px 4px")
    expect(style).toContain("line-height: 1.5")
    expect(style).not.toContain("font-size: 13px")
  })

  it("stops saying it once a version exists", async () => {
    await openVersions({
      versions: [
        { version: 1, publishedAt: "2026-11-05T09:00:00Z", by: "Ada" },
      ],
      liveVersion: 1,
    })

    expect(host.textContent).not.toContain("Nothing published yet")
  })
})

/* ───────────────────────────── the pane saves itself, :162 ─────────────── */

describe("saving, which nothing on screen asks for", () => {
  const openHero = async (data: Record<string, unknown> = {}) => {
    await mount({
      sections: [
        section("topbar", 1, { pinned: true }),
        section("header", 2, { alwaysOn: true }),
        section("hero", 3, { data }),
        section("footer", 4, { alwaysOn: true }),
      ],
      draftSavedAt: "2026-11-05T09:12:00.000Z",
    })

    await act(async () => {
      const row = Array.from(host?.querySelectorAll("div") ?? []).find(
        (d) =>
          d.textContent?.includes("Hero & news") &&
          d.getAttribute("role") === "button"
      )

      ;(row as HTMLElement | undefined)?.click()
    })
  }

  /** A field by its drawn label — `Field` puts the label in the control's own `<label>`. */
  const control = (label: string) =>
    Array.from(host.querySelectorAll("label"))
      .find((l) => l.querySelector("div")?.textContent === label)
      ?.querySelector("input, textarea") as
      | HTMLInputElement
      | HTMLTextAreaElement
      | undefined

  /**
   * Type into a control the way the browser does.
   *
   * REACT LISTENS TO THE SETTER, NOT THE PROPERTY. Assigning `.value`
   * directly fires no `onChange`, so the component never learns the field was
   * touched and a case written that way asserts against a field nobody has
   * typed in. The prototype setter plus an `input` event is what React reads.
   */
  const type = async (label: string, value: string) => {
    const el = control(label)

    expect(el, `no field labelled ${JSON.stringify(label)}`).toBeTruthy()
    expect(
      el?.value,
      `${JSON.stringify(label)} already holds ${JSON.stringify(value)}, so typing it fires nothing`
    ).not.toBe(value)

    const prototype =
      el instanceof window.HTMLTextAreaElement
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype
    const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set

    await act(async () => {
      setter?.call(el, value)
      el?.dispatchEvent(new Event("input", { bubbles: true }))
    })

    expect(el?.value).toBe(value)
  }

  /**
   * Leave the field.
   *
   * `focusout`, NOT `blur`: React has attached one listener at the root
   * since 17, and the event that reaches `onBlur` from there is the bubbling
   * one. A `blur` event does not bubble, so dispatching that fires nothing
   * and every case below would pass on a pane that saved nowhere.
   */
  const leave = async (label: string) => {
    const el = control(label)

    expect(el, `no field labelled ${JSON.stringify(label)}`).toBeTruthy()

    await act(async () => {
      el?.dispatchEvent(new Event("focusout", { bubbles: true }))
    })
  }

  const saved = () => mocks.saveSection.mock.calls.at(-1)?.[0]

  it("saves a field when it is left, carrying the whole section", async () => {
    await openHero({ btn: "Apply", rail: "Latest" })

    await type("Button", "Apply now")

    expect(mocks.saveSection).not.toHaveBeenCalled()

    await leave("Button")

    expect(mocks.saveSection).toHaveBeenCalledTimes(1)
    expect(saved()).toEqual({
      type: "hero",
      /*
       * THE WHOLE `data`, because the endpoint takes the whole `data`:
       * `updateSection` validates `data` as a required array and stores it
       * (`PlatformTenantSiteController.php:56`). A patch of one key would
       * clear the rail label beside it.
       */
      data: { btn: "Apply now", rail: "Latest" },
    })
  })

  it("writes nothing when a field is left untouched", async () => {
    await openHero({ btn: "Apply" })

    await leave("Button")

    expect(mocks.saveSection).not.toHaveBeenCalled()
  })

  /*
   * THE GUARD COMPARES AGAINST THE SERVER, not against the draft as the
   * inspector opened it. A guard written the second way would still be dirty
   * here — the draft has been edited twice — and would write a value the
   * server already holds, on a field the operator thought better of.
   */
  it("writes nothing when the value is typed back to what the server holds", async () => {
    await openHero({ btn: "Apply" })

    await type("Button", "Apply now")
    await type("Button", "Apply")
    await leave("Button")

    expect(mocks.saveSection).not.toHaveBeenCalled()
  })

  it("saves a textarea on the same rule", async () => {
    await openHero({ text: "Old" })

    await type("Text", "New")
    await leave("Text")

    expect(saved()).toEqual({ type: "hero", data: { text: "New" } })
  })

  /*
   * A PRESS IS NOT TYPING. There is nothing half-finished about an icon
   * chosen, a row added, a row moved or a row removed, so each saves itself
   * rather than waiting for a blur that may never come — the operator can
   * reorder a menu and switch tabs without touching a field.
   */
  it("saves on the press when a row is added", async () => {
    await openHero({ news: [{ t: "Open day", d: "12 Nov" }] })

    await act(async () => {
      Array.from(host.querySelectorAll("button"))
        .find((b) => (b.textContent ?? "").includes("+ Add"))
        ?.click()
    })

    expect(mocks.saveSection).toHaveBeenCalledTimes(1)
    expect((saved()?.data as { news: unknown[] }).news).toHaveLength(2)
  })

  it("saves on the press when a row is reordered", async () => {
    await openHero({
      news: [
        { t: "First", d: "1 Nov" },
        { t: "Second", d: "2 Nov" },
      ],
    })

    await act(async () => {
      buttonsNamed("Move News rail 2 up")[0].click()
    })

    expect(mocks.saveSection).toHaveBeenCalledTimes(1)
    expect(
      (saved()?.data as { news: { t: string }[] }).news.map((r) => r.t)
    ).toEqual(["Second", "First"])
  })

  it("saves on the press that confirms a removal, not on the one that asks", async () => {
    await openHero({
      news: [
        { t: "First", d: "1 Nov" },
        { t: "Second", d: "2 Nov" },
      ],
    })

    await act(async () => {
      buttonsNamed("Remove News rail 2")[0].click()
    })

    // The confirm is open and nothing has been written.
    expect(host.querySelector('[role="alertdialog"]')).toBeTruthy()
    expect(mocks.saveSection).not.toHaveBeenCalled()

    await act(async () => {
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent === "Remove")
        ?.click()
    })

    expect(mocks.saveSection).toHaveBeenCalledTimes(1)
    expect(
      (saved()?.data as { news: { t: string }[] }).news.map((r) => r.t)
    ).toEqual(["First"])
  })

  /*
   * A REFUSED WRITE PUTS THE CONTROL BACK, which is the canvas's own
   * behaviour: `act()` (:162) applies a change to the store and re-renders
   * from it, so a change the store refuses is simply not on screen
   * afterwards. A control left holding a value the server rejected is worse
   * than refusing it, because the operator walks away believing it saved.
   */
  it("puts the field back to what the server holds when the write is refused", async () => {
    mocks.saveSection.mockImplementation(
      (
        _variables: unknown,
        options?: { onError?: (error: unknown) => void }
      ) => {
        options?.onError?.(new Error("refused"))
      }
    )

    await openHero({ btn: "Apply" })

    await type("Button", "Apply now")
    await leave("Button")

    expect(control("Button")?.value).toBe("Apply")
  })

  /*
   * AND NOTHING ON SCREEN ASKS FOR ANY OF IT. The canvas has no Save
   * control, and the one saved line it draws is the header's `savedLine`
   * (:32) — `drawn.test.ts` guards the strings; this is the pane, with a
   * section open and a save time on the wire, which is the state the second
   * line used to appear in.
   */
  it("offers no Save button, and draws one saved line", async () => {
    await openHero({ btn: "Apply" })

    expect(text()).not.toContain("Save section")
    expect(text()).not.toContain("Draft saved")
    expect(text()).toContain("Saved ")
  })
})

describe("the settings pane, which saves the control that fired it", () => {
  const openSettings = async (over: Record<string, unknown> = {}) => {
    await mount(over)

    await act(async () => {
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent === "Settings")
        ?.click()
    })
  }

  /**
   * A field by its drawn label.
   *
   * BOTH SHAPES, because the pane has two. A contact row's label is a `<div>`
   * ABOVE its input (`:99`, the section scale); a social row's is a `<span>`
   * BESIDE it (`:102`). A helper looking only for the div found three of the
   * seven fields and returned `undefined` for the rest — and `undefined` is
   * what a missed click leaves too, so the cases that broke here broke
   * loudly only because they assert on a value.
   */
  const control = (label: string) =>
    Array.from(host.querySelectorAll("label"))
      .find((l) =>
        Array.from(l.children).some(
          (child) =>
            (child.tagName === "DIV" || child.tagName === "SPAN") &&
            child.textContent === label
        )
      )
      ?.querySelector("input") as HTMLInputElement | undefined

  const type = async (label: string, value: string) => {
    const el = control(label)

    expect(el, `no field labelled ${JSON.stringify(label)}`).toBeTruthy()

    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value"
    )?.set

    await act(async () => {
      setter?.call(el, value)
      el?.dispatchEvent(new Event("input", { bubbles: true }))
    })

    expect(el?.value).toBe(value)
  }

  const leave = async (label: string) => {
    await act(async () => {
      control(label)?.dispatchEvent(new Event("focusout", { bubbles: true }))
    })
  }

  /*
   * ONE KEY, because `updateSettings` validates every key `sometimes` and
   * fills only the columns the body carries
   * (`TenantSiteService.php:508-526`). The button this replaced sent all
   * four values on every press, so a phone number the server refused took
   * the email with it.
   */
  it("sends the detail that changed and no other", async () => {
    await openSettings()

    await type("Phone", "0701 222 3344")
    await leave("Phone")

    expect(mocks.saveSettings).toHaveBeenCalledTimes(1)
    expect(mocks.saveSettings.mock.calls[0][0]).toEqual({
      phone: "0701 222 3344",
    })
  })

  it("sends an emptied detail as null, not as a blank", async () => {
    await openSettings()

    await type("Email", "   ")
    await leave("Email")

    expect(mocks.saveSettings.mock.calls[0][0]).toEqual({ email: null })
  })

  it("writes nothing when a detail is left untouched", async () => {
    await openSettings()

    await leave("Phone")
    await leave("Email")
    await leave("Address")

    expect(mocks.saveSettings).not.toHaveBeenCalled()
  })

  /*
   * THE WHOLE RECORD for a social link, because `socials` is one JSON column
   * and the write REPLACES it (`TenantSiteService.php:528-539`). A patch of
   * the one key that changed would clear the other three.
   */
  it("sends every social link when one of them changes", async () => {
    await openSettings({ socials: { instagram: "ig.com/kasu" } })

    await type("Facebook", "fb.com/kasu")
    await leave("Facebook")

    expect(mocks.saveSettings.mock.calls[0][0]).toEqual({
      socials: { instagram: "ig.com/kasu", facebook: "fb.com/kasu" },
    })
  })

  /*
   * ALL FOUR ROWS, whatever the wire carries. The pane derived them from
   * `Object.keys(site.socials)`, and the server drops an empty link rather
   * than storing it — so a school with four links that cleared one answered
   * with three, and the fourth row left the pane. On blur that would happen
   * mid-edit, taking the row out from under the cursor.
   */
  it("draws the four drawn rows when the wire carries one", async () => {
    await openSettings({ socials: { instagram: "ig.com/kasu" } })

    expect(control("Facebook")).toBeTruthy()
    expect(control("Instagram")?.value).toBe("ig.com/kasu")
    expect(control("LinkedIn")).toBeTruthy()
    expect(control("X")).toBeTruthy()
  })

  it("puts the detail back when the write is refused", async () => {
    mocks.saveSettings.mockImplementation(
      (
        _variables: unknown,
        options?: { onError?: (error: unknown) => void }
      ) => {
        options?.onError?.(new Error("refused"))
      }
    )

    await openSettings()

    await type("Phone", "0701 222 3344")
    await leave("Phone")

    expect(control("Phone")?.value).toBe("0803 000 1122")
  })

  it("offers no Save button", async () => {
    await openSettings()

    expect(text()).not.toContain("Save settings")
  })
})

/* ─────────────────────── what a press says back, `say()` :154 ──────────── */

describe("the six presses that answer", () => {
  /**
   * A mutation that succeeds, handing the callback a site.
   *
   * THE PER-CALL `onSuccess` IS WHAT CARRIES THESE SENTENCES. The hook factory
   * keeps the cache-replacing success and the refusal toast; the message
   * belongs to the press, because it names the thing pressed — the section's
   * label, the theme's name, the version's number — and the factory sees
   * none of those.
   */
  const succeeds = (mock: ReturnType<typeof vi.fn>) =>
    mock.mockImplementation(
      (
        _variables: unknown,
        options?: { onSuccess?: (answer: unknown) => void }
      ) => {
        options?.onSuccess?.(site())
      }
    )

  const said = () => mocks.toasts

  /*
   * :185 — `T.label + (s.on ? " hidden" : " shown")`, and `s.on` is the state
   * BEFORE the press. Every one of these presses wrote and said nothing, so a
   * switch thrown was indistinguishable from a press that missed.
   */
  it("names the section it hid, reading the state before the press", async () => {
    succeeds(mocks.visibility)
    await mount()

    await act(async () => {
      buttonsNamed("Hide Hero & news")[0].click()
    })

    expect(said()).toEqual(["Hero & news hidden"])
  })

  it("says shown for the other direction", async () => {
    succeeds(mocks.visibility)
    await mount({
      sections: [
        section("topbar", 1, { pinned: true }),
        section("header", 2, { alwaysOn: true }),
        section("hero", 3, { visible: false }),
        section("footer", 4, { alwaysOn: true }),
      ],
    })

    await act(async () => {
      buttonsNamed("Show Hero & news")[0].click()
    })

    expect(said()).toEqual(["Hero & news shown"])
  })

  it("names the palette that was applied", async () => {
    succeeds(mocks.saveSettings)
    await mount({ themes: ["harmattan", "savanna"] })

    await act(async () => {
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent === "Theme")
        ?.click()
    })

    await act(async () => {
      Array.from(host.querySelectorAll("button"))
        .find((b) => (b.textContent ?? "").includes("Savanna"))
        ?.click()
    })

    expect(said()).toEqual(["Savanna theme applied"])
  })

  it("answers a removed logo", async () => {
    succeeds(mocks.removeLogo)
    /*
     * BOTH FIELDS, because the server never sends one without the other —
     * `test_removing_the_logo_clears_both_the_path_and_the_address` pins
     * that pair on the API side. This case set only the path, and reddened
     * the moment the plate started gating on the ADDRESS, which is the field
     * that decides what is on screen: a path whose URL could not be built
     * would otherwise offer Remove for a logo nobody can see.
     */
    await mount({
      logoPath: "site-logos/11/a.png",
      logoUrl: "https://api.qhub.test/storage/site-logos/11/a.png",
    })

    await act(async () => {
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent === "Theme")
        ?.click()
    })

    await act(async () => {
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent === "Remove")
        ?.click()
    })

    expect(said()).toEqual(["Logo removed"])
  })

  /*
   * :228 — THE VERSION COMES OFF THE ANSWER. `useSiteWrite` hands the
   * callback the site the server replied with, and the version it just minted
   * is only in there; the cached `site` in that render is the one that did
   * not have it yet. Reading `site.liveVersion` would name the PREVIOUS
   * version, or `null` on a first publish — a sentence that is wrong in the
   * one number it exists to carry.
   */
  it("names the version that went live, and where", async () => {
    mocks.publish.mockImplementation(
      (
        _variables: unknown,
        options?: { onSuccess?: (answer: unknown) => void }
      ) => {
        options?.onSuccess?.(site({ liveVersion: 4, status: "LIVE" }))
      }
    )

    await mount({ hasUnpublishedChanges: true })

    await act(async () => {
      buttonsNamed("Publish")[0].click()
    })

    /*
     * SCOPED TO THE DIALOG. Before a first version the header's own control
     * says a bare "Publish" too — `publishLabel(null)` (:177) — so a search
     * of the whole page finds THAT button and presses it again, which
     * re-opens the dialog and says nothing. The case failed on an empty
     * toast list rather than on a wrong sentence, which is what sent me
     * looking at the finder instead of the message.
     */
    await act(async () => {
      Array.from(
        host
          .querySelector('[role="alertdialog"]')
          ?.querySelectorAll("button") ?? []
      )
        .find((b) => b.textContent === "Publish")
        ?.click()
    })

    expect(said()).toEqual(["v4 is live on kasu.qhub.qverselearning.org"])
  })
})

describe("copying a version back to the draft, :223", () => {
  const openVersions = async () => {
    await mount({
      liveVersion: 2,
      status: "LIVE",
      versions: [
        {
          version: 2,
          publishedAt: "2026-11-04T09:00:00Z",
          publishedByName: "Ada",
          live: true,
        },
        {
          version: 1,
          publishedAt: "2026-11-01T09:00:00Z",
          publishedByName: "Ada",
          live: false,
        },
      ],
    })

    await act(async () => {
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent === "Versions")
        ?.click()
    })
  }

  const press = async (label: string) => {
    await act(async () => {
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent === label)
        ?.click()
    })
  }

  const dialog = () => host.querySelector('[role="alertdialog"]')

  /*
   * THE PANE'S ONE DIALOG CHROME, which the remove confirm and the publish
   * confirm already use. What shipped swapped the row's button for an inline
   * confirm: a `var(--warn)` sentence beside a Confirm and a Cancel.
   */
  it("asks in the dialog the pane's other destructive presses use", async () => {
    await openVersions()
    await press("Copy to draft")

    expect(dialog()).toBeTruthy()
    expect(dialog()?.getAttribute("aria-modal")).toBe("true")
    expect(mocks.copyToDraft).not.toHaveBeenCalled()
  })

  /*
   * THE BODY IS THE HALF THAT WAS MISSING. The press sounds like a rollback
   * and is not one: it replaces the DRAFT, and the public site keeps serving
   * whatever is live until someone publishes. "This replaces the draft."
   * said the first half and not the second.
   */
  it("says which version, and that the live site does not move", async () => {
    await openVersions()
    await press("Copy to draft")

    const words = (dialog()?.textContent ?? "").replace(/\s+/g, " ")

    expect(words).toContain("Copy v2 to the draft?")
    expect(words).toContain(
      "The draft is replaced with v2. The live site doesn't change until you publish."
    )
    expect(host.textContent).not.toContain("This replaces the draft")
  })

  it("carries the drawn verb, not a bare Confirm", async () => {
    await openVersions()
    await press("Copy to draft")

    expect(dialog()?.textContent).toContain("Copy to draft")
    expect(dialog()?.textContent).not.toContain("Confirm")
  })

  it("names the version the row offered, not the first one", async () => {
    await openVersions()

    // The SECOND row — v1, the one that is not live, which is the row an
    // operator actually reaches for.
    await act(async () => {
      Array.from(host.querySelectorAll("button"))
        .filter((b) => b.textContent === "Copy to draft")[1]
        ?.click()
    })

    expect((dialog()?.textContent ?? "").replace(/\s+/g, " ")).toContain(
      "Copy v1 to the draft?"
    )
  })

  it("copies on the confirm, and answers with the version", async () => {
    mocks.copyToDraft.mockImplementation(
      (
        _variables: unknown,
        options?: { onSuccess?: (answer: unknown) => void }
      ) => {
        options?.onSuccess?.(site())
      }
    )

    await openVersions()
    await press("Copy to draft")

    await act(async () => {
      Array.from(dialog()?.querySelectorAll("button") ?? [])
        .find((b) => b.textContent === "Copy to draft")
        ?.click()
    })

    expect(mocks.copyToDraft.mock.calls[0][0]).toBe(2)
    expect(mocks.toasts).toEqual(["v2 copied to the draft"])
    expect(dialog()).toBeNull()
  })

  it("writes nothing when the dialog is cancelled", async () => {
    await openVersions()
    await press("Copy to draft")
    await press("Cancel")

    expect(mocks.copyToDraft).not.toHaveBeenCalled()
    expect(dialog()).toBeNull()
  })
})

/* ───────────────────────────── the logo plate, :92-93 ──────────────────── */

describe("the logo, which the pane used to print as a storage path", () => {
  const openTheme = async (over: Record<string, unknown> = {}) => {
    await mount(over)

    await act(async () => {
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent === "Theme")
        ?.click()
    })
  }

  /** The 96×56 plate, found by its drawn width. */
  const plate = () =>
    Array.from(host.querySelectorAll("div")).find((d) =>
      (d.getAttribute("style") ?? "").includes("width: 96px")
    )

  const withLogo = {
    logoPath: "site-logos/11/crest.png",
    logoUrl: "https://api.qhub.test/storage/site-logos/11/crest.png",
  }

  /*
   * THE PATH WAS THE WHOLE OF IT. What shipped printed
   * `site-logos/11/f3a1….png` as text beside a button marked "Upload", so
   * the one question this control exists to answer — which crest is on the
   * school's site — could not be answered from the console, and an operator
   * checking a replacement had a changed hash to compare.
   */
  it("draws the logo instead of naming its file", async () => {
    await openTheme(withLogo)

    expect(host.textContent).not.toContain("site-logos/11/crest.png")

    const art = host.querySelector('[role="img"]')
    const style = art?.getAttribute("style") ?? ""

    expect(style).toContain(withLogo.logoUrl)
    // CONTAIN, so a wide crest and a square one both sit whole on the plate
    // rather than being cropped to its shape.
    expect(style).toContain("contain")
    expect(style).toContain("width: 86px")
    expect(style).toContain("height: 46px")
  })

  /*
   * A WHITE PLATE, and it is not a theme token. A crest is artwork made for
   * paper and for the site's own white header; in the console's dark theme a
   * transparent PNG's dark linework would vanish into the panel. The one
   * hard-coded colour on this pane, drawn deliberately.
   */
  it("stands the logo on the drawn white plate", async () => {
    await openTheme(withLogo)

    const style = plate()?.getAttribute("style") ?? ""

    expect(style).toContain("height: 56px")
    expect(style).toContain("border-radius: 10px")
    /*
      `#fff` AS WRITTEN. happy-dom's CSSOM normalises `rgba(10,14,20,.42)`
      into spaced form but leaves a hex alone, so the drawn literal is what
      comes back out of the attribute. Asserted as drawn rather than as the
      `rgb()` a browser would report.
    */
    expect(style).toContain("background: #fff")
    expect(style).toContain("overflow: hidden")
  })

  /*
   * `logoOff` (:93) — THE SHORT NAME, SHOWN. The sentence that stood here
   * said it in words ("No logo — the school's short name is shown in its
   * place.") where the drawing shows the thing itself, in the theme's own
   * dark, which is what the published site puts in the logo's place.
   */
  it("shows the school's short name when there is no logo", async () => {
    await openTheme()

    expect(plate()?.textContent).toBe("SCF")
    expect(host.textContent).not.toContain(
      "the school's short name is shown in its place"
    )
    expect(host.querySelector('[role="img"]')).toBeNull()
  })

  it("paints that short name in the theme's own dark", async () => {
    await openTheme({ theme: "harmattan" })

    const dark = themeById("harmattan").dark
    const span = plate()?.querySelector("span")

    // The hex is the registry's, read through it rather than retyped — a
    // literal here would pass while the swatches beside it moved.
    expect(span?.getAttribute("style")).toContain(dark)
    expect(span?.getAttribute("style")).toContain("font-weight: 800")
  })

  /*
   * `logoUpL` (:211) — "Upload logo", not the bare "Upload" that shipped.
   * This pane has a SECOND upload control on it, the inspector's photo
   * field, whose own drawn verb IS the bare word; the short one here said
   * nothing about which of the two was about to happen.
   */
  it("names what the press uploads, because the pane has two uploads", async () => {
    await openTheme()

    const verbs = Array.from(host.querySelectorAll("button")).map(
      (b) => b.textContent
    )

    expect(verbs).toContain("Upload logo")
    expect(verbs).not.toContain("Upload")
  })

  it("says Replace once there is one, and offers the way back", async () => {
    await openTheme(withLogo)

    const verbs = Array.from(host.querySelectorAll("button")).map(
      (b) => b.textContent
    )

    expect(verbs).toContain("Replace")
    expect(verbs).toContain("Remove")
    expect(verbs).not.toContain("Upload logo")
  })

  it("offers no way back when there is nothing to remove", async () => {
    await openTheme()

    expect(
      Array.from(host.querySelectorAll("button")).map((b) => b.textContent)
    ).not.toContain("Remove")
  })
})

/* ────────────────────── the Theme tab's two cards, :87-90 ──────────────── */

describe("the template card, which the pane had no trace of", () => {
  const openTheme = async (over: Record<string, unknown> = {}) => {
    await mount(over)

    await act(async () => {
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent === "Theme")
        ?.click()
    })
  }

  /*
   * ABSENT ENTIRELY BEFORE THIS. The pane opened straight on "Colour theme",
   * so which template a school's site was built from — and therefore what
   * pages it has at all — was not readable from the console.
   */
  it("names the template and says what it contains", async () => {
    await openTheme()

    const words = (host.textContent ?? "").replace(/\s+/g, " ")

    expect(words).toContain("Template")
    expect(words).toContain("Campus")
    expect(words).toContain("Hero with news, photo tiles, programmes grid")
  })

  /*
   * IT SAYS WHAT IS IN USE RATHER THAN OFFERING A CHOICE, and that is not an
   * oversight: Campus is the only template, the wizard chooses it, and
   * `updateSettings` validates no `template` key at all. Nothing on the card
   * is pressable, which the chip's own words say.
   */
  it("offers no choice, because the server accepts none", async () => {
    await openTheme()

    expect(host.textContent).toContain("IN USE")

    /*
      FOUND BY THE CHIP, not by the word "Campus". A `startsWith("Campus")`
      search found the HEADER's identity line first — the builder's header
      drew "Campus · Harmattan theme" above the tabs — and that element wraps
      ten buttons, so the assertion failed on a region that is not this card.

      THAT HEADLINE IS NOW THE SCHOOL'S NAME (B167 §1), so the word "Campus"
      no longer appears there at all. The chip is kept as the finder anyway:
      it names the thing being asserted about, and it does not go stale the
      next time a headline is re-worded.
    */
    const card = Array.from(host.querySelectorAll("div")).find(
      (d) =>
        (d.textContent ?? "").includes("IN USE") &&
        (d.getAttribute("style") ?? "").includes("var(--accent-soft)")
    )

    expect(card, "the template card").toBeTruthy()
    expect(card?.querySelectorAll("button").length ?? 0).toBe(0)
  })

  it("restates the chosen palette in the thumbnail", async () => {
    await openTheme({ theme: "savanna" })

    const dark = themeById("savanna").dark
    const thumb = Array.from(host.querySelectorAll("div")).find((d) =>
      (d.getAttribute("style") ?? "").includes("width: 44px")
    )

    expect(thumb?.getAttribute("style")).toContain(dark)
    expect(thumb?.getAttribute("style")).toContain("height: 34px")

    // The 4px bar across 60% of the bottom, in the theme's accent.
    const bar = thumb?.querySelector("div")

    expect(bar?.getAttribute("style")).toContain("width: 60%")
    expect(bar?.getAttribute("style")).toContain(themeById("savanna").accent)
  })

  /*
   * A TEMPLATE DESIGN HAS NOT NAMED reads as its id with NO sub-line.
   * Borrowing Campus's description would tell an operator a page contains
   * things it does not.
   */
  it("prints an unnamed template's id and no borrowed description", async () => {
    await openTheme({ template: "civic", templates: ["civic"] })

    expect(host.textContent).toContain("civic")
    expect(host.textContent).not.toContain("Hero with news")
  })
})

describe("the palette cards, which read as four equal colours", () => {
  const openTheme = async (over: Record<string, unknown> = {}) => {
    await mount(over)

    await act(async () => {
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent === "Theme")
        ?.click()
    })
  }

  const card = (name: string) =>
    Array.from(host.querySelectorAll("button")).find((b) =>
      (b.textContent ?? "").includes(name)
    )

  /*
   * ONE CONTINUOUS STRIP OF THREE — `:90`. Four separate 20×20 squares, one
   * per registry colour, each with its own `rgba(0,0,0,0.12)` border, is what
   * shipped. The drawing shows the PROPORTIONS a page uses.
   */
  it("draws one strip of three weighted bands, not four chips", async () => {
    await openTheme({ themes: ["harmattan"] })

    const strip = card("Harmattan")?.querySelector("div")
    const bands = Array.from(strip?.querySelectorAll("span") ?? [])

    expect(strip?.getAttribute("style")).toContain("height: 34px")
    expect(strip?.getAttribute("style")).toContain("overflow: hidden")
    expect(bands).toHaveLength(3)

    const theme = themeById("harmattan")
    const styles = bands.map((b) => b.getAttribute("style") ?? "")

    expect(styles[0]).toContain(theme.dark)
    expect(styles[1]).toContain(theme.soft)
    expect(styles[2]).toContain(theme.accent)

    // `deep` is the hover shade. Including it is what made four bands.
    expect(styles.join(" ")).not.toContain(theme.deep)
    // And no chip has a border of its own any more.
    expect(styles.join(" ")).not.toContain("rgba(0, 0, 0, 0.12)")
  })

  /*
   * THE TICK, ABSENT ENTIRELY BEFORE THIS. Which palette was in use was
   * readable only from the card's border width — which is also what
   * `readOnly` greys and what the focus ring draws over, so on a keyboard
   * the pane did not say which theme the site had.
   */
  it("ticks the palette in use, and ticks only that one", async () => {
    await openTheme({ theme: "harmattan", themes: ["harmattan", "savanna"] })

    expect(card("Harmattan")?.textContent).toContain("✓")
    expect(card("Savanna")?.textContent).not.toContain("✓")
  })

  /*
   * THE EDGE DOES NOT CHANGE WIDTH. The `2px`/`1px` pair made the chosen
   * card 1px bigger in every direction, so choosing a palette nudged the
   * grid around it.
   */
  it("keeps every card's edge the same width", async () => {
    await openTheme({ theme: "harmattan", themes: ["harmattan", "savanna"] })

    for (const name of ["Harmattan", "Savanna"]) {
      /*
        READ OFF THE SHORTHAND, because the longhands are useless here.
        happy-dom splits a `border` whose colour is a custom property, and it
        writes that property into ALL THREE longhands — `border-width:
        var(--accent); border-style: var(--accent); border-color:
        var(--accent)` — while leaving the literal width in the shorthand as
        written. So `border-width` says nothing about the width, and
        asserting on it fails on a card that is in fact 1.5px.
      */
      expect(card(name)?.getAttribute("style")).toContain("border: 1.5px solid")
    }

    expect(card("Harmattan")?.getAttribute("style")).toContain(
      "border-color: var(--accent)"
    )
    expect(card("Savanna")?.getAttribute("style")).toContain(
      "border-color: var(--line-strong)"
    )
  })

  it("weights the chosen palette's own name", async () => {
    await openTheme({ theme: "harmattan", themes: ["harmattan", "savanna"] })

    expect(
      card("Harmattan")?.querySelectorAll("div")[1]?.getAttribute("style")
    ).toContain("font-weight: 600")
    expect(
      card("Savanna")?.querySelectorAll("div")[1]?.getAttribute("style")
    ).toContain("font-weight: 500")
  })
})

/* ─────────────────────── the Address block, :103-104 ───────────────────── */

describe("the site's address, which was printed as a bare host", () => {
  const openSettings = async (over: Record<string, unknown> = {}) => {
    await mount(over)

    await act(async () => {
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent === "Settings")
        ?.click()
    })
  }

  /** The block's own rendered text, whitespace collapsed. */
  const note = () => {
    const block = Array.from(host.querySelectorAll("div")).find((d) =>
      (d.textContent ?? "").startsWith("Always available at")
    )

    return (block?.textContent ?? "").replace(/\s+/g, " ").trim()
  }

  /*
   * READ BACK AGAINST `addressNote()`, which is the point of that function
   * existing. The component renders the sentence in PARTS, because the host
   * and the path are drawn in Geist Mono inside it — so the two could drift
   * silently. This case is what keeps them one thing: a word changed in
   * either place fails here.
   */
  it("says the drawn sentence, assembled from its parts", async () => {
    await openSettings()

    expect(note()).toBe(addressNote("kasu.qhub.qverselearning.org"))
  })

  /*
   * THREE THINGS THE BARE HOST DID NOT SAY, named one at a time so a partial
   * edit cannot pass: that the address is ALWAYS there (so a custom domain is
   * an addition, not a replacement, and nothing breaks while DNS is
   * pending); that *Apply now* lands on `/register` under the same host; and
   * that *Student login* goes to the LMS rather than anywhere on this site.
   */
  it("carries all three facts, not just the host", async () => {
    await openSettings()

    expect(note()).toContain("Always available at")
    expect(note()).toContain("Apply now opens /register on the same address")
    expect(note()).toContain("Student login opens the LMS")
  })

  it("sets the host and the path in the drawn mono stack", async () => {
    await openSettings()

    const block = Array.from(host.querySelectorAll("div")).find((d) =>
      (d.textContent ?? "").startsWith("Always available at")
    )
    const mono = Array.from(block?.querySelectorAll("span") ?? [])

    expect(mono).toHaveLength(2)
    expect(mono[0].textContent).toBe("kasu.qhub.qverselearning.org")
    expect(mono[1].textContent).toBe("/register")

    for (const span of mono) {
      // The stack production spells, with the Next font variable in front of
      // the canvas's own `'Geist Mono', monospace`.
      expect(span.getAttribute("style")).toContain("var(--font-mono)")
    }
  })

  /*
   * B144 §G2's string survives for a site with no instant host — the sentence
   * cannot be said when there is no address to say it about. Drawn WITHOUT a
   * full stop, and reproduced as ruled rather than tidied.
   */
  it("falls back to §G2's own words when there is no address yet", async () => {
    await openSettings({
      domain: { instant: { host: null, enabled: false }, custom: null },
    })

    expect(host.textContent).toContain("No instant address yet")
    expect(host.textContent).not.toContain("Always available at")
  })

  /*
   * :105 IS NOT BUILT, and that is a decision with a record:
   * `DEFERRED_BACKLOG.md:2354` holds the ADD-a-domain endpoint as OWED. A
   * field here would offer a write the API answers with a 404.
   */
  it("offers no way to type a domain, because nothing would take it", async () => {
    await openSettings()

    const inputs = Array.from(host.querySelectorAll("input"))

    // Three contact details and four social links. Nothing else.
    expect(inputs).toHaveLength(7)
    expect(host.textContent).not.toContain("Check connection")
  })

  /*
   * A SERVED custom domain still reads, in the drawn words — the pane shows
   * what the server knows even though it cannot change it.
   */
  it("names a served domain's status in the drawn words", async () => {
    await openSettings({
      domain: {
        instant: { host: "kasu.qhub.qverselearning.org", enabled: true },
        custom: {
          host: "www.kasu.edu.ng",
          status: "WAITING_FOR_DNS",
          cname: "sites.qverselearning.org",
        },
      },
    })

    expect(host.textContent).toContain("www.kasu.edu.ng")
    // The spaced label, not `TenantSiteService`'s own underscored constant.
    expect(host.textContent).toContain("WAITING FOR DNS")
    expect(host.textContent).not.toContain("WAITING_FOR_DNS")
  })
})

/* ────── a file while it uploads — B137 §2(c), widened by B167 §2 ─────── */

describe("the publish gate while an upload is in flight", () => {
  /*
   * THE DEFECT THIS CLOSES IS REAL. `uploadPhoto` stores bytes and answers a
   * path; it is the SECTION SAVE that puts the path into the draft.
   * Publishing between those two mints a version with the photo missing, and
   * nothing afterwards says so — the operator sees the photo in the console,
   * because the draft has it by then, and the public page does not.
   *
   * THE LOGO HAD THE SAME HOLE until B167 §2. §2(c) was written about section
   * photos, so the gate was built for them and the logo upload went ungated —
   * same route shape, same race, a version minted without the crest. The
   * ruling widened the gate to both and re-worded the note with it, which is
   * why every sentence in this block changed.
   */
  it("refuses Publish and says why, visibly", async () => {
    mocks.uploads.mockReturnValue(1)
    await mount({ hasUnpublishedChanges: true })

    expect(host.textContent).toContain("Wait for uploads to finish.")

    /*
      AND IT NO LONGER NAMES ONE OF THEM. The old sentence said "photos"
      while the gate counted the logo too, which is the drift B167 §2 closed;
      asserting the new words without asserting the old ones gone would pass
      on a header that showed both.
    */
    expect(host.textContent).not.toContain("photos to finish")

    const publish = buttonsNamed("Publish")[0] as HTMLButtonElement

    expect(publish.disabled).toBe(true)
  })

  /*
   * A LINE, NOT A `title`. The same reason the list's cap refusal is a toast
   * rather than a tooltip: a keyboard user never reads a `title`, and a
   * pointer user has to hover a dead control to find out why it is dead.
   */
  it("puts the reason in the page, not in a tooltip", async () => {
    mocks.uploads.mockReturnValue(1)
    await mount({ hasUnpublishedChanges: true })

    const said = Array.from(host.querySelectorAll("span")).find(
      (el) => el.textContent === "Wait for uploads to finish."
    )

    expect(said).toBeTruthy()
    expect(said?.getAttribute("title")).toBeNull()
  })

  it("says nothing and offers the press when nothing is uploading", async () => {
    await mount({ hasUnpublishedChanges: true })

    expect(host.textContent).not.toContain("Wait for uploads")
    expect((buttonsNamed("Publish")[0] as HTMLButtonElement).disabled).toBe(
      false
    )
  })

  /*
   * COUNTED, not a boolean — §2(c)'s "each upload is independent". Two fields
   * can be in flight at once, and the gate has to hold until BOTH land.
   */
  it("holds while more than one is in flight", async () => {
    mocks.uploads.mockReturnValue(2)
    await mount({ hasUnpublishedChanges: true })

    expect((buttonsNamed("Publish")[0] as HTMLButtonElement).disabled).toBe(
      true
    )

    /*
      AND THE NOTE IS STILL THERE. This case asserted only the button at
      first, and a mutation changing the NOTE's condition from `uploads > 0`
      to `uploads === 1` survived it: the press stayed refused and the reason
      disappeared, which is the worse half of the two.
    */
    expect(host.textContent).toContain("Wait for uploads to finish.")
  })
})

describe("the photo slot's own three states, §2(c)", () => {
  /*
   * ONLY THE BUTTON'S WORD SHIPPED. The slot held its hatch throughout, so a
   * 300 KB photo on a slow line looked like a press that had done nothing;
   * and a refused upload said so in a toast that was gone a moment later,
   * leaving an empty slot and no reason.
   *
   * The pending state is driven through the real control: `pickPhoto` builds
   * its `<input type="file">` with `createElement`, so the case replaces
   * `createElement` to capture it, hands it a file, and resolves the upload
   * itself.
   */
  const openHero = async (data: Record<string, unknown> = {}) => {
    await mount({
      sections: [
        section("topbar", 1, { pinned: true }),
        section("header", 2, { alwaysOn: true }),
        section("hero", 3, { data }),
        section("footer", 4, { alwaysOn: true }),
      ],
    })

    await act(async () => {
      const row = Array.from(host?.querySelectorAll("div") ?? []).find(
        (d) =>
          d.textContent?.includes("Hero & news") &&
          d.getAttribute("role") === "button"
      )

      ;(row as HTMLElement | undefined)?.click()
    })
  }

  /** Press the upload control, and hand the captured input a file. */
  const choose = async (label = "Upload") => {
    const real = document.createElement.bind(document)
    let picked: HTMLInputElement | null = null

    document.createElement = ((tag: string) => {
      const made = real(tag)

      if (tag === "input") picked = made as HTMLInputElement

      return made
    }) as typeof document.createElement

    await act(async () => {
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent === label)
        ?.click()
    })

    document.createElement = real

    expect(
      picked,
      `no file input was built; the buttons on screen were ${JSON.stringify(
        Array.from(host.querySelectorAll("button")).map((b) => b.textContent)
      )}`
    ).toBeTruthy()

    /*
      happy-dom's `files` is read-only, so the file list is defined onto the
      captured input directly — the component reads `input.files?.[0]` and
      nothing else about it.
    */
    Object.defineProperty(picked, "files", {
      value: [new File(["x"], "crest.png", { type: "image/png" })],
    })

    await act(async () => {
      picked?.onchange?.(new Event("change"))
    })

    return picked
  }

  const slotOf = () =>
    Array.from(host.querySelectorAll("div")).find((d) =>
      (d.getAttribute("style") ?? "").includes("width: 84px")
    )

  it("stands the chosen file in the slot, dimmed, with the word on top", async () => {
    // A promise this case resolves, so the pending state can be read while
    // it is genuinely pending rather than guessed at between frames.
    let settle: (answer: { path: string; url: string }) => void = () => {}

    mocks.uploadPhoto.mockReturnValue(
      new Promise((resolve) => {
        settle = resolve
      })
    )

    await openHero({ news: [{ t: "One", d: "12 Oct" }] })
    await choose()

    const slot = slotOf()
    const picture = slot?.querySelector("div")

    expect(picture?.getAttribute("style")).toContain("opacity: 0.5")
    // `createObjectURL` answers a `blob:` address in happy-dom, which is the
    // local preview standing in for the photo that has not arrived.
    expect(picture?.getAttribute("style")).toContain("blob:")
    expect(slot?.textContent).toBe("Uploading…")

    // And the button says so, and cannot be pressed again.
    const button = Array.from(host.querySelectorAll("button")).find((b) =>
      (b.textContent ?? "").startsWith("Uploading")
    ) as HTMLButtonElement | undefined

    expect(button?.disabled).toBe(true)

    await act(async () => {
      settle({ path: "site/9/a.jpg", url: "https://api.test/a.jpg" })
    })
  })

  it("swaps to the drawn Replace state once it lands", async () => {
    mocks.uploadPhoto.mockResolvedValue({
      path: "site/9/a.jpg",
      url: "https://api.test/a.jpg",
    })

    await openHero({ news: [{ t: "One", d: "12 Oct" }] })
    await choose()

    expect(host.textContent).not.toContain("Uploading")
    expect(
      Array.from(host.querySelectorAll("button")).map((b) => b.textContent)
    ).toContain("Replace")

    // And the URL went into the draft, which is what the section save sends.
    expect(mocks.saveSection.mock.calls.at(-1)?.[0].data.img).toBe(
      "https://api.test/a.jpg"
    )
  })

  /*
   * THE SENTENCE IS IN THE FIELD, not in a toast — §2(c): "the slot clears
   * and shows the server's refusal sentence". `useUploadPhoto` no longer
   * raises one, because a toast as well would say it twice and the toast is
   * the half that disappears while the empty slot stays.
   */
  it("shows the server's own refusal in the slot's own field", async () => {
    /*
      THE SHAPE `apiClient` THROWS, which is `{ status, data }` — not axios's
      `{ response: { data } }`. A fixture in the axios shape reached the
      fallback sentence instead of the server's, and the case read as if the
      wiring were wrong when it was the fixture: `apiWords` looks at
      `error.data.message`, and the only `response.data` it tolerates is the
      deeper `response.data.error.message`.
    */
    mocks.uploadPhoto.mockRejectedValue({
      status: 422,
      data: { message: "That photo is 412 KB. Upload one under 300 KB." },
    })

    await openHero({ news: [{ t: "One", d: "12 Oct" }] })
    await choose()

    const said = host.querySelector('[role="alert"]')

    expect(said?.textContent).toBe(
      "That photo is 412 KB. Upload one under 300 KB."
    )
    expect(mocks.toasts).toEqual([])
    expect(host.textContent).not.toContain("Uploading")
  })

  it("falls back to §2(c)'s own sentence when the server words none", async () => {
    mocks.uploadPhoto.mockRejectedValue(new Error("boom"))

    await openHero({ news: [{ t: "One", d: "12 Oct" }] })
    await choose()

    expect(host.querySelector('[role="alert"]')?.textContent).toBe(
      "That photo didn't upload. Try again."
    )
  })

  /*
   * SELECTING A SECTION SHOWS THAT SECTION'S OWN VALUES.
   *
   * The most basic thing the inspector does, and nothing asserted it.
   *
   * It does NOT discriminate the `key` from the render-phase re-seed block it
   * replaced, and that is the finding rather than a gap: the shell renders
   * the inspector OR the section list, never both, and `onSelect` lives only
   * on the list — so every section-to-section move unmounts this component
   * and the draft is re-seeded by the `useState` initializer either way. A
   * mutation removing the key survives this case, correctly.
   *
   * It is still worth having. It pins the behaviour the key now guarantees
   * structurally, so the day a selection can happen without an unmount — the
   * canvas posts `qvSiteSel` from the preview for exactly that — this is the
   * case that fails if the key has been dropped by then.
   */
  it("redraws from the section just selected, not the one before it", async () => {
    await mount({
      sections: [
        section("topbar", 1, { pinned: true }),
        section("header", 2, { alwaysOn: true }),
        section("hero", 3, {
          data: { title: "Hero headline", news: [{ t: "One", d: "12 Oct" }] },
        }),
        section("about", 4, { data: { title: "About us" } }),
        section("footer", 5, { alwaysOn: true }),
      ],
    })

    const select = async (label: string) => {
      await act(async () => {
        const row = Array.from(host?.querySelectorAll("div") ?? []).find(
          (d) =>
            d.textContent?.includes(label) &&
            d.getAttribute("role") === "button"
        )

        ;(row as HTMLElement | undefined)?.click()
      })
    }

    const valueOf = (label: string) =>
      (
        Array.from(host.querySelectorAll("label"))
          .find((l) => l.querySelector("div")?.textContent === label)
          ?.querySelector("input, textarea") as
          | HTMLInputElement
          | HTMLTextAreaElement
          | undefined
      )?.value

    await select("Hero & news")

    // The hero's headline is a textarea; About's title is a text input.
    expect(valueOf("Headline")).toBe("Hero headline")

    await act(async () => {
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent === "\u2039 All sections")
        ?.click()
    })
    await select("About")

    /*
      READ OFF THE FIELD, and only off the field. A page-wide
      `not.toContain("Hero headline")` fails honestly: the PREVIEW beside the
      inspector renders the whole site from the server's sections, so the
      hero's headline is on screen whichever section is selected, and it
      should be.

      This one assertion is the discriminating one anyway. Both halves of the
      re-seed — the key, and the block it replaced — leave the draft holding
      `title: "Hero headline"`, and About draws its own `Title` field from
      that same key.
    */
    expect(valueOf("Title")).toBe("About us")
  })

  /*
   * AN UPLOAD IN FLIGHT LANDS ON THE SECTION IT WAS CHOSEN FOR, whatever the
   * operator has selected by the time it arrives.
   *
   * `pickPhoto` awaits a file and then an upload, and its success callback
   * saves through `commit`, which sends `{ type: section.type, data }` — both
   * read off the render that pressed Upload. So the write names the hero
   * however the operator navigates while it is in flight, and this case is
   * what says so.
   *
   * AND THE WRITE IS NOT DROPPED, which is the better of the two outcomes: a
   * photo the operator chose is stored and attached rather than silently
   * abandoned because they clicked away while it was uploading.
   */
  it("writes an in-flight photo to the section it was chosen for", async () => {
    let settle: (answer: { path: string; url: string }) => void = () => {}

    mocks.uploadPhoto.mockReturnValue(
      new Promise((resolve) => {
        settle = resolve
      })
    )

    await mount({
      sections: [
        section("topbar", 1, { pinned: true }),
        section("header", 2, { alwaysOn: true }),
        section("hero", 3, { data: { news: [{ t: "One", d: "12 Oct" }] } }),
        section("about", 4),
        section("footer", 5, { alwaysOn: true }),
      ],
    })

    const select = async (label: string) => {
      await act(async () => {
        const row = Array.from(host?.querySelectorAll("div") ?? []).find(
          (d) =>
            d.textContent?.includes(label) &&
            d.getAttribute("role") === "button"
        )

        ;(row as HTMLElement | undefined)?.click()
      })
    }

    await select("Hero & news")
    await choose()

    // Away from the hero, while its photo is still in flight.
    await act(async () => {
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent === "\u2039 All sections")
        ?.click()
    })
    await select("About")

    mocks.saveSection.mockClear()

    await act(async () => {
      settle({ path: "site/9/a.jpg", url: "https://api.test/a.jpg" })
    })

    /*
      THE HERO, NOT ABOUT. This is the assertion the old re-seeding failed:
      it sent `{ type: "about", data: <the hero's draft> }`, which overwrote
      one section with another's content.
    */
    expect(mocks.saveSection).toHaveBeenCalledTimes(1)

    const sent = mocks.saveSection.mock.calls[0][0]

    expect(sent.type).toBe("hero")
    expect(sent.data.img).toBe("https://api.test/a.jpg")

    // And the pane the operator is actually looking at says nothing about it.
    expect(host.textContent).not.toContain("Uploading")
  })

  /*
   * THE SLOT CLEARS OF THE PREVIEW, NOT OF THE FIELD. A photo the field
   * already held is still its value — the upload that failed was a
   * replacement, and losing the old one as well would be a second loss the
   * ruling does not ask for.
   *
   * THIS CASE WAS VACUOUS AT FIRST. It pressed Replace without handing the
   * input a file, so `onchange` never fired, no upload was attempted, and
   * both assertions passed on a field nothing had happened to — a mutation
   * that cleared the value on failure survived it. It goes through `choose`
   * now, which is what actually drives the upload.
   */
  it("keeps the photo it already had when a replacement is refused", async () => {
    mocks.uploadPhoto.mockRejectedValue(new Error("boom"))

    await openHero({
      img: "https://api.test/old.jpg",
      news: [{ t: "One", d: "12 Oct" }],
    })

    await choose("Replace")

    // The upload was attempted and refused, in this field.
    expect(mocks.uploadPhoto).toHaveBeenCalledTimes(1)
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(
      "That photo didn't upload. Try again."
    )

    // And the photo it had is still what the slot paints.
    expect(slotOf()?.querySelector("div")?.getAttribute("style")).toContain(
      "old.jpg"
    )
  })
})

/* ────────────────────── the Versions list's own row, :112 ──────────────── */

describe("a published version's row", () => {
  const openVersions = async (over: Record<string, unknown> = {}) => {
    await mount({
      liveVersion: 2,
      status: "LIVE",
      versions: [
        {
          version: 2,
          publishedAt: "2026-11-04T09:00:00Z",
          publishedByName: "Ada",
          live: true,
        },
        {
          version: 1,
          publishedAt: "2026-11-01T09:00:00Z",
          publishedByName: "Ada",
          live: false,
        },
      ],
      ...over,
    })

    await act(async () => {
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent === "Versions")
        ?.click()
    })
  }

  /** A row, found by the version number it leads with. */
  const row = (version: number) =>
    Array.from(host.querySelectorAll("div")).find(
      (d) =>
        (d.getAttribute("style") ?? "").includes("border-bottom") &&
        (d.textContent ?? "").startsWith(`v${version}`)
    )

  /*
   * A RULED LIST, NOT A STACK OF CARDS. Every row carried the `PANEL` card
   * with its own padding and radius, so a school with six published versions
   * read as six objects to act on rather than as a history to scan.
   */
  it("is a row under a hairline, with no card of its own", async () => {
    await openVersions()

    const style = row(2)?.getAttribute("style") ?? ""

    /*
      READ AS LONGHANDS. happy-dom splits a border whose colour is a custom
      property and drops the shorthand, so the component spells these out —
      otherwise the drawn 1px is not readable from the attribute at all.
    */
    expect(style).toContain("border-bottom-width: 1px")
    expect(style).toContain("border-bottom-style: solid")
    expect(style).toContain("border-bottom-color: var(--line)")
    expect(style).toContain("padding: 10px 4px")
    // The card's own marks, gone.
    expect(style).not.toContain("border-radius")
    expect(style).not.toContain("padding: 9px 11px")
  })

  /*
   * THE LIVE PILL HAD NO PILL. :112 draws it as the header pill's smaller
   * sibling — 9px of tracked mono on `var(--accent-soft)` at `padding:2px
   * 7px` and radius 999 — and what shipped was a bare 10.5px/700 word in the
   * accent with no ground at all. On a row whose version number is also bold,
   * a bolder word beside it reads as part of the number.
   */
  it("marks the live version with the drawn pill", async () => {
    await openVersions()

    const pill = Array.from(row(2)?.querySelectorAll("span") ?? []).find(
      (el) => el.textContent === "LIVE"
    )
    const style = pill?.getAttribute("style") ?? ""

    expect(pill, "the LIVE pill").toBeTruthy()
    expect(style).toContain("var(--font-mono)")
    expect(style).toContain("font-size: 9px")
    expect(style).toContain("letter-spacing: 0.07em")
    expect(style).toContain("padding: 2px 7px")
    expect(style).toContain("border-radius: 999px")
    expect(style).toContain("background: var(--accent-soft)")
    // Not the bare bold word it replaced.
    expect(style).not.toContain("font-weight")
    expect(style).not.toContain("margin-left")
  })

  it("marks only the live one", async () => {
    await openVersions()

    expect(row(2)?.textContent).toContain("LIVE")
    expect(row(1)?.textContent).not.toContain("LIVE")
  })

  /* :112 — `--txt3`, two pixels under the number, not `--txt4` at one. */
  it("sets the published line in the drawn tone", async () => {
    await openVersions()

    /*
      FOUND BY ITS SIZE, not by the name in it. An `includes("Ada")` search
      matched the row's own `flex:1` WRAPPER first — the name is inside it
      too — and the assertion then read a container that carries no colour.
    */
    const sub = Array.from(row(2)?.querySelectorAll("div") ?? []).find((d) =>
      (d.getAttribute("style") ?? "").includes("font-size: 11.5px")
    )
    const style = sub?.getAttribute("style") ?? ""

    expect(style).toContain("color: var(--txt3)")
    expect(style).toContain("margin-top: 2px")
    expect(style).not.toContain("var(--txt4)")
  })

  /*
   * A LINK, NOT A BUTTON. `Btn kind="quiet"` put a bordered control on every
   * row of a list whose rows are separated by a hairline — six of them read
   * as a column of buttons, which is the weight Publish has.
   */
  it("offers Copy to draft as plain accent text", async () => {
    await openVersions()

    const press = Array.from(row(2)?.querySelectorAll("button") ?? []).find(
      (b) => b.textContent === "Copy to draft"
    )
    const style = press?.getAttribute("style") ?? ""

    expect(press, "the Copy to draft control").toBeTruthy()
    expect(style).toContain("color: var(--accent)")
    expect(style).toContain("font-size: 12px")
    expect(style).toContain("background: transparent")
    expect(style).toContain("padding: 0")
    expect(style).not.toContain("border: 1px")
  })

  /*
   * STILL A REAL BUTTON, which is where this parts from the canvas's own
   * `<span onClick>`: the drawn element is not in the tab order and takes no
   * focus ring. Same departure, same reason, as the list row's glyph
   * controls in the inspector.
   */
  it("is reachable from a keyboard, which the drawn span would not be", async () => {
    await openVersions()

    const press = Array.from(row(2)?.querySelectorAll("button") ?? []).find(
      (b) => b.textContent === "Copy to draft"
    )

    expect(press?.tagName).toBe("BUTTON")
    expect(press?.getAttribute("type")).toBe("button")
  })
})

describe("the note under the preview frame, :121 (B167 §3)", () => {
  const noteEl = () =>
    Array.from(host.querySelectorAll("div")).find((d) =>
      (d.textContent ?? "").startsWith("Desktop preview at")
    )

  /*
   * DRAWN AT LAST. `pvNote` was composed in the canvas's view-model and
   * rendered nowhere — `grep pvNote` over the whole file returned only its
   * two definitions, and there was a blank line under the frame where a note
   * would sit. B167 §3 placed it there with the geometry below.
   */
  it("sits under the frame in the drawn treatment", async () => {
    await mount()

    const note = noteEl()

    expect(note, "the preview note").toBeTruthy()

    const style = note?.getAttribute("style") ?? ""

    expect(style).toContain("font-size: 12px")
    expect(style).toContain("color: var(--txt3)")
    expect(style).toContain("margin-top: 8px")
    expect(style).toContain("padding: 0px 2px")
    expect(style).toContain("line-height: 1.5")
  })

  /*
   * AND IT SAYS THE DESKTOP SENTENCE, with the percentage the frame is
   * actually at. A note that named the other device, or a percentage that did
   * not match the scale beside it, would be worse than no note: the one fact
   * it carries is that what is on screen is the DRAFT.
   *
   * ===================================================================
   * THE PERCENTAGE IS READ OFF THE FRAME, NOT COPIED INTO THE TEST
   * ===================================================================
   * This case used to assert the literal "Desktop preview at 42%", and 42%
   * was the fixed `PREVIEW_SCALE.Desktop` the console shipped instead of the
   * canvas's measured one. So the guard meant to catch a note disagreeing
   * with its frame was instead HOLDING THE DEFECT IN PLACE: the console drew
   * every site at 42% in a column wide enough for 90%, this case agreed, and
   * nothing read as broken.
   *
   * What it pins now is the RELATION — the number in the sentence is the
   * scale the page is really painted at, whatever that scale is. The rule
   * that produces the scale is pinned separately, over varying widths, in
   * `drawn.test.ts`; a literal here could only ever re-freeze it.
   */
  it("names the desktop preview at the scale the frame is really at", async () => {
    await mount()

    const note = noteEl()?.textContent ?? ""
    const said = /Desktop preview at (\d+)%/.exec(note)

    expect(said, `no percentage in the note: ${note}`).toBeTruthy()

    /* The transform on the page inside the frame is the scale on screen. */
    const painted = Array.from(host.querySelectorAll("div"))
      .map((d) =>
        /transform: scale\(([0-9.]+)\)/.exec(d.getAttribute("style") ?? "")
      )
      .find((m) => m !== null)

    expect(painted, "the previewed page's own transform").toBeTruthy()

    expect(Number(said?.[1])).toBe(Math.round(Number(painted?.[1]) * 100))

    /* And the rest of the sentence, which is fixed copy. */
    expect(note).toBe(
      `Desktop preview at ${said?.[1]}% · this is the draft. ` +
        "The live site changes only when you publish."
    )
  })

  /*
   * AND IT FOLLOWS THE TOGGLE. Both sentences are drawn, one per device, so a
   * note wired to the frame but not to the device would be a fixed sentence
   * under a changing preview — which reads as the pane telling the operator
   * the wrong width.
   *
   * THE DESKTOP SENTENCE IS ASSERTED GONE, not just the phone one present:
   * rendering both is the failure a second element would cause, and asking
   * only for the phone words would pass through it.
   */
  it("switches to the phone sentence with the device", async () => {
    await mount()

    await act(async () => {
      const phone = Array.from(host.querySelectorAll("button")).find(
        (b) => b.textContent === "Phone"
      )

      ;(phone as HTMLButtonElement | undefined)?.click()
    })

    expect(host.textContent).toContain(
      "Phone preview · 390 px wide. Edits show here as you type."
    )
    expect(host.textContent).not.toContain("Desktop preview at")
  })
})

describe("the preview is measured after the site loads", () => {
  /*
   * ===================================================================
   * THE CASE THAT CATCHES A MEASURE THAT NEVER RUNS
   * ===================================================================
   * The scale is derived from the preview box's own width, and the box is
   * only in the tree AFTER the site query resolves — this component returns
   * a loading state before that. So a measurement wired as `useRef` plus
   * `useEffect(..., [])` observes nothing: the one run happens at mount,
   * when the ref is still null, and an empty dependency list means it never
   * runs again. Every school then draws at the 900 fallback forever.
   *
   * That exact bug shipped in the first cut of this fix and was caught by
   * hand on the box, where the wrapper measured 1580px and the page was
   * still painted at 900/1280.
   *
   * jsdom HAS NO LAYOUT AND NO `ResizeObserver`, so `clientWidth` is always
   * 0 and no width assertion can tell the two implementations apart. What
   * IS decidable here is whether the node is ever handed to an observer at
   * all — so the environment is given a `ResizeObserver` and asked.
   */
  const observed: Element[] = []
  let restore: typeof globalThis.ResizeObserver | undefined

  beforeEach(() => {
    observed.length = 0
    restore = globalThis.ResizeObserver

    globalThis.ResizeObserver = class {
      constructor(_cb: ResizeObserverCallback) {}
      observe(target: Element) {
        observed.push(target)
      }
      unobserve() {}
      disconnect() {}
    } as unknown as typeof globalThis.ResizeObserver
  })

  afterEach(() => {
    if (restore === undefined) {
      delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver
    } else {
      globalThis.ResizeObserver = restore
    }
  })

  it("hands the preview box to a ResizeObserver once it exists", async () => {
    await mount()

    const page = Array.from(host.querySelectorAll("div")).find((d) =>
      /transform: scale\(/.test(d.getAttribute("style") ?? "")
    )

    expect(page, "the previewed page").toBeTruthy()

    /*
     * STRICTLY AN ANCESTOR, and the strictness is the whole assertion.
     *
     * `SitePreview` runs a ResizeObserver OF ITS OWN on the page element, to
     * collapse the wrapper to the painted height. So `observed` is never
     * empty and `node.contains(page)` is never false — `Node.contains()`
     * answers true for the node itself. Both of those passed happily against
     * a build where the measuring ref was wired to nothing at all.
     *
     * What distinguishes the two is an observer on a node that CONTAINS the
     * page without being it: that one can only be the box whose width the
     * scale is derived from.
     */
    const box = observed.find(
      (node) => node !== page && node.contains(page as Node)
    )

    expect(
      box,
      `no observer on a node containing the page — ${observed.length} observed, ` +
        "so the measure never reached the preview box"
    ).toBeTruthy()
  })
})
describe("the template's sample text — B173", () => {
  /*
   * ===================================================================
   * WHAT B173 IS AND WHY THE FLAG EXISTS
   * ===================================================================
   * A new school's site is seeded with the Campus template's example copy,
   * and that copy makes CLAIMS: a national ranking, "18,400" students, nine
   * faculties, a Coventry partnership, named graduates. Seeded unguarded, a
   * school that published before editing would put those on its own public
   * site as fact.
   *
   * So the eight sections carrying example prose carry `data.sample: true`,
   * the builder says so in two places, any write clears it, and publish is
   * refused while a SHOWN section still has it.
   */
  const openSection = async (
    label: string,
    over: Record<string, unknown> = {}
  ) => {
    await mount(over)

    await act(async () => {
      const row = Array.from(host?.querySelectorAll("div") ?? []).find(
        (d) =>
          d.textContent?.includes(label) && d.getAttribute("role") === "button"
      )

      ;(row as HTMLElement | undefined)?.click()
    })
  }

  const sampleHero = (over: Record<string, unknown> = {}) => ({
    sections: [
      section("topbar", 1, { pinned: true }),
      section("header", 2, { alwaysOn: true }),
      section("hero", 3, { data: { sample: true, title: "KASU is great" } }),
      section("about", 4, { data: { title: "The school's own words" } }),
      section("footer", 5, { alwaysOn: true }),
    ],
    ...over,
  })

  describe("the SAMPLE tag in the section list", () => {
    /*
     * THE PAIR IS THE ASSERTION. A tag drawn on every row would pass a test
     * that only asked whether the flagged one has it — and a tag drawn on no
     * row would pass one that only asked whether the unflagged one does not.
     * Both sections are in the same fixture, so one render answers both.
     */
    it("tags the sample section and leaves the school's own alone", async () => {
      await mount(sampleHero())

      const rowFor = (label: string) =>
        Array.from(host.querySelectorAll("div")).find(
          (d) =>
            d.textContent?.includes(label) &&
            d.getAttribute("role") === "button"
        )

      expect(rowFor("Hero & news")?.textContent).toContain("SAMPLE")
      expect(rowFor("About")?.textContent).not.toContain("SAMPLE")
    })

    it("explains itself in the title, because the word alone does not", async () => {
      await mount(sampleHero())

      const tag = Array.from(host.querySelectorAll("span")).find(
        (el) => el.textContent === "SAMPLE"
      )

      expect(tag, "the SAMPLE tag").toBeTruthy()

      /*
       * AN EM DASH, U+2014, and it is pinned by codepoint rather than typed
       * into this file. A hyphen here would read as the canvas's string and
       * would not be it; building the needle from the codepoint makes the
       * case fail on exactly that substitution.
       */
      expect(tag?.getAttribute("title")).toBe(
        `Example copy ${String.fromCharCode(0x2014)} not this school's text`
      )
    })

    it("draws the canvas's own treatment", async () => {
      await mount(sampleHero())

      const style =
        Array.from(host.querySelectorAll("span"))
          .find((el) => el.textContent === "SAMPLE")
          ?.getAttribute("style") ?? ""

      expect(style).toContain("font-size: 9.5px")
      expect(style).toContain("font-weight: 600")
      expect(style).toContain("letter-spacing: 0.05em")
      expect(style).toContain("color: var(--warn)")
      expect(style).toContain("background: var(--warn-bg)")
      expect(style).toContain("padding: 2px 6px")
      expect(style).toContain("border-radius: 6px")
    })
  })

  describe("the inspector's notice", () => {
    it("names the school, so the words are not mistaken for its own", async () => {
      await openSection("Hero & news", sampleHero())

      /*
       * `shortName` COMES FROM THE SERVER and the fixture's is "SCF". A
       * notice that said "the school" would pass a `toContain` on the rest of
       * the sentence while losing the one thing it is for.
       */
      expect(text()).toContain(
        "This is sample text, not SCF's. Replace it with the school's own: " +
          "headlines, figures, names and dates. The site can't be published " +
          "while a shown section still has sample text."
      )
    })

    it("says nothing on a section the school has written", async () => {
      await openSection("About", sampleHero())

      expect(text()).not.toContain("This is sample text")
    })

    it("draws the canvas's treatment, with its line-height", async () => {
      await openSection("Hero & news", sampleHero())

      const notice = Array.from(host.querySelectorAll("div")).find((d) =>
        d.textContent?.startsWith("This is sample text")
      )

      const style = notice?.getAttribute("style") ?? ""

      expect(style).toContain("font-size: 12px")
      expect(style).toContain("background: var(--warn-bg)")
      expect(style).toContain("color: var(--warn)")
      expect(style).toContain("padding: 8px 10px")
      expect(style).toContain("border-radius: 9px")
      /*
       * THE LINE-HEIGHT IS WHAT SEPARATES IT from the hidden-section note
       * above it, which is otherwise the same treatment. The canvas gives
       * this one 1.5 because it is three lines of prose and that one is a
       * sentence.
       */
      expect(style).toContain("line-height: 1.5")
    })
  })

  describe("a write clears the flag", () => {
    const control = (label: string) => {
      const field = Array.from(host.querySelectorAll("label")).find((l) =>
        l.textContent?.includes(label)
      )

      return (field?.querySelector("input, textarea") ?? null) as
        | HTMLInputElement
        | HTMLTextAreaElement
        | null
    }

    const typeInto = async (label: string, value: string) => {
      const el = control(label)

      expect(el, `no field labelled ${JSON.stringify(label)}`).toBeTruthy()

      await act(async () => {
        /*
         * THE PROTOTYPE SETTER, not `el.value = …`: React installs its own
         * value setter on the instance, so a plain assignment never fires
         * `onChange` and the draft never moves.
         */
        const proto =
          el instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype

        Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value)
        el?.dispatchEvent(new Event("input", { bubbles: true }))
      })
    }

    const leave = async (label: string) => {
      await act(async () => {
        control(label)?.dispatchEvent(new Event("focusout", { bubbles: true }))
      })
    }

    const saved = () => mocks.saveSection.mock.calls.at(-1)?.[0]

    it("sends the section without the flag once a field is edited", async () => {
      await openSection("Hero & news", sampleHero())

      await typeInto("Headline", "Nekede opens its 2026 admissions")
      await leave("Headline")

      const payload = saved() as { type: string; data: Record<string, unknown> }

      expect(payload?.type).toBe("hero")
      expect(payload?.data.title).toBe("Nekede opens its 2026 admissions")

      /*
       * THE WHOLE POINT. `updateSection` has REPLACE semantics and the draft
       * is a spread of what the server served, so a `sample: true` that is
       * not stripped here round-trips straight back into storage and the
       * section stays flagged through every edit the operator makes.
       */
      expect(payload?.data).not.toHaveProperty("sample")
      expect("sample" in (payload?.data ?? {})).toBe(false)
    })

    it("leaves an unflagged section's payload otherwise untouched", async () => {
      /*
       * THE OTHER HALF OF THE PAIR: the clearing must not be a filter that
       * drops keys generally. A section with no flag sends exactly what it
       * held, plus the edit.
       */
      await openSection("About", sampleHero())

      await typeInto("Title", "About Nekede")
      await leave("Title")

      expect(saved()).toEqual({
        type: "about",
        data: { title: "About Nekede" },
      })
    })
  })
})

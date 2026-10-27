// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import type { Site } from "../types"

import { SitePreview } from "./SitePreview"

/**
 * THE PREVIEW — what an operator is shown of the draft.
 *
 * The thing worth pinning is not the pixels, which are the canvas's. It is
 * WHICH sections appear: a hidden section that still drew would tell an
 * operator their site contains something it will not, and an always-on
 * section that stopped drawing would hide the two blocks they cannot remove.
 */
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

const site = (over: Partial<Site> = {}): Site =>
  ({
    template: "campus",
    templates: ["campus"],
    theme: "harmattan",
    themes: ["harmattan"],
    logoPath: null,
    logoUrl: null,
    contact: {
      phone: "0803 000 1122",
      email: "info@kasu.edu.ng",
      address: "Kaduna",
    },
    socials: {},
    liveVersion: null,
    status: "DRAFT_NOT_LIVE",
    draftSavedAt: null,
    sections: [
      section("header", 1, { alwaysOn: true }),
      section("hero", 2, {
        data: {
          title: "A headline an operator typed",
          text: "",
          btn: "Read more",
          news: [],
        },
      }),
      section("about", 3, { data: { title: "About", kicker: "KASU" } }),
      section("footer", 4, { alwaysOn: true, data: { about: "Since 2005." } }),
    ],
    domain: {
      instant: { host: "kasu.qhub.qverselearning.org", enabled: true },
      custom: null,
      status: "none",
    },
    checklist: [],
    versions: [],
    ...over,
  }) as Site

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

async function mount(s: Site, selected: string | null = null) {
  await act(async () => {
    root.render(<SitePreview site={s} selected={selected} />)
  })
}

const drawnTypes = () =>
  Array.from(host.querySelectorAll("[data-sec]")).map((n) =>
    n.getAttribute("data-sec")
  )

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe("which sections the preview draws", () => {
  it("draws the visible ones in position order", async () => {
    await mount(site())

    expect(drawnTypes()).toEqual(["header", "hero", "about", "footer"])
  })

  it("leaves a hidden section out, because the site will not have it", async () => {
    const s = site()
    const hidden = s.sections.map((x) =>
      x.type === "about" ? { ...x, visible: false } : x
    )

    await mount(site({ sections: hidden }))

    expect(drawnTypes()).toEqual(["header", "hero", "footer"])
  })

  /*
   * The header and footer carry `alwaysOn`, and the server will render them
   * whatever `visible` says — so the preview must too, or it would promise an
   * operator a site without them.
   */
  it("still draws an always-on section whose visible flag is false", async () => {
    const s = site()
    const off = s.sections.map((x) =>
      x.alwaysOn ? { ...x, visible: false } : x
    )

    await mount(site({ sections: off }))

    expect(drawnTypes()).toContain("header")
    expect(drawnTypes()).toContain("footer")
  })

  it("says so when every removable section is hidden", async () => {
    const s = site()
    const bare = s.sections.map((x) =>
      x.alwaysOn ? x : { ...x, visible: false }
    )

    await mount(site({ sections: bare }))

    expect(drawnTypes()).toEqual(["header", "footer"])
  })
})

describe("the draft's own content", () => {
  it("draws what the operator typed, not the template's words", async () => {
    await mount(site())

    expect(host.textContent).toContain("A headline an operator typed")
  })

  it("draws the contact details from the site, not from the section", async () => {
    await mount(site())

    expect(host.textContent).toContain("info@kasu.edu.ng")
    expect(host.textContent).toContain("Kaduna")
  })
})

describe("selection", () => {
  it("outlines the chosen section and only that one", async () => {
    await mount(site(), "hero")

    const outlined = Array.from(host.querySelectorAll("[data-sec]")).filter(
      (n) => (n as HTMLElement).style.outline.includes("solid")
    )

    expect(outlined).toHaveLength(1)
    expect(outlined[0].getAttribute("data-sec")).toBe("hero")
  })

  it("outlines nothing when nothing is chosen", async () => {
    await mount(site(), null)

    const outlined = Array.from(host.querySelectorAll("[data-sec]")).filter(
      (n) => (n as HTMLElement).style.outline.includes("solid")
    )

    expect(outlined).toHaveLength(0)
  })
})

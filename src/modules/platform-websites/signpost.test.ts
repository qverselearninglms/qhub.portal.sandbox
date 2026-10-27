import { describe, expect, it } from "vitest"

import {
  tenantIdFromParam,
  websitesRouteFor,
  WEBSITE_PANE_OPEN_FULL_SCREEN,
  WEBSITE_PANE_PURPOSE,
  WEBSITE_TENANT_PARAM,
} from "@/modules/platform-websites/signpost"

/**
 * THE DRAWER'S WEBSITE SIGNPOST — B132 §3.
 *
 * Two sentences and one link. The sentences are the ruling's own and are
 * pinned by code point; the link is the half with behaviour, and its
 * behaviour is entirely about what happens to a parameter nobody typed.
 */
describe("the signpost's drawn copy", () => {
  it("is B132 §3's, code point for code point", () => {
    expect(WEBSITE_PANE_PURPOSE).toBe(
      "This school's public site on Qverse — pages, branding, domain and publish state."
    )

    /*
     * The ARROW is part of the string, as it is everywhere else this link is
     * drawn. An "Open full screen" with no arrow reads as a button rather
     * than as a link that leaves the drawer.
     */
    expect(WEBSITE_PANE_OPEN_FULL_SCREEN).toBe("Open full screen ↗")
    expect(WEBSITE_PANE_OPEN_FULL_SCREEN).toContain("↗")
  })

  /** An em dash, not a hyphen — the purpose line is one sentence with a break. */
  it("keeps the purpose line's em dash", () => {
    expect(WEBSITE_PANE_PURPOSE).toContain("—")
    expect(WEBSITE_PANE_PURPOSE).not.toContain(" - ")
  })
})

describe("the route the signpost opens", () => {
  it("carries the school the operator already named", () => {
    expect(websitesRouteFor(42)).toBe("/platform/websites?tenant=42")
  })

  /**
   * THE WRITER AND THE READER SHARE THE PARAMETER'S NAME.
   *
   * The tab builds the URL and the page parses it, so a rename that landed in
   * one and not the other would produce a link that opens the view and does
   * nothing — the failure mode of two string literals agreeing by habit.
   */
  it("parses back exactly what it wrote", () => {
    const url = new URL(websitesRouteFor(7), "https://console.test")

    expect(tenantIdFromParam(url.searchParams.get(WEBSITE_TENANT_PARAM))).toBe(
      7
    )
  })
})

describe("reading the school out of the link", () => {
  it("takes a positive whole number", () => {
    expect(tenantIdFromParam("1")).toBe(1)
    expect(tenantIdFromParam("217")).toBe(217)
  })

  /**
   * AND NOTHING ELSE IS A SCHOOL.
   *
   * Every one of these means "no school named", and the one that matters is
   * the non-numeric string: `Number("unilag")` is NaN, and a page that let NaN
   * through would ask the API for `/platform/tenants/NaN` and draw the result
   * as a school's website. `null` and the empty string are the ordinary case —
   * the view reached from the sidebar, with no parameter at all.
   */
  it("refuses everything that is not one", () => {
    for (const raw of [
      null,
      undefined,
      "",
      " ",
      "0",
      "-3",
      "1.5",
      "unilag",
      "1; drop",
      "1e3",
      "0x10",
      "٤٢",
      " 7 ",
      "+7",
      "9007199254740993",
    ]) {
      expect(
        tenantIdFromParam(raw),
        `${String(raw)} is not a school`
      ).toBeNull()
    }
  })
})

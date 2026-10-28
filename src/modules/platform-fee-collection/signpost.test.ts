import { describe, expect, it } from "vitest"

import {
  feeCollectionRouteFor,
  tenantIdFromParam,
  COLLECTION_PANE_OPEN_FULL_SCREEN,
  COLLECTION_PANE_PURPOSE,
  COLLECTION_PANE_TITLE,
  COLLECTION_TENANT_PARAM,
} from "./signpost"

/**
 * THE DRAWER'S FEE-COLLECTION SIGNPOST — B132 §3's pattern, with this pane's
 * own title and purpose line (MI:3349).
 *
 * Two strings and one link. The strings are the canvas's and are pinned by code
 * point; the link is the half with behaviour, and its behaviour is entirely
 * about what happens to a parameter nobody typed.
 */
describe("the signpost's drawn copy", () => {
  it("is MI:3349's, code point for code point", () => {
    expect(COLLECTION_PANE_TITLE).toBe("Fee collection")

    /*
     * B139 §6a item 5's line, which REPLACED MI:3349's. The drawn one promised
     * the gateway and split behind each fee and today's collection status;
     * neither is this surface's, and nothing answers the second at all.
     */
    expect(COLLECTION_PANE_PURPOSE).toBe(
      "Who collects this school's fees, and how a fee is marked paid when the school collects it. Set by Qverse."
    )

    /*
     * The ARROW is part of the string, as it is everywhere else this link is
     * drawn. An "Open full screen" with no arrow reads as a button rather than
     * as a link that leaves the drawer.
     */
    expect(COLLECTION_PANE_OPEN_FULL_SCREEN).toBe("Open full screen ↗")
    expect(COLLECTION_PANE_OPEN_FULL_SCREEN).toContain("↗")
  })

  /**
   * A STRAIGHT APOSTROPHE, which is the lift (README:484-485 — "straight
   * quotes stay straight"), and the Marketing Intelligence canvas draws 461 of
   * them and not one curly.
   */
  it("keeps the purpose line's straight apostrophe", () => {
    expect(COLLECTION_PANE_PURPOSE).toContain("school's")
    expect(COLLECTION_PANE_PURPOSE).toContain("'")
    expect(COLLECTION_PANE_PURPOSE).not.toContain("’")
  })

  /**
   * AND IT IS NOT THE LINE IT REPLACED, which is the half that discriminates.
   *
   * This case used to assert the opposite: that the purpose line kept all
   * three of MI:3349's clauses, on the reasoning that "trimming the line to
   * what was built would be editing Design's copy to fit the lift". That was
   * right at the time — the lift must not edit Design's copy — and §6a is
   * Design doing the editing, having been shown that two of the three clauses
   * pointed at controls this surface does not have.
   *
   * So the two clauses must be GONE, not merely absent from the assertion: a
   * revert that restored the old sentence would pass a test that only checked
   * the new one's presence.
   */
  it("is §6a's replacement and not the line it replaced", () => {
    expect(COLLECTION_PANE_PURPOSE).toContain("Set by Qverse.")
    expect(COLLECTION_PANE_PURPOSE).not.toContain(
      "the gateway and split behind"
    )
    expect(COLLECTION_PANE_PURPOSE).not.toContain("today's collection status")
  })
})

describe("the route the signpost opens", () => {
  it("carries the school the operator already named", () => {
    expect(feeCollectionRouteFor(42)).toBe("/platform/fee-collection?tenant=42")
  })

  /**
   * THE WRITER AND THE READER SHARE THE PARAMETER'S NAME.
   *
   * The tab builds the URL and the page parses it, so a rename that landed in
   * one and not the other would produce a link that opens the view and does
   * nothing — the failure mode of two string literals agreeing by habit.
   */
  it("parses back exactly what it wrote", () => {
    const url = new URL(feeCollectionRouteFor(7), "https://console.test")

    expect(
      tenantIdFromParam(url.searchParams.get(COLLECTION_TENANT_PARAM))
    ).toBe(7)
  })

  /**
   * ONE READING OF `?tenant=`, shared with the Websites signpost rather than
   * copied. Re-pinned here because this surface now depends on it: a page that
   * let a non-numeric parameter through would ask the API for
   * `/platform/tenants/NaN/fee-collection` and draw the answer as a school's
   * collection mode.
   */
  it("refuses everything that is not a school", () => {
    expect(tenantIdFromParam("217")).toBe(217)

    for (const raw of [
      null,
      undefined,
      "",
      "0",
      "-3",
      "1.5",
      "unilag",
      "1e3",
    ]) {
      expect(
        tenantIdFromParam(raw),
        `${String(raw)} is not a school`
      ).toBeNull()
    }
  })
})

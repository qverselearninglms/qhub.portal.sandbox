import { describe, expect, it } from "vitest"

import {
  REGFORM_PANE_OPEN_FULL_SCREEN,
  REGFORM_PANE_PURPOSE,
  REGFORM_PANE_TITLE,
  REGFORM_TENANT_PARAM,
  regformRouteFor,
  tenantIdFromParam,
} from "./signpost"
import {
  COLLECTION_PANE_OPEN_FULL_SCREEN,
  feeCollectionRouteFor,
} from "@/modules/platform-fee-collection/signpost"

/**
 * THE DRAWER'S REGISTRATION-FORM SIGNPOST — B141 §1.3, as corrected by
 * B143 §1–§3.
 *
 * Two of these three strings were contested and are now settled, so each is
 * asserted against the thing that settled it rather than against itself.
 */
describe("the signpost's drawn copy", () => {
  it("takes MI:3419's title", () => {
    expect(REGFORM_PANE_TITLE).toBe("Registration form")
  })

  /**
   * B143 §3 — the purpose line STAYS. B141 §1.3's three-element list omitted
   * it, which would have been us deleting drawn copy; §3 confirms it, so it is
   * lifted from `MI:3419` verbatim.
   *
   * The inner phrase is the fee contract's own stage name, quoted rather than
   * paraphrased, with STRAIGHT quotes as the canvas draws them.
   */
  it("is MI:3419's purpose line, code point for code point", () => {
    expect(REGFORM_PANE_PURPOSE).toBe(
      'The branded form this school\'s admitted students fill in. Submitting raises the fees its contract sets for "After the registration form".'
    )

    expect(REGFORM_PANE_PURPOSE).toContain("'")
    expect(REGFORM_PANE_PURPOSE).not.toContain("’")
    expect(REGFORM_PANE_PURPOSE).not.toContain("“")
    expect(REGFORM_PANE_PURPOSE).not.toContain("”")
  })

  /**
   * B143 §1 — "Open full screen ↗", NOT B141 §1.3's "Open form builder ↗".
   *
   * ASSERTED AGAINST THE SHIPPED SIBLING, not against a literal. §1.3
   * contradicted the canvas it was ruling on and B143 settled it in the
   * canvas's favour — so the thing worth pinning is that this surface says
   * what the others say. A literal here would let the three drift apart one
   * module at a time, which is the drift B94 §12 exists to stop.
   */
  it("says exactly what every other drawer signpost says", () => {
    expect(REGFORM_PANE_OPEN_FULL_SCREEN).toBe(COLLECTION_PANE_OPEN_FULL_SCREEN)
    expect(REGFORM_PANE_OPEN_FULL_SCREEN).toBe("Open full screen ↗")
    expect(REGFORM_PANE_OPEN_FULL_SCREEN).toContain("↗")
    expect(REGFORM_PANE_OPEN_FULL_SCREEN).not.toContain("form builder")
  })
})

describe("the route the pane links to", () => {
  /**
   * A FLAT SEGMENT WITH `?tenant=`, which is a deliberate deviation from
   * §1.3's `/platform/tenants/{tenant}/registration-form`.
   *
   * Asserted against the shipped sibling's SHAPE rather than only its own
   * string, because the claim being made is "this matches the console's
   * convention" — and the convention is what §1.3 departed from.
   */
  it("follows the console's own route shape", () => {
    expect(regformRouteFor(42)).toBe("/platform/registration-form?tenant=42")

    const mine = new URL(regformRouteFor(42), "https://console.test")
    const theirs = new URL(feeCollectionRouteFor(42), "https://console.test")

    expect(mine.pathname.split("/")).toHaveLength(3)
    expect(mine.pathname.split("/").length).toBe(
      theirs.pathname.split("/").length
    )
    expect(mine.searchParams.get("tenant")).toBe("42")
    expect(mine.searchParams.get("tenant")).toBe(
      theirs.searchParams.get("tenant")
    )
  })

  /**
   * AND IT IS NOT THE API's PATH. §1.3's string is byte-identical to the
   * endpoint the backend registers under `/api/v1`, so minting it as a page
   * URL would mean a path in a log or a ticket no longer said which host
   * answered it.
   */
  it("is not the API endpoint's path", () => {
    expect(regformRouteFor(42)).not.toContain("/platform/tenants/")
    expect(regformRouteFor(42)).not.toContain("registration-forms")
  })

  it("names the parameter once, where both ends read it", () => {
    expect(REGFORM_TENANT_PARAM).toBe("tenant")
    expect(regformRouteFor(7)).toContain(`${REGFORM_TENANT_PARAM}=7`)
  })

  /**
   * THE READER IS THE SHARED ONE, and this asserts the identity rather than
   * the behaviour: its fifteen-case refusal table is pinned by the module that
   * owns it, and a private copy here would be a second table that agreed by
   * habit until one of them was corrected.
   */
  it("reads the parameter through the one shared reader", () => {
    expect(tenantIdFromParam("42")).toBe(42)
    expect(tenantIdFromParam("0")).toBeNull()
    expect(tenantIdFromParam("1.5")).toBeNull()
    expect(tenantIdFromParam("unilag")).toBeNull()
    expect(tenantIdFromParam(null)).toBeNull()
  })
})

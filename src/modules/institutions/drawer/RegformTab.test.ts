import { describe, expect, it } from "vitest"

import {
  registrationFormStatus,
  registrationIssueCount,
} from "@/modules/registration-form/components/registration-form-shell"
import {
  REGFORM_PANE_OPEN_FULL_SCREEN,
  REGFORM_PANE_PURPOSE,
  REGFORM_PANE_TITLE,
  REGISTRATION_FORM_AT_REVIEW,
  regformRouteFor,
} from "@/modules/platform-regform/signpost"

/**
 * THE DRAWER'S REGISTRATION-FORM PANE — B143 §2 and §3, without a DOM.
 *
 * The four elements' COPY is what matters here, and three of the four are
 * composed by functions the builder's own header calls. That sharing is the
 * ruling's point — "nobody composes their own" — so what is asserted is that
 * this pane's words come from those functions, not that they read a particular
 * way.
 */
describe("the status both surfaces draw", () => {
  /** §2 — the shipped chip's words, which B141 §1.3 had tried to replace. */
  it("is the builder header's own wording on a draft", () => {
    const status = registrationFormStatus({ liveVersion: 0, rows: [] })

    expect(status.chip.text).toBe("DRAFT · NOT PUBLISHED")
  })

  it("is the builder header's own wording once published", () => {
    const status = registrationFormStatus({
      liveVersion: 3,
      rows: [{ live: true, publishedAt: "2026-09-11T09:00:00Z" }],
    })

    expect(status.chip.text).toBe("V3 LIVE")
  })

  /**
   * §2 — "Date, in the signpost only", and omitted on a draft.
   *
   * THE DAY, NOT THE STAMP WITH A CLOCK: §2 asks for "Published {d Mon yyyy}".
   */
  it("gives the live version's publish day, and none on a draft", () => {
    expect(
      registrationFormStatus({
        liveVersion: 3,
        rows: [{ live: true, publishedAt: "2026-09-11T09:00:00Z" }],
      }).publishedLine
    ).toBe("Published 11 Sep 2026")

    expect(
      registrationFormStatus({ liveVersion: 0, rows: [] }).publishedLine
    ).toBeNull()
  })

  /**
   * THE LIVE ROW, NOT THE FIRST ROW. The list is newest-first so they usually
   * coincide; reading the flag means this never has to assume they do.
   */
  it("reads the row flagged live rather than the newest", () => {
    const status = registrationFormStatus({
      liveVersion: 2,
      rows: [
        { live: false, publishedAt: "2026-10-01T09:00:00Z" },
        { live: true, publishedAt: "2026-09-11T09:00:00Z" },
      ],
    })

    expect(status.publishedLine).toBe("Published 11 Sep 2026")
  })

  /** A published version with no stamp gives no line rather than a hole. */
  it("omits the line when the stamp cannot be read", () => {
    expect(
      registrationFormStatus({
        liveVersion: 3,
        rows: [{ live: true, publishedAt: null }],
      }).publishedLine
    ).toBeNull()
  })
})

describe("the checklist count", () => {
  /** §2's singular and plural, and the omission that replaces "0". */
  it("counts the things to fix, and says nothing when there are none", () => {
    expect(registrationIssueCount(0)).toBeNull()
    expect(registrationIssueCount(1)).toBe("1 thing to fix before publishing")
    expect(registrationIssueCount(4)).toBe("4 things to fix before publishing")
  })

  /** Negative is the same case as zero, not a sentence with a minus in it. */
  it("treats an impossible count as nothing to fix", () => {
    expect(registrationIssueCount(-1)).toBeNull()
  })
})

describe("the pane's own copy", () => {
  it("draws MI:3419's title and purpose line", () => {
    expect(REGFORM_PANE_TITLE).toBe("Registration form")
    expect(REGFORM_PANE_PURPOSE).toContain("The branded form this school's")
  })

  it("links out with the estate's own words", () => {
    expect(REGFORM_PANE_OPEN_FULL_SCREEN).toBe("Open full screen ↗")
    expect(regformRouteFor(11)).toBe("/platform/registration-form?tenant=11")
  })

  /**
   * THE REVIEW ROW'S ARROW IS "→", NOT "↗", and the two are not
   * interchangeable: one is a path through the console and the other is a link
   * that leaves the drawer. The canvas distinguishes them; so does this.
   */
  it("keeps the Review row's arrow distinct from the link's", () => {
    expect(REGISTRATION_FORM_AT_REVIEW).toContain("→ Registration form")
    expect(REGISTRATION_FORM_AT_REVIEW).not.toContain("↗")
    expect(REGFORM_PANE_OPEN_FULL_SCREEN).toContain("↗")
  })
})

/**
 * THE DRAWER ITEM IS NOT ASSERTED HERE, deliberately.
 *
 * `DrawerMenu.test.ts` already pins it, and it does so by RENDERING the menu
 * and reading the labels back — which its own docblock says is the point: "It
 * asserts RENDERED LABELS, not the ITEMS array, so it also fails if the item
 * exists but does not draw." Exposing `ITEMS` for a test here would add a
 * weaker path to the same fact and invite the next assertion to take it.
 *
 * Removing "Registration form" from that file's UNBUILT list is what turned
 * its order assertion into a check that this item draws, in canvas position,
 * between Infrastructure and Streaming.
 */

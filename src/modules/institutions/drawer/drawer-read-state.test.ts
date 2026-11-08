import { describe, expect, it } from "vitest"

import {
  DRAWER_FAILED_FALLBACK,
  DRAWER_FAILED_TITLE,
  DRAWER_NOTHING_CHANGED,
  DRAWER_SKELETON_BARS,
  DRAWER_SKELETON_TILES,
  drawerFailureBody,
  drawerLoadingLine,
  drawerReadState,
  drawerRetryLabel,
  drawerStaleAt,
  drawerStaleChip,
} from "@/modules/institutions/drawer/drawer-read-state"

/**
 * B163's rules, each asserted once and without a DOM.
 *
 * The copy here is quoted from the canvas character for character — a
 * paraphrase is one of the two failures this file exists to catch. The other
 * is the state table: three of its four rows did not exist before B163,
 * because the shipped loader collapsed all of them into one blank.
 */
describe("which state the drawer is in", () => {
  it("draws the record when there is one and nothing has failed", () => {
    expect(drawerReadState({ hasData: true, failed: false })).toBe("loaded")
  })

  it("keeps the record when a LATER read failed, rather than replacing it", () => {
    // §3: "the drawer keeps showing what it has". The operator keeps their
    // tab and their place; the header says the refresh failed.
    expect(drawerReadState({ hasData: true, failed: true })).toBe("stale")
  })

  it("draws the skeleton on a first open with nothing yet and no failure", () => {
    expect(drawerReadState({ hasData: false, failed: false })).toBe("loading")
  })

  it("falls back to the failure card ONLY when there is no data at all", () => {
    expect(drawerReadState({ hasData: false, failed: true })).toBe("failed")
  })

  it("never answers the same state for a failure with data and without it", () => {
    // The one distinction the shipped `if (!data) return null` could not
    // make, and the whole reason the blank was reachable three ways.
    expect(drawerReadState({ hasData: true, failed: true })).not.toBe(
      drawerReadState({ hasData: false, failed: true })
    )
  })
})

describe("the loading line", () => {
  it("names the institution the operator clicked", () => {
    expect(drawerLoadingLine("Bayero University Kano")).toBe(
      "Loading Bayero University Kano…"
    )
  })

  it("ends in a single ellipsis character, not three dots", () => {
    expect(drawerLoadingLine("Unilag")).toContain("…")
    expect(drawerLoadingLine("Unilag")).not.toContain("...")
  })

  it("says the ruled name-less wording when no name is in hand", () => {
    /*
     * The session-restore path: `/platform/{id}` opens the drawer with no
     * clicked row and an estate list still in flight.
     *
     * THIS CASE USED TO ASSERT NULL, and that was the right shipped answer
     * while the question was open — the three candidate wordings were all
     * authored copy nobody had drawn. B172 §4 settles it: "'Loading this
     * institution…' … stands as the name-less wording for the drawer. It's
     * reviewed copy as of this ruling. Never use the id."
     */
    for (const nothing of [null, undefined, "", "   "]) {
      expect(drawerLoadingLine(nothing)).toBe("Loading this institution…")
    }
  })

  it("never names the institution by its id", () => {
    // §4's second clause, pinned separately because it is the thing a
    // future reader will reach for when a name is missing.
    expect(drawerLoadingLine(null)).not.toMatch(/\d/)
  })

  it("does not leave a space where a trimmed name was", () => {
    expect(drawerLoadingLine("  Unilag  ")).toBe("Loading Unilag…")
  })
})

describe("the failure card's words", () => {
  it("titles it as drawn", () => {
    expect(DRAWER_FAILED_TITLE).toBe("This institution didn't load")
  })

  it("follows the server's own sentence with the standing assurance", () => {
    expect(drawerFailureBody("Tenant 41 is mid-migration.")).toBe(
      "Tenant 41 is mid-migration. Nothing was changed."
    )
  })

  it("follows the drawn fallback with the same assurance", () => {
    expect(drawerFailureBody(DRAWER_FAILED_FALLBACK)).toBe(
      "The read failed or your connection dropped. Nothing was changed."
    )
  })

  it("assures nothing was changed in BOTH cases, not just the fallback", () => {
    for (const why of ["Anything at all.", DRAWER_FAILED_FALLBACK]) {
      expect(drawerFailureBody(why)).toContain(DRAWER_NOTHING_CHANGED)
    }
  })

  it("says what the button is doing while it does it", () => {
    expect(drawerRetryLabel(false)).toBe("Retry")
    expect(drawerRetryLabel(true)).toBe("Retrying…")
  })
})

describe("the header chip when a refresh failed", () => {
  it("reads exactly as drawn", () => {
    expect(drawerStaleChip("14:22")).toBe(
      "Couldn't refresh · showing data from 14:22 · Retry"
    )
  })

  /*
   * EVERY INSTANT BELOW IS BUILT IN UTC, and the expectation is the Lagos
   * wall clock at it — WAT is UTC+1 all year, so the arithmetic is fixed and
   * the assertion does not depend on where this test runs. A local-time
   * constructor would have passed on a Lagos laptop and failed in CI, which
   * is the bug this function had before `console-dates.test.ts` caught it.
   */
  it("names when the data on screen was READ, on the Lagos clock", () => {
    expect(drawerStaleAt(Date.UTC(2026, 10, 3, 8, 5))).toBe("09:05")
  })

  it("does not wrap past noon to a 12-hour clock", () => {
    expect(drawerStaleAt(Date.UTC(2026, 10, 3, 13, 22))).toBe("14:22")
  })

  it("pads midnight rather than printing 0:0", () => {
    // 23:00 UTC is already the next day in Lagos.
    expect(drawerStaleAt(Date.UTC(2026, 10, 2, 23, 0))).toBe("00:00")
  })

  it("is NOT the browser's own zone", () => {
    // The discriminating case: an instant whose Lagos hour and UTC hour
    // differ, so a getter-based implementation cannot also pass this.
    const at = Date.UTC(2026, 10, 3, 23, 30)

    expect(drawerStaleAt(at)).toBe("00:30")
    expect(drawerStaleAt(at)).not.toBe("23:30")
  })

  it("answers nothing for an instant that was never stamped", () => {
    for (const nothing of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(drawerStaleAt(nothing)).toBe("")
    }
  })
})

describe("the skeleton's shapes", () => {
  it("has the eight bars the ruling names, at the drawn widths", () => {
    expect(DRAWER_SKELETON_BARS).toHaveLength(8)
    expect([...DRAWER_SKELETON_BARS]).toEqual([
      "70%",
      "60%",
      "78%",
      "52%",
      "66%",
      "58%",
      "74%",
      "48%",
    ])
  })

  it("has the four tile shapes above the one card shape", () => {
    expect(DRAWER_SKELETON_TILES).toHaveLength(4)
  })
})

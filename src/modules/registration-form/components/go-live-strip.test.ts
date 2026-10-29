import { describe, expect, it } from "vitest"

import {
  GO_LIVE_HEADING,
  GO_LIVE_LIST_REFUSED,
  GO_LIVE_MARKS,
  goLiveFormRow,
  goLiveListRow,
  goLiveManaged,
  goLiveStrip,
} from "@/modules/registration-form/components/go-live-strip"
import { registrationIssueCount } from "@/modules/registration-form/components/registration-form-shell"

/**
 * B144 §E1 — the console's go-live strip on Publish & share.
 *
 * Two rows, three marks, and one state that cannot be reached because the
 * column behind it does not exist. Each is asserted on the words §E1 gives.
 */

describe("the card's frame", () => {
  it("heads the card as the canvas renders it", () => {
    expect(GO_LIVE_HEADING).toBe("GO-LIVE")
  })

  it("draws §E1's three marks, with the none-ink one for unknown", () => {
    expect(GO_LIVE_MARKS.met.mark).toBe("✓")
    expect(GO_LIVE_MARKS.unmet.mark).toBe("✕")
    expect(GO_LIVE_MARKS.unknown.mark).toBe("—")

    /* "— (none-ink)" — §E1's own parenthesis. */
    expect(GO_LIVE_MARKS.unknown.tone).toBe("var(--txt4)")
    expect(GO_LIVE_MARKS.met.tone).toBe("var(--accent)")
    expect(GO_LIVE_MARKS.unmet.tone).toBe("var(--neg)")
  })
})

describe("the registration-form row", () => {
  it("says published and the live version", () => {
    expect(goLiveFormRow({ liveVersion: 3, issueCount: null })).toEqual({
      label: "Registration form",
      state: "met",
      detail: "published v3",
    })
  })

  /**
   * §E1: "This is the same function as the signpost, on purpose." The count
   * is `registrationIssueCount`, which B143 §2 extracted for the drawer
   * signpost — so this asserts the row carries THAT function's output rather
   * than a second count composed here, which is the drift §2 named.
   */
  it("carries the signpost's own count, singular and plural", () => {
    expect(
      goLiveFormRow({
        liveVersion: 0,
        issueCount: registrationIssueCount(1),
      }).detail
    ).toBe("1 thing to fix before publishing")

    expect(
      goLiveFormRow({
        liveVersion: 0,
        issueCount: registrationIssueCount(4),
      }).detail
    ).toBe("4 things to fix before publishing")
  })

  /**
   * `registrationIssueCount` answers NULL when nothing is left to fix, because
   * B143 §2 omits the line rather than reading "0 things to fix". On an
   * unpublished form that leaves the row with a mark and no detail, so it says
   * the one thing that is true.
   */
  it("says not published when there is nothing left to fix", () => {
    expect(
      goLiveFormRow({ liveVersion: 0, issueCount: registrationIssueCount(0) })
    ).toEqual({
      label: "Registration form",
      state: "unmet",
      detail: "not published",
    })
  })
})

describe("the admission-list row", () => {
  it("counts the students on the list", () => {
    expect(goLiveListRow({ mayRead: true, students: 412 })).toEqual({
      label: "Admission list",
      state: "met",
      detail: "412 students",
    })
  })

  /**
   * §E1 WRITES ONLY THE PLURAL. "✓ {n} students" with one student would read
   * "1 students", and the canvas pluralises every count it draws — in this
   * bundle, `gateway.js:89` gives the pair for exactly this shape. The
   * singular follows that convention; it is a word Design did not write, and
   * it is raised.
   */
  it("does not say 1 students", () => {
    expect(goLiveListRow({ mayRead: true, students: 1 }).detail).toBe(
      "1 student"
    )
  })

  it("says not uploaded for an empty list", () => {
    expect(goLiveListRow({ mayRead: true, students: 0 })).toEqual({
      label: "Admission list",
      state: "unmet",
      detail: "not uploaded",
    })
  })

  /**
   * NULL IS NOT ZERO, and its mark is the unknown one.
   *
   * A read that has not answered is not a school with no list. B143 §5
   * refuses exactly that reading for the tab — "Neither an empty list nor a
   * zero: it's a refusal that names the grant" — and the strip must not make
   * the claim the tab is forbidden to make. The row would otherwise tell an
   * operator mid-onboarding that nothing had been uploaded.
   */
  it("marks a read that has not answered as unknown, not as empty", () => {
    expect(goLiveListRow({ mayRead: true, students: null })).toEqual({
      label: "Admission list",
      state: "unknown",
      detail: "",
    })
  })

  it("names the grant when the operator does not hold it", () => {
    expect(goLiveListRow({ mayRead: false, students: null })).toEqual({
      label: "Admission list",
      state: "unknown",
      detail: GO_LIVE_LIST_REFUSED,
    })
    expect(GO_LIVE_LIST_REFUSED).toBe("needs Fees & contracts · view")
  })

  /**
   * THE GRANT BEATS THE COUNT, and the ordering is the point. A cached count
   * from before a role change would otherwise draw "412 students" to somebody
   * who may no longer read the list.
   */
  it("prefers the grant refusal over a count it still holds", () => {
    expect(goLiveListRow({ mayRead: false, students: 412 }).detail).toBe(
      GO_LIVE_LIST_REFUSED
    )
  })
})

describe("the strip as a whole", () => {
  const read = {
    live: false,
    shortName: "KASU",
    liveVersion: 2,
    issueCount: null,
    mayReadList: true,
    students: 60,
  }

  it("draws §E1's two rows, in §E1's order", () => {
    const strip = goLiveStrip(read)

    expect(strip.managed).toBeNull()
    expect(strip.rows.map((row) => row.label)).toEqual([
      "Registration form",
      "Admission list",
    ])
  })

  it("replaces the body once the school is live", () => {
    const strip = goLiveStrip({ ...read, live: true })

    expect(strip.managed).toBe("Live · managed by KASU's registry")
    expect(strip.rows).toEqual([])
  })

  /**
   * THE SENTENCE NAMES THE SCHOOL, so a card that cannot name it draws the
   * rows instead of "Live · managed by 's registry" — the same rule the
   * portal's 403 composer applies to its own `{short}`.
   */
  it("keeps the rows when the school has no name to interpolate", () => {
    const strip = goLiveStrip({ ...read, live: true, shortName: "  " })

    expect(strip.managed).toBeNull()
    expect(strip.rows).toHaveLength(2)
    expect(goLiveManaged("")).toBeNull()
  })

  /**
   * THE LIVE STATE IS UNREACHABLE TODAY, and this records why rather than
   * leaving it to be discovered.
   *
   * Going live is `tenants.live_at` from B141 §2, and it exists nowhere in
   * either repo — the API says so at the write path that would be gated on
   * it: "B141 §2's `live_at` is the switch that makes a real gate possible,
   * and it is not built yet."
   *
   * So `live` is an argument with no source. Deriving it from the publish
   * state instead is the mistake that same docblock exists to prevent —
   * "publishing the form would move the gate that controls the screen that
   * published it" — which is why the composer takes it rather than working it
   * out.
   */
  it("takes live as an argument, because nothing can answer it yet", () => {
    expect(goLiveStrip({ ...read, live: false }).managed).toBeNull()
    expect(goLiveStrip({ ...read, live: true }).managed).not.toBeNull()
  })
})

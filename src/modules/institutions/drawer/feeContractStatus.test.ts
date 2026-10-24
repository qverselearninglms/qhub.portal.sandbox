import { describe, expect, it } from "vitest"

import {
  feeContractStatus,
  publishLabel,
  publishState,
  versionRow,
} from "./feeContractStatus"

/**
 * THE MIDDLE STATE IS THE WHOLE POINT.
 *
 * A pane that drew "V2 PUBLISHED" while the draft had moved would tell an
 * operator their edits were live when students are still billed from v2 — the
 * one wrong answer on this surface that costs money rather than confusion. So
 * every assertion below that touches the pill asserts the middle state
 * explicitly, and the two ends are asserted as NOT the middle.
 */

const base = {
  liveVersion: 0,
  hasUnpublishedChanges: true,
  checklist: { canPublish: true },
}

describe("feeContractStatus", () => {
  it("reads DRAFT before anything has been published", () => {
    expect(
      feeContractStatus({ liveVersion: 0, hasUnpublishedChanges: true })
    ).toEqual({ text: "DRAFT · NOT PUBLISHED", tone: "draft" })
  })

  /**
   * The API answers `hasUnpublishedChanges: true` at v0, because everything is
   * unpublished when nothing is published. Testing the flag before the version
   * number would print "V0 LIVE · CHANGES UNPUBLISHED" for a school that has
   * never published — a version number that does not exist, presented as live.
   */
  it("does not let the unpublished flag outrank a contract at v0", () => {
    const status = feeContractStatus({
      liveVersion: 0,
      hasUnpublishedChanges: true,
    })

    expect(status.text).not.toContain("V0")
    expect(status.text).not.toContain("LIVE")
  })

  it("says a live version has unpublished changes when the draft has moved", () => {
    expect(
      feeContractStatus({ liveVersion: 2, hasUnpublishedChanges: true })
    ).toEqual({ text: "V2 LIVE · CHANGES UNPUBLISHED", tone: "unpublished" })
  })

  it("says published only when the draft matches the live version", () => {
    expect(
      feeContractStatus({ liveVersion: 2, hasUnpublishedChanges: false })
    ).toEqual({ text: "V2 PUBLISHED", tone: "published" })
  })

  /** The two states differ in BOTH text and tone, so neither alone carries it. */
  it("separates published from unpublished in text and in tone", () => {
    const clean = feeContractStatus({
      liveVersion: 2,
      hasUnpublishedChanges: false,
    })
    const dirty = feeContractStatus({
      liveVersion: 2,
      hasUnpublishedChanges: true,
    })

    expect(clean.text).not.toBe(dirty.text)
    expect(clean.tone).not.toBe(dirty.tone)
  })
})

describe("publishLabel", () => {
  it("names the contract before the first publish, not v1", () => {
    expect(publishLabel(0)).toBe("Publish contract")
  })

  it("names the NEXT version, not the live one", () => {
    expect(publishLabel(2)).toBe("Publish v3")
    expect(publishLabel(2)).not.toContain("v2")
  })
})

describe("publishState", () => {
  it("allows a first publish of a clean checklist", () => {
    expect(publishState(base)).toEqual({ can: true, refusal: null })
  })

  it("refuses a blocked checklist with the canvas's sentence", () => {
    expect(publishState({ ...base, checklist: { canPublish: false } })).toEqual(
      {
        can: false,
        refusal: "Fix the items marked ✕ first",
      }
    )
  })

  it("refuses an unchanged contract, naming the version", () => {
    expect(
      publishState({ ...base, liveVersion: 2, hasUnpublishedChanges: false })
    ).toEqual({ can: false, refusal: "Nothing changed since v2" })
  })

  it("allows a republish once the draft has moved", () => {
    expect(
      publishState({ ...base, liveVersion: 2, hasUnpublishedChanges: true }).can
    ).toBe(true)
  })

  /**
   * A BLOCKED CHECKLIST OUTRANKS "NOTHING CHANGED". Both are true of an
   * unchanged contract with a ✕, and the remedy the operator needs is the ✕ —
   * "Nothing changed since v2" would send them looking for an edit to make
   * when the edit they make will still be refused.
   */
  it("reports the checklist first when both reasons hold", () => {
    expect(
      publishState({
        liveVersion: 2,
        hasUnpublishedChanges: false,
        checklist: { canPublish: false },
      }).refusal
    ).toBe("Fix the items marked ✕ first")
  })

  it("never allows a publish a blocked checklist would refuse", () => {
    for (const liveVersion of [0, 1, 7]) {
      for (const hasUnpublishedChanges of [true, false]) {
        expect(
          publishState({
            liveVersion,
            hasUnpublishedChanges,
            checklist: { canPublish: false },
          }).can
        ).toBe(false)
      }
    }
  })
})

describe("versionRow", () => {
  const v2 = {
    id: 9,
    version: 2,
    publishedAt: "2026-01-14T09:12:00.000Z",
    publishedBy: "A. Rivera",
    feesOn: 3,
    isLive: true,
    snapshotFormat: 2,
  }

  it("formats the date and names who published it", () => {
    expect(versionRow(v2, false).when).toBe("Published 14 Jan 2026 · A. Rivera")
  })

  it("says the live row's draft has moved, and only on the live row", () => {
    expect(versionRow(v2, true).sub).toBe(
      "3 fees on · draft has unpublished changes"
    )
    expect(versionRow({ ...v2, isLive: false }, true).sub).toBe("3 fees on")
  })

  it("agrees with the pill: a clean live row claims no unpublished changes", () => {
    expect(versionRow(v2, false).sub).toBe("3 fees on")
  })

  /** One fee is a fee, not 1 fees — the row is read by people. */
  it("counts one fee in the singular", () => {
    expect(versionRow({ ...v2, feesOn: 1 }, false).sub).toBe("1 fee on")
  })

  it("still draws a row the API sent no date for", () => {
    const row = versionRow({ ...v2, publishedAt: null }, false)

    expect(row.when).toBe("Published · A. Rivera")
    expect(row.n).toBe("v2")
  })

  it("names somebody even when the publisher's name was never recorded", () => {
    expect(versionRow({ ...v2, publishedBy: null }, false).when).toContain(
      "somebody no longer on the team"
    )
  })

  /**
   * Copy to draft is offered on every version EXCEPT the live one as it
   * stands — copying the live version onto an identical draft does nothing,
   * and offering it says the two differ.
   */
  it("offers copy-to-draft on an older version and on a live one the draft has moved past", () => {
    expect(versionRow({ ...v2, isLive: false }, false).copyOn).toBe(true)
    expect(versionRow(v2, true).copyOn).toBe(true)
    expect(versionRow(v2, false).copyOn).toBe(false)
  })
})

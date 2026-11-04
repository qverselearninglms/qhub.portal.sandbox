import { describe, expect, it } from "vitest"

import {
  connectionStatus,
  connectionTone,
  connectionValue,
  connectionWord,
  lastReadClause,
} from "@/modules/institutions/drawer/infra-health"
import {
  HEALTH_LABELS,
  HEALTH_UNKNOWN,
} from "@/modules/platform-observability/health"

/**
 * The Database card's Connection value — `ifConn`, canvas:3195 and :7878.
 *
 * An operator reads this row to decide whether a school's database is up.
 * The shipped value said "Reachable" / "Unreachable" / "Checking…", none of
 * which the canvas draws for this row and none of which is in B144 §B6's
 * four-word vocabulary — so an operator comparing this row with a health
 * badge two tabs away was reading two vocabularies for one fact.
 */

describe("the health vocabulary", () => {
  /*
   * READ OFF `health.ts`, never spelled here. That module holds §B6's words
   * and `health.test.ts` holds the whole console to it — a copy in this file
   * would redden that guard, and rightly: re-inlining a health word is
   * unobservable and reopens the drift §B6 withdrew.
   */
  const VOCABULARY = [...Object.values(HEALTH_LABELS), HEALTH_UNKNOWN]

  it("never reaches for a fifth word", () => {
    // "Reachable" / "Unreachable" / "Checking…" were the fifth, sixth and
    // seventh.
    for (const read of [
      { loading: true, reachable: undefined },
      { loading: false, reachable: undefined },
      { loading: false, reachable: true },
      { loading: false, reachable: false },
    ]) {
      expect(VOCABULARY).toContain(connectionWord(read))
    }
  })

  it("leaves Attention unreachable, because a probe is binary", () => {
    /*
     * Three of the four, deliberately: there is no condition under which a
     * `SELECT 1` comes back half-well, and inventing one would be a product
     * judgement this surface has no business making. Asserted so the
     * omission is a decision on the record rather than an oversight.
     */
    const reachable = [
      { loading: true, reachable: undefined },
      { loading: false, reachable: undefined },
      { loading: false, reachable: true },
      { loading: false, reachable: false },
    ].map((read) => connectionStatus(read))

    expect(reachable).toEqual([null, null, "OK", "FAIL"])
    expect(reachable).not.toContain("WARN")
  })

  it("says Unknown while the read is out, and for an answer it never got", () => {
    /*
     * Two different absences, one honest word: a read in flight and a
     * payload that carried no `reachable` are both "we do not know", and
     * neither is "Failing" — calling an unanswered read a failure would put
     * a red row on a healthy school every time the drawer opened.
     */
    expect(connectionWord({ loading: true, reachable: undefined })).toBe(
      HEALTH_UNKNOWN
    )
    expect(connectionWord({ loading: false, reachable: undefined })).toBe(
      HEALTH_UNKNOWN
    )
  })

  it("maps the two answers it does get", () => {
    expect(connectionWord({ loading: false, reachable: true })).toBe(
      HEALTH_LABELS.OK
    )
    expect(connectionWord({ loading: false, reachable: false })).toBe(
      HEALTH_LABELS.FAIL
    )
  })
})

describe("the recency clause", () => {
  const now = new Date("2026-09-19T08:12:38Z")

  it("is seconds below a minute, which is what the canvas draws", () => {
    // `ifConn` is "Healthy · last successful read 38s ago".
    expect(lastReadClause("2026-09-19T08:12:00Z", now)).toBe(
      "last successful read 38s ago"
    )
  })

  it("steps up to minutes and hours", () => {
    expect(lastReadClause("2026-09-19T08:05:38Z", now)).toBe(
      "last successful read 7m ago"
    )
    expect(lastReadClause("2026-09-19T05:12:38Z", now)).toBe(
      "last successful read 3h ago"
    )
  })

  it("never counts backwards from a stamp in the future", () => {
    // Clock skew between the API's host and the reader's browser is enough,
    // and "read -3s ago" reads as a fault rather than as a clock.
    expect(lastReadClause("2026-09-19T08:12:41Z", now)).toBe(
      "last successful read 0s ago"
    )
  })

  it("says nothing at all when there is no successful read", () => {
    expect(lastReadClause(null, now)).toBe("")
    expect(lastReadClause(undefined, now)).toBe("")
  })
})

describe("the whole drawn value", () => {
  const now = new Date("2026-09-19T08:12:38Z")

  it("is the canvas's sentence on a healthy school", () => {
    expect(
      connectionValue(
        {
          loading: false,
          reachable: true,
          reachableAt: "2026-09-19T08:12:00Z",
        },
        now
      )
    ).toBe(`${HEALTH_LABELS.OK} · last successful read 38s ago`)
  })

  it("drops the clause WITH its separator when there is none", () => {
    /*
     * A failing database has no successful read to date. "Failing · " with
     * nothing after it reads as a value that failed to load rather than one
     * that does not exist — the same rule the DEPLOYMENT card's owner
     * sub-line follows.
     */
    const value = connectionValue(
      { loading: false, reachable: false, reachableAt: null },
      now
    )

    expect(value).toBe(HEALTH_LABELS.FAIL)
    expect(value).not.toContain("·")
  })

  it("carries no stale clause into an unknown state", () => {
    // A reload in flight must not keep claiming a read that belongs to the
    // previous answer.
    expect(
      connectionValue(
        { loading: true, reachable: undefined, reachableAt: null },
        now
      )
    ).toBe(HEALTH_UNKNOWN)
  })
})

describe("the row's tone", () => {
  it("is accent when healthy, negative when failing, muted when unknown", () => {
    expect(connectionTone({ loading: false, reachable: true })).toBe(
      "var(--accent)"
    )
    expect(connectionTone({ loading: false, reachable: false })).toBe(
      "var(--neg)"
    )
    expect(connectionTone({ loading: true, reachable: undefined })).toBe(
      "var(--txt4)"
    )
  })
})

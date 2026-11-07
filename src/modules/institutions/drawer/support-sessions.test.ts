import { describe, expect, it, vi } from "vitest"

import {
  SUPPORT_SESSION_SUFFIX,
  supportDuration,
  supportDurationColor,
  supportWhen,
  supportWho,
  type SupportSessionRow,
} from "@/modules/institutions/drawer/support-sessions"

/**
 * The Support sessions card's derivations — ssHist, MI:3768-3790 and
 * MI:7722-7726.
 *
 * These four cells are read by the institution as well as by us, so each case
 * below pins a value the school could quote back at us: who was in there,
 * why, when, and for how long.
 */

const session = (over: Partial<SupportSessionRow> = {}): SupportSessionRow => ({
  id: 7,
  reference: "SUP-4468",
  by: "A. Rivera",
  reason: "Verifying the SIS sync failure the registry reported in TKT-4468",
  readOnly: true,
  startedAt: "2026-09-19T08:12:00Z",
  expiresAt: "2026-09-19T08:42:00Z",
  endedAt: null,
  live: true,
  ip: "102.89.33.14",
  ...over,
})

/*
 * THE COLUMN-LABEL TEST IS GONE WITH THE LABELS.
 *
 * It pinned WHO / REASON GIVEN / WHEN / DURATION against `MI:3769-3790` —
 * the "Support sessions" card, which `ssBlockOn: false` (MI:8978) means the
 * canvas never draws. The card that ships is "Support access"
 * (`MI:3791-3808`) and it has no head row, so there is nothing to pin.
 * `SupportSessionsCard.test.tsx` asserts their ABSENCE instead, which is the
 * claim that can now be wrong.
 */

describe("supportWho", () => {
  it("suffixes the staff name, so the row cannot read as one of theirs", () => {
    expect(supportWho(session())).toBe(`A. Rivera ${SUPPORT_SESSION_SUFFIX}`)
    expect(supportWho(session())).toContain("(QHub Support)")
  })

  it("stands the suffix alone rather than in front of nothing", () => {
    expect(supportWho({ by: null })).toBe("QHub Support")
    expect(supportWho({ by: "   " })).toBe("QHub Support")
  })

  it("never drops the staff name it was given", () => {
    expect(supportWho({ by: "K. Osei" })).toContain("K. Osei")
  })
})

describe("supportWhen", () => {
  // 09:12 WAT on 19 Sep 2026 is 08:12 UTC — the hour's difference is the
  // whole point of reading these on Lagos's clock.
  const started = "2026-09-19T08:12:00Z"

  it("names today's session Today, on the Lagos clock", () => {
    expect(supportWhen({ startedAt: started }, new Date(started))).toBe(
      "Today · 09:12"
    )
  })

  it("names the day before Yesterday", () => {
    expect(
      supportWhen({ startedAt: started }, new Date("2026-09-20T10:00:00Z"))
    ).toBe("Yesterday · 09:12")
  })

  it("falls back to the day itself, day first", () => {
    expect(
      supportWhen({ startedAt: started }, new Date("2026-09-30T10:00:00Z"))
    ).toBe("19 Sep · 09:12")
  })

  it("prints nothing for a session with no start", () => {
    expect(supportWhen({ startedAt: null })).toBe("")
  })
})

describe("supportDuration", () => {
  it("tells a live session's reader when we leave, not how long we have been in", () => {
    expect(supportDuration(session())).toBe("LIVE · ends 09:42")
  })

  it("prints LIVE alone rather than half an expiry", () => {
    expect(supportDuration(session({ expiresAt: null }))).toBe("LIVE")
    expect(supportDuration(session({ expiresAt: "not a time" }))).toBe("LIVE")
  })

  it("measures a finished session end to end", () => {
    expect(
      supportDuration(
        session({
          live: false,
          endedAt: "2026-09-19T08:34:00Z",
        })
      )
    ).toBe("22 min")
  })

  it("measures a session nobody ended up to now", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-09-19T08:21:00Z"))

    try {
      expect(supportDuration(session({ live: false }))).toBe("9 min")
    } finally {
      vi.useRealTimers()
    }
  })

  it("never prints a negative duration", () => {
    expect(
      supportDuration(session({ live: false, endedAt: "2026-09-19T07:00:00Z" }))
    ).toBe("0 min")
  })

  it("says expired for a session that lapsed rather than being closed", () => {
    // THE SUFFIX IS AN INFERENCE and this is the rule it rests on: no
    // `endedAt` and an `expiresAt` already past means nobody closed the
    // session, it ran out. The canvas bakes "30 min · expired" into its demo
    // row (MI:7163) without saying how to derive it.
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-09-19T09:30:00Z"))

    try {
      expect(supportDuration(session({ live: false }))).toBe("78 min · expired")
    } finally {
      vi.useRealTimers()
    }
  })

  it("does not say expired for a session somebody closed", () => {
    // The discriminating half. `endedAt` is set, so however long ago the
    // expiry passed, this session was closed and not abandoned — without
    // this, a rule that ignored `endedAt` would pass the test above.
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-09-19T09:30:00Z"))

    try {
      expect(
        supportDuration(
          session({ live: false, endedAt: "2026-09-19T08:34:00Z" })
        )
      ).toBe("22 min")
    } finally {
      vi.useRealTimers()
    }
  })

  it("has a dash for a session with no start at all", () => {
    expect(supportDuration(session({ live: false, startedAt: null }))).toBe("—")
  })
})

describe("supportDurationColor", () => {
  it("is the negative tone for the one session running now", () => {
    expect(supportDurationColor({ live: true })).toBe("var(--neg)")
  })

  it("is quiet for every session that has finished", () => {
    expect(supportDurationColor({ live: false })).toBe("var(--txt3)")
  })
})

import { describe, expect, it } from "vitest"

import {
  activeThisWeekFigure,
  formatGb,
  registrationLabel,
  rollFigure,
  storageFigure,
} from "@/modules/portal/data/overview"
import type { WireInstitutionOverview } from "@/services/institutionOverviewApi"

const wire = (
  over: Partial<WireInstitutionOverview> = {}
): WireInstitutionOverview => ({
  roll: { count: 184206, joinedThisSession: 1240 },
  teachingStaff: 3414,
  coursesInCatalogue: 4182,
  activeThisWeek: 121884,
  mediaStorage: { usedBytes: 9_300_000_000, quotaBytes: 15_000_000_000 },
  registrationCloses: null,
  academicSession: "2026/2027 · First Semester",
  ...over,
})

describe("rollFigure", () => {
  it("groups the count and names the session's joiners", () => {
    expect(rollFigure(wire())).toEqual({
      value: "184,206",
      delta: "+1,240 this session",
    })
  })

  it("drops the delta when the session has no start date", () => {
    // "+0 this session" would assert nobody joined, which is a different
    // claim from not knowing when the session began.
    expect(
      rollFigure(wire({ roll: { count: 12, joinedThisSession: null } })).delta
    ).toBe("")
  })
})

describe("activeThisWeekFigure", () => {
  it("shows the count and its share of the roll", () => {
    expect(activeThisWeekFigure(wire())).toEqual({
      value: "121,884",
      delta: "66% of roll",
    })
  })

  it("says it is unmeasured rather than showing nought", () => {
    // Bundle 34's wording. An institution with no audit trail has not
    // measured this; 0 would say every student stayed away.
    expect(activeThisWeekFigure(wire({ activeThisWeek: null }))).toEqual({
      value: "—",
      delta: "not measured yet",
    })
  })

  it("does not divide by an empty roll", () => {
    const f = activeThisWeekFigure(
      wire({ activeThisWeek: 0, roll: { count: 0, joinedThisSession: 0 } })
    )

    expect(f.value).toBe("0")
    expect(f.delta).toBe("of the roll")
    expect(f.delta).not.toContain("NaN")
  })
})

describe("storageFigure", () => {
  it("reads as the canvas draws it", () => {
    expect(storageFigure(wire())).toMatchObject({
      value: "9.3 GB",
      delta:
        "of the 15 GB file-storage quota · 62% — database quota is separate",
    })
  })

  it("names which of the two quotas the share is of", () => {
    // Bundle 61 t3: the dashboard reports a database limit too, so a bare
    // "of 15 GB · 62%" lets one ceiling be read as the other.
    const delta = storageFigure(wire()).delta

    expect(delta).toContain("file-storage quota")
    expect(delta).toContain("database quota is separate")
  })

  it("says there is no quota rather than dividing by one", () => {
    expect(storageFigure(wire({ mediaStorage: null }))).toEqual({
      value: "—",
      delta: "no quota set",
    })
  })

  it("says it is unmeasured rather than showing nought against the quota", () => {
    // A quota with no sweep behind it. "0 GB · 0%" would assert the school
    // is storing nothing, which is a different claim from not having looked.
    const f = storageFigure(
      wire({ mediaStorage: { usedBytes: null, quotaBytes: 15_000_000_000 } })
    )

    expect(f).toEqual({ value: "—", delta: "not measured yet" })
    expect(f.delta).not.toContain("0%")
    expect(f.value).not.toBe("0 GB")
  })

  it("does not warn on a quota it has taken no reading of", () => {
    // The 85% tint is a share, and there is no share to be 85% of.
    expect(
      storageFigure(
        wire({ mediaStorage: { usedBytes: null, quotaBytes: 10_000 } })
      ).tone
    ).toBeUndefined()
  })

  it("warns only from 85% of the quota", () => {
    const at84 = storageFigure(
      wire({ mediaStorage: { usedBytes: 8_400, quotaBytes: 10_000 } })
    )
    const at85 = storageFigure(
      wire({ mediaStorage: { usedBytes: 8_500, quotaBytes: 10_000 } })
    )

    expect(at84.tone).toBeUndefined()
    expect(at85.tone).toBe("warn")
  })
})

describe("formatGb", () => {
  it("uses one decimal, as the canvas does", () => {
    expect(formatGb(9_300_000_000)).toBe("9.3 GB")
    // The canvas writes the quota as "15 GB", not "15.0 GB".
    expect(formatGb(15_000_000_000)).toBe("15 GB")
    expect(formatGb(0)).toBe("0 GB")
  })
})

describe("registrationLabel", () => {
  // Thursday 3 September 2026, 10:00 WAT.
  const THU_3_SEP = new Date("2026-09-03T09:00:00Z")

  it("names the weekday inside the coming week, as the canvas draws it", () => {
    expect(registrationLabel("2026-09-04", THU_3_SEP)).toBe("Friday")
    expect(registrationLabel("2026-09-09", THU_3_SEP)).toBe("Wednesday")
  })

  it("dates it beyond the week, where a weekday alone is ambiguous", () => {
    // The weekday form, README bundle 63: three letters, no comma, day first.
    expect(registrationLabel("2026-09-25", THU_3_SEP)).toBe("Fri 25 Sep")
    expect(registrationLabel("2026-10-01", THU_3_SEP)).toBe("Thu 1 Oct")
  })

  it("counts the week from Lagos's today, not the browser's", () => {
    // 23:30Z on Wednesday the 9th is 00:30 on Thursday the 10th in Lagos —
    // still the 9th in Los Angeles, where Wednesday the 16th is seven days
    // off and would be dated.
    expect(
      registrationLabel("2026-09-16", new Date("2026-09-09T23:30:00Z"))
    ).toBe("Wednesday")
    // 22:30Z on Thursday the 3rd is still the 3rd in Lagos — already the 4th
    // in Tokyo, where Thursday the 10th is six days off and would not be.
    expect(
      registrationLabel("2026-09-10", new Date("2026-09-03T22:30:00Z"))
    ).toBe("Thu 10 Sep")
  })
})

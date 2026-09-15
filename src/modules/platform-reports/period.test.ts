import { describe, expect, it } from "vitest"

import { defaultPeriod, formatPeriod } from "@/modules/platform-reports/period"

/**
 * The report runs table's period column (bundle 63 ruling 8: console dates
 * are day first, on the Lagos calendar). The API sends periods as bare ISO
 * days. Run under TZ=America/Los_Angeles, TZ=Asia/Tokyo and TZ=Africa/Lagos —
 * a browser-zone reading puts a Los Angeles reader's 1st on the 31st.
 */
describe("formatPeriod", () => {
  it("collapses a range inside one month to that month, day first", () => {
    expect(formatPeriod("2026-08-01", "2026-08-25")).toBe("1–25 Aug")
  })

  it("drops the repeated year from a range inside one year", () => {
    expect(formatPeriod("2026-07-01", "2026-08-20")).toBe("1 Jul – 20 Aug")
  })

  it("names months and years for a range across years", () => {
    expect(formatPeriod("2025-12-01", "2026-01-31")).toBe("Dec 2025 – Jan 2026")
  })

  it('spells September "Sep", never "Sept"', () => {
    expect(formatPeriod("2026-09-01", "2026-09-30")).toBe("1–30 Sep")
  })

  it("reads an instant on its Lagos day", () => {
    // 23:30Z on 31 July is 00:30 WAT on 1 August.
    expect(formatPeriod("2026-07-31T23:30:00Z", "2026-08-14T12:00:00Z")).toBe(
      "1–14 Aug"
    )
  })

  it("is a dash when either end is missing or unreadable", () => {
    expect(formatPeriod(null, "2026-08-25")).toBe("—")
    expect(formatPeriod("2026-08-01", null)).toBe("—")
    expect(formatPeriod("soon", "2026-08-25")).toBe("—")
  })
})

describe("defaultPeriod", () => {
  // The generate dialog's default: the month up to today, where today is
  // Lagos's day (bundle 60). Run under the three zones — a UTC or
  // browser-zone reading names yesterday in the hour after Lagos midnight.
  it("ends on today's Lagos day in the hour after Lagos midnight", () => {
    // 23:30Z on 13 September is 00:30 WAT on 14 September.
    expect(defaultPeriod(new Date("2026-09-13T23:30:00Z"))).toEqual({
      start: "2026-08-14",
      end: "2026-09-14",
    })
  })

  it("starts the same day a month earlier", () => {
    expect(defaultPeriod(new Date("2026-09-13T14:30:00Z"))).toEqual({
      start: "2026-08-13",
      end: "2026-09-13",
    })
  })

  it("reaches back across a year", () => {
    expect(defaultPeriod(new Date("2026-01-13T14:30:00Z"))).toEqual({
      start: "2025-12-13",
      end: "2026-01-13",
    })
  })
})

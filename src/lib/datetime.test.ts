import { describe, expect, it } from "vitest"

import * as calendar from "@/modules/portal/data/calendar"
import {
  clockSecondsWat,
  datetimeLocalWat,
  dayOfMonthWat,
  dayYearTimeWat,
  dayYearWat,
  instantFromDatetimeLocalWat,
  isTodayWat,
  isoDay,
  monthWat,
} from "@/lib/datetime"
import * as datetime from "@/lib/datetime"

/**
 * The console's share of the one date format (bundle 63 ruling 8). The
 * formats that began in the portal's calendar are tested there, through the
 * re-export; these are the forms the console needs on top.
 *
 * Every clock here is an instant — a "…Z" string — so each expectation holds
 * whatever zone the suite runs in. Run it under TZ=America/Los_Angeles,
 * TZ=Asia/Tokyo and TZ=Africa/Lagos: the first two sit either side of Lagos,
 * which is where a browser-zone reading gives itself away.
 */

// Sunday 13 September 2026, 15:30 WAT.
const NOW = new Date("2026-09-13T14:30:00Z")

describe("the move out of the portal calendar", () => {
  it("re-exports every formatter the calendar exported, as the same function", () => {
    const moved = [
      "MONTHS_SHORT",
      "addDays",
      "clockWat",
      "dayTimeWat",
      "dayWat",
      "daysFromToday",
      "fmtDay",
      "fmtDayYear",
      "hourWat",
      "instantWat",
      "relDayTimeWat",
      "todayWat",
      "watDay",
      "weekdayDay",
      "weekdayDayTimeWat",
      "weekdayDayWat",
      "weekdayOf",
    ] as const

    for (const name of moved) {
      expect(calendar[name], name).toBe(datetime[name])
    }
  })
})

describe("dayYearWat", () => {
  it('draws an instant as "11 Sep 2025" in Lagos, in every zone', () => {
    expect(dayYearWat("2025-09-11T09:00:00Z")).toBe("11 Sep 2025")
  })

  it("puts a late-evening instant on its Lagos day, and year", () => {
    // 23:30Z on New Year's Eve is 00:30 WAT on 1 January.
    expect(dayYearWat("2025-12-31T23:30:00Z")).toBe("1 Jan 2026")
  })

  it("reads a bare ISO day as that same day", () => {
    expect(dayYearWat("2026-09-30")).toBe("30 Sep 2026")
    expect(dayYearWat("2026-01-01")).toBe("1 Jan 2026")
  })

  it("is empty for an instant it cannot read", () => {
    expect(dayYearWat("not a date")).toBe("")
  })
})

describe("dayYearTimeWat", () => {
  it('draws an instant as "28 Aug 2026 · 14:32" in Lagos, in every zone', () => {
    expect(dayYearTimeWat("2026-08-28T13:32:00Z")).toBe("28 Aug 2026 · 14:32")
  })

  it("takes a Date as well as a string", () => {
    expect(dayYearTimeWat(new Date("2026-08-28T13:32:00Z"))).toBe(
      "28 Aug 2026 · 14:32"
    )
  })

  it("is empty for an instant it cannot read", () => {
    expect(dayYearTimeWat("")).toBe("")
  })
})

describe("clockSecondsWat", () => {
  it('draws the Lagos wall clock to the second: "22:22:10"', () => {
    expect(clockSecondsWat("2026-08-24T21:22:10Z")).toBe("22:22:10")
  })

  it("pads every part to two digits", () => {
    expect(clockSecondsWat("2026-08-24T23:05:07Z")).toBe("00:05:07")
  })

  it("is empty for an instant it cannot read", () => {
    expect(clockSecondsWat("never")).toBe("")
  })
})

describe("monthWat", () => {
  it('is "Sep", never "Sept", in every zone', () => {
    expect(monthWat("2026-09-13T12:00:00Z")).toBe("Sep")
  })

  it("names the Lagos month at the turn of a month", () => {
    // 23:30Z on 31 August is 00:30 WAT on 1 September.
    expect(monthWat("2026-08-31T23:30:00Z")).toBe("Sep")
  })

  it("reads a bare ISO day on its own month", () => {
    expect(monthWat("2026-09-01")).toBe("Sep")
  })

  it("is empty for an instant it cannot read", () => {
    expect(monthWat("")).toBe("")
  })
})

describe("dayOfMonthWat", () => {
  it("is the Lagos date, without a leading zero", () => {
    expect(dayOfMonthWat("2026-09-03T12:00:00Z")).toBe("3")
  })

  it("reads a bare ISO day on its own date, not the day before", () => {
    expect(dayOfMonthWat("2026-09-13")).toBe("13")
  })

  it("puts a late-evening instant on its Lagos date", () => {
    expect(dayOfMonthWat("2026-09-12T23:30:00Z")).toBe("13")
  })

  it("is empty for an instant it cannot read", () => {
    expect(dayOfMonthWat("x")).toBe("")
  })
})

describe("isTodayWat", () => {
  it("is true for an instant on today's Lagos day", () => {
    expect(isTodayWat("2026-09-13T08:00:00Z", NOW)).toBe(true)
  })

  it("follows Lagos midnight, not the browser's", () => {
    // 23:30Z on the 12th is 00:30 WAT on the 13th — today in Lagos.
    expect(isTodayWat("2026-09-12T23:30:00Z", NOW)).toBe(true)
    // 22:30Z on the 12th is 23:30 WAT on the 12th — yesterday in Lagos.
    expect(isTodayWat("2026-09-12T22:30:00Z", NOW)).toBe(false)
  })

  it("is false for an instant it cannot read", () => {
    expect(isTodayWat("", NOW)).toBe(false)
  })
})

describe("isoDay", () => {
  it("builds a zero-padded ISO day, the month counted from 0", () => {
    expect(isoDay(2026, 8, 3)).toBe("2026-09-03")
  })
})

describe("instantFromDatetimeLocalWat", () => {
  // A console picker's typed time is a WAT wall clock (bundle 63 ruling 8),
  // so it is the same instant whatever zone the operator's browser is in. A
  // browser-zone reading gives itself away under TZ=Asia/Tokyo, where typed
  // 02:00 would be 17:00Z the day before, and under TZ=America/Los_Angeles.
  it("reads typed 02:00 on 14 Sep as 01:00Z, in every zone", () => {
    expect(instantFromDatetimeLocalWat("2026-09-14T02:00")).toBe(
      "2026-09-14T01:00:00.000Z"
    )
  })

  it("puts an early WAT hour on the UTC day before", () => {
    expect(instantFromDatetimeLocalWat("2026-09-14T00:30")).toBe(
      "2026-09-13T23:30:00.000Z"
    )
  })

  it("drops the seconds a control may carry", () => {
    expect(instantFromDatetimeLocalWat("2026-09-14T02:00:45")).toBe(
      "2026-09-14T01:00:00.000Z"
    )
    expect(instantFromDatetimeLocalWat("2026-09-14T02:00:45.123")).toBe(
      "2026-09-14T01:00:00.000Z"
    )
  })

  it("is null for an empty or unreadable value, or a day that never was", () => {
    expect(instantFromDatetimeLocalWat("")).toBeNull()
    expect(instantFromDatetimeLocalWat("2026-09-14")).toBeNull()
    expect(instantFromDatetimeLocalWat("2026-09-14 02:00")).toBeNull()
    expect(instantFromDatetimeLocalWat("2026-02-30T02:00")).toBeNull()
    expect(instantFromDatetimeLocalWat("2026-09-14T24:00")).toBeNull()
  })
})

describe("datetimeLocalWat", () => {
  it("holds a saved instant as the WAT wall clock, in every zone", () => {
    expect(datetimeLocalWat("2026-09-14T01:00:00.000Z")).toBe(
      "2026-09-14T02:00"
    )
  })

  it("moves a late-UTC instant onto its Lagos day", () => {
    expect(datetimeLocalWat("2026-09-13T23:30:00Z")).toBe("2026-09-14T00:30")
  })

  it("reads a zone-less database date-time as the UTC it was stored in", () => {
    expect(datetimeLocalWat("2026-09-14 01:00:00")).toBe("2026-09-14T02:00")
  })

  it("comes back to the instant it was read from", () => {
    const saved = "2026-12-31T23:15:00.000Z"

    expect(instantFromDatetimeLocalWat(datetimeLocalWat(saved))).toBe(saved)
  })

  it("is empty for an instant it cannot read", () => {
    expect(datetimeLocalWat("soon")).toBe("")
  })
})

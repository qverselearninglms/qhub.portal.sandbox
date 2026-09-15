import { afterEach, describe, expect, it, vi } from "vitest"

import {
  type CalDay,
  addDays,
  calDays,
  calLabel,
  clockWat,
  dayTimeWat,
  daysFromToday,
  dayWat,
  endOfDayWat,
  fmtDay,
  fmtDayYear,
  hourWat,
  instantWat,
  monNext,
  monPrev,
  relDayTimeWat,
  timePastWat,
  todayWat,
  watDay,
  weekdayDay,
  weekdayDayTimeWat,
  weekdayDayWat,
  weekdayOf,
} from "@/modules/portal/data/calendar"

/**
 * Every clock here is an instant — a "…Z" string — because "today" is the
 * Lagos calendar day, not the viewer's (bundle 60). An instant is the same
 * moment on any machine, so each expectation holds whatever zone the suite
 * runs in. Run it under TZ=America/Los_Angeles, TZ=Asia/Tokyo and
 * TZ=Africa/Lagos: the first two sit either side of Lagos, which is where a
 * browser-day reading gives itself away.
 */

// Sunday 13 September 2026, 15:30 WAT — so "today" is not a midnight.
const NOW = new Date("2026-09-13T14:30:00Z")

const noop = () => {}

/** How many Monday-first padding cells open the grid. */
function pads(days: CalDay[]): number {
  return days.filter((c) => c.n === "").length
}

/** The real days of the grid, padding dropped. */
function real(days: CalDay[]): CalDay[] {
  return days.filter((c) => c.n !== "")
}

/** The cell for day `d`. */
function cell(days: CalDay[], d: number): CalDay {
  const found = days.find((c) => c.n === String(d))

  if (found === undefined) throw new Error(`no cell for day ${d}`)

  return found
}

afterEach(() => {
  vi.useRealTimers()
})

describe("calDays", () => {
  it("pads Monday-first from the real weekday of the 1st", () => {
    // September 2026 opens on a Tuesday: one blank before the 1st.
    const sep = calDays(0, null, noop, NOW)
    expect(pads(sep)).toBe(1)
    expect(sep[1]!.n).toBe("1")

    // November 2026 opens on a Sunday — the last column of a Monday-first
    // week, so six blanks.
    const nov = calDays(2, null, noop, NOW)
    expect(pads(nov)).toBe(6)
    expect(nov.slice(0, 6).every((c) => c.n === "")).toBe(true)
    expect(nov[6]!.n).toBe("1")

    // February 2027 opens on a Monday: none.
    const feb = calDays(5, null, noop, NOW)
    expect(pads(feb)).toBe(0)
    expect(feb[0]!.n).toBe("1")
  })

  it("draws a padding cell as nothing, with nothing to press", () => {
    const pick = vi.fn()
    const blank = calDays(2, null, pick, NOW)[0]!

    expect(blank).toMatchObject({
      n: "",
      color: "transparent",
      bg: "transparent",
      weight: 400,
      cursor: "default",
    })

    blank.onClick()
    expect(pick).not.toHaveBeenCalled()
  })

  it("gives each month its real length, and February 2028 its leap day", () => {
    expect(real(calDays(0, null, noop, NOW))).toHaveLength(30) // Sep 2026
    expect(real(calDays(3, null, noop, NOW))).toHaveLength(31) // Dec 2026
    expect(real(calDays(5, null, noop, NOW))).toHaveLength(28) // Feb 2027

    // Four months on from October 2027.
    const feb2028 = calDays(4, null, noop, new Date("2027-10-01T08:00:00Z"))
    expect(real(feb2028)).toHaveLength(29)
    expect(real(feb2028).map((c) => c.n)).toEqual(
      Array.from({ length: 29 }, (_, i) => String(i + 1))
    )
    // 1 February 2028 is a Tuesday.
    expect(pads(feb2028)).toBe(1)
  })

  it("crosses the year: December's next month is January of the next", () => {
    const december = new Date("2026-12-20T08:00:00Z")
    const pick = vi.fn()
    const jan = calDays(1, null, pick, december)

    // 1 January 2027 is a Friday.
    expect(pads(jan)).toBe(4)
    expect(real(jan)).toHaveLength(31)

    cell(jan, 5).onClick()
    expect(pick).toHaveBeenCalledWith("2027-01-05")
  })

  it("mutes a past day and gives it no handler", () => {
    const pick = vi.fn()
    const days = calDays(0, null, pick, NOW)

    for (const d of [1, 12]) {
      expect(cell(days, d)).toMatchObject({
        color: "var(--txt4)",
        bg: "transparent",
        weight: 400,
        cursor: "default",
      })
      cell(days, d).onClick()
    }

    expect(pick).not.toHaveBeenCalled()
  })

  it("accents today, which can still be picked all day", () => {
    const pick = vi.fn()
    const days = calDays(0, null, pick, NOW)

    expect(cell(days, 13)).toMatchObject({
      color: "var(--accent)",
      bg: "transparent",
      weight: 600,
      cursor: "pointer",
    })

    cell(days, 13).onClick()
    expect(pick).toHaveBeenCalledWith("2026-09-13")

    // 23:59 WAT is still today, not past.
    const late = calDays(0, null, noop, new Date("2026-09-13T22:59:00Z"))
    expect(cell(late, 13).color).toBe("var(--accent)")
  })

  it("turns the day at Lagos midnight, not the browser's", () => {
    // 23:30Z is 00:30 on the 14th in Lagos — and still the afternoon of the
    // 13th in Los Angeles, where a browser-day grid keeps the 13th pickable.
    const pastMidnight = calDays(
      0,
      null,
      noop,
      new Date("2026-09-13T23:30:00Z")
    )

    expect(cell(pastMidnight, 13)).toMatchObject({
      color: "var(--txt4)",
      cursor: "default",
    })
    expect(cell(pastMidnight, 14)).toMatchObject({
      color: "var(--accent)",
      weight: 600,
    })

    // 22:30Z is 23:30 on the 13th in Lagos — and already the morning of the
    // 14th in Tokyo, where a browser-day grid mutes the 13th too early.
    const beforeMidnight = calDays(
      0,
      null,
      noop,
      new Date("2026-09-13T22:30:00Z")
    )

    expect(cell(beforeMidnight, 13)).toMatchObject({
      color: "var(--accent)",
      cursor: "pointer",
    })
    expect(cell(beforeMidnight, 14).color).toBe("var(--txt2)")
  })

  it("opens on Lagos's month at the turn of a month", () => {
    // 1 October 00:30 in Lagos; still 30 September in Los Angeles.
    const october = calDays(0, null, noop, new Date("2026-09-30T23:30:00Z"))
    expect(real(october)).toHaveLength(31)
    expect(cell(october, 1).color).toBe("var(--accent)")

    // 30 September 17:30 in Lagos; already 1 October 01:30 in Tokyo.
    const september = calDays(0, null, noop, new Date("2026-09-30T16:30:00Z"))
    expect(real(september)).toHaveLength(30)
    expect(cell(september, 30).color).toBe("var(--accent)")
  })

  it("fills the selected day in accent, over today's own accent", () => {
    const days = calDays(0, "2026-09-20", noop, NOW)

    expect(cell(days, 20)).toMatchObject({
      color: "#fff",
      bg: "var(--accent)",
      weight: 600,
      cursor: "pointer",
    })

    expect(cell(calDays(0, "2026-09-13", noop, NOW), 13)).toMatchObject({
      color: "#fff",
      bg: "var(--accent)",
      weight: 600,
    })
  })

  it("draws every other future day plain", () => {
    expect(cell(calDays(0, "2026-09-20", noop, NOW), 21)).toMatchObject({
      color: "var(--txt2)",
      bg: "transparent",
      weight: 400,
      cursor: "pointer",
    })
  })

  it('selects nothing when nothing is picked, as "" or null', () => {
    for (const sel of ["", null]) {
      const days = real(calDays(0, sel, noop, NOW))
      expect(days.some((c) => c.bg !== "transparent")).toBe(false)
    }
  })

  it("holds the selection as a zero-padded ISO day, both ways", () => {
    const pick = vi.fn()

    cell(calDays(1, null, pick, NOW), 5).onClick()
    expect(pick).toHaveBeenCalledWith("2026-10-05")

    // The same string is what marks the cell selected again.
    expect(cell(calDays(1, "2026-10-05", noop, NOW), 5).bg).toBe(
      "var(--accent)"
    )
    // A same-numbered day in another month is not it.
    expect(cell(calDays(0, "2026-10-05", noop, NOW), 5).bg).toBe("transparent")
  })

  it("reads the real clock when no day is given", () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(NOW)

    const snapshot = (days: CalDay[]) =>
      days.map(({ n, color, bg, weight, cursor }) => ({
        n,
        color,
        bg,
        weight,
        cursor,
      }))

    expect(snapshot(calDays(0, "2026-09-20", noop))).toEqual(
      snapshot(calDays(0, "2026-09-20", noop, NOW))
    )
  })
})

describe("calLabel", () => {
  it("names the month in full, uppercased, with its year", () => {
    expect(calLabel(0, NOW)).toBe("SEPTEMBER 2026")
    expect(calLabel(3, NOW)).toBe("DECEMBER 2026")
  })

  it("spells every month out itself", () => {
    expect(
      Array.from({ length: 12 }, (_, i) =>
        calLabel(i, new Date("2027-01-10T12:00:00Z"))
      )
    ).toEqual([
      "JANUARY 2027",
      "FEBRUARY 2027",
      "MARCH 2027",
      "APRIL 2027",
      "MAY 2027",
      "JUNE 2027",
      "JULY 2027",
      "AUGUST 2027",
      "SEPTEMBER 2027",
      "OCTOBER 2027",
      "NOVEMBER 2027",
      "DECEMBER 2027",
    ])
  })

  it("crosses the year with the grid", () => {
    const december = new Date("2026-12-20T08:00:00Z")

    expect(calLabel(0, december)).toBe("DECEMBER 2026")
    expect(calLabel(1, december)).toBe("JANUARY 2027")
    expect(calLabel(11, december)).toBe("NOVEMBER 2027")
  })

  it("names Lagos's month at the turn of a month", () => {
    expect(calLabel(0, new Date("2026-09-30T23:30:00Z"))).toBe("OCTOBER 2026")
    expect(calLabel(0, new Date("2026-12-31T23:30:00Z"))).toBe("JANUARY 2027")
    // 17:30 on 30 September in Lagos is already 1 October in Tokyo.
    expect(calLabel(0, new Date("2026-09-30T16:30:00Z"))).toBe("SEPTEMBER 2026")
  })

  it("reads the real clock when no day is given", () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(NOW)

    expect(calLabel(1)).toBe(calLabel(1, NOW))
  })
})

describe("monPrev / monNext", () => {
  it("never goes back before the current month", () => {
    expect(monPrev(3)).toBe(2)
    expect(monPrev(1)).toBe(0)
    expect(monPrev(0)).toBe(0)
  })

  it("stops at the current month plus eleven", () => {
    expect(monNext(0)).toBe(1)
    expect(monNext(10)).toBe(11)
    expect(monNext(11)).toBe(11)
  })
})

describe("fmtDay", () => {
  it('is "13 Sep" — day first, never "Sept" — in every zone', () => {
    // The ruled string itself (README bundle 60, DATES), not a formatter's
    // output: en-GB's ICU gives "13 Sept".
    expect(fmtDay("2026-09-13")).toBe("13 Sep")
  })

  it("reads the ISO month and day without zero padding in the result", () => {
    expect(fmtDay("2027-01-05")).toBe("5 Jan")
    expect(fmtDay("2026-12-31")).toBe("31 Dec")
    expect(fmtDay("2028-02-29")).toBe("29 Feb")
  })

  it("names every month by its three letters", () => {
    expect(
      Array.from({ length: 12 }, (_, i) =>
        fmtDay(`2027-${String(i + 1).padStart(2, "0")}-01`)
      )
    ).toEqual([
      "1 Jan",
      "1 Feb",
      "1 Mar",
      "1 Apr",
      "1 May",
      "1 Jun",
      "1 Jul",
      "1 Aug",
      "1 Sep",
      "1 Oct",
      "1 Nov",
      "1 Dec",
    ])
  })

  it("is empty for a day it cannot read", () => {
    expect(fmtDay("")).toBe("")
    expect(fmtDay("Sep 13")).toBe("")
  })

  it("is empty for a day the month never had, rather than rolling over", () => {
    // Rolled over, "2026-02-30" would read "2 Mar" — a date nobody stored.
    expect(fmtDay("2026-02-30")).toBe("")
    expect(fmtDay("2026-09-31")).toBe("")
    expect(fmtDay("2026-13-01")).toBe("")
    expect(fmtDay("2026-09-00")).toBe("")
  })
})

describe("weekdayDay", () => {
  it('is "Fri 11 Sep" — three letters, no comma, day first', () => {
    // The weekday form itself (README bundle 63).
    expect(weekdayDay("2026-09-11")).toBe("Fri 11 Sep")
    expect(weekdayDay("2026-09-04")).toBe("Fri 4 Sep")
  })

  it("names every weekday by its three letters, Sunday to Saturday", () => {
    expect(
      Array.from({ length: 7 }, (_, i) => weekdayDay(`2026-09-${13 + i}`))
    ).toEqual([
      "Sun 13 Sep",
      "Mon 14 Sep",
      "Tue 15 Sep",
      "Wed 16 Sep",
      "Thu 17 Sep",
      "Fri 18 Sep",
      "Sat 19 Sep",
    ])
  })

  it("crosses the year, and the leap day", () => {
    expect(weekdayDay("2027-01-01")).toBe("Fri 1 Jan")
    expect(weekdayDay("2028-02-29")).toBe("Tue 29 Feb")
  })

  it("is empty for a day it cannot read or the month never had", () => {
    expect(weekdayDay("")).toBe("")
    expect(weekdayDay("Fri 11 Sep")).toBe("")
    expect(weekdayDay("2026-02-30")).toBe("")
  })
})

describe("fmtDayYear", () => {
  it('is "11 Sep 2025" — day first, the year last, no comma', () => {
    // The with-year form (README bundle 63), never "Sep 11, 2025".
    expect(fmtDayYear("2025-09-11")).toBe("11 Sep 2025")
    expect(fmtDayYear("2025-10-02")).toBe("2 Oct 2025")
    expect(fmtDayYear("2027-01-01")).toBe("1 Jan 2027")
  })

  it("is empty for a day it cannot read or the month never had", () => {
    expect(fmtDayYear("")).toBe("")
    expect(fmtDayYear("2025")).toBe("")
    expect(fmtDayYear("2025-02-29")).toBe("")
  })
})

describe("daysFromToday", () => {
  it("is 0 for today, whatever the hour in Lagos", () => {
    expect(daysFromToday("2026-09-13", NOW)).toBe(0)
    expect(daysFromToday("2026-09-13", new Date("2026-09-12T23:00:00Z"))).toBe(
      0
    )
    expect(daysFromToday("2026-09-13", new Date("2026-09-13T22:59:00Z"))).toBe(
      0
    )
  })

  it("counts whole days forward, and back", () => {
    expect(daysFromToday("2026-09-14", NOW)).toBe(1)
    expect(daysFromToday("2026-09-20", NOW)).toBe(7)
    expect(daysFromToday("2026-09-12", NOW)).toBe(-1)
  })

  it("counts from Lagos's today at the WAT midnight edge", () => {
    // 00:30 on the 14th in Lagos: the 14th is today, whatever the browser.
    const edge = new Date("2026-09-13T23:30:00Z")

    expect(daysFromToday("2026-09-14", edge)).toBe(0)
    expect(daysFromToday("2026-09-20", edge)).toBe(6)
  })

  it("crosses the year", () => {
    expect(daysFromToday("2027-01-01", new Date("2026-12-31T22:00:00Z"))).toBe(
      1
    )
  })

  it("stays whole across a daylight-saving change in the viewer's zone", () => {
    // In Los Angeles, 14 March 2027 is 23 hours long and 1 November 2026 is
    // 25. Lagos has neither, and the count is Lagos's.
    expect(daysFromToday("2027-03-15", new Date("2027-03-13T09:00:00Z"))).toBe(
      2
    )
    expect(daysFromToday("2026-11-02", new Date("2026-10-31T09:00:00Z"))).toBe(
      2
    )
  })

  it("reads the real clock when no day is given", () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(NOW)

    expect(daysFromToday("2026-09-20")).toBe(7)
  })
})

describe("todayWat / watDay", () => {
  it("is Lagos's calendar day, not the browser's", () => {
    expect(todayWat(NOW)).toBe("2026-09-13")
    expect(todayWat(new Date("2026-09-13T22:59:00Z"))).toBe("2026-09-13")
    expect(todayWat(new Date("2026-09-13T23:00:00Z"))).toBe("2026-09-14")
    expect(todayWat(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01")
  })

  it("reads a stored instant onto its Lagos day", () => {
    expect(watDay("2026-09-20T22:59:00.000Z")).toBe("2026-09-20")
    expect(watDay("2026-09-19T23:30:00.000000Z")).toBe("2026-09-20")
  })

  it("is empty for an instant it cannot read", () => {
    expect(watDay("nonsense")).toBe("")
  })
})

describe("addDays / weekdayOf", () => {
  it("steps whole calendar days, across a month and a year", () => {
    expect(addDays("2026-09-13", 1)).toBe("2026-09-14")
    expect(addDays("2026-09-13", -1)).toBe("2026-09-12")
    expect(addDays("2026-09-30", 1)).toBe("2026-10-01")
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31")
  })

  it("counts the weekday as Date#getDay does, Sunday first", () => {
    expect(weekdayOf("2026-09-13")).toBe(0) // Sunday
    expect(weekdayOf("2026-09-18")).toBe(5) // Friday
  })
})

describe("dayWat / clockWat / dayTimeWat", () => {
  it('draws an instant as "13 Sep · 10:00" in Lagos, in every zone', () => {
    // The ruled form (README bundle 60, DATES).
    expect(dayTimeWat("2026-09-13T09:00:00.000Z")).toBe("13 Sep · 10:00")
    expect(dayWat("2026-09-13T09:00:00.000Z")).toBe("13 Sep")
    expect(clockWat("2026-09-13T09:00:00.000Z")).toBe("10:00")
  })

  it("puts a late-evening instant on its Lagos day", () => {
    // 23:59 WAT — the next morning in Tokyo, the afternoon in Los Angeles.
    expect(dayTimeWat("2026-09-20T22:59:00.000Z")).toBe("20 Sep · 23:59")
    // 00:30 WAT — still the day before in UTC and in Los Angeles.
    expect(dayTimeWat("2026-09-19T23:30:00Z")).toBe("20 Sep · 00:30")
  })

  it("takes a Date as well as a string", () => {
    expect(dayTimeWat(new Date("2026-08-26T09:00:00Z"))).toBe("26 Aug · 10:00")
  })

  it("reads a zone-less database date-time as the UTC it was stored in", () => {
    // What a raw DATETIME column sends. A browser would read it as its own
    // local time: 27 Aug in Lagos and Tokyo, but 28 Aug in Los Angeles.
    expect(watDay("2026-08-27 23:30:00")).toBe("2026-08-28")
    expect(dayTimeWat("2026-08-27 23:30:00")).toBe("28 Aug · 00:30")
    expect(dayTimeWat("2026-08-27T23:30:00")).toBe("28 Aug · 00:30")
    expect(dayTimeWat("2026-08-27 23:30:00.000000")).toBe("28 Aug · 00:30")
    expect(dayTimeWat("2026-08-27 23:30")).toBe("28 Aug · 00:30")
  })

  it("leaves an instant that states its zone as it is", () => {
    expect(dayTimeWat("2026-08-27T23:30:00+01:00")).toBe("27 Aug · 23:30")
    // A calendar day alone is not a date-time, and stays as it was read.
    expect(watDay("2026-08-27")).toBe("2026-08-27")
  })

  it("is empty for an instant it cannot read", () => {
    expect(dayWat("nonsense")).toBe("")
    expect(clockWat("nonsense")).toBe("")
    expect(dayTimeWat("nonsense")).toBe("")
  })
})

describe("weekdayDayWat / weekdayDayTimeWat", () => {
  it('draws an instant as "Fri 11 Sep · 23:59" in Lagos, in every zone', () => {
    // 22:59Z is 23:59 on Friday the 11th in Lagos — already Saturday in
    // Tokyo, still Friday afternoon in Los Angeles.
    expect(weekdayDayTimeWat("2026-09-11T22:59:00.000Z")).toBe(
      "Fri 11 Sep · 23:59"
    )
    expect(weekdayDayWat("2026-09-11T22:59:00.000Z")).toBe("Fri 11 Sep")
  })

  it("names Lagos's weekday at the WAT midnight edge", () => {
    // 23:30Z on Thursday the 10th is 00:30 on Friday the 11th in Lagos —
    // still Thursday in UTC and in Los Angeles.
    expect(weekdayDayTimeWat("2026-09-10T23:30:00Z")).toBe("Fri 11 Sep · 00:30")
    expect(weekdayDayWat(new Date("2026-09-10T23:30:00Z"))).toBe("Fri 11 Sep")
  })

  it("is empty for an instant it cannot read", () => {
    expect(weekdayDayWat("nonsense")).toBe("")
    expect(weekdayDayTimeWat("nonsense")).toBe("")
  })
})

describe("relDayTimeWat", () => {
  it('puts the separator after a relative day: "Today · 08:00"', () => {
    // README bundle 63: relative forms take the separator.
    expect(relDayTimeWat("2026-09-13T07:00:00Z", NOW)).toBe("Today · 08:00")
    expect(relDayTimeWat("2026-09-12T13:20:00Z", NOW)).toBe("Yesterday · 14:20")
  })

  it('dates any other day with its time: "28 Aug · 15:02"', () => {
    expect(relDayTimeWat("2026-08-28T14:02:00Z", NOW)).toBe("28 Aug · 15:02")
    expect(relDayTimeWat("2026-09-11T09:00:00Z", NOW)).toBe("11 Sep · 10:00")
    // Tomorrow is not a form this names — a later day is dated.
    expect(relDayTimeWat("2026-09-14T09:00:00Z", NOW)).toBe("14 Sep · 10:00")
  })

  it("reads today, yesterday and the clock in Lagos, in every zone", () => {
    // 23:30Z on the 12th is 00:30 on the 13th in Lagos — today there, and
    // still the 12th in Los Angeles.
    expect(relDayTimeWat("2026-09-12T23:30:00Z", NOW)).toBe("Today · 00:30")
    // At 00:30 on the 14th in Lagos (still the 13th in Los Angeles), 23:00
    // WAT on the 13th is yesterday.
    expect(
      relDayTimeWat("2026-09-13T22:00:00Z", new Date("2026-09-13T23:30:00Z"))
    ).toBe("Yesterday · 23:00")
    // At 23:30 WAT on the 13th Tokyo is already on the 14th, where 09:00 WAT
    // on the 13th would be yesterday.
    expect(
      relDayTimeWat("2026-09-13T08:00:00Z", new Date("2026-09-13T22:30:00Z"))
    ).toBe("Today · 09:00")
  })

  it("crosses a month and a year for yesterday", () => {
    expect(
      relDayTimeWat("2026-12-31T22:45:00Z", new Date("2027-01-01T08:00:00Z"))
    ).toBe("Yesterday · 23:45")
  })

  it("takes a Date as well as a string", () => {
    expect(relDayTimeWat(new Date("2026-09-13T07:00:00Z"), NOW)).toBe(
      "Today · 08:00"
    )
  })

  it("reads the real clock when no day is given", () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(NOW)

    expect(relDayTimeWat("2026-09-12T13:20:00Z")).toBe("Yesterday · 14:20")
  })

  it("is empty for an instant it cannot read", () => {
    expect(relDayTimeWat("nonsense", NOW)).toBe("")
  })
})

describe("hourWat", () => {
  it("is the hour on Lagos's clock, 0 to 23, in every zone", () => {
    expect(hourWat("2026-09-13T09:00:00Z")).toBe(10)
    expect(hourWat(new Date("2026-09-13T22:59:00Z"))).toBe(23)
    // 23:30Z is 00:30 the next day in Lagos.
    expect(hourWat("2026-09-13T23:30:00Z")).toBe(0)
  })

  it("is null for an instant it cannot read", () => {
    expect(hourWat("nonsense")).toBeNull()
    expect(hourWat(new Date(Number.NaN))).toBeNull()
  })
})

describe("timePastWat", () => {
  // 11:30 WAT on 13 September.
  const MORNING = new Date("2026-09-13T10:30:00Z")

  it("is true for a WAT hour today that has gone by", () => {
    expect(timePastWat("2026-09-13", "08:00", MORNING)).toBe(true)
    expect(timePastWat("2026-09-13", "10:00", MORNING)).toBe(true)
  })

  it("is false for an hour still ahead today, and for any later day", () => {
    expect(timePastWat("2026-09-13", "12:00", MORNING)).toBe(false)
    expect(timePastWat("2026-09-14", "08:00", MORNING)).toBe(false)
  })

  it("is false at the exact minute, which has not gone by yet", () => {
    expect(
      timePastWat("2026-09-13", "10:00", new Date("2026-09-13T09:00:00Z"))
    ).toBe(false)
    expect(
      timePastWat("2026-09-13", "10:00", new Date("2026-09-13T09:00:01Z"))
    ).toBe(true)
  })

  it("reads the hour in WAT, not the browser's zone", () => {
    // 09:30Z is 10:30 in Lagos: 10:00 WAT has passed, whatever the browser's
    // own clock says.
    expect(
      timePastWat("2026-09-13", "10:00", new Date("2026-09-13T09:30:00Z"))
    ).toBe(true)
    expect(
      timePastWat("2026-09-13", "12:00", new Date("2026-09-13T09:30:00Z"))
    ).toBe(false)
  })

  it("never calls a time it cannot read past", () => {
    expect(timePastWat("", "08:00", MORNING)).toBe(false)
    expect(timePastWat("2026-09-13", "", MORNING)).toBe(false)
  })
})

describe("instantWat", () => {
  it("reads a WAT wall clock into its UTC instant", () => {
    // Lagos is UTC+1 all year, so 10:00 on the wall is 09:00Z.
    expect(instantWat("2026-09-20", "10:00")).toBe("2026-09-20T09:00:00.000Z")
    expect(instantWat("2027-01-04", "18:00")).toBe("2027-01-04T17:00:00.000Z")
  })

  it("keeps an early time on its own day, not the one before", () => {
    expect(instantWat("2026-09-20", "00:30")).toBe("2026-09-19T23:30:00.000Z")
    expect(instantWat("2027-01-01", "00:00")).toBe("2026-12-31T23:00:00.000Z")
  })

  it("accepts a leap day that exists", () => {
    expect(instantWat("2028-02-29", "08:00")).toBe("2028-02-29T07:00:00.000Z")
  })

  it("refuses a day the month never had, rather than rolling over", () => {
    expect(instantWat("2026-02-29", "10:00")).toBeNull()
    expect(instantWat("2026-09-31", "10:00")).toBeNull()
    expect(instantWat("2026-13-01", "10:00")).toBeNull()
    expect(instantWat("2026-09-00", "10:00")).toBeNull()
    expect(instantWat("0026-09-20", "10:00")).toBeNull()
  })

  it("refuses a time the clock never shows", () => {
    expect(instantWat("2026-09-20", "24:00")).toBeNull()
    expect(instantWat("2026-09-20", "10:60")).toBeNull()
  })

  it("refuses what is not an ISO day and an HH:MM time", () => {
    expect(instantWat("", "10:00")).toBeNull()
    expect(instantWat("2026-9-20", "10:00")).toBeNull()
    expect(instantWat("Sep 20", "10:00")).toBeNull()
    expect(instantWat("2026-09-20", "")).toBeNull()
    expect(instantWat("2026-09-20", "9:00")).toBeNull()
  })
})

describe("endOfDayWat", () => {
  it("is 23:59 WAT on the picked day", () => {
    expect(endOfDayWat("2026-09-20")).toBe("2026-09-20T22:59:00.000Z")
  })

  it("stays inside the picked day and year", () => {
    expect(endOfDayWat("2026-12-31")).toBe("2026-12-31T22:59:00.000Z")
    expect(endOfDayWat("2028-02-29")).toBe("2028-02-29T22:59:00.000Z")
  })

  it("refuses a day it cannot read", () => {
    expect(endOfDayWat("2026-02-30")).toBeNull()
    expect(endOfDayWat("")).toBeNull()
  })
})

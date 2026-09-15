import { afterEach, describe, expect, it, vi } from "vitest"

import { calDays } from "@/modules/portal/data/calendar"
import {
  length,
  liveTime,
  scheduledReceipt,
  scheduleWhen,
  TIMES,
  timeChips,
  toSchedule,
  toStaffLiveClass,
  when,
} from "@/modules/portal/data/live"
import type { WireLiveSession } from "@/services/liveApi"

/**
 * The composer hands up an ISO day, a WAT time and a length, and the API
 * stores real instants. Everything that can go wrong between those two lives
 * here.
 */
// 7 September 2026, 13:00 WAT.
const NOW = new Date("2026-09-07T12:00:00Z")

describe("toSchedule", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("reads the picked ISO day and WAT time into instants", () => {
    // Lagos is UTC+1 and does not observe daylight saving, so 10:00 on the
    // wall is 09:00Z — all year.
    expect(
      toSchedule({ dayIso: "2026-09-20", time: "10:00", dur: "1h" })
    ).toEqual({
      startsAt: "2026-09-20T09:00:00.000Z",
      endsAt: "2026-09-20T10:00:00.000Z",
      timezone: "Africa/Lagos",
    })
  })

  it("adds the length the lecturer picked, in every drawn form", () => {
    const at = (dur: string) =>
      toSchedule({ dayIso: "2026-09-20", time: "10:00", dur })?.endsAt

    expect(at("30m")).toBe("2026-09-20T09:30:00.000Z")
    expect(at("45m")).toBe("2026-09-20T09:45:00.000Z")
    expect(at("1h")).toBe("2026-09-20T10:00:00.000Z")
    expect(at("2h")).toBe("2026-09-20T11:00:00.000Z")
  })

  it("ends a 1h class one hour after it starts, which the server insists on", () => {
    const s = toSchedule({ dayIso: "2026-09-20", time: "18:00", dur: "1h" })!

    expect(s.endsAt).toBe("2026-09-20T18:00:00.000Z")
    expect(new Date(s.endsAt).getTime() - new Date(s.startsAt).getTime()).toBe(
      3_600_000
    )
  })

  it("keeps a January class scheduled in December in January of next year", () => {
    // The old picker had no year and took the clock's, so a class picked in
    // December for early January was stored eleven months in the past.
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date(2026, 11, 20, 15, 0))

    expect(
      toSchedule({ dayIso: "2027-01-04", time: "10:00", dur: "1h" })
    ).toEqual({
      startsAt: "2027-01-04T09:00:00.000Z",
      endsAt: "2027-01-04T10:00:00.000Z",
      timezone: "Africa/Lagos",
    })
  })

  it("keeps an early class on its own day, not the one before", () => {
    // 00:30 WAT is the previous day in UTC. A correct instant, not a rollover.
    expect(
      toSchedule({ dayIso: "2026-09-20", time: "00:30", dur: "30m" })?.startsAt
    ).toBe("2026-09-19T23:30:00.000Z")
  })

  it("refuses a day the month never had", () => {
    expect(
      toSchedule({ dayIso: "2027-02-29", time: "10:00", dur: "1h" })
    ).toBeNull()
  })

  it("refuses a length nobody drew", () => {
    expect(
      toSchedule({ dayIso: "2026-09-20", time: "10:00", dur: "3h" })
    ).toBeNull()
  })

  it("refuses a day or time it cannot read rather than guessing one", () => {
    expect(toSchedule({ dayIso: "", time: "10:00", dur: "1h" })).toBeNull()
    expect(
      toSchedule({ dayIso: "Sep 20", time: "10:00", dur: "1h" })
    ).toBeNull()
    expect(toSchedule({ dayIso: "2026-09-20", time: "", dur: "1h" })).toBeNull()
  })
})

describe("scheduleWhen", () => {
  it('draws the picked day and time chip as "13 Sep · 10:00"', () => {
    // The ruled form (README bundle 60), never ICU's "Sept".
    expect(scheduleWhen("2026-09-13", "10:00")).toBe("13 Sep · 10:00")
    expect(scheduleWhen("2027-01-04", "18:00")).toBe("4 Jan · 18:00")
  })
})

describe("timeChips", () => {
  // 13 September 2026, 11:30 WAT.
  const MORNING = new Date("2026-09-13T10:30:00Z")
  const noop = () => {}

  const chip = (chips: ReturnType<typeof timeChips>, label: string) => {
    const found = chips.find((c) => c.label === label)

    if (found === undefined) throw new Error(`no chip ${label}`)

    return found
  }

  it("offers the six drawn WAT times, in order", () => {
    expect(timeChips("", null, noop, MORNING).map((c) => c.label)).toEqual(
      TIMES
    )
  })

  it("disables a time already past today: a closed chip, still a chip", () => {
    const pick = vi.fn()
    const chips = timeChips("2026-09-13", null, pick, MORNING)

    for (const label of ["08:00", "10:00"]) {
      expect(chip(chips, label)).toMatchObject({
        disabled: true,
        color: "var(--txt4)",
        bg: "transparent",
        brd: "var(--line-strong)",
        cursor: "default",
      })
      chip(chips, label).onClick()
    }

    expect(pick).not.toHaveBeenCalled()
  })

  it("keeps a past chip's border, never the day cell's plain treatment", () => {
    // README bundle 63: the disabled chip keeps its border, loses its
    // background, and its text drops to --txt4 — visibly a chip that exists
    // but is closed. The grid's past day is text alone on no border.
    const pick = vi.fn()
    const chips = timeChips("2026-09-13", null, pick, MORNING)
    const pastChip = chip(chips, "08:00")
    const liveChip = chip(chips, "12:00")
    const pastDay = calDays(0, null, pick, MORNING).find((c) => c.n === "12")!

    // The border a live, unpicked chip draws — not dropped, not dimmed.
    expect(pastChip.brd).toBe(liveChip.brd)
    expect(pastChip.brd).toBe("var(--line-strong)")
    // No background of its own.
    expect(pastChip.bg).toBe("transparent")
    // The text drops to --txt4, where a live chip reads --txt2.
    expect(pastChip.color).toBe("var(--txt4)")
    expect(liveChip.color).toBe("var(--txt2)")
    // The day cell has no border to keep, which is exactly the difference.
    expect(pastDay).not.toHaveProperty("brd")

    pastChip.onClick()
    expect(pick).not.toHaveBeenCalled()
  })

  it("closes a picked time gone by: the accent goes, the border stays", () => {
    // A chip picked earlier whose hour has passed loses the picked
    // background and accent border rather than keeping either.
    expect(
      chip(timeChips("2026-09-13", "10:00", noop, MORNING), "10:00")
    ).toMatchObject({
      disabled: true,
      color: "var(--txt4)",
      bg: "transparent",
      brd: "var(--line-strong)",
      cursor: "default",
    })
  })

  it("keeps today's hours still ahead live and pickable", () => {
    const pick = vi.fn()
    const chips = timeChips("2026-09-13", null, pick, MORNING)

    for (const label of ["12:00", "14:00", "16:00", "18:00"]) {
      expect(chip(chips, label)).toMatchObject({
        disabled: false,
        color: "var(--txt2)",
        bg: "transparent",
        brd: "var(--line-strong)",
        cursor: "pointer",
      })
    }

    chip(chips, "12:00").onClick()
    expect(pick).toHaveBeenCalledWith("12:00")
  })

  it("draws the picked time in accent, as the canvas's chip() does", () => {
    expect(
      chip(timeChips("2026-09-13", "14:00", noop, MORNING), "14:00")
    ).toMatchObject({
      disabled: false,
      color: "var(--accent)",
      bg: "var(--accent-soft)",
      brd: "var(--accent-brd)",
      cursor: "pointer",
    })
  })

  it("never draws a past time as picked", () => {
    expect(
      chip(timeChips("2026-09-13", "08:00", noop, MORNING), "08:00")
    ).toMatchObject({ disabled: true, color: "var(--txt4)", bg: "transparent" })
  })

  it("leaves every time live on a later day, and before a day is picked", () => {
    for (const day of ["2026-09-14", ""]) {
      expect(
        timeChips(day, null, noop, MORNING).every((c) => !c.disabled)
      ).toBe(true)
    }
  })

  it("reads the hour in WAT, not the browser's zone", () => {
    // 09:30Z is 10:30 in Lagos — 10:00 has gone by there, whatever the
    // machine running this thinks the hour is.
    const chips = timeChips(
      "2026-09-13",
      null,
      noop,
      new Date("2026-09-13T09:30:00Z")
    )

    expect(chip(chips, "10:00").disabled).toBe(true)
    expect(chip(chips, "12:00").disabled).toBe(false)
  })
})

describe("liveTime", () => {
  const MORNING = new Date("2026-09-13T10:30:00Z")

  it("clears a time that is already past once today is picked", () => {
    expect(liveTime("2026-09-13", "10:00", MORNING)).toBeNull()
  })

  it("keeps a time still ahead today, or on a later day", () => {
    expect(liveTime("2026-09-13", "12:00", MORNING)).toBe("12:00")
    expect(liveTime("2026-09-14", "08:00", MORNING)).toBe("08:00")
  })

  it("keeps no time as none, and any time before a day is picked", () => {
    expect(liveTime("2026-09-13", null, MORNING)).toBeNull()
    expect(liveTime("", "08:00", MORNING)).toBe("08:00")
  })
})

describe("scheduledReceipt", () => {
  it("is the canvas's receipt, naming the course and the picked day and time", () => {
    const when = scheduleWhen("2026-09-20", "10:00")

    expect(scheduledReceipt("CSC101", when)).toBe(
      "Live class scheduled — " +
        "CSC101" +
        " · " +
        when +
        " WAT · it appears on your students' Live classes list; the room opens when you enter it"
    )
  })
})

describe("length", () => {
  it("reads the length back off the two instants", () => {
    const l = (from: string, to: string) =>
      length(`2026-09-20T${from}:00.000Z`, `2026-09-20T${to}:00.000Z`)

    expect(l("09:00", "09:30")).toBe("30m")
    expect(l("09:00", "10:00")).toBe("1h")
    expect(l("09:00", "11:00")).toBe("2h")
    expect(l("09:00", "10:45")).toBe("1h 45m")
  })

  it("is empty rather than negative or zero", () => {
    expect(length("2026-09-20T10:00:00Z", "2026-09-20T09:00:00Z")).toBe("")
    expect(length("2026-09-20T10:00:00Z", "2026-09-20T10:00:00Z")).toBe("")
    expect(length("nonsense", "2026-09-20T10:00:00Z")).toBe("")
  })
})

describe("when", () => {
  it("reads back the wall clock that was picked, on any machine", () => {
    // THE round trip. It used to render in the viewer's own zone, so a
    // lecturer outside Nigeria picked 10:00 and the table said something
    // else — and it agreed by accident on a Lagos machine, which is how
    // that survives review.
    const at = toSchedule({ dayIso: "2026-09-20", time: "10:00", dur: "1h" })!

    expect(when(at.startsAt, NOW)).toBe("20 Sep · 10:00")
  })

  it("round-trips every time the picker offers", () => {
    for (const clock of [
      "08:00",
      "10:00",
      "12:00",
      "14:00",
      "16:00",
      "18:00",
    ]) {
      const at = toSchedule({ dayIso: "2026-09-20", time: clock, dur: "1h" })!

      expect(when(at.startsAt, NOW)).toBe(`20 Sep · ${clock}`)
    }
  })

  it("names today and tomorrow in WAT, not in the viewer's zone", () => {
    // Midday WAT, built as instants so the assertion does not depend on
    // where the test happens to run.
    const watNoon = (d: number) =>
      `2026-09-${String(d).padStart(2, "0")}T11:00:00.000Z`
    const now = new Date(watNoon(7))

    expect(when(watNoon(7), now)).toBe("Today · 12:00")
    expect(when(watNoon(8), now)).toBe("Tomorrow · 12:00")
    expect(when(watNoon(20), now)).toBe("20 Sep · 12:00")
  })

  it('is day first in WAT — "26 Aug · 10:00" — under Tokyo and Los Angeles', () => {
    // Run under TZ=Asia/Tokyo and TZ=America/Los_Angeles: the stored 09:00Z
    // is 18:00 in the first and 02:00 in the second.
    expect(when("2026-08-26T09:00:00.000Z", NOW)).toBe("26 Aug · 10:00")
    // 23:30 WAT stays on its Lagos day; Tokyo is already on the 27th.
    expect(when("2026-08-26T22:30:00.000Z", NOW)).toBe("26 Aug · 23:30")
  })

  it("turns today into tomorrow at Lagos midnight", () => {
    // 23:30Z on the 7th is 00:30 on the 8th in Lagos.
    const edge = new Date("2026-09-07T23:30:00Z")

    expect(when("2026-09-08T09:00:00.000Z", edge)).toBe("Today · 10:00")
    expect(when("2026-09-09T09:00:00.000Z", edge)).toBe("Tomorrow · 10:00")

    // 22:30Z on the 7th is still 23:30 on the 7th in Lagos — and already the
    // morning of the 8th in Tokyo, where the 8th would read as today.
    const lateEvening = new Date("2026-09-07T22:30:00Z")

    expect(when("2026-09-08T09:00:00.000Z", lateEvening)).toBe(
      "Tomorrow · 10:00"
    )
  })

  it("degrades to empty on a time it cannot read", () => {
    expect(when("nonsense", NOW)).toBe("")
  })
})

describe("toStaffLiveClass", () => {
  const session = (over: Partial<WireLiveSession> = {}): WireLiveSession =>
    ({
      id: "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0",
      title: "Trees and heaps",
      courseCode: "CSC101",
      status: "SCHEDULED",
      startsAt: new Date(2026, 8, 20, 10, 0).toISOString(),
      endsAt: new Date(2026, 8, 20, 11, 0).toISOString(),
      hostJoinedAt: null,
      ...over,
    }) as WireLiveSession

  it("draws the row from the two instants", () => {
    const row = toStaffLiveClass(
      session({
        startsAt: "2026-09-20T09:00:00.000Z",
        endsAt: "2026-09-20T10:00:00.000Z",
      }),
      NOW
    )!

    expect(row.course).toBe("CSC101")
    expect(row.title).toBe("Trees and heaps")
    expect(row.when).toBe("20 Sep · 10:00")
    expect(row.dur).toBe("1h")
    expect(row.status).toBe("SCHEDULED")
  })

  it("leaves attendance empty rather than claiming a zero", () => {
    // A class with no recurring slot has no register to write one to.
    const row = toStaffLiveClass(session({ status: "ENDED" }), NOW)!

    expect(row.att).toBeNull()
    expect(row.present).toBe("")
  })

  it("names no host, because the server does not answer one", () => {
    // It was a hardcoded person's name, shown to every lecturer in the estate.
    expect(toStaffLiveClass(session(), NOW)!.host).toBe("")
  })

  it("drops a status the table cannot draw rather than crashing it", () => {
    // The table reads its status map by destructuring, so an unknown key is a
    // crash, not a blank cell.
    expect(
      toStaffLiveClass(session({ status: "CANCELLED" as never }), NOW)
    ).toBeNull()
  })
})

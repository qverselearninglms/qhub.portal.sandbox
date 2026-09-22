import { describe, expect, it } from "vitest"

import type { WireEndedHalf } from "@/modules/learn/data/live"
import { toLiveClass, when } from "@/modules/learn/data/live"
import type { WireLiveSession } from "@/services/liveApi"

// 6 September 2026, 09:30 WAT.
const NOW = new Date("2026-09-06T08:30:00Z")

type Wire = WireLiveSession & WireEndedHalf

const session = (over: Partial<Wire> = {}): Wire => ({
  id: "11111111-2222-3333-4444-555555555555",
  title: "Trees and heaps — live walkthrough",
  courseCode: "CSC101",
  status: "SCHEDULED",
  // 10:00 and 11:00 WAT tomorrow.
  startsAt: "2026-09-07T09:00:00.000Z",
  endsAt: "2026-09-07T10:00:00.000Z",
  hostJoinedAt: null,
  ...over,
})

describe("when", () => {
  it("names today and tomorrow rather than dating them", () => {
    expect(when("2026-09-06T13:00:00.000Z", NOW)).toBe("Today · 14:00")
    expect(when("2026-09-07T09:00:00.000Z", NOW)).toBe("Tomorrow · 10:00")
  })

  it('dates anything further day first in WAT: "26 Aug · 10:00"', () => {
    // Run under TZ=Asia/Tokyo and TZ=America/Los_Angeles: 09:00Z is 18:00
    // and 02:00 there, and the old browser-zone reading was month first.
    expect(when("2026-08-26T09:00:00.000Z", NOW)).toBe("26 Aug · 10:00")
    // 23:30 WAT stays on its Lagos day; Tokyo is already on the 27th.
    expect(when("2026-08-26T22:30:00.000Z", NOW)).toBe("26 Aug · 23:30")
  })

  it("names today and tomorrow by Lagos's day at WAT midnight", () => {
    // 23:30Z on the 6th is 00:30 on the 7th in Lagos, still the 6th in Los
    // Angeles and already the 7th in Tokyo.
    const edge = new Date("2026-09-06T23:30:00Z")

    expect(when("2026-09-07T09:00:00.000Z", edge)).toBe("Today · 10:00")
    expect(when("2026-09-08T09:00:00.000Z", edge)).toBe("Tomorrow · 10:00")

    // 22:30Z on the 6th is still 23:30 on the 6th in Lagos — and already the
    // morning of the 7th in Tokyo, where the 7th would read as today.
    const lateEvening = new Date("2026-09-06T22:30:00Z")

    expect(when("2026-09-07T09:00:00.000Z", lateEvening)).toBe(
      "Tomorrow · 10:00"
    )
  })

  it("is empty for a time it cannot read", () => {
    expect(when("nonsense", NOW)).toBe("")
  })
})

describe("toLiveClass", () => {
  it("is upcoming until the lecturer arrives, and still opens the room", () => {
    // The host's arrival is what opens the attendance window, so it is also
    // what the row is allowed to call live. A scheduled start is not a class.
    //
    // The ROOM is a different question. Q97 draws a waiting-for-host state,
    // and a join that waits for the host is the one thing that makes it
    // unreachable: a LIVE session is a room, whoever is in it.
    const row = toLiveClass(session({ status: "LIVE" }), NOW)

    expect(row.badge).toBe("UPCOMING")
    expect(row.join).toEqual({ label: "Join in Qverse", open: true })
  })

  it("names the time the ROOM opens, not the time the class starts", () => {
    // The regression this slice exists for: the label said 10:00 while the
    // header two lines above it promised the room fifteen minutes earlier.
    const row = toLiveClass(session(), NOW)

    expect(row.join).toEqual({ label: "Join opens 09:45", open: false })
  })

  it("is live once they have", () => {
    const row = toLiveClass(
      session({
        status: "LIVE",
        // 09:00 WAT.
        hostJoinedAt: "2026-09-06T08:00:00.000Z",
      }),
      NOW
    )

    expect(row.badge).toBe("LIVE NOW")
    expect(row.join).toEqual({ label: "Join in Qverse", open: true })
    expect(row.meta).toBe("CSC101 · started 09:00")
  })

  it("carries the session id, because a row with no room cannot be entered", () => {
    expect(toLiveClass(session(), NOW).sessionId).toBe(
      "11111111-2222-3333-4444-555555555555"
    )
  })

  it("drops the course segment rather than leaving a separator", () => {
    expect(toLiveClass(session({ courseCode: "" }), NOW).meta).toBe(
      "Tomorrow · 10:00"
    )
  })
})

describe("toLiveClass, fifteen minutes before (Q105)", () => {
  // A 10:00 class today, so the only thing moving between the two cases is
  // the clock.
  const today = () =>
    session({
      startsAt: "2026-09-06T09:00:00.000Z",
      endsAt: "2026-09-06T10:00:00.000Z",
    })

  it("is shut at 09:44 and open at 09:45", () => {
    const shut = toLiveClass(today(), new Date("2026-09-06T08:44:00Z"))
    const open = toLiveClass(today(), new Date("2026-09-06T08:45:00Z"))

    expect(shut.join).toEqual({ label: "Join opens 09:45", open: false })
    expect(open.join).toEqual({ label: "Join in Qverse", open: true })
  })

  it("opens on the clock alone — the same row, one tick later", () => {
    // What the page's own clock does (page.tsx: a 30-second setInterval fed
    // into this argument). The wire row is the SAME object across the two
    // calls, because the query has not refetched and will not for two
    // minutes: `now` is the only thing that moves, and it is enough. If the
    // page ever stopped handing its tick in, this mapper would read whatever
    // clock a re-render happened to fall on — which is the door the student
    // watches stay shut past 09:45.
    const row = today()

    expect(toLiveClass(row, new Date("2026-09-06T08:44:30Z")).join).toEqual({
      label: "Join opens 09:45",
      open: false,
    })
    expect(toLiveClass(row, new Date("2026-09-06T08:45:00Z")).join).toEqual({
      label: "Join in Qverse",
      open: true,
    })
  })

  it("does not call the open room a class in progress", () => {
    // Nobody has arrived. The student may sit in the room; the list must not
    // tell them their lecturer is teaching.
    const row = toLiveClass(today(), new Date("2026-09-06T08:45:00Z"))

    expect(row.badge).toBe("UPCOMING")
    expect(row.meta).toBe("CSC101 · Today · 10:00")
  })

  it("shuts again once the class was due to end", () => {
    // A class nobody ever started is not enterable an hour after it finished.
    const row = toLiveClass(today(), new Date("2026-09-06T10:01:00Z"))

    expect(row.join?.open).toBe(false)
  })
})

describe("toLiveClass, a class that has finished", () => {
  // 5 September 2026, 10:00 to 11:00 WAT.
  const ended = (over: Partial<Wire> = {}) =>
    session({
      status: "ENDED",
      startsAt: "2026-09-05T09:00:00.000Z",
      endsAt: "2026-09-05T10:00:00.000Z",
      hostJoinedAt: "2026-09-05T09:00:00.000Z",
      endedAt: "2026-09-05T10:02:00.000Z",
      ...over,
    })

  it("draws the register's PRESENT verdict with the ledger's own minutes", () => {
    const row = toLiveClass(
      ended({ attendanceStatus: "PRESENT", minutesInRoom: 52 }),
      NOW
    )

    expect(row.badge).toBe("PRESENT")
    expect(row.meta).toBe("CSC101 · 5 Sep · you attended · 52 min in the room")
    // The room is gone. A join on a finished class is a door to nowhere.
    expect(row.join).toBeUndefined()
  })

  it("says what a recording is not", () => {
    const row = toLiveClass(
      ended({ attendanceStatus: "ABSENT", minutesInRoom: null }),
      NOW
    )

    expect(row.badge).toBe("ABSENT")
    expect(row.meta).toBe(
      "CSC101 · 5 Sep · you missed it — the recording does not count as attendance"
    )
    // The shipped bug W4-LIVE-BE-2 caught on the way out: an ENDED row fell
    // into the upcoming branch and every class that finished this semester
    // drew as UPCOMING behind a "Join opens 09:00" label.
    expect(row.join).toBeUndefined()
    expect(JSON.stringify(row)).not.toContain("Join opens")
  })

  it("counts a LATE verdict as having attended, because the institution does", () => {
    // present|late is what StudentHomeStatsService counts and what the
    // lecturer's present/total agrees with. The student's own row cannot
    // disagree with the rate quoted to them two inches below it.
    const row = toLiveClass(
      ended({ attendanceStatus: "LATE", minutesInRoom: 41 }),
      NOW
    )

    expect(row.badge).toBe("PRESENT")
    expect(row.meta).toBe("CSC101 · 5 Sep · you attended · 41 min in the room")
  })

  it("never prints a nought of minutes beside a hand-written PRESENT", () => {
    // The room measured nothing; a lecturer marked them present on the weekly
    // slot and the sweep carried the verdict in. "0 min in the room" beside
    // "you attended" is a contradiction, and Q110 already refuses the form.
    const row = toLiveClass(
      ended({ attendanceStatus: "PRESENT", minutesInRoom: 0 }),
      NOW
    )

    expect(row.meta).toBe("CSC101 · 5 Sep · you attended")
  })

  it("leaves an EXCUSED class unclaimed either way", () => {
    // Neither attended nor missed: excused leaves the figure alone, and no
    // sentence on this surface is true of it.
    const row = toLiveClass(ended({ attendanceStatus: "EXCUSED" }), NOW)

    expect(row.badge).toBe("EXCUSED")
    expect(row.meta).toBe("CSC101 · 5 Sep")
  })

  it("draws a class it never measured as unmeasured, never as absent", () => {
    // Wave 1's close-out, and Q99's rule underneath it: a class swept with no
    // provider evidence took no register. An ABSENT badge here is a verdict
    // the student never earned, off a room nobody heard from.
    const row = toLiveClass(
      ended({ attendanceStatus: null, minutesInRoom: null }),
      NOW
    )

    expect(row.badge).toBe("—")
    expect(row.meta).toBe("CSC101 · 5 Sep · no register taken yet")
  })

  it("is unmeasured when the wire carries no verdict at all", () => {
    // The ENDED half is optional on the type, so a row that predates it must
    // not fall through to a verdict.
    expect(toLiveClass(ended(), NOW).badge).toBe("—")
  })
})

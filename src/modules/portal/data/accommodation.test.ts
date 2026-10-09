import { describe, expect, it } from "vitest"

import {
  ACC_TABS,
  DASH,
  PHASES,
  PRIORITY_GROUPS,
  ROOM_TYPE_LABELS,
  accCycleLine,
  accDate,
  accDateTime,
  accDay,
  accMonthYear,
  accTabPills,
  bedStateBadge,
  canAllocate,
  canCheckIn,
  checkInWindow,
  chip,
  claimTone,
  genderWord,
  knob,
  money,
  naira,
  offerCountdown,
  phaseIndex,
  primaryButton,
  priorityName,
  repairBadge,
  roomTypeLabel,
  statusBadge,
  waitlistPosition,
  waitlistPositions,
} from "@/modules/portal/data/accommodation"

/**
 * The accommodation module's shared vocabulary.
 *
 * Every string asserted here is read off the canvas — the accommodation block
 * of `Institution Portal.dc.html` and `accommodation.js` `portal()` — so a
 * reworded badge, a dropped middle dot or a changed tab order fails here
 * rather than reaching a screen.
 */

describe("the application status vocabulary (ST, js:246)", () => {
  it("is the drawn twelve, verbatim", () => {
    expect(statusBadge("SUBMITTED").text).toBe("SUBMITTED")
    expect(statusBadge("WAITLISTED").text).toBe("WAITLISTED")
    expect(statusBadge("OFFERED").text).toBe("OFFER OUT")
    expect(statusBadge("PAID").text).toBe("PAID · AWAITING CHECK-IN")
    expect(statusBadge("CHECKED_IN").text).toBe("CHECKED IN")
    expect(statusBadge("CHECKED_OUT").text).toBe("CHECKED OUT")
    expect(statusBadge("LAPSED").text).toBe("LAPSED")
    expect(statusBadge("DECLINED").text).toBe("DECLINED")
    expect(statusBadge("WITHDRAWN").text).toBe("WITHDRAWN")
    expect(statusBadge("REVOKED").text).toBe("REVOKED")
    expect(statusBadge("NOT_OFFERED").text).toBe("NOT OFFERED")
    expect(statusBadge("SURRENDERED").text).toBe("SURRENDERED")
  })

  it("carries the drawn tone for each", () => {
    expect(statusBadge("SUBMITTED").tone).toBe("var(--series2)")
    expect(statusBadge("OFFERED").tone).toBe("var(--warn)")
    expect(statusBadge("PAID").tone).toBe("var(--accent)")
    expect(statusBadge("LAPSED").tone).toBe("var(--neg)")
    expect(statusBadge("DECLINED").tone).toBe("var(--txt3)")
  })

  it("falls through to the wire word in the mute tone, as the canvas does", () => {
    expect(statusBadge("SOMETHING_NEW")).toEqual({
      text: "SOMETHING_NEW",
      tone: "var(--txt3)",
      bg: "var(--panel)",
    })
  })
})

describe("the repair status vocabulary (MST, js:253)", () => {
  it("is the drawn six, verbatim", () => {
    expect(repairBadge("REPORTED").text).toBe("REPORTED")
    expect(repairBadge("ASSIGNED").text).toBe("ASSIGNED")
    expect(repairBadge("IN_PROGRESS").text).toBe("IN PROGRESS")
    expect(repairBadge("RESOLVED").text).toBe("RESOLVED · AWAITING RESIDENT")
    expect(repairBadge("CLOSED").text).toBe("CLOSED")
    expect(repairBadge("REOPENED").text).toBe("REOPENED")
  })

  it("draws a reopened repair in the negative tone", () => {
    expect(repairBadge("REOPENED").tone).toBe("var(--neg)")
    expect(repairBadge("RESOLVED").tone).toBe("var(--accent)")
  })
})

describe("the bed state badges (js:385)", () => {
  it("is the drawn four", () => {
    expect(bedStateBadge("occ").text).toBe("OCCUPIED")
    expect(bedStateBadge("res").text).toBe("RESERVED")
    expect(bedStateBadge("vac").text).toBe("VACANT")
    expect(bedStateBadge("blk").text).toBe("BLOCKED")
  })
})

describe("the cycle phases (PHASES, js:245)", () => {
  it("is the drawn five, in the drawn order", () => {
    expect(PHASES.map((p) => p[0])).toEqual([
      "open",
      "closed",
      "offers",
      "checkin",
      "session",
    ])
    expect(PHASES.map((p) => p[1])).toEqual([
      "Applications open",
      "Applications closed",
      "Allocation & offers",
      "Check-in",
      "In session",
    ])
  })

  it("places a draft cycle before the first drawn step", () => {
    expect(phaseIndex("draft")).toBe(-1)
    expect(phaseIndex("offers")).toBe(2)
  })

  it("opens by-hand allocation in offers and check-in only", () => {
    expect(canAllocate("offers")).toBe(true)
    expect(canAllocate("checkin")).toBe(true)
    expect(canAllocate("open")).toBe(false)
    expect(canAllocate("closed")).toBe(false)
    expect(canAllocate("session")).toBe(false)
  })

  it("opens check-in in check-in and in session", () => {
    expect(canCheckIn("checkin")).toBe(true)
    expect(canCheckIn("session")).toBe(true)
    expect(canCheckIn("offers")).toBe(false)
  })
})

describe("the seven tab pills (TABS, js:301)", () => {
  it("is the drawn order and the drawn labels", () => {
    expect(ACC_TABS.map((t) => t.label)).toEqual([
      "Overview",
      "Applications",
      "Halls & rooms",
      "Residents",
      "Maintenance",
      "Payments",
      "Cycle & settings",
    ])
  })

  it("badges exactly the four drawn with a count", () => {
    expect(ACC_TABS.filter((t) => t.badged).map((t) => t.key)).toEqual([
      "apps",
      "res",
      "maint",
      "pay",
    ])
  })

  it("draws the selected pill on the card with the nav shadow at weight 600", () => {
    const pills = accTabPills("res", {})
    const selected = pills.find((p) => p.key === "res")

    expect(selected?.bg).toBe("var(--card)")
    expect(selected?.shadow).toBe("var(--shadow-nav)")
    expect(selected?.weight).toBe(600)
    expect(pills.find((p) => p.key === "apps")?.bg).toBe("transparent")
  })

  it("shows a badge only where the count is above zero", () => {
    const pills = accTabPills("overview", { apps: 3, res: 0 })

    expect(pills.find((p) => p.key === "apps")).toMatchObject({
      nOn: true,
      n: "3",
    })
    expect(pills.find((p) => p.key === "res")).toMatchObject({
      nOn: false,
      n: "",
    })
    // Never badged, whatever a caller passes.
    expect(pills.find((p) => p.key === "cfg")?.nOn).toBe(false)
  })
})

describe("the header's cycle line (acCycleLine, js:305)", () => {
  it("is the drawn sentence, with the phase lowercased mid-line", () => {
    expect(
      accCycleLine(
        {
          phase: "open",
          appOpenAt: localIso(2026, 9, 1),
          appCloseAt: localIso(2026, 9, 17),
        },
        "2026/2027"
      )
    ).toBe(
      "Cycle 2026/2027 · applications open · applications 1 Oct 2026 – 17 Oct 2026"
    )
  })

  it("lowercases the ampersand phase as drawn", () => {
    expect(
      accCycleLine(
        { phase: "offers", appOpenAt: null, appCloseAt: null },
        "2026/2027"
      )
    ).toBe(
      `Cycle 2026/2027 · allocation & offers · applications ${DASH} – ${DASH}`
    )
  })
})

/*
 * The formatters read LOCAL time, as the canvas's own `fd()` / `fdt()` do — a
 * hall officer in Lagos reads Lagos hours. So the fixtures are built as local
 * instants and serialised, rather than written as a fixed offset that would
 * assert a different hour on a machine in another zone.
 */
const localIso = (
  year: number,
  monthIndex: number,
  day: number,
  hour = 0,
  minute = 0
) => new Date(year, monthIndex, day, hour, minute).toISOString()

describe("the dates", () => {
  const iso = localIso(2026, 9, 12, 14, 30)

  it("draws a day as the canvas's fd()", () => {
    expect(accDay(iso)).toBe("12 Oct")
  })

  it("draws a dated line with its year", () => {
    expect(accDate(iso)).toBe("12 Oct 2026")
  })

  it("draws a timestamp as the canvas's fdt()", () => {
    expect(accDateTime(iso)).toBe("12 Oct · 14:30")
  })

  it("draws a month and year for the session's end", () => {
    expect(accMonthYear(localIso(2027, 6, 31))).toBe("Jul 2027")
  })

  it("draws the check-in window as one en-dashed range", () => {
    expect(checkInWindow(localIso(2026, 9, 26), localIso(2026, 10, 1))).toBe(
      "26 Oct – 1 Nov 2026"
    )
  })

  it("answers the drawn dash for an absent or unreadable instant", () => {
    expect(accDay(null)).toBe(DASH)
    expect(accDate("")).toBe(DASH)
    expect(accDateTime("not a date")).toBe(DASH)
    expect(checkInWindow(null, null)).toBe(DASH)
  })
})

describe("the money", () => {
  it("formats minor units as the server formats them", () => {
    expect(naira(18000000)).toBe("₦180,000")
    expect(naira(0)).toBe("₦0")
    expect(naira(250000000)).toBe("₦2,500,000")
  })

  it("prefers the server's own display string", () => {
    expect(money({ minor: 18000000, display: "₦180,000" })).toBe("₦180,000")
  })

  it("draws the dash where the server served no figure", () => {
    expect(money(null)).toBe(DASH)
    expect(money(undefined)).toBe(DASH)
  })
})

describe("the offer countdown (left(), js:20)", () => {
  const now = Date.parse("2026-10-20T12:00:00Z")

  it("counts days and hours past a day", () => {
    expect(
      offerCountdown(new Date(now + 52 * 3600000).toISOString(), now)
    ).toBe("2d 4h left")
  })

  it("counts hours and minutes inside a day", () => {
    expect(
      offerCountdown(
        new Date(now + 3 * 3600000 + 20 * 60000).toISOString(),
        now
      )
    ).toBe("3h 20m left")
  })

  it("says the deadline passed once it has", () => {
    expect(offerCountdown(new Date(now - 60000).toISOString(), now)).toBe(
      "deadline passed"
    )
  })

  it("says nothing at all without a deadline", () => {
    expect(offerCountdown(null, now)).toBe("")
  })
})

describe("the chip (chip(), js:236)", () => {
  it("draws the selected chip on accent-soft with the accent border", () => {
    expect(chip("all", "All", true, 92)).toEqual({
      key: "all",
      label: "All",
      n: "92",
      nOn: true,
      bg: "var(--accent-soft)",
      brd: "var(--accent-brd)",
      color: "var(--accent)",
      weight: 600,
    })
  })

  it("omits the count when the caller has none to give", () => {
    expect(chip("F", "Women", false)).toMatchObject({ nOn: false, n: "" })
  })

  it("shows a zero count, which is a measurement", () => {
    expect(chip("PAID", "Paid", false, 0)).toMatchObject({ nOn: true, n: "0" })
  })
})

describe("the toggle and the primary button", () => {
  it("moves the knob and the colour together", () => {
    expect(knob(true)).toEqual({ bg: "var(--accent)", x: "18px" })
    expect(knob(false)).toEqual({ bg: "var(--line-strong)", x: "2px" })
  })

  it("draws a refused primary on the panel in txt4", () => {
    expect(primaryButton(false)).toEqual({
      bg: "var(--panel)",
      color: "var(--txt4)",
    })
    expect(primaryButton(true)).toEqual({ bg: "var(--accent)", color: "#fff" })
  })
})

describe("the small vocabularies", () => {
  it("spells the genders as every drawn line spells them", () => {
    expect(genderWord("F")).toBe("Women")
    expect(genderWord("M")).toBe("Men")
  })

  it("carries the three room-type labels the API also holds", () => {
    expect(ROOM_TYPE_LABELS).toEqual({
      std4: "Standard · 4 per room",
      std2: "Standard · 2 per room",
      ens2: "En-suite · 2 per room",
    })
    expect(roomTypeLabel("ens2")).toBe("En-suite · 2 per room")
    expect(roomTypeLabel("mystery")).toBe("mystery")
  })

  it("holds the six priority groups in the drawn order with the drawn descs", () => {
    expect(PRIORITY_GROUPS.map((g) => g.type)).toEqual([
      "medical",
      "final",
      "fresher",
      "intl",
      "sports",
      "union",
    ])
    expect(PRIORITY_GROUPS[0]).toEqual({
      type: "medical",
      label: "Medical or disability",
      desc: "Needs a medical report — the registry verifies it before allocation",
    })
    expect(PRIORITY_GROUPS[1].desc).toBe(
      "Read from your record (400L / 500L) — nothing to upload"
    )
    expect(PRIORITY_GROUPS[2].desc).toBe(
      "Read from your record (100L) — nothing to upload"
    )
    expect(PRIORITY_GROUPS[3].desc).toBe("Needs your passport data page")
    expect(PRIORITY_GROUPS[4].desc).toBe(
      "Needs a letter from the Sports Council"
    )
    expect(PRIORITY_GROUPS[5].desc).toBe(
      "Needs a letter from the Dean of Student Affairs"
    )
  })

  it("names a claim's group and nothing for an absent one", () => {
    expect(priorityName("sports")).toBe("University sports team")
    expect(priorityName("none")).toBe("")
    expect(priorityName(null)).toBe("")
  })

  it("tones a claim pill by its status", () => {
    expect(claimTone("PENDING").tone).toBe("var(--warn)")
    expect(claimTone("VERIFIED").tone).toBe("var(--accent)")
    expect(claimTone("REJECTED").tone).toBe("var(--neg)")
    expect(claimTone(null).tone).toBe("var(--txt3)")
  })
})

describe("the waitlist position (wlPos, js:352)", () => {
  it("names the queue the student is actually in", () => {
    expect(waitlistPosition(3, "F")).toBe("#3 on the women's list")
    expect(waitlistPosition(1, "M")).toBe("#1 on the men's list")
    expect(waitlistPosition(null, "F")).toBe("")
  })

  /*
   * The whole point of the helper: `waitlistRank` is one sequence over the
   * cycle, so the position in a gender's own queue is NOT that number.
   */
  it("counts each gender's queue separately from the shared rank", () => {
    const positions = waitlistPositions([
      { id: 10, gender: "F", waitlistRank: 1 },
      { id: 11, gender: "M", waitlistRank: 2 },
      { id: 12, gender: "F", waitlistRank: 5 },
      { id: 13, gender: "M", waitlistRank: 9 },
      { id: 14, gender: "F", waitlistRank: 14 },
    ])

    expect(positions.get(10)).toBe(1)
    expect(positions.get(12)).toBe(2)
    expect(positions.get(14)).toBe(3)
    expect(positions.get(11)).toBe(1)
    expect(positions.get(13)).toBe(2)
  })

  it("orders by rank whatever order the rows arrive in", () => {
    const positions = waitlistPositions([
      { id: 2, gender: "F", waitlistRank: 7 },
      { id: 1, gender: "F", waitlistRank: 3 },
    ])

    expect(positions.get(1)).toBe(1)
    expect(positions.get(2)).toBe(2)
  })
})

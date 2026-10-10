import { describe, expect, it, vi } from "vitest"

/*
 * The drawn dates are a student's own local clock — the canvas reads
 * `Date#getDate` and `Date#getHours` with no zone argument, and a resident in
 * Lagos should read a Lagos time. So the fixtures below are written in +01:00
 * and the run is pinned to that zone, rather than the assertions being
 * loosened to whatever zone the machine happens to be in. `vi.hoisted` is what
 * puts the assignment ahead of the imports; Node re-reads `process.env.TZ` on
 * assignment.
 */
vi.hoisted(() => {
  process.env.TZ = "Africa/Lagos"
})

import {
  CHECK_OUT_DATE_MINIMUM,
  CHECK_OUT_REASON_MINIMUM,
  NOTICES,
  REPAIRS_EMPTY,
  REPAIR_CATEGORIES,
  REPAIR_DESCRIPTION_MINIMUM,
  REPAIR_URGENCIES,
  ROOM_CHANGE_REASON_MINIMUM,
  SAME_HALL_CHIP,
  checkOutIsSendable,
  conditionIsPending,
  conditionItems,
  conditionLine,
  conditionSubmitLabel,
  faultyItems,
  nairaFromMinor,
  repairBadge,
  repairIsSendable,
  repairRows,
  requestBlockLine,
  requestRows,
  residentHeader,
  roomChangeIsSendable,
  roommateRows,
  shortDate,
  shortDateTime,
} from "@/modules/learn/data/accommodation"
import type {
  WireMyApplication,
  WireMyCondition,
  WireMyRepair,
  WireMyRequest,
  WireMyResidency,
} from "@/services/myAccommodationApi"

/**
 * The resident surface's copy and shaping, asserted against the drawn strings.
 *
 * This suite exists to catch a sentence being "improved". Every expectation
 * below is a literal from the Student App canvas or from `accommodation.js`'s
 * `student()` view model, typed out once here so that a later edit to the
 * module has to break a test to change what a resident reads.
 */

const condition = (over: Partial<WireMyCondition> = {}): WireMyCondition => ({
  state: "pending",
  items: [],
  recordedAt: null,
  dueAt: null,
  overdue: false,
  hoursAllowed: 48,
  itemsOffered: [
    "Bed frame & mattress",
    "Reading table & chair",
    "Wardrobe",
    "Ceiling fan",
    "Light fittings",
    "Door lock & key",
    "Window & net",
  ],
  ...over,
})

const residency = (over: Partial<WireMyResidency> = {}): WireMyResidency => ({
  id: 7,
  checkedInAt: "2026-10-26T11:20:00+01:00",
  keyNumber: "K-114",
  place: {
    label: "Moremi Hall · Room A104 · Bed B",
    hall: "Moremi Hall",
    warden: "Mrs. B. Ogunleye",
    roomNumber: "A104",
    block: "A",
    floor: 1,
    letter: "B",
  },
  condition: condition(),
  roommates: [],
  emptyBeds: [],
  ...over,
})

const application = (
  over: Partial<WireMyApplication> = {}
): WireMyApplication => ({
  id: 11,
  status: "CHECKED_IN",
  level: "200L",
  gender: "F",
  preferences: [1, 2],
  preferenceCodes: ["MOR", "FAG"],
  preferenceNames: ["Moremi Hall", "Fagunwa Hall"],
  roomType: "std4",
  roomTypeLabel: "Standard · 4 per room",
  anyHall: true,
  roommateMatric: null,
  roommateMutual: false,
  waitlistRank: null,
  waitlistPosition: null,
  rejoined: false,
  canRejoinWaitlist: false,
  isEditable: false,
  submittedAt: "2026-10-12T09:00:00+01:00",
  offeredAt: null,
  expiresAt: null,
  paidReference: "HST-1041",
  paidAmountMinor: 18000000,
  offerAmountMinor: 18000000,
  cycle: {
    id: 3,
    phase: "session",
    offerHours: 72,
    refundPercent: 50,
    waitlistSize: null,
    session: { id: 2, name: "2026/2027" },
    allocDate: "2026-10-19T09:00:00+01:00",
    checkinFrom: "2026-10-26T08:00:00+01:00",
    checkinTo: "2026-11-01T17:00:00+01:00",
  },
  claim: null,
  bed: null,
  roommates: [],
  emptyBeds: [],
  charges: [],
  history: [],
  ...over,
})

const repair = (over: Partial<WireMyRepair> = {}): WireMyRepair => ({
  id: 5,
  reference: "HM-1041",
  category: "Plumbing",
  urgency: "NORMAL",
  description: "The tap in the bathroom will not close",
  status: "REPORTED",
  mayEnter: true,
  hall: "Moremi Hall",
  assignee: null,
  fixNote: null,
  reportedAt: "2026-10-12T14:30:00+01:00",
  dueAt: "2026-10-15T14:30:00+01:00",
  canConfirm: false,
  canReopen: false,
  history: [],
  ...over,
})

const request = (over: Partial<WireMyRequest> = {}): WireMyRequest => ({
  id: 9,
  kind: "ROOM_CHANGE",
  status: "PENDING",
  reason: "My roommate plays music all night",
  preferredHall: null,
  leavingOn: null,
  requestedAt: "2026-11-02T10:00:00+01:00",
  decidedAt: null,
  declineReason: null,
  movedTo: null,
  ...over,
})

describe("dates", () => {
  it("formats the canvas's short date and date-time", () => {
    expect(shortDate("2026-10-26T11:20:00+01:00")).toBe("26 Oct")
    expect(shortDateTime("2026-10-26T11:20:00+01:00")).toBe("26 Oct · 11:20")
  })

  it("pads the hour and the minute to two digits", () => {
    expect(shortDateTime("2026-10-06T09:05:00+01:00")).toBe("6 Oct · 09:05")
  })

  it("answers null for an instant the API did not send, and never today's", () => {
    expect(shortDate(null)).toBeNull()
    expect(shortDate("")).toBeNull()
    expect(shortDateTime(null)).toBeNull()
    expect(shortDateTime("not a date")).toBeNull()
  })
})

describe("money", () => {
  it("renders the /me tree's kobo as the drawn naira figure", () => {
    expect(nairaFromMinor(18000000)).toBe("₦180,000")
    expect(nairaFromMinor(12000000)).toBe("₦120,000")
    expect(nairaFromMinor(0)).toBe("₦0")
  })

  it("groups every third digit, as the canvas does", () => {
    expect(nairaFromMinor(100000)).toBe("₦1,000")
    expect(nairaFromMinor(250000000)).toBe("₦2,500,000")
  })
})

describe("the repair badge vocabulary", () => {
  it("is the canvas's MST map, verbatim", () => {
    expect(repairBadge("REPORTED")?.text).toBe("REPORTED")
    expect(repairBadge("ASSIGNED")?.text).toBe("ASSIGNED")
    expect(repairBadge("IN_PROGRESS")?.text).toBe("IN PROGRESS")
    expect(repairBadge("RESOLVED")?.text).toBe("RESOLVED · AWAITING RESIDENT")
    expect(repairBadge("CLOSED")?.text).toBe("CLOSED")
    expect(repairBadge("REOPENED")?.text).toBe("REOPENED")
  })

  it("carries the drawn tone for each", () => {
    expect(repairBadge("REPORTED")).toMatchObject({
      color: "var(--warn)",
      bg: "var(--warn-bg)",
    })
    expect(repairBadge("ASSIGNED")).toMatchObject({
      color: "var(--series2)",
      bg: "var(--accent-soft)",
    })
    expect(repairBadge("RESOLVED")).toMatchObject({
      color: "var(--accent)",
      bg: "var(--good-bg)",
    })
    expect(repairBadge("REOPENED")).toMatchObject({
      color: "var(--neg)",
      bg: "var(--neg-bg)",
    })
    expect(repairBadge("CLOSED")).toMatchObject({
      color: "var(--txt3)",
      bg: "var(--panel)",
    })
  })

  it("draws no badge for a status the canvas does not name", () => {
    expect(repairBadge("CANCELLED")).toBeNull()
  })
})

describe("the resident card's lines", () => {
  it("composes them in the canvas's own order and separators", () => {
    const header = residentHeader(residency(), application())

    expect(header.pill).toBe("RESIDENT")
    expect(header.since).toBe("Checked in 26 Oct · 11:20")
    expect(header.hall).toBe("Moremi Hall")
    expect(header.place).toBe("Room A104 · Bed B")
    expect(header.key).toBe("K-114")
    expect(header.meta).toBe("Standard · 4 per room · Warden: Mrs. B. Ogunleye")
  })

  it("drops a whole line rather than half-drawing it", () => {
    const header = residentHeader(
      residency({
        checkedInAt: null,
        place: {
          label: "Moremi Hall",
          hall: "Moremi Hall",
          warden: null,
          roomNumber: null,
          block: null,
          floor: null,
          letter: "B",
        },
      }),
      application({ roomTypeLabel: null })
    )

    expect(header.since).toBeNull()
    expect(header.place).toBeNull()
    expect(header.meta).toBeNull()
    expect(header.hall).toBe("Moremi Hall")
  })

  it("drops the meta line when only the warden is missing", () => {
    const header = residentHeader(
      residency({
        place: {
          label: "Moremi Hall · Room A104 · Bed B",
          hall: "Moremi Hall",
          warden: null,
          roomNumber: "A104",
          block: "A",
          floor: 1,
          letter: "B",
        },
      }),
      application()
    )

    expect(header.meta).toBeNull()
  })

  it("has no line at all when the API served no place", () => {
    const header = residentHeader(residency({ place: null }), application())

    expect(header.hall).toBeNull()
    expect(header.place).toBeNull()
    expect(header.meta).toBeNull()
  })
})

describe("roommates", () => {
  it("names a Qverse occupant as the API shortened them, with level and programme", () => {
    const rows = roommateRows([
      {
        bedLetter: "C",
        imported: false,
        name: "Chiamaka O.",
        level: "300L",
        program: "Law",
      },
    ])

    expect(rows).toEqual([
      { bedLabel: "Bed C", name: "Chiamaka O.", sub: "300L · Law" },
    ])
  })

  it("invents no name for a hall-register occupant the API cannot name", () => {
    const rows = roommateRows([
      {
        bedLetter: "D",
        imported: true,
        name: null,
        level: null,
        program: null,
      },
    ])

    expect(rows).toEqual([{ bedLabel: "Bed D", name: null, sub: "" }])
  })

  it("joins only the halves of the sub it was given", () => {
    const rows = roommateRows([
      {
        bedLetter: "A",
        imported: false,
        name: "Halima B.",
        level: "200L",
        program: null,
      },
    ])

    expect(rows[0].sub).toBe("200L")
  })
})

describe("the room's condition", () => {
  it("is still asking only while the state is pending", () => {
    expect(conditionIsPending(condition())).toBe(true)
    expect(conditionIsPending(condition({ state: "confirmed" }))).toBe(false)
    expect(conditionIsPending(condition({ state: "disputed" }))).toBe(false)
  })

  it("reads each item as Fine until it is marked", () => {
    const items = conditionItems(condition().itemsOffered, {})

    expect(items).toHaveLength(7)
    expect(items.every((item) => item.state === "Fine")).toBe(true)
    expect(items[0]).toMatchObject({
      label: "Bed frame & mattress",
      color: "var(--accent)",
      bg: "var(--good-bg)",
    })
  })

  it("reads a marked item as Has a problem, in the negative tone", () => {
    const items = conditionItems(condition().itemsOffered, {
      Wardrobe: true,
    })

    expect(items[2]).toMatchObject({
      label: "Wardrobe",
      state: "Has a problem",
      color: "var(--neg)",
      bg: "var(--neg-bg)",
    })
  })

  it("keeps the hall office's own order, which walks the room", () => {
    expect(
      conditionItems(condition().itemsOffered, {}).map((item) => item.label)
    ).toEqual([
      "Bed frame & mattress",
      "Reading table & chair",
      "Wardrobe",
      "Ceiling fan",
      "Light fittings",
      "Door lock & key",
      "Window & net",
    ])
  })

  it("labels the submit with the drawn two readings", () => {
    expect(conditionSubmitLabel({})).toBe("Everything's fine — confirm")
    expect(conditionSubmitLabel({ Wardrobe: false })).toBe(
      "Everything's fine — confirm"
    )
    expect(conditionSubmitLabel({ Wardrobe: true })).toBe(
      "Report problems & confirm"
    )
  })

  it("posts back the ticked names, in the served order", () => {
    expect(
      faultyItems(condition().itemsOffered, {
        "Ceiling fan": true,
        Wardrobe: true,
        "Light fittings": false,
      })
    ).toEqual(["Wardrobe", "Ceiling fan"])
  })

  it("says what was confirmed, naming the day", () => {
    expect(
      conditionLine(
        condition({
          state: "confirmed",
          recordedAt: "2026-10-27T09:00:00+01:00",
        })
      )
    ).toBe("You confirmed the room's condition on 27 Oct.")
  })

  it("withholds the confirmation line when the day is missing", () => {
    expect(conditionLine(condition({ state: "confirmed" }))).toBeNull()
  })

  it("says what was reported, and keeps the plural honest", () => {
    expect(
      conditionLine(condition({ state: "disputed", items: ["Wardrobe"] }))
    ).toBe(
      "You reported 1 problem at check-in — they're on record, so you won't be charged for them."
    )

    expect(
      conditionLine(
        condition({ state: "disputed", items: ["Wardrobe", "Ceiling fan"] })
      )
    ).toBe(
      "You reported 2 problems at check-in — they're on record, so you won't be charged for them."
    )
  })

  it("has no line while it is still pending", () => {
    expect(conditionLine(condition())).toBeNull()
  })
})

describe("the repair list", () => {
  it("shapes a reported row as drawn", () => {
    const rows = repairRows([repair()])

    expect(rows[0]).toMatchObject({
      reference: "HM-1041",
      category: "Plumbing",
      description: "The tap in the bathroom will not close",
      when: "Reported 12 Oct · 14:30",
      staff: "Waiting to be assigned",
      fix: null,
      canConfirm: false,
      canReopen: false,
    })
    expect(rows[0].badge?.text).toBe("REPORTED")
  })

  it("names the tradesperson once there is one", () => {
    expect(repairRows([repair({ assignee: "I. Musa" })])[0].staff).toBe(
      "With I. Musa"
    )
    expect(repairRows([repair({ assignee: "" })])[0].staff).toBe(
      "Waiting to be assigned"
    )
  })

  it("prefixes the office's note with Fix:", () => {
    expect(
      repairRows([repair({ fixNote: "the washer was replaced" })])[0].fix
    ).toBe("Fix: the washer was replaced")
  })

  it("offers the two resident replies on the server's own gate, not on a status", () => {
    const rows = repairRows([
      repair({ status: "RESOLVED", canConfirm: true, canReopen: true }),
    ])

    expect(rows[0].canConfirm).toBe(true)
    expect(rows[0].canReopen).toBe(true)
    expect(rows[0].badge?.text).toBe("RESOLVED · AWAITING RESIDENT")
  })

  it("does not offer them for a RESOLVED row the server has closed to replies", () => {
    const rows = repairRows([
      repair({ status: "RESOLVED", canConfirm: false, canReopen: false }),
    ])

    expect(rows[0].canConfirm).toBe(false)
    expect(rows[0].canReopen).toBe(false)
  })

  it("withholds the reported-at line when the instant is missing", () => {
    expect(repairRows([repair({ reportedAt: null })])[0].when).toBeNull()
  })

  it("draws the canvas's own empty state", () => {
    expect(REPAIRS_EMPTY).toBe("Nothing reported.")
    expect(repairRows([])).toEqual([])
  })
})

describe("the resident's requests", () => {
  it("names the two kinds as drawn", () => {
    expect(requestRows([request({ kind: "ROOM_CHANGE" })])[0].kind).toBe(
      "Room change"
    )
    expect(requestRows([request({ kind: "CHECK_OUT" })])[0].kind).toBe(
      "Check-out"
    )
  })

  it("says it is waiting, with the day it was sent", () => {
    expect(requestRows([request()])[0].note).toBe(
      "Waiting on the hall office · sent 2 Nov"
    )
    expect(requestRows([request()])[0].color).toBe("var(--warn)")
  })

  it("reads the office's decline reason as written", () => {
    const rows = requestRows([
      request({
        status: "DECLINED",
        declineReason: "No bed is free in Moremi this session",
      }),
    ])

    expect(rows[0].note).toBe("Declined: No bed is free in Moremi this session")
    expect(rows[0].color).toBe("var(--neg)")
  })

  it("names the bed an approved move landed in", () => {
    const rows = requestRows([
      request({
        status: "APPROVED",
        movedTo: "Moremi Hall · Room B201 · Bed A",
      }),
    ])

    expect(rows[0].note).toBe(
      "Approved — moved to Moremi Hall · Room B201 · Bed A"
    )
    expect(rows[0].color).toBe("var(--accent)")
  })

  it("reads a settled request as Done", () => {
    expect(requestRows([request({ status: "DONE" })])[0].note).toBe("Done")
  })

  it("drops the sent clause when the instant is missing", () => {
    expect(requestRows([request({ requestedAt: null })])[0].note).toBe(
      "Waiting on the hall office"
    )
  })

  it("says why both buttons are inert, and nothing when they are not", () => {
    expect(requestBlockLine(true)).toBe(
      "You have a request waiting — one at a time."
    )
    expect(requestBlockLine(false)).toBe("")
  })
})

describe("the three dialogs' floors", () => {
  it("offers the seven drawn categories, in the drawn order", () => {
    expect([...REPAIR_CATEGORIES]).toEqual([
      "Plumbing",
      "Electrical",
      "Furniture",
      "Doors & locks",
      "Cleaning",
      "Pest control",
      "Other",
    ])
  })

  it("offers the two drawn urgencies with the values the API takes", () => {
    expect([...REPAIR_URGENCIES]).toEqual([
      { value: "NORMAL", label: "Normal · within 3 days" },
      { value: "URGENT", label: "Urgent · safety or water · within 24h" },
    ])
  })

  it("holds the API's own minimums", () => {
    expect(REPAIR_DESCRIPTION_MINIMUM).toBe(10)
    expect(ROOM_CHANGE_REASON_MINIMUM).toBe(10)
    expect(CHECK_OUT_REASON_MINIMUM).toBe(5)
    expect(CHECK_OUT_DATE_MINIMUM).toBe(4)
  })

  it("needs a category and ten characters before a repair can be sent", () => {
    expect(
      repairIsSendable({ category: "", description: "x".repeat(20) })
    ).toBe(false)
    expect(
      repairIsSendable({ category: "Plumbing", description: "too short" })
    ).toBe(false)
    expect(
      repairIsSendable({ category: "Plumbing", description: "  short  " })
    ).toBe(false)
    expect(
      repairIsSendable({ category: "Plumbing", description: "The tap leaks" })
    ).toBe(true)
  })

  it("needs ten characters before a room change can be sent", () => {
    expect(roomChangeIsSendable({ reason: "too short" })).toBe(false)
    expect(roomChangeIsSendable({ reason: "My roommate smokes" })).toBe(true)
  })

  it("needs a reason and a day before a check-out can be asked for", () => {
    expect(
      checkOutIsSendable({ reason: "fine", leavingOn: "30 Nov 2026" })
    ).toBe(false)
    expect(checkOutIsSendable({ reason: "Graduating", leavingOn: "30" })).toBe(
      false
    )
    expect(
      checkOutIsSendable({ reason: "Graduating", leavingOn: "30 Nov 2026" })
    ).toBe(true)
  })

  it("offers only the same-hall chip, which is the drawn behaviour for an empty catalogue", () => {
    expect(SAME_HALL_CHIP).toEqual({ id: null, label: "Same hall" })
  })
})

describe("what the bell is told", () => {
  it("carries the canvas's notify strings, verbatim", () => {
    expect(NOTICES.conditionConfirmed).toBe("Room condition confirmed")
    expect(NOTICES.conditionDisputed).toBe(
      "Problems recorded — you won't be charged for them at check-out"
    )
    expect(NOTICES.repairReported).toBe(
      "Repair reported — the hall office sees it now"
    )
    expect(NOTICES.repairClosed("HM-1041")).toBe(
      "HM-1041 closed — thanks for confirming"
    )
    expect(NOTICES.repairReopened("HM-1041")).toBe(
      "HM-1041 reopened — the hall office sees it again"
    )
    expect(NOTICES.roomChangeRequested).toBe("Room change requested")
    expect(NOTICES.checkOutRequested).toBe(
      "Check-out requested — the hall office will set an inspection time"
    )
  })
})

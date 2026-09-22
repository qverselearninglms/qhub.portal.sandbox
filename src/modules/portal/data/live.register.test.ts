import { describe, expect, it } from "vitest"

import {
  canSaveCorrection,
  correctedNotice,
  correctionChips,
  correctionsNote,
  correctorLine,
  inTheRoom,
  NO_REGISTER,
  registerTitle,
  toStaffLiveClass,
  UNMEASURED,
  verdictTone,
  type WireEndedClass,
} from "@/modules/portal/data/live"

import type { WireLiveSession } from "@/services/liveApi"

/**
 * The register of a finished class, and the lecturer's correction of it (Q20).
 *
 * Every rule here is about not claiming a figure nobody measured: a class that
 * took no register is unmeasured rather than a room full of absentees, a
 * student the room never saw has no minutes rather than nought, and a
 * correction with no reason cannot be sent at all.
 */

// 7 September 2026, 13:00 WAT.
const NOW = new Date("2026-09-07T12:00:00Z")

const ended = (over: WireEndedClass = {}): WireLiveSession & WireEndedClass =>
  ({
    id: "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0",
    title: "Recursion clinic",
    courseCode: "CSC201",
    status: "ENDED",
    startsAt: "2026-08-26T09:00:00.000Z",
    endsAt: "2026-08-26T10:00:00.000Z",
    hostJoinedAt: "2026-08-26T09:02:00.000Z",
    endedAt: "2026-08-26T09:54:00.000Z",
    ...over,
  }) as WireLiveSession & WireEndedClass

describe("the ENDED row's ATTENDANCE cell", () => {
  it("draws the register's own figure, over the roster it was taken from", () => {
    const row = toStaffLiveClass(ended({ present: 968, total: 1180 }), NOW)!

    // 968/1180 is 82.03%, which the canvas's own seed row draws as 82.
    expect(row.att).toBe(82)
    expect(row.present).toBe(
      `${(968).toLocaleString()} of ${(1180).toLocaleString()}`
    )
  })

  it("is unmeasured, not zero, when the class took no register", () => {
    // Wave 1's evidence gate: a class swept with no provider delivery writes
    // no attendance rows at all. Nought per cent would say every student
    // missed a class nobody measured.
    const row = toStaffLiveClass(ended({ present: null, total: null }), NOW)!

    expect(row.att).toBeNull()
    expect(row.present).toBe("")
  })

  it("is unmeasured when the register counted nobody into the denominator", () => {
    // Every row EXCUSED: the server answers null for both rather than 0 of 0,
    // and this never divides by it.
    const row = toStaffLiveClass(ended({ present: 0, total: 0 }), NOW)!

    expect(row.att).toBeNull()
    expect(row.present).toBe("")
  })

  it("never reads a figure off a class that has not happened", () => {
    // present/total belong to the ENDED half. A SCHEDULED row carrying them
    // would be a class with attendance before it ran.
    const row = toStaffLiveClass(
      ended({ present: 900, total: 1000 }) as WireLiveSession & WireEndedClass,
      NOW
    )
    const upcoming = toStaffLiveClass(
      { ...ended({ present: 900, total: 1000 }), status: "SCHEDULED" },
      NOW
    )!

    expect(row!.att).toBe(90)
    expect(upcoming.att).toBeNull()
    expect(upcoming.present).toBe("")
  })
})

describe("IN THE ROOM — the machine's own figure (IP:2828)", () => {
  it("names the minutes against the window they were measured in", () => {
    expect(inTheRoom(48 * 60, 52 * 60)).toBe("48m of 52m")
  })

  it("floors the minutes rather than rounding them up to the server's", () => {
    // The server divides the same seconds by 60 for the student's own list.
    // Two clocks disagreeing in front of the lecturer is what this column
    // exists to prevent.
    expect(inTheRoom(48 * 60 + 59, 52 * 60 + 59)).toBe("48m of 52m")
  })

  it("draws the em dash for somebody the room never saw", () => {
    // Not "0m": nought minutes reads as a measurement, and there was none.
    expect(inTheRoom(0, 52 * 60)).toBe(UNMEASURED)
  })

  it("drops the window clause rather than inventing a window", () => {
    // A class whose host never arrived has no window to measure anybody
    // against — the server answers null for it.
    expect(inTheRoom(7 * 60, null)).toBe("7m")
    expect(inTheRoom(7 * 60, 0)).toBe("7m")
  })
})

describe("the RECORDED pill", () => {
  it("draws PRESENT in the accent tone and EXCUSED in the warn tone", () => {
    expect(verdictTone("PRESENT")).toEqual([
      "var(--accent)",
      "var(--accent-soft)",
    ])
    expect(verdictTone("EXCUSED")).toEqual(["var(--warn)", "var(--warn-bg)"])
  })

  it("draws ABSENT in the negative tone", () => {
    expect(verdictTone("ABSENT")).toEqual(["var(--neg)", "var(--neg-bg)"])
  })

  it("does not colour LATE as an absence", () => {
    // LATE never comes from the sweep, but it reaches a register carried in
    // from a hand-marked weekly slot. The student app, reading the same
    // register, resolves it to "you attended" — drawing it in the negative
    // tone here would have the two surfaces contradict each other about the
    // same student.
    expect(verdictTone("LATE")).toEqual(["var(--accent)", "var(--accent-soft)"])
  })
})

describe("CORRECT TO — the chips a row offers (IP:2847)", () => {
  it("offers the three, less the verdict the row already holds", () => {
    expect(correctionChips("PRESENT")).toEqual(["ABSENT", "EXCUSED"])
    expect(correctionChips("ABSENT")).toEqual(["PRESENT", "EXCUSED"])
    expect(correctionChips("EXCUSED")).toEqual(["PRESENT", "ABSENT"])
  })

  it("offers all three on a row recorded LATE", () => {
    // LATE is not one of the three, so there is no chip to leave out — and
    // a lecturer correcting it has all three to choose from.
    expect(correctionChips("LATE")).toEqual(["PRESENT", "ABSENT", "EXCUSED"])
  })

  it("never offers LATE itself: the server refuses it with a 422", () => {
    for (const from of ["PRESENT", "ABSENT", "EXCUSED", "LATE"]) {
      expect(correctionChips(from)).not.toContain("LATE")
    }
  })
})

describe("the reason, which is the whole of the gate (bundle 60)", () => {
  it("will not save without one", () => {
    expect(canSaveCorrection("")).toBe(false)
  })

  it("will not save on spaces", () => {
    // The server trims and refuses a blank reason too, so a Save that could
    // send them would be a control that looked ready for a request that was
    // never going to be taken.
    expect(canSaveCorrection("   ")).toBe(false)
    expect(canSaveCorrection("\t\n ")).toBe(false)
  })

  it("saves once there is one", () => {
    expect(canSaveCorrection("Came in on a bad line")).toBe(true)
  })
})

describe("what a correction says afterwards", () => {
  it("carries the reason into the bell line (IP:2842)", () => {
    expect(
      correctedNotice(
        "Adaeze Okafor",
        "PRESENT",
        "CSC 201",
        "  came in on a bad line  "
      )
    ).toBe(
      "Adaeze Okafor corrected to PRESENT on CSC 201 — “came in on a bad line” · logged beside the room's own figure; the sweep never overwrites your correction"
    )
  })

  it("counts this session's corrections, singular and plural (IP:2846)", () => {
    expect(correctionsNote(1)).toBe(
      "1 correction this session — each is logged with your name; the machine's figure stays visible in the audit trail."
    )
    expect(correctionsNote(3)).toBe(
      "3 corrections this session — each is logged with your name; the machine's figure stays visible in the audit trail."
    )
  })

  it("names the corrector beside the machine's figure", () => {
    expect(correctorLine({ correctedBy: "Femi Adeyemi" })).toBe(
      "Corrected by Femi Adeyemi"
    )
  })

  it("names nobody on a verdict carried in from a hand-marked slot", () => {
    // Those rows have source === null like a correction, but no author. A
    // "Corrected by" with nothing after it would be inventing one.
    expect(correctorLine({ correctedBy: null })).toBeNull()
    expect(correctorLine({ correctedBy: "  " })).toBeNull()
  })

  it("titles the register after the class it belongs to (IP:2838)", () => {
    expect(registerTitle("CSC 201", "Recursion clinic")).toBe(
      "Register — CSC 201 · Recursion clinic"
    )
  })
})

describe("the words for a class nobody measured", () => {
  it("reuses the student's own, rather than minting a second sentence", () => {
    expect(UNMEASURED).toBe("—")
    expect(NO_REGISTER).toBe("no register taken yet")
  })
})

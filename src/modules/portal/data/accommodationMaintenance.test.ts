import { describe, expect, it } from "vitest"

import { DASH } from "@/modules/portal/data/accommodation"
import {
  MAINTENANCE_COLUMNS,
  MAINTENANCE_EMPTY,
  MAINTENANCE_SUB,
  MINIMUM_FIX_NOTE,
  REPAIR_STAFF,
  RESOLVE_PLACEHOLDER,
  RESOLVE_SUB,
  assignDialog,
  assignedNotice,
  defaultAssignee,
  maintenanceChips,
  maintenanceRows,
  repairNextAction,
  repairStaffChips,
  resolveDialog,
  startedNotice,
} from "@/modules/portal/data/accommodationMaintenance"

import type { HallWithBeds, MaintenanceRow } from "@/services/accommodationApi"

/** Accommodation → Maintenance, and the assign and resolve dialogs. */

const localIso = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m, d, h, min).toISOString()

const hall: HallWithBeds = {
  id: 1,
  code: "MOR",
  name: "Moremi Hall",
  gender: "F",
  warden: "Mrs. B. Ogunleye",
  roomType: "std4",
  blocks: ["A"],
  floors: 3,
  roomsPerFloor: 8,
  bedsPerRoom: 4,
  closedToAllocation: false,
  bedCount: 96,
  beds: { occupied: 80, reserved: 0, vacant: 16, blocked: 0, total: 96 },
}

const repair: MaintenanceRow = {
  id: 71,
  reference: "HM-1041",
  hallId: 1,
  roomId: 11,
  bedId: 101,
  residentName: "Uzoamaka Adeyemi",
  residentMatric: "UNILAG/2023/41207",
  category: "Plumbing",
  urgency: "URGENT",
  description:
    "Shower pipe burst on the 1st floor bathroom — water reaching the corridor",
  mayEnter: true,
  status: "REPORTED",
  assignee: null,
  fixNote: null,
  reportedAt: localIso(2026, 9, 12, 9, 14),
  dueAt: localIso(2026, 9, 13, 9, 14),
  overdue: false,
  open: true,
}

describe("the table's shape", () => {
  it("carries the drawn sub, empty line and grid", () => {
    expect(MAINTENANCE_SUB).toBe(
      "Reported by residents in the student app · urgent within 24 hours, normal within 3 days · the resident confirms the fix or reopens it"
    )
    expect(MAINTENANCE_EMPTY).toBe("Nothing here.")
    expect(MAINTENANCE_COLUMNS).toBe(
      "86px minmax(0,2fr) minmax(0,1fr) 190px auto"
    )
  })
})

describe("the four chips (acMtChips, js:428)", () => {
  /*
   * No counts: the list is paged and answers one meta.total for the group it
   * was asked with, so three of the four numbers have no read behind them.
   */
  it("is the drawn labels against the API's own group keys, with no counts", () => {
    const chips = maintenanceChips("open")

    expect(chips.map((c) => c.label)).toEqual([
      "Open",
      "Awaiting resident",
      "Closed",
      "All",
    ])
    expect(chips.map((c) => c.key)).toEqual([
      "open",
      "resolved",
      "closed",
      "all",
    ])
    expect(chips.every((c) => c.nOn === false)).toBe(true)
    expect(chips[0].weight).toBe(600)
  })
})

describe("the next action by status (js:430)", () => {
  it("assigns a reported repair", () => {
    expect(repairNextAction("REPORTED")).toEqual({
      label: "Assign",
      act: "assign",
    })
  })

  it("assigns a reopened repair through the same route", () => {
    expect(repairNextAction("REOPENED")).toEqual({
      label: "Assign",
      act: "assign",
    })
  })

  it("starts work on an assigned repair", () => {
    expect(repairNextAction("ASSIGNED")).toEqual({
      label: "Start work",
      act: "start",
    })
  })

  it("resolves one in progress", () => {
    expect(repairNextAction("IN_PROGRESS")).toEqual({
      label: "Mark resolved",
      act: "resolve",
    })
  })

  it("leaves a resolved or closed repair to the resident", () => {
    expect(repairNextAction("RESOLVED")).toBeNull()
    expect(repairNextAction("CLOSED")).toBeNull()
  })
})

describe("the row's five cells (acMtRows, js:434)", () => {
  it("draws the reference, the urgency chip and the description", () => {
    const row = maintenanceRows([repair], [hall])[0]

    expect(row.ref).toBe("HM-1041")
    expect(row.urgency).toBe("URGENT")
    expect(row.urgencyTone).toBe("var(--neg)")
    expect(row.urgencyBg).toBe("var(--neg-bg)")
    expect(row.desc).toBe(repair.description)
    expect(row.status.text).toBe("REPORTED")
  })

  it("draws a normal repair in the quiet treatment", () => {
    const row = maintenanceRows([{ ...repair, urgency: "NORMAL" }], [hall])[0]

    expect(row.urgency).toBe("NORMAL")
    expect(row.urgencyTone).toBe("var(--txt3)")
    expect(row.urgencyBg).toBe("var(--panel)")
  })

  /*
   * The drawn meta names the room, and the repair row carries `roomId` and no
   * room number — so that one slot is the canvas's dash and the sentence keeps
   * its shape.
   */
  it("composes the drawn meta line, with the dash where the room is not served", () => {
    expect(maintenanceRows([repair], [hall])[0].meta).toBe(
      `Plumbing · Moremi Hall · ${DASH} · Uzoamaka Adeyemi · May enter when out`
    )
  })

  it("spells the other entry permission as drawn", () => {
    expect(
      maintenanceRows([{ ...repair, mayEnter: false }], [hall])[0].meta
    ).toContain("Only when the resident is in")
  })

  it("says 'Unassigned' until somebody has it", () => {
    expect(maintenanceRows([repair], [hall])[0].staff).toBe("Unassigned")
    expect(
      maintenanceRows([{ ...repair, assignee: "I. Musa" }], [hall])[0].staff
    ).toBe("I. Musa")
  })

  it("draws the due line while the repair is open", () => {
    expect(maintenanceRows([repair], [hall])[0].due).toBe("Due 13 Oct · 09:14")
    expect(maintenanceRows([repair], [hall])[0].dueColor).toBe("var(--txt4)")
  })

  /*
   * `overdue` is the SERVER'S — false for a RESOLVED row past its date — and
   * is read rather than recomputed from the clock.
   */
  it("draws the overdue line in the negative tone, on the server's own flag", () => {
    const row = maintenanceRows([{ ...repair, overdue: true }], [hall])[0]

    expect(row.due).toBe("Overdue · was due 13 Oct · 09:14")
    expect(row.dueColor).toBe("var(--neg)")
  })

  it("draws the reported line once the repair is closed", () => {
    const row = maintenanceRows(
      [{ ...repair, status: "CLOSED", open: false, overdue: false }],
      [hall]
    )[0]

    expect(row.due).toBe("Reported 12 Oct · 09:14")
    expect(row.dueColor).toBe("var(--txt4)")
  })

  it("draws dashes where the hall or the resident is not on the row", () => {
    expect(
      maintenanceRows(
        [{ ...repair, hallId: null, residentName: null }],
        [hall]
      )[0].meta
    ).toBe(`Plumbing · ${DASH} · ${DASH} · ${DASH} · May enter when out`)
  })

  it("keeps the server's order rather than re-sorting one page", () => {
    const normal = {
      ...repair,
      id: 72,
      reference: "HM-1042",
      urgency: "NORMAL",
    }
    const rows = maintenanceRows([normal, repair], [hall])

    expect(rows.map((r) => r.ref)).toEqual(["HM-1042", "HM-1041"])
  })
})

describe("the assign dialog (acM.assign, js:536)", () => {
  /*
   * A canvas fixture with no endpoint: AssignRepairRequest takes a free-text
   * assignee and no staff directory exists anywhere in the module.
   */
  it("chips the six drawn tradespeople with their trades", () => {
    expect(REPAIR_STAFF.map((s) => `${s.name} · ${s.trade}`)).toEqual([
      "I. Musa · Plumbing",
      "C. Obi · Electrical",
      "T. Lawal · Furniture",
      "F. Salami · Doors & locks",
      "B. Umeh · Cleaning",
      "PestAway Ltd · Pest control",
    ])
    expect(
      repairStaffChips("C. Obi").find((c) => c.key === "C. Obi")?.weight
    ).toBe(600)
  })

  it("pre-selects the tradesperson whose trade matches the category", () => {
    const row = maintenanceRows([repair], [hall])[0]

    expect(defaultAssignee(row)).toBe("I. Musa")
    expect(
      defaultAssignee(
        maintenanceRows([{ ...repair, category: "Cleaning" }], [hall])[0]
      )
    ).toBe("B. Umeh")
  })

  it("falls back to the first chip for a trade nobody on the list covers", () => {
    expect(
      defaultAssignee(
        maintenanceRows([{ ...repair, category: "Other" }], [hall])[0]
      )
    ).toBe("I. Musa")
  })

  it("pre-selects the previous tradesperson on a reopened repair", () => {
    const row = maintenanceRows(
      [{ ...repair, status: "REOPENED", assignee: "PestAway Ltd" }],
      [hall]
    )[0]

    expect(defaultAssignee(row)).toBe("PestAway Ltd")
  })

  it("is the drawn title, sub and toast", () => {
    const row = maintenanceRows([repair], [hall])[0]

    expect(assignDialog(row)).toEqual({
      title: "Assign HM-1041",
      sub: `Plumbing · ${repair.description}`,
      label: "Assign",
    })
    expect(assignedNotice("HM-1041", "I. Musa")).toBe(
      "HM-1041 assigned to I. Musa"
    )
  })
})

describe("starting and resolving", () => {
  it("reports a start in the drawn words", () => {
    expect(startedNotice("HM-1041")).toBe("HM-1041 — work started")
  })

  it("is the drawn resolve dialog, with the API's own note floor", () => {
    const row = maintenanceRows([repair], [hall])[0]

    expect(resolveDialog(row)).toEqual({
      title: "Resolve HM-1041",
      sub: "The resident confirms the fix or reopens it from the app.",
      label: "Mark resolved",
      notice: "HM-1041 resolved — waiting on the resident",
    })
    expect(RESOLVE_SUB).toBe(
      "The resident confirms the fix or reopens it from the app."
    )
    expect(RESOLVE_PLACEHOLDER).toBe("What was done — the resident reads this")
    expect(MINIMUM_FIX_NOTE).toBe(5)
  })
})

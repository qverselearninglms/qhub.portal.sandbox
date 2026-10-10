import { describe, expect, it } from "vitest"

import { DASH } from "@/modules/portal/data/accommodation"
import {
  ACTIVITY_ROWS,
  ACTIVITY_SUB,
  REOPEN_NOTICE,
  TODO_EMPTY,
  accBadgeCounts,
  activityRows,
  allocationLines,
  allocationMethodNote,
  allocationRunNotice,
  hallBars,
  overviewKpis,
  overviewTracker,
  phaseAction,
  phaseNote,
  reopenShown,
  runAllocationLabel,
  runDialogSub,
  todoRows,
  unreviewedWarning,
} from "@/modules/portal/data/accommodationOverview"

import type {
  AllocationSummary,
  AuditRow,
  CycleOverview,
  CycleRow,
  HallWithBeds,
} from "@/services/accommodationApi"

/**
 * Accommodation → Overview, and the `run` dialog it launches.
 *
 * Every sentence asserted here is the canvas's. The confirm bodies especially:
 * each is a promise about what a click does to other people's beds.
 */

const localIso = (y: number, m: number, d: number) =>
  new Date(y, m, d).toISOString()

const cycle: CycleRow = {
  id: 7,
  sessionId: 3,
  phase: "open",
  method: "priority",
  offerHours: 72,
  ballotSeed: 4127,
  eligibleLevels: { "100L": true, "200L": true },
  priorityGroups: { medical: true },
  appOpenAt: localIso(2026, 9, 1),
  appCloseAt: localIso(2026, 9, 17),
  allocDate: localIso(2026, 9, 19),
  checkinFrom: localIso(2026, 9, 26),
  checkinTo: localIso(2026, 10, 1),
  ranAt: null,
  autoOffersFreedBeds: false,
  refundPercent: 100,
  methodEditable: true,
}

const overview: CycleOverview = {
  cycle,
  beds: { total: 864, occupied: 760, reserved: 40, vacant: 60, blocked: 4 },
  applications: {
    live: 92,
    claimsToReview: 5,
    byStatus: { SUBMITTED: 80, WAITLISTED: 10, OFFERED: 2 },
  },
  money: {
    collected: { minor: 18000000, display: "₦180,000" },
    collectedGross: { minor: 18000000, display: "₦180,000" },
    refunded: { minor: 0, display: "₦0" },
    refundsDueCount: 2,
    refundsDue: { minor: 9000000, display: "₦90,000" },
  },
  todo: {
    claimsToReview: 5,
    pendingRequests: 3,
    urgentUnassignedRepairs: 1,
    refundsDue: 2,
    disputedConditionReports: 0,
  },
}

describe("the six KPI tiles (acKpis, js:309)", () => {
  it("is the drawn labels in the drawn order", () => {
    expect(overviewKpis(overview, 6).map((k) => k.label)).toEqual([
      "Bed spaces",
      "Occupied",
      "Reserved",
      "Vacant",
      "Applications",
      "Hostel fees collected",
    ])
  })

  it("draws each tile's figure and sub as the canvas composes them", () => {
    const tiles = overviewKpis(overview, 6)

    expect(tiles[0]).toMatchObject({ value: "864", sub: "6 halls" })
    expect(tiles[1]).toMatchObject({ value: "760", sub: "88% of beds" })
    expect(tiles[2]).toMatchObject({
      value: "40",
      sub: "offers + paid, not in yet",
    })
    expect(tiles[3]).toMatchObject({ value: "60", sub: "4 blocked" })
    expect(tiles[4]).toMatchObject({ value: "92", sub: "5 claims to review" })
    expect(tiles[5]).toMatchObject({
      value: "₦180,000",
      sub: "2 refunds due",
    })
  })

  it("colours the vacant figure only while there are vacancies", () => {
    expect(overviewKpis(overview, 6)[3].color).toBe("var(--accent)")

    const full = {
      ...overview,
      beds: { ...overview.beds, vacant: 0 },
    }
    expect(overviewKpis(full, 6)[3].color).toBe("var(--txt)")
  })

  it("says 'this cycle' when no refund is due, and singularises one", () => {
    const none = {
      ...overview,
      money: { ...overview.money, refundsDueCount: 0 },
    }
    expect(overviewKpis(none, 6)[5].sub).toBe("this cycle")

    const one = {
      ...overview,
      money: { ...overview.money, refundsDueCount: 1 },
    }
    expect(overviewKpis(one, 6)[5].sub).toBe("1 refund due")
  })

  it("divides by nothing safely on an institution with no beds", () => {
    const empty = {
      ...overview,
      beds: { total: 0, occupied: 0, reserved: 0, vacant: 0, blocked: 0 },
    }
    expect(overviewKpis(empty, 0)[1].sub).toBe("0% of beds")
  })
})

describe("the five-dot tracker (acSteps, js:317)", () => {
  it("draws the five labels and the five drawn subs", () => {
    const steps = overviewTracker(cycle, localIso(2027, 6, 31))

    expect(steps.map((s) => s.label)).toEqual([
      "Applications open",
      "Applications closed",
      "Allocation & offers",
      "Check-in",
      "In session",
    ])
    expect(steps.map((s) => s.sub)).toEqual([
      "1 – 17 Oct",
      "until 19 Oct 2026",
      "72h to pay",
      "26 Oct – 1 Nov 2026",
      "to Jul 2027",
    ])
  })

  it("marks the current step and fills the line behind it", () => {
    const steps = overviewTracker({ ...cycle, phase: "offers" }, null)

    expect(steps[0].dot).toBe("var(--accent)")
    expect(steps[1].line).toBe("var(--accent)")
    expect(steps[2].dot).toBe("var(--series2)")
    expect(steps[2].weight).toBe(600)
    expect(steps[3].dot).toBe("var(--line-strong)")
    expect(steps[4].lineOn).toBe(false)
  })

  it("draws the dash where the session's end was not served", () => {
    expect(overviewTracker(cycle, null)[4].sub).toBe(DASH)
  })
})

describe("the phase note (acPhaseNote, js:325)", () => {
  it("is the drawn sentence for each phase, verbatim", () => {
    expect(phaseNote(cycle)).toBe(
      "Students apply from the student app until 17 Oct 2026. Close applications to review claims and run the allocation."
    )
    expect(phaseNote({ ...cycle, phase: "closed" })).toBe(
      "Review priority claims, then run the allocation — it sends every offer at once."
    )
    expect(phaseNote({ ...cycle, phase: "offers" })).toBe(
      "Offers are out. Each lapses 72 hours after it's sent if unpaid, and the bed goes to the next on the waitlist automatically."
    )
    expect(phaseNote({ ...cycle, phase: "checkin" })).toBe(
      "Check paid students in at the hall office from Residents."
    )
    expect(phaseNote({ ...cycle, phase: "session" })).toBe(
      "The cycle is in session — requests, maintenance and check-outs continue."
    )
  })

  it("says nothing for a phase the canvas never drew a note for", () => {
    expect(phaseNote({ ...cycle, phase: "draft" })).toBe("")
  })
})

describe("the phase button and its confirm (PA, js:318)", () => {
  it("closes applications with the drawn confirm and the drawn toast", () => {
    const action = phaseAction(cycle, 80)

    expect(action).toMatchObject({
      label: "Close applications",
      act: "close",
      notice:
        "Applications closed — students who applied were told when allocation runs",
    })
    expect(action?.confirm).toEqual({
      title: "Close applications?",
      body: "Students can no longer apply or change their choices. You can reopen until the allocation runs. 80 applications are in.",
      label: "Close applications",
    })
  })

  it("opens the allocation dialog instead of a confirm when closed", () => {
    const action = phaseAction({ ...cycle, phase: "closed" }, 0)

    expect(action).toMatchObject({ label: "Run allocation…", act: "run" })
    expect(action?.confirm).toBeNull()
  })

  it("opens check-in with the drawn confirm", () => {
    const action = phaseAction({ ...cycle, phase: "offers" }, 0)

    expect(action?.label).toBe("Open check-in")
    expect(action?.confirm).toEqual({
      title: "Open check-in?",
      body: "Paid students can be checked in at the hall office. Offers still awaiting payment keep their deadlines; the waitlist keeps filling freed beds.",
      label: "Open check-in",
    })
    expect(action?.notice).toBe("Check-in opened — paid students notified")
  })

  it("ends check-in with the drawn confirm", () => {
    const action = phaseAction({ ...cycle, phase: "checkin" }, 0)

    expect(action?.confirm?.body).toBe(
      "The cycle moves to in session. Students who paid but haven't arrived keep their bed and can still be checked in at the hall office; the waitlist stops receiving automatic offers."
    )
    expect(action?.notice).toBe("Check-in ended — the cycle is in session")
  })

  it("draws no button once the cycle is in session", () => {
    expect(phaseAction({ ...cycle, phase: "session" }, 0)).toBeNull()
  })

  it("offers Reopen applications in the closed phase only", () => {
    expect(reopenShown({ ...cycle, phase: "closed" })).toBe(true)
    expect(reopenShown(cycle)).toBe(false)
    expect(reopenShown({ ...cycle, phase: "offers" })).toBe(false)
    expect(REOPEN_NOTICE).toBe("Applications reopened")
  })
})

describe("occupancy by hall (acHallBars, js:327)", () => {
  const hall: HallWithBeds = {
    id: 1,
    code: "MOR",
    name: "Moremi Hall",
    gender: "F",
    warden: "Mrs. B. Ogunleye",
    roomType: "std4",
    blocks: ["A", "B", "C"],
    floors: 3,
    roomsPerFloor: 8,
    bedsPerRoom: 4,
    closedToAllocation: false,
    bedCount: 288,
    beds: { occupied: 200, reserved: 40, vacant: 44, blocked: 4, total: 288 },
  }

  it("composes the drawn right-aligned label", () => {
    expect(hallBars([hall])[0].label).toBe(
      "200 occupied · 40 reserved · 44 vacant"
    )
  })

  it("turns the server's counts into the bar's widths", () => {
    const bar = hallBars([hall])[0]

    expect(bar.occW).toBe("69.4%")
    expect(bar.resW).toBe("13.9%")
    expect(bar.blkW).toBe("1.4%")
  })

  it("spells the hall's residents as the canvas does, and flags a closed hall", () => {
    expect(hallBars([hall])[0].gender).toBe("Women")
    expect(hallBars([{ ...hall, gender: "M" }])[0].gender).toBe("Men")
    expect(hallBars([{ ...hall, closedToAllocation: true }])[0].closedOn).toBe(
      true
    )
  })

  it("draws a hall with no beds at zero width rather than dividing by it", () => {
    const bar = hallBars([
      {
        ...hall,
        beds: { occupied: 0, reserved: 0, vacant: 0, blocked: 0, total: 0 },
      },
    ])[0]

    expect(bar.occW).toBe("0%")
  })
})

describe("'Needs you' (acTodo, js:331)", () => {
  it("draws the five rows in the drawn order with the drawn copy", () => {
    const rows = todoRows(overview.todo)

    expect(rows.map((r) => r.text)).toEqual([
      "5 priority claims to review",
      "3 resident requests",
      "1 urgent repair not assigned",
      "2 refunds due",
    ])
    expect(rows[0].sub).toBe(
      "Unreviewed claims are treated as general in the allocation"
    )
    expect(rows[0].label).toBe("Review")
    expect(rows[0].go).toEqual({ tab: "apps", group: "claims" })
    expect(rows[1].sub).toBe("Room changes and check-outs waiting on you")
    expect(rows[2].sub).toBe(
      "Urgent repairs are due within 24 hours of the report"
    )
    expect(rows[2].label).toBe("Assign")
    expect(rows[3].sub).toBe("Pay them at the bursary, then mark them refunded")
  })

  it("draws the disputed condition row when there is one", () => {
    const rows = todoRows({ ...overview.todo, disputedConditionReports: 2 })

    expect(rows[4]).toMatchObject({
      text: "2 check-in condition reports disputed",
      sub: "Raised as maintenance requests so nothing is charged at check-out",
      label: "Open",
    })
  })

  it("singularises each row at one", () => {
    const rows = todoRows({
      claimsToReview: 1,
      pendingRequests: 1,
      urgentUnassignedRepairs: 1,
      refundsDue: 1,
      disputedConditionReports: 1,
    })

    expect(rows.map((r) => r.text)).toEqual([
      "1 priority claim to review",
      "1 resident request",
      "1 urgent repair not assigned",
      "1 refund due",
      "1 check-in condition report disputed",
    ])
  })

  it("draws the empty line and no rows when nothing waits", () => {
    expect(
      todoRows({
        claimsToReview: 0,
        pendingRequests: 0,
        urgentUnassignedRepairs: 0,
        refundsDue: 0,
        disputedConditionReports: 0,
      })
    ).toEqual([])
    expect(TODO_EMPTY).toBe(
      "Nothing waiting — claims, requests, urgent repairs and refunds land here."
    )
  })
})

describe("Activity (acAudit, js:369)", () => {
  /**
   * `text` is a SERVED string in every case below, lifted from the API's own
   * `AccommodationAuditSentenceTest`, which compares each template character
   * for character against `qhub_handoff/b75/ACCOMMODATION_AUDIT.md`.
   */
  const served = (over: Partial<AuditRow> = {}): AuditRow => ({
    id: 91,
    action: "residency.checked_in",
    actionLabel: "Resident checked in",
    text: "Mrs. B. Ogunleye checked Ada Obi into Moremi Hall · Room A104 · Bed B",
    entityType: "AccommodationResidency",
    entityId: 12,
    actor: { id: 4, name: "Mrs. B. Ogunleye" },
    role: "Hall office",
    at: new Date(2026, 9, 12, 14, 5).toISOString(),
    ...over,
  })

  it("carries the served sentence through untouched", () => {
    const [row] = activityRows([served()])

    expect(row.text).toBe(
      "Mrs. B. Ogunleye checked Ada Obi into Moremi Hall · Room A104 · Bed B"
    )
  })

  it("draws the role and the time, as the spec's own example reads", () => {
    expect(activityRows([served()])[0].second).toBe(
      "Hall office · 12 Oct · 14:05"
    )
    expect(activityRows([served({ role: "Registry" })])[0].second).toBe(
      "Registry · 12 Oct · 14:05"
    )
  })

  it("drops the word and keeps the row when no role was ruled", () => {
    const rows = activityRows([served({ role: null })])

    // A row is never hidden because a slot is missing, and no word is
    // invented in the gap — the second line is the time alone.
    expect(rows).toHaveLength(1)
    expect(rows[0].second).toBe("12 Oct · 14:05")
  })

  it("draws the dash where no timestamp was served", () => {
    expect(activityRows([served({ at: null })])[0].second).toBe(
      `Hall office · ${DASH}`
    )
  })

  it("keeps the canvas's seven rows out of a larger page", () => {
    const page = Array.from({ length: 8 }, (_, i) => served({ id: i + 1 }))

    expect(activityRows(page)).toHaveLength(ACTIVITY_ROWS)
    expect(activityRows(page).map((r) => r.id)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it("draws no rows, and no empty copy, on an empty page", () => {
    // The canvas draws NO empty state for this card, unlike "Needs you" —
    // so there is no constant here to assert, which is the point.
    expect(activityRows([])).toEqual([])
    expect(ACTIVITY_SUB).toBe("Every change is logged with who made it")
  })
})

describe("the badge counts", () => {
  it("takes the four from the same todo the tiles read", () => {
    expect(accBadgeCounts(overview.todo)).toEqual({
      apps: 5,
      res: 3,
      maint: 1,
      pay: 2,
      total: 11,
    })
  })
})

describe("the run-allocation dialog (acM.run, js:534)", () => {
  const summary: AllocationSummary = {
    pool: 92,
    offers: 36,
    waitlisted: { F: 8, M: 48 },
    by_hall: { FAG: 12, MOR: 24 },
    ineligible: 4,
    roommate_pairings: 3,
    unreviewed_claims: 5,
    method: "priority",
    seed: 4127,
  }

  it("draws the sub with the cycle's own payment window", () => {
    expect(runDialogSub(72)).toBe(
      "Every offer goes out at once and the clock starts: students have 72 hours to pay."
    )
  })

  it("draws the five numeric lines as the canvas composes them", () => {
    expect(allocationLines(summary)).toEqual([
      { n: "92", t: "applications in the pool" },
      { n: "36", t: "offers would go out — FAG 12 · MOR 24" },
      { n: "56", t: "waitlisted — 8 women, 48 men, in ballot order" },
      { n: "3", t: "mutual roommate requests placed together" },
      { n: "4", t: "not offered — their level isn't eligible this cycle" },
    ])
  })

  it("drops the fifth line when nobody is ineligible, as drawn", () => {
    expect(allocationLines({ ...summary, ineligible: 0 })).toHaveLength(4)
  })

  it("warns about unreviewed claims in both drawn numbers", () => {
    expect(unreviewedWarning(summary)).toBe(
      "5 priority claims are still unreviewed — they will be treated as general. Review first if that matters."
    )
    expect(unreviewedWarning({ ...summary, unreviewed_claims: 1 })).toBe(
      "1 priority claim is still unreviewed — it will be treated as general. Review first if that matters."
    )
    expect(unreviewedWarning({ ...summary, unreviewed_claims: 0 })).toBe("")
  })

  it("footnotes the method, both variants verbatim", () => {
    expect(allocationMethodNote(summary)).toBe(
      "Method: verified priority groups first (medical → final year → freshers → international → teams), then a seeded ballot (seed 4127)."
    )
    expect(allocationMethodNote({ ...summary, method: "fcfs" })).toBe(
      "Method: first come, first served."
    )
  })

  it("labels the primary with the number it would send", () => {
    expect(runAllocationLabel(summary)).toBe("Run & send 36 offers")
  })

  it("reports the run in the drawn words", () => {
    expect(allocationRunNotice(summary)).toBe(
      "Allocation run — 36 offers sent, 56 waitlisted"
    )
  })
})

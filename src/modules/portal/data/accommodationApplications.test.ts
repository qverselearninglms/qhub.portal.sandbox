import { describe, expect, it } from "vitest"

import { DASH } from "@/modules/portal/data/accommodation"
import {
  APPLICATIONS_COLUMNS,
  APPLICATIONS_EMPTY,
  APPLICATIONS_HEADERS,
  APPLICATIONS_SEARCH_PLACEHOLDER,
  CLAIM_REJECT_PLACEHOLDER,
  MINIMUM_REASON,
  REVOKE_NOTICE,
  REVOKE_PLACEHOLDER,
  appGenderChips,
  appGroupChips,
  applicationDialog,
  applicationRows,
  applicationsNote,
  bedShortLabel,
  reasonAccepted,
  revokeConfirm,
} from "@/modules/portal/data/accommodationApplications"

import type {
  ApplicationDetail,
  ApplicationRow,
  CycleOverview,
  HallWithBeds,
} from "@/services/accommodationApi"

/** Accommodation → Applications, and the drawn application drawer. */

const localIso = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m, d, h, min).toISOString()

const hall = (id: number, code: string, name: string): HallWithBeds => ({
  id,
  code,
  name,
  gender: "F",
  warden: "Mrs. B. Ogunleye",
  roomType: "std4",
  blocks: ["A"],
  floors: 3,
  roomsPerFloor: 8,
  bedsPerRoom: 4,
  closedToAllocation: false,
  bedCount: 96,
  beds: { occupied: 80, reserved: 4, vacant: 10, blocked: 2, total: 96 },
})

const halls = [hall(1, "MOR", "Moremi Hall"), hall(2, "FAG", "Fagunwa Hall")]

const row: ApplicationRow = {
  id: 41,
  cycleId: 7,
  studentId: 900,
  userId: 901,
  name: "Adaeze Okafor",
  matric: "UNILAG/2023/41207",
  level: "200L",
  gender: "F",
  programme: "Computer Science",
  status: "SUBMITTED",
  prefs: ["MOR", "FAG", "KOF"],
  roomType: "any",
  anyHall: true,
  roommateMatric: null,
  waitlistRank: null,
  rejoined: false,
  submittedAt: localIso(2026, 9, 12, 9, 14),
  offeredAt: null,
  expiresAt: null,
  paidReference: null,
  paidAmount: { minor: 0, display: "₦0" },
  bed: null,
  claim: null,
  manuallyAllocatable: false,
  holdsABed: false,
}

const overview: CycleOverview = {
  cycle: {
    id: 7,
    sessionId: 3,
    phase: "open",
    method: "priority",
    offerHours: 72,
    ballotSeed: 1,
    eligibleLevels: {},
    priorityGroups: {},
    appOpenAt: null,
    appCloseAt: null,
    allocDate: null,
    checkinFrom: null,
    checkinTo: null,
    ranAt: null,
    autoOffersFreedBeds: false,
    refundPercent: 100,
    methodEditable: true,
  },
  beds: { total: 0, occupied: 0, reserved: 0, vacant: 0, blocked: 0 },
  applications: {
    live: 92,
    claimsToReview: 5,
    byStatus: {
      SUBMITTED: 60,
      WAITLISTED: 20,
      OFFERED: 6,
      PAID: 3,
      CHECKED_IN: 1,
      LAPSED: 1,
      WITHDRAWN: 1,
    },
  },
  money: {
    collected: { minor: 0, display: "₦0" },
    collectedGross: { minor: 0, display: "₦0" },
    refunded: { minor: 0, display: "₦0" },
    refundsDueCount: 0,
    refundsDue: { minor: 0, display: "₦0" },
  },
  todo: {
    claimsToReview: 5,
    pendingRequests: 0,
    urgentUnassignedRepairs: 0,
    refundsDue: 0,
    disputedConditionReports: 0,
  },
}

describe("the table's shape", () => {
  it("names the six drawn columns in the drawn order", () => {
    expect(APPLICATIONS_HEADERS).toEqual([
      "APPLICANT",
      "LEVEL",
      "CHOICES",
      "PRIORITY",
      "APPLIED",
      "STATUS",
    ])
  })

  it("uses the drawn grid", () => {
    expect(APPLICATIONS_COLUMNS).toBe(
      "minmax(0,1.5fr) 74px minmax(0,1fr) minmax(0,1.2fr) 70px 190px"
    )
  })

  it("carries the drawn placeholder and empty line", () => {
    expect(APPLICATIONS_SEARCH_PLACEHOLDER).toBe("Search name or matric number")
    expect(APPLICATIONS_EMPTY).toBe("No applications match.")
  })
})

describe("the eight status chips (acApChips, js:348)", () => {
  it("is the drawn labels in the drawn order", () => {
    expect(appGroupChips("all", overview, false).map((c) => c.label)).toEqual([
      "All",
      "Claims to review",
      "Submitted",
      "Waitlisted",
      "Offer out",
      "Paid",
      "Checked in",
      "Closed",
    ])
  })

  it("uses the API's own group keys, so a chip cannot ask for a group it refuses", () => {
    expect(appGroupChips("all", overview, false).map((c) => c.key)).toEqual([
      "all",
      "claims",
      "SUBMITTED",
      "WAITLISTED",
      "OFFERED",
      "PAID",
      "CHECKED_IN",
      "closed",
    ])
  })

  it("counts from the one overview read, collapsing the closed statuses", () => {
    const chips = appGroupChips("all", overview, false)

    expect(chips[0].n).toBe("92")
    expect(chips[1].n).toBe("5")
    expect(chips[2].n).toBe("60")
    // LAPSED + WITHDRAWN.
    expect(chips[7].n).toBe("2")
  })

  /*
   * The honesty rule: no endpoint serves a tally narrowed by the gender chip
   * or the search, so rather than print a number that disagrees with the rows
   * the chips go without one — the canvas's own no-count variant.
   */
  it("drops every count once a gender chip or the search narrows the table", () => {
    const chips = appGroupChips("all", overview, true)

    expect(chips.every((c) => c.nOn === false)).toBe(true)
  })

  it("drops every count while the overview read has not answered", () => {
    expect(
      appGroupChips("all", undefined, false).every((c) => c.nOn === false)
    ).toBe(true)
  })

  it("marks the active chip", () => {
    const chips = appGroupChips("OFFERED", overview, false)

    expect(chips.find((c) => c.key === "OFFERED")?.weight).toBe(600)
    expect(chips.find((c) => c.key === "all")?.weight).toBe(500)
  })
})

describe("the three gender chips (acApGChips, js:350)", () => {
  it("is drawn with no counts at all", () => {
    const chips = appGenderChips("all")

    expect(chips.map((c) => c.label)).toEqual(["Everyone", "Women", "Men"])
    expect(chips.every((c) => c.nOn === false)).toBe(true)
  })
})

describe("the header note (acApNote, js:362)", () => {
  it("is the drawn sentence for each phase", () => {
    expect(applicationsNote("open")).toBe(
      "Applications are open — the allocation runs after you close them."
    )
    expect(applicationsNote("closed")).toBe(
      "Applications are closed. Run the allocation from Overview when claims are reviewed."
    )
    expect(applicationsNote("offers")).toBe(
      "Freed beds go to the waitlist in order, automatically."
    )
    expect(applicationsNote("session")).toBe(
      "Freed beds go to the waitlist in order, automatically."
    )
  })
})

describe("the row's six cells (acApRows, js:355)", () => {
  const now = Date.parse("2026-10-20T12:00:00Z")

  it("composes the level, the choices and the applied date as drawn", () => {
    const cells = applicationRows([row], {
      halls,
      waitlistPositions: new Map(),
      now,
    })[0]

    expect(cells).toMatchObject({
      name: "Adaeze Okafor",
      matric: "UNILAG/2023/41207",
      level: "200L · F",
      prefs: "MOR › FAG › KOF · any",
      claim: "None",
      claimOn: false,
      when: "12 Oct",
    })
    expect(cells.status.text).toBe("SUBMITTED")
  })

  it("drops the ' · any' clause for a choices-only applicant", () => {
    expect(
      applicationRows([{ ...row, anyHall: false }], {
        halls,
        waitlistPositions: new Map(),
        now,
      })[0].prefs
    ).toBe("MOR › FAG › KOF")
  })

  it("names the claim's group and pills its status when there is one", () => {
    const cells = applicationRows(
      [
        {
          ...row,
          claim: {
            id: 1,
            applicationId: row.id,
            type: "medical",
            status: "PENDING",
            auto: false,
            rejectReason: null,
            verifiedBy: null,
            decidedAt: null,
            hasDocument: true,
          },
        },
      ],
      { halls, waitlistPositions: new Map(), now }
    )[0]

    expect(cells.claim).toBe("Medical or disability")
    expect(cells.claimOn).toBe(true)
    expect(cells.claimBadge.text).toBe("PENDING")
    expect(cells.claimBadge.tone).toBe("var(--warn)")
  })

  it("subs an offer with its countdown", () => {
    const cells = applicationRows(
      [
        {
          ...row,
          status: "OFFERED",
          expiresAt: new Date(now + 52 * 3600000).toISOString(),
          bed: {
            id: 5,
            label: "Moremi Hall · Room A104 · Bed B",
            state: "res",
          },
        },
      ],
      { halls, waitlistPositions: new Map(), now }
    )[0]

    expect(cells.sub).toBe("2d 4h left")
  })

  it("subs a waitlisted applicant with their place in their own queue", () => {
    const cells = applicationRows(
      [{ ...row, status: "WAITLISTED", waitlistRank: 14 }],
      { halls, waitlistPositions: new Map([[row.id, 3]]), now }
    )[0]

    expect(cells.sub).toBe("#3 on the women's list")
  })

  it("subs a bed-holder with the drawn hall code and room number", () => {
    const cells = applicationRows(
      [
        {
          ...row,
          status: "CHECKED_IN",
          bed: {
            id: 5,
            label: "Moremi Hall · Room A104 · Bed B",
            state: "occ",
          },
        },
      ],
      { halls, waitlistPositions: new Map(), now }
    )[0]

    expect(cells.sub).toBe("MOR A104")
  })

  it("leaves the sub empty where nothing is drawn for it", () => {
    expect(
      applicationRows([row], { halls, waitlistPositions: new Map(), now })[0]
        .sub
    ).toBe("")
  })
})

describe("the short bed label", () => {
  it("reads the code off the halls list and the room off the label", () => {
    expect(bedShortLabel("Fagunwa Hall · Room B201 · Bed A", halls)).toBe(
      "FAG B201"
    )
  })

  /*
   * A code is not part of a label, so half a label is not a substitute: the
   * drawn empty sub is better than "Moremi B201".
   */
  it("says nothing rather than guess when the hall is not in the list", () => {
    expect(bedShortLabel("Sodeinde Hall · Room A104 · Bed B", halls)).toBe("")
    expect(bedShortLabel("Moremi Hall · somewhere else", halls)).toBe("")
  })
})

describe("the application drawer (acM.app, js:498)", () => {
  const now = Date.parse("2026-10-20T12:00:00Z")

  const detail: ApplicationDetail = {
    ...row,
    status: "OFFERED",
    roomType: "std2",
    expiresAt: new Date(now + 52 * 3600000).toISOString(),
    bed: { id: 5, label: "Moremi Hall · Room A104 · Bed B", state: "res" },
    paidReference: null,
    manuallyAllocatable: true,
    history: [
      {
        body: "Offered Moremi Hall · Room A104 · Bed B",
        occurredAt: localIso(2026, 9, 19, 10, 0),
      },
      {
        body: "Application submitted",
        occurredAt: localIso(2026, 9, 12, 9, 14),
      },
    ],
  }

  it("titles with the applicant and subs with the drawn four facts", () => {
    const view = applicationDialog(detail, {
      halls,
      waitlistPosition: null,
      checkInOpen: false,
      now,
    })

    expect(view.title).toBe("Adaeze Okafor")
    expect(view.sub).toBe(
      "UNILAG/2023/41207 · 200L · Computer Science · Female"
    )
    expect(view.status.text).toBe("OFFER OUT")
  })

  it("lists the seven facts in the drawn order with the drawn keys", () => {
    const view = applicationDialog(detail, {
      halls,
      waitlistPosition: null,
      checkInOpen: false,
      now,
    })

    expect(view.facts.map((f) => f.k)).toEqual([
      "Hall choices",
      "Room type",
      "If choices are full",
      "Roommate request",
      "Submitted",
      "Bed",
      "Payment",
    ])
    expect(view.facts[0].v).toBe("1. Moremi Hall  2. Fagunwa Hall  3. KOF")
    expect(view.facts[1].v).toBe("Standard · 2 per room")
    expect(view.facts[2].v).toBe("Offer any hall")
    expect(view.facts[3].v).toBe("None")
    expect(view.facts[4].v).toBe("12 Oct · 09:14")
    expect(view.facts[5].v).toBe("Moremi Hall · Room A104 · Bed B · 2d 4h left")
    expect(view.facts[6].v).toBe(DASH)
  })

  it("says 'Any' for an applicant who asked for no room type", () => {
    const view = applicationDialog(
      { ...detail, roomType: "any" },
      { halls, waitlistPosition: null, checkInOpen: false, now }
    )

    expect(view.facts[1].v).toBe("Any")
  })

  it("draws the waitlist place in the bed row for a waitlisted applicant", () => {
    const view = applicationDialog(
      { ...detail, status: "WAITLISTED", bed: null },
      { halls, waitlistPosition: 3, checkInOpen: false, now }
    )

    expect(view.facts[5].v).toBe("#3 on the women's list")
  })

  it("draws the payment reference and amount once there is one", () => {
    const view = applicationDialog(
      {
        ...detail,
        status: "PAID",
        paidReference: "HST-1041",
        paidAmount: { minor: 18000000, display: "₦180,000" },
      },
      { halls, waitlistPosition: null, checkInOpen: true, now }
    )

    expect(view.facts[6].v).toBe("HST-1041 · ₦180,000")
    expect(view.checkinOn).toBe(true)
  })

  it("draws the dash for choices nobody made", () => {
    const view = applicationDialog(
      { ...detail, prefs: [] },
      { halls, waitlistPosition: null, checkInOpen: false, now }
    )

    expect(view.facts[0].v).toBe(DASH)
  })

  it("reads 'Waitlist me for my choices only' off anyHall", () => {
    const view = applicationDialog(
      { ...detail, anyHall: false },
      { halls, waitlistPosition: null, checkInOpen: false, now }
    )

    expect(view.facts[2].v).toBe("Waitlist me for my choices only")
  })

  /*
   * The drawn clause is "{matric} · mutual" or "{matric} · not mutual —
   * ignored", and nothing on the wire answers mutuality. The matric stands
   * alone rather than carrying a claim the API cannot support.
   */
  it("prints a named roommate's matric with no mutuality claim", () => {
    const view = applicationDialog(
      { ...detail, roommateMatric: "UNILAG/2023/12345" },
      { halls, waitlistPosition: null, checkInOpen: false, now }
    )

    expect(view.facts[3].v).toBe("UNILAG/2023/12345")
  })

  it("draws the claim panel with the group, the note, the file and the reason", () => {
    const view = applicationDialog(
      {
        ...detail,
        claim: {
          id: 1,
          applicationId: detail.id,
          type: "intl",
          status: "REJECTED",
          auto: false,
          rejectReason: "The passport page was unreadable",
          verifiedBy: 2,
          decidedAt: localIso(2026, 9, 18),
          hasDocument: true,
          note: "Exchange student from Ghana",
          documentPath: "claims/7/41/passport.pdf",
        },
      },
      { halls, waitlistPosition: null, checkInOpen: false, now }
    )

    expect(view.claim).toEqual({
      group: "International student",
      status: {
        text: "REJECTED",
        tone: "var(--neg)",
        bg: "var(--neg-bg)",
      },
      note: "Exchange student from Ghana",
      document: "passport.pdf",
      reason: "Reason: The passport page was unreadable",
      reviewOn: false,
    })
  })

  it("opens the review row on a pending claim only", () => {
    const pending = applicationDialog(
      {
        ...detail,
        claim: {
          id: 1,
          applicationId: detail.id,
          type: "medical",
          status: "PENDING",
          auto: false,
          rejectReason: null,
          verifiedBy: null,
          decidedAt: null,
          hasDocument: false,
        },
      },
      { halls, waitlistPosition: null, checkInOpen: false, now }
    )

    expect(pending.claim?.reviewOn).toBe(true)
    expect(pending.claim?.document).toBe("")
  })

  it("draws no claim panel for an applicant with none", () => {
    const view = applicationDialog(detail, {
      halls,
      waitlistPosition: null,
      checkInOpen: false,
      now,
    })

    expect(view.claim).toBeNull()
  })

  it("gates the by-hand button on the server's own manuallyAllocatable", () => {
    expect(
      applicationDialog(detail, {
        halls,
        waitlistPosition: null,
        checkInOpen: false,
        now,
      }).manualOn
    ).toBe(true)
    expect(
      applicationDialog(
        { ...detail, manuallyAllocatable: false },
        { halls, waitlistPosition: null, checkInOpen: false, now }
      ).manualOn
    ).toBe(false)
  })

  it("offers the revoke row on an offer out and nowhere else", () => {
    expect(
      applicationDialog(detail, {
        halls,
        waitlistPosition: null,
        checkInOpen: false,
        now,
      }).revokeOn
    ).toBe(true)
    expect(
      applicationDialog(
        { ...detail, status: "PAID" },
        { halls, waitlistPosition: null, checkInOpen: false, now }
      ).revokeOn
    ).toBe(false)
  })

  it("lists the history the server sent, newest first, with its timestamps", () => {
    const view = applicationDialog(detail, {
      halls,
      waitlistPosition: null,
      checkInOpen: false,
      now,
    })

    expect(view.history).toEqual([
      {
        when: "19 Oct · 10:00",
        text: "Offered Moremi Hall · Room A104 · Bed B",
      },
      { when: "12 Oct · 09:14", text: "Application submitted" },
    ])
  })
})

describe("the revoke row", () => {
  it("carries the drawn placeholders", () => {
    expect(CLAIM_REJECT_PLACEHOLDER).toBe(
      "Reason, if rejecting (the student reads it)"
    )
    expect(REVOKE_PLACEHOLDER).toBe(
      "Reason for revoking this offer (the student reads it)"
    )
  })

  it("quotes the reason back in the drawn confirm, in curly quotes", () => {
    expect(revokeConfirm("Adaeze Okafor", "Fees not cleared")).toEqual({
      title: "Revoke Adaeze Okafor's offer?",
      body: "The bed is released to the next on the waitlist and the student is told why: “Fees not cleared”.",
      label: "Revoke offer",
    })
    expect(REVOKE_NOTICE).toBe("Offer revoked — bed released")
  })

  it("holds the API's own five-character floor on a reason", () => {
    expect(MINIMUM_REASON).toBe(5)
    expect(reasonAccepted("abcd")).toBe(false)
    expect(reasonAccepted("abcde")).toBe(true)
    expect(reasonAccepted("    abcde   ")).toBe(true)
    expect(reasonAccepted("      ")).toBe(false)
  })
})

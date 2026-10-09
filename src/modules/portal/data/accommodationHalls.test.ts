import { describe, expect, it } from "vitest"

import { DASH } from "@/modules/portal/data/accommodation"
import {
  ADD_HALL_HAS_ROUTE,
  ADD_HALL_LABEL,
  BLOCK_PLACEHOLDER,
  FLOOR_WORDS_DRAWN,
  MANUAL_CANDIDATES_EMPTY,
  MANUAL_CANDIDATES_LABEL,
  MANUAL_NO_BED,
  MANUAL_PICK_STUDENT,
  MANUAL_REASON_PLACEHOLDER,
  MANUAL_ALLOCATION_HINT,
  ROOM_LEGEND,
  ROOM_LEGEND_HINT,
  bedDrawer,
  blockChips,
  blockDialog,
  floorChips,
  gridSelection,
  hallHeader,
  hallToggleConfirm,
  hallTiles,
  manualCandidates,
  manualDialogSub,
  manualHallChips,
  roomTiles,
  unblockNotice,
} from "@/modules/portal/data/accommodationHalls"

import type {
  ApplicationRow,
  BedDetail,
  HallWithBeds,
  RoomRow,
} from "@/services/accommodationApi"

/** Accommodation → Halls & rooms, the bed drawer and the by-hand dialog. */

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
  bedCount: 96,
  beds: { occupied: 60, reserved: 10, vacant: 24, blocked: 2, total: 96 },
}

const other: HallWithBeds = {
  ...hall,
  id: 2,
  code: "JAJ",
  name: "Jaja Hall",
  gender: "M",
  roomType: "std2",
  blocks: ["A"],
  floors: 1,
  beds: { occupied: 1, reserved: 0, vacant: 3, blocked: 0, total: 4 },
}

describe("the hall rail's tiles (acHalls, js:365)", () => {
  it("composes the drawn meta and the drawn vacancy line", () => {
    const tile = hallTiles([hall], 1)[0]

    expect(tile.name).toBe("Moremi Hall")
    expect(tile.nums).toBe("24 vacant of 96")
    // The fee has no read on this module, so the drawn sentence keeps its
    // shape and the figure is the canvas's absent-value dash.
    expect(tile.meta).toBe(`Women · Standard · 4 per room · ${DASH}`)
  })

  it("marks the selected tile with the accent-soft fill and border", () => {
    const [selected, unselected] = hallTiles([hall, other], 1)

    expect(selected.bg).toBe("var(--accent-soft)")
    expect(selected.brd).toBe("var(--accent-brd)")
    expect(unselected.bg).toBe("var(--panel)")
    expect(unselected.brd).toBe("transparent")
  })

  it("flags a hall closed to allocation", () => {
    expect(
      hallTiles([{ ...hall, closedToAllocation: true }], 1)[0].closedOn
    ).toBe(true)
  })

  it("turns the server's counts into the stacked bar's widths", () => {
    const tile = hallTiles([hall], 1)[0]

    expect(tile.occW).toBe("62.5%")
    expect(tile.resW).toBe("10.4%")
    expect(tile.blkW).toBe("2.1%")
  })
})

describe("the selected hall's card (acHall, js:369)", () => {
  it("composes the drawn meta, pluralising the blocks", () => {
    expect(hallHeader(hall)).toEqual({
      name: "Moremi Hall",
      meta: `Women · 3 blocks · 3 floors · Standard · 4 per room · ${DASH} per session`,
      warden: "Warden: Mrs. B. Ogunleye",
      closedOn: false,
      toggleLabel: "Close to new allocations",
    })
  })

  it("singularises a one-block hall", () => {
    expect(hallHeader(other).meta).toContain("1 block ·")
  })

  it("draws the dash for a hall with no warden on record", () => {
    expect(hallHeader({ ...hall, warden: null }).warden).toBe(`Warden: ${DASH}`)
  })

  it("flips the toggle's label once the hall is closed", () => {
    expect(hallHeader({ ...hall, closedToAllocation: true }).toggleLabel).toBe(
      "Reopen to allocation"
    )
  })
})

describe("the hall toggle's two confirms (js:372)", () => {
  it("is the drawn close confirm and its toast", () => {
    expect(hallToggleConfirm(hall)).toEqual({
      title: "Close Moremi Hall to new allocations?",
      body: "Current residents and paid students keep their beds. No new offers go to this hall — the allocation and the waitlist skip it.",
      label: "Close to allocations",
      notice: "Moremi Hall closed to new allocations",
    })
  })

  it("is the drawn reopen confirm and its toast", () => {
    expect(hallToggleConfirm({ ...hall, closedToAllocation: true })).toEqual({
      title: "Reopen Moremi Hall?",
      body: "Vacant beds here become available to the allocation and the waitlist again.",
      label: "Reopen",
      notice: "Moremi Hall reopened",
    })
  })
})

describe("the block and floor chips (js:375)", () => {
  it("labels the blocks as drawn and marks the active one", () => {
    const chips = blockChips(hall, "B")

    expect(chips.map((c) => c.label)).toEqual(["Block A", "Block B", "Block C"])
    expect(chips[1].weight).toBe(600)
    expect(chips.every((c) => c.nOn === false)).toBe(true)
  })

  it("labels the floors with the drawn words", () => {
    expect(FLOOR_WORDS_DRAWN).toEqual(["Ground", "1st", "2nd", "3rd", "4th"])
    expect(floorChips(hall, 1).map((c) => c.label)).toEqual([
      "Ground floor",
      "1st floor",
      "2nd floor",
    ])
  })

  it("falls through to a bare ordinal past the drawn words", () => {
    expect(floorChips({ ...hall, floors: 6 }, 1)[5].label).toBe("6th floor")
  })

  it("clamps a block or floor the hall does not have", () => {
    expect(gridSelection(hall, "Z", 9)).toEqual({ block: "A", floor: 1 })
    expect(gridSelection(hall, "C", 3)).toEqual({ block: "C", floor: 3 })
    expect(gridSelection(hall, null, null)).toEqual({ block: "A", floor: 1 })
  })
})

describe("the room grid (acRooms, js:379)", () => {
  const room: RoomRow = {
    id: 11,
    roomNumber: "A104",
    block: "A",
    floor: 1,
    capacity: 4,
    occupied: 2,
    beds: [
      {
        id: 101,
        roomId: 11,
        letter: "A",
        state: "occ",
        stateLabel: "OCCUPIED",
        keyNumber: "K-1",
        blockReason: null,
        blockedBy: null,
      },
      {
        id: 102,
        roomId: 11,
        letter: "B",
        state: "occ",
        stateLabel: "OCCUPIED",
        keyNumber: null,
        blockReason: null,
        blockedBy: null,
      },
      {
        id: 103,
        roomId: 11,
        letter: "C",
        state: "vac",
        stateLabel: "VACANT",
        keyNumber: null,
        blockReason: null,
        blockedBy: null,
      },
      {
        id: 104,
        roomId: 11,
        letter: "D",
        state: "blk",
        stateLabel: "BLOCKED",
        keyNumber: null,
        blockReason: "Broken frame",
        blockedBy: "Registry · 3 Oct",
      },
    ],
  }

  it("prints the drawn occupied-over-total line, counting occupied only", () => {
    expect(roomTiles([room], null)[0].line).toBe("2/4")
  })

  it("swatches each bed by its state", () => {
    const beds = roomTiles([room], null)[0].beds

    expect(beds[0]).toMatchObject({ bg: "var(--accent)", brd: "var(--accent)" })
    expect(beds[2]).toMatchObject({
      bg: "var(--card)",
      brd: "var(--line-strong)",
    })
    expect(beds[3]).toMatchObject({ bg: "var(--neg-bg)", brd: "var(--neg)" })
  })

  it("rings the selected bed in the text colour", () => {
    const beds = roomTiles([room], 103)[0].beds

    expect(beds[2].ring).toBe("0 0 0 2px var(--txt)")
    expect(beds[2].brd).toBe("var(--txt)")
    expect(beds[0].ring).toBe("none")
  })

  it("keeps the drawn legend and its hint", () => {
    expect(ROOM_LEGEND.map((l) => l.label)).toEqual([
      "Occupied",
      "Reserved",
      "Vacant",
      "Blocked",
    ])
    expect(ROOM_LEGEND_HINT).toBe("Click a bed to manage it")
  })
})

describe("the bed drawer (acBed, js:384)", () => {
  const base: BedDetail = {
    id: 101,
    roomId: 11,
    letter: "B",
    state: "occ",
    stateLabel: "OCCUPIED",
    keyNumber: "K-114",
    blockReason: null,
    blockedBy: null,
    label: "Moremi Hall · Room A104 · Bed B",
    hall,
    application: null,
    occupant: null,
  }

  it("draws the occupant line for a Qverse resident", () => {
    const drawer = bedDrawer(
      {
        ...base,
        application: {
          id: 41,
          cycleId: 7,
          studentId: 9,
          userId: 9,
          name: "Adaeze Okafor",
          matric: "UNILAG/2023/41207",
          level: "200L",
          gender: "F",
          programme: "Computer Science",
          status: "CHECKED_IN",
          prefs: [],
          roomType: "any",
          anyHall: true,
          roommateMatric: null,
          waitlistRank: null,
          rejoined: false,
          submittedAt: null,
          offeredAt: null,
          expiresAt: null,
          paidReference: null,
          paidAmount: { minor: 0, display: "₦0" },
          bed: null,
          claim: null,
          manuallyAllocatable: false,
          holdsABed: true,
        },
        occupant: {
          imported: false,
          name: "Adaeze Okafor",
          matric: "UNILAG/2023/41207",
          status: "CHECKED_IN",
        },
      },
      { canAllocate: false, candidateCount: 0 }
    )

    expect(drawer.state.text).toBe("OCCUPIED")
    expect(drawer.who).toBe("Adaeze Okafor")
    expect(drawer.whoSub).toBe("UNILAG/2023/41207 · 200L · checked in")
    expect(drawer.outOn).toBe(true)
    expect(drawer.appOn).toBe(true)
    expect(drawer.applicationId).toBe(41)
  })

  /*
   * The imported resident has NO NAME in this API — both reads answer
   * `name: null, matric: null, imported: true`, and the controller's own
   * docblock says the canvas can print one only because its fixture carries
   * one. The drawn line keeps its shape and the absent parts are dashes.
   */
  it("draws dashes, not a placeholder, for a nameless hall-register occupant", () => {
    const drawer = bedDrawer(
      {
        ...base,
        occupant: {
          imported: true,
          name: null,
          matric: null,
          status: "CHECKED_IN",
        },
      },
      { canAllocate: false, candidateCount: 0 }
    )

    expect(drawer.who).toBe(DASH)
    expect(drawer.whoSub).toBe(
      `${DASH} · ${DASH} · imported from the hall register`
    )
  })

  it("draws the block reason and who blocked it", () => {
    const drawer = bedDrawer(
      {
        ...base,
        state: "blk",
        blockReason: "Broken bed frame — awaiting carpentry",
        blockedBy: "Registry · 3 Oct",
      },
      { canAllocate: true, candidateCount: 3 }
    )

    expect(drawer.state.text).toBe("BLOCKED")
    expect(drawer.reasonOn).toBe(true)
    expect(drawer.reason).toBe("Broken bed frame — awaiting carpentry")
    expect(drawer.reasonBy).toBe("Registry · 3 Oct")
    expect(drawer.unblockOn).toBe(true)
    expect(drawer.blockOn).toBe(false)
    expect(drawer.allocOn).toBe(false)
  })

  it("offers the by-hand allocation only with a phase and a candidate", () => {
    const vacant = { ...base, state: "vac" as const, occupant: null }

    expect(
      bedDrawer(vacant, { canAllocate: true, candidateCount: 3 }).allocOn
    ).toBe(true)
    expect(
      bedDrawer(vacant, { canAllocate: true, candidateCount: 0 }).allocOn
    ).toBe(false)
    expect(
      bedDrawer(vacant, { canAllocate: false, candidateCount: 3 }).allocOn
    ).toBe(false)
  })

  it("explains itself with the drawn hint before the allocation has run", () => {
    const drawer = bedDrawer(
      { ...base, state: "vac" },
      { canAllocate: false, candidateCount: 0 }
    )

    expect(drawer.allocHintOn).toBe(true)
    expect(drawer.allocHint).toBe(MANUAL_ALLOCATION_HINT)
    expect(MANUAL_ALLOCATION_HINT).toBe(
      "Manual allocation opens once the allocation has run."
    )
    expect(drawer.blockOn).toBe(true)
  })

  it("reports an unblock in the drawn words for each phase", () => {
    expect(unblockNotice(true)).toBe(
      "Bed unblocked — the waitlist gets it first"
    )
    expect(unblockNotice(false)).toBe(
      "Bed unblocked — available to the allocation"
    )
  })
})

describe("the block-bed dialog (acM.block, js:571)", () => {
  it("is the drawn title, sub, placeholder, label and toast", () => {
    expect(blockDialog("Moremi Hall · Room A104 · Bed B")).toEqual({
      title: "Block Moremi Hall · Room A104 · Bed B",
      sub: "A blocked bed is skipped by the allocation and the waitlist until you unblock it.",
      label: "Block bed",
      notice: "Bed blocked",
    })
    expect(BLOCK_PLACEHOLDER).toBe(
      "Reason — e.g. broken bed frame, awaiting carpentry"
    )
  })
})

describe("the by-hand dialog (acM.manual, js:530)", () => {
  const waitlisted = (
    id: number,
    name: string,
    gender: string,
    rank: number
  ): ApplicationRow => ({
    id,
    cycleId: 7,
    studentId: id,
    userId: id,
    name,
    matric: `UNILAG/2023/${id}`,
    level: "200L",
    gender,
    programme: "Law",
    status: "WAITLISTED",
    prefs: [],
    roomType: "any",
    anyHall: true,
    roommateMatric: null,
    waitlistRank: rank,
    rejoined: false,
    submittedAt: null,
    offeredAt: null,
    expiresAt: null,
    paidReference: null,
    paidAmount: { minor: 0, display: "₦0" },
    bed: null,
    claim: null,
    manuallyAllocatable: true,
    holdsABed: false,
  })

  const queue = [
    waitlisted(1, "Uzoamaka Adeyemi", "F", 2),
    waitlisted(2, "Chinedu Bello", "M", 3),
    waitlisted(3, "Halima Eze", "F", 9),
  ]

  it("is the drawn sub, with the cycle's own payment window", () => {
    expect(manualDialogSub(72)).toBe(
      "Skips the queue — say why. The student gets a normal offer with the same 72-hour payment deadline."
    )
  })

  it("chips the hall's own gender in waitlist order, with each one's place", () => {
    const chips = manualCandidates(queue, "F", null)

    expect(chips.map((c) => c.label)).toEqual([
      "Uzoamaka Adeyemi · #1 on the women's list",
      "Halima Eze · #2 on the women's list",
    ])
  })

  it("marks the chosen candidate", () => {
    expect(
      manualCandidates(queue, "F", 3).find((c) => c.key === "3")?.weight
    ).toBe(600)
  })

  it("caps the chips at the drawn twelve", () => {
    const many = Array.from({ length: 20 }, (_, i) =>
      waitlisted(100 + i, `Student ${i}`, "F", i + 1)
    )

    expect(manualCandidates(many, "F", null)).toHaveLength(12)
  })

  it("chips the halls with their vacant counts when entered from an application", () => {
    expect(manualHallChips([hall, other], "M", 2).map((c) => c.label)).toEqual([
      "Jaja Hall · 3 vacant",
    ])
  })

  it("keeps the drawn labels and placeholders", () => {
    expect(MANUAL_CANDIDATES_LABEL).toBe("Student — waitlist order first")
    expect(MANUAL_CANDIDATES_EMPTY).toBe(
      "Nobody of this hall's gender is waiting."
    )
    expect(MANUAL_NO_BED).toBe("No vacant bed in this hall")
    expect(MANUAL_PICK_STUDENT).toBe("Pick a student")
    expect(MANUAL_REASON_PLACEHOLDER).toBe("Why this skips the queue (logged)")
  })
})

describe("'Add hall', which has no endpoint", () => {
  /*
   * There is no POST /halls: creating a hall generates its rooms and beds
   * through BedMapService, and the API's route file argues that two ports of
   * one geometry walk is a bed map that disagrees with itself. The control is
   * drawn and inert, never hidden and never stubbed.
   */
  it("keeps the drawn label and declares itself unavailable", () => {
    expect(ADD_HALL_LABEL).toBe("Add hall")
    expect(ADD_HALL_HAS_ROUTE).toBe(false)
  })
})

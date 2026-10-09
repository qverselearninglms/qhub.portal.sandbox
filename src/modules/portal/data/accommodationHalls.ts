import {
  BED_SWATCH,
  DASH,
  bedStateBadge,
  chip,
  genderWord,
  roomTypeLabel,
  statusBadge,
  waitlistPosition,
  type Badge,
  type Chip,
} from "@/modules/portal/data/accommodation"

import type {
  ApplicationRow,
  BedDetail,
  HallWithBeds,
  RoomRow,
} from "@/services/accommodationApi"

/**
 * Accommodation → Halls & rooms (`acTRm`).
 *
 * Canvas authority: the `<!-- halls & rooms -->` block and js:364-392, plus
 * the `block`, `manual` and `hall` dialogs.
 *
 * THE FEE IS NOT SERVED. Three drawn lines here carry a hostel fee — the hall
 * tile's meta, the hall card's meta and the add-hall dialog's room-type chips
 * — and NO READ ON THE MODULE SERVES THE CYCLE'S ROOM-TYPE FEES. `cycleRow`
 * carries the phase, the method, the levels and the priority groups and no
 * `fees` key; `hallRow` carries `roomType` and no price; `PUT /cycles/{id}`
 * ANSWERS the fees but nothing reads them. So the drawn sentence is kept and
 * the figure inside it is the canvas's own absent-value dash, because `₦0` is
 * a measurement and this is the absence of one. Reported as a design gap —
 * the blocking one on this tab, since the same absence stops Cycle & settings
 * saving at all.
 */

export type HallTile = {
  id: number
  code: string
  name: string
  closedOn: boolean
  meta: string
  nums: string
  occW: string
  resW: string
  blkW: string
  bg: string
  brd: string
}

function widths(beds: HallWithBeds["beds"]) {
  const w = (n: number) =>
    `${beds.total > 0 ? ((n / beds.total) * 100).toFixed(1) : 0}%`

  return {
    occW: w(beds.occupied),
    resW: w(beds.reserved),
    blkW: w(beds.blocked),
  }
}

/** The hall rail's tiles (acHalls, js:365-367). */
export function hallTiles(
  halls: readonly HallWithBeds[],
  selectedId: number | null
): HallTile[] {
  return halls.map((hall) => {
    const on = hall.id === selectedId

    return {
      id: hall.id,
      code: hall.code,
      name: hall.name,
      closedOn: hall.closedToAllocation,
      // "{Women|Men} · {room-type label} · ₦{fee}" — the fee is unserved.
      meta: `${genderWord(hall.gender)} · ${roomTypeLabel(hall.roomType)} · ${DASH}`,
      nums: `${hall.beds.vacant} vacant of ${hall.beds.total}`,
      ...widths(hall.beds),
      bg: on ? "var(--accent-soft)" : "var(--panel)",
      brd: on ? "var(--accent-brd)" : "transparent",
    }
  })
}

export type HallHeader = {
  name: string
  meta: string
  warden: string
  closedOn: boolean
  toggleLabel: string
}

/** The selected hall's card (acHall, js:369-370). */
export function hallHeader(hall: HallWithBeds): HallHeader {
  const blocks = hall.blocks.length

  return {
    name: hall.name,
    meta:
      `${genderWord(hall.gender)} · ${blocks} block${blocks > 1 ? "s" : ""} · ` +
      `${hall.floors} floors · ${roomTypeLabel(hall.roomType)} · ${DASH} per session`,
    warden: `Warden: ${hall.warden ?? DASH}`,
    closedOn: hall.closedToAllocation,
    toggleLabel: hall.closedToAllocation
      ? "Reopen to allocation"
      : "Close to new allocations",
  }
}

/** The two drawn hall-toggle confirms (js:372-374). */
export function hallToggleConfirm(hall: HallWithBeds): {
  title: string
  body: string
  label: string
  notice: string
} {
  if (hall.closedToAllocation)
    return {
      title: `Reopen ${hall.name}?`,
      body: "Vacant beds here become available to the allocation and the waitlist again.",
      label: "Reopen",
      notice: `${hall.name} reopened`,
    }

  return {
    title: `Close ${hall.name} to new allocations?`,
    body:
      "Current residents and paid students keep their beds. No new offers go " +
      "to this hall — the allocation and the waitlist skip it.",
    label: "Close to allocations",
    notice: `${hall.name} closed to new allocations`,
  }
}

/** The drawn floor words (js:376). */
const FLOOR_WORDS = ["Ground", "1st", "2nd", "3rd", "4th"]

export function blockChips(
  hall: HallWithBeds,
  selected: string
): Chip<string>[] {
  return hall.blocks.map((block) =>
    chip(block, `Block ${block}`, block === selected)
  )
}

export function floorChips(
  hall: HallWithBeds,
  selected: number
): Chip<string>[] {
  return Array.from({ length: hall.floors }, (_, i) =>
    chip(
      String(i + 1),
      `${FLOOR_WORDS[i] ?? `${i + 1}th`} floor`,
      i + 1 === selected
    )
  )
}

/** The block and floor the grid actually asks for, clamped to the hall. */
export function gridSelection(
  hall: HallWithBeds,
  block: string | null,
  floor: number | null
): { block: string; floor: number } {
  return {
    block:
      block !== null && hall.blocks.includes(block)
        ? block
        : (hall.blocks[0] ?? ""),
    floor: floor !== null && floor >= 1 && floor <= hall.floors ? floor : 1,
  }
}

export type RoomTile = {
  id: number
  no: string
  line: string
  beds: {
    id: number
    letter: string
    bg: string
    brd: string
    ring: string
  }[]
}

/** The room grid (acRooms, js:379-383). */
export function roomTiles(
  rooms: readonly RoomRow[],
  selectedBedId: number | null
): RoomTile[] {
  return rooms.map((room) => ({
    id: room.id,
    no: room.roomNumber,
    line: `${room.occupied}/${room.beds.length}`,
    beds: room.beds.map((bed) => {
      const swatch = BED_SWATCH[bed.state] ?? BED_SWATCH.vac
      const on = bed.id === selectedBedId

      return {
        id: bed.id,
        letter: bed.letter,
        bg: swatch.bg,
        brd: on ? "var(--txt)" : swatch.brd,
        ring: on ? "0 0 0 2px var(--txt)" : "none",
      }
    }),
  }))
}

export const ROOM_LEGEND: readonly {
  label: string
  bg: string
  brd: string
}[] = [
  { label: "Occupied", bg: "var(--accent)", brd: "var(--accent)" },
  { label: "Reserved", bg: "var(--warn-bg)", brd: "var(--warn)" },
  { label: "Vacant", bg: "var(--card)", brd: "var(--line-strong)" },
  { label: "Blocked", bg: "var(--neg-bg)", brd: "var(--neg)" },
]

export const ROOM_LEGEND_HINT = "Click a bed to manage it"

export type BedDrawer = {
  label: string
  state: Badge
  whoOn: boolean
  who: string
  whoSub: string
  reasonOn: boolean
  reason: string
  reasonBy: string
  allocHintOn: boolean
  allocHint: string
  allocOn: boolean
  blockOn: boolean
  unblockOn: boolean
  appOn: boolean
  applicationId: number | null
  outOn: boolean
}

export const MANUAL_ALLOCATION_HINT =
  "Manual allocation opens once the allocation has run."

/**
 * The bed drawer (acBed, js:384-395).
 *
 * THE IMPORTED RESIDENT HAS NO NAME IN THIS API. Both `GET /residents` and
 * `GET /beds/{bed}` answer `name: null, matric: null, imported: true` for a
 * hall-register occupant, and `MyResidencyController` says so in its own
 * docblock: the canvas can print a name because its fixture carries one and
 * the tenant's does not. The drawn occupant line is kept and the two absent
 * parts are the canvas's own dash; no placeholder is invented. Reported.
 */
export function bedDrawer(
  bed: BedDetail,
  options: { canAllocate: boolean; candidateCount: number }
): BedDrawer {
  const occupant = bed.occupant
  const application = bed.application

  const level = application?.level ?? null
  const tail =
    occupant?.imported === true
      ? "imported from the hall register"
      : statusBadge(occupant?.status ?? "").text.toLowerCase()

  const whoSub =
    occupant === null
      ? ""
      : [occupant.matric ?? DASH, level ?? DASH, tail].join(" · ")

  return {
    label: bed.label,
    state: bedStateBadge(bed.state),
    whoOn: occupant !== null,
    who: occupant === null ? "" : (occupant.name ?? DASH),
    whoSub,
    reasonOn: bed.state === "blk",
    reason: bed.blockReason ?? "",
    reasonBy: bed.blockedBy ?? "",
    allocHintOn: bed.state === "vac" && !options.canAllocate,
    allocHint: MANUAL_ALLOCATION_HINT,
    allocOn:
      bed.state === "vac" && options.canAllocate && options.candidateCount > 0,
    blockOn: bed.state === "vac",
    unblockOn: bed.state === "blk",
    appOn: application !== null,
    applicationId: application?.id ?? null,
    outOn: bed.state === "occ",
  }
}

export function unblockNotice(autoOffersFreedBeds: boolean): string {
  return autoOffersFreedBeds
    ? "Bed unblocked — the waitlist gets it first"
    : "Bed unblocked — available to the allocation"
}

// ---- the `block` dialog ----------------------------------------------------

export const BLOCK_PLACEHOLDER =
  "Reason — e.g. broken bed frame, awaiting carpentry"

export function blockDialog(bedLabel: string): {
  title: string
  sub: string
  label: string
  notice: string
} {
  return {
    title: `Block ${bedLabel}`,
    sub: "A blocked bed is skipped by the allocation and the waitlist until you unblock it.",
    label: "Block bed",
    notice: "Bed blocked",
  }
}

// ---- the `manual` dialog ---------------------------------------------------

export const MANUAL_REASON_PLACEHOLDER = "Why this skips the queue (logged)"

export const MANUAL_CANDIDATES_LABEL = "Student — waitlist order first"

export const MANUAL_CANDIDATES_EMPTY =
  "Nobody of this hall's gender is waiting."

export const MANUAL_NO_BED = "No vacant bed in this hall"

export const MANUAL_PICK_STUDENT = "Pick a student"

export function manualDialogSub(offerHours: number): string {
  return (
    "Skips the queue — say why. The student gets a normal offer with the same " +
    `${offerHours}-hour payment deadline.`
  )
}

/**
 * The candidate chips, in waitlist order (js:532).
 *
 * FROM THE WAITLIST READ, which is the ranked queue the drawn label names.
 * The canvas also offers LAPSED and NOT_OFFERED applicants, chipped
 * "{name} · lapsed" — and no endpoint lists exactly the manually-allocatable
 * set: `?group=closed` mixes WITHDRAWN and DECLINED, which are not
 * allocatable, into one paged read. That chip variant is therefore
 * unreachable and is reported rather than approximated from a page.
 */
export function manualCandidates(
  waitlist: readonly ApplicationRow[],
  gender: string | null,
  selectedId: number | null
): Chip<string>[] {
  const positions = new Map<number, number>()
  let seen = 0

  const queue = waitlist
    .filter((row) => gender === null || row.gender === gender)
    .slice()
    .sort((a, b) => (a.waitlistRank ?? 0) - (b.waitlistRank ?? 0))

  queue.forEach((row) => {
    seen += 1
    positions.set(row.id, seen)
  })

  return queue
    .slice(0, 12)
    .map((row) =>
      chip(
        String(row.id),
        `${row.name} · ${waitlistPosition(positions.get(row.id) ?? null, row.gender)}`,
        row.id === selectedId
      )
    )
}

export function manualHallChips(
  halls: readonly HallWithBeds[],
  gender: string | null,
  selectedId: number | null
): Chip<string>[] {
  return halls
    .filter((hall) => gender === null || hall.gender === gender)
    .map((hall) =>
      chip(
        String(hall.id),
        `${hall.name} · ${hall.beds.vacant} vacant`,
        hall.id === selectedId
      )
    )
}

// ---- the `hall` dialog (no endpoint) ---------------------------------------

/**
 * "Add hall" IS FULLY DRAWN AND HAS NO ROUTE.
 *
 * There is no `POST /halls`; the route file argues the absence, because
 * creating a hall GENERATES its rooms and beds through `BedMapService` and two
 * ports of one geometry walk is a bed map that disagrees with itself.
 *
 * The control is neither hidden nor wired to a stub. It is drawn, inert, in
 * the canvas's own dim treatment (`UNAVAILABLE_OUTLINE`), and the dialog it
 * would open is not built — a dialog whose primary 404s is the clearest "no
 * dead controls" breach available here. Reported as a design gap and as the
 * API's own hole.
 */
export const ADD_HALL_LABEL = "Add hall"

export const ADD_HALL_HAS_ROUTE = false

/**
 * The drawn floor words, exported for the test that pins them.
 *
 * The canvas stops at "4th floor" because its tallest seed hall has three
 * floors. A sixth floor falls through to a bare ordinal rather than to a word
 * Design never drew; reported.
 */
export const FLOOR_WORDS_DRAWN = FLOOR_WORDS

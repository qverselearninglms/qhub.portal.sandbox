import { nairaFromMinor, shortDate } from "./accommodation"
import { checkInWindow, hostelFeeCharge } from "./accommodationTracker"

import type {
  WireMyApplication,
  WireMyEmptyBed,
  WireMyRoommate,
} from "@/services/myAccommodationApi"

/**
 * The allocation slip — `acPaidOn` / `acSlip` (SA:1386-1408, js:734,
 * js:775-790) — and the room grid beside it.
 *
 * THE MODEL IS BUILT FOR TWO STATUSES AND THE CARD IS DRAWN FOR ONE. The canvas
 * builds `acSlip` for `PAID || CHECKED_IN` (js:775) and draws this pair of
 * cards for PAID alone, which is why the resident state reuses parts of it. The
 * resident state is already lifted; nothing here touches it.
 */

/** `acPaidOn` (js:734), minus the form term the integration pass owns. */
export function slipIsDrawn(status: string): boolean {
  return status === "PAID"
}

/** The pill over the slip (SA:1389). */
export const SLIP_PILL = "BED CONFIRMED"

/** The heading over the four lines (SA:1394). */
export const SLIP_BRING_LABEL = "Bring"

/** `acSlip.bring` (js:781) — four literals, in order. */
export const SLIP_BRING = [
  "Student ID card",
  "This allocation slip (or the app)",
  "Bedding — mattresses are provided",
  "A padlock for your wardrobe",
] as const

/** The two controls under the list (SA:1397-1398). */
export const SLIP_DOWNLOAD_LABEL = "Download allocation slip"
export const SLIP_SURRENDER_LABEL = "Give up my bed"

/** The room card's heading and its sub (SA:1403-1404). */
export const ROOM_CARD_TITLE = "Your room"
export const ROOM_CARD_SUB =
  "Roommates appear once they've paid — first name and level only"

/** The two readings an empty bed is drawn with (js:778). */
export const EMPTY_BED_NAMES: Record<string, string> = {
  res: "Offer out",
  vac: "Not yet allocated",
}

export type SlipCard = {
  /** The payment reference, in 11px mono. */
  ref: string | null
  hall: string | null
  /** "Room A104 · Bed B". */
  place: string | null
  /**
   * "En-suite · 2 per room · ₦120,000 paid 14 Oct · Warden: Mrs. B. Ogunleye"
   * — the three bindings the template joins with " · " (SA:1392), an absent
   * one dropped rather than left between two separators.
   */
  meta: string | null
  /** The `var(--accent-soft)` panel: where and when to collect the key. */
  checkIn: string | null
  /** True only for PAID, as drawn (js:788). */
  surrenderOn: boolean
  /** The 11.5px line under the two controls. */
  refundLine: string | null
}

/**
 * `acSlip.paid` (js:780) — "₦120,000 paid 14 Oct".
 *
 * BOTH HALVES OR NEITHER. The figure is the application's `paidAmountMinor` and
 * the date is the HOSTEL_FEE charge's `paidAt`, which is when the money
 * arrived; `chargedAt` is the wrong half of this line and the controller says
 * so in as many words (controller:1022-1040). The canvas's own fallback is
 * `(pay.at ? fd(pay.at) : "")`, which prints the figure with a trailing "paid "
 * and nothing after it; the line is dropped instead, under the same rule the
 * resident card is lifted with.
 */
function paidLine(application: WireMyApplication): string | null {
  const amount = application.paidAmountMinor
  if (amount === null) return null

  const charge = hostelFeeCharge(application)
  const on = shortDate(charge?.paidAt ?? null)

  if (on === null) return null

  return `${nairaFromMinor(amount)} paid ${on}`
}

/** `acSlip.checkIn` (js:782) — the open reading, and the waiting one. */
function checkInLine(application: WireMyApplication): string | null {
  const cycle = application.cycle
  if (cycle === null) return null

  if (cycle.phase === "checkin" || cycle.phase === "session") {
    const hall = application.bed?.hall ?? null

    return hall === null
      ? null
      : `Check-in is open — go to the ${hall} office with your student ID and receipt`
  }

  const window = checkInWindow(cycle.checkinFrom, cycle.checkinTo)

  return window === null
    ? null
    : `Check-in opens ${window} — bring your student ID and this slip`
}

/**
 * `acSlip.refundLine` (js:790).
 *
 * THE PERCENTAGE IS THE CYCLE'S OWN, NOT THE CANVAS'S 50 AND 100. The canvas
 * hardcodes both numbers and derives them from the same two phases this branch
 * tests; the API serves `refundPercent` off the cycle row (Cycle.php:457), so
 * the served figure is preferred and the sentence reads whatever the registry
 * set. The branch itself stays the canvas's phase test, because the two
 * sentences are different sentences and not one with a number in it.
 */
function refundLine(application: WireMyApplication): string | null {
  const cycle = application.cycle
  const paid = application.paidAmountMinor

  if (cycle === null || paid === null) return null

  const percent = cycle.refundPercent

  if (cycle.phase === "checkin" || cycle.phase === "session") {
    return `Check-in has opened, so giving up your bed now refunds ${percent}% — ${nairaFromMinor(
      Math.round((paid * percent) / 100)
    )}.`
  }

  return `Before check-in opens, giving up your bed refunds the full ${nairaFromMinor(
    paid
  )}.`
}

/** The slip, whole (js:775-790). */
export function slipCard(application: WireMyApplication): SlipCard {
  const bed = application.bed
  const roomNumber = bed?.roomNumber ?? null
  const letter = bed?.letter ?? null
  const warden = bed?.warden ?? null

  const meta = [
    bed?.roomTypeLabel ?? null,
    paidLine(application),
    warden === null || warden === "" ? null : `Warden: ${warden}`,
  ].filter((part): part is string => part !== null)

  return {
    ref:
      application.paidReference === null || application.paidReference === ""
        ? null
        : application.paidReference,
    hall: bed?.hall ?? null,
    place:
      roomNumber === null || letter === null
        ? null
        : `Room ${roomNumber} · Bed ${letter}`,
    meta: meta.length === 0 ? null : meta.join(" · "),
    checkIn: checkInLine(application),
    surrenderOn: application.status === "PAID",
    refundLine: refundLine(application),
  }
}

// --- the room grid ----------------------------------------------------------

export type RoomGridRow = {
  /** "Bed C", in 11px mono at width 44. */
  bedLabel: string
  /**
   * "Chiamaka O." · "Offer out" · "Not yet allocated" — or null for the two
   * cases the canvas draws no copy for. See the report.
   */
  name: string | null
  /** "300L · Law". Empty for a bed with nobody in it, as drawn. */
  sub: string
}

/**
 * THE MERGE — one row per other bed in the room, in bed-letter order
 * (js:776-779).
 *
 * The API serves this as TWO lists and says why: `roommates` is who is in the
 * room and `emptyBeds` is the rest of its beds, they are DISJOINT and COMPLETE
 * over the other beds, each is already in letter order, and both already
 * exclude the caller's own bed (`RoomOccupants`; tracker test:861-870). The
 * canvas's grid is one ordered list, so the two are interleaved back into one
 * and re-sorted on the letter — which, both inputs being sorted, is a merge
 * rather than a sort, and is written as a sort only because four rows is the
 * schema's own ceiling (`accommodation_beds.letter` is one character and
 * `RoomTypeFee::BEDS_PER_ROOM` caps it at four).
 *
 * NULL INPUTS DRAW NO GRID. Both lists are null, not [], for a caller who is
 * not in the room — `[]` says "nobody else is in it" and null says "you are not
 * in it yet" (controller:919-920). That cannot happen in the PAID state, which
 * is one of the two statuses `RoomOccupants::IN_THE_ROOM` admits, but it is the
 * ordinary case for an OFFERED student holding a reserved bed, so the null
 * branch is real and is answered with no rows rather than with a room drawn
 * empty.
 */
export function roomGridRows(
  roommates: WireMyRoommate[] | null,
  emptyBeds: WireMyEmptyBed[] | null
): RoomGridRow[] {
  const occupied: RoomGridRow[] = (roommates ?? []).map((mate) => {
    const parts = [mate.level, mate.program].filter(
      (part): part is string => part !== null && part !== ""
    )

    return {
      bedLabel: `Bed ${mate.bedLetter}`,
      /*
       * AN IMPORTED OCCUPANT HAS NO NAME AND IS NOT GIVEN ONE. Nothing under
       * `accommodation_` holds one — an imported occupant is the ABSENCE of an
       * application row (RoomOccupants:180-195) — so the canvas's own name
       * composition has no input. The bed letter is true and the occupant is
       * real, so the row stands; the name does not. Accepted known gap.
       */
      name: mate.name === null || mate.name === "" ? null : mate.name,
      sub: parts.join(" · "),
    }
  })

  const empty: RoomGridRow[] = (emptyBeds ?? []).map((bed) => ({
    bedLabel: `Bed ${bed.bedLetter}`,
    /*
     * 'vac' AND 'res' ONLY. `Bed::BLOCKED` is a third state this API serves
     * (`blk`, RoomOccupants:201) and the canvas draws copy for the other two:
     * its own expression is `s2.s === "res" ? "Offer out" : "Not yet
     * allocated"`, which would read a blocked bed as unallocated — a bed under
     * repair told to a student as a bed they might get a roommate into. So the
     * third state draws no name. Accepted known gap.
     */
    name: EMPTY_BED_NAMES[bed.state] ?? null,
    sub: "",
  }))

  return [...occupied, ...empty].sort((left, right) =>
    left.bedLabel.localeCompare(right.bedLabel)
  )
}

// --- the surrender dialog ---------------------------------------------------

/** `acM` for `k === "surrender"` (js:849-852). */
export type GiveUpBedCopy = {
  title: string
  /** Null when there is no figure to name, which is this dialog's whole point. */
  sub: string | null
  goLabel: string | null
  goBackground: string
  /** What the bell is told afterwards, with the same figure. */
  notice: string | null
  /** The refund the dialog quotes, in minor units. */
  refundMinor: number | null
}

export const GIVE_UP_BED_TITLE = "Give up your bed?"

/**
 * The surrender dialog's two figures (js:849-850).
 *
 * THE PERCENTAGE AND THE ARITHMETIC ARE THE CYCLE'S. `refundPercent` is served
 * — 100 before check-in and 50 after — and the refund is the paid amount times
 * it, which is the canvas's own `Math.round(a.paid * pct / 100)`. The figure
 * shown AFTERWARDS is the one `POST /me/bed/give-up` returns in its own
 * response, not this one: this is what the student is told they will get, and
 * that is what they got.
 */
export function giveUpBedCopy(application: WireMyApplication): GiveUpBedCopy {
  const cycle = application.cycle
  const paid = application.paidAmountMinor

  if (cycle === null || paid === null) {
    return {
      title: GIVE_UP_BED_TITLE,
      sub: null,
      goLabel: null,
      goBackground: "var(--neg)",
      notice: null,
      refundMinor: null,
    }
  }

  const percent = cycle.refundPercent
  const refundMinor = Math.round((paid * percent) / 100)
  const refund = nairaFromMinor(refundMinor)

  return {
    title: GIVE_UP_BED_TITLE,
    sub: `You get ${refund} back (${percent}%) through the bursary. The bed goes to the next student on the waitlist. This can't be undone.`,
    goLabel: `Give up bed · refund ${refund}`,
    goBackground: "var(--neg)",
    notice: `Bed given up — refund of ${refund} requested`,
    refundMinor,
  }
}

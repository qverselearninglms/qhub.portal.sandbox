import { nairaFromMinor, shortDateTime } from "./accommodation"

import type { WireMyApplication } from "@/services/myAccommodationApi"

/**
 * The offer card — `acOfferOn` / `acOffer` (SA:1361-1383, js:733, js:766-774).
 *
 * The one state on this screen with a deadline on it, which is why it is the
 * only card the canvas rings in `var(--warn)` and the only one whose pill reads
 * a clock.
 *
 * WHAT IS NOT LIFTED. `acOffer.simLapse` — "Simulate the deadline passing ·
 * canvas-only" (js:773) — is labelled canvas-only in the drawing and mutates
 * the canvas's own store. It is not a control of this product.
 */

/** `acOfferOn` (js:733), minus the form term the integration pass owns. */
export function offerIsDrawn(status: string): boolean {
  return status === "OFFERED"
}

/**
 * `left(ts)` (js:44) — "deadline passed" · "2d 3h left" · "7h 41m left".
 *
 * THE CLOCK IS AN ARGUMENT, not a call to `Date.now()` inside. The canvas reads
 * the global clock because it recomputes on every render of a store it also
 * owns; here the countdown is a value a test has to be able to pin, and a
 * function whose output depends on the wall clock cannot be asserted. The
 * caller passes the instant it rendered at.
 *
 * Days are whole days and the hours are the remainder, exactly as drawn: the
 * canvas crosses from "1d 0h left" to "23h 59m left" at the 24-hour mark, and
 * minutes appear only under a day.
 */
export function timeLeft(expiresAt: string | null, now: number): string | null {
  if (expiresAt === null || expiresAt === "") return null

  const at = new Date(expiresAt).getTime()
  if (Number.isNaN(at)) return null

  const remaining = Math.max(0, at - now)
  if (remaining <= 0) return "deadline passed"

  const hours = Math.floor(remaining / 3600000)

  if (hours >= 24) {
    return `${Math.floor(hours / 24)}d ${hours % 24}h left`
  }

  return `${hours}h ${Math.floor((remaining % 3600000) / 60000)}m left`
}

/** The pill's prefix (SA:1363). */
export const OFFER_PILL_PREFIX = "OFFER ·"

/** The label over the figure (SA:1371). */
export const OFFER_FEE_LABEL = "Hostel fee · this session"

/** The paragraph under the geometry (SA:1376). */
export const OFFER_LAPSE_NOTE =
  "If it isn't paid by the deadline the offer lapses and the bed goes to the next student on the waitlist — you can rejoin the waitlist once."

/** The outline control beside the primary (SA:1380). */
export const OFFER_DECLINE_LABEL = "Decline"

export type OfferCard = {
  /** "OFFER · 7h 41m left", or null when the instant is not served. */
  pill: string | null
  /** The 12px line beside the pill: why this bed was offered. */
  why: string | null
  /** The hall, at 24px/600. */
  hall: string | null
  /** "Room A104 · Bed B". */
  room: string | null
  /**
   * "Block A · En-suite · 2 per room · 2 beds in the room" — the three
   * bindings the template joins with " · " (SA:1367), with an absent one
   * dropped rather than left between two separators.
   */
  meta: string | null
  /** "₦120,000" — the PINNED price, or null when nothing is pinned. */
  fee: string | null
  /** "Pay by 19 Oct · 14:05". */
  deadline: string | null
  /** "Accept & pay ₦120,000", or null when there is no figure to name. */
  payLabel: string | null
  /** The pay dialog's own sub: "Hostel fee · Moremi Hall A104". */
  paySub: string | null
  /** What `POST /me/offer/accept` will bill, for the dialog's figure. */
  amountMinor: number | null
}

/**
 * `acOffer.block` (js:768) — the block, and only the block.
 *
 * THE FLOOR HALF IS NOT DRAWN. The canvas composes "Block A · 1st floor" by
 * taking the room number's first character for the block and its SECOND
 * character as an index into ["Ground","1st","2nd","3rd","4th"]. The letter is
 * served (`bed.block`, controller:872, asserted tracker test:303-311) and the
 * floor is not — `bed.floor` was withheld deliberately, under a comment saying
 * no state drawn from this read prints a floor, which this state does. Parsing
 * it out of `room_number` is the thing controller:852-857 forbids in as many
 * words, and the reason is a hall that numbers its rooms any other way. So the
 * clause is dropped and the gap reported with the field that closes it.
 */
function blockLine(block: string | null): string | null {
  if (block === null || block === "") return null

  return `Block ${block}`
}

/** The offer card, whole (js:766-774). */
export function offerCard(
  application: WireMyApplication,
  now: number
): OfferCard {
  const bed = application.bed
  const left = timeLeft(application.expiresAt, now)

  // The newest line naming the offer, minus its "Offered — " head. History is
  // served newest-first (controller:943-946), so the first match is the one.
  // The canvas's `find` carries no guard at all (js:771) and would throw on an
  // offer with no such line; null draws no line instead.
  const offered = application.history.find(
    (event) => event.body.indexOf("Offered") === 0
  )
  const why = offered?.body.split(" — ")[1] ?? null

  const roomNumber = bed?.roomNumber ?? null
  const letter = bed?.letter ?? null

  const meta = [
    blockLine(bed?.block ?? null),
    bed?.roomTypeLabel ?? null,
    bed?.bedsPerRoom === null || bed?.bedsPerRoom === undefined
      ? null
      : `${bed.bedsPerRoom} beds in the room`,
  ].filter((part): part is string => part !== null)

  /*
   * NULL AND NOT ₦0 FOR AN UNPINNED OFFER, which is what the controller serves
   * and says why (controller:683-708): drawing the zero would put a free bed on
   * a screen. The canvas always has a figure, so there is no drawn copy for an
   * OFFERED application with no pinned price — the figure, its label and the
   * "Accept & pay {fee}" primary all go, and the gap is reported.
   */
  const amountMinor = application.offerAmountMinor
  const fee = amountMinor === null ? null : nairaFromMinor(amountMinor)

  const deadline = shortDateTime(application.expiresAt)

  return {
    pill: left === null ? null : `${OFFER_PILL_PREFIX} ${left}`,
    why: why === null || why === "" ? null : why,
    hall: bed?.hall ?? null,
    room:
      roomNumber === null || letter === null
        ? null
        : `Room ${roomNumber} · Bed ${letter}`,
    meta: meta.length === 0 ? null : meta.join(" · "),
    fee,
    deadline: deadline === null ? null : `Pay by ${deadline}`,
    payLabel: fee === null ? null : `Accept & pay ${fee}`,
    paySub:
      bed?.hall === null || bed?.hall === undefined || roomNumber === null
        ? null
        : `Hostel fee · ${bed.hall} ${roomNumber}`,
    amountMinor,
  }
}

// --- the decline dialog -----------------------------------------------------

/** `acM` for `k === "decline"` (js:845), verbatim. */
export const DECLINE_DIALOG = {
  title: "Decline your offer?",
  sub: "The bed goes to the next student on the waitlist straight away. You can't apply again this cycle.",
  goLabel: "Decline offer",
  goBackground: "var(--neg)",
} as const

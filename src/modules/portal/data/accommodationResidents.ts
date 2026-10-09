import {
  DASH,
  accDateTime,
  chip,
  naira,
  statusBadge,
  type Badge,
  type Chip,
} from "@/modules/portal/data/accommodation"

import type {
  DamagePrice,
  HallWithBeds,
  ResidentRequestRow,
  ResidentRow,
} from "@/services/accommodationApi"

/**
 * Accommodation → Residents (`acTRs`).
 *
 * Canvas authority: the `<!-- residents -->` block and js:397-424, plus the
 * `checkin`, `checkout` and `decline` dialogs (js:545-570).
 */

export const REQUESTS_SUB =
  "Room changes and check-outs from residents — decide each one; the resident reads your answer"

export const REQUESTS_EMPTY = "No requests waiting."

export const REQUESTS_COLUMNS = "110px minmax(0,1.4fr) minmax(0,1.6fr) auto"

export type RequestRow = {
  id: number
  kind: string
  kindTone: string
  kindBg: string
  who: string
  where: string
  reason: string
  when: string
  okLabel: string
  isRoomChange: boolean
  bedLabel: string
  residentName: string
}

/**
 * The requests rows (acReqRows, js:413-423).
 *
 * The reason is COMPOSED AS DRAWN: the reason, then "· wants {hall}" when the
 * resident named one, then "· leaving {date}" on a check-out.
 */
export function requestRows(
  rows: readonly ResidentRequestRow[],
  halls: readonly HallWithBeds[]
): RequestRow[] {
  return rows.map((row) => {
    const roomChange = row.kind === "ROOM_CHANGE"
    const hall =
      row.preferredHallId === null
        ? null
        : (halls.find((h) => h.id === row.preferredHallId) ?? null)

    const reason =
      row.reason +
      (hall === null ? "" : ` · wants ${hall.name}`) +
      (row.leavingOn === null || row.leavingOn === ""
        ? ""
        : ` · leaving ${row.leavingOn}`)

    return {
      id: row.id,
      kind: roomChange ? "ROOM CHANGE" : "CHECK-OUT",
      kindTone: roomChange ? "var(--series2)" : "var(--warn)",
      kindBg: roomChange ? "var(--accent-soft)" : "var(--warn-bg)",
      who: `${row.residentName ?? DASH} · ${row.residentMatric ?? DASH}`,
      where: row.bed?.label ?? DASH,
      reason,
      when: accDateTime(row.requestedAt),
      okLabel: roomChange ? "Approve & move" : "Inspect & check out",
      isRoomChange: roomChange,
      bedLabel: row.bed?.label ?? DASH,
      residentName: row.residentName ?? DASH,
    }
  })
}

/**
 * The room-change confirm (js:417).
 *
 * THE TARGET BED CANNOT BE NAMED BEFORE THE CLICK.
 * `POST /cycles/{c}/requests/{r}/approve-room-change` takes no bed: the server
 * picks the vacant bed and writes it before releasing the source, in one
 * transaction, and serves no preview of what it would pick. The canvas names
 * the target because it chooses it itself. Every drawn word is kept and the
 * one unknowable value is the canvas's own absent-value dash; the bed it
 * actually moved to comes back on the response and is what the success notice
 * names, exactly as the drawn toast does. Reported as a design gap.
 */
export function roomChangeConfirm(row: RequestRow): {
  title: string
  body: string
  label: string
} {
  return {
    title: `Move ${row.residentName}?`,
    body:
      `From ${row.bedLabel} to ${DASH}. The old bed is released to the ` +
      "waitlist; the resident is told where to collect the new key.",
    label: "Approve & move",
  }
}

export function movedNotice(name: string, bedLabel: string): string {
  return `${name} moved to ${bedLabel}`
}

/**
 * The drawn refusal when the hall has no bed free (js:425 — the earlier
 * citation of js:419 pointed at the request row's shaping, not at this line).
 *
 * In the canvas this is a client-side pre-check. The server owns the decision
 * here, so the sentence is the FALLBACK the page passes to `withServerReason`:
 * the server's own words where it gave any (B81 #5), and the drawn sentence
 * where it gave none.
 */
export function noVacantBedNotice(hallName: string): string {
  return `No vacant bed in ${hallName} — decline with a reason, or wait for one to free up`
}

// ---- the residents table ---------------------------------------------------

export const RESIDENTS_SUB =
  "Everyone holding a bed — check paid students in at the hall office; check residents out after inspection"

export const RESIDENTS_EMPTY = "No residents match."

export const RESIDENTS_SEARCH_PLACEHOLDER = "Search name, matric or room"

export const RESIDENTS_COLUMNS =
  "minmax(0,1.4fr) minmax(0,1.4fr) 110px 200px 110px"

export const RESIDENTS_HEADERS = [
  "RESIDENT",
  "BED",
  "SOURCE",
  "STATUS",
  "",
] as const

export type ResidentState = "all" | "in" | "wait" | "offer"

/**
 * The four drawn chips — WITHOUT COUNTS.
 *
 * The canvas counts each group over its whole resident set. `GET /residents`
 * is paged and serves one `meta.total` for the state it was asked with, so
 * there is no read that answers the other three. Counting the page would
 * print four numbers that change as the reader pages — so the chips are drawn
 * in the canvas's own no-count variant instead. Reported as a design gap.
 */
export function residentChips(active: ResidentState): Chip<ResidentState>[] {
  return (
    [
      ["all", "Everyone"],
      ["in", "Checked in"],
      ["wait", "Paid · awaiting check-in"],
      ["offer", "Offer out"],
    ] as const
  ).map(([key, label]) => chip<ResidentState>(key, label, key === active))
}

export type ResidentTableRow = {
  bedId: number
  applicationId: number | null
  name: string
  matric: string
  place: string
  src: string
  status: Badge
  statusKey: string
  /** The drawn action, or "" when the row has none. */
  act: string
  hint: string
}

/**
 * The five drawn cells (acRsRows, js:408-412).
 *
 * An imported hall-register resident arrives with `name: null` and
 * `matric: null` — this API has no name for them (see `accommodationHalls`).
 * The drawn columns keep their shape with the canvas's dash in them.
 */
export function residentRows(
  rows: readonly ResidentRow[],
  options: { checkInOpen: boolean }
): ResidentTableRow[] {
  return rows.map((row) => {
    const place =
      row.hall === null
        ? row.bed.label
        : `${row.hall.name} · ${roomNumberOf(row.bed.label)} · Bed ${row.bed.letter}`

    const act =
      row.status === "PAID"
        ? options.checkInOpen
          ? "Check in"
          : ""
        : row.status === "CHECKED_IN"
          ? "Check out"
          : row.status === "OFFERED"
            ? "View offer"
            : ""

    return {
      bedId: row.bed.id,
      applicationId: row.applicationId,
      name: row.name ?? DASH,
      matric: row.matric ?? DASH,
      place,
      src: row.imported ? "Hall register" : "Qverse",
      status: statusBadge(row.status),
      statusKey: row.status,
      act,
      hint:
        row.status === "PAID" && !options.checkInOpen
          ? "check-in not open"
          : "",
    }
  })
}

/** "A104" out of "Moremi Hall · Room A104 · Bed B". */
export function roomNumberOf(bedLabel: string): string {
  const match = /· Room ([^ ·]+)/.exec(bedLabel)

  return match === null ? DASH : match[1]
}

// ---- the `checkin` dialog --------------------------------------------------

export const CHECKIN_ID_LABEL = "Student ID matches the record"

export const CHECKIN_KEY_LABEL = "Key or tag number issued"

export const CHECKIN_KEY_PLACEHOLDER = "e.g. K-114"

export const CHECKIN_NOTES_LABEL = "Notes (optional)"

export const CHECKIN_NOTES_PLACEHOLDER =
  "Anything the hall office should remember"

export const CHECKIN_FOOTNOTE =
  "The resident confirms the room's condition in their app within 48 hours — anything they report isn't charged at check-out."

/** `ResidencyService::MINIMUM_KEY_NUMBER`, which is the drawn floor. */
export const MINIMUM_KEY_NUMBER = 2

export function checkInDialog(options: {
  name: string
  bedLabel: string
  payReference: string | null
}): {
  title: string
  sub: string
  receiptLabel: string
  label: string
  notice: string
} {
  const ref = options.payReference ?? ""

  return {
    title: `Check in ${options.name}`,
    sub: `${options.bedLabel} · paid ${ref}`,
    receiptLabel: `Payment receipt ${ref} seen`,
    label: "Check in",
    notice: `${options.name} checked in`,
  }
}

export function checkInAccepted(form: {
  idSeen: boolean
  receiptSeen: boolean
  keyNumber: string
}): boolean {
  return (
    form.idSeen &&
    form.receiptSeen &&
    form.keyNumber.trim().length >= MINIMUM_KEY_NUMBER
  )
}

// ---- the `checkout` dialog -------------------------------------------------

export const CHECKOUT_DAMAGE_LABEL =
  "Damages found at inspection — switch on what's damaged"

export type DamageToggle = { item: string; label: string; charge: string }

/**
 * The seven damage rows, FROM `GET /damage-prices`.
 *
 * Served so the modal carries no copy of the figures that bill. The canvas's
 * own INV list (js:49) is the same seven items at the same prices; nothing
 * here duplicates them.
 */
export function damageToggles(prices: readonly DamagePrice[]): DamageToggle[] {
  return prices.map((price) => ({
    item: price.item,
    label: price.item,
    charge: price.amount.display,
  }))
}

export function damageTotal(
  prices: readonly DamagePrice[],
  chosen: readonly string[]
): number {
  return prices
    .filter((price) => chosen.includes(price.item))
    .reduce((total, price) => total + price.amount.minor, 0)
}

/** The drawn total line (js:559). */
export function damageTotalLine(totalMinor: number): string {
  return totalMinor > 0
    ? `Damages: ${naira(totalMinor)} — billed to the student`
    : "No damages — nothing billed"
}

export function checkOutDialog(options: { name: string; bedLabel: string }): {
  title: string
  sub: string
  label: string
} {
  return {
    title: `Check out ${options.name}`,
    sub: `${options.bedLabel} · inspect the room with the resident`,
    label: "Check out & release bed",
  }
}

export function checkedOutNotice(name: string, totalMinor: number): string {
  return totalMinor > 0
    ? `${name} checked out · ${naira(totalMinor)} billed`
    : `${name} checked out`
}

// ---- the `decline` dialog --------------------------------------------------

export const DECLINE_PLACEHOLDER = "Reason — the resident reads this as written"

export const DECLINE_SUB = "The resident reads your reason as written."

export function declineDialog(row: RequestRow): {
  title: string
  sub: string
  label: string
  notice: string
} {
  return {
    title: `Decline ${row.isRoomChange ? "room change" : "check-out"} — ${row.residentName}`,
    sub: DECLINE_SUB,
    label: "Decline",
    notice: `Request declined — ${row.residentName} told why`,
  }
}

/** `ResidentRequest::MINIMUM_DECLINE_REASON`, which is the drawn floor. */
export const MINIMUM_DECLINE_REASON = 5

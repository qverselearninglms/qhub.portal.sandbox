import type {
  WireMyApplication,
  WireMyCondition,
  WireMyRepair,
  WireMyRequest,
  WireMyResidency,
  WireMyRoommate,
} from "@/services/myAccommodationApi"

/**
 * The resident's accommodation screen, shaped.
 *
 * Every string in this file is the Student App canvas's own — the
 * ACCOMMODATION block of `Student App.dc.html` and the `student(c, notify)`
 * view model in `accommodation.js`. Nothing here is composed, abbreviated or
 * improved, and a value the API does not serve is WITHHELD rather than stood
 * in for. The gaps that produces are in the slice report with the question
 * each one needs answered, not papered over with a placeholder.
 *
 * WHY ONLY THE RESIDENT STATE IS HERE. The canvas draws seven student states
 * (intro, applications-not-open, the five-step form, the tracker card, the
 * offer, the paid slip, the resident surface). Six of them read values this
 * API does not serve to a student — the cycle's session, its application and
 * allocation dates, its check-in window, the hall catalogue and its fees, the
 * offer's pinned price — and three of them are driven by endpoints that do not
 * exist (submit, edit, withdraw). The resident state is the one that is served
 * whole, so it is the one that is lifted whole. See the slice report.
 */

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

const pad = (n: number) => String(n).padStart(2, "0")

/**
 * "26 Oct" — the canvas's `fd`.
 *
 * Null in, null out. A date the API did not send is not rendered as today's.
 */
export function shortDate(iso: string | null): string | null {
  if (iso === null || iso === "") return null

  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return null

  return `${at.getDate()} ${MONTHS[at.getMonth()]}`
}

/** "26 Oct · 11:20" — the canvas's `fdt`. */
export function shortDateTime(iso: string | null): string | null {
  if (iso === null || iso === "") return null

  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return null

  return `${at.getDate()} ${MONTHS[at.getMonth()]} · ${pad(at.getHours())}:${pad(
    at.getMinutes()
  )}`
}

/**
 * "₦180,000" — the canvas's `naira`, fed from the `/me` tree's kobo.
 *
 * The canvas's own formatter takes naira, because its store holds naira. The
 * `/me` reads serve `*Minor` integers, so the conversion happens here, once,
 * at the one boundary that knows which unit it is holding. B80 #3's rule that
 * money is summed and compared as integers is not broken by this: nothing is
 * summed here, a single figure is divided for display.
 */
export function nairaFromMinor(minor: number): string {
  const whole = Math.round(minor / 100)

  return `₦${String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`
}

type Tone = "good" | "warn" | "neg" | "info" | "mute"

/** The canvas's `TONE` map: [text colour, background]. */
const TONES: Record<Tone, { color: string; bg: string }> = {
  good: { color: "var(--accent)", bg: "var(--good-bg)" },
  warn: { color: "var(--warn)", bg: "var(--warn-bg)" },
  neg: { color: "var(--neg)", bg: "var(--neg-bg)" },
  info: { color: "var(--series2)", bg: "var(--accent-soft)" },
  mute: { color: "var(--txt3)", bg: "var(--panel)" },
}

export type Badge = { text: string; color: string; bg: string }

/**
 * `MST` (accommodation.js:269) — the repair badge vocabulary, verbatim.
 *
 * A status this map does not carry gets no badge at all rather than its own
 * raw name: the canvas's `mBadge` would throw on one, which is the canvas
 * saying these six are the whole set.
 */
const REPAIR_BADGES: Record<string, { text: string; tone: Tone }> = {
  REPORTED: { text: "REPORTED", tone: "warn" },
  ASSIGNED: { text: "ASSIGNED", tone: "info" },
  IN_PROGRESS: { text: "IN PROGRESS", tone: "info" },
  RESOLVED: { text: "RESOLVED · AWAITING RESIDENT", tone: "good" },
  CLOSED: { text: "CLOSED", tone: "mute" },
  REOPENED: { text: "REOPENED", tone: "neg" },
}

export function repairBadge(status: string): Badge | null {
  const entry = REPAIR_BADGES[status]

  if (entry === undefined) return null

  return { text: entry.text, ...TONES[entry.tone] }
}

// --- the resident card ------------------------------------------------------

export type ResidentHeader = {
  /** The drawn pill. */
  pill: "RESIDENT"
  /** "Checked in 26 Oct · 11:20", or null when the instant is not served. */
  since: string | null
  hall: string | null
  /** "Room A104 · Bed B". */
  place: string | null
  /** The key or tag the hall office issued. */
  key: string | null
  /** "Standard · 4 per room · Warden: Mrs. B. Ogunleye". */
  meta: string | null
}

/**
 * The resident card's four lines (SA:1413-1418).
 *
 * `place` and `meta` are composed from parts the API serves separately, in the
 * canvas's own order and with its own separators — `"Room " + no + " · Bed " +
 * l` and `type + " · " + "Warden: " + warden`. A part the API did not send
 * drops the whole line rather than leaving a dangling separator: "Room A104 ·
 * Bed " is a worse claim than no line.
 */
export function residentHeader(
  residency: WireMyResidency,
  application: WireMyApplication | null
): ResidentHeader {
  const place = residency.place
  const roomNumber = place?.roomNumber ?? null
  const letter = place?.letter ?? null
  const warden = place?.warden ?? null
  const type = application?.roomTypeLabel ?? null

  const checkedIn = shortDateTime(residency.checkedInAt)

  return {
    pill: "RESIDENT",
    since: checkedIn === null ? null : `Checked in ${checkedIn}`,
    hall: place?.hall ?? null,
    place:
      roomNumber === null || letter === null
        ? null
        : `Room ${roomNumber} · Bed ${letter}`,
    key: residency.keyNumber,
    meta:
      type === null || warden === null ? null : `${type} · Warden: ${warden}`,
  }
}

export type RoommateRow = {
  /** "Bed C". */
  bedLabel: string
  /**
   * "Adaeze O." — or null for a hall-register occupant, whose name this API
   * does not hold at all (`MyResidencyController::roommates()` serves
   * `name: null, imported: true` and says why).
   *
   * NULL AND NOT A PLACEHOLDER. The bed letter is true and the occupant is
   * real, so the row is drawn; the name is not invented. What the drawn row
   * should say in that case is an open question in the slice report.
   */
  name: string | null
  /** "200L · Computer Science", or "" when neither half is served. */
  sub: string
}

/** The room's other beds, as the canvas names their occupants (js:738). */
export function roommateRows(roommates: WireMyRoommate[]): RoommateRow[] {
  return roommates.map((mate) => {
    const parts = [mate.level, mate.program].filter(
      (part): part is string => part !== null && part !== ""
    )

    return {
      bedLabel: `Bed ${mate.bedLetter}`,
      name: mate.name === null || mate.name === "" ? null : mate.name,
      sub: parts.join(" · "),
    }
  })
}

// --- the room's condition ---------------------------------------------------

export type ConditionItem = {
  label: string
  /** "Fine" or "Has a problem" — the drawn toggle-chip's two readings. */
  state: "Fine" | "Has a problem"
  color: string
  bg: string
}

/**
 * The seven rows of the condition card, from the hall office's own list.
 *
 * `itemsOffered` is served for the reason the damages price list is served to
 * the office: the names posted back are the names the check-out exemption
 * matches on, so a client carrying its own copy of them would exempt nothing.
 */
export function conditionItems(
  itemsOffered: string[],
  marked: Record<string, boolean>
): ConditionItem[] {
  return itemsOffered.map((label) => {
    const bad = marked[label] === true

    return {
      label,
      state: bad ? "Has a problem" : "Fine",
      color: bad ? "var(--neg)" : "var(--accent)",
      bg: bad ? "var(--neg-bg)" : "var(--good-bg)",
    }
  })
}

/** The submit's two labels (js:760). */
export function conditionSubmitLabel(marked: Record<string, boolean>): string {
  return Object.values(marked).some((on) => on)
    ? "Report problems & confirm"
    : "Everything's fine — confirm"
}

/** What `POST /me/residency/condition` is sent: the ticked items, in order. */
export function faultyItems(
  itemsOffered: string[],
  marked: Record<string, boolean>
): string[] {
  return itemsOffered.filter((label) => marked[label] === true)
}

/** Whether the condition card is still asking (js:757). */
export function conditionIsPending(condition: WireMyCondition): boolean {
  return condition.state === "pending"
}

/**
 * The line the card leaves behind once the condition is on record (js:765).
 *
 * Null while it is still pending, and null when the instant of a confirmation
 * is missing — the sentence names a date and there is no version of it that
 * does not.
 */
export function conditionLine(condition: WireMyCondition): string | null {
  if (condition.state === "confirmed") {
    const on = shortDate(condition.recordedAt)

    return on === null ? null : `You confirmed the room's condition on ${on}.`
  }

  if (condition.state === "disputed") {
    const count = condition.items.length

    return `You reported ${count} problem${
      count > 1 ? "s" : ""
    } at check-in — they're on record, so you won't be charged for them.`
  }

  return null
}

// --- repairs ----------------------------------------------------------------

export type RepairRow = {
  id: number
  reference: string
  category: string
  badge: Badge | null
  description: string
  /** "Reported 26 Oct · 11:20", or null when the instant is not served. */
  when: string | null
  /** "With I. Musa" or "Waiting to be assigned". */
  staff: string
  /** "Fix: the tap was replaced" — only once the office has written one. */
  fix: string | null
  /** The two drawn buttons, on the server's own gate and never recomputed. */
  canConfirm: boolean
  canReopen: boolean
}

/** The resident's repair list (js:775-779). Newest first is the server's order. */
export function repairRows(repairs: WireMyRepair[]): RepairRow[] {
  return repairs.map((repair) => ({
    id: repair.id,
    reference: repair.reference,
    category: repair.category,
    badge: repairBadge(repair.status),
    description: repair.description,
    when: (() => {
      const at = shortDateTime(repair.reportedAt)

      return at === null ? null : `Reported ${at}`
    })(),
    staff:
      repair.assignee === null || repair.assignee === ""
        ? "Waiting to be assigned"
        : `With ${repair.assignee}`,
    fix:
      repair.fixNote === null || repair.fixNote === ""
        ? null
        : `Fix: ${repair.fixNote}`,
    canConfirm: repair.canConfirm,
    canReopen: repair.canReopen,
  }))
}

/** The empty state, verbatim (SA:1435). */
export const REPAIRS_EMPTY = "Nothing reported."

// --- requests ---------------------------------------------------------------

export type RequestRow = {
  id: number
  /** "Room change" or "Check-out". */
  kind: string
  status: string
  color: string
  /** The reason the resident gave, read back to them. */
  text: string
  /** The office's answer, or where it has got to. */
  note: string
}

/**
 * The resident's own requests (js:783-786).
 *
 * The four `note` readings are the canvas's, in its own order of precedence:
 * declined names the reason, approved names the bed, pending names the day it
 * was sent, and anything else is "Done".
 */
export function requestRows(requests: WireMyRequest[]): RequestRow[] {
  return requests.map((request) => {
    const sent = shortDate(request.requestedAt)

    const note =
      request.status === "DECLINED"
        ? `Declined: ${request.declineReason ?? ""}`
        : request.status === "APPROVED"
          ? `Approved — moved to ${request.movedTo ?? ""}`
          : request.status === "PENDING"
            ? sent === null
              ? "Waiting on the hall office"
              : `Waiting on the hall office · sent ${sent}`
            : "Done"

    return {
      id: request.id,
      kind: request.kind === "ROOM_CHANGE" ? "Room change" : "Check-out",
      status: request.status,
      color:
        request.status === "PENDING"
          ? "var(--warn)"
          : request.status === "DECLINED"
            ? "var(--neg)"
            : "var(--accent)",
      text: request.reason,
      note,
    }
  })
}

/** The line under the two request buttons while one is waiting (js:789). */
export function requestBlockLine(hasPendingRequest: boolean): string {
  return hasPendingRequest ? "You have a request waiting — one at a time." : ""
}

// --- the three resident dialogs ---------------------------------------------

/**
 * The seven drawn categories (`MCATS`, js:54).
 *
 * Byte-identical to the API's own `MaintenanceRequest::CATEGORIES`, which the
 * report request validates against — checked rather than assumed, because a
 * category this list spells differently is a 422 the student cannot act on.
 */
export const REPAIR_CATEGORIES = [
  "Plumbing",
  "Electrical",
  "Furniture",
  "Doors & locks",
  "Cleaning",
  "Pest control",
  "Other",
] as const

/** The two urgency chips, label and the value the API takes. */
export const REPAIR_URGENCIES = [
  { value: "NORMAL", label: "Normal · within 3 days" },
  { value: "URGENT", label: "Urgent · safety or water · within 24h" },
] as const

/** The floors the drawn primaries enable on — the API's own minimums. */
export const REPAIR_DESCRIPTION_MINIMUM = 10
export const ROOM_CHANGE_REASON_MINIMUM = 10
export const CHECK_OUT_REASON_MINIMUM = 5
export const CHECK_OUT_DATE_MINIMUM = 4

export function repairIsSendable(draft: {
  category: string
  description: string
}): boolean {
  return (
    draft.category !== "" &&
    draft.description.trim().length >= REPAIR_DESCRIPTION_MINIMUM
  )
}

export function roomChangeIsSendable(draft: { reason: string }): boolean {
  return draft.reason.trim().length >= ROOM_CHANGE_REASON_MINIMUM
}

export function checkOutIsSendable(draft: {
  reason: string
  leavingOn: string
}): boolean {
  return (
    draft.reason.trim().length >= CHECK_OUT_REASON_MINIMUM &&
    draft.leavingOn.trim().length >= CHECK_OUT_DATE_MINIMUM
  )
}

/**
 * THE "WHERE TO" CHIPS, and the one place this screen is short of a source.
 *
 * The canvas offers "Same hall" and then every other hall of the student's
 * gender (js:825). `GET /halls` calls `requireStaff()`, and `/me/application`
 * carries hall IDS and no names, so a student cannot be served the catalogue
 * at all. The canvas's own chip builder renders exactly one chip when that
 * list is empty, which is what this returns — not a truncated variant of a
 * longer set, but the drawn behaviour for the list we have.
 */
export const SAME_HALL_CHIP = { id: null, label: "Same hall" } as const

// --- what the bell is told --------------------------------------------------

/**
 * The canvas's `notify(...)` strings.
 *
 * There is no toast on these surfaces — `sonner` is the legacy app's — so each
 * of these goes to the bell as a `PortalNotice` with `when: "Just now"`, which
 * is how every other acknowledgement in this shell is delivered.
 */
export const NOTICES = {
  conditionConfirmed: "Room condition confirmed",
  conditionDisputed:
    "Problems recorded — you won't be charged for them at check-out",
  repairReported: "Repair reported — the hall office sees it now",
  repairClosed: (reference: string) =>
    `${reference} closed — thanks for confirming`,
  repairReopened: (reference: string) =>
    `${reference} reopened — the hall office sees it again`,
  roomChangeRequested: "Room change requested",
  checkOutRequested:
    "Check-out requested — the hall office will set an inspection time",
} as const

import type { CycleRow, Money } from "@/services/accommodationApi"

/**
 * The accommodation view's shared vocabulary — every label, badge word and
 * formatter the seven tabs agree on, defined once.
 *
 * Canvas authority: `Institution Portal.dc.html`, the block between the
 * `ACCOMMODATION (admin · B75 …)` marker and the `INSTALMENTS` marker, and
 * `accommodation.js` `function portal(c, notify)`. Every string below is
 * drawn; nothing here is composed by this repo.
 *
 * THE CANVAS READS A CLOCK THIS CLIENT DOES NOT OWN. `left()` and `fdt()` are
 * `Date.now()` reads inside a synchronous view model; here they take `now` as
 * an argument so the row shaping stays pure and testable, and so the one
 * place a countdown is rendered is the one place a clock is read.
 */

/** TONE (js:20-23) — the five tone pairs, `[color, background]`. */
export const TONE = {
  good: ["var(--accent)", "var(--good-bg)"],
  warn: ["var(--warn)", "var(--warn-bg)"],
  neg: ["var(--neg)", "var(--neg-bg)"],
  info: ["var(--series2)", "var(--accent-soft)"],
  mute: ["var(--txt3)", "var(--panel)"],
} as const

export type ToneName = keyof typeof TONE

export type Badge = { text: string; tone: string; bg: string }

function badge(text: string, tone: ToneName): Badge {
  return { text, tone: TONE[tone][0], bg: TONE[tone][1] }
}

/** ST (js:246-250) — the application status vocabulary, verbatim. */
const ST: Record<string, [string, ToneName]> = {
  SUBMITTED: ["SUBMITTED", "info"],
  WAITLISTED: ["WAITLISTED", "warn"],
  OFFERED: ["OFFER OUT", "warn"],
  PAID: ["PAID · AWAITING CHECK-IN", "good"],
  CHECKED_IN: ["CHECKED IN", "good"],
  CHECKED_OUT: ["CHECKED OUT", "mute"],
  LAPSED: ["LAPSED", "neg"],
  DECLINED: ["DECLINED", "mute"],
  WITHDRAWN: ["WITHDRAWN", "mute"],
  REVOKED: ["REVOKED", "neg"],
  NOT_OFFERED: ["NOT OFFERED", "mute"],
  SURRENDERED: ["SURRENDERED", "mute"],
}

/**
 * The drawn badge for an application status.
 *
 * An unmapped status falls through to its own wire word in the mute tone,
 * which is the canvas's own `ST[s] || [s, "mute"]`.
 */
export function statusBadge(status: string): Badge {
  const row = ST[status]

  return row === undefined ? badge(status, "mute") : badge(row[0], row[1])
}

/** MST (js:253) — the repair status vocabulary, verbatim. */
const MST: Record<string, [string, ToneName]> = {
  REPORTED: ["REPORTED", "warn"],
  ASSIGNED: ["ASSIGNED", "info"],
  IN_PROGRESS: ["IN PROGRESS", "info"],
  RESOLVED: ["RESOLVED · AWAITING RESIDENT", "good"],
  CLOSED: ["CLOSED", "mute"],
  REOPENED: ["REOPENED", "neg"],
}

export function repairBadge(status: string): Badge {
  const row = MST[status]

  return row === undefined ? badge(status, "mute") : badge(row[0], row[1])
}

/** The bed drawer's four state badges (js:385). */
const BED_STATE: Record<string, [string, ToneName]> = {
  occ: ["OCCUPIED", "good"],
  res: ["RESERVED", "warn"],
  vac: ["VACANT", "mute"],
  blk: ["BLOCKED", "neg"],
}

export function bedStateBadge(state: string): Badge {
  const row = BED_STATE[state]

  return row === undefined ? badge(state, "mute") : badge(row[0], row[1])
}

/** The bed square's fill and border, by state (BC, js:378). */
export const BED_SWATCH: Record<string, { bg: string; brd: string }> = {
  occ: { bg: "var(--accent)", brd: "var(--accent)" },
  res: { bg: "var(--warn-bg)", brd: "var(--warn)" },
  vac: { bg: "var(--card)", brd: "var(--line-strong)" },
  blk: { bg: "var(--neg-bg)", brd: "var(--neg)" },
}

/** PHASES (js:245) — the five tracker labels in order, with their keys. */
export const PHASES: readonly [string, string][] = [
  ["open", "Applications open"],
  ["closed", "Applications closed"],
  ["offers", "Allocation & offers"],
  ["checkin", "Check-in"],
  ["session", "In session"],
]

export function phaseIndex(phase: string): number {
  return PHASES.findIndex((p) => p[0] === phase)
}

/** `canAlloc` (js:299) — the two phases a by-hand allocation is open in. */
export function canAllocate(phase: string): boolean {
  return phase === "offers" || phase === "checkin"
}

/** `canCheckIn` (js:300). */
export function canCheckIn(phase: string): boolean {
  return phase === "checkin" || phase === "session"
}

// ---- dates and money ------------------------------------------------------

const MON = [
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

const p2 = (n: number) => String(n).padStart(2, "0")

/**
 * The canvas's absent-value token.
 *
 * It is drawn, not invented: the application dialog prints "—" for a hall
 * choice, a bed and a payment it has none of (js:506-512). Used below for a
 * figure the API serves no read for, because `₦0` is a measurement and an
 * absent one is not (§6 data honesty).
 */
export const DASH = "—"

/** `fd()` (js:16) — "12 Oct". */
export function accDay(iso: string | null): string {
  if (iso === null || iso === "") return DASH
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return DASH

  return `${d.getDate()} ${MON[d.getMonth()]}`
}

/**
 * The drawn date-with-year — "1 Oct 2026".
 *
 * The canvas holds its cycle dates as PROSE STRINGS carrying the year
 * ("1 Oct 2026", "26 Oct – 1 Nov 2026"); the API holds them as instants. This
 * reproduces the drawn shape from an instant, which is the only way the drawn
 * sentences can read as drawn.
 */
export function accDate(iso: string | null): string {
  if (iso === null || iso === "") return DASH
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return DASH

  return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`
}

/** "Jul 2027" — the drawn month-and-year, for the tracker's last sub. */
export function accMonthYear(iso: string | null): string {
  if (iso === null || iso === "") return DASH
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return DASH

  return `${MON[d.getMonth()]} ${d.getFullYear()}`
}

/** `fdt()` (js:17) — "12 Oct · 14:30". */
export function accDateTime(iso: string | null): string {
  if (iso === null || iso === "") return DASH
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return DASH

  return `${d.getDate()} ${MON[d.getMonth()]} · ${p2(d.getHours())}:${p2(d.getMinutes())}`
}

/** The drawn check-in window, "26 Oct – 1 Nov 2026" (en-dash, as drawn). */
export function checkInWindow(from: string | null, to: string | null): string {
  if (from === null && to === null) return DASH
  if (to === null) return accDate(from)
  if (from === null) return accDate(to)

  return `${accDay(from)} – ${accDate(to)}`
}

/**
 * `naira()` (js:19) from MINOR units, matching the server's own
 * `number_format($minor / 100, 0)` so a figure this client sums reads the
 * same as one the server formatted.
 */
export function naira(minor: number): string {
  return (
    "₦" +
    String(Math.round((minor || 0) / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  )
}

/** The server's own display string, or the drawn dash when it served none. */
export function money(value: Money | null | undefined): string {
  return value === null || value === undefined ? DASH : value.display
}

/**
 * `left()` (js:20) — "2d 4h left" / "3h 20m left" / "deadline passed".
 *
 * DESIGN GAP (reported): in the canvas a client-side `tick()` lapses the offer
 * the moment this crosses zero. In production a background job does it, so
 * "deadline passed" is what the row reads in the window between the deadline
 * and the server marking the application LAPSED. Nothing else is drawn for
 * that window.
 */
export function offerCountdown(expiresAt: string | null, now: number): string {
  if (expiresAt === null || expiresAt === "") return ""
  const target = new Date(expiresAt).getTime()
  if (Number.isNaN(target)) return ""

  const ms = Math.max(0, target - now)
  if (ms <= 0) return "deadline passed"

  const hours = Math.floor(ms / 3600000)
  if (hours >= 24) return `${Math.floor(hours / 24)}d ${hours % 24}h left`

  return `${hours}h ${Math.floor((ms % 3600000) / 60000)}m left`
}

// ---- header ---------------------------------------------------------------

export type AccTab =
  | "overview"
  | "apps"
  | "rooms"
  | "res"
  | "maint"
  | "pay"
  | "cfg"

/** TABS (js:301) — the seven pills in order, and which carry a count badge. */
export const ACC_TABS: readonly {
  key: AccTab
  label: string
  badged: boolean
}[] = [
  { key: "overview", label: "Overview", badged: false },
  { key: "apps", label: "Applications", badged: true },
  { key: "rooms", label: "Halls & rooms", badged: false },
  { key: "res", label: "Residents", badged: true },
  { key: "maint", label: "Maintenance", badged: true },
  { key: "pay", label: "Payments", badged: true },
  { key: "cfg", label: "Cycle & settings", badged: false },
]

export type AccTabPill = {
  key: AccTab
  label: string
  n: string
  nOn: boolean
  bg: string
  shadow: string
  color: string
  weight: number
}

/** The selected pill is `var(--card)` + `var(--shadow-nav)` + weight 600. */
export function accTabPills(
  active: AccTab,
  counts: Partial<Record<AccTab, number>>
): AccTabPill[] {
  return ACC_TABS.map((tab) => {
    const on = tab.key === active
    const n = tab.badged ? (counts[tab.key] ?? 0) : 0

    return {
      key: tab.key,
      label: tab.label,
      n: n > 0 ? String(n) : "",
      nOn: n > 0,
      bg: on ? "var(--card)" : "transparent",
      shadow: on ? "var(--shadow-nav)" : "none",
      color: on ? "var(--txt)" : "var(--txt3)",
      weight: on ? 600 : 500,
    }
  })
}

/**
 * `acCycleLine` (js:305) — "Cycle 2026/2027 · applications open · applications
 * 1 Oct 2026 – 17 Oct 2026".
 *
 * The phase label is lowercased mid-sentence, as drawn. The session NAME is
 * the canvas's `cy.session`; the API's cycle row carries `sessionId` and no
 * name, so the caller passes the name it already reads for the session.
 */
export function accCycleLine(
  cycle: Pick<CycleRow, "phase" | "appOpenAt" | "appCloseAt">,
  sessionName: string
): string {
  const index = Math.max(0, phaseIndex(cycle.phase))

  return (
    `Cycle ${sessionName} · ` +
    `${PHASES[index][1].toLowerCase()} · ` +
    `applications ${accDate(cycle.appOpenAt)} – ${accDate(cycle.appCloseAt)}`
  )
}

// ---- chips ----------------------------------------------------------------

/** `chip()` (js:236) — the one chip shape every tab's filters are drawn from. */
export type Chip<K extends string = string> = {
  key: K
  label: string
  n: string
  nOn: boolean
  bg: string
  brd: string
  color: string
  weight: number
}

export function chip<K extends string>(
  key: K,
  label: string,
  on: boolean,
  n?: number
): Chip<K> {
  return {
    key,
    label,
    n: n === undefined ? "" : String(n),
    nOn: n !== undefined,
    bg: on ? "var(--accent-soft)" : "var(--panel)",
    brd: on ? "var(--accent-brd)" : "var(--line-strong)",
    color: on ? "var(--accent)" : "var(--txt2)",
    weight: on ? 600 : 500,
  }
}

/** The grid's starting block and floor when no hall has resolved yet. */
export const gridSelectionDefaults = { block: "", floor: 1 } as const

/** `knob()` (js:244) — the drawn toggle's two positions. */
export function knob(on: boolean): { bg: string; x: string } {
  return {
    bg: on ? "var(--accent)" : "var(--line-strong)",
    x: on ? "18px" : "2px",
  }
}

/** `btn()` (js:245) — a primary button's enabled and refused treatment. */
export function primaryButton(ok: boolean): { bg: string; color: string } {
  return {
    bg: ok ? "var(--accent)" : "var(--panel)",
    color: ok ? "#fff" : "var(--txt4)",
  }
}

/**
 * The drawn DIM-AND-INERT treatment for an outline control that cannot act.
 *
 * Lifted rather than invented: the pager's Prev/Next sit at `var(--txt4)` when
 * there is no page to go to (js:239), and the student app's request buttons
 * "both dim to `var(--txt4)` and are inert when something is pending". It is
 * used here for the three drawn staff controls the API has no route for — "Add
 * hall", "Verify claim", "Reject" — because the slice's rule is to neither
 * hide them nor fake a success, and this is the canvas's own way of drawing an
 * action that is not available.
 */
export const UNAVAILABLE_OUTLINE = {
  color: "var(--txt4)",
  borderColor: "var(--line-strong)",
} as const

/** `Women` / `Men`, as every drawn line spells them. */
export function genderWord(gender: string | null): string {
  return gender === "F" ? "Women" : "Men"
}

/** The room-type labels (RT, js:41) — the API's own `RoomTypeFee::LABELS`. */
export const ROOM_TYPE_LABELS: Record<string, string> = {
  std4: "Standard · 4 per room",
  std2: "Standard · 2 per room",
  ens2: "En-suite · 2 per room",
}

export function roomTypeLabel(roomType: string): string {
  return ROOM_TYPE_LABELS[roomType] ?? roomType
}

/** PRIO (js:44-51) — the six priority groups, their order, labels and descs. */
export const PRIORITY_GROUPS: readonly {
  type: string
  label: string
  desc: string
}[] = [
  {
    type: "medical",
    label: "Medical or disability",
    desc: "Needs a medical report — the registry verifies it before allocation",
  },
  {
    type: "final",
    label: "Final year",
    desc: "Read from your record (400L / 500L) — nothing to upload",
  },
  {
    type: "fresher",
    label: "Fresher",
    desc: "Read from your record (100L) — nothing to upload",
  },
  {
    type: "intl",
    label: "International student",
    desc: "Needs your passport data page",
  },
  {
    type: "sports",
    label: "University sports team",
    desc: "Needs a letter from the Sports Council",
  },
  {
    type: "union",
    label: "Student union executive",
    desc: "Needs a letter from the Dean of Student Affairs",
  },
]

const PRIORITY_NAME: Record<string, string> = Object.fromEntries(
  PRIORITY_GROUPS.map((g) => [g.type, g.label])
)

/** PNAME (js:53) — a claim type's drawn group name. */
export function priorityName(type: string | null | undefined): string {
  if (type === null || type === undefined || type === "none") return ""

  return PRIORITY_NAME[type] ?? type
}

/** The claim pill's tone, by claim status (js:355). */
export function claimTone(status: string | null | undefined): Badge {
  if (status === "PENDING") return badge(status, "warn")
  if (status === "VERIFIED") return badge(status, "good")
  if (status === "REJECTED") return badge(status, "neg")

  return badge(status ?? "", "mute")
}

/** `"#3 on the women's list"` (wlPos, js:352). */
export function waitlistPosition(
  position: number | null,
  gender: string | null
): string {
  if (position === null) return ""

  return `#${position} on the ${gender === "F" ? "women's" : "men's"} list`
}

/**
 * Each waitlisted application's POSITION IN ITS OWN GENDER'S QUEUE, which is
 * what the drawn "#3 on the women's list" counts.
 *
 * NOT `waitlistRank`, which the row already carries: that column is one
 * monotonic sequence over the whole cycle, so a women's hall applicant ranked
 * 14th overall can be third in the queue she is actually waiting in. The
 * canvas computes the position by indexing the gender-filtered waitlist
 * (`waitlist(st, a.gender).indexOf(a) + 1`), and `GET /cycles/{c}/waitlist`
 * is the ranked list to index.
 */
export function waitlistPositions(
  rows: readonly {
    id: number
    gender: string | null
    waitlistRank: number | null
  }[]
): Map<number, number> {
  const seen: Record<string, number> = {}
  const out = new Map<number, number>()

  rows
    .slice()
    .sort((a, b) => (a.waitlistRank ?? 0) - (b.waitlistRank ?? 0))
    .forEach((row) => {
      const key = row.gender ?? ""
      seen[key] = (seen[key] ?? 0) + 1
      out.set(row.id, seen[key])
    })

  return out
}

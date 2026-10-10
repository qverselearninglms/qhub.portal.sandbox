import {
  DASH,
  PHASES,
  accDate,
  accDateTime,
  accDay,
  accMonthYear,
  genderWord,
  phaseIndex,
} from "@/modules/portal/data/accommodation"

import type {
  AllocationSummary,
  AuditRow,
  CycleOverview,
  CycleRow,
  HallWithBeds,
} from "@/services/accommodationApi"

/**
 * Accommodation → Overview (`acTOv`).
 *
 * Canvas authority: the `<!-- overview -->` block of the accommodation markup
 * and `accommodation.js` js:308-346. Every string is drawn.
 *
 * ONE READ BEHIND THE TILES AND THE BADGES. `GET /cycles/{c}/overview` answers
 * the bed split, the application tallies, the money and the five "Needs you"
 * counts together, by design, so a tile and a nav badge cannot disagree.
 */

export type Kpi = { label: string; value: string; sub: string; color: string }

function pct(n: number, d: number): string {
  return d > 0 ? `${Math.round((n / d) * 100)}%` : "0%"
}

/** The six tiles (acKpis, js:309-316). */
export function overviewKpis(
  overview: CycleOverview,
  hallCount: number
): Kpi[] {
  const beds = overview.beds
  const refunds = overview.money.refundsDueCount

  return [
    {
      label: "Bed spaces",
      value: String(beds.total),
      sub: `${hallCount} halls`,
      color: "var(--txt)",
    },
    {
      label: "Occupied",
      value: String(beds.occupied),
      sub: `${pct(beds.occupied, beds.total)} of beds`,
      color: "var(--txt)",
    },
    {
      label: "Reserved",
      value: String(beds.reserved),
      sub: "offers + paid, not in yet",
      color: "var(--txt)",
    },
    {
      label: "Vacant",
      value: String(beds.vacant),
      sub: `${beds.blocked} blocked`,
      // The one tile drawn with a colour condition on it.
      color: beds.vacant > 0 ? "var(--accent)" : "var(--txt)",
    },
    {
      label: "Applications",
      value: String(overview.applications.live),
      sub: `${overview.applications.claimsToReview} claims to review`,
      color: "var(--txt)",
    },
    {
      label: "Hostel fees collected",
      value: overview.money.collected.display,
      sub:
        refunds > 0
          ? `${refunds} refund${refunds > 1 ? "s" : ""} due`
          : "this cycle",
      color: "var(--txt)",
    },
  ]
}

export type TrackerStep = {
  label: string
  sub: string
  dot: string
  line: string
  lineOn: boolean
  color: string
  weight: number
}

/**
 * The five-dot tracker (acSteps, js:317-318).
 *
 * TWO SUBS THE API SERVES NOTHING FOR, both reported as design gaps rather
 * than guessed:
 *   - step 1's "1 – 17 Oct" IS derivable, and is derived here from the open
 *     and close instants so it reads as the drawn string does;
 *   - step 5's "to Jul 2027" is the SESSION'S END, which the cycle row does
 *     not carry: it holds `sessionId` and no session dates. The session's own
 *     record does (`GET /academic/sessions/{id}` → `endDate`), which the
 *     portal already reads through `feeManagementQueryOptions`, so it is
 *     passed in rather than guessed. Absent, it draws the canvas's own dash.
 */
export function overviewTracker(
  cycle: CycleRow,
  sessionEndDate: string | null
): TrackerStep[] {
  const index = Math.max(0, phaseIndex(cycle.phase))
  const openDay = accDay(cycle.appOpenAt).split(" ")[0]

  const subs = [
    cycle.appOpenAt === null || cycle.appCloseAt === null
      ? DASH
      : `${openDay} – ${accDay(cycle.appCloseAt)}`,
    `until ${accDate(cycle.allocDate)}`,
    `${cycle.offerHours}h to pay`,
    cycle.checkinFrom === null && cycle.checkinTo === null
      ? DASH
      : `${accDay(cycle.checkinFrom)} – ${accDate(cycle.checkinTo)}`,
    sessionEndDate === null ? DASH : `to ${accMonthYear(sessionEndDate)}`,
  ]

  return PHASES.map((phase, i) => ({
    label: phase[1],
    sub: subs[i],
    dot:
      i < index
        ? "var(--accent)"
        : i === index
          ? "var(--series2)"
          : "var(--line-strong)",
    line: i < index ? "var(--accent)" : "var(--line-strong)",
    lineOn: i < PHASES.length - 1,
    color: i <= index ? "var(--txt)" : "var(--txt4)",
    weight: i === index ? 600 : 400,
  }))
}

/** `acPhaseNote` (js:325-326), one per phase, verbatim. */
export function phaseNote(cycle: CycleRow): string {
  switch (cycle.phase) {
    case "open":
      return (
        `Students apply from the student app until ${accDate(cycle.appCloseAt)}. ` +
        "Close applications to review claims and run the allocation."
      )
    case "closed":
      return "Review priority claims, then run the allocation — it sends every offer at once."
    case "offers":
      return (
        `Offers are out. Each lapses ${cycle.offerHours} hours after it's sent ` +
        "if unpaid, and the bed goes to the next on the waitlist automatically."
      )
    case "checkin":
      return "Check paid students in at the hall office from Residents."
    case "session":
      return "The cycle is in session — requests, maintenance and check-outs continue."
    default:
      return ""
  }
}

/**
 * The phase's primary control, and the confirm behind it.
 *
 * `confirm` is null for the one phase whose button opens a dialog instead
 * ("Run allocation…", js:320) and for `session`, which draws no button.
 * `act` names which write the caller makes, so the confirm copy and the route
 * cannot drift apart in two places.
 */
export type PhaseAction = {
  label: string
  act: "close" | "run" | "openCheckIn" | "endCheckIn"
  confirm: { title: string; body: string; label: string } | null
  /** The bell line the canvas notifies on success (js:318-324). */
  notice: string
}

export function phaseAction(
  cycle: CycleRow,
  submittedCount: number
): PhaseAction | null {
  switch (cycle.phase) {
    case "open":
      return {
        label: "Close applications",
        act: "close",
        confirm: {
          title: "Close applications?",
          body:
            "Students can no longer apply or change their choices. You can " +
            `reopen until the allocation runs. ${submittedCount} applications are in.`,
          label: "Close applications",
        },
        notice:
          "Applications closed — students who applied were told when allocation runs",
      }
    case "closed":
      return {
        label: "Run allocation…",
        act: "run",
        confirm: null,
        notice: "",
      }
    case "offers":
      return {
        label: "Open check-in",
        act: "openCheckIn",
        confirm: {
          title: "Open check-in?",
          body:
            "Paid students can be checked in at the hall office. Offers still " +
            "awaiting payment keep their deadlines; the waitlist keeps filling freed beds.",
          label: "Open check-in",
        },
        notice: "Check-in opened — paid students notified",
      }
    case "checkin":
      return {
        label: "End check-in",
        act: "endCheckIn",
        confirm: {
          title: "End check-in?",
          body:
            "The cycle moves to in session. Students who paid but haven't arrived " +
            "keep their bed and can still be checked in at the hall office; the " +
            "waitlist stops receiving automatic offers.",
          label: "End check-in",
        },
        notice: "Check-in ended — the cycle is in session",
      }
    default:
      return null
  }
}

/** "Reopen applications" is drawn in `closed` only (js:324). */
export function reopenShown(cycle: CycleRow): boolean {
  return cycle.phase === "closed"
}

export const REOPEN_NOTICE = "Applications reopened"

export type HallBar = {
  id: number
  name: string
  gender: string
  label: string
  closedOn: boolean
  occW: string
  resW: string
  blkW: string
}

/**
 * "Occupancy by hall" (acHallBars, js:327-328).
 *
 * `GET /halls` sends COUNTS, not widths — the bar's geometry is the client's,
 * and this is where it is computed.
 */
export function hallBars(halls: readonly HallWithBeds[]): HallBar[] {
  return halls.map((hall) => {
    const b = hall.beds
    const w = (n: number) =>
      `${b.total > 0 ? ((n / b.total) * 100).toFixed(1) : 0}%`

    return {
      id: hall.id,
      name: hall.name,
      gender: genderWord(hall.gender),
      label: `${b.occupied} occupied · ${b.reserved} reserved · ${b.vacant} vacant`,
      closedOn: hall.closedToAllocation,
      occW: w(b.occupied),
      resW: w(b.reserved),
      blkW: w(b.blocked),
    }
  })
}

/** Where a "Needs you" row's button takes the reader (js:331-338). */
export type TodoTarget =
  | { tab: "apps"; group: "claims" }
  | { tab: "res" }
  | { tab: "maint"; group: "open" }
  | { tab: "maint" }
  | { tab: "pay" }

export type TodoRow = {
  text: string
  sub: string
  label: string
  go: TodoTarget
}

export const TODO_EMPTY =
  "Nothing waiting — claims, requests, urgent repairs and refunds land here."

/** "Needs you" (acTodo, js:331-339) — up to five rows, in the drawn order. */
export function todoRows(todo: CycleOverview["todo"]): TodoRow[] {
  const rows: TodoRow[] = []
  const s = (n: number) => (n > 1 ? "s" : "")

  if (todo.claimsToReview > 0)
    rows.push({
      text: `${todo.claimsToReview} priority claim${s(todo.claimsToReview)} to review`,
      sub: "Unreviewed claims are treated as general in the allocation",
      label: "Review",
      go: { tab: "apps", group: "claims" },
    })

  if (todo.pendingRequests > 0)
    rows.push({
      text: `${todo.pendingRequests} resident request${s(todo.pendingRequests)}`,
      sub: "Room changes and check-outs waiting on you",
      label: "Open",
      go: { tab: "res" },
    })

  if (todo.urgentUnassignedRepairs > 0)
    rows.push({
      text: `${todo.urgentUnassignedRepairs} urgent repair${s(todo.urgentUnassignedRepairs)} not assigned`,
      sub: "Urgent repairs are due within 24 hours of the report",
      label: "Assign",
      go: { tab: "maint", group: "open" },
    })

  if (todo.refundsDue > 0)
    rows.push({
      text: `${todo.refundsDue} refund${s(todo.refundsDue)} due`,
      sub: "Pay them at the bursary, then mark them refunded",
      label: "Open",
      go: { tab: "pay" },
    })

  if (todo.disputedConditionReports > 0)
    rows.push({
      text: `${todo.disputedConditionReports} check-in condition report${s(todo.disputedConditionReports)} disputed`,
      sub: "Raised as maintenance requests so nothing is charged at check-out",
      label: "Open",
      go: { tab: "maint" },
    })

  return rows
}

// ---- Activity (acAudit, js:369) --------------------------------------------

/** The card's drawn sub, verbatim (markup:1594). */
export const ACTIVITY_SUB = "Every change is logged with who made it"

/**
 * `st.audit.slice(0, 7)` (js:369) — the canvas draws seven rows and no pager.
 *
 * NOT THE PAGE SIZE, and the two are deliberately far apart: the read asks for
 * 32 because the server drops unruled rows after paging, so the page it sends
 * can be shorter than it looks. This is what the card draws out of whatever
 * arrives. Named rather than inlined because the two numbers are different
 * facts — one is drawn, one is served.
 */
export const ACTIVITY_ROWS = 7

export type ActivityRow = {
  id: number
  /** The server's ruled sentence. Never composed, never joined, never cut. */
  text: string
  /** "Hall office · 12 Oct · 14:05" — the role and the time, not the name. */
  second: string
}

/**
 * The canvas's seven newest rows: the served sentence, over the role and the
 * time. The page arrives newest-first, so the cap takes the newest seven.
 *
 * NOTHING HERE TOUCHES `text`. The sentence arrives ruled and rendered and is
 * carried through untouched; the only thing shaped is the second line, whose
 * " · " is the canvas's own separator between `{{ x.who }}` and `{{ x.when }}`.
 *
 * A ROW WITH NO ROLE DROPS THE WORD AND KEEPS THE ROW. The server serves a
 * null role for an actor whose grants match none of the four ruled words, and
 * the spec's rule is that a row is never hidden because a slot is missing — so
 * the second line falls back to the time alone rather than to an invented word.
 */
export function activityRows(rows: readonly AuditRow[]): ActivityRow[] {
  return rows.slice(0, ACTIVITY_ROWS).map((row) => {
    const when = accDateTime(row.at)

    return {
      id: row.id,
      text: row.text,
      second:
        row.role === null || row.role === "" ? when : `${row.role} · ${when}`,
    }
  })
}

// ---- the `run` dialog ------------------------------------------------------

export type AllocationLine = { n: string; t: string }

export function runDialogSub(offerHours: number): string {
  return (
    "Every offer goes out at once and the clock starts: students have " +
    `${offerHours} hours to pay.`
  )
}

/**
 * The five drawn numeric lines (acM.lines, js:535-540).
 *
 * FROM `summary` AND NOTHING ELSE. The plan read also answers `decisions` —
 * the whole pool, which the API itself names "the one unbounded response in
 * this slice" — and this dialog quotes totals, so nothing here touches it.
 */
export function allocationLines(summary: AllocationSummary): AllocationLine[] {
  const byHall = Object.keys(summary.by_hall)
    .map((code) => `${code} ${summary.by_hall[code]}`)
    .join(" · ")

  const women = summary.waitlisted.F ?? 0
  const men = summary.waitlisted.M ?? 0

  const lines: AllocationLine[] = [
    { n: String(summary.pool), t: "applications in the pool" },
    { n: String(summary.offers), t: `offers would go out — ${byHall}` },
    {
      n: String(women + men),
      t: `waitlisted — ${women} women, ${men} men, in ballot order`,
    },
    {
      n: String(summary.roommate_pairings),
      t: "mutual roommate requests placed together",
    },
  ]

  if (summary.ineligible > 0)
    lines.push({
      n: String(summary.ineligible),
      t: "not offered — their level isn't eligible this cycle",
    })

  return lines
}

/** The warn box, only when a claim is still unreviewed (js:541). */
export function unreviewedWarning(summary: AllocationSummary): string {
  const n = summary.unreviewed_claims
  if (n === 0) return ""

  return (
    `${n} priority claim${n > 1 ? "s are" : " is"} still unreviewed — ` +
    `${n > 1 ? "they" : "it"} will be treated as general. Review first if that matters.`
  )
}

/** The method footnote (js:542), both variants verbatim. */
export function allocationMethodNote(summary: AllocationSummary): string {
  if (summary.method === "fcfs") return "Method: first come, first served."

  return (
    "Method: verified priority groups first (medical → final year → freshers " +
    `→ international → teams), then a seeded ballot (seed ${summary.seed}).`
  )
}

export function runAllocationLabel(summary: AllocationSummary): string {
  return `Run & send ${summary.offers} offers`
}

export function allocationRunNotice(summary: AllocationSummary): string {
  const waitlisted = (summary.waitlisted.F ?? 0) + (summary.waitlisted.M ?? 0)

  return `Allocation run — ${summary.offers} offers sent, ${waitlisted} waitlisted`
}

/**
 * The nav and tab badge counts, from the same `todo` the tiles read.
 *
 * `acBadgeN` (js:306) is the sum of the four; the tab pills take them apart
 * again, which is why both are derived here from one object.
 */
export function accBadgeCounts(todo: CycleOverview["todo"]): {
  apps: number
  res: number
  maint: number
  pay: number
  total: number
} {
  return {
    apps: todo.claimsToReview,
    res: todo.pendingRequests,
    maint: todo.urgentUnassignedRepairs,
    pay: todo.refundsDue,
    total:
      todo.claimsToReview +
      todo.pendingRequests +
      todo.urgentUnassignedRepairs +
      todo.refundsDue,
  }
}

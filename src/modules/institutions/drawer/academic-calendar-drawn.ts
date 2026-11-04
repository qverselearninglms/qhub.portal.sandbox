import { addDays, dayYearWat, fmtDayYear, todayWat } from "@/lib/datetime"

/**
 * The Academic calendar screen's words and derivations — `Academic
 * Calendar.dc.html` with `calendar.js` as the other half of the drawn source.
 *
 * The canvas is a BUNDLE: the markup holds the layout and `calendar.js` holds
 * the rules and most of the prose — the save button's seven labels, the
 * semester note, the three read-only lines and the thirteen validation
 * sentences are all defined there. A lift that read only the `.dc.html` would
 * conclude this screen has almost no copy.
 *
 * Pure, and separate from the cards, because a sentence assembled in JSX can
 * only be tested by rendering — and these sentences are about billing dates.
 */

/** `intro`, calendar.js's caller at Academic Calendar.dc.html:119. */
export const CALENDAR_INTRO =
  "Each session's start and end dates drive billing: session fees are raised on the start date, the LMS re-locks for anyone with an unpaid access fee, and semester fees are counted from the semesters set here."

/** `ed.title` when the school has no session to edit (:139). */
export const NO_SESSIONS_TITLE = "No sessions yet"

/** The editor's own three field labels (:78-80). */
export const SESSION_FIELD = "Session"

export const STARTS_FIELD = "Starts"

export const ENDS_FIELD = "Ends"

/** `:78` — the drawn placeholder, which is also the drawn name shape. */
export const SESSION_NAME_PLACEHOLDER = "2027/2028"

export const SEMESTERS_HEAD = "Semesters"

export const ADD_SEMESTER = "+ Add semester"

export const NEW_SESSION = "+ New session"

export const DELETE_DRAFT = "Delete draft"

export const SEND_BACK = "Send back"

export const SEND_BACK_PLACEHOLDER = "Reason, if sending it back"

export const HISTORY_HEAD = "History"

export const SESSIONS_HEAD = "Sessions"

export const OWNER_HEAD = "Who sets session dates"

/** `:139` — the warning over a current session nobody has dated. */
export const UNDATED_HEAD = "Set this session's dates before go-live."

/** The toast the canvas raises instead of saving (:169). */
export const FIX_THE_MARKED_ITEMS = "Fix the items marked ✕ first"

export const NOTHING_CHANGED = "Nothing changed"

export const GIVE_A_REASON = "Give the registry a reason"

/** `calendar.js`'s `OWNERS`, in the drawn order. */
export const CALENDAR_OWNERS: Array<[string, string, string]> = [
  [
    "qverse",
    "Qverse staff",
    "Only Qverse sets session dates, in the console. The school sees them read-only.",
  ],
  [
    "school",
    "The school's registry",
    "The registry sets session dates in the portal. Qverse sees them and can step in.",
  ],
  [
    "school_approve",
    "The school, with Qverse approval",
    "The registry proposes dates in the portal; a session only goes live once Qverse approves it.",
  ],
]

export function ownerName(owner: string): string {
  return (
    CALENDAR_OWNERS.find(([key]) => key === owner)?.[1] ??
    CALENDAR_OWNERS[0]![1]
  )
}

/** `ownerSub` — the console's wording, which names the per-school choice. */
export function ownerSubtitle(owner: string): string {
  return `Chosen by Qverse per school. Currently: ${ownerName(owner)}.`
}

/**
 * `roLine` — why this operator cannot edit, drawn behind `roOn: !editable`.
 *
 * ===================================================================
 * THE CONSOLE CAN REACH ONLY ONE OF THE CANVAS'S THREE FORMS
 * ===================================================================
 * `editable` is `!ro && C.can(cal, where)`, and `can()` admits
 * `where === "console"` for ALL THREE owners — "Qverse sees them and can step
 * in" is the drawn sub-line on the school-owned option. So on this surface
 * `roOn` reduces to `ro`, and the only sentence that can render is the grant
 * one.
 *
 * The other two ("Qverse sets {short}'s session dates. To change them, contact
 * Qverse support." and "Session dates are set by {short}'s registry in the
 * portal.") are the PORTAL's, where `can()` is false. They are not lifted here
 * rather than lifted and left unreachable: a panel telling an operator the
 * registry sets these dates, above an editor that lets them set the dates, is
 * a contradiction on screen — and a branch that cannot fire reads to the next
 * person as protection that exists.
 */
export function readOnlyLine(mayManage: boolean): string | null {
  return mayManage ? null : "View only — your role can't change the calendar."
}

/** `undatedT` (:140) — the body of the undated warning. */
export function undatedWarning(short: string): string {
  return `This is ${short}'s current session, but its dates haven't been agreed. Fees can't be billed to it until they're set and approved.`
}

/** `ed.rej` (:152). */
export function rejectionBanner(why: string | null): string | null {
  const said = (why ?? "").trim()

  return said === "" ? null : `Sent back by Qverse: ${said}`
}

/**
 * `ed.by` (:64) — who asked for this session, or nothing.
 *
 * ===================================================================
 * ONE OF THE CANVAS'S TWO HALVES EXISTS; THE OTHER HAS NO COLUMN
 * ===================================================================
 * The canvas is `live.state === "APPROVED" && live.approvedBy ? "Approved by
 * …" : live.by ? "By …" : ""`. `academic_sessions` has a
 * `proposed_by_user_id` and the API now serves the name behind it, so the
 * second half is lifted. There is NO approver column anywhere — the approve
 * verb records the actor on the platform trail and nowhere on the row — so
 * "Approved by {name}" is withheld rather than composed out of the trail: a
 * name assembled from a different endpoint is a claim about who decided, and
 * that is not a sentence to guess at.
 *
 * Empty means the slot is not drawn at all. A session Qverse set itself was
 * never proposed by anybody, and an empty 11.5px span in the head row reads as
 * a missing value rather than as an absent question.
 */
export function authorLine(session: { proposedBy?: string | null }): string {
  const proposer = (session.proposedBy ?? "").trim()

  return proposer === "" ? "" : `By ${proposer}`
}

/**
 * The save button's label — `saveLabel` (:166), all seven of them.
 *
 * The shipped tab invented "Set dates" / "Change dates" / "Save dates"
 * instead, which is a disclose-then-edit interaction the canvas does not draw
 * and three control labels nobody wrote. The drawn labels say what the press
 * will DO, and which it is depends on who sets this school's dates:
 *
 *   console approving   → "Approve with changes" / "Approve {name}"
 *   needs approval      → "Propose changes" / "Send to Qverse for approval"
 *   sets its own dates  → "Save changes" / "Saved" / "Schedule {name}"
 *
 * "Saved" is the clean state of an existing session and is deliberately NOT a
 * disabled "Save": the canvas keeps the button and changes its word, so the
 * operator reads the state rather than inferring it from a greyed control.
 */
export function saveLabel(read: {
  /** This console is approving a proposal — `consoleApproves`. */
  approving: boolean
  /** The school's writes need Qverse's approval — `approval`. */
  needsApproval: boolean
  /** The session being edited, or null for a new one. */
  live: { state: string; name: string } | null
  /** Whether the draft differs from what is stored. */
  dirty: boolean
  /** The draft's name, for the two labels that carry it. */
  name: string
}): string {
  if (read.approving) {
    return read.dirty ? "Approve with changes" : `Approve ${read.name}`
  }

  if (read.needsApproval) {
    return read.live?.state === "APPROVED"
      ? "Propose changes"
      : "Send to Qverse for approval"
  }

  if (read.live !== null) return read.dirty ? "Save changes" : "Saved"

  return `Schedule ${read.name === "" ? "session" : read.name}`
}

/**
 * `ed.semNote` (:85) — how many times a per-semester fee is raised, and what
 * a started session has frozen.
 *
 * The count is derived from the semesters in front of the operator, never
 * from a constant: this is the sentence that tells them a fee marked "every
 * semester" will be charged N times, and a stale N is a wrong bill.
 */
export function semesterNote(count: number, started: boolean): string {
  const plural = count === 1 ? "" : "s"

  const note =
    `${count} semester${plural} — fees set to "every semester" are raised ` +
    `once per semester, ${count} times this session.`

  return started
    ? `${note} The session has started: its start date and name are fixed; the end date and future semesters can still move.`
    : note
}

/** `addSem` (:84) — the name a new period is given. */
export const SEMESTER_ORDINALS = ["First", "Second", "Third", "Fourth"]

export function nextSemesterName(count: number): string {
  return `${SEMESTER_ORDINALS[count] ?? "Next"} semester`
}

/** The shape the editor edits, which is also what the API's four verbs take. */
export type DrawnSemester = {
  id: number | null
  name: string
  startDate: string | null
  endDate: string | null
}

export type DrawnDraft = {
  name: string
  startDate: string | null
  endDate: string | null
  semesters: DrawnSemester[]
}

/**
 * What "+ New session" puts in the editor — `newSession` (:124-126).
 *
 * Every number here is the canvas's: the name is the year AFTER the newest
 * agreed session's (`+last.name.slice(5)`), the start is 31 days after that
 * session ends, and the two periods are 152 and 333 days long with a 17-day
 * break between them. They are a starting point an operator then corrects,
 * which is why they are generous rather than exact.
 *
 * THE START IS PUSHED FORWARD IF IT HAS ALREADY PASSED (`st < t ? addDays(t,
 * 30) : st`). A school whose last session ended months ago would otherwise
 * open the editor on a date in the past and read "A new session can't start in
 * the past." before touching anything.
 */
export function newSessionDraft(
  /** The newest APPROVED session, or null when the school has none. */
  last: { name: string; endDate: string | null } | null,
  now: Date = new Date()
): DrawnDraft {
  const today = todayWat(now)

  const year =
    last === null || Number.isNaN(Number(last.name.slice(5)))
      ? Number(today.slice(0, 4))
      : Number(last.name.slice(5))

  const after =
    last?.endDate == null ? addDays(today, 30) : addDays(last.endDate, 31)

  const start = after < today ? addDays(today, 30) : after
  const middle = addDays(start, 152)
  const end = addDays(start, 333)

  return {
    name: `${year}/${year + 1}`,
    startDate: start,
    endDate: end,
    semesters: [
      { id: null, name: "First semester", startDate: start, endDate: middle },
      {
        id: null,
        name: "Second semester",
        startDate: addDays(middle, 17),
        endDate: end,
      },
    ],
  }
}

/**
 * The period "+ Add semester" appends — `addSem` (:84).
 *
 * It starts the day after the last one ends and runs to the session's own end,
 * which is the canvas's rule: `start: l ? C.addDays(l.end, 1) : dr.start, end:
 * dr.end`. Both are then editable, and the day-after start is what keeps the
 * new row out of "starts before the previous semester ends" on arrival.
 */
export function appendedSemester(draft: DrawnDraft): DrawnSemester {
  const previous = draft.semesters[draft.semesters.length - 1]

  return {
    id: null,
    name: nextSemesterName(draft.semesters.length),
    startDate:
      previous?.endDate == null
        ? draft.startDate
        : addDays(previous.endDate, 1),
    endDate: draft.endDate,
  }
}

/** The editor's view of a stored session, for the dirty check and the locks. */
export function draftOf(session: {
  name: string
  startDate: string | null
  endDate: string | null
  semesters?: DrawnSemester[]
}): DrawnDraft {
  return {
    name: session.name,
    startDate: session.startDate,
    endDate: session.endDate,
    semesters: (session.semesters ?? []).map((period) => ({
      id: period.id,
      name: period.name,
      startDate: period.startDate,
      endDate: period.endDate,
    })),
  }
}

/**
 * Whether the draft differs from what is stored — `dirty` (:148).
 *
 * Compared as JSON over the EDITED FIELDS ONLY, which is the projection
 * `draftOf` builds. The canvas compares its whole clone against the whole
 * stored row and can, because its draft IS a deep clone; here the stored row
 * carries `status`, `drivesBilling` and five more fields the editor never
 * touches, and comparing those would make every session dirty forever.
 */
export function isDirty(draft: DrawnDraft, stored: DrawnDraft | null): boolean {
  return stored === null || JSON.stringify(draft) !== JSON.stringify(stored)
}

/**
 * A History row's second line — `l.by + " · " + {d Mon yyyy}` (:63).
 *
 * The day only: the canvas builds it from `getDate()`, the month's short name
 * and the year, with no time. A stamp with a clock on it in a list of twelve
 * would be noise beside entries months apart.
 */
export function historySubtitle(by: string | null, at: string | null): string {
  // `dayYearWat`, not `fmtDayYear`: the trail sends an INSTANT and this needs
  // the Lagos day it fell on. `fmtDayYear` splits an ISO day's own parts, so
  // on an instant it would read whatever day the offset in the string happens
  // to name — which is the wrong one for anything written after 23:00 UTC.
  const day = at === null ? "" : dayYearWat(at)
  const who = (by ?? "").trim()

  return [who, day].filter((part) => part !== "").join(" · ")
}

/** `:62` — the twelve most recent, newest first. */
export const HISTORY_DEPTH = 12

/**
 * The eight actions the calendar writes to the platform trail.
 *
 * Mirrors `PlatformTenantAcademicCalendarController::AUDIT_ACTIONS`, and the
 * History card filters the per-school trail down to exactly these — the card
 * is drawn beside the session list and shows the calendar's own log, not every
 * change anybody made to the school.
 *
 * NOT drawn copy, unlike everything above it: these are wire values. They live
 * here because the card and its suite both read them, and a second list would
 * let the filter and the assertion about the filter drift apart.
 */
export const CALENDAR_TRAIL_ACTIONS = [
  "TENANT_CALENDAR_OWNER_SET",
  "TENANT_CALENDAR_SESSION_SCHEDULED",
  "TENANT_CALENDAR_SESSION_SAVED",
  "TENANT_CALENDAR_SESSION_DELETED",
  "TENANT_CALENDAR_SESSION_APPROVED",
  "TENANT_CALENDAR_SESSION_SENT_BACK",
  "TENANT_CALENDAR_SESSION_DATES_SET",
  "TENANT_CALENDAR_SEMESTER_DATES_SET",
] as const

/**
 * `STT` at calendar.js:116 — the six badges, three of them derived.
 *
 * PENDING and REJECTED read as sentences rather than as their stored names:
 * "AWAITING QVERSE" and "SENT BACK" are what an operator needs to see, and the
 * column's own word would make them guess.
 *
 * ONE TABLE for the session list and the editor's own pill, which draw the
 * same six words off the same derived status.
 */
export const SESSION_BADGES: Record<
  string,
  { label: string; color: string; background: string }
> = {
  ACTIVE: {
    label: "ACTIVE",
    color: "var(--accent)",
    background: "var(--accent-soft)",
  },
  SCHEDULED: {
    label: "SCHEDULED",
    color: "var(--txt2)",
    background: "var(--panel)",
  },
  CLOSED: { label: "CLOSED", color: "var(--txt4)", background: "var(--panel)" },
  DRAFT: { label: "DRAFT", color: "var(--txt3)", background: "var(--panel)" },
  PENDING: {
    label: "AWAITING QVERSE",
    color: "var(--warn)",
    background: "var(--warn-bg)",
  },
  REJECTED: {
    label: "SENT BACK",
    color: "var(--neg)",
    background: "var(--neg-bg)",
  },
}

/**
 * A session's or a period's dates line — `Academic Calendar.dc.html:131`.
 *
 * The canvas is `undated ? "Dates not set" : fd(x.start) + " – " + fd(x.end)`,
 * and both halves of that were wrong when this shipped:
 *
 * THE DATES WERE THE RAW WIRE VALUES, so the row read
 * `2025-09-15 → 2026-08-14` where the canvas draws `15 Sep 2025 – 14 Aug
 * 2026`. `fd` is `fmtDayYear` — it splits the day's own parts rather than
 * building a Date, which is what a plain calendar day needs: a session date
 * carries no time, and putting it through a zone conversion can move it
 * across midnight and name a day nobody stored.
 *
 * THE SEPARATOR WAS AN ARROW (U+2192) where the canvas draws an EN DASH with
 * a space either side (U+2013). An arrow reads as a transition; a dash reads
 * as a range, which is what a session is.
 *
 * AND "UNDATED" WAS THE WRONG TEST. The canvas is `!x.start || !x.end`, so a
 * session with a start and no end is undated and says so. The first version
 * read `startDate === null` alone, so that session drew `2025-09-15 → —` —
 * half a range, with an em dash standing in for the missing half. B135 §2 is
 * explicit that the absent case is words and not a dash: "Not an em dash:
 * 'not set' is an instruction, a dash looks like data."
 */
export function sessionDates(start: string | null, end: string | null): string {
  if (start === null || end === null) return "Dates not set"

  const from = fmtDayYear(start)
  const to = fmtDayYear(end)

  // `fmtDayYear` answers "" for a day it cannot read — "2026-02-30" among
  // them. Half a formatted range is worse than the words.
  if (from === "" || to === "") return "Dates not set"

  return `${from} – ${to}`
}

/**
 * The toast a save raises — `say(...)` at calendar.js's own call sites.
 *
 * `fd(clean.start)` is the formatted day, so the sentence names the day an
 * operator will recognise rather than the wire value they typed.
 */
export function savedToast(read: {
  approving: boolean
  awaitingApproval: boolean
  existing: boolean
  name: string
  startDate: string | null
}): string {
  const opens =
    read.startDate === null
      ? ""
      : ` — it opens on ${fmtDayYear(read.startDate)}`

  if (read.approving) return `${read.name} approved${opens}`

  if (read.awaitingApproval) return `${read.name} sent to Qverse for approval`

  return read.existing ? `${read.name} saved` : `${read.name} scheduled${opens}`
}

/** `del`'s toast (:159), which is also its log line. */
export function deletedToast(name: string): string {
  return `${name} draft deleted`
}

/** `reject`'s toast (:161). */
export function sentBackToast(name: string, short: string): string {
  return `${name} sent back to ${short}'s registry`
}

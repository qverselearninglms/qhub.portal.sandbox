/**
 * Whether a session draft can be saved — `check()`, `calendar.js:27-43`.
 *
 * ===================================================================
 * THE SAME THIRTEEN SENTENCES THE API ENFORCES
 * ===================================================================
 * `SessionDraftCheck` (PHP) is the authority — it refuses the write and
 * answers these sentences in a 422. This exists because the canvas shows
 * them AS THE OPERATOR TYPES (`errs` is recomputed on every keystroke, and
 * the save press raises "Fix the items marked ✕ first" rather than a request),
 * and a round trip per character is not that.
 *
 * So this is a deliberate second implementation, and the duplication is the
 * point of the pairing: the server is what makes the rule true, and this is
 * what makes it legible. The sentences are identical strings in both, which
 * is what the tests on each side assert — if they drift, the operator reads
 * one thing while typing and a different thing on save.
 *
 * `calendar.js` says why they are sentences and not codes, in its own
 * comment: "returns [] or a list of sentences (shown verbatim)".
 */

import { todayWat } from "@/lib/datetime"

export type SemesterDraft = {
  id: number | null
  name: string
  startDate: string | null
  endDate: string | null
}

export type SessionDraft = {
  name: string
  startDate: string | null
  endDate: string | null
  semesters: SemesterDraft[]
}

/** What a stored sibling has to answer for the overlap and name checks. */
export type SessionSibling = {
  id: number
  name: string
  state: string
  startDate: string | null
  endDate: string | null
}

/** `calendar.js:33` — the drawn session-name shape. */
export const SESSION_NAME_PATTERN = /^\d{4}\/\d{4}$/

export const MIN_SEMESTERS = 1

export const MAX_SEMESTERS = 4

/*
 * TODAY IN LAGOS comes from `@/lib/datetime`, and a second copy was written
 * here first.
 *
 * `calendar.js`'s `today()` is `new Date(Date.now() + 3600e3)` — UTC+1 — and
 * the comment beside it says so. Two of the thirteen checks compare against it
 * and both are about billing: a session opens at 00:00 WAT, so "in the past"
 * has to be answered in Lagos and not in the reader's own zone.
 *
 * Transcribing the canvas's arithmetic reproduced its one flaw as well as its
 * intent: a fixed +1 hour is Lagos today and would be wrong for any zone that
 * observes a change, and `console-dates.test.ts` catches the form
 * (`.toISOString().slice(0, 10)`) across the whole console for exactly that
 * reason — bundle 63 ruling 8, "day first on the Lagos clock, never the
 * browser's locale or zone". `todayWat` is the estate's one answer and is
 * tested where it lives.
 */

/** Every reason this draft cannot be saved, in the drawn order. */
export function checkSessionDraft(
  draft: SessionDraft,
  siblings: SessionSibling[],
  live: SessionSibling | null = null,
  now: Date = new Date()
): string[] {
  const errors: string[] = []
  const today = todayWat(now)
  const name = draft.name.trim()
  const start = draft.startDate
  const end = draft.endDate
  const status = live === null ? "DRAFT" : statusOf(live, today)

  if (!SESSION_NAME_PATTERN.test(name)) {
    errors.push("Name the session like 2027/2028.")
  }

  // A REJECTED row does not hold its name: a proposal that was sent back is
  // meant to be fixed and sent again under the same one.
  if (
    siblings.some((other) => other.state !== "REJECTED" && other.name === name)
  ) {
    errors.push(`There's already a ${name} session.`)
  }

  if (start === null || end === null) {
    errors.push("Set both a start and an end date.")
  } else if (start >= end) {
    errors.push("The session must end after it starts.")
  }

  if (
    live !== null &&
    (status === "ACTIVE" || status === "CLOSED") &&
    start !== live.startDate
  ) {
    errors.push("This session has started, so its start date can't change.")
  }

  if (live !== null && status === "CLOSED") {
    errors.push("This session has closed and can't be edited.")
  }

  const notYetRun =
    live === null ||
    ["SCHEDULED", "DRAFT", "PENDING", "REJECTED"].includes(status)

  if (notYetRun && start !== null && start < today) {
    errors.push("A new session can't start in the past.")
  }

  // Only APPROVED rows reserve weeks. A draft nobody agreed is not a claim on
  // the calendar, and refusing against one would let an abandoned draft block
  // the session that replaces it.
  for (const other of siblings) {
    if (other.state !== "APPROVED") continue
    if (other.startDate === null || other.endDate === null) continue
    if (start === null || end === null) continue

    if (start <= other.endDate && end >= other.startDate) {
      errors.push(
        `Overlaps ${other.name} (${other.startDate} to ${other.endDate}).`
      )
    }
  }

  return [...errors, ...checkSemesters(draft.semesters, start, end)]
}

function checkSemesters(
  periods: SemesterDraft[],
  start: string | null,
  end: string | null
): string[] {
  const errors: string[] = []

  if (periods.length < MIN_SEMESTERS || periods.length > MAX_SEMESTERS) {
    errors.push("A session has 1 to 4 semesters.")
  }

  let previousEnd: string | null = null

  periods.forEach((period, i) => {
    const name = period.name.trim()
    // `(m.name || "Semester " + (i + 1))` — the canvas's own fallback, so an
    // unnamed period's other errors still name something.
    const called = name === "" ? `Semester ${i + 1}` : name

    if (name === "") errors.push(`Semester ${i + 1} needs a name.`)

    const from = period.startDate
    const to = period.endDate

    if (from === null || to === null || from >= to) {
      errors.push(`${called} must end after it starts.`)
    } else if (start !== null && end !== null && (from < start || to > end)) {
      errors.push(`${called} must sit inside the session's dates.`)
    }

    if (i > 0 && previousEnd !== null && from !== null && from <= previousEnd) {
      errors.push(`${called} starts before the previous semester ends.`)
    }

    previousEnd = to
  })

  return errors
}

/**
 * `status(x, t)` — the stored state, unless APPROVED, in which case the dates
 * decide. A straight transcription, and it never reads `isActive`: that
 * answers "which session is current" and this answers "where is this session
 * in its life".
 */
export function statusOf(
  session: { state: string; startDate: string | null; endDate: string | null },
  today: string
): string {
  if (session.state !== "APPROVED") return session.state
  if (session.startDate === null || session.endDate === null) return "DRAFT"
  if (today < session.startDate) return "SCHEDULED"
  if (today > session.endDate) return "CLOSED"

  return "ACTIVE"
}

/**
 * The sentences the SERVER refused with, pulled out of its 422.
 *
 * `PlatformTenantAcademicCalendarController::refuse()` answers
 * `{ message, errors: { session: [...] } }` — the same sentences this file
 * computes, as a Laravel validation bag — precisely so the editor can list
 * them behind its `✕`s instead of raising one toast and losing the rest.
 *
 * WHY THE SERVER'S LIST IS SHOWN AT ALL when this module has already checked
 * the draft: the two can legitimately disagree. Another operator can save a
 * session between this screen's read and its write, so an overlap the client
 * could not see is real — and the server is the only side that knows.
 *
 * Returns [] for anything that is not that shape, so a 500 or a dropped
 * connection falls to the write sentence rather than rendering an empty list
 * where the refusals go.
 */
export function refusedSentences(error: unknown): string[] {
  const bag = (
    error as {
      data?: { errors?: Record<string, unknown> }
    } | null
  )?.data?.errors?.session

  if (!Array.isArray(bag)) return []

  return bag.filter((line): line is string => typeof line === "string")
}

import { offeringFor } from "@/modules/portal/data/authoring"
import {
  calDays,
  dayWat,
  daysFromToday,
  endOfDayWat,
  fmtDay,
  type CalDay,
} from "@/modules/portal/data/calendar"
import type { Discussion, DiscussionPost } from "@/modules/portal/seed"
import type { WireAuthorableCourse } from "@/services/assessmentAuthoringApi"
import type {
  WireDiscussion,
  WireDiscussionPost,
} from "@/services/discussionsApi"

/**
 * Threads, as the staff Discussions table draws them.
 *
 * The seed this replaces stated "1,842 posts" and "78% involved" for a thread
 * nobody had opened. Both are counts of rows now — posts written, and posters
 * over the enrolled cohort.
 */

export function toStaffPost(p: WireDiscussionPost): DiscussionPost {
  return {
    studentId: p.studentId ?? null,
    name: p.name,
    // A lecturer has no matric. The column drops rather than inventing one.
    matric: p.matric ?? "",
    meta: postMeta(p),
    text: p.body,
    score: p.score ?? null,
  }
}

/** "3 replies", or nothing — the staff row's own sub-line under a poster. */
export function postMeta(p: WireDiscussionPost): string {
  if (p.replyCount === 0) return ""

  return `${p.replyCount} ${p.replyCount === 1 ? "reply" : "replies"}`
}

export function toStaffDiscussion(d: WireDiscussion): Discussion {
  return {
    id: String(d.id),
    title: d.title,
    course: d.courseCode ?? "",
    graded: d.isGraded,
    // Zero on an ungraded thread because the surface only reads this when
    // `graded` is true — it is not a claim that the thread is worth nought.
    pts: d.points ?? 0,
    posts: count(d.postCount),
    // Zero where nobody is enrolled. The server sends null there, and the
    // bar has no drawn unmeasured form — so the honest reading of "how much
    // of a cohort of none joined in" is the only one the shape allows.
    inv: d.involvedPercent ?? 0,
    due: dueLabel(d.closesAt),
    status: d.closed ? "CLOSED" : "OPEN",
    prompt: d.prompt,
    postList: d.posts.map(toStaffPost),
    released: d.released ?? false,
  }
}

/**
 * "20 Sep", or "No deadline" where none was set.
 *
 * Day first, and read in WAT (README bundle 60): the composer stores 23:59
 * WAT, which is already the next morning in Tokyo, so a browser-zone reading
 * put the deadline a day late east of Lagos.
 */
export function dueLabel(closesAt: string | null): string {
  if (closesAt === null) return "No deadline"

  const day = dayWat(closesAt)

  return day === "" ? "No deadline" : day
}

/**
 * The picked day back into the instant the server stores: 23:59 WAT.
 *
 * The date control (IP36:1591-1606) hands up an ISO day, "2027-01-04", which
 * carries its own year — a January deadline picked in December lands in
 * January of the next year. The time is the one the due note promises
 * (IP36:2429), in WAT, the zone the note names, so it is the same instant
 * whatever zone the lecturer's browser is in.
 *
 * Null when the day cannot be read or does not exist. The caller refuses
 * rather than sending a deadline nobody picked.
 */
export function closesAtFrom(dueIso: string): string | null {
  return endOfDayWat(dueIso)
}

/**
 * What the composer picked, as the discussion to create and where it goes.
 *
 * The offering is the picked course's own. It used to be the first course
 * this lecturer teaches whichever chip was pressed, so a thread meant for one
 * cohort was opened in front of another.
 *
 * Null when the picked course is not one this lecturer teaches, or a picked
 * day cannot be read. The caller refuses rather than opening a thread on a
 * course, or with a deadline, nobody chose.
 */
export function toNewDiscussion(
  input: {
    title: string
    course: string
    prompt: string
    isGraded: boolean
    points: number | null
    /** The picked day, "YYYY-MM-DD", or null where none was picked. */
    due: string | null
  },
  courses: WireAuthorableCourse[]
): {
  offeringId: number
  title: string
  prompt: string
  isGraded: boolean
  points: number | null
  closesAt: string | null
} | null {
  const offeringId = offeringFor(input.course, courses)
  const closesAt = input.due === null ? null : closesAtFrom(input.due)

  if (offeringId === null) return null
  if (input.due !== null && closesAt === null) return null

  return {
    offeringId,
    title: input.title,
    prompt: input.prompt,
    isGraded: input.isGraded,
    points: input.points,
    closesAt,
  }
}

/**
 * The grading chips' press (IP36:2420).
 *
 * Choosing Ungraded clears the closing date (README36 Q30): an ungraded
 * thread may stay open-ended, and a date left over from a moment of Graded
 * would close it without anyone having chosen that. Choosing Graded keeps
 * whatever day is already picked.
 */
export function pickGrading(
  g: string,
  due: string | null
): { graded: string; due: string | null } {
  return g === "Ungraded" ? { graded: g, due: null } : { graded: g, due }
}

/**
 * Whether the composer's "Open discussion" can be pressed.
 *
 * A graded discussion needs a closing date to grade against, and an ungraded
 * one may stay open-ended (D11). The canvas's own gate checks only title,
 * course and that date. The prompt check stays (README36 Q25): the API refuses
 * an empty prompt, and the six-character minimum is the composer's existing
 * gate, not the API's.
 */
export function composerReady(c: {
  title: string
  prompt: string
  course: string | null
  graded: boolean
  due: string | null
}): boolean {
  return (
    c.title.trim().length > 2 &&
    c.prompt.trim().length > 5 &&
    c.course !== null &&
    (!c.graded || c.due !== null)
  )
}

/**
 * The date control's cells (IP39:2484-2486).
 *
 * Graded, it is the calendar as drawn: pick a day on or after today. Ungraded,
 * it is inert (README bundle 63, ruling 6): every cell takes the past-day
 * treatment — muted, default cursor, a press that does nothing — so no day
 * can be picked for a thread that never closes. Nothing is highlighted, not
 * even today, and a day still held is not shown as picked. Month navigation
 * is left alone; the canvas keeps ‹ and › live either way.
 */
export function closingDays(
  graded: boolean,
  monOff: number,
  due: string | null,
  pick: (iso: string) => void,
  now: Date = new Date()
): CalDay[] {
  if (graded) return calDays(monOff, due, pick, now)

  return calDays(monOff, null, () => {}, now).map((d) => ({
    n: d.n,
    weight: 400,
    cursor: "default",
    color: "var(--txt4)",
    bg: "transparent",
    onClick: () => {},
  }))
}

/**
 * The note under the date control on either kind of discussion (IP39:2490).
 *
 * Graded, it is closingDateNote. Ungraded, it says there is no closing date
 * (README bundle 63, ruling 6), in the note's own slot under the grid, where
 * the B63-6 drawing puts it; the "Closes on" label above stays as drawn
 * (IP39:1639). It never asks for a date the inert calendar will not take.
 */
export function dueNote(
  graded: boolean,
  due: string | null,
  now: Date = new Date()
): string {
  return graded
    ? closingDateNote(due, now)
    : "No closing date — open until you close it by grading choice"
}

/**
 * The note under the date control, before and after a day is picked
 * (IP36:2427-2429).
 *
 * The window is counted from today in whole calendar days, so a deadline
 * today says "today" rather than "0 days from today".
 */
export function closingDateNote(
  due: string | null,
  now: Date = new Date()
): string {
  if (due === null) {
    return "Pick a closing date — graded discussions need one to close against."
  }

  const days = daysFromToday(due, now)

  return (
    "Closes " +
    fmtDay(due) +
    " at 23:59 WAT · " +
    (days === 0
      ? "today"
      : days + " day" + (days === 1 ? "" : "s") + " from today") +
    " — the thread closes to new posts then; scoring and release are yours, from the thread."
  )
}

/**
 * The note under the grading chips — why a graded thread is still held
 * (IP36:2540).
 */
export function gradingNote(
  graded: boolean,
  pts: number,
  due: string | null
): string {
  if (!graded) {
    return "Ungraded — an open-ended discussion is legitimate; it simply never closes"
  }

  if (due === null) {
    return "Graded discussions must have a closing date — pick one above"
  }

  return "Graded · " + pts + " pts · closes " + fmtDay(due) + " at 23:59 WAT"
}

/**
 * The bell's receipt once a discussion is opened (IP36:2545).
 *
 * Only reached once composerReady holds, so a graded thread always has its
 * date here.
 */
export function openedReceipt(
  title: string,
  course: string,
  graded: boolean,
  pts: number,
  due: string | null
): string {
  return (
    "Discussion opened — “" +
    title +
    "” · " +
    course +
    (graded
      ? " · graded, " + pts + " pts · closes " + fmtDay(due ?? "")
      : " · ungraded")
  )
}

/** 1842 → "1,842". The table groups them and a real cohort reaches it. */
function count(n: number): string {
  return n.toLocaleString("en-GB")
}

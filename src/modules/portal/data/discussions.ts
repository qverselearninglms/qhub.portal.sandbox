import type { Discussion, DiscussionPost } from "@/modules/portal/seed"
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

/** "Sep 12", or "No deadline" where none was set. */
export function dueLabel(closesAt: string | null): string {
  if (closesAt === null) return "No deadline"

  const at = new Date(closesAt)

  if (Number.isNaN(at.getTime())) return "No deadline"

  return `${MONTHS[at.getMonth()]} ${at.getDate()}`
}

/**
 * The picker's label back into a date the server can store.
 *
 * The builder offers a hardcoded 28-day September and hands up "Sep 12",
 * which carries no year and no time. This reads it as the CURRENT year at
 * 23:59 local — the only reading available, and what a lecturer picking a
 * September day in September means.
 *
 * It is a guess about the year, and it is here rather than spread through the
 * page so there is one place to correct when Design draws the real date
 * control their own Q127 already asks for.
 */
export function closesAtFrom(
  dueLabel: string,
  now: Date = new Date()
): string | null {
  const match = /^([A-Z][a-z]{2})\s+(\d{1,2})$/.exec(dueLabel.trim())

  if (match === null) return null

  const month = MONTHS.indexOf(match[1]!)
  const day = Number(match[2])

  if (month === -1 || day < 1 || day > 31) return null

  const at = new Date(now.getFullYear(), month, day, 23, 59, 0)

  // A day that does not exist in that month — "Feb 31" — rolls over, and a
  // deadline in the wrong month is worse than no deadline.
  if (at.getMonth() !== month) return null

  return at.toISOString()
}

/**
 * Whether the composer's "Open discussion" can be pressed.
 *
 * A graded discussion needs a closing date to grade against, and an ungraded
 * one may stay open-ended (D11). The canvas's own gate checks only title,
 * course and that date. The prompt check stays: the API refuses an empty
 * prompt, and the six-character minimum is the composer's existing gate, not
 * the API's.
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

/** The note under the date picker, before and after a day is chosen. */
export function closingDateNote(due: string | null, days: number): string {
  if (due === null) {
    return "Pick a closing date — graded discussions need one to close against."
  }

  return `Closes ${due} · ${days} day${days === 1 ? "" : "s"} from today — the thread closes to new posts then; scoring and release are yours, from the thread.`
}

/** The note under the grading chips — why a graded thread is still held. */
export function gradingNote(
  graded: boolean,
  pts: number,
  due: string | null
): string {
  if (!graded) {
    return "Ungraded — an open-ended discussion is legitimate; it simply never closes"
  }

  if (due === null) {
    return "Graded discussions must have a closing date — pick one above (D11)"
  }

  return `Graded · ${pts} pts · a graded discussion needs its closing date — set: ${due}`
}

/**
 * The bell's receipt once a discussion is opened.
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
  return `Discussion opened — “${title}” · ${course}${
    graded ? ` · graded, ${pts} pts · closes ${due}` : " · ungraded"
  }`
}

/** 1842 → "1,842". The table groups them and a real cohort reaches it. */
function count(n: number): string {
  return n.toLocaleString("en-GB")
}

import { duration } from "@/modules/learn/data/shelf"
import {
  meta as paperMeta,
  resumable,
  startable,
  type WireSittable,
} from "@/modules/learn/data/sittable"
import {
  addDays,
  clockWat,
  fmtDay,
  todayWat,
  watDay,
  weekdayOf,
} from "@/modules/portal/data/calendar"
import type { WireDiscussion } from "@/services/discussionsApi"
import type { WireLiveSession } from "@/services/liveApi"

/**
 * The home page's one long "today" card, segment by segment (SA:270-298,
 * README:437-441).
 *
 * Three lanes across one card, split by dashed dividers: the paper closing
 * today, the next live class, and the next graded discussion closing. The
 * card is where a student looks to find out what today asks of them, so each
 * lane reads its own live source rather than a shared "what's next" list —
 * and each one DROPS when its source has nothing, because a lane drawn empty
 * would claim a deadline, a class or a thread that does not exist.
 *
 * Every reading here is pure so the drop rules can be tested without a DOM:
 * the card below renders what these return and decides nothing itself.
 */

/** What every lane draws: a pill, a mono value on the right, and two lines. */
export type TodaySegment = {
  /** "DUE TODAY", "LIVE TOMORROW", "CLOSES FRIDAY". */
  pill: string
  tone: "neg" | "accent" | "warn"
  /** "23:59", "10:00 WAT", "10 PTS" — empty where the source has none. */
  mono: string
  title: string
  meta: string
}

export type TodayDue = TodaySegment & {
  /** "Start quiz", "Resume attempt", "Submitted ✓" — absent where neither. */
  cta?: string
  /** Which paper to start, and which attempt to go back into. */
  paperId?: number
  resumeAttemptId?: number
}

export type TodayLive = TodaySegment & {
  /** The join rule, drawn under the class (SA:288). */
  note: string
}

export type TodayCloses = TodaySegment & {
  /** The thread "Open thread" goes to. */
  threadId: string
}

/**
 * The join rule, verbatim from the canvas (SA:288).
 *
 * Two facts a student cannot discover by waiting: the room is not open yet,
 * and leaving early does not count. Both belong beside the class rather than
 * inside the room, where reading them is already too late.
 */
export const JOIN_RULE =
  "The room opens here 15 min before · present after 10 min in the room"

/**
 * The weekday names a pill spells out.
 *
 * The ruled weekday form is three letters AHEAD OF A DATE — "Fri 11 Sep"
 * (bundle 63) — and this is not that: the canvas draws a standalone
 * "CLOSES FRIDAY", a word rather than a date. Sunday first, as weekdayOf
 * counts them.
 */
const WEEKDAYS_LONG = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const

/** Seven days: as far out as a weekday name still names one day. */
const WEEK_DAYS = 7

/**
 * The word a pill ends with: "TODAY", "TOMORROW", "FRIDAY", "26 SEP".
 *
 * The canvas draws all three of the near forms — "DUE TODAY", "LIVE
 * TOMORROW", "CLOSES FRIDAY" — and nothing further out, because its seed
 * never goes further out. Past the week a weekday name stops naming one day,
 * so the pill falls back to the one date format the product shows (README
 * bundle 60), uppercased as every pill on this card is.
 */
export function whenWord(instant: string, now: Date = new Date()): string {
  const day = watDay(instant)

  if (day === "") return ""

  const today = todayWat(now)

  if (day === today) return "TODAY"
  if (day === addDays(today, 1)) return "TOMORROW"

  if (day > today && day < addDays(today, WEEK_DAYS)) {
    return WEEKDAYS_LONG[weekdayOf(day)]!.toUpperCase()
  }

  return fmtDay(day).toUpperCase()
}

/**
 * DUE TODAY — the first paper closing on Lagos's own day.
 *
 * "First" is the earliest close STILL AHEAD, not the first row the server
 * happened to send and not the earliest of the day outright. Two papers
 * closing today are not interchangeable: the one that shuts at nine is the one
 * worth putting in front of a student at eight, and by one o'clock it is the
 * one they can no longer do anything about. A deadline already gone must never
 * take the lane from one the student can still sit — the lane's whole job is
 * to name what today still asks of them, and a shut paper standing in front of
 * an open one answers the opposite question. So the ordering runs in two
 * groups, still-ahead before already-gone, earliest first inside each.
 *
 * A paper already sat still holds the lane, with "Submitted ✓" where the
 * button was (SA:1544). Dropping it the moment it is submitted would empty
 * the lane in the middle of the day it belongs to, and a student who wants to
 * check they did send it would find nothing where it had been. A missed paper
 * keeps the lane the same way, once nothing open is left to take it: "you had
 * one and it shut at nine" is worth a student's day, just never at the cost of
 * one still open.
 */
export function dueSegment(
  rows: WireSittable[],
  now: Date = new Date()
): TodayDue | null {
  const today = todayWat(now)
  const from = now.getTime()
  const closing = rows
    .filter((row) => row.closesAt !== null && watDay(row.closesAt) === today)
    .sort((a, b) => {
      const aGone = new Date(a.closesAt!).getTime() < from
      const bGone = new Date(b.closesAt!).getTime() < from

      if (aGone !== bGone) return aGone ? 1 : -1

      return a.closesAt! < b.closesAt! ? -1 : 1
    })

  const row = closing[0]

  if (row === undefined) return null

  return {
    pill: "DUE TODAY",
    tone: "neg",
    mono: clockWat(row.closesAt!),
    title: row.title,
    // The paper's own line, the same one its row on Quizzes & exams carries:
    // a student reading "12 questions · 30 min" in two places must not be
    // reading two different counts of the same paper.
    meta: paperMeta(row),
    ...cta(row),
  }
}

/**
 * LIVE — the next class, and the one already running.
 *
 * A class in progress is the next class: it has not been held yet from the
 * reader's side, and it is the only one they can walk into right now. So the
 * lane keeps a session until it ENDS rather than until it starts, and the
 * pill says LIVE NOW once the lecturer has arrived — the same distinction the
 * Live classes list draws, from the same field.
 */
export function liveSegment(
  sessions: WireLiveSession[],
  now: Date = new Date()
): TodayLive | null {
  const from = now.getTime()
  const next = sessions
    .filter((s) => s.status !== "ENDED" && s.status !== "CANCELLED")
    .filter((s) => {
      const ends = new Date(s.endsAt).getTime()

      // An unreadable end is not a reason to hide a class — it falls back to
      // the start, which is the field the lane is ordered by anyway.
      return Number.isNaN(ends)
        ? new Date(s.startsAt).getTime() >= from
        : ends >= from
    })
    .sort((a, b) => (a.startsAt < b.startsAt ? -1 : 1))[0]

  if (next === undefined) return null

  const live = next.status === "LIVE" && next.hostJoinedAt !== null

  return {
    pill: live ? "LIVE NOW" : `LIVE ${whenWord(next.startsAt, now)}`.trim(),
    tone: "accent",
    mono:
      clockWat(next.startsAt) === "" ? "" : `${clockWat(next.startsAt)} WAT`,
    title: next.title,
    meta: liveMeta(next),
    note: JOIN_RULE,
  }
}

/**
 * CLOSES — the next graded discussion to shut.
 *
 * Graded only, as the ruling has it: an ungraded thread closing is not a
 * deadline, and putting one in the lane would spend a student's attention on
 * work that costs them nothing to miss.
 */
export function closesSegment(
  threads: WireDiscussion[],
  now: Date = new Date()
): TodayCloses | null {
  const from = now.getTime()
  const next = threads
    .filter((d) => d.isGraded && !d.closed && d.closesAt !== null)
    .filter((d) => {
      const at = new Date(d.closesAt!).getTime()

      return !Number.isNaN(at) && at >= from
    })
    .sort((a, b) => (a.closesAt! < b.closesAt! ? -1 : 1))[0]

  if (next === undefined) return null

  return {
    pill: `CLOSES ${whenWord(next.closesAt!, now)}`.trim(),
    tone: "warn",
    // A graded thread worth nothing recorded has no points to state; the
    // value drops rather than saying "0 PTS", which reads as a mark nobody
    // can earn instead of a figure nobody has set.
    mono: next.points === null ? "" : `${trim(next.points)} PTS`,
    title: next.title,
    meta: closesMeta(next),
    threadId: String(next.id),
  }
}

/** "CSC 201 · in Qverse · 1h 00m" — each part drops with its separator. */
function liveMeta(s: WireLiveSession): string {
  return [s.courseCode, "in Qverse", length(s)]
    .filter((part) => part !== "")
    .join(" · ")
}

/**
 * "CSC 201 · graded · you posted, 3 replies on your post".
 *
 * The replies clause drops at zero for the reason the thread's own posts drop
 * it: nobody has answered, and a count saying so on every line is noise.
 */
function closesMeta(d: WireDiscussion): string {
  return [d.courseCode ?? "", d.isGraded ? "graded" : "", posted(d)]
    .filter((part) => part !== "")
    .join(" · ")
}

function posted(d: WireDiscussion): string {
  if (!d.youPosted) return ""

  const replies = d.posts
    .filter((p) => p.isYou)
    .reduce((sum, p) => sum + p.replyCount, 0)

  if (replies === 0) return "you posted"

  return `you posted, ${replies} ${replies === 1 ? "reply" : "replies"} on your post`
}

/** How long the class runs, from its own two instants. */
function length(s: WireLiveSession): string {
  const from = new Date(s.startsAt).getTime()
  const to = new Date(s.endsAt).getTime()

  if (Number.isNaN(from) || Number.isNaN(to) || to <= from) return ""

  return duration(Math.round((to - from) / 1000))
}

/**
 * The button, in the states the canvas gives it.
 *
 * "Start quiz" is the canvas's own label (SA:279, SA:1544) and "Submitted ✓"
 * its done state. Resuming is not drawn on this card and is drawn everywhere
 * else the student meets a paper, so the lane borrows that surface's own
 * words rather than inventing a fourth form — an attempt with a clock running
 * must offer the way back into it wherever the paper appears.
 *
 * Ids ride with the label: without them the button would have to find the
 * paper by its title, which starts the wrong one of two papers sharing a
 * name. No ids means no handler, which is how this card says a row is visible
 * and not actionable.
 */
function cta(row: WireSittable): Partial<TodayDue> {
  if (resumable(row)) {
    return {
      cta: "Resume attempt",
      ...(row.inProgressAttemptId !== null
        ? { resumeAttemptId: row.inProgressAttemptId }
        : {}),
    }
  }

  if (startable(row)) return { cta: "Start quiz", paperId: row.id }

  return row.outcomeState === "NONE" ? {} : { cta: "Submitted ✓" }
}

function trim(n: number): string {
  return String(Number(n.toFixed(2)))
}

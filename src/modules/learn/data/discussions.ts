import type {
  Discussion,
  DiscussionPost,
  DiscussionReply,
} from "@/modules/learn/components/Discussions"
import { dayWat, weekdayDayWat } from "@/modules/portal/data/calendar"
import type {
  WireDiscussion,
  WireDiscussionPost,
  WireDiscussionReply,
} from "@/services/discussionsApi"

/**
 * Threads, as the Discussions screen draws them.
 *
 * Every line here is a fact the server sent. The fixture this replaces stated
 * "1,842 posts" and "3 replies" on a thread nobody had opened, on a course
 * nobody was enrolled on.
 */

/**
 * "Graded · 10 pts · closes Fri 12 Sep · 1,842 posts"
 *
 * Every part drops with its separator. An ungraded thread does not say
 * "0 pts", a thread with no deadline has no closes clause, and a thread
 * nobody has posted in says so rather than saying "0 posts" — which reads as
 * a count that failed rather than a thread waiting for its first answer.
 */
export function meta(d: WireDiscussion): string {
  return [
    d.isGraded ? "Graded" : "Ungraded",
    d.isGraded && d.points !== null ? `${trim(d.points)} pts` : "",
    d.closed ? "closed" : closesClause(d.closesAt),
    d.postCount === 0 ? "no posts yet" : `${count(d.postCount)} posts`,
  ]
    .filter((part) => part !== "")
    .join(" · ")
}

/**
 * The pill on the right of a thread.
 *
 * CLOSED wins over YOU POSTED: what a student most needs to know about a
 * thread they can no longer write in is that they cannot write in it. A
 * thread that is open and unanswered by them carries no pill — the reply box
 * below it already says what there is to do.
 */
export function badge(d: WireDiscussion): string {
  if (d.closed) return "CLOSED"

  return d.youPosted ? "YOU POSTED" : ""
}

export function tone(d: WireDiscussion): Discussion["tone"] {
  return d.closed ? "muted" : "accent"
}

/**
 * "8/10" — the released mark, on the thread it was earned on.
 *
 * Null until the lecturer releases it: `yourScore` is never a nought for
 * "not marked yet", and a row with no chip is a row with no mark to show.
 * Null too where the thread is out of nothing — a bare number is not a mark.
 */
export function score(d: WireDiscussion): string | null {
  if (d.yourScore === null || d.points === null) return null

  return `${trim(d.yourScore)}/${trim(d.points)}`
}

/**
 * "2h ago", "5h ago · 3 replies", "12 Aug".
 *
 * Relative while it is recent enough for "how long ago" to be the useful
 * question, and a date once it is not. The replies clause drops at zero
 * rather than saying "0 replies" — nobody has answered, and a count saying so
 * is noise on every post in the thread.
 */
export function when(post: WireDiscussionPost, now: Date = new Date()): string {
  return [ago(post.postedAt, now), replies(post.replyCount)]
    .filter((part) => part !== "")
    .join(" · ")
}

/**
 * A reply, as the thread draws it under its post.
 *
 * No replies clause in the timestamp and no count on the row: a reply is one
 * level deep (D21), so there is nothing under it to count.
 */
export function toReply(
  reply: WireDiscussionReply,
  now: Date = new Date()
): DiscussionReply {
  return {
    name: reply.isYou ? "You" : reply.name,
    when: ago(reply.postedAt, now),
    text: reply.body,
  }
}

export function toPost(
  post: WireDiscussionPost,
  now: Date = new Date()
): DiscussionPost {
  return {
    id: String(post.id),
    name: post.isYou ? "You" : post.name,
    initials: initials(post.name),
    when: when(post, now),
    text: post.body,
    ...(post.isYou ? { isYou: true } : {}),
    replies: post.replies.map((r) => toReply(r, now)),
  }
}

export function toDiscussion(
  d: WireDiscussion,
  now: Date = new Date()
): Discussion {
  return {
    id: String(d.id),
    title: d.title,
    // The student's list spans every course they are enrolled on, so the row
    // says which one this thread is on (README 781-782).
    course: d.courseCode ?? "",
    meta: meta(d),
    badge: badge(d),
    tone: tone(d),
    prompt: d.prompt,
    posts: d.posts.map((p) => toPost(p, now)),
    ...(d.closed ? { closed: true } : {}),
    score: score(d),
    graded: d.isGraded,
  }
}

/**
 * The bell's receipt once a post is sent.
 *
 * A graded thread's receipt points at the thread: a discussion's score is
 * recorded against the discussion itself, never a gradebook component. The
 * mark it promises is the one the row now carries — the YOUR MARK chip,
 * drawn in bundle 59 (handoff README:1129-1130).
 */
export function postReceipt(isGraded: boolean): string {
  return isGraded
    ? "Posted — this discussion is graded; your mark appears on the thread when your lecturer releases it"
    : "Posted to the discussion"
}

/**
 * The bell's receipt once a reply is sent.
 *
 * A reply is taking part (D21) and a graded thread says so; an ungraded one
 * has nothing to claim, so it does not claim it (README 1218-1219).
 */
export function replyReceipt(isGraded: boolean): string {
  return isGraded
    ? "Reply posted — replies count as taking part in a graded discussion"
    : "Reply posted"
}

/** "AO" — from the author's own name, never from a seeded avatar. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)

  if (parts.length === 0) return ""

  return (
    parts[0]![0]! + (parts.length > 1 ? parts[parts.length - 1]![0]! : "")
  ).toUpperCase()
}

/**
 * "closes Fri 12 Sep", or nothing where no deadline was set — the weekday form
 * (README bundle 63).
 *
 * Read in WAT (README bundle 60). The lecturer's composer closes a thread at
 * 23:59 WAT on the day they picked, which is already the next morning east
 * of Lagos — a reader's-zone reading named the wrong day in Tokyo.
 */
function closesClause(closesAt: string | null): string {
  if (closesAt === null) return ""

  const day = weekdayDayWat(closesAt)

  return day === "" ? "" : `closes ${day}`
}

function replies(n: number): string {
  return n === 0 ? "" : `${n} ${n === 1 ? "reply" : "replies"}`
}

/** "just now", "2h ago", "3d ago", then the date. */
function ago(at: string, now: Date): string {
  const then = new Date(at)

  if (Number.isNaN(then.getTime())) return ""

  const minutes = Math.floor((now.getTime() - then.getTime()) / 60000)

  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`

  const hours = Math.floor(minutes / 60)

  if (hours < 24) return `${hours}h ago`

  const days = Math.floor(hours / 24)

  // Past a week, "9d ago" is harder to place than the date itself.
  return days <= 7 ? `${days}d ago` : dayWat(then)
}

/** 1842 → "1,842". The canvas groups them and a real cohort reaches it. */
function count(n: number): string {
  return n.toLocaleString("en-GB")
}

function trim(n: number): string {
  return String(Number(n.toFixed(2)))
}

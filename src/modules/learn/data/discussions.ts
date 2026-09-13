import type {
  Discussion,
  DiscussionPost,
} from "@/modules/learn/components/Discussions"
import type {
  WireDiscussion,
  WireDiscussionPost,
} from "@/services/discussionsApi"

/**
 * Threads, as the Discussions screen draws them.
 *
 * Every line here is a fact the server sent. The fixture this replaces stated
 * "1,842 posts" and "3 replies" on a thread nobody had opened, on a course
 * nobody was enrolled on.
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

export function toPost(
  post: WireDiscussionPost,
  now: Date = new Date()
): DiscussionPost {
  return {
    name: post.isYou ? "You" : post.name,
    initials: initials(post.name),
    when: when(post, now),
    text: post.body,
    ...(post.isYou ? { isYou: true } : {}),
  }
}

export function toDiscussion(
  d: WireDiscussion,
  now: Date = new Date()
): Discussion {
  return {
    id: String(d.id),
    title: d.title,
    meta: meta(d),
    badge: badge(d),
    tone: tone(d),
    prompt: d.prompt,
    posts: d.posts.map((p) => toPost(p, now)),
    ...(d.closed ? { closed: true } : {}),
  }
}

/**
 * The bell's receipt once a post is sent.
 *
 * A graded thread's receipt points at the thread: a discussion's score is
 * recorded against the discussion itself, never a gradebook component.
 * Showing the released mark (`yourScore`) on the thread row is still owed a
 * drawing (handoff README:932-933), so today nothing renders it.
 */
export function postReceipt(isGraded: boolean): string {
  return isGraded
    ? "Posted — this discussion is graded; your mark appears on the thread when your lecturer releases it"
    : "Posted to the discussion"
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
 * "closes Fri 12 Sep", or nothing where no deadline was set.
 *
 * Rendered in the reader's own zone, as every other date on this surface is.
 * The deadline is stored UTC and arrives with one, so the conversion is the
 * browser's and not a guess.
 */
function closesClause(closesAt: string | null): string {
  if (closesAt === null) return ""

  const at = new Date(closesAt)

  if (Number.isNaN(at.getTime())) return ""

  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][at.getDay()]

  return `closes ${day} ${at.getDate()} ${MONTHS[at.getMonth()]}`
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
  return days <= 7
    ? `${days}d ago`
    : `${then.getDate()} ${MONTHS[then.getMonth()]}`
}

/** 1842 → "1,842". The canvas groups them and a real cohort reaches it. */
function count(n: number): string {
  return n.toLocaleString("en-GB")
}

function trim(n: number): string {
  return String(Number(n.toFixed(2)))
}

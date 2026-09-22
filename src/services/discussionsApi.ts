import apiClient from "@/lib/clients/apiClient"

/**
 * Course discussions.
 *
 * The student surface read a THREADS fixture until now, so two students on the
 * same course saw two different arguments, both invented and neither anybody's.
 *
 * A graded thread's score is recorded against the THREAD and released on it —
 * never into the gradebook, which holds one combined CA figure per course and
 * no component breakdown. That is Design's own ruling on discussions, and the
 * same shape Q128 settled for a paper.
 */

const AUTH = { access_token: true } as const

const BASE = "/discussions"

/**
 * A reply, as both surfaces read it.
 *
 * The same person row as a post, because a reply is a contribution like any
 * other — it names who wrote it and which student that is to score. What it
 * does not carry is anything hanging off it: replies go ONE level deep (D21),
 * so a reply has no reply count and no replies of its own.
 */
export type WireDiscussionReply = {
  id: number
  /**
   * Who to score, or null on a lecturer's own reply — they are not scored,
   * and the staff row must not offer to.
   */
  studentId?: number | null
  matric?: string | null
  /** The author's full name — a student's or a lecturer's, identically. */
  name: string
  body: string
  postedAt: string
  isYou: boolean
  /** The mark this replier has, on the lecturer's read. */
  score?: number | null
}

export type WireDiscussionPost = {
  id: number
  /**
   * Who to score, or null on a lecturer's own post — they are not scored,
   * and the staff row must not offer to.
   */
  studentId?: number | null
  matric?: string | null
  /** The author's full name — a student's or a lecturer's, identically. */
  name: string
  body: string
  postedAt: string
  /**
   * Direct replies to this post. The "· 3 replies" clause on the post and the
   * thread's expander read this one field (README 1217-1218) — one level
   * deep, so it is exactly `replies.length` and never a deeper total.
   */
  replyCount: number
  isYou: boolean
  /** The mark this poster has, on the lecturer's read. */
  score?: number | null
  /** Those replies, oldest first — the order they were written in. */
  replies: WireDiscussionReply[]
}

export type WireDiscussion = {
  id: number
  offeringId: number
  courseCode: string | null
  title: string
  prompt: string
  isGraded: boolean
  /** Null on an ungraded thread: it is not worth nought, it is worth nothing. */
  points: number | null
  closesAt: string | null
  /** Derived from the clock, not a stored flag. */
  closed: boolean
  status: string
  /** Every post written, replies included — not what fits on the screen. */
  postCount: number
  youPosted: boolean
  /** Null until the lecturer releases the marks. Never a zero. */
  yourScore: number | null
  /** Top-level posts. A reply is counted on its parent and drawn under it. */
  posts: WireDiscussionPost[]

  // --- The lecturer's row only ------------------------------------------

  /** Enrolled students on the offering. */
  cohort?: number
  /** How many of them have posted. */
  posters?: number
  scored?: number
  unscored?: number
  released?: boolean
  /**
   * Posters over cohort. Null where nobody is enrolled — an offering with no
   * students has not measured involvement, it has nobody to involve.
   */
  involvedPercent?: number | null
}

export const discussionsApi = {
  mine: (offeringId?: number) =>
    apiClient
      .get<{
        data: WireDiscussion[]
      }>(
        offeringId === undefined
          ? BASE
          : `${BASE}?offeringId=${encodeURIComponent(String(offeringId))}`,
        AUTH
      )
      .then((r) => r.data ?? []),

  /**
   * Write in a thread. The server refuses a closed one — a closed thread can
   * be read and not posted to, which is the difference the surface draws.
   */
  post: (discussionId: number, body: string, parentPostId?: number) =>
    apiClient
      .post<{
        data: { id: number; discussionId: number; parentPostId: number | null }
      }>(
        `${BASE}/${discussionId}/posts`,
        parentPostId === undefined ? { body } : { body, parentPostId },
        AUTH
      )
      .then((r) => r.data),
}

/** What a lecturer opens, scores and releases on a course they teach. */
export const discussionAuthoringApi = {
  forOffering: (offeringId: number) =>
    apiClient
      .get<{
        data: WireDiscussion[]
      }>(`${BASE}/offerings/${offeringId}`, AUTH)
      .then((r) => r.data ?? []),

  create: (
    offeringId: number,
    input: {
      title: string
      prompt: string
      isGraded: boolean
      points?: number | null
      closesAt?: string | null
    }
  ) =>
    apiClient
      .post<{
        data: { id: number; title: string; status: string }
      }>(`${BASE}/offerings/${offeringId}`, input, AUTH)
      .then((r) => r.data),

  publish: (discussionId: number) =>
    apiClient
      .post<{
        data: { id: number; status: string }
      }>(`${BASE}/${discussionId}/publish`, undefined, AUTH)
      .then((r) => r.data),

  /** Bounded server-side by what the thread is out of. */
  score: (discussionId: number, studentId: number, score: number) =>
    apiClient
      .put<{
        data: { scored: number; unscored: number; posters: number }
      }>(`${BASE}/${discussionId}/scores/${studentId}`, { score }, AUTH)
      .then((r) => r.data),

  /**
   * Show the marks to the cohort.
   *
   * Refused while anybody who posted is unscored — the same gate the marking
   * queue puts on returning a paper.
   */
  release: (discussionId: number) =>
    apiClient
      .post<{
        data: { scored: number; unscored: number; posters: number }
      }>(`${BASE}/${discussionId}/release`, undefined, AUTH)
      .then((r) => r.data),
}

export const discussionsQueryOptions = {
  mine: (offeringId?: number) => ({
    queryKey: ["discussions", offeringId ?? "all"] as const,
    queryFn: () => discussionsApi.mine(offeringId),
  }),
  forOffering: (offeringId: number) => ({
    queryKey: ["discussions", "authored", offeringId] as const,
    queryFn: () => discussionAuthoringApi.forOffering(offeringId),
  }),
}

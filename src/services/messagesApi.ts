import apiClient from "@/lib/clients/apiClient"

/**
 * Messages between a student and the lecturer who teaches them.
 *
 * There was no messaging in this estate at all. Both surfaces read a fixture,
 * so the same invented conversation with "Dr. F. Adeyemi" was shown to every
 * student on every institution, and a lecturer's inbox held two students
 * nobody had ever taught.
 *
 * One set of endpoints serves both sides — which side you are is read from the
 * signed-in user, never passed in.
 */

const AUTH = { access_token: true } as const

const BASE = "/messages"

export type WireMessage = {
  id: number
  /** Whether YOU wrote it. The same row is `mine` to one side and not the other. */
  mine: boolean
  body: string
  sentAt: string
  /** When the other party read it, or null. */
  readAt: string | null
}

export type WireMessageThread = {
  id: number
  /**
   * NULL ON AN OFFICE THREAD, and this used to be typed `number`.
   *
   * A conversation with the Bursary is not about a course, so the server
   * serves null here — and the portal declared it non-nullable, which is how
   * `offeringId` reached `send()` as `null` and the reply failed with a
   * sentence about courses. Replying no longer reads it at all; see `reply`.
   */
  offeringId: number | null
  courseCode: string | null
  /** The OTHER person — an inbox row names who you are talking to. */
  name: string
  /** The staff row carries it; the student's does not need it. */
  matric: string | null
  /**
   * The other person, in the sense `send` wants them — a lecturer id when a
   * student is reading, a student id when a lecturer is. Replying into a
   * thread needs nothing the row does not already carry.
   */
  counterpartId: number
  lastAt: string | null
  /** They wrote something you have not opened. Your own is never unread. */
  unread: boolean
  messages: WireMessage[]
}

/** Who you may write to, and about what. */
export type WireRecipient = {
  /** Present when a STUDENT is asking — the lecturer to write to. */
  lecturerId?: number
  /** Present when a LECTURER is asking — the student to write to. */
  studentId?: number
  matric?: string | null
  offeringId: number
  name: string
  courseCode: string | null
  courseTitle: string | null
}

export const messagesApi = {
  inbox: () =>
    apiClient
      .get<{
        data: WireMessageThread[]
        meta: { unread: number }
      }>(BASE, AUTH)
      .then((r) => ({ threads: r.data ?? [], unread: r.meta?.unread ?? 0 })),

  /**
   * The roster, read from the other side. Nobody maintains this list — a
   * student who drops a course stops being reachable without anybody pruning
   * anything.
   */
  recipients: () =>
    apiClient
      .get<{ data: WireRecipient[] }>(`${BASE}/recipients`, AUTH)
      .then((r) => r.data ?? []),

  /**
   * Send one, opening the conversation if it is the first.
   *
   * `to` is the other person — a lecturer id when a student writes, a student
   * id when a lecturer does. Which it means is the server's to decide from
   * who is asking.
   */
  send: (offeringId: number, to: number, body: string) =>
    apiClient
      .post<{
        data: { id: number; threadId: number }
      }>(BASE, { offeringId, to, body }, AUTH)
      .then((r) => r.data),

  /**
   * ANSWER INTO A THREAD THAT ALREADY EXISTS — `POST /messages/{thread}`.
   *
   * This verb has shipped since B201 §4 and the portal has never called it.
   * The difference from `send` is the whole point: `send` opens a
   * conversation and needs to be told WHO and ABOUT WHAT, so it takes an
   * offering and a counterpart. A reply needs neither — the thread already
   * records both sides, and the server works out which one is asking.
   *
   * That is what makes it the only verb an OFFICE thread can be answered
   * with: an office conversation has no offering, so `send` cannot express
   * it. It is also the shape B202's "Reply as {Office}" composer needs.
   */
  reply: (threadId: number, body: string) =>
    apiClient
      .post<{
        data: { id: number; threadId: number }
      }>(`${BASE}/${threadId}`, { body }, AUTH)
      .then((r) => r.data),

  markRead: (threadId: number) =>
    apiClient
      .post<{
        data: { threadId: number; read: number }
      }>(`${BASE}/${threadId}/read`, undefined, AUTH)
      .then((r) => r.data),
}

/**
 * How often an OPEN inbox re-reads itself, in milliseconds.
 *
 * 15 seconds is this estate's number for attention counts — `use-nav-counts`
 * and the platform bell both poll at it — and a conversation somebody is
 * looking at is the same class of thing.
 *
 * THE INTERVAL IS NOT SET HERE, only the number. Whether to poll depends on
 * which view is open, which this factory cannot see: both pages pass
 * `refetchInterval: <inbox on screen> ? MESSAGES_POLL_MS : false`. That
 * narrowing is deliberate rather than tidy — GET /messages returns every
 * thread with every message body, unpaginated and unlimited, so a poll that
 * ran from every screen would put the whole of a student's correspondence on
 * a 15-second loop for the sake of a badge. The badge does not need it: a
 * message that arrives while the reader is elsewhere now raises a
 * notification, and the bell is what polls for those.
 */
export const MESSAGES_POLL_MS = 15_000

export const messagesQueryOptions = {
  inbox: () => ({
    queryKey: ["messages", "inbox"] as const,
    queryFn: () => messagesApi.inbox(),
  }),
  recipients: () => ({
    queryKey: ["messages", "recipients"] as const,
    queryFn: () => messagesApi.recipients(),
  }),
}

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
  offeringId: number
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

  markRead: (threadId: number) =>
    apiClient
      .post<{
        data: { threadId: number; read: number }
      }>(`${BASE}/${threadId}/read`, undefined, AUTH)
      .then((r) => r.data),
}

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

import apiClient from "@/lib/clients/apiClient"

/**
 * Live classes, held inside Qverse.
 *
 * The session belongs to the institution rather than to Zoom, which is what
 * makes attendance evidence we observed instead of a report reconciled
 * afterwards. The server decides who may enter and with what role; the client
 * asks to join and is told, rather than saying what it is.
 */

export type WireLiveSession = {
  /** The uuid — the only id that means one session across institutions. */
  id: string
  title: string
  courseCode: string
  status: "SCHEDULED" | "LIVE" | "ENDED" | "CANCELLED"
  startsAt: string
  endsAt: string
  /**
   * Null until the lecturer arrives, which is what tells "not started" from
   * "in progress" — and the moment attendance starts being measured.
   */
  hostJoinedAt: string | null
}

/**
 * What a browser needs to enter the room.
 *
 * `roleType` is decided from the database, never from the request: 1 is the
 * assigned lecturer and nobody else. `identity` is the student's matric
 * number, minted into the signature, which is what makes "no renaming" a fact
 * rather than a request.
 */
export type WireJoinTicket = {
  token: string
  topic: string
  identity: string
  name: string
  expiresAt: number
  roleType: 0 | 1
  /**
   * Who to watch for. Without it the client cannot tell the lecturer from
   * another student, and "the class starts when your lecturer arrives"
   * degrades to "when anybody else does".
   */
  hostIdentity: string | null
  /**
   * The lecturer's name, when the record has one.
   *
   * On the TICKET rather than the schedule: a student learns who teaches a
   * room by being admitted to it. Null is a real case — the room then names
   * the role alone rather than inventing a person.
   */
  hostName: string | null
}

const AUTH = { access_token: true } as const

export const liveApi = {
  /**
   * Schedule one.
   *
   * The endpoint existed with nothing calling it, so no live session could be
   * created anywhere in the estate and every student's Live classes screen was
   * empty for a reason nobody could see.
   *
   * The host is NOT a parameter: `lecturer_id` and `created_by` are both taken
   * from the signed-in user, so a client cannot schedule somebody else's class.
   */
  schedule: (body: {
    offeringId: number
    title: string
    /** A real instant with a zone, not a display string. */
    startsAt: string
    endsAt: string
    timezone: string
  }) =>
    apiClient
      .post<{
        data: { id: string; topic: string }
      }>("/live/sessions", body, AUTH)
      .then((r) => r.data),

  mine: () =>
    apiClient
      .get<{ data: WireLiveSession[] }>("/live/sessions/mine", AUTH)
      .then((r) => r.data ?? []),

  /**
   * A POST, not a GET: it mints a credential, and one that can be fetched by
   * following a link leaks into history and server logs.
   */
  join: (id: string) =>
    apiClient
      .post<{
        data: WireJoinTicket
      }>(`/live/sessions/${id}/join`, undefined, AUTH)
      .then((r) => r.data),

  /**
   * The room would not open for this student.
   *
   * The student has already been told their lecturer knows; this is what
   * makes that true. Deliberately fire-and-forget — it is called from a
   * failure path, and a failure to report a failure is not something the
   * student can act on. The server throttles and de-duplicates, so a class
   * that cannot open reaches the lecturer once rather than once per student.
   */
  reportUnreachable: (id: string) =>
    apiClient
      .post(`/live/sessions/${id}/unreachable`, undefined, AUTH)
      .catch(() => undefined),

  /** The host's end control. Takes the register on the way. */
  end: (id: string) =>
    apiClient.post<{ data: { id: string; status: string } }>(
      `/live/sessions/${id}/end`,
      undefined,
      AUTH
    ),
}

export const liveQueryOptions = {
  mine: () => ({
    queryKey: ["live", "sessions", "mine"] as const,
    queryFn: () => liveApi.mine(),
  }),
}

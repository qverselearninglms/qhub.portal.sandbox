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
 * One person in the room, as the host's IN THE ROOM column names them.
 *
 * `minutesInRoom` is whole minutes, already counted by the server from the
 * presence ledger — it is a figure to render, never one to do arithmetic on.
 * It includes the visit in progress and moves with each poll.
 *
 * `studentId` can be null: somebody in the room who is neither a student nor
 * the host. Admission does not allow it, and the server keeps the case honest
 * rather than coercing it to 0 — so the list is keyed defensively.
 */
export type WireLiveParticipant = {
  studentId: number | null
  name: string
  minutesInRoom: number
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
  /**
   * Who is already in the room — for the HOST, and for nobody else.
   *
   * On the join rather than left to the first poll: the room draws "You're
   * first" at the moment of arrival, and a room that had to wait a poll
   * interval to find out it was empty would draw it late or not at all.
   *
   * Null is "not yours to see", not "the room is empty" — a student's ticket
   * carries no list of who else is in their class. So the empty-room test is
   * `participants.length === 0` on an ARRAY, never a truthiness check.
   */
  participants: WireLiveParticipant[] | null
}

/**
 * ONE CLASS, AS ONE STUDENT SEES IT — the read B86's four student screens
 * (2a waiting, 2b live, 2c ended, 2d missed) are built on.
 *
 * GET /live/sessions/{uuid}, verified against
 * qhub_backend_api routes/api/live.php:37 — inside the same
 * `auth:api` + `lms.paid` group as /sessions/mine, so a STUDENT reaches it.
 * That is worth stating because every OTHER per-session read in this file is
 * host-only (see `participants` below), and the server's gate here is
 * enrolment instead: a class that is not on your timetable answers 403 with
 * "That class is not on your timetable."
 *
 * A SECOND TYPE RATHER THAN A WIDER WireLiveSession, deliberately. The list
 * and the detail disagree on both the name and the vocabulary of the same
 * idea — the list's `status` is SCHEDULED | LIVE | ENDED | CANCELLED off the
 * row, while `state` below is the question "which screen", answered from the
 * status AND the host's arrival. Folding them into one type would force a
 * single field to mean both, and the list cannot answer WAITING at all.
 */
export type WireStudentSession = {
  id: string
  title: string
  courseCode: string | null
  /**
   * BOTH renderings, because one screen draws both: the byline is
   * "Dr. T. Adebayo · Broadcast lecture · 24,180 students" (canvas
   * b124/Broadcast Lectures.dc.html:80) and the headline under it is
   * "Dr. Adebayo hasn't started yet." (:78).
   *
   * Never assembled here. The rule behind these two has three branches, a
   * British stop convention ("Dr." takes one, "Mr" does not) and an explicit
   * prohibition on ever dropping to the bare surname (B124); it lives once,
   * server-side, in App\Modules\Academic\Support\LecturerName.
   *
   * Either may be null — a lecturer row can be missing. A surface given ""
   * would render " hasn't started yet" with a gap in front of it, so the
   * absence is explicit and branchable.
   */
  lecturer: { short: string | null; full: string | null }
  /**
   * BROADCAST above 800 enrolled, MEETING at or below — derived from the
   * offering's own enrolment, never stored.
   */
  mode: "MEETING" | "BROADCAST"
  enrolled: number
  /**
   * WHICH OF THE THREE the class is in, and the server's answer rather than
   * the clock's. A class whose scheduled end has passed but which nobody has
   * ended is still LIVE — showing the ended screen to a room still watching a
   * lecture that ran over is the failure this prevents.
   *
   * There is no MISSED. 2d is an ENDED class the student did not watch, which
   * is a fact about `attendance`, not a fourth state.
   */
  state: "WAITING" | "LIVE" | "ENDED"
  startsAt: string | null
  endsAt: string | null
  /**
   * The zone the class was SCHEDULED in. The drawn heading is
   * "STARTS 10:00 WAT" (canvas :78) — rendering the student's own zone is
   * right for a phone abroad and wrong for this heading, because the lecture
   * happens at ten o'clock where the university is.
   */
  timezone: string
  /** Null until the lecturer arrives. This is what separates 2a from 2b. */
  hostJoinedAt: string | null
  endedAt: string | null
  attendance: {
    /**
     * Per-session and not the constant. "Watch at least 10 minutes live to be
     * marked present" (canvas :80) is drawn as ten, but a class can be set to
     * something else — and a later policy change must not rewrite whether
     * somebody attended last week. Three surfaces currently hardcode "10
     * minutes" in prose; this is the value they should be reading.
     */
    neededMinutes: number
    /** Whole minutes, the server's ledger. The room's own figure is the browser's clock. */
    minutes: number
    /**
     * "present from 10:14" (canvas :111). A recorded instant, not a
     * comparison: the drawn line names a time and then STAYS, where
     * recomputing it would move it on every render.
     */
    presentAt: string | null
    /** Null where this class took no register — which is not an absence the student earned. */
    verdict: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED" | null
  }
  recording: {
    /**
     * WHAT THE RECORDING IS DOING, as one of B125 §5's four words.
     *
     * The fact 2e could not be drawn without. `playable: false` is true of a
     * recording still encoding AND of one that is terminally gone, and B86
     * draws two different screens over those — 2c "The recording is
     * processing — usually about 20 minutes" asks the student to wait, while
     * 2e "The recording isn't available" tells them to stop. Before this, the
     * payload answered identically for both and a client had nothing to
     * choose on but elapsed time.
     *
     * Keyed `recordingState` inside `recording` because that is the name the
     * ruling writes. `recording.state` would read better and is a one-line
     * change if Design meant it; the written word is what ships until then.
     *
     * FAILED has two server-side paths — every requested rung terminal-failed,
     * or the provider failed the whole asset — and the client does not need to
     * tell them apart: both mean nothing further is coming.
     */
    recordingState: "NONE" | "PROCESSING" | "READY" | "FAILED"
    /**
     * Bunny's own meaning of the first finished rung: the video can be played.
     * Kept alongside `recordingState` because they answer different questions:
     * this one is whether to show a player at all, and `rungs` is which
     * qualities to offer in it.
     */
    playable: boolean
    rungs: Array<"240p" | "360p" | "720p">
    pending: Array<"240p" | "360p" | "720p">
  }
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
   * One class, for the student looking at it.
   *
   * A GET because it mints nothing and writes nothing, and that is the point
   * rather than tidiness: two of the drawn strips are shown while the player
   * is NOT beating, and before this the only channel that answered anything
   * about a session was `join`/`beat`, which credit attendance. A screen that
   * had to beat in order to render would earn a student minutes for watching
   * a countdown.
   */
  one: (id: string) =>
    apiClient
      .get<{
        data: WireStudentSession
      }>(`/live/sessions/${id}`, AUTH)
      .then((r) => r.data),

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
   * Who is in the room right now, for the host's IN THE ROOM column.
   *
   * A GET, unlike join: it mints nothing. Polled while the room is open, and
   * the minutes come back with it — the browser never counts them, because
   * the register is the server's ledger and two clocks would disagree in
   * front of the lecturer.
   *
   * Host only: the roster is a host's view of their own cohort, and the
   * server refuses anybody else with the enter path's own refusal.
   */
  participants: (id: string) =>
    apiClient
      .get<{
        data: WireLiveParticipant[]
      }>(`/live/sessions/${id}/participants`, AUTH)
      .then((r) => r.data ?? []),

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
  /**
   * Keyed by the uuid, so two classes cached at once cannot answer for each
   * other — the shape three sibling services already use for an
   * id-parameterised read (coursewareApi.lesson, discussionsApi, sittableApi).
   */
  one: (id: string) => ({
    queryKey: ["live", "sessions", id] as const,
    queryFn: () => liveApi.one(id),
  }),
}

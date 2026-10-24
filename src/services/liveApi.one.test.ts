import { describe, expect, it, vi } from "vitest"

/**
 * ONE CLASS, AS ONE STUDENT SEES IT — the read B86's four student screens are
 * built on.
 *
 * What is pinned here is the ADDRESS, the auth flag and the unwrapping,
 * because each is a silent failure when it is wrong. A wrong path is a string
 * that compiles and 404s at runtime; a missing `access_token` is a 401 the
 * screen reports as "couldn't load"; and reading `r` instead of `r.data`
 * hands the surface an envelope whose every field is undefined, which renders
 * as a screen full of blanks rather than as an error.
 *
 * The path was verified against qhub_backend_api routes/api/live.php:37
 * rather than inferred — src/services/apiRoutes.snapshot.txt was printed on
 * 2026-09-19 and does not carry this route, nor /participants or /register,
 * both of which ship. The snapshot cannot confirm a new endpoint.
 */

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import apiClient from "@/lib/clients/apiClient"

import { liveApi, liveQueryOptions, type WireStudentSession } from "./liveApi"

const get = apiClient.get as unknown as ReturnType<typeof vi.fn>

const UUID = "8f14e45f-ea2a-4e1b-9c3d-7b0a1f2e5d6c"

/** The payload as the server composes it, with every field populated. */
const PAYLOAD: WireStudentSession = {
  id: UUID,
  title: "Lecture 6 — Reported speech",
  courseCode: "GST 101",
  lecturer: { short: "Dr. Adebayo", full: "Dr. T. Adebayo" },
  mode: "BROADCAST",
  enrolled: 24180,
  state: "WAITING",
  startsAt: "2026-10-14T09:00:00.000000Z",
  endsAt: "2026-10-14T11:00:00.000000Z",
  timezone: "Africa/Lagos",
  hostJoinedAt: null,
  endedAt: null,
  attendance: {
    neededMinutes: 10,
    minutes: 0,
    presentAt: null,
    verdict: null,
  },
  recording: {
    recordingState: "PROCESSING",
    playable: false,
    rungs: [],
    pending: [],
  },
}

const answered = (payload: WireStudentSession = PAYLOAD) => {
  get.mockReset()
  get.mockResolvedValueOnce({ data: payload })
}

describe("the address", () => {
  it("asks for the session by its uuid, signed in", async () => {
    answered()
    await liveApi.one(UUID)

    expect(get).toHaveBeenCalledTimes(1)
    expect(get).toHaveBeenCalledWith(`/live/sessions/${UUID}`, {
      access_token: true,
    })
  })

  it("interpolates the id it was given rather than a fixed one", async () => {
    // A second, DIFFERENT uuid. With only the case above, a path built from a
    // hardcoded constant would pass — the fixture would be answering for the
    // argument.
    const other = "11111111-2222-3333-4444-555555555555"
    answered()
    await liveApi.one(other)

    expect(get).toHaveBeenCalledWith(`/live/sessions/${other}`, {
      access_token: true,
    })
    expect(get).not.toHaveBeenCalledWith(
      `/live/sessions/${UUID}`,
      expect.anything()
    )
  })

  it("is a GET, so rendering a countdown cannot credit attendance", async () => {
    /*
     * Not a style assertion. Two of the drawn strips are shown while the
     * player is NOT beating, and before this read the only channels that
     * answered anything about a session were `join` and `beat`, which credit
     * time. A screen that had to POST in order to render would earn a student
     * minutes for watching a countdown.
     */
    answered()
    await liveApi.one(UUID)

    expect(apiClient.post).not.toHaveBeenCalled()
  })
})

describe("what comes back", () => {
  it("unwraps the envelope", async () => {
    answered()

    expect(await liveApi.one(UUID)).toEqual(PAYLOAD)
  })

  it("carries both renderings of the lecturer's name", async () => {
    /*
     * ONE SCREEN DRAWS BOTH — the byline "Dr. T. Adebayo · Broadcast lecture"
     * (canvas b124/Broadcast Lectures.dc.html:80) and the headline "Dr.
     * Adebayo hasn't started yet." (:78). The two must arrive separately,
     * because neither can be derived from the other in the browser: "Dr.
     * Adebayo" has lost the initial, and going the other way needs the rule
     * B124 defines server-side.
     */
    answered()
    const session = await liveApi.one(UUID)

    expect(session.lecturer.short).toBe("Dr. Adebayo")
    expect(session.lecturer.full).toBe("Dr. T. Adebayo")
    expect(session.lecturer.short).not.toBe(session.lecturer.full)
  })

  it("keeps the scheduled zone, which is not the reader's", async () => {
    // "STARTS 10:00 WAT" (canvas :78). A surface given only the instant would
    // render the student's own zone — right for a phone abroad, wrong for
    // this heading.
    answered({ ...PAYLOAD, timezone: "Africa/Accra" })

    expect((await liveApi.one(UUID)).timezone).toBe("Africa/Accra")
  })

  it("passes a null lecturer through rather than coercing it", async () => {
    // A lecturer row can be missing. Handed "", the drawn sentence renders as
    // " hasn't started yet" with a gap in front of it, so the absence has to
    // stay branchable.
    answered({ ...PAYLOAD, lecturer: { short: null, full: null } })
    const session = await liveApi.one(UUID)

    expect(session.lecturer.short).toBeNull()
    expect(session.lecturer.full).toBeNull()
  })

  it("carries the per-session threshold and not a constant", async () => {
    /*
     * "Watch at least 10 minutes live to be marked present" is DRAWN as ten
     * (canvas :80), and three surfaces hardcode it in prose today
     * (LiveClasses.tsx:136, JoinLiveClass.tsx:132, LiveRoom.tsx:357). The
     * fixture therefore uses a class set to something ELSE — a surface
     * reading its own constant would pass on a 10 and fail here.
     */
    answered({
      ...PAYLOAD,
      attendance: { ...PAYLOAD.attendance, neededMinutes: 25, minutes: 6 },
    })
    const { attendance } = await liveApi.one(UUID)

    expect(attendance.neededMinutes).toBe(25)
    expect(attendance.minutes).toBe(6)
  })

  it("carries what the recording is doing, not just whether it plays", async () => {
    /*
     * `playable: false` is true of a recording still encoding AND of one
     * terminally gone, and B86 draws different screens over those — 2c asks
     * the student to wait, 2e tells them to stop. The fixture therefore pairs
     * a FAILED state with playable:false, which is the combination that was
     * indistinguishable before B125 §5.
     */
    answered({
      ...PAYLOAD,
      recording: {
        recordingState: "FAILED",
        playable: false,
        rungs: [],
        pending: [],
      },
    })
    const { recording } = await liveApi.one(UUID)

    expect(recording.recordingState).toBe("FAILED")
    expect(recording.playable).toBe(false)
  })

  it("distinguishes no register taken from an absence", async () => {
    // Null verdict is "this class took no register", which the screen says in
    // words; it must never read as an absence the student earned.
    answered()

    expect((await liveApi.one(UUID)).attendance.verdict).toBeNull()
  })
})

describe("the cache key", () => {
  it("is keyed by the uuid, so two classes cannot answer for each other", () => {
    const other = "11111111-2222-3333-4444-555555555555"

    expect(liveQueryOptions.one(UUID).queryKey).toEqual([
      "live",
      "sessions",
      UUID,
    ])
    expect(liveQueryOptions.one(other).queryKey).not.toEqual(
      liveQueryOptions.one(UUID).queryKey
    )
  })

  it("does not collide with the list's key", () => {
    // `mine` is ["live","sessions","mine"], which is the same shape and the
    // same length as a keyed one — so a uuid is the only thing separating
    // them, and a session whose uuid were literally "mine" would collide.
    // Uuids are hyphenated hex, so that cannot happen; this pins the fact.
    expect(liveQueryOptions.one(UUID).queryKey).not.toEqual(
      liveQueryOptions.mine().queryKey
    )
  })

  it("fetches through the same function the surface calls", async () => {
    answered()

    expect(await liveQueryOptions.one(UUID).queryFn()).toEqual(PAYLOAD)
    expect(get).toHaveBeenCalledWith(`/live/sessions/${UUID}`, {
      access_token: true,
    })
  })
})

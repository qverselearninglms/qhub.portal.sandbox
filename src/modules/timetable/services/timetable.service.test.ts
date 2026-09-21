import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The academic-calendar reads' envelopes.
 *
 * `/academic-calendar` is the one read on that prefix the API answers
 * UNWRAPPED — AcademicCalendarController::current() returns
 * `response()->json($this->calendar->current())`, a bare
 * {session, semesters, currentSemester}, while sessions, sessions/active and
 * semesters/active all wrap in `data`. ApiClient.request returns the raw body
 * and no response interceptor unwraps it, so a `res.data` read of the bare
 * body resolved to `undefined` for every caller of getCurrent() — the portal
 * Settings calendar card, the student timetable's active semester, the
 * enrolment dialogs' semester list and the calendar banner.
 *
 * These tests read the envelope per endpoint so the unwrap cannot come back on
 * one and cannot be stripped from the other three.
 */

const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import { academicCalendarService } from "./timetable.service"
import type { AcademicCalendarMeta } from "../types/timetable.types"

const AUTH = { access_token: true }

const SEMESTER = {
  id: 12,
  name: "First Semester",
  startDate: "2026-08-18",
  endDate: "2026-12-19",
  isActive: true,
  registrationStart: "2026-08-18T00:00:00.000Z",
  registrationEnd: "2026-09-04T00:00:00.000Z",
}

// The body AcademicCalendarController::current() actually puts on the wire.
const BARE_BODY: AcademicCalendarMeta = {
  session: {
    id: 7,
    name: "2026/2027",
    startDate: "2026-08-18",
    endDate: "2027-07-31",
  },
  semesters: [SEMESTER],
  currentSemester: SEMESTER,
}

describe("academicCalendarService.getCurrent", () => {
  beforeEach(() => {
    get.mockReset()
  })

  it("returns the unwrapped body the API sends", async () => {
    get.mockResolvedValue(BARE_BODY)

    // Read `res.data` off this body and you get undefined, which is what
    // every caller received before the fix.
    await expect(academicCalendarService.getCurrent()).resolves.toEqual(
      BARE_BODY
    )
  })

  it("does not read a `data` key off the response", async () => {
    get.mockResolvedValue(BARE_BODY)

    const meta = await academicCalendarService.getCurrent()

    expect(meta).toBeDefined()
    expect(meta.session.name).toBe("2026/2027")
    expect(meta.currentSemester?.name).toBe("First Semester")
    expect(meta.semesters).toHaveLength(1)
  })

  it("asks for /academic-calendar with the access token", async () => {
    get.mockResolvedValue(BARE_BODY)

    await academicCalendarService.getCurrent()

    expect(get).toHaveBeenCalledWith("/academic-calendar", AUTH)
  })
})

describe("the siblings on the same prefix, which DO wrap", () => {
  beforeEach(() => {
    get.mockReset()
  })

  it("unwraps `data` for semesters/active", async () => {
    get.mockResolvedValue({ data: SEMESTER })

    await expect(academicCalendarService.getActiveSemester()).resolves.toEqual(
      SEMESTER
    )
    expect(get).toHaveBeenCalledWith(
      "/academic-calendar/semesters/active",
      AUTH
    )
  })

  it("unwraps `data` for sessions/active", async () => {
    get.mockResolvedValue({ data: { id: 7, name: "2026/2027" } })

    await expect(academicCalendarService.getActiveSession()).resolves.toEqual({
      id: 7,
      name: "2026/2027",
    })
    expect(get).toHaveBeenCalledWith("/academic-calendar/sessions/active", AUTH)
  })

  it("unwraps `data` for the sessions list", async () => {
    get.mockResolvedValue({ data: [{ id: 7, name: "2026/2027" }] })

    await expect(academicCalendarService.getSessions()).resolves.toEqual([
      { id: 7, name: "2026/2027" },
    ])
    expect(get).toHaveBeenCalledWith("/academic-calendar/sessions", {
      ...AUTH,
      params: { limit: 50 },
    })
  })
})

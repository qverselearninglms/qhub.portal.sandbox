import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * A student's grades read speaks for one term, and says which.
 *
 * The card's heading was the literal "Grades — 2026/2027 · 1st semester" over
 * a list of every published mark the student had ever been given.
 */

const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get },
}))

import {
  gradesTitle,
  studentGradesApi,
  studentGradesQueryOptions,
} from "@/services/studentGradesApi"

const TERM = { id: 9, name: "1st semester", sessionName: "2026/2027" }

describe("the read", () => {
  beforeEach(() => get.mockReset())

  it("asks for the student's own marks and carries the term back", async () => {
    get.mockResolvedValue({ data: [], meta: { semester: TERM } })

    await expect(studentGradesApi.mine(4)).resolves.toEqual({
      rows: [],
      term: TERM,
    })
    expect(get).toHaveBeenCalledWith("/results/grades/student/4", {
      access_token: true,
    })
  })

  it("asks for a named term by id", async () => {
    get.mockResolvedValue({ data: [], meta: { semester: TERM } })

    await studentGradesApi.mine(4, 3)

    expect(get).toHaveBeenCalledWith("/results/grades/student/4?semesterId=3", {
      access_token: true,
    })
  })

  it("survives a response with no term on it", async () => {
    // An institution between semesters, or a server from before meta shipped.
    get.mockResolvedValue({ data: [] })

    await expect(studentGradesApi.mine(4)).resolves.toEqual({
      rows: [],
      term: null,
    })
  })

  it("keeps the term out of the cache key only when it is the default", () => {
    expect(studentGradesQueryOptions.mine(4).queryKey).toEqual([
      "student",
      "grades",
      4,
      "active",
    ])
    expect(studentGradesQueryOptions.mine(4, 3).queryKey).toEqual([
      "student",
      "grades",
      4,
      3,
    ])
  })
})

describe("the card's heading", () => {
  it("names the session and the semester the server answered with", () => {
    expect(gradesTitle(TERM)).toBe("Grades — 2026/2027 · 1st semester")
  })

  it("drops the session with its separator when there is none", () => {
    expect(gradesTitle({ ...TERM, sessionName: null })).toBe(
      "Grades — 1st semester"
    )
  })

  it("carries no term suffix at all when no term is running", () => {
    // D-16: a heading that names a term nobody is in is worse than no term.
    expect(gradesTitle(null)).toBe("Grades")
  })
})

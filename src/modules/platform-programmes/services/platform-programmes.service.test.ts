import { beforeEach, describe, expect, it, vi } from "vitest"

const {
  get,
  post,
  patch,
  put,
  delete: del,
} = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
}))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get, post, patch, put, delete: del },
}))

import {
  platformProgrammeKeys,
  platformProgrammesService,
} from "@/modules/platform-programmes/services/platform-programmes.service"

const AUTH = { access_token: true }

/** The serializer's shape, trimmed to what these tests read. */
const aProgramme = (over: Record<string, unknown> = {}) => ({
  id: 41,
  name: "B.Sc. Computer Science",
  code: "CSC",
  status: "DRAFT",
  ...over,
})

beforeEach(() => {
  get.mockReset()
  post.mockReset()
  patch.mockReset()
  del.mockReset()
})

describe("the console's programme transport", () => {
  /**
   * THE INDEX ENVELOPE IS `{data, meta}`, which is not the detail's. A client
   * that read `answer.data` and stopped would have the rows but no counts,
   * and the status chips are the half an operator reads first.
   */
  it("unwraps the list and its counts", async () => {
    get.mockResolvedValue({
      data: [aProgramme()],
      meta: {
        total: 1,
        byStatus: { DRAFT: 1, APPROVED: 0, OPEN: 0, CLOSED: 0, ARCHIVED: 0 },
      },
    })

    await expect(platformProgrammesService.list(7)).resolves.toEqual({
      programmes: [aProgramme()],
      total: 1,
      byStatus: { DRAFT: 1, APPROVED: 0, OPEN: 0, CLOSED: 0, ARCHIVED: 0 },
    })

    expect(get).toHaveBeenCalledWith("/platform/tenants/7/programmes", AUTH)
  })

  /**
   * AND A STATUS THE SERVER LEFT OUT READS 0, NOT `undefined`.
   *
   * The shipped API sends all four deliberately, so this is belt-and-braces —
   * but a chip whose count is `undefined` draws as an empty cell rather than
   * a zero, and that reads as "unknown" when the truth is "none". The fixture
   * omits two of the four so the fill is what the assertion turns on.
   */
  it("fills in a status the counts did not name", async () => {
    get.mockResolvedValue({
      data: [],
      meta: { total: 0, byStatus: { DRAFT: 3, CLOSED: 2 } },
    })

    const listing = await platformProgrammesService.list(7)

    expect(listing.byStatus).toEqual({
      DRAFT: 3,
      APPROVED: 0,
      OPEN: 0,
      CLOSED: 2,
      /* B107's fifth status fills in like any other absent count. */
      ARCHIVED: 0,
    })
  })

  /** Missing counts altogether must not throw — an empty school is normal. */
  it("survives a meta with no counts at all", async () => {
    get.mockResolvedValue({ data: [], meta: { total: 0 } })

    await expect(platformProgrammesService.list(7)).resolves.toEqual({
      programmes: [],
      total: 0,
      byStatus: { DRAFT: 0, APPROVED: 0, OPEN: 0, CLOSED: 0, ARCHIVED: 0 },
    })
  })

  /**
   * THE DETAIL ENVELOPE IS `{data}` ALONE and the programme is the answer.
   * Unwrapping it like the index — reaching for a `meta` — reads `undefined`.
   */
  it("unwraps one programme to the programme itself", async () => {
    get.mockResolvedValue({ data: aProgramme({ id: 88 }) })

    await expect(platformProgrammesService.show(7, 88)).resolves.toEqual(
      aProgramme({ id: 88 })
    )

    expect(get).toHaveBeenCalledWith("/platform/tenants/7/programmes/88", AUTH)
  })

  it("posts a create to the school's collection", async () => {
    post.mockResolvedValue({ data: aProgramme() })

    await expect(
      platformProgrammesService.create(7, {
        name: "B.Sc. Computer Science",
        code: "csc",
        degreeType: "BSC",
        durationYears: 4,
        minCreditUnits: 120,
      })
    ).resolves.toEqual(aProgramme())

    expect(post).toHaveBeenCalledWith(
      "/platform/tenants/7/programmes",
      {
        name: "B.Sc. Computer Science",
        code: "csc",
        degreeType: "BSC",
        durationYears: 4,
        minCreditUnits: 120,
      },
      AUTH
    )
  })

  /**
   * A DURATION THE SERVER WOULD REFUSE NEVER LEAVES THE BROWSER. Seven years
   * is past the drawn select's last option and past `ProgrammeRules`; the
   * parse is what puts the message in front of the operator instead of a
   * round trip's 422.
   */
  it("refuses a seven-year duration before sending it", async () => {
    await expect(
      platformProgrammesService.create(7, {
        name: "B.Sc. Computer Science",
        code: "CSC",
        degreeType: "BSC",
        durationYears: 7,
        minCreditUnits: 120,
      })
    ).rejects.toThrow()

    expect(post).not.toHaveBeenCalled()
  })

  /**
   * THE ACADEMIC UNIT REACHES THE SERVER, which is what makes a console-created
   * programme approvable at all.
   *
   * NO_DEPARTMENT blocks an approve and an open unless `department_id` OR
   * `academic_unit_id` is set. There is no drawn department picker anywhere —
   * the record card has free text, which an FK cannot take — so this is the
   * only locator the console can supply. A schema that dropped it would let
   * the console create programmes that can never leave DRAFT, and nothing
   * about that failure would point back here.
   */
  it("sends the academic unit, the only locator the console can set", async () => {
    post.mockResolvedValue({ data: aProgramme() })

    await platformProgrammesService.create(7, {
      name: "B.Sc. Computer Science",
      code: "CSC",
      degreeType: "BSC",
      durationYears: 4,
      minCreditUnits: 120,
      academicUnitId: 12,
    })

    expect(post).toHaveBeenCalledWith(
      "/platform/tenants/7/programmes",
      expect.objectContaining({ academicUnitId: 12 }),
      AUTH
    )
  })

  /** And it clears on an explicit null, like the other nullable locator. */
  it("clears the academic unit on an explicit null", async () => {
    patch.mockResolvedValue({ data: aProgramme() })

    await platformProgrammesService.update(7, 41, { academicUnitId: null })

    expect(patch).toHaveBeenCalledWith(
      "/platform/tenants/7/programmes/41",
      { academicUnitId: null },
      AUTH
    )
  })

  /**
   * A PATCH SENDS ONLY WHAT WAS EDITED.
   *
   * This is the one that matters. The server's update rules are `sometimes`,
   * so an absent key leaves the column alone — but a schema that filled in
   * defaults would turn a rename into a whole-record overwrite, quietly
   * resetting the capacity, the study mode and the coordinator to whatever
   * the default happened to be. The assertion is the exact body, so an extra
   * key fails it.
   */
  it("sends a one-field edit as one field", async () => {
    patch.mockResolvedValue({ data: aProgramme({ name: "B.Sc. Computing" }) })

    await platformProgrammesService.update(7, 41, {
      name: "B.Sc. Computing",
    })

    expect(patch).toHaveBeenCalledWith(
      "/platform/tenants/7/programmes/41",
      { name: "B.Sc. Computing" },
      AUTH
    )
  })

  /**
   * AND AN EXPLICIT NULL SURVIVES, because null is an instruction. Clearing a
   * coordinator and leaving one alone are different edits, and a parse that
   * dropped the null would silently turn the first into the second.
   */
  it("keeps an explicit null in the body", async () => {
    patch.mockResolvedValue({ data: aProgramme() })

    await platformProgrammesService.update(7, 41, {
      coordinatorUserId: null,
      intakeCapacity: null,
    })

    expect(patch).toHaveBeenCalledWith(
      "/platform/tenants/7/programmes/41",
      { coordinatorUserId: null, intakeCapacity: null },
      AUTH
    )
  })

  /**
   * ZERO IS NOT NULL. A capacity of 0 means "admitting nobody this session"
   * and must reach the column as 0; a parse that treated it as falsy-absent
   * would drop it and leave the old cap standing.
   */
  it("sends a zero capacity as zero", async () => {
    patch.mockResolvedValue({ data: aProgramme() })

    await platformProgrammesService.update(7, 41, { intakeCapacity: 0 })

    expect(patch).toHaveBeenCalledWith(
      "/platform/tenants/7/programmes/41",
      { intakeCapacity: 0 },
      AUTH
    )
  })

  /**
   * ONE VERB FOR EVERY LIFECYCLE MOVE, with the target in the body. The
   * institution's own transition matrix decides whether the move exists, so
   * the client must not encode a second copy of it as five paths.
   */
  it("moves a status by posting the target to one path", async () => {
    post.mockResolvedValue({ data: aProgramme({ status: "APPROVED" }) })

    await expect(
      platformProgrammesService.moveStatus(7, 41, "APPROVED")
    ).resolves.toEqual(aProgramme({ status: "APPROVED" }))

    expect(post).toHaveBeenCalledWith(
      "/platform/tenants/7/programmes/41/status",
      { status: "APPROVED" },
      AUTH
    )
  })

  /**
   * THE INVALID VALUE HAD TO CHANGE, which is worth recording.
   *
   * This test used "ARCHIVED" as its example of a status the schema refuses.
   * B107 made it real, so the assertion would have passed for the opposite
   * reason — the enum now accepts it. A status that genuinely is not one of the
   * five is the only thing that tests the refusal.
   */
  it("refuses a status that is not one of the five", async () => {
    await expect(
      platformProgrammesService.moveStatus(
        7,
        41,
        "WITHDRAWN" as unknown as "OPEN"
      )
    ).rejects.toThrow()

    expect(post).not.toHaveBeenCalled()
  })

  /** And accepts the fifth, now that it is one. */
  it("accepts a move to archived", async () => {
    post.mockResolvedValue({ data: { id: 41, status: "ARCHIVED" } })

    await platformProgrammesService.moveStatus(7, 41, "ARCHIVED")

    expect(post).toHaveBeenCalledWith(
      "/platform/tenants/7/programmes/41/status",
      { status: "ARCHIVED" },
      AUTH
    )
  })

  /** The delete answers 204, so it carries no body and unwraps nothing. */
  it("deletes with no body", async () => {
    del.mockResolvedValue(undefined)

    await expect(
      platformProgrammesService.remove(7, 41)
    ).resolves.toBeUndefined()

    expect(del).toHaveBeenCalledWith("/platform/tenants/7/programmes/41", AUTH)
  })
})

describe("the two card reads", () => {
  it("reads a history from the programme's own path", async () => {
    get.mockResolvedValue({ data: [{ id: 5, action: "PROGRAMME_CREATED" }] })

    await expect(platformProgrammesService.changeLog(7, 41)).resolves.toEqual([
      { id: 5, action: "PROGRAMME_CREATED" },
    ])

    expect(get).toHaveBeenCalledWith(
      "/platform/tenants/7/programmes/41/change-log",
      AUTH
    )
  })

  /**
   * NO `?limit=` WHEN NONE WAS ASKED FOR, which is not cosmetic. Laravel's
   * `Request::integer` applies its default only when the key is ABSENT — a
   * present `?limit=` or `?limit=undefined` casts to 0 and the server's clamp
   * lifts it to ONE row. So a client that always appended the parameter would
   * silently turn the drawn eight into one.
   */
  it("omits the limit entirely when it has none", async () => {
    get.mockResolvedValue({ data: [] })

    await platformProgrammesService.changeLog(7, 41)

    expect(get).toHaveBeenCalledWith(
      "/platform/tenants/7/programmes/41/change-log",
      AUTH
    )
    expect(String(get.mock.calls[0]?.[0])).not.toContain("limit")
  })

  it("passes a limit through when it has one", async () => {
    get.mockResolvedValue({ data: [] })

    await platformProgrammesService.changeLog(7, 41, 25)

    expect(get).toHaveBeenCalledWith(
      "/platform/tenants/7/programmes/41/change-log?limit=25",
      AUTH
    )
  })

  /** Zero is a real ask and must not be mistaken for "no limit". */
  it("sends a zero limit rather than dropping it", async () => {
    get.mockResolvedValue({ data: [] })

    await platformProgrammesService.changeLog(7, 41, 0)

    expect(get).toHaveBeenCalledWith(
      "/platform/tenants/7/programmes/41/change-log?limit=0",
      AUTH
    )
  })

  it("reads a course ladder from the programme's own path", async () => {
    get.mockResolvedValue({
      data: { usesLevels: true, courseCount: 2, levels: [] },
    })

    await expect(
      platformProgrammesService.courseLadder(7, 41)
    ).resolves.toEqual({ usesLevels: true, courseCount: 2, levels: [] })

    expect(get).toHaveBeenCalledWith(
      "/platform/tenants/7/programmes/41/course-ladder",
      AUTH
    )
  })

  /** Both are {data}-wrapped, like the detail and unlike the index. */
  it("unwraps both reads", async () => {
    get.mockResolvedValue({ data: [] })
    await expect(platformProgrammesService.changeLog(7, 41)).resolves.toEqual(
      []
    )

    get.mockResolvedValue({ data: { usesLevels: false } })
    await expect(
      platformProgrammesService.courseLadder(7, 41)
    ).resolves.toEqual({ usesLevels: false })
  })
})

describe("the lecturer verbs", () => {
  /**
   * KEYED BY THE OFFERING, and the whole path is asserted. An assignment is to
   * a course AS TAUGHT THIS SEMESTER — `course_offering_lecturers.offering_id`
   * is the FK — so sending the course id instead would address a row that is
   * not the one on screen, and two mutations dropping path segments survived
   * the component tests because those mock the hooks.
   */
  it("posts an assignment to the offering's own path", async () => {
    post.mockResolvedValue({ data: { id: 1, offeringId: 55, lecturerId: 9 } })

    await expect(
      platformProgrammesService.assignLecturer(7, 41, 55, 9)
    ).resolves.toEqual({ id: 1, offeringId: 55, lecturerId: 9 })

    expect(post).toHaveBeenCalledWith(
      "/platform/tenants/7/programmes/41/offerings/55/lecturers",
      { lecturerId: 9 },
      AUTH
    )
  })

  /** No role travels: the drawn control offers none, so the server's default stands. */
  it("sends the lecturer id alone", async () => {
    post.mockResolvedValue({ data: {} })

    await platformProgrammesService.assignLecturer(7, 41, 55, 9)

    expect(post.mock.calls[0]?.[1]).toEqual({ lecturerId: 9 })
  })

  it("deletes an assignment by offering AND lecturer", async () => {
    del.mockResolvedValue(undefined)

    await expect(
      platformProgrammesService.unassignLecturer(7, 41, 55, 9)
    ).resolves.toBeUndefined()

    expect(del).toHaveBeenCalledWith(
      "/platform/tenants/7/programmes/41/offerings/55/lecturers/9",
      AUTH
    )
  })

  /**
   * THE LECTURER SEGMENT IS NOT OPTIONAL. Without it the DELETE addresses the
   * collection, which on this API is not a route at all — but a client that
   * dropped it would fail at runtime rather than in a type, so the path is
   * asserted whole.
   */
  it("keeps the lecturer in the delete path", async () => {
    del.mockResolvedValue(undefined)

    await platformProgrammesService.unassignLecturer(7, 41, 55, 9)

    expect(String(del.mock.calls[0]?.[0])).toMatch(/\/lecturers\/9$/)
  })
})

describe("the cache keys", () => {
  /**
   * TWO SCHOOLS ARE TWO CACHES. The tenant id is in the key because the
   * console switches between institutions without remounting — a key that
   * left it out would show the previous school's programmes under the new
   * school's name until the refetch landed.
   */
  it("separates one school's list from another's", () => {
    expect(platformProgrammeKeys.list(7)).not.toEqual(
      platformProgrammeKeys.list(8)
    )
  })

  /**
   * THE THREE PER-PROGRAMME READS ARE THREE KEYS, not one.
   *
   * A status move changes the history and leaves the ladder alone; adding a
   * course does the reverse. Sharing a key would make each write refetch both
   * cards, and nesting them under `detail` would make the detail's own
   * refetch drag two more requests with it.
   */
  it("keeps the record, the history and the ladder apart", () => {
    const record = platformProgrammeKeys.detail(7, 41)
    const history = platformProgrammeKeys.history(7, 41)
    const ladder = platformProgrammeKeys.ladder(7, 41)

    expect(
      new Set([record, history, ladder].map((k) => k.join("/"))).size
    ).toBe(3)
  })

  /** But all three sit under the family prefix, so one invalidation reaches all. */
  it("keeps all three under the family prefix", () => {
    for (const key of [
      platformProgrammeKeys.detail(7, 41),
      platformProgrammeKeys.history(7, 41),
      platformProgrammeKeys.ladder(7, 41),
    ]) {
      expect(key.slice(0, 1)).toEqual([...platformProgrammeKeys.all])
    }
  })

  /**
   * EACH CARD READ SEPARATES ON BOTH AXES, and both are asserted for both
   * keys rather than one each.
   *
   * Testing history across schools and ladder across programmes is what this
   * said first, and two mutations survived it: dropping the programme from the
   * history key and dropping the school from the ladder key each left the
   * one axis that was being checked intact. A key missing either id serves one
   * programme's card from another's cache.
   */
  it.each([
    ["history", platformProgrammeKeys.history],
    ["ladder", platformProgrammeKeys.ladder],
  ])("separates %s by school AND by programme", (_name, key) => {
    expect(key(7, 41)).not.toEqual(key(8, 41))
    expect(key(7, 41)).not.toEqual(key(7, 42))
  })

  /*
   * THERE IS DELIBERATELY NO ASSERTION THAT THE TWO IDS ARE IN A PARTICULAR
   * ORDER. `key(7, 41) !== key(41, 7)` holds whether or not the builder swaps
   * them internally — a consistent swap is still a bijection, so it changes
   * nothing observable and the assertion cannot fail. A mutation proved that
   * by surviving it.
   *
   * The key's only contract is one cache entry per (school, programme), which
   * the two axes above pin. An assertion that cannot fail is worse than none:
   * it reads as coverage.
   */

  /** And the detail is nested under the list's prefix, so a write invalidates both. */
  it("nests the detail under the family prefix", () => {
    expect(platformProgrammeKeys.detail(7, 41).slice(0, 1)).toEqual([
      ...platformProgrammeKeys.all,
    ])
    expect(platformProgrammeKeys.detail(7, 41)).not.toEqual(
      platformProgrammeKeys.detail(7, 42)
    )
  })
})

/**
 * B160 §6'S LEVELS ROW, on the wire.
 *
 * The derivation is `programme-levels.ts`'s and the refusals are the server's;
 * what these pin is the request this module makes.
 */
describe("naming a programme's rungs", () => {
  const rungs = [
    { id: 7, name: "ND1", numericValue: 110 },
    { id: 8, name: "ND2", numericValue: 120 },
  ]

  /**
   * PUT, because the body is the whole ladder — the server honours a named
   * ladder only at exactly the duration's length, so there is no partial send
   * to make.
   */
  it("puts the whole ladder to the programme's own levels collection", async () => {
    put.mockResolvedValue({ data: rungs })

    await expect(
      platformProgrammesService.nameLevels(3, 41, ["ND1", "ND2"])
    ).resolves.toEqual(rungs)

    expect(put).toHaveBeenCalledWith(
      "/platform/tenants/3/programmes/41/levels",
      { names: ["ND1", "ND2"] },
      AUTH
    )
  })

  /**
   * AND THE NAMES GO UNVALIDATED, WHICH IS DELIBERATE AND WORTH PINNING.
   *
   * "Each level needs a name." and "Level names must be different." are B161
   * §2's sentences and the SERVER owns them — it has to, because the artisan
   * command shares them. A copy here would be a second place for a drawn
   * refusal to drift, and the client would refuse before the server could say
   * which rung. So a blank chip is SENT, and the 409 comes back.
   */
  it("sends a blank name rather than refusing it locally", async () => {
    put.mockResolvedValue({ data: [] })

    await platformProgrammesService.nameLevels(3, 41, ["ND1", "  "])

    expect(put).toHaveBeenCalledWith(
      "/platform/tenants/3/programmes/41/levels",
      { names: ["ND1", "  "] },
      AUTH
    )
  })

  /**
   * RESET IS A DELETE — B161 §2 makes it a removal: it "deletes this
   * programme's `program_levels` rows … It is NOT an explicit write." The rows
   * it answers with are what the programme derives afterwards.
   */
  it("deletes the override and answers with what the programme now derives", async () => {
    const derived = [{ id: 1, name: "100 Level", numericValue: 100 }]
    del.mockResolvedValue({ data: derived })

    await expect(platformProgrammesService.resetLevels(3, 41)).resolves.toEqual(
      derived
    )

    expect(del).toHaveBeenCalledWith(
      "/platform/tenants/3/programmes/41/levels",
      AUTH
    )
  })
})

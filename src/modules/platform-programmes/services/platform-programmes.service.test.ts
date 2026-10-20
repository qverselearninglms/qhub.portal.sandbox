import { beforeEach, describe, expect, it, vi } from "vitest"

const {
  get,
  post,
  patch,
  delete: del,
} = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
}))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get, post, patch, delete: del },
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
        byStatus: { DRAFT: 1, APPROVED: 0, OPEN: 0, CLOSED: 0 },
      },
    })

    await expect(platformProgrammesService.list(7)).resolves.toEqual({
      programmes: [aProgramme()],
      total: 1,
      byStatus: { DRAFT: 1, APPROVED: 0, OPEN: 0, CLOSED: 0 },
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
    })
  })

  /** Missing counts altogether must not throw — an empty school is normal. */
  it("survives a meta with no counts at all", async () => {
    get.mockResolvedValue({ data: [], meta: { total: 0 } })

    await expect(platformProgrammesService.list(7)).resolves.toEqual({
      programmes: [],
      total: 0,
      byStatus: { DRAFT: 0, APPROVED: 0, OPEN: 0, CLOSED: 0 },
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

  it("refuses a status that is not one of the four", async () => {
    await expect(
      platformProgrammesService.moveStatus(
        7,
        41,
        "ARCHIVED" as unknown as "OPEN"
      )
    ).rejects.toThrow()

    expect(post).not.toHaveBeenCalled()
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

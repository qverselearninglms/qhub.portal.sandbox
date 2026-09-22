import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The structure tree used to be read from a `/academic-structure` prefix the
 * API never shipped, so every call 404'd on every tenant host. It is served
 * under `/academic` (routes/api/academic.php:63-65). These tests hold the
 * repoint to that contract: the paths it calls, and the shape it has to build
 * out of a wire record that carries less than the frontend type does.
 */

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get, post },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import { academicUnitsApi, unitTypesApi } from "./academicStructureApi"

const AUTH = { access_token: true }

const WIRE_TYPES = [
  { id: 1, code: "FACULTY", label: "Faculty", isSystem: true },
  { id: 3, code: "DEPARTMENT", label: "Department", isSystem: true },
]

/** Two faculties; one of them has two departments under it. */
const WIRE_UNITS = [
  {
    id: 10,
    name: "Faculty of Engineering",
    code: "ENG",
    parentId: null,
    typeCode: "FACULTY",
    depth: 0,
    isActive: true,
    path: "Faculty of Engineering",
  },
  {
    id: 11,
    name: "Electrical Engineering",
    code: "EEE",
    parentId: 10,
    typeCode: "DEPARTMENT",
    depth: 1,
    isActive: true,
    path: "Faculty of Engineering → Electrical Engineering",
  },
  {
    id: 12,
    name: "Civil Engineering",
    code: "CVE",
    parentId: 10,
    typeCode: "DEPARTMENT",
    depth: 1,
    isActive: false,
    path: "Faculty of Engineering → Civil Engineering",
  },
  {
    id: 13,
    name: "Faculty of Science",
    code: "SCI",
    parentId: null,
    typeCode: "FACULTY",
    depth: 0,
    isActive: true,
    path: "Faculty of Science",
  },
]

beforeEach(() => {
  get.mockReset()
  post.mockReset()
  get.mockImplementation((url: string) => {
    if (url === "/academic/unit-types")
      return Promise.resolve({ data: WIRE_TYPES })
    if (url === "/academic/units") return Promise.resolve({ data: WIRE_UNITS })
    throw new Error(`unexpected GET ${url}`)
  })
})

describe("unitTypesApi.list", () => {
  it("reads the route the API has", async () => {
    await unitTypesApi.list()

    expect(get).toHaveBeenCalledWith("/academic/unit-types", AUTH)
  })

  it("keeps only the three fields the frontend type declares", async () => {
    const res = await unitTypesApi.list()

    expect(res.data).toEqual([
      { id: 1, code: "FACULTY", label: "Faculty" },
      { id: 3, code: "DEPARTMENT", label: "Department" },
    ])
  })
})

describe("academicUnitsApi.list", () => {
  it("never names the prefix that does not exist", async () => {
    await academicUnitsApi.list()

    const called = get.mock.calls.map(([url]) => url as string)
    expect(called).toEqual(
      expect.arrayContaining(["/academic/units", "/academic/unit-types"])
    )
    expect(called.some((url) => url.includes("academic-structure"))).toBe(false)
  })

  it("answers rootsOnly with the nodes that have no parent", async () => {
    const res = await academicUnitsApi.list({ rootsOnly: true })

    expect(res.data.map((unit) => unit.id)).toEqual([10, 13])
  })

  it("counts each root's children, which the wire does not carry", async () => {
    const res = await academicUnitsApi.list({ rootsOnly: true })

    // 10 has two departments under it; 13 has none. UnitNode reads exactly
    // this to decide whether a node can be expanded.
    expect(res.data.map((unit) => unit.childCount)).toEqual([2, 0])
  })

  it("answers parentId with that node's children", async () => {
    const res = await academicUnitsApi.list({ parentId: 10 })

    expect(res.data.map((unit) => unit.id)).toEqual([11, 12])
    expect(res.data.map((unit) => unit.childCount)).toEqual([0, 0])
  })

  it("resolves the type id from the catalog and keeps isActive", async () => {
    const res = await academicUnitsApi.list({ parentId: 10 })

    expect(res.data[0]).toMatchObject({
      id: 11,
      typeId: 3,
      typeCode: "DEPARTMENT",
      parentId: 10,
      name: "Electrical Engineering",
      isActive: true,
    })
    expect(res.data[1].isActive).toBe(false)
  })

  it("does not invent a sort order or a linked record", async () => {
    // academic_units has no sort_order column and no linked-entity columns
    // (2026_08_25_000004_create_academic_unit_tree.php).
    const res = await academicUnitsApi.list()

    expect(res.data.every((unit) => unit.sortOrder === 0)).toBe(true)
    expect(res.data.every((unit) => unit.linkedEntity === null)).toBe(true)
  })

  it("returns the whole tree when nothing is asked for", async () => {
    const res = await academicUnitsApi.list()

    expect(res.data.map((unit) => unit.id)).toEqual([10, 11, 12, 13])
  })
})

describe("academicUnitsApi.create", () => {
  beforeEach(() => {
    post.mockResolvedValue({
      data: {
        id: 14,
        name: "Mechanical Engineering",
        code: null,
        parentId: 10,
        typeCode: "DEPARTMENT",
        depth: 1,
        path: "Faculty of Engineering → Mechanical Engineering",
      },
    })
  })

  it("posts only what AcademicUnitController validates", async () => {
    await academicUnitsApi.create({
      typeCode: "DEPARTMENT",
      parentId: 10,
      name: "Mechanical Engineering",
      sortOrder: 7,
      linkedEntity: { type: "department", id: 99 },
    })

    expect(post).toHaveBeenCalledWith(
      "/academic/units",
      { name: "Mechanical Engineering", typeCode: "DEPARTMENT", parentId: 10 },
      AUTH
    )
  })

  it("sends a root node's parent as null rather than leaving it out", async () => {
    await academicUnitsApi.create({
      typeCode: "FACULTY",
      name: "Faculty of Law",
    })

    expect(post).toHaveBeenCalledWith(
      "/academic/units",
      { name: "Faculty of Law", typeCode: "FACULTY", parentId: null },
      AUTH
    )
  })

  it("reads the new node back with no children and an active default", async () => {
    // `store` omits isActive on the node it has just created; the column
    // defaults true, so the mapper must not read the absence as inactive.
    const res = await academicUnitsApi.create({
      typeCode: "DEPARTMENT",
      parentId: 10,
      name: "Mechanical Engineering",
    })

    expect(res.data).toMatchObject({
      id: 14,
      typeId: 3,
      childCount: 0,
      isActive: true,
    })
  })
})

describe("what this module no longer offers", () => {
  it("has no call for the four routes the API does not have", () => {
    // Creating a unit type, and reading, updating or deleting one unit.
    expect(Object.keys(unitTypesApi)).toEqual(["list"])
    expect(Object.keys(academicUnitsApi)).toEqual(["list", "create"])
  })
})

import apiClient, {
  createApiMutationOptions,
  createApiQueryOptions,
} from "@/lib/clients/apiClient"
import type {
  AcademicUnit,
  AcademicUnitType,
  CreateAcademicUnitPayload,
} from "@/types/school"

/**
 * The institution's structure tree.
 *
 * This module used to call a proposed `/academic-structure` prefix that the
 * API never shipped, so every method here 404'd on every tenant host. The
 * tree it wanted is served today under `/academic`: `GET /academic/unit-types`,
 * `GET /academic/units` and `POST /academic/units`
 * (qhub_backend_api routes/api/academic.php:63-65), which the programme setup
 * wizard already reads (program-setup.service.ts:31). Those three calls are
 * repointed here.
 *
 * Four calls have no equivalent at any path in the route list and are gone
 * rather than left to 404: creating a unit type, reading one unit, updating a
 * unit and deleting a unit. `AcademicUnitController` exposes index/types/store
 * and nothing else.
 *
 * What the wire does not carry, this module does not invent. `academic_units`
 * has no sort_order column and no linked-entity columns
 * (2026_08_25_000004_create_academic_unit_tree.php), and the controller
 * returns neither, so `sortOrder` is 0 and `linkedEntity` is null on every
 * node. `childCount` is not returned either — it is counted from the tree,
 * which is why a filtered read still fetches the whole of it and narrows in
 * the client.
 */
const BASE = "/academic"
const AUTH = { access_token: true } as const

// ── Wire shapes (what AcademicUnitController actually returns) ──

interface WireAcademicUnitType {
  id: number
  code: string
  label: string
  isSystem: boolean
}

interface WireAcademicUnit {
  id: number
  name: string
  code: string | null
  parentId: number | null
  typeCode: string | null
  depth: number
  /** `store` omits it on the node it has just created; the column defaults true. */
  isActive?: boolean
  path: string
}

const mapUnit = (
  unit: WireAcademicUnit,
  typeIdByCode: Map<string, number>,
  childCountById: Map<number, number>
): AcademicUnit => ({
  id: unit.id,
  typeId: unit.typeCode ? (typeIdByCode.get(unit.typeCode) ?? 0) : 0,
  typeCode: unit.typeCode ?? "",
  parentId: unit.parentId,
  name: unit.name,
  sortOrder: 0,
  linkedEntity: null,
  isActive: unit.isActive ?? true,
  childCount: childCountById.get(unit.id) ?? 0,
})

const countChildren = (units: WireAcademicUnit[]): Map<number, number> => {
  const counts = new Map<number, number>()
  for (const unit of units) {
    if (unit.parentId !== null) {
      counts.set(unit.parentId, (counts.get(unit.parentId) ?? 0) + 1)
    }
  }
  return counts
}

export const unitTypesApi = {
  async list(): Promise<{ data: AcademicUnitType[] }> {
    const res = await apiClient.get<{ data: WireAcademicUnitType[] }>(
      `${BASE}/unit-types`,
      AUTH
    )
    return {
      data: res.data.map((type) => ({
        id: type.id,
        code: type.code,
        label: type.label,
      })),
    }
  },
}

export const academicUnitsApi = {
  /**
   * `GET /academic/units` returns the whole tree unpaginated and takes only a
   * `type` code and a `parentId`. Both selections below are made here instead:
   * `childCount` can only be counted against the whole tree, and the caller
   * that asks for roots (`AcademicStructure.tsx`) needs a count on each one to
   * know whether it can be expanded.
   */
  async list(
    params: { parentId?: number; rootsOnly?: boolean } = {}
  ): Promise<{ data: AcademicUnit[] }> {
    const [unitsRes, typesRes] = await Promise.all([
      apiClient.get<{ data: WireAcademicUnit[] }>(`${BASE}/units`, AUTH),
      unitTypesApi.list(),
    ])

    const typeIdByCode = new Map(
      typesRes.data.map((type) => [type.code, type.id] as const)
    )
    const childCountById = countChildren(unitsRes.data)

    const selected = unitsRes.data.filter((unit) => {
      if (params.parentId !== undefined)
        return unit.parentId === params.parentId
      if (params.rootsOnly) return unit.parentId === null
      return true
    })

    return {
      data: selected.map((unit) => mapUnit(unit, typeIdByCode, childCountById)),
    }
  },

  /**
   * The controller validates `name`, `code`, `typeCode` and `parentId` and
   * keeps nothing else, so nothing else is sent. A payload's `sortOrder` and
   * `linkedEntity` have no column behind them and are dropped here rather
   * than posted and silently discarded.
   */
  async create(
    payload: CreateAcademicUnitPayload
  ): Promise<{ data: AcademicUnit }> {
    const [res, typesRes] = await Promise.all([
      apiClient.post<{ data: WireAcademicUnit }>(
        `${BASE}/units`,
        {
          name: payload.name,
          typeCode: payload.typeCode,
          parentId: payload.parentId ?? null,
        },
        AUTH
      ),
      unitTypesApi.list(),
    ])

    const typeIdByCode = new Map(
      typesRes.data.map((type) => [type.code, type.id] as const)
    )

    // A node cannot have children in the instant it is created.
    return { data: mapUnit(res.data, typeIdByCode, new Map()) }
  },
}

// ── Query keys ──────────────────────────────

export const academicStructureKeys = {
  unitTypes: {
    all: ["academic-structure", "unit-types"] as const,
    list: () => [...academicStructureKeys.unitTypes.all, "list"] as const,
  },
  units: {
    all: ["academic-structure", "units"] as const,
    list: (params?: { parentId?: number; rootsOnly?: boolean }) =>
      [...academicStructureKeys.units.all, "list", params] as const,
  },
}

// ── Query options ───────────────────────────

export const academicStructureQueryOptions = {
  unitTypes: {
    list: () =>
      createApiQueryOptions({
        queryKey: academicStructureKeys.unitTypes.list(),
        queryFn: () => unitTypesApi.list(),
      }),
  },
  units: {
    list: (params?: { parentId?: number; rootsOnly?: boolean }) =>
      createApiQueryOptions({
        queryKey: academicStructureKeys.units.list(params),
        queryFn: () => academicUnitsApi.list(params),
      }),
  },
}

// ── Mutation options ──────────────────────────

export const academicStructureMutationOptions = {
  createUnit: () =>
    createApiMutationOptions<{ data: AcademicUnit }, CreateAcademicUnitPayload>(
      {
        mutationKey: [...academicStructureKeys.units.all, "create"],
        mutationFn: (payload) => academicUnitsApi.create(payload),
      }
    ),
}

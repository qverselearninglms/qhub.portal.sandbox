import { beforeEach, describe, expect, it, vi } from "vitest"

type Options = {
  mutationFn: (vars: unknown) => unknown
  onSuccess: (answer: unknown, vars: { tenantId: number }) => void
}

type QueryOptions = {
  queryKey: readonly unknown[]
  queryFn: () => unknown
  enabled: boolean
}

let captured: Options | null = null
const invalidated: unknown[][] = []

/**
 * React-query is MOCKED AND KEPT, not thrown away.
 *
 * A `useMutation` whose options vanish compiles the success arm and makes it
 * unreachable from any test: the whole decision below — which lists an act
 * refreshes — could be deleted with the suite still green. The options are
 * captured and driven by hand, the pattern SecretsCard.test.ts already uses.
 */
vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: QueryOptions) => options,
  useMutation: (options: Options) => {
    captured = options
    return { mutate: vi.fn(), isPending: false, error: null }
  },
  useQueryClient: () => ({
    invalidateQueries: ({ queryKey }: { queryKey: readonly unknown[] }) => {
      invalidated.push([...queryKey])
    },
  }),
}))

const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get, post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

import {
  useDeleteDiscountCode,
  useGrantWaiver,
  useIssueDiscountCode,
  useRemoveWaiver,
  useSwitchDiscountCode,
  useTenantAdjustmentLog,
} from "@/modules/platform-adjustments/hooks/use-platform-adjustments"
import { platformAdjustmentKeys } from "@/modules/platform-adjustments/services/platform-adjustments.service"

const WAIVERS = [...platformAdjustmentKeys.waivers(7)]
const CODES = [...platformAdjustmentKeys.discountCodes(7)]
const LOG = [...platformAdjustmentKeys.log(7)]

beforeEach(() => {
  captured = null
  invalidated.length = 0
  get.mockReset()
})

function succeed(): void {
  expect(captured, "the mutation never reached useMutation").not.toBeNull()
  captured?.onSuccess(undefined, { tenantId: 7 })
}

describe("§ what an adjustment refreshes", () => {
  /**
   * EVERY ACT REFRESHES THE LOG, and this is why the five cases below are
   * five and not one: all five write a row under one of the six actions
   * `AdjustmentLogSentences::ACTIONS` names, so an act that refreshed only
   * its own list would leave the log card one act behind — which on a
   * surface showing both reads as "the act was not recorded".
   */
  it.each([
    ["granting a waiver", useGrantWaiver, WAIVERS],
    ["removing a waiver", useRemoveWaiver, WAIVERS],
    ["issuing a code", useIssueDiscountCode, CODES],
    ["switching a code", useSwitchDiscountCode, CODES],
    ["deleting a code", useDeleteDiscountCode, CODES],
  ])("refreshes its own list and the log after %s", (_name, hook, own) => {
    hook()
    succeed()

    expect(invalidated).toContainEqual(own)
    expect(invalidated).toContainEqual(LOG)
  })

  /**
   * AND NOTHING ELSE. The two lists are separate endpoints, and the fee
   * types and the admission list are reads no act here can change —
   * invalidating the module's `all` key would refetch all four on every
   * press.
   *
   * Asserted as the LENGTH rather than as four absences: a key added later
   * would slip past a list of things to look for.
   */
  it("refreshes those two and no third thing", () => {
    useGrantWaiver()
    succeed()

    expect(invalidated).toEqual([WAIVERS, LOG])
  })

  /**
   * The log's own key is DISTINCT from the two lists', which the three
   * assertions above all rest on: were `log` to collide with `waivers`,
   * each of them would pass while the log never refreshed at all.
   */
  it("gives the log a key of its own", () => {
    expect(LOG).not.toEqual(WAIVERS)
    expect(LOG).not.toEqual(CODES)
    expect([...platformAdjustmentKeys.log(8)]).not.toEqual(LOG)
  })
})

describe("§ the log read", () => {
  it("asks the school's own route and holds back without a school", () => {
    const live = useTenantAdjustmentLog(7) as unknown as QueryOptions

    expect([...live.queryKey]).toEqual(LOG)
    expect(live.enabled).toBe(true)

    get.mockResolvedValue({ data: [], meta: {} })
    void live.queryFn()

    expect(get).toHaveBeenCalledWith("/platform/tenants/7/adjustment-log", {
      access_token: true,
    })

    const unknownSchool = useTenantAdjustmentLog(
      Number.NaN
    ) as unknown as QueryOptions

    expect(unknownSchool.enabled).toBe(false)
  })
})

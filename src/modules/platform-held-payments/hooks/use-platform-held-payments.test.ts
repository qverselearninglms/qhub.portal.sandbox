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
 * React-query is MOCKED AND KEPT. A `useMutation` whose options vanish
 * compiles the success arm and makes it unreachable — and the success arm is
 * the whole of what this hook decides.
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
  default: { get, post: vi.fn() },
}))

import {
  useHeldPayments,
  useMarkHeldRefunded,
} from "@/modules/platform-held-payments/hooks/use-platform-held-payments"
import { platformHeldPaymentKeys } from "@/modules/platform-held-payments/services/platform-held-payments.service"

const QUEUE = [...platformHeldPaymentKeys.queue(7)]

beforeEach(() => {
  captured = null
  invalidated.length = 0
  get.mockReset()
})

describe("§ what marking one refunded does to the queue", () => {
  /**
   * THE ROW LEAVES THE QUEUE, which is why this is not merely a refresh:
   * the payment moves to REFUNDED, a payment that is not PENDING is not
   * held, so the server stops returning it at all. A hook that patched the
   * row in place — or did nothing — would leave a hold on screen that no
   * longer exists, and pressing it again earns a 409.
   */
  it("invalidates that school's queue", () => {
    useMarkHeldRefunded()

    expect(captured, "the mutation never reached useMutation").not.toBeNull()
    captured?.onSuccess(undefined, { tenantId: 7 })

    expect(invalidated).toEqual([QUEUE])
  })

  it("invalidates that school's queue and no other", () => {
    useMarkHeldRefunded()
    captured?.onSuccess(undefined, { tenantId: 7 })

    expect(invalidated).not.toContainEqual([
      ...platformHeldPaymentKeys.queue(8),
    ])
  })
})

describe("§ the queue read", () => {
  it("asks the school's own route and holds back without a school", () => {
    const live = useHeldPayments(7) as unknown as QueryOptions

    expect([...live.queryKey]).toEqual(QUEUE)
    expect(live.enabled).toBe(true)

    get.mockResolvedValue({ data: [], meta: {} })
    void live.queryFn()

    expect(get).toHaveBeenCalledWith("/platform/tenants/7/held-payments", {
      access_token: true,
    })

    const unknownSchool = useHeldPayments(Number.NaN) as unknown as QueryOptions

    expect(unknownSchool.enabled).toBe(false)
  })
})

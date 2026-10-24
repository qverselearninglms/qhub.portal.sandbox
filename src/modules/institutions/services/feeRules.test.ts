import { describe, expect, it, vi } from "vitest"

/**
 * THE UNIT ASYMMETRY IS WHAT THIS FILE EXISTS FOR.
 *
 * A rule's amount goes out as `amountMinor` — KOBO, an integer. The fee's own
 * amount, on the same card, in the same editor, goes out as `amount` — NAIRA.
 * Sending naira to `amountMinor` prices a cohort at a hundredth of the
 * intended rate and NOTHING refuses it, because 15000 is a valid integer.
 *
 * The addresses are pinned for the same reason they are on the contract
 * client: move-up is a POST to a verb and remove is a DELETE to the same path
 * without it, so a client that confused them would compile and run.
 */

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import apiClient from "@/lib/clients/apiClient"

import { feeRulesKey, feeRulesPath, feeRulesService } from "./feeRules"

const get = apiClient.get as unknown as ReturnType<typeof vi.fn>
const post = apiClient.post as unknown as ReturnType<typeof vi.fn>
const patch = apiClient.patch as unknown as ReturnType<typeof vi.fn>
const del = apiClient.delete as unknown as ReturnType<typeof vi.fn>

const LADDER = "/platform/tenants/7/fee-contract/fees/3/rules"

describe("feeRules addresses", () => {
  it("builds the ladder path under the fee, not under the tenant", () => {
    expect(feeRulesPath(7, 3)).toBe(LADDER)
  })

  it("reads the ladder", async () => {
    get.mockResolvedValueOnce({ data: { rules: [] } })

    await feeRulesService.read(7, 3)

    expect(get.mock.calls.at(-1)?.[0]).toBe(LADDER)
  })

  it("posts a new rule to the ladder collection", async () => {
    post.mockResolvedValueOnce({ data: { id: 9 } })

    await feeRulesService.add(7, 3, "level")

    expect(post.mock.calls.at(-1)?.[0]).toBe(LADDER)
  })

  it("patches a rule at its own id", async () => {
    patch.mockResolvedValueOnce({ data: { id: 9 } })

    await feeRulesService.edit(7, 3, 9, { amountMinor: 1 })

    expect(patch.mock.calls.at(-1)?.[0]).toBe(`${LADDER}/9`)
  })

  /**
   * Remove and move-up address the SAME rule by different verbs, and move-up
   * is a POST to a sub-path. A client that sent the move to the rule's own
   * path would delete it.
   */
  it("separates remove from move-up", async () => {
    del.mockResolvedValueOnce({ data: { removed: true, rules: [] } })
    await feeRulesService.remove(7, 3, 9)
    const removeUrl = del.mock.calls.at(-1)?.[0]

    post.mockResolvedValueOnce({ data: { rules: [] } })
    await feeRulesService.moveUp(7, 3, 9)
    const moveUrl = post.mock.calls.at(-1)?.[0]

    expect(removeUrl).toBe(`${LADDER}/9`)
    expect(moveUrl).toBe(`${LADDER}/9/move-up`)
    expect(moveUrl).not.toBe(removeUrl)
  })

  it("sends no body on the move, which the API takes from the route", async () => {
    post.mockResolvedValueOnce({ data: { rules: [] } })

    await feeRulesService.moveUp(7, 3, 9)

    expect(post.mock.calls.at(-1)?.[1]).toBeUndefined()
  })
})

describe("feeRules bodies", () => {
  /**
   * The create body carries ONLY a dimension. The API's create request
   * validates `dimension` and nothing else — the server seeds the value from
   * the school's catalogue and the amount from the fee's own rate, so adding a
   * rule changes nothing anybody pays until it is edited.
   */
  it("adds a rule with a dimension and nothing else", async () => {
    post.mockResolvedValueOnce({ data: { id: 9 } })

    await feeRulesService.add(7, 3, "faculty")

    expect(post.mock.calls.at(-1)?.[1]).toEqual({ dimension: "faculty" })
  })

  it("sends the rule amount as amountMinor, in kobo", async () => {
    patch.mockResolvedValueOnce({ data: { id: 9 } })

    await feeRulesService.edit(7, 3, 9, { amountMinor: 1500000 })

    const sent = patch.mock.calls.at(-1)?.[1] as Record<string, unknown>

    expect(sent).toEqual({ amountMinor: 1500000 })

    /*
     * NOT `amount`, which is the FEE's field and is naira. The two live on one
     * card and a body carrying the wrong one is skipped by `sometimes` without
     * complaint — so the rule would keep its old rate and the write would
     * answer 200.
     */
    expect(sent).not.toHaveProperty("amount")
  })

  it("passes a dimension change through for the server to reset the value", async () => {
    patch.mockResolvedValueOnce({ data: { id: 9, value: "Science" } })

    await feeRulesService.edit(7, 3, 9, { dimension: "faculty" })

    // No value sent: changing the dimension resets it server-side, to the
    // school's first value for the new one. A value sent alongside would be
    // ignored, and guessing one here would put the wrong vocabulary on the row.
    expect(patch.mock.calls.at(-1)?.[1]).toEqual({ dimension: "faculty" })
  })
})

describe("feeRules cache key", () => {
  it("is keyed per fee, not just per tenant", () => {
    expect(feeRulesKey(7, 3)).not.toEqual(feeRulesKey(7, 4))
    expect(feeRulesKey(7, 3)).not.toEqual(feeRulesKey(8, 3))
  })

  it("is a different key from the contract card's", () => {
    expect(feeRulesKey(7, 3)[0]).not.toBe("platform-fee-contract")
  })
})

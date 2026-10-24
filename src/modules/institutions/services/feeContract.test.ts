import { describe, expect, it, vi } from "vitest"

/**
 * THE ADDRESSES AND THE UNITS OF THE FEE-CONTRACT CLIENT.
 *
 * What is pinned here is what a test can pin without a server: the address
 * each verb posts to, that the envelope is unwrapped, and that a write sends
 * the API's INPUT names rather than the read shape's names.
 *
 * THAT LAST ONE IS THE REASON THIS FILE EXISTS. The read serves
 * `revenueOwner`, `allowsWaivers`, `raisedWhen`; the write takes `owner`,
 * `waivers`, `trigger`. The request classes validate with `sometimes` rules,
 * which SKIP an absent key rather than refusing it — so a write built from
 * the read's names would answer 200 and change nothing, with no error
 * anywhere. A client that round-trips its own read shape is the natural
 * mistake, and nothing but this test notices it.
 */

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import apiClient from "@/lib/clients/apiClient"

import {
  feeContractKey,
  feeContractPath,
  feeContractService,
  type FeeDraftWrite,
} from "./feeContract"

const get = apiClient.get as unknown as ReturnType<typeof vi.fn>
const post = apiClient.post as unknown as ReturnType<typeof vi.fn>
const patch = apiClient.patch as unknown as ReturnType<typeof vi.fn>
const del = apiClient.delete as unknown as ReturnType<typeof vi.fn>

describe("feeContract addresses", () => {
  it("reads the contract on the tenant's own platform route", async () => {
    get.mockResolvedValueOnce({ data: { liveVersion: 0 } })

    await feeContractService.read(7)

    expect(get.mock.calls.at(-1)?.[0]).toBe("/platform/tenants/7/fee-contract")
  })

  it("posts a new fee to the fees collection", async () => {
    post.mockResolvedValueOnce({ data: { feeTypeId: 3 } })

    await feeContractService.addFee(7, { name: "Registration fee" })

    expect(post.mock.calls.at(-1)?.[0]).toBe(
      "/platform/tenants/7/fee-contract/fees"
    )
  })

  it("patches a fee at its own id, not the collection", async () => {
    patch.mockResolvedValueOnce({ data: { feeTypeId: 3 } })

    await feeContractService.editFee(7, 3, { amount: 25000 })

    expect(patch.mock.calls.at(-1)?.[0]).toBe(
      "/platform/tenants/7/fee-contract/fees/3"
    )
  })

  it("deletes a fee at its own id", async () => {
    del.mockResolvedValueOnce({ data: { id: 3, deleted: true } })

    await feeContractService.removeFee(7, 3)

    expect(del.mock.calls.at(-1)?.[0]).toBe(
      "/platform/tenants/7/fee-contract/fees/3"
    )
  })

  /**
   * Save draft and Publish are DIFFERENT ROUTES, and both are POSTs — so a
   * client that confused them would compile, run, and freeze a version when
   * the operator pressed Save draft.
   */
  it("separates Save draft from Publish", async () => {
    post.mockResolvedValueOnce({
      data: { draftSavedAt: "2026-10-24T09:12:00Z" },
    })
    await feeContractService.saveDraft(7)
    const draftUrl = post.mock.calls.at(-1)?.[0]

    post.mockResolvedValueOnce({ data: { version: 1 } })
    await feeContractService.publish(7)
    const publishUrl = post.mock.calls.at(-1)?.[0]

    expect(draftUrl).toBe("/platform/tenants/7/fee-contract/draft")
    expect(publishUrl).toBe("/platform/tenants/7/fee-contract/versions")
    expect(draftUrl).not.toBe(publishUrl)
  })

  it("sends no body on the two verbs the API takes from the route", async () => {
    post.mockResolvedValueOnce({ data: { draftSavedAt: null } })
    await feeContractService.saveDraft(7)
    expect(post.mock.calls.at(-1)?.[1]).toBeUndefined()

    post.mockResolvedValueOnce({ data: { version: 2 } })
    await feeContractService.publish(7)
    expect(post.mock.calls.at(-1)?.[1]).toBeUndefined()
  })
})

describe("feeContract write names", () => {
  /**
   * The write sends the API's input names. Asserted by sending a body that
   * uses them and checking it arrives UNTRANSLATED — the client is a
   * passthrough, so the type is what enforces the names, and this pins that
   * nothing in the client quietly renames them on the way out.
   */
  it("passes the input names through without renaming them", async () => {
    patch.mockResolvedValueOnce({ data: { feeTypeId: 3 } })

    const body: FeeDraftWrite = {
      owner: "SCHOOL",
      landsWith: "QVERSE",
      commissionBps: 1000,
      waivers: true,
      trigger: "ON_REGISTRATION",
    }

    await feeContractService.editFee(7, 3, body)

    const sent = patch.mock.calls.at(-1)?.[1] as Record<string, unknown>

    expect(sent).toEqual(body)

    // And the read shape's names are NOT what goes out. A body carrying these
    // would be skipped by every `sometimes` rule and change nothing.
    for (const readName of [
      "revenueOwner",
      "allowsWaivers",
      "raisedWhen",
      "allowsInstalments",
    ]) {
      expect(sent).not.toHaveProperty(readName)
    }
  })

  /**
   * `pricingMode` is the one write key with no counterpart on the tenant
   * host, and it is the key that decides whether a fee's rule ladder is
   * consulted at all. Pinned by name because a rename would be silent: the
   * API validates it with `sometimes`, so a misspelled key is skipped rather
   * than refused, and the fee would stay flat while the pane showed
   * "Varies by student".
   */
  it("sends the pricing mode under the name the API validates", async () => {
    patch.mockResolvedValueOnce({ data: { feeTypeId: 3 } })

    await feeContractService.editFee(7, 3, { pricingMode: "rules" })

    expect(patch.mock.calls.at(-1)?.[1]).toEqual({ pricingMode: "rules" })
  })

  it("keeps commission in basis points, where ten percent is 1000", async () => {
    patch.mockResolvedValueOnce({ data: { feeTypeId: 3 } })

    await feeContractService.editFee(7, 3, { commissionBps: 1000 })

    expect((patch.mock.calls.at(-1)?.[1] as FeeDraftWrite).commissionBps).toBe(
      1000
    )
  })
})

describe("feeContract cache key", () => {
  it("carries the tenant, so two institutions cannot answer each other", () => {
    expect(feeContractKey(7)).not.toEqual(feeContractKey(8))
    expect(feeContractKey(7)).toContain(7)
  })

  it("builds the path from the tenant it was given", () => {
    expect(feeContractPath(42)).toBe("/platform/tenants/42/fee-contract")
  })
})

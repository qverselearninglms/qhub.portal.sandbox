import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it, vi } from "vitest"

/**
 * What the resident's own client asks for, and — the half that matters — what
 * it cannot ask for.
 *
 * SELF-SCOPE IS THE API'S, PROVED OVER THE SERIALIZED BYTES, and this suite's
 * job is to show the client does not DEFEAT it. Two ways it could: by sending
 * an owner identifier it read from somewhere other than the session, and by
 * keying a cache entry on an identity so that one student's answer could be
 * served to another. So every path is asserted to carry no identifier, every
 * query key is asserted to be identity-free, and the file is asserted to
 * contain no staff path at all — a student shell that cannot address
 * `/accommodation/halls` cannot be talked into it.
 */

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import apiClient from "@/lib/clients/apiClient"

import {
  myAccommodationApi,
  myAccommodationKeys,
  myAccommodationQueryOptions,
} from "./myAccommodationApi"

const get = apiClient.get as unknown as ReturnType<typeof vi.fn>
const post = apiClient.post as unknown as ReturnType<typeof vi.fn>

const lastGetPath = () => String(get.mock.calls.at(-1)?.[0])
const lastPost = () => post.mock.calls.at(-1)

const SOURCE = readFileSync(
  path.join(process.cwd(), "src/services/myAccommodationApi.ts"),
  "utf8"
)

describe("the reads", () => {
  it("each ask the /me path and send the bearer", () => {
    get.mockResolvedValue({ data: { application: null } })
    void myAccommodationApi.application()
    expect(lastGetPath()).toBe("/accommodation/me/application")
    expect(get.mock.calls.at(-1)?.[1]).toEqual({ access_token: true })

    get.mockResolvedValue({ data: { residency: null } })
    void myAccommodationApi.residency()
    expect(lastGetPath()).toBe("/accommodation/me/residency")

    get.mockResolvedValue({ data: [] })
    void myAccommodationApi.repairs()
    expect(lastGetPath()).toBe("/accommodation/me/maintenance")

    get.mockResolvedValue({ data: [], meta: { hasPendingRequest: false } })
    void myAccommodationApi.requests()
    expect(lastGetPath()).toBe("/accommodation/me/requests")
  })

  it("reads the one-at-a-time gate from the server's meta, not from the page", async () => {
    get.mockResolvedValue({
      data: [{ id: 1, status: "APPROVED" }],
      meta: { hasPendingRequest: true },
    })

    const answer = await myAccommodationApi.requests()

    // The rows say APPROVED and the meta says one is pending. The meta wins,
    // because a list that is ever paged cannot be counted from a page.
    expect(answer.hasPendingRequest).toBe(true)
  })

  it("treats a null application and a null residency as answers, not faults", async () => {
    get.mockResolvedValue({ data: { application: null } })
    await expect(myAccommodationApi.application()).resolves.toBeNull()

    get.mockResolvedValue({ data: { residency: null } })
    await expect(myAccommodationApi.residency()).resolves.toBeNull()
  })
})

describe("the acts", () => {
  it("post the resident's own paths", () => {
    post.mockResolvedValue({ data: { residency: null, repair: null } })
    void myAccommodationApi.recordCondition(["Wardrobe"])
    expect(lastPost()?.[0]).toBe("/accommodation/me/residency/condition")
    expect(lastPost()?.[1]).toEqual({ faultyItems: ["Wardrobe"] })

    post.mockResolvedValue({ data: {} })
    void myAccommodationApi.reportRepair({
      category: "Plumbing",
      urgency: "NORMAL",
      description: "The tap leaks",
      mayEnter: true,
    })
    expect(lastPost()?.[0]).toBe("/accommodation/me/maintenance")

    void myAccommodationApi.requestRoomChange({
      reason: "My roommate plays music all night",
      preferredHallId: null,
    })
    expect(lastPost()?.[0]).toBe("/accommodation/me/requests/room-change")

    void myAccommodationApi.requestCheckOut({
      reason: "Graduating",
      leavingOn: "30 Nov 2026",
    })
    expect(lastPost()?.[0]).toBe("/accommodation/me/requests/check-out")

    void myAccommodationApi.giveUpBed()
    expect(lastPost()?.[0]).toBe("/accommodation/me/bed/give-up")

    void myAccommodationApi.acceptOffer("CARD")
    expect(lastPost()?.[0]).toBe("/accommodation/me/offer/accept")
    expect(lastPost()?.[1]).toEqual({ method: "CARD" })

    void myAccommodationApi.declineOffer()
    expect(lastPost()?.[0]).toBe("/accommodation/me/offer/decline")

    void myAccommodationApi.rejoinWaitlist()
    expect(lastPost()?.[0]).toBe("/accommodation/me/waitlist/rejoin")
  })

  it("names a repair by its id, which is the only id in this tree", () => {
    post.mockResolvedValue({ data: {} })

    void myAccommodationApi.confirmRepair(41)
    expect(lastPost()?.[0]).toBe("/accommodation/me/maintenance/41/confirm")

    void myAccommodationApi.reopenRepair(41)
    expect(lastPost()?.[0]).toBe("/accommodation/me/maintenance/41/reopen")
  })

  it("sends an empty list to confirm a room, which is how one call serves both", () => {
    post.mockResolvedValue({ data: { residency: null, repair: null } })

    void myAccommodationApi.recordCondition([])

    expect(lastPost()?.[1]).toEqual({ faultyItems: [] })
  })
})

describe("self-scope is not defeated here", () => {
  it("keys no cache entry on an identity", () => {
    expect(myAccommodationKeys.application).toEqual([
      "my-accommodation",
      "application",
    ])
    expect(myAccommodationKeys.residency).toEqual([
      "my-accommodation",
      "residency",
    ])
    expect(myAccommodationKeys.repairs).toEqual(["my-accommodation", "repairs"])
    expect(myAccommodationKeys.requests).toEqual([
      "my-accommodation",
      "requests",
    ])
  })

  it("takes no argument on any of the four reads", () => {
    expect(myAccommodationQueryOptions.application).toHaveLength(0)
    expect(myAccommodationQueryOptions.residency).toHaveLength(0)
    expect(myAccommodationQueryOptions.repairs).toHaveLength(0)
    expect(myAccommodationQueryOptions.requests).toHaveLength(0)
  })

  it("names no student, user or matric parameter anywhere in the file", () => {
    // The guard is structural on the server — there is no id in any of these
    // paths to change. This asserts the client has not added one back.
    expect(SOURCE).not.toMatch(/studentId\s*[:=]/)
    expect(SOURCE).not.toMatch(/userId\s*[:=]/)
    expect(SOURCE).not.toMatch(/matric\s*:/)
  })

  it("contains no staff path, so the student shell cannot reach one", () => {
    for (const staff of [
      "/accommodation/halls",
      "/accommodation/beds",
      "/accommodation/residents",
      "/accommodation/requests",
      "/accommodation/maintenance",
      "/accommodation/cycles",
      "/accommodation/charges",
      "/accommodation/damage-prices",
      "/accommodation/applications",
    ]) {
      expect(SOURCE).not.toContain(`"${staff}`)
      expect(SOURCE).not.toContain(`\`${staff}`)
    }
  })

  it("addresses every endpoint under the /me prefix", () => {
    const paths = [...SOURCE.matchAll(/\$\{BASE\}(\/[^`$]*)/g)].map(
      (match) => match[1]
    )

    expect(paths.length).toBeGreaterThanOrEqual(12)
    expect(paths.every((p) => p.startsWith("/me/"))).toBe(true)
  })
})

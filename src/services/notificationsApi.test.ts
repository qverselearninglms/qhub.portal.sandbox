import { describe, expect, it, vi } from "vitest"

/**
 * What the bell's own request asks for.
 *
 * README ruling E: the bell shows the IN_APP channel only. The other three
 * channels leave a row behind as a delivery record — an email that was
 * posted, an SMS that failed for want of a provider — and none of them is
 * something a reader can open, so none can ever become READ. Listed, they lit
 * the bell permanently and inflated an Announcements badge that no amount of
 * reading could clear.
 *
 * The server holds the same rule, which is where it has to be held. This file
 * pins the other half: the request says what the screen is asking for, so a
 * server that one day served every channel again would not quietly refill
 * this list.
 */

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), patch: vi.fn() },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import apiClient from "@/lib/clients/apiClient"

import { notificationsApi, notificationsQueryOptions } from "./notificationsApi"

const get = apiClient.get as unknown as ReturnType<typeof vi.fn>

/** The options object the last GET was made with. */
function lastGet(): { params?: Record<string, unknown> } {
  const call = get.mock.calls.at(-1) as [
    string,
    { params?: Record<string, unknown> },
  ]

  return call[1]
}

describe("notificationsApi.list", () => {
  it("asks for the IN_APP channel and nothing else", () => {
    void notificationsApi.list()

    expect(get.mock.calls.at(-1)?.[0]).toBe("/notifications")
    expect(lastGet().params).toMatchObject({ channel: "IN_APP" })
  })

  it("still carries the caller's own limit", () => {
    void notificationsApi.list(5)

    expect(lastGet().params).toMatchObject({ limit: 5, channel: "IN_APP" })
  })

  it("asks the same way through the query options the pages use", () => {
    void notificationsQueryOptions.mine(20).queryFn()

    expect(lastGet().params).toMatchObject({ limit: 20, channel: "IN_APP" })
  })
})

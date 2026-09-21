import { describe, expect, it, vi } from "vitest"

/**
 * The receipt nobody presses.
 *
 * README ruling E: an announcement is read by being opened. There is no "mark
 * read" control on any surface, so the only thing that can post this is the
 * screen that drew the announcement — and the one thing that could clear the
 * Announcements badge before it existed was "Mark all read", which clears
 * notices the reader has never seen.
 *
 * What is pinned here is the address and the shape of the answer: a POST to
 * the announcement's own id under `/content/announcements`, answering with
 * how many notification rows it moved. `/notifications/{id}/read` is a
 * different endpoint against a different id, and posting one for the other
 * would mark whichever notification happened to share that number.
 */

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import apiClient from "@/lib/clients/apiClient"

import { announcementsApi } from "./announcementsApi"

const post = apiClient.post as unknown as ReturnType<typeof vi.fn>

describe("announcementsApi.read", () => {
  it("posts the open against the announcement's own id", async () => {
    post.mockResolvedValueOnce({ data: { id: 41, notificationsRead: 2 } })

    await announcementsApi.read(41)

    expect(post.mock.calls.at(-1)?.[0]).toBe("/content/announcements/41/read")
  })

  it("unwraps the envelope, so a caller sees what it moved", async () => {
    post.mockResolvedValueOnce({ data: { id: 41, notificationsRead: 2 } })

    await expect(announcementsApi.read(41)).resolves.toEqual({
      id: 41,
      notificationsRead: 2,
    })
  })

  it("is not the platform notice's dismiss, which is a different list", async () => {
    // Ruling E gives a platform notice a quiet ✕ and no read receipt. The two
    // controls sit on rows of the same feed, so the one thing that must never
    // drift is which endpoint each reaches.
    post.mockResolvedValueOnce(undefined)

    await announcementsApi.dismissNotice(41)

    expect(post.mock.calls.at(-1)?.[0]).toBe("/platform-notices/41/read")
  })
})

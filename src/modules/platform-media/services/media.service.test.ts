import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The media library's page reaches the wire.
 *
 * The server paginates (Laravel reads `page` off the query string), so a list
 * call that drops the page serves page one forever and nothing past the first
 * eight items can be reached.
 */
const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({ default: { get } }))

import { mediaService } from "@/modules/platform-media/services/media.service"

describe("mediaService.list", () => {
  beforeEach(() => {
    get.mockReset()
    get.mockResolvedValue({ data: [], meta: {} })
  })

  it("sends the page it is asked for", async () => {
    await mediaService.list({ institution: "", perPage: 8, page: 2 })

    expect(get).toHaveBeenCalledWith("/platform/media", {
      access_token: true,
      params: { institution: "", perPage: 8, page: 2 },
    })
  })

  it("sends it alongside the filters", async () => {
    await mediaService.list({
      institution: 4,
      search: "GST 103",
      perPage: 8,
      page: 3,
    })

    expect(get).toHaveBeenCalledWith("/platform/media", {
      access_token: true,
      params: { institution: 4, search: "GST 103", perPage: 8, page: 3 },
    })
  })
})

import { readFileSync } from "node:fs"
import path from "node:path"

import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The two notification sizes, which are not the same number.
 *
 * The full page is a console table and takes the console's smallest page size,
 * 8 of 8 / 16 / 32. The bell shows the latest 14 by its own ruling. They are
 * different routes with different parameters, and the way this goes wrong is
 * somebody lowering the page and taking the dropdown down with it — so both are
 * pinned here, in one file, on purpose.
 */
const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({ default: { get } }))

import {
  NOTIFICATIONS_PAGE_SIZE,
  platformNotificationsService,
} from "@/modules/platform-notifications/services/platform-notifications.service"

/** The request the service just sent, split into path and query. */
function sent(): URL {
  const url = get.mock.calls[0]?.[0] as string | undefined
  expect(url, "the service sent no request").toBeTypeOf("string")

  return new URL(url as string, "https://console.test")
}

const HOOKS = readFileSync(
  path.join(
    process.cwd(),
    "src/modules/platform-notifications/hooks/use-platform-notifications.ts"
  ),
  "utf8"
)

describe("the notifications page's size", () => {
  beforeEach(() => {
    get.mockReset()
    get.mockResolvedValue({
      data: [],
      meta: {
        total: 0,
        perPage: 8,
        currentPage: 1,
        lastPage: 1,
        unread: 0,
      },
    })
  })

  it("is eight — the smallest size the console's pager offers", () => {
    expect(NOTIFICATIONS_PAGE_SIZE).toBe(8)
  })

  it("is sent on the request rather than left to the endpoint", async () => {
    await platformNotificationsService.page({ kind: "all", page: 1 })

    const url = sent()

    expect(url.pathname).toBe("/platform/notifications/all")
    expect(url.searchParams.get("perPage")).toBe("8")
  })

  it("sends the size the caller asked for when there is one", async () => {
    await platformNotificationsService.page({ kind: "all", perPage: 32 })

    expect(sent().searchParams.get("perPage")).toBe("32")
  })
})

describe("the bell, which is not sized from the page", () => {
  beforeEach(() => {
    get.mockReset()
    get.mockResolvedValue({ unread: 0, data: [] })
  })

  it("asks a different route for its own fourteen", async () => {
    await platformNotificationsService.feed()

    const url = sent()

    expect(url.pathname).toBe("/platform/notifications")
    expect(url.searchParams.get("limit")).toBe("14")

    // The page's parameter has no business on this route.
    expect(url.searchParams.get("perPage")).toBeNull()
  })

  it("is asked for fourteen by the hook that polls it", () => {
    expect(HOOKS).toContain("platformNotificationsService.feed(14)")
  })
})

import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it, vi } from "vitest"

/**
 * The console's notifications, as the canvas draws them.
 *
 * Two things here had drifted from the drawing in the same direction — the
 * console was deciding for itself what was worth showing. The bell's header
 * said nothing about how many were unread and had no way out but a click
 * elsewhere; the full page's tab strip was built from whatever had arrived,
 * so a quiet week silently removed tabs and "Mark all read" disappeared at
 * exactly the moment an operator would look for confirmation that there was
 * nothing left to read.
 *
 * The canvas draws a fixed strip of eight tabs (MI:6501) and a header and
 * footer that always say the same things (MI:284-288, MI:300-303). What this
 * file pins is the fixed part: order, completeness, and the sentences.
 */
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock("lucide-react", () => ({ Bell: () => null }))
// Cuts the query client and the API client out of the import graph: nothing
// below renders, so the hooks only need to exist.
vi.mock(
  "@/modules/platform-notifications/hooks/use-platform-notifications",
  () => ({
    useMarkAllNotificationsRead: () => ({ mutate: vi.fn(), isPending: false }),
    useMarkNotificationRead: () => ({ mutate: vi.fn(), isPending: false }),
    useNotificationCounts: () => ({ data: undefined }),
    useNotificationFeed: () => ({ data: undefined, isLoading: false }),
    useNotificationPage: () => ({ data: undefined, isLoading: false }),
  })
)

import {
  bellHeaderLabel,
  markAllReadHandler,
} from "@/modules/platform-notifications/components/NotificationBell"
import {
  NOTIFICATION_TABS,
  notificationsSubline,
  tabChips,
} from "@/modules/platform-notifications/components/NotificationsPage"
import {
  NOTIFICATION_KINDS,
  type NotificationKindCount,
} from "@/modules/platform-notifications/types"

/** A kind count as GET /platform/notifications/counts sends it. */
const count = (
  kind: NotificationKindCount["kind"],
  total: number,
  unread: number
): NotificationKindCount => ({ kind, total, unread })

describe("the full page's kind tabs", () => {
  it("draws the canvas's eight tabs in the canvas's order", () => {
    expect(tabChips([]).map((t) => t.label)).toEqual([
      "All",
      "Task",
      "Ticket",
      "Incident",
      "Billing",
      "User",
      "Report",
      "Tenant",
    ])
  })

  it("keeps that order when counts arrive in another one", () => {
    const shuffled = [
      count("tenant", 2, 1),
      count("billing", 9, 0),
      count("task", 4, 4),
    ]

    expect(tabChips(shuffled).map((t) => t.key)).toEqual([
      "all",
      "task",
      "ticket",
      "incident",
      "billing",
      "user",
      "report",
      "tenant",
    ])
  })

  it("is not the kind list's order — Task leads, not Ticket", () => {
    // The strip is its own order (MI:6501); mapping NOTIFICATION_KINDS would
    // put Ticket first, which is how it used to be built.
    expect(NOTIFICATION_TABS.map((t) => t.key).slice(1)).not.toEqual([
      ...NOTIFICATION_KINDS,
    ])
    expect(NOTIFICATION_TABS[1]).toEqual({ key: "task", label: "Task" })
  })

  it("still shows a kind with nothing in it", () => {
    const onlyTickets = [count("ticket", 6, 2)]
    const labels = tabChips(onlyTickets).map((t) => t.label)

    expect(labels).toHaveLength(8)
    expect(labels).toContain("Tenant")
    expect(tabChips(onlyTickets).find((t) => t.key === "tenant")).toEqual({
      key: "tenant",
      label: "Tenant",
      unread: 0,
    })
  })

  it("shows every tab before any counts have loaded", () => {
    expect(tabChips(undefined)).toHaveLength(8)
    expect(tabChips(undefined).every((t) => t.unread === 0)).toBe(true)
  })

  it("carries each kind's unread number, and their sum on All", () => {
    const counts = [
      count("ticket", 6, 2),
      count("incident", 3, 1),
      count("report", 4, 0),
    ]
    const chips = tabChips(counts)

    expect(chips.find((t) => t.key === "ticket")?.unread).toBe(2)
    expect(chips.find((t) => t.key === "incident")?.unread).toBe(1)
    expect(chips.find((t) => t.key === "report")?.unread).toBe(0)
    expect(chips[0]).toEqual({ key: "all", label: "All", unread: 3 })
  })
})

describe("what the page and the bell say", () => {
  it("counts the whole feed in the subline, not the page in hand", () => {
    expect(notificationsSubline({ total: 62, unread: 7 })).toBe(
      "62 notifications · 7 unread"
    )
  })

  it("says how many are unread in the bell's header", () => {
    expect(bellHeaderLabel(7)).toBe("7 unread")
    expect(bellHeaderLabel(1)).toBe("1 unread")
  })

  it("says so outright when nothing is unread", () => {
    expect(bellHeaderLabel(0)).toBe("All caught up")
  })
})

describe("Mark all read", () => {
  it("marks everything when something is unread", () => {
    const markAll = vi.fn()

    markAllReadHandler(3, markAll)()

    expect(markAll).toHaveBeenCalledTimes(1)
  })

  it("stays on the page but writes nothing when there is nothing to mark", () => {
    const markAll = vi.fn()

    markAllReadHandler(0, markAll)()

    expect(markAll).not.toHaveBeenCalled()
  })
})

describe("the drawn copy and controls", () => {
  const source = (file: string) =>
    readFileSync(
      path.resolve(
        process.cwd(),
        `src/modules/platform-notifications/components/${file}`
      ),
      "utf8"
    )

  const bell = source("NotificationBell.tsx")
  const page = source("NotificationsPage.tsx")

  it("states the feed's rules under the bell's list (MI:302)", () => {
    expect(bell).toContain(
      "Polled every 15s · never your own actions · visible to everyone."
    )
    expect(bell).toContain("View all notifications →")
  })

  it("gives the dropdown a close control (MI:288)", () => {
    expect(bell).toMatch(/aria-label="Close"[\s\S]*?setOpen\(false\)/)
    expect(bell).toContain("✕")
  })

  it("draws Mark all read whether or not anything is unread", () => {
    // The guard is in the handler, so neither surface may put the control
    // itself behind an unread count: nothing conditional stands between the
    // line that names the count and the button.
    const between = (code: string, from: string) =>
      code.slice(code.indexOf(from), code.indexOf("Mark all read"))

    expect(page).toMatch(/markAllReadHandler\(meta\?\.unread \?\? 0,/)
    expect(between(page, "notificationsSubline(meta)")).not.toContain("&&")

    expect(bell).toMatch(/markAllReadHandler\(unread,/)
    expect(between(bell, "bellHeaderLabel(unread)")).not.toContain("&&")
  })

  it("builds the tab strip from the fixed list, unfiltered", () => {
    expect(page).toMatch(/\{tabChips\(counts\)\.map\(/)
    expect(page).not.toMatch(/c\.total === 0/)
  })
})

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The announcement composer.
 *
 * What these pin is the difference between what the composer used to offer and
 * what the canvas draws: a TYPE segment that was really three severities, no
 * way to schedule anything at all, an "Expires" picker and a staff-digest
 * checkbox nobody drew, and a footer that announced a rule
 * ("Publishing delivers immediately and cannot be recalled from inboxes")
 * where the draft states a fact — how many institutions, how many learners,
 * and when.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
const { estate } = vi.hoisted(() => ({
  estate: {
    current: {
      institutions: [
        { id: 1, name: "Adeyemi College", students: 8320 },
        { id: 2, name: "Bells University", students: 2140 },
        { id: 3, name: "Crescent University", students: 940 },
      ],
      totals: { institutions: 118, students: 1_240_000 },
    } as unknown,
  },
}))

vi.mock("@/lib/clients/apiClient", () => ({ default: {} }))

vi.mock("@/modules/announcements/hooks/use-announcements", () => ({
  useAnnouncement: () => ({ data: undefined }),
  useCreateAnnouncement: () => ({ isPending: false, mutateAsync: vi.fn() }),
  usePublishAnnouncement: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useScheduleAnnouncement: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useSendAnnouncementNow: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useUpdateAnnouncement: () => ({ isPending: false, mutateAsync: vi.fn() }),
}))

vi.mock("@/modules/platform-observability/hooks/use-observability", () => ({
  useEstateOverview: () => ({ data: estate.current }),
}))

import {
  AnnouncementComposer,
  DELIVERY_SEGMENT,
  DOWS,
  SEND_TIMES,
  TYPE_SEGMENT,
  composerPayload,
  monthCells,
  monthLabel,
  monthSerial,
  previewSentence,
  submitLabel,
  type ComposerState,
} from "@/modules/announcements/components/AnnouncementComposer"
import type { Reach } from "@/modules/announcements/components/AudiencePicker"

const FLEET: Reach = { institutions: 118, learners: 1_240_000 }

function state(over: Partial<ComposerState> = {}): ComposerState {
  return {
    title: "September maintenance window",
    body: "QHub is read-only between 02:00 and 04:00 WAT on 14 Sep.",
    type: "MAINTENANCE",
    audience: "ALL",
    tenantIds: [],
    delivery: "instant",
    date: "",
    time: "09:00",
    ...over,
  }
}

const render = () =>
  renderToStaticMarkup(
    createElement(AnnouncementComposer, {
      open: true,
      onOpenChange: vi.fn(),
    })
  )

describe("the drawn controls", () => {
  it("offers the four TYPES, not the three severities it used to", () => {
    expect(TYPE_SEGMENT.map((o) => o.label)).toEqual([
      "General",
      "Maintenance",
      "Incident",
      "Feature",
    ])

    const html = render()

    for (const label of ["General", "Maintenance", "Incident", "Feature"]) {
      expect(html).toContain(`>${label}</button>`)
    }
    for (const severity of ["Information", "Warning", "Critical"]) {
      expect(html).not.toContain(`>${severity}</button>`)
    }
  })

  it("says who it reaches, and drops the controls nobody drew", () => {
    const html = render()

    expect(html).toContain(
      "Delivered to tenant admin consoles and their email digest."
    )
    expect(html).not.toContain("Also email each institution")
    expect(html).not.toContain("Expires")
    expect(html).not.toContain("Leave the expiry empty")
    expect(html).not.toContain("By programme type")
    expect(html).not.toContain(">Save as draft</button>")
    expect(html).not.toContain(
      "Publishing delivers immediately and cannot be recalled from inboxes."
    )
  })

  it("draws the audience segment and its fleet-wide tally", () => {
    const html = render()

    expect(html).toContain(">All institutions</button>")
    expect(html).toContain(">Select institutions</button>")
    expect(html).toContain(
      "Fleet-wide · 118 institutions · ~1.24M learners. The eight largest tenants are shown when targeting."
    )
  })

  it("keeps the calendar and the WAT chips behind the Schedule segment", () => {
    expect(DELIVERY_SEGMENT.map((o) => o.label)).toEqual([
      "Send instantly",
      "Schedule",
    ])

    const html = render()

    expect(html).not.toContain("TIME (WAT)")
    expect(html).not.toContain(
      "Scheduled sends can be edited or cancelled from the list until they go out."
    )
  })

  it("labels the button by how it is going out", () => {
    expect(submitLabel("instant")).toBe("Send announcement")
    expect(submitLabel("scheduled")).toBe("Schedule announcement")
    expect(render()).toContain(">Send announcement</button>")
  })

  it("offers the drawn send times, Monday-first weekdays", () => {
    expect([...SEND_TIMES]).toEqual([
      "02:00",
      "06:00",
      "09:00",
      "12:00",
      "15:00",
      "18:00",
      "21:00",
    ])
    expect([...DOWS]).toEqual(["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"])
  })
})

describe("the footer sentence", () => {
  it("says immediately when it is going now", () => {
    expect(previewSentence(state(), FLEET)).toBe(
      "Will reach 118 institutions · ~1.24M learners immediately."
    )
  })

  it("asks for a date once Schedule is picked and none is", () => {
    expect(previewSentence(state({ delivery: "scheduled" }), FLEET)).toBe(
      "Will reach 118 institutions · ~1.24M learners — pick a date."
    )
  })

  it("names the day and the WAT time once both are picked, day first", () => {
    expect(
      previewSentence(
        state({ delivery: "scheduled", date: "2026-09-01", time: "02:00" }),
        FLEET
      )
    ).toBe(
      "Will reach 118 institutions · ~1.24M learners on 1 Sep 2026 at 02:00 WAT."
    )
  })

  it("counts a targeted send in the institutions picked, without the ~", () => {
    expect(
      previewSentence(state({ audience: "SELECTED", tenantIds: [1, 2] }), {
        institutions: 2,
        learners: 10_460,
      })
    ).toBe("Will reach 2 institutions · 10.5k learners immediately.")
  })

  it("claims no tally the estate has not answered for", () => {
    expect(
      previewSentence(state(), { institutions: null, learners: null })
    ).toBe("Will reach — institutions · — learners immediately.")
  })
})

describe("the calendar", () => {
  const today = "2026-09-19"

  it("starts every month on a Monday and runs six weeks", () => {
    const cells = monthCells(monthSerial("2026-09-01"), today, "")

    expect(cells).toHaveLength(42)
    // 1 Sep 2026 is a Tuesday, so the grid opens on Monday 31 Aug.
    expect(cells[0]!.day).toBe("2026-08-31")
    expect(cells[0]!.inMonth).toBe(false)
    expect(cells[1]!.day).toBe("2026-09-01")
    expect(cells[1]!.n).toBe("1")
    expect(cells[1]!.inMonth).toBe(true)
  })

  it("disables every day before today and nothing after it", () => {
    const cells = monthCells(monthSerial(today), today, "")
    const past = cells.filter((c) => c.past).map((c) => c.day)

    expect(past.every((day) => day < today)).toBe(true)
    expect(past).toContain("2026-09-18")
    expect(cells.find((c) => c.day === today)?.past).toBe(false)
    expect(cells.find((c) => c.day === "2026-09-20")?.past).toBe(false)
  })

  it("marks the picked day and labels the month", () => {
    const cells = monthCells(monthSerial("2026-09-01"), today, "2026-09-24")

    expect(cells.filter((c) => c.selected).map((c) => c.day)).toEqual([
      "2026-09-24",
    ])
    expect(monthLabel(monthSerial("2026-09-01"))).toBe("Sep 2026")
    expect(monthLabel(monthSerial("2026-09-01") + 4)).toBe("Jan 2027")
  })
})

describe("editing a scheduled announcement", () => {
  const scheduled = {
    id: 7,
    title: "September maintenance window",
    body: "QHub is read-only between 02:00 and 04:00 WAT on 24 Sep.",
    severity: "WARNING" as const,
    type: "MAINTENANCE" as const,
    audience: "ALL" as const,
    audienceCategory: null,
    isPublished: false,
    isLive: false,
    isScheduled: true,
    isCancelled: false,
    scheduledFor: "2026-09-24T08:00:00.000Z",
    publishedAt: null,
    expiresAt: null,
    notifyStaff: false,
    notifiedCount: null,
    recipientCount: 118,
    author: null,
    createdAt: null,
  }

  /** Pinned, so the calendar's past is the same past on every machine. */
  function renderEditing(): string {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-09-19T10:00:00.000Z"))

    try {
      return renderToStaticMarkup(
        createElement(AnnouncementComposer, {
          open: true,
          editing: scheduled,
          onOpenChange: vi.fn(),
        })
      )
    } finally {
      vi.useRealTimers()
    }
  }

  it("opens on what was written, on the clock it was put on", () => {
    const html = renderEditing()

    expect(html).toContain('value="September maintenance window"')
    expect(html).toContain(
      "QHub is read-only between 02:00 and 04:00 WAT on 24 Sep."
    )
    expect(html).toContain(">Edit announcement</div>")
    expect(html).toContain(">Schedule announcement</button>")
    expect(html).toContain("Sep 2026")
    expect(html).toContain("TIME (WAT)")
    expect(html).toContain(
      "Scheduled sends can be edited or cancelled from the list until they go out."
    )
    // 08:00Z is 09:00 in Lagos, and that chip is the one lit.
    expect(html).toMatch(/aria-pressed="true"[^>]*>09:00</)
  })

  it("draws every day before today unclickable, and today on", () => {
    const days = [
      ...renderEditing().matchAll(
        /<button type="button"( disabled="")? aria-label="([^"]+)" aria-pressed="(true|false)"/g
      ),
    ].map(([, disabled, label, pressed]) => ({
      label,
      disabled: disabled !== undefined,
      pressed: pressed === "true",
    }))

    const on = (label: string) => days.find((d) => d.label === label)

    expect(on("31 Aug 2026")?.disabled).toBe(true)
    expect(on("18 Sep 2026")?.disabled).toBe(true)
    expect(on("19 Sep 2026")?.disabled).toBe(false)
    expect(on("24 Sep 2026")).toEqual({
      label: "24 Sep 2026",
      disabled: false,
      pressed: true,
    })
    expect(days.filter((d) => d.pressed)).toHaveLength(1)
  })
})

describe("what it would send", () => {
  it("sends the type, and the severity that type is shown in", () => {
    expect(composerPayload(state())?.draft).toEqual({
      title: "September maintenance window",
      body: "QHub is read-only between 02:00 and 04:00 WAT on 14 Sep.",
      severity: "WARNING",
      type: "MAINTENANCE",
      audience: "ALL",
    })

    expect(composerPayload(state({ type: "INCIDENT" }))?.draft.severity).toBe(
      "CRITICAL"
    )
    expect(composerPayload(state({ type: "FEATURE" }))?.draft.severity).toBe(
      "INFO"
    )
  })

  it("sends no schedule when it is going immediately", () => {
    expect(composerPayload(state())?.scheduledFor).toBeNull()
  })

  it("sends the instant the WAT wall clock names, not the browser's", () => {
    expect(
      composerPayload(
        state({ delivery: "scheduled", date: "2026-09-01", time: "02:00" })
      )?.scheduledFor
      // 02:00 in Lagos is 01:00Z, from any desk in the world.
    ).toBe("2026-09-01T01:00:00.000Z")
  })

  it("carries the picked institutions, and only when they are the audience", () => {
    expect(
      composerPayload(state({ audience: "SELECTED", tenantIds: [2, 3] }))?.draft
    ).toMatchObject({ audience: "SELECTED", tenantIds: [2, 3] })
    expect(composerPayload(state())?.draft).not.toHaveProperty("tenantIds")
  })

  it("sends nothing at all while the drawn button is dark", () => {
    expect(composerPayload(state({ title: "  " }))).toBeNull()
    expect(composerPayload(state({ body: "no" }))).toBeNull()
    expect(
      composerPayload(state({ audience: "SELECTED", tenantIds: [] }))
    ).toBeNull()
    expect(composerPayload(state({ delivery: "scheduled" }))).toBeNull()
    expect(
      composerPayload(
        state({ delivery: "scheduled", date: "2026-02-30", time: "09:00" })
      )
    ).toBeNull()
  })

  it("sends no expiry and no staff-notify flag, which are the API's own defaults", () => {
    const draft = composerPayload(state())?.draft

    expect(draft).not.toHaveProperty("expiresAt")
    expect(draft).not.toHaveProperty("notifyStaff")
  })
})

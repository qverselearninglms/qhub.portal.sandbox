import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The console's announcements list.
 *
 * What these pin is the difference between what the list used to say and what
 * is true: the chips filtered SEVERITY while calling themselves types, every
 * unpublished row was labelled SCHEDULED including drafts nothing would ever
 * send, and the READ column divided a count of notified PEOPLE by a count of
 * INSTITUTIONS — a notify-staff announcement to two institutions with six
 * staff each read "600%".
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
const { rows, meta } = vi.hoisted(() => ({
  rows: { current: [] as unknown[] },
  meta: {
    current: { liveCount: 0, draftCount: 0, reachableInstitutions: 118 },
  },
}))

vi.mock("@/lib/clients/apiClient", () => ({ default: {} }))

vi.mock("@/modules/announcements/hooks/use-announcements", () => ({
  useAnnouncements: () => ({
    data: { data: rows.current, meta: meta.current },
    isPending: false,
  }),
  useDeleteAnnouncement: () => ({ isPending: false, mutate: vi.fn() }),
  useSendAnnouncementNow: () => ({ isPending: false, mutate: vi.fn() }),
  useCancelAnnouncementSchedule: () => ({ isPending: false, mutate: vi.fn() }),
}))

vi.mock("@/modules/announcements/components/AnnouncementComposer", () => ({
  AnnouncementComposer: () => null,
}))

vi.mock("@/modules/announcements/components/AnnouncementViewer", () => ({
  AnnouncementViewer: () => null,
}))

vi.mock("@/modules/platform-shared/ConfirmProvider", () => ({
  useConfirm: () => vi.fn(),
}))

import {
  PlatformAnnouncementsShell,
  TYPE_FILTERS,
  audienceDetail,
  audienceText,
  avgReadRate,
  cancelConfirm,
  deleteConfirm,
  deliveryText,
  footerText,
  nextScheduledText,
  readText,
  sendNowConfirm,
  sentInLast30Days,
  statusOf,
  subtitle,
  typeLabel,
  visibleRows,
} from "@/modules/announcements/components/PlatformAnnouncementsShell"
import type { PlatformAnnouncementRow } from "@/modules/announcements/types"

function row(
  over: Partial<PlatformAnnouncementRow> = {}
): PlatformAnnouncementRow {
  return {
    id: 1,
    title: "Exam-week support hours extended",
    body: "Support runs 06:00–22:00 WAT through Sep 6.",
    severity: "INFO",
    type: "GENERAL",
    audience: "ALL",
    audienceCategory: null,
    isPublished: false,
    isLive: false,
    isScheduled: false,
    isCancelled: false,
    scheduledFor: null,
    publishedAt: null,
    expiresAt: null,
    notifyStaff: false,
    notifiedCount: null,
    recipientCount: 118,
    readCount: 0,
    author: null,
    createdAt: null,
    ...over,
  }
}

const scheduledRow = (over: Partial<PlatformAnnouncementRow> = {}) =>
  row({ isScheduled: true, scheduledFor: "2026-09-01T01:00:00.000Z", ...over })

const sentRow = (over: Partial<PlatformAnnouncementRow> = {}) =>
  row({
    isPublished: true,
    isLive: true,
    publishedAt: "2026-08-24T08:12:00.000Z",
    ...over,
  })

function render(list: PlatformAnnouncementRow[]) {
  rows.current = list

  return renderToStaticMarkup(createElement(PlatformAnnouncementsShell))
}

describe("the type chips", () => {
  it("offers the drawn types, in the drawn order (MI:7324)", () => {
    expect([...TYPE_FILTERS]).toEqual([
      "All",
      "General",
      "Maintenance",
      "Incident",
      "Feature",
    ])
  })

  it("draws those chips and none of the severities it used to", () => {
    const html = render([row()])

    for (const chip of TYPE_FILTERS) {
      expect(html).toContain(`>${chip}</button>`)
    }
    expect(html).not.toContain(">All types</button>")
    for (const severity of ["Info", "Warning", "Critical"]) {
      expect(html).not.toContain(`>${severity}</button>`)
    }
  })

  it("filters on the announcement's type, not on how loud it is", () => {
    const incident = sentRow({ id: 2, type: "INCIDENT", severity: "INFO" })
    const maintenance = scheduledRow({ id: 3, type: "MAINTENANCE" })

    expect(
      visibleRows([incident, maintenance], "all", "Incident").map((a) => a.id)
    ).toEqual([2])
    expect(visibleRows([incident, maintenance], "all", "All")).toHaveLength(2)
  })

  it("keeps the tab and the chip independent of each other", () => {
    const list = [
      sentRow({ id: 1, type: "FEATURE" }),
      scheduledRow({ id: 2, type: "FEATURE" }),
      row({ id: 3, type: "FEATURE" }),
    ]

    expect(visibleRows(list, "scheduled", "Feature").map((a) => a.id)).toEqual([
      2,
    ])
    expect(visibleRows(list, "sent", "Feature").map((a) => a.id)).toEqual([1])
    expect(visibleRows(list, "scheduled", "General")).toHaveLength(0)
  })

  it("draws each type in its canvas tone (the AN map, MI:5112-5117)", () => {
    const chips = [
      ...render([
        row({ id: 1, type: "MAINTENANCE" }),
        row({ id: 2, type: "INCIDENT" }),
        row({ id: 3, type: "FEATURE" }),
        row({ id: 4, type: "GENERAL" }),
      ]).matchAll(
        /<span style="font-size:10.5px;font-weight:500;padding:4px 9px;border-radius:7px;color:([^;"]+);background:([^;"]+)">([^<]*)<\/span>/g
      ),
    ].map(([, color, background, label]) => ({ label, color, background }))

    expect(chips).toEqual([
      {
        label: "Maintenance",
        color: "var(--warn)",
        background: "var(--warn-bg)",
      },
      { label: "Incident", color: "var(--neg)", background: "var(--neg-bg)" },
      {
        label: "Feature",
        color: "var(--accent)",
        background: "var(--accent-soft)",
      },
      { label: "General", color: "var(--txt3)", background: "var(--panel)" },
    ])
  })

  it("spells the stored enum as the chips spell it", () => {
    expect(typeLabel("MAINTENANCE")).toBe("Maintenance")
  })
})

describe("a row's STATUS", () => {
  it("says SCHEDULED only when a clock is holding it", () => {
    expect(statusOf(scheduledRow())).toBe("SCHEDULED")
  })

  it("says SENT once it is published, never LIVE", () => {
    expect(statusOf(sentRow())).toBe("SENT")
    expect(render([sentRow()])).not.toContain(">LIVE<")
  })

  /**
   * The bug this replaces: an unpublished announcement nobody had scheduled
   * was labelled SCHEDULED, promising a send that nothing would trigger.
   */
  it("never calls an unscheduled draft SCHEDULED", () => {
    const draft = row()

    expect(statusOf(draft)).toBe("DRAFT")

    const html = render([draft])

    expect(html).toContain(">DRAFT</span>")
    expect(html).not.toContain(">SCHEDULED</span>")
  })

  it("draws SENT and SCHEDULED in their canvas tones", () => {
    const pills = [
      ...render([sentRow({ id: 1 }), scheduledRow({ id: 2 })]).matchAll(
        /<span class="qhub-mono" style="font-size:10px;[^"]*color:([^;"]+);background:([^;"]+)">([^<]*)<\/span>/g
      ),
    ].map(([, color, background, label]) => ({ label, color, background }))

    expect(pills).toEqual([
      { label: "SENT", color: "var(--accent)", background: "var(--good-bg)" },
      {
        label: "SCHEDULED",
        color: "var(--warn)",
        background: "var(--warn-bg)",
      },
    ])
  })

  it("offers Edit/Send now/Cancel on a scheduled row and Delete on a sent one", () => {
    const scheduled = render([scheduledRow()])

    expect(scheduled).toContain(">Edit</button>")
    expect(scheduled).toContain(">Send now</button>")
    expect(scheduled).toContain(">Cancel</button>")
    expect(scheduled).not.toContain(">Delete</button>")

    const sent = render([sentRow()])

    expect(sent).toContain(">Delete</button>")
    expect(sent).not.toContain(">Send now</button>")

    // A draft is on no clock: there is no schedule to cancel and nothing to
    // send ahead of.
    const draft = render([row()])

    expect(draft).toContain(">Edit</button>")
    expect(draft).not.toContain(">Send now</button>")
    expect(draft).not.toContain(">Cancel</button>")
  })

  it("shows a scheduled row when it is going, day-first and in WAT", () => {
    expect(deliveryText(scheduledRow())).toBe("1 Sep · 02:00")
    expect(deliveryText(sentRow())).toBe("24 Aug · 09:12")
    expect(deliveryText(row())).toBe("not sent")
  })
})

describe("the READ column", () => {
  it("reads institutions that read it over institutions it reached", () => {
    expect(readText(sentRow({ recipientCount: 4, readCount: 3 }))).toBe(
      "75% read"
    )
  })

  /**
   * The regression: notifiedCount counts STAFF, recipientCount counts
   * INSTITUTIONS. Six staff in each of two institutions used to print "600%".
   */
  it("never divides notified staff by institutions", () => {
    const html = render([
      sentRow({
        notifyStaff: true,
        notifiedCount: 12,
        recipientCount: 2,
        readCount: 1,
      }),
    ])

    expect(html).toContain("50% read")
    expect(html).not.toContain("600%")
  })

  it("says nothing about a row that has not gone out", () => {
    expect(readText(scheduledRow())).toBe("—")
    expect(readText(row())).toBe("—")
  })

  it("says nothing about a send that reached nobody", () => {
    expect(readText(sentRow({ recipientCount: 0, readCount: 0 }))).toBe("—")
  })

  it("caps a count gathered against a shrinking estate at 100%", () => {
    expect(readText(sentRow({ recipientCount: 3, readCount: 4 }))).toBe(
      "100% read"
    )
  })
})

describe("the four stats", () => {
  it("counts reachable institutions from the estate, not by summing rows", () => {
    const html = render([sentRow({ id: 1 }), sentRow({ id: 2 })])

    expect(html).toContain("Reachable institutions")
    expect(html).toContain("all regions")
    expect(html).toContain(">118</div>")
    // The old "Reached" stat summed recipientCount across rows, so one estate
    // of 118 counted once per row.
    expect(html).not.toContain("institution deliveries")
    expect(html).not.toContain(">236<")
  })

  it("names the next send in the Scheduled delta", () => {
    expect(
      nextScheduledText([
        scheduledRow({ id: 1, scheduledFor: "2026-09-04T08:00:00.000Z" }),
        scheduledRow({ id: 2, scheduledFor: "2026-09-01T01:00:00.000Z" }),
      ])
    ).toBe("next 1 Sep · 02:00")
  })

  it("leaves the Scheduled delta unmeasured when nothing is waiting", () => {
    expect(nextScheduledText([sentRow()])).toBe("—")
  })

  it("counts Sent (30d) over thirty days, as the label says", () => {
    const now = Date.parse("2026-09-19T12:00:00.000Z")

    expect(
      sentInLast30Days(
        [
          sentRow({ id: 1, publishedAt: "2026-09-10T08:00:00.000Z" }),
          sentRow({ id: 2, publishedAt: "2026-06-01T08:00:00.000Z" }),
          scheduledRow({ id: 3 }),
        ],
        now
      )
    ).toBe(1)
  })

  it("averages the read rate over the sent rows that can be measured", () => {
    expect(
      avgReadRate([
        sentRow({ id: 1, recipientCount: 4, readCount: 3 }),
        sentRow({ id: 2, recipientCount: 4, readCount: 1 }),
        scheduledRow({ id: 3 }),
      ])
    ).toBe("50%")
  })

  it("shows an unmeasured average as a dash, never as 0%", () => {
    expect(avgReadRate([scheduledRow(), row()])).toBe("—")
  })
})

describe("the audience column, the subtitle and the footer", () => {
  it("draws a fleet-wide row as the canvas does", () => {
    expect(audienceText(row({ audience: "ALL" }))).toBe("All institutions")
    expect(audienceDetail(row({ audience: "ALL" }), 118)).toBe(
      "Fleet-wide · 118 tenants"
    )
  })

  it("counts a targeted row's institutions, singular when there is one", () => {
    expect(audienceText(row({ audience: "SELECTED", recipientCount: 3 }))).toBe(
      "3 institutions"
    )
    expect(audienceText(row({ audience: "SELECTED", recipientCount: 1 }))).toBe(
      "1 institution"
    )
  })

  it("no longer says the audience was not resolved", () => {
    const html = render([row({ audience: "SELECTED", recipientCount: 3 })])

    expect(html).not.toContain("audience not resolved yet")
    expect(html).toContain("3 institutions")
  })

  it("keeps a category audience's category on the second line", () => {
    expect(
      audienceDetail(
        row({
          audience: "CATEGORY",
          audienceCategory: "PROFESSIONAL",
          recipientCount: 9,
        }),
        118
      )
    ).toBe("Category · PROFESSIONAL")
  })

  it("subtitles the page with what is waiting and what has gone", () => {
    expect(subtitle(2, 3)).toBe(
      "2 scheduled · 3 sent · announcements post to tenant consoles and email digests"
    )
    expect(render([scheduledRow({ id: 1 }), sentRow({ id: 2 })])).toContain(
      "1 scheduled · 1 sent · announcements post to tenant consoles and email digests"
    )
  })

  it("footers with what is shown out of what there is", () => {
    expect(footerText(5, 12)).toBe("Showing 5 of 12 announcements")
    expect(render([sentRow()])).toContain("Showing 1 of 1 announcements")
  })
})

describe("the three confirms", () => {
  const titled = (over: Partial<PlatformAnnouncementRow>) =>
    scheduledRow({ title: "Planned maintenance", ...over })

  it("says what Send now costs, fleet-wide", () => {
    expect(sendNowConfirm(titled({ audience: "ALL" }), 118)).toEqual({
      title: "Send this announcement now?",
      body: "“Planned maintenance” goes to all 118 institutions immediately instead of its scheduled time. Sent announcements cannot be recalled.",
      label: "Send now",
    })
  })

  it("counts the targeted institutions in the same sentence", () => {
    expect(
      sendNowConfirm(titled({ audience: "SELECTED", recipientCount: 3 }), 118)
        .body
    ).toBe(
      "“Planned maintenance” goes to 3 institutions immediately instead of its scheduled time. Sent announcements cannot be recalled."
    )
  })

  /** The API discards a cancelled announcement, so the confirm says so. */
  it("says Cancel cannot be undone", () => {
    expect(cancelConfirm(titled({}))).toEqual({
      title: "Cancel this scheduled announcement?",
      body: "“Planned maintenance” will not be sent. Recipients are never notified of a cancellation. This can't be undone — recreate it if you change your mind.",
      label: "Cancel announcement",
      danger: true,
    })
  })

  it("says what Delete can and cannot reach", () => {
    expect(deleteConfirm(sentRow({ title: "Planned maintenance" }))).toEqual({
      title: "Delete this announcement?",
      body: "“Planned maintenance” disappears from this console and from tenant consoles. Copies already delivered by email cannot be recalled. The send stays in the audit log.",
      label: "Delete announcement",
      danger: true,
    })
  })

  /**
   * The inline two-step this replaces wrote its own wording per button, which
   * is how "Delete — email copies stay sent" came to sit beside a dialog that
   * explains the same act in a sentence.
   */
  it("leaves no inline confirmation rows behind", () => {
    const html = render([scheduledRow({ id: 1 }), sentRow({ id: 2 })])

    expect(html).not.toContain("Send it now")
    expect(html).not.toContain("Keep waiting")
    expect(html).not.toContain("Delete — email copies stay sent")
    expect(html).not.toContain("Keep it")
  })
})

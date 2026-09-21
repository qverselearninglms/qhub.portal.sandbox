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
const { rows, meta, asked } = vi.hoisted(() => ({
  rows: { current: [] as unknown[] },
  meta: {
    current:
      {} as import("@/modules/announcements/types").AnnouncementList["meta"],
  },
  asked: { current: [] as unknown[] },
}))

vi.mock("@/lib/clients/apiClient", () => ({ default: {} }))

vi.mock("@/modules/announcements/hooks/use-announcements", () => ({
  useAnnouncements: (params: unknown) => {
    asked.current.push(params)

    return {
      data: { data: rows.current, meta: meta.current },
      isPending: false,
    }
  },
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
  PER_PAGE,
  PlatformAnnouncementsShell,
  TYPE_FILTERS,
  audienceDetail,
  audienceText,
  avgReadRateText,
  cancelConfirm,
  deleteConfirm,
  deliveryText,
  footerText,
  listParams,
  nextScheduledText,
  readText,
  sendNowConfirm,
  statusOf,
  subtitle,
  typeLabel,
} from "@/modules/announcements/components/PlatformAnnouncementsShell"
import type {
  AnnouncementList,
  PlatformAnnouncementRow,
} from "@/modules/announcements/types"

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

type Meta = AnnouncementList["meta"]

/**
 * What the API says about the whole console, as against the rows in hand.
 *
 * The defaults agree with the list handed to render(), so the assertions that
 * were written when the page counted its own rows still mean what they meant.
 * The tests that matter here override them: the page is one page, and every
 * number drawn around it is about the console.
 */
function metaFor(
  list: PlatformAnnouncementRow[],
  over: Partial<Meta> = {}
): Meta {
  return {
    liveCount: 0,
    draftCount: 0,
    reachableInstitutions: 118,
    total: list.length,
    page: 1,
    perPage: PER_PAGE,
    lastPage: 1,
    allCount: list.length,
    scheduledCount: list.filter((a) => statusOf(a) === "SCHEDULED").length,
    sentCount: list.filter((a) => statusOf(a) === "SENT").length,
    nextScheduledFor: null,
    sentLast30Days: 0,
    avgReadRatePct: null,
    ...over,
  }
}

function render(list: PlatformAnnouncementRow[], over: Partial<Meta> = {}) {
  rows.current = list
  meta.current = metaFor(list, over)
  asked.current = []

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

  it("asks for the announcement's type, not for how loud it is", () => {
    // The chip is sent as the stored TYPE enum. Sending a severity under the
    // name of a type is the bug the chips were fixed for, and it would be the
    // same bug on the other side of the wire.
    expect(listParams("all", "Incident", 1).type).toBe("INCIDENT")
    expect(listParams("all", "All", 1).type).toBeUndefined()

    for (const severity of ["INFO", "WARNING", "CRITICAL"]) {
      expect(listParams("all", "Incident", 1).type).not.toBe(severity)
    }
  })

  it("keeps the tab and the chip independent of each other", () => {
    expect(listParams("scheduled", "Feature", 1)).toEqual({
      status: "scheduled",
      type: "FEATURE",
      page: 1,
      limit: PER_PAGE,
    })
    expect(listParams("sent", "All", 3)).toEqual({
      status: "sent",
      type: undefined,
      page: 3,
      limit: PER_PAGE,
    })
    // "All" is every status, which is no status filter at all.
    expect(listParams("all", "General", 1).status).toBeUndefined()
  })

  it("sends the tab, the chip and the page to the API rather than filtering here", () => {
    render([sentRow({ id: 1, type: "FEATURE" })])

    expect(asked.current).toEqual([
      { status: undefined, type: undefined, page: 1, limit: PER_PAGE },
    ])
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
    expect(nextScheduledText("2026-09-01T01:00:00.000Z")).toBe(
      "next 1 Sep · 02:00"
    )
  })

  it("leaves the Scheduled delta unmeasured when nothing is waiting", () => {
    expect(nextScheduledText(null)).toBe("—")
  })

  it("shows an unmeasured average as a dash, never as 0%", () => {
    expect(avgReadRateText(null)).toBe("—")
    expect(avgReadRateText(50)).toBe("50%")
  })

  /**
   * The regression these replace: every stat was computed from the rows the
   * endpoint happened to have returned — its newest hundred — so an estate
   * past a hundred announcements drew four numbers about a sample and labelled
   * them as being about the estate. They are counted by the API now, over the
   * whole console, and the page is eight rows.
   */
  it("draws the stats the API counted, not the ones the page could count", () => {
    const html = render([sentRow({ id: 1, recipientCount: 4, readCount: 4 })], {
      scheduledCount: 12,
      sentCount: 140,
      nextScheduledFor: "2026-09-04T08:00:00.000Z",
      sentLast30Days: 37,
      avgReadRatePct: 41,
    })

    expect(html).toContain(">12</div>")
    expect(html).toContain("next 4 Sep · 09:00")
    expect(html).toContain(">37</div>")
    expect(html).toContain(">41%</div>")
    // What one sent row, fully read, would have said for itself.
    expect(html).not.toContain(">100%</div>")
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

  /**
   * The footer and the tab counts used to be the length of the rows in hand,
   * which was the endpoint's newest hundred: an estate with more than that
   * drew a total it had never been told.
   */
  it("footers and counts tabs from the API's totals, not from the page", () => {
    const html = render([sentRow({ id: 1 }), sentRow({ id: 2 })], {
      total: 12,
      allCount: 147,
      scheduledCount: 9,
      sentCount: 138,
      lastPage: 2,
    })

    expect(html).toContain("Showing 12 of 147 announcements")
    expect(html).not.toContain("Showing 2 of 2 announcements")
    expect(html).toContain("Page 1 of 2")
    expect(html).toContain(
      "9 scheduled · 138 sent · announcements post to tenant consoles and email digests"
    )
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

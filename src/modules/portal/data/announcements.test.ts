import { describe, expect, it } from "vitest"

import {
  announcementWhen,
  ourMeta,
  PLATFORM_META,
  toAnnouncementFeed,
  toNotice,
  toOurAnnouncement,
} from "@/modules/portal/data/announcements"
import {
  ANNOUNCEMENT_PRIORITIES,
  type NoticeType,
  type WireAnnouncement,
  type WirePlatformNotice,
} from "@/services/announcementsApi"

/**
 * Timestamps are written without an offset throughout, so they parse as local
 * time and the suite reads the same in every timezone.
 */

const notice = (
  over: Partial<WirePlatformNotice> = {}
): WirePlatformNotice => ({
  id: 7,
  title: "Scheduled maintenance — Sunday 02:00–04:00 WAT",
  body: "The platform pauses for up to two hours. Nothing is lost; sessions resume where they stopped.",
  severity: "WARNING",
  publishedAt: "2026-08-28T09:00:00Z",
  expiresAt: null,
  dismissed: false,
  ...over,
})

const ours = (over: Partial<WireAnnouncement> = {}): WireAnnouncement => ({
  id: 41,
  title: "Second-semester registration closes Friday",
  content:
    "Students who have not completed course registration lose portal access until the add/drop window.",
  category: "registration",
  priority: "normal",
  audience: null,
  sentAs: null,
  sentAsCourseId: null,
  sentAsCourse: null,
  publishedBy: 3,
  isPublished: true,
  publishedAt: "2026-08-25T11:30:00Z",
  expiresAt: null,
  createdAt: "2026-08-25T11:28:00Z",
  ...over,
})

describe("announcementWhen", () => {
  it("writes a bare day and month, day first", () => {
    expect(announcementWhen("2026-08-28T09:00:00Z")).toBe("28 Aug")
  })

  it("abbreviates September the ruled way, not en-GB's", () => {
    // en-GB's short month for September is "Sept"; bundle 60 rules "Sep".
    expect(announcementWhen("2026-09-04T10:00:00Z")).toBe("4 Sep")
    expect(announcementWhen("2026-09-04T10:00:00Z")).not.toContain("Sept")
  })

  it("names the day in WAT, under Tokyo and Los Angeles alike", () => {
    // 23:30Z on the 27th is the 28th in Lagos, still the 27th in Los Angeles.
    expect(announcementWhen("2026-08-27T23:30:00Z")).toBe("28 Aug")
    // 22:30Z on the 28th is still the 28th in Lagos, the 29th in Tokyo.
    expect(announcementWhen("2026-08-28T22:30:00Z")).toBe("28 Aug")
  })

  it("does not time an announcement, unlike a ticket thread", () => {
    expect(announcementWhen("2026-08-28T09:00:00Z")).not.toMatch(/\d{2}:\d{2}/)
  })

  it("leaves an unpublished draft blank rather than dating it", () => {
    expect(announcementWhen(null)).toBe("")
  })
})

describe("toNotice", () => {
  it("reads the notice's own text field, which is `body`", () => {
    const n = toNotice(notice())

    expect(n.title).toBe("Scheduled maintenance — Sunday 02:00–04:00 WAT")
    expect(n.body).toContain("The platform pauses")
    expect(n.when).toBe("28 Aug")
  })

  it("states the audience rule verbatim, as the canvas writes it", () => {
    expect(toNotice(notice()).meta).toBe(PLATFORM_META)
    expect(PLATFORM_META).toBe("From Qverse · shown to staff only")
  })

  it("falls back to the column's own default when no type is sent", () => {
    // Today's tenant-facing presenter serialises severity and not type, so
    // every notice arrives without one. GENERAL is
    // `platform_announcements.type`'s database default, not a guess — and
    // notably NOT derived from severity: WARNING is how loudly to show a
    // notice, MAINTENANCE is what kind it is, and reading one as the other
    // would label an incident a maintenance window.
    expect(toNotice(notice({ severity: "WARNING" })).kind).toBe("GENERAL")
    expect(toNotice(notice({ severity: "CRITICAL" })).kind).toBe("GENERAL")
  })

  it("uses the type once the wire carries it", () => {
    // PlatformAnnouncement::TYPES, uppercase. A near-miss — "Maintenance",
    // say — would silently fall through to GENERAL and lose the warn tone
    // with no error anywhere, which is why the exact constants are asserted.
    expect(toNotice(notice({ type: "MAINTENANCE" })).kind).toBe("MAINTENANCE")
    expect(toNotice(notice({ type: "FEATURE" })).kind).toBe("FEATURE")
    expect(toNotice(notice({ type: "GENERAL" })).kind).toBe("GENERAL")
  })

  it("draws INCIDENT as itself now that it has a tone", () => {
    // It used to collapse into GENERAL for want of a treatment, which meant an
    // incident notice read exactly like an ordinary one. Design gave it --neg
    // on --neg-bg, so the distinction survives the mapping.
    expect(toNotice(notice({ type: "INCIDENT" })).kind).toBe("INCIDENT")
  })

  it("still falls back to GENERAL for a type it cannot draw", () => {
    // Every notice today, in fact: the tenant-facing presenter sends severity
    // and not type. GENERAL is the column's own default, not a choice made
    // here. The cast stands in for a server sending a type this client's
    // union does not know yet — the case the fallback exists for.
    expect(toNotice(notice({ type: undefined })).kind).toBe("GENERAL")
    expect(toNotice(notice({ type: "SOMETHING_NEW" as NoticeType })).kind).toBe(
      "GENERAL"
    )
  })
})

describe("toOurAnnouncement", () => {
  it("reads `content`, which is this shape's text field", () => {
    // The two shapes sit next to each other in one list and disagree on the
    // name: a platform notice has `body`, an institution's own has `content`.
    // Reaching for `body` here yields undefined rather than an error, so a
    // stray one is proven to be ignored.
    const strayBody: WireAnnouncement & { body: string } = {
      ...ours(),
      body: "the platform notice's field name",
    }

    expect(toOurAnnouncement(ours()).body).toContain(
      "Students who have not completed"
    )
    expect(toOurAnnouncement(strayBody).body).not.toContain(
      "the platform notice's field name"
    )
  })

  it("draws every one the institution sent as GENERAL", () => {
    // `category` is free-form text on a different axis from the pill. Reading
    // it into the kind would put arbitrary strings where a tone is looked up.
    expect(toOurAnnouncement(ours()).kind).toBe("GENERAL")
    expect(toOurAnnouncement(ours({ category: "MAINTENANCE" })).kind).toBe(
      "GENERAL"
    )
  })

  it("keeps the id for addressing publish and delete", () => {
    expect(toOurAnnouncement(ours()).id).toBe(41)
  })

  it("leaves a draft's date blank rather than borrowing its creation time", () => {
    const draft = toOurAnnouncement(
      ours({ isPublished: false, publishedAt: null })
    )

    expect(draft.when).toBe("")
  })
})

describe("ourMeta", () => {
  it("names the office and everything else known about the send", () => {
    expect(
      ourMeta({
        sentAs: "Registry",
        audience: ["100L", "200L"],
        readPercent: 64,
      })
    ).toBe("Registry · to 100L, 200L · read by 64%")
  })

  it("keeps nobody-counted and nobody-read apart", () => {
    // Zero is an answer: it was counted and nobody has opened it. Null is the
    // absence of an answer, and printing "read by 0%" for it would assert a
    // measurement that was never taken.
    expect(ourMeta({ sentAs: "Registry", readPercent: 0 })).toBe(
      "Registry · read by 0%"
    )
    expect(ourMeta({ sentAs: "Registry", readPercent: null })).toBe("Registry")
  })

  it("drops an empty audience rather than writing a dangling separator", () => {
    expect(ourMeta({ sentAs: "Registry", audience: [] })).toBe("Registry")
  })

  it("still carries the date when the wire records none of the rest", () => {
    // Design's rule is that parts drop with their separators but the date is
    // always there, so the line is never empty on a row that was sent.
    expect(ourMeta({}, "25 Aug")).toBe("25 Aug")
    expect(toOurAnnouncement(ours()).meta).toBe("25 Aug")
  })

  it("says nothing when there is not even a date", () => {
    expect(ourMeta({})).toBe("")
  })

  it("puts the date first, ahead of everything known about the send", () => {
    expect(ourMeta({ sentAs: "Registry", readPercent: 64 }, "25 Aug")).toBe(
      "25 Aug · Registry · read by 64%"
    )
  })

  it("never carries the person who sent it", () => {
    // Q72: published_by is recorded and audited and rendered nowhere. The
    // canvas drafted this line as "Sent by R. Osei"; nothing ever populated
    // it, and what fills the seam is the office.
    const row = toOurAnnouncement({
      ...ours({ sentAs: "Registry" }),
      publishedBy: 987654,
    })

    expect(row.meta).toBe("25 Aug · Registry")
    expect(JSON.stringify(row)).not.toContain("987654")
  })

  it("names the audience the wire has always carried", () => {
    // The slot existed and the line never read it, so the institution's own
    // record could not say who a notice had gone to.
    expect(
      toOurAnnouncement(ours({ sentAs: "Registry", audience: ["100L"] })).meta
    ).toBe("25 Aug · Registry · to 100L")
  })

  it("prefers a tutor's course code to an office", () => {
    // A course announcement's byline is its course, and the two never appear
    // together.
    expect(
      toOurAnnouncement(ours({ sentAs: null, sentAsCourse: "CSC101" })).meta
    ).toBe("25 Aug · CSC101")
  })

  it("takes the office from the row, not from the screen", () => {
    // A caller may know things about the screen; only the row knows which
    // office sent it.
    expect(
      toOurAnnouncement(ours({ sentAs: "Faculty of Science" }), {
        sentAs: "Registry",
      }).meta
    ).toBe("25 Aug · Faculty of Science")
  })

  it("lets a row with no office stay unattributed", () => {
    // Including against a caller who supplies one. A row that deliberately
    // went out without a byline is the case the column exists to keep
    // honest, so borrowing the screen's office for it is the one
    // substitution that must not happen.
    expect(
      toOurAnnouncement(ours({ sentAs: null }), { sentAs: "Registry" }).meta
    ).toBe("25 Aug")
  })
})

describe("toAnnouncementFeed", () => {
  it("puts Qverse's notices first, then the institution's own", () => {
    const feed = toAnnouncementFeed([notice()], [ours()])

    expect(feed).toHaveLength(2)
    expect(feed[0]?.meta).toBe(PLATFORM_META)
    expect(feed[1]?.title).toBe("Second-semester registration closes Friday")
  })

  it("preserves the order the server sent each source in", () => {
    const feed = toAnnouncementFeed(
      [notice({ id: 1, title: "First" }), notice({ id: 2, title: "Second" })],
      []
    )

    expect(feed.map((a) => a.title)).toEqual(["First", "Second"])
  })
})

describe("ANNOUNCEMENT_PRIORITIES", () => {
  it("is lowercase, unlike the ticket priorities of the same four words", () => {
    // CreateAnnouncementRequest validates `in:low,normal,high,urgent` while
    // Ticket::PRIORITIES is ['LOW','NORMAL','HIGH','URGENT']. Both surfaces
    // live in this portal, and sending one casing to the other's endpoint is
    // a 422 with no clue in it.
    expect(ANNOUNCEMENT_PRIORITIES).toEqual(["low", "normal", "high", "urgent"])
    ANNOUNCEMENT_PRIORITIES.forEach((p) => expect(p).toBe(p.toLowerCase()))
  })
})

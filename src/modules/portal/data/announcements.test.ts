import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  announcementWhen,
  bannerNotice,
  noticeLine,
  ourMeta,
  PLATFORM_META,
  portalBell,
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
import type { WireNotification } from "@/services/notificationsApi"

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

const notification = (
  over: Partial<WireNotification> = {}
): WireNotification => ({
  id: 91,
  subject: "Second-semester registration closes Friday",
  body: "Students who have not completed course registration lose portal access until the add/drop window.",
  topic: "ANNOUNCEMENT",
  channel: "IN_APP",
  status: "SENT",
  sentAt: "2026-08-28T09:12:00.000000Z",
  readAt: null,
  createdAt: "2026-08-28T09:12:00.000000Z",
  ...over,
})

describe("bannerNotice", () => {
  it("is nothing at all when there are no notices", () => {
    // The banner is hidden, not drawn around a sentence of its own. What
    // stood in its place was a constant every institution saw permanently.
    expect(bannerNotice([])).toBeNull()
  })

  it("is nothing at all when every notice has been dismissed", () => {
    expect(
      bannerNotice([
        notice({ id: 1, dismissed: true }),
        notice({ id: 2, dismissed: true }),
      ])
    ).toBeNull()
  })

  it("carries the newest live notice", () => {
    const chosen = bannerNotice([
      notice({ id: 1, publishedAt: "2026-08-20T09:00:00" }),
      notice({ id: 2, publishedAt: "2026-08-28T09:00:00" }),
      notice({ id: 3, publishedAt: "2026-08-25T09:00:00" }),
    ])

    expect(chosen?.id).toBe(2)
  })

  it("pins a CRITICAL notice above a newer one", () => {
    // README ruling E. The critical notice is four days older, and it is
    // still the one the banner carries.
    const chosen = bannerNotice([
      notice({
        id: 1,
        severity: "WARNING",
        publishedAt: "2026-08-28T09:00:00",
      }),
      notice({
        id: 2,
        severity: "CRITICAL",
        publishedAt: "2026-08-24T09:00:00",
      }),
    ])

    expect(chosen?.id).toBe(2)
  })

  it("skips a dismissed CRITICAL notice rather than pinning it", () => {
    const chosen = bannerNotice([
      notice({ id: 1, severity: "CRITICAL", dismissed: true }),
      notice({ id: 2, severity: "INFO", dismissed: false }),
    ])

    expect(chosen?.id).toBe(2)
  })

  it("leaves the caller's list in the order it arrived", () => {
    // The Announcements feed is drawn from the same array, in the server's
    // order. Sorting it in place to find one notice would reorder that list.
    const notices = [
      notice({ id: 1, severity: "INFO" }),
      notice({ id: 2, severity: "CRITICAL" }),
    ]

    bannerNotice(notices)

    expect(notices.map((n) => n.id)).toEqual([1, 2])
  })

  it("does not fall over on notices with no publication time", () => {
    const chosen = bannerNotice([
      notice({ id: 1, publishedAt: null }),
      notice({ id: 2, publishedAt: null }),
    ])

    // Undated sorts below dated, and two undated rows compare equal rather
    // than through a NaN.
    expect(chosen).not.toBeNull()
    expect(
      bannerNotice([
        notice({ id: 1, publishedAt: null }),
        notice({ id: 2, publishedAt: "2026-08-20T09:00:00" }),
      ])?.id
    ).toBe(2)
  })
})

describe("noticeLine", () => {
  it("joins the headline to what it means, the way the canvas draws it", () => {
    expect(
      noticeLine(
        notice({
          title: "Scheduled maintenance Sunday 02:00–04:00 WAT",
          body: "the portal pauses for up to two hours; nothing is lost.",
        })
      )
    ).toBe(
      "Scheduled maintenance Sunday 02:00–04:00 WAT — the portal pauses for up to two hours; nothing is lost."
    )
  })

  it("is the title alone when there is no body", () => {
    // Never a title with a dash hanging off it.
    expect(
      noticeLine(notice({ title: "Registry is closed today", body: "" }))
    ).toBe("Registry is closed today")
    expect(
      noticeLine(notice({ title: "Registry is closed today", body: "   " }))
    ).toBe("Registry is closed today")
  })
})

describe("portalBell", () => {
  it("lists the notifications the server holds", () => {
    const rows = portalBell(
      [],
      [
        notification({ id: 91, subject: "Your mark for CSC201 was released" }),
        notification({ id: 92, subject: "Qverse support replied to TKT-5102" }),
      ]
    )

    expect(rows.map((r) => r.text)).toEqual([
      "Your mark for CSC201 was released",
      "Qverse support replied to TKT-5102",
    ])
  })

  it("dates each one the way the bell writes a date", () => {
    // Through the student app's own bell, so the two read alike and the
    // three drawn time forms have one implementation.
    expect(
      portalBell(
        [],
        [notification({ createdAt: "2026-08-28T09:12:00.000000Z" })]
      )[0]?.when
    ).toBe("28 Aug")
  })

  it("puts this session's receipts above them", () => {
    const rows = portalBell(
      [{ text: "Scores released to the gradebook", when: "Just now" }],
      [notification({ subject: "Qverse support replied to TKT-5102" })]
    )

    expect(rows.map((r) => r.text)).toEqual([
      "Scores released to the gradebook",
      "Qverse support replied to TKT-5102",
    ])
  })

  it("is empty when the session wrote nothing and the server holds nothing", () => {
    // An empty bell is the ordinary state; the shell draws "You're all caught
    // up." for it. It used to be three invented lines nobody had received.
    expect(portalBell([], [])).toEqual([])
  })
})

/**
 * The other half of the same rule.
 *
 * This suite has no JSX runner (vitest.config.ts), so nothing renders the
 * page that calls the functions above; these guard that it still calls them,
 * and that the two fixtures they replaced have not come back.
 */
const SRC = path.resolve(process.cwd(), "src")

/** The source with its comments removed, so only code is scanned. */
function code(rel: string): string {
  return readFileSync(path.join(SRC, rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

describe("the portal page's notices and bell", () => {
  const page = code("app/(portal)/portal/page.tsx")

  it("keeps no fixed notice and no seeded bell in the code", () => {
    // G16: one maintenance window shown to every institution permanently,
    // and three notifications nobody had received.
    expect(page).not.toMatch(/Scheduled maintenance Sunday/)
    expect(page).not.toMatch(/TKT-5102/)
    expect(page).not.toMatch(/Qverse delivered new media/)
    expect(page).not.toMatch(/Platform maintenance window announced/)
  })

  it("draws the banner from the notices the server sent", () => {
    expect(page).toContain("const banner = bannerNotice(")
    expect(page).toContain("noticesQuery.data ?? []")
    expect(page).toContain(
      "notice={banner === null ? null : noticeLine(banner)}"
    )
  })

  it("records the dismissal rather than only hiding it", () => {
    expect(page).toContain("announcementsApi.dismissNotice(id)")
    expect(page).toContain("dismissNotice.mutate(banner.id)")
  })

  it("puts the notice back when the dismissal fails", () => {
    // The ✕ hides the banner before the server has answered. When the POST
    // fails the server holds no dismissal, so the refetch returns the row
    // with `dismissed: false` — but the optimistic id sits in
    // `dismissedNotices`, which is cleared only on sign-out, and the banner
    // filters on it. Without this rollback the bell would say the dismissal
    // failed while the notice stayed gone for the rest of the session, and a
    // CRITICAL notice — the one ruling E pins so it cannot be missed — would
    // be suppressed by a dropped request.
    const onError = page.slice(
      page.indexOf("const dismissNotice = useMutation("),
      page.indexOf("onSettled: () => void noticesQuery.refetch()")
    )
    expect(onError).toContain("onError: (e, id) => {")
    expect(onError).toContain(
      "setDismissedNotices((ids) => ids.filter((x) => x !== id))"
    )
    // The rollback comes with the telling, not instead of it.
    expect(onError).toContain('"That notice could not be dismissed."')
  })

  it("empties this session's receipts when the session ends", () => {
    // A receipt names what this person did. The next person to sign in on
    // this tab reads their own notifications and nobody else's receipts.
    expect(page).toContain("setBell([])")
    expect(page).toContain("setDismissedNotices([])")
  })

  it("fills the bell from the notifications endpoint", () => {
    expect(page).toContain("notificationsQueryOptions.mine(20)")
    expect(page).toContain(
      "notices={portalBell(bell, notificationsQuery.data?.data ?? [])}"
    )
  })
})

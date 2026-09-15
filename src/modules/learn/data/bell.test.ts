import { describe, expect, it } from "vitest"

import { isUnread, noticeWhen, toNotice } from "@/modules/learn/data/bell"
import type { WireNotification } from "@/services/notificationsApi"

// 6 September 2026, 14:30 WAT.
const NOW = new Date("2026-09-06T13:30:00Z")

const notification = (
  over: Partial<WireNotification> = {}
): WireNotification => ({
  id: 1,
  subject: "Registry — Library reopens on Monday",
  body: "The main library reopens at 08:00.",
  topic: "ANNOUNCEMENT",
  channel: "IN_APP",
  status: "SENT",
  sentAt: "2026-09-06T08:00:00.000000Z",
  readAt: null,
  createdAt: "2026-09-06T08:00:00.000000Z",
  ...over,
})

describe("noticeWhen", () => {
  it("times something from today and only names the day otherwise", () => {
    expect(noticeWhen("2026-09-06T07:05:00.000000Z", NOW)).toBe("Today · 08:05")
    expect(noticeWhen("2026-09-05T18:00:00.000000Z", NOW)).toBe("Yesterday")
    expect(noticeWhen("2026-08-28T08:00:00.000000Z", NOW)).toBe("28 Aug")
  })

  it("reads today, yesterday and the clock in WAT, in every zone", () => {
    // 23:30Z on the 5th is 00:30 on the 6th in Lagos — today there, and still
    // the 5th in Los Angeles.
    expect(noticeWhen("2026-09-05T23:30:00.000000Z", NOW)).toBe("Today · 00:30")
    // 22:30Z on the 4th is 23:30 on the 4th in Lagos — already the 5th in
    // Tokyo, where a browser-day reading calls it yesterday.
    expect(noticeWhen("2026-09-04T22:30:00.000000Z", NOW)).toBe("4 Sep")
  })

  it("turns today into yesterday at Lagos midnight, not the browser's", () => {
    // 23:30Z on the 6th is 00:30 on the 7th in Lagos — still the 6th in Los
    // Angeles, where 23:00 WAT on the 6th would read as today.
    expect(
      noticeWhen(
        "2026-09-06T22:00:00.000000Z",
        new Date("2026-09-06T23:30:00Z")
      )
    ).toBe("Yesterday")
    // 22:30Z on the 6th is 23:30 on the 6th in Lagos — already the 7th in
    // Tokyo, where 09:00 WAT on the 6th would read as yesterday.
    expect(
      noticeWhen(
        "2026-09-06T08:00:00.000000Z",
        new Date("2026-09-06T22:30:00Z")
      )
    ).toBe("Today · 09:00")
  })

  it("says nothing rather than dating an undated row", () => {
    expect(noticeWhen(null, NOW)).toBe("")
  })
})

describe("isUnread", () => {
  it("counts a failed notification as unread", () => {
    // Nobody has dealt with it — and one that never got out is the one most
    // worth showing, not the one to hide.
    expect(isUnread(notification({ status: "FAILED" }))).toBe(true)
    expect(isUnread(notification({ status: "PENDING" }))).toBe(true)
    expect(isUnread(notification({ status: "SENT" }))).toBe(true)
    expect(isUnread(notification({ status: "READ" }))).toBe(false)
  })
})

describe("toNotice", () => {
  it("shows the subject, not the body", () => {
    // An announcement fan-out puts the whole announcement in the body; the
    // strip has one line.
    const row = toNotice(
      notification({
        subject: "Registry — Library reopens",
        body: "x".repeat(900),
      })
    )

    expect(row.text).toBe("Registry — Library reopens")
    expect(row.text).not.toContain("xxx")
  })
})

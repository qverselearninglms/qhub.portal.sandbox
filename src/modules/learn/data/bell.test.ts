import { describe, expect, it } from "vitest"

import { isUnread, noticeWhen, toNotice } from "@/modules/learn/data/bell"
import type { WireNotification } from "@/services/notificationsApi"

const NOW = new Date(2026, 8, 6, 14, 30)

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
    expect(noticeWhen(new Date(2026, 8, 6, 8, 5).toISOString(), NOW)).toBe(
      "Today 08:05"
    )
    expect(noticeWhen(new Date(2026, 8, 5, 19, 0).toISOString(), NOW)).toBe(
      "Yesterday"
    )
    expect(noticeWhen(new Date(2026, 7, 28, 9, 0).toISOString(), NOW)).toBe(
      "Aug 28"
    )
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

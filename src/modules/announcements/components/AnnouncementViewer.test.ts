import { describe, expect, it } from "vitest"

import {
  audienceLabel,
  readLabel,
} from "@/modules/announcements/components/AnnouncementViewer"
import type { PlatformAnnouncement } from "@/modules/announcements/types"

/**
 * The viewer's Audience and Read lines, against the shape the API actually
 * returns.
 *
 * GET /platform/announcements/{id}/reads returns `{institutions, readers,
 * ratePct}` — institutions on both sides of the fraction, because the platform
 * cannot count an institution's staff without opening its database. The
 * service typed it `{recipients, read, institutions[]}`, a shape it has never
 * returned, so every field read off it was `undefined`: the Read line rendered
 * "undefined of undefined institutions · NaN%" on every published
 * announcement, and the Audience line quietly fell back to the row count.
 *
 * Pinned as plain functions — no DOM, no JSX in this file.
 */
function announcement(
  over: Partial<PlatformAnnouncement> = {}
): PlatformAnnouncement {
  return {
    id: 1,
    title: "Exam-week support hours extended",
    body: "Support runs 06:00–22:00 WAT through Sep 6.",
    severity: "INFO",
    type: "GENERAL",
    audience: "ALL",
    audienceCategory: null,
    isPublished: true,
    isLive: true,
    isScheduled: false,
    isCancelled: false,
    scheduledFor: null,
    publishedAt: "2026-09-01T01:00:00.000Z",
    expiresAt: null,
    notifyStaff: false,
    notifiedCount: null,
    recipientCount: 118,
    author: null,
    createdAt: null,
    ...over,
  }
}

describe("readLabel", () => {
  it("reads the fraction off the fields the endpoint returns", () => {
    expect(
      readLabel(
        { institutions: 118, readers: 42, ratePct: 35.6 },
        announcement()
      )
    ).toBe("42 of 118 institutions · 36%")
  })

  it("never prints NaN or undefined", () => {
    const label = readLabel(
      { institutions: 4, readers: 1, ratePct: 25 },
      announcement()
    )

    expect(label).not.toContain("NaN")
    expect(label).not.toContain("undefined")
  })

  it("says so when it reached nobody, rather than dividing by zero", () => {
    expect(
      readLabel({ institutions: 0, readers: 0, ratePct: null }, announcement())
    ).toBe("This reached nobody.")
  })

  it("says nothing was delivered before it is published", () => {
    expect(
      readLabel(
        { institutions: 118, readers: 0, ratePct: 0 },
        announcement({ isPublished: false, isLive: false })
      )
    ).toBe("Nothing delivered yet.")
  })

  it("draws the em dash while the stats have not arrived", () => {
    expect(readLabel(null, announcement())).toBe("—")
  })
})

describe("audienceLabel", () => {
  it("counts institutions from the stats when they have arrived", () => {
    expect(audienceLabel(announcement(), 118)).toBe(
      "All institutions · fleet-wide (118 institutions)"
    )
  })

  it("keeps the singular for one", () => {
    expect(audienceLabel(announcement({ audience: "SELECTED" }), 1)).toBe(
      "Selected institutions (1 institution)"
    )
  })

  it("drops the count entirely when there is none", () => {
    expect(audienceLabel(announcement(), null)).toBe(
      "All institutions · fleet-wide"
    )
  })
})

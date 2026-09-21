import { describe, expect, it } from "vitest"

import {
  toStudentAnnouncement,
  toStudentNotice,
} from "@/modules/learn/data/shelf"
import type {
  WireAnnouncement,
  WirePlatformNotice,
} from "@/services/announcementsApi"

/**
 * What ruling E adds to the two mappers that fill the student's feed.
 *
 * The tone is the one that was wrong on this screen: `platform_announcements`
 * has carried an INCIDENT type since the console could send one, and this
 * mapper collapsed everything that was not MAINTENANCE into GENERAL — so a
 * platform incident reached students in the same blue as a feature note,
 * while the institution portal drew the same notice in the negative tone.
 *
 * The other three are the receipts: which id each row carries, and which of
 * them pins above the feed.
 */

const notice = (
  over: Partial<WirePlatformNotice> = {}
): WirePlatformNotice => ({
  id: 7,
  title: "Sign-in is failing for some institutions",
  body: "We are working on it.",
  type: "INCIDENT",
  severity: "INFO",
  dismissed: false,
  publishedAt: "2026-09-05T10:00:00",
  expiresAt: null,
  ...over,
})

const ours: WireAnnouncement = {
  id: 41,
  title: "Library closes early",
  content: "Body.",
  category: "general",
  audience: ["100L"],
  sentAs: "Registry",
  sentAsCourseId: null,
  sentAsCourse: null,
  priority: "normal",
  publishedBy: 1,
  isPublished: true,
  publishedAt: "2026-09-05T10:00:00",
  expiresAt: null,
  createdAt: "2026-09-05T10:00:00",
}

describe("toStudentNotice — the incident tone", () => {
  it("gives an incident its own kind instead of collapsing it into GENERAL", () => {
    expect(toStudentNotice(notice()).kind).toBe("INCIDENT")
  })

  it("leaves the other three where they were", () => {
    expect(toStudentNotice(notice({ type: "MAINTENANCE" })).kind).toBe(
      "MAINTENANCE"
    )
    expect(toStudentNotice(notice({ type: "GENERAL" })).kind).toBe("GENERAL")
    // FEATURE has no tone of its own on this screen and takes the column's
    // own default, which is what it has always drawn.
    expect(toStudentNotice(notice({ type: "FEATURE" })).kind).toBe("GENERAL")
  })

  it("falls back to GENERAL when the row carried no type at all", () => {
    expect(toStudentNotice(notice({ type: undefined })).kind).toBe("GENERAL")
  })

  it("falls back to GENERAL for a type this client has never heard of", () => {
    // Not reachable through the types, and the wire is not TypeScript. An
    // unmapped kind would leave the row reaching into the tone map for a pair
    // that is not there, which is a blank screen rather than a wrong colour.
    const unknown = {
      ...notice(),
      type: "OUTAGE",
    } as unknown as WirePlatformNotice

    expect(toStudentNotice(unknown).kind).toBe("GENERAL")
  })
})

describe("toStudentNotice — the ✕ and the pin", () => {
  it("carries the notice's id as a dismissal and never as a read", () => {
    const mapped = toStudentNotice(notice())

    expect(mapped.dismissId).toBe(7)
    expect(mapped.readId).toBeUndefined()
  })

  it("pins a CRITICAL notice above the feed", () => {
    expect(toStudentNotice(notice({ severity: "CRITICAL" })).pinned).toBe(true)
  })

  it("pins neither of the other two severities", () => {
    expect(toStudentNotice(notice({ severity: "WARNING" })).pinned).toBe(false)
    expect(toStudentNotice(notice({ severity: "INFO" })).pinned).toBe(false)
  })

  it("pins on the severity, not on the type — an incident can be routine", () => {
    // The two are different columns saying different things: what it is
    // about, and how loudly.
    expect(toStudentNotice(notice({ type: "INCIDENT" })).pinned).toBe(false)
    expect(
      toStudentNotice(notice({ type: "FEATURE", severity: "CRITICAL" })).pinned
    ).toBe(true)
  })
})

describe("toStudentAnnouncement — the read receipt", () => {
  it("carries the announcement's own id, which is what the open posts", () => {
    expect(toStudentAnnouncement(ours, "University of Lagos").readId).toBe(41)
  })

  it("carries no dismissal — a student does not wave away their registry", () => {
    const mapped = toStudentAnnouncement(ours, "University of Lagos")

    expect(mapped.dismissId).toBeUndefined()
    expect(mapped.pinned).toBeUndefined()
  })
})

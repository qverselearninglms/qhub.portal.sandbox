import { describe, expect, it } from "vitest"

import {
  SHELF_EMPTY_UNFILTERED,
  emptyShelfLine,
  forCourse,
  duration,
  isWatchable,
  mediaMeta,
  shortDate,
  toStudentAnnouncement,
  toStudentMedia,
  toStudentNotice,
} from "@/modules/learn/data/shelf"
import type { WireMediaItem } from "@/services/institutionMediaApi"
import type {
  WireAnnouncement,
  WirePlatformNotice,
} from "@/services/announcementsApi"

const media = (over: Partial<WireMediaItem> = {}): WireMediaItem => ({
  id: 1,
  title: "Trees and heaps",
  kind: "VIDEO",
  status: "READY",
  levels: ["100L"],
  courseId: 1,
  courseLabel: "CSC101",
  tutor: "Dr. Folake Adeyemi",
  bytes: 1_800_000_000,
  durationSeconds: 6120,
  estateWide: false,
  failedReason: null,
  readyAt: "2026-09-04T09:00:00Z",
  createdAt: "2026-09-04T09:00:00Z",
  ...over,
})

describe("shortDate", () => {
  it('is day first — "4 Sep", never en-GB\'s "Sept"', () => {
    expect(shortDate("2026-09-04T09:00:00Z")).toBe("4 Sep")
  })

  it("names the day in WAT, under Tokyo and Los Angeles alike", () => {
    // 23:30Z on the 3rd is the 4th in Lagos, and still the 3rd in Los Angeles.
    expect(shortDate("2026-09-03T23:30:00Z")).toBe("4 Sep")
    // 22:30Z on the 4th is still the 4th in Lagos, and the 5th in Tokyo.
    expect(shortDate("2026-09-04T22:30:00Z")).toBe("4 Sep")
  })

  it("has nothing to say about a missing date", () => {
    expect(shortDate(null)).toBe("")
  })
})

describe("duration", () => {
  it("pads minutes only when hours precede them", () => {
    expect(duration(6120)).toBe("1h 42m")
    expect(duration(3480)).toBe("58m")
  })
})

describe("mediaMeta", () => {
  it("drops a segment it has no source for rather than inventing it", () => {
    // The canvas's form is "1h 42m · Dr. F. Adeyemi · Week 6" and nothing
    // records which teaching week a recording belongs to.
    expect(mediaMeta(media())).toBe("1h 42m · Dr. Folake Adeyemi")
  })

  it("says only the tutor when there is no duration", () => {
    expect(mediaMeta(media({ durationSeconds: null }))).toBe(
      "Dr. Folake Adeyemi"
    )
  })
})

describe("isWatchable", () => {
  it("keeps only what a student can actually open", () => {
    // A recording still transcoding, or one that failed, is the institution's
    // problem to see — not a row a student should be offered.
    expect(isWatchable(media())).toBe(true)
    expect(isWatchable(media({ status: "PROCESSING" }))).toBe(false)
    expect(isWatchable(media({ status: "FAILED" }))).toBe(false)
  })
})

describe("toStudentMedia", () => {
  it("leaves progress empty rather than guessing at it", () => {
    // Nothing in either database records what a student has opened, let alone
    // where they got to.
    expect(toStudentMedia(media()).progress).toBe("")
  })

  it("title-cases the kind for the student's filter", () => {
    expect(toStudentMedia(media()).type).toBe("Video")
    expect(toStudentMedia(media({ kind: "PDF" })).type).toBe("PDF")
  })
})

describe("toStudentAnnouncement", () => {
  const ours = (
    audience: string[] | null,
    sentAs: string | null = null
  ): WireAnnouncement => ({
    id: 1,
    title: "Library closes early",
    content: "Body.",
    category: "general",
    audience,
    sentAs,
    sentAsCourseId: null,
    sentAsCourse: null,
    priority: "normal",
    publishedBy: 1,
    isPublished: true,
    publishedAt: "2026-09-05T10:00:00",
    expiresAt: null,
    createdAt: "2026-09-05T10:00:00",
  })

  it("names who it was addressed to", () => {
    expect(
      toStudentAnnouncement(ours(["100L"]), "University of Lagos").from
    ).toBe("University of Lagos · to 100L")
  })

  it("says nothing about an audience when it went to everybody", () => {
    // Null is "everybody", and "to everybody" would be a phrase the canvas
    // never uses.
    expect(toStudentAnnouncement(ours(null), "University of Lagos").from).toBe(
      "University of Lagos"
    )
  })

  it("leads with the office it was sent on behalf of", () => {
    expect(
      toStudentAnnouncement(ours(["100L"], "Registry"), "University of Lagos")
        .from
    ).toBe("Registry · University of Lagos · to 100L")
  })

  it("drops the office segment when none was recorded", () => {
    // And drops the separator with it. The alternative — falling back to
    // publishedBy — is the disclosure sent_as exists to prevent, so the
    // absence has to be visible as an absence.
    expect(
      toStudentAnnouncement(ours(["100L"], null), "University of Lagos").from
    ).toBe("University of Lagos · to 100L")
  })

  it("bylines a course announcement with its course code and nothing else", () => {
    const mapped = toStudentAnnouncement(
      {
        ...ours(["CSC101"]),
        sentAsCourseId: 4,
        sentAsCourse: "CSC101",
      },
      "University of Lagos"
    )

    expect(mapped.from).toBe("CSC101")
    // And it is a different kind of thing from the registry's, which the
    // canvas has its own tone for.
    expect(mapped.kind).toBe("COURSE")
  })

  it("keeps the institution and the audience out of a lecturer's byline", () => {
    // The hard case: an office recorded as well, and an audience of levels
    // rather than the course itself, so every segment the general byline
    // joins is present and distinguishable. A course announcement carries
    // none of them — a byline that joined any back in would read as the
    // registry speaking, which is the thing the course tone exists to
    // distinguish.
    const mapped = toStudentAnnouncement(
      {
        ...ours(["100L", "200L"], "Registry"),
        sentAsCourseId: 4,
        sentAsCourse: "CSC101",
      },
      "University of Lagos"
    )

    expect(mapped.from).toBe("CSC101")
    expect(mapped.from).not.toContain("University of Lagos")
    expect(mapped.from).not.toContain("Registry")
    expect(mapped.from).not.toContain("to ")
    expect(mapped.from).not.toContain("·")
  })

  it("never carries the author's id into anything a student reads", () => {
    // A distinctive id and a whole-object presence check, not just a look at
    // `from`: the point is that publishedBy reaches no field at all, and a
    // field added later that quietly picked it up would pass a check aimed
    // only at the byline.
    const mapped = toStudentAnnouncement(
      { ...ours(["100L"], "Registry"), publishedBy: 987654 },
      "University of Lagos"
    )

    expect(JSON.stringify(mapped)).not.toContain("987654")
  })
})

describe("toStudentNotice", () => {
  const notice = (type: WirePlatformNotice["type"]): WirePlatformNotice => ({
    id: 1,
    title: "Scheduled maintenance",
    body: "Body.",
    type,
    severity: "INFO",
    dismissed: false,
    publishedAt: "2026-09-05T10:00:00",
    expiresAt: null,
  })

  it("keeps maintenance apart and lets everything else be general", () => {
    expect(toStudentNotice(notice("MAINTENANCE")).kind).toBe("MAINTENANCE")
    expect(toStudentNotice(notice("GENERAL")).kind).toBe("GENERAL")
  })

  it("attributes a platform notice to the platform", () => {
    expect(toStudentNotice(notice("GENERAL")).from).toBe("Qverse platform")
  })
})

describe("forCourse", () => {
  const row = (courseId: number | null): WireMediaItem =>
    ({
      id: courseId ?? 0,
      title: "A recording",
      kind: "VIDEO",
      status: "READY",
      courseId,
      courseLabel: null,
      tutor: null,
      bytes: 1024,
      durationSeconds: null,
      levels: [],
      estateWide: false,
      failedReason: null,
      readyAt: null,
      createdAt: "2026-09-01T00:00:00.000Z",
    }) as unknown as WireMediaItem

  it("keeps only what is attached to the open course", () => {
    // The tab rendered the whole institution shelf, so every course showed
    // every other course's material.
    expect(forCourse([row(1), row(2)], 1).map((m) => m.courseId)).toEqual([1])
  })

  it("drops an item attached to no course rather than adopting it", () => {
    // Silently grouping it under whichever course happens to be open would be
    // WRONG, not empty.
    expect(forCourse([row(null), row(1)], 1)).toHaveLength(1)
  })

  it("is empty when the course has nothing, never a fallback to everything", () => {
    expect(forCourse([row(2), row(3)], 1)).toEqual([])
  })
})

describe("toStudentMedia carries the row's id", () => {
  it("so opening a row can ask the server for a link for THAT row", () => {
    // The listing carries no url on purpose. Without the id the viewer has
    // nothing to ask about, which is why the shelf rows were inert.
    const row = {
      id: 42,
      title: "Trees and heaps",
      kind: "VIDEO",
      status: "READY",
      courseId: 1,
      courseLabel: "CSC101",
      tutor: null,
      bytes: 1024,
      durationSeconds: null,
      levels: [],
      estateWide: false,
      failedReason: null,
      readyAt: null,
      createdAt: "2026-09-01T00:00:00.000Z",
    } as unknown as WireMediaItem

    expect(toStudentMedia(row).id).toBe(42)
  })
})

describe("emptyShelfLine", () => {
  const unfiltered = {
    reason: null as string | null,
    rung: null as string | null,
    narrowedTo: null as string | null,
    anyItems: false,
  }

  /**
   * BUNDLE 28'S ORDINARY CASE, and the sentence is the one the component
   * actually shipped — not the one B161 §6 quotes as `✓ existing`. §6 gives
   * it as "No course materials yet. Your lecturers' uploads appear here.",
   * which is in neither repo. Replacing the quoted string would have replaced
   * nothing and left two empty states on the surface.
   */
  it("says the library is empty when nothing has arrived and nothing explains it", () => {
    expect(emptyShelfLine(unfiltered)).toBe(SHELF_EMPTY_UNFILTERED)
    expect(emptyShelfLine(unfiltered)).toContain("materials appear as your")
  })

  /** B160 §6's sentence, named rung and all. */
  it("names the rung when the read says the level has no mapping", () => {
    expect(
      emptyShelfLine({ ...unfiltered, reason: "LEVEL_NOT_MAPPED", rung: "ND1" })
    ).toBe("Course materials for ND1 aren't available yet.")
  })

  /**
   * AND IT REPLACES ONLY THE FIRST STATE — THE PAIR THAT MATTERS.
   *
   * With rows present, a filter is what emptied the view, so the reason
   * cannot be the explanation however the envelope is set. A single
   * "reason wins" rule would tell a student their rung is unmapped while
   * their shelf is full of rows they have filtered out.
   */
  it("lets the filter speak when rows did arrive, whatever the reason says", () => {
    expect(
      emptyShelfLine({
        reason: "LEVEL_NOT_MAPPED",
        rung: "ND1",
        narrowedTo: "CSC 201",
        anyItems: true,
      })
    ).toBe("Nothing for CSC 201 yet.")
  })

  it("names the course when a filter emptied the view", () => {
    expect(
      emptyShelfLine({ ...unfiltered, narrowedTo: "CSC 201", anyItems: true })
    ).toBe("Nothing for CSC 201 yet.")
  })

  /** An unknown reason is not a licence to invent a sentence. */
  it("falls back for a reason it does not know", () => {
    expect(
      emptyShelfLine({ ...unfiltered, reason: "SOMETHING_ELSE", rung: "ND1" })
    ).toBe(SHELF_EMPTY_UNFILTERED)
  })

  /** A reason with no rung behind it must not render "undefined". */
  it("falls back when there is no rung to name", () => {
    expect(
      emptyShelfLine({ ...unfiltered, reason: "LEVEL_NOT_MAPPED", rung: null })
    ).toBe(SHELF_EMPTY_UNFILTERED)
    expect(
      emptyShelfLine({ ...unfiltered, reason: "LEVEL_NOT_MAPPED", rung: "" })
    ).toBe(SHELF_EMPTY_UNFILTERED)
  })
})

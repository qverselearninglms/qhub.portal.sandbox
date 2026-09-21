import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  ENGAGEMENT_TILE,
  myCoursesTile,
  myMediaTile,
  myStudentsTile,
  rollTile,
  teachingEngagement,
  teachingSideRows,
  teachingStaffTile,
  unreadThreads,
} from "@/modules/portal/data/teaching"
import type { Discussion, MediaItem } from "@/modules/portal/seed"
import type { WireCourseAggregate } from "@/services/gradebookApi"
import type { WireInstitutionOverview } from "@/services/institutionOverviewApi"
import type { WireMessageThread } from "@/services/messagesApi"

const overview = (
  over: Partial<WireInstitutionOverview> = {}
): WireInstitutionOverview => ({
  roll: { count: 184206, joinedThisSession: 1240 },
  teachingStaff: 3414,
  coursesInCatalogue: 4182,
  activeThisWeek: 121884,
  mediaStorage: null,
  registrationCloses: null,
  academicSession: null,
  ...over,
})

const course = (over: Partial<WireCourseAggregate> = {}): WireCourseAggregate =>
  ({
    courseId: 1,
    courseCode: "CSC101",
    rowCount: 0,
    enrolledCount: 0,
    draftCount: 0,
    departedDraftCount: 0,
    schemeId: null,
    mixedSchemes: false,
    ...over,
  }) as WireCourseAggregate

const media = (over: Partial<MediaItem> = {}): MediaItem =>
  ({
    id: "1",
    type: "Video",
    title: "Recursion, part one",
    by: "",
    course: "CSC101",
    target: "200L",
    sizeLen: "1.8 GB",
    when: "24 Aug",
    src: "PLATFORM",
    status: "READY",
    failedReason: null,
    ...over,
  }) as MediaItem

const discussion = (over: Partial<Discussion> = {}): Discussion =>
  ({
    id: "1",
    title: "Where does recursion cost you?",
    course: "CSC101",
    graded: false,
    pts: 0,
    posts: "12",
    inv: 40,
    due: "No deadline",
    status: "OPEN",
    prompt: "",
    postList: [],
    ...over,
  }) as Discussion

const thread = (over: Partial<WireMessageThread> = {}): WireMessageThread =>
  ({
    id: 1,
    offeringId: 1,
    courseCode: "CSC101",
    name: "A. Bello",
    matric: null,
    counterpartId: 2,
    lastAt: null,
    unread: false,
    messages: [],
    ...over,
  }) as WireMessageThread

/**
 * The rule these tests exist for: a figure with no source renders "—", never
 * zero and never a placeholder (README:486, canvas IP:2317-2324).
 */
describe("tiles whose source has not answered", () => {
  it("dashes the roll rather than reporting an institution of nobody", () => {
    expect(rollTile(undefined)).toEqual({ value: "—", delta: "" })
  })

  it("reads the roll and its joiners once the figures land", () => {
    expect(rollTile(overview())).toEqual({
      value: "184,206",
      delta: "+1,240 this session",
    })
  })

  it("dashes teaching staff, delta and all, until the count is in", () => {
    expect(teachingStaffTile(undefined, false)).toEqual({
      value: "—",
      delta: "",
    })
    // The lie the zero told: "0" · "all active" — an institution that employs
    // nobody, all of whom are active.
    expect(teachingStaffTile(undefined, false).delta).not.toBe("all active")
  })

  it("counts the lecturer rows and names the invitation state", () => {
    expect(teachingStaffTile(overview(), false)).toEqual({
      value: "3,414",
      delta: "all active",
    })
    expect(teachingStaffTile(overview(), true).delta).toBe("invites pending")
  })

  it("dashes all three lecturer figures while their sources are out", () => {
    expect(myCoursesTile(null).value).toBe("—")
    expect(myStudentsTile(null).value).toBe("—")
    expect(myMediaTile(null).value).toBe("—")
    expect([
      myCoursesTile(null),
      myStudentsTile(null),
      myMediaTile(null),
    ]).toEqual([
      { value: "—", delta: "" },
      { value: "—", delta: "" },
      { value: "—", delta: "" },
    ])
  })

  it("says engagement is not measured rather than showing a share", () => {
    expect(ENGAGEMENT_TILE).toEqual({ value: "—", delta: "not measured yet" })
  })
})

describe("the lecturer's own figures", () => {
  it("counts the courses on the term and names them underneath", () => {
    expect(myCoursesTile(["CSC101", "CSC102", "GST101"])).toEqual({
      value: "3",
      delta: "CSC101, CSC102 and GST101",
    })
  })

  it("adds up the enrolments across those courses", () => {
    expect(
      myStudentsTile([
        course({ courseId: 1, enrolledCount: 1240 }),
        course({ courseId: 2, enrolledCount: 900 }),
      ])
    ).toEqual({ value: "2,140", delta: "across 2 courses" })
  })

  it("writes one course in the singular", () => {
    expect(myStudentsTile([course({ enrolledCount: 42 })])).toEqual({
      value: "42",
      delta: "across 1 course",
    })
  })

  it("drops the delta where there are no courses to count across", () => {
    expect(myStudentsTile([])).toEqual({ value: "0", delta: "" })
  })

  it("counts the shelf the Media view draws", () => {
    expect(myMediaTile([media(), media({ id: "2" })])).toEqual({
      value: "2",
      delta: "in the library",
    })
  })
})

describe("the side panel", () => {
  it("has no rows at all until the media is in", () => {
    expect(teachingSideRows(null)).toEqual([])
  })

  it("counts what is still transcoding, and nothing it cannot answer", () => {
    expect(
      teachingSideRows([
        media({ id: "1", status: "PROCESSING" }),
        media({ id: "2", status: "READY" }),
        media({ id: "3", status: "PROCESSING" }),
      ])
    ).toEqual([{ k: "Media awaiting transcode", v: "2" }])
  })

  it("omits per-course engagement and the teaching week, which nothing measures", () => {
    const keys = teachingSideRows([media()]).map((r) => r.k)

    expect(keys).not.toContain("Next teaching week")
    expect(keys.some((k) => k.includes("engagement"))).toBe(false)
  })
})

describe("the engagement cards", () => {
  const marks = [{ k: "Published", v: "3", pct: 33 }]

  it("omits live class attendance — there is no register to read", () => {
    const titles = teachingEngagement([discussion()], marks).map((c) => c.title)

    expect(titles).not.toContain("Live class attendance")
  })

  it("draws involvement from the threads on screen, three at most", () => {
    const cards = teachingEngagement(
      [
        discussion({ id: "1", title: "Quicksort or mergesort?", inv: 62 }),
        discussion({ id: "2", title: "When does AVL beat a hash?", inv: 44 }),
        discussion({ id: "3", title: "Week 6 reading", inv: 37 }),
        discussion({ id: "4", title: "Week 7 reading", inv: 12 }),
      ],
      marks
    )

    expect(cards[0]).toEqual({
      title: "Discussion involvement",
      sub: "Participants who posted",
      rows: [
        { k: "Quicksort or mergesort?", v: "62%", pct: 62 },
        { k: "When does AVL beat a hash?", v: "44%", pct: 44 },
        { k: "Week 6 reading", v: "37%", pct: 37 },
      ],
    })
  })

  it("omits the involvement card where there are no threads", () => {
    expect(teachingEngagement([], marks)).toEqual([
      {
        title: "Marks by status",
        sub: "your grade rows this term",
        rows: marks,
      },
    ])
  })
})

describe("the Messages badge", () => {
  it("is nothing until the inbox answers", () => {
    expect(unreadThreads(undefined)).toBe(0)
  })

  it("counts the threads with something unread in them", () => {
    expect(
      unreadThreads([
        thread({ id: 1, unread: true }),
        thread({ id: 2, unread: false }),
        thread({ id: 3, unread: true }),
      ])
    ).toBe(2)
  })

  it("hands the shell the true count past nine, which draws it as 9+", () => {
    // The pill's format — hidden at zero, literal to nine, "9+" past it —
    // belongs to the shell that draws it (PortalShell). The count itself is
    // never capped on the way there.
    const ten = Array.from({ length: 10 }, (_, i) =>
      thread({ id: i + 1, unread: true })
    )

    expect(unreadThreads(ten)).toBe(10)
    expect(unreadThreads(ten.slice(0, 9))).toBe(9)
  })
})

/**
 * The other half of the same rule.
 *
 * This suite has no JSX runner (vitest.config.ts), so nothing renders the page
 * that calls the functions above; these guard that it still calls them, and
 * that the fixtures they replaced have not come back.
 */
const SRC = path.resolve(process.cwd(), "src")

/** The source with its comments removed, so only code is scanned. */
function code(rel: string): string {
  return readFileSync(path.join(SRC, rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

describe("the portal page's wiring", () => {
  const page = code("app/(portal)/portal/page.tsx")

  it("draws every dashboard figure from a source", () => {
    expect(page).toContain("...rollTile(overview)")
    expect(page).toContain("...teachingStaffTile(")
    expect(page).toContain(
      "...myCoursesTile(gradebook === undefined ? null : myCodes)"
    )
    expect(page).toContain("...myStudentsTile(gradebook?.courses ?? null)")
    expect(page).toContain("...myMediaTile(myMediaSource)")
    expect(page).toContain("...ENGAGEMENT_TILE")
    expect(page).toContain("teachingSideRows(myMediaSource)")
    expect(page).toContain("teachingEngagement(")
  })

  it("keeps no session fixture in the code", () => {
    // G38: the canvas's demo accounts, and the figures they carried.
    expect(page).not.toMatch(/R\. Osei/)
    expect(page).not.toMatch(/Dr\. F\. Adeyemi/)
    expect(page).toContain("name: me,")
    // G14's dashboard literals. The bell's own seed line still names a
    // course; that one is its slice's, not this one's.
    expect(page).not.toMatch(/CSC 201 · CSC 305|CSC 201 · engagement/)
    expect(page).not.toMatch(/across both|2,140|Recursion clinic|Week 7/)
  })

  it("badges Messages with the inbox's own unread count", () => {
    expect(page).toContain("msgs: unreadThreads(messagesQuery.data?.threads)")
    expect(page).not.toMatch(/msgs:\s*2\b/)
  })

  it("writes Q57's removed-upload line with its straight quotes", () => {
    expect(page).toContain(
      "text: `Removed failed upload — '${r.title}' · nothing was published`"
    )
    expect(page).not.toMatch(/Removed failed upload — “/)
  })
})

describe("the upload modal's credit", () => {
  const modal = code("modules/portal/components/UploadMedia.tsx")

  it("credits the signed-in person, not the canvas's lecturer", () => {
    expect(modal).toContain('by: isAdmin ? "Uploaded by registry" : by,')
    expect(modal).not.toMatch(/Dr\. F\. Adeyemi/)
  })

  it("is handed that person by the page", () => {
    expect(code("app/(portal)/portal/page.tsx")).toContain("by={me}")
  })
})

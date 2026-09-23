import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  courseStats,
  enrolledStat,
  lessonsStat,
  nextAssessmentStat,
  openDiscussionsStat,
  NO_COURSE_DETAIL,
  type CourseDetail,
} from "@/modules/portal/components/CourseCatalogue"
import { catalogueEmptyLine } from "@/modules/portal/data/courses"
import type { Course } from "@/modules/portal/seed"

/**
 * The expansion's six figures used to be keyed on the course CODE (G22).
 *
 * `c.code === "CSC 201" ? "78%" : "64%"`, and four more written the same way,
 * meant every real course in the estate read 78%/64% engagement, "1 + 1
 * draft" lessons, one open discussion and "Exam · draft" — whatever was
 * actually on it. These tests are written around a course the canvas never
 * drew, because that is the course the old code answered wrongly.
 */

function course(over: Partial<Course> = {}): Course {
  return {
    code: "MTH 104",
    title: "Linear Algebra",
    dept: "Mathematics",
    level: "100L",
    lect: "Dr. A. Bello",
    students: 240,
    media: 4,
    ...over,
  }
}

/** A fixed "now", so "next" means next relative to something stated. */
const NOW = new Date("2026-09-19T09:00:00.000Z")

describe("the course expansion's figures", () => {
  it("counts a course the canvas never drew off its own records", () => {
    const detail: CourseDetail = {
      enrolled: 312,
      lessons: [
        { status: "PUBLISHED" },
        { status: "PUBLISHED" },
        { status: "PUBLISHED" },
        { status: "PUBLISHED" },
        { status: "PUBLISHED" },
      ],
      discussions: [
        { status: "PUBLISHED", closed: false },
        { status: "PUBLISHED", closed: false },
        { status: "PUBLISHED", closed: true },
        { status: "DRAFT", closed: false },
      ],
      papers: [
        {
          id: 7,
          kind: "EXAM",
          status: "PUBLISHED",
          opensAt: "2026-10-14T08:00:00.000Z",
          closesAt: "2026-10-14T22:59:00.000Z",
        },
      ],
    }

    const stats = courseStats(course(), detail, NOW)

    expect(stats).toEqual([
      { k: "Enrolled", v: "312" },
      { k: "Engagement", v: "—" },
      { k: "Lessons", v: "5 published" },
      { k: "Media", v: "4" },
      { k: "Open discussions", v: "2" },
      { k: "Next assessment", v: "Exam · 14 Oct" },
    ])

    // None of the fixtures the code keyed on survive anywhere in the answer.
    const rendered = JSON.stringify(stats)

    for (const fixture of [
      "78%",
      "64%",
      "3 published",
      "1 + 1 draft",
      "Quiz · 3 Sep",
      "Exam · draft",
    ]) {
      expect(rendered).not.toContain(fixture)
    }
  })

  it("gives the canvas's own course the same treatment as any other", () => {
    // The point of the fix: CSC 201 is not a special case any more. Handed the
    // records above, it answers exactly what MTH 104 answers.
    const detail: CourseDetail = {
      enrolled: 312,
      lessons: [{ status: "PUBLISHED" }, { status: "DRAFT" }],
      discussions: [{ status: "PUBLISHED", closed: false }],
      papers: [],
    }

    expect(courseStats(course({ code: "CSC 201" }), detail, NOW)).toEqual(
      courseStats(course({ code: "MTH 104" }), detail, NOW)
    )
  })

  it("reads an em dash for everything nobody has answered yet", () => {
    expect(
      courseStats(course({ students: 0, media: 0 }), NO_COURSE_DETAIL, NOW)
    ).toEqual([
      { k: "Enrolled", v: "—" },
      { k: "Engagement", v: "—" },
      { k: "Lessons", v: "—" },
      { k: "Media", v: "0" },
      { k: "Open discussions", v: "—" },
      { k: "Next assessment", v: "—" },
    ])
  })

  it("never states an engagement figure — nothing measures one", () => {
    const engagement = courseStats(course(), NO_COURSE_DETAIL, NOW).find(
      (s) => s.k === "Engagement"
    )

    expect(engagement?.v).toBe("—")
  })
})

describe("enrolledStat", () => {
  it("states the gradebook's count for the term", () => {
    expect(enrolledStat(1240, 3)).toBe((1240).toLocaleString())
  })

  it("falls back to the catalogue row where no term aggregate exists", () => {
    expect(enrolledStat(null, 240)).toBe((240).toLocaleString())
  })

  it("stays an em dash where the row reports nothing either", () => {
    // The STUDENTS column's own rule: the list endpoint reports neither
    // "nobody" nor "not counted", so a zero cannot be read as either.
    expect(enrolledStat(null, 0)).toBe("—")
  })

  it("states a real zero the gradebook DID count", () => {
    expect(enrolledStat(0, 240)).toBe("0")
  })
})

describe("lessonsStat", () => {
  it("names only the published ones when nothing is in draft", () => {
    expect(
      lessonsStat([
        { status: "PUBLISHED" },
        { status: "PUBLISHED" },
        { status: "PUBLISHED" },
      ])
    ).toBe("3 published")
  })

  it("adds the drafts on, in the canvas's own form", () => {
    expect(lessonsStat([{ status: "PUBLISHED" }, { status: "DRAFT" }])).toBe(
      "1 + 1 draft"
    )
  })

  it("pluralises past one draft", () => {
    expect(
      lessonsStat([
        { status: "PUBLISHED" },
        { status: "DRAFT" },
        { status: "DRAFT" },
      ])
    ).toBe("1 + 2 drafts")
  })

  it("states a course with nothing written on it as none published", () => {
    expect(lessonsStat([])).toBe("0 published")
  })

  it("stays an em dash until the offering has been read", () => {
    expect(lessonsStat(null)).toBe("—")
  })
})

describe("openDiscussionsStat", () => {
  it("counts only threads a student can post in", () => {
    expect(
      openDiscussionsStat([
        { status: "PUBLISHED", closed: false },
        // Shut by the clock — readable, not postable.
        { status: "PUBLISHED", closed: true },
        // Nobody can see it at all.
        { status: "DRAFT", closed: false },
      ])
    ).toBe("1")
  })

  it("states a real zero", () => {
    expect(openDiscussionsStat([{ status: "DRAFT", closed: false }])).toBe("0")
  })

  it("stays an em dash until the offering has been read", () => {
    expect(openDiscussionsStat(null)).toBe("—")
  })
})

describe("nextAssessmentStat", () => {
  const paper = (
    over: Partial<{
      id: number
      kind: "QUIZ" | "EXAM"
      status: string
      opensAt: string | null
      closesAt: string | null
    }> = {}
  ) => ({
    id: 1,
    kind: "QUIZ" as const,
    status: "PUBLISHED",
    opensAt: "2026-10-01T09:00:00.000Z",
    closesAt: "2026-10-01T22:59:00.000Z",
    ...over,
  })

  it("names the soonest paper students have not reached yet, day first", () => {
    expect(
      nextAssessmentStat(
        [
          paper({ id: 1, kind: "EXAM", opensAt: "2026-11-02T09:00:00.000Z" }),
          paper({ id: 2, kind: "QUIZ", opensAt: "2026-09-23T09:00:00.000Z" }),
        ],
        NOW
      )
    ).toBe("Quiz · 23 Sep")
  })

  it("dates a paper that opened on publication by when it closes", () => {
    expect(
      nextAssessmentStat(
        [paper({ opensAt: null, closesAt: "2026-09-30T22:59:00.000Z" })],
        NOW
      )
    ).toBe("Quiz · 30 Sep")
  })

  it("skips a paper whose window has already gone by", () => {
    expect(
      nextAssessmentStat(
        [
          paper({
            id: 1,
            opensAt: "2026-08-01T09:00:00.000Z",
            closesAt: "2026-08-01T22:59:00.000Z",
          }),
        ],
        NOW
      )
    ).toBe("—")
  })

  it("names the oldest draft when nothing is scheduled", () => {
    expect(
      nextAssessmentStat(
        [
          paper({
            id: 9,
            kind: "QUIZ",
            status: "DRAFT",
            opensAt: null,
            closesAt: null,
          }),
          paper({
            id: 4,
            kind: "EXAM",
            status: "DRAFT",
            opensAt: null,
            closesAt: null,
          }),
        ],
        NOW
      )
    ).toBe("Exam · draft")
  })

  it("prefers a scheduled paper over a draft", () => {
    expect(
      nextAssessmentStat(
        [
          paper({
            id: 1,
            kind: "EXAM",
            status: "DRAFT",
            opensAt: null,
            closesAt: null,
          }),
          paper({ id: 2, kind: "QUIZ", opensAt: "2026-09-23T09:00:00.000Z" }),
        ],
        NOW
      )
    ).toBe("Quiz · 23 Sep")
  })

  it("stays an em dash on a course with no papers at all", () => {
    expect(nextAssessmentStat([], NOW)).toBe("—")
  })

  it("stays an em dash until the papers have been read", () => {
    expect(nextAssessmentStat(null, NOW)).toBe("—")
  })
})

/**
 * The wiring behind the table, scanned rather than rendered.
 *
 * This suite has no JSX runner (vitest.config.ts), so nothing mounts the page
 * or presses a button; these guard that the receipt for an import nobody
 * performs has gone, and that each action in an expanded row carries that
 * row's course. The convention is W3-P-1's.
 */
const SRC = path.resolve(process.cwd(), "src")

/** The source with its comments removed, so only code is scanned. */
function code(rel: string): string {
  return readFileSync(path.join(SRC, rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

/** The `<CourseCatalogue …/>` element alone, props and all. */
function catalogueElement(): string {
  const page = code("app/(portal)/portal/page.tsx")
  const at = page.indexOf("<CourseCatalogue")

  expect(at, "the page still mounts CourseCatalogue").toBeGreaterThan(-1)

  return page.slice(at, page.indexOf("/>", at) + 2)
}

describe("the portal page's course catalogue", () => {
  const page = code("app/(portal)/portal/page.tsx")
  const table = code("modules/portal/components/CourseCatalogue.tsx")

  it("no longer announces a course import that never happened", () => {
    // G21: "Import courses (CSV)" uploaded nothing and pushed a notification
    // promising a validation report. The only import endpoint in the estate
    // is the console's, which an institution's own admin cannot reach.
    //
    // Scoped to the CATALOGUE's own element rather than the whole page: the
    // student roll on the same page took a real `onImport` (the registry's
    // roll import, behind its permission), and a page-wide ban on the word
    // would refuse that too — reading as "no import anywhere", which is not
    // what G21 says.
    expect(page).not.toMatch(/Course import queued/)
    expect(catalogueElement()).not.toMatch(/onImport/)
  })

  it("withholds the control rather than disabling it", () => {
    // The media upload's seam: an absent handler, and no slot occupied.
    expect(table).toMatch(/onImport\?: \(\) => void/)
    expect(table).toMatch(/isAdmin && onImport !== undefined/)
  })

  it("hands the table the open row and what was read about it", () => {
    expect(page).toMatch(/open=\{openCourse\}/)
    expect(page).toMatch(/onOpen=\{setOpenCourse\}/)
    expect(page).toMatch(/detail=\{courseDetail\}/)
  })

  it("addresses the detail reads to the open course's own offering", () => {
    expect(page).toMatch(
      /coursewareQueryOptions\.authored\(openOffering \?\? 0\)/
    )
    expect(page).toMatch(
      /discussionsQueryOptions\.forOffering\(openOffering \?\? 0\)/
    )
    expect(page).toMatch(
      /openOffering = offeringFor\(openCourse, authorableQuery\.data \?\? \[\]\)/
    )
  })

  it("draws the six figures from the stats, not from the course code", () => {
    expect(table).toMatch(/courseStats\(c, detail\)\.map/)
    expect(table).not.toMatch(/c\.code === "CSC 201"/)
  })

  it("carries the row's course into every action it offers", () => {
    // IP:3034-3038 — lsCourse, lvCourse, bldCourse, dcCourse, grCourse.
    const from = page.indexOf("actionsFor={(c) => [")
    const to = page.indexOf("Open gradebook")

    expect(from).toBeGreaterThan(-1)
    expect(to).toBeGreaterThan(from)

    const actions = page.slice(from, to)

    expect(actions.match(/setComposerCourse\(c\.code\)/g)).toHaveLength(4)
    expect(page).toMatch(/setGradeCourse\(c\.code\)/)
  })

  it("opens a composer reached from its own screen on no course", () => {
    // Otherwise the next lesson composed from the Lessons screen arrives
    // carrying whichever course the catalogue was last expanded at. Five
    // resets, not three: the lesson, live-class and discussion screens' own
    // "New…" buttons, plus BOTH paths into the assessment builder — the
    // Assessments screen's "New quiz or exam" and the OCR pass that opens the
    // builder behind it. The builder reads no preselect yet (W3-ASMT-3 holds
    // that file), so those two clear a value nothing reads today; they are
    // what stops the leak the day it does read one.
    expect(page.match(/setComposerCourse\(null\)/g)).toHaveLength(5)
  })

  it("preselects only where the composer can act on that course", () => {
    // The catalogue's rows are courses this lecturer may MARK; the live-class
    // and discussion composers offer the ones they may SET WORK ON. Handing a
    // course from the first list into the second opens a composer on a course
    // that is not among its own chips, with a Save the server refuses.
    expect(page).toMatch(
      /composerCourseHere = \(authorableQuery\.data \?\? \[\]\)\.some\(/
    )
    // Three now, not two: the assessment builder reads a preselect since
    // W3-ASMT-3, so it takes the same checked course as the live-class and
    // discussion composers rather than the catalogue's raw row. No composer
    // opens on a course its own chips do not offer.
    expect(page.match(/initialCourse=\{composerCourseHere\}/g)).toHaveLength(3)
    expect(page).not.toMatch(/initialCourse=\{composerCourse\}/)
  })
})

/**
 * The line under an empty table, which used to be the admin's line for
 * everybody (bundle 67, ruling 42).
 *
 * A lecturer holding no offerings falls through the same branch as an admin
 * of a school that has imported nothing, and was told the catalogue "fills
 * from a bulk import" — an import a lecturer has no way to run, about a
 * catalogue that is very probably full. The ruling gives that reader the
 * fact that is actually theirs: the courses exist, none are theirs yet, and
 * the admin is who changes that.
 */
describe("the empty catalogue's line", () => {
  it("sends a lecturer with nothing assigned to their admin", () => {
    expect(catalogueEmptyLine("", false)).toBe(
      "No courses assigned yet — your admin assigns them from the catalogue."
    )
    expect(catalogueEmptyLine("   ", false)).toBe(
      "No courses assigned yet — your admin assigns them from the catalogue."
    )
  })

  it("never offers a lecturer the import they cannot run", () => {
    expect(catalogueEmptyLine("", false)).not.toMatch(/bulk import/)
  })

  it("keeps the admin on bundle 63's bulk-import sentence", () => {
    expect(catalogueEmptyLine("", true)).toBe(
      "The catalogue fills from a bulk import — nothing is typed in by hand."
    )
  })

  it("says nothing matched for either role once a search is typed", () => {
    // A search that found nothing is a fact about the search, not about who
    // is reading, so the two roles answer the same here.
    expect(catalogueEmptyLine("csc 999", false)).toBe(
      "No courses match your search."
    )
    expect(catalogueEmptyLine("csc 999", true)).toBe(
      "No courses match your search."
    )
  })

  it("draws the table's line with the role the table already knows", () => {
    // The seam the fix turns on: the component held isAdmin all along (it
    // decides which rows expand) and simply was not passing it down.
    expect(code("modules/portal/components/CourseCatalogue.tsx")).toMatch(
      /\bcatalogueEmptyLine\(q, isAdmin\)/
    )
  })
})

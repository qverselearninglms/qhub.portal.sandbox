import { describe, expect, it } from "vitest"
import {
  catalogueEmptyLine,
  catalogueFooter,
  catalogueSub,
} from "@/modules/portal/data/courses"

describe("the course catalogue's copy", () => {
  it("says an empty catalogue fills from a bulk import", () => {
    // Bundle 63, ruling 7 — which also mends the canvas's "the bulk import
    // or a bulk import". Bundle 67's ruling 42 narrows it to the admin: the
    // lecturer's own empty line is covered in CourseCatalogue.test.ts.
    expect(catalogueEmptyLine("", true)).toBe(
      "The catalogue fills from a bulk import — nothing is typed in by hand."
    )
    expect(catalogueEmptyLine("   ", true)).toBe(
      "The catalogue fills from a bulk import — nothing is typed in by hand."
    )
  })

  it("says nothing matched once a search is typed", () => {
    expect(catalogueEmptyLine("csc 999", true)).toBe(
      "No courses match your search."
    )
  })

  it("tells an admin how many rows are shown and where they come from", () => {
    expect(catalogueSub(true, 12)).toBe(
      "12 shown · the catalogue is fed by bulk import"
    )
  })

  it("tells a lecturer the courses are theirs this session", () => {
    expect(catalogueSub(false, 12)).toBe(
      "The courses assigned to you this session"
    )
  })

  it("footers an admin's table with where rows come from", () => {
    expect(catalogueFooter(true)).toBe(
      "Courses are never typed in by hand — rows arrive validated from a bulk import, and media/announcement targeting validates against this list."
    )
  })

  it("footers a lecturer's table with who assigns courses", () => {
    expect(catalogueFooter(false)).toBe(
      "Course assignment is managed by your registry — raise it with them if a course is missing."
    )
  })

  it("names no SIS anywhere", () => {
    // Bundle 60's Q26: there is no SIS sync behind the catalogue.
    const lines = [
      catalogueEmptyLine("", true),
      catalogueEmptyLine("", false),
      catalogueEmptyLine("csc", true),
      catalogueSub(true, 1),
      catalogueSub(false, 1),
      catalogueFooter(true),
      catalogueFooter(false),
    ]

    for (const line of lines) expect(line).not.toMatch(/\bSIS\b/)
  })
})

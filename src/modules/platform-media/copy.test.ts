import { describe, expect, it } from "vitest"
import { COURSE_NOT_IN_CATALOGUE } from "@/modules/platform-media/copy"

describe("the upload dialog's course search", () => {
  it("says an unmatched course arrives by bulk import, not here", () => {
    expect(COURSE_NOT_IN_CATALOGUE).toBe(
      "Not in this school's catalogue — courses arrive via bulk import, not here."
    )
  })

  it("names no SIS", () => {
    // Bundle 60's Q26: there is no SIS sync behind the catalogue.
    expect(COURSE_NOT_IN_CATALOGUE).not.toMatch(/\bSIS\b/)
  })
})

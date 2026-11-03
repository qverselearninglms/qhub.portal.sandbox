import { describe, expect, it } from "vitest"

import {
  levelLabel,
  standingDate,
  standingLine,
  weekLabel,
} from "@/modules/learn/standing"

describe("levelLabel", () => {
  it("renders the institution's vocabulary, not the canvas's first draft", () => {
    expect(levelLabel({ numericValue: 100 })).toBe("100L")
    expect(levelLabel({ numericValue: 200 })).toBe("200L")
  })

  it("is dropped rather than guessed when there is no level", () => {
    // undefined, so standingLine filters it out along with its separator.
    expect(levelLabel(null)).toBeUndefined()
    expect(levelLabel(undefined)).toBeUndefined()
  })

  /**
   * B160 §6's only exception, and THE PAIR IS THE TEST.
   *
   * Both rungs below HAVE a name. The polytechnic one is flagged and reads
   * "ND1"; the ordinary one is not and still reads "500L". A version that
   * preferred `name` whenever present — which is the obvious widening, and
   * what the first build order asked for — would pass the first assertion and
   * fail the second, rendering "Year 5" for every school in the estate.
   */
  it("shows a named rung's own name, and only when the programme named it", () => {
    expect(
      levelLabel({ numericValue: 110, name: "ND1", isNamedRung: true })
    ).toBe("ND1")

    expect(
      levelLabel({ numericValue: 500, name: "Year 5", isNamedRung: false })
    ).toBe("500L")
  })

  /**
   * AND A MISSING FLAG IS BUNDLE 28, which is what every response carried
   * before the field existed and what every non-polytechnic carries now.
   */
  it("falls back to the numeric form when nothing says the rung is named", () => {
    expect(levelLabel({ numericValue: 200, name: "200 Level" })).toBe("200L")
    expect(levelLabel({ numericValue: 500, name: "Year 5" })).toBe("500L")
  })

  /** A flag with no name to show must not render "undefined". */
  it("ignores the flag when there is no name behind it", () => {
    expect(levelLabel({ numericValue: 110, isNamedRung: true })).toBe("110L")
    expect(levelLabel({ numericValue: 110, name: "", isNamedRung: true })).toBe(
      "110L"
    )
    expect(
      levelLabel({ numericValue: 110, name: null, isNamedRung: true })
    ).toBe("110L")
  })
})

describe("weekLabel", () => {
  it("counts the week within the semester", () => {
    expect(weekLabel({ current: 6, total: 13 })).toBe("week 6 of 13")
  })

  it("says 'session break' rather than inventing a week", () => {
    // The backend returns null between semesters; a week number there would
    // be a fiction.
    expect(weekLabel(null)).toBe("session break")
    expect(weekLabel(undefined)).toBe("session break")
  })
})

// Friday 4 September 2026, 10:00 WAT.
const FRI_4_SEP = new Date("2026-09-04T09:00:00Z")

describe("standingDate", () => {
  it("is the weekday form: three letters, no comma, day first", () => {
    // README bundle 63: "Fri 4 Sep", where the canvas drew "Friday, Sep 4".
    expect(standingDate(FRI_4_SEP)).toBe("Fri 4 Sep")
  })

  it("does not pad a single-digit day", () => {
    expect(standingDate(new Date("2026-01-01T09:00:00Z"))).toBe("Thu 1 Jan")
  })

  it("handles a two-digit day and the last month", () => {
    expect(standingDate(new Date("2026-12-25T09:00:00Z"))).toBe("Fri 25 Dec")
  })

  it("names Lagos's day, not the browser's, at WAT midnight", () => {
    // 23:30Z on Thursday 3 September is 00:30 on Friday the 4th in Lagos,
    // still Thursday afternoon in Los Angeles.
    expect(standingDate(new Date("2026-09-03T23:30:00Z"))).toBe("Fri 4 Sep")
    // 22:30Z on Friday the 4th is still Friday in Lagos, Saturday in Tokyo.
    expect(standingDate(new Date("2026-09-04T22:30:00Z"))).toBe("Fri 4 Sep")
  })
})

describe("standingLine", () => {
  it("renders every part, each behind its own separator", () => {
    expect(
      standingLine({
        level: "200L",
        programme: "Computer Science",
        date: FRI_4_SEP,
        week: "week 6 of 13",
      })
    ).toBe(" · 200L · Computer Science · Fri 4 Sep · week 6 of 13")
  })

  it("drops a missing field and its separator, leaving no gap", () => {
    // The reason parts carry their own separator rather than being joined by
    // one: a student with no programme recorded must not render "· ·".
    const line = standingLine({
      level: "200L",
      date: FRI_4_SEP,
      week: "week 6 of 13",
    })

    expect(line).toBe(" · 200L · Fri 4 Sep · week 6 of 13")
    expect(line).not.toContain("·  ·")
  })

  it("treats an empty string the same as a missing field", () => {
    expect(standingLine({ level: "", programme: "", date: FRI_4_SEP })).toBe(
      " · Fri 4 Sep"
    )
  })

  it("takes 'session break' where a week number would go", () => {
    expect(
      standingLine({ level: "200L", date: FRI_4_SEP, week: "session break" })
    ).toBe(" · 200L · Fri 4 Sep · session break")
  })

  it("still leads with a separator when the date is all there is", () => {
    // The matric number is rendered before this string, so the leading
    // separator belongs to the line rather than to the banner.
    expect(standingLine({ date: FRI_4_SEP })).toBe(" · Fri 4 Sep")
  })
})

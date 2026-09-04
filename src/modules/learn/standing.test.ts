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

const FRI_4_SEP = new Date(2026, 8, 4)

describe("standingDate", () => {
  it("formats the canvas's way, with no leading zero", () => {
    expect(standingDate(FRI_4_SEP)).toBe("Friday, Sep 4")
  })

  it("does not pad a single-digit day", () => {
    expect(standingDate(new Date(2026, 0, 1))).toBe("Thursday, Jan 1")
  })

  it("handles a two-digit day and the last month", () => {
    expect(standingDate(new Date(2026, 11, 25))).toBe("Friday, Dec 25")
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
    ).toBe(" · 200L · Computer Science · Friday, Sep 4 · week 6 of 13")
  })

  it("drops a missing field and its separator, leaving no gap", () => {
    // The reason parts carry their own separator rather than being joined by
    // one: a student with no programme recorded must not render "· ·".
    const line = standingLine({
      level: "200L",
      date: FRI_4_SEP,
      week: "week 6 of 13",
    })

    expect(line).toBe(" · 200L · Friday, Sep 4 · week 6 of 13")
    expect(line).not.toContain("·  ·")
  })

  it("treats an empty string the same as a missing field", () => {
    expect(standingLine({ level: "", programme: "", date: FRI_4_SEP })).toBe(
      " · Friday, Sep 4"
    )
  })

  it("takes 'session break' where a week number would go", () => {
    expect(
      standingLine({ level: "200L", date: FRI_4_SEP, week: "session break" })
    ).toBe(" · 200L · Friday, Sep 4 · session break")
  })

  it("still leads with a separator when the date is all there is", () => {
    // The matric number is rendered before this string, so the leading
    // separator belongs to the line rather than to the banner.
    expect(standingLine({ date: FRI_4_SEP })).toBe(" · Friday, Sep 4")
  })
})

import { describe, expect, it } from "vitest"

import {
  attempts,
  meta,
  startable,
  toSittableRow,
} from "@/modules/learn/data/sittable"
import type { WireSittable } from "@/modules/learn/data/sittable"

const paper = (over: Partial<WireSittable> = {}): WireSittable => ({
  id: 1,
  kind: "QUIZ",
  title: "Week 6 quiz — trees",
  courseCode: "CSC 201",
  opensAt: null,
  closesAt: null,
  timeLimitSeconds: 1800,
  questionCount: 12,
  totalPoints: 24,
  attemptsUsed: 0,
  maxAttempts: 1,
  attemptsRemaining: 1,
  open: true,
  questionKinds: ["MCQ"],
  ...over,
})

describe("whether a paper can be started here", () => {
  it("offers a single-select paper inside its window", () => {
    expect(startable(paper())).toBe(true)
  })

  it("does not offer one the server says is shut", () => {
    expect(startable(paper({ open: false }))).toBe(false)
  })

  it("offers every kind now that all four have a body", () => {
    // Q117 drew the other three. Before it, a paper needing a textarea could
    // not be opened at all.
    expect(
      startable(paper({ questionKinds: ["MCQ", "MULTI", "SHORT", "ESSAY"] }))
    ).toBe(true)
  })

  it("offers an untimed paper", () => {
    // Q124. It used to be refused because the runner's countdown was required
    // and auto-submitted at zero — an untimed paper arrived as zero and
    // submitted itself blank. The runner has an untimed state now.
    expect(startable(paper({ timeLimitSeconds: null }))).toBe(true)
  })

  it("still refuses a kind nothing can draw", () => {
    expect(startable(paper({ questionKinds: ["DIAGRAM"] }))).toBe(false)
  })

  it("carries no Start on the row it cannot start", () => {
    expect(toSittableRow(paper()).cta).toBe("Start")
    expect(toSittableRow(paper({ open: false })).cta).toBeUndefined()
  })
})

describe("the row", () => {
  it("says EXAM for an exam, now that a source exists", () => {
    // Q104 removed the pill "until a source exists" and stated the mechanism
    // for its return: drive kind off the row. Papers authored in QHub carry it.
    expect(toSittableRow(paper({ kind: "EXAM" })).kind).toBe("EXAM")
  })

  it("never claims a mark", () => {
    const row = toSittableRow(paper())

    expect(row.mark).toBe("—")
    expect(row.marked).toBe(false)
  })

  it("drops each meta part with its separator", () => {
    expect(meta(paper({ courseCode: null, timeLimitSeconds: null }))).toBe(
      "12 questions · 24 pts"
    )
    expect(meta(paper())).toBe("CSC 201 · 12 questions · 24 pts · 30 min")
  })

  it("counts one question as one question", () => {
    expect(meta(paper({ questionCount: 1 }))).toContain("1 question ·")
  })

  it("says an hour as an hour", () => {
    expect(meta(paper({ timeLimitSeconds: 3600 }))).toContain("1h")
  })
})

describe("the attempts line", () => {
  it("drops entirely when nothing counts attempts", () => {
    // Q104: absence is true, a zeroed counter is not.
    expect(attempts(paper({ maxAttempts: null }))).toBeUndefined()
  })

  it("uses the canvas's forms", () => {
    expect(attempts(paper({ attemptsUsed: 0, maxAttempts: 1 }))).toBe(
      "0 of 1 attempts"
    )
    expect(attempts(paper({ attemptsUsed: 1, maxAttempts: 2 }))).toBe(
      "1 of 2 attempts used · best kept"
    )
    expect(attempts(paper({ attemptsUsed: 1, maxAttempts: 1 }))).toBe(
      "1 of 1 attempts used"
    )
  })
})

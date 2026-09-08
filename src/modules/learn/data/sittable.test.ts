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
  inProgressAttemptId: null,
  questionKinds: ["MCQ"],
  outcomeState: "NONE",
  outcomeScore: null,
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
    expect(toSittableRow(paper()).cta).toBe("Start attempt")
    expect(toSittableRow(paper({ open: false })).cta).toBeUndefined()
  })
})

describe("the row", () => {
  it("says EXAM for an exam, now that a source exists", () => {
    // Q104 removed the pill "until a source exists" and stated the mechanism
    // for its return: drive kind off the row. Papers authored in QHub carry it.
    expect(toSittableRow(paper({ kind: "EXAM" })).kind).toBe("EXAM")
  })

  it("never claims a mark before one is sat", () => {
    const row = toSittableRow(paper())

    expect(row.mark).toBe("—")
    expect(row.markTone).toBe("none")
    expect(row.badge).toBeUndefined()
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

describe("the student's own result on the paper's own row (Q128)", () => {
  it("says submitted, not a zero, while a person still has to mark it", () => {
    // The student did the work. A zero would say they earned nothing for it,
    // which is a claim about a script nobody has read.
    const row = toSittableRow(
      paper({ outcomeState: "AWAITING", attemptsUsed: 1 })
    )

    expect(row.mark).toBe("submitted")
    expect(row.markTone).toBe("submitted")
    expect(row.badge).toEqual({ text: "AWAITING GRADING", tone: "warn" })
  })

  it("states the mark and its percentage once released", () => {
    const row = toSittableRow(
      paper({ outcomeState: "RELEASED", outcomeScore: 13, totalPoints: 20 })
    )

    expect(row.mark).toBe("13/20 · 65%")
    expect(row.markTone).toBe("marked")
    expect(row.badge).toEqual({ text: "GRADED", tone: "accent" })
  })

  it("keeps waiting when a release carries no figure", () => {
    // release() refuses while anything is unmarked, so this should not arise.
    // If it ever does, the row must not announce a mark nobody wrote.
    const row = toSittableRow(
      paper({ outcomeState: "RELEASED", outcomeScore: null })
    )

    expect(row.mark).toBe("—")
    expect(row.markTone).toBe("none")
    expect(row.badge).toBeUndefined()
  })

  it("does not divide by a paper worth nothing", () => {
    // "NaN%" on a student's row is worse than a plain zero beside a real score.
    const row = toSittableRow(
      paper({ outcomeState: "RELEASED", outcomeScore: 0, totalPoints: 0 })
    )

    expect(row.mark).toBe("0/0 · 0%")
    expect(row.mark).not.toContain("NaN")
    expect(row.mark).not.toContain("Infinity")
  })

  it("rounds the percentage rather than printing its tail", () => {
    const row = toSittableRow(
      paper({ outcomeState: "RELEASED", outcomeScore: 1, totalPoints: 3 })
    )

    expect(row.mark).toBe("1/3 · 33%")
  })

  it("still offers a resit while the first attempt awaits marking", () => {
    // A second attempt is the student's to take; it does not wait on the
    // first being marked. The badge stays, because that attempt is still owed.
    const row = toSittableRow(
      paper({
        outcomeState: "AWAITING",
        attemptsUsed: 1,
        maxAttempts: 2,
        attemptsRemaining: 1,
      })
    )

    expect(row.cta).toBe("Start attempt")
    expect(row.badge).toEqual({ text: "AWAITING GRADING", tone: "warn" })
  })
})

describe("resuming an attempt already under way", () => {
  it("offers a way back in even though a new one cannot be started", () => {
    // On a one-attempt paper `open` is false PRECISELY because an attempt
    // exists. That is what locked a student out of an exam they were sitting.
    const row = toSittableRow(
      paper({ open: false, attemptsRemaining: 0, inProgressAttemptId: 42 })
    )

    expect(row.cta).toBe("Resume attempt")
    expect(row.resumeAttemptId).toBe(42)
  })

  it("says a clock is running, above whatever a previous go scored", () => {
    const row = toSittableRow(
      paper({ open: false, inProgressAttemptId: 42, outcomeState: "AWAITING" })
    )

    expect(row.badge).toEqual({
      text: "IN PROGRESS · clock running",
      tone: "accent",
    })
  })

  it("offers nothing back into a paper the runner cannot draw", () => {
    // Same gate as starting one: a paper that cannot be presented must not
    // offer a way in, resumed or not.
    const row = toSittableRow(
      // A kind outside the four bodies the runner draws — not ESSAY, which
      // bundle 48 added.
      paper({
        open: false,
        inProgressAttemptId: 42,
        questionKinds: ["MATCHING"],
      })
    )

    expect(row.cta).toBeUndefined()
    expect(row.resumeAttemptId).toBeUndefined()
  })

  it("resumes rather than starts when both are possible", () => {
    const row = toSittableRow(paper({ open: true, inProgressAttemptId: 42 }))

    expect(row.cta).toBe("Resume attempt")
  })

  it("carries the paper id on every row, so nothing is matched by title", () => {
    // Two papers can share a name; matching on it starts the wrong one.
    expect(toSittableRow(paper({ id: 7 })).paperId).toBe(7)
  })

  it("offers no resume when there is no attempt to go back into", () => {
    const row = toSittableRow(paper())

    expect(row.cta).toBe("Start attempt")
    expect(row.resumeAttemptId).toBeUndefined()
  })
})

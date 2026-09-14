import { describe, expect, it } from "vitest"

import {
  closingLabel,
  questionIdAt,
  runnerCanDraw,
  secondsLeft,
  toAnswerStep,
  toRunnerAnswers,
  toRunnerFlags,
  toRunnerQuestions,
} from "@/modules/learn/data/exam"
import type { WireAttempt } from "@/services/examApi"

// Deliberately out of order, so every test proves the mapping sorts by the
// engine's `position` rather than trusting the array it arrived in.
const attempt = (over: Partial<WireAttempt> = {}): WireAttempt => ({
  id: 7,
  assessmentId: 1,
  title: "Week 6 quiz — trees",
  kind: "QUIZ",
  attemptNo: 1,
  startedAt: "2026-09-07T09:00:00Z",
  expiresAt: "2026-09-07T09:30:00Z",
  timeLimitSeconds: 1800,
  serverTime: "2026-09-07T09:05:00Z",
  status: "IN_PROGRESS",
  totalPoints: 5,
  questions: [
    {
      id: 92,
      position: 2,
      kind: "MCQ",
      prompt: "Second",
      points: 3,
      options: [
        { id: 501, position: 1, body: "A" },
        { id: 502, position: 2, body: "B" },
      ],
    },
    {
      id: 41,
      position: 1,
      kind: "MCQ",
      prompt: "First",
      points: 2,
      options: [
        { id: 301, position: 1, body: "Binary search" },
        { id: 302, position: 2, body: "Linear scan" },
      ],
    },
  ],
  answers: {},
  flagged: [],
  ...over,
})

describe("what the runner can present", () => {
  it("draws a single-select paper", () => {
    expect(runnerCanDraw(["MCQ"])).toBe(true)
  })

  it("draws all four bodies", () => {
    // Q117 drew the other three: a checkbox list, a one-line input and a
    // textarea. Before it, a paper containing any of them could not be opened.
    expect(runnerCanDraw(["MULTI"])).toBe(true)
    expect(runnerCanDraw(["SHORT"])).toBe(true)
    expect(runnerCanDraw(["ESSAY"])).toBe(true)
    expect(runnerCanDraw(["MCQ", "MULTI", "SHORT", "ESSAY"])).toBe(true)
  })

  it("still declines a kind nothing has a body for", () => {
    // The check stays: a kind added to the schema without a control drawn for
    // it must not silently render as a blank space a student cannot answer in.
    expect(runnerCanDraw(["MCQ", "DIAGRAM"])).toBe(false)
  })

  it("declines a paper with no questions at all", () => {
    expect(runnerCanDraw([])).toBe(false)
  })
})

describe("the paper, in the runner's shape", () => {
  it("orders by the engine's position, not by the array", () => {
    expect(toRunnerQuestions(attempt()).map((q) => q.prompt)).toEqual([
      "First",
      "Second",
    ])
  })

  it("carries the options in their own order", () => {
    expect(toRunnerQuestions(attempt())[0].options).toEqual([
      "Binary search",
      "Linear scan",
    ])
  })
})

describe("resuming", () => {
  it("returns the student to the answers they gave", () => {
    const a = attempt({ answers: { "41": [302], "92": [501] } })

    // Question 41 is position 1 → runner index 0; option 302 is its second.
    expect(toRunnerAnswers(a)).toEqual({ 0: 1, 1: 0 })
  })

  it("drops an answer whose option the paper no longer has", () => {
    // A question edited between attempts is not a reason to show a selection
    // that is not on the screen.
    expect(toRunnerAnswers(attempt({ answers: { "41": [999] } }))).toEqual({})
  })

  it("ignores an empty answer rather than selecting the first option", () => {
    expect(toRunnerAnswers(attempt({ answers: { "41": [] } }))).toEqual({})
  })

  it("brings back the flags", () => {
    expect(toRunnerFlags(attempt({ flagged: [92] }))).toEqual({ 1: true })
  })
})

describe("one answer, going the other way", () => {
  it("resolves a position to the ids the engine keys on", () => {
    expect(toAnswerStep(attempt(), 0, 1)).toEqual({
      questionId: 41,
      payload: [302],
    })
    expect(toAnswerStep(attempt(), 1, 0)).toEqual({
      questionId: 92,
      payload: [501],
    })
  })

  it("returns nothing rather than guessing when a position does not resolve", () => {
    // A step the engine cannot key is better dropped than recorded against
    // whichever question happened to sit at that index.
    expect(toAnswerStep(attempt(), 9, 0)).toBeNull()
    expect(toAnswerStep(attempt(), 0, 9)).toBeNull()
  })

  it("finds the question behind a flag", () => {
    expect(questionIdAt(attempt(), 0)).toBe(41)
    expect(questionIdAt(attempt(), 5)).toBeNull()
  })
})

describe("the clock", () => {
  it("counts from the server's time, not the browser's", () => {
    // The whole point: a device an hour fast must not shorten the paper.
    expect(secondsLeft(attempt())).toBe(1500)
  })

  it("never goes negative", () => {
    expect(secondsLeft(attempt({ serverTime: "2026-09-07T10:00:00Z" }))).toBe(0)
  })

  it("says nothing for an untimed paper rather than zero", () => {
    // Null is "no deadline". Zero would be a paper already over.
    expect(secondsLeft(attempt({ expiresAt: null }))).toBeNull()
  })
})

describe("closingLabel", () => {
  it('names the close day first — "15 Sep", never "September"', () => {
    expect(
      closingLabel(
        attempt({ timeLimitSeconds: null, expiresAt: "2026-09-15T12:00:00Z" })
      )
    ).toBe("15 Sep")
  })

  it("names the Lagos day, under Tokyo and Los Angeles alike", () => {
    // 23:59 WAT is 22:59Z — already the 16th in Tokyo.
    expect(
      closingLabel(
        attempt({ timeLimitSeconds: null, expiresAt: "2026-09-15T22:59:00Z" })
      )
    ).toBe("15 Sep")
    // 23:30Z on the 14th is the 15th in Lagos, still the 14th in Los Angeles.
    expect(
      closingLabel(
        attempt({ timeLimitSeconds: null, expiresAt: "2026-09-14T23:30:00Z" })
      )
    ).toBe("15 Sep")
  })

  it("drops the clause where no close was recorded, or it cannot be read", () => {
    expect(closingLabel(attempt({ expiresAt: null }))).toBeUndefined()
    expect(closingLabel(attempt({ expiresAt: "nonsense" }))).toBeUndefined()
  })
})

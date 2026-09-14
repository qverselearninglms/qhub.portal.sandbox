import { describe, expect, it } from "vitest"

import {
  isDraftWindow,
  toAssessmentRow,
  windowLabel,
  offeringFor,
  questionKind,
  timerLabel,
  timerSeconds,
  toNewQuestion,
  windowFor,
} from "@/modules/portal/data/authoring"
import type { BuilderQuestion } from "@/modules/portal/seed"
import type { WireAuthoredAssessment } from "@/services/assessmentAuthoringApi"

const NOW = new Date("2026-09-07T09:00:00Z")

describe("question kinds", () => {
  it("maps every type the builder offers", () => {
    // These four strings are the builder's TYPES array. If one is renamed and
    // this is not, the fallback silently turns it into an essay.
    expect(questionKind("Multiple choice")).toBe("MCQ")
    expect(questionKind("Multi-select")).toBe("MULTI")
    expect(questionKind("Short answer")).toBe("SHORT")
    expect(questionKind("Essay")).toBe("ESSAY")
  })

  it("falls back to the kind nothing auto-marks", () => {
    // An unknown type must not become a choice question: a choice question is
    // marked by machine, and marking an unmapped question by machine is how a
    // student gets a wrong score with no one in the loop.
    expect(questionKind("Matching pairs")).toBe("ESSAY")
  })
})

describe("timers", () => {
  it("reads the chips the builder shows", () => {
    expect(timerSeconds("30 min")).toBe(1800)
    expect(timerSeconds("1h")).toBe(3600)
    expect(timerSeconds("3h")).toBe(10800)
  })

  it("treats none and unset as untimed rather than zero", () => {
    // Null is untimed. Zero is a paper that is over before it opens, and the
    // server refuses it.
    expect(timerSeconds("None")).toBeNull()
    expect(timerSeconds("")).toBeNull()
    expect(timerSeconds("45 min")).toBeNull()
  })
})

describe("the availability window", () => {
  it("reads the one label that names a duration", () => {
    const w = windowFor("Now · 30 min", NOW)

    expect(w.opensAt).toBe("2026-09-07T09:00:00.000Z")
    expect(w.closesAt).toBe("2026-09-07T09:30:00.000Z")
  })

  it("invents no dates for a label that carries none", () => {
    // "Scheduled · exam week" names an intention, not a date. A made-up window
    // would be a promise about when a paper opens that nobody made.
    expect(windowFor("Scheduled · exam week", NOW)).toEqual({
      opensAt: null,
      closesAt: null,
    })
  })

  it("knows which label means not yet", () => {
    expect(isDraftWindow("Draft — no window yet")).toBe(true)
    expect(isDraftWindow(null)).toBe(true)
    expect(isDraftWindow("Now · 30 min")).toBe(false)
  })
})

describe("one composed question", () => {
  const q = (over: Partial<BuilderQuestion> = {}): BuilderQuestion => ({
    type: "Multiple choice",
    prompt: "Which is O(log n)?",
    pts: 2,
    opts: ["Binary search", "Linear scan"],
    correct: { 0: true },
    ...over,
  })

  it("sends the marked option as the key", () => {
    const out = toNewQuestion(q())

    expect(out.kind).toBe("MCQ")
    expect(out.options).toEqual([
      { body: "Binary search", isCorrect: true },
      { body: "Linear scan", isCorrect: false },
    ])
  })

  it("reads the key against the same list it was recorded against", () => {
    // The defect this replaced lived in the builder: the answer was recorded
    // against the four-slot composer and the blanks were dropped on the way
    // in, so a blank above a marked option shifted the answer down one. The
    // stored question said the wrong option was right.
    const out = toNewQuestion(
      q({ opts: ["", "Binary search", "Linear scan"], correct: { 1: true } })
    )

    expect(out.options).toEqual([
      { body: "Binary search", isCorrect: true },
      { body: "Linear scan", isCorrect: false },
    ])
  })

  it("sends no options at all for a written question", () => {
    const out = toNewQuestion(q({ type: "Essay", opts: [], correct: {} }))

    expect(out.kind).toBe("ESSAY")
    expect(out.options).toBeUndefined()
  })

  it("carries several keys on a multi-select", () => {
    const out = toNewQuestion(
      q({
        type: "Multi-select",
        opts: ["Binary search", "Bisection", "Linear scan"],
        correct: { 0: true, 1: true },
      })
    )

    expect(out.kind).toBe("MULTI")
    expect(out.options?.filter((o) => o.isCorrect)).toHaveLength(2)
  })

  it("sends a choice question with no key rather than guessing one", () => {
    // The server refuses this, and that refusal is the point — the builder
    // must not quietly pick an answer to get past it.
    const out = toNewQuestion(q({ correct: {} }))

    expect(out.options?.every((o) => !o.isCorrect)).toBe(true)
  })
})

describe("the course picker", () => {
  const courses = [
    {
      offeringId: 7,
      code: "CSC 201",
      title: "Data Structures",
      semesterName: null,
    },
    { offeringId: 9, code: "MTH 110", title: "Algebra", semesterName: null },
  ]

  it("finds the offering behind the code", () => {
    expect(offeringFor("MTH 110", courses)).toBe(9)
  })

  it("returns null for a course this person no longer teaches", () => {
    // Rather than a wrong id. The caller turns this into a refusal the
    // lecturer can act on.
    expect(offeringFor("PHY 101", courses)).toBeNull()
    expect(offeringFor(null, courses)).toBeNull()
  })
})

describe("the saved paper, as the staff list draws it", () => {
  const saved = (over: Partial<WireAuthoredAssessment> = {}) =>
    ({
      id: 12,
      offeringId: 7,
      kind: "QUIZ",
      title: "Week 6 quiz — trees",
      instructions: null,
      timeLimitSeconds: 1800,
      // 10:00 WAT.
      opensAt: "2026-09-03T09:00:00.000000Z",
      closesAt: null,
      maxAttempts: null,
      status: "PUBLISHED",
      publishedAt: null,
      totalPoints: 24,
      questionCount: 12,
      publishBlockers: [],
      canPublish: false,
      questions: [],
      ...over,
    }) as WireAuthoredAssessment

  const courses = [
    {
      offeringId: 7,
      code: "CSC 201",
      title: "Data Structures",
      semesterName: null,
    },
  ]

  it("draws the window day first, in WAT", () => {
    expect(windowLabel(saved())).toBe("3 Sep · 10:00 · 30 min")
  })

  it("reads the opening day and clock in WAT under Tokyo and Los Angeles", () => {
    // 23:30Z on the 2nd is 00:30 on the 3rd in Lagos; 22:30Z on the 3rd is
    // 23:30 on the 3rd in Lagos, and already the 4th in Tokyo.
    expect(windowLabel(saved({ opensAt: "2026-09-02T23:30:00Z" }))).toBe(
      "3 Sep · 00:30 · 30 min"
    )
    expect(windowLabel(saved({ opensAt: "2026-09-03T22:30:00Z" }))).toBe(
      "3 Sep · 23:30 · 30 min"
    )
  })

  it("says an hour as an hour", () => {
    expect(windowLabel(saved({ timeLimitSeconds: 3600 }))).toContain("1h")
  })

  it("marks an absent window rather than describing one", () => {
    // An em dash, this product's settled mark for a value nobody set. Prose
    // here would be a promise about when the paper closes that nobody made.
    expect(windowLabel(saved({ opensAt: null, timeLimitSeconds: null }))).toBe(
      "—"
    )
  })

  it("keeps the timer alone when there is no opening date", () => {
    expect(windowLabel(saved({ opensAt: null }))).toBe("30 min")
  })

  it("maps the server's statuses onto the drawn ones", () => {
    expect(toAssessmentRow(saved(), courses).status).toBe("SCHEDULED")
    expect(toAssessmentRow(saved({ status: "DRAFT" }), courses).status).toBe(
      "DRAFT"
    )
  })

  it("counts no submissions rather than counting zero", () => {
    // Both columns count attempts, and nothing sits an assessment yet. A zero
    // would say nobody turned up, which is not the same as nobody being able to.
    const row = toAssessmentRow(saved(), courses)

    expect(row.sub).toBe("—")
    expect(row.avg).toBe("—")
  })

  it("names the course from the offering it belongs to", () => {
    expect(toAssessmentRow(saved(), courses).course).toBe("CSC 201")
    expect(toAssessmentRow(saved({ offeringId: 99 }), courses).course).toBe("")
  })

  it("takes the total and the count from the server, not from its own sum", () => {
    const row = toAssessmentRow(
      saved({ totalPoints: 24, questionCount: 12 }),
      courses
    )

    expect(row.pts).toBe(24)
    expect(row.q).toBe(12)
  })
})

describe("the timer a paper's row states", () => {
  it("names the limit, in the label the builder would have set", () => {
    expect(timerLabel(1800)).toBe("30 min")
    expect(timerLabel(3600)).toBe("1h")
    expect(timerLabel(7200)).toBe("2h")
  })

  it("says nothing at all for an untimed paper", () => {
    // The regression: this returned "None", so the row rendered "⏱ None" on
    // the paper WITHOUT a limit and rendered nothing on the two-hour exam —
    // exactly inverted. "None" is the builder's chip, where it is a choice
    // being offered; on a list row it is a claim, and it was the wrong one.
    expect(timerLabel(null)).toBe("")
    expect(timerLabel(0)).toBe("")
  })

  it("round-trips every label the builder can set", () => {
    for (const label of ["30 min", "1h", "2h", "3h"]) {
      expect(timerLabel(timerSeconds(label))).toBe(label)
    }
  })

  it("states a duration nobody drew a chip for rather than dropping it", () => {
    // A limit written straight into the database is still a limit. "No timer"
    // and "a timer with no chip" are different facts.
    expect(timerLabel(2700)).toBe("45 min")
    expect(timerLabel(5400)).toBe("90 min")
    expect(timerLabel(14400)).toBe("4h")
  })
})

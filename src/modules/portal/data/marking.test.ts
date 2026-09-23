import { describe, expect, it } from "vitest"

import {
  UNANSWERED,
  answerText,
  attemptFullyMarked,
  attemptIds,
  canSave,
  clampScore,
  markedLabel,
  rowMeta,
  title,
  unmarkedCount,
} from "@/modules/portal/data/marking"
import type { WireMarkingRow } from "@/services/markingApi"

const row = (over: Partial<WireMarkingRow> = {}): WireMarkingRow => ({
  attemptId: 1,
  questionId: 1,
  assessmentId: 1,
  assessmentTitle: "Week 6 exam",
  assessmentKind: "EXAM",
  courseCode: "CSC 201",
  attemptNo: 1,
  submittedAt: "2026-09-07T09:00:00.000Z",
  position: 1,
  prompt: "Explain why rebalancing touches at most O(log n) nodes.",
  points: 6,
  answer: "Because the insertion path is at most the height of the tree.",
  keyedAnswer: null,
  score: null,
  markedAt: null,
  student: { matric: "UNILAG/2023/41207", name: "Adaeze Okafor" },
  releasedAt: null,
  ...over,
})

describe("the heading, which counts rather than labels", () => {
  it("agrees with itself on one", () => {
    expect(title(1)).toBe("1 written answer awaits marking")
  })

  it("agrees with itself on more than one", () => {
    expect(title(2)).toBe("2 written answers await marking")
    expect(title(11)).toBe("11 written answers await marking")
  })

  it("falls back to the plain label with nothing waiting", () => {
    expect(title(0)).toBe("Marking queue")
  })

  it("counts only the unmarked", () => {
    expect(unmarkedCount([row(), row({ questionId: 2, score: 4 })])).toBe(1)
    expect(unmarkedCount([row({ score: 0 })])).toBe(0)
  })
})

describe("what a zero means in this queue", () => {
  it("treats a zero mark as marked, not as missing", () => {
    // A zero is a real mark somebody gave. Counting it as unmarked would keep
    // the row in the queue for ever and block the paper from being returned.
    expect(unmarkedCount([row({ score: 0 })])).toBe(0)
    expect(attemptFullyMarked([row({ score: 0 })], 1)).toBe(true)
  })
})

describe("the row's identity line", () => {
  it("drops the course with its separator when the paper has none", () => {
    expect(rowMeta(row({ courseCode: null }))).toBe("Week 6 exam")
    expect(rowMeta(row())).toBe("CSC 201 · Week 6 exam")
  })
})

describe("the student's answer", () => {
  it("says so when nothing was written", () => {
    // The row is in the queue precisely because somebody must give it a zero.
    // A blank panel reads as a failed load.
    expect(answerText(row({ answer: null }))).toBe(UNANSWERED)
    expect(answerText(row({ answer: "   " }))).toBe(UNANSWERED)
  })

  it("shows what was written otherwise", () => {
    expect(
      answerText(row({ answer: "Rotations happen on the path up." }))
    ).toBe("Rotations happen on the path up.")
  })
})

describe("the bounded score field", () => {
  it("clamps to the question's own points", () => {
    expect(clampScore("9", 6)).toBe("6")
    expect(clampScore("4", 6)).toBe("4")
  })

  it("lets a 100-point question be marked 100", () => {
    // The canvas caps the raw input at two characters, which turns 100 into
    // 10 and silently makes a 100-point question unenterable. Reported to
    // Design; the points cap is the ruled bound and the only one applied.
    expect(clampScore("100", 100)).toBe("100")
  })

  it("drops a stray keystroke instead of wiping the entry", () => {
    expect(clampScore("4a", 6)).toBe("4")
    expect(clampScore("-3", 6)).toBe("3")
  })

  it("keeps an empty field empty rather than entering a zero", () => {
    // Nothing entered is not a mark of nought, and clamping it to one would
    // enter a mark nobody gave.
    expect(clampScore("", 6)).toBe("")
    expect(clampScore("abc", 6)).toBe("")
  })
})

describe("whether a mark can be saved", () => {
  it("refuses an empty field", () => {
    expect(canSave("", 6)).toBe(false)
  })

  it("accepts a zero, which is a real mark", () => {
    expect(canSave("0", 6)).toBe(true)
  })

  it("accepts the full points", () => {
    expect(canSave("6", 6)).toBe(true)
  })

  it("refuses more than the question is worth", () => {
    expect(canSave("7", 6)).toBe(false)
  })
})

describe("returning the attempt, which is the unit a student gets back", () => {
  it("groups an attempt's answers into one act", () => {
    const rows = [row(), row({ questionId: 2 }), row({ attemptId: 2 })]

    expect(attemptIds(rows)).toEqual([1, 2])
  })

  it("waits for every written answer on the attempt", () => {
    const rows = [row({ score: 4 }), row({ questionId: 2, score: null })]

    expect(attemptFullyMarked(rows, 1)).toBe(false)
  })

  it("is ready once they are all marked", () => {
    const rows = [row({ score: 4 }), row({ questionId: 2, score: 6 })]

    expect(attemptFullyMarked(rows, 1)).toBe(true)
  })

  it("is not ready for an attempt with no rows at all", () => {
    // `every` on an empty list is true, which would offer to return a paper
    // this queue knows nothing about.
    expect(attemptFullyMarked([row()], 99)).toBe(false)
  })
})

describe("the marked pill", () => {
  it("states the mark against the question's points", () => {
    expect(markedLabel(4, 6)).toBe("MARKED · 4/6")
  })

  it("does not print a decimal tail nobody entered", () => {
    expect(markedLabel(4.0, 6.0)).toBe("MARKED · 4/6")
    expect(markedLabel(4.5, 6)).toBe("MARKED · 4.5/6")
  })
})

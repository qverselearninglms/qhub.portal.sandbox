import { describe, expect, it } from "vitest"

import {
  POINTS,
  TIMERS,
  draftPaper,
  draftReady,
  keyWarning,
  markNote,
  optionPlaceholder,
  publishReady,
  publishedPaper,
  timerNote,
} from "@/modules/portal/components/AssessmentBuilder"
import { STATUS } from "@/modules/portal/components/Assessments"
import { timerSeconds, windowFor } from "@/modules/portal/data/authoring"
import type { BuilderQuestion } from "@/modules/portal/seed"

/**
 * The builder's two save acts and the copy around them (README Q24, G30).
 *
 * Q24 supersedes the hard block: a choice question nobody has ticked an answer
 * on used to keep the whole paper in the builder, so an evening's typing sat
 * un-saveable over one question. It now saves, carrying NO ANSWER KEY, and its
 * answers queue for the lecturer — which is what the warning above the chips
 * says will happen, and what the server now does (W3-ASMT-2).
 *
 * The suite is node-only by design (vitest.config.ts), so what is tested here
 * is the pure part: the gates, the composed paper, and the strings. The JSX
 * around them reads its copy from these same functions.
 */

// NOW is Monday 7 September 2026, 10:00 WAT — the same instant the authoring
// suite reckons from, so the two agree about which days are still to come.
const NOW = new Date("2026-09-07T09:00:00Z")

const range = {
  opensDay: "2026-09-14",
  opensTime: "10:00",
  closesDay: "2026-09-18",
}
const openNow = { opensDay: "", opensTime: null, closesDay: "2026-09-18" }
const nothingPicked = { opensDay: "", opensTime: null, closesDay: "" }

/** A choice question with nobody's answer ticked — the Q24 case. */
const unkeyed: BuilderQuestion = {
  type: "Multiple choice",
  prompt: "Which traversal recovers sorted order from a BST?",
  pts: 2,
  opts: ["pre", "in", "post", "level"],
  correct: {},
}

const keyed: BuilderQuestion = {
  ...unkeyed,
  prompt: "Which traversal visits the root first?",
  correct: { 0: true },
}

const essay: BuilderQuestion = {
  type: "Essay",
  prompt: "Insert 4, 2, 7, 1 into an empty AVL tree.",
  pts: 10,
  opts: [],
  correct: {},
}

const composing = {
  kind: "QUIZ" as const,
  title: "  Week 6 quiz — trees  ",
  course: "CSC 201",
  dates: range,
  timer: "1h" as string | null,
  questions: [unkeyed, essay],
}

describe("saving a paper whose choice question has no answer key", () => {
  it("is allowed — the key warning is a warning, not a gate", () => {
    // The block this replaces: `ready` also required `noKey === 0`, so this
    // exact paper could not leave the builder at all.
    expect(publishReady("Week 6 quiz", "CSC 201", [unkeyed], true)).toBe(true)
  })

  it("still refuses a paper with no window, however it is keyed", () => {
    // Q127: a published paper with no window is open from the moment it is
    // saved. Dropping the key gate must not drop that one.
    expect(publishReady("Week 6 quiz", "CSC 201", [keyed], false)).toBe(false)
  })

  it("still needs a title, a course and a question", () => {
    expect(publishReady("We", "CSC 201", [keyed], true)).toBe(false)
    expect(publishReady("Week 6 quiz", null, [keyed], true)).toBe(false)
    expect(publishReady("Week 6 quiz", "CSC 201", [], true)).toBe(false)
  })

  it("tells the lecturer, on the way out, how many will queue", () => {
    const { paper, notice } = publishedPaper({
      ...composing,
      window: "Exam week",
    })

    expect(paper.draft).toBe(false)
    expect(notice).toBe(
      "QUIZ saved — “Week 6 quiz — trees” · CSC 201 · 1 question(s) will queue for manual marking"
    )
  })

  it("says the choice questions auto-mark when every key is in", () => {
    const { notice } = publishedPaper({
      ...composing,
      questions: [keyed, essay],
      window: "Exam week",
    })

    expect(notice).toBe(
      "QUIZ saved — “Week 6 quiz — trees” · CSC 201 · choice questions auto-mark"
    )
  })
})

describe("the key warning (IP:2593)", () => {
  it("reads as one question, in the singular", () => {
    expect(keyWarning(1)).toBe(
      "1 choice question has no correct answer ticked — they cannot auto-mark and will queue for you instead. Tick the key on each, or save as-is knowingly."
    )
  })

  it("reads as several, in the plural", () => {
    expect(keyWarning(3)).toBe(
      "3 choice questions have no correct answer ticked — they cannot auto-mark and will queue for you instead. Tick the key on each, or save as-is knowingly."
    )
  })

  it("no longer claims publishing is blocked", () => {
    // The sentence that went stale the moment Q24 landed on both sides.
    expect(keyWarning(2)).not.toContain("blocked")
  })
})

describe("a published paper", () => {
  it("carries the picked dates behind a scheduled chip", () => {
    const { paper } = publishedPaper({ ...composing, window: "Exam week" })

    expect(paper.window).toEqual({ label: "Exam week", dates: range })
    expect(windowFor(paper.window, NOW)).toEqual({
      opensAt: "2026-09-14T09:00:00.000Z",
      closesAt: "2026-09-18T22:59:00.000Z",
    })
  })

  it("carries only the closing day when it opens now", () => {
    // An opening left behind by a scheduled chip is not this paper's.
    const { paper } = publishedPaper({ ...composing, window: "Open now" })

    expect(paper.window).toEqual({ label: "Open now", dates: openNow })
  })

  it("trims the title it announces and sends", () => {
    const { paper } = publishedPaper({ ...composing, window: "Open now" })

    expect(paper.title).toBe("Week 6 quiz — trees")
  })
})

describe("save as draft (IP:1787, IP:2599-2601)", () => {
  it("asks only for a title and a course", () => {
    expect(draftReady("Q", "CSC 201")).toBe(true)
    expect(draftReady("  ", "CSC 201")).toBe(false)
    expect(draftReady("Q", null)).toBe(false)
  })

  it("saves with no window at all when no chip was pressed", () => {
    // windowFor() throws for a scheduled label with no dates behind it, and
    // the caller calls it on this path too — so a draft has to compose a
    // window that reads as "not going out yet" rather than a half-picked one.
    const { paper } = draftPaper(
      { ...composing, window: null, dates: nothingPicked },
      NOW
    )

    expect(paper.draft).toBe(true)
    expect(paper.window).toEqual({ label: "Draft", dates: null })
    expect(windowFor(paper.window, NOW)).toEqual({
      opensAt: null,
      closesAt: null,
    })
  })

  it("keeps a scheduled chip's dates when they make a real window", () => {
    const { paper } = draftPaper({ ...composing, window: "Exam week" }, NOW)

    expect(paper.window).toEqual({ label: "Exam week", dates: range })
  })

  it("drops a scheduled chip whose dates are half-picked", () => {
    const { paper } = draftPaper(
      {
        ...composing,
        window: "Pick dates",
        dates: { ...range, opensTime: null },
      },
      NOW
    )

    expect(paper.window).toEqual({ label: "Draft", dates: null })
  })

  it("carries no window for Open now, which a draft has not reached", () => {
    // "Open now" opens at the moment of publishing. A draft stamped with an
    // opening it never had would publish as a paper that opened days ago.
    const { paper } = draftPaper(
      { ...composing, window: "Open now", dates: openNow },
      NOW
    )

    expect(paper.window).toEqual({ label: "Draft", dates: null })
  })

  it("announces it in the words the canvas gives it", () => {
    const { notice } = draftPaper({ ...composing, window: null }, NOW)

    expect(notice).toBe(
      "Week 6 quiz — trees saved as a draft — students cannot see it; publish when it's ready"
    )
  })

  it("keeps the questions and the timer it was given", () => {
    const { paper } = draftPaper({ ...composing, window: null }, NOW)

    expect(paper.questions).toEqual([unkeyed, essay])
    expect(paper.timer).toBe("1h")
  })

  it("sends an unpicked timer as no timer", () => {
    const { paper } = draftPaper(
      { ...composing, timer: null, window: null },
      NOW
    )

    expect(paper.timer).toBe("")
    expect(timerSeconds(paper.timer)).toBeNull()
  })
})

describe("where a draft lands (IP:2548-2549)", () => {
  it("is muted in the list, not the loudest row on it", () => {
    // The ruling: a DRAFT lands muted and students cannot see it. It wore the
    // warn tone, which reads as "something needs doing about this" — on the
    // one row that has deliberately not gone anywhere.
    expect(STATUS.DRAFT).toEqual(["var(--txt4)", "var(--panel)"])
    expect(STATUS.DRAFT).not.toEqual(STATUS.GRADING)
  })
})

describe("the mark note (IP:2585)", () => {
  it("asks for the one key on a multiple choice question", () => {
    expect(markNote("Multiple choice", 0)).toBe(
      "Tick the correct option — the system marks instantly against them"
    )
  })

  it("asks for all of them on a multi-select", () => {
    expect(markNote("Multi-select", 0)).toBe(
      "Tick the correct options — the system marks instantly against them"
    )
  })

  it("counts the keys once they are ticked", () => {
    expect(markNote("Multiple choice", 1)).toBe(
      "1 correct · auto-marks on submission"
    )
    expect(markNote("Multi-select", 3)).toBe(
      "3 correct · auto-marks on submission"
    )
  })

  it("promises a person for short answers and essays", () => {
    // The note under Short answer used to read "Auto-marked against your model
    // answer at grading time" — nothing auto-marks prose (README:472-473), and
    // a lecturer who believed it would never open the queue those land in.
    expect(markNote("Short answer", 0)).toBe(
      "Marked by you — lands in the grading queue"
    )
    expect(markNote("Essay", 0)).toBe(
      "Marked by you — lands in the grading queue"
    )
  })
})

describe("the chips and placeholders the canvas draws", () => {
  it("labels the option boxes A to D (IP:2581)", () => {
    expect([0, 1, 2, 3].map(optionPlaceholder)).toEqual([
      "Option A",
      "Option B",
      "Option C",
      "Option D",
    ])
  })

  it("offers the drawn points (IP:2586)", () => {
    expect(POINTS).toEqual([2, 5, 10, 20])
  })

  it("offers the drawn timers (IP:2595)", () => {
    expect(TIMERS).toEqual(["None", "20m", "45m", "1h", "2h"])
  })

  it("sends every timer chip as the seconds it names", () => {
    // A chip the translation does not know reads as untimed, which would put
    // a 20-minute quiz out with no limit on it at all.
    expect(TIMERS.map(timerSeconds)).toEqual([null, 1200, 2700, 3600, 7200])
  })
})

describe("the timer note (IP:2596)", () => {
  it("says untimed when None was chosen", () => {
    expect(timerNote("None")).toBe(
      "Untimed — students submit themselves; the paper still closes at its deadline"
    )
  })

  it("says whose clock it is when a limit was chosen", () => {
    expect(timerNote("45m")).toBe(
      "The clock is the server's · leaving and returning resumes the same attempt"
    )
  })

  it("says nothing has been chosen when nothing has", () => {
    // Three states, not two: "None" is a decision, no chip is not one, and
    // the collapsed version told a lecturer who had not reached the question
    // that their exam was untimed.
    expect(timerNote(null)).toBe(
      "No timer picked yet — “None” is a legitimate choice for take-homes"
    )
  })
})

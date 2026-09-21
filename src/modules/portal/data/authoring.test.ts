import { describe, expect, it } from "vitest"

import {
  AVAILABILITY,
  OPEN_NOW,
  closeDays,
  isDraftWindow,
  openNowWindow,
  pickedWindow,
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
  // NOW is Monday 7 September 2026, 10:00 WAT. The picked range opens on
  // Monday 14 September at 10:00 WAT and closes on Friday 18 September at
  // 23:59 WAT — both instants, so these hold in any zone the suite runs in.
  const range = {
    opensDay: "2026-09-14",
    opensTime: "10:00",
    closesDay: "2026-09-18",
  }
  const SCHEDULED = AVAILABILITY.filter((label) => label !== "Open now")
  // "Open now" opens as it is saved, so it holds no opening — only the day it
  // closes, picked on the same "Closes on" grid.
  const openNow = { opensDay: "", opensTime: null, closesDay: "2026-09-18" }

  /** What a call refused with, or "" if it did not refuse at all. */
  const message = (run: () => unknown): string => {
    try {
      run()
    } catch (e) {
      return e instanceof Error ? e.message : String(e)
    }

    return ""
  }

  it("draws the canvas's three chips, in its order", () => {
    // IP:2594. "Draft — no window yet" is gone: a draft is its own act
    // (README Q24), not an availability.
    expect([...AVAILABILITY]).toEqual(["Open now", "Exam week", "Pick dates"])
  })

  it("sends the picked dates for Exam week", () => {
    expect(windowFor({ label: "Exam week", dates: range }, NOW)).toEqual({
      opensAt: "2026-09-14T09:00:00.000Z",
      closesAt: "2026-09-18T22:59:00.000Z",
    })
  })

  it("sends the picked dates for Pick dates", () => {
    expect(windowFor({ label: "Pick dates", dates: range }, NOW)).toEqual({
      opensAt: "2026-09-14T09:00:00.000Z",
      closesAt: "2026-09-18T22:59:00.000Z",
    })
  })

  it("opens an Open now paper at the moment it is saved, and closes it on the picked day", () => {
    // The deadline is the point: nothing closes a published paper afterwards,
    // so an "Open now" EXAM with closesAt null stayed sittable for ever —
    // while the builder's timer note promised the attempt stays open only
    // "until the availability window closes".
    expect(windowFor({ label: OPEN_NOW, dates: openNow }, NOW)).toEqual({
      opensAt: "2026-09-07T09:00:00.000Z",
      closesAt: "2026-09-18T22:59:00.000Z",
    })
  })

  it("refuses an Open now paper with no closing day, in the scheduled words", () => {
    // The same sentence the scheduled chips throw, not a second one for the
    // same missing fact.
    const scheduledSaid = message(() =>
      windowFor({ label: "Exam week", dates: null }, NOW)
    )

    expect(scheduledSaid).toMatch(/opens and the day it closes/)

    for (const dates of [null, { ...openNow, closesDay: "" }]) {
      expect(message(() => windowFor({ label: OPEN_NOW, dates }, NOW))).toBe(
        scheduledSaid
      )
    }

    // A bare label, as a caller that dropped the dates would send.
    expect(message(() => windowFor(OPEN_NOW, NOW))).toBe(scheduledSaid)
  })

  it("refuses an Open now paper whose closing day has gone by", () => {
    // It opens now, so a day behind us closes it before it opens.
    expect(openNowWindow("2026-09-06", NOW)).toBeNull()
    expect(() =>
      windowFor(
        { label: OPEN_NOW, dates: { ...openNow, closesDay: "2026-09-06" } },
        NOW
      )
    ).toThrow(/opens and the day it closes/)
  })

  it("lets an Open now paper close at the end of today", () => {
    // 23:59 WAT on NOW's own day is 14 hours ahead of it.
    expect(openNowWindow("2026-09-07", NOW)).toEqual({
      opensAt: "2026-09-07T09:00:00.000Z",
      closesAt: "2026-09-07T22:59:00.000Z",
    })
  })

  it("never sends an empty window for a scheduled paper", () => {
    // The live break: "Scheduled · exam week" returned no window, and a paper
    // published with no window is open from now — a lecturer who picked
    // "scheduled" put the paper in front of students the moment they saved.
    const unfinished = [
      null,
      { ...range, opensDay: "" },
      { ...range, opensTime: null },
      { ...range, closesDay: "" },
    ]

    for (const label of SCHEDULED) {
      for (const dates of unfinished) {
        expect(() => windowFor({ label, dates }, NOW)).toThrow(
          /opens and the day it closes/
        )
      }

      // A bare label, as the old builder sent, carries no dates either.
      expect(() => windowFor(label, NOW)).toThrow()
    }

    expect(() => windowFor("Scheduled · exam week", NOW)).toThrow()
  })

  it("refuses an opening that has already gone by", () => {
    // 08:00 WAT on NOW's own day is two hours ago: that paper would be open
    // the moment it was saved, which is what scheduling it was meant to stop.
    const gone = { ...range, opensDay: "2026-09-07", opensTime: "08:00" }

    expect(pickedWindow(gone, NOW)).toBeNull()
    expect(() => windowFor({ label: "Exam week", dates: gone }, NOW)).toThrow()
  })

  it("refuses a paper that closes before it opens", () => {
    const backwards = { ...range, closesDay: "2026-09-11" }

    expect(pickedWindow(backwards, NOW)).toBeNull()
    expect(() =>
      windowFor({ label: "Pick dates", dates: backwards }, NOW)
    ).toThrow()
  })

  it("lets a paper open and close on the same day", () => {
    // It closes at 23:59 WAT, after every time chip.
    expect(pickedWindow({ ...range, closesDay: "2026-09-14" }, NOW)).toEqual({
      opensAt: "2026-09-14T09:00:00.000Z",
      closesAt: "2026-09-14T22:59:00.000Z",
    })
  })

  it("gives every published paper an opening and a closing", () => {
    // Whatever chip is pressed, a published paper states when it opens AND
    // when it shuts. A published paper with closesAt null can be sat for
    // ever: there is no route that closes one.
    for (const label of AVAILABILITY) {
      const w = windowFor({ label, dates: range }, NOW)

      expect(w.opensAt).not.toBeNull()
      expect(w.closesAt).not.toBeNull()
    }
  })

  it("reads the picked WAT clock, not the browser's", () => {
    // 10:00 on the chip is 09:00Z wherever the lecturer's machine is.
    expect(pickedWindow(range, NOW)?.opensAt).toBe("2026-09-14T09:00:00.000Z")
  })

  it("carries no window for a paper that is not going out", () => {
    expect(windowFor(null, NOW)).toEqual({ opensAt: null, closesAt: null })
    expect(windowFor({ label: "Draft", dates: null }, NOW)).toEqual({
      opensAt: null,
      closesAt: null,
    })
  })

  it("knows which label means not yet", () => {
    expect(isDraftWindow("Draft — no window yet")).toBe(true)
    expect(isDraftWindow(null)).toBe(true)
    expect(isDraftWindow("Open now")).toBe(false)
    expect(isDraftWindow("Exam week")).toBe(false)
  })
})

describe("the closing calendar", () => {
  // Monday 7 September 2026, 10:00 WAT. September starts on a Tuesday, so the
  // Monday-first grid opens with one blank cell.
  const cell = (days: ReturnType<typeof closeDays>, n: string) =>
    days.find((d) => d.n === n)!

  it("mutes the days before the picked opening day", () => {
    const picked: string[] = []
    const days = closeDays(0, "", "2026-09-14", (iso) => picked.push(iso), NOW)

    // The 10th is ahead of today but before the opening: past-day treatment.
    expect(cell(days, "10").color).toBe("var(--txt4)")
    expect(cell(days, "10").cursor).toBe("default")
    cell(days, "10").onClick()
    expect(picked).toEqual([])

    // The opening day itself and the days after it are pickable.
    cell(days, "14").onClick()
    cell(days, "18").onClick()
    expect(picked).toEqual(["2026-09-14", "2026-09-18"])
  })

  it("is the plain grid until an opening day is picked", () => {
    const picked: string[] = []
    const days = closeDays(0, "", "", (iso) => picked.push(iso), NOW)

    expect(days[0]!.n).toBe("")
    // Yesterday is past; tomorrow is not.
    expect(cell(days, "6").cursor).toBe("default")
    cell(days, "8").onClick()
    expect(picked).toEqual(["2026-09-08"])
  })

  it("reads the opening across a month boundary", () => {
    // Opening on 2 October: every September day is before it; in October the
    // 1st is muted and the 2nd is pickable.
    const picked: string[] = []
    const sep = closeDays(0, "", "2026-10-02", (iso) => picked.push(iso), NOW)
    const oct = closeDays(1, "", "2026-10-02", (iso) => picked.push(iso), NOW)

    expect(
      sep.filter((d) => d.n !== "").every((d) => d.cursor === "default")
    ).toBe(true)
    expect(cell(oct, "1").cursor).toBe("default")
    cell(oct, "2").onClick()
    expect(picked).toEqual(["2026-10-02"])
  })

  it("shows the picked closing day as picked", () => {
    const days = closeDays(0, "2026-09-18", "2026-09-14", () => {}, NOW)

    expect(cell(days, "18").bg).toBe("var(--accent)")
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
    // "20m" and "45m" are the chips the builder offers now (IP:2595); "30 min"
    // and "3h" are the ones it used to, still readable on papers saved with
    // them.
    for (const label of ["20m", "45m", "30 min", "1h", "2h", "3h"]) {
      expect(timerLabel(timerSeconds(label))).toBe(label)
    }
  })

  it("states a duration nobody drew a chip for rather than dropping it", () => {
    // A limit written straight into the database is still a limit. "No timer"
    // and "a timer with no chip" are different facts. (2700 was this test's
    // example until "45m" became a chip; it now round-trips above.)
    expect(timerLabel(2400)).toBe("40 min")
    expect(timerLabel(5400)).toBe("90 min")
    expect(timerLabel(14400)).toBe("4h")
  })
})

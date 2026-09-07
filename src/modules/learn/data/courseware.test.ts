import { describe, expect, it } from "vitest"

import {
  itemMeta,
  mediaNote,
  moduleMeta,
  toCourseModule,
  toLessonPage,
} from "@/modules/learn/data/courseware"
import type {
  WireCoursewareItem,
  WireCoursewareModule,
  WireLessonPage,
} from "@/services/coursewareApi"

const item = (over: Partial<WireCoursewareItem> = {}): WireCoursewareItem => ({
  id: 1,
  kind: "text",
  title: "Week 1: Why data structures exist",
  pageCount: 3,
  assessmentId: null,
  done: false,
  ...over,
})

const module_ = (
  over: Partial<WireCoursewareModule> = {}
): WireCoursewareModule => ({
  id: 1,
  position: 1,
  title: "Module 1 — Foundations",
  lessonCount: 4,
  completedCount: 0,
  percent: 0,
  items: [],
  ...over,
})

const page = (over: Partial<WireLessonPage> = {}): WireLessonPage => ({
  id: 1,
  position: 1,
  kind: "text",
  label: "Reading — AVL invariants",
  body: "An AVL tree maintains a balance factor of −1, 0 or +1.",
  media: null,
  ...over,
})

describe("the line under a module's title", () => {
  it("counts the lessons and says when they are all done", () => {
    expect(moduleMeta(module_({ lessonCount: 4, completedCount: 4 }))).toBe(
      "4 lessons · complete"
    )
  })

  it("states how many are done part-way through", () => {
    expect(moduleMeta(module_({ lessonCount: 6, completedCount: 3 }))).toBe(
      "6 lessons · 3 done"
    )
  })

  it("says nothing about progress before any is made", () => {
    // "0 done" is a sentence about nothing having happened, which the count
    // beside it already says.
    expect(moduleMeta(module_({ lessonCount: 4, completedCount: 0 }))).toBe(
      "4 lessons"
    )
  })

  it("agrees with itself on one lesson", () => {
    expect(moduleMeta(module_({ lessonCount: 1, completedCount: 0 }))).toBe(
      "1 lesson"
    )
    expect(moduleMeta(module_({ lessonCount: 1, completedCount: 1 }))).toBe(
      "1 lesson · complete"
    )
  })

  it("says an empty module is empty rather than complete", () => {
    // Every lesson of none is done, which is true and useless — and reads as
    // a module the student has finished.
    expect(moduleMeta(module_({ lessonCount: 0, completedCount: 0 }))).toBe(
      "no lessons yet"
    )
  })
})

describe("the line under a lesson's title", () => {
  it("counts the pages", () => {
    expect(itemMeta(item({ pageCount: 3 }))).toBe("3 pages")
  })

  it("says nothing for a lesson of one page", () => {
    expect(itemMeta(item({ pageCount: 1 }))).toBe("")
  })
})

describe("a module, as the accordion draws it", () => {
  it("numbers the ring from the module's own position", () => {
    // Not its index in this list: a module the lecturer put third reads "3"
    // whatever order the response arrived in.
    expect(toCourseModule(module_({ position: 3 })).n).toBe("3")
  })

  it("carries each lesson's identity, not just its title", () => {
    const m = toCourseModule(module_({ items: [item({ id: 42 })] }))

    expect(m.items[0]!.id).toBe(42)
  })

  it("keeps a lesson's done state", () => {
    const m = toCourseModule(module_({ items: [item({ done: true })] }))

    expect(m.items[0]!.done).toBe(true)
  })

  it("draws no badge, because nothing sets one", () => {
    // DUE and LOCKED are real states the fixture drew and nothing records.
    const m = toCourseModule(module_({ items: [item()] }))

    expect(m.items[0]!.badge).toBeUndefined()
  })
})

describe("what a page says about media it cannot play", () => {
  it("says nothing at all when it plays", () => {
    expect(
      mediaNote(
        page({
          media: { id: 1, status: "READY", title: "L", durationSeconds: 60 },
        })
      )
    ).toBe("")
  })

  it("says nothing at all for a page with no media", () => {
    expect(mediaNote(page())).toBe("")
  })

  it("explains a recording that is still processing", () => {
    const note = mediaNote(
      page({
        media: {
          id: 1,
          status: "PROCESSING",
          title: null,
          durationSeconds: null,
        },
      })
    )

    expect(note).toContain("still being processed")
  })

  it("explains a recording that failed, and says somebody knows", () => {
    const note = mediaNote(
      page({
        media: { id: 1, status: "FAILED", title: null, durationSeconds: null },
      })
    )

    expect(note).toContain("could not be processed")
    expect(note).toContain("lecturer has been told")
  })

  it("explains a recording that has gone", () => {
    const note = mediaNote(
      page({
        media: { id: 1, status: "GONE", title: null, durationSeconds: null },
      })
    )

    expect(note).toContain("no longer available")
  })

  it("puts the note where the student is looking, under the body", () => {
    const p = toLessonPage(
      page({
        body: "Watch this before the seminar.",
        media: {
          id: 1,
          status: "PROCESSING",
          title: null,
          durationSeconds: null,
        },
      })
    )

    expect(p.body).toContain("Watch this before the seminar.")
    expect(p.body).toContain("still being processed")
  })

  it("does not leave a blank line where a body-less page has no note", () => {
    const p = toLessonPage(page({ body: null }))

    expect(p.body).toBe("")
  })
})

describe("a row that opens a paper", () => {
  it("carries which paper, so the runner opens the right one", () => {
    const m = toCourseModule(
      module_({ items: [item({ kind: "quiz", assessmentId: 66 })] })
    )

    expect(m.items[0]!.assessmentId).toBe(66)
  })

  it("carries none on a lesson that owns its pages", () => {
    const m = toCourseModule(module_({ items: [item()] }))

    expect(m.items[0]!.assessmentId).toBeNull()
  })
})

import { describe, expect, it } from "vitest"

import {
  closesAtFrom,
  dueLabel,
  postMeta,
  toStaffDiscussion,
  toStaffPost,
} from "@/modules/portal/data/discussions"
import type {
  WireDiscussion,
  WireDiscussionPost,
} from "@/services/discussionsApi"

const post = (over: Partial<WireDiscussionPost> = {}): WireDiscussionPost => ({
  id: 1,
  studentId: 3,
  matric: "UNILAG/2023/41207",
  name: "Amaka Obi",
  body: "Quicksort wins on cache locality.",
  postedAt: "2026-09-07T10:00:00.000000Z",
  replyCount: 0,
  isYou: false,
  score: null,
  ...over,
})

const thread = (over: Partial<WireDiscussion> = {}): WireDiscussion => ({
  id: 1,
  offeringId: 2,
  courseCode: "CSC101",
  title: "Compare quicksort vs mergesort",
  prompt: "When would you pick quicksort?",
  isGraded: true,
  points: 10,
  closesAt: "2026-09-12T12:00:00.000000Z",
  closed: false,
  status: "PUBLISHED",
  postCount: 1842,
  youPosted: false,
  yourScore: null,
  posts: [],
  cohort: 40,
  posters: 31,
  scored: 0,
  unscored: 31,
  released: false,
  involvedPercent: 78,
  ...over,
})

describe("the staff row", () => {
  it("carries the thread's identity, not its title", () => {
    // Two threads can share a title and two students a name; the old scoring
    // key was both of those joined by a pipe.
    expect(toStaffDiscussion(thread({ id: 7 })).id).toBe("7")
  })

  it("counts involvement off the roster", () => {
    expect(toStaffDiscussion(thread({ involvedPercent: 78 })).inv).toBe(78)
  })

  it("groups a real cohort's post count", () => {
    expect(toStaffDiscussion(thread({ postCount: 1842 })).posts).toBe("1,842")
  })

  it("reads closed off the server rather than off a local flag", () => {
    expect(toStaffDiscussion(thread({ closed: true })).status).toBe("CLOSED")
    expect(toStaffDiscussion(thread()).status).toBe("OPEN")
  })

  it("says whether the marks have gone out", () => {
    expect(toStaffDiscussion(thread({ released: true })).released).toBe(true)
    expect(toStaffDiscussion(thread()).released).toBe(false)
  })

  it("says no deadline rather than naming one nobody set", () => {
    expect(toStaffDiscussion(thread({ closesAt: null })).due).toBe(
      "No deadline"
    )
  })
})

describe("a poster on the staff row", () => {
  it("carries who to score", () => {
    expect(toStaffPost(post({ studentId: 9 })).studentId).toBe(9)
  })

  it("carries no student for a lecturer's own post", () => {
    // They are not scored, and the row must not offer to.
    const p = toStaffPost(post({ studentId: null, matric: null }))

    expect(p.studentId).toBeNull()
    expect(p.matric).toBe("")
  })

  it("carries the mark already given", () => {
    expect(toStaffPost(post({ score: 8 })).score).toBe(8)
    expect(toStaffPost(post()).score).toBeNull()
  })

  it("states replies, and says nothing at zero", () => {
    expect(postMeta(post({ replyCount: 3 }))).toBe("3 replies")
    expect(postMeta(post({ replyCount: 1 }))).toBe("1 reply")
    expect(postMeta(post({ replyCount: 0 }))).toBe("")
  })
})

describe("the deadline label", () => {
  it("shortens a date to the picker's own form", () => {
    expect(dueLabel("2026-09-12T12:00:00.000000Z")).toBe("Sep 12")
  })

  it("says so where none was set", () => {
    expect(dueLabel(null)).toBe("No deadline")
  })
})

describe("reading the picker's label back into a date", () => {
  const NOW = new Date(2026, 8, 7)

  it("reads it as this year, at the end of the chosen day", () => {
    const iso = closesAtFrom("Sep 12", NOW)!
    const at = new Date(iso)

    expect(at.getFullYear()).toBe(2026)
    expect(at.getMonth()).toBe(8)
    expect(at.getDate()).toBe(12)
    expect(at.getHours()).toBe(23)
    expect(at.getMinutes()).toBe(59)
  })

  it("refuses a day that month does not have", () => {
    // A date that rolls over lands the deadline in the wrong month, which is
    // worse than no deadline at all.
    expect(closesAtFrom("Feb 31", NOW)).toBeNull()
    expect(closesAtFrom("Sep 31", NOW)).toBeNull()
  })

  it("refuses anything that is not the picker's shape", () => {
    expect(closesAtFrom("", NOW)).toBeNull()
    expect(closesAtFrom("tomorrow", NOW)).toBeNull()
    expect(closesAtFrom("Sept 12", NOW)).toBeNull()
    expect(closesAtFrom("Xyz 12", NOW)).toBeNull()
  })

  it("takes a valid end-of-month day", () => {
    expect(closesAtFrom("Sep 30", NOW)).not.toBeNull()
    expect(closesAtFrom("Feb 28", NOW)).not.toBeNull()
  })
})

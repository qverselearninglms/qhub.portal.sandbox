import { describe, expect, it } from "vitest"

import type { WireSittable } from "@/modules/learn/data/sittable"
import {
  JOIN_RULE,
  closesSegment,
  dueSegment,
  liveSegment,
  whenWord,
} from "@/modules/learn/data/today"
import type { WireDiscussion } from "@/services/discussionsApi"
import type { WireLiveSession } from "@/services/liveApi"

/**
 * The "today" card's three lanes.
 *
 * The point of the card is that each lane answers from its own source, so the
 * behaviour worth pinning is that each one drops ALONE: an institution with no
 * live classes must still be told what closes tonight, and a student on a
 * course with no graded threads must still be shown their class.
 *
 * Lagos is UTC+1 with no daylight saving, so every instant is written in UTC
 * with its Lagos wall clock named beside it.
 */

/** 2026-09-14T12:00Z — 13:00 on Monday 14 September in Lagos. */
const NOW = new Date("2026-09-14T12:00:00Z")

const paper = (over: Partial<WireSittable> = {}): WireSittable => ({
  id: 1,
  kind: "QUIZ",
  title: "Week 6, trees",
  courseCode: "CSC 201",
  opensAt: "2026-09-10T08:00:00Z",
  // 23:59 WAT tonight.
  closesAt: "2026-09-14T22:59:00Z",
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

const session = (over: Partial<WireLiveSession> = {}): WireLiveSession => ({
  id: "11111111-2222-3333-4444-555555555555",
  title: "Trees and heaps — live walkthrough",
  courseCode: "CSC 201",
  status: "SCHEDULED",
  // 10:00 to 11:00 WAT tomorrow.
  startsAt: "2026-09-15T09:00:00.000Z",
  endsAt: "2026-09-15T10:00:00.000Z",
  hostJoinedAt: null,
  ...over,
})

const thread = (over: Partial<WireDiscussion> = {}): WireDiscussion => ({
  id: 7,
  offeringId: 3,
  courseCode: "CSC 201",
  title: "Compare quicksort vs mergesort trade-offs",
  prompt: "Which would you ship, and what does it cost you?",
  isGraded: true,
  points: 10,
  // 23:59 WAT on Friday 18 September.
  closesAt: "2026-09-18T22:59:00Z",
  closed: false,
  status: "PUBLISHED",
  postCount: 4,
  youPosted: true,
  yourScore: null,
  posts: [
    {
      id: 1,
      name: "Adaeze Okafor",
      body: "Introsort exists for a reason.",
      postedAt: "2026-09-13T09:00:00Z",
      replyCount: 3,
      isYou: true,
      replies: [],
    },
  ],
  ...over,
})

describe("the lanes drop independently", () => {
  it("draws all three when all three sources have something", () => {
    expect(dueSegment([paper()], NOW)).not.toBeNull()
    expect(liveSegment([session()], NOW)).not.toBeNull()
    expect(closesSegment([thread()], NOW)).not.toBeNull()
  })

  it("drops DUE TODAY alone — no paper closes today, the rest stand", () => {
    // Closing on Thursday rather than tonight: still on the student's list,
    // but not what today asks of them.
    const later = paper({ closesAt: "2026-09-17T22:59:00Z" })

    expect(dueSegment([later], NOW)).toBeNull()
    expect(liveSegment([session()], NOW)).not.toBeNull()
    expect(closesSegment([thread()], NOW)).not.toBeNull()
  })

  it("drops LIVE alone — no class scheduled, the rest stand", () => {
    expect(liveSegment([], NOW)).toBeNull()
    expect(dueSegment([paper()], NOW)).not.toBeNull()
    expect(closesSegment([thread()], NOW)).not.toBeNull()
  })

  it("drops CLOSES alone — no graded thread closing, the rest stand", () => {
    // An ungraded thread closing is not a deadline.
    expect(closesSegment([thread({ isGraded: false })], NOW)).toBeNull()
    expect(dueSegment([paper()], NOW)).not.toBeNull()
    expect(liveSegment([session()], NOW)).not.toBeNull()
  })

  it("drops all three when every source is empty — the card has nothing", () => {
    // D-21: the card is hidden rather than shown with a sentence in it.
    expect(dueSegment([], NOW)).toBeNull()
    expect(liveSegment([], NOW)).toBeNull()
    expect(closesSegment([], NOW)).toBeNull()
  })
})

describe("DUE TODAY", () => {
  it("reads the paper closing tonight, with its own clock and line", () => {
    expect(dueSegment([paper()], NOW)).toMatchObject({
      pill: "DUE TODAY",
      tone: "neg",
      mono: "23:59",
      title: "Week 6, trees",
      meta: "CSC 201 · 12 questions · 24 pts · 30 min",
    })
  })

  it("takes the earliest close of the day, not the first row sent", () => {
    // Two papers today. The one that shuts at 09:00 is the one worth putting
    // in front of a student at 08:00.
    const late = paper({ id: 1, closesAt: "2026-09-14T22:59:00Z" })
    const early = paper({
      id: 2,
      title: "Week 6, graphs",
      closesAt: "2026-09-14T16:00:00Z",
    })

    expect(dueSegment([late, early], NOW)?.title).toBe("Week 6, graphs")
  })

  it("never lets a deadline already gone hide one still open", () => {
    // 13:00 WAT. The 09:00 paper shut four hours ago and nothing the student
    // does now reaches it; the 23:59 one has eleven hours left. Earliest-first
    // alone would put the dead one in the lane and draw no button, hiding the
    // only paper today still asks of them.
    const shut = paper({
      id: 1,
      title: "Week 5, sorting",
      closesAt: "2026-09-14T08:00:00Z",
      open: false,
    })
    const stillOpen = paper({ id: 2, title: "Week 6, graphs" })

    expect(dueSegment([shut, stillOpen], NOW)?.title).toBe("Week 6, graphs")
    expect(dueSegment([shut, stillOpen], NOW)?.cta).toBe("Start quiz")
  })

  it("keeps a paper already sat from hiding one still open", () => {
    // Same ordering, the other end of the day's states: "Submitted ✓" is worth
    // drawing, but not in front of a paper the student has yet to sit.
    const sat = paper({
      id: 1,
      title: "Week 5, sorting",
      closesAt: "2026-09-14T08:00:00Z",
      open: false,
      outcomeState: "AWAITING",
    })
    const stillOpen = paper({ id: 2, title: "Week 6, graphs" })

    expect(dueSegment([sat, stillOpen], NOW)?.title).toBe("Week 6, graphs")
  })

  it("still draws a deadline gone when nothing open is left to take it", () => {
    // The lane is not emptied by the day moving on: a student checking at one
    // o'clock is owed "you had one, and it shut at nine".
    const shut = paper({
      title: "Week 5, sorting",
      closesAt: "2026-09-14T08:00:00Z",
      open: false,
    })

    expect(dueSegment([shut], NOW)).toMatchObject({
      pill: "DUE TODAY",
      mono: "09:00",
      title: "Week 5, sorting",
    })
  })

  it("reads Lagos's day, not the browser's", () => {
    // 23:30 WAT is already tomorrow in Tokyo and still today in Lagos.
    const edge = paper({ closesAt: "2026-09-14T22:30:00Z" })

    expect(dueSegment([edge], NOW)?.mono).toBe("23:30")
  })

  it("offers the start, carrying the paper's own id", () => {
    expect(dueSegment([paper()], NOW)).toMatchObject({
      cta: "Start quiz",
      paperId: 1,
    })
  })

  it("offers the way back into an attempt already running", () => {
    // `open` is false PRECISELY because the attempt exists on a one-attempt
    // paper — the lane must still let the student back in.
    const running = paper({ inProgressAttemptId: 77, open: false })

    expect(dueSegment([running], NOW)).toMatchObject({
      cta: "Resume attempt",
      resumeAttemptId: 77,
    })
  })

  it("says it was submitted rather than offering it again", () => {
    const sat = paper({ outcomeState: "AWAITING", open: false })
    const lane = dueSegment([sat], NOW)

    expect(lane?.cta).toBe("Submitted ✓")
    // No ids: nothing for the button to act on, which is how the card says a
    // lane is visible and not actionable.
    expect(lane?.paperId).toBeUndefined()
    expect(lane?.resumeAttemptId).toBeUndefined()
  })

  it("draws no button at all on a paper that was missed", () => {
    const missed = paper({ open: false })

    expect(dueSegment([missed], NOW)?.cta).toBeUndefined()
  })
})

describe("LIVE", () => {
  it("reads the next class, its clock and the room it runs in", () => {
    expect(liveSegment([session()], NOW)).toEqual({
      pill: "LIVE TOMORROW",
      tone: "accent",
      mono: "10:00 WAT",
      title: "Trees and heaps — live walkthrough",
      meta: "CSC 201 · in Qverse · 1h 00m",
      note: JOIN_RULE,
    })
  })

  it("carries the join rule verbatim", () => {
    expect(JOIN_RULE).toBe(
      "The room opens here 15 min before · present after 10 min in the room"
    )
  })

  it("says LIVE NOW once the lecturer has arrived", () => {
    const running = session({
      status: "LIVE",
      hostJoinedAt: "2026-09-14T11:55:00Z",
      startsAt: "2026-09-14T11:00:00.000Z",
      endsAt: "2026-09-14T13:00:00.000Z",
    })

    expect(liveSegment([running], NOW)?.pill).toBe("LIVE NOW")
  })

  it("keeps a class that has started and drops one that has ended", () => {
    const started = session({
      status: "SCHEDULED",
      startsAt: "2026-09-14T11:00:00.000Z",
      endsAt: "2026-09-14T13:00:00.000Z",
    })
    const over = session({ status: "ENDED" })
    const finished = session({
      startsAt: "2026-09-14T08:00:00.000Z",
      endsAt: "2026-09-14T09:00:00.000Z",
    })

    expect(liveSegment([started], NOW)?.pill).toBe("LIVE TODAY")
    expect(liveSegment([over], NOW)).toBeNull()
    expect(liveSegment([finished], NOW)).toBeNull()
  })

  it("drops a cancelled class", () => {
    expect(liveSegment([session({ status: "CANCELLED" })], NOW)).toBeNull()
  })

  it("takes the earliest start of the ones still ahead", () => {
    const later = session({ id: "a", title: "Heaps in practice" })
    const sooner = session({
      id: "b",
      title: "Trees, part two",
      startsAt: "2026-09-14T15:00:00.000Z",
      endsAt: "2026-09-14T16:00:00.000Z",
    })

    expect(liveSegment([later, sooner], NOW)?.title).toBe("Trees, part two")
  })
})

describe("CLOSES", () => {
  it("names the weekday it shuts, its points and what you did in it", () => {
    expect(closesSegment([thread()], NOW)).toEqual({
      pill: "CLOSES FRIDAY",
      tone: "warn",
      mono: "10 PTS",
      title: "Compare quicksort vs mergesort trade-offs",
      meta: "CSC 201 · graded · you posted, 3 replies on your post",
      threadId: "7",
    })
  })

  it("drops the replies clause when nobody has answered you", () => {
    const quiet = thread({
      posts: [{ ...thread().posts[0]!, replyCount: 0 }],
    })

    expect(closesSegment([quiet], NOW)?.meta).toBe(
      "CSC 201 · graded · you posted"
    )
  })

  it("says nothing about your posting when you have not posted", () => {
    expect(closesSegment([thread({ youPosted: false })], NOW)?.meta).toBe(
      "CSC 201 · graded"
    )
  })

  it("drops a thread that has already closed", () => {
    expect(closesSegment([thread({ closed: true })], NOW)).toBeNull()
  })

  it("drops a thread with no deadline — it never falls due", () => {
    expect(closesSegment([thread({ closesAt: null })], NOW)).toBeNull()
  })

  it("states no points where none were set rather than '0 PTS'", () => {
    expect(closesSegment([thread({ points: null })], NOW)?.mono).toBe("")
  })

  it("takes the next one to shut", () => {
    const friday = thread({ id: 7 })
    const tomorrow = thread({ id: 8, closesAt: "2026-09-15T22:59:00Z" })

    expect(closesSegment([friday, tomorrow], NOW)?.pill).toBe("CLOSES TOMORROW")
  })
})

describe("whenWord", () => {
  it("names today and tomorrow rather than dating them", () => {
    expect(whenWord("2026-09-14T22:59:00Z", NOW)).toBe("TODAY")
    expect(whenWord("2026-09-15T09:00:00Z", NOW)).toBe("TOMORROW")
  })

  it("names the weekday while a weekday still names one day", () => {
    expect(whenWord("2026-09-18T22:59:00Z", NOW)).toBe("FRIDAY")
    expect(whenWord("2026-09-20T22:59:00Z", NOW)).toBe("SUNDAY")
  })

  it("dates anything past the week, day first (bundle 60)", () => {
    expect(whenWord("2026-09-26T09:00:00Z", NOW)).toBe("26 SEP")
  })

  it("says nothing about an instant it cannot read", () => {
    expect(whenWord("not a date", NOW)).toBe("")
  })
})

import { describe, expect, it, vi } from "vitest"
import { calDays } from "@/modules/portal/data/calendar"
import {
  closesAtFrom,
  closingDateNote,
  closingDays,
  composerReady,
  dueLabel,
  dueNote,
  gradingNote,
  mergeStaffDiscussions,
  openedReceipt,
  pickGrading,
  postMeta,
  staffTally,
  toNewDiscussion,
  toStaffDiscussion,
  toStaffPost,
  toStaffPosts,
  toStaffReply,
} from "@/modules/portal/data/discussions"
import type { WireAuthorableCourse } from "@/services/assessmentAuthoringApi"
import type {
  WireDiscussion,
  WireDiscussionPost,
  WireDiscussionReply,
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
  replies: [],
  ...over,
})

const reply = (
  over: Partial<WireDiscussionReply> = {}
): WireDiscussionReply => ({
  id: 90,
  studentId: 4,
  matric: "UNILAG/2023/44890",
  name: "Ngozi Eze",
  body: "On linked lists the picture flips completely.",
  postedAt: "2026-09-07T11:00:00.000000Z",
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

describe("a reply on the staff row", () => {
  it("names who it answers", () => {
    expect(toStaffReply(reply(), "Adaeze Okafor").meta).toBe(
      "replied to Adaeze Okafor"
    )
  })

  it("is marked a reply, so the row indents under its bar", () => {
    expect(toStaffReply(reply(), "Adaeze Okafor").isReply).toBe(true)
    expect(toStaffPost(post()).isReply).toBe(false)
  })

  it("carries who to score and the mark they have", () => {
    // A reply IS taking part (D21): the replier is scoreable exactly like a
    // poster, which is the whole point of the row carrying a studentId.
    const r = toStaffReply(reply({ studentId: 4, score: 8 }), "Adaeze Okafor")

    expect(r.studentId).toBe(4)
    expect(r.score).toBe(8)
  })

  it("carries no student for a lecturer's own reply", () => {
    const r = toStaffReply(
      reply({ studentId: null, matric: null }),
      "Adaeze Okafor"
    )

    expect(r.studentId).toBeNull()
    expect(r.matric).toBe("")
  })
})

describe("a thread's rows", () => {
  it("puts each post's replies beneath it, in the order written", () => {
    const rows = toStaffPosts([
      post({
        id: 1,
        name: "Adaeze Okafor",
        replyCount: 2,
        replies: [
          reply({ id: 2, name: "Ngozi Eze" }),
          reply({ id: 3, name: "Tunde Balogun" }),
        ],
      }),
      post({ id: 4, name: "Ibrahim Lawal" }),
    ])

    expect(rows.map((r) => [r.id, r.name, r.isReply])).toEqual([
      ["1", "Adaeze Okafor", false],
      ["2", "Ngozi Eze", true],
      ["3", "Tunde Balogun", true],
      ["4", "Ibrahim Lawal", false],
    ])
  })

  it("names each reply's own parent, not the first post in the thread", () => {
    const rows = toStaffPosts([
      post({ id: 1, name: "Adaeze Okafor", replies: [reply({ id: 2 })] }),
      post({
        id: 3,
        name: "Ibrahim Lawal",
        replies: [reply({ id: 4 })],
      }),
    ])

    expect(rows[1]?.meta).toBe("replied to Adaeze Okafor")
    expect(rows[3]?.meta).toBe("replied to Ibrahim Lawal")
  })

  it("is on the thread, so the drawer draws the replies it was served", () => {
    const d = toStaffDiscussion(
      thread({ posts: [post({ id: 1, replyCount: 1, replies: [reply()] })] })
    )

    expect(d.postList).toHaveLength(2)
    expect(d.postList[1]?.isReply).toBe(true)
  })
})

describe("who is left to score", () => {
  it("counts students, not rows", () => {
    // One student who posted and then replied is one person to score, and
    // the server holds one mark for them.
    const rows = toStaffPosts([
      post({ id: 1, studentId: 4, replies: [reply({ id: 2, studentId: 4 })] }),
    ])

    expect(staffTally(rows)).toEqual({ posters: 1, scored: 0 })
  })

  it("counts a replier nobody has marked yet", () => {
    const rows = toStaffPosts([
      post({ id: 1, studentId: 4, score: 8, replies: [] }),
      post({
        id: 2,
        studentId: 5,
        score: 6,
        replies: [reply({ id: 3, studentId: 6, score: null })],
      }),
    ])

    expect(staffTally(rows)).toEqual({ posters: 3, scored: 2 })
  })

  it("counts a student marked on one row as marked on all of them", () => {
    const rows = toStaffPosts([
      post({
        id: 1,
        studentId: 4,
        score: null,
        replies: [reply({ id: 2, studentId: 4, score: 8 })],
      }),
    ])

    expect(staffTally(rows)).toEqual({ posters: 1, scored: 1 })
  })

  it("leaves the lecturer's own rows out", () => {
    const rows = toStaffPosts([post({ id: 1, studentId: null, matric: null })])

    expect(staffTally(rows)).toEqual({ posters: 0, scored: 0 })
  })
})

describe("every course's threads in one table", () => {
  it("merges the reads, keeping each row's own course", () => {
    const merged = mergeStaffDiscussions([
      {
        code: "CSC 201",
        threads: [
          thread({ id: 1, courseCode: "CSC 201", title: "Quicksort" }),
          thread({ id: 2, courseCode: "CSC 201", title: "Introduce yourself" }),
        ],
      },
      {
        code: "CSC 305",
        threads: [
          thread({ id: 3, courseCode: "CSC 305", title: "Round-robin" }),
        ],
      },
    ])

    // Three rows across two courses. Reading only the first offering — what
    // the screen did — showed the first two and lost the third for good:
    // it could not be opened, scored or released from anywhere.
    expect(merged.map((d) => [d.id, d.course, d.title])).toEqual([
      ["1", "CSC 201", "Quicksort"],
      ["2", "CSC 201", "Introduce yourself"],
      ["3", "CSC 305", "Round-robin"],
    ])
  })

  it("contributes nothing for a course whose read has not answered", () => {
    const merged = mergeStaffDiscussions([
      { code: "CSC 201", threads: undefined },
      { code: "CSC 305", threads: [thread({ id: 3 })] },
    ])

    expect(merged.map((d) => d.id)).toEqual(["3"])
  })

  it("falls back to the offering's course code where the wire names none", () => {
    const merged = mergeStaffDiscussions([
      { code: "CSC 305", threads: [thread({ id: 3, courseCode: null })] },
    ])

    expect(merged[0]?.course).toBe("CSC 305")
  })
})

describe("the deadline label", () => {
  it("shortens a date to the ruled day-first form", () => {
    expect(dueLabel("2026-09-12T12:00:00.000000Z")).toBe("12 Sep")
    expect(toStaffDiscussion(thread()).due).toBe("12 Sep")
  })

  it("names the day the lecturer picked, read in WAT, in every zone", () => {
    // 23:59 WAT is 22:59Z — already the 21st in Tokyo. Run under
    // TZ=Asia/Tokyo and TZ=America/Los_Angeles: a browser-zone reading says
    // "21 Sep" in the first.
    expect(dueLabel(closesAtFrom("2026-09-20"))).toBe("20 Sep")
    expect(dueLabel("2026-09-19T23:30:00.000000Z")).toBe("20 Sep")
  })

  it("says no deadline for a stamp it cannot read", () => {
    expect(dueLabel("nonsense")).toBe("No deadline")
  })

  it("says so where none was set", () => {
    expect(dueLabel(null)).toBe("No deadline")
  })
})

describe("the picked day as the instant the thread closes", () => {
  it("is 23:59 WAT, the same instant in every zone", () => {
    // Built from UTC parts, so the browser's zone never moves it. Run under
    // TZ=America/Los_Angeles and TZ=Asia/Tokyo as well as the
    // machine's own: a local-time 23:59 lands on a different instant in each.
    expect(closesAtFrom("2026-09-20")).toBe("2026-09-20T22:59:00.000Z")
  })

  it("carries its own year across December", () => {
    expect(closesAtFrom("2027-01-04")).toBe("2027-01-04T22:59:00.000Z")
  })

  it("refuses a day that month does not have", () => {
    // A date that rolls over lands the deadline in the wrong month, which is
    // worse than no deadline at all.
    expect(closesAtFrom("2026-02-30")).toBeNull()
    expect(closesAtFrom("2026-09-31")).toBeNull()
  })

  it("refuses anything that is not an ISO day", () => {
    expect(closesAtFrom("")).toBeNull()
    expect(closesAtFrom("Sep 12")).toBeNull()
  })
})

describe("the discussion the composer opens", () => {
  const courses: WireAuthorableCourse[] = [
    { offeringId: 11, code: "CSC101", title: "Intro", semesterName: null },
    { offeringId: 22, code: "CSC201", title: "Data", semesterName: null },
  ]

  const picked = {
    title: "Compare quicksort vs mergesort",
    course: "CSC201",
    prompt: "When would you pick quicksort?",
    isGraded: true,
    points: 10,
    due: "2026-09-20",
  }

  it("goes to the picked course's offering, not the first one taught", () => {
    expect(toNewDiscussion(picked, courses)?.offeringId).toBe(22)
    expect(
      toNewDiscussion({ ...picked, course: "CSC101" }, courses)?.offeringId
    ).toBe(11)
  })

  it("closes at 23:59 WAT on the picked day", () => {
    expect(toNewDiscussion(picked, courses)).toEqual({
      offeringId: 22,
      title: "Compare quicksort vs mergesort",
      prompt: "When would you pick quicksort?",
      isGraded: true,
      points: 10,
      closesAt: "2026-09-20T22:59:00.000Z",
    })
  })

  it("sends no deadline on an ungraded discussion left open-ended", () => {
    expect(
      toNewDiscussion(
        { ...picked, isGraded: false, points: null, due: null },
        courses
      )?.closesAt
    ).toBeNull()
  })

  it("refuses a course this lecturer does not teach", () => {
    expect(toNewDiscussion({ ...picked, course: "MTH101" }, courses)).toBeNull()
    expect(toNewDiscussion(picked, [])).toBeNull()
  })

  it("refuses a picked day it cannot read", () => {
    expect(
      toNewDiscussion({ ...picked, due: "2026-02-30" }, courses)
    ).toBeNull()
  })
})

describe("the grading chips", () => {
  it("clear the closing date when Ungraded is chosen", () => {
    // Q30: a date left over from a moment of Graded would close an
    // open-ended thread nobody asked to close.
    expect(pickGrading("Ungraded", "2026-09-20")).toEqual({
      graded: "Ungraded",
      due: null,
    })
  })

  it("keep the picked day when Graded is chosen", () => {
    expect(pickGrading("Graded", "2026-09-20")).toEqual({
      graded: "Graded",
      due: "2026-09-20",
    })
  })

  it("leave an ungraded discussion ready to open without a date", () => {
    const { graded, due } = pickGrading("Ungraded", "2026-09-20")

    expect(
      composerReady({
        title: "Compare quicksort vs mergesort",
        prompt: "When would you pick quicksort?",
        course: "CSC101",
        graded: graded === "Graded",
        due,
      })
    ).toBe(true)
  })
})

describe("the composer's open button", () => {
  const filled = {
    title: "Compare quicksort vs mergesort",
    prompt: "When would you pick quicksort?",
    course: "CSC101",
  }

  it("opens an ungraded discussion with no closing date", () => {
    // D11: open-ended is legitimate when nothing is graded against it.
    expect(composerReady({ ...filled, graded: false, due: null })).toBe(true)
  })

  it("holds a graded discussion until it has a closing date", () => {
    expect(composerReady({ ...filled, graded: true, due: null })).toBe(false)
    expect(composerReady({ ...filled, graded: true, due: "2026-09-20" })).toBe(
      true
    )
  })

  it("holds a title of two characters or fewer", () => {
    expect(
      composerReady({ ...filled, title: "ab", graded: false, due: null })
    ).toBe(false)
  })

  it("holds until a course is picked", () => {
    expect(
      composerReady({ ...filled, course: null, graded: false, due: null })
    ).toBe(false)
  })

  it("holds a prompt of five characters or fewer", () => {
    // Q25: the prompt stays required.
    expect(
      composerReady({ ...filled, prompt: "Heaps", graded: false, due: null })
    ).toBe(false)
    expect(
      composerReady({ ...filled, prompt: "Heaps?", graded: false, due: null })
    ).toBe(true)
  })
})

describe("the date control on an ungraded discussion", () => {
  // Sunday 13 September 2026, 15:30 WAT — so today, the past and the future
  // all have cells in the current month.
  const NOW = new Date("2026-09-13T14:30:00Z")

  const INERT = {
    weight: 400,
    cursor: "default",
    color: "var(--txt4)",
    bg: "transparent",
  }

  it("gives every cell the past-day treatment", () => {
    // Bundle 63, ruling 6: the future, today and the past all look alike.
    const days = closingDays(false, 0, null, () => {}, NOW)
    const real = days.filter((d) => d.n !== "")

    expect(real).toHaveLength(30)
    for (const d of days) expect(d).toMatchObject(INERT)
  })

  it("takes no press on any day, today and the future included", () => {
    const pick = vi.fn()

    for (const d of closingDays(false, 0, null, pick, NOW)) d.onClick()
    for (const d of closingDays(false, 3, null, pick, NOW)) d.onClick()

    expect(pick).not.toHaveBeenCalled()
  })

  it("shows no day as picked, even one still held", () => {
    const days = closingDays(false, 0, "2026-09-20", () => {}, NOW)

    expect(days.find((d) => d.n === "20")).toMatchObject(INERT)
    expect(days.some((d) => d.bg === "var(--accent)")).toBe(false)
  })

  it("still pages through the months it would show graded", () => {
    // ‹ and › stay live (IP39:2488-2489): the grid under them is still the
    // month they name.
    const graded = closingDays(true, 4, null, () => {}, NOW)
    const ungraded = closingDays(false, 4, null, () => {}, NOW)

    expect(ungraded.map((d) => d.n)).toEqual(graded.map((d) => d.n))
  })
})

describe("the date control on a graded discussion", () => {
  const NOW = new Date("2026-09-13T14:30:00Z")

  it("is the calendar as drawn, picking a day on or after today", () => {
    const pick = vi.fn()
    const days = closingDays(true, 0, "2026-09-20", pick, NOW)
    const plain = calDays(0, "2026-09-20", pick, NOW)

    expect(days.map(({ onClick: _, ...d }) => d)).toEqual(
      plain.map(({ onClick: _, ...d }) => d)
    )

    days.find((d) => d.n === "25")!.onClick()
    days.find((d) => d.n === "12")!.onClick()

    expect(pick).toHaveBeenCalledTimes(1)
    expect(pick).toHaveBeenCalledWith("2026-09-25")
  })
})

describe("the note under the date control", () => {
  const NOW = new Date("2026-09-13T14:30:00Z")

  it("says there is no closing date on an ungraded discussion", () => {
    // Bundle 63, ruling 6, as its B63-6 drawing places it (IP39:2490): the
    // sentence is the note under the grid, and a day still held changes
    // nothing.
    expect(dueNote(false, null, NOW)).toBe(
      "No closing date — open until you close it by grading choice"
    )
    expect(dueNote(false, "2026-09-20", NOW)).toBe(
      "No closing date — open until you close it by grading choice"
    )
  })

  it("is the closing date note on a graded discussion", () => {
    expect(dueNote(true, null, NOW)).toBe(closingDateNote(null, NOW))
    expect(dueNote(true, "2026-09-20", NOW)).toBe(
      closingDateNote("2026-09-20", NOW)
    )
  })
})

describe("the closing date note", () => {
  // Sunday 13 September 2026, 15:30 WAT — so "today" is not a midnight.
  const NOW = new Date("2026-09-13T14:30:00Z")

  const TAIL =
    " — the thread closes to new posts then; scoring and release are yours, from the thread."

  it("asks for a date before one is picked", () => {
    expect(closingDateNote(null, NOW)).toBe(
      "Pick a closing date — graded discussions need one to close against."
    )
  })

  it("says today, not 0 days, for a deadline today", () => {
    expect(closingDateNote("2026-09-13", NOW)).toBe(
      "Closes 13 Sep at 23:59 WAT · today" + TAIL
    )
  })

  it("counts a single day in the singular", () => {
    expect(closingDateNote("2026-09-14", NOW)).toBe(
      "Closes 14 Sep at 23:59 WAT · 1 day from today" + TAIL
    )
  })

  it("counts several days in the plural", () => {
    expect(closingDateNote("2026-09-20", NOW)).toBe(
      "Closes 20 Sep at 23:59 WAT · 7 days from today" + TAIL
    )
  })

  it("counts across the turn of the year", () => {
    // 30 December to 2 January: three days, into the next year.
    expect(
      closingDateNote("2027-01-02", new Date("2026-12-30T08:00:00Z"))
    ).toBe("Closes 2 Jan at 23:59 WAT · 3 days from today" + TAIL)
  })

  it("counts from Lagos's today, not the browser's, at WAT midnight", () => {
    // 23:30Z on the 13th is 00:30 on the 14th in Lagos: the 14th is today.
    expect(
      closingDateNote("2026-09-14", new Date("2026-09-13T23:30:00Z"))
    ).toBe("Closes 14 Sep at 23:59 WAT · today" + TAIL)
  })
})

describe("the grading note", () => {
  it("names the points and the closing day on a graded discussion", () => {
    expect(gradingNote(true, 10, "2026-09-20")).toBe(
      "Graded · 10 pts · closes 20 Sep at 23:59 WAT"
    )
  })

  it("says why a graded discussion without a date is held", () => {
    expect(gradingNote(true, 10, null)).toBe(
      "Graded discussions must have a closing date — pick one above"
    )
  })

  it("says an ungraded discussion never closes", () => {
    expect(gradingNote(false, 10, null)).toBe(
      "Ungraded — an open-ended discussion is legitimate; it simply never closes"
    )
  })
})

describe("the receipt once a discussion is opened", () => {
  it("names the points and the closing day on a graded one", () => {
    expect(openedReceipt("Heaps", "CSC101", true, 20, "2026-09-20")).toBe(
      "Discussion opened — “Heaps” · CSC101 · graded, 20 pts · closes 20 Sep"
    )
  })

  it("says ungraded, and names no date, on an ungraded one", () => {
    expect(openedReceipt("Heaps", "CSC101", false, 20, null)).toBe(
      "Discussion opened — “Heaps” · CSC101 · ungraded"
    )
  })
})

import { describe, expect, it } from "vitest"

import {
  badge,
  initials,
  meta,
  postReceipt,
  replyReceipt,
  score,
  toDiscussion,
  toPost,
  toReply,
  tone,
  when,
} from "@/modules/learn/data/discussions"
import type {
  WireDiscussion,
  WireDiscussionPost,
  WireDiscussionReply,
} from "@/services/discussionsApi"

const NOW = new Date("2026-09-07T12:00:00Z")

const post = (over: Partial<WireDiscussionPost> = {}): WireDiscussionPost => ({
  id: 1,
  name: "Amaka Obi",
  body: "Quicksort wins on cache locality.",
  postedAt: "2026-09-07T10:00:00.000000Z",
  replyCount: 0,
  isYou: false,
  replies: [],
  ...over,
})

const reply = (
  over: Partial<WireDiscussionReply> = {}
): WireDiscussionReply => ({
  id: 9,
  name: "Chioma Obi",
  body: "The locality point cuts both ways.",
  postedAt: "2026-09-07T11:00:00.000000Z",
  isYou: false,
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
  closesAt: "2026-09-11T12:00:00.000000Z",
  closed: false,
  status: "PUBLISHED",
  postCount: 1842,
  youPosted: false,
  yourScore: null,
  posts: [],
  ...over,
})

describe("the line under a thread's title", () => {
  it("states what it is worth and when it closes", () => {
    expect(meta(thread())).toBe(
      "Graded · 10 pts · closes Fri 11 Sep · 1,842 posts"
    )
  })

  it("does not price an ungraded thread", () => {
    // "Ungraded · 0 pts" reads as a thread worth nothing rather than one that
    // is not worth anything.
    expect(meta(thread({ isGraded: false, points: null }))).toBe(
      "Ungraded · closes Fri 11 Sep · 1,842 posts"
    )
  })

  it("names the WAT day a 23:59 WAT deadline closes on, in every zone", () => {
    // 22:59Z is 23:59 in Lagos on Friday the 11th — and already Saturday the
    // 12th in Tokyo. Run under TZ=Asia/Tokyo and TZ=America/Los_Angeles.
    expect(meta(thread({ closesAt: "2026-09-11T22:59:00.000000Z" }))).toBe(
      "Graded · 10 pts · closes Fri 11 Sep · 1,842 posts"
    )
    // 23:30Z on Thursday the 10th is 00:30 on Friday the 11th in Lagos.
    expect(meta(thread({ closesAt: "2026-09-10T23:30:00.000000Z" }))).toBe(
      "Graded · 10 pts · closes Fri 11 Sep · 1,842 posts"
    )
  })

  it("drops the closes clause where no deadline was set", () => {
    expect(meta(thread({ closesAt: null }))).toBe(
      "Graded · 10 pts · 1,842 posts"
    )
  })

  it("says closed rather than naming a date that has passed", () => {
    expect(meta(thread({ closed: true }))).toBe(
      "Graded · 10 pts · closed · 1,842 posts"
    )
  })

  it("says a thread is unanswered rather than counting zero", () => {
    // "0 posts" reads as a count that failed, not a thread waiting for its
    // first answer.
    expect(meta(thread({ postCount: 0 }))).toContain("no posts yet")
    expect(meta(thread({ postCount: 0 }))).not.toContain("0 posts")
  })

  it("groups a real cohort's post count", () => {
    expect(meta(thread({ postCount: 1842 }))).toContain("1,842 posts")
  })
})

describe("the pill on a thread", () => {
  it("says CLOSED over anything else", () => {
    // What you most need to know about a thread you cannot write in.
    expect(badge(thread({ closed: true, youPosted: true }))).toBe("CLOSED")
    expect(tone(thread({ closed: true }))).toBe("muted")
  })

  it("says YOU POSTED on an open thread you have answered", () => {
    expect(badge(thread({ youPosted: true }))).toBe("YOU POSTED")
    expect(tone(thread({ youPosted: true }))).toBe("accent")
  })

  it("says nothing on an open thread you have not", () => {
    // The reply box below already says what there is to do.
    expect(badge(thread())).toBe("")
  })
})

describe("when a post was written", () => {
  it("counts back in minutes and hours while that is the useful question", () => {
    expect(when(post({ postedAt: "2026-09-07T11:59:30.000000Z" }), NOW)).toBe(
      "just now"
    )
    expect(when(post({ postedAt: "2026-09-07T11:30:00.000000Z" }), NOW)).toBe(
      "30m ago"
    )
    expect(when(post({ postedAt: "2026-09-07T10:00:00.000000Z" }), NOW)).toBe(
      "2h ago"
    )
    expect(when(post({ postedAt: "2026-09-05T12:00:00.000000Z" }), NOW)).toBe(
      "2d ago"
    )
  })

  it("gives the date once counting back stops helping", () => {
    expect(when(post({ postedAt: "2026-08-12T09:00:00.000000Z" }), NOW)).toBe(
      "12 Aug"
    )
    // 23:30Z on the 11th is the 12th in Lagos, and still the 11th in Los
    // Angeles.
    expect(when(post({ postedAt: "2026-08-11T23:30:00.000000Z" }), NOW)).toBe(
      "12 Aug"
    )
  })

  it("states replies when there are any", () => {
    expect(
      when(
        post({ postedAt: "2026-09-07T10:00:00.000000Z", replyCount: 3 }),
        NOW
      )
    ).toBe("2h ago · 3 replies")
  })

  it("agrees with itself on one reply", () => {
    expect(
      when(
        post({ postedAt: "2026-09-07T10:00:00.000000Z", replyCount: 1 }),
        NOW
      )
    ).toBe("2h ago · 1 reply")
  })

  it("drops the replies clause at zero", () => {
    // Every post in an unanswered thread would carry "0 replies" otherwise.
    expect(when(post({ postedAt: "2026-09-07T10:00:00.000000Z" }), NOW)).toBe(
      "2h ago"
    )
  })
})

describe("a post, as the thread draws it", () => {
  it("names you as You, and marks it yours", () => {
    const p = toPost(post({ isYou: true }), NOW)

    expect(p.name).toBe("You")
    expect(p.isYou).toBe(true)
  })

  it("names everybody else by their own name", () => {
    const p = toPost(post({ name: "Ibrahim Lawal" }), NOW)

    expect(p.name).toBe("Ibrahim Lawal")
    expect(p.isYou).toBeUndefined()
  })

  it("takes initials from the author, not from a seeded avatar", () => {
    // Your own post keeps YOUR initials even though it is labelled "You".
    expect(toPost(post({ name: "Amaka Obi", isYou: true }), NOW).initials).toBe(
      "AO"
    )
  })
})

describe("initials", () => {
  it("takes the first and last name", () => {
    expect(initials("Amaka Obi")).toBe("AO")
    expect(initials("Folake Adeyemi")).toBe("FA")
  })

  it("uses the middle name for neither", () => {
    expect(initials("Amaka Ngozi Obi")).toBe("AO")
  })

  it("copes with one name", () => {
    expect(initials("Prince")).toBe("P")
  })

  it("returns nothing for nothing rather than a stray letter", () => {
    expect(initials("")).toBe("")
    expect(initials("   ")).toBe("")
  })
})

describe("a whole thread", () => {
  it("carries its id as the surface's own string key", () => {
    expect(toDiscussion(thread({ id: 7 }), NOW).id).toBe("7")
  })

  it("marks a closed thread closed, so the composer is withheld", () => {
    expect(toDiscussion(thread({ closed: true }), NOW).closed).toBe(true)
  })

  it("leaves an open thread's closed flag absent rather than false", () => {
    expect(toDiscussion(thread(), NOW).closed).toBeUndefined()
  })
})

describe("the receipt for a post", () => {
  it("tells a graded thread's poster where the mark will appear", () => {
    expect(postReceipt(true)).toBe(
      "Posted — this discussion is graded; your mark appears on the thread when your lecturer releases it"
    )
  })

  it("promises no mark on an ungraded thread", () => {
    expect(postReceipt(false)).toBe("Posted to the discussion")
  })
})

describe("a reply, as the thread draws it under its post (D21)", () => {
  it("counts back to when it was written", () => {
    expect(toReply(reply(), NOW).when).toBe("1h ago")
  })

  it("names you as You, and everybody else by their own name", () => {
    expect(toReply(reply({ isYou: true }), NOW).name).toBe("You")
    expect(toReply(reply({ name: "Ibrahim Lawal" }), NOW).name).toBe(
      "Ibrahim Lawal"
    )
  })

  it("carries the body it was written with", () => {
    expect(
      toReply(reply({ body: "Bring it to Friday's class." }), NOW).text
    ).toBe("Bring it to Friday's class.")
  })
})

describe("the replies under a post", () => {
  it("draws them in the order the server sent", () => {
    const p = toPost(
      post({
        replyCount: 2,
        replies: [
          reply({ id: 9, body: "First." }),
          reply({ id: 10, body: "Second." }),
        ],
      }),
      NOW
    )

    expect(p.replies.map((r) => r.text)).toEqual(["First.", "Second."])
  })

  it("carries the post's own id, so a reply knows what it answers", () => {
    expect(toPost(post({ id: 41 }), NOW).id).toBe("41")
  })

  it("leaves an unanswered post with no replies rather than no field", () => {
    expect(toPost(post(), NOW).replies).toEqual([])
  })

  it("agrees with the count in the post's own line (README 1217-1218)", () => {
    // The "· 3 replies" clause and the expander read the same field: direct
    // replies, and one level is all there is.
    const p = toPost(
      post({
        replyCount: 2,
        replies: [reply({ id: 9 }), reply({ id: 10 })],
      }),
      NOW
    )

    expect(p.when).toContain("2 replies")
    expect(p.replies).toHaveLength(2)
  })
})

describe("the released mark on a thread row (B56)", () => {
  it("reads as the score out of what the thread is worth", () => {
    expect(score(thread({ yourScore: 8, points: 10 }))).toBe("8/10")
  })

  it("shows nothing until the lecturer releases it", () => {
    // `yourScore` is null while the marks are held back — it is not a nought.
    expect(score(thread({ yourScore: null }))).toBeNull()
  })

  it("shows nothing where the thread is out of nothing", () => {
    expect(score(thread({ yourScore: 8, points: null }))).toBeNull()
  })

  it("does not print a trailing nought on a whole mark", () => {
    expect(score(thread({ yourScore: 8.0, points: 10.0 }))).toBe("8/10")
    expect(score(thread({ yourScore: 7.5, points: 10 }))).toBe("7.5/10")
  })

  it("reaches the row the surface draws", () => {
    expect(toDiscussion(thread({ yourScore: 8, points: 10 }), NOW).score).toBe(
      "8/10"
    )
    expect(toDiscussion(thread(), NOW).score).toBeNull()
  })
})

describe("the course code on a thread row (B52-D)", () => {
  it("carries the thread's own course, since the list spans all of them", () => {
    expect(toDiscussion(thread({ courseCode: "CSC 201" }), NOW).course).toBe(
      "CSC 201"
    )
  })

  it("carries nothing rather than null where the course is unknown", () => {
    expect(toDiscussion(thread({ courseCode: null }), NOW).course).toBe("")
  })
})

describe("whether a thread is graded", () => {
  it("reaches the surface, which says so in the reply box", () => {
    expect(toDiscussion(thread({ isGraded: true }), NOW).graded).toBe(true)
    expect(
      toDiscussion(thread({ isGraded: false, points: null }), NOW).graded
    ).toBe(false)
  })
})

describe("the receipt for a reply (D21)", () => {
  it("says a reply is taking part on a graded thread", () => {
    expect(replyReceipt(true)).toBe(
      "Reply posted — replies count as taking part in a graded discussion"
    )
  })

  it("claims nothing on an ungraded thread", () => {
    // There is nothing to take part IN for a mark, so it does not say there is.
    expect(replyReceipt(false)).toBe("Reply posted")
    expect(replyReceipt(false)).not.toContain("taking part")
  })
})

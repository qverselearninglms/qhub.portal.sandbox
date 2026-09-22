import { describe, expect, it, vi } from "vitest"

/**
 * Publishing a lesson: three calls, in the server's order.
 *
 * The composer wrote nothing until now — a published lesson was prepended to
 * a local list and gone on reload. What replaces it is a sequence whose order
 * is not a preference: a lesson cannot name a module that does not exist yet,
 * and publishing is its own verb, gated on the pages having landed. Doing it
 * in one call would mean re-implementing both gates in the browser, where
 * they can be skipped.
 *
 * What is pinned here is the order, the three addresses and the body, because
 * every one of them is a silent failure when it is wrong: a title where an id
 * belongs files the lesson under nothing, and a fifth field in a block is
 * dropped by the validator rather than refused.
 */

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  createApiQueryOptions: <T>(options: T) => options,
  createApiMutationOptions: <T>(options: T) => options,
}))

import apiClient from "@/lib/clients/apiClient"

import {
  coursewareApi,
  lessonKindOf,
  moduleToSend,
  toNewLessonBlock,
  WHOLE_COURSE,
  type MadeModule,
} from "./coursewareApi"

const post = apiClient.post as unknown as ReturnType<typeof vi.fn>

/** The three answers, in the order the sequence asks for them. */
const answers = (moduleId = 12, lessonId = 88) => {
  post.mockReset()
  post
    .mockResolvedValueOnce({ data: { id: moduleId, title: "Module 3" } })
    .mockResolvedValueOnce({
      data: { id: lessonId, title: "Week 7", status: "DRAFT", pageCount: 2 },
    })
    .mockResolvedValueOnce({
      data: { id: lessonId, status: "PUBLISHED", pageCount: 2 },
    })
}

const BLOCKS = [
  { kind: "VIDEO", label: "Lecture video", body: null, mediaItemId: 7 },
  { kind: "TEXT", label: "Reading", body: "AVL invariants", mediaItemId: null },
]

describe("publishDraft — a module the lecturer added in the composer", () => {
  it("writes the module, then the lesson, then the publish", async () => {
    answers()

    await coursewareApi.publishDraft({
      offeringId: 4,
      moduleId: null,
      newModuleTitle: "Module 3",
      kind: "VIDEO",
      title: "Week 7",
      blocks: BLOCKS,
    })

    expect(post.mock.calls.map((c) => c[0])).toEqual([
      "/courseware/offerings/4/modules",
      "/courseware/offerings/4/lessons",
      "/courseware/lessons/88/publish",
    ])
  })

  it("files the lesson under the id the module write answered with", async () => {
    answers(12)

    await coursewareApi.publishDraft({
      offeringId: 4,
      moduleId: null,
      newModuleTitle: "Module 3",
      kind: "VIDEO",
      title: "Week 7",
      blocks: BLOCKS,
    })

    expect(post.mock.calls[1]?.[1]).toEqual({
      moduleId: 12,
      kind: "VIDEO",
      title: "Week 7",
      blocks: BLOCKS,
    })
  })

  it("sends the module's title, which is all that endpoint takes", async () => {
    answers()

    await coursewareApi.publishDraft({
      offeringId: 4,
      moduleId: null,
      newModuleTitle: "Module 3",
      kind: "VIDEO",
      title: "Week 7",
      blocks: BLOCKS,
    })

    expect(post.mock.calls[0]?.[1]).toEqual({ title: "Module 3" })
  })

  it("publishes the lesson the create answered with, not the module", async () => {
    answers(12, 88)

    await expect(
      coursewareApi.publishDraft({
        offeringId: 4,
        moduleId: null,
        newModuleTitle: "Module 3",
        kind: "VIDEO",
        title: "Week 7",
        blocks: BLOCKS,
      })
    ).resolves.toEqual({ id: 88, status: "PUBLISHED", pageCount: 2 })
  })
})

describe("publishDraft — a module the course already has", () => {
  it("writes no module, and files the lesson under the id it was given", async () => {
    post.mockReset()
    post
      .mockResolvedValueOnce({
        data: { id: 88, title: "Week 7", status: "DRAFT", pageCount: 2 },
      })
      .mockResolvedValueOnce({
        data: { id: 88, status: "PUBLISHED", pageCount: 2 },
      })

    await coursewareApi.publishDraft({
      offeringId: 4,
      moduleId: 5,
      newModuleTitle: null,
      kind: "TEXT",
      title: "Week 7",
      blocks: BLOCKS,
    })

    expect(post.mock.calls.map((c) => c[0])).toEqual([
      "/courseware/offerings/4/lessons",
      "/courseware/lessons/88/publish",
    ])
    expect(
      (post.mock.calls[0]?.[1] as { moduleId: number | null }).moduleId
    ).toBe(5)
  })

  it("files a whole-course lesson under no module at all", async () => {
    post.mockReset()
    post
      .mockResolvedValueOnce({
        data: { id: 88, title: "Week 7", status: "DRAFT", pageCount: 1 },
      })
      .mockResolvedValueOnce({
        data: { id: 88, status: "PUBLISHED", pageCount: 1 },
      })

    await coursewareApi.publishDraft({
      offeringId: 4,
      moduleId: null,
      newModuleTitle: null,
      kind: "TEXT",
      title: "Week 7",
      blocks: BLOCKS,
    })

    expect(
      (post.mock.calls[0]?.[1] as { moduleId: number | null }).moduleId
    ).toBeNull()
  })
})

describe("publishDraft — a refusal stops the sequence where it happened", () => {
  it("does not publish a lesson the server would not write", async () => {
    post.mockReset()
    post.mockRejectedValueOnce({
      status: 422,
      data: { message: "That media is not available to this institution." },
    })

    await expect(
      coursewareApi.publishDraft({
        offeringId: 4,
        moduleId: 5,
        newModuleTitle: null,
        kind: "VIDEO",
        title: "Week 7",
        blocks: BLOCKS,
      })
    ).rejects.toBeTruthy()

    expect(post.mock.calls).toHaveLength(1)
  })

  it("writes no lesson when the module it would name was refused", async () => {
    post.mockReset()
    post.mockRejectedValueOnce({
      status: 403,
      data: { message: "You do not teach that course." },
    })

    await expect(
      coursewareApi.publishDraft({
        offeringId: 4,
        moduleId: null,
        newModuleTitle: "Module 3",
        kind: "VIDEO",
        title: "Week 7",
        blocks: BLOCKS,
      })
    ).rejects.toBeTruthy()

    expect(post.mock.calls).toHaveLength(1)
    expect(post.mock.calls[0]?.[0]).toBe("/courseware/offerings/4/modules")
  })
})

describe("publishDraft — a retry after a part-way failure", () => {
  /**
   * The three calls are not a transaction, and the composer stays open on a
   * refusal so the lecturer can fix what the server named. Pressing publish
   * again must not write the course a second module of the same name: the
   * service has no uniqueness check, and the orphan is drawn to students
   * whether or not it holds a lesson.
   *
   * What the page does is what is played out here — the memo the callback
   * fills, read back through `moduleToSend` on the next attempt.
   */
  const attempt = (made: MadeModule | null, remember: (id: number) => void) =>
    coursewareApi.publishDraft(
      {
        offeringId: 4,
        ...moduleToSend(
          { offeringId: 4, moduleId: null, newModuleTitle: "Module 3" },
          made
        ),
        kind: "VIDEO",
        title: "Week 7",
        blocks: BLOCKS,
      },
      remember
    )

  it("writes the new module once across a refused attempt and the retry", async () => {
    post.mockReset()
    let made: MadeModule | null = null
    const remember = (id: number) => {
      made = { offeringId: 4, title: "Module 3", id }
    }

    // The module lands; the lesson is refused on a label the column will not
    // hold. The composer stays open with the typing in it.
    post
      .mockResolvedValueOnce({ data: { id: 12, title: "Module 3" } })
      .mockRejectedValueOnce({
        status: 422,
        data: { message: "The blocks.0.label may not be greater than 200." },
      })

    await expect(attempt(made, remember)).rejects.toBeTruthy()

    // Shortened, pressed again.
    post
      .mockResolvedValueOnce({
        data: { id: 88, title: "Week 7", status: "DRAFT", pageCount: 2 },
      })
      .mockResolvedValueOnce({
        data: { id: 88, status: "PUBLISHED", pageCount: 2 },
      })

    await attempt(made, remember)

    expect(
      post.mock.calls.filter((c) => c[0] === "/courseware/offerings/4/modules")
    ).toHaveLength(1)
    expect(post.mock.calls.map((c) => c[0])).toEqual([
      "/courseware/offerings/4/modules",
      "/courseware/offerings/4/lessons",
      "/courseware/offerings/4/lessons",
      "/courseware/lessons/88/publish",
    ])
  })

  it("files the retry's lesson under the module the first attempt wrote", async () => {
    post.mockReset()
    let made: MadeModule | null = null
    const remember = (id: number) => {
      made = { offeringId: 4, title: "Module 3", id }
    }

    post
      .mockResolvedValueOnce({ data: { id: 12, title: "Module 3" } })
      .mockRejectedValueOnce({ status: 500, data: { message: "Server error" } })

    await expect(attempt(made, remember)).rejects.toBeTruthy()

    post
      .mockResolvedValueOnce({
        data: { id: 88, title: "Week 7", status: "DRAFT", pageCount: 2 },
      })
      .mockResolvedValueOnce({
        data: { id: 88, status: "PUBLISHED", pageCount: 2 },
      })

    await attempt(made, remember)

    const retry = post.mock.calls[2]?.[1] as { moduleId: number | null }

    expect(retry.moduleId).toBe(12)
  })

  it("tells the caller the module's id the moment it lands", async () => {
    answers(12, 88)
    const seen: number[] = []

    await coursewareApi.publishDraft(
      {
        offeringId: 4,
        moduleId: null,
        newModuleTitle: "Module 3",
        kind: "VIDEO",
        title: "Week 7",
        blocks: BLOCKS,
      },
      (id) => seen.push(id)
    )

    expect(seen).toEqual([12])
  })

  it("says nothing where no module was written", async () => {
    post.mockReset()
    post
      .mockResolvedValueOnce({
        data: { id: 88, title: "Week 7", status: "DRAFT", pageCount: 2 },
      })
      .mockResolvedValueOnce({
        data: { id: 88, status: "PUBLISHED", pageCount: 2 },
      })
    const seen: number[] = []

    await coursewareApi.publishDraft(
      {
        offeringId: 4,
        moduleId: 5,
        newModuleTitle: null,
        kind: "TEXT",
        title: "Week 7",
        blocks: BLOCKS,
      },
      (id) => seen.push(id)
    )

    expect(seen).toEqual([])
  })
})

describe("which module a second attempt names", () => {
  const raw = { offeringId: 4, moduleId: null, newModuleTitle: "Module 3" }

  it("names the id already written, not the title again", () => {
    expect(
      moduleToSend(raw, { offeringId: 4, title: "Module 3", id: 12 })
    ).toEqual({ moduleId: 12, newModuleTitle: null })
  })

  it("writes the title where nothing has been written yet", () => {
    expect(moduleToSend(raw, null)).toEqual({
      moduleId: null,
      newModuleTitle: "Module 3",
    })
  })

  it("writes the title again on another course, because it is another module", () => {
    expect(
      moduleToSend(raw, { offeringId: 9, title: "Module 3", id: 12 })
    ).toEqual({ moduleId: null, newModuleTitle: "Module 3" })
  })

  it("writes a title the lecturer has since changed", () => {
    expect(
      moduleToSend(raw, { offeringId: 4, title: "Module 2", id: 12 })
    ).toEqual({ moduleId: null, newModuleTitle: "Module 3" })
  })

  it("leaves a module the course already has alone", () => {
    expect(
      moduleToSend(
        { offeringId: 4, moduleId: 5, newModuleTitle: null },
        { offeringId: 4, title: "Module 3", id: 12 }
      )
    ).toEqual({ moduleId: 5, newModuleTitle: null })
  })

  it("leaves a whole-course lesson under no module", () => {
    expect(
      moduleToSend(
        { offeringId: 4, moduleId: null, newModuleTitle: null },
        { offeringId: 4, title: "Module 3", id: 12 }
      )
    ).toEqual({ moduleId: null, newModuleTitle: null })
  })
})

describe("the lesson's kind", () => {
  it("is the kind of the page the student meets first", () => {
    expect(lessonKindOf([{ kind: "VIDEO" }, { kind: "TEXT" }])).toBe("VIDEO")
    expect(lessonKindOf([{ kind: "TEXT" }, { kind: "QUIZ" }])).toBe("TEXT")
  })

  it("falls back to a kind the enum accepts rather than an empty string", () => {
    expect(lessonKindOf([])).toBe("TEXT")
  })
})

describe("a block on the wire", () => {
  it("carries the four fields the endpoint validates, and no others", () => {
    const sent = toNewLessonBlock({
      kind: "TEXT",
      label: "Reading",
      body: "AVL invariants",
      mediaItemId: null,
    })

    expect(Object.keys(sent).sort()).toEqual([
      "body",
      "kind",
      "label",
      "mediaItemId",
    ])
  })

  it("trims the label, because the gate is on a name with something in it", () => {
    expect(
      toNewLessonBlock({
        kind: "VIDEO",
        label: "  Lecture video  ",
        body: "",
        mediaItemId: 7,
      }).label
    ).toBe("Lecture video")
  })

  it("sends no body where the kind collects none", () => {
    expect(
      toNewLessonBlock({
        kind: "VIDEO",
        label: "Lecture video",
        body: "",
        mediaItemId: 7,
      }).body
    ).toBeNull()
  })

  it("keeps a body the author wrote, whitespace and all", () => {
    expect(
      toNewLessonBlock({
        kind: "TEXT",
        label: "Reading",
        body: "  AVL invariants\n",
        mediaItemId: null,
      }).body
    ).toBe("  AVL invariants\n")
  })
})

describe("the whole-course grouping", () => {
  it("is named once, for both sides of the surface", () => {
    expect(WHOLE_COURSE).toBe("Whole course")
  })
})

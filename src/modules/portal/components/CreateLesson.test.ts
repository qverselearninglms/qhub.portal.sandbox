import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  ADDABLE,
  BLOCKS_EMPTY,
  BLOCKS_LABEL,
  CREATE_LESSON_SUBTITLE,
  CREATE_LESSON_TITLE,
  MEDIA_EMPTY,
  MEDIA_KINDS,
  PUBLISH_HINT,
  PUBLISH_LESSON,
  QUIZ_NOTE,
  TEXT_BODY_PLACEHOLDER,
  blockComplete,
  isMediaKind,
  labelPlaceholder,
  lessonReady,
  lessonSummary,
  mediaChipLabel,
  publishHint,
  publishedReceipt,
  type ComposerBlock,
} from "@/modules/portal/components/CreateLesson"
import { BLOCK_TONE } from "@/modules/portal/seed"

import type { WireMediaItem } from "@/services/institutionMediaApi"

/**
 * The re-lifted lesson composer (bundle 52 A1/A3, A2, A4/B5; IP:1538-1606).
 *
 * The gate is the load-bearing half — the previous builder published a block
 * whose label was the hint copy and whose body was nothing, so the two things
 * worth proving are that an incomplete block cannot publish and that the
 * reason for it is the drawn sentence rather than a silent disabled button.
 *
 * The struck copy (Moodle, SLIDES) is guarded by reading the source, because
 * this suite has no JSX runner (vitest.config.ts) and a string can come back
 * in the markup without any function knowing about it.
 */

const SRC = path.resolve(process.cwd(), "src")

/** The source with its comments removed, so only code is scanned. */
function code(rel: string): string {
  return readFileSync(path.join(SRC, rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

const block = (over: Partial<ComposerBlock> = {}): ComposerBlock => ({
  kind: "VIDEO",
  label: "Lecture video",
  body: "",
  mediaItemId: 7,
  ...over,
})

const named = (over: Partial<ComposerBlock> = {}) =>
  lessonReady({
    title: "Week 7: B-trees",
    course: "CSC 201",
    blocks: [block(over)],
  })

describe("A2 — SLIDES is gone", () => {
  it("offers five kinds, and none of them is SLIDES", () => {
    expect(ADDABLE.map(([kind]) => kind)).toEqual([
      "VIDEO",
      "AUDIO",
      "TEXT",
      "PDF",
      "QUIZ",
    ])
  })

  it("has no SLIDES key left in the block-tone map", () => {
    expect(Object.keys(BLOCK_TONE)).toEqual([
      "VIDEO",
      "AUDIO",
      "PDF",
      "TEXT",
      "QUIZ",
    ])
    expect(BLOCK_TONE).not.toHaveProperty("SLIDES")
  })

  it("does not mention slides anywhere in the composer's source", () => {
    const source = code("modules/portal/components/CreateLesson.tsx")

    expect(source).not.toMatch(/SLIDES/)
    expect(source).not.toMatch(/Slides/)
    expect(source).not.toMatch(/week-deck/)
  })

  it("does not mention slides anywhere in the seed's tone map", () => {
    expect(code("modules/portal/seed.ts")).not.toMatch(/SLIDES/)
  })
})

describe("A4/B5 — Moodle is out of the courseware copy", () => {
  it("leaves no Moodle anywhere in the composer's source", () => {
    expect(code("modules/portal/components/CreateLesson.tsx")).not.toMatch(
      /Moodle/i
    )
  })

  it("publishes to the course, and says students read it in Qverse", () => {
    expect(CREATE_LESSON_SUBTITLE).toBe(
      "Pick a layout, then stack content blocks — the lesson publishes to the course under its module, and students read it in Qverse."
    )
  })

  it("names the button 'Publish lesson' (IP:1601)", () => {
    expect(PUBLISH_LESSON).toBe("Publish lesson")
  })

  it("receipts what the lesson reached, not where it was copied (IP:2446)", () => {
    expect(publishedReceipt("Week 7: B-trees", "CSC 201", "Module 2")).toBe(
      "Lesson published — “Week 7: B-trees” · CSC 201 Module 2 · live for enrolled students"
    )
    expect(publishedReceipt("Week 7", "CSC 201", "Module 2")).not.toMatch(
      /Moodle/
    )
  })
})

describe("A3 — the label is the author's, not the hint's", () => {
  it("places the hint copy as a placeholder, per kind (IP:2422)", () => {
    expect(labelPlaceholder("TEXT")).toBe("e.g. Reading — AVL invariants")
    expect(labelPlaceholder("QUIZ")).toBe("e.g. Check-in — week 6")
    expect(labelPlaceholder("VIDEO")).toBe("e.g. Lecture video")
    expect(labelPlaceholder("AUDIO")).toBe("e.g. Lecture video")
    expect(labelPlaceholder("PDF")).toBe("e.g. Lecture video")
  })

  it("adds a block with an empty label, so nothing is sent by default", () => {
    const source = code("modules/portal/components/CreateLesson.tsx")

    expect(source).toMatch(/label:\s*""/)
    expect(source).not.toMatch(/label:\s*sub\b/)
  })
})

describe("A1 — the publish gate", () => {
  it("refuses a title of two characters or fewer", () => {
    expect(
      lessonReady({ title: "B", course: "CSC 201", blocks: [block()] })
    ).toBe(false)
  })

  it("refuses with no course picked", () => {
    expect(
      lessonReady({ title: "Week 7", course: null, blocks: [block()] })
    ).toBe(false)
  })

  it("refuses with no blocks at all", () => {
    expect(
      lessonReady({ title: "Week 7", course: "CSC 201", blocks: [] })
    ).toBe(false)
  })

  it("refuses an unnamed block on every kind", () => {
    for (const [kind] of ADDABLE) {
      expect(
        named({
          kind,
          label: "   ",
          body: "Some text",
          mediaItemId: 7,
        })
      ).toBe(false)
    }
  })

  it("refuses a TEXT block with no text", () => {
    expect(named({ kind: "TEXT", label: "Reading", body: "  " })).toBe(false)
    expect(named({ kind: "TEXT", label: "Reading", body: "AVL" })).toBe(true)
  })

  it("refuses a media block with nothing picked", () => {
    for (const kind of MEDIA_KINDS) {
      expect(named({ kind, label: "Lecture", mediaItemId: null })).toBe(false)
      expect(named({ kind, label: "Lecture", mediaItemId: 7 })).toBe(true)
    }
  })

  it("lets a named QUIZ through — it carries a note, not a pick", () => {
    expect(named({ kind: "QUIZ", label: "Check-in" })).toBe(true)
  })

  it("refuses when any one block of several is incomplete", () => {
    expect(
      lessonReady({
        title: "Week 7",
        course: "CSC 201",
        blocks: [
          block(),
          block({
            kind: "TEXT",
            label: "Reading",
            body: "",
            mediaItemId: null,
          }),
        ],
      })
    ).toBe(false)
  })

  it("reads each block on its own terms", () => {
    expect(blockComplete(block({ kind: "TEXT", body: "AVL" }))).toBe(true)
    expect(blockComplete(block({ kind: "PDF", mediaItemId: null }))).toBe(false)
    expect(isMediaKind("VIDEO")).toBe(true)
    expect(isMediaKind("QUIZ")).toBe(false)
    expect(isMediaKind("TEXT")).toBe(false)
  })
})

describe("the reason beside the button (IP:2441)", () => {
  it("shows the drawn sentence while the lesson cannot publish", () => {
    expect(publishHint(false)).toBe(
      "Every block needs a name; text blocks need their text; media blocks need a pick"
    )
    expect(publishHint(false)).toBe(PUBLISH_HINT)
  })

  it("says nothing once it can", () => {
    expect(publishHint(true)).toBe("")
  })

  it("is drawn beside the button, not behind it", () => {
    const source = code("modules/portal/components/CreateLesson.tsx")

    expect(source).toMatch(/publishHint\(ready\)/)
  })
})

describe("the footer summary (IP:2437)", () => {
  it("counts one block in the singular", () => {
    expect(lessonSummary(1, "Video lesson", "Module 1")).toBe(
      "1 block · Video lesson · Module 1"
    )
  })

  it("counts none and many in the plural", () => {
    expect(lessonSummary(0, "Reading", "Module 2")).toBe(
      "0 blocks · Reading · Module 2"
    )
    expect(lessonSummary(3, "Mixed media", "Whole course")).toBe(
      "3 blocks · Mixed media · Whole course"
    )
  })
})

describe("the media picker", () => {
  const item = (over: Partial<WireMediaItem> = {}): WireMediaItem => ({
    id: 4,
    title: "Recursion clinic",
    kind: "VIDEO",
    status: "READY",
    levels: [],
    courseId: null,
    courseLabel: null,
    tutor: null,
    bytes: 1_800_000_000,
    durationSeconds: 6120,
    estateWide: false,
    failedReason: null,
    readyAt: null,
    createdAt: null,
    ...over,
  })

  it("names a chip by the title and the measure the shelf already writes", () => {
    expect(mediaChipLabel(item())).toBe("Recursion clinic · 1.8 GB · 1h 42m")
    expect(
      mediaChipLabel(
        item({
          title: "Week 4 handout",
          kind: "PDF",
          bytes: 1_100_000,
          durationSeconds: null,
        })
      )
    ).toBe("Week 4 handout · 1 MB")
  })

  it("offers only what a student could open", () => {
    const source = code("modules/portal/components/CreateLesson.tsx")

    expect(source).toMatch(/m\.status === "READY"/)
  })

  it("says so honestly when the library has nothing of the kind", () => {
    expect(MEDIA_EMPTY).toBe(
      "Nothing of this kind in your media library yet — upload it there first, then pick it here."
    )
  })
})

describe("the drawn copy the composer still carries", () => {
  it("keeps the heading, the blocks label and the empty case", () => {
    expect(CREATE_LESSON_TITLE).toBe("Create a lesson")
    expect(BLOCKS_LABEL).toBe(
      "Content blocks — in the order students meet them"
    )
    expect(BLOCKS_EMPTY).toBe("Nothing yet — add blocks below.")
  })

  it("keeps the TEXT body placeholder and the QUIZ note", () => {
    expect(TEXT_BODY_PLACEHOLDER).toBe(
      "Write the section — students read it as a page of this lesson"
    )
    expect(QUIZ_NOTE).toBe(
      "Built in the assessment builder — this block links the paper into the lesson."
    )
  })
})

describe("the QUIZ block links no paper of its own", () => {
  /**
   * A paper hangs off a LESSON, never off a block: course_lesson_blocks has
   * no assessment column, storeLesson validates only
   * blocks.*.kind|label|body|mediaItemId, and createLesson refuses an
   * assessmentId that arrives beside pages. A per-block picker would collect
   * a pick the server drops on the floor, so the composer must not offer one
   * — and IP:1588-1590 draws the note alone, with no picker.
   */
  it("carries no assessmentId anywhere in the composer", () => {
    const source = code("modules/portal/components/CreateLesson.tsx")

    expect(source).not.toMatch(/assessmentId/)
    expect(source).not.toMatch(/assessmentAuthoring/)
  })

  it("keeps assessmentId off the draft it hands the wiring slice", () => {
    const b: ComposerBlock = block({ kind: "QUIZ", label: "Check-in" })

    expect(Object.keys(b).sort()).toEqual([
      "body",
      "kind",
      "label",
      "mediaItemId",
    ])
  })
})

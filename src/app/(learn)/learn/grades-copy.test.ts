import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * The student app's grades copy, read where it is written.
 *
 * The suite is node-only (no JSX, no DOM — see vitest.config.ts), so the rules
 * that live inside a component are checked against its source. Every string
 * below is the canvas's, lifted verbatim; the point of the test is that it
 * stays that way.
 */

const read = (file: string) =>
  readFileSync(path.join(process.cwd(), file), "utf8")

const PAGE = read("src/app/(learn)/learn/page.tsx")
const GRADES = read("src/modules/learn/components/Grades.tsx")

/** JSX wraps a sentence across lines; the sentence is still one sentence. */
const flat = (source: string) => source.replace(/\s+/g, " ")

describe("the registry footer under the grades table (SA:970)", () => {
  it("is on the card, verbatim", () => {
    expect(flat(GRADES)).toContain(
      "Results are released by the registry once per semester — if a mark " +
        "looks wrong, message the lecturer from the course page; every " +
        "release is logged."
    )
  })
})

describe("the grades card's heading", () => {
  it("comes from the server's term", () => {
    expect(PAGE).toContain("term={gradesTitle(gradesQuery.data?.term ?? null)}")
  })

  it("is no longer one session's literal", () => {
    expect(PAGE).not.toContain('term="Grades — 2026/2027 · 1st semester"')
  })

  it("reads the rows out of the term-scoped envelope", () => {
    expect(PAGE).toContain("const gradeMarks = gradesQuery.data?.rows ?? []")
  })
})

describe("the grades tiles' empty deltas (D-19)", () => {
  it("say the one sentence the home strip says", () => {
    expect(PAGE).toContain('const NO_MARKS = "no marks released yet"')
  })

  it("no longer carry either of the two phrasings they had", () => {
    // The strings themselves survive once each, inside the comment that
    // records what they were — so the rendered form is what is asserted.
    expect(PAGE).not.toContain('? "no released marks yet"')
    expect(PAGE).not.toContain('? "nothing graded yet"')
  })
})

describe("the 'Due this week' tile", () => {
  it("counts the papers this student may sit", () => {
    expect(PAGE).toContain("value: String(due.length)")
    expect(PAGE).toContain("delta: `${dueToday(sittable, now)} today`")
  })

  it("keeps the drawn empty state for no source at all", () => {
    expect(PAGE).toContain('delta: "nothing scheduled yet"')
  })

  it("no longer claims assessments have no source", () => {
    expect(PAGE).not.toContain("No assessment source until Moodle is connected")
    expect(PAGE).not.toContain('"Due this week" stays literal throughout')
  })
})

describe("the PDF open receipt (SA:1792)", () => {
  it("is the canvas's sentence", () => {
    expect(PAGE).toContain("`Opened PDF — ${viewing.title} · logged`")
  })

  it("is not the longer one it was written with", () => {
    expect(PAGE).not.toContain(
      "`Opened PDF — ${viewing.title} · the open is logged`"
    )
  })
})

import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  QuizRunner,
  type QuizQuestion,
} from "@/modules/learn/components/QuizRunner"

/**
 * Bundle 53's resume path, from the runner's end: leaving a paper without
 * handing it in.
 *
 * The runner had no way out. Every control on it either moved between
 * questions or submitted, so a student who opened the wrong paper — or wanted
 * to check a lecture note before answering — could only close the tab, which
 * looks exactly like losing an attempt even though the server keeps every
 * answer. The back arrow is the drawn way out, and the whole claim it makes
 * is in its own title: the attempt stays open and the clock keeps running.
 *
 * What must be true, and what these tests hold to:
 *  - the arrow is drawn as the canvas draws it (SA:784-787), first in the
 *    header row, carrying that sentence where a screen reader can reach it;
 *  - pressing it leaves. It does not submit — not the student's submit and
 *    not the timer's;
 *  - the page sends them back to the assessments list and re-reads it, so the
 *    row they land on is the "Resume attempt" one.
 *
 * The suite is node-only and holds no JSX, so the runner is rendered to a
 * string on the server and the page's own wiring is read out of its source —
 * the pattern the badges and announcements tests on this surface already use.
 */

const LEAVE =
  "Leave without submitting — your attempt stays open and the clock keeps running"

const QUESTIONS: QuizQuestion[] = [
  {
    kind: "MCQ",
    prompt:
      "Which traversal visits the left subtree, the node, then the right?",
    options: ["Pre-order", "In-order", "Post-order", "Level-order"],
    points: 2,
  },
  {
    kind: "ESSAY",
    prompt: "Explain why a balanced tree bounds lookup time.",
    options: [],
    points: 4,
  },
]

function runner(onLeave: () => void, onSubmit: () => void): string {
  return renderToStaticMarkup(
    createElement(QuizRunner, {
      title: "Quiz — Week 6, trees",
      courseMeta: "CSC 201 · 12 questions · 24 pts · one attempt",
      questions: QUESTIONS,
      seconds: 1800,
      onSubmit,
      onLeave,
    })
  )
}

const read = (file: string) =>
  readFileSync(path.join(process.cwd(), file), "utf8")

const RUNNER_SOURCE = read("src/modules/learn/components/QuizRunner.tsx")
const PAGE = read("src/app/(learn)/learn/page.tsx")

/**
 * The body of the page's `onLeave`, without the rest of the file: what the
 * other props on the same element do is their own slices' business.
 */
function onLeaveBlock(): string {
  const start = PAGE.indexOf("onLeave={() => {")

  expect(start).toBeGreaterThan(-1)

  const end = PAGE.indexOf("}}", start)

  expect(end).toBeGreaterThan(start)

  return PAGE.slice(start, end)
}

describe("the back arrow, as drawn", () => {
  it("is a real control carrying the sentence, not a bare glyph", () => {
    const rendered = runner(vi.fn(), vi.fn())

    // Both, deliberately: the title is the pointer's explanation and the
    // aria-label is the screen reader's, and an arrow with neither is a
    // student being asked to guess what leaving costs them.
    expect(rendered).toContain(`title="${LEAVE}"`)
    expect(rendered).toContain(`aria-label="${LEAVE}"`)
    expect(rendered).toContain("<button")
  })

  it("draws the canvas's box and arrow rather than a near miss", () => {
    const rendered = runner(vi.fn(), vi.fn())
    const at = rendered.indexOf(`aria-label="${LEAVE}"`)
    const control = rendered.slice(
      rendered.lastIndexOf("<button", at),
      rendered.indexOf("</button>", at)
    )

    expect(control).toContain("width:32px")
    expect(control).toContain("height:32px")
    expect(control).toContain("border-radius:9px")
    expect(control).toContain("border:1px solid var(--line-strong)")
    expect(control).toContain("flex:0 0 32px")
    expect(control).toContain('stroke="var(--txt3)"')
    expect(control).toContain('d="M19 12H5M12 19l-7-7 7-7"')
  })

  it("sits first in the header row, before the paper's own name", () => {
    const rendered = runner(vi.fn(), vi.fn())

    expect(rendered.indexOf(`aria-label="${LEAVE}"`)).toBeLessThan(
      rendered.indexOf("Quiz — Week 6, trees")
    )
  })
})

describe("leaving is not submitting", () => {
  it("hands the press straight to onLeave and to nothing else", () => {
    // Read from the source because the press itself needs a DOM this suite
    // does not have: what matters is that the arrow's handler IS the leave
    // prop, with no submit smuggled in beside it.
    const at = RUNNER_SOURCE.indexOf(`title="${LEAVE}"`)

    expect(at).toBeGreaterThan(-1)

    const control = RUNNER_SOURCE.slice(
      RUNNER_SOURCE.lastIndexOf("<button", at),
      RUNNER_SOURCE.indexOf("</button>", at)
    )

    expect(control).toContain("onClick={onLeave}")
    expect(control).not.toContain("onSubmit")
    expect(control).not.toContain("submit(")
  })

  it("submits nothing merely by opening the paper", () => {
    const onSubmit = vi.fn()

    runner(vi.fn(), onSubmit)

    // The timer submits at 00:00 and the student submits from the confirm.
    // Neither has happened here, and the arrow being on the screen is not a
    // third way for it to happen.
    expect(onSubmit).not.toHaveBeenCalled()
  })
})

describe("what the page does with the leave", () => {
  it("returns the student to the assessments list with the runner closed", () => {
    const block = onLeaveBlock()

    expect(block).toContain("setAttempt(null)")
    expect(block).toContain("setQuizOpen(false)")
    expect(block).toContain('setView("assess")')
  })

  it("re-reads the papers, so the row they land on offers the resume", () => {
    // Without this the list still says "Start attempt" for a paper that is
    // open — the one row whose job is to say the attempt is still running.
    expect(onLeaveBlock()).toContain("sittableQuery.refetch()")
  })

  it("posts no submission on the way out", () => {
    const block = onLeaveBlock()

    expect(block).not.toContain("submitAttempt")
    expect(block).not.toContain("examApi.submit")
  })
})

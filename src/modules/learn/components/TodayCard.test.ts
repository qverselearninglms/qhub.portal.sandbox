import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { TodayCard } from "@/modules/learn/components/TodayCard"
import type {
  TodayCloses,
  TodayDue,
  TodayLive,
} from "@/modules/learn/data/today"

/**
 * The "today" card with nothing in any of its three lanes (README:1568-1569).
 *
 * The card used to be withheld outright when all three sources were empty
 * (D-21). The ruling corrects that: a day that asks nothing of a student is
 * itself an answer, and the card says it once. What this suite holds down is
 * that the sentence arrives WITHOUT the lane furniture — no pill naming a
 * lane that isn't there, no dashed rule separating nothing from nothing, no
 * three-column grid — and that a card with even one live lane is untouched.
 *
 * And that the sentence is held back until the three sources have answered:
 * three unanswered lanes look exactly like three empty ones from inside the
 * component, and only one of those two is a quiet day.
 *
 * Rendered to a string on the server; the suite is node-only and holds no JSX.
 */

const DUE: TodayDue = {
  pill: "DUE TODAY",
  tone: "neg",
  mono: "23:59",
  title: "Quiz — Week 6, trees",
  meta: "CSC 201 · 12 questions · 30 min · one attempt",
  cta: "Start quiz",
  paperId: 41,
}

const LIVE: TodayLive = {
  pill: "LIVE TOMORROW",
  tone: "accent",
  mono: "10:00 WAT",
  title: "Trees and heaps — live walkthrough",
  meta: "CSC 201 · Dr. F. Adeyemi · in Qverse · 1h",
  note: "The room opens here 15 min before · present after 10 min in the room",
}

const CLOSES: TodayCloses = {
  pill: "CLOSES FRIDAY",
  tone: "warn",
  mono: "10 PTS",
  title: "Discussion — quicksort vs mergesort",
  meta: "CSC 201 · graded · you posted, 3 replies on your post",
  threadId: "thr_8812",
}

function markup(state: {
  due?: TodayDue
  live?: TodayLive
  closes?: TodayCloses
  /** The sources have answered unless a case says otherwise. */
  sourcesAnswered?: boolean
}): string {
  return renderToStaticMarkup(
    createElement(TodayCard, {
      due: state.due ?? null,
      live: state.live ?? null,
      closes: state.closes ?? null,
      sourcesAnswered: state.sourcesAnswered ?? true,
      onStart: vi.fn(),
      onOpenThread: vi.fn(),
    })
  )
}

/** The one sentence the ruling gives, character for character. */
const RULED = "Nothing scheduled today — your week is on the calendar."

/** A lane's pill is the only 999px radius on this card. */
const PILL = "border-radius:999px"
/** The rule that splits one lane from the next. */
const DIVIDER = "border-right:1.5px dashed"

describe("the today card with all three lanes empty (README:1568-1569)", () => {
  it("is drawn rather than withheld", () => {
    expect(markup({})).not.toBe("")
  })

  it("carries the ruled sentence, once", () => {
    const rendered = markup({})

    expect(rendered).toContain(RULED)
    expect(rendered.split(RULED)).toHaveLength(2)
  })

  it("keeps the card's own ground", () => {
    const rendered = markup({})

    expect(rendered).toContain("background:var(--card)")
    expect(rendered).toContain("border-radius:20px")
    expect(rendered).toContain("box-shadow:var(--shadow-card)")
  })

  it("says it in the canvas's muted body treatment", () => {
    const rendered = markup({})

    expect(rendered).toContain("font-size:12.5px")
    expect(rendered).toContain("color:var(--txt3)")
    expect(rendered).toContain("padding:18px 20px")
  })

  it("draws no lane chrome around the sentence", () => {
    const rendered = markup({})

    expect(rendered).not.toContain(PILL)
    expect(rendered).not.toContain(DIVIDER)
    expect(rendered).not.toContain("grid-template-columns")
  })

  it("names no lane it does not have", () => {
    const rendered = markup({})

    expect(rendered).not.toContain("DUE TODAY")
    expect(rendered).not.toContain("LIVE TOMORROW")
    expect(rendered).not.toContain("CLOSES FRIDAY")
    expect(rendered).not.toContain("Open thread")
  })
})

describe("the today card before its sources have answered", () => {
  it("withholds the sentence while a source is in flight or has failed", () => {
    expect(markup({ sourcesAnswered: false })).toBe("")
  })

  it("states it as soon as all three have answered empty", () => {
    expect(markup({ sourcesAnswered: true })).toContain(RULED)
  })

  it("still draws a lane that has arrived while the others have not", () => {
    const rendered = markup({ due: DUE, sourcesAnswered: false })

    expect(rendered).toContain("DUE TODAY")
    expect(rendered).toContain("Start quiz")
    expect(rendered).not.toContain(RULED)
  })
})

describe("the today card with something to say", () => {
  it("drops the empty sentence as soon as one lane arrives", () => {
    expect(markup({ due: DUE })).not.toContain(RULED)
    expect(markup({ live: LIVE })).not.toContain(RULED)
    expect(markup({ closes: CLOSES })).not.toContain(RULED)
  })

  it("draws the one lane it has, with its own chrome", () => {
    const rendered = markup({ live: LIVE })

    expect(rendered).toContain("LIVE TOMORROW")
    expect(rendered).toContain("Trees and heaps — live walkthrough")
    expect(rendered).toContain(PILL)
    expect(rendered).toContain("grid-template-columns:repeat(1, 1fr)")
    // One lane has nothing to be separated from.
    expect(rendered).not.toContain(DIVIDER)
  })

  it("keeps all three lanes and the two rules between them", () => {
    const rendered = markup({ due: DUE, live: LIVE, closes: CLOSES })

    expect(rendered).toContain("grid-template-columns:repeat(3, 1fr)")
    expect(rendered.split(DIVIDER)).toHaveLength(3)
    expect(rendered).toContain("Start quiz")
    expect(rendered).toContain("Open thread")
    expect(rendered).not.toContain(RULED)
  })
})

import { readFileSync } from "node:fs"
import path from "node:path"

import { isValidElement, type ReactElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  Assessments,
  PUBLISH,
  publishConfirmCopy,
} from "@/modules/portal/components/Assessments"
import { ConfirmBeat } from "@/modules/portal/components/ConfirmBeat"

import type { Assessment } from "@/modules/portal/seed"

/**
 * Publishing a draft from the list (bundle 67 ruling 42, README:1558-1559:
 * "DRAFT publish control: \"Publish\" on the assessments-list DRAFT row,
 * one-beat confirm").
 *
 * Four things are pinned, and each one is a way the act could go wrong. The
 * control belongs to DRAFT rows alone — a published paper has no publishing
 * left to do, and the cell it would sit in carries that row's submissions.
 * Pressing it only ASKS: the ruled beat is between the row and the paper going
 * out to students, so a stray click on a list cannot send an exam. The beat's
 * button repeats the act rather than saying "Confirm". And a refusal STAYS at
 * the control wearing the server's own words — publishBlockers() names what to
 * fix, and a lecturer who is told "that failed" learns nothing.
 *
 * No DOM (the suite is node-only): the tree is walked as elements where a
 * handler is the thing under test, rendered to a string where copy is, and the
 * page's wiring is read as source.
 */

const SRC = path.resolve(process.cwd(), "src")

const source = (rel: string) => readFileSync(path.join(SRC, rel), "utf8")

type AssessmentsProps = Parameters<typeof Assessments>[0]

const DRAFT: Assessment = {
  id: "41",
  kind: "EXAM",
  title: "Week 6 exam",
  course: "CSC 201",
  q: 12,
  pts: 40,
  window: "3 Sep · 10:00 · 30 min",
  timer: "30 min",
  status: "DRAFT",
  sub: "—",
  avg: "—",
}

const OUT: Assessment = {
  ...DRAFT,
  id: "42",
  kind: "QUIZ",
  title: "Mid-semester quiz",
  status: "SCHEDULED",
  sub: "18 / 44",
  avg: "64%",
}

function list(over: Partial<AssessmentsProps> = {}): ReactElement {
  return Assessments({
    assessments: [DRAFT, OUT],
    onOcr: () => {},
    onNew: () => {},
    ...over,
  })
}

function propsOf(el: ReactElement): Record<string, unknown> {
  return el.props as Record<string, unknown>
}

function childrenOf(el: ReactElement): ReactNode[] {
  const children = propsOf(el).children as ReactNode

  return Array.isArray(children) ? children : [children]
}

function text(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return `${node}`
  if (Array.isArray(node)) return node.map(text).join("")
  if (!isValidElement(node)) return ""

  return childrenOf(node).map(text).join("")
}

/** Every element in the tree, in document order. */
function all(node: ReactNode, into: ReactElement[] = []): ReactElement[] {
  if (Array.isArray(node)) {
    for (const child of node) all(child, into)

    return into
  }

  if (!isValidElement(node)) return into

  into.push(node)

  for (const child of childrenOf(node)) all(child, into)

  return into
}

/** Every control whose label reads exactly this. */
function controls(tree: ReactElement, label: string): ReactElement[] {
  return all(tree).filter((el) => el.type === "button" && text(el) === label)
}

/** The one control whose label reads exactly this. */
function control(tree: ReactElement, label: string): ReactElement {
  const found = controls(tree, label)

  expect(found).toHaveLength(1)

  return found[0]!
}

function beat(tree: ReactElement): ReactElement | undefined {
  return all(tree).find((el) => el.type === ConfirmBeat)
}

function press(el: ReactElement): void {
  ;(propsOf(el).onClick as () => void)()
}

describe("the ruled control, on the DRAFT row and nowhere else", () => {
  it("draws “Publish” on a draft and leaves a published row its figures", () => {
    const tree = list({ onPublish: () => {} })

    expect(controls(tree, PUBLISH)).toHaveLength(1)
    expect(PUBLISH).toBe("Publish")

    // The published row keeps the cell the control borrows: its submissions.
    expect(renderToStaticMarkup(tree)).toContain("18 / 44")
  })

  it("draws no action for a caller with no publisher", () => {
    const tree = list()

    expect(controls(tree, PUBLISH)).toHaveLength(0)
    expect(beat(tree)).toBeUndefined()
    // The row is still drawn — it is the ACT that is withheld, not the paper.
    expect(renderToStaticMarkup(tree)).toContain("Week 6 exam")
  })
})

describe("one beat between the row and the students", () => {
  it("asks rather than publishing, and nothing is open until it does", () => {
    const onPublish = vi.fn()
    const onPublishConfirm = vi.fn()
    const tree = list({ onPublish, onPublishConfirm })

    expect(beat(tree)).toBeUndefined()

    press(control(tree, PUBLISH))

    expect(onPublish).toHaveBeenCalledTimes(1)
    expect(onPublish).toHaveBeenCalledWith(DRAFT)
    // The ask is not the act: nothing has been published.
    expect(onPublishConfirm).not.toHaveBeenCalled()
  })

  it("repeats the act on the button, over the paper it was opened from", () => {
    const open = beat(list({ onPublish: () => {}, publishing: DRAFT }))

    expect(open).toBeDefined()

    const copy = propsOf(open!)

    expect(copy.label).toBe(PUBLISH)
    expect(copy.title).toBe("Publish Week 6 exam?")
    expect(copy.failure).toBeNull()
  })

  it("publishes once, on the confirm, and cancels back to the list", () => {
    const onPublishConfirm = vi.fn()
    const onPublishCancel = vi.fn()
    const open = beat(
      list({
        onPublish: () => {},
        publishing: DRAFT,
        onPublishConfirm,
        onPublishCancel,
      })
    )!

    ;(propsOf(open).onConfirm as () => void)()

    expect(onPublishConfirm).toHaveBeenCalledTimes(1)
    expect(onPublishConfirm).toHaveBeenCalledWith(DRAFT)
    expect(onPublishCancel).not.toHaveBeenCalled()
    ;(propsOf(open).onCancel as () => void)()

    expect(onPublishCancel).toHaveBeenCalledTimes(1)
    // Cancelling is not a second publish.
    expect(onPublishConfirm).toHaveBeenCalledTimes(1)
  })
})

describe("a refused publish stays where it was clicked", () => {
  // What publishBlockers() actually sends back, joined as the 422 joins it.
  const BLOCKERS =
    "Question 3 is worth no points. The window closes before it opens."

  it("wears the server's own words and leaves the row a draft", () => {
    const tree = list({
      onPublish: () => {},
      publishing: DRAFT,
      publishFailure: BLOCKERS,
    })

    expect(propsOf(beat(tree)!).failure).toBe(BLOCKERS)

    const markup = renderToStaticMarkup(tree)

    expect(markup).toContain(BLOCKERS)
    // Nothing went out: the row is still DRAFT, still offering the act.
    expect(markup).toContain("DRAFT")
    expect(controls(tree, PUBLISH)).toHaveLength(1)
  })
})

describe("the confirm's two lines are reused, not written", () => {
  it("takes its body from the builder's own draft receipt", () => {
    const body = publishConfirmCopy(DRAFT).body

    // AssessmentBuilder.tsx:230 — "{title} saved as a draft — students cannot
    // see it; publish when it's ready". The ruling draws no confirm copy, so
    // the publish semantics already shipped on this surface are what the beat
    // says.
    const clause = "students cannot see it; publish when it's ready"

    expect(source("modules/portal/components/AssessmentBuilder.tsx")).toContain(
      "saved as a draft — " + clause
    )
    // The clause whole. What differs is what the confirm's own shape asks
    // for: the paper's name is dropped because the title above already
    // carries it, so the sentence starts, and it is stopped.
    expect(body).toBe("Saved as a draft — " + clause + ".")
  })

  it("names the paper in the title, as the portal's other beat does", () => {
    expect(publishConfirmCopy({ ...DRAFT, title: "Practical 2" }).title).toBe(
      "Publish Practical 2?"
    )
    expect(source("modules/portal/components/HostRoom.tsx")).toContain(
      "title: `End ${title}?`"
    )
  })
})

describe("the page performs the act the beat confirmed", () => {
  const page = source("app/(portal)/portal/page.tsx")

  it("hands the list a publisher, its beat and the refusal", () => {
    expect(page).toContain("publishing={publishing}")
    expect(page).toContain("publishFailure={publishRefusal}")
    expect(page).toContain("onPublishConfirm={(a) =>")
  })

  it("publishes through the endpoint and re-reads the list", () => {
    expect(page).toContain("assessmentAuthoringApi.publish(Number(a.id))")
    expect(page).toContain(
      'qc.invalidateQueries({ queryKey: ["assessments", "authored"] })'
    )
  })

  it("shows what the server refused with, not a line of its own", () => {
    expect(page).toContain("setPublishRefusal(")
    expect(page).toContain("errorMessage(")
    // Only where the server gave no words at all — the line this surface
    // already uses for a publish that did not land.
    expect(page).toContain("That could not be published just now — try again.")
  })
})

describe("the windowless draft is still the server's to refuse", () => {
  const src = source("modules/portal/components/Assessments.tsx")

  // Ruling 42 moved the wiring, not the hazard. publishBlockers() has no
  // closes_at check, Assessment::isOpen() reads a null pair as open with no
  // end, and this row holds `window` as a display label with no closing
  // instant to gate on — so between a windowless draft and a permanently
  // sittable EXAM there is only the server blocker, which has not landed.
  // Until it does, the warning on the prop IS the gate, and it was downgraded
  // to a passing note once already.
  it("keeps the deploy gate on onPublish", () => {
    expect(src).toContain(
      "DO NOT DEPLOY THIS CONTROL BEFORE THE SERVER REFUSES A WINDOWLESS PAPER."
    )
  })

  it("carries the missing blocker where it goes and what it says", () => {
    expect(src).toContain("AssessmentAuthoringService::publishBlockers()")
    expect(src).toContain("if ($assessment->closes_at === null) {")
  })
})

import { isValidElement, type ReactElement, type ReactNode } from "react"
import { describe, expect, it } from "vitest"

import { CourseHub } from "@/modules/learn/components/CourseHub"
import {
  UnmeasuredRing,
  UnmeasuredTrack,
} from "@/modules/learn/components/TableStates"
import type { Course } from "@/modules/learn/types"

/**
 * The courses rail says "not measured yet" (bundle 45, Q99 — README:618-621,
 * SA:446-447).
 *
 * Q99 has one rule and two drawn forms. The rail's 44×4 bar loses its fill and
 * gains a mono label over the dashed track; the 14px dashed ring belongs to
 * the sidebar list in the shell, which has no room for words. The rail had
 * been rendering the ring, so a student with nothing measured saw a bare
 * dashed circle above a bare dashed track and no word explaining either.
 *
 * No DOM here (the suite is node-only, see vitest.config.ts), so this calls
 * the component — CourseHub holds no hooks of its own — and reads the element
 * tree it returns.
 */

function course(over: Partial<Course> = {}): Course {
  return {
    offeringId: 1,
    courseId: 11,
    code: "BIO 102",
    title: "General Biology II",
    lecturer: "Folake Adeyemi",
    percent: null,
    dot: "var(--series2)",
    note: "",
    meta: "2026/2027 · Second semester",
    modules: [],
    ...over,
  }
}

const UNMEASURED = course()
const MEASURED = course({
  offeringId: 2,
  courseId: 22,
  code: "CSC 201",
  title: "Data Structures",
  percent: 62,
})

function hub(courses: Course[], selected: Course): ReactElement {
  return CourseHub({
    courses,
    selected,
    onSelect: () => {},
    onOpenModule: () => {},
    onOpenItem: () => {},
  }) as ReactElement
}

function childrenOf(el: ReactElement): ReactNode[] {
  const children = (el.props as { children?: ReactNode }).children

  return Array.isArray(children) ? children : [children]
}

/** Every element in the subtree, the root included, in render order. */
function elementsIn(node: ReactNode): ReactElement[] {
  if (Array.isArray(node)) return node.flatMap(elementsIn)
  if (!isValidElement(node)) return []

  return [
    node as ReactElement,
    ...childrenOf(node as ReactElement).flatMap(elementsIn),
  ]
}

/** The rail button React identifies by this course code. */
function railRow(tree: ReactElement, code: string): ReactElement {
  const row = elementsIn(tree).find(
    (el) => el.type === "button" && el.key === code
  )

  expect(row, `no rail row for ${code}`).toBeDefined()

  return row as ReactElement
}

type Styled = {
  className?: string
  style?: Record<string, unknown>
  children?: ReactNode
  width?: number
  height?: number
  percent?: number | null
}

function propsOf(el: ReactElement): Styled {
  return el.props as Styled
}

/** What an element prints, with the pieces React would join joined. */
function textOf(el: ReactElement): string {
  const children = propsOf(el).children

  return (Array.isArray(children) ? children : [children])
    .filter((c) => typeof c === "string" || typeof c === "number")
    .join("")
}

/** The mono figure the rail prints above its bar, measured or not. */
function railLabel(row: ReactElement): ReactElement {
  const label = elementsIn(row).find(
    (el) => el.type === "span" && propsOf(el).className === "learn-mono"
  )

  expect(label, "the rail row prints no mono label").toBeDefined()

  return label as ReactElement
}

describe("the courses rail's unmeasured form", () => {
  const tree = hub([UNMEASURED, MEASURED], MEASURED)

  it("labels an unmeasured course 'not measured yet', word for word", () => {
    expect(textOf(railLabel(railRow(tree, "BIO 102")))).toBe("not measured yet")
  })

  it("draws the label in the mono the canvas draws, at 10px in --txt4", () => {
    const label = railLabel(railRow(tree, "BIO 102"))

    expect(propsOf(label).className).toBe("learn-mono")
    expect(propsOf(label).style).toEqual({ fontSize: 10, color: "var(--txt4)" })
  })

  it("keeps the dashed 44×4 track under the label", () => {
    const row = railRow(tree, "BIO 102")

    expect(elementsIn(row).some((el) => el.type === UnmeasuredTrack)).toBe(true)
  })

  it("does not print a number for it — zero would be a measurement", () => {
    const text = JSON.stringify(
      elementsIn(railRow(tree, "BIO 102")).map((el) => propsOf(el).children)
    )

    expect(text).not.toMatch(/\d\s*%/)
  })

  /**
   * The fix itself. The ring is the sidebar list's form (LearnShell), and
   * rendering it here is what this slice removes — without the change this
   * is the element the rail row carries instead of the label.
   */
  it("uses the rail's label, not the sidebar list's dashed ring", () => {
    const row = railRow(tree, "BIO 102")

    expect(elementsIn(row).some((el) => el.type === UnmeasuredRing)).toBe(false)
  })
})

describe("the courses rail's measured form", () => {
  const tree = hub([UNMEASURED, MEASURED], MEASURED)

  it("still prints the percentage in the same mono label", () => {
    expect(textOf(railLabel(railRow(tree, "CSC 201")))).toBe("62%")
  })

  it("still fills the 44×4 bar rather than dashing it", () => {
    const row = railRow(tree, "CSC 201")
    const bar = elementsIn(row).find(
      (el) => typeof el.type === "function" && propsOf(el).width === 44
    )

    expect(bar, "no filled bar on a measured course").toBeDefined()
    expect(propsOf(bar as ReactElement)).toMatchObject({
      width: 44,
      height: 4,
      percent: 62,
    })
    expect(elementsIn(row).some((el) => el.type === UnmeasuredTrack)).toBe(
      false
    )
  })
})

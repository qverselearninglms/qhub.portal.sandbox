import { isValidElement, type ReactElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { LiveClasses } from "@/modules/portal/components/LiveClasses"

import type { LiveClass } from "@/modules/portal/seed"

/**
 * The host's way into a class, and the control the row deliberately does NOT
 * carry.
 *
 * "Enter room" is not a way of watching a class: entering IS the lecturer
 * arriving (D7a), which flips the row LIVE and opens the attendance window
 * everybody's minutes are counted inside. That is why it is drawn as an
 * accent control on SCHEDULED and LIVE rows and why an ENDED row has none —
 * there is nothing left to arrive at.
 *
 * End is the withheld one (Q17). The canvas draws it beside Enter room as the
 * target, and the pilot keeps it inside the room only: until provider
 * credentials land, a row End disconnects nobody, and a control that claims
 * to end a class without ending it is worse than no control. These pin that
 * NOTHING on any row offers it, whatever the class's state.
 *
 * Node-only: rendered to a string for copy, walked as elements for handlers.
 */

const ROWS: LiveClass[] = [
  {
    course: "CSC 201",
    title: "Data Structures",
    when: "Today · 10:00",
    dur: "60m",
    host: "",
    status: "SCHEDULED",
    att: null,
    present: "",
  },
  {
    course: "CSC 305",
    title: "Operating Systems",
    when: "Today · 12:00",
    dur: "90m",
    host: "",
    status: "LIVE",
    att: null,
    present: "",
  },
  {
    course: "CSC 210",
    title: "Discrete Mathematics",
    when: "Yesterday · 09:00",
    dur: "60m",
    host: "",
    status: "ENDED",
    att: 82,
    present: "41 of 50 present",
  },
]

function table(
  over: {
    classes?: LiveClass[]
    onEnter?: (index: number) => Promise<null>
  } = {}
): ReactElement {
  return LiveClasses({
    classes: over.classes ?? ROWS,
    onSchedule: () => {},
    ...(over.onEnter === undefined ? {} : { onEnter: over.onEnter }),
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

/** Every control with this label, in row order. */
function controls(tree: ReactElement, label: string): ReactElement[] {
  return all(tree).filter((el) => el.type === "button" && text(el) === label)
}

const enter = () => Promise.resolve(null)

describe("Enter room, on the rows a host can arrive at (IP:768-775)", () => {
  it("offers it on the SCHEDULED and LIVE rows, and not the ENDED one", () => {
    expect(controls(table({ onEnter: enter }), "Enter room")).toHaveLength(2)
  })

  it("offers none at all when the surface has no way to enter", () => {
    // An admin reading the same table is not the class's host. Drawing the
    // control and refusing the click would be a door that opens onto a 403.
    expect(controls(table(), "Enter room")).toHaveLength(0)
    expect(renderToStaticMarkup(table())).not.toContain("Enter room")
  })

  it("takes the host to the class on THAT row, by its position", () => {
    const onEnter = vi.fn(enter)
    const tree = table({ onEnter })
    const rows = controls(tree, "Enter room")

    for (const row of rows) (propsOf(row).onClick as () => void)()

    // The rows a host can enter are the first and the second; the third is
    // ENDED and has no control. A row carries no session id, so the index is
    // the whole of the link back to the class — an off-by-one here takes a
    // lecturer into somebody else's room and marks the wrong register.
    expect(onEnter.mock.calls).toEqual([[0], [1]])
  })

  it("keeps the index true when a row before it cannot be entered", () => {
    const onEnter = vi.fn(enter)
    const shuffled = [ROWS[2]!, ROWS[0]!]
    const tree = table({ classes: shuffled, onEnter })

    for (const row of controls(tree, "Enter room")) {
      ;(propsOf(row).onClick as () => void)()
    }

    expect(onEnter.mock.calls).toEqual([[1]])
  })
})

describe("no row ends a class (Q17)", () => {
  it("draws no End control on any row, in any state", () => {
    for (const status of ["SCHEDULED", "LIVE", "ENDED"] as const) {
      const one = [{ ...ROWS[0]!, status }]

      for (const tree of [
        table({ classes: one }),
        table({ classes: one, onEnter: enter }),
      ]) {
        expect(renderToStaticMarkup(tree)).not.toContain("End class")
        expect(controls(tree, "End class")).toHaveLength(0)
      }
    }
  })

  it("names no count on the row either (Q18)", () => {
    // The row cannot know who is in a room it has never been inside. The
    // in-room confirm is the only place a count is named. The table's own
    // "present after 10 minutes in the room" is a rule, not a count, which is
    // why this pins a COUNTED one rather than the phrase.
    const markup = renderToStaticMarkup(table({ onEnter: enter }))

    expect(markup).not.toMatch(/\d+ in the room/)
    expect(markup).not.toContain("people are in the room")
    expect(markup).not.toContain("IN THE ROOM")
  })
})

describe("the table it is drawn into is unchanged", () => {
  it("still draws every row's course, title and status", () => {
    const markup = renderToStaticMarkup(table({ onEnter: enter }))

    for (const row of ROWS) {
      expect(markup).toContain(row.course)
      expect(markup).toContain(row.title)
      expect(markup).toContain(row.status)
    }
  })

  it("still draws the ENDED row's attendance beside its Enter-less cell", () => {
    const markup = renderToStaticMarkup(
      table({ classes: [ROWS[2]!], onEnter: enter })
    )

    expect(markup).toContain("82%")
    expect(markup).toContain("41 of 50 present")
    expect(markup).not.toContain("Enter room")
  })
})

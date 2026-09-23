import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { JoinLiveClass } from "@/modules/learn/components/JoinLiveClass"

/**
 * The join dialog's sub-line, held to the canvas (SA:1221).
 *
 * Bundle 67 ruling 42 (README:1550-1554) strikes the Moodle/Zoom residuals and
 * names the replacement for this one: the matric-number half stays, the clause
 * about the old meeting client goes. The redrawn sentence is what SA:1221
 * draws, and where the ruling's prose gloss orders it differently the canvas
 * line is the copy of record — which is why this pins the canvas line rather
 * than the gloss.
 *
 * Two things are pinned because two things can rot. The sentence is asserted
 * by EQUALITY, not containment, so a re-worded half cannot pass by leaving the
 * other half intact; and the struck word is asserted absent from the SOURCE,
 * not just from the render, because a residual that survives in a comment is a
 * residual the next lift copies back into the copy.
 *
 * Rendered to a string on the server — the suite is node-only and holds no
 * JSX (see vitest.config.ts). The component takes Escape through a hook, so it
 * is rendered rather than called.
 */

const SOURCE = readFileSync(
  path.join(process.cwd(), "src/modules/learn/components/JoinLiveClass.tsx"),
  "utf8"
)

const markup = () =>
  renderToStaticMarkup(
    createElement(JoinLiveClass, {
      title: "Data Structures",
      onContinue: () => {},
      onClose: () => {},
    })
  )

/** The sub-line's own markup: the sentence start to the end of its div. */
function subLine(): string {
  const html = markup()
  const start = html.indexOf("The class runs")

  expect(start).toBeGreaterThan(-1)

  return html.slice(start, html.indexOf("</div>", start))
}

const DRAWN =
  "The class runs right here in Qverse — you join under your matric number, " +
  "no renaming. Attendance counts after <b>10 minutes in the room</b> and is " +
  "recorded automatically."

describe("the join dialog's sub-line (SA:1221)", () => {
  it("is the canvas line, word for word", () => {
    expect(subLine()).toBe(DRAWN)
  })

  it("keeps the ten minutes in bold, exactly as drawn", () => {
    expect(subLine()).toContain("<b>10 minutes in the room</b>")
  })

  it("no longer carries the struck clause", () => {
    expect(subLine()).not.toContain("no Zoom app")
    expect(subLine()).not.toContain("you appear under your matric number")
  })
})

describe("the struck residual (ruling 42)", () => {
  it("names the old meeting client nowhere in this file — copy or comment", () => {
    expect(SOURCE).not.toMatch(/\bZoom\b/)
  })
})

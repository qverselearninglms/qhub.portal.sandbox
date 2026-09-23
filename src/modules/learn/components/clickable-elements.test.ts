import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { TableError } from "@/modules/learn/components/TableStates"

/**
 * Bundle 65 #8, second clause (README:1419) — "buttons are real buttons to a
 * keyboard" — over the learn shell, plus the container guards that sit beside
 * it.
 *
 * ONE site is the ruling's. TableStates' retry was a `<span onClick>` with
 * cursor:pointer and nothing else. It is the only way back from a failed
 * table, and a keyboard could not reach it at all — not in the tab order, no
 * Enter, no Space, nothing announced. It is now a real <button>, which is the
 * whole point of the ruling: the platform gives it the tab stop and both keys,
 * and none of that is re-implemented here to rot.
 *
 * THREE are not, and this suite does not pretend otherwise. The runner's
 * submit confirm, the join dialog and the media viewer are role="dialog"
 * containers with no tabIndex and no action of their own, each carrying an
 * `onClick={(e) => e.stopPropagation()}` so a press inside the panel is not a
 * press on the backdrop. Their keyboard twin changes nothing reachable today:
 * no backdrop here listens for keys, and every control inside these panels is
 * already a real <button>, whose Enter or Space arrives as a bubbling click
 * the onClick already stops. The twin is defence in depth for the day a
 * backdrop does listen — so what is asserted below is the shape of a
 * container guard, not a bug it fixes.
 *
 * Escape is deliberately NOT in the guard. It travels to the document listener
 * useEscape installs, and a panel that swallowed it would quietly undo the
 * close path W5-A11Y-2-ESCAPE-LEARN put there — so "every other key is left
 * alone" is asserted, not assumed.
 *
 * The suite is node-only and holds no JSX (see vitest.config.ts): the retry is
 * rendered to a string on the server, and each panel's handler is read out of
 * its own source and called. Reading it rather than re-typing it is what makes
 * this a test of the shipped text instead of a copy that can drift.
 */

const read = (file: string) =>
  readFileSync(path.join(process.cwd(), file), "utf8")

const TABLE_STATES = read("src/modules/learn/components/TableStates.tsx")
const QUIZ_RUNNER = read("src/modules/learn/components/QuizRunner.tsx")
const JOIN_LIVE_CLASS = read("src/modules/learn/components/JoinLiveClass.tsx")
const MEDIA_VIEWER = read("src/modules/learn/components/MediaViewer.tsx")

/** Everything a key handler on these panels is allowed to touch. */
type Press = {
  key: string
  stopPropagation: () => void
  preventDefault: () => void
}

const press = (key: string): Press => ({
  key,
  stopPropagation: vi.fn(),
  preventDefault: vi.fn(),
})

/**
 * The `onKeyDown={…}` that follows `anchor` in `source`, as a callable.
 *
 * Nothing can be mounted here, so the prop cannot be read off a tree. Slicing
 * the arrow out of the file and evaluating it runs the same characters that
 * ship — a re-typed handler in the test would pass while the file rotted.
 */
function keyHandler(source: string, anchor: string): (e: Press) => void {
  const from = source.indexOf(anchor)

  expect(from).toBeGreaterThan(-1)

  const at = source.indexOf("onKeyDown={", from)

  expect(at).toBeGreaterThan(-1)

  const open = at + "onKeyDown={".length
  let depth = 1
  let i = open

  while (depth > 0 && i < source.length) {
    if (source[i] === "{") depth += 1
    if (source[i] === "}") depth -= 1
    i += 1
  }

  expect(depth).toBe(0)

  return new Function(`return (${source.slice(open, i - 1)})`)() as (
    e: Press
  ) => void
}

const PANELS: Array<[string, () => (e: Press) => void]> = [
  [
    "the runner's submit confirm",
    () => keyHandler(QUIZ_RUNNER, 'aria-label="Submit this attempt?"'),
  ],
  [
    "the join dialog",
    () => keyHandler(JOIN_LIVE_CLASS, 'aria-label="Joining the live class"'),
  ],
  [
    "the media viewer",
    () => keyHandler(MEDIA_VIEWER, "aria-label={item.title}"),
  ],
]

describe("the learn retry is a real button (README:1419)", () => {
  const markup = () =>
    renderToStaticMarkup(createElement(TableError, { onRetry: () => {} }))

  it("is a <button>, not a span, so Enter and Space come from the platform", () => {
    expect(markup()).toContain('<button type="button"')
    expect(markup()).toContain(">try again</button>")
  })

  it("no longer ships the span the keyboard could not reach", () => {
    expect(markup()).not.toContain("<span")
    expect(TABLE_STATES).toContain("onClick={onRetry}")
  })

  it("says exactly what it said before", () => {
    expect(markup().replace(/<[^>]+>/g, "")).toBe(
      "We couldn&#x27;t load this just now — try again"
    )
  })

  it("resets the UA button chrome, so the sentence gains no grey box", () => {
    const style = markup().slice(
      markup().indexOf('<button type="button" style="') +
        '<button type="button" style="'.length
    )

    expect(style.slice(0, style.indexOf('"'))).toBe(
      "background:transparent;border:0;padding:0;font:inherit;color:var(--accent);font-weight:500;cursor:pointer"
    )
  })
})

describe.each(PANELS)("%s keeps its container guard honest", (_, get) => {
  it("stops an Enter keydown at the panel, so it never bubbles further", () => {
    const event = press("Enter")

    get()(event)

    expect(event.stopPropagation).toHaveBeenCalledTimes(1)
  })

  it("stops a Space keydown at the panel, so it never bubbles further", () => {
    const event = press(" ")

    get()(event)

    expect(event.stopPropagation).toHaveBeenCalledTimes(1)
  })

  it("never preventDefaults — it is a container, not a control", () => {
    for (const key of ["Enter", " "]) {
      const event = press(key)

      get()(event)

      expect(event.preventDefault).not.toHaveBeenCalled()
    }
  })

  it("leaves Escape alone, so the overlay still closes on it", () => {
    const event = press("Escape")

    get()(event)

    expect(event.stopPropagation).not.toHaveBeenCalled()
    expect(event.preventDefault).not.toHaveBeenCalled()
  })

  it("leaves every other key alone", () => {
    for (const key of ["Tab", "a", "ArrowDown", "Spacebar"]) {
      const event = press(key)

      get()(event)

      expect(event.stopPropagation).not.toHaveBeenCalled()
    }
  })
})

import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it, vi } from "vitest"

import { panelKeyDown } from "@/modules/portal/components/Modal"

/**
 * README:1419 (bundle 65 #8, second clause) — "buttons are real buttons to a
 * keyboard."
 *
 * The portal's share of the product-wide scan is seven clickables that carry
 * a role but no key handler, and they are two different things. Three are
 * dialog scrims whose whole job is backdrop-dismiss: their keyboard answer is
 * Escape, which W5-A11Y-2-ESCAPE-PORTAL landed, and giving a backdrop an
 * Enter-to-close would be inventing a control nobody drew — so they stay
 * exactly as they are, which the last describe below holds them to.
 *
 * The other four are the panels those scrims wrap, each swallowing the click
 * so a press inside the dialog never dismisses it. Those panels are
 * propagation guards, not controls: Enter or Space on a native <button>
 * inside one already reaches that same onClick as a browser-synthesised
 * click, so no keyboard user was locked out. The handler the four now share
 * is the forward symmetry — Enter and Space stopped where the click is
 * stopped, against an ancestor keydown handler arriving later — and it is
 * what keeps the panels out of the scan's "role but no key handler" tier.
 * This suite drives that handler directly: the file is node-only and holds
 * no JSX, so the wiring itself is read out of each component's source.
 */

function source(file: string): string {
  return readFileSync(
    path.join(process.cwd(), "src/modules/portal/components", file),
    "utf8"
  )
}

const MODAL = source("Modal.tsx")
const RESULTS = source("Results.tsx")
const GRADING = source("Grading.tsx")

/** A keydown, near enough: the handler reads the key and stops the event. */
function keydown(key: string) {
  return {
    key,
    stopPropagation: vi.fn(),
    preventDefault: vi.fn(),
  }
}

describe("a dialog panel swallows Enter and Space the way it swallows a click", () => {
  it.each(["Enter", " "])("stops %j from leaving the panel", (key) => {
    const e = keydown(key)

    panelKeyDown(e)

    expect(e.stopPropagation).toHaveBeenCalledTimes(1)
  })

  it("lets Escape through, because useEscape listens on the document", () => {
    const e = keydown("Escape")

    panelKeyDown(e)

    expect(e.stopPropagation).not.toHaveBeenCalled()
  })

  it.each(["Esc", "Spacebar", "Tab", "a", "ArrowDown"])("ignores %j", (key) => {
    const e = keydown(key)

    panelKeyDown(e)

    expect(e.stopPropagation).not.toHaveBeenCalled()
  })

  it("never calls preventDefault, so the space bar still types", () => {
    for (const key of ["Enter", " ", "Escape", "a"]) {
      const e = keydown(key)

      panelKeyDown(e)

      expect(e.preventDefault).not.toHaveBeenCalled()
    }
  })
})

/**
 * The four panels, by the file they sit in and the number of them there.
 * Every one is `onClick={(e) => e.stopPropagation()}`, so the click is what
 * locates them rather than a line number that the next edit moves.
 */
const PANELS: Array<{
  name: string
  file: string
  src: string
  count: number
}> = [
  {
    name: "the portal's modal shell",
    file: "Modal.tsx",
    src: MODAL,
    count: 1,
  },
  {
    name: "the approval queue's two confirms",
    file: "Results.tsx",
    src: RESULTS,
    count: 2,
  },
  {
    name: "the lecturer roster's submit confirm",
    file: "Grading.tsx",
    src: GRADING,
    count: 1,
  },
]

const SWALLOWS_CLICK = "onClick={(e) => e.stopPropagation()}"

/** Every line after each click-swallow, in source order. */
function linesAfterEachSwallow(src: string): string[] {
  const lines = src.split("\n")

  return lines
    .map((line, i) => (line.includes(SWALLOWS_CLICK) ? lines[i + 1] : null))
    .filter((line): line is string => line !== null)
}

describe.each(PANELS)("$name takes the key handler", (panel) => {
  it("swallows the click on exactly the panels this slice converted", () => {
    expect(linesAfterEachSwallow(panel.src)).toHaveLength(panel.count)
  })

  it("carries the handler on the same element, directly beneath the click", () => {
    for (const line of linesAfterEachSwallow(panel.src)) {
      expect(line.trim()).toBe("onKeyDown={panelKeyDown}")
    }
  })
})

describe("the handler is one keyboard path, not four", () => {
  it("is declared beside the Escape the modal shell already owns", () => {
    expect(MODAL).toContain("export function panelKeyDown(")
    expect(MODAL).toContain("useEscape(onClose)")
  })

  it("adds no second listener to the shell", () => {
    expect(MODAL).not.toContain("addEventListener")
    expect(MODAL).not.toContain("useEffect")
  })

  it.each([
    ["Results.tsx", RESULTS],
    ["Grading.tsx", GRADING],
  ])("is imported by %s rather than copied into it", (_file, src) => {
    expect(src).toContain(
      'import { panelKeyDown } from "@/modules/portal/components/Modal"'
    )
    expect(src).not.toContain("export function panelKeyDown")
  })
})

/**
 * The three backdrops, named by the block that opens each one and the setter
 * its click already calls — the same three W5-A11Y-2-ESCAPE-PORTAL gave the
 * key to. A window of 200 characters covers the scrim's own attributes and
 * stops before the panel nested inside it.
 */
const SCRIMS: Array<{
  name: string
  src: string
  opensWith: string
  close: string
  escape: string
}> = [
  {
    name: "the approval queue's return-this-mark confirm",
    src: RESULTS,
    opensWith: "{returning !== null && (",
    close: "onClick={() => setReturning(null)}",
    escape: "useEscape(() => setReturning(null), returning !== null)",
  },
  {
    name: "the approval queue's release-semester confirm",
    src: RESULTS,
    opensWith: "{confirming && (",
    close: "onClick={() => setConfirming(false)}",
    escape: "useEscape(() => setConfirming(false), confirming)",
  },
  {
    name: "the lecturer roster's submit confirm",
    src: GRADING,
    opensWith: "{confirm !== null && (",
    close: "onClick={() => setConfirm(null)}",
    escape: "useEscape(() => setConfirm(null), confirm !== null)",
  },
]

describe.each(SCRIMS)("$name's backdrop is untouched", (scrim) => {
  const at = () => {
    const i = scrim.src.indexOf(scrim.opensWith)
    expect(i).toBeGreaterThan(-1)

    return scrim.src.slice(i, i + 200)
  }

  it("still dismisses on a backdrop click", () => {
    expect(at()).toContain(scrim.close)
  })

  it("still dismisses on Escape", () => {
    expect(scrim.src).toContain(scrim.escape)
  })

  it("took no Enter or Space of its own", () => {
    expect(at()).not.toContain("onKeyDown")
  })
})

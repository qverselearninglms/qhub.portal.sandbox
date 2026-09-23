import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it, vi } from "vitest"

import {
  litRow,
  litRowHandlers,
} from "@/modules/institutions/components/PlatformShell"

/**
 * The focus ring in the estate console's shell.
 *
 * "Focus: 2px accent outline, 2px offset — the product-wide rule; buttons are
 * real buttons to a keyboard." (bundle 65 ruling #8, handoff README:1418-1419.)
 *
 * Three things have to hold for that ruling to be true of a surface, and they
 * fail independently:
 *
 *   1. the sheet carries the declaration, scoped to the console's root class;
 *   2. nothing inline defeats it — an inline `outline` beats a stylesheet
 *      outright, so a single `outline: "none"` left behind is a control with
 *      no focus state at all, no matter what the sheet says;
 *   3. a row whose look is painted out of React state answers focus as well as
 *      hover, because the sheet paints the ring and never the ground.
 *
 * This suite runs in node with no React plugin behind it (vitest.config.ts
 * says why), so (3) is proved on the pure functions the rows are wired to,
 * plus the wiring read back out of the source — not on a rendered menu.
 */

const TOKENS = "src/modules/institutions/components/platform-tokens.css"
const GLOBALS = "src/app/globals.css"
const SHELL = "src/modules/institutions/components/PlatformShell.tsx"
const CONFIRM = "src/modules/platform-shared/ConfirmProvider.tsx"
const SUPPORT = "src/modules/platform-shared/SupportSessionDialog.tsx"

/** The three files this slice owns that can carry an inline defeat. */
const INLINE_STYLED = [SHELL, CONFIRM, SUPPORT]

function read(relative: string): string {
  return readFileSync(path.resolve(process.cwd(), relative), "utf8")
}

/**
 * The same source with its comments removed.
 *
 * Every deletion below is explained in a comment that quotes the thing it
 * deleted, so prose about a defeat would otherwise read as the defeat.
 */
function code(relative: string): string {
  return read(relative)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

/** The ruled rule, taken apart: its selector list and its declarations. */
function ringRule(sheet: string): { selectors: string[]; body: string } | null {
  const match = sheet.match(
    /\.qhub-console\s+:is\(([\s\S]*?)\):focus-visible\s*\{([\s\S]*?)\}/
  )

  if (!match) return null

  return {
    selectors: match[1]
      .split(",")
      .map((one) => one.trim())
      .filter(Boolean),
    body: match[2],
  }
}

describe("the ruled ring, in the console's own sheet", () => {
  const rule = ringRule(code(TOKENS))

  it("is the declaration the ruling names, at the offset it names", () => {
    expect(rule).not.toBeNull()
    expect(rule?.body).toContain("outline: 2px solid var(--accent);")
    expect(rule?.body).toContain("outline-offset: 2px;")
  })

  it("reaches every focusable the ruling covers", () => {
    expect(rule?.selectors).toEqual([
      "button",
      "a",
      '[role="button"]',
      '[role="switch"]',
      "input",
      "select",
      "textarea",
      "[tabindex]",
    ])
  })

  it("takes its colour from the token, so both themes get a ring", () => {
    // --accent is #1d5fbf in light and #5897f2 in dark. A hex written here
    // would be one of them, and invisible on the other theme's ground.
    expect(rule?.body).not.toMatch(/#[0-9a-f]{3,8}/i)
  })

  it("is scoped, so it cannot repaint the other two shells", () => {
    const sheet = code(TOKENS)

    // Every `:focus-visible` in this sheet sits behind `.qhub-console`.
    for (const index of [...sheet.matchAll(/:focus-visible/g)].map(
      (hit) => hit.index ?? 0
    )) {
      expect(sheet.slice(0, index)).toMatch(/\.qhub-console[^{}]*$/)
    }
  })
})

describe("the marketing sheet is left out of it, on purpose", () => {
  it("has no ring rule of its own", () => {
    // It has no root class to scope to, so a rule here would land on the whole
    // app — including the three shells that carry their own copy.
    expect(code(GLOBALS)).not.toMatch(/outline:\s*2px solid/)
  })

  it("keeps the marketing glow, which is a different effect", () => {
    expect(code(GLOBALS)).toContain(".btn-glow:focus-visible::before")
  })

  it("records why it is untouched, beside the rule that looks like it", () => {
    expect(read(GLOBALS)).toContain(
      "THE FOCUS RING IS DELIBERATELY NOT IN THIS SHEET"
    )
  })
})

describe("nothing inline defeats the ring in the console shell", () => {
  it.each(INLINE_STYLED)("%s sets no inline outline", (file) => {
    expect(code(file)).not.toMatch(/outline:\s*"none"/)
  })

  it("leaves none of them across the three files", () => {
    const total = INLINE_STYLED.reduce(
      (count, file) => count + (code(file).match(/outline:\s*"/g) ?? []).length,
      0
    )

    expect(total).toBe(0)
  })

  it("has the confirm dialog inside the scope the ring is written to", () => {
    // The provider renders as a SIBLING of the console and carries the class
    // itself; without it the rule above never reaches this dialog's controls.
    expect(code(CONFIRM)).toContain('className="qhub-console qhub-zoomed"')
  })
})

/**
 * How far outside a control's border box the ruled ring reaches: its offset
 * plus its own width. Read off the sheet so this cannot drift from the rule.
 */
function ringReach(sheet: string): number {
  const rule = ringRule(sheet)
  const offset = rule?.body.match(/outline-offset:\s*(\d+)px/)
  const width = rule?.body.match(/outline:\s*(\d+)px/)

  return Number(offset?.[1] ?? 0) + Number(width?.[1] ?? 0)
}

/** The style object a JSX tag opens with, comments already gone. */
function styleObject(source: string, pattern: RegExp): string {
  const match = source.match(pattern)

  return match?.[1] ?? ""
}

describe("nothing in the shell clips the ring off", () => {
  const shell = code(SHELL)
  const reach = ringReach(code(TOKENS))

  it("reaches 4px, which is what a clip box has to leave it", () => {
    expect(reach).toBe(4)
  })

  describe("the sidebar nav, which scrolls and therefore clips", () => {
    const nav = styleObject(
      shell,
      /<nav\s+style=\{\{([\s\S]*?)\}\}\s*aria-label="Console sections"/
    )

    it("is still the scroll container it was", () => {
      // `overflow-y: auto` with a visible `overflow-x` computes BOTH axes to
      // `auto`: the box clips at its padding box on every side, not just the
      // one that scrolls.
      expect(nav).toContain('overflowY: "auto"')
    })

    it("leaves the ring room on every side of its links", () => {
      const padding = Number(nav.match(/padding:\s*(\d+),/)?.[1])

      expect(padding).toBeGreaterThanOrEqual(reach)
    })

    it("gives that room back, so nothing drawn moves", () => {
      const padding = Number(nav.match(/padding:\s*(\d+),/)?.[1])
      const margin = Number(nav.match(/margin:\s*-(\d+),/)?.[1])

      // Both have to be read, or this passes on a nav that sets neither:
      // NaN is NaN as far as `toBe` is concerned.
      expect(Number.isFinite(margin)).toBe(true)
      expect(margin).toBe(padding)
    })
  })

  describe("the avatar menu, which used to clip", () => {
    const menu = shell.slice(
      shell.indexOf("function AccountMenu("),
      shell.indexOf("function initialsOf(")
    )

    it("no longer hides what overflows it", () => {
      // The clip that shipped here swallowed the side strokes of both rows'
      // rings; the canvas never drew it (MI:314).
      expect(menu).not.toMatch(/overflow:\s*"hidden"/)
    })

    it("insets its rows the way the drawing does", () => {
      // `padding:6px` on the menu, `border-radius:9px` on each row — canvas
      // MI:314/317/318. Six is more than the ring's reach, so the rings sit
      // inside the menu without a clip having to hold them there.
      expect(menu).toMatch(/padding:\s*6,/)
      expect((menu.match(/borderRadius:\s*9,/g) ?? []).length).toBe(2)
    })
  })
})

describe("which avatar-menu row is lit", () => {
  it("is the one the keyboard is on when the pointer is elsewhere", () => {
    expect(litRow(null, "settings")).toBe("settings")
    expect(litRow(null, "signout")).toBe("signout")
  })

  it("is still the one the pointer is over when both are somewhere", () => {
    // Hovering the second row while the first holds focus washes the second;
    // the first keeps the ring, which is the sheet's job and not this one's.
    expect(litRow("signout", "settings")).toBe("signout")
  })

  it("is the hovered row when nothing is focused, as it always was", () => {
    expect(litRow("settings", null)).toBe("settings")
  })

  it("is nothing when the row is neither hovered nor focused", () => {
    expect(litRow(null, null)).toBeNull()
  })
})

describe("the handlers that keep those two answers apart", () => {
  it("lights on focus and puts out on blur, touching only focus", () => {
    const setHovered = vi.fn()
    const setFocused = vi.fn()
    const handlers = litRowHandlers("signout", setHovered, setFocused)

    handlers.onFocus()
    expect(setFocused).toHaveBeenCalledWith("signout")

    handlers.onBlur()
    expect(setFocused).toHaveBeenLastCalledWith(null)

    expect(setHovered).not.toHaveBeenCalled()
  })

  it("lights on hover and puts out on leave, touching only hover", () => {
    const setHovered = vi.fn()
    const setFocused = vi.fn()
    const handlers = litRowHandlers("settings", setHovered, setFocused)

    handlers.onMouseEnter()
    expect(setHovered).toHaveBeenCalledWith("settings")

    handlers.onMouseLeave()
    expect(setHovered).toHaveBeenLastCalledWith(null)

    expect(setFocused).not.toHaveBeenCalled()
  })

  it("keeps a focused row lit when the pointer leaves it", () => {
    // The bug a single "lit" state would have: moving the mouse off a row the
    // keyboard is still sitting on would put it out.
    let hovered: "settings" | null = "settings"
    let focused: "settings" | null = "settings"

    const handlers = litRowHandlers(
      "settings",
      (next) => (hovered = next),
      (next) => (focused = next)
    )

    handlers.onMouseLeave()

    expect(hovered).toBeNull()
    expect(focused).toBe("settings")
    expect(litRow(hovered, focused)).toBe("settings")
  })
})

describe("the avatar menu is wired to them", () => {
  const shell = code(SHELL)

  it("gives both rows the pointer AND the keyboard", () => {
    expect(shell).toContain(
      '{...litRowHandlers("settings", setHovered, setFocused)}'
    )
    expect(shell).toContain(
      '{...litRowHandlers("signout", setHovered, setFocused)}'
    )
  })

  it("washes each row off the combined answer, not off hover alone", () => {
    expect(shell).toContain(
      'background: lit === "settings" ? "var(--panel)" : "transparent"'
    )
    expect(shell).toContain(
      'background: lit === "signout" ? "var(--neg-bg)" : "transparent"'
    )
    expect(shell).toContain("const lit = litRow(hovered, focused)")
  })

  it("leaves no row on the pointer alone", () => {
    expect(shell).not.toMatch(/onMouseEnter=\{\(\) => setHovered\(/)
    expect(shell).not.toMatch(/hovered === "(settings|signout)"/)
  })
})

describe("the dialog scrims are click-catchers, not tab stops", () => {
  it.each([CONFIRM, SUPPORT])("%s keeps its scrim out of the order", (file) => {
    const source = code(file)

    expect(source).toMatch(
      /<button[^>]*tabIndex=\{-1\}[^>]*aria-label="Cancel"/
    )

    // Only the scrim. A dialog's real buttons stay reachable by Tab — that is
    // the half of the ruling the ring alone does not carry.
    expect((source.match(/tabIndex=\{-1\}/g) ?? []).length).toBe(1)
  })

  it("still gives the confirm dialog a visible way out", () => {
    const source = code(CONFIRM)

    expect(source).toContain('if (e.key === "Escape") settle(false)')
    expect(source).toMatch(/onClick=\{\(\) => settle\(false\)\}[\s\S]*?Cancel/)
  })
})

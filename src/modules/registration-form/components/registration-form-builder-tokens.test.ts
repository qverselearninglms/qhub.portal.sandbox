import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * EVERY TOKEN THE BUILDER REFERENCES IS DEFINED — S9A.
 *
 * The screen shipped before it had a route, so nothing ever made these
 * resolve. An undefined custom property is an error nowhere: it falls back to
 * the initial value, so a missing `--surface-solid` paints a transparent panel
 * and a missing `--shadow-pop` draws no shadow. The build stays green and the
 * console is quietly wrong.
 */

const HERE = path.join(
  process.cwd(),
  "src/modules/registration-form/components"
)

const STYLESHEET = "registration-form-builder-tokens.css"

/** Comments stripped: this file's own prose names tokens and selectors. */
const css = readFileSync(path.join(HERE, STYLESHEET), "utf8").replace(
  /\/\*[\s\S]*?\*\//g,
  ""
)

const defined = new Set(
  [...css.matchAll(/^\s*(--[a-z0-9-]+)\s*:/gm)].map((m) => m[1])
)

function referencesIn(source: string): string[] {
  return [...source.matchAll(/var\(\s*(--[a-z0-9-]+)/g)].map((m) => m[1])
}

const sources = readdirSync(HERE).filter(
  (file) =>
    (file.endsWith(".ts") || file.endsWith(".tsx")) &&
    !file.endsWith(".test.ts") &&
    !file.endsWith(".test.tsx")
)

describe("the builder's ported tokens", () => {
  it("defines something, so an empty read cannot pass this file", () => {
    expect(defined.size).toBeGreaterThan(15)
  })

  it("defines every token the builder reads", () => {
    const missing: string[] = []

    for (const file of sources) {
      for (const token of referencesIn(
        readFileSync(path.join(HERE, file), "utf8")
      )) {
        if (!defined.has(token)) {
          missing.push(`${file} reads ${token}`)
        }
      }
    }

    expect(missing).toEqual([])
  })

  /** And the check above is not vacuous: the builder does read tokens. */
  it("is reading components that genuinely reference tokens", () => {
    const read = sources.flatMap((file) =>
      referencesIn(readFileSync(path.join(HERE, file), "utf8"))
    )

    expect(read).toContain("--surface-solid")
    expect(read).toContain("--line-strong")
    expect(read.length).toBeGreaterThan(50)
  })

  /**
   * THE SCREEN CARRIES THE SCOPE, or none of the above matters — the tokens
   * are defined under a class, and a root without it resolves none of them.
   */
  it("is scoped, and the screen wears the scope", () => {
    expect(css).toContain(".qhub-registry {")
    expect(css).not.toContain(":root")

    const screen = readFileSync(
      path.join(HERE, "RegistrationFormScreen.tsx"),
      "utf8"
    )

    expect(screen).toContain(STYLESHEET)

    /*
     * THE CLASS ATTRIBUTE, NOT THE WORD. A first version asserted that the
     * file merely CONTAINED "qhub-registry" — which it does, in the comment
     * explaining the class, so deleting the class from the element left the
     * test green. A mutation found it.
     */
    expect(screen).toMatch(/className="[^"]*\bqhub-registry\b/)
  })

  /**
   * THE DARK BLOCK GUARDS AGAINST AN ANCESTOR `.dark`, which
   * `learn-tokens.css` explains: both selectors are ancestor selectors, so
   * without `:not([data-theme="light"])` they reach into a light root and
   * repaint it.
   */
  it("guards its dark block the way the estate's others do", () => {
    expect(css).toContain('.dark .qhub-registry:not([data-theme="light"])')
    expect(css).toContain(
      '[data-theme="dark"] .qhub-registry:not([data-theme="light"])'
    )
  })

  /**
   * AND THE TWO THEMES DEFINE THE SAME NAMES. A token defined in light and
   * missing from dark is a value that silently keeps its light reading on a
   * dark ground — unreadable text, and nothing fails.
   */
  it("answers every token in both themes", () => {
    const [, light = "", dark = ""] = css.split(
      /\.dark \.qhub-registry|\.qhub-registry \{/
    )

    const names = (block: string) =>
      new Set([...block.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]))

    const inLight = names(light)
    const inDark = names(dark)

    expect(inLight.size).toBeGreaterThan(15)
    expect([...inLight].filter((each) => !inDark.has(each))).toEqual([])
  })
})

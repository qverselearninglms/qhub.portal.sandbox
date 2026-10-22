import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * EVERY TOKEN THE STUDENT FORM REFERENCES IS DEFINED — S9B.2.
 *
 * ===================================================================
 * WHY THIS IS A TEST AND NOT A CODE REVIEW
 * ===================================================================
 * A `var(--thing)` with no definition is not an error anywhere: the property
 * resolves to its initial value, so a missing `--card` paints a transparent
 * card, a missing `--shadow-card` draws no shadow, and a missing `--txt2`
 * leaves the body text inheriting whatever is above it. The page renders, the
 * build is green, and the surface is quietly wrong — which is exactly how a
 * design port fails.
 *
 * So this walks the module's own files, collects every token they read, and
 * requires the ported stylesheet to define each one. It fails on a token
 * referenced before it is ported, and on a token deleted from the port while
 * something still reads it.
 */

const HERE = path.join(process.cwd(), "src/modules/registration-form/public")

const STYLESHEET = "registration-form-tokens.css"

/**
 * THE STYLESHEET WITH ITS COMMENTS STRIPPED, which is not fussiness: the
 * comments in this port discuss `:root` and name tokens in prose, and the
 * first version of this file asserted against the raw text and failed on its
 * own documentation. A rule about selectors has to be asserted against
 * selectors.
 */
const css = readFileSync(path.join(HERE, STYLESHEET), "utf8").replace(
  /\/\*[\s\S]*?\*\//g,
  ""
)

/** `--name:` at the start of a declaration — the definitions. */
const defined = new Set(
  [...css.matchAll(/^\s*(--[a-z0-9-]+)\s*:/gm)].map((m) => m[1])
)

/** `var(--name)` anywhere — the references. */
function referencesIn(source: string): string[] {
  return [...source.matchAll(/var\(\s*(--[a-z0-9-]+)/g)].map((m) => m[1])
}

describe("the ported token sheet", () => {
  it("defines something, so an empty read cannot pass this file", () => {
    expect(defined.size).toBeGreaterThan(10)
  })

  it("is read by every surface that needs it, through one import", () => {
    const importers = readdirSync(HERE)
      .filter((f) => f.endsWith(".tsx"))
      .filter((f) =>
        readFileSync(path.join(HERE, f), "utf8").includes(STYLESHEET)
      )

    expect(importers.length).toBeGreaterThan(0)
  })

  /**
   * THE ASSERTION THIS FILE EXISTS FOR. Collected per file so a failure names
   * the file and the token rather than just saying a set did not match.
   */
  it("defines every token the module reads", () => {
    const missing: string[] = []

    for (const file of readdirSync(HERE)) {
      if (!file.endsWith(".tsx") && !file.endsWith(".ts")) {
        continue
      }

      if (file.endsWith(".test.ts") || file.endsWith(".test.tsx")) {
        continue
      }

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

  /**
   * AND THE CHECK ABOVE CAN ACTUALLY FAIL, which a set-difference assertion on
   * two empty sets cannot prove. The surfaces do read tokens; this pins that
   * they do, so "defines every token" is not vacuously true.
   */
  it("is reading surfaces that genuinely reference tokens", () => {
    const read = readdirSync(HERE)
      .filter((f) => f.endsWith(".tsx"))
      .flatMap((f) => referencesIn(readFileSync(path.join(HERE, f), "utf8")))

    expect(read).toContain("--card")
    expect(read).toContain("--shadow-card")
    expect(read).toContain("--txt2")
  })

  /**
   * LIGHT ONLY, AND SCOPED. The canvas carries one `:root` block where the
   * builder's carries two, and the estate's convention is that a surface's
   * tokens are scoped to a class so "tokens on the document would repaint
   * whichever app you were not looking at".
   */
  it("scopes its tokens rather than putting them on the document", () => {
    expect(css).toContain(".qhub-register {")
    expect(css).not.toContain(":root")
    expect(css).not.toContain("prefers-color-scheme")
  })

  /** And the stripping above did not strip the stylesheet away with them. */
  it("still holds its rules once the comments are gone", () => {
    expect(css).toContain("--shadow-card:")
    expect(css.trim().length).toBeGreaterThan(400)
  })
})

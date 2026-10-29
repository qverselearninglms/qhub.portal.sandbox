import { readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { REFUSAL_FALLBACK } from "@/modules/registration-form/components/refusal-copy"

/**
 * THE BUILDER'S WRITE-FAILURE VOICE — B144 §A5.
 *
 *   "(a) The toast is one sentence: a typed 422 gets its drawn sentence;
 *    anything else gets 'That change didn't save. Try again.' Remove the six
 *    composed second lines.
 *    (b) Server `message` never reaches a registrar, including untyped
 *    framework 422s. Those map to the line above."
 *
 * ===================================================================
 * WHAT §A5 REPLACED
 * ===================================================================
 * Eleven engineer-authored failure titles, one per verb, each handed to a
 * `refused(said)` helper that drew it above the server's own words:
 *
 *   That change was not saved.      That step was not saved.
 *   That logo was not saved.        That field was not added.
 *   That setting was not saved.     That step was not removed.
 *   That form was not published.    Those steps were not reordered.
 *   That field was not restored.    Those fields were not reordered.
 *   That list was not imported.
 *
 * …and B110's own catch-all, "That change did not save.", which §B7 withdrew
 * by name ("the estate uses contractions"). All twelve are now one constant.
 *
 * ===================================================================
 * THE COUNT: FOUR SECOND LINES, NOT SIX
 * ===================================================================
 * §A5 says "the six composed second lines". The builder ships four —
 * `StepEditor`, `StepStrip`, `AdmissionListTab` and `SubmissionsTab`, each
 * `envelopeMessage(error, …)` under a headline. All four are gone. Two of
 * §A5's six are not in this module, and the discrepancy is raised with Design
 * rather than resolved by finding two more lines to delete.
 *
 * ===================================================================
 * TWO HEADLINES THAT ARE DELIBERATELY NOT §A5's
 * ===================================================================
 * §A5 rules on form-builder WRITE failures. Two of this screen's toasts do
 * not report a failed write:
 *
 *   - "The export did not run." — downloading submissions changes nothing.
 *   - "That file was not read." — the admission list's dry-run check reads a
 *     chosen CSV and reports what it would do.
 *
 * Telling a registrar "That change didn't save" there would name something
 * the action never attempted. Both lose their second line under §A5(b), which
 * is a flat rule about registrar-facing toasts, and both keep headlines no
 * bundle has worded. They are escalated, not improvised over.
 *
 * ===================================================================
 * WHY A SOURCE SCAN AND NOT ONLY A RENDER
 * ===================================================================
 * `RegistrationFormScreen.test.tsx` proves the composition at the paths it
 * drives — a settings 422 carrying "The given data was invalid.", two
 * reorders carrying "Server error", publish, restore and the file check. It
 * cannot prove the absence of a second line on a path it does not drive, and
 * §A5(b) is an absence. The scan reads the whole builder, including the pane
 * anybody adds next.
 */

const MODULE = path.join(
  process.cwd(),
  "src/modules/registration-form/components"
)

/** Every shipped .tsx under the builder. Suites are not rendered surfaces. */
function panes(dir: string): string[] {
  const found: string[] = []

  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry)

    if (statSync(full).isDirectory()) found.push(...panes(full))
    else if (full.endsWith(".tsx") && !full.endsWith(".test.tsx")) {
      found.push(full)
    }
  }

  return found
}

/**
 * A file's source with its comments removed.
 *
 * THE DOCBLOCK ABOVE QUOTES ALL ELEVEN WITHDRAWN TITLES, and so do the
 * comments in `refusal-copy.ts`, `StepEditor.tsx` and `SubmissionsTab.tsx`
 * that record what was collapsed. A scan that read prose would match its own
 * explanation and the guard would never be able to fail.
 */
function code(full: string): string {
  return readFileSync(full, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
}

/**
 * The top-level arguments of every `toast.error(…)` / `toast.success(…)` call
 * in one file.
 *
 * Walked rather than matched: an argument list holds objects, nested calls and
 * strings with commas in them, so depth and quoting both have to be tracked
 * to find the commas that separate arguments from the ones that don't.
 */
function toastArity(source: string): number[] {
  const arities: number[] = []
  const call = /toast\.(?:error|success)\(/g
  let found: RegExpExecArray | null

  while ((found = call.exec(source)) !== null) {
    let i = found.index + found[0].length
    let depth = 1
    let commas = 0
    let quote: string | null = null
    let body = ""

    while (i < source.length && depth > 0) {
      const ch = source[i]
      const prev = source[i - 1]

      if (quote !== null) {
        if (ch === quote && prev !== "\\") quote = null
      } else if (ch === '"' || ch === "'" || ch === "`") {
        quote = ch
      } else if (ch === "(" || ch === "[" || ch === "{") {
        depth += 1
      } else if (ch === ")" || ch === "]" || ch === "}") {
        depth -= 1
      } else if (ch === "," && depth === 1) {
        commas += 1
      }

      if (depth > 0) body += ch
      i += 1
    }

    /* An empty call is `toast.error()`, which takes no argument at all. */
    arities.push(body.trim() === "" ? 0 : commas + 1)
  }

  return arities
}

/** The eleven titles §A5 withdrew, plus B110's catch-all that §B7 withdrew. */
const WITHDRAWN = [
  "That change was not saved.",
  "That logo was not saved.",
  "That setting was not saved.",
  "That form was not published.",
  "That field was not restored.",
  "That list was not imported.",
  "That step was not saved.",
  "That field was not added.",
  "That step was not removed.",
  "Those steps were not reordered.",
  "Those fields were not reordered.",
  "That change did not save.",
]

describe("B144 §A5 — the builder's write-failure voice", () => {
  it("words the catch-all as §A5 does, with the contraction §B7 ruled", () => {
    expect(REFUSAL_FALLBACK).toBe("That change didn't save. Try again.")
  })

  it("ships none of the twelve withdrawn sentences", () => {
    const left: string[] = []

    for (const full of panes(MODULE)) {
      const source = code(full)

      for (const said of WITHDRAWN) {
        if (source.includes(said)) {
          left.push(`${path.basename(full)}: ${said}`)
        }
      }
    }

    expect(left).toEqual([])
  })

  it("gives every toast in the builder exactly one argument", () => {
    const wrong: string[] = []

    for (const full of panes(MODULE)) {
      for (const arity of toastArity(code(full))) {
        if (arity !== 1) wrong.push(`${path.basename(full)}: ${arity} args`)
      }
    }

    /*
     * THE SECOND ARGUMENT IS THE SECOND LINE. sonner's shape is
     * `toast.error(headline, { description })`, so an arity of one IS §A5's
     * "the toast is one sentence" — there is nowhere else for a second line
     * to go.
     */
    expect(wrong).toEqual([])
  })

  it("reads a real arity, so the guard above can fail", () => {
    /*
     * THE SCANNER IS THE WHOLE GUARD, so it is exercised against the shape it
     * is looking for. Without this, a scanner that silently matched nothing
     * would report an empty list and read as a pass.
     */
    expect(toastArity('toast.error(SAID, { description: "a, b" })')).toEqual([
      2,
    ])
    expect(toastArity("toast.error(SAID)")).toEqual([1])
    expect(toastArity("toast.success(saidFor(a, b))")).toEqual([1])
    expect(toastArity('toast.error("a, b")')).toEqual([1])
    expect(toastArity("const x = 1")).toEqual([])
  })

  it("imports no server words into the builder", () => {
    /*
     * `envelopeMessage` lifts the server's own sentence out of the envelope,
     * and it was the only way one ever reached a registrar here. §A5(b) is an
     * absence, so the mechanism is what gets asserted — an import that came
     * back would redden this before any second line was wired to it.
     */
    const leaking = panes(MODULE)
      .filter((full) => code(full).includes("envelopeMessage"))
      .map((full) => path.basename(full))

    expect(leaking).toEqual([])
  })
})

import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { answersMarkedInRed, FormStep, STEP_FIELDS } from "./types/form-types"

/**
 * B219 §25 ask 5 — the three controls the ruling draws.
 *
 * ASK 5's PROSE IS THE SPEC. §25 says "the undrawn controls are drawn in that
 * canvas" and then lists each one, so these assertions are against its
 * sentences.
 */

const fields = readFileSync(
  join(__dirname, "components", "FormFields.tsx"),
  "utf8"
)

const navigation = readFileSync(
  join(__dirname, "components", "FormNavigation.tsx"),
  "utf8"
)

/**
 * Source with its comments removed.
 *
 * EVERY DOCBLOCK HERE QUOTES THE RULING, so an assertion that a dropped string
 * is gone would pass on the quotation and fail on the code — or worse, pass on
 * code that still draws it because the comment explaining its removal is what
 * matched.
 */
const drawn = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "")

describe("§25 ask 5a — yes/no is two chips, not a switch", () => {
  it("draws two chips", () => {
    const code = drawn(fields)

    expect(code).toContain('role="radiogroup"')
    expect(code).toContain(">\n            {chip}\n          </button>")
  })

  /*
   * THE CONTROL IS GONE, IMPORT AND ALL — not merely unrendered: an import
   * left behind is how it comes back in the next edit that reaches for it.
   *
   * The COMPONENT keeps its name. §25 drops the switch, not the question, and
   * renaming the export would touch four steps to say the same thing; the name
   * describes what is being asked rather than what draws it.
   */
  it("no longer imports or renders shadcn's Switch", () => {
    const code = drawn(fields)

    expect(code).not.toContain("components/ui/switch")
    expect(code).not.toContain("<Switch")
    expect(code).not.toContain("onCheckedChange")
  })

  /*
   * UNANSWERED IS NOT "NO". The switch read `checked={value ?? false}`, which
   * drew an unanswered question as answered no — the reason §25 replaces it.
   */
  it("does not fall back to false for an unanswered question", () => {
    const code = drawn(fields)

    expect(code).toContain("value === true")
    expect(code).toContain("value === false")
    expect(code).not.toContain("checked={value ?? false}")
  })
})

describe("§25 ask 5b — the file upload", () => {
  it("draws §25's empty state, not the old gesture line", () => {
    const code = drawn(fields)

    expect(code).toContain("Upload this file")
    expect(code).not.toContain("Click to upload or drag & drop")
  })

  /*
   * BOTH CONTROLS, ON BOTH ROWS. The single and multiple rows are separate
   * JSX, so a fix applied to one leaves the other drawing a bare X — which is
   * exactly the state §25 is correcting.
   */
  it("gives every uploaded row a Replace and a Remove", () => {
    const code = drawn(fields)

    expect(code.match(/>\s*Replace/g) ?? []).toHaveLength(2)
    expect(code.match(/>\s*Remove\s*</g) ?? []).toHaveLength(2)
  })

  /*
   * REPLACE OWNS A REAL FILE INPUT. A button that re-triggers another input
   * from script silently opens nothing in some browsers, and the failure looks
   * like a dead control rather than an error.
   */
  it("opens Replace from its own file input", () => {
    const replaceBlocks = drawn(fields).split("Replace").slice(1)

    expect(replaceBlocks).toHaveLength(2)

    for (const block of replaceBlocks) {
      expect(block.slice(0, 400)).toContain('type="file"')
    }
  })
})

describe("§25 ask 5c — the invalid state", () => {
  /*
   * THE BORDER IS THE NEW HALF. The message under the field was already drawn
   * in --neg; the border was not, and on a twelve-field step the sentence
   * alone is easy to scroll past.
   */
  it("turns the control's border --neg when it is invalid", () => {
    const code = drawn(fields)

    expect(code).toContain('border: "1px solid var(--neg)"')
    expect(code).toContain("control(!!error)")
    expect(code).not.toContain("style={CONTROL}")
  })

  it("writes §25's foot sentence", () => {
    expect(
      answersMarkedInRed(
        FormStep.PERSONAL_INFO,
        new Set(["nationality", "lga"])
      )
    ).toBe("Check the 2 answers marked in red.")
  })

  it("says answer, not answers, for one", () => {
    expect(answersMarkedInRed(FormStep.PERSONAL_INFO, new Set(["lga"]))).toBe(
      "Check the 1 answer marked in red."
    )
  })

  /*
   * NO ZERO SENTENCE. "Check the 0 answers marked in red" is the empty-count
   * bug, and the line exists to point at marks.
   */
  it("draws nothing when there is nothing marked", () => {
    expect(answersMarkedInRed(FormStep.PERSONAL_INFO, new Set())).toBeNull()
  })

  /*
   * THE STEP'S OWN ERRORS ONLY. "Marked in red" is a claim about what the
   * applicant can see, and a form-wide count would send them hunting a border
   * on a step that is not on screen.
   */
  it("ignores failures that belong to another step", () => {
    const elsewhere = STEP_FIELDS[FormStep.SPONSOR_INFO]!.filter(
      (field) => !STEP_FIELDS[FormStep.PERSONAL_INFO]!.includes(field)
    )

    expect(elsewhere.length).toBeGreaterThan(0)
    expect(
      answersMarkedInRed(FormStep.PERSONAL_INFO, new Set(elsewhere))
    ).toBeNull()
  })

  it("draws the sentence at the step's foot", () => {
    expect(drawn(navigation)).toContain("answersMarkedInRed")
    expect(drawn(navigation)).toContain('role="alert"')
  })
})

import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

/**
 * THE ADMISSION FIELDS STILL CARRY THE TREATMENT THEY WERE LIFTED FROM.
 *
 * B203 ruled the admission form onto the public registration form's field
 * treatments. Those live in `registration-form/components/FieldRender.tsx` as
 * a frozen `CONTROL` object, and pass 1 copied its values into FormFields.
 *
 * A copy drifts. These cases compare the two directly rather than asserting
 * literals twice, so a change to the drawn source fails here instead of
 * silently leaving the two surfaces apart again — which is the defect ask 3
 * was opened about in the first place.
 */

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8")

const SOURCE = "src/modules/registration-form/components/FieldRender.tsx"
const LIFTED =
  "src/app/(admission)/(routes)/admission-application-form/components/FormFields.tsx"
const TOKENS =
  "src/app/(admission)/(routes)/admission-application-form/components/admission-field-tokens.css"

/** The body of the first `const CONTROL = {...}` in a file, normalised. */
function controlOf(source: string): Record<string, string> {
  const start = source.indexOf("const CONTROL = {")
  expect(start).toBeGreaterThan(-1)
  const body = source.slice(start, source.indexOf("}", start))
  const out: Record<string, string> = {}
  for (const line of body.split("\n").slice(1)) {
    const m = line.match(/^\s*([A-Za-z]+):\s*(.+?),?\s*$/)
    if (m) out[m[1]] = m[2].replace(/['"]/g, "").replace(/,$/, "")
  }
  return out
}

describe("the drawn control treatment", () => {
  it("is the registration form's, value for value", () => {
    const drawn = controlOf(read(SOURCE))
    const lifted = controlOf(read(LIFTED))

    // Guard the guard: if the parse returned nothing, two empty objects would
    // compare equal and this would pass for any drift at all.
    expect(Object.keys(drawn).length).toBeGreaterThan(5)
    expect(lifted).toEqual(drawn)
  })

  it("keeps the geometry a grid row depends on", () => {
    const lifted = controlOf(read(LIFTED))

    // ExamSittingStep puts two selects and an input in one row, and
    // PersonalInfoStep two textareas. They line up because all three spread
    // the same object — so these two values are what make the rows even.
    expect(lifted.padding).toBe("11px 13px")
    expect(lifted.fontSize).toBe("13.5")
    expect(lifted.width).toBe("100%")
  })
})

describe("the token scope the fields carry", () => {
  const css = read(TOKENS)

  it("defines every token the treatment reads", () => {
    // `--panel` joined for pass 3's radio pair; it collides with no shadcn token.
    for (const token of [
      "--txt",
      "--txt2",
      "--txt3",
      "--txt4",
      "--line-strong",
      "--neg",
      "--panel",
    ]) {
      expect(css).toContain(`${token}:`)
    }
  })

  it("defines neither of the two names that collide with shadcn's", () => {
    /*
     * `--card` and `--accent` are declared per theme in globals.css and
     * compiled into `bg-card` / `bg-accent` by Tailwind v4. Declaring either
     * here would shadow it for everything nested inside the scope: `bg-card`
     * would desynchronise from `--card-foreground`, and `bg-accent` would
     * paint near-black text on saturated blue. learn-tokens.css documents the
     * same collision from the other side.
     *
     * Asserted on declarations only, so the docblock explaining the hazard
     * does not trip it.
     */
    const declarations = css.replace(/\/\*[\s\S]*?\*\//g, "")

    expect(declarations).not.toMatch(/--card\s*:/)
    expect(declarations).not.toMatch(/--accent\s*:/)
  })

  it("is scoped per field, so it cannot reach the page's card or the success modal", () => {
    const declarations = css.replace(/\/\*[\s\S]*?\*\//g, "")

    expect(declarations).toContain(".qhub-admission-field")
    // Nothing unscoped: no :root, no html, no bare element selector.
    expect(declarations).not.toMatch(/:root|^html|^body/m)
  })
})

describe("the controls are the drawn native elements", () => {
  const lifted = read(LIFTED)

  it("no longer wraps shadcn's Input, Textarea or Select", () => {
    // The drawn select is a bare native one whose menu is the user agent's.
    // shadcn's SelectItem carries focus:bg-accent and mounts in a portal at
    // document.body, so its menu could never inherit the scope above.
    expect(lifted).not.toMatch(
      /from ['"]@\/components\/ui\/(input|textarea|select)['"]/
    )
  })

  it("still marks a bad answer to a screen reader", () => {
    // There is no drawn invalid treatment, so the red border went. aria-invalid
    // is not a colour and stays — three controls, three attributes.
    expect(lifted.match(/aria-invalid=\{!!error\}/g)?.length).toBe(3)
  })
})

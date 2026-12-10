import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { acceptLine } from "./FormFields"

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8")

/**
 * The file with its comments taken out.
 *
 * NEEDED BECAUSE THE COMMENTS QUOTE THE COPY THEY REMOVED. A docblock that
 * records "this said X and X was wrong" puts X back into the source, so
 * `expect(source).not.toContain(X)` fails on the explanation rather than on
 * the defect — and the same assertion written before the docblock existed
 * would have passed for the wrong reason. Three assertions in this change hit
 * that, so the rule is: assert on what the component RENDERS.
 */
const rendered = (p: string) =>
  read(p)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
const A = "src/app/(admission)/(routes)/admission-application-form"

const fields = read(`${A}/components/FormFields.tsx`)

/**
 * B204's upload, on the admission form.
 *
 * The ruling calls this a LIFT from the canvas, so the test is mostly about
 * there being one upload in the product rather than two that drift.
 */

describe("the admission upload draws the lifted tile", () => {
  it("imports it instead of keeping a second copy", () => {
    // Pass 1 copied the CONTROL object because it is a style object in another
    // token scope, and a test compares the two. A whole component with a
    // thumbnail, a drop target and four states is not worth two of.
    expect(fields).toContain(
      'from "@/modules/registration-form/components/FileTile"'
    )
    expect(fields).toContain("<FileTile")
  })

  it("dropped the improvised drop zone and its copy", () => {
    // "Click to upload or drag & drop" is in no design draft.
    expect(fields).not.toContain("Click to upload or drag & drop")
    expect(fields).not.toMatch(/border-2 border-dashed/)
    // The icons that only that zone used.
    expect(fields).not.toMatch(/from "lucide-react"/)
  })

  it("composes the multiple case the way B204 draws it", () => {
    // "One chosen tile per file, each with its own Remove. Below them, the
    // empty tile, with the button reading Add another file."
    expect(fields).toContain('"Add another file"')
    expect(fields).toContain("showReplace={!multiple}")
  })

  it("still builds the accept line from the field", () => {
    // The hint bug "goes away by construction" — never typed by hand.
    expect(acceptLine("image/jpeg,image/png,image/webp", 5)).toBe(
      "JPG, PNG, WEBP · up to 5 MB"
    )
    // NOT asserted by searching the source for the old string: the docblock
    // that records the replacement quotes it, so the search finds a comment
    // and proves nothing. The behaviour above is the check.
  })
})

describe("no hand-typed format claim is left", () => {
  const step = rendered(`${A}/components/steps/DocumentsStep.tsx`)

  it("does not promise formats the fields refuse", () => {
    // The step blurb said "Images, PDF, DOC/DOCX" for every field on it,
    // while the passport accepts only JPG, PNG and WEBP. Each field draws its
    // own line from its own accept, so a list here can only disagree.
    expect(step).not.toMatch(/Accepted formats:/)
    expect(step).not.toMatch(/DOC\/DOCX/)
  })

  it("keeps the instruction", () => {
    expect(step).toContain(
      "Upload the required documents for your application."
    )
  })
})

describe("one upload, two forms", () => {
  const tile = read("src/modules/registration-form/components/FileTile.tsx")

  it("keeps the drawn geometry in the shared tile only", () => {
    // The 38×44 badge and the dashed tile exist once.
    expect(tile).toContain("width: 38")
    expect(tile).toContain("height: 44")
    expect(fields).not.toContain("width: 38")
  })

  it("lets a chosen single file replace itself", () => {
    // A single-file field keeps Replace; one of several does not.
    expect(tile).toContain("showReplace")
    expect(tile).toContain("REPLACE_FILE")
  })
})

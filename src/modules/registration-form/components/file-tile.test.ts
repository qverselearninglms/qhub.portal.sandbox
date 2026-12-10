import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  acceptAttribute,
  acceptLine,
  type RenderableField,
} from "@/modules/registration-form/components/field-renderer"
import {
  extensionOf,
  sizeSaid,
} from "@/modules/registration-form/components/FileTile"
import {
  type CheckContext,
  checkAnswer,
} from "@/modules/registration-form/public/answer-check"
import {
  CHECKING_FILE,
  registryOnlyLine,
} from "@/modules/registration-form/components/preview-tab"

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8")

const field = (over: Partial<RenderableField> = {}): RenderableField =>
  ({
    id: 12,
    type: "file",
    label: "Passport photograph",
    required: true,
    options: null,
    help: null,
    locked: null,
    placeholder: null,
    min: null,
    max: null,
    accept: ["JPG", "PNG"],
    maxMB: 5,
    condition: null,
    ...over,
  }) as RenderableField

const CTX: CheckContext = {
  matricPattern: null,
  matricExample: null,
  short: "KASU",
}

const file = (name: string, bytes: number, type = "image/jpeg") =>
  new File([new Uint8Array(bytes)], name, { type })

describe("a chosen file is an answer", () => {
  it("is not read as empty, so a required field stops refusing", () => {
    // This is the defect: the control could only ever hold a NAME, and the
    // server reads a name as nothing given. Four required file fields are
    // seeded on every form, so every public form was unsubmittable.
    expect(checkAnswer(field(), file("passport.jpg", 10), CTX)).toBeNull()
  })

  it("still refuses an empty one", () => {
    // Control: the required arm is still reachable.
    expect(checkAnswer(field(), null, CTX)).toEqual({ code: "REQUIRED" })
  })
})

describe("the file checks that had no caller", () => {
  it("refuses a type the field does not accept", () => {
    // `checkUpload` has been written and tested since the upload slice, with
    // the drawn sentence for this case, and NOTHING CALLED IT — so the
    // sentence was unreachable and the server refused the file after Submit.
    expect(
      checkAnswer(field(), file("results.pdf", 10, "application/pdf"), CTX)
    ).toEqual({ code: "FILE_TYPE_NOT_ACCEPTED" })
  })

  it("refuses a file over the field's own limit", () => {
    const over = checkAnswer(field(), file("passport.jpg", 6 * 1048576), CTX)

    expect(over).toEqual({
      code: "FILE_TOO_LARGE",
      sizeBytes: 6 * 1048576,
    })
  })

  it("checks the type before the size, which is the drawn order", () => {
    // A 12 MB PDF on a JPG-only field is told the type is wrong.
    expect(
      checkAnswer(
        field(),
        file("huge.pdf", 12 * 1048576, "application/pdf"),
        CTX
      )
    ).toEqual({ code: "FILE_TYPE_NOT_ACCEPTED" })
  })
})

describe("the picker offers what the check allows", () => {
  it("builds the accept attribute from the same list", () => {
    expect(acceptAttribute(field())).toBe(".jpg,.png")
  })

  it("offers everything when the field names no types", () => {
    // Undefined and not "": an empty attribute offers nothing at all.
    expect(acceptAttribute(field({ accept: [] }))).toBeUndefined()
  })

  it("draws the accept line from the field too", () => {
    expect(acceptLine(field())).toBe("JPG, PNG · up to 5 MB")
  })
})

describe("the badge and the size", () => {
  it("shows the extension, upper-cased", () => {
    expect(extensionOf("passport.jpg")).toBe("JPG")
    expect(extensionOf("scan.PDF")).toBe("PDF")
  })

  it("shows nothing for a name with no extension", () => {
    expect(extensionOf("passport")).toBe("")
  })

  it("counts a megabyte the way the refusal counts it", () => {
    // 1048576, which is the canvas's divisor. If these disagreed, a file the
    // tile calls 4.9 MB could be refused for being over 5.
    expect(sizeSaid(1048576)).toBe("1.0 MB")
    expect(sizeSaid(5 * 1048576)).toBe("5.0 MB")
    expect(sizeSaid(2048)).toBe("2 KB")
    expect(sizeSaid(900)).toBe("900 B")
  })
})

describe("the drawn tile replaced the picture of one", () => {
  const tile = read("src/modules/registration-form/components/FileTile.tsx")
  const render = read(
    "src/modules/registration-form/components/FieldRender.tsx"
  )

  it("has a real file input behind the button", () => {
    expect(tile).toContain('type="file"')
    expect(tile).toContain("FileTile")
  })

  it("no longer draws the dead span", () => {
    // What stood here was `<span>{CHOOSE_FILE}</span>` with no input at all.
    expect(render).not.toContain("{CHOOSE_FILE}")
    expect(render).toContain("<FileTile")
  })

  it("takes the brand colour while a file is dragged over it", () => {
    expect(tile).toContain("onDrop")
    expect(tile).toContain("draggingOver")
    // preventDefault on dragover, or the browser opens the file instead.
    expect(tile).toContain("onDragOver")
  })

  it("names the school in the privacy line, or leaves it out", () => {
    expect(registryOnlyLine("KASU")).toBe("Only KASU's registry can open it.")
    expect(tile).toContain("registryShort === null ? null")
  })

  it("does not draw a state this form cannot reach", () => {
    /*
     * "Checking your file…" and "Uploading… n%" both describe a file in
     * flight. This form holds its files until the submission carries them all
     * in one request, so neither has a predicate that can flip here. The
     * words are kept as a constant because B204 ruled them; drawing them
     * would have been a spinner that never stops.
     */
    expect(CHECKING_FILE).toBe("Checking your file…")
    // ASSERTED ON THE IMPORT, not on the source text: this component's own
    // docblock quotes the words to explain why they are absent, so a
    // substring search finds them and proves nothing. It cannot draw a
    // constant it does not import.
    expect(tile).not.toMatch(/^\s*CHECKING_FILE,$/m)
    expect(tile).not.toContain("{CHECKING_FILE}")
  })
})

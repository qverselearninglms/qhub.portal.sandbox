import { describe, expect, it } from "vitest"

import type { RegistrationPaletteRow } from "../types"

import {
  FIELD_TYPE_LABELS,
  NEW_FILE_ACCEPT,
  NEW_FILE_MAX_MB,
  PALETTE_HEADING,
  TEXT_BLOCK_HELP,
  TEXT_BLOCK_LABEL,
  addableChips,
  newFieldLabel,
  newFieldPayload,
} from "./field-palette"

/**
 * S9A.2b — the field palette.
 *
 * THE ROWS ARE WRITTEN AS THE API SERVES THEM, nine flags and all, because
 * every assertion below turns on a flag rather than on a type name.
 */
const row = (
  type: string,
  over: Partial<RegistrationPaletteRow> = {}
): RegistrationPaletteRow => ({
  type,
  addable: true,
  takesOptions: false,
  takesPlaceholder: false,
  takesLengthBounds: false,
  takesNumberBounds: false,
  takesFileRules: false,
  takesRequired: true,
  takesCondition: true,
  canBeConditionSource: false,
  repeats: false,
  holdsSubFields: false,
  takesExams: false,
  ...over,
})

/** The fourteen the API serves today, with the flags that matter here. */
const served = (): RegistrationPaletteRow[] => [
  row("text", { takesPlaceholder: true, takesLengthBounds: true }),
  row("textarea", { takesPlaceholder: true, takesLengthBounds: true }),
  row("email", { takesPlaceholder: true }),
  row("phone", { takesPlaceholder: true }),
  row("number", { takesPlaceholder: true, takesNumberBounds: true }),
  row("date", {}),
  row("select", { takesOptions: true }),
  row("radio", { takesOptions: true }),
  row("checks", { takesOptions: true }),
  row("yesno", {}),
  row("state", {}),
  row("file", { takesFileRules: true }),
  row("note", { takesRequired: false, takesCondition: false }),
  row("consent", { addable: false }),
]

describe("the chips", () => {
  it("draws one per addable type, in the served order", () => {
    expect(addableChips(served()).map((c) => c.type)).toEqual([
      "text",
      "textarea",
      "email",
      "phone",
      "number",
      "date",
      "select",
      "radio",
      "checks",
      "yesno",
      "state",
      "file",
      "note",
    ])
  })

  /**
   * CONSENT IS WITHHELD BY THE SERVER, not filtered by a name here: a form
   * carries exactly one, it is locked, and it is seeded with the form.
   */
  it("draws no consent chip, because the server does not offer it", () => {
    expect(addableChips(served()).map((c) => c.type)).not.toContain("consent")
  })

  it("labels each chip with its drawn name", () => {
    const chips = addableChips(served())

    expect(chips.find((c) => c.type === "text")?.label).toBe("Short answer")
    expect(chips.find((c) => c.type === "checks")?.label).toBe("Checkboxes")
    expect(chips.find((c) => c.type === "yesno")?.label).toBe("Yes / No")
    expect(chips.find((c) => c.type === "note")?.label).toBe("Text block")
  })

  /**
   * THE PROGRAMME PICKER IS LABELLED AND NOT YET SERVED — B109 §2 adds the
   * type to `FieldPalette`, and until the API does, no row carries it. This is
   * the pair that proves the chip row follows the API rather than a list here:
   * the label exists, and the chip does not.
   */
  it("has a label for the programme picker but draws no chip for it", () => {
    expect(FIELD_TYPE_LABELS.programme).toBe("Programme picker")
    expect(addableChips(served()).map((c) => c.type)).not.toContain("programme")
  })

  it("draws the chip the moment the API serves the type", () => {
    const withProgramme = [row("programme", {}), ...served()]

    expect(addableChips(withProgramme)[0]).toEqual({
      type: "programme",
      label: "Programme picker",
    })
  })

  /**
   * A TYPE WITH NO LABEL IS NOT DRAWN. A chip reading a raw enum value would
   * be worse than one chip missing — the gap shows in the served row and
   * nowhere on screen.
   */
  it("draws nothing for a type it has no name for", () => {
    expect(addableChips([row("signature", {})])).toEqual([])
  })

  /**
   * AND NEVER THE RAW ENUM VALUE. A chip reading "signature" would look
   * deliberate; the gap belongs in the served row and nowhere on screen.
   */
  it("never labels a chip with the type's own value", () => {
    const chips = addableChips([row("signature", {}), ...served()])

    expect(chips.map((c) => c.label)).not.toContain("signature")
    expect(chips).toHaveLength(13)
  })

  it("heads the row as the canvas does", () => {
    expect(PALETTE_HEADING).toBe("Add a field to this step")
  })
})

describe("a new field's label", () => {
  it("composes it from the drawn name, lowercased", () => {
    expect(newFieldLabel("text")).toBe("New short answer question")
    expect(newFieldLabel("select")).toBe("New dropdown question")
  })

  it("calls a text block a Heading instead", () => {
    expect(newFieldLabel("note")).toBe(TEXT_BLOCK_LABEL)
    expect(newFieldLabel("note")).toBe("Heading")
  })

  /** Odd-reading, and the canvas's: the name is lowercased whole. */
  it("lowercases a name with punctuation in it", () => {
    expect(newFieldLabel("yesno")).toBe("New yes / no question")
  })

  it("falls back rather than naming a type it does not know", () => {
    expect(newFieldLabel("signature")).toBe("New question")
  })
})

describe("what a palette press posts", () => {
  const find = (type: string) =>
    served().find((r) => r.type === type) as RegistrationPaletteRow

  /**
   * NO `placeholder`, EVER. The canvas defaults it to "" for every type, and
   * `placeholder` is one of the only two attributes the server REFUSES on a
   * type that does not take it — so the canvas's own default object would 422
   * on a date, a dropdown or a text block.
   */
  it("never sends a placeholder, which would refuse the write", () => {
    for (const type of ["text", "date", "select", "note", "file"]) {
      expect(newFieldPayload(find(type))).not.toHaveProperty("placeholder")
    }
  })

  /**
   * AND `options` ONLY WHERE THE FLAG SAYS SO — the other refusing attribute.
   */
  it("sends two starter options only to a type that takes them", () => {
    expect(newFieldPayload(find("select")).options).toEqual([
      "Option 1",
      "Option 2",
    ])
    expect(newFieldPayload(find("radio")).options).toEqual([
      "Option 1",
      "Option 2",
    ])
    expect(newFieldPayload(find("text"))).not.toHaveProperty("options")
    expect(newFieldPayload(find("date"))).not.toHaveProperty("options")
  })

  /**
   * GATED ON THE FLAG, NOT A TYPE LIST. The canvas decides options by
   * `["select","radio","checks"].indexOf(t[0]) >= 0`, which happens to match
   * `takesOptions` today — so this fixture flips the flag on a type the
   * canvas's list does not contain, and the payload follows the flag.
   */
  it("follows the served flag rather than the canvas's type list", () => {
    const oddball = row("date", { takesOptions: true })

    expect(newFieldPayload(oddball).options).toEqual(["Option 1", "Option 2"])
  })

  it("sends required where the type takes it, and not where it does not", () => {
    expect(newFieldPayload(find("text")).required).toBe(true)
    expect(newFieldPayload(find("note"))).not.toHaveProperty("required")
  })

  it("gives a text block its help text and nothing else gets any", () => {
    expect(newFieldPayload(find("note")).help).toBe(TEXT_BLOCK_HELP)
    expect(newFieldPayload(find("text"))).not.toHaveProperty("help")
  })

  it("always sends the type and a label", () => {
    for (const type of ["text", "note", "select", "file"]) {
      const body = newFieldPayload(find(type))

      expect(body.type).toBe(type)
      expect(body.label.length).toBeGreaterThan(0)
    }
  })

  /** The whole body for one type, so the key SET is pinned and not just its parts. */
  it("posts exactly these keys for a dropdown", () => {
    expect(Object.keys(newFieldPayload(find("select"))).sort()).toEqual([
      "label",
      "options",
      "required",
      "type",
    ])
  })

  it("posts exactly these keys for a text block", () => {
    expect(Object.keys(newFieldPayload(find("note"))).sort()).toEqual([
      "help",
      "label",
      "type",
    ])
  })

  /**
   * A FILE FIELD MUST ARRIVE WITH ITS RULES — the opposite of the two
   * refusing attributes, and the defect this whole group exists to catch.
   *
   * WHAT OMITTING THEM COST: nothing server-side defaults `accept` or `maxMB`
   * on the add-field path, so the column stays NULL and the snapshot serves
   * `[]`. An empty accept list ACCEPTS NOTHING — the answer validator refuses
   * every upload with `in_array($extension, [])` — and because a new field is
   * `required`, the student could neither fill it nor skip it. One press of
   * the File upload chip made the published form unsubmittable for every
   * applicant, and no checklist entry blocked publishing it.
   *
   * The values are the SEED's own (`RegistrationFormDefaults` writes
   * `['PDF','JPG','PNG']` and 2), so the two paths that create a file field
   * now agree.
   */
  it("sends a file field's accepted types and size cap", () => {
    const body = newFieldPayload(find("file"))

    expect(body.accept).toEqual(["PDF", "JPG", "PNG"])
    expect(body.maxMB).toBe(2)
    expect(NEW_FILE_ACCEPT).toEqual(["PDF", "JPG", "PNG"])
    expect(NEW_FILE_MAX_MB).toBe(2)
  })

  it("posts exactly these keys for a file upload", () => {
    expect(Object.keys(newFieldPayload(find("file"))).sort()).toEqual([
      "accept",
      "label",
      "maxMB",
      "required",
      "type",
    ])
  })

  /** And no other type carries them. */
  it("sends no file rules to a type that takes none", () => {
    for (const type of ["text", "select", "note", "date"]) {
      const body = newFieldPayload(find(type))

      expect(body).not.toHaveProperty("accept")
      expect(body).not.toHaveProperty("maxMB")
    }
  })

  /**
   * GATED ON THE FLAG, so a type the server later gives file rules to gets
   * them without a change here.
   */
  it("follows takesFileRules rather than the type name", () => {
    const oddball = row("date", { takesFileRules: true })

    expect(newFieldPayload(oddball).accept).toEqual(["PDF", "JPG", "PNG"])
  })

  /**
   * THE DEFAULTS MUST BE ACCEPTABLE TO THE SERVER: `accept.*` is
   * `Rule::in(ACCEPTED_FILE_TYPES)` = PDF/JPG/PNG/DOCX, and `maxMB` is
   * `Rule::in(MAX_MEGABYTES)` = 1/2/5/10. A default outside either set would
   * 422 the whole write.
   */
  it("defaults to values the server's own rules accept", () => {
    for (const type of NEW_FILE_ACCEPT) {
      expect(["PDF", "JPG", "PNG", "DOCX"]).toContain(type)
    }

    expect([1, 2, 5, 10]).toContain(NEW_FILE_MAX_MB)
  })
})

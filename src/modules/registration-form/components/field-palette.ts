import type { RegistrationPaletteRow } from "../types"

/**
 * THE FIELD PALETTE — S9A.2b (canvas markup the "Add a field to this step"
 * chip row, view model `out.palette`).
 *
 * ===================================================================
 * THE CHIPS ARE THE SERVED ROWS, NOT A LIST HELD HERE
 * ===================================================================
 * `GET /draft` carries a `palette` of one row per type with nine capability
 * booleans, and `addable` is one of them. Drawing from that means the chip row
 * follows the API: when B109 §2's `PROGRAMME` type lands server-side the
 * "Programme picker" chip appears with no change here, and until then it
 * cannot be pressed — which is the point, since the API would 422 on a type
 * it does not have.
 *
 * ONLY THE LABELS LIVE HERE, because the API deliberately serves none: "the
 * labels are drawn copy and belong in the builder; what the API owes it is the
 * set of type keys and what each one accepts".
 *
 * ===================================================================
 * THE CANVAS'S DEFAULT FIELD OBJECT WOULD 422
 * ===================================================================
 * `Q.F()` gives every new field `placeholder: ""` and `options: []` whatever
 * its type — and those are exactly the two attributes the server REFUSES on a
 * type that does not take them (`ATTRIBUTE_NOT_ON_THIS_TYPE`, the only two of
 * the seven gated groups that refuse rather than absorb). So the payload is
 * assembled from the served flags instead, and carries no key the chosen type
 * cannot hold.
 */

/**
 * Each type's drawn name, keyed on the value the API uses.
 *
 * THE CANVAS'S KEYS AND THE API'S VALUES ARE THE SAME STRINGS here — `text`,
 * `checks`, `yesno` and the rest — which is worth stating because it is not
 * the rule elsewhere in this estate: the programme CATEGORIES are
 * SCREAMING_SNAKE on the wire and title case in the canvas. These agree, so
 * the canvas's own tuples are the map.
 *
 * `programme` IS HERE AND IS NOT YET SERVED. B109 §2 adds the type; until the
 * API does, no row carries it and no chip is drawn. The label is held so that
 * landing the type is a one-line API change rather than a web change too.
 */
export const FIELD_TYPE_LABELS: Record<string, string> = {
  programme: "Programme picker",
  text: "Short answer",
  textarea: "Long answer",
  email: "Email",
  phone: "Phone",
  number: "Number",
  date: "Date",
  select: "Dropdown",
  radio: "Single choice",
  checks: "Checkboxes",
  yesno: "Yes / No",
  state: "State of origin",
  file: "File upload",
  note: "Text block",
  consent: "Consent tick-box",
}

export const PALETTE_HEADING = "Add a field to this step"

/**
 * What a new file field accepts, and its size cap — the SEED's own defaults.
 *
 * THESE ARE NOT OPTIONAL. Nothing server-side defaults them on the add-field
 * path: `addField()` writes only the ids, the type, the label and `required`,
 * and `applyAttributes()`'s file branch is `array_key_exists`-gated, so an
 * omitted `accept` stays NULL and the snapshot serves it as `[]`.
 *
 * AN EMPTY ACCEPT LIST ACCEPTS NOTHING. `RegistrationFormAnswerValidator`
 * refuses every upload with `in_array($extension, [])`, and because a new
 * field is `required`, a student can neither fill it nor skip it — so one
 * press of the File upload chip made the published form impossible to submit
 * for ANY applicant, and no checklist entry blocked publishing it.
 *
 * The validator's own comment says an empty list "is a form the registrar
 * emptied" — the palette was minting one. `RegistrationFormDefaults` seeds
 * `['PDF','JPG','PNG']` and 2 MB, which is where these come from: the
 * intended shape was already in the repo, on the other path that creates a
 * file field.
 */
export const NEW_FILE_ACCEPT = ["PDF", "JPG", "PNG"]
export const NEW_FILE_MAX_MB = 2

/** The help text a text block arrives with — the canvas's own. */
export const TEXT_BLOCK_HELP = "Text shown to the student — no answer needed."

/** The label a new text block arrives with. */
export const TEXT_BLOCK_LABEL = "Heading"

export type PaletteChip = {
  type: string
  label: string
}

/**
 * The chips, in the order the API serves its rows.
 *
 * `addable` IS THE SERVER'S ANSWER, and consent is the one type it withholds:
 * a form carries exactly one consent box, it is locked, and it is seeded with
 * the form — so adding one would either hit the locked-key unique index or
 * make an unlocked consent box, which is a shape the design does not have.
 *
 * A TYPE WITH NO LABEL IS NOT DRAWN. That can only happen if the API gains a
 * type this map has not been told about, and a chip reading its raw enum value
 * would be worse than one chip missing — the gap is visible in the row and
 * silent on the screen.
 */
export function addableChips(palette: RegistrationPaletteRow[]): PaletteChip[] {
  return palette
    .filter((row) => row.addable)
    .map((row) => ({
      type: row.type,
      label: FIELD_TYPE_LABELS[row.type] ?? "",
    }))
    .filter((chip) => chip.label !== "")
}

/**
 * The label a new field of this type arrives with — the canvas's own
 * `t[0] === "note" ? "Heading" : "New " + t[1].toLowerCase() + " question"`.
 *
 * THE LABEL IS LOWERCASED FROM THE DRAWN NAME, so "Short answer" becomes "New
 * short answer question". That reads oddly for "Yes / No" — "New yes / no
 * question" — but it is what the canvas composes, and inventing a per-type
 * exception would be writing copy.
 */
export function newFieldLabel(type: string): string {
  if (type === "note") {
    return TEXT_BLOCK_LABEL
  }

  const drawn = FIELD_TYPE_LABELS[type]

  return drawn === undefined
    ? "New question"
    : `New ${drawn.toLowerCase()} question`
}

/**
 * The body a palette press posts.
 *
 * EVERY KEY IS GATED ON THE SERVED FLAG, never on a hardcoded type list. The
 * canvas decides options by `["select","radio","checks"].indexOf(t[0]) >= 0`,
 * which is the same three types `takesOptions` answers true for today — but
 * the flag is the server's own and a list here would be a second copy of it.
 *
 * NO `placeholder` EVER. The canvas defaults it to "" for every type, and a
 * type that does not take one refuses the whole write. A new field has nothing
 * to put there anyway.
 *
 * `help` ONLY FOR A TEXT BLOCK, which is the one type the canvas gives help
 * text to. Sending "" elsewhere would store an empty string where the column
 * means "no help".
 */
export function newFieldPayload(row: RegistrationPaletteRow): {
  type: string
  label: string
  required?: boolean
  options?: string[]
  help?: string
  accept?: string[]
  maxMB?: number
} {
  const body: {
    type: string
    label: string
    required?: boolean
    options?: string[]
    help?: string
    accept?: string[]
    maxMB?: number
  } = {
    type: row.type,
    label: newFieldLabel(row.type),
  }

  if (row.takesRequired) {
    /*
     * A NEW FIELD IS REQUIRED EXCEPT A TEXT BLOCK, which is the canvas's
     * `required: t[0] !== "note"`. A text block has no answer to require, and
     * `takesRequired` is false for it — so this is belt and braces that
     * happens to agree.
     */
    body.required = row.type !== "note"
  }

  if (row.takesOptions) {
    body.options = ["Option 1", "Option 2"]
  }

  /*
   * A FILE FIELD MUST ARRIVE WITH ITS RULES, unlike the two refusing
   * attributes which must be left OFF. `accept` and `maxMB` neither refuse nor
   * are defaulted server-side on this path, so omitting them is the one case
   * where saying nothing is worse than saying something: it mints a field that
   * accepts no file and cannot be skipped.
   */
  if (row.takesFileRules) {
    body.accept = [...NEW_FILE_ACCEPT]
    body.maxMB = NEW_FILE_MAX_MB
  }

  if (row.type === "note") {
    body.help = TEXT_BLOCK_HELP
  }

  return body
}

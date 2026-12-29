import type {
  Answer,
  GroupEntry,
  RenderableField,
  ResultsSitting,
} from "@/modules/registration-form/components/field-renderer"

/**
 * HOW A REPEATING GROUP AND A RESULTS GRID BEHAVE — B209 §5, stage 3.
 *
 * ===================================================================
 * THE LOGIC IS HERE AND THE MARKUP IS IN FieldRender
 * ===================================================================
 * Both controls are composite: a grid holds sittings which hold subject rows,
 * and a group holds entries which hold the group's own sub-questions. Nearly
 * all of that is list arithmetic — which row is addable, which subjects are
 * still offered, what the card is titled — and none of it needs a DOM to be
 * checked. The module's own split (`calendar-control.ts` beside its component)
 * is the precedent.
 *
 * Every rule below is `fx()` in `Registration Form.dc.html:271-299`. Where a
 * name differs from the canvas it is the WIRE's name, because the server
 * renamed three keys to avoid collisions (`itemLabel`/`minItems`/`maxItems`
 * against the number bounds' `min`/`max`) exactly as it already renames
 * `maxLen` to `maxLength`.
 */

/**
 * The subject and grade lists a grid is drawn from, as the server sends them.
 *
 * ⚠ SERVED, NOT HELD HERE. `PublicRegistrationForm` puts them on the payload
 * under `examReference` whenever the form has a grid, because the server
 * already holds both — `ResultsTally` ranks a grade against them and the
 * validator measures the required subjects against them. A copy in this repo
 * would be 36 subject strings that drift silently: one added there but not
 * here cannot be chosen, one removed there but not here is chosen and then
 * refused on submit with no sentence that explains why.
 */
export type ExamReference = {
  subjects: string[]
  grades: string[]
}

/**
 * The ranking used when the payload carries no reference.
 *
 * A grid cannot be drawn without a subject list, so an absent reference is a
 * payload fault rather than a state to design for — but the tally still has to
 * rank a grade it is given, and ranking against nothing would count every
 * grade as a credit. This is `ExamResults::GRADES`, best first.
 */
export const GRADES = ["A1", "B2", "B3", "C4", "C5", "C6", "D7", "E8", "F9"]

/** How many years back the year picker offers. */
const YEARS_OFFERED = 25

/** `C6` — the credit a field falls back to. */
const DEFAULT_CREDIT = "C6"

/**
 * A BLANK SITTING CARRIES FIVE BLANK ROWS.
 *
 * `blankSitting()` seeds exactly five, and the number is load-bearing rather
 * than cosmetic: a WAEC candidate sits eight or nine subjects and needs at
 * least five of them to meet a typical credit rule, so the grid opens with
 * enough rows that the common case needs no "add a subject" at all.
 */
export function blankSitting(): ResultsSitting {
  return {
    exam: "",
    year: "",
    no: "",
    rows: [
      { s: "", g: "" },
      { s: "", g: "" },
      { s: "", g: "" },
      { s: "", g: "" },
      { s: "", g: "" },
    ],
  }
}

/**
 * The sittings to draw.
 *
 * ⚠ AN UNANSWERED GRID DRAWS ONE BLANK SITTING, NOT NONE. The canvas writes
 * `Array.isArray(v) && v.length ? v : [blankSitting()]`, and this is why the
 * server's "nothing filled" check cannot simply test for an empty list: an
 * untouched grid arrives as one blank sitting.
 */
export function sittingsOf(answer: Answer): ResultsSitting[] {
  return Array.isArray(answer) && answer.length > 0
    ? (answer as ResultsSitting[])
    : [blankSitting()]
}

/**
 * The entries to draw.
 *
 * ⚠ A GROUP OPENS WITH ITS MINIMUM ALREADY THERE, and never with none: the
 * canvas takes `Math.max(1, +f.min || 0)` blank entries. So a group asking for
 * two next of kin draws two empty cards rather than one card and an add
 * button.
 */
export function entriesOf(
  field: RenderableField,
  answer: Answer
): GroupEntry[] {
  const minimum = Math.max(1, Number(field.minItems ?? 0) || 0)

  if (Array.isArray(answer) && answer.length > 0) {
    return answer as GroupEntry[]
  }

  return Array.from({ length: minimum }, () => ({}))
}

/** The year options, this year first and twenty-five back. */
export function examYears(thisYear: number): string[] {
  const years: string[] = []

  for (let year = thisYear; year >= thisYear - YEARS_OFFERED; year--) {
    years.push(String(year))
  }

  return years
}

/**
 * What a sitting's card is titled.
 *
 * "RESULT" when only one sitting can ever be drawn, "SITTING n" once a second
 * is possible — `sits.length > 1 || (+f.sittings || 1) > 1`. A field that
 * ALLOWS two still reads "SITTING 1" while only one is filled, because the
 * second is one button away.
 */
export function sittingTitle(
  field: RenderableField,
  index: number,
  drawn: number
): string {
  const allowed = Number(field.sittings ?? 0) || 1

  return drawn > 1 || allowed > 1 ? `SITTING ${index + 1}` : "RESULT"
}

/**
 * What an entry's card is titled — the item noun, upper-cased, numbered only
 * when more than one is possible.
 */
export function entryTitle(
  field: RenderableField,
  index: number,
  drawn: number
): string {
  const noun = itemNoun(field)
  const allowed = Number(field.maxItems ?? 0) || 1
  const numbered = drawn > 1 || allowed > 1 ? ` ${index + 1}` : ""

  return `${noun}${numbered}`.toUpperCase()
}

/** `f.item || "Entry"` — note the capital, which the canvas upper-cases anyway. */
export function itemNoun(field: RenderableField): string {
  const given = String(field.itemLabel ?? "").trim()

  return given === "" ? "Entry" : given
}

/** Whether another sitting can be added: `sits.length < (+f.sittings || 1)`. */
export function canAddSitting(field: RenderableField, drawn: number): boolean {
  return drawn < (Number(field.sittings ?? 0) || 1)
}

/** "+ Add a second sitting", then "+ Add a third sitting". */
export function addSittingLabel(drawn: number): string {
  return `+ Add a ${drawn === 1 ? "second" : "third"} sitting`
}

/** Whether another entry can be added: `items.length < (+f.max || 1)`. */
export function canAddEntry(field: RenderableField, drawn: number): boolean {
  return drawn < (Number(field.maxItems ?? 0) || 1)
}

/** "+ Add another next of kin" — the noun lowercased. */
export function addEntryLabel(field: RenderableField): string {
  return `+ Add another ${itemNoun(field).toLowerCase()}`
}

/**
 * Whether an entry can be removed.
 *
 * ⚠ MEASURED AGAINST THE MINIMUM, NOT AGAINST ONE. A group asking for two
 * draws two cards and offers Remove on neither, because removing one would
 * leave an answer the field itself refuses.
 */
export function canRemoveEntry(field: RenderableField, drawn: number): boolean {
  return drawn > Math.max(1, Number(field.minItems ?? 0) || 0)
}

/**
 * The subjects a row may still choose.
 *
 * ⚠ A SUBJECT ALREADY SAT IN **THIS** SITTING IS WITHDRAWN FROM THE OTHER
 * ROWS, which is the control's half of the duplicate rule the server refuses
 * with RESULTS_SUBJECT_LISTED_TWICE. The row's OWN subject stays offered, or
 * selecting it would immediately blank the select.
 *
 * It is per sitting and not per grid: a resit is a second sitting of the same
 * subject, and the better grade counts.
 */
export function subjectsOfferedTo(
  subjects: string[],
  sitting: ResultsSitting,
  rowIndex: number
): string[] {
  const takenElsewhere = sitting.rows
    .filter((_, index) => index !== rowIndex)
    .map((row) => row.s)

  const own = sitting.rows[rowIndex]?.s ?? ""

  return subjects.filter(
    (subject) => !takenElsewhere.includes(subject) || subject === own
  )
}

/**
 * Removing a subject row, which NEVER empties the sitting.
 *
 * `if (!c[i].rows.length) c[i].rows.push({ s: "", g: "" })` — a grid with no
 * rows at all has no way back to having one, since "+ Add a subject" sits
 * below them.
 */
export function rowsAfterRemoving(
  sitting: ResultsSitting,
  rowIndex: number
): { s: string; g: string }[] {
  const left = sitting.rows.filter((_, index) => index !== rowIndex)

  return left.length === 0 ? [{ s: "", g: "" }] : left
}

/** The tally the canvas computes, which is `resultsTally` in `regform.js:225`. */
export type ResultsTally = {
  credits: string[]
  missing: string[]
  need: number
  ok: boolean
}

/** A grade outside the scale, which counts as sat but never as a credit. */
const UNRANKED = 99

/**
 * What a set of sittings adds up to.
 *
 * ⚠ THE BEST GRADE PER SUBJECT COUNTS, ACROSS ALL SITTINGS. `Math.min` over
 * the grade's index, best-first, so a D7 in 2024 and a C5 in 2025 count as a
 * C5 — which is the whole reason a grid holds more than one sitting.
 *
 * ⚠ AN UNKNOWN CREDIT PASSES EVERY SUBJECT. `cut < 0 ? true : …` — if the
 * field names a credit outside the scale there is nothing to rank against, and
 * the canvas counts every sat subject rather than none. That is deliberately
 * unlike `ExamResults::meetsCredit`, which answers false for an unknown grade.
 */
export function resultsTally(
  field: RenderableField,
  sittings: ResultsSitting[]
): ResultsTally {
  const cut = GRADES.indexOf(field.credit ?? DEFAULT_CREDIT)
  const best: Record<string, number> = {}

  for (const sitting of sittings) {
    for (const row of sitting.rows ?? []) {
      if (row.s === "" || row.g === "") {
        continue
      }

      const rank = GRADES.indexOf(row.g)

      if (rank < 0) {
        /*
         * AN UNKNOWN GRADE DOES NOT DISPLACE A REAL ONE. `best[k] =
         * best[k] === undefined ? 99 : best[k]` — it marks the subject as sat
         * and leaves any ranked grade for it alone.
         */
        best[row.s] = best[row.s] === undefined ? UNRANKED : best[row.s]

        continue
      }

      best[row.s] =
        best[row.s] === undefined ? rank : Math.min(best[row.s], rank)
    }
  }

  const credits = Object.keys(best).filter((subject) =>
    cut < 0 ? true : best[subject] <= cut
  )

  const missing = (field.mustSubjects ?? []).filter(
    (subject) => !credits.includes(subject)
  )

  const need = Number(field.minCredits ?? 0) || 0

  return {
    credits,
    missing,
    need,
    ok: credits.length >= need && missing.length === 0,
  }
}

/**
 * Whether the tally line is drawn at all: only once a subject and grade have
 * been entered, and only when the field actually asks for credits.
 */
export function showsTally(
  field: RenderableField,
  sittings: ResultsSitting[],
  tally: ResultsTally
): boolean {
  const anyRow = sittings.some((sitting) =>
    (sitting.rows ?? []).some((row) => row.s !== "" && row.g !== "")
  )

  return anyRow && (tally.need > 0 || (field.mustSubjects ?? []).length > 0)
}

/**
 * The tally sentence.
 *
 * "✓ 6 of 5 credits (C6 or better) · English Language ✓ · Mathematics ✕" — the
 * tick prefixes only when the whole rule is met, and each required subject
 * carries its own mark.
 */
export function tallySaid(field: RenderableField, tally: ResultsTally): string {
  const must = (field.mustSubjects ?? [])
    .map(
      (subject) => `${subject} ${tally.credits.includes(subject) ? "✓" : "✕"}`
    )
    .join(" · ")

  const credit = field.credit ?? DEFAULT_CREDIT
  const head = `${tally.ok ? "✓ " : ""}${tally.credits.length} of ${tally.need} credits (${credit} or better)`

  return must === "" ? head : `${head} · ${must}`
}

/**
 * Which control a sub-question draws.
 *
 * A group holds plain answers only — no file, no note, and no nested group —
 * so this is a short map rather than a call into `controlKind`, and it mirrors
 * the canvas's own `isText`/`isSelect`/`isDate` triple.
 */
export function subControl(type: string): "text" | "select" | "date" {
  if (type === "select") {
    return "select"
  }

  return type === "date" ? "date" : "text"
}

/** The HTML input type a text-ish sub-question uses. */
export function subInputType(type: string): string {
  if (type === "email") {
    return "email"
  }

  if (type === "number") {
    return "number"
  }

  return type === "phone" ? "tel" : "text"
}

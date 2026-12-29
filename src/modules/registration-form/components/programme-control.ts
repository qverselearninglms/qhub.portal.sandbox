import type { Answer, RenderableField } from "./field-renderer"

/**
 * The three locked keys this file reads.
 *
 * LITERALS, as `answer-check.ts:215` already spells `field.locked ===
 * "matric"`. `LOCKED_FIELD_NAMES` is a LABEL map and taking the keys off it
 * would read as deriving the contract from the copy; these are the server’s
 * `LockedField` constants, and the names beside them in that map are what
 * prove the spelling.
 */
const FACULTY = "faculty"
const PROGRAMME_TYPE = "ptype"
const PROGRAMME = "programme"

/**
 * THE PROGRAMME QUESTION, AS A STUDENT MEETS IT — `Registration Form.dc.html`
 * `:224`, `:230-232` and `:240`, ruled into scope by B167 §4.
 *
 * ===================================================================
 * WHY THIS FIELD HAD NO CONTROL AT ALL
 * ===================================================================
 * `controlKind()` dispatches thirteen of the palette's fourteen types, and the
 * fourteenth is `programme`. It returned `unsupported`, which draws NOTHING —
 * and its docblock said the picker was "net-new across the stack and
 * deliberately deferred: a nullable `program_id`, a `type` key on PATCH,
 * render-time options, a submit refusal and three checklist entries, none of
 * them built".
 *
 * THAT LIST WAS STALE. Verified against the API before writing a line of this:
 * the field is seeded on every form (`RegistrationFormDefaults:435`), locked,
 * and publish-relevant; its options ARE served, because `programme` is on
 * `LockedField::PINNED_OPTION_KEYS` and `RegistrationFormSnapshot`'s
 * `PINNED_DIMENSIONS` maps it to the OPEN-programme list; the submit refusal
 * EXISTS (`RegistrationStudentCreator::NO_PROGRAMME`); and the answer resolves
 * server-side by id or by exact name (`programmeFor()`).
 *
 * So the only missing piece was the control — and its absence was expensive in
 * a way nothing announced. Every newly seeded form silently omitted the one
 * question that creates the student record, published clean, and landed its
 * submissions in exactly the state the registry's by-hand "Complete enrolment"
 * repair panel exists to fix.
 *
 * ===================================================================
 * WHY THESE ARE PURE FUNCTIONS AND NOT A COMPONENT
 * ===================================================================
 * Four rules, each one a sentence of the canvas, each one nameable in a test:
 * which programmes the select offers, what each option is CALLED, when the
 * field becomes a note instead, and when a held answer has stopped being
 * valid. `FieldRender` already draws a `select` and a `note`; what it could
 * not do was decide which of the two this field is, because that depends on
 * answers it is never handed.
 *
 * So the field is REWRITTEN before it reaches the renderer, which is what the
 * canvas does too: `:231` reassigns `t` and `:232` reassigns `opts` on the
 * field it is about to draw.
 */

/** One open programme's two facets, as the public read serves them. */
export type ProgrammeFacet = {
  faculty: string | null
  type: string | null
}

export type ProgrammeFacets = Record<string, ProgrammeFacet>

/**
 * The sentence a school with no open programmes shows instead of the question
 * — `:224`, verbatim.
 *
 * `short` is the form's own, falling back to the slug upper-cased, which is
 * the canvas's own `(form.short || slug.toUpperCase())`.
 */
export function noOpenProgrammes(short: string, slug: string): string {
  const who = short.trim() === "" ? slug.toUpperCase() : short

  return (
    `${who} hasn't opened any programmes for registration yet. ` +
    "Check back later, or contact the registry."
  )
}

/**
 * The programmes the select offers — `:230` over `programmes.js:33`.
 *
 * TWO FILTERS, EACH SKIPPED WHEN UNANSWERED. `!f.faculty || p.faculty ===
 * f.faculty` is the canvas's own shape: a student who has not reached the
 * faculty question yet sees every open programme, and one who has sees only
 * that faculty's.
 *
 * A PROGRAMME WITH NO FACULTY DROPS OUT once a faculty is answered, which is
 * not a bug being imported — it is `null === "Science"` in the line above, and
 * it is the drawn behaviour. It matters in practice: `DEFERRED_BACKLOG.md`
 * §S8.9c keeps open the school wizard's missing department picker, and a
 * programme with no department has no faculty.
 *
 * A NAME WITH NO FACET AT ALL IS KEPT. That is the old-snapshot case — the
 * server answers `{}` for a version published before the facets existed — and
 * dropping those would empty the list of a form that is working today.
 * Keeping them offers a superset, which hides nothing.
 */
export function openProgrammes(
  options: ReadonlyArray<string>,
  facets: ProgrammeFacets,
  faculty: string,
  programmeType: string
): string[] {
  return options.filter((name) => {
    const facet = facets[name]

    if (facet === undefined) {
      return true
    }

    const byFaculty = faculty === "" || facet.faculty === faculty
    const byType = programmeType === "" || facet.type === programmeType

    return byFaculty && byType
  })
}

/**
 * The degree abbreviation a programme's name begins with, or null — the
 * right-hand side of `:240`'s `pr.degreeType || …`.
 *
 * `/^([A-Z][A-Za-z.]*\.)\s/` — a capitalised run ending in a full stop,
 * followed by a space. "B.Sc. Microbiology" gives "B.Sc."; "Certificate in
 * Education" gives nothing, because "Certificate" has no trailing stop.
 *
 * THE LEFT-HAND SIDE IS NOT IMPLEMENTED, and that is deliberate. No programme
 * in the canvas's own data carries `degreeType`, so this regexp is the branch
 * that actually renders; and the obvious server field cannot stand in for it —
 * `programs.degree_type` holds 'BSC', 'B.Sc' and 'CERT' across this estate's
 * own seeds, and `StudentController:146` records it as free text. Feeding
 * 'BSC' in would fail the prefix test below and label the option
 * "B.Sc. Microbiology · BSC", saying the degree twice.
 */
export function degreeAbbreviation(name: string): string | null {
  const found = /^([A-Z][A-Za-z.]*\.)\s/.exec(name)

  return found === null ? null : found[1]
}

/**
 * What one option is CALLED — `:240`.
 *
 * The degree moves to the end: "B.Sc. Microbiology" is drawn "Microbiology ·
 * B.Sc.", so a list of one school's programmes reads as its subjects rather
 * than as a column of "B.Sc." repeated. A name that does not start with its
 * degree gets it appended instead, and a name with no degree in it is drawn as
 * it is.
 *
 * THE VALUE IS UNTOUCHED. `:240` maps to `{ v: o, label: lb }` — the option's
 * value stays the raw name, which is what the server resolves
 * (`programmeFor()` matches on `LOWER(TRIM(name))`). A label submitted in its
 * place would resolve to nothing and refuse the registration.
 */
export function programmeOptionLabel(name: string): string {
  const degree = degreeAbbreviation(name)

  if (degree === null) {
    return name
  }

  if (name.indexOf(degree) === 0) {
    return `${name.slice(degree.length).trim()} · ${degree}`
  }

  return `${name} · ${degree}`
}

/** The answer to one locked key, as the string every comparison is made on. */
function answerTo(
  fields: ReadonlyArray<RenderableField>,
  answers: ReadonlyMap<number, Answer>,
  locked: string
): string {
  const field = fields.find((each) => each.locked === locked)

  if (field === undefined) {
    return ""
  }

  const held = answers.get(field.id)

  return typeof held === "string" ? held.trim() : ""
}

/** Whether a field is a programme question — either of the two. */
export function isProgrammeField(field: RenderableField): boolean {
  return field.type === "programme" || field.locked === PROGRAMME
}

/**
 * The FIRST choice, which is the locked one.
 *
 * ⚠ TOLD APART BY THE LOCK AND NOT BY A SEED KEY, because the public read does
 * not carry one. `publicField()` is a whitelist and `canvasKey` is deliberately
 * not in it — the applicant's client posts answers by field id and has no use
 * for the key, and the mapper reads the frozen snapshot server-side.
 *
 * The lock is a better discriminator anyway: `LockedField::PROGRAMME` cannot be
 * removed from a form or cleared from its field, so "the locked programme
 * question" is a thing every published application has exactly one of. A
 * registrar can add a third programme picker; they cannot add a second locked
 * one.
 */
export function isFirstChoiceProgramme(field: RenderableField): boolean {
  return field.locked === PROGRAMME
}

/**
 * Any OTHER programme question — the seeded second choice (B224 ask 5), and
 * any further one a registrar added.
 */
export function isSecondChoiceProgramme(field: RenderableField): boolean {
  return isProgrammeField(field) && !isFirstChoiceProgramme(field)
}

/**
 * The programme field as it should be drawn, given every answer so far.
 *
 * `field` comes back REWRITTEN rather than annotated — a `note` when the
 * school has opened nothing, a `select` over the filtered list otherwise —
 * because that is what `:231` does to the field it is about to draw, and
 * because `FieldRender` can then draw it with no knowledge of programmes.
 *
 * THE NOTE ASKS THE UNFILTERED LIST, which is `:224`'s `QVProg.openFor(slug)`
 * with no second argument. The distinction is the whole difference between two
 * sentences: a school that has opened nothing is told so, and a faculty whose
 * programmes are all in another faculty gets an empty select. Telling the
 * second student the school has opened nothing would be false, and it is the
 * mistake a `progList.length === 0` test makes.
 *
 * `stale` IS THE HELD ANSWER HAVING LEFT THE LIST. The canvas clears it from
 * render (`setTimeout(() => setAns(f.id, ""), 0)`), which this estate's lint
 * forbids and which only fires while the component is mounted. Reported
 * instead, so the caller can clear it in the handler that caused it — and the
 * drawn value is blanked here either way, so a resumed draft holding a
 * programme that no longer qualifies cannot be submitted by a form nobody
 * touched again.
 */
export function programmeControl({
  field,
  fields,
  answers,
  facets,
  short,
  slug,
}: {
  field: RenderableField
  fields: ReadonlyArray<RenderableField>
  answers: ReadonlyMap<number, Answer>
  facets: ProgrammeFacets
  short: string
  slug: string
}): {
  field: RenderableField
  labels: Record<string, string> | null
  stale: boolean
} {
  const options = field.options ?? []

  /* `:224` — the UNFILTERED list, which is what the note is about. */
  if (options.length === 0) {
    return {
      field: {
        ...field,
        type: "note",
        label: noOpenProgrammes(short, slug),
        help: null,
        required: false,
      },
      labels: null,
      stale: false,
    }
  }

  const offered = openProgrammes(
    options,
    facets,
    answerTo(fields, answers, FACULTY),
    answerTo(fields, answers, PROGRAMME_TYPE)
  )

  const held = answers.get(field.id)
  const value = typeof held === "string" ? held : ""
  const stale = value !== "" && !offered.includes(value)

  const labels: Record<string, string> = {}

  offered.forEach((name) => {
    labels[name] = programmeOptionLabel(name)
  })

  return {
    field: { ...field, type: "select", options: offered },
    labels,
    stale,
  }
}

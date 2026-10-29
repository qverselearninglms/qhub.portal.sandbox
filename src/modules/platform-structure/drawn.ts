import { STRUCTURE_CODE_MAX } from "@/modules/platform-structure/schemas"
import type {
  DepartmentRow,
  StructureDepartment,
  StructureFaculty,
} from "@/modules/platform-structure/types"

/**
 * EVERY SENTENCE AND EVERY DERIVATION THE FACULTIES & DEPARTMENTS TAB DRAWS —
 * B139 §6b and `Programmes.dc.html:37-58`.
 *
 * ===================================================================
 * WHY THE COPY IS HERE AND NOT IN THE MARKUP
 * ===================================================================
 * The same reason the fee-collection screen keeps its own in `drawn.ts`: a
 * sentence in a template can only be proved by matching a regex over a render,
 * and a sentence held as a named constant can be asserted character for
 * character without a DOM. Everything in the DRAWN sections below is Design's,
 * lifted from the ruling or from the canvas, and the tests beside it are what
 * stop an edit paraphrasing one.
 *
 * ===================================================================
 * AND ONE SECTION THAT IS NOT DESIGN'S
 * ===================================================================
 * There is exactly one AUTHORED section in this file, at the bottom, fenced
 * and named as such. It holds the copy for the Code input the two add rows
 * carry and the canvas does not — a sanctioned deviation, explained there —
 * and it is OWED A DRAWING. Nothing else in this file was authored here, and
 * nothing else should be: a string the canvas does not draw is a design gap to
 * raise, not a value to add above that fence.
 *
 * ===================================================================
 * WHICH REFUSALS ARE CLIENT-SIDE, AND WHY ONLY THOSE
 * ===================================================================
 * The house rule is that a refusal the SERVER has is rendered in the server's
 * words, never kept as a second copy in the client. So the one §6b refusal the
 * API owns — "A faculty with departments can't be removed.", raised as
 * `FACULTY_HAS_DEPARTMENTS` with the sentence in the envelope's `message` —
 * is deliberately NOT in this file. It arrives through `envelopeMessage`.
 *
 * The other five are refusals the API does NOT have:
 *
 *  - "Enter the faculty's name." / "Enter the department's name." — the server
 *    refuses an empty name, but with Laravel's own "The name field is
 *    required.", which is not drawn copy.
 *  - "Choose the faculty it belongs to." — same, for `facultyId`.
 *  - "Add a faculty first — every department sits in one." — the server has no
 *    such rule; with no faculties there is simply no id to send.
 *  - "That faculty already exists." / "That department already exists in this
 *    faculty." — the server has NO uniqueness rule on either name. Its unique
 *    keys are on `faculties.code` and `departments.code`. So these two are the
 *    only check there is, and dropping them would let an operator add
 *    "Agriculture" twice.
 *
 * All five are pre-flight checks that stop the request, exactly as the canvas
 * does (`sfAdd`, `sdAdd`), and all five are quoted from §6b.
 */

/* ------------------------------------------------------------------ *
 * The two cards' headings and standing sentences
 * ------------------------------------------------------------------ */

/** `:40` */
export const FACULTIES_TITLE = "Faculties"

/** `:47` */
export const DEPARTMENTS_TITLE = "Departments"

/**
 * `:41`, with `{{ short }}` resolved — a drawn sentence the ruling does not
 * quote, so it is lifted from the template.
 *
 * STANDS IN FOR A MISSING SHORT NAME the way every other sentence on this
 * screen does (`addingLecturersLine`, `noDepartmentsSentence`): the drawer
 * mounts the Programmes screen with the school's id alone.
 */
export function facultiesNote(shortName: string): string {
  return `Use ${standInShortName(shortName)}'s own names. A faculty with departments can't be removed.`
}

/** `:48` — drawn in the template, not quoted in the ruling. */
export const DEPARTMENTS_NOTE =
  "Every programme sits in a department. An inactive one stays on its programmes but can't be chosen for new ones."

/** `:49` — the four column heads, in the drawn order. */
export const DEPARTMENT_COLUMNS = [
  "DEPARTMENT",
  "FACULTY",
  "PROGRAMMES",
  "STATUS",
] as const

/* ------------------------------------------------------------------ *
 * The empty states — §6b, verbatim
 * ------------------------------------------------------------------ */

export const NO_FACULTIES = "No faculties yet. Add the first one below."

/**
 * THE DASH IS AN EM DASH, U+2014, as both the ruling and the canvas write it
 * (`e2 80 94`). Checked against the bytes rather than retyped.
 */
export const NO_DEPARTMENTS =
  "No departments yet — programmes can't be created until there's one."

/* ------------------------------------------------------------------ *
 * The add rows
 * ------------------------------------------------------------------ */

/**
 * `:44`, with B142 §4's own example in it.
 *
 * §4 names the placeholder explicitly — "e.g. Faculty of Science" — and it
 * has to carry the prefix, because under §4 the placeholder is the ONLY thing
 * that tells an operator the whole name is wanted. It read "e.g. Agriculture"
 * while the stored name was bare.
 */
export const FACULTY_PLACEHOLDER = "e.g. Faculty of Science"

/** `:53` */
export const DEPARTMENT_PLACEHOLDER = "e.g. Agricultural Economics"

/** `:44` */
export const ADD_FACULTY = "Add faculty"

/** `:53` */
export const ADD_DEPARTMENT = "Add department"

/** `:43` */
export const REMOVE = "Remove"

/** `:238` — the select's first option, in its two drawn states. */
export const CHOOSE_A_FACULTY = "Choose a faculty"

export const ADD_A_FACULTY_FIRST = "Add a faculty first"

/* ------------------------------------------------------------------ *
 * The refusals — §6b, verbatim
 * ------------------------------------------------------------------ */

export const FACULTY_NAME_REQUIRED = "Enter the faculty's name."

export const FACULTY_EXISTS = "That faculty already exists."

export const FACULTY_FIRST =
  "Add a faculty first — every department sits in one."

export const DEPARTMENT_NAME_REQUIRED = "Enter the department's name."

export const DEPARTMENT_FACULTY_REQUIRED = "Choose the faculty it belongs to."

export const DEPARTMENT_EXISTS =
  "That department already exists in this faculty."

/* ------------------------------------------------------------------ *
 * The toasts — §6b's two, plus the three the canvas draws and the ruling
 * does not quote
 * ------------------------------------------------------------------ */

/**
 * §6b, and `:240`.
 *
 * THE PREFIX MOVED, IT DID NOT GO — B142 §4. These three toasts were written
 * when the stored faculty name was bare, so "the Faculty of {faculty}" was
 * the DISPLAY form composed inside the sentence. §4 moves that composition
 * into the stored value: `faculties.name` now holds "Faculty of Science" as
 * the school's own dialog collects it. Interpolating the stored name into the
 * old sentence would read "added to the Faculty of Faculty of Science".
 *
 * So the words "the Faculty of" come out of the template and arrive in the
 * operand instead, and the rendered sentence is unchanged for every faculty
 * the school named conventionally. It is also now CORRECT for the ones §4
 * exists for — a College of Medicine reads "added to College of Medicine"
 * rather than "added to the Faculty of Medicine", which no prefix rule could
 * have produced.
 *
 * REPORTED TO DESIGN rather than assumed: §4 rules the storage and the
 * console's add row but does not restate these three sentences, and dropping
 * three words from drawn copy is a copy change even when it preserves the
 * rendering.
 */
export function departmentAdded(name: string, facultyName: string): string {
  return `${name} added to ${facultyName}.`
}

/**
 * §6b's second toast, and `:234`'s — the one that has to say the programmes
 * did not go anywhere, because "made inactive" otherwise reads as a deletion
 * under a softer word.
 */
export function departmentMadeInactive(name: string): string {
  return `${name} made inactive. Existing programmes keep it.`
}

/**
 * `:234`'s other arm. The ruling quotes only the deactivating direction
 * because that is the one that needs reassuring about; §6b draws a TOGGLE, so
 * the other direction happens and has drawn words.
 */
export function departmentMadeActive(name: string): string {
  return `${name} made active.`
}

/** `:236`, with the prefix now in the name — see `departmentAdded`. */
export function facultyAdded(name: string): string {
  return `${name} added.`
}

/** `:233`, with the prefix now in the name — see `departmentAdded`. */
export function facultyRemoved(name: string): string {
  return `${name} removed.`
}

/* ------------------------------------------------------------------ *
 * The derivations
 * ------------------------------------------------------------------ */

/**
 * B142 §4 — THE STORED NAME IS THE WHOLE NAME, AND THIS DRESSES NOTHING.
 *
 * §6b used to rule the opposite: store "Science", add "Faculty of" on
 * display. That broke against the school's own dialog, whose name placeholder
 * is literally "Faculty of Science" (`FacultyFormDialog.tsx:101`) — so a
 * faculty a registrar created in their own portal arrived here stored with
 * the prefix and rendered "Faculty of Faculty of Science". One column, two
 * conventions, and the console was the half that doubled it.
 *
 * §4 overturns §6b and keeps the school's convention, with a reason better
 * than the one we reported: "'Faculty of' was never universal: colleges and
 * schools exist, and a blanket prefix was wrong for them too." A College of
 * Medicine cannot be stored as "Medicine" and displayed correctly by any
 * prefix rule at all.
 *
 * THE FUNCTION STAYS rather than its call sites reading `.name` directly.
 * There are six of them, and a pass-through named for what it means is what
 * makes the next convention change one edit instead of six.
 */
export function facultyDisplayName(name: string): string {
  return name
}

/** `:233` — the line under a faculty's name. */
export function facultySubLine(departments: number): string {
  return departments === 0
    ? "No departments yet"
    : `${departments} department${departments === 1 ? "" : "s"}`
}

/**
 * §6b: "A faculty can be removed only while it has no departments."
 *
 * WITHHELD AND NOT DISABLED, which is `:43`'s own shape (`f.rmOn` wraps the
 * control rather than greying it). The sub-line already says how many
 * departments the faculty has, so a missing Remove is explained by the row it
 * is missing from.
 *
 * THE SERVER GUARDS THIS TOO, in a transaction, and that is not redundancy: a
 * count drawn here is stale the moment somebody else adds a department, and
 * what is on the other side of that window is a cascade through the
 * departments to their programmes.
 */
export function facultyRemovable(faculty: StructureFaculty): boolean {
  return faculty.departments.length === 0
}

/** `:234` — the STATUS cell's word and its colour. */
export function departmentStatus(isActive: boolean): string {
  return isActive ? "Active" : "Inactive"
}

export function departmentStatusTone(isActive: boolean): string {
  return isActive ? "var(--accent)" : "var(--txt4)"
}

/**
 * The departments table's rows, flattened out of the nested read in the
 * server's own order.
 *
 * EVERY DEPARTMENT, ACTIVE OR NOT. §6b's promise is that an inactive one
 * "STAYS on its programmes" — a table that hid it would be asserting the
 * opposite, and there would be no way back from Inactive.
 */
export function departmentRows(faculties: StructureFaculty[]): DepartmentRow[] {
  return faculties.flatMap((faculty) =>
    faculty.departments.map((department) => ({
      id: department.id,
      name: department.name,
      facultyLabel: facultyDisplayName(faculty.name),
      programmes: department.programmes,
      isActive: department.isActive,
    }))
  )
}

/**
 * The faculty select's options — `:238`.
 *
 * EVERY FACULTY, NOT THE ACTIVE ONES. §6b gives a faculty no active/inactive
 * state and the card draws none, so there is nothing here to filter on. (The
 * read does carry `isActive`, because the school's own portal can deactivate a
 * faculty; drawing that distinction is Design's to make, not this file's.)
 *
 * THE FIRST OPTION SAYS WHICH OF TWO THINGS IS WRONG. With no faculties it
 * reads "Add a faculty first", which is the same instruction the refusal gives
 * — so the select explains itself before the operator presses anything.
 */
export function facultyOptions(
  faculties: StructureFaculty[]
): { value: string; label: string }[] {
  return [
    {
      value: "",
      label: faculties.length === 0 ? ADD_A_FACULTY_FIRST : CHOOSE_A_FACULTY,
    },
    ...faculties.map((faculty) => ({
      value: String(faculty.id),
      label: facultyDisplayName(faculty.name),
    })),
  ]
}

/**
 * Whether the add-faculty row can be sent, and what to say instead — `:236`,
 * in the canvas's own order.
 *
 * THE COMPARISON IS CASE-INSENSITIVE AND AGAINST THE STORED NAME, so
 * "agriculture" is refused against "Agriculture" rather than added beside it.
 * The server has no name uniqueness to catch it, so this check is the whole
 * of that rule.
 */
export function facultyRefusal(
  typed: string,
  faculties: StructureFaculty[],
  code = ""
): string | null {
  /*
   * NO STRIP ANY MORE — B142 §4. `typedFacultyName()` used to remove a leading
   * "Faculty of " here, because the stored name was bare. The stored name is
   * now the whole name, so stripping it would store "Science" for a faculty
   * the operator correctly called "Faculty of Science" and the row would read
   * wrong beside the ones the school's own dialog created.
   */
  const name = typed.trim()

  if (name === "") {
    return FACULTY_NAME_REQUIRED
  }

  if (
    faculties.some(
      (faculty) => faculty.name.trim().toLowerCase() === name.toLowerCase()
    )
  ) {
    return FACULTY_EXISTS
  }

  return codeRefusal(code)
}

/**
 * The same for the add-department row — `:239`, in the canvas's order:
 * no faculties at all, then the name, then the faculty, then the duplicate.
 *
 * THE DUPLICATE IS PER FACULTY, which is what §6b's sentence says ("already
 * exists in this faculty"): two faculties may each have a Mathematics
 * department, and a school-wide check would refuse the second one.
 */
export function departmentRefusal(
  typed: string,
  facultyId: number | null,
  faculties: StructureFaculty[],
  code = ""
): string | null {
  if (faculties.length === 0) {
    return FACULTY_FIRST
  }

  const name = typed.trim()

  if (name === "") {
    return DEPARTMENT_NAME_REQUIRED
  }

  if (facultyId === null) {
    return DEPARTMENT_FACULTY_REQUIRED
  }

  const chosen = faculties.find((faculty) => faculty.id === facultyId)

  if (
    (chosen?.departments ?? []).some(
      (department: StructureDepartment) =>
        department.name.trim().toLowerCase() === name.toLowerCase()
    )
  ) {
    return DEPARTMENT_EXISTS
  }

  return codeRefusal(code)
}

/**
 * WHAT GOES ON THE WIRE — B144 §B3: "Codes are uppercased on the way in, on
 * both hosts, as the six server call sites already do."
 *
 * ===================================================================
 * A SEPARATE FUNCTION, BECAUSE THE BOX ALREADY DOES IT
 * ===================================================================
 * §B3 also says "the console box uppercases as you type", and it does — so
 * `code.trim().toUpperCase()` written inline at the two mutate calls was
 * unobservable: every path into the state goes through the uppercasing change
 * handler, and a mutant that deleted it survived every test.
 *
 * The line is kept rather than deleted, because the box is where an operator
 * SEES the value and this is the guarantee: a paste the change handler never
 * saw, or a future control that set the state directly, would otherwise send
 * mixed case to a column whose uniqueness check assumes uppercase. Extracting
 * it is what makes the guarantee assertable on its own.
 *
 * TRIMMED TOO, to agree with `codeRefusal()`, which validates the trimmed
 * value: a code that passed the length check would otherwise be stored with
 * the spaces the check ignored.
 *
 * NO CHARSET FILTER. §B3: "any characters up to 10; 'CSC-BSC' stays legal."
 */
export function codeToSend(typed: string): string {
  return typed.trim().toUpperCase()
}

/**
 * B142 §2's two code refusals, in the order the box can fail.
 *
 * LAST IN BOTH ROWS, AND DELIBERATELY. There is one error slot per add row,
 * so if the name and the code are both wrong only one sentence shows. The
 * name is the field the operator filled first and the one the row is named
 * for, so its sentence wins — which is also the canvas's own order, with the
 * code box drawn after the name.
 *
 * THE LENGTH CHECK CAN ONLY FIRE FROM A PASTE. Both boxes carry
 * `maxLength={STRUCTURE_CODE_MAX}`, so typing an eleventh character does
 * nothing. A paste is not bounded by `maxLength` in every browser, and the
 * schema's `.max()` would otherwise refuse it with a ZodError that has no
 * sentence in it — which the row renders as "That change did not save." for a
 * field the operator can see is too long.
 */
export function codeRefusal(code: string): string | null {
  const value = code.trim()

  if (value === "") {
    return CODE_REQUIRED
  }

  if (value.length > STRUCTURE_CODE_MAX) {
    return CODE_TOO_LONG
  }

  return null
}

/**
 * B142 §3 — the sentence for a code another row already holds.
 *
 * THREE SENTENCES, CHOSEN BY WHAT THE SERVER COULD READ. The faculty form
 * names the holder; the department form names the holder and its faculty,
 * because `departments.code` is unique across the whole SCHOOL and the
 * collision is therefore often in a faculty the operator is not looking at.
 * The fallback covers the race where the holding row was removed between the
 * server's check and this render.
 *
 * `value` AND NOT `code` is the server's operand name, and the reason is on
 * `TenantStructureRefused::codeAlreadyUsed()`: the envelope is
 * `['code' => $refusalCode] + $context`, so a context key called `code`
 * would be dropped by PHP's `+` and this would compose around an undefined.
 * B142 names it `code`; the mismatch is reported to Design rather than
 * papered over, and this is the one place that has to know.
 */
export function codeAlreadyUsed(
  operands: {
    subject?: unknown
    value?: unknown
    holder?: unknown
    holderFaculty?: unknown
  },
  shortName: string | null
): string | null {
  const value = typeof operands.value === "string" ? operands.value : ""
  const holder = typeof operands.holder === "string" ? operands.holder : ""
  const holderFaculty =
    typeof operands.holderFaculty === "string" ? operands.holderFaculty : ""
  const subject = operands.subject === "department" ? "department" : "faculty"

  /*
   * NULL MEANS "USE THE CATCH-ALL", and it is returned rather than a sentence
   * with a hole in it. All three sentences need `value`, which is the one
   * operand with no stand-in: "is already used by Faculty of Science." names
   * no code at all.
   *
   * THE SHORT NAME DOES HAVE A STAND-IN, and it is this screen's own rather
   * than a new one — `facultiesNote`, `addingLecturersLine` and
   * `noDepartmentsSentence` all say "this institution" when the drawer mounts
   * Programmes with the school's id alone. The central `tenants.short_name`
   * is nullable, so without that convention the fallback would read "Another
   * faculty at  already uses SCI.".
   */
  if (value === "") {
    return null
  }

  if (holder === "") {
    return `Another ${subject} at ${standInShortName(shortName)} already uses ${value}.`
  }

  if (subject === "department" && holderFaculty !== "") {
    return `${value} is already used by ${holder}, in ${holderFaculty}.`
  }

  return `${value} is already used by ${holder}.`
}

/* ================================================================== *
 * THE CODE BOX — DRAWN BY B142 §2, WHICH REPLACED WHAT WE AUTHORED
 * ================================================================== *
 *
 * §6b drew one text box and one select in each add row
 * (`Programmes.dc.html:44/:53`) and NO code field, while both create requests
 * declare `'code' => ['required', 'string', 'max:10', 'unique:…']` and the
 * column is NOT NULL — so a row could not be added without one. Four strings
 * were authored to make the box usable and were fenced off here as owed a
 * drawing.
 *
 * B142 §2 ANSWERED, AND CHANGED THE SHAPE RATHER THAN JUST THE WORDS:
 *
 *  - The box starts EMPTY. B141 had ruled a prefill from the name's initials
 *    ("FOS for Faculty of Science"); measured against the only three worked
 *    examples in the estate — "Faculty of Science (code: SCI)", "Department of
 *    Computer Science (code: CSC)", "B.Sc. Computer Science (code: CSC-BSC)" —
 *    initials disagree with all three. §2 withdrew it: "A suggestion that
 *    looks authoritative and can't be changed later is worse than an empty
 *    box."
 *  - The placeholders are Design's now, and follow those examples.
 *  - There is a helper line, which is where the permanence warning lives.
 *  - Blank and too-long have drawn sentences, so `codeRefusal()` exists and
 *    the schema no longer has to stay silent about a blank code.
 *
 * WHAT IS STILL AUTHORED is the two accessible names, because neither box has
 * a visible label and this repo gives every control one. §2 gave placeholders
 * and a helper line but no label text, so these are the last authored strings
 * in the file and they are marked.
 */

/** DRAWN. B142 §2 — the faculty add row's code box. */
export const FACULTY_CODE_PLACEHOLDER = "e.g. SCI"

/** DRAWN. B142 §2 — the department add row's code box. */
export const DEPARTMENT_CODE_PLACEHOLDER = "e.g. CSC"

/** DRAWN. B142 §2 — blank. */
export const CODE_REQUIRED = "Add a code."

/** DRAWN. B142 §2 — over `STRUCTURE_CODE_MAX`. */
export const CODE_TOO_LONG = "Keep the code to 10 characters or fewer."

/**
 * DRAWN. B142 §2 — the line under both boxes.
 *
 * THE SHORT NAME IS THE CENTRAL ONE, `tenants.short_name`, which is what the
 * console means by `{short}` everywhere. It is nullable — 217 live tenants
 * once had none — so the caller passes the school's display name when it is
 * absent rather than printing "undefined uses on transcripts".
 */
export function codeHelper(shortName: string | null): string {
  return `The short code ${standInShortName(shortName)} uses on transcripts and timetables. It can't be changed later.`
}

/**
 * THIS SCREEN'S OWN STAND-IN for a school whose short name is not known here.
 *
 * `facultiesNote` has carried it since §6b and two sentences on the sibling
 * Programmes tabs use the same words; this just gives them one home now that
 * a third and fourth sentence need it. Not new copy — the alternative is a
 * sentence with a blank in the middle of it.
 */
function standInShortName(shortName: string | null): string {
  const short = (shortName ?? "").trim()

  return short === "" ? "this institution" : short
}

/** AUTHORED. The two boxes' accessible names — neither has a visible label. */
export const FACULTY_CODE_LABEL = "Faculty code"

export const DEPARTMENT_CODE_LABEL = "Department code"

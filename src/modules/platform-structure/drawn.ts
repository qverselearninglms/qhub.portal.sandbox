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
  const short = shortName.trim() === "" ? "this institution" : shortName.trim()

  return `Use ${short}'s own names. A faculty with departments can't be removed.`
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

/** `:44` */
export const FACULTY_PLACEHOLDER = "e.g. Agriculture"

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

/** §6b, and `:240`. */
export function departmentAdded(name: string, facultyName: string): string {
  return `${name} added to the Faculty of ${facultyName}.`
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

/** `:236` */
export function facultyAdded(name: string): string {
  return `Faculty of ${name} added.`
}

/** `:233` */
export function facultyRemoved(name: string): string {
  return `Faculty of ${name} removed.`
}

/* ------------------------------------------------------------------ *
 * The derivations
 * ------------------------------------------------------------------ */

/**
 * §6b: "The 'Faculty of' prefix is added ON DISPLAY."
 *
 * So the stored name is bare and this is the only place that dresses it —
 * which is what keeps the write and the read agreeing about what a faculty is
 * called. A prefix stored instead would give "Faculty of Faculty of Law" the
 * first time somebody re-read their own row.
 */
export function facultyDisplayName(name: string): string {
  return `Faculty of ${name}`
}

/**
 * A FACULTY THE OPERATOR TYPED, normalised — `:236`'s
 * `.replace(/^faculty of\s+/i, "")`.
 *
 * An operator reading a list of "Faculty of …" rows types "Faculty of
 * Agriculture" into the field below it, which is a reasonable thing to do and
 * must not store a name that displays as "Faculty of Faculty of Agriculture".
 * The strip is case-insensitive and needs the trailing space, so a faculty
 * genuinely called "Faculty of" keeps its name.
 */
export function typedFacultyName(typed: string): string {
  return typed.trim().replace(/^faculty of\s+/i, "")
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
  faculties: StructureFaculty[]
): string | null {
  const name = typedFacultyName(typed)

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

  return null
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
  faculties: StructureFaculty[]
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

  return null
}

/* ================================================================== *
 * AUTHORED HERE — NOT DRAWN, AND OWED A DRAWING
 * ================================================================== *
 *
 * EVERYTHING ABOVE THIS FENCE IS DESIGN'S. EVERYTHING BELOW IT IS NOT.
 *
 * §6b draws one text box and one select in each add row
 * (`Programmes.dc.html:44/:53`) and no CODE field anywhere — but both create
 * requests declare `'code' => ['required', 'string', 'max:10', 'unique:…']`
 * and the column is NOT NULL, so a row cannot be added without one. An
 * earlier pass derived the code from the name out of sight; measured against
 * real names that rule gave "Agriculture" → AGRICULTUR and "Computer Science"
 * → CS, which disagrees with the school's own documented convention in both of
 * the only two examples that exist ("Faculty of Science (code: SCI)",
 * "Department of Computer Science (code: CSC)"), and the value is permanent
 * and displayed by the school's own screens
 * (`academics/_components/course-structure/components/FacultiesPanel.tsx:164`
 * renders `{faculty.code}`).
 *
 * So THE OPERATOR TYPES IT. The user sanctioned a Code input in each add row
 * as a deviation from the canvas, on the grounds that the school's own
 * equivalent dialogs collect the same value. That input is the only control
 * added, and these four strings are the only copy authored for it: two
 * placeholders and the two accessible names, since this repo gives every form
 * control one and these two boxes have no visible label.
 *
 * THE PLACEHOLDERS FOLLOW THE DRAWN PATTERN AND THE SCHOOL'S CONVENTION:
 * "e.g. …", as `FACULTY_PLACEHOLDER` and `DEPARTMENT_PLACEHOLDER` are written,
 * and three letters, as SCI and CSC are. They are examples of the school's own
 * convention and are NOT a rule the client enforces — nothing here uppercases,
 * truncates or pads what is typed.
 *
 * TWO SENTENCES DESIGN STILL OWES, and neither is authored here:
 *
 *   - A BLANK CODE. §6b has no refusal for a field it does not draw, so none
 *     is written: the request goes, the server's `required` refusal comes back
 *     with its own words, and `envelopeMessage` renders them in the add row's
 *     drawn error slot (`:45`/`:54`). There is deliberately no
 *     "Enter the faculty's code." or sibling in this file.
 *   - A TAKEN CODE. Both columns are UNIQUE and the server answers "The code
 *     has already been taken." — the server's words, in the same slot, for the
 *     same reason the removal refusal is not copied here.
 *
 * The four drawn client-side refusals still run FIRST and are unchanged, so a
 * blank name or an unchosen faculty is still refused in Design's words before
 * any request is made.
 */

/** AUTHORED. The faculty add row's code box. */
export const FACULTY_CODE_PLACEHOLDER = "e.g. AGR"

/** AUTHORED. The department add row's code box. */
export const DEPARTMENT_CODE_PLACEHOLDER = "e.g. AEC"

/** AUTHORED. The two boxes' accessible names — neither has a visible label. */
export const FACULTY_CODE_LABEL = "Faculty code"

export const DEPARTMENT_CODE_LABEL = "Department code"

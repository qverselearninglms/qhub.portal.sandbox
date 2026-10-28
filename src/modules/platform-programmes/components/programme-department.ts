import type { ConsoleDepartment } from "../types"

/**
 * The record card's department picker — B107 ruling 1.
 *
 * WHAT THE RULING REPLACES: the department was free text. It is now a select
 * over the school's own departments writing `department_id`, so the record
 * card and the admission-list catalogue can agree on what is choosable.
 *
 * WHY THESE ARE PURE FUNCTIONS AND NOT JSX: the whole module keeps its
 * derivations out of the markup so each one can be named in a test. The
 * picker has four of them — which departments to offer, what to call each,
 * what the faculty line says, and whether the border warns.
 */

/** The select's first option — ruling 1, verbatim. */
export const CHOOSE_DEPARTMENT = "Choose a department"

/**
 * The faculty line with nothing chosen — ruling 1 / Q4, verbatim.
 *
 * It is a STATEMENT ABOUT THE FUTURE, not a blank: the faculty is not
 * missing, it is simply not yet implied by a choice nobody has made.
 */
export const FACULTY_FOLLOWS_DEPARTMENT = "Set by the department"

/**
 * The options the select offers — ruling 1's inactive rule.
 *
 * ACTIVE ONES, PLUS THE PROGRAMME'S OWN EVEN IF RETIRED. A programme already
 * pointing at an inactive department keeps it and stays selected; dropping it
 * from the list would silently rewrite history, and a select whose value is
 * absent from its options renders as blank — the browser would show no
 * department at all for a programme that has one.
 *
 * ORDER IS THE SERVER'S. The endpoint sorts, and re-sorting here would mean
 * two orders to keep in step. A retired department therefore appears wherever
 * the server put it, not pinned to the end.
 */
export function selectableDepartments(
  departments: ConsoleDepartment[],
  chosenId: number | null
): ConsoleDepartment[] {
  return departments.filter(
    (department) => department.isActive || department.id === chosenId
  )
}

/**
 * One option's label — `{department} · {faculty}`, with `· inactive` appended
 * for a retired one the programme still points at (ruling 1).
 *
 * A NULL FACULTY DROPS ITS SEGMENT rather than drawing a placeholder, which is
 * how `coordinatorOptionLabel` already treats a missing affiliation. In
 * practice it cannot happen — `departments.faculty_id` is NOT NULL — but the
 * label must not read "Soil Science · —" if the left join ever misses.
 */
export function departmentOptionLabel(department: ConsoleDepartment): string {
  return [
    department.name.trim() === "" ? "Unnamed department" : department.name,
    (department.facultyName ?? "").trim(),
    department.isActive ? "" : "inactive",
  ]
    .filter((part) => part !== "")
    .join(" · ")
}

/**
 * The read-only faculty line beside the picker — ruling 1 / Q4.
 *
 * DERIVED FROM THE CHOICE, never stored: a programme's faculty IS its
 * department's faculty, so there is nothing for an operator to set. Reads
 * "Set by the department" until a department is chosen.
 *
 * FALLS BACK TO THE SAME SENTENCE when the chosen id matches no department we
 * were served — a stale card after a department was deleted. Naming the empty
 * state is better than drawing a faculty we cannot justify.
 */
export function departmentFacultyLine(
  departments: ConsoleDepartment[],
  chosenId: number | null
): string {
  if (chosenId === null) {
    return FACULTY_FOLLOWS_DEPARTMENT
  }

  const chosen = departments.find((department) => department.id === chosenId)
  const faculty = (chosen?.facultyName ?? "").trim()

  return faculty === "" ? FACULTY_FOLLOWS_DEPARTMENT : faculty
}

/**
 * The empty-state sentence when the school has no departments — B107 ruling 1,
 * COMPLETE AGAIN as of B139 §6b.
 *
 * ===================================================================
 * WHY ITS SECOND HALF WAS WITHHELD, AND WHAT CHANGED
 * ===================================================================
 * B107 ruling 1 drew two sentences and marked the second with a ⚠: verify
 * that its destination exists as a console screen, and stop at "yet." if it
 * does not. It did not. Every console nav destination was enumerated — Systems
 * Overview, Institutions, Tickets, Announcements, Billing, My Tasks, Reports,
 * Roles & Permissions, Media library, Audit log, Programmes & lecturers,
 * Settlements & revenue — and there was no screen anywhere that created a
 * faculty or a department. The API had the verbs and `platform:set-structure`
 * could put a whole structure in from a file, but a console command is not a
 * place an operator clicks to, so the half-sentence stayed out rather than
 * sending somebody looking for a screen that was not in the nav.
 *
 * B139 §6b DRAWS THAT SCREEN: Programmes gains a Faculties & departments tab,
 * the second of three, and §6b says in terms that "the programme dialog's
 * refusal now points at this tab". So the destination the sentence names is
 * now one tab away from the dialog the sentence appears in, and the second
 * half is restored — from the canvas, `Programmes.dc.html:219`, character for
 * character.
 *
 * IT NAMES THE TAB AND NOT A NAV ROUTE, which is why it reads "under" rather
 * than "in Programmes →": the operator is already on the Programmes screen
 * when they see this, with the tab in the row above them.
 */
export function noDepartmentsSentence(shortName: string): string {
  const short = shortName.trim() === "" ? "this institution" : shortName.trim()

  return `No departments set up for ${short} yet. Add them under Faculties & departments, then choose one here.`
}

/**
 * The select's border — ruling 1's unset state.
 *
 * WARN WHILE NOTHING IS CHOSEN. A department is what `NO_DEPARTMENT` blocks
 * approval on, so an unset picker is not neutral; it is the open block,
 * coloured like one.
 */
export function departmentBorderTone(chosenId: number | null): string {
  return chosenId === null ? "var(--warn)" : "var(--line-strong)"
}

/**
 * The faculty box's text colour — canvas `:224`,
 * `facC: depOf(p.deptId) ? "var(--txt)" : "var(--txt4)"`.
 *
 * DERIVED FROM THE LINE, not re-derived from the id. The canvas keys the
 * colour off whether the department resolves and the text off the same thing,
 * so the two can only disagree in the one case the canvas does not have: a
 * department that resolves with no faculty. Reading the line back means a
 * fallback sentence is always dimmed and a real faculty never is, whatever
 * produced it.
 */
export function departmentFacultyTone(
  departments: ConsoleDepartment[],
  chosenId: number | null
): string {
  return departmentFacultyLine(departments, chosenId) ===
    FACULTY_FOLLOWS_DEPARTMENT
    ? "var(--txt4)"
    : "var(--txt)"
}

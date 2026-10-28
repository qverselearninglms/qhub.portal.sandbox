/**
 * A SCHOOL'S FACULTIES AND DEPARTMENTS, as the console reads and writes them
 * — B139 §6b's Faculties & departments tab.
 *
 * ONE READ, NESTED. `GET /platform/tenants/{tenant}/structure` answers a list
 * of faculties ordered by name, each carrying the departments that sit in it,
 * ordered by name within. The nesting is the server's and is not flattened at
 * the edge: the Faculties card needs the grouping (a faculty's department
 * count is what withholds its Remove) and the Departments table needs the
 * flat list, so both are derived from the one shape rather than from two
 * reads.
 *
 * THIS IS NOT `ConsoleDepartment`. The programme dialog's picker reads
 * `GET …/departments` — a flat list behind `programmes.read` — while this tab
 * reads `…/structure` behind `infrastructure.read`. Two different grants over
 * two different shapes, which is why they are two different types and two
 * different modules: an operator who can open the programme dialog may not be
 * able to open this tab, and vice versa.
 */

/** One department, as the nested read gives it. */
export type StructureDepartment = {
  id: number
  name: string
  code: string | null
  isActive: boolean
  /**
   * How many programmes sit in this department.
   *
   * IT DOES NOT SUM TO THE SCHOOL'S PROGRAMMES. `programs.department_id` is
   * nullable (a programme may be located by academic unit instead), and the
   * server counts only the rows that name a department.
   */
  programmes: number
}

/**
 * One faculty with what hangs off it.
 *
 * `name` IS STORED WITHOUT THE "Faculty of" PREFIX and §6b adds that on
 * display, so this is the value that goes back on the wire and
 * `facultyDisplayName()` is the only thing that dresses it.
 *
 * `isActive` TRAVELS AND IS NOT DRAWN. The Faculties card has no status
 * column, no toggle and no inactive treatment — §6b gives a faculty one verb,
 * Remove, and the server implements it as a delete for exactly that reason.
 * The flag is kept on the type because the read sends it; inventing a
 * treatment for it here would be drawing a state Design did not.
 */
export type StructureFaculty = {
  id: number
  name: string
  code: string | null
  isActive: boolean
  departments: StructureDepartment[]
}

/**
 * What a department write answers: the read's own department shape plus the
 * faculty it sits in.
 *
 * The extra key is the server's deliberate choice — a write answers in the
 * read's shape so a drawn row can be rendered straight back — and this tab
 * does not use it, because every write invalidates the nested read rather
 * than patching one row. Typed anyway so a caller that wants it is not
 * casting.
 */
export type StructureDepartmentWritten = StructureDepartment & {
  facultyId: number
}

/**
 * THE DEPARTMENTS TABLE'S ROW — `Programmes.dc.html:52`, `stDeps`.
 *
 * Flattened out of the nested read in the server's own order: faculties by
 * name, departments by name inside each. That reproduces the drawn fixture,
 * which is grouped by faculty (`programmes.js:8` — four Science rows, then
 * two Arts, then two Medicine…), and it is what makes the FACULTY column read
 * as a grouping rather than as noise.
 */
export type DepartmentRow = {
  id: number
  name: string
  /** Already dressed with the "Faculty of" prefix — the canvas's `d.fac`. */
  facultyLabel: string
  programmes: number
  isActive: boolean
}

/** What the console sends to create a faculty. */
export type CreateFacultyPayload = {
  name: string
  code: string
}

/** What the console sends to create a department. */
export type CreateDepartmentPayload = {
  facultyId: number
  name: string
  code: string
}

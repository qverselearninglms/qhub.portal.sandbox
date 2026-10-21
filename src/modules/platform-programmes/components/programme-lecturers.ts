import type { DirectoryPerson } from "@/modules/platform-operations/types"

/**
 * The Lecturers tab's load row — `Programmes.dc.html:129-131` for the markup,
 * `:233-234` for the view model.
 *
 * READ FROM THE DIRECTORY, which already serves every figure this row draws:
 * `GET /platform/tenants/{tenant}/directory?kind=lecturers` answers
 * `teachingCount`, `teachingCodes`, `teachingUnits` (S8.12) and `coordinating`,
 * and `designation` was added for this row's sub-line. Nothing here recomputes
 * a figure the server already summed.
 */

/** `:234` — the sub-line under the name: "Senior Lecturer · a.yusuf@unilag.edu.ng". */
export function lecturerSubLine(person: DirectoryPerson): string {
  return [person.designation ?? "", person.email ?? ""]
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .join(" · ")
}

/**
 * `:234` — the DEPARTMENT column, which the canvas composes as
 * `l.faculty + " · " + l.dept`.
 *
 * `affiliation` IS THE DEPARTMENT for a lecturer
 * (`PlatformTenantActionService:223` — `departments.name as affiliation`), so
 * this is faculty then department, in the drawn order. Either can be absent on
 * a lecturer whose department row is gone, and the empty segment drops rather
 * than printing a stray separator — the same filter the rest of this surface
 * uses.
 */
export function lecturerDepartment(person: DirectoryPerson): string {
  return [person.faculty ?? "", person.affiliation ?? ""]
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .join(" · ")
}

/**
 * `:234` — the TEACHING column:
 * `(coord ? "Coordinator of " + coord + " · " : "") + (codes.join(", ") || "Nothing assigned")`.
 *
 * ===================================================================
 * THE CLAUSE NAMES THE PROGRAMMES; THE CANVAS COUNTS THEM
 * ===================================================================
 * `loadOf` returns `coord` as a COUNT, so the canvas renders "Coordinator of
 * 2". Production serves `coordinating` as programme NAMES, and
 * `PlatformTenantActionService:440-457` is explicit that it does so FOR this
 * clause: it concatenates on 0x1F rather than a comma precisely because a
 * programme name can contain a comma and "the drawn 'Coordinator of …' clause
 * would name a programme that does not exist" if it were split wrongly.
 *
 * So the names are what the server intends here, and "Coordinator of B.Sc.
 * Microbiology" is what the clause reads as in English. The count is an
 * artefact of the canvas's fixture having no names to hand.
 *
 * "NOTHING ASSIGNED" IS THE EMPTY CASE and the clause is omitted entirely when
 * they coordinate nothing — `coordinating` is null for that, matching
 * `teachingCodes` beside it.
 */
export function lecturerTeaching(person: DirectoryPerson): string {
  const codes = person.teachingCodes ?? []
  const coordinating = person.coordinating ?? []

  const taught = codes.length > 0 ? codes.join(", ") : "Nothing assigned"

  return coordinating.length > 0
    ? `Coordinator of ${coordinating.join(", ")} · ${taught}`
    : taught
}

/**
 * `:234` — `uTone: ld.units > 18 ? "var(--warn)" : "var(--txt)"`.
 *
 * STRICTLY ABOVE 18, so a lecturer on exactly 18 units is not warned about.
 * The footnote says "Units turn amber above 18 per session" and 18 itself is
 * therefore inside the normal range — an off-by-one here would amber every
 * fully-loaded lecturer in the school.
 */
export const LECTURER_UNIT_CEILING = 18

export function lecturerUnitTone(units: number | null): string {
  return units !== null && units > LECTURER_UNIT_CEILING
    ? "var(--warn)"
    : "var(--txt)"
}

/**
 * The two mono columns, as text.
 *
 * NULL IS NOT ZERO. `teachingCount` and `teachingUnits` are null for a student
 * — the directory serves one shape for both kinds — and a lecturer row should
 * never reach this with nulls. If one does, an em dash says "not answered"
 * rather than claiming the lecturer teaches nothing, which is what "0" would
 * assert.
 */
export function lecturerFigure(value: number | null): string {
  return value === null ? "—" : String(value)
}

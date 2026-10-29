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

/** One run of the sub-line, and whether it is set in mono. */
export type LecturerSubLineSegment = { text: string; mono: boolean }

/**
 * `:234` — the sub-line under the name, as SEGMENTS: "Senior Lecturer ·
 * KASU/SS/0412 · a.yusuf@unilag.edu.ng", with the staff number in mono.
 *
 * SEGMENTS AND NOT ONE STRING, which is the whole reason this changed shape.
 * B109 §1 draws the staff number "as its own mono segment", and a joined
 * string cannot carry which run is mono — the caller would have to split it
 * back apart on " · ", and a designation containing a middle dot would split
 * wrong.
 *
 * THE STAFF NUMBER IS `identifier` ON THE WIRE, not `staffNumber`. The
 * directory's lecturer branch selects `lecturers.staff_number as identifier`
 * because the same branch serves students, whose identifier is a matric
 * number. B109 names the field by what it is; the column it arrives in is
 * what this has to read.
 *
 * NO FALLBACK IS INVENTED. The canvas generates a staff number when its demo
 * row has none (`short + "/SS/" + …`); production must not, and does not need
 * to — B109 §1 keeps the column required, so a lecturer always has one. If it
 * ever arrives empty the segment is dropped, which is what the other two do.
 */
export function lecturerSubLineSegments(
  person: DirectoryPerson
): LecturerSubLineSegment[] {
  return [
    { text: (person.designation ?? "").trim(), mono: false },
    { text: (person.identifier ?? "").trim(), mono: true },
    { text: (person.email ?? "").trim(), mono: false },
  ].filter((segment) => segment.text !== "")
}

/**
 * B144 §B1 — WHERE A CONSOLE OPERATOR ADDS A LECTURER NOW.
 *
 * §B1 withdraws B109 §1 outright: "The console has Add lecturer in the
 * drawer's Lecturers tab (confirmed, as you built). The read-only 'Adding
 * lecturers' card: deleted. Programmes → Lecturers & teaching load: shows
 * assignments only, with a link 'Add a lecturer in the Lecturers tab →'."
 *
 * ===================================================================
 * WHAT WAS DELETED, AND WHY IT EXISTED
 * ===================================================================
 * Two lines and a heading — "Adding lecturers", then a sentence naming the
 * school's own portal ("{short} adds lecturers in its own portal under Staff →
 * Lecturers…") and the canvas's note about staff numbers and designations.
 * B109 §1 had ruled that creating and inviting a lecturer were tenant routes
 * and would stay there, so the card existed to explain an empty column rather
 * than leave it blank. The console can do it now, so the explanation is a lie
 * and the column is gone with it.
 *
 * ===================================================================
 * §B1 GIVES THE WORDS AND NOT THE PLACEMENT
 * ===================================================================
 * It says "a link", not where. The column the card filled is removed, so the
 * only line-level slot on this tab is beside the footnote at the foot of the
 * assignments card (`:131`, "Units turn amber above 18 per session…") — and
 * that is this surface's own shipped treatment for a line of guidance, which
 * is what the sentence is. Reusing it rather than inventing a placement is the
 * same judgement `inviteLecturer.ts` records for its two field labels.
 *
 * ===================================================================
 * IT IS A CONTROL ONLY WHERE THERE IS SOMEWHERE TO GO
 * ===================================================================
 * "The Lecturers tab" is the institution drawer's, and this screen is mounted
 * TWICE: inside that drawer, where the tab is a sibling, and standalone at
 * /platform/programmes, where no drawer is open. In the drawer it is a button
 * that switches tabs. Standalone it is the same sentence as plain text, which
 * still tells an operator where to go — a control that looked pressable and
 * did nothing would be worse than a signpost that reads as one.
 */
export const ADD_A_LECTURER_LINK = "Add a lecturer in the Lecturers tab →"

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

"use client"

import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { errorMessage } from "@/lib/api-error"
import { Modal } from "@/modules/portal/components/Modal"
import { CANCEL } from "@/modules/portal/data/inviteLecturer"
import type { StaffRow } from "@/modules/portal/data/lecturers"
import { courseManagementKeys } from "@/services/courseManagementApi"
import {
  courseOfferingMutationOptions,
  courseOfferingQueryOptions,
} from "@/services/courseOfferingApi"
import { enrollmentsQueryOptions } from "@/services/enrollmentsApi"
import type { Course } from "@/modules/portal/seed"
import type {
  AssignLecturerPayload,
  CourseOffering,
  CourseOfferingStatus,
} from "@/types/school"

/**
 * Assigning a lecturer to a course, from the admin's own catalogue row.
 *
 * README45:1555-1556 (bundle 67 ruling 42, closing D-23/D9b): "Assign
 * lecturer: control on the course row (admin), modal = lecturer picker +
 * offering." That is the whole of the drawing — a control label and the two
 * things the modal picks between — so nothing else here is copy. The title is
 * the ruled label itself; the course is named with the catalogue row's own two
 * cells rather than with a sentence about them; the refusal is the server's
 * words.
 *
 * The teaching assignment is what every other lecturer-facing read in this
 * portal keys on (the authorable-courses list and the gradebook's course
 * aggregate are both course_offering_lecturers), so this modal is where a
 * lecturer's courses actually come from. It is also why the empty state on the
 * other side of it can say what it says — "your admin assigns them from the
 * catalogue" (README45:1556-1557) is only true once the admin has somewhere to
 * do it.
 */

/**
 * The ruled control label (README45:1555), used three times: the catalogue
 * row's action, this dialog's name, and its submit.
 *
 * One constant rather than three literals, because the ruling names ONE
 * string. A submit that said something else would be copy nobody drew.
 */
export const ASSIGN_LECTURER = "Assign lecturer"

/**
 * The two field labels.
 *
 * "Lecturer" is the catalogue's own column header for this fact
 * (CourseCatalogue.tsx's LECTURER cell), in the sentence case this modal's
 * sibling uses for its labels ("Department"). "Offering" is the ruling's own
 * noun for the second pick. Neither is invented: no label for either is drawn.
 */
export const LECTURER_LABEL = "Lecturer"
export const OFFERING_LABEL = "Offering"

/**
 * The shipped placeholder for searching this institution's teaching staff
 * (TeachingStaff.tsx:121), reused rather than reworded — it is the same list,
 * searched the same way.
 */
export const LECTURER_SEARCH_PLACEHOLDER = "Search name, department…"

/**
 * The catalogue's own in-flight line (CourseCatalogue.tsx:354), reused for the
 * offerings read.
 *
 * Without it an unanswered read draws the empty picker, which now says
 * NO_OFFERINGS in so many words — the same false-empty the lecturer catalogue
 * was just corrected for, except stated. A read in flight and a course with
 * nothing to teach on this term are different facts and only one of them is
 * true here.
 */
export const LOADING = "Loading…"

/**
 * A course in this institution's catalogue that is not being offered this
 * term.
 *
 * Not authored here: it is the line this product already ships for exactly
 * this fact (OfferingsManager.tsx:256), lifted character for character.
 * Ruling 42 names the control and the two picks and no string for this, and
 * the canvas draws none, so precedence lands on tier 3 — a shipped string on
 * the same fact — rather than on a sentence nobody wrote.
 *
 * It has to be said. The picker reads only the running term (see the read
 * below), and the catalogue fills from bulk import, so a course that has never
 * been offered — or that is not offered THIS term — is an ordinary row. Drawn
 * as an empty chip row it is a modal that looks half-finished, with a submit
 * that can never enable and nothing that says why.
 */
export const NO_OFFERINGS = "No offerings yet"

/**
 * The four offering statuses, in the words this repo already renders them in
 * (OfferingsManager.tsx:70-73, `statusBadge`). Shown on the chip because a
 * course with more than one offering has nothing else to tell them apart: the
 * list endpoint serialises the session and semester as bare ids and names
 * neither, so the alternative would be a label invented for a number.
 */
export const OFFERING_STATUS: Record<CourseOfferingStatus, string> = {
  PLANNED: "Planned",
  OPEN: "Open",
  CLOSED: "Closed",
  CANCELLED: "Cancelled",
}

/**
 * What a refusal says when the server sent no words of its own.
 *
 * Not written here: it is the line this product already ships for exactly this
 * case (lib/auth/recovery.ts:35's FAILED), lifted character for character.
 * "Nothing changed" is true of a refused assignment — the POST is the only
 * write — and true of a refused read.
 */
export const ASSIGN_FAILED =
  "Something went wrong on our side — nothing changed. Try again."

/**
 * The offerings of ONE course, oldest first.
 *
 * GET /courses/offerings answers for every course; the row the control was
 * pressed in is one course, so the picker is narrowed to that course's own
 * offerings and never offers another course's. The TERM is narrowed in the
 * read itself rather than here — see the semester query in the component.
 *
 * Matched on the code because that is the identity the catalogue row carries —
 * the table's row model (seed's Course) keeps no course id.
 */
export function offeringsForCourse(
  offerings: readonly CourseOffering[],
  code: string
): CourseOffering[] {
  return offerings
    .filter((o) => o.course_code === code)
    .slice()
    .sort((a, b) => a.id - b.id)
}

/**
 * What the offering picker is allowed to claim right now.
 *
 * Three states, not two: an unanswered read is not an answer, and a refused
 * one is not an empty list. Only "ready" may draw the chips, and only "ready"
 * may say NO_OFFERINGS — which is the same distinction said the other way
 * round, because that line is a claim about the term and a read still going
 * has not earned it.
 *
 * TWO reads answer into this, not one: the picker is scoped to the running
 * term, so the term's own read is in flight first and its refusal (the
 * 404 when nothing is active) is a refusal of the picker. The caller folds
 * both in — pending if either is, refused if either refused.
 */
export function offeringPickerState(
  pending: boolean,
  error: unknown
): "loading" | "refused" | "ready" {
  if (error !== null && error !== undefined) return "refused"
  return pending ? "loading" : "ready"
}

/**
 * The offering picked before anybody picks one: the only one there is.
 *
 * A course almost always has a single offering, and a picker with one option
 * is a question with one answer. With two or more, nothing is chosen — the
 * admin says which, because the wrong one teaches nobody.
 */
export function preselectedOffering(
  offerings: readonly CourseOffering[]
): number | null {
  return offerings.length === 1 ? (offerings[0]?.id ?? null) : null
}

/**
 * The lecturer chips, on the department picker's drawn shape (IP:3037, and
 * `departmentPicker` at inviteLecturer.ts:355 which already ships it): the
 * search box appears once the list is longer than eight, and at most eight
 * chips are ever shown.
 *
 * Its filter is the staff table's, not the department picker's — name,
 * department and email, exactly as TeachingStaff.tsx:80-82 searches the same
 * rows — so two lecturers with one name are still reachable by address.
 */
export function lecturerPicker(
  all: readonly StaffRow[],
  query: string
): { searchable: boolean; shown: StaffRow[] } {
  const q = query.trim().toLowerCase()

  return {
    searchable: all.length > 8,
    shown: all
      .filter(
        (l) =>
          q === "" || `${l.name} ${l.dept} ${l.email}`.toLowerCase().includes(q)
      )
      .slice(0, 8),
  }
}

/**
 * The body of the POST.
 *
 * `role: "primary"` is stated rather than left to the client's default: the
 * ruling's modal picks a lecturer and an offering and nothing else, so the
 * role this assignment carries is a decision made here, once, and visible.
 * The other roles the API takes have no drawn control and are not offered.
 */
export function assignPayload(
  offeringId: number,
  lecturerId: number
): AssignLecturerPayload {
  return {
    offering_id: offeringId,
    lecturer_id: lecturerId,
    role: "primary",
  }
}

/** Both picks made, and no request already out. */
export function assignReady(
  offeringId: number | null,
  lecturerId: number | null,
  pending: boolean
): boolean {
  return offeringId !== null && lecturerId !== null && !pending
}

export function AssignLecturer({
  course,
  lecturers,
  onClose,
}: {
  /** The catalogue row the control was pressed in. */
  course: Course
  /**
   * The staff list the Lecturers screen already holds — mergeStaffRows of the
   * rows invited in this session and the API's page — passed in rather than
   * read again, so the modal cannot disagree with the table about who works
   * here.
   */
  lecturers: StaffRow[]
  onClose: () => void
}) {
  const qc = useQueryClient()

  const [lecturerId, setLecturerId] = useState<number | null>(null)
  const [query, setQuery] = useState("")
  const [refusal, setRefusal] = useState<string | null>(null)
  const [picked, setPicked] = useState<number | null>(null)

  /**
   * The term the institution is in, which the picker is scoped to.
   *
   * Not a refinement: the catalogue cell this modal exists to change is
   * term-scoped at the source. CourseCatalogueAggregates::lecturerNames joins
   * `o.semester_id = <the semester with is_active>`, so an assignment made
   * against any other term comes back 201, closes the modal, refetches the
   * courses — and redraws the LECTURER cell identically. The admin would have
   * no way to tell it landed, and the chip (a status and a bare id) gives them
   * nothing to avoid it with, because the list endpoint serialises session and
   * semester as ids and names neither.
   *
   * Narrowed in the READ rather than filtered afterwards, so the offering that
   * cannot show its result is never offered in the first place. The same
   * wrapper the student hub already uses for the same fact.
   */
  const activeSemesterQuery = useQuery(enrollmentsQueryOptions.activeSemester())

  const semesterId = activeSemesterQuery.data?.id ?? null

  const offeringsQuery = useQuery({
    ...courseOfferingQueryOptions.list(
      semesterId === null ? undefined : { semesterId }
    ),
    enabled: semesterId !== null,
  })

  // Pending if either read is; refused if either refused, in whichever
  // server's words came back. An unanswered TERM is not an empty picker.
  const readError = activeSemesterQuery.error ?? offeringsQuery.error

  const state = offeringPickerState(
    activeSemesterQuery.isPending || offeringsQuery.isPending,
    readError
  )

  // Only a "ready" picker has offerings at all. Held this way rather than read
  // straight off the query because a disabled query still answers from
  // whatever the unscoped key holds — six other dialogs read it — and a chip
  // from that cache would be selectable through `preselectedOffering` while
  // the picker is still saying LOADING.
  const offerings =
    state === "ready"
      ? offeringsForCourse(offeringsQuery.data?.data ?? [], course.code)
      : []

  // The chosen offering, or the only one there is. Held this way rather than
  // written into state on arrival because the list lands after the modal does.
  const offeringId = picked ?? preselectedOffering(offerings)

  const picker = lecturerPicker(lecturers, query)

  const assign = useMutation({
    ...courseOfferingMutationOptions.assignLecturer(),
    onSuccess: () => {
      // The LECTURER cell is the catalogue list's own `lecturer` field
      // (courses.ts:29), so the row redraws from the server's answer rather
      // than from what was just submitted — the assignment is what the admin
      // sees, not the request.
      void qc.invalidateQueries({ queryKey: courseManagementKeys.courses.all })
      onClose()
    },
    // Inline, in the server's words. Bundle 67 ruling 42 puts row refusals on
    // an "inline neg line" rather than in the bell, and this is the same
    // refusal: a lecturer already on this offering comes back as a 4xx with a
    // sentence that says so, and a toast would take that sentence away from
    // the picker that caused it.
    onError: (error) => setRefusal(errorMessage(error, ASSIGN_FAILED)),
  })

  const ready = assignReady(offeringId, lecturerId, assign.isPending)

  const send = () => {
    if (offeringId === null || lecturerId === null || assign.isPending) return

    setRefusal(null)
    assign.mutate(assignPayload(offeringId, lecturerId))
  }

  return (
    <Modal onClose={onClose} width={480} label={ASSIGN_LECTURER}>
      <div style={{ fontSize: 17, fontWeight: 600 }}>{ASSIGN_LECTURER}</div>
      {/*
        Which course this is, said with the row's own two cells and the
        product's middle dot — not a sentence about them. The modal opens from
        one row and has to name it; nothing is drawn that does.
      */}
      <div
        style={{ fontSize: 12.5, color: "var(--txt3)", margin: "4px 0 18px" }}
      >
        <span className="portal-mono" style={{ fontSize: 11.5 }}>
          {course.code}
        </span>
        {` · ${course.title}`}
      </div>

      <Label>{LECTURER_LABEL}</Label>
      {picker.searchable && (
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={LECTURER_SEARCH_PLACEHOLDER}
          style={{
            ...FIELD,
            padding: "9px 13px",
            fontSize: 12.5,
            marginBottom: 8,
          }}
        />
      )}
      <div
        style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 }}
      >
        {picker.shown.map((l) => {
          const on = lecturerId === l.id

          return (
            <button
              key={l.id}
              type="button"
              onClick={() => {
                setLecturerId(l.id)
                setRefusal(null)
              }}
              style={chipStyle(on)}
            >
              {l.name}
            </button>
          )
        })}
      </div>

      <Label>{OFFERING_LABEL}</Label>
      {state === "loading" && (
        <div style={{ fontSize: 12.5, color: "var(--txt4)", marginBottom: 16 }}>
          {LOADING}
        </div>
      )}
      {state === "refused" && (
        <div style={{ fontSize: 12, color: "var(--neg)", marginBottom: 16 }}>
          {errorMessage(readError, ASSIGN_FAILED)}
        </div>
      )}
      {/*
        Answered, and the answer is that this course is not being offered this
        term. Said in the same line treatment LOADING uses, because it is the
        same slot answering — an empty chip row would leave the label standing
        over nothing and the submit disabled with no reason given.
      */}
      {state === "ready" && offerings.length === 0 && (
        <div style={{ fontSize: 12.5, color: "var(--txt4)", marginBottom: 16 }}>
          {NO_OFFERINGS}
        </div>
      )}
      {state === "ready" && offerings.length > 0 && (
        <div
          style={{
            display: "flex",
            gap: 6,
            flexWrap: "wrap",
            marginBottom: 16,
          }}
        >
          {offerings.map((o) => {
            const on = offeringId === o.id

            return (
              <button
                key={o.id}
                type="button"
                onClick={() => {
                  setPicked(o.id)
                  setRefusal(null)
                }}
                style={chipStyle(on)}
              >
                {OFFERING_STATUS[o.status]}
                {" · "}
                <span className="portal-mono">{o.id}</span>
              </button>
            )
          })}
        </div>
      )}

      {refusal !== null && (
        <div style={{ fontSize: 12, color: "var(--neg)", marginBottom: 12 }}>
          {refusal}
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <button
          type="button"
          onClick={onClose}
          style={{
            fontSize: 13,
            color: "var(--txt2)",
            padding: "10px 6px",
            cursor: "pointer",
            border: "none",
            background: "transparent",
            fontFamily: "inherit",
          }}
        >
          {CANCEL}
        </button>
        <button
          type="button"
          disabled={!ready}
          onClick={send}
          style={{
            marginLeft: "auto",
            background: ready ? "var(--accent)" : "var(--line-strong)",
            color: ready ? "#fff" : "var(--txt4)",
            fontSize: 13,
            fontWeight: 500,
            padding: "11px 20px",
            borderRadius: 11,
            cursor: ready ? "pointer" : "default",
            border: "none",
            fontFamily: "inherit",
          }}
        >
          {ASSIGN_LECTURER}
        </button>
      </div>
    </Modal>
  )
}

/** The drawn chip, selected and not (IP:3037's `chip(...)`). */
function chipStyle(on: boolean): React.CSSProperties {
  return {
    fontSize: 12,
    fontWeight: 500,
    padding: "7px 12px",
    borderRadius: 9,
    cursor: "pointer",
    color: on ? "var(--accent)" : "var(--txt2)",
    background: on ? "var(--accent-soft)" : "transparent",
    border: `1px solid ${on ? "var(--accent-brd)" : "var(--line-strong)"}`,
    fontFamily: "inherit",
  }
}

/** The sibling modal's field chrome, shared rather than re-styled. */
const FIELD: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 10,
  padding: "10px 13px",
  fontSize: 13,
  color: "var(--txt)",
  fontFamily: "inherit",
  // No inline `outline`: the ruled ring — "2px accent outline, 2px offset"
  // (bundle 65 ruling #8, README:1418-1419) — is a stylesheet rule in
  // portal-tokens.css, and an inline outline beats it outright.
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 12, color: "var(--txt3)", marginBottom: 6 }}>
      {children}
    </div>
  )
}

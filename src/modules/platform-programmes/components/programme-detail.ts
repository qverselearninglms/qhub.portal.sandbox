import { programmeCategoryLabel } from "@/modules/platform-programmes/components/programme-list"
import type {
  Programme,
  ProgrammeApproval,
  ProgrammeStatus,
} from "@/modules/platform-programmes/types"

/**
 * What the record card SAYS and OFFERS about a programme's status —
 * `Programmes.dc.html:187-205`.
 *
 * The server serves codes and `canApprove`; every sentence below is the
 * canvas's own, because "codes, not sentences" puts the words here. Kept out
 * of the component so the copy can be asserted without a DOM.
 */

/**
 * `p.note` (`:205`) — the one-line explanation under the record, per status.
 *
 * ALL FOUR DRAWN BRANCHES VERBATIM, plus a fifth that deliberately says
 * nothing (see the ARCHIVED arm). The OPEN sentence names the faculty and the
 * type because it is telling the operator WHERE the programme now appears;
 * the other three name nothing because there is nowhere yet.
 *
 * THE FACULTY SEGMENT DROPS WHEN NULL, as it does in the row sub-line and for
 * the same reason — the institution's own wizard sets no department, so the
 * derived faculty is usually absent, and a blind join would read "for  ·
 * Degree students".
 */
export function programmeStatusNote(programme: Programme): string {
  if (programme.status === "OPEN") {
    const audience = [
      programme.facultyName ?? "",
      programmeCategoryLabel(programme.programCategory),
    ]
      .map((part) => part.trim())
      .filter((part) => part !== "")
      .join(" · ")

    return `Open — shown on the registration form for ${audience} students, and priceable in Fees & contract.`
  }

  if (programme.status === "CLOSED") {
    return "Closed — existing students continue; new registrations can't choose it."
  }

  if (programme.status === "APPROVED") {
    return "Approved — not yet on the registration form."
  }

  /**
   * ARCHIVED HAS NO DRAWN SENTENCE, and an empty note is the only honest
   * answer to that.
   *
   * B107 ruling 11 makes archived programmes read-only and hidden from the
   * registration form and fee rules, but the canvas's note is a four-arm
   * ternary ending in the DRAFT sentence — there is no fifth arm anywhere, and
   * "read-only" exists only in the ruling's prose. Writing a sentence here
   * would be improvising copy.
   *
   * So the note is absent, which the surface already draws correctly (the span
   * renders empty), and it is NOT the DRAFT sentence — which is exactly what
   * the fallback below would have made it. Requested of Design; until then an
   * archived programme says nothing rather than something untrue.
   */
  if (programme.status === "ARCHIVED") {
    return ""
  }

  return "Draft — only Qverse staff see it."
}

/** `p.delOn` (`:203`) — only a draft offers the delete. */
export function canDeleteProgramme(status: ProgrammeStatus): boolean {
  return status === "DRAFT"
}

export type ProgrammeAction = {
  label: string
  to: ProgrammeStatus
  primary: boolean
  /** Whether the checklist stands between the press and the move. */
  gated: boolean
}

/**
 * `acts` (`:192-195`) — the lifecycle buttons this status offers.
 *
 * ===================================================================
 * TWO BUTTONS MOVE TO OPEN AND ONLY ONE OF THEM IS GATED
 * ===================================================================
 * "Open for enrolment" (APPROVED → OPEN) is gated on the checklist;
 * "Reopen enrolment" (CLOSED → OPEN) is not. The server keys its
 * `GATED_EDGES` by EDGE rather than by target for exactly this reason, and
 * records that keying by target refused every reopen of a programme that had
 * since started blocking. `gated` is therefore a property of the ACTION, not
 * of its destination — a surface that derived it from `to` would grey out a
 * button the API accepts.
 */
export function programmeActions(status: ProgrammeStatus): ProgrammeAction[] {
  if (status === "DRAFT") {
    return [{ label: "Approve", to: "APPROVED", primary: true, gated: true }]
  }

  if (status === "APPROVED") {
    return [
      { label: "Back to draft", to: "DRAFT", primary: false, gated: false },
      {
        label: "Open for enrolment",
        to: "OPEN",
        primary: true,
        gated: true,
      },
    ]
  }

  if (status === "OPEN") {
    return [
      { label: "Close enrolment", to: "CLOSED", primary: false, gated: false },
    ]
  }

  if (status === "CLOSED") {
    return [
      { label: "Reopen enrolment", to: "OPEN", primary: true, gated: false },
    ]
  }

  /**
   * AN ARCHIVED PROGRAMME OFFERS NOTHING YET, and this arm is the whole point
   * of widening the union before the API does.
   *
   * The fallback this replaces returned the CLOSED actions — so the moment the
   * API began answering ARCHIVED, the card would have drawn "Reopen enrolment"
   * on an archived programme and the API would have refused the press with a
   * 409. A button that cannot work is worse than no button.
   *
   * B107 ruling 11 gives ARCHIVED two verbs — Archive offered on CLOSED, and
   * "Restore to closed" returning from ARCHIVED — and both arrive with the API
   * that can perform them. Until then this is empty on purpose.
   */
  return []
}

/**
 * The checklist's codes, as the canvas words them (`:187-188`).
 *
 * COURSES_WITHOUT_LECTURER IS PLURAL-AWARE and carries its count from the
 * server for that reason. The other four are fixed sentences.
 */
export function programmeIssueLine(issue: {
  code: string
  count?: number
}): string {
  switch (issue.code) {
    case "NO_DEPARTMENT":
      return "Choose a department."
    case "NO_COORDINATOR":
      return "Assign a programme coordinator."
    case "NO_FIRST_LEVEL_COURSE":
      return "Add at least one 100 Level course."
    case "DUPLICATE_NAME":
      return "Another programme has this name."
    case "COURSES_WITHOUT_LECTURER": {
      const n = issue.count ?? 0
      return `${n} course${n > 1 ? "s have" : " has"} no lecturer.`
    }
    default:
      return issue.code
  }
}

/**
 * Every issue, blocks first, as the drawn panel lists them (`:68`).
 *
 * THE WARNING IS DRAWN AND STOPS NOTHING. The canvas builds one `issues`
 * array and then filters the lecturer line out of `blocking`; the server has
 * already made that split into `blocks` and `warns`, so the order is restored
 * here rather than the filter being re-derived from the wording.
 */
export function programmeIssueLines(approval?: ProgrammeApproval): string[] {
  if (approval === undefined) {
    return []
  }

  return [...approval.blocks, ...approval.warns].map(programmeIssueLine)
}

/**
 * `"Fix: " + blocking[0]` (`:192`) — what a gated press says when the
 * checklist refuses it, or null when nothing is in the way.
 *
 * THE FIRST BLOCK ONLY, which is the canvas's choice: the panel above already
 * lists them all, and a toast that repeated the list would be the same text
 * twice on one screen.
 *
 * READ FROM `blocks` AND NEVER FROM THE RENDERED LINES, so the lecturer
 * warning can never become the thing an operator is told to fix.
 */
export function programmeBlockToast(
  approval?: ProgrammeApproval
): string | null {
  const first = approval?.blocks[0]

  return first === undefined ? null : `Fix: ${programmeIssueLine(first)}`
}

/**
 * `lecOpts` (`:182`) — "Dr. Amina Yusuf · Microbiology".
 *
 * NAME AND DEPARTMENT, which is what the drawn coordinator select offers. The
 * directory's `affiliation` IS the department for a lecturer
 * (`PlatformTenantActionService:223` — `departments.name as affiliation`), so
 * this is the drawn label and not a reinterpretation of it.
 *
 * THE DEPARTMENT DROPS WHEN ABSENT, as every other ·-joined line on this
 * surface does: a lecturer whose department row is missing would otherwise
 * read "Dr. Amina Yusuf · " with a trailing separator.
 *
 * THE RANK IS NOT IN IT, though the directory now serves it. The drawn label
 * is name and department; the rank belongs to the load row's sub-line
 * (`:234`), where it is drawn. Putting it here too would be a third reading of
 * a control the canvas already specifies.
 */
export function coordinatorOptionLabel(lecturer: {
  name: string
  affiliation: string | null
}): string {
  const name = lecturer.name.trim() === "" ? "Unnamed lecturer" : lecturer.name

  return [name, (lecturer.affiliation ?? "").trim()]
    .filter((part) => part !== "")
    .join(" · ")
}

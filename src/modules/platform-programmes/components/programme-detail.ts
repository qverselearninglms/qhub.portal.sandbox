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
   * ARCHIVED'S SENTENCE, ruled by B108 §3.
   *
   * It was deliberately EMPTY before: B107 ruling 11 described an archived
   * programme in prose but the canvas's note was a four-arm ternary with no
   * fifth arm, so writing one would have been improvising copy. B108 supplies
   * it, and it is the only arm here whose words came from a ruling rather than
   * from the canvas's own markup.
   */
  if (programme.status === "ARCHIVED") {
    return "Archived — hidden from the registration form and fee rules, and read-only. Restore it to make changes."
  }

  return "Draft — only Qverse staff see it."
}

/** `p.delOn` (`:203`) — only a draft offers the delete. */
/**
 * The delete-draft confirm's body — B144 §G9, verbatim.
 *
 * NO INTERPOLATION, which is the change: the shipped body opened with the
 * programme's name ("{name} will be removed from this institution. A draft
 * nothing references can be deleted; this cannot be undone.") and §G9 moves
 * the name to the TITLE, where an operator with two drafts open reads it
 * first.
 *
 * AND IT STATES THE FACT RATHER THAN THE RULE. "A draft nothing references
 * can be deleted" describes the policy; "no student or course uses it" is
 * what is true of the one on screen, which is what somebody deciding needs.
 */
export const DELETE_DRAFT_BODY =
  "It's a draft, so no student or course uses it. This can't be undone."

export function canDeleteProgramme(status: ProgrammeStatus): boolean {
  return status === "DRAFT"
}

export type ProgrammeAction = {
  label: string
  to: ProgrammeStatus
  primary: boolean
  /** Whether the checklist stands between the press and the move. */
  gated: boolean
  /**
   * The success toast this particular button reports, when the generic
   * "{name} → {status}." will not do — B108 §3.
   *
   * ON THE ACTION AND NOT DERIVED FROM `to`, because two edges share a
   * target: ARCHIVED → CLOSED and OPEN → CLOSED both land on CLOSED, and only
   * one of them is a restore. The handler receives the target, and the
   * programme's own status is live query data the move itself invalidates —
   * so reading it after the fact is a race. Carrying the sentence on the
   * button is the same shape `gated` already uses, and for the same reason:
   * it is a property of the ACTION, not of its destination.
   */
  said?: string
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
    /* Canvas order: Archive first, "Reopen enrolment" primary. */
    return [
      {
        label: "Archive",
        to: "ARCHIVED",
        primary: false,
        gated: false,
        said: "archived",
      },
      { label: "Reopen enrolment", to: "OPEN", primary: true, gated: false },
    ]
  }

  /**
   * ARCHIVED OFFERS THE ONE WAY BACK — B107 ruling 11, drawn now that the API
   * can perform it.
   *
   * This arm was empty on purpose and said so: the two verbs were to "arrive
   * with the API that can perform them", and `Program::stateTransitions()`
   * now carries `CLOSED => [OPEN, ARCHIVED]` and `ARCHIVED => [CLOSED]`, so
   * the condition that comment named is met. The fallback it replaced
   * returned the CLOSED actions, which would have drawn "Reopen enrolment" on
   * an archived programme for the API to refuse with a 409.
   *
   * NOT GATED. The checklist guards an approval and an opening; a restore
   * returns a record to the state it was archived from, and gating it would
   * trap a programme that had since started blocking — the same trap the
   * server's by-edge keying avoids for a reopen.
   */
  return [
    {
      label: "Restore to closed",
      to: "CLOSED",
      primary: false,
      gated: false,
      said: "restored to closed",
    },
  ]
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

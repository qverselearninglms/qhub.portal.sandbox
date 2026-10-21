import { describe, expect, it } from "vitest"

import {
  canDeleteProgramme,
  programmeActions,
  programmeBlockToast,
  programmeIssueLine,
  programmeIssueLines,
  coordinatorOptionLabel,
  programmeStatusNote,
} from "@/modules/platform-programmes/components/programme-detail"
import type { Programme } from "@/modules/platform-programmes/types"
import { PROGRAMME_STATUSES } from "@/modules/platform-programmes/types"

const aProgramme = (over: Partial<Programme> = {}): Programme =>
  ({
    id: 1,
    name: "B.Sc. Microbiology",
    code: "MCB",
    status: "DRAFT",
    departmentName: "Microbiology",
    facultyName: "Science",
    programCategory: "DEGREE",
    durationYears: 4,
    ...over,
  }) as Programme

describe("the record's status note", () => {
  it("explains a draft", () => {
    expect(programmeStatusNote(aProgramme({ status: "DRAFT" }))).toBe(
      "Draft — only Qverse staff see it."
    )
  })

  it("explains an approved programme", () => {
    expect(programmeStatusNote(aProgramme({ status: "APPROVED" }))).toBe(
      "Approved — not yet on the registration form."
    )
  })

  it("names the audience once open", () => {
    expect(programmeStatusNote(aProgramme({ status: "OPEN" }))).toBe(
      "Open — shown on the registration form for Science · Degree students, and priceable in Fees & contract."
    )
  })

  it("explains a closed programme", () => {
    expect(programmeStatusNote(aProgramme({ status: "CLOSED" }))).toBe(
      "Closed — existing students continue; new registrations can't choose it."
    )
  })

  /**
   * THE COMMON PRODUCTION CASE, again: no faculty. A blind join reads
   * "for  · Degree students" with a doubled separator inside a sentence.
   */
  it("drops a null faculty from the audience", () => {
    const note = programmeStatusNote(
      aProgramme({ status: "OPEN", facultyName: null })
    )

    expect(note).toBe(
      "Open — shown on the registration form for Degree students, and priceable in Fees & contract."
    )
    expect(note).not.toContain(" ·  ")
  })

  /** The note uses the type's LABEL, never the shouted key. */
  it("labels the type rather than printing the key", () => {
    const note = programmeStatusNote(
      aProgramme({ status: "OPEN", programCategory: "SECONDARY_SCHOOL" })
    )

    expect(note).toContain("Secondary school students")
    expect(note).not.toContain("SECONDARY_SCHOOL")
  })

  /**
   * THE FOUR DRAWN STATUSES EACH ANSWER A SENTENCE, and ARCHIVED deliberately
   * does not.
   *
   * This read "every status" until B107 added a fifth. The canvas's note is a
   * four-arm ternary with no ARCHIVED arm anywhere, and its read-only state
   * exists only in the ruling's prose — so a sentence here would be improvised
   * copy. The empty string is asserted rather than tolerated, because the
   * fallback it replaced returned the DRAFT sentence: an archived programme
   * would have claimed only Qverse staff could see it.
   */
  it("says something for every drawn status", () => {
    for (const status of ["DRAFT", "APPROVED", "OPEN", "CLOSED"] as const) {
      expect(programmeStatusNote(aProgramme({ status }))).not.toBe("")
    }
  })

  /**
   * WAS "says nothing for an archived programme" — B108 §3 supplies the
   * sentence that was deliberately missing. The half that still has to hold is
   * that it is NOT the draft fallback, which is what the old four-arm
   * ternary's default would have made it.
   */
  it("words an archived programme, and not with the draft sentence", () => {
    const note = programmeStatusNote(aProgramme({ status: "ARCHIVED" }))

    expect(note).toBe(
      "Archived — hidden from the registration form and fee rules, and read-only. Restore it to make changes."
    )
    expect(note).not.toContain("Draft")
  })
})

describe("the delete affordance", () => {
  it("is offered on a draft only", () => {
    expect(canDeleteProgramme("DRAFT")).toBe(true)
    expect(canDeleteProgramme("APPROVED")).toBe(false)
    expect(canDeleteProgramme("OPEN")).toBe(false)
    expect(canDeleteProgramme("CLOSED")).toBe(false)
  })
})

describe("the lifecycle actions", () => {
  it("offers Approve on a draft", () => {
    expect(programmeActions("DRAFT").map((a) => a.label)).toEqual(["Approve"])
  })

  it("offers both ways out of approved, in the drawn order", () => {
    expect(programmeActions("APPROVED").map((a) => a.label)).toEqual([
      "Back to draft",
      "Open for enrolment",
    ])
  })

  it("offers Close on an open programme", () => {
    expect(programmeActions("OPEN").map((a) => a.label)).toEqual([
      "Close enrolment",
    ])
  })

  /**
   * B108 §3 — Archive joins Reopen on a closed programme, in the canvas's
   * order, with Reopen still the emphasised one.
   */
  it("offers Archive and Reopen on a closed one, Reopen emphasised", () => {
    expect(programmeActions("CLOSED").map((a) => a.label)).toEqual([
      "Archive",
      "Reopen enrolment",
    ])
    expect(programmeActions("CLOSED").find((a) => a.primary)?.label).toBe(
      "Reopen enrolment"
    )
  })

  /**
   * NEITHER IS GATED. The checklist guards an approval and an opening; an
   * archive and a reopen both act on a record that has already been approved
   * once, and gating them would trap a programme that had since started
   * blocking.
   */
  it("gates neither of the closed programme's moves", () => {
    expect(programmeActions("CLOSED").every((a) => !a.gated)).toBe(true)
  })

  /**
   * THE ONE THAT MATTERS, and the one the server got wrong first.
   *
   * Both of these move a programme to OPEN. "Open for enrolment" is gated on
   * the checklist; "Reopen enrolment" is not. A surface that derived `gated`
   * from the destination would grey out a reopen the API accepts — which is
   * exactly the bug GATED_EDGES was re-keyed to fix.
   */
  it("gates the open but not the reopen, though both target OPEN", () => {
    const open = programmeActions("APPROVED").find((a) => a.to === "OPEN")
    const reopen = programmeActions("CLOSED").find((a) => a.to === "OPEN")

    expect(open?.to).toBe(reopen?.to)
    expect(open?.gated).toBe(true)
    expect(reopen?.gated).toBe(false)
  })

  /** Approve is the other gated edge; back-to-draft and close are free. */
  it("gates exactly the two edges the server gates", () => {
    const gated = PROGRAMME_STATUSES.flatMap((status) =>
      programmeActions(status)
        .filter((a) => a.gated)
        .map((a) => `${status}->${a.to}`)
    )

    expect(gated).toEqual(["DRAFT->APPROVED", "APPROVED->OPEN"])
  })

  /**
   * NEVER MORE THAN ONE PRIMARY, and on an OPEN programme, none.
   *
   * "Close enrolment" is the only lifecycle button the canvas draws WITHOUT
   * the primary flag (`:194`) — closing a programme that is taking students is
   * deliberately un-emphasised, where approving, opening and reopening are all
   * drawn as the obvious next step. Asserting "exactly one everywhere" is what
   * this test said first, and it was wrong about the screen.
   */
  it("emphasises at most one action, and emphasises none on an open one", () => {
    for (const status of PROGRAMME_STATUSES) {
      expect(
        programmeActions(status).filter((a) => a.primary).length
      ).toBeLessThanOrEqual(1)
    }

    expect(programmeActions("OPEN").every((a) => !a.primary)).toBe(true)
    expect(programmeActions("DRAFT").filter((a) => a.primary)).toHaveLength(1)
    expect(programmeActions("APPROVED").filter((a) => a.primary)).toHaveLength(
      1
    )
    expect(programmeActions("CLOSED").filter((a) => a.primary)).toHaveLength(1)
  })

  /**
   * AN ARCHIVED PROGRAMME OFFERS NO LIFECYCLE BUTTON.
   *
   * The arm this pins replaced a fallback that returned the CLOSED actions, so
   * the moment the API answers ARCHIVED the card would have drawn "Reopen
   * enrolment" on an archived programme and the API would have 409'd the
   * press. B107 gives ARCHIVED a Restore verb; it arrives with the API that can
   * perform it.
   */
  /**
   * WAS "offers nothing on an archived programme" — that arm was empty on
   * purpose until the API could perform the move, and
   * `Program::stateTransitions()` now carries `ARCHIVED => [CLOSED]`.
   */
  it("offers the one way back from an archived programme", () => {
    expect(programmeActions("ARCHIVED").map((a) => a.label)).toEqual([
      "Restore to closed",
    ])
    expect(programmeActions("ARCHIVED")[0]?.to).toBe("CLOSED")
    expect(programmeActions("ARCHIVED")[0]?.gated).toBe(false)
  })

  /**
   * THE TWO EDGES THAT SHARE A TARGET, which is why the toast rides on the
   * action. ARCHIVED → CLOSED is a restore and OPEN → CLOSED is a close; a
   * sentence derived from `to` could not tell them apart.
   */
  it("carries its own sentence only where the target is ambiguous", () => {
    expect(programmeActions("ARCHIVED")[0]?.said).toBe("restored to closed")
    expect(
      programmeActions("CLOSED").find((a) => a.label === "Archive")?.said
    ).toBe("archived")

    /* The unambiguous ones say nothing and fall back to "{name} → {status}." */
    expect(programmeActions("OPEN")[0]?.said).toBeUndefined()
    expect(
      programmeActions("CLOSED").find((a) => a.label === "Reopen enrolment")
        ?.said
    ).toBeUndefined()
    expect(programmeActions("DRAFT")[0]?.said).toBeUndefined()
  })

  /**
   * THE CLOSE AND THE RESTORE BOTH LAND ON CLOSED. If `said` were ever
   * derived from the target, this is the pair that would collapse.
   */
  it("keeps the close and the restore distinguishable", () => {
    const close = programmeActions("OPEN").find((a) => a.to === "CLOSED")
    const restore = programmeActions("ARCHIVED").find((a) => a.to === "CLOSED")

    expect(close?.to).toBe(restore?.to)
    expect(close?.said).not.toBe(restore?.said)
  })

  /** And the emphasised one out of APPROVED is the open, not the retreat. */
  it("emphasises opening rather than going back to draft", () => {
    expect(programmeActions("APPROVED").find((a) => a.primary)?.label).toBe(
      "Open for enrolment"
    )
  })
})

describe("the checklist's sentences", () => {
  it("words each of the five codes", () => {
    expect(programmeIssueLine({ code: "NO_DEPARTMENT" })).toBe(
      "Choose a department."
    )
    expect(programmeIssueLine({ code: "NO_COORDINATOR" })).toBe(
      "Assign a programme coordinator."
    )
    expect(programmeIssueLine({ code: "NO_FIRST_LEVEL_COURSE" })).toBe(
      "Add at least one 100 Level course."
    )
    expect(programmeIssueLine({ code: "DUPLICATE_NAME" })).toBe(
      "Another programme has this name."
    )
  })

  /** The lecturer line agrees with its own count, both ways. */
  it("says one course has, and two courses have", () => {
    expect(
      programmeIssueLine({ code: "COURSES_WITHOUT_LECTURER", count: 1 })
    ).toBe("1 course has no lecturer.")
    expect(
      programmeIssueLine({ code: "COURSES_WITHOUT_LECTURER", count: 4 })
    ).toBe("4 courses have no lecturer.")
  })

  /** An unrecognised code prints itself, never "undefined". */
  it("falls back to the code", () => {
    expect(programmeIssueLine({ code: "SOMETHING_NEW" })).toBe("SOMETHING_NEW")
  })

  it("lists blocks before warnings", () => {
    expect(
      programmeIssueLines({
        canApprove: false,
        blocks: [{ code: "NO_COORDINATOR" }],
        warns: [{ code: "COURSES_WITHOUT_LECTURER", count: 2 }],
      })
    ).toEqual([
      "Assign a programme coordinator.",
      "2 courses have no lecturer.",
    ])
  })

  /** No detail read yet means no panel, not an empty bullet. */
  it("lists nothing without an approval", () => {
    expect(programmeIssueLines(undefined)).toEqual([])
  })
})

describe("the refused-press toast", () => {
  it("names the first block", () => {
    expect(
      programmeBlockToast({
        canApprove: false,
        blocks: [{ code: "NO_DEPARTMENT" }, { code: "NO_COORDINATOR" }],
        warns: [],
      })
    ).toBe("Fix: Choose a department.")
  })

  /**
   * AND NEVER THE WARNING. A toast built from the rendered lines would tell an
   * operator to fix the one issue that is not stopping them — while the real
   * block sat unmentioned. Reading `blocks` makes that impossible.
   */
  it("ignores a warning when nothing blocks", () => {
    expect(
      programmeBlockToast({
        canApprove: true,
        blocks: [],
        warns: [{ code: "COURSES_WITHOUT_LECTURER", count: 3 }],
      })
    ).toBeNull()
  })

  it("says nothing without an approval", () => {
    expect(programmeBlockToast(undefined)).toBeNull()
  })
})

describe("the coordinator select's options", () => {
  it("reads name · department", () => {
    expect(
      coordinatorOptionLabel({
        name: "Dr. Amina Yusuf",
        affiliation: "Microbiology",
      })
    ).toBe("Dr. Amina Yusuf · Microbiology")
  })

  /** A lecturer with no department row reads as the name, not "name · ". */
  it("drops an absent department", () => {
    const label = coordinatorOptionLabel({
      name: "Dr. Amina Yusuf",
      affiliation: null,
    })

    expect(label).toBe("Dr. Amina Yusuf")
    expect(label.endsWith("·")).toBe(false)
  })

  it("drops a blank department too", () => {
    expect(
      coordinatorOptionLabel({ name: "Dr. Amina Yusuf", affiliation: "  " })
    ).toBe("Dr. Amina Yusuf")
  })

  /** `name` is a server-side trim of two columns, so it can arrive empty. */
  it("says something when the name is empty", () => {
    expect(coordinatorOptionLabel({ name: "", affiliation: "Law" })).toBe(
      "Unnamed lecturer · Law"
    )
  })
})

import { describe, expect, it } from "vitest"

import {
  CALENDAR_INTRO,
  CALENDAR_OWNERS,
  CALENDAR_TRAIL_ACTIONS,
  HISTORY_DEPTH,
  NO_SESSIONS_TITLE,
  appendedSemester,
  authorLine,
  deletedToast,
  draftOf,
  isDirty,
  newSessionDraft,
  nextSemesterName,
  ownerName,
  ownerSubtitle,
  readOnlyLine,
  rejectionBanner,
  savedToast,
  saveLabel,
  semesterNote,
  sentBackToast,
  historySubtitle,
  undatedWarning,
  type DrawnDraft,
} from "@/modules/institutions/drawer/academic-calendar-drawn"

/**
 * THE ACADEMIC CALENDAR'S WORDS AND DERIVATIONS — `Academic Calendar.dc.html`
 * with `calendar.js` as the other half of the drawn source.
 *
 * ===================================================================
 * WHY THESE ARE TESTED WITHOUT RENDERING ANYTHING
 * ===================================================================
 * The canvas is a BUNDLE: the markup holds the layout and `calendar.js` holds
 * the rules and most of the prose — the save button's SEVEN labels, the
 * semester note, the read-only line and the thirteen validation sentences are
 * all defined there. A lift that read only the `.dc.html` would conclude this
 * screen has almost no copy, which is how the first version of this tab came
 * to invent three control labels.
 *
 * Seven of these are COMPOSED from state, and every one of them is about
 * billing dates: `semesterNote` tells an operator how many times a fee marked
 * "every semester" will be charged, and `newSessionDraft` picks the day a
 * school's next session opens. A sentence pinned inside JSX is pinned against
 * whatever the lift happened to type.
 */

const draft = (over: Partial<DrawnDraft> = {}): DrawnDraft => ({
  name: "2027/2028",
  startDate: "2027-09-13",
  endDate: "2028-08-12",
  semesters: [
    {
      id: 1,
      name: "First semester",
      startDate: "2027-09-13",
      endDate: "2028-02-12",
    },
  ],
  ...over,
})

describe("the save button's seven labels", () => {
  /**
   * `saveLabel` (:166). The shipped tab invented "Set dates" / "Change dates"
   * / "Save dates" — a disclose-then-edit interaction the canvas does not draw
   * and three control labels nobody wrote. The drawn labels say what the press
   * will DO, and which it is depends on who sets this school's dates.
   */
  const label = (over: Partial<Parameters<typeof saveLabel>[0]> = {}) =>
    saveLabel({
      approving: false,
      needsApproval: false,
      live: null,
      dirty: false,
      name: "2027/2028",
      ...over,
    })

  it("names the session it is about to schedule", () => {
    expect(label()).toBe("Schedule 2027/2028")
  })

  /** The canvas's own fallback (`dr.name || "session"`). */
  it("says 'session' when the name field is still empty", () => {
    expect(label({ name: "" })).toBe("Schedule session")
  })

  it("offers to save an existing session the operator has changed", () => {
    expect(
      label({ live: { state: "APPROVED", name: "2027/2028" }, dirty: true })
    ).toBe("Save changes")
  })

  /**
   * "Saved" IS THE CLEAN STATE and is deliberately not a disabled "Save": the
   * canvas keeps the button and changes its word, so the operator reads the
   * state rather than inferring it from a greyed control.
   */
  it("says 'Saved' rather than greying the button out", () => {
    expect(
      label({ live: { state: "APPROVED", name: "2027/2028" }, dirty: false })
    ).toBe("Saved")
  })

  it("names the session it is about to approve", () => {
    expect(
      label({ approving: true, live: { state: "PENDING", name: "2027/2028" } })
    ).toBe("Approve 2027/2028")
  })

  /**
   * APPROVING WITH CORRECTIONS IS ONE PRESS, which is why the verb accepts
   * them: an operator who has fixed a date should not have to send it back for
   * the registry to re-propose what the operator already typed.
   */
  it("says the approval carries changes when it does", () => {
    expect(
      label({
        approving: true,
        dirty: true,
        live: { state: "PENDING", name: "2027/2028" },
      })
    ).toBe("Approve with changes")
  })

  it("says a draft is going to Qverse when the school cannot agree it alone", () => {
    expect(label({ needsApproval: true })).toBe("Send to Qverse for approval")
    expect(
      label({ needsApproval: true, live: { state: "DRAFT", name: "x" } })
    ).toBe("Send to Qverse for approval")
  })

  it("calls a change to a live session a proposal, not a save", () => {
    expect(
      label({
        needsApproval: true,
        live: { state: "APPROVED", name: "2027/2028" },
      })
    ).toBe("Propose changes")
  })

  /** Approving beats needing approval: there is nothing left to ask. */
  it("approves rather than proposing when both could apply", () => {
    expect(
      label({
        approving: true,
        needsApproval: true,
        live: { state: "PENDING", name: "2027/2028" },
      })
    ).toBe("Approve 2027/2028")
  })
})

describe("the semester note", () => {
  /**
   * `ed.semNote` (:85) — the sentence that tells an operator a fee marked
   * "every semester" will be charged N times. The count is derived from the
   * semesters in front of them, never from a constant: a stale N is a wrong
   * bill.
   */
  it("counts the periods on screen and says what that costs", () => {
    expect(semesterNote(2, false)).toBe(
      '2 semesters — fees set to "every semester" are raised once per semester, 2 times this session.'
    )
  })

  it("drops the plural for one period", () => {
    expect(semesterNote(1, false)).toContain("1 semester — fees")
    expect(semesterNote(1, false)).not.toContain("1 semesters")
  })

  /** Both figures move together, which is the point of deriving them. */
  it("never states one count and raise a different one", () => {
    for (const count of [1, 2, 3, 4]) {
      const said = semesterNote(count, false)

      expect(said).toContain(`${count} semester`)
      expect(said).toContain(`${count} times this session`)
    }
  })

  it("adds what a started session has frozen, and only then", () => {
    expect(semesterNote(2, true)).toContain(
      "The session has started: its start date and name are fixed"
    )
    expect(semesterNote(2, false)).not.toContain("has started")
  })
})

describe("what '+ New session' puts in the editor", () => {
  /**
   * `newSession` (:124-126). Every number is the canvas's: the name is the
   * year AFTER the newest agreed session's, the start is 31 days after it
   * ends, and the two periods are 152 and 333 days long with a 17-day break.
   */
  it("names next year's session and dates it off the last one", () => {
    const made = newSessionDraft(
      { name: "2026/2027", endDate: "2027-08-13" },
      new Date("2027-03-01T09:00:00Z")
    )

    expect(made.name).toBe("2027/2028")
    expect(made.startDate).toBe("2027-09-13")
    expect(made.endDate).toBe("2028-08-11")
    expect(made.semesters.map((m) => m.name)).toEqual([
      "First semester",
      "Second semester",
    ])
  })

  /**
   * THE START IS PUSHED FORWARD IF IT HAS ALREADY PASSED (`st < t ?
   * addDays(t, 30) : st`). A school whose last session ended months ago would
   * otherwise open the editor on a date in the past and read "A new session
   * can't start in the past." before touching anything — which is the one
   * thing a seeded draft must not do.
   */
  it("never opens on a date already gone", () => {
    const made = newSessionDraft(
      { name: "2024/2025", endDate: "2025-08-14" },
      new Date("2027-03-01T09:00:00Z")
    )

    expect(made.startDate).toBe("2027-03-31")
    expect(made.startDate! > "2027-03-01").toBe(true)
  })

  it("falls back to this year when the school has no agreed session", () => {
    const made = newSessionDraft(null, new Date("2027-03-01T09:00:00Z"))

    expect(made.name).toBe("2027/2028")
    expect(made.startDate).toBe("2027-03-31")
  })

  /** A session whose end nobody set cannot date the next one off it. */
  it("dates off today when the last session has no end", () => {
    const made = newSessionDraft(
      { name: "2026/2027", endDate: null },
      new Date("2027-03-01T09:00:00Z")
    )

    expect(made.name).toBe("2027/2028")
    expect(made.startDate).toBe("2027-03-31")
  })

  /** The periods sit inside the session, which the check also requires. */
  it("seeds periods that already satisfy the thirteen rules", () => {
    const made = newSessionDraft(
      { name: "2026/2027", endDate: "2027-08-13" },
      new Date("2027-03-01T09:00:00Z")
    )

    const [first, second] = made.semesters

    expect(first!.startDate).toBe(made.startDate)
    expect(second!.endDate).toBe(made.endDate)
    expect(second!.startDate! > first!.endDate!).toBe(true)
  })
})

describe("'+ Add semester'", () => {
  it("names the period by its position", () => {
    expect(nextSemesterName(0)).toBe("First semester")
    expect(nextSemesterName(2)).toBe("Third semester")
    expect(nextSemesterName(3)).toBe("Fourth semester")
  })

  /**
   * The day AFTER the last one ends (`addDays(l.end, 1)`), which is what keeps
   * the new row out of "starts before the previous semester ends" on arrival.
   */
  it("starts the day after the previous period ends", () => {
    const made = appendedSemester(draft())

    expect(made.startDate).toBe("2028-02-13")
    expect(made.endDate).toBe("2028-08-12")
    expect(made.name).toBe("Second semester")
    expect(made.id).toBeNull()
  })

  it("falls back to the session's own start when there is no period yet", () => {
    const made = appendedSemester(draft({ semesters: [] }))

    expect(made.startDate).toBe("2027-09-13")
    expect(made.name).toBe("First semester")
  })
})

describe("whether the draft differs from what is stored", () => {
  /**
   * `dirty` (:148), over the EDITED FIELDS ONLY. The stored row carries
   * `status`, `drivesBilling` and five more fields the editor never touches,
   * and comparing those would make every session dirty forever — so the save
   * button would never reach "Saved" and "Nothing changed" would never fire.
   */
  const stored = {
    id: 3,
    name: "2027/2028",
    startDate: "2027-09-13",
    endDate: "2028-08-12",
    status: "SCHEDULED",
    state: "APPROVED",
    drivesBilling: true,
    isActive: false,
    semesters: [
      {
        id: 1,
        name: "First semester",
        startDate: "2027-09-13",
        endDate: "2028-02-12",
      },
    ],
  }

  it("ignores the fields the editor cannot change", () => {
    expect(isDirty(draftOf(stored), draftOf(stored))).toBe(false)
  })

  it("sees a changed date", () => {
    expect(isDirty(draft({ endDate: "2028-08-13" }), draftOf(stored))).toBe(
      true
    )
  })

  it("sees a renamed period", () => {
    expect(
      isDirty(
        draft({
          semesters: [
            {
              id: 1,
              name: "Harmattan",
              startDate: "2027-09-13",
              endDate: "2028-02-12",
            },
          ],
        }),
        draftOf(stored)
      )
    ).toBe(true)
  })

  it("treats a new session as always dirty", () => {
    expect(isDirty(draft(), null)).toBe(true)
  })
})

describe("the editor's head", () => {
  /**
   * `ed.by` (:64). One of the canvas's two halves exists: the API serves the
   * name behind `proposed_by_user_id`. There is NO approver column anywhere,
   * so "Approved by {name}" is withheld rather than composed out of the trail
   * — a name assembled from a different endpoint is a claim about who decided.
   */
  it("names the registry member who proposed the dates", () => {
    expect(authorLine({ proposedBy: "R. Osei" })).toBe("By R. Osei")
  })

  it("says nothing at all when nobody proposed it", () => {
    expect(authorLine({ proposedBy: null })).toBe("")
    expect(authorLine({})).toBe("")
    expect(authorLine({ proposedBy: "   " })).toBe("")
  })

  /** `ed.rej` (:66) — and never the sentence with nothing after the colon. */
  it("quotes the reason a proposal was sent back", () => {
    expect(rejectionBanner("Second semester overlaps NYSC")).toBe(
      "Sent back by Qverse: Second semester overlaps NYSC"
    )
  })

  it("draws no banner for a blank reason", () => {
    expect(rejectionBanner("")).toBeNull()
    expect(rejectionBanner("  ")).toBeNull()
    expect(rejectionBanner(null)).toBeNull()
  })

  it("is the heading the canvas puts an empty calendar under", () => {
    // 17px/600 in the editor card, NOT a caption in the Sessions card — and
    // with no full stop, which the shipped version had added.
    expect(NO_SESSIONS_TITLE).toBe("No sessions yet")
  })
})

describe("the owner picker's words", () => {
  it("keeps the three drawn names and sub-lines", () => {
    expect(CALENDAR_OWNERS.map(([key]) => key)).toEqual([
      "qverse",
      "school",
      "school_approve",
    ])
    expect(ownerName("school_approve")).toBe("The school, with Qverse approval")
  })

  it("names the sitting owner under the head", () => {
    expect(ownerSubtitle("school")).toBe(
      "Chosen by Qverse per school. Currently: The school's registry."
    )
  })

  /** An owner the API has not told us about reads as the first, as drawn. */
  it("falls back to the first owner for a key it does not know", () => {
    expect(ownerName("")).toBe("Qverse staff")
  })

  /**
   * `roLine` (:41). The console can reach only ONE of the canvas's three
   * forms: `can()` admits `where === "console"` for all three owners — "Qverse
   * sees them and can step in" is the drawn sub-line — so the only read-only
   * reason here is the grant.
   */
  it("explains a read-only calendar by the role, and only by the role", () => {
    expect(readOnlyLine(false)).toBe(
      "View only — your role can't change the calendar."
    )
    expect(readOnlyLine(true)).toBeNull()
  })
})

describe("the sentences a write raises", () => {
  it("names the day a scheduled session opens", () => {
    expect(
      savedToast({
        approving: false,
        awaitingApproval: false,
        existing: false,
        name: "2027/2028",
        startDate: "2027-09-13",
      })
    ).toBe("2027/2028 scheduled — it opens on 13 Sep 2027")
  })

  it("says only 'saved' for a session that already existed", () => {
    expect(
      savedToast({
        approving: false,
        awaitingApproval: false,
        existing: true,
        name: "2027/2028",
        startDate: "2027-09-13",
      })
    ).toBe("2027/2028 saved")
  })

  it("names the day an approved session opens", () => {
    expect(
      savedToast({
        approving: true,
        awaitingApproval: false,
        existing: true,
        name: "2027/2028",
        startDate: "2027-09-13",
      })
    ).toBe("2027/2028 approved — it opens on 13 Sep 2027")
  })

  it("says where a proposal went instead of when it opens", () => {
    expect(
      savedToast({
        approving: false,
        awaitingApproval: true,
        existing: false,
        name: "2027/2028",
        startDate: "2027-09-13",
      })
    ).toBe("2027/2028 sent to Qverse for approval")
  })

  /** A session with no start has no opening day to name. */
  it("leaves the clause off when there is no start date", () => {
    expect(
      savedToast({
        approving: false,
        awaitingApproval: false,
        existing: false,
        name: "2027/2028",
        startDate: null,
      })
    ).toBe("2027/2028 scheduled")
  })

  it("quotes the drawn delete and send-back lines", () => {
    expect(deletedToast("2027/2028")).toBe("2027/2028 draft deleted")
    expect(sentBackToast("2027/2028", "EBSU")).toBe(
      "2027/2028 sent back to EBSU's registry"
    )
  })

  it("keeps the undated warning's body, naming the school", () => {
    expect(undatedWarning("EBSU")).toBe(
      "This is EBSU's current session, but its dates haven't been agreed. Fees can't be billed to it until they're set and approved."
    )
  })

  /** The intro is what says a date here is a billing date. */
  it("keeps all three consequences in the intro", () => {
    expect(CALENDAR_INTRO).toContain(
      "session fees are raised on the start date"
    )
    expect(CALENDAR_INTRO).toContain("the LMS re-locks")
    expect(CALENDAR_INTRO).toContain("semester fees are counted")
  })
})

describe("a History row's second line", () => {
  /**
   * `l.by + " · " + {d Mon yyyy}` (:63) — the DAY only. The canvas builds it
   * from `getDate()`, the month's short name and the year, with no time: a
   * clock in a list of twelve entries months apart is noise.
   */
  it("puts who did it before the day it happened", () => {
    expect(historySubtitle("A. Rivera", "2026-11-04T09:12:00+01:00")).toBe(
      "A. Rivera · 4 Nov 2026"
    )
  })

  /**
   * READ IN LAGOS, not off the string. An instant at 23:30 UTC is already the
   * next day in Lagos, and splitting the ISO string would name the wrong one.
   */
  it("names the Lagos day, not the UTC one", () => {
    expect(historySubtitle("A. Rivera", "2026-11-04T23:30:00Z")).toBe(
      "A. Rivera · 5 Nov 2026"
    )
  })

  it("drops whichever half it has not got", () => {
    expect(historySubtitle(null, "2026-11-04T09:12:00+01:00")).toBe(
      "4 Nov 2026"
    )
    expect(historySubtitle("A. Rivera", null)).toBe("A. Rivera")
  })

  it("is drawn twelve deep", () => {
    expect(HISTORY_DEPTH).toBe(12)
  })

  /**
   * THE EIGHT ACTIONS the calendar writes, which is the filter the card
   * applies. Pinned so that adding a ninth verb to the controller without
   * adding it here — which would silently keep its rows off this card — fails
   * here rather than going unnoticed.
   */
  it("filters on the eight actions the calendar writes", () => {
    expect([...CALENDAR_TRAIL_ACTIONS]).toEqual([
      "TENANT_CALENDAR_OWNER_SET",
      "TENANT_CALENDAR_SESSION_SCHEDULED",
      "TENANT_CALENDAR_SESSION_SAVED",
      "TENANT_CALENDAR_SESSION_DELETED",
      "TENANT_CALENDAR_SESSION_APPROVED",
      "TENANT_CALENDAR_SESSION_SENT_BACK",
      "TENANT_CALENDAR_SESSION_DATES_SET",
      "TENANT_CALENDAR_SEMESTER_DATES_SET",
    ])
  })
})

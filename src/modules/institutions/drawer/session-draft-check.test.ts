import { describe, expect, it } from "vitest"

import {
  MAX_SEMESTERS,
  checkSessionDraft,
  statusOf,
  type SessionDraft,
  type SessionSibling,
} from "@/modules/institutions/drawer/session-draft-check"

/**
 * Whether a session draft can be saved — `check()`, `calendar.js:27-43`.
 *
 * Every sentence below is asserted as an EXACT STRING, for two reasons. The
 * canvas shows them verbatim behind a `✕`, so a check that fired with the
 * wrong words tells an operator to fix the wrong thing. And the API's
 * `SessionDraftCheck` answers the same thirteen in its 422 — if the two
 * wordings drift, the operator reads one thing while typing and a different
 * thing on save, which is worse than either being wrong alone.
 *
 * These dates drive billing: a session's start date is when its fees are
 * raised.
 */

const NOW = new Date("2026-09-01T09:00:00Z")

const draft = (over: Partial<SessionDraft> = {}): SessionDraft => ({
  name: "2027/2028",
  startDate: "2027-09-13",
  endDate: "2028-08-12",
  semesters: [
    {
      id: null,
      name: "First semester",
      startDate: "2027-09-13",
      endDate: "2028-02-11",
    },
    {
      id: null,
      name: "Second semester",
      startDate: "2028-02-28",
      endDate: "2028-08-12",
    },
  ],
  ...over,
})

const sibling = (over: Partial<SessionSibling> = {}): SessionSibling => ({
  id: 4,
  name: "2026/2027",
  state: "APPROVED",
  startDate: "2026-09-14",
  endDate: "2027-08-13",
  ...over,
})

const check = (
  d: Partial<SessionDraft> = {},
  siblings: SessionSibling[] = [],
  live: SessionSibling | null = null
) => checkSessionDraft(draft(d), siblings, live, NOW)

describe("the clean case", () => {
  it("finds nothing wrong with a complete future session", () => {
    // The baseline every other case varies. If this fails they are all
    // asserting the wrong thing for the wrong reason.
    expect(check()).toEqual([])
  })
})

describe("the name", () => {
  it("must be two years, in the drawn words", () => {
    for (const name of ["2027", "27/28", "Session 1", "2027-2028", ""]) {
      expect(check({ name })).toContain("Name the session like 2027/2028.")
    }
  })

  it("may not already be in use", () => {
    expect(check({}, [sibling({ name: "2027/2028" })])).toContain(
      "There's already a 2027/2028 session."
    )
  })

  it("is free again once a proposal is sent back", () => {
    /*
     * `calendar.js:34` excludes REJECTED rows deliberately: a proposal that
     * was sent back is meant to be fixed and sent again under the same name.
     * Without this the registry would have to invent one to re-propose the
     * session it was just told to correct.
     */
    expect(
      check({}, [sibling({ name: "2027/2028", state: "REJECTED" })])
    ).toEqual([])
  })
})

describe("the dates", () => {
  it("are both required", () => {
    expect(check({ startDate: null })).toContain(
      "Set both a start and an end date."
    )
    expect(check({ endDate: null })).toContain(
      "Set both a start and an end date."
    )
  })

  it("must end after they start, and say only that", () => {
    const errors = check({ endDate: "2027-09-13" })

    expect(errors).toContain("The session must end after it starts.")
    // Both dates ARE present, so the operator should read one problem.
    expect(errors).not.toContain("Set both a start and an end date.")
  })

  it("may not start in the past", () => {
    expect(
      check({
        startDate: "2026-08-01",
        endDate: "2027-07-31",
        semesters: [
          {
            id: null,
            name: "First semester",
            startDate: "2026-08-01",
            endDate: "2027-07-31",
          },
        ],
      })
    ).toContain("A new session can't start in the past.")
  })

  /**
   * ASSERTED THROUGH THE CHECK, not off the clock helper.
   *
   * A session opens at 00:00 WAT, so ONE start date has to flip across the
   * Lagos midnight and not the reader's. At 22:30 UTC on 31 August it is
   * 23:30 on the 31st in Lagos, so a start of the 31st is today and allowed;
   * an hour later it is already 1 September there, so the same date is in the
   * past and refused.
   *
   * THE SAME DRAFT, TWO INSTANTS, OPPOSITE ANSWERS. A case that varied the
   * date instead would pass just as happily on a check reading UTC.
   *
   * `todayWat` itself lives in `@/lib/datetime` and is tested there; this is
   * about whether the CHECK reads it, which is what would tell an operator the
   * wrong answer.
   */
  it("answers 'the past' in Lagos, not in the reader's zone", () => {
    const starting = (startDate: string): SessionDraft => ({
      name: "2026/2027",
      startDate,
      endDate: "2027-07-31",
      semesters: [
        {
          id: null,
          name: "First semester",
          startDate,
          endDate: "2027-07-31",
        },
      ],
    })

    const past = "A new session can't start in the past."

    expect(
      checkSessionDraft(
        starting("2026-08-31"),
        [],
        null,
        new Date("2026-08-31T22:30:00Z")
      )
    ).not.toContain(past)

    expect(
      checkSessionDraft(
        starting("2026-08-31"),
        [],
        null,
        new Date("2026-08-31T23:30:00Z")
      )
    ).toContain(past)
  })
})

describe("the checks that protect billing", () => {
  const started = sibling({
    id: 9,
    name: "2026/2027",
    state: "APPROVED",
    startDate: "2026-08-15",
    endDate: "2027-08-14",
  })

  it("refuses to move a started session's start date", () => {
    // It is the date its fees were raised on.
    expect(
      check(
        {
          name: "2026/2027",
          startDate: "2026-08-20",
          endDate: "2027-08-14",
          semesters: [
            {
              id: null,
              name: "First semester",
              startDate: "2026-08-20",
              endDate: "2027-08-14",
            },
          ],
        },
        [],
        started
      )
    ).toContain("This session has started, so its start date can't change.")
  })

  it("lets a started session move its end date", () => {
    // The drawn `semNote` says so: "its start date and name are fixed; the
    // end date and future semesters can still move."
    expect(
      check(
        {
          name: "2026/2027",
          startDate: "2026-08-15",
          endDate: "2027-09-30",
          semesters: [
            {
              id: null,
              name: "First semester",
              startDate: "2026-08-15",
              endDate: "2027-09-30",
            },
          ],
        },
        [],
        started
      )
    ).toEqual([])
  })

  it("refuses a closed session outright", () => {
    expect(
      check(
        { name: "2024/2025" },
        [],
        sibling({
          id: 9,
          name: "2024/2025",
          startDate: "2024-09-01",
          endDate: "2025-08-31",
        })
      )
    ).toContain("This session has closed and can't be edited.")
  })

  it("names an overlapping session with its dates", () => {
    // An operator cannot resolve an overlap they have to go and look up.
    expect(
      check({}, [
        sibling({
          name: "2026/2027",
          startDate: "2026-09-14",
          endDate: "2027-10-13",
        }),
      ])
    ).toContain("Overlaps 2026/2027 (2026-09-14 to 2027-10-13).")
  })

  it("is not blocked by a draft, a proposal or a rejected sibling", () => {
    for (const state of ["DRAFT", "PENDING", "REJECTED"]) {
      expect(
        check({}, [
          sibling({
            name: "2030/2031",
            state,
            startDate: "2027-09-14",
            endDate: "2028-08-13",
          }),
        ])
      ).toEqual([])
    }
  })
})

describe("the semesters", () => {
  const period = (n: number) => ({
    id: null,
    name: `Semester ${n}`,
    startDate: "2027-09-13",
    endDate: "2027-09-14",
  })

  it("number between one and four", () => {
    expect(check({ semesters: [] })).toContain(
      "A session has 1 to 4 semesters."
    )
    expect(check({ semesters: [1, 2, 3, 4, 5].map(period) })).toContain(
      "A session has 1 to 4 semesters."
    )
    expect(MAX_SEMESTERS).toBe(4)
  })

  it("each need a name, and are still named in their other errors", () => {
    const errors = check({
      semesters: [
        { id: null, name: "", startDate: "2028-02-11", endDate: "2027-09-13" },
      ],
    })

    expect(errors).toContain("Semester 1 needs a name.")
    // The canvas's own fallback — " must end after it starts." names nothing.
    expect(errors).toContain("Semester 1 must end after it starts.")
  })

  it("must sit inside their session", () => {
    expect(
      check({
        semesters: [
          {
            id: null,
            name: "First semester",
            startDate: "2027-09-01",
            endDate: "2028-02-11",
          },
        ],
      })
    ).toContain("First semester must sit inside the session's dates.")
  })

  it("may not overlap each other", () => {
    expect(
      check({
        semesters: [
          {
            id: null,
            name: "First semester",
            startDate: "2027-09-13",
            endDate: "2028-02-11",
          },
          {
            id: null,
            name: "Second semester",
            startDate: "2028-01-15",
            endDate: "2028-08-12",
          },
        ],
      })
    ).toContain("Second semester starts before the previous semester ends.")
  })
})

describe("the status a session's dates make of it", () => {
  it("derives the three date-driven badges from an approved row", () => {
    const row = {
      state: "APPROVED",
      startDate: "2027-01-01",
      endDate: "2027-12-31",
    }

    expect(statusOf(row, "2026-12-31")).toBe("SCHEDULED")
    expect(statusOf(row, "2027-06-01")).toBe("ACTIVE")
    expect(statusOf(row, "2028-01-01")).toBe("CLOSED")
  })

  it("never derives anything from a row nobody approved", () => {
    // "DRAFT / PENDING / REJECTED never go live" — calendar.js:20.
    for (const state of ["DRAFT", "PENDING", "REJECTED"]) {
      expect(
        statusOf(
          { state, startDate: "2020-01-01", endDate: "2030-12-31" },
          "2026-09-01"
        )
      ).toBe(state)
    }
  })

  it("calls an approved row with no dates a draft", () => {
    expect(
      statusOf(
        { state: "APPROVED", startDate: null, endDate: null },
        "2026-09-01"
      )
    ).toBe("DRAFT")
  })
})

// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The Programmes tab MOUNTED — the gate, the selection fallback, the chips,
 * and the three refusals that stand between a press and a write.
 *
 * The sentences themselves are asserted without a DOM in programme-list.test.ts,
 * programme-detail.test.ts and programme-history.test.ts. What only a mount can
 * show is which of them reaches the screen, and when.
 */
const mocks = vi.hoisted(() => ({
  listing: vi.fn(),
  detail: vi.fn(),
  history: vi.fn(),
  ladder: vi.fn(),
  directory: vi.fn(),
  departments: vi.fn(),
  courseEdit: vi.fn(),
  courseRemove: vi.fn(),
  courseAdd: vi.fn(),
  create: vi.fn(),
  assign: vi.fn(),
  unassign: vi.fn(),
  update: vi.fn(),
  move: vi.fn(),
  remove: vi.fn(),
  nameLevels: vi.fn(),
  resetLevels: vi.fn(),
  confirm: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  grants: { current: ["programmes.read", "programmes.manage"] as string[] },
}))

vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({
    permissions: mocks.grants.current,
    can: (permission: string) => mocks.grants.current.includes(permission),
  }),
}))

vi.mock("@/modules/platform-shared/ConfirmProvider", () => ({
  useConfirm: () => mocks.confirm,
}))

/*
 * PARTIALLY MOCKED, because B144 §A1's composer reads the real
 * `missingPermission` off the error envelope: a refusal that names a grant
 * gets §A2's sentence instead of §A1's, and a mock that dropped the export
 * made every failing write in this suite throw.
 */
vi.mock(
  import("@/modules/platform-shared/MissingPermissionBanner"),
  async (importOriginal) => ({
    ...(await importOriginal()),
    reportRefusal: vi.fn(),
  })
)

vi.mock("sonner", () => ({
  toast: { error: mocks.toastError, success: mocks.toastSuccess },
}))

vi.mock("@/modules/platform-operations/hooks/use-operations", () => ({
  useTenantDirectory: () => mocks.directory(),
}))

vi.mock("@/modules/platform-programmes/hooks/use-platform-programmes", () => ({
  usePlatformProgrammes: () => mocks.listing(),
  usePlatformProgramme: () => mocks.detail(),
  useProgrammeHistory: () => mocks.history(),
  useProgrammeCourseLadder: () => mocks.ladder(),
  useTenantDepartments: () => mocks.departments(),
  useUpdateProgrammeCourse: () => mocks.courseEdit(),
  useRemoveProgrammeCourse: () => mocks.courseRemove(),
  useAddProgrammeCourse: () => mocks.courseAdd(),
  useCreateProgramme: () => mocks.create(),
  useUpdateProgramme: () => mocks.update(),
  useMoveProgrammeStatus: () => mocks.move(),
  useDeleteProgramme: () => mocks.remove(),
  useAssignLecturer: () => mocks.assign(),
  useUnassignLecturer: () => mocks.unassign(),
  useNameProgrammeLevels: () => mocks.nameLevels(),
  useResetProgrammeLevels: () => mocks.resetLevels(),
}))

import { ProgrammesTab } from "@/modules/platform-programmes/components/ProgrammesTab"
import type { Programme } from "@/modules/platform-programmes/types"

const aProgramme = (over: Partial<Programme> = {}): Programme =>
  ({
    id: 1,
    name: "B.Sc. Microbiology",
    code: "MCB",
    status: "DRAFT",
    programCategory: "DEGREE",
    durationYears: 4,
    studyMode: "FULL_TIME",
    intakeCapacity: 120,
    facultyName: "Science",
    departmentName: "Microbiology",
    /* The serializer always sends the id too, and the picker reads it. A
       fixture omitting it would render the placeholder for a programme that
       HAS a department — which is the exact bug `typeof === "number"` guards
       the coordinator select against. */
    departmentId: 11,
    /* The serializer always sends it, and the Structure select reads it. An
       omitted flag is indistinguishable from false here, so the fixture says
       which one it means. */
    isCohortBased: false,
    /* The serializer always sends both; a fixture that omits them is not a
       payload the API produces. */
    coordinatorUserId: null,
    coordinatorName: null,
    ...over,
  }) as Programme

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let saved: ReturnType<typeof vi.fn>
let moved: ReturnType<typeof vi.fn>
let deleted: ReturnType<typeof vi.fn>
let levelsNamed: ReturnType<typeof vi.fn>
let levelsResetted: ReturnType<typeof vi.fn>
let assigned: ReturnType<typeof vi.fn>
let unassigned: ReturnType<typeof vi.fn>
let courseEdited: ReturnType<typeof vi.fn>
let courseRemoved: ReturnType<typeof vi.fn>
let courseAdded: ReturnType<typeof vi.fn>
let created: ReturnType<typeof vi.fn>

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)

  saved = vi.fn()
  moved = vi.fn()
  deleted = vi.fn()

  mocks.grants.current = ["programmes.read", "programmes.manage"]
  mocks.confirm.mockResolvedValue(true)
  mocks.toastError.mockReset()
  mocks.toastSuccess.mockReset()
  mocks.update.mockReturnValue({ mutate: saved })
  mocks.move.mockReturnValue({ mutate: moved })
  mocks.remove.mockReturnValue({ mutate: deleted })
  levelsNamed = vi.fn()
  levelsResetted = vi.fn()
  mocks.nameLevels.mockReturnValue({ mutate: levelsNamed, isPending: false })
  mocks.resetLevels.mockReturnValue({ mutate: levelsResetted })
  assigned = vi.fn()
  unassigned = vi.fn()
  mocks.assign.mockReturnValue({ mutate: assigned })
  courseEdited = vi.fn()
  mocks.courseEdit.mockReturnValue({ mutate: courseEdited })
  courseRemoved = vi.fn()
  mocks.courseRemove.mockReturnValue({ mutate: courseRemoved })
  courseAdded = vi.fn()
  mocks.courseAdd.mockReturnValue({ mutate: courseAdded, isPending: false })
  created = vi.fn()
  mocks.create.mockReturnValue({ mutate: created, isPending: false })
  mocks.unassign.mockReturnValue({ mutate: unassigned })
  mocks.history.mockReturnValue({ data: [] })
  /* No ladder by default — the card is absent unless a test asks for one. */
  mocks.ladder.mockReturnValue({ data: undefined })
  mocks.directory.mockReturnValue({
    data: {
      data: [
        /* The directory always sends `faculty`; a fixture omitting it is not a
           payload the API produces, and omitting it here printed
           "Name · undefined" into an option label. */
        {
          id: 9,
          name: "Dr. Amina Yusuf",
          affiliation: "Microbiology",
          faculty: "Science",
        },
        {
          id: 10,
          name: "Prof. Ibrahim Garba",
          affiliation: "Microbiology",
          faculty: "Science",
        },
      ],
      total: 2,
    },
  })
  /*
   * TWO ACTIVE DEPARTMENTS IN DIFFERENT FACULTIES and one retired. Two actives
   * are what make the faculty-line assertion discriminate — with one, a line
   * that printed the first row's faculty would look right for any id.
   */
  mocks.departments.mockReturnValue({
    data: [
      {
        id: 11,
        name: "Microbiology",
        code: "MCB",
        facultyName: "Science",
        isActive: true,
      },
      {
        id: 12,
        name: "Public Law",
        code: "PBL",
        facultyName: "Law",
        isActive: true,
      },
      {
        id: 13,
        name: "Physics",
        code: "PHY",
        facultyName: "Science",
        isActive: false,
      },
    ],
  })
  mocks.detail.mockReturnValue({ data: undefined })
  mocks.listing.mockReturnValue({
    data: {
      programmes: [aProgramme()],
      total: 1,
      byStatus: { DRAFT: 1, APPROVED: 0, OPEN: 0, CLOSED: 0, ARCHIVED: 0 },
    },
    isPending: false,
    isError: false,
    error: null,
  })
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

async function open() {
  await act(async () => {
    root.render(<ProgrammesTab tenantId={7} shortName="Kano Poly" />)
  })
}

/**
 * A SEPARATE FUNCTION, not `open(undefined)`.
 *
 * A default parameter cannot express "explicitly none": JS applies the default
 * precisely when the argument is `undefined`, so `open(undefined)` rendered
 * with tenantId 7 and the no-school assertion read the populated rail. The
 * test failed for a reason that had nothing to do with the component.
 */
async function openWithNoSchool() {
  await act(async () => {
    root.render(<ProgrammesTab />)
  })
}

/**
 * React tracks an input's value itself, so assigning `.value` directly is
 * invisible to it and no onChange fires. The prototype's own setter is what
 * the repo's other mounted tests use (SettlementsAdjustments.test.tsx:480-486).
 */
async function type(field: HTMLInputElement, value: string) {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value"
    )!.set!

    setter.call(field, value)
    field.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

const buttons = () => Array.from(host.querySelectorAll("button"))
const labelled = (label: string) =>
  buttons().find((b) => b.textContent?.trim() === label)

async function press(label: string) {
  await act(async () => {
    labelled(label)?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })
}

describe("before a school is chosen", () => {
  it("asks for one instead of reading nothing", async () => {
    await openWithNoSchool()

    expect(host.textContent).toContain("Choose an institution")
    expect(host.querySelectorAll("input")).toHaveLength(0)
  })
})

describe("the two read states", () => {
  it("draws the canvas's own loading line", async () => {
    mocks.listing.mockReturnValue({ isPending: true, isError: false })
    await open()

    expect(host.textContent).toContain("Loading…")
  })

  it("says so when the read fails rather than drawing an empty rail", async () => {
    mocks.listing.mockReturnValue({
      isPending: false,
      isError: true,
      error: new Error("nope"),
    })
    await open()

    expect(host.textContent).toContain("could not be read")
    expect(host.querySelectorAll("input")).toHaveLength(0)
  })
})

describe("the rail", () => {
  it("draws §G9's six chips including the zeroes", async () => {
    await open()

    /*
     * BY `aria-pressed`, NOT BY LOOKING FOR A "·". The row buttons carry a
     * sub-line that is itself ·-joined ("Degree · Science · 4 yrs"), so a
     * textual filter picks the rows up too — which is how this first failed.
     */
    const chips = buttons()
      .filter((b) => b.getAttribute("aria-pressed") !== null)
      .map((b) => b.textContent?.trim())

    /* B144 §G9: six chips, and the approved one reads "Pending". */
    expect(chips).toEqual([
      "All · 1",
      "Draft · 1",
      "Pending · 0",
      "Open · 0",
      "Closed · 0",
      "Archived · 0",
    ])
  })

  it("draws a row with its sub-line", async () => {
    await open()

    expect(host.textContent).toContain("B.Sc. Microbiology")
    expect(host.textContent).toContain("Degree · Science · 4 yrs")
  })

  it("says nothing matches when the filter empties it", async () => {
    await open()
    await press("Open · 0")

    expect(host.textContent).toContain("No programmes match.")
  })
})

describe("the selection", () => {
  /**
   * THE PANE IS POPULATED ON ARRIVAL, with no click.
   *
   * `const sel = st.progs.find(...) || st.progs[0]` (`:184`) falls back to the
   * first row, and initial `sel` is null — so the canvas's very first render
   * already shows a record. A lift that gated the pane on "nothing selected
   * yet" would draw a blank right-hand column instead, which is what this
   * catches.
   */
  it("shows the first programme without being asked", async () => {
    await open()

    expect(host.textContent).toContain("Draft — only Qverse staff see it.")
  })

  /**
   * AND IT SURVIVES A FILTER THAT EXCLUDES IT, because `sel` reads the
   * unfiltered list while the rail renders the filtered one. The rail empties
   * and the record stays — deliberately, per the canvas.
   */
  it("keeps the record when the chip excludes it from the rail", async () => {
    await open()
    await press("Open · 0")

    expect(host.textContent).toContain("No programmes match.")
    expect(host.textContent).toContain("Draft — only Qverse staff see it.")
  })
})

describe("the lifecycle", () => {
  it("offers only Approve on a draft", async () => {
    await open()

    expect(labelled("Approve")).toBeTruthy()
    expect(labelled("Open for enrolment")).toBeUndefined()
    expect(labelled("Close enrolment")).toBeUndefined()
  })

  /**
   * A GATED PRESS NAMES THE FIRST BLOCK AND SENDS NOTHING.
   *
   * The server would refuse it anyway; the point is that the operator is told
   * which thing to fix instead of watching a request fail.
   */
  it("refuses a blocked approval without calling the API", async () => {
    mocks.detail.mockReturnValue({
      data: aProgramme({
        approval: {
          canApprove: false,
          blocks: [{ code: "NO_COORDINATOR" }],
          warns: [],
        },
      }),
    })
    await open()
    await press("Approve")

    expect(moved).not.toHaveBeenCalled()
    expect(mocks.toastError).toHaveBeenCalledWith(
      "Fix: Assign a programme coordinator."
    )
  })

  /** And lets it through when nothing blocks. */
  it("moves the status when the checklist is clear", async () => {
    mocks.detail.mockReturnValue({
      data: aProgramme({
        approval: { canApprove: true, blocks: [], warns: [] },
      }),
    })
    await open()
    await press("Approve")

    expect(moved).toHaveBeenCalledWith(
      expect.objectContaining({ programmeId: 1, status: "APPROVED" }),
      expect.anything()
    )
  })

  /**
   * THE LECTURER WARNING DOES NOT STOP AN APPROVAL. It is drawn in the same
   * panel as the blocks, so a surface reading the rendered lines rather than
   * `blocks` would refuse a press nothing is blocking.
   */
  it("approves with a warning showing", async () => {
    mocks.detail.mockReturnValue({
      data: aProgramme({
        approval: {
          canApprove: true,
          blocks: [],
          warns: [{ code: "COURSES_WITHOUT_LECTURER", count: 2 }],
        },
      }),
    })
    await open()

    expect(host.textContent).toContain("2 courses have no lecturer.")

    await press("Approve")

    expect(moved).toHaveBeenCalled()
    expect(mocks.toastError).not.toHaveBeenCalled()
  })

  /**
   * AN UNGATED PRESS GOES THROUGH EVEN WHEN THE CHECKLIST IS BLOCKING, and
   * this is the test that makes the gating real rather than incidental.
   *
   * A CLOSED programme that has since started blocking — a coordinator whose
   * account was removed, a course that lost its level — must still reopen:
   * CLOSED → OPEN is not a gated edge. Every other test here either presses a
   * gated action or presses with nothing blocking, so a surface that gated
   * EVERY press passed all of them. One mutation (`if (gated)` → `if (true)`)
   * survived on exactly that, which is how this test came to exist.
   *
   * This is the surface half of the bug the server already fixed by keying its
   * matrix on the edge instead of the destination: keying on the target
   * refused every reopen of a programme that had started blocking.
   */
  it("reopens a blocking closed programme, because that edge is not gated", async () => {
    mocks.listing.mockReturnValue({
      data: {
        programmes: [aProgramme({ status: "CLOSED" })],
        total: 1,
        byStatus: { DRAFT: 0, APPROVED: 0, OPEN: 0, CLOSED: 1, ARCHIVED: 0 },
      },
      isPending: false,
      isError: false,
      error: null,
    })
    mocks.detail.mockReturnValue({
      data: aProgramme({
        status: "CLOSED",
        approval: {
          canApprove: false,
          blocks: [{ code: "NO_COORDINATOR" }],
          warns: [],
        },
      }),
    })
    await open()

    /* The block is on screen — it is a real one, not an empty checklist. */
    expect(host.textContent).toContain("Assign a programme coordinator.")

    await press("Reopen enrolment")

    expect(moved).toHaveBeenCalledWith(
      expect.objectContaining({ status: "OPEN" }),
      expect.anything()
    )
    expect(mocks.toastError).not.toHaveBeenCalled()
  })

  /** And a close is ungated too, for the same reason. */
  it("closes a blocking open programme", async () => {
    mocks.listing.mockReturnValue({
      data: {
        programmes: [aProgramme({ status: "OPEN" })],
        total: 1,
        byStatus: { DRAFT: 0, APPROVED: 0, OPEN: 1, CLOSED: 0, ARCHIVED: 0 },
      },
      isPending: false,
      isError: false,
      error: null,
    })
    mocks.detail.mockReturnValue({
      data: aProgramme({
        status: "OPEN",
        approval: {
          canApprove: false,
          blocks: [{ code: "NO_FIRST_LEVEL_COURSE" }],
          warns: [],
        },
      }),
    })
    await open()
    await press("Close enrolment")

    expect(moved).toHaveBeenCalledWith(
      expect.objectContaining({ status: "CLOSED" }),
      expect.anything()
    )
    expect(mocks.toastError).not.toHaveBeenCalled()
  })

  /**
   * B144 §G9's confirm, in full.
   *
   * THIS USED TO ASSERT `{ danger, label }` AND NOTHING ELSE, which is why
   * §G9's three changes to the title and the body landed under a green suite:
   * the shipped title was "Delete this draft?" — naming no programme — and
   * the body opened with the name and then described the RULE ("A draft
   * nothing references can be deleted") rather than the fact about the one on
   * screen. An operator with two drafts open reads the title first, and "this
   * draft" names neither.
   */
  it("asks §G9's question, naming the programme in the title", async () => {
    await open()
    await press("Delete draft")

    expect(mocks.confirm).toHaveBeenCalledWith({
      title: "Delete B.Sc. Microbiology?",
      body: "It's a draft, so no student or course uses it. This can't be undone.",
      label: "Delete draft",
      danger: true,
      focusCancel: true,
    })
    expect(deleted).toHaveBeenCalled()
  })

  /**
   * FOCUS ON CANCEL — §G9, and the only reason it is worth its own assertion
   * is what Enter then means. `ConfirmProvider` states the normal contract out
   * loud: "In every other confirm the affirmative button holds focus, so
   * Enter means 'do it'." On a delete that cannot be undone, an operator who
   * presses Enter to dismiss a dialog they have not finished reading should
   * not have deleted a programme.
   */
  it("opens that one with Cancel focused, not the delete", async () => {
    await open()
    await press("Delete draft")

    const request = mocks.confirm.mock.calls[0]?.[0] as {
      focusCancel?: boolean
    }

    expect(request.focusCancel).toBe(true)
  })

  it("does not delete when the confirm is declined", async () => {
    mocks.confirm.mockResolvedValue(false)
    await open()
    await press("Delete draft")

    expect(deleted).not.toHaveBeenCalled()
  })

  it("offers no delete past draft", async () => {
    mocks.listing.mockReturnValue({
      data: {
        programmes: [aProgramme({ status: "OPEN" })],
        total: 1,
        byStatus: { DRAFT: 0, APPROVED: 0, OPEN: 1, CLOSED: 0, ARCHIVED: 0 },
      },
      isPending: false,
      isError: false,
      error: null,
    })
    await open()

    expect(labelled("Delete draft")).toBeUndefined()
    expect(labelled("Close enrolment")).toBeTruthy()
  })
})

describe("the write gate", () => {
  /**
   * THE DISCRIMINATING CASE is a signed-in console account holding
   * `programmes.read` and not `programmes.manage` — Support and Read-only both
   * do. An absent session is the route's business, not this component's.
   */
  it("shows a reader the record and none of the controls", async () => {
    mocks.grants.current = ["programmes.read"]
    await open()

    expect(host.textContent).toContain("B.Sc. Microbiology")
    expect(labelled("Approve")).toBeUndefined()
    expect(labelled("Delete draft")).toBeUndefined()
  })

  it("disables the record's own fields for a reader", async () => {
    mocks.grants.current = ["programmes.read"]
    await open()

    for (const field of Array.from(
      host.querySelectorAll("select, input[aria-label='Programme name']")
    )) {
      expect((field as HTMLInputElement).disabled).toBe(true)
    }
  })

  /** The search box is NOT a write and stays usable. */
  it("leaves the search usable for a reader", async () => {
    mocks.grants.current = ["programmes.read"]
    await open()

    const search = host.querySelector(
      "input[aria-label='Search programmes']"
    ) as HTMLInputElement | null

    expect(search?.disabled).toBe(false)
  })
})

describe("the held controls", () => {
  /**
   * ASSERTED SO THEY ARE NOT QUIETLY ADDED. Faculty is ruled not-lifted (Q4
   * keeps it a derived read); Department is drawn as free text an FK cannot
   * take, with no picker anywhere. Both are recorded in
   * DESIGN_QUERY_programmes.md, and a lift that "completed" the card would
   * ship a control that cannot work — a free-text department 422s.
   *
   * THE COORDINATOR IS NO LONGER HERE. It was held on an endpoint I had
   * recorded as missing and which ships; see the coordinator describe block
   * below.
   */
  /**
   * WAS "draws no faculty or department control" — INVERTED, not deleted.
   *
   * It asserted the gap B107 ruling 1 closes. The department is now a picker
   * and the faculty is a read-only derived box, so the half that must still
   * hold is the FACULTY half: it is drawn, and it is not a control. Deleting
   * the test would have lost that, which is the part Q4 is emphatic about.
   */
  it("draws a department control and a faculty that is not one", async () => {
    await open()

    const labels = Array.from(host.querySelectorAll("select, input")).map((f) =>
      f.getAttribute("aria-label")
    )

    expect(labels).toContain("Department")
    expect(labels).not.toContain("Faculty")
    expect(host.textContent).toContain("Faculty")
  })

  /**
   * WAS "offers no new-programme control" — B108 ruling 1 unblocks it by
   * drawing the three required fields rather than relaxing `forCreate`, which
   * is shared with the portal's own setup wizard.
   */
  it("offers the new-programme control", async () => {
    await open()

    expect(host.textContent).toContain("+ New programme")
  })

  it("offers a reader no new-programme control", async () => {
    mocks.grants.current = ["programmes.read"]
    await open()

    expect(host.textContent).not.toContain("+ New programme")
  })

  /** The four that ARE lifted are all present. */
  it("draws the four record fields it can honour", async () => {
    await open()

    const labels = Array.from(host.querySelectorAll("select, input")).map((f) =>
      f.getAttribute("aria-label")
    )

    expect(labels).toContain("Programme type")
    expect(labels).toContain("Duration in years")
    expect(labels).toContain("Study mode")
    expect(labels).toContain("Intake capacity")
    expect(labels).toContain("Programme coordinator")
  })
})

describe("the record's own edits", () => {
  it("saves a type change as soon as it is chosen", async () => {
    await open()

    const select = host.querySelector(
      "select[aria-label='Programme type']"
    ) as HTMLSelectElement

    await act(async () => {
      select.value = "CERTIFICATE"
      select.dispatchEvent(new Event("change", { bubbles: true }))
    })

    expect(saved).toHaveBeenCalledWith(
      expect.objectContaining({
        programmeId: 1,
        payload: { programCategory: "CERTIFICATE" },
      }),
      expect.anything()
    )
  })

  /**
   * CLEARING THE CAPACITY SENDS NULL, NOT ZERO. Null is "no ceiling" and 0 is
   * "admitting nobody" — emptying the box must not be read as the second.
   */
  it("sends null when the capacity is cleared", async () => {
    await open()

    const field = host.querySelector(
      "input[aria-label='Intake capacity']"
    ) as HTMLInputElement

    await type(field, "")

    expect(saved).toHaveBeenCalledWith(
      expect.objectContaining({ payload: { intakeCapacity: null } }),
      expect.anything()
    )
  })

  /**
   * WAS "sends a zero capacity as zero" — B107 ruling 9 replaces that
   * behaviour. 0 used to be sent as "admitting nobody"; the ruling refuses it,
   * because a 0 in this box is almost always a cleared field typed over, and
   * blank — not 0 — is how "no limit" is said.
   *
   * THE API STILL TAKES 0 HAPPILY, so the refusal has to be here: a round
   * trip would succeed and the operator would be told nothing.
   */
  it("refuses a zero capacity and sends nothing", async () => {
    await open()

    const field = host.querySelector(
      "input[aria-label='Intake capacity']"
    ) as HTMLInputElement

    await type(field, "0")

    expect(saved).not.toHaveBeenCalled()
    expect(mocks.toastError).toHaveBeenCalledWith(
      "Enter at least 1, or leave it blank for no limit."
    )
  })

  it("refuses a capacity over the ceiling and sends nothing", async () => {
    await open()

    const field = host.querySelector(
      "input[aria-label='Intake capacity']"
    ) as HTMLInputElement

    await type(field, "100001")

    expect(saved).not.toHaveBeenCalled()
    expect(mocks.toastError).toHaveBeenCalledWith(
      "That's more than 100,000 — check the number."
    )
  })

  /** Blank is no limit, and still saves as null. */
  it("still sends a cleared capacity as null", async () => {
    mocks.detail.mockReturnValue({ data: aProgramme({ intakeCapacity: 300 }) })
    await open()

    const field = host.querySelector(
      "input[aria-label='Intake capacity']"
    ) as HTMLInputElement

    await type(field, "")

    expect(saved).toHaveBeenCalledWith(
      expect.objectContaining({ payload: { intakeCapacity: null } }),
      expect.anything()
    )
  })

  /** A name edit commits on blur, and an unchanged name sends nothing. */
  it("does not save a name that was not changed", async () => {
    await open()

    const field = host.querySelector(
      "input[aria-label='Programme name']"
    ) as HTMLInputElement

    await act(async () => {
      field.dispatchEvent(new Event("focus", { bubbles: true }))
      field.dispatchEvent(new Event("blur", { bubbles: true }))
    })

    expect(saved).not.toHaveBeenCalled()
  })
})

describe("the form controls", () => {
  /**
   * TWO RULES THE CANVAS CANNOT CARRY ACROSS VERBATIM.
   *
   * Its `<style>` block ends `input, select { font-family: Geist }` — a
   * per-page rule with no production equivalent, and form controls do not
   * inherit font-family. Without an explicit value every field renders in the
   * UA's control font.
   *
   * And all nine canvas selects carry `outline: none`, which
   * platform-tokens.css:199-202 rules must be deleted rather than lifted: an
   * inline none beats the :focus-visible rule outright and would strip the
   * ruled focus ring from the whole screen.
   */
  it("gives every control an inherited font and no inline outline", async () => {
    await open()

    const fields = Array.from(host.querySelectorAll("input, select, button"))

    expect(fields.length).toBeGreaterThan(0)

    for (const field of fields) {
      const style = (field as HTMLElement).style

      expect(style.fontFamily).not.toBe("")
      expect(style.outline).toBe("")
    }
  })
})

describe("the coordinator select", () => {
  const coordinator = () =>
    host.querySelector(
      "select[aria-label='Programme coordinator']"
    ) as HTMLSelectElement | null

  it("offers Not assigned and every lecturer the directory answers", async () => {
    await open()

    const options = Array.from(coordinator()?.options ?? []).map(
      (option) => option.textContent
    )

    expect(options).toEqual([
      "Not assigned",
      "Dr. Amina Yusuf · Microbiology",
      "Prof. Ibrahim Garba · Microbiology",
    ])
  })

  it("saves the chosen lecturer's id", async () => {
    await open()

    const select = coordinator() as HTMLSelectElement

    await act(async () => {
      select.value = "10"
      select.dispatchEvent(new Event("change", { bubbles: true }))
    })

    expect(saved).toHaveBeenCalledWith(
      expect.objectContaining({ payload: { coordinatorUserId: 10 } }),
      expect.anything()
    )
  })

  /**
   * CLEARING IT SENDS NULL, which is a real edit: NO_COORDINATOR starts
   * blocking again, and that is the truth about a programme nobody is running.
   * Sending 0, or omitting the key, would both read as "no change".
   */
  it("clears the coordinator with an explicit null", async () => {
    mocks.detail.mockReturnValue({
      data: aProgramme({
        coordinatorUserId: 9,
        coordinatorName: "Dr. Amina Yusuf",
      }),
    })
    await open()

    const select = coordinator() as HTMLSelectElement

    await act(async () => {
      select.value = ""
      select.dispatchEvent(new Event("change", { bubbles: true }))
    })

    expect(saved).toHaveBeenCalledWith(
      expect.objectContaining({ payload: { coordinatorUserId: null } }),
      expect.anything()
    )
  })

  /**
   * THE CURRENT COORDINATOR IS ALWAYS AN OPTION, even when the directory page
   * does not contain them.
   *
   * The directory is paged at 50 and this select is not a search, so a school
   * with more lecturers than that can have a coordinator who is simply not on
   * the page. Without the extra option the control would show "Not assigned"
   * for a programme that HAS one — and saving any other choice would read as a
   * change from nothing rather than a replacement.
   */
  it("keeps a coordinator who is off the directory page", async () => {
    mocks.detail.mockReturnValue({
      data: aProgramme({
        coordinatorUserId: 404,
        coordinatorName: "Dr. Hadiza Bello",
      }),
    })
    await open()

    const select = coordinator() as HTMLSelectElement

    expect(select.value).toBe("404")
    expect(
      Array.from(select.options).map((option) => option.textContent)
    ).toContain("Dr. Hadiza Bello")
  })

  /** And is not duplicated when they ARE on the page. */
  it("does not double an on-page coordinator", async () => {
    mocks.detail.mockReturnValue({
      data: aProgramme({
        coordinatorUserId: 9,
        coordinatorName: "Dr. Amina Yusuf",
      }),
    })
    await open()

    const names = Array.from(coordinator()?.options ?? []).map(
      (option) => option.textContent
    )

    expect(names.filter((n) => n?.startsWith("Dr. Amina Yusuf"))).toHaveLength(
      1
    )
  })

  /**
   * A PAYLOAD MISSING THE KEY DRAWS NO PHANTOM OPTION.
   *
   * The type says `number | null` and the serializer always sends the key, so
   * this is defence rather than a case the API produces. It is tested because
   * the guard is `typeof === "number"` and not `!== null`, and the looser form
   * passes every other test here — `undefined !== null` is true, so it renders
   * an <option value="undefined"> that selects nothing and saves NaN.
   *
   * I hit exactly that while writing these tests, from a fixture that omitted
   * the field. The fixture is fixed; this keeps the guard honest.
   */
  it("draws no option for a payload with no coordinator key", async () => {
    mocks.detail.mockReturnValue({
      data: aProgramme({
        coordinatorUserId: undefined as unknown as null,
        coordinatorName: undefined as unknown as null,
      }),
    })
    await open()

    const options = Array.from(coordinator()?.options ?? []).map(
      (option) => option.value
    )

    expect(options).not.toContain("undefined")
    expect(options).toEqual(["", "9", "10"])
  })

  /** A reader sees it and cannot change it. */
  it("is disabled for a reader", async () => {
    mocks.grants.current = ["programmes.read"]
    await open()

    expect(coordinator()?.disabled).toBe(true)
  })

  /**
   * AND SURVIVES THE DIRECTORY BEING REFUSED. The directory is gated on
   * `tenant_data.read`, which READ_ONLY does not hold while it does hold
   * `programmes.read` — so this read can legitimately answer nothing for an
   * account that can see the card. The select must still draw.
   */
  it("still draws when the directory answers nothing", async () => {
    mocks.directory.mockReturnValue({ data: undefined })
    await open()

    const options = Array.from(coordinator()?.options ?? []).map(
      (option) => option.textContent
    )

    expect(options).toEqual(["Not assigned"])
  })
})

describe("the courses card", () => {
  const LADDER = {
    usesLevels: true,
    courseCount: 2,
    unitTotal: 6,
    withoutLecturerCount: 1,
    levels: [
      {
        id: 100,
        name: "100 Level",
        numericValue: 100,
        courseCount: 2,
        courses: [
          {
            id: 1,
            courseId: 11,
            code: "MCB 101",
            title: "Introductory Microbiology",
            creditUnits: 3,
            curriculumSemester: 1,
            isRequired: true,
            levelId: 100,
            levelName: "100 Level",
            otherProgrammeCount: 0,
            offeringId: 55,
            lecturers: [
              {
                lecturerId: 9,
                name: "Dr. Amina Yusuf",
                designation: "Senior Lecturer",
                role: "PRIMARY",
                facultyName: "Science",
                isCrossFaculty: false,
              },
            ],
            hasNoLecturer: false,
          },
          {
            id: 2,
            courseId: 12,
            code: "CHM 101",
            title: "General Chemistry I",
            creditUnits: 3,
            curriculumSemester: 2,
            isRequired: true,
            levelId: 100,
            levelName: "100 Level",
            otherProgrammeCount: 0,
            offeringId: null,
            lecturers: [],
            hasNoLecturer: true,
          },
        ],
      },
      {
        id: 200,
        name: "200 Level",
        numericValue: 200,
        courseCount: 0,
        courses: [],
      },
    ],
    coursesOutsideTheLadder: [],
  }

  /** No ladder read yet means no card, not an empty one. */
  it("draws no card before the ladder lands", async () => {
    await open()

    expect(host.textContent).not.toContain("Courses & lecturers")
  })

  it("draws the summary, the rungs and the rows", async () => {
    mocks.ladder.mockReturnValue({ data: LADDER })
    await open()

    expect(host.textContent).toContain("Courses & lecturers")
    expect(host.textContent).toContain(
      "2 courses · 6 units · 1 without a lecturer"
    )
    expect(host.textContent).toContain("100 Level · 2")
    expect(host.textContent).toContain("200 Level · 0")
    expect(host.textContent).toContain("MCB 101")
    expect(host.textContent).toContain("Introductory Microbiology")
    expect(host.textContent).toContain("Dr. Amina Yusuf")
    expect(host.textContent).toContain("No lecturer")
  })

  /** The first rung is shown without a click, matching the chips' default. */
  it("shows the first rung's courses on arrival", async () => {
    mocks.ladder.mockReturnValue({ data: LADDER })
    await open()

    expect(host.textContent).toContain("MCB 101")
    expect(host.textContent).not.toContain("No courses at")
  })

  /**
   * The empty line NAMES THE RUNG as of B107 ruling 4 — it used to read "this
   * level", which on a narrow pane has to be resolved by scrolling back up to
   * see which chip is pressed.
   */
  it("switches rung and names the one that holds nothing", async () => {
    mocks.ladder.mockReturnValue({ data: LADDER })
    await open()
    await press("200 Level · 0")

    expect(host.textContent).toContain("No courses at 200 Level yet.")
    expect(host.textContent).not.toContain("MCB 101")
  })

  /**
   * THE SUMMARY DOES NOT CHANGE WITH THE RUNG. It is counted over the whole
   * programme (`:206` reduces every level's courses concatenated), so an
   * operator clicking between chips sees one set of figures — and a summary
   * recomputed per level would silently disagree with the card's own title.
   */
  it("keeps the summary when the rung changes", async () => {
    mocks.ladder.mockReturnValue({ data: LADDER })
    await open()
    await press("200 Level · 0")

    expect(host.textContent).toContain(
      "2 courses · 6 units · 1 without a lecturer"
    )
  })

  /** A null semester is not drawn as a confident "2nd". */
  it("does not invent a semester", async () => {
    mocks.ladder.mockReturnValue({
      data: {
        ...LADDER,
        levels: [
          {
            ...LADDER.levels[0],
            courses: [
              { ...LADDER.levels[0].courses[0], curriculumSemester: null },
            ],
          },
        ],
      },
    })
    await open()

    expect(host.textContent).toContain("—")
  })

  /**
   * AN EXISTING COURSE ROW IS STILL NOT INLINE-EDITABLE.
   *
   * This used to assert the card held NO input at all, on the premise that
   * "every course write in the estate is still a tenant route". That premise
   * is now false — the console has `addCourse`, `updateCourse` and
   * `removeCourse` routes, and S8.15's add row ships here, because without it
   * a programme could not be opened from the console at all.
   *
   * The claim worth keeping is narrower and unchanged: the code, title and
   * units of a course that EXISTS are not editable from this screen. A
   * course's own fields are shared by every programme teaching it, so editing
   * them here would change other programmes' cards from a screen showing one.
   * The only inputs in the card are the add row's own three.
   */
  it("draws no inline course edits", async () => {
    mocks.ladder.mockReturnValue({ data: LADDER })
    await open()

    const card = Array.from(host.querySelectorAll("div")).find((node) =>
      node.textContent?.startsWith("Courses & lecturers")
    )

    expect(card).toBeTruthy()

    // Named, not counted: a count would pass again the moment somebody adds
    // a fourth input for something else.
    expect(
      Array.from(card?.querySelectorAll("input") ?? []).map((node) =>
        node.getAttribute("aria-label")
      )
    ).toEqual(["Course code", "Course title", "Credit units"])

    /* The only select in the card is the lecturer assign. */
    const selects = Array.from(card?.querySelectorAll("select") ?? [])

    expect(
      selects.every((node) =>
        node.getAttribute("aria-label")?.startsWith("Assign a lecturer")
      )
    ).toBe(true)
  })

  /**
   * THE DRAWN SIX-COLUMN TEMPLATE IS KEPT, gutter included, so the header and
   * the rows stay aligned and the write half is a pure addition rather than a
   * re-template.
   */
  it("keeps the drawn column template on the header and the rows", async () => {
    mocks.ladder.mockReturnValue({ data: LADDER })
    await open()

    const grids = Array.from(host.querySelectorAll("div")).filter(
      (node) =>
        (node as HTMLElement).style.gridTemplateColumns ===
        "90px minmax(0,1.3fr) 54px 54px minmax(0,1.6fr) 26px"
    )

    /* One header plus two rows. */
    expect(grids).toHaveLength(3)
  })
})

describe("the lecturer controls on a course", () => {
  const LADDER_WITH = {
    usesLevels: true,
    courseCount: 1,
    unitTotal: 3,
    withoutLecturerCount: 0,
    levels: [
      {
        id: 100,
        name: "100 Level",
        numericValue: 100,
        courseCount: 1,
        courses: [
          {
            id: 1,
            courseId: 11,
            code: "MCB 101",
            title: "Introductory Microbiology",
            creditUnits: 3,
            curriculumSemester: 1,
            isRequired: true,
            levelId: 100,
            levelName: "100 Level",
            otherProgrammeCount: 0,
            offeringId: 55,
            lecturers: [
              {
                lecturerId: 9,
                name: "Dr. Amina Yusuf",
                designation: "Senior Lecturer",
                role: "PRIMARY",
                facultyName: "Science",
                isCrossFaculty: false,
              },
            ],
            hasNoLecturer: false,
          },
        ],
      },
    ],
    coursesOutsideTheLadder: [],
  }

  const assignSelect = () =>
    host.querySelector(
      "select[aria-label='Assign a lecturer to MCB 101']"
    ) as HTMLSelectElement | null

  const unassignButton = () =>
    Array.from(host.querySelectorAll("button")).find(
      (b) =>
        b.getAttribute("aria-label") === "Unassign Dr. Amina Yusuf from MCB 101"
    )

  it("offers + Assign and the lecturers not already on the course", async () => {
    mocks.ladder.mockReturnValue({ data: LADDER_WITH })
    await open()

    expect(
      Array.from(assignSelect()?.options ?? []).map((o) => o.textContent)
    ).toEqual(["+ Assign", "Prof. Ibrahim Garba"])
  })

  it("assigns the chosen lecturer to the course's offering", async () => {
    mocks.ladder.mockReturnValue({ data: LADDER_WITH })
    await open()

    const select = assignSelect() as HTMLSelectElement

    await act(async () => {
      select.value = "10"
      select.dispatchEvent(new Event("change", { bubbles: true }))
    })

    expect(assigned).toHaveBeenCalledWith(
      expect.objectContaining({
        programmeId: 1,
        offeringId: 55,
        lecturerId: 10,
      }),
      expect.anything()
    )
  })

  /** Choosing the placeholder is not a choice. */
  it("does nothing when + Assign itself is chosen", async () => {
    mocks.ladder.mockReturnValue({ data: LADDER_WITH })
    await open()

    const select = assignSelect() as HTMLSelectElement

    await act(async () => {
      select.value = ""
      select.dispatchEvent(new Event("change", { bubbles: true }))
    })

    expect(assigned).not.toHaveBeenCalled()
  })

  it("takes a lecturer off from the chip's own control", async () => {
    mocks.ladder.mockReturnValue({ data: LADDER_WITH })
    await open()

    await act(async () => {
      unassignButton()?.dispatchEvent(
        new MouseEvent("click", { bubbles: true })
      )
    })

    expect(unassigned).toHaveBeenCalledWith(
      expect.objectContaining({
        programmeId: 1,
        offeringId: 55,
        lecturerId: 9,
      }),
      expect.anything()
    )
  })

  /**
   * NEITHER CONTROL IS DRAWN FOR A COURSE THAT IS NOT OFFERED THIS SEMESTER.
   *
   * An assignment is to an offering — `course_offering_lecturers.offering_id`
   * — so a course nobody is teaching has nothing to attach one to. The ladder
   * answers `offeringId: null` for it. A select that refused on every press
   * would be worse than none, and the state has no drawn treatment at all.
   */
  it("draws neither control for a course with no offering", async () => {
    mocks.ladder.mockReturnValue({
      data: {
        ...LADDER_WITH,
        levels: [
          {
            ...LADDER_WITH.levels[0],
            courses: [
              { ...LADDER_WITH.levels[0].courses[0], offeringId: null },
            ],
          },
        ],
      },
    })
    await open()

    expect(assignSelect()).toBeNull()
    expect(unassignButton()).toBeUndefined()

    /* The row itself still draws — the course is real, just not offered. */
    expect(host.textContent).toContain("MCB 101")
    expect(host.textContent).toContain("Dr. Amina Yusuf")
  })

  /** A reader sees the lecturers and neither control. */
  it("draws neither control for a reader", async () => {
    mocks.grants.current = ["programmes.read"]
    mocks.ladder.mockReturnValue({ data: LADDER_WITH })
    await open()

    expect(host.textContent).toContain("Dr. Amina Yusuf")
    expect(assignSelect()).toBeNull()
    expect(unassignButton()).toBeUndefined()
  })

  /**
   * THE FACULTY SUFFIX IS THE SERVER'S RULE, NOT THE CANVAS'S BARE `!==`.
   * With no programme faculty — the common production case — nobody is
   * "from another faculty", because there is no faculty to be outside of.
   */
  it("suffixes nobody when the programme has no faculty", async () => {
    mocks.detail.mockReturnValue({
      data: aProgramme({ facultyName: null }),
    })
    mocks.directory.mockReturnValue({
      data: {
        data: [
          {
            id: 10,
            name: "Dr. Tunde Ojo",
            affiliation: "Civil",
            faculty: "Engineering",
          },
        ],
        total: 1,
      },
    })
    mocks.ladder.mockReturnValue({ data: LADDER_WITH })
    await open()

    expect(
      Array.from(assignSelect()?.options ?? []).map((o) => o.textContent)
    ).toEqual(["+ Assign", "Dr. Tunde Ojo"])
  })
})

describe("the history card", () => {
  it("draws a sentence with who and when", async () => {
    mocks.history.mockReturnValue({
      data: [
        {
          id: 3,
          action: "PROGRAMME_CREATED",
          byName: "A. Rivera",
          at: "2026-10-20T09:00:00.000Z",
          oldValues: null,
          newValues: null,
          labels: null,
        },
      ],
    })
    await open()

    expect(host.textContent).toContain("History")
    expect(host.textContent).toContain("Created")
    expect(host.textContent).toContain("A. Rivera · 20 Oct 2026")
  })

  /** A row with no template is not drawn as a blank line. */
  it("draws nothing for an untemplated action", async () => {
    mocks.history.mockReturnValue({
      data: [
        {
          id: 4,
          action: "PROGRAMME_FIELD_CHANGED",
          byName: "A. Rivera",
          at: "2026-10-20T09:00:00.000Z",
          oldValues: null,
          newValues: null,
          labels: null,
        },
      ],
    })
    await open()

    expect(host.textContent).toContain("History")
    expect(host.textContent).not.toContain("A. Rivera")
  })
})

/**
 * THE DEPARTMENT PICKER — B107 ruling 1, mounted.
 *
 * The derivations are asserted without a DOM in programme-department.test.ts.
 * What only a mount shows is which of them reaches the screen: that the select
 * carries the school's rows, that its placeholder cannot be chosen, that the
 * faculty box is not a control, and that an edit sends `departmentId`.
 */
describe("the department picker", () => {
  it("offers the active departments, the chosen one selected", async () => {
    await open()

    const select = host.querySelector(
      "select[aria-label='Department']"
    ) as HTMLSelectElement

    expect(select.value).toBe("11")
    expect(
      Array.from(select.options).map((option) => option.textContent)
    ).toEqual([
      "Choose a department",
      "Microbiology · Science",
      "Public Law · Law",
    ])
  })

  /**
   * ACCEPTED CUT 2 — a department cannot be cleared once set. The canvas
   * clears it (`:223`, "Department cleared"), but `forUpdate` validates
   * `departmentId` as `sometimes|integer` with no `nullable`, so a null would
   * 422. A selectable placeholder would offer an operator a write the API
   * refuses.
   */
  it("draws the placeholder but will not let it be chosen", async () => {
    await open()

    const placeholder = host.querySelector(
      "select[aria-label='Department'] option[value='']"
    ) as HTMLOptionElement

    expect(placeholder.textContent).toBe("Choose a department")
    expect(placeholder.disabled).toBe(true)
  })

  it("keeps a retired department the programme points at, and still offers it", async () => {
    mocks.detail.mockReturnValue({ data: aProgramme({ departmentId: 13 }) })

    await open()

    const select = host.querySelector(
      "select[aria-label='Department']"
    ) as HTMLSelectElement

    expect(select.value).toBe("13")
    expect(
      Array.from(select.options).map((option) => option.textContent)
    ).toContain("Physics · Science · inactive")
  })

  it("does not offer the retired one to a programme that points elsewhere", async () => {
    await open()

    expect(
      Array.from(
        host.querySelectorAll("select[aria-label='Department'] option")
      ).map((option) => option.textContent)
    ).not.toContain("Physics · Science · inactive")
  })

  it("saves departmentId as soon as a department is chosen", async () => {
    await open()

    const select = host.querySelector(
      "select[aria-label='Department']"
    ) as HTMLSelectElement

    await act(async () => {
      select.value = "12"
      select.dispatchEvent(new Event("change", { bubbles: true }))
    })

    expect(saved).toHaveBeenCalledWith(
      {
        tenantId: 7,
        programmeId: 1,
        payload: { departmentId: 12 },
      },
      expect.anything()
    )
  })

  /** Ruling 1's unset border: the open block, coloured like one. */
  it("warns on the border while nothing is chosen", async () => {
    mocks.detail.mockReturnValue({ data: aProgramme({ departmentId: null }) })

    await open()

    const select = host.querySelector(
      "select[aria-label='Department']"
    ) as HTMLSelectElement

    expect(select.style.borderColor).toBe("var(--warn)")
  })

  it("goes neutral on the border once one is chosen", async () => {
    await open()

    const select = host.querySelector(
      "select[aria-label='Department']"
    ) as HTMLSelectElement

    expect(select.style.borderColor).toBe("var(--line-strong)")
  })

  it("draws the chosen department's faculty, read-only", async () => {
    mocks.detail.mockReturnValue({ data: aProgramme({ departmentId: 12 }) })

    await open()

    expect(host.textContent).toContain("Law")
    expect(
      host.querySelector(
        "select[aria-label='Faculty'], input[aria-label='Faculty']"
      )
    ).toBeNull()
  })

  it("says the department sets the faculty when none is chosen", async () => {
    mocks.detail.mockReturnValue({ data: aProgramme({ departmentId: null }) })

    await open()

    expect(host.textContent).toContain("Set by the department")
  })

  describe("when the school has no departments", () => {
    beforeEach(() => {
      mocks.departments.mockReturnValue({ data: [] })
    })

    it("replaces the select with the warn box, naming the school", async () => {
      await open()

      expect(host.querySelector("select[aria-label='Department']")).toBeNull()
      expect(host.textContent).toContain(
        "No departments set up for Kano Poly yet."
      )
    })

    /**
     * B139 §6b: the refusal now names the tab that fixes it, which is one
     * click away in the row above. What it must still never name is B107's
     * guessed "Academics → Departments", a console destination that has never
     * existed.
     */
    it("names the tab that fixes it, and not the screen that never existed", async () => {
      await open()

      expect(host.textContent).not.toContain("Academics")
      expect(host.textContent).toContain(
        "Add them under Faculties & departments, then choose one here."
      )
    })
  })
})

/**
 * THE CHECKLIST COPY — ruling 1 replaces "Add a department." with "Choose a
 * department.", because there is now a control that chooses one.
 */
describe("the approval checklist's department line", () => {
  it("tells the operator to choose, not to add", async () => {
    mocks.detail.mockReturnValue({
      data: aProgramme({
        departmentId: null,
        approval: {
          canApprove: false,
          blocks: [{ code: "NO_DEPARTMENT" }],
          warns: [],
        },
      }),
    })

    await open()

    expect(host.textContent).toContain("Choose a department.")
    expect(host.textContent).not.toContain("Add a department.")
  })
})

/**
 * DURATION AND CAPACITY MOUNTED — B107 rulings 4, 5, 6 and 9.
 *
 * The sentences are asserted without a DOM in programme-duration.test.ts.
 * What only a mount shows is that the duration select reaches the toast with
 * the LADDER and the OLD duration (the two things it cannot get from the
 * event), and that a refusal envelope is reworded rather than passed through.
 */
describe("changing the duration", () => {
  const SIX = {
    usesLevels: true,
    courseCount: 0,
    unitTotal: 0,
    withoutLecturerCount: 0,
    coursesOutsideTheLadder: [],
    levels: [100, 200, 300, 400, 500, 600].map((value) => ({
      id: value,
      name: `${value} Level`,
      numericValue: value,
      courseCount: 0,
      courses: [],
    })),
  }

  const duration = () =>
    host.querySelector(
      "select[aria-label='Duration in years']"
    ) as HTMLSelectElement

  async function choose(years: string) {
    const select = duration()

    await act(async () => {
      select.value = years
      select.dispatchEvent(new Event("change", { bubbles: true }))
    })
  }

  /** Ruling 5 — the toast names what went, from the ladder. */
  it("names the removed rungs in the success toast", async () => {
    mocks.ladder.mockReturnValue({ data: SIX })
    mocks.detail.mockReturnValue({ data: aProgramme({ durationYears: 6 }) })
    await open()

    await choose("2")

    expect(saved).toHaveBeenCalledWith(
      expect.objectContaining({ payload: { durationYears: 2 } }),
      expect.anything()
    )

    /* The toast text is the third argument, which `save` passes to onSuccess. */
    const options = saved.mock.calls.at(-1)?.[1] as {
      onSuccess: () => void
    }

    await act(async () => options.onSuccess())

    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "Duration → 2 years. 300 Level, 400 Level, 500 Level and 600 Level were empty and have been removed."
    )
  })

  /**
   * THE OLD DURATION COMES FROM `programme`, not the event. If the handler
   * read the new value for both, every change would look like a shrink from
   * itself and name nothing.
   */
  it("stays plain when the duration grows", async () => {
    mocks.ladder.mockReturnValue({ data: SIX })
    mocks.detail.mockReturnValue({ data: aProgramme({ durationYears: 2 }) })
    await open()

    await choose("5")

    const options = saved.mock.calls.at(-1)?.[1] as { onSuccess: () => void }

    await act(async () => options.onSuccess())

    expect(mocks.toastSuccess).toHaveBeenCalledWith("Duration → 5 years.")
  })

  /**
   * Ruling 6 — the guard's envelope is reworded. The server's own sentence is
   * "Something is still at a level this change would remove.", which names no
   * figures and no remedy.
   */
  it("words the levels-in-use refusal from the envelope", async () => {
    mocks.ladder.mockReturnValue({ data: SIX })
    mocks.detail.mockReturnValue({ data: aProgramme({ durationYears: 6 }) })
    await open()

    await choose("3")

    const options = saved.mock.calls.at(-1)?.[1] as {
      onError: (error: unknown) => void
    }

    await act(async () =>
      options.onError({
        status: 409,
        data: {
          error: {
            code: "PROGRAMME_LEVELS_IN_USE",
            message: "Something is still at a level this change would remove.",
            requestedDurationYears: 3,
            levels: [
              {
                id: 400,
                name: "400 Level",
                numericValue: 400,
                holds: { courses: 7, students: 40 },
              },
            ],
          },
        },
      })
    )

    expect(mocks.toastError).toHaveBeenCalledWith(
      "Can't shorten to 3 years — 400 Level still holds 7 courses and 40 students. First unassign the courses from this programme and move the students to a level that stays."
    )
  })

  /**
   * ANOTHER REFUSAL IS NOT REWORDED. The code is what selects the wording; a
   * different refusal that happened to carry a `levels` field would otherwise
   * be described as a duration problem.
   */
  it("leaves an unrelated refusal to the server's words", async () => {
    mocks.ladder.mockReturnValue({ data: SIX })
    await open()

    await choose("3")

    const options = saved.mock.calls.at(-1)?.[1] as {
      onError: (error: unknown) => void
    }

    await act(async () =>
      /*
       * SHAPED LIKE THE DURATION REFUSAL, carrying both of the fields the
       * wording reads, and differing ONLY in its code. Without them the test
       * passed because the envelope was empty, not because the code was
       * checked — deleting the code check survived the whole suite.
       */
      options.onError({
        status: 409,
        data: {
          error: {
            code: "PROGRAMME_IN_USE",
            message: "Students are enrolled.",
            requestedDurationYears: 3,
            levels: [
              {
                id: 400,
                name: "400 Level",
                numericValue: 400,
                holds: { courses: 7, students: 40 },
              },
            ],
          },
        },
      })
    )

    /* One argument — B144 §A1. The refusal's own sentence is the toast, and
     * "That change did not save." was B110's catch-all, withdrawn by §B7. */
    expect(mocks.toastError).toHaveBeenCalledWith("Students are enrolled.")
  })
})

/** Ruling 9's drawn copy, and ruling 4's cohort card. */
describe("the capacity field's own words", () => {
  it("suffixes the figure with students and offers No limit as the placeholder", async () => {
    await open()

    const field = host.querySelector(
      "input[aria-label='Intake capacity']"
    ) as HTMLInputElement

    expect(field.placeholder).toBe("No limit")
    expect(host.textContent).toContain("students")
  })

  /**
   * B108: the note shows "(when blank)", which is the canvas's own
   * `capNote: p.capacity == null ? … : ""`. THE PAIR IS WHAT DISCRIMINATES —
   * the default fixture has a capacity of 120, so a note drawn
   * unconditionally passes the first of these and fails the second.
   */
  it("says blank is no limit only while the field is blank", async () => {
    mocks.detail.mockReturnValue({ data: aProgramme({ intakeCapacity: null }) })
    await open()

    expect(host.textContent).toContain("Blank means no limit.")
  })

  it("drops the note once a capacity is set", async () => {
    mocks.detail.mockReturnValue({ data: aProgramme({ intakeCapacity: 120 }) })
    await open()

    expect(host.textContent).not.toContain("Blank means no limit.")
  })

  /**
   * The ruling's "Advisory — {n} admitted so far." is NOT drawn: nothing
   * serves an admitted count. This asserts the absence so a later lift has to
   * delete the test deliberately rather than inventing the figure.
   */
  it("draws no advisory line, which has no data behind it", async () => {
    await open()

    expect(host.textContent).not.toContain("Advisory")
    expect(host.textContent).not.toContain("admitted so far")
  })
})

describe("a cohort programme's courses card", () => {
  const COHORT = {
    usesLevels: false,
    courseCount: 0,
    unitTotal: 0,
    withoutLecturerCount: 0,
    coursesOutsideTheLadder: [],
    levels: [],
  }

  it("says why there are no chips, and draws none", async () => {
    mocks.ladder.mockReturnValue({ data: COHORT })
    await open()

    expect(host.textContent).toContain(
      "Cohort programme \u00b7 no levels. Courses are listed in the order they're taught."
    )
    expect(host.textContent).not.toContain("100 Level")
  })

  /**
   * RULINGS_B158 §5's "List heading: 'Courses'", and the pair that makes the
   * assertion mean something: the heading is drawn for a COHORT programme and
   * NOT for a levelled one, whose table is already headed by the pressed
   * chip. Asserting only the cohort side would pass against a heading drawn
   * unconditionally, which would name a levelled programme's list twice.
   */
  it("heads a cohort list, and leaves a levelled one to its chip", async () => {
    mocks.ladder.mockReturnValue({ data: COHORT })
    await open()

    const cohort = host.textContent ?? ""

    expect(cohort).toContain("Courses")
    expect(cohort).toContain("Cohort programme")

    mocks.ladder.mockReturnValue({
      data: {
        ...COHORT,
        usesLevels: true,
        levels: [{ id: 4, name: "100 Level", courseCount: 0, courses: [] }],
      },
    })
    await open()

    expect(host.textContent).not.toContain("Cohort programme")
  })

  it("names the cohort in its empty state, not a level", async () => {
    mocks.ladder.mockReturnValue({ data: COHORT })
    await open()

    expect(host.textContent).toContain("No courses in this cohort yet.")
    expect(host.textContent).not.toContain("No courses at")
  })
})

/** Ruling 4's Structure select, mounted. */
describe("the structure select", () => {
  const structure = () =>
    host.querySelector("select[aria-label='Structure']") as HTMLSelectElement

  async function choose(value: string) {
    const select = structure()

    await act(async () => {
      select.value = value
      select.dispatchEvent(new Event("change", { bubbles: true }))
    })
  }

  const withCourseAt200 = {
    usesLevels: true,
    courseCount: 1,
    unitTotal: 3,
    withoutLecturerCount: 0,
    coursesOutsideTheLadder: [],
    levels: [
      {
        id: 100,
        name: "100 Level",
        numericValue: 100,
        courseCount: 0,
        courses: [],
      },
      {
        id: 200,
        name: "200 Level",
        numericValue: 200,
        courseCount: 1,
        courses: [
          {
            id: 1,
            courseId: 11,
            code: "MCB 201",
            title: "Microbial Genetics",
            creditUnits: 3,
            curriculumSemester: 1,
            isRequired: true,
            levelId: 200,
            levelName: "200 Level",
            otherProgrammeCount: 0,
            offeringId: 55,
            lecturers: [],
          },
        ],
      },
    ],
  }

  it("shows by level for a programme that uses levels", async () => {
    await open()

    expect(structure().value).toBe("levels")
    expect(
      Array.from(structure().options).map((option) => option.textContent)
    ).toEqual(["By level", "Cohort · no levels"])
  })

  it("shows cohort for a programme that is one", async () => {
    mocks.detail.mockReturnValue({ data: aProgramme({ isCohortBased: true }) })
    await open()

    expect(structure().value).toBe("cohort")
  })

  it("saves the switch when nothing would be stranded", async () => {
    mocks.ladder.mockReturnValue({
      data: { ...withCourseAt200, levels: [withCourseAt200.levels[0]!] },
    })
    await open()

    await choose("cohort")

    expect(saved).toHaveBeenCalledWith(
      expect.objectContaining({ payload: { isCohortBased: true } }),
      expect.anything()
    )
  })

  /**
   * THE CLIENT HALF OF THE GUARD: the sentence lands and NOTHING IS SENT.
   * The server would refuse the same write with the same words, so this is a
   * round trip saved, not a second opinion.
   */
  it("refuses the switch and sends nothing when a later rung holds a course", async () => {
    mocks.ladder.mockReturnValue({ data: withCourseAt200 })
    await open()

    await choose("cohort")

    expect(saved).not.toHaveBeenCalled()
    expect(mocks.toastError).toHaveBeenCalledWith(
      "Move every course to 100 Level before switching to a cohort."
    )
  })

  /** Going back the other way strands nothing and is never refused. */
  it("leaves a cohort without refusing", async () => {
    mocks.detail.mockReturnValue({ data: aProgramme({ isCohortBased: true }) })
    mocks.ladder.mockReturnValue({ data: withCourseAt200 })
    await open()

    await choose("levels")

    expect(saved).toHaveBeenCalledWith(
      expect.objectContaining({ payload: { isCohortBased: false } }),
      expect.anything()
    )
  })

  it("says which way the structure went", async () => {
    mocks.ladder.mockReturnValue({
      data: { ...withCourseAt200, levels: [withCourseAt200.levels[0]!] },
    })
    await open()

    await choose("cohort")

    const options = saved.mock.calls.at(-1)?.[1] as { onSuccess: () => void }

    await act(async () => options.onSuccess())

    expect(mocks.toastSuccess).toHaveBeenCalledWith("Structure → cohort.")
  })
})

/** B107 ruling 15, mounted: the chip tail, the semester cycle, the warn box. */
describe("the course row's own cells", () => {
  const course = (over: Record<string, unknown> = {}) => ({
    id: 1,
    courseId: 11,
    code: "MCB 101",
    title: "Introductory Microbiology",
    creditUnits: 3,
    curriculumSemester: 1,
    isRequired: true,
    levelId: 100,
    levelName: "100 Level",
    otherProgrammeCount: 0,
    offeringId: 55,
    hasNoLecturer: false,
    lecturers: [
      {
        lecturerId: 9,
        name: "Dr. Amina Yusuf",
        designation: "Lecturer I",
        role: null,
        facultyName: "Science",
        isCrossFaculty: false,
      },
    ],
    ...over,
  })

  const ladderOf = (courses: unknown[], outside: unknown[] = []) => ({
    usesLevels: true,
    courseCount: courses.length,
    unitTotal: 3,
    withoutLecturerCount: 0,
    coursesOutsideTheLadder: outside,
    levels: [
      {
        id: 100,
        name: "100 Level",
        numericValue: 100,
        courseCount: courses.length,
        courses,
      },
    ],
  })

  /**
   * THE CHIP ITSELF, not the page. "Science · " also appears in the record's
   * own sub-line ("Degree · Science · 4 yrs"), so a page-wide `not.toContain`
   * for it fails on text that has nothing to do with the chip — which is how
   * the first version of the negative test below failed. The unassign
   * button's aria-label names both the lecturer and the course, so its parent
   * is the one chip we mean.
   */
  const chipFor = (lecturer: string, code: string) =>
    host.querySelector(`button[aria-label='Unassign ${lecturer} from ${code}']`)
      ?.parentElement ?? null

  it("trails a cross-faculty lecturer's faculty on the chip", async () => {
    mocks.ladder.mockReturnValue({
      data: ladderOf([
        course({
          lecturers: [
            {
              lecturerId: 9,
              name: "Dr. Amina Yusuf",
              designation: null,
              role: null,
              facultyName: "Engineering",
              isCrossFaculty: true,
            },
          ],
        }),
      ]),
    })
    await open()

    expect(chipFor("Dr. Amina Yusuf", "MCB 101")?.textContent).toContain(
      "Dr. Amina Yusuf · Engineering"
    )
  })

  it("trails nothing for a lecturer in the programme's own faculty", async () => {
    mocks.ladder.mockReturnValue({ data: ladderOf([course()]) })
    await open()

    const chip = chipFor("Dr. Amina Yusuf", "MCB 101")

    expect(chip?.textContent).toContain("Dr. Amina Yusuf")
    expect(chip?.textContent).not.toContain("·")
  })

  it("says Not set for a course with no semester", async () => {
    mocks.ladder.mockReturnValue({
      data: ladderOf([course({ curriculumSemester: null })]),
    })
    await open()

    expect(host.textContent).toContain("Not set")
  })

  it("cycles an unset semester to the first", async () => {
    mocks.ladder.mockReturnValue({
      data: ladderOf([course({ curriculumSemester: null })]),
    })
    await open()

    const cell = host.querySelector(
      "button[aria-label='Semester for MCB 101']"
    ) as HTMLButtonElement

    await act(async () => cell.click())

    expect(courseEdited).toHaveBeenCalledWith(
      {
        tenantId: 7,
        programmeId: 1,
        courseId: 11,
        payload: { curriculumSemester: 1 },
      },
      expect.anything()
    )
  })

  it("cycles the first semester to the second", async () => {
    mocks.ladder.mockReturnValue({ data: ladderOf([course()]) })
    await open()

    const cell = host.querySelector(
      "button[aria-label='Semester for MCB 101']"
    ) as HTMLButtonElement

    await act(async () => cell.click())

    expect(courseEdited).toHaveBeenCalledWith(
      expect.objectContaining({ payload: { curriculumSemester: 2 } }),
      expect.anything()
    )
  })

  it("cycles the second semester back to the first, never to null", async () => {
    mocks.ladder.mockReturnValue({
      data: ladderOf([course({ curriculumSemester: 2 })]),
    })
    await open()

    const cell = host.querySelector(
      "button[aria-label='Semester for MCB 101']"
    ) as HTMLButtonElement

    await act(async () => cell.click())

    expect(courseEdited).toHaveBeenCalledWith(
      expect.objectContaining({ payload: { curriculumSemester: 1 } }),
      expect.anything()
    )
  })

  /** A reader sees the value and no control to change it. */
  it("gives a reader the semester as text, not a button", async () => {
    mocks.grants.current = ["programmes.read"]
    mocks.ladder.mockReturnValue({
      data: ladderOf([course({ curriculumSemester: null })]),
    })
    await open()

    expect(host.textContent).toContain("Not set")
    expect(
      host.querySelector("button[aria-label='Semester for MCB 101']")
    ).toBeNull()
  })

  describe("the off-ladder box", () => {
    it("names the count and explains the state", async () => {
      mocks.ladder.mockReturnValue({
        data: ladderOf(
          [course()],
          [course({ id: 2, code: "MCB 999", levelName: "700 Level" })]
        ),
      })
      await open()

      expect(host.textContent).toContain("Not on any level · 1")
      expect(host.textContent).toContain(
        "Linked to this programme but placed at no level, so no student is registered for them. A course's level is set on the course itself, which other programmes share, so it can't be changed here."
      )
      expect(host.textContent).toContain("MCB 999")
      expect(host.textContent).toContain("Level set on the course")
    })

    /**
     * B108 replaces the level NAME in the last cell with the literal "Level
     * set on the course". The first lift drew "700 Level" there, which reads
     * as something an operator could change from this screen.
     */
    it("does not name the course's own level, which is not actionable here", async () => {
      mocks.ladder.mockReturnValue({
        data: ladderOf(
          [course()],
          [course({ id: 2, code: "MCB 999", levelName: "700 Level" })]
        ),
      })
      await open()

      expect(host.textContent).not.toContain("700 Level")
    })

    it("reads each row as code, title · units", async () => {
      mocks.ladder.mockReturnValue({
        data: ladderOf(
          [course()],
          [
            course({
              id: 2,
              code: "MCB 999",
              title: "Advanced Virology",
              creditUnits: 4,
            }),
          ]
        ),
      })
      await open()

      expect(host.textContent).toContain("Advanced Virology · 4 units")
    })

    /**
     * THE PLACEMENT SELECT IS AN ACCEPTED CUT — placing a course writes
     * `courses.level_id`, shared by every programme teaching it. Asserted
     * absent so a later lift has to remove the test deliberately.
     */
    it("offers no placement control", async () => {
      mocks.ladder.mockReturnValue({
        data: ladderOf([course()], [course({ id: 2, code: "MCB 999" })]),
      })
      await open()

      expect(host.textContent).not.toContain("Place at a level")
    })

    it("is absent when every course is on a rung", async () => {
      mocks.ladder.mockReturnValue({ data: ladderOf([course()]) })
      await open()

      expect(host.textContent).not.toContain("Not on any level")
    })
  })
})

/**
 * B107 ruling 7 — the course row's ✕, and ruling 10's punctuation.
 *
 * The ✕ sits in the grid's sixth column, which shipped as an empty 26px
 * gutter so the write half would be a pure addition. This is that addition.
 */
describe("unassigning a course from the programme", () => {
  const LADDER_ONE = {
    usesLevels: true,
    courseCount: 1,
    unitTotal: 3,
    withoutLecturerCount: 0,
    coursesOutsideTheLadder: [],
    levels: [
      {
        id: 100,
        name: "100 Level",
        numericValue: 100,
        courseCount: 1,
        courses: [
          {
            id: 1,
            courseId: 11,
            code: "MCB 101",
            title: "Introductory Microbiology",
            creditUnits: 3,
            curriculumSemester: 1,
            isRequired: true,
            levelId: 100,
            levelName: "100 Level",
            otherProgrammeCount: 2,
            offeringId: 55,
            hasNoLecturer: false,
            lecturers: [],
          },
        ],
      },
    ],
  }

  const cross = () =>
    host.querySelector(
      "button[aria-label='Unassign MCB 101 from this programme']"
    ) as HTMLButtonElement | null

  /**
   * THE COURSE ID, NOT THE OFFERING ID. The route deletes the
   * `program_courses` row, which is keyed by course — sending the offering id
   * would delete a different programme's link or none at all.
   */
  it("sends the course id, with no confirm step", async () => {
    mocks.ladder.mockReturnValue({ data: LADDER_ONE })
    await open()

    await act(async () => cross()?.click())

    expect(mocks.confirm).not.toHaveBeenCalled()
    expect(courseRemoved).toHaveBeenCalledWith(
      { tenantId: 7, programmeId: 1, courseId: 11 },
      expect.anything()
    )
  })

  /** Ruling 7's own words — "this programme", not the course code twice. */
  it("says the course was unassigned from this programme", async () => {
    mocks.ladder.mockReturnValue({ data: LADDER_ONE })
    await open()

    await act(async () => cross()?.click())

    const options = courseRemoved.mock.calls.at(-1)?.[1] as {
      onSuccess: () => void
    }

    await act(async () => options.onSuccess())

    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "MCB 101 unassigned from this programme."
    )
  })

  /**
   * THE WORD IS NEVER "REMOVE", on either path. A course's own deactivation
   * is a Courses-console act and is not offered from this screen, so copy
   * that says "removed" would describe something this control cannot do.
   *
   * BOTH PATHS ARE FIRED, which they were not before. "unassigned" used to be
   * matched off the REFUSAL headline ("That course was not unassigned."), and
   * B144 §A1 deleted that headline along with the other 47 — an unworded
   * failure now names no action at all, which is §A1's point. The vocabulary
   * is carried by the success sentence and the control's own title, so the
   * test reads both and the "removed" half still covers everything either
   * path can say.
   */
  it("never says removed, on success or on refusal", async () => {
    mocks.ladder.mockReturnValue({ data: LADDER_ONE })
    await open()

    expect(cross()?.title).toBe("Unassign from this programme")

    await act(async () => cross()?.click())

    const options = courseRemoved.mock.calls.at(-1)?.[1] as {
      onSuccess: () => void
      onError: (error: unknown) => void
    }

    await act(async () => options.onSuccess())
    await act(async () => options.onError({ status: 500, data: {} }))

    const words = [
      ...mocks.toastSuccess.mock.calls.flat(),
      ...mocks.toastError.mock.calls.flat(),
    ]
      .filter((part) => typeof part === "string")
      .join(" ")

    expect(words).toContain("unassigned")
    expect(words).not.toContain("removed")
  })

  it("offers a reader no ✕", async () => {
    mocks.grants.current = ["programmes.read"]
    mocks.ladder.mockReturnValue({ data: LADDER_ONE })
    await open()

    expect(cross()).toBeNull()
  })
})

/**
 * RULING 10 — every toast is a full sentence ending in a full stop.
 *
 * ONE TEST OVER EVERY TOAST THIS SURFACE CAN PRODUCE, rather than a stop
 * asserted per sentence: the rule is about the set, and a sweep that fixed
 * eleven strings and missed the twelfth is exactly what this catches.
 */
describe("every toast ends in a full stop", () => {
  const LADDER = {
    usesLevels: true,
    courseCount: 0,
    unitTotal: 0,
    withoutLecturerCount: 0,
    coursesOutsideTheLadder: [],
    levels: [
      {
        id: 100,
        name: "100 Level",
        numericValue: 100,
        courseCount: 0,
        courses: [],
      },
    ],
  }

  it("holds for the record's own edits", async () => {
    mocks.ladder.mockReturnValue({ data: LADDER })
    await open()

    const fire = async (label: string, value: string) => {
      const field = host.querySelector(
        `select[aria-label='${label}']`
      ) as HTMLSelectElement

      await act(async () => {
        field.value = value
        field.dispatchEvent(new Event("change", { bubbles: true }))
      })

      const options = saved.mock.calls.at(-1)?.[1] as { onSuccess: () => void }

      await act(async () => options.onSuccess())
    }

    await fire("Programme type", "CERTIFICATE")
    await fire("Study mode", "PART_TIME")
    await fire("Duration in years", "3")
    await fire("Structure", "cohort")
    await fire("Department", "12")

    const said = mocks.toastSuccess.mock.calls
      .map((call) => call[0])
      .filter((part): part is string => typeof part === "string")

    expect(said.length).toBeGreaterThanOrEqual(5)

    for (const sentence of said) {
      expect(sentence.endsWith("."), `"${sentence}" has no full stop`).toBe(
        true
      )
    }
  })

  it("holds for a lifecycle move and a delete", async () => {
    mocks.detail.mockReturnValue({
      data: aProgramme({
        approval: { canApprove: true, blocks: [], warns: [] },
      }),
    })
    await open()
    await press("Approve")

    const moveOptions = moved.mock.calls.at(-1)?.[1] as {
      onSuccess: () => void
    }

    await act(async () => moveOptions.onSuccess())

    const said = mocks.toastSuccess.mock.calls
      .map((call) => call[0])
      .filter((part): part is string => typeof part === "string")

    expect(said.length).toBeGreaterThan(0)

    for (const sentence of said) {
      expect(sentence.endsWith("."), `"${sentence}" has no full stop`).toBe(
        true
      )
    }
  })
})

/**
 * B108 §3 — the archive and the restore, mounted.
 *
 * The sentences are asserted without a DOM in programme-detail.test.ts and
 * programme-history.test.ts. What only a mount shows is that the right button
 * appears on the right status, that the press sends the right edge, and that
 * the toast the button carries is the one that reaches the screen rather than
 * the generic "{name} → {status}.".
 */
describe("archiving and restoring", () => {
  const press = async (label: string) => {
    const button = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === label
    ) as HTMLButtonElement | undefined

    expect(button, `no button labelled "${label}"`).toBeTruthy()

    await act(async () => button?.click())
  }

  const settle = async () => {
    const options = moved.mock.calls.at(-1)?.[1] as { onSuccess: () => void }

    await act(async () => options.onSuccess())
  }

  it("offers Archive on a closed programme and moves it to ARCHIVED", async () => {
    mocks.detail.mockReturnValue({ data: aProgramme({ status: "CLOSED" }) })
    await open()

    await press("Archive")

    expect(moved).toHaveBeenCalledWith(
      { tenantId: 7, programmeId: 1, status: "ARCHIVED" },
      expect.anything()
    )
  })

  it("says the programme was archived, not that it moved to archived", async () => {
    mocks.detail.mockReturnValue({ data: aProgramme({ status: "CLOSED" }) })
    await open()

    await press("Archive")
    await settle()

    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "B.Sc. Microbiology archived."
    )
  })

  it("offers Restore to closed on an archived one", async () => {
    mocks.detail.mockReturnValue({ data: aProgramme({ status: "ARCHIVED" }) })
    await open()

    await press("Restore to closed")

    expect(moved).toHaveBeenCalledWith(
      { tenantId: 7, programmeId: 1, status: "CLOSED" },
      expect.anything()
    )
  })

  /**
   * THE PAIR THAT MAKES THE ACTION-CARRIED TOAST NECESSARY. Both land on
   * CLOSED; a sentence derived from the target could not tell a restore from
   * a close, and the programme's own status is live query data the move
   * invalidates.
   */
  it("says restored to closed, where an ordinary close says otherwise", async () => {
    mocks.detail.mockReturnValue({ data: aProgramme({ status: "ARCHIVED" }) })
    await open()

    await press("Restore to closed")
    await settle()

    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "B.Sc. Microbiology restored to closed."
    )

    mocks.toastSuccess.mockReset()
    mocks.detail.mockReturnValue({ data: aProgramme({ status: "OPEN" }) })
    await open()

    await press("Close enrolment")
    await settle()

    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "B.Sc. Microbiology → closed."
    )
  })

  it("words the archived note on the card", async () => {
    mocks.detail.mockReturnValue({ data: aProgramme({ status: "ARCHIVED" }) })
    await open()

    expect(host.textContent).toContain(
      "Archived — hidden from the registration form and fee rules, and read-only. Restore it to make changes."
    )
  })

  /** An archived programme is read-only, so it keeps no other verb. */
  it("offers an archived programme no other move", async () => {
    mocks.detail.mockReturnValue({ data: aProgramme({ status: "ARCHIVED" }) })
    await open()

    const labels = Array.from(host.querySelectorAll("button")).map((b) =>
      b.textContent?.trim()
    )

    expect(labels).toContain("Restore to closed")
    expect(labels).not.toContain("Reopen enrolment")
    expect(labels).not.toContain("Approve")
    expect(labels).not.toContain("Delete draft")
  })

  it("shows a reader neither verb", async () => {
    mocks.grants.current = ["programmes.read"]
    mocks.detail.mockReturnValue({ data: aProgramme({ status: "CLOSED" }) })
    await open()

    const labels = Array.from(host.querySelectorAll("button")).map((b) =>
      b.textContent?.trim()
    )

    expect(labels).not.toContain("Archive")
    expect(labels).not.toContain("Reopen enrolment")
  })
})

/**
 * B108 ruling 1 — the create dialog, mounted through the tab.
 *
 * The eight refusals and the field derivations are asserted without a DOM in
 * programme-create.test.ts. What only a mount shows is that the trigger opens
 * it, that the payload carries all five required fields, and that the
 * category→degree dependency and the prefill behave as the operator types.
 */
describe("creating a programme", () => {
  const openDialog = async () => {
    await open()

    const trigger = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "+ New programme"
    ) as HTMLButtonElement

    await act(async () => trigger.click())
  }

  const field = (label: string) =>
    host.querySelector(
      `input[aria-label='${label}'], select[aria-label='${label}']`
    ) as HTMLInputElement & HTMLSelectElement

  const set = async (label: string, value: string) => {
    const control = field(label)

    await act(async () => {
      if (control.tagName === "SELECT") {
        control.value = value
        control.dispatchEvent(new Event("change", { bubbles: true }))
      } else {
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          "value"
        )?.set

        setter?.call(control, value)
        control.dispatchEvent(new Event("input", { bubbles: true }))
      }
    })
  }

  const createDraft = async () => {
    const button = Array.from(host.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Create draft"
    ) as HTMLButtonElement

    await act(async () => button.click())
  }

  it("opens a dialog rather than adding a row", async () => {
    await openDialog()

    const dialog = host.querySelector("[role='dialog']")

    expect(dialog).toBeTruthy()
    expect(dialog?.getAttribute("aria-label")).toBe("New programme")
    expect(host.textContent).toContain(
      "Created as a draft. Courses and a coordinator come next."
    )
  })

  it("draws all five required fields and the category", async () => {
    await openDialog()

    const labels = Array.from(
      host.querySelectorAll("[role='dialog'] input, [role='dialog'] select")
    ).map((f) => f.getAttribute("aria-label"))

    expect(labels).toContain("Programme name")
    expect(labels).toContain("Programme code")
    expect(labels).toContain("Degree awarded")
    expect(labels).toContain("Duration in years")
    expect(labels).toContain("Minimum credit units to graduate")
    expect(labels).toContain("Category")
    expect(labels).toContain("Department")
  })

  /**
   * THE WHOLE REASON THE DIALOG WAS HELD: without these three the create
   * 422s, because `forCreate` requires name, code, degreeType, durationYears
   * and minCreditUnits.
   */
  it("sends every field forCreate requires", async () => {
    await openDialog()

    await set("Programme name", "B.Sc. Biochemistry")
    await set("Programme code", "bsc-bch")
    await set("Degree awarded", "B.Sc.")
    await set("Department", "12")
    await createDraft()

    expect(created).toHaveBeenCalledWith(
      {
        tenantId: 7,
        payload: {
          name: "B.Sc. Biochemistry",
          code: "BSC-BCH",
          degreeType: "B.Sc.",
          programCategory: "DEGREE",
          durationYears: 4,
          departmentId: 12,
          minCreditUnits: 120,
        },
      },
      expect.anything()
    )
  })

  /**
   * THE STORED CATEGORY VALUE, NOT ITS LABEL. The canvas's own option value
   * is the word "Degree", which `Rule::in(Program::CATEGORIES)` refuses — so
   * this assertion is the one that would have caught a faithful lift.
   */
  it("sends the category's stored value", async () => {
    await openDialog()

    await set("Category", "POSTGRADUATE")
    await set("Programme name", "M.Sc. Virology")
    await set("Programme code", "MSC-VIR")
    await set("Degree awarded", "M.Sc.")
    await set("Department", "11")
    await createDraft()

    expect(created.mock.calls.at(-1)?.[0]).toMatchObject({
      payload: { programCategory: "POSTGRADUATE" },
    })
  })

  it("offers the degrees of the chosen category", async () => {
    await openDialog()

    await set("Degree awarded", "B.Sc.")
    expect(field("Degree awarded").value).toBe("B.Sc.")

    await set("Category", "CERTIFICATE")

    expect(
      Array.from(field("Degree awarded").options).map((o) => o.value)
    ).toEqual(["", "Certificate", "Diploma certificate"])
  })

  /**
   * CHANGING THE CATEGORY CLEARS THE DEGREE — ruling 1.
   *
   * ASSERTED THROUGH THE SUBMIT, NOT THE SELECT'S VALUE. A `<select>` whose
   * value is absent from its options reports "" anyway, so reading
   * `field("Degree awarded").value` after the change cannot tell a cleared
   * choice from a stale one — a mutation deleting the clear survived that
   * assertion. The refusal can tell them apart: without the clear, a stale
   * "B.Sc." would post under CERTIFICATE.
   */
  it("clears the degree when the category changes, rather than posting a stale one", async () => {
    await openDialog()

    await set("Programme name", "Diploma in Brewing")
    await set("Programme code", "DIP-BRW")
    await set("Degree awarded", "B.Sc.")
    await set("Department", "12")
    await set("Category", "CERTIFICATE")
    await createDraft()

    expect(created).not.toHaveBeenCalled()
    expect(host.textContent).toContain("Choose the degree awarded.")
  })

  it("prefills the credit units from the duration, until the field is touched", async () => {
    await openDialog()

    expect(field("Minimum credit units to graduate").value).toBe("120")

    await set("Duration in years", "6")
    expect(field("Minimum credit units to graduate").value).toBe("180")

    await set("Minimum credit units to graduate", "150")
    await set("Duration in years", "3")

    /* Theirs now: a later duration change must not overwrite it. */
    expect(field("Minimum credit units to graduate").value).toBe("150")
  })

  it("uppercases the code as it is typed", async () => {
    await openDialog()

    await set("Programme code", "bsc/bch 1")

    expect(field("Programme code").value).toBe("BSCBCH1")
  })

  /** The refusal order, through the dialog's single error line. */
  it("says only the first thing wrong, and sends nothing", async () => {
    await openDialog()

    await createDraft()

    expect(created).not.toHaveBeenCalled()
    expect(host.textContent).toContain("Enter the programme's name.")
    expect(host.textContent).not.toContain("Enter a programme code.")
  })

  it("refuses a name the school already uses", async () => {
    await openDialog()

    await set("Programme name", "b.sc. MICROBIOLOGY")
    await createDraft()

    expect(created).not.toHaveBeenCalled()
    expect(host.textContent).toContain("Another programme has this name.")
  })

  it("reports the draft and selects it", async () => {
    await openDialog()

    await set("Programme name", "B.Sc. Biochemistry")
    await set("Programme code", "BSC-BCH")
    await set("Degree awarded", "B.Sc.")
    await set("Department", "12")
    await createDraft()

    const options = created.mock.calls.at(-1)?.[1] as {
      onSuccess: (p: unknown) => void
    }

    await act(async () =>
      options.onSuccess(aProgramme({ id: 99, name: "B.Sc. Biochemistry" }))
    )

    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "B.Sc. Biochemistry created as a draft."
    )
    expect(host.querySelector("[role='dialog']")).toBeNull()
  })

  /**
   * THE SERVER'S WORDS LAND IN THE DIALOG, not a toast. The local duplicate
   * checks can be beaten between the listing and the press, and the server
   * answers the same two sentences.
   */
  it("shows a server refusal in the dialog's own error line", async () => {
    await openDialog()

    await set("Programme name", "B.Sc. Biochemistry")
    await set("Programme code", "BSC-BCH")
    await set("Degree awarded", "B.Sc.")
    await set("Department", "12")
    await createDraft()

    const options = created.mock.calls.at(-1)?.[1] as {
      onError: (error: unknown) => void
    }

    /*
     * THE REAL LARAVEL 422, which carries the first error sentence on
     * `message` as well as under `errors`. A first draft of this fixture sent
     * only `errors` and the test failed — `envelopeMessage` reads the
     * envelope, then the body's `message`, and never a field bag, so a body
     * without `message` is one the server does not produce.
     */
    await act(async () =>
      options.onError({
        status: 422,
        data: {
          message: "Another programme uses this code.",
          errors: { code: ["Another programme uses this code."] },
        },
      })
    )

    expect(host.querySelector("[role='dialog']")).toBeTruthy()
    expect(host.textContent).toContain("Another programme uses this code.")
  })

  it("closes without creating anything", async () => {
    await openDialog()

    const close = Array.from(
      host.querySelectorAll("[role='dialog'] button")
    ).find((b) => b.textContent?.trim() === "Close") as HTMLButtonElement

    await act(async () => close.click())

    expect(host.querySelector("[role='dialog']")).toBeNull()
    expect(created).not.toHaveBeenCalled()
  })

  describe("when the school has no departments", () => {
    it("refuses the create and names the school", async () => {
      mocks.departments.mockReturnValue({ data: [] })
      await openDialog()

      await set("Programme name", "B.Sc. Biochemistry")
      await createDraft()

      expect(created).not.toHaveBeenCalled()
      expect(host.textContent).toContain(
        "No departments set up for Kano Poly yet."
      )
    })
  })
})

/**
 * B160 §6'S LEVELS ROW, MOUNTED.
 *
 * Every rule it reads is asserted without a DOM in programme-levels.test.ts.
 * What only a mount can show is that the markup reads them: that the chips are
 * wired to the draft, that "Save levels" appears exactly when the row is
 * dirty, that the reset asks first, and that a refusal reaches the chip it is
 * about rather than a toast.
 */
describe("the levels row", () => {
  const chip = (n: number) =>
    host.querySelector(
      `input[aria-label='Level ${n} name']`
    ) as HTMLInputElement | null

  const chipValues = () =>
    Array.from(host.querySelectorAll("input[aria-label^='Level ']")).map(
      (field) => (field as HTMLInputElement).value
    )

  const rows = () => Array.from(host.querySelectorAll("button[aria-current]"))

  /**
   * B183 §8's WARN BLOCK, MOUNTED — the half `programme-levels.test.ts` cannot
   * show. `rollImportWarning` shipped with all three sentences tested and no
   * caller for two bundles, so a green composer suite proved only that the
   * words were right, never that anything drew them.
   *
   * THE PAIR IS THE POINT. A 2-year ladder has a ceiling of 200
   * (`max(100, durationYears * 100)`), so ND2 at 220 exceeds it and ND1 at 110
   * does not — which is the "some but not all" case, the only one that
   * interpolates a rung NAME. The second case is the same mount with the
   * default 4-year degree, whose ladder is inside its ceiling: without it this
   * pair would pass against a block that renders unconditionally.
   */
  it("warns when a named rung sits above the roll importer's ceiling", async () => {
    mocks.detail.mockReturnValue({
      data: aProgramme({
        programCategory: "DIPLOMA",
        durationYears: 2,
        levels: [
          { id: 1, name: "ND1", numericValue: 110 },
          { id: 2, name: "ND2", numericValue: 220 },
        ],
      }),
    })
    await open()

    expect(host.textContent).toContain(
      "Roll import can't place students on ND2 yet."
    )
  })

  it("draws no warn block when the ladder is inside its ceiling", async () => {
    await open()

    expect(chipValues()).toEqual(["100L", "200L", "300L", "400L"])
    expect(host.textContent).not.toContain("Roll import can't place students")
  })

  it("draws a degree's school default with nothing to save", async () => {
    await open()

    expect(chipValues()).toEqual(["100L", "200L", "300L", "400L"])
    expect(host.textContent).toContain("school default")
    expect(host.textContent).toContain("Names apply to this programme only.")
    /* Nothing has been typed and nothing is unsaved, so there is no write to offer. */
    expect(labelled("Save levels")).toBeUndefined()
  })

  /**
   * AND IT IS ABSENT FROM THE TWO CARDS THE DERIVATION EXCLUDES — a
   * certificate (which runs weeks) and a cohort programme (which has no
   * ladder at all). The note is asserted as well as the chips: a row drawn
   * with zero chips would still print it.
   */
  it("is absent from a certificate's card", async () => {
    mocks.detail.mockReturnValue({
      data: aProgramme({ programCategory: "CERTIFICATE" }),
    })
    await open()

    expect(chipValues()).toEqual([])
    expect(host.textContent).not.toContain(
      "Names apply to this programme only."
    )
  })

  it("is absent from a cohort programme's card", async () => {
    mocks.detail.mockReturnValue({ data: aProgramme({ isCohortBased: true }) })
    await open()

    expect(chipValues()).toEqual([])
    expect(host.textContent).not.toContain(
      "Names apply to this programme only."
    )
  })

  /**
   * A DIPLOMA ARRIVES DIRTY, which is the half of the derivation that puts a
   * write in front of an operator who has just created an ND programme: the
   * chips already read ND1/ND2 and nothing is saved behind them.
   */
  it("pre-fills a diploma with ND rungs and offers the save straight away", async () => {
    mocks.detail.mockReturnValue({
      data: aProgramme({
        programCategory: "DIPLOMA",
        durationYears: 2,
        degreeType: "National Diploma (ND)",
      }),
    })
    await open()

    expect(chipValues()).toEqual(["ND1", "ND2"])
    expect(host.textContent).toContain(
      "suggested for a diploma · not saved yet"
    )
    expect(labelled("Save levels")).toBeDefined()
  })

  /** The award is what separates the two ladders a polytechnic files as DIPLOMA. */
  it("pre-fills an HND's rungs from its award", async () => {
    mocks.detail.mockReturnValue({
      data: aProgramme({
        programCategory: "DIPLOMA",
        durationYears: 2,
        degreeType: "Higher National Diploma (HND)",
      }),
    })
    await open()

    expect(chipValues()).toEqual(["HND1", "HND2"])
  })

  /** A ladder that IS saved reads back, and is not offered for saving again. */
  it("reads a saved ladder rather than the default", async () => {
    mocks.detail.mockReturnValue({
      data: aProgramme({
        durationYears: 2,
        levels: [
          { id: 31, name: "ND1", numericValue: 110 },
          { id: 32, name: "ND2", numericValue: 120 },
        ],
      }),
    })
    await open()

    expect(chipValues()).toEqual(["ND1", "ND2"])
    expect(host.textContent).toContain("named for this programme · 2 levels")
    expect(labelled("Save levels")).toBeUndefined()
  })

  it("offers the save once a chip is typed into, and sends every name", async () => {
    await open()

    await type(chip(1)!, "Year 1")

    expect(labelled("Save levels")).toBeDefined()

    await press("Save levels")

    expect(levelsNamed).toHaveBeenCalledWith(
      {
        tenantId: 7,
        programmeId: 1,
        names: ["Year 1", "200L", "300L", "400L"],
      },
      expect.anything()
    )
  })

  /**
   * THE CHIP IS 92px WIDE, so the input stops at twelve characters rather
   * than letting an operator type a name the box cannot show.
   */
  it("stops a rung name at twelve characters", async () => {
    await open()

    await type(chip(1)!, "Foundation Year One")

    expect(chip(1)!.value).toBe("Foundation Y")
  })

  it("drops the draft on cancel", async () => {
    await open()

    await type(chip(1)!, "Year 1")
    await press("Cancel")

    expect(chipValues()).toEqual(["100L", "200L", "300L", "400L"])
    expect(labelled("Save levels")).toBeUndefined()
    expect(levelsNamed).not.toHaveBeenCalled()
  })

  /**
   * A REFUSAL IS THE SERVER'S SENTENCE UNDER THE CHIPS, not a toast — and it
   * reddens the chip it is about. The second assertion is what discriminates:
   * a row that reddened every chip would satisfy the first one too.
   */
  it("prints the refusal under the chips and reddens the chip at fault", async () => {
    await open()

    await type(chip(2)!, "")
    await press("Save levels")

    const options = levelsNamed.mock.calls.at(-1)?.[1] as {
      onError: (error: unknown) => void
    }

    await act(async () =>
      options.onError({
        status: 409,
        data: {
          error: {
            code: "PROGRAMME_LEVELS_BLANK",
            message: "Each level needs a name.",
          },
        },
      })
    )

    expect(host.textContent).toContain("Each level needs a name.")
    expect(chip(2)!.getAttribute("style")).toContain("var(--neg)")
    expect(chip(1)!.getAttribute("style")).toContain("var(--line-strong)")
  })

  /** And a successful save clears the draft, so the row stops offering it. */
  it("stops offering the save once it succeeds", async () => {
    await open()

    await type(chip(1)!, "Year 1")
    await press("Save levels")

    const options = levelsNamed.mock.calls.at(-1)?.[1] as {
      onSuccess: () => void
    }

    await act(async () => options.onSuccess())

    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      "B.Sc. Microbiology levels saved."
    )
    expect(labelled("Save levels")).toBeUndefined()
  })

  it("asks before resetting, and names the programme in the question", async () => {
    await open()

    await press("Reset to default")

    expect(mocks.confirm).toHaveBeenCalledWith({
      title: "Reset B.Sc. Microbiology's levels?",
      body: "It goes back to the school's default ladder (100L, 200L…). Level names other programmes use aren't affected.",
      label: "Reset levels",
      danger: true,
      focusCancel: true,
    })
    expect(levelsResetted).toHaveBeenCalledWith(
      { tenantId: 7, programmeId: 1 },
      expect.anything()
    )
  })

  it("sends nothing when the reset is declined", async () => {
    mocks.confirm.mockResolvedValue(false)
    await open()

    await press("Reset to default")

    expect(levelsResetted).not.toHaveBeenCalled()
  })

  /** A refused reset lands in the same place a refused save does. */
  it("prints a refused reset under the chips", async () => {
    await open()

    await press("Reset to default")

    const options = levelsResetted.mock.calls.at(-1)?.[1] as {
      onError: (error: unknown) => void
    }

    await act(async () =>
      options.onError({
        status: 409,
        data: {
          error: {
            code: "PROGRAMME_LEVELS_HAS_STUDENTS",
            message: "Students are standing on a level this would rename.",
          },
        },
      })
    )

    expect(host.textContent).toContain(
      "Students are standing on a level this would rename."
    )
  })

  /**
   * THE DRAFT IS KEYED BY PROGRAMME, which is the reason the state is a map
   * and not a single value. The record card is reached from a list: a single
   * draft would carry the first programme's names onto the second's card, and
   * the second card would offer a save of names nobody typed into it.
   */
  it("keeps each programme's draft on its own card", async () => {
    mocks.listing.mockReturnValue({
      data: {
        programmes: [
          aProgramme(),
          aProgramme({
            id: 2,
            name: "B.Sc. Botany",
            code: "BOT",
            durationYears: 2,
          }),
        ],
        total: 2,
        byStatus: { DRAFT: 2, APPROVED: 0, OPEN: 0, CLOSED: 0, ARCHIVED: 0 },
      },
      isPending: false,
      isError: false,
      error: null,
    })
    await open()

    await type(chip(1)!, "Year 1")

    await act(async () =>
      rows()[1]!.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    )

    expect(chipValues()).toEqual(["100L", "200L"])
    expect(labelled("Save levels")).toBeUndefined()

    await act(async () =>
      rows()[0]!.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    )

    expect(chipValues()).toEqual(["Year 1", "200L", "300L", "400L"])
  })
})

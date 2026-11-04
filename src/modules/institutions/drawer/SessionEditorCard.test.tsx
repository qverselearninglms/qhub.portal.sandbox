// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { SessionEditorCard } from "@/modules/institutions/drawer/SessionEditorCard"
import { newSessionDraft } from "@/modules/institutions/drawer/academic-calendar-drawn"
import type { WireSession } from "@/modules/institutions/drawer/academic-calendar-wire"

/**
 * THE SESSION EDITOR, RENDERED — `Academic Calendar.dc.html:60-84`.
 *
 * ===================================================================
 * WHAT THE CASES BELOW ARE ABOUT
 * ===================================================================
 * This card writes the dates a school's fees are raised on, so the cases are
 * the things an operator could get wrong with it, and the things the card
 * could get wrong on their behalf:
 *
 *   - saving a draft the API will refuse, which the drawn screen prevents by
 *     listing the thirteen sentences AS THEY TYPE;
 *   - moving the start date of a session that has already opened, which would
 *     move a billing date retrospectively;
 *   - removing a semester whose per-semester fees have already been raised;
 *   - seeing an approve or send-back control on a session nobody proposed, or
 *     not seeing it on one somebody did.
 *
 * Rendered rather than asserted off a string because every one of those is a
 * consequence of an INTERACTION — the error list does not exist until a
 * keystroke, and `dirty` does not exist until a change.
 */

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  put: vi.fn(),
  del: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  toastMessage: vi.fn(),
}))

vi.mock("@/lib/clients/apiClient", () => ({
  default: {
    get: vi.fn(),
    post: (...args: unknown[]) => mocks.post(...args),
    put: (...args: unknown[]) => mocks.put(...args),
    delete: (...args: unknown[]) => mocks.del(...args),
  },
}))

vi.mock("sonner", () => ({
  toast: {
    error: (...a: unknown[]) => mocks.toastError(...a),
    success: (...a: unknown[]) => mocks.toastSuccess(...a),
    message: (...a: unknown[]) => mocks.toastMessage(...a),
  },
}))

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }

actEnv.IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLElement

/*
 * A SESSION THAT HAS NOT STARTED AND IS FAR ENOUGH AHEAD TO STAY VALID.
 *
 * The dates are relative to the clock, not written down: two of the thirteen
 * checks compare against today ("A new session can't start in the past"), so a
 * fixture with fixed dates in it would start failing on a date nobody chose.
 */
const day = (fromNow: number) => {
  const at = new Date(Date.now() + 3_600_000 + fromNow * 86_400_000)

  return at.toISOString().slice(0, 10)
}

const session = (over: Partial<WireSession> = {}): WireSession => ({
  id: 3,
  name: "2027/2028",
  startDate: day(60),
  endDate: day(400),
  isActive: false,
  state: "APPROVED",
  status: "SCHEDULED",
  rejectionReason: null,
  drivesBilling: true,
  proposedBy: null,
  semesters: [
    {
      id: 11,
      academicSessionId: 3,
      name: "First semester",
      startDate: day(60),
      endDate: day(220),
      isActive: false,
    },
    {
      id: 12,
      academicSessionId: 3,
      name: "Second semester",
      startDate: day(240),
      endDate: day(400),
      isActive: false,
    },
  ],
  ...over,
})

const render = async (
  props: {
    live?: WireSession | null
    siblings?: WireSession[]
    blank?: boolean
    owner?: string
    mayEdit?: boolean
  } = {}
) => {
  host = document.createElement("div")
  document.body.append(host)

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  const live = props.live === undefined ? session() : props.live

  await act(async () => {
    createRoot(host).render(
      <QueryClientProvider client={client}>
        <SessionEditorCard
          tenantId={41}
          schoolShortName="EBSU"
          owner={props.owner ?? "qverse"}
          mayEdit={props.mayEdit ?? true}
          live={live}
          siblings={props.siblings ?? []}
          blank={props.blank === true ? newSessionDraft(null) : null}
          onDone={() => {}}
        />
      </QueryClientProvider>
    )
  })

  await settle()
}

const settle = async () => {
  for (let round = 0; round < 5; round += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

const field = (label: string) =>
  host.querySelector(`[aria-label="${label}"]`) as HTMLInputElement | null

/**
 * Type into a controlled input.
 *
 * Through the prototype's own setter: a plain `.value =` on a React-controlled
 * input never fires `onChange`, so the component would not see the keystroke
 * and the case would pass against a card that ignores typing entirely.
 */
const type = async (label: string, value: string) => {
  const input = field(label)

  expect(input, `no field labelled ${JSON.stringify(label)}`).toBeTruthy()

  /*
   * REACT SUPPRESSES A CHANGE EVENT THAT CHANGES NOTHING — its input-value
   * tracking compares against the node's last value and drops the duplicate.
   * So typing a field's existing value fires no `onChange`, the component
   * never learns it was touched, and a case written that way asserts against
   * an editor nobody has typed in. This fails at the line that caused it.
   */
  expect(
    input?.value,
    `${JSON.stringify(label)} already holds ${JSON.stringify(value)}, so typing it fires nothing`
  ).not.toBe(value)

  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value"
  )?.set

  await act(async () => {
    setter?.call(input, value)
    input?.dispatchEvent(new Event("input", { bubbles: true }))
  })

  expect(input?.value).toBe(value)
}

const button = (label: string) =>
  [...host.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === label
  )

const click = async (label: string) => {
  const found = button(label)

  expect(found, `no button labelled ${JSON.stringify(label)}`).toBeTruthy()

  await act(async () => {
    found?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })

  await settle()
}

/**
 * Every sentence currently in the drawn error list.
 *
 * Found by the drawn `✕` and not by the colour: the rejection banner is
 * `var(--neg)` too, and a style-attribute match also has to guess how the DOM
 * serialises the declaration. The mark is what the canvas puts in front of
 * each line (:78), and the save toast names it ("Fix the items marked ✕").
 */
const errors = () =>
  [...host.querySelectorAll("div")]
    // LEAF DIVS ONLY. The list's own wrapper carries every line's text too,
    // so matching any ancestor counted one error twice and two as one.
    .filter((d) => d.querySelector("div") === null)
    .map((d) => d.textContent ?? "")
    .filter((text) => text.startsWith("✕ "))
    .map((text) => text.slice(2).trim())

beforeEach(() => {
  vi.clearAllMocks()
  mocks.post.mockResolvedValue({ data: {} })
  mocks.put.mockResolvedValue({ data: {} })
  mocks.del.mockResolvedValue({ data: {} })
})

describe("the error list", () => {
  /**
   * `errs = S.dr ? C.check(...) : []` (:147). A session selected and not yet
   * touched shows nothing, even when it is invalid: scolding an operator for a
   * row they have not edited tells them nothing they can act on.
   */
  it("says nothing before the first keystroke", async () => {
    await render({ live: session({ name: "bad name", startDate: null }) })

    expect(errors()).toEqual([])
  })

  /** And everything the moment there is something to say. */
  it("names the rule the moment the operator breaks one", async () => {
    await render()
    await type("Session", "27/28")

    expect(errors()).toContain("Name the session like 2027/2028.")
  })

  it("refuses a session that ends before it starts", async () => {
    await render()
    await type("Ends", day(10))

    expect(errors()).toContain("The session must end after it starts.")
  })

  /**
   * THE OVERLAP, against an AGREED sibling only. A draft nobody agreed is not
   * a claim on the calendar, and refusing against one would let an abandoned
   * draft block the session that replaces it.
   */
  it("names the agreed session a draft would overlap", async () => {
    await render({
      siblings: [
        session({
          id: 9,
          name: "2026/2027",
          state: "APPROVED",
          startDate: day(30),
          endDate: day(90),
        }),
      ],
    })
    await type("Ends", day(401))

    expect(
      errors().some((line) => line.startsWith("Overlaps 2026/2027 ("))
    ).toBe(true)
  })

  it("does not refuse against a draft nobody agreed", async () => {
    await render({
      siblings: [
        session({
          id: 9,
          name: "2026/2027",
          state: "DRAFT",
          startDate: day(30),
          endDate: day(90),
        }),
      ],
    })
    await type("Ends", day(401))

    expect(errors().some((line) => line.startsWith("Overlaps"))).toBe(false)
  })

  /**
   * A SAVE WITH ERRORS SENDS NOTHING. The canvas raises "Fix the items marked
   * ✕ first" rather than a request (:169), which is the whole reason these
   * sentences are computed client-side at all.
   */
  it("sends no request while an item is marked", async () => {
    await render()
    await type("Session", "nope")
    await click("Save changes")

    expect(mocks.put).not.toHaveBeenCalled()
    expect(mocks.toastError).toHaveBeenCalledWith(
      "Fix the items marked ✕ first"
    )
  })

  /**
   * THE SERVER'S OWN LIST GOES IN THE SAME SLOT, because the two sides can
   * legitimately disagree: another operator can save a session between this
   * screen's read and its write, so an overlap the client could not see is
   * real — and the server is the only side that knows.
   */
  it("lists the sentences the API refused with", async () => {
    mocks.put.mockRejectedValue({
      status: 422,
      data: {
        message: "Overlaps 2026/2027 (2026-09-14 to 2027-08-13).",
        errors: {
          session: ["Overlaps 2026/2027 (2026-09-14 to 2027-08-13)."],
        },
      },
    })

    await render()
    await type("Ends", day(401))
    await click("Save changes")

    expect(errors()).toContain("Overlaps 2026/2027 (2026-09-14 to 2027-08-13).")
    // Not ALSO a toast: the sentences are on screen where the operator is
    // looking, and a toast would say the same thing twice and then vanish.
    expect(mocks.toastError).not.toHaveBeenCalled()
  })

  /** A failure that carried no sentences falls to §A1's write voice. */
  it("falls back to the console's failure sentence for a 500", async () => {
    mocks.put.mockRejectedValue({ status: 500, data: {} })

    await render()
    await type("Ends", day(401))
    await click("Save changes")

    expect(errors()).toEqual([])
    expect(mocks.toastError).toHaveBeenCalledWith(
      "Something went wrong on our side — nothing changed. Try again."
    )
  })
})

describe("what a started session will not let go of", () => {
  /**
   * `lockName` / `lockStart` (:150) — frozen once the session is ACTIVE. The
   * start date is the day the fees were raised; moving it afterwards would
   * move a billing date retrospectively, and the name is printed on every
   * invoice already issued against it.
   */
  it("freezes the name and the start of a running session", async () => {
    await render({
      live: session({
        status: "ACTIVE",
        startDate: day(-30),
        endDate: day(200),
        semesters: [
          {
            id: 11,
            academicSessionId: 3,
            name: "First semester",
            startDate: day(-30),
            endDate: day(100),
            isActive: true,
          },
        ],
      }),
    })

    expect(field("Session")?.disabled).toBe(true)
    expect(field("Starts")?.disabled).toBe(true)
    // And the end date is NOT frozen: `lockEnd` is `!canEditThis` alone, so a
    // running session can still be extended or cut short.
    expect(field("Ends")?.disabled).toBe(false)
  })

  it("says what is fixed, in the drawn sentence", async () => {
    await render({
      live: session({
        status: "ACTIVE",
        startDate: day(-30),
        endDate: day(200),
      }),
    })

    expect(host.textContent).toContain(
      "The session has started: its start date and name are fixed"
    )
  })

  /**
   * A CLOSED SESSION IS NOT EDITABLE AT ALL (`canEditThis`, :144), and the
   * save button goes with it — the canvas's `saveOn` is `canEditThis ||
   * (consoleApproves && !ro)`, and neither holds.
   */
  it("offers nothing on a closed session", async () => {
    await render({
      live: session({
        status: "CLOSED",
        startDate: day(-500),
        endDate: day(-100),
      }),
    })

    expect(field("Ends")?.disabled).toBe(true)
    expect(button("Saved")).toBeUndefined()
    expect(button("Save changes")).toBeUndefined()
    expect(button("+ Add semester")).toBeUndefined()
  })

  /**
   * `m.rmOn` (:155) — a period of a started session that has already begun
   * cannot be removed. Its per-semester fees have been raised against the
   * instalment that period dates.
   */
  it("will not remove a period that has already run", async () => {
    await render({
      live: session({
        status: "ACTIVE",
        startDate: day(-30),
        endDate: day(200),
        semesters: [
          {
            id: 11,
            academicSessionId: 3,
            name: "First semester",
            startDate: day(-30),
            endDate: day(60),
            isActive: true,
          },
          {
            id: 12,
            academicSessionId: 3,
            name: "Second semester",
            startDate: day(80),
            endDate: day(200),
            isActive: false,
          },
        ],
      }),
    })

    expect(host.querySelector('[aria-label="Remove semester 1"]')).toBeNull()
    expect(host.querySelector('[aria-label="Remove semester 2"]')).toBeTruthy()
  })

  /** And never the last one: a session has at least one semester. */
  it("will not remove the only period", async () => {
    await render({
      live: session({
        semesters: [
          {
            id: 11,
            academicSessionId: 3,
            name: "First semester",
            startDate: day(60),
            endDate: day(400),
            isActive: false,
          },
        ],
      }),
    })

    expect(host.querySelector('[aria-label="Remove semester 1"]')).toBeNull()
  })
})

describe("adding and removing semesters", () => {
  /** `addSemOn` (:156) — capped at four, which `check()` also refuses past. */
  it("stops offering a fifth semester", async () => {
    await render()

    await click("+ Add semester")
    expect(host.querySelectorAll('[aria-label$="name"]').length).toBe(3)

    await click("+ Add semester")
    expect(host.querySelectorAll('[aria-label$="name"]').length).toBe(4)

    expect(button("+ Add semester")).toBeUndefined()
  })

  /**
   * THE APPENDED PERIOD STARTS THE DAY AFTER THE LAST ONE ENDS, which is the
   * canvas's rule (`start: l ? C.addDays(l.end, 1) : dr.start, end: dr.end`)
   * and is what keeps it out of "starts before the previous semester ends".
   *
   * ON A SESSION WHOSE LAST PERIOD ALREADY ENDS ON THE SESSION'S OWN END DATE
   * there is nowhere to put it, so the day-after start lands past the end and
   * the drawn list says so. That is the canvas's behaviour, not a defect in
   * the lift: its own seed has exactly that shape (`Second semester` ends on
   * the session's end date), so pressing Add there produces the same sentence.
   * The operator moves the session's end, or the period's, and it clears.
   */
  it("starts the appended period the day after the last one ends", async () => {
    await render()
    await click("+ Add semester")

    expect(host.textContent).toContain("3 semesters — fees set to")
    expect(field("Semester 3 start date")?.value).toBe(day(401))
    expect(errors()).toEqual(["Third semester must end after it starts."])
  })

  /** And it is valid on arrival when the session has room for it. */
  it("adds a period that breaks no rule when there is room", async () => {
    await render({
      live: session({
        endDate: day(500),
        semesters: [
          {
            id: 11,
            academicSessionId: 3,
            name: "First semester",
            startDate: day(60),
            endDate: day(220),
            isActive: false,
          },
        ],
      }),
    })
    await click("+ Add semester")

    expect(errors()).toEqual([])
    expect(field("Semester 2 start date")?.value).toBe(day(221))
    expect(field("Semester 2 end date")?.value).toBe(day(500))
  })

  it("recounts the note when a period goes", async () => {
    await render()

    expect(host.textContent).toContain("2 semesters")

    await act(async () => {
      host
        .querySelector('[aria-label="Remove semester 2"]')
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    expect(host.textContent).toContain("1 semester — fees set to")
    expect(host.textContent).toContain("1 times this session")
  })
})

describe("a proposal the console has to answer", () => {
  const proposed = () =>
    session({
      state: "PENDING",
      status: "PENDING",
      proposedBy: "R. Osei",
    })

  /** `consoleApproves` (:149) — the two controls a PENDING row gets. */
  it("offers the approval and the send-back together", async () => {
    await render({ live: proposed(), owner: "school_approve" })

    expect(button("Approve 2027/2028")).toBeTruthy()
    expect(button("Send back")).toBeTruthy()
    expect(field("Reason, if sending it back")).toBeTruthy()
  })

  it("names who proposed it", async () => {
    await render({ live: proposed(), owner: "school_approve" })

    expect(host.textContent).toContain("By R. Osei")
  })

  /**
   * THE REASON IS REQUIRED and the canvas says so before sending anything
   * ("Give the registry a reason", :161) — it is the only thing the registry
   * receives, and the drawn banner is "Sent back by Qverse: {why}".
   */
  it("will not send a session back without a reason", async () => {
    await render({ live: proposed(), owner: "school_approve" })
    await click("Send back")

    expect(mocks.post).not.toHaveBeenCalled()
    expect(mocks.toastError).toHaveBeenCalledWith("Give the registry a reason")
  })

  it("sends the reason it was given", async () => {
    await render({ live: proposed(), owner: "school_approve" })
    await type("Reason, if sending it back", "Second semester overlaps NYSC")
    await click("Send back")

    expect(mocks.post).toHaveBeenCalledWith(
      "/platform/tenants/41/academic-calendar/sessions/3/rejection",
      { reason: "Second semester overlaps NYSC" },
      { access_token: true }
    )
  })

  /**
   * AN APPROVAL WITH NOTHING CHANGED SENDS NO BODY: the verb reads the
   * presence of `name` to decide whether it is approving corrections, so an
   * empty body is how the console says "as proposed".
   */
  it("approves as proposed without resending the draft", async () => {
    await render({ live: proposed(), owner: "school_approve" })
    await click("Approve 2027/2028")

    expect(mocks.post).toHaveBeenCalledWith(
      "/platform/tenants/41/academic-calendar/sessions/3/approval",
      {},
      { access_token: true }
    )
  })

  /** And carries them when there are some — one press, as drawn. */
  it("approves with the corrections an operator made", async () => {
    await render({ live: proposed(), owner: "school_approve" })
    await type("Ends", day(401))
    await click("Approve with changes")

    const [, body] = mocks.post.mock.calls[0]!

    expect(body).toMatchObject({ name: "2027/2028", endDate: day(401) })
    expect((body as { semesters: unknown[] }).semesters).toHaveLength(2)
  })

  /** The banner a sent-back proposal carries when the registry reopens it. */
  it("quotes the reason on a session that was sent back", async () => {
    await render({
      live: session({
        state: "REJECTED",
        status: "REJECTED",
        rejectionReason: "Second semester overlaps NYSC",
      }),
    })

    expect(host.textContent).toContain(
      "Sent back by Qverse: Second semester overlaps NYSC"
    )
  })
})

describe("the save", () => {
  it("creates a session the school has not got", async () => {
    await render({ live: null, blank: true })
    await click(
      `Schedule ${new Date().getFullYear()}/${new Date().getFullYear() + 1}`
    )

    const [path, body] = mocks.post.mock.calls[0]!

    expect(path).toBe("/platform/tenants/41/academic-calendar/sessions")
    expect((body as { semesters: unknown[] }).semesters).toHaveLength(2)
  })

  it("saves an existing one through the draft verb", async () => {
    await render()
    await type("Ends", day(401))
    await click("Save changes")

    expect(mocks.put).toHaveBeenCalledWith(
      "/platform/tenants/41/academic-calendar/sessions/3/draft",
      expect.objectContaining({ endDate: day(401) }),
      { access_token: true }
    )
  })

  /**
   * "Nothing changed" (:170) RATHER THAN A REQUEST. The button stays live and
   * says "Saved", so a press on it is a question, and the honest answer is a
   * sentence — not a write that touches `updated_at` on a billing row.
   */
  it("sends nothing when nothing changed", async () => {
    await render()
    await click("Saved")

    expect(mocks.put).not.toHaveBeenCalled()
    expect(mocks.toastMessage).toHaveBeenCalledWith("Nothing changed")
  })

  /**
   * THE LABEL DESCRIBES WHAT THE PRESS DOES, and on a `school_approve` school
   * the API's press lands PENDING: `SessionDates::agreeIfReady()` reads
   * `schoolWritesGoLiveAtOnce()` for BOTH hosts. "Schedule 2027/2028" over a
   * press that produces a row badged AWAITING QVERSE is a false promise.
   */
  it("says a draft is going for approval on a school that needs one", async () => {
    await render({ live: null, blank: true, owner: "school_approve" })

    expect(button("Send to Qverse for approval")).toBeTruthy()
  })

  /**
   * AND NOT ON AN AGREED SESSION, because `agreeIfReady()` returns early for
   * anything that already drives billing — so editing a live session saves in
   * place whatever the owner setting says.
   */
  it("still calls a change to a live session a save", async () => {
    await render({
      owner: "school_approve",
      live: session({ state: "APPROVED" }),
    })
    await type("Ends", day(401))

    expect(button("Save changes")).toBeTruthy()
    expect(button("Send to Qverse for approval")).toBeUndefined()
  })
})

describe("deleting a draft", () => {
  /** `delOn` (:159) — a DRAFT or a session that was sent back, nothing else. */
  it("offers the delete on a draft", async () => {
    await render({ live: session({ state: "DRAFT", status: "DRAFT" }) })

    expect(button("Delete draft")).toBeTruthy()
  })

  it("offers it on a session that was sent back", async () => {
    await render({ live: session({ state: "REJECTED", status: "REJECTED" }) })

    expect(button("Delete draft")).toBeTruthy()
  })

  /**
   * AND NEVER ON AN AGREED SESSION. Deleting one whose fees have been raised
   * would orphan every invoice that names it — the API refuses it too, with
   * 409, because reaching it means a stale screen.
   */
  it("withholds it from an agreed session", async () => {
    await render({ live: session({ state: "APPROVED" }) })

    expect(button("Delete draft")).toBeUndefined()
  })

  it("deletes the session it is sitting on", async () => {
    await render({ live: session({ state: "DRAFT", status: "DRAFT" }) })
    await click("Delete draft")

    expect(mocks.del).toHaveBeenCalledWith(
      "/platform/tenants/41/academic-calendar/sessions/3",
      { access_token: true }
    )
    expect(mocks.toastSuccess).toHaveBeenCalledWith("2027/2028 draft deleted")
  })
})

describe("a reader who cannot act", () => {
  it("can read every field and change none of them", async () => {
    await render({ mayEdit: false })

    expect(field("Session")?.disabled).toBe(true)
    expect(field("Starts")?.disabled).toBe(true)
    expect(field("Ends")?.disabled).toBe(true)
    expect(field("Semester 1 name")?.disabled).toBe(true)
  })

  it("is offered none of the verbs", async () => {
    await render({ mayEdit: false, live: session({ state: "DRAFT" }) })

    expect(button("Delete draft")).toBeUndefined()
    expect(button("+ Add semester")).toBeUndefined()
    expect(button("Saved")).toBeUndefined()
    expect(host.querySelector('[aria-label="Remove semester 1"]')).toBeNull()
  })

  /** Not even on a proposal: approving is a write. */
  it("cannot approve a proposal either", async () => {
    await render({
      mayEdit: false,
      owner: "school_approve",
      live: session({ state: "PENDING", status: "PENDING" }),
    })

    expect(button("Send back")).toBeUndefined()
    expect(button("Approve 2027/2028")).toBeUndefined()
  })
})

describe("a school with no sessions at all", () => {
  /**
   * `out.ed = { title: "No sessions yet", ... }` and the canvas RETURNS
   * (:139): no fields, no semesters, no footer. The string is this card's 17px
   * heading — the shipped tab had it as a 12.5px caption inside the Sessions
   * card, with a full stop added.
   */
  it("draws the heading and nothing else", async () => {
    await render({ live: null })

    expect(host.textContent).toBe("No sessions yet")
    expect(field("Session")).toBeNull()
    expect(button("+ Add semester")).toBeUndefined()
  })
})

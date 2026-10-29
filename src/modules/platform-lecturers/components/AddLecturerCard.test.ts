import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * THE CONSOLE'S "Add lecturer" — B139 §6d, `Programmes.dc.html:160-176`.
 *
 * This is the surface that closes `NO_COORDINATOR` without waiting for a
 * school's own admin to accept an invitation, so what is pinned here is the
 * copy §6d draws, the two refusals it does NOT own, and what actually goes on
 * the wire — the title especially, which is a key and not a label.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
const mocks = vi.hoisted(() => ({
  grants: { current: ["institutions.update"] as string[] },
  departments: { current: [] as unknown[] },
  sent: { current: null as unknown },
  mutate: {
    form: null as unknown,
    handlers: null as {
      onSuccess?: (outcome: unknown) => void
      onError?: (failure: unknown) => void
    } | null,
  },
  toasts: [] as { kind: string; text: string }[],
}))

vi.mock("@/lib/clients/apiClient", () => ({
  default: {
    post: (_url: string, body: unknown) => {
      mocks.sent.current = body

      return Promise.resolve({ data: { lecturer: {}, emailed: true } })
    },
  },
}))

vi.mock("@/lib/auth/platform-permissions", () => ({
  usePlatformPermissions: () => ({
    permissions: mocks.grants.current,
    can: (permission: string) => mocks.grants.current.includes(permission),
  }),
}))

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: mocks.departments.current, isPending: false }),
  useMutation: () => ({
    mutate: (form: unknown, handlers: unknown) => {
      mocks.mutate.form = form
      mocks.mutate.handlers = handlers as never
    },
    isPending: false,
  }),
  useQueryClient: () => ({ invalidateQueries: () => {} }),
}))

vi.mock("sonner", () => ({
  toast: {
    success: (text: string) => mocks.toasts.push({ kind: "success", text }),
    warning: (text: string) => mocks.toasts.push({ kind: "warning", text }),
    error: (text: string) => mocks.toasts.push({ kind: "error", text }),
  },
}))

import { AddLecturerCard } from "@/modules/platform-lecturers/components/AddLecturerCard"
import {
  ADD_LECTURER_PURPOSE,
  ADD_LECTURER_TITLE,
  DEPARTMENT_REQUIRED,
  DID_NOT_SAVE,
  EMAIL_TAKEN,
  FIRST_NAME_REQUIRED,
  LAST_NAME_REQUIRED,
  SEND_INVITE,
  STAFF_NUMBER_REQUIRED,
  STAFF_NUMBER_TAKEN,
  TITLE_OPTIONS,
  WORK_EMAIL_REQUIRED,
  addLecturerNote,
  addLecturerRefusal,
  inviteOutcome,
  inviteSent,
  inviteSentButEmailFailed,
  refusalFor,
} from "@/modules/platform-lecturers/drawn"
import { platformLecturersService } from "@/modules/platform-lecturers/services/platform-lecturers.service"

const SOURCE = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/platform-lecturers/components/AddLecturerCard.tsx"
  ),
  "utf8"
)

/**
 * The source with EVERY comment dropped and its wrapping flattened.
 *
 * BLOCK COMMENTS TOO, and that is not tidiness. The focus-ring check below
 * asserts the word "outline" is absent, and the docblock explaining why it is
 * absent contains it — so a scan that stripped only `//` lines failed against
 * its own explanation. A guard that matches the comment saying the guard is
 * satisfied is no guard at all.
 */
const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/^[ \t]*\/\/.*$/gm, "")
  .replace(/\s+/g, " ")

/**
 * The markup with the entities React writes turned back into characters.
 *
 * `ADD_LECTURER_PURPOSE` contains "They're", and React renders the apostrophe
 * as `&#x27;` — so a raw `toContain` of a drawn sentence fails on copy that is
 * present and correct. Decoded rather than escaped in each expectation, so the
 * sentences in this file stay the ones Design wrote.
 */
function text(markup: string): string {
  return markup
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
}

const FILLED = {
  title: "DR",
  firstName: "Amara",
  lastName: "Okonkwo",
  email: "a.okonkwo@kasu.edu.ng",
  staffNumber: "KASU/AC/1187",
  departmentId: 4,
}

function department(over: Record<string, unknown> = {}) {
  return {
    id: 4,
    name: "Computer Science",
    code: "CSC",
    facultyName: "Science",
    isActive: true,
    ...over,
  }
}

function card() {
  return renderToStaticMarkup(
    createElement(AddLecturerCard, { tenantId: 7, shortName: "KASU" })
  )
}

beforeEach(() => {
  mocks.grants.current = ["institutions.update"]
  mocks.departments.current = [department()]
  mocks.sent.current = null
  mocks.mutate.form = null
  mocks.mutate.handlers = null
  mocks.toasts.length = 0
})

describe("§6d's five client-side refusals", () => {
  /**
   * THE ORDER IS THE CANVAS's (`:344`). One slot shows one sentence, so which
   * check fires first is the whole of what the operator reads when two fields
   * are wrong at once.
   */
  it("names the first empty field, in the drawn order", () => {
    expect(addLecturerRefusal({ ...FILLED, firstName: "  " })).toBe(
      FIRST_NAME_REQUIRED
    )

    expect(addLecturerRefusal({ ...FILLED, lastName: "" })).toBe(
      LAST_NAME_REQUIRED
    )

    expect(addLecturerRefusal({ ...FILLED, email: "" })).toBe(
      WORK_EMAIL_REQUIRED
    )

    expect(addLecturerRefusal({ ...FILLED, staffNumber: "" })).toBe(
      STAFF_NUMBER_REQUIRED
    )

    expect(addLecturerRefusal({ ...FILLED, departmentId: null })).toBe(
      DEPARTMENT_REQUIRED
    )
  })

  /**
   * EACH ADJACENT PAIR, BOTH WRONG — which is the only shape that pins the
   * order.
   *
   * Measured, not assumed: the first version of this test paired non-adjacent
   * fields (an empty first name against a malformed address) and SURVIVED
   * swapping the first two checks, because the last name was still filled and
   * the chain reached the first name either way. Four pairs, each one failing
   * on both sides, is what makes a swap anywhere in the chain redden.
   */
  it("shows the earlier field's sentence at every step of the chain", () => {
    expect(addLecturerRefusal({ ...FILLED, firstName: "", lastName: "" })).toBe(
      FIRST_NAME_REQUIRED
    )

    expect(
      addLecturerRefusal({ ...FILLED, lastName: "", email: "not-an-address" })
    ).toBe(LAST_NAME_REQUIRED)

    expect(
      addLecturerRefusal({ ...FILLED, email: "nope", staffNumber: "" })
    ).toBe(WORK_EMAIL_REQUIRED)

    expect(
      addLecturerRefusal({ ...FILLED, staffNumber: "", departmentId: null })
    ).toBe(STAFF_NUMBER_REQUIRED)
  })

  /** `:344`'s own address test, not a stricter one of ours. */
  it("refuses an address with no domain dot and accepts an ordinary one", () => {
    expect(addLecturerRefusal({ ...FILLED, email: "a@kasu" })).toBe(
      WORK_EMAIL_REQUIRED
    )

    expect(addLecturerRefusal({ ...FILLED, email: "a b@kasu.edu.ng" })).toBe(
      WORK_EMAIL_REQUIRED
    )

    expect(addLecturerRefusal(FILLED)).toBeNull()
  })

  /**
   * A FILLED FORM PASSES PRE-FLIGHT EVEN THOUGH THE ADDRESS MAY BE TAKEN.
   * The two checks §6d lists between these five are the API's — the drawer's
   * staff table is paged, so a client check against what is loaded would be a
   * false negative for any school with more lecturers than a page.
   */
  it("runs no taken-address or taken-number check of its own", () => {
    expect(CODE).not.toMatch(/some\(\s*\(?\s*\w+\s*\)?\s*=>\s*\w+\.email/)
    expect(CODE).not.toContain("staffNumber ===")
  })
})

describe("the two refusals the API owns", () => {
  const validation = (field: string, sentence: string) => ({
    status: 422,
    data: { message: sentence, errors: { [field]: [sentence] } },
  })

  /**
   * IP39:1439's sentence, which is §6d's word for word. The one place the two
   * rulings agree on the wording.
   */
  it("renders the taken staff number in the API's words", () => {
    expect(refusalFor(validation("staffNumber", STAFF_NUMBER_TAKEN))).toBe(
      STAFF_NUMBER_TAKEN
    )
  })

  /**
   * AND THE ONE PLACE THEY DISAGREE. §6d draws "A lecturer with this email
   * exists."; the shipped check asks `users`, not `lecturers`, and answers
   * IP39:1447. The API's sentence is the one rendered, because it is the one
   * that is true of the check that ran — raised with Design as a conflict.
   */
  it("renders the taken address in the API's wider words, not §6d's", () => {
    expect(refusalFor(validation("email", EMAIL_TAKEN))).toBe(EMAIL_TAKEN)

    expect(refusalFor(validation("email", EMAIL_TAKEN))).not.toContain(
      "A lecturer with this email exists."
    )
  })

  /**
   * NOTHING ELSE REACHES THE SLOT IN THE SERVER'S WORDS. Laravel's own
   * "The email field must be a valid email address." is not drawn copy, and a
   * 403 / 429 / 500 is drawn nowhere at all.
   */
  it("falls back to the drawn catch-all for anything unmapped", () => {
    expect(
      refusalFor(
        validation("email", "The email field must be a valid email address.")
      )
    ).toBe(DID_NOT_SAVE)

    expect(
      refusalFor({
        status: 403,
        data: {
          message: "This action requires the institutions.update permission.",
        },
      })
    ).toBe(DID_NOT_SAVE)

    expect(refusalFor(new Error("Network Error"))).toBe(DID_NOT_SAVE)
  })
})

describe("what goes on the wire", () => {
  /**
   * THE TITLE IS A KEY. `lecturers.title` stores `DR`; "Dr." is its rendering,
   * and B124 is emphatic that the stop is display and must not become data.
   * The API holds `Rule::in(LecturerTitles::keys())`, so a label would be a
   * 422 — and the honorific would be missing from every screen that composes
   * it if one ever got through.
   */
  it("sends the title's key and never its label", async () => {
    await platformLecturersService.invite(7, FILLED)

    const body = mocks.sent.current as Record<string, unknown>

    expect(body.title).toBe("DR")
    expect(JSON.stringify(body)).not.toContain("Dr.")
  })

  /**
   * AND THE NAME CARRIES NO TITLE. `splitName`'s own docblock: "Dr. Amina
   * Bello" is first "Dr. Amina", last "Bello" — so a title inside `fullName`
   * would be stored as part of the given name and the honorific would then
   * exist twice, once as data and once inside a name.
   */
  it("sends the two halves and a fullName with no honorific in it", async () => {
    await platformLecturersService.invite(7, FILLED)

    const body = mocks.sent.current as Record<string, unknown>

    expect(body.firstName).toBe("Amara")
    expect(body.lastName).toBe("Okonkwo")
    expect(body.fullName).toBe("Amara Okonkwo")
  })

  /**
   * `designation` IS REQUIRED BY THE API AND DRAWN NOWHERE, so the value is
   * the canvas's own `rank` for an invited lecturer (`:347`) rather than a
   * sixth box or an empty string the API would refuse.
   */
  it("sends the canvas's designation for an invited lecturer", async () => {
    await platformLecturersService.invite(7, FILLED)

    expect((mocks.sent.current as Record<string, unknown>).designation).toBe(
      "Lecturer"
    )
  })

  /** Trimmed, and the department as a number — the API's `integer` rule. */
  it("trims what was typed and sends the department as a number", async () => {
    await platformLecturersService.invite(7, {
      ...FILLED,
      firstName: "  Amara ",
      email: "  a.okonkwo@kasu.edu.ng  ",
      staffNumber: " KASU/AC/1187 ",
    })

    const body = mocks.sent.current as Record<string, unknown>

    expect(body.firstName).toBe("Amara")
    expect(body.email).toBe("a.okonkwo@kasu.edu.ng")
    expect(body.staffNumber).toBe("KASU/AC/1187")
    expect(body.departmentId).toBe(4)
  })

  /**
   * A TITLE THE SELECT CANNOT OFFER IS REFUSED BEFORE THE REQUEST. The schema
   * builds its enum from `TITLE_OPTIONS`, so the box and the wire cannot
   * drift.
   *
   * B144 §B2 WIDENED BOTH AT ONCE. `ENGR` used to be the example of a key
   * B124 names and this select did not draw; §B2 withdrew §6d's five, so it
   * is sendable now and the test would have gone on passing for the wrong
   * reason. The refused example is a key no bundle has ever drawn.
   */
  it("sends every one of B124's eight, and nothing else", async () => {
    for (const option of TITLE_OPTIONS) {
      mocks.sent.current = null
      await platformLecturersService.invite(7, { ...FILLED, title: option.key })
      expect(mocks.sent.current).not.toBeNull()
    }

    mocks.sent.current = null

    await expect(
      platformLecturersService.invite(7, { ...FILLED, title: "SIR" })
    ).rejects.toThrow()

    expect(mocks.sent.current).toBeNull()
  })
})

describe("the card the console draws", () => {
  it("draws §6d's heading, purpose, button and note", () => {
    const markup = text(card())

    expect(markup).toContain(ADD_LECTURER_TITLE)
    expect(markup).toContain(ADD_LECTURER_PURPOSE)
    expect(markup).toContain(SEND_INVITE)
    expect(markup).toContain(addLecturerNote("KASU"))
  })

  /**
   * `:340` under B144 §B2 — B124's EIGHT labels, in B124's order, with their
   * keys as values.
   *
   * THE ORDER IS ASSERTED PAIRWISE AND ADJACENT, not just at its ends. B124
   * states the order is load-bearing — "academic titles first, then
   * professional, then courtesy" — and a single first-versus-last assertion
   * survives every swap in between.
   */
  it("offers B124's eight titles, label and key paired, in order", () => {
    const markup = card()

    expect(TITLE_OPTIONS.map((option) => option.key)).toEqual([
      "PROF",
      "DR",
      "ENGR",
      "ARC",
      "BARR",
      "MR",
      "MRS",
      "MS",
    ])

    for (const option of TITLE_OPTIONS) {
      expect(markup).toContain(`value="${option.key}"`)
      expect(markup).toContain(option.label)
    }

    const at = (key: string) => markup.indexOf(`value="${key}"`)

    for (let i = 1; i < TITLE_OPTIONS.length; i += 1) {
      expect(at(TITLE_OPTIONS[i - 1].key)).toBeLessThan(
        at(TITLE_OPTIONS[i].key)
      )
    }
  })

  /**
   * THE STOPS ARE B124's BRITISH CONVENTION and must not be tidied: five
   * labels carry a full stop and three do not. The obvious "fix" is three
   * added stops, which would change copy on every surface that renders a
   * lecturer's name.
   */
  it("keeps the five stops and the three omissions", () => {
    expect(TITLE_OPTIONS.map((option) => option.label)).toEqual([
      "Prof.",
      "Dr.",
      "Engr.",
      "Arc.",
      "Barr.",
      "Mr",
      "Mrs",
      "Ms",
    ])
  })

  /**
   * `:342` — ACTIVE DEPARTMENTS ONLY, which is what makes the select agree
   * with the Faculties tab: an inactive department "stays on its programmes
   * but can't be chosen for new ones", and an invite is a new choice.
   */
  it("offers only the active departments", () => {
    mocks.departments.current = [
      department(),
      department({ id: 9, name: "Soil Science", isActive: false }),
    ]

    const markup = card()

    expect(markup).toContain("Computer Science")
    expect(markup).not.toContain("Soil Science")
  })

  /**
   * THE CARD IS WITHHELD WITHOUT `institutions.update`, not disabled and not
   * given an invented refusal — B143 §4's posture: with no write grant "no
   * write control is offered, so no write 403 is reachable from the UI".
   */
  it("draws nothing at all for an operator who cannot invite", () => {
    mocks.grants.current = ["institutions.read", "tenant_data.read"]

    expect(card()).toBe("")
  })

  /**
   * AND THE RING IS THE SHEET's. The canvas puts `outline:none` on all six
   * controls; bundle 65 ruling #8 gives the console a 2px accent ring at 2px
   * offset, and an inline outline beats it outright. The Students tab's
   * search box carries the same correction.
   */
  it("defeats no focus ring", () => {
    expect(CODE).not.toContain("outline")
  })

  /** Every control has a name, including the Title select, which has no label. */
  it("names all six controls for a screen reader", () => {
    const markup = card()

    for (const name of [
      "Title",
      "First name",
      "Last name",
      "Work email",
      "Staff number",
      "Department",
    ]) {
      expect(markup).toContain(`aria-label="${name}"`)
    }
  })
})

describe("the outcome", () => {
  /**
   * `:348` — and the second clause is §6d's RULING stated to the operator:
   * the account is dormant, and the coordinator check clears anyway.
   */
  it("says the invite went and that they can be a coordinator now", () => {
    const said = inviteOutcome("a.okonkwo@kasu.edu.ng", true)

    expect(said).toEqual({
      tone: "success",
      text: inviteSent("a.okonkwo@kasu.edu.ng"),
    })

    expect(said.text).toBe(
      "Invite sent to a.okonkwo@kasu.edu.ng. They can be a coordinator now."
    )
  })

  /**
   * A FAILED SEND IS NOT A FAILED INVITE — the API's own reason for sending
   * `emailed` separately: "the account and its link exist either way, and an
   * operator told 'failed' would invite the same person twice". So the tone is
   * a warning about the EMAIL and never an error about the invite, and the
   * sentence still says the coordinator is available.
   */
  it("does not call a failed email a failed invite", () => {
    const said = inviteOutcome("a.okonkwo@kasu.edu.ng", false)

    expect(said.tone).toBe("warning")
    expect(said.tone).not.toBe("error")
    expect(said.text).toBe(inviteSentButEmailFailed("a.okonkwo@kasu.edu.ng"))
    expect(said.text).toContain("can be a coordinator now")
  })

  /**
   * AND THE CARD RAISES WHAT THE VERDICT SAYS, rather than deciding again.
   *
   * The discriminating part: a surface that read `emailed` itself could agree
   * with `inviteOutcome` today and drift tomorrow, and a refusal must reach
   * the card's SLOT and not a toast — which is where the canvas puts it
   * (`:174`).
   */
  it("raises the verdict's tone and keeps refusals out of the toaster", () => {
    expect(CODE).toContain("toast[said.tone](said.text)")
    expect(CODE).toContain(
      "onError: (failure) => setError(refusalFor(failure))"
    )
    expect(CODE).not.toContain("toast.error")
  })
})

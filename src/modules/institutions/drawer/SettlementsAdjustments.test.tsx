// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ApiClientError } from "@/lib/clients/apiClient"

const mocks = vi.hoisted(() => ({
  waivers: vi.fn(),
  codes: vi.fn(),
  fees: vi.fn(),
  students: vi.fn(),
  log: vi.fn(),
  removeWaiver: vi.fn(),
  switchCode: vi.fn(),
  deleteCode: vi.fn(),
  grantWaiver: vi.fn(),
  issueCode: vi.fn(),
}))

vi.mock(
  "@/modules/platform-adjustments/hooks/use-platform-adjustments",
  () => ({
    useTenantWaivers: (tenantId: number) => mocks.waivers(tenantId),
    useTenantDiscountCodes: (tenantId: number) => mocks.codes(tenantId),
    useTenantFeeTypes: (tenantId: number) => mocks.fees(tenantId),
    useTenantAdmissionStudents: (tenantId: number) => mocks.students(tenantId),
    useTenantAdjustmentLog: (tenantId: number) => mocks.log(tenantId),
    useRemoveWaiver: () => mocks.removeWaiver(),
    useSwitchDiscountCode: () => mocks.switchCode(),
    useDeleteDiscountCode: () => mocks.deleteCode(),
    useGrantWaiver: () => mocks.grantWaiver(),
    useIssueDiscountCode: () => mocks.issueCode(),
  })
)

import { SettlementsAdjustments } from "@/modules/institutions/drawer/SettlementsAdjustments"

/**
 * The adjustments half MOUNTED (:158-204).
 *
 * SettlementsAdjustments.test.ts holds the sentences. This checks the four
 * cards are there and that the controls reach the right row.
 */
const WAIVER = {
  id: 11,
  matricNumber: "U/2026/001",
  feeTypeId: 3,
  feeName: "Tuition",
  coversEveryFee: false,
  percent: 50,
  kind: "Scholarship",
  reason: "State scholarship board",
  grantedByName: "A. Rivera",
  grantedAt: "2026-10-11T09:12:00+01:00",
  alreadyRegistered: false,
}

const CODE = {
  id: 22,
  code: "EARLYBIRD",
  feeTypeId: null,
  feeName: null,
  coversEveryFee: true,
  mode: "pct",
  value: "10%",
  maxUses: 0,
  timesUsed: 14,
  expiresOn: null,
  isActive: true,
  createdByName: "A. Rivera",
  createdAt: "2026-10-11T09:12:00+01:00",
}

function answer(data: unknown[]) {
  return { data, isPending: false, error: null }
}

function actMock(fn: ReturnType<typeof vi.fn>) {
  return { mutate: fn, isPending: false, error: null }
}

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let removed: ReturnType<typeof vi.fn>
let switched: ReturnType<typeof vi.fn>
let deleted: ReturnType<typeof vi.fn>
let granted: ReturnType<typeof vi.fn>
let issued: ReturnType<typeof vi.fn>

const FEE = {
  id: 3,
  name: "Tuition",
  category: "TUITION",
  isActive: true,
  allowsWaivers: true,
  allowsCodes: true,
}

const ENTRY = {
  id: 91,
  sentence: "Scholarship added · U/2026/001 · 50% Tuition · State board",
  action: "WAIVER_GRANTED",
  by: "A. Rivera",
  at: "2026-10-11T09:12:00+01:00",
}

const STUDENT = {
  matricNumber: "KASU/2026/00001",
  surname: "Okafor",
  firstName: "Ada",
  registered: false,
}

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)

  removed = vi.fn()
  switched = vi.fn()
  deleted = vi.fn()
  granted = vi.fn()
  issued = vi.fn()

  mocks.waivers.mockReturnValue(answer([WAIVER]))
  mocks.codes.mockReturnValue(answer([CODE]))
  mocks.removeWaiver.mockReturnValue(actMock(removed))
  mocks.switchCode.mockReturnValue(actMock(switched))
  mocks.deleteCode.mockReturnValue(actMock(deleted))
  mocks.grantWaiver.mockReturnValue(actMock(granted))
  mocks.issueCode.mockReturnValue(actMock(issued))
  mocks.fees.mockReturnValue(answer([FEE]))
  mocks.students.mockReturnValue(answer([STUDENT]))
  mocks.log.mockReturnValue(answer([ENTRY]))
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

async function open() {
  await act(async () => {
    root.render(<SettlementsAdjustments tenantId={7} />)
  })
}

/**
 * The sub-line UNDER one log sentence.
 *
 * Scoped to the row rather than read off the page: the waiver card above
 * prints "· A. Rivera · 11 Oct 2026" of its own, so a page-wide search for
 * a dangling separator finds one whether or not the log left it there.
 */
function logSub(sentence: string) {
  const line = Array.from(host.querySelectorAll("div")).find(
    (d) => d.textContent?.trim() === sentence
  )

  expect(line, `no log row said "${sentence}"`).toBeDefined()

  return line?.nextElementSibling?.textContent ?? null
}

function button(label: string) {
  return Array.from(host.querySelectorAll("button")).find(
    (b) => b.textContent?.trim() === label
  )
}

describe("§ the adjustments half", () => {
  it("stands all four cards, in the drawn order", async () => {
    await open()

    const text = host.textContent ?? ""
    const order = [
      "Late fees",
      "Waivers & scholarships",
      "Discount codes",
      "Adjustment log",
    ]

    let at = -1
    for (const heading of order) {
      const next = text.indexOf(heading, at + 1)
      expect(next, `${heading} is missing or out of order`).toBeGreaterThan(at)
      at = next
    }
  })

  it("carries the Late fees card's two sentences whole", async () => {
    // Pure copy with no data behind it — the one card here that needs no
    // endpoint, because late fees are a per-fee contract term.
    await open()

    const text = host.textContent ?? ""

    expect(text).toContain(
      "Set per fee in Fees & contract: a surcharge added once, a set number of days after that fee's due date."
    )
    expect(text).toContain(
      'Registration forms → Settings → "Accept late registrations until".'
    )
  })

  it("reads both lists for the school it was given", async () => {
    await open()

    expect(mocks.waivers).toHaveBeenCalledWith(7)
    expect(mocks.codes).toHaveBeenCalledWith(7)
  })

  it("draws a waiver row with its matric, its line and its sub-line", async () => {
    await open()

    const text = host.textContent ?? ""

    expect(text).toContain("U/2026/001")
    expect(text).toContain("Scholarship 50% off Tuition")
    expect(text).toContain("State scholarship board · A. Rivera · 11 Oct 2026")
  })

  it("removes the waiver whose row was pressed", async () => {
    mocks.waivers.mockReturnValue(
      answer([WAIVER, { ...WAIVER, id: 12, matricNumber: "U/2026/002" }])
    )

    await open()

    const removes = Array.from(host.querySelectorAll("button")).filter(
      (b) => b.textContent?.trim() === "Remove"
    )

    expect(removes).toHaveLength(2)

    await act(async () => {
      removes[1]!.click()
    })

    // The SECOND row's id, not the first — a handler closing over the wrong
    // row would withdraw somebody else's scholarship.
    expect(removed).toHaveBeenCalledWith({ tenantId: 7, waiverId: 12 })
  })

  it("draws a code row with its switch in the right position", async () => {
    await open()

    const toggle = host.querySelector('[role="switch"]')

    expect(toggle?.getAttribute("aria-checked")).toBe("true")
    expect(host.textContent).toContain("EARLYBIRD")
    expect(host.textContent).toContain("10% off All fees")
    expect(host.textContent).toContain("14 used")
  })

  it("switches a code to the opposite of what it is", async () => {
    mocks.codes.mockReturnValue(answer([{ ...CODE, isActive: false }]))

    await open()

    const toggle = host.querySelector('[role="switch"]') as HTMLButtonElement

    expect(toggle.getAttribute("aria-checked")).toBe("false")

    await act(async () => {
      toggle.click()
    })

    expect(switched).toHaveBeenCalledWith({
      tenantId: 7,
      codeId: 22,
      payload: { isActive: true },
    })
  })

  it("asks for the code to go, and lets the server decide what that means", async () => {
    await open()

    await act(async () => {
      button("Delete")!.click()
    })

    expect(deleted).toHaveBeenCalledWith({ tenantId: 7, codeId: 22 })
  })

  /**
   * NO EMPTY STATE, which is the drawn behaviour and not an omission here:
   * the canvas puts the row list straight under the paragraph with no guard
   * between them, so a school with no waivers shows the paragraph and the
   * card stops.
   */
  it("shows the paragraph and nothing else when there is nothing to list", async () => {
    mocks.waivers.mockReturnValue(answer([]))
    mocks.codes.mockReturnValue(answer([]))

    await open()

    const text = host.textContent ?? ""

    expect(text).toContain(
      "Applied automatically when that matric number registers."
    )
    expect(text).toContain("Students type a code at Review & submit.")
    expect(host.querySelector('[role="switch"]')).toBeNull()
    expect(button("Remove")).toBeUndefined()
  })

  it("says the server's words when a list cannot be read", async () => {
    mocks.waivers.mockReturnValue({
      data: undefined,
      isPending: false,
      error: new Error("Network Error"),
    })

    await open()

    expect(host.textContent).toContain("Network Error")
    // The other card is unaffected — one failed read is not a failed tab.
    expect(host.textContent).toContain("EARLYBIRD")
  })

  /**
   * BOTH COMPOSERS NOW DRAW — the fee-types read they select from did not
   * exist when the lists shipped. The LOG is the one card still missing,
   * and its endpoint has landed too, so what remains is the lift.
   */
  it("draws both composers", async () => {
    await open()

    expect(button("Add waiver")).toBeDefined()
    expect(button("Create code")).toBeDefined()
  })

  it("holds the composers back until their lists are in", async () => {
    // Empty selects somebody can submit are worse than no selects: the
    // request would carry a fee nobody chose.
    mocks.fees.mockReturnValue({
      data: undefined,
      isPending: true,
      error: null,
    })

    await open()

    expect(button("Add waiver")).toBeUndefined()
    expect(button("Create code")).toBeUndefined()
  })

  describe("granting a waiver", () => {
    it("offers every student on the list, by matric and name", async () => {
      await open()

      const options = Array.from(
        host.querySelectorAll('select[aria-label="Student"] option')
      ).map((o) => o.textContent)

      expect(options[0]).toBe("Student on the admission list…")
      expect(options).toContain("KASU/2026/00001 · Ada Okafor")
    })

    it("sends what was chosen, with no fee meaning every fee", async () => {
      await open()

      await act(async () => {
        button("Add waiver")!.click()
      })

      // The defaults the canvas opens on: Scholarship, 100%, All fees.
      expect(granted.mock.calls[0]![0]).toEqual({
        tenantId: 7,
        payload: {
          matricNumber: "",
          feeTypeId: null,
          percent: 100,
          kind: "Scholarship",
          reason: "",
        },
      })
    })

    /**
     * THE EMPTY REASON IS SENT, not blocked. The controller takes `reason`
     * as a length rule precisely so emptiness comes back as its own drawn
     * sentence; a `required` here would replace that with silence.
     */
    it("lets an empty reason reach its designed refusal", async () => {
      await open()
      await act(async () => {
        button("Add waiver")!.click()
      })

      expect(granted).toHaveBeenCalled()
      expect(granted.mock.calls[0]![0].payload.reason).toBe("")

      const onError = granted.mock.calls[0]![1].onError as (e: unknown) => void

      await act(async () => {
        onError(
          new ApiClientError(
            "Give a reason — it's printed on the student's invoice and the school's statement.",
            undefined,
            422,
            {
              message:
                "Give a reason — it's printed on the student's invoice and the school's statement.",
              error: { code: "WAIVER_REASON_REQUIRED" },
            }
          )
        )
      })

      expect(host.textContent).toContain("Give a reason —")
    })

    it("says which fees an all-fees waiver will skip", async () => {
      mocks.fees.mockReturnValue(
        answer([
          FEE,
          { ...FEE, id: 9, name: "Access fee", allowsWaivers: false },
        ])
      )

      await open()

      expect(host.textContent).toContain(
        "All fees skips Access fee — it doesn't allow waivers."
      )
    })

    it("keeps a fee that cannot be waived on the list, and says so", async () => {
      mocks.fees.mockReturnValue(
        answer([
          FEE,
          { ...FEE, id: 9, name: "Access fee", allowsWaivers: false },
        ])
      )

      await open()

      const options = Array.from(
        host.querySelectorAll('select[aria-label="Fee"] option')
      ).map((o) => o.textContent)

      expect(options).toContain("Access fee · can't be waived")
      expect(options).toContain("Tuition")
    })
  })

  describe("issuing a code", () => {
    /**
     * THE ONE PLACE THE TWO SELECTS PART. A fee that cannot take a code is
     * LEFT OUT here, where the waiver list keeps it and labels it — because
     * the waiver label is drawn and the code one is not
     * (`FeeDiscountCodeRefusal`: "NO DRAWN SENTENCE EXISTS, and none is
     * invented"). Offering it would offer a refusal with no words.
     */
    it("leaves out a fee that cannot take a code", async () => {
      mocks.fees.mockReturnValue(
        answer([FEE, { ...FEE, id: 9, name: "Access fee", allowsCodes: false }])
      )

      await open()

      const options = Array.from(
        host.querySelectorAll('select[aria-label="Fee for the code"] option')
      ).map((o) => o.textContent)

      expect(options).toEqual(["All fees", "Tuition"])
    })

    it("upper-cases the code and drops what cannot be in one", async () => {
      await open()

      const field = host.querySelector(
        'input[aria-label="Code"]'
      ) as HTMLInputElement

      await act(async () => {
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          "value"
        )!.set!

        setter.call(field, "early bird-26!")
        field.dispatchEvent(new Event("input", { bubbles: true }))
      })

      expect(field.value).toBe("EARLYBIRD26")
    })

    it("omits max uses rather than sending a zero nobody typed", async () => {
      await open()

      await act(async () => {
        button("Create code")!.click()
      })

      const payload = issued.mock.calls[0]![0].payload

      expect(payload).not.toHaveProperty("maxUses")
      expect(payload).not.toHaveProperty("expiresOn")
      expect(payload.mode).toBe("pct")
      expect(payload.feeTypeId).toBeNull()
    })

    it("says the server's refusal when a code is refused", async () => {
      await open()
      await act(async () => {
        button("Create code")!.click()
      })

      const onError = issued.mock.calls[0]![1].onError as (e: unknown) => void

      await act(async () => {
        onError(
          new ApiClientError("That code already exists.", undefined, 409, {
            message: "That code already exists.",
            error: { code: "DISCOUNT_CODE_ALREADY_EXISTS" },
          })
        )
      })

      expect(host.textContent).toContain("That code already exists.")
    })
  })

  describe("the adjustment log", () => {
    it("reads it for the school it was given", async () => {
      await open()

      expect(mocks.log).toHaveBeenCalledWith(7)
    })

    /**
     * THE SENTENCE IS PRINTED AS IT ARRIVES — asserted whole, separators
     * and all. It is composed by one registry on the server from slots
     * snapshotted at the act, so any re-wording here would both split that
     * definition in two and un-freeze a line that is meant to survive a
     * fee being renamed afterwards.
     */
    it("prints the server's sentence whole, over who and when", async () => {
      await open()

      const text = host.textContent ?? ""

      expect(text).toContain(
        "Scholarship added · U/2026/001 · 50% Tuition · State board"
      )
      expect(
        logSub("Scholarship added · U/2026/001 · 50% Tuition · State board")
      ).toBe("A. Rivera · 11 Oct 2026")
    })

    /**
     * THE SERVER'S ORDER IS KEPT, which this fixture can tell apart from
     * both of the orders a client might impose: the rows arrive 90 then 91,
     * so sorting by id either way would move them, and 90 carries the LATER
     * moment, so sorting by date would too.
     *
     * The server orders by id DESC — "two acts in the same second are
     * ordinary … and a timestamp tie puts them in whatever order the engine
     * chooses" — and a card that re-sorted by the stamp would undo exactly
     * the tie-break that was chosen for it.
     */
    it("keeps the order the server sent, not one of its own", async () => {
      mocks.log.mockReturnValue(
        answer([
          {
            ...ENTRY,
            id: 90,
            sentence: "Code EARLY deleted",
            at: "2026-10-12T08:00:00+01:00",
          },
          {
            ...ENTRY,
            id: 91,
            sentence: "Code LATE deleted",
            at: "2026-10-11T08:00:00+01:00",
          },
        ])
      )

      await open()

      const text = host.textContent ?? ""

      expect(text.indexOf("Code EARLY deleted")).toBeGreaterThan(-1)
      expect(text.indexOf("Code EARLY deleted")).toBeLessThan(
        text.indexOf("Code LATE deleted")
      )
    })

    /**
     * A MISSING NAME DROPS ITS SEGMENT rather than printing a dangling
     * separator. The operator of an old act can have been deleted since,
     * and " · 11 Oct 2026" reads as a rendering fault rather than as a
     * missing name.
     */
    it("drops the operator segment when the operator is gone", async () => {
      mocks.log.mockReturnValue(answer([{ ...ENTRY, by: null }]))

      await open()

      expect(logSub(ENTRY.sentence)).toBe("11 Oct 2026")
    })

    /** And the other way: a moment missing leaves no trailing separator. */
    it("drops the moment when the row has none", async () => {
      mocks.log.mockReturnValue(answer([{ ...ENTRY, at: null }]))

      await open()

      expect(logSub(ENTRY.sentence)).toBe("A. Rivera")
    })

    it("says No changes yet. for a school that has never adjusted one", async () => {
      mocks.log.mockReturnValue(answer([]))

      await open()

      expect(host.textContent ?? "").toContain("No changes yet.")
    })

    /**
     * AND NOT WHILE IT IS STILL READING, nor after the read failed. Either
     * would state something the card does not know — "this school has never
     * adjusted anything" — at the one moment it cannot tell.
     */
    it("holds that sentence back while the read is in flight", async () => {
      mocks.log.mockReturnValue({
        data: undefined,
        isPending: true,
        error: null,
      })

      await open()

      const text = host.textContent ?? ""

      expect(text).toContain("Adjustment log")
      expect(text).not.toContain("No changes yet.")
    })

    it("shows the refusal instead of that sentence when the read fails", async () => {
      mocks.log.mockReturnValue({
        data: undefined,
        isPending: false,
        error: new ApiClientError("Nope", 500, {}),
      })

      await open()

      const text = host.textContent ?? ""

      expect(text).not.toContain("No changes yet.")
      expect(text).toContain("Nope")
    })
  })
})

// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * THE RULE LADDER MOUNTED.
 *
 * Three things here are worth a render and nothing else is:
 *
 * THE UNITS. The field is NAIRA and the wire is KOBO, and it is the opposite
 * way round from the fee's own amount on the same card. A field wired straight
 * through would price a cohort at a hundredth of the rate with nothing
 * refusing it.
 *
 * THE EMPTY CATALOGUE. A freshly provisioned school has no faculties, levels
 * or programmes, so three of the four dimensions have nothing to key a rule
 * on. The ladder must say so rather than offer a select that resolves to
 * nothing — and a dimension a rule ALREADY uses has to stay selectable, or the
 * row would silently re-point itself at whatever the select's first option is.
 *
 * THE MOVE CONTROL. Hidden on row 1, because the API refuses a row already
 * first — and order is the price, since rules are first-match.
 */
const mocks = vi.hoisted(() => ({
  read: vi.fn(),
  add: vi.fn(),
  edit: vi.fn(),
  remove: vi.fn(),
  moveUp: vi.fn(),
  /** The error the EDIT mutation is holding, for the refusal test. */
  editError: { current: null as unknown },
}))

vi.mock("@/modules/institutions/hooks/use-fee-rules", () => ({
  useFeeRules: () => mocks.read(),
  useAddRule: () => ({ mutate: mocks.add, isPending: false, error: null }),
  useEditRule: () => ({
    mutate: mocks.edit,
    isPending: false,
    error: mocks.editError.current,
  }),
  useRemoveRule: () => ({
    mutate: mocks.remove,
    isPending: false,
    error: null,
  }),
  useMoveRuleUp: () => ({
    mutate: mocks.moveUp,
    isPending: false,
    error: null,
  }),
}))

import { RuleLadder } from "./RuleLadder"

let host: HTMLDivElement | null = null
let root: ReturnType<typeof createRoot> | null = null

function mount(element: ReactElement) {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => {
    root!.render(element)
  })
}

const text = () => host?.textContent ?? ""
const selects = () => Array.from(host?.querySelectorAll("select") ?? [])
const inputs = () => Array.from(host?.querySelectorAll("input") ?? [])
const buttons = () => Array.from(host?.querySelectorAll("button") ?? [])

const byLabel = (label: string) =>
  buttons().find((b) => b.getAttribute("aria-label") === label)

const DIMENSIONS = [
  {
    dimension: "state",
    label: "State of origin",
    allowed: ["Other states", "International"],
    derived: true,
  },
  {
    dimension: "faculty",
    label: "Faculty",
    allowed: ["Science", "Arts"],
    derived: false,
  },
  {
    dimension: "level",
    label: "Level",
    allowed: ["100L", "200L"],
    derived: false,
  },
  { dimension: "ptype", label: "Programme type", allowed: [], derived: false },
]

const aRule = (over: Record<string, unknown> = {}) => ({
  id: 9,
  position: 1,
  dimension: "faculty",
  dimensionLabel: "Faculty",
  value: "Science",
  amountMinor: 1500000,
  ...over,
})

const loaded = (over: Record<string, unknown> = {}) => ({
  data: {
    feeTypeId: 3,
    pricingMode: "rules",
    rules: [aRule()],
    everyRateMinor: [1500000, 2500000],
    dimensions: DIMENSIONS,
    ...over,
  },
  isLoading: false,
  error: null,
})

const ladder = () => (
  <RuleLadder tenantId={7} feeTypeId={3} flatAmountMinor={2500000} />
)

beforeEach(() => {
  for (const m of Object.values(mocks)) {
    if (typeof m === "function") m.mockReset()
  }
  mocks.editError.current = null
})

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  host = null
  root = null
})

describe("the ladder's copy and shape", () => {
  it("says the first match sets the price", () => {
    mocks.read.mockReturnValue(loaded())
    mount(ladder())

    expect(text()).toContain(
      "Checked top to bottom — the first rule that matches a student sets their amount."
    )
  })

  it("draws a row as If · dimension · is · value · → ₦ · amount", () => {
    mocks.read.mockReturnValue(loaded())
    mount(ladder())

    expect(text()).toContain("If")
    expect(text()).toContain("is")
    expect(selects()).toHaveLength(2)
    expect(inputs()).toHaveLength(1)
  })

  it("says what everyone pays when there are no rules yet", () => {
    mocks.read.mockReturnValue(loaded({ rules: [] }))
    mount(ladder())

    expect(text()).toContain("No rules yet, so everyone pays ₦25,000.")
  })
})

describe("the units", () => {
  /**
   * KOBO IN, NAIRA ON SCREEN. ₦15,000 is 1,500,000 kobo.
   */
  it("shows the stored kobo as naira in the field", () => {
    mocks.read.mockReturnValue(loaded())
    mount(ladder())

    expect(inputs()[0].defaultValue).toBe("15000")
  })

  /**
   * NAIRA OUT, KOBO ON THE WIRE — and asserted as the exact integer, because
   * the failure mode is a factor of a hundred and "a number went out" is true
   * either way.
   */
  it("writes the edited naira back as kobo", () => {
    mocks.read.mockReturnValue(loaded())
    mount(ladder())

    const amount = inputs()[0]
    act(() => {
      amount.value = "18000"
      amount.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
    })

    expect(mocks.edit).toHaveBeenCalledWith({
      ruleId: 9,
      body: { amountMinor: 1800000 },
    })
  })

  it("keeps a kobo fraction rather than truncating it", () => {
    mocks.read.mockReturnValue(loaded())
    mount(ladder())

    const amount = inputs()[0]
    act(() => {
      amount.value = "18000.50"
      amount.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
    })

    expect(mocks.edit).toHaveBeenCalledWith({
      ruleId: 9,
      body: { amountMinor: 1800050 },
    })
  })

  /**
   * COMMITS ON BLUR, NOT PER KEYSTROKE. Each commit is a PATCH, so typing
   * "15000" would write 1, 15, 150, 1500, 15000 — every one of them a real
   * price briefly charged to a cohort.
   */
  it("does not write while the operator is still typing", () => {
    mocks.read.mockReturnValue(loaded())
    mount(ladder())

    const amount = inputs()[0]
    act(() => {
      amount.value = "1"
      amount.dispatchEvent(new Event("input", { bubbles: true }))
    })

    expect(mocks.edit).not.toHaveBeenCalled()
  })

  it("does not write an amount the operator did not change", () => {
    mocks.read.mockReturnValue(loaded())
    mount(ladder())

    act(() =>
      inputs()[0].dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
    )

    expect(mocks.edit).not.toHaveBeenCalled()
  })
})

describe("reordering", () => {
  it("hides the move control on the first row", () => {
    mocks.read.mockReturnValue(loaded({ rules: [aRule({ position: 1 })] }))
    mount(ladder())

    expect(byLabel("Move rule 1 up")).toBeUndefined()
  })

  it("offers it on a later row and moves that rule", () => {
    mocks.read.mockReturnValue(
      loaded({
        rules: [aRule({ id: 9, position: 1 }), aRule({ id: 10, position: 2 })],
      })
    )
    mount(ladder())

    const up = byLabel("Move rule 2 up")
    expect(up).toBeTruthy()

    act(() => up!.click())

    // The SECOND rule's id, not the first — moving the wrong one reorders the
    // ladder the other way and charges a different cohort.
    expect(mocks.moveUp).toHaveBeenCalledWith(10)
  })

  it("removes the rule the ✕ belongs to", () => {
    mocks.read.mockReturnValue(
      loaded({
        rules: [aRule({ id: 9, position: 1 }), aRule({ id: 10, position: 2 })],
      })
    )
    mount(ladder())

    act(() => byLabel("Remove rule 2")!.click())

    expect(mocks.remove).toHaveBeenCalledWith(10)
  })
})

describe("the dimension and value selects", () => {
  it("writes a dimension change and lets the server reset the value", () => {
    mocks.read.mockReturnValue(loaded())
    mount(ladder())

    const dimension = selects()[0]
    act(() => {
      dimension.value = "level"
      dimension.dispatchEvent(new Event("change", { bubbles: true }))
    })

    expect(mocks.edit).toHaveBeenCalledWith({
      ruleId: 9,
      body: { dimension: "level" },
    })
  })

  it("writes a value change", () => {
    mocks.read.mockReturnValue(loaded())
    mount(ladder())

    const value = selects()[1]
    act(() => {
      value.value = "Arts"
      value.dispatchEvent(new Event("change", { bubbles: true }))
    })

    expect(mocks.edit).toHaveBeenCalledWith({
      ruleId: 9,
      body: { value: "Arts" },
    })
  })

  /**
   * A VALUE THE CATALOGUE NO LONGER HOLDS STAYS SELECTED — a renamed faculty,
   * say. Dropping it would make the row read as a rule on something else, and
   * the next edit would save that. The API refuses a WRITE of a stale value
   * with the allowed list, which is the honest place for the refusal.
   */
  it("keeps a stale value selectable so the row reads as what it is", () => {
    mocks.read.mockReturnValue(
      loaded({ rules: [aRule({ value: "Faculty of Nowhere" })] })
    )
    mount(ladder())

    const value = selects()[1]

    expect(value.value).toBe("Faculty of Nowhere")
    expect(Array.from(value.options).map((o) => o.value)).toContain(
      "Faculty of Nowhere"
    )
  })

  /**
   * And a DIMENSION the school has no catalogue for stays selectable when a
   * rule already uses it — same reasoning one level up.
   */
  it("keeps a rule's own dimension selectable even with no catalogue for it", () => {
    mocks.read.mockReturnValue(
      loaded({
        rules: [
          aRule({
            dimension: "ptype",
            dimensionLabel: "Programme type",
            value: "Degree",
          }),
        ],
      })
    )
    mount(ladder())

    expect(selects()[0].value).toBe("ptype")
  })
})

describe("a school with nothing to key a rule on", () => {
  /**
   * The ordering fact. A freshly provisioned school has no faculties, levels
   * or programmes — only `state` can carry a rule — and with none of them the
   * ladder must say so rather than offer a select that resolves to nothing.
   */
  it("explains itself when no dimension has a catalogue", () => {
    mocks.read.mockReturnValue(
      loaded({
        rules: [],
        dimensions: DIMENSIONS.map((d) => ({ ...d, allowed: [] })),
      })
    )
    mount(ladder())

    expect(text()).toContain("A rule needs something to key on")
    expect(text()).toContain("Set its academic profile up first.")
  })

  /** And offers only the dimensions that CAN carry one when some can. */
  it("offers only the dimensions this school can key a rule on", () => {
    mocks.read.mockReturnValue(loaded({ rules: [] }))
    mount(ladder())

    const addButtons = buttons().map((b) => b.textContent)

    expect(addButtons).toContain("Faculty")
    expect(addButtons).toContain("Level")
    expect(addButtons).toContain("State of origin")
    // ptype has an empty catalogue in the fixture, so adding one would be
    // refused by the API with FEE_RULE_DIMENSION_HAS_NO_CATALOGUE.
    expect(addButtons).not.toContain("Programme type")
  })

  it("names the ones that cannot be used yet", () => {
    mocks.read.mockReturnValue(loaded({ rules: [] }))
    mount(ladder())

    expect(text()).toContain("Programme type can't be used yet")
  })

  it("adds a rule on the dimension chosen, not a default", () => {
    mocks.read.mockReturnValue(loaded({ rules: [] }))
    mount(ladder())

    const level = buttons().find((b) => b.textContent === "Level")
    act(() => level!.click())

    expect(mocks.add).toHaveBeenCalledWith("level")
  })
})

describe("refusals", () => {
  /**
   * THE SERVER'S SENTENCE, VERBATIM, and the OPERANDS are why it matters here
   * more than on most surfaces: VALUE_NOT_IN_CATALOGUE arrives carrying the
   * list the school actually holds, and a client sentence over it would hide
   * the one thing the operator needs — which vocabulary to pick from.
   */
  it("renders the server's refusal rather than composing one", () => {
    mocks.editError.current = {
      status: 422,
      response: {
        data: {
          message: "That change could not be made to the fee's pricing rules.",
          error: {
            code: "FEE_RULE_VALUE_NOT_IN_CATALOGUE",
            allowed: ["Science", "Arts"],
          },
        },
      },
    }
    mocks.read.mockReturnValue(loaded())
    mount(ladder())

    expect(text()).toContain(
      "That change could not be made to the fee's pricing rules."
    )
  })

  /** And nothing is drawn when there is no refusal — the discriminating half. */
  it("draws no refusal strip when nothing was refused", () => {
    mocks.read.mockReturnValue(loaded())
    mount(ladder())

    expect(text()).not.toContain("could not be made")
  })

  it("says so when the ladder itself could not be read", () => {
    mocks.read.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: { status: 500 },
    })
    mount(ladder())

    expect(text()).toContain("That ladder could not be read.")
  })
})

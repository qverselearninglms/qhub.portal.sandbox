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
  <RuleLadder
    tenantId={7}
    feeTypeId={3}
    flatAmountMinor={2500000}
    short="Unilag"
  />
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
})

describe("a school with nothing to key a rule on — B127 §8", () => {
  /** Faculty, level and programme type all empty. State always has values. */
  const fresh = () =>
    loaded({
      rules: [],
      dimensions: DIMENSIONS.map((d) =>
        d.dimension === "state" ? d : { ...d, allowed: [] }
      ),
    })

  it("says only State of origin can carry a rule, in the drawn words", () => {
    mocks.read.mockReturnValue(fresh())
    mount(ladder())

    expect(text()).toContain("Only State of origin can carry a rule yet")
    expect(text()).toContain(
      "Unilag has no faculties, levels or programme types recorded"
    )
    /*
     * B144 §G12 — the destination is "Programmes → Faculties & departments"
     * now. B127 §8's "Institutions → {short} → Academics" named no console
     * destination any ruling drew; B139 §6b built the real one.
     *
     * THE SHORT NAME LEAVES THE PATH WITH IT, which is why this assertion
     * also stops naming Unilag: the path is the same for every school, so
     * interpolating one read as though each had its own.
     */
    expect(text()).toContain("Add them in Programmes → Faculties & departments")
    expect(text()).not.toContain("Institutions → Unilag")
  })

  /**
   * The note is about ALL THREE being empty — `noCatOn` in the canvas. One
   * populated dimension and it goes, because the operator can price by that
   * one and the sentence would be false.
   */
  it("does not say it when any of the three has values", () => {
    mocks.read.mockReturnValue(loaded({ rules: [] }))
    mount(ladder())

    expect(text()).not.toContain("can carry a rule yet")
  })

  /**
   * "+ ADD RULE" CHOOSES THE DIMENSION — level when the school has levels,
   * else state. One link, not a question: the row's own select is where the
   * dimension changes.
   */
  it("adds on level when the school has levels", () => {
    mocks.read.mockReturnValue(loaded({ rules: [] }))
    mount(ladder())

    act(() =>
      buttons()
        .find((b) => b.textContent === "+ Add rule")!
        .click()
    )

    expect(mocks.add).toHaveBeenCalledWith("level")
  })

  it("falls back to state when it has none", () => {
    mocks.read.mockReturnValue(fresh())
    mount(ladder())

    act(() =>
      buttons()
        .find((b) => b.textContent === "+ Add rule")!
        .click()
    )

    expect(mocks.add).toHaveBeenCalledWith("state")
  })
})

describe("the dimension select's membership — B127 §8", () => {
  const options = (index: number) =>
    Array.from(selects()[index].options).map((o) => ({
      value: o.value,
      label: o.textContent,
    }))

  /**
   * state always · anything with values · the row's own, whatever its state.
   */
  it("offers state and the populated dimensions", () => {
    mocks.read.mockReturnValue(loaded())
    mount(ladder())

    const values = options(0).map((o) => o.value)

    expect(values).toContain("state")
    expect(values).toContain("faculty")
    expect(values).toContain("level")
    // ptype is empty in the fixture and is not this row's dimension.
    expect(values).not.toContain("ptype")
  })

  it("keeps the row's own dimension offered even with no values", () => {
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

    expect(options(0).map((o) => o.value)).toContain("ptype")
    expect(selects()[0].value).toBe("ptype")
  })

  it("labels an empty dimension (none recorded)", () => {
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

    expect(options(0).find((o) => o.value === "ptype")?.label).toBe(
      "Programme type (none recorded)"
    )
  })

  /**
   * NEVER STATE. Its buckets are derived per student, so `allowed` carrying
   * two fixed ones is not the same as a catalogue — and labelling it "(none
   * recorded)" would tell the operator the one dimension that always works
   * does not.
   */
  it("never labels state that way, even though it is derived", () => {
    mocks.read.mockReturnValue(
      loaded({
        rules: [
          aRule({
            dimension: "state",
            dimensionLabel: "State of origin",
            value: "Other states",
          }),
        ],
        dimensions: DIMENSIONS.map((d) => ({ ...d, allowed: [] })),
      })
    )
    mount(ladder())

    expect(options(0).find((o) => o.value === "state")?.label).toBe(
      "State of origin"
    )
  })

  /**
   * A STALE VALUE IS LABELLED AND STILL SUBMITS RAW. Without the label the row
   * reads as a rule on a value the school holds, and the operator has no way
   * to know why a save was refused.
   */
  it("labels a value the catalogue no longer holds, and submits it unlabelled", () => {
    mocks.read.mockReturnValue(
      loaded({ rules: [aRule({ value: "Faculty of Nowhere" })] })
    )
    mount(ladder())

    const stale = options(1).find((o) => o.value === "Faculty of Nowhere")

    expect(stale?.label).toBe("Faculty of Nowhere (not in catalogue)")
    expect(stale?.value).toBe("Faculty of Nowhere")
    expect(selects()[1].value).toBe("Faculty of Nowhere")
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

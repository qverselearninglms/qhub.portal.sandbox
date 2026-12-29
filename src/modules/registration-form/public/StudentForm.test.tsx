// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { FieldRender } from "@/modules/registration-form/components/FieldRender"
import type { RenderableField } from "@/modules/registration-form/components/field-renderer"
import {
  StudentForm,
  submitLabel,
} from "@/modules/registration-form/public/StudentForm"
import type { ProgressStore } from "@/modules/registration-form/public/saved-progress"
import { progressKey } from "@/modules/registration-form/public/saved-progress"
import type {
  PublicBrand,
  PublicFormOpen,
  PublicOpenSettings,
} from "@/modules/registration-form/public/types"

/**
 * THE FORM A STUDENT FILLS IN, MOUNTED — S9B.3.
 *
 * The strings, the strip's colours, the gate and the review listing are
 * asserted without a DOM in `student-form.test.ts`. What only a mount shows is
 * what the Continue button DOES: that an unready step does not advance, that
 * nothing is marked wrong before it is pressed, and that what the device
 * remembers comes back.
 */
;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

const BRAND: PublicBrand = {
  color: "#7A1F2B",
  logo: null,
  logoUrl: null,
  title: "Registration 2026/2027",
  welcome: "It takes about ten minutes.",
  helpEmail: "admissions@kasu.edu.ng",
}

const SETTINGS: PublicOpenSettings = {
  session: "2026/2027",
  opensOn: "2026-10-01",
  closesOn: "2026-11-15",
  lateUntil: null,
  /*
   * A REAL MATRIC FORMAT, because the refusal sentences read their operands
   * off the form. With these null, `MATRIC_FORMAT` has no example to show and
   * correctly falls back to B94 §4's catch-all — which is right behaviour and
   * the wrong fixture for asserting the drawn sentence.
   */
  matricPattern: "KASU/YYYY/NNNNN",
  matricExample: "KASU/2026/10234",
  afterSubmitMessage: null,
}

const field = (over: Partial<RenderableField> = {}): RenderableField => ({
  id: 1,
  position: 1,
  type: "text",
  label: "Surname",
  help: null,
  required: true,
  locked: null,
  condition: null,
  ...over,
})

const CONSENT = field({
  id: 99,
  type: "consent",
  label: "I confirm these details are mine",
})

const form = (over: Partial<PublicFormOpen> = {}): PublicFormOpen => ({
  state: "OPEN",
  version: 2,
  school: "Kaduna State University",
  short: "KASU",
  brand: BRAND,
  late: false,
  settings: SETTINGS,
  footer: "Powered by Qverse Technologies",
  consent: CONSENT,
  steps: [
    {
      id: 1,
      position: 1,
      title: "Admission",
      description: null,
      fields: [field({ id: 10, label: "Matric number" })],
    },
    {
      id: 2,
      position: 2,
      title: "Your details",
      description: null,
      fields: [field({ id: 20, label: "Surname" })],
    },
  ],
  ...over,
})

const memory = (seed: Record<string, string> = {}): ProgressStore => {
  const held = new Map(Object.entries(seed))

  return {
    getItem: (key) => held.get(key) ?? null,
    setItem: (key, value) => void held.set(key, value),
    removeItem: (key) => void held.delete(key),
  }
}

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  vi.useFakeTimers()
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
})

const AT = () => new Date(2026, 9, 22, 14, 30)

const mount = (
  over: Partial<PublicFormOpen> = {},
  store: ProgressStore | null = memory(),
  onSubmit: (answers: Map<number, unknown>) => void = () => undefined
) => {
  act(() => {
    root.render(
      <StudentForm
        form={form(over)}
        slug="kasu"
        onSubmit={onSubmit}
        store={store}
        now={AT}
      />
    )
  })
}

const buttonSaying = (text: string): HTMLButtonElement => {
  const found = [...host.querySelectorAll("button")].find(
    (each) => each.textContent?.trim() === text
  )

  if (found === undefined) {
    throw new Error(`no button saying "${text}"`)
  }

  return found as HTMLButtonElement
}

const click = (text: string) => {
  act(() => {
    buttonSaying(text).click()
  })
}

/**
 * Type into a labelled control.
 *
 * THROUGH THE PROTOTYPE'S OWN SETTER, which is the repo's existing pattern
 * (`RegistrationFormScreen.test.tsx:2774`) and not a flourish: React keeps a
 * value tracker on the DOM node, so assigning `input.value` directly leaves
 * the tracker agreeing with the new value and React treats the input event as
 * a no-op change. A first draft of this file did that, and nine tests failed
 * for one reason — every assertion that depended on an answer existing.
 */
const type = (label: string, value: string) => {
  const input = [...host.querySelectorAll("input")].find(
    (each) => each.getAttribute("aria-label") === label
  )

  if (input === undefined) {
    throw new Error(`no input labelled "${label}"`)
  }

  act(() => {
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value"
    )?.set

    setter?.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

describe("arriving at the form", () => {
  it("opens on the first step and asks its questions", () => {
    mount()

    expect(host.textContent).toContain("STEP 1 OF 3")
    expect(host.textContent).toContain("Admission")
    expect(host.textContent).toContain("Matric number")
  })

  it("draws the welcome paragraph on a form not yet started", () => {
    mount()

    expect(host.textContent).toContain("It takes about ten minutes.")
  })

  /**
   * NOTHING IS MARKED WRONG BEFORE CONTINUE IS PRESSED. A required field is
   * not an error until somebody tries to leave it — the drawn `tried` flag.
   */
  it("says nothing is wrong until the student tries to leave", () => {
    mount()

    expect(host.textContent).not.toContain("This is required")
    expect(host.textContent).not.toContain("needs fixing")
  })

  it("offers no Back on the first step", () => {
    mount()

    expect(() => buttonSaying("Back")).toThrow()
  })
})

describe("pressing Continue", () => {
  /**
   * THE GATE IS THE BUTTON. B94 §15: "Continue is NOT disabled — pressing it
   * gives the refusal". So it is pressable, it does not advance, and it is
   * what turns the lines on.
   */
  it("refuses an unready step rather than being disabled", () => {
    mount()

    expect(buttonSaying("Continue").disabled).toBe(false)

    click("Continue")

    expect(host.textContent).toContain("STEP 1 OF 3")
    expect(host.textContent).toContain("This is required")
    expect(host.textContent).toContain(
      "One answer needs fixing before you continue."
    )
  })

  it("advances a step whose answers are given", () => {
    mount()

    type("Matric number", "KASU/2026/10234")
    click("Continue")

    expect(host.textContent).toContain("STEP 2 OF 3")
    expect(host.textContent).toContain("Surname")
  })

  it("comes back with Back, keeping what was typed", () => {
    mount()

    type("Matric number", "KASU/2026/10234")
    click("Continue")
    click("Back")

    expect(host.textContent).toContain("STEP 1 OF 3")

    const input = [...host.querySelectorAll("input")].find(
      (each) => each.getAttribute("aria-label") === "Matric number"
    )

    expect(input?.value).toBe("KASU/2026/10234")
  })
})

describe("the progress strip", () => {
  it("locks a step the student has not reached", () => {
    mount()

    expect(buttonSaying("Your details").disabled).toBe(true)
  })

  it("unlocks a step once it has been reached, and goes back to it", () => {
    mount()

    type("Matric number", "KASU/2026/10234")
    click("Continue")
    click("Admission")

    expect(host.textContent).toContain("STEP 1 OF 3")
    expect(buttonSaying("Your details").disabled).toBe(false)
  })
})

describe("the review step", () => {
  const toReview = (onSubmit = vi.fn()) => {
    mount({}, memory(), onSubmit)
    type("Matric number", "KASU/2026/10234")
    click("Continue")
    type("Surname", "Okafor")
    click("Continue")

    return onSubmit
  }

  it("lists every answer under its step", () => {
    toReview()

    expect(host.textContent).toContain("Review & submit")
    expect(host.textContent).toContain("KASU/2026/10234")
    expect(host.textContent).toContain("Okafor")
  })

  it("draws the consent box there, and not before", () => {
    mount()

    expect(host.textContent).not.toContain("I confirm these details are mine")

    toReview()

    expect(host.textContent).toContain("I confirm these details are mine")
  })

  /** The consent box is the review step's gate. */
  it("will not submit until the box is ticked", () => {
    const onSubmit = toReview()

    click("Submit registration")

    expect(onSubmit).not.toHaveBeenCalled()
    expect(host.textContent).toContain("Tick the box to continue")
  })

  it("submits the answers once the box is ticked", () => {
    const onSubmit = toReview()

    click("I confirm these details are mine")
    click("Submit registration")

    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit.mock.calls[0][0].get(10)).toBe("KASU/2026/10234")
    expect(onSubmit.mock.calls[0][0].get(99)).toBe(true)
  })

  it("goes back to a step from its Edit link", () => {
    toReview()

    click("Edit")

    expect(host.textContent).toContain("STEP 1 OF 3")
  })
})

describe("reaching the review step", () => {
  const toReviewWith = (
    onReachReview: (answers: Map<number, unknown>) => void
  ) => {
    act(() => {
      root.render(
        <StudentForm
          form={form()}
          slug="kasu"
          onSubmit={() => undefined}
          onReachReview={onReachReview}
          fees={<div>THE FEE CARD</div>}
          store={memory()}
          now={AT}
        />
      )
    })

    type("Matric number", "KASU/2026/10234")
    click("Continue")
    type("Surname", "Okafor")
    click("Continue")
  }

  /**
   * ASKED ON ARRIVAL, WITH THE ANSWERS AS THEY STAND. The page needs both:
   * when the student got here, and what to price.
   */
  it("reports the arrival, carrying the answers", () => {
    const arrived = vi.fn()

    toReviewWith(arrived)

    expect(arrived).toHaveBeenCalledTimes(1)
    expect(arrived.mock.calls[0][0].get(10)).toBe("KASU/2026/10234")
    expect(arrived.mock.calls[0][0].get(20)).toBe("Okafor")
  })

  /**
   * AND NOT ON EVERY KEYSTROKE. The quote this triggers is asked of an
   * endpoint sharing the discount code check's rate budget — thirty tries per
   * ten minutes — so a request per character would lock a student out of
   * their own form.
   */
  it("does not report an arrival for every answer typed", () => {
    const arrived = vi.fn()

    act(() => {
      root.render(
        <StudentForm
          form={form()}
          slug="kasu"
          onSubmit={() => undefined}
          onReachReview={arrived}
          store={memory()}
          now={AT}
        />
      )
    })

    type("Matric number", "K")
    type("Matric number", "KA")
    type("Matric number", "KASU/2026/10234")

    expect(arrived).not.toHaveBeenCalled()
  })

  /**
   * NOR WHEN ALREADY THERE. Pressing the strip's own "Review & submit" while
   * standing on it is not an arrival, and asking again would spend a try from
   * a budget the student shares with the code box.
   */
  it("does not report an arrival for a step it is already on", () => {
    const arrived = vi.fn()

    toReviewWith(arrived)

    expect(arrived).toHaveBeenCalledTimes(1)

    click("Review & submit")

    expect(arrived).toHaveBeenCalledTimes(1)
  })

  /** Going back and returning IS an arrival: the answers may have changed. */
  it("reports a return to the review step", () => {
    const arrived = vi.fn()

    toReviewWith(arrived)
    click("Back")
    click("Continue")

    expect(arrived).toHaveBeenCalledTimes(2)
  })

  /**
   * THE MONEY SITS BETWEEN THE ANSWERS AND THE AGREEMENT, which is the
   * canvas's order: a student reads what they said, then what it costs, then
   * agrees to both.
   */
  it("draws the fee card between the answers and the consent box", () => {
    toReviewWith(() => undefined)

    const text = host.textContent ?? ""

    expect(text).toContain("THE FEE CARD")
    expect(text.indexOf("Okafor")).toBeLessThan(text.indexOf("THE FEE CARD"))
    expect(text.indexOf("THE FEE CARD")).toBeLessThan(
      text.indexOf("I confirm these details are mine")
    )
  })

  /** And nothing is drawn where a page passes no fees. */
  it("draws no fee card when the page has none to give", () => {
    const arrived = vi.fn()

    toReviewWith(arrived)

    expect(host.textContent).toContain("THE FEE CARD")

    act(() => {
      root.render(
        <StudentForm
          form={form()}
          slug="kasu"
          onSubmit={() => undefined}
          store={memory()}
          now={AT}
        />
      )
    })

    expect(host.textContent).not.toContain("THE FEE CARD")
  })
})

describe("what the device remembers", () => {
  it("writes the answers after the student stops typing", () => {
    const store = memory()

    mount({}, store)
    type("Matric number", "KASU/2026/10234")

    expect(store.getItem(progressKey("kasu"))).toBeNull()

    act(() => {
      vi.advanceTimersByTime(500)
    })

    expect(store.getItem(progressKey("kasu"))).toContain("KASU/2026/10234")
    expect(host.textContent).toContain("Saved on this device · 14:30")
  })

  it("welcomes a student back and restores where they were", () => {
    const store = memory({
      [progressKey("kasu")]: JSON.stringify({
        ans: { "10": "KASU/2026/10234" },
        step: 1,
        at: 0,
      }),
    })

    mount({}, store)

    expect(host.textContent).toContain("STEP 2 OF 3")
  })

  /** The welcome paragraph gives way to the resume bar on a returning visit. */
  it("draws the resume bar instead of the welcome, back on step one", () => {
    const store = memory({
      [progressKey("kasu")]: JSON.stringify({
        ans: { "10": "KASU/2026/10234" },
        step: 0,
        at: 0,
      }),
    })

    mount({}, store)

    expect(host.textContent).toContain(
      "Welcome back — we kept what you'd entered on this device."
    )
    expect(host.textContent).not.toContain("It takes about ten minutes.")
  })

  it("forgets everything on Start over", () => {
    const store = memory({
      [progressKey("kasu")]: JSON.stringify({
        ans: { "10": "KASU/2026/10234" },
        step: 0,
        at: 0,
      }),
    })

    mount({}, store)
    click("Start over")

    expect(store.getItem(progressKey("kasu"))).toBeNull()
    expect(host.textContent).not.toContain("Welcome back")

    const input = [...host.querySelectorAll("input")].find(
      (each) => each.getAttribute("aria-label") === "Matric number"
    )

    expect(input?.value).toBe("")
  })

  /**
   * A DEVICE WITH NO STORE STILL FILLS IN THE FORM. Reading `localStorage`
   * throws in a private window, and a form that fell over there would be the
   * most expensive possible way to lose a registration.
   */
  it("works with no store at all", () => {
    mount({}, null)

    type("Matric number", "KASU/2026/10234")

    act(() => {
      vi.advanceTimersByTime(500)
    })

    expect(host.textContent).toContain("STEP 1 OF 3")
  })
})

describe("what the server refused", () => {
  const atReview = (
    serverRefusals?: Map<number, { code: string }>,
    banner?: string | null
  ) => {
    act(() => {
      root.render(
        <StudentForm
          form={form()}
          slug="kasu"
          onSubmit={() => undefined}
          serverRefusals={serverRefusals}
          banner={banner}
          store={memory()}
          now={AT}
        />
      )
    })
  }

  /**
   * THE STUDENT IS TAKEN TO THE REFUSED ANSWER. Without this they are stuck:
   * they press Submit on the review step, the server refuses an answer on step
   * one, and the review step shows nothing wrong — so they press Submit again,
   * for ever.
   */
  it("moves to the step holding the first refused answer", () => {
    atReview(new Map([[20, { code: "LENGTH_ABOVE_MAXIMUM" }]]))

    expect(host.textContent).toContain("STEP 2 OF 3")
  })

  it("draws the refusal under its own field, unasked", () => {
    atReview(new Map([[10, { code: "MATRIC_FORMAT" }]]))

    expect(host.textContent).toContain("STEP 1 OF 3")
    expect(host.textContent).toContain(
      "Use the format on your admission letter"
    )
  })

  /** The consent box's refusals belong to the review step. */
  it("stays on the review step for a refused consent box", () => {
    atReview(new Map([[99, { code: "REQUIRED" }]]))

    expect(host.textContent).toContain("STEP 3 OF 3")
  })

  /**
   * THE COUNT IS THIS STEP'S. Merging a refusal for a field two steps back
   * would make "needs fixing before you continue" count something the student
   * cannot see.
   */
  it("counts only what is on the step it is showing", () => {
    atReview(
      new Map([
        [10, { code: "MATRIC_FORMAT" }],
        [20, { code: "REQUIRED" }],
      ])
    )

    expect(host.textContent).toContain(
      "One answer needs fixing before you continue."
    )
  })

  /**
   * A FIXED ANSWER STOPS BEING REFUSED, so the student can get off the step
   * they were sent back to. `serverRefusals` is a prop and nothing changes it
   * until the next submit — without clearing the corrected one, Continue
   * would refuse to advance for ever.
   */
  it("lets the student past a refusal they have corrected", () => {
    atReview(new Map([[10, { code: "MATRIC_FORMAT" }]]))

    expect(host.textContent).toContain(
      "Use the format on your admission letter"
    )

    type("Matric number", "KASU/2026/10234")

    expect(host.textContent).not.toContain(
      "Use the format on your admission letter"
    )

    click("Continue")

    expect(host.textContent).toContain("STEP 2 OF 3")
  })

  /**
   * AND THE NEXT STEP'S OWN REFUSAL IS STILL SHOWN THERE, unasked.
   *
   * THIS IS THE CASE `fromServer` EXISTS FOR, and the one that makes it more
   * than a duplicate of `tried`: the jump marks only the step it jumped TO as
   * tried, so a student who fixes that step and continues arrives at a step
   * that was never tried — and whose answer the server has already refused.
   * Without it they would see a clean step and press Submit again.
   */
  it("shows a later step's refusal the moment the student reaches it", () => {
    atReview(
      new Map([
        [10, { code: "MATRIC_FORMAT" }],
        [20, { code: "REQUIRED" }],
      ])
    )

    expect(host.textContent).toContain("STEP 1 OF 3")

    type("Matric number", "KASU/2026/10234")
    click("Continue")

    expect(host.textContent).toContain("STEP 2 OF 3")
    expect(host.textContent).toContain("This is required")
    expect(host.textContent).toContain(
      "One answer needs fixing before you continue."
    )
  })

  /**
   * AND A SECOND REFUSAL OF THE SAME FIELD IS SHOWN AGAIN.
   *
   * THE CASE THE RESET EXISTS FOR, and the one that leaves a student stuck
   * without it: they correct an answer, submit, and the server refuses the
   * SAME field because it is still wrong. The correction recorded against the
   * first verdict must not hide the second — they would see a clean form and
   * a Submit that keeps failing, with nothing on screen to act on.
   *
   * A NEW MAP IS A NEW VERDICT, which is what the effect keys on.
   */
  it("shows a second refusal of an answer the student already changed", () => {
    atReview(new Map([[10, { code: "MATRIC_FORMAT" }]]))

    type("Matric number", "still-wrong")

    expect(host.textContent).not.toContain(
      "Use the format on your admission letter"
    )

    /* The submit comes back having refused the same field again. */
    atReview(new Map([[10, { code: "MATRIC_FORMAT" }]]))

    expect(host.textContent).toContain(
      "Use the format on your admission letter"
    )
  })

  it("draws a form-level refusal as one banner", () => {
    atReview(
      undefined,
      "A registration with this matric number was already submitted."
    )

    expect(host.textContent).toContain(
      "A registration with this matric number was already submitted."
    )
  })

  it("draws no banner when there is nothing to say", () => {
    atReview()

    expect(host.textContent).not.toContain("already submitted")
  })

  /** Submit cannot be pressed twice while the first one is still going. */
  it("locks the button while the submit is in flight", () => {
    act(() => {
      root.render(
        <StudentForm
          form={form()}
          slug="kasu"
          onSubmit={() => undefined}
          busy
          store={memory()}
          now={AT}
        />
      )
    })

    expect(buttonSaying("Continue").disabled).toBe(true)
  })
})

describe("a student registering late", () => {
  it("draws the banner from the server's flag", () => {
    mount({ late: true })

    expect(host.textContent).toContain(
      "Late registration — the official window closed 15 Nov 2026. Any late fee shows on your invoice at Review & submit."
    )
  })

  it("draws no banner when the server says they are not late", () => {
    mount()

    expect(host.textContent).not.toContain("Late registration")
  })
})

/* ───────────── the programme question — B167 §4, canvas :224-240 ────────── */

describe("the programme question, as a student meets it", () => {
  const FACULTY = field({
    id: 30,
    type: "select",
    label: "Faculty",
    locked: "faculty",
    options: ["Science", "Education"],
  })

  const PROGRAMME = field({
    id: 31,
    type: "programme",
    label: "Programme",
    locked: "programme",
    options: [
      "B.Sc. Microbiology",
      "B.Sc. Computer Science",
      "Certificate in Education",
    ],
  })

  const FACETS = {
    "B.Sc. Microbiology": { faculty: "Science", type: "Degree" },
    "B.Sc. Computer Science": { faculty: "Science", type: "Degree" },
    "Certificate in Education": {
      faculty: "Education",
      type: "Certificate",
    },
  }

  /** One step carrying the faculty and programme questions together. */
  const onOneStep = (over: Partial<PublicFormOpen> = {}) =>
    mount({
      programmeFacets: FACETS,
      steps: [
        {
          id: 1,
          position: 1,
          title: "Course of study",
          description: null,
          fields: [FACULTY, PROGRAMME],
        },
      ],
      ...over,
    })

  const selectFor = (label: string): HTMLSelectElement => {
    const found = [...host.querySelectorAll("select")].find(
      (each) => each.getAttribute("aria-label") === label
    )

    if (found === undefined) {
      throw new Error(`no select labelled "${label}"`)
    }

    return found as HTMLSelectElement
  }

  const choose = (label: string, value: string) => {
    const select = selectFor(label)

    act(() => {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLSelectElement.prototype,
        "value"
      )?.set

      setter?.call(select, value)
      select.dispatchEvent(new Event("change", { bubbles: true }))
    })
  }

  const offered = (label: string) =>
    [...selectFor(label).querySelectorAll("option")]
      .map((each) => each.getAttribute("value") ?? "")
      .filter((each) => each !== "")

  /*
   * IT IS DRAWN AT ALL, which is the whole of B167 §4's frontend half.
   * `controlKind()` answered `unsupported` for this type, so the field
   * rendered NOTHING: every newly seeded form silently omitted the one
   * question that creates the student record, published clean, and landed its
   * submissions in the state the registry's by-hand repair panel exists to
   * fix.
   */
  it("is a select over the school's open programmes", () => {
    onOneStep()

    expect(offered("Programme")).toEqual([
      "B.Sc. Microbiology",
      "B.Sc. Computer Science",
      "Certificate in Education",
    ])
  })

  /*
   * LABELLED WITH THE DEGREE AT THE END — `:240`. The VALUE stays the raw
   * name, because the server resolves on `LOWER(TRIM(name))` and a label
   * submitted in its place would make no student.
   */
  it("moves the degree to the end of each label and leaves the value alone", () => {
    onOneStep()

    const first = selectFor("Programme").querySelectorAll("option")[1]

    expect(first.textContent).toBe("Microbiology · B.Sc.")
    expect(first.getAttribute("value")).toBe("B.Sc. Microbiology")
  })

  /*
   * AND IT NARROWS WHEN THE FACULTY IS ANSWERED — `:230`. The pair of
   * assertions is the point: the full list before, one faculty's after.
   */
  it("narrows to the chosen faculty's programmes", () => {
    onOneStep()

    expect(offered("Programme")).toHaveLength(3)

    choose("Faculty", "Education")

    expect(offered("Programme")).toEqual(["Certificate in Education"])
  })

  /*
   * A CHOSEN PROGRAMME THAT LEAVES THE LIST IS CLEARED — `:231`.
   *
   * The canvas does this from render with a `setTimeout`; this estate's React
   * Compiler lint forbids a render-phase write, so it is done in the handler
   * that caused it. Asserted through the DOM rather than through the clearing
   * mechanism, so either implementation would satisfy it.
   */
  it("clears a programme the new faculty no longer offers", () => {
    onOneStep()

    choose("Programme", "B.Sc. Microbiology")

    expect(selectFor("Programme").value).toBe("B.Sc. Microbiology")

    choose("Faculty", "Education")

    expect(selectFor("Programme").value).toBe("")
  })

  /*
   * AND A STILL-VALID ANSWER SURVIVES the faculty being re-answered with the
   * same value. Without this half, "clear it always" would pass the case
   * above — and a student would lose their choice every time they touched the
   * question before it.
   */
  it("keeps a programme the chosen faculty still offers", () => {
    onOneStep()

    choose("Faculty", "Science")
    choose("Programme", "B.Sc. Microbiology")
    choose("Faculty", "Science")

    expect(selectFor("Programme").value).toBe("B.Sc. Microbiology")
  })

  /*
   * NO OPEN PROGRAMMES AT ALL — `:224`'s sentence in place of the question.
   */
  it("says so when the school has opened no programmes", () => {
    onOneStep({
      steps: [
        {
          id: 1,
          position: 1,
          title: "Course of study",
          description: null,
          fields: [FACULTY, { ...PROGRAMME, options: [] }],
        },
      ],
    })

    expect(host.textContent).toContain(
      "KASU hasn't opened any programmes for registration yet. " +
        "Check back later, or contact the registry."
    )

    /*
      AND THERE IS NO PROGRAMME SELECT TO PRESS. Asserting the sentence alone
      would pass on a form that drew both — the note above an empty dropdown,
      which reads as a control that is merely broken.
    */
    expect(
      [...host.querySelectorAll("select")].some(
        (each) => each.getAttribute("aria-label") === "Programme"
      )
    ).toBe(false)
  })

  /*
   * AND THE ANSWER IS ACTUALLY GONE, not merely undrawn.
   *
   * ===================================================================
   * THE CASE ABOVE DOES NOT DISCRIMINATE, AND THIS ONE DOES
   * ===================================================================
   * Two mechanisms blank that select: the handler clears the answer, and the
   * render draws a stale answer as empty. While both questions are on screen
   * they are indistinguishable — the DOM assertion above passes with either
   * one alone.
   *
   * It is the SEPARATE-STEPS case that tells them apart, and it is also the
   * real one: faculty normally sits on an earlier step than programme, so the
   * programme field is UNMOUNTED at the moment its answer goes stale, and
   * nothing in render can touch it. Only the handler's write can, and the
   * place it shows is what the device remembers — which is the state a
   * resumed draft is rebuilt from, and the state the submit sends.
   *
   * So this case reads the progress store, with the programme question off
   * screen. Remove the clear from `answer()` and it holds the stale name.
   */
  it("clears the stored answer even with the programme question off screen", () => {
    const store = memory()

    mount(
      {
        programmeFacets: FACETS,
        steps: [
          {
            id: 1,
            position: 1,
            title: "Course of study",
            description: null,
            fields: [FACULTY],
          },
          {
            id: 2,
            position: 2,
            title: "Programme",
            description: null,
            fields: [PROGRAMME],
          },
        ],
      },
      store
    )

    choose("Faculty", "Science")
    click("Continue")
    choose("Programme", "B.Sc. Microbiology")

    act(() => {
      vi.advanceTimersByTime(500)
    })

    expect(
      store.getItem(progressKey("kasu")),
      "a vacuous pass if the answer was never stored"
    ).toContain("B.Sc. Microbiology")

    /* Back to the faculty question, where the programme field is unmounted. */
    click("Back")

    expect(
      [...host.querySelectorAll("select")].some(
        (each) => each.getAttribute("aria-label") === "Programme"
      ),
      "the programme field has to be off screen for this case to mean anything"
    ).toBe(false)

    choose("Faculty", "Education")

    act(() => {
      vi.advanceTimersByTime(500)
    })

    expect(store.getItem(progressKey("kasu"))).not.toContain(
      "B.Sc. Microbiology"
    )
  })

  /*
   * AN OLD PUBLISHED FORM, whose snapshot has no facets, offers its frozen
   * list whole rather than filtering to nothing. Those forms draw no
   * programme control at all today, so a superset hides nothing — whereas
   * treating "no facet" as "no faculty" would empty the list the moment a
   * student answered the question before it.
   */
  it("offers the frozen list whole when the snapshot carries no facets", () => {
    onOneStep({ programmeFacets: undefined })

    choose("Faculty", "Education")

    expect(offered("Programme")).toHaveLength(3)
  })

  /**
   * THE SECOND CHOICE IS CLEARED TOO — B224 ask 5.
   *
   * ===================================================================
   * THE DEFECT THIS CASE EXISTS FOR
   * ===================================================================
   * The handler asked `fields.find(isProgrammeField)` — the FIRST programme
   * question and no other. That was right while an application had one. B224
   * ask 5 makes the second choice a programme picker with the same filtering,
   * so a faculty change now invalidates two answers and the handler cleared
   * one.
   *
   * ⚠ WHY THE STORE AND NOT THE DOM. Render blanks a stale select whether or
   * not the handler cleared it, so an on-screen assertion passes with the
   * `find` still in place. The stored answer is the thing only the handler
   * writes — and it is what a resumed draft is rebuilt from and what submit
   * sends, so a stale name surviving there is a programme the applicant never
   * chose being submitted under a faculty that does not offer it.
   */
  it("clears every programme answer the new faculty no longer offers", () => {
    const store = memory()

    const SECOND = field({
      id: 32,
      type: "programme",
      label: "Second choice programme",
      required: false,
      options: [
        "B.Sc. Microbiology",
        "B.Sc. Computer Science",
        "Certificate in Education",
      ],
    })

    mount(
      {
        programmeFacets: FACETS,
        steps: [
          {
            id: 1,
            position: 1,
            title: "Course of study",
            description: null,
            fields: [FACULTY],
          },
          {
            id: 2,
            position: 2,
            title: "Programme",
            description: null,
            fields: [PROGRAMME, SECOND],
          },
        ],
      },
      store
    )

    choose("Faculty", "Science")
    click("Continue")
    choose("Programme", "B.Sc. Microbiology")
    choose("Second choice programme", "B.Sc. Computer Science")

    act(() => {
      vi.advanceTimersByTime(500)
    })

    const kept = store.getItem(progressKey("kasu"))

    expect(kept, "a vacuous pass if neither answer was stored").toContain(
      "B.Sc. Microbiology"
    )
    expect(kept).toContain("B.Sc. Computer Science")

    /* Back to faculty, where BOTH programme questions are unmounted. */
    click("Back")
    choose("Faculty", "Education")

    act(() => {
      vi.advanceTimersByTime(500)
    })

    const after = store.getItem(progressKey("kasu"))

    expect(after).not.toContain("B.Sc. Microbiology")
    expect(
      after,
      "the second choice is the one a `find` leaves behind"
    ).not.toContain("B.Sc. Computer Science")
  })
})

/**
 * THE FILE FIELD, WHICH APPLICANTS COULD NOT ANSWER — B209 §4 ask 5.
 *
 * Four required file fields are seeded on every new school form, and until the
 * renderer's upload was lifted the renderer drew a decorative chip with no
 * input behind it. So the first assertion in this block is the one that
 * matters most: there IS an input. Everything after it is the drawn behaviour
 * around that input.
 *
 * THE IMAGE DECODE IS STUBBED, and it has to be: the pixel check needs a
 * decoded image, and happy-dom's `Image` never decodes — it fires neither
 * `onload` nor `onerror`, so the real one would leave every chosen photograph
 * waiting forever and every assertion below failing for one reason. The stub
 * reports dimensions through a fake timer so the check can be driven both
 * ways, which is the only way to reach the pixel refusal at all.
 */
describe("choosing a file", () => {
  const PHOTO = field({
    id: 30,
    type: "file",
    label: "Passport photograph",
    required: true,
    accept: ["JPG", "PNG"],
    maxMB: 1,
  })

  /** What the stubbed decode reports, or a failure to decode at all. */
  let decodes: { width: number; height: number } | "fails"

  beforeEach(() => {
    decodes = { width: 800, height: 600 }

    const urls = URL as unknown as Record<string, unknown>

    urls.createObjectURL = () => "blob:photograph"
    urls.revokeObjectURL = () => undefined

    class Decoding {
      naturalWidth = 0
      naturalHeight = 0
      onload: (() => void) | null = null
      onerror: (() => void) | null = null

      set src(_source: string) {
        setTimeout(() => {
          if (decodes === "fails") {
            this.onerror?.()

            return
          }

          this.naturalWidth = decodes.width
          this.naturalHeight = decodes.height
          this.onload?.()
        }, 0)
      }
    }

    vi.stubGlobal("Image", Decoding)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const withFile = (over: Partial<RenderableField> = {}) =>
    form({
      steps: [
        {
          id: 1,
          position: 1,
          title: "Documents",
          description: null,
          fields: [{ ...PHOTO, ...over }],
        },
      ],
    })

  const open = (over: Partial<RenderableField> = {}) => {
    act(() => {
      root.render(
        <StudentForm
          form={withFile(over)}
          slug="kasu"
          onSubmit={() => undefined}
          store={memory()}
          now={AT}
        />
      )
    })
  }

  const fileInputs = () =>
    [...host.querySelectorAll('input[type="file"]')] as HTMLInputElement[]

  const image = (name = "me.jpg", bytes = 200 * 1024, type = "image/jpeg") =>
    new File([new Uint8Array(bytes)], name, { type })

  /** Choose a file through the labelled control, then let the decode report. */
  const pickFile = (label: string, file: File) => {
    const input = fileInputs().find(
      (each) => each.getAttribute("aria-label") === label
    )

    if (input === undefined) {
      throw new Error(
        `no file input labelled "${label}" — found ${fileInputs()
          .map((each) => each.getAttribute("aria-label"))
          .join(", ")}`
      )
    }

    act(() => {
      Object.defineProperty(input, "files", {
        value: [file],
        configurable: true,
        writable: true,
      })
      input.dispatchEvent(new Event("change", { bubbles: true }))
    })

    act(() => {
      vi.advanceTimersByTime(1)
    })
  }

  /** Let the drawn check finish, which is what reveals the preview tile. */
  const settle = () => {
    act(() => {
      vi.advanceTimersByTime(2000)
    })
  }

  const spanSaying = (text: string) => {
    const found = [...host.querySelectorAll("span")].find(
      (each) => each.textContent?.trim() === text
    )

    if (found === undefined) {
      throw new Error(`no span saying "${text}"`)
    }

    return found as HTMLSpanElement
  }

  const CHOOSE = "Choose file — Passport photograph"
  const REPLACE = "Replace — Passport photograph"

  /*
   * THE BUG, AS A TEST. On the shipped renderer before this lift there were
   * ZERO file inputs anywhere in the applicant's page: `FieldRender` drew two
   * spans and no control, so a required file field was a question a student
   * could neither answer nor skip. If this assertion ever fails again, that is
   * what has come back.
   */
  it("draws a real upload control, which the chip never was", () => {
    open()

    expect(fileInputs()).toHaveLength(1)
    expect(host.textContent).toContain("Choose file")
    expect(host.textContent).toContain("JPG, PNG · up to 1 MB")
  })

  it("takes the file's name as the answer", () => {
    open()
    pickFile(CHOOSE, image())
    settle()

    expect(host.textContent).toContain("me.jpg")
  })

  it("says who can open it, naming the school", () => {
    open()
    pickFile(CHOOSE, image())
    settle()

    expect(host.textContent).toContain("Only KASU's registry can open it.")
  })

  it("shows the size and the time it was chosen", () => {
    open()
    pickFile(CHOOSE, image("me.jpg", 200 * 1024))
    settle()

    expect(host.textContent).toContain("200 KB · uploaded")
  })

  /*
   * THE CHECK IS DRAWN WHILE IT RUNS, with `role="status"` so a screen reader
   * is told. Asserted before the scan timer is advanced, which is the only
   * moment it exists.
   */
  it("says it is checking the file, and stops saying so", () => {
    open()
    pickFile(CHOOSE, image())

    expect(host.textContent).toContain("Checking your file…")
    expect(host.querySelector('[role="status"]')).not.toBeNull()

    settle()

    expect(host.textContent).not.toContain("Checking your file…")
    expect(host.querySelector('[role="status"]')).toBeNull()
  })

  it("offers Replace and Remove once a file is chosen", () => {
    open()
    pickFile(CHOOSE, image())
    settle()

    expect(host.textContent).toContain("Replace")
    expect(host.textContent).toContain("Remove")
    expect(host.textContent).not.toContain("Choose file")
  })

  it("swaps the file through Replace", () => {
    open()
    pickFile(CHOOSE, image("first.jpg"))
    settle()
    pickFile(REPLACE, image("second.jpg"))
    settle()

    expect(host.textContent).toContain("second.jpg")
    expect(host.textContent).not.toContain("first.jpg")
  })

  it("takes the file back off through Remove", () => {
    open()
    pickFile(CHOOSE, image())
    settle()

    act(() => {
      spanSaying("Remove").click()
    })

    expect(host.textContent).not.toContain("me.jpg")
    expect(host.textContent).toContain("Choose file")
  })

  /*
   * A FILE THAT IS NOT AN IMAGE SKIPS THE DECODE ENTIRELY, which is the other
   * half of the branch: the three cheap checks pass and the file is taken with
   * no probe at all. Three of the four seeded file fields are scans.
   */
  it("takes a document with no decode to wait for", () => {
    open({ accept: ["PDF"], maxMB: 2, label: "O-level result" })
    pickFile(
      "Choose file — O-level result",
      new File([new Uint8Array(5000)], "olevel.pdf", {
        type: "application/pdf",
      })
    )
    settle()

    expect(host.textContent).toContain("olevel.pdf")
    expect(host.textContent).toContain("5 KB · uploaded")
  })

  /*
   * MEASURED IN PIXELS, NOT MEGABYTES. A 200 KB JPEG can decode to a hundred
   * megapixels, so the student has already satisfied the size check and needs
   * telling what is actually wrong.
   */
  it("refuses an image too large to store, saying the dimensions", () => {
    decodes = { width: 9000, height: 9000 }

    open()
    pickFile(CHOOSE, image())

    expect(host.textContent).toContain(
      "This image is too large to store (9000 × 9000 pixels). Take a smaller photo or a screenshot, and upload that."
    )
    expect(host.textContent).toContain("Choose file")
  })

  /*
   * A FILE THIS PAGE CANNOT DECODE IS NOT REFUSED: the registry may still open
   * it, and the server measures it again regardless. Refusing here would turn
   * one browser's codec gap into a form nobody can submit.
   */
  it("takes an image it could not decode rather than refusing it", () => {
    decodes = "fails"

    open()
    pickFile(CHOOSE, image())
    settle()

    expect(host.textContent).toContain("me.jpg")
    expect(host.textContent).not.toContain("too large to store")
  })

  /*
   * A REFUSAL LEAVES THE PREVIOUS ANSWER ALONE. A student who picks a 30 MB
   * scan by mistake keeps the good file they already chose — losing it would
   * punish one bad pick with the work of redoing a good one.
   */
  it("refuses a type the field does not accept, in the drawn words", () => {
    open()
    pickFile(CHOOSE, image("scan.pdf", 500, "application/pdf"))

    expect(host.textContent).toContain(
      "That file type isn't accepted — use JPG, PNG"
    )
    expect(host.textContent).not.toContain("scan.pdf")
    expect(host.textContent).toContain("Choose file")
  })

  it("refuses a file over the field's limit, in the drawn words", () => {
    open()
    pickFile(CHOOSE, image("huge.jpg", 2 * 1048576))

    expect(host.textContent).toContain(
      "That file is 2.0 MB — the limit is 1 MB"
    )
  })

  it("keeps a good file when the next pick is refused", () => {
    open()
    pickFile(CHOOSE, image("good.jpg"))
    settle()
    pickFile(REPLACE, image("bad.pdf", 500, "application/pdf"))

    expect(host.textContent).toContain("good.jpg")
    expect(host.textContent).toContain(
      "That file type isn't accepted — use JPG, PNG"
    )
  })

  it("clears the refusal once an acceptable file is chosen", () => {
    open()
    pickFile(CHOOSE, image("bad.pdf", 500, "application/pdf"))

    expect(host.textContent).toContain("That file type isn't accepted")

    pickFile(CHOOSE, image("good.jpg"))
    settle()

    expect(host.textContent).not.toContain("That file type isn't accepted")
    expect(host.textContent).toContain("good.jpg")
  })

  /*
   * A REQUIRED FILE FIELD STILL REFUSES WHEN EMPTY, which is the behaviour the
   * dead chip made unsatisfiable rather than absent.
   */
  it("holds Continue on a required file field with nothing chosen", () => {
    open()
    click("Continue")

    expect(host.textContent).toContain("STEP 1 OF 2")
  })

  it("lets Continue through once a file is chosen", () => {
    open()
    pickFile(CHOOSE, image())
    settle()
    click("Continue")

    expect(host.textContent).not.toContain("STEP 1 OF 2")
  })

  it("does not hold Continue on an optional file field", () => {
    open({ required: false })
    click("Continue")

    expect(host.textContent).not.toContain("STEP 1 OF 2")
  })

  /*
   * THE FILE'S OWN WORD COMES FIRST where both have something to say, which is
   * the drawn order (`S.fileErr[f.id] || Q.check(...)`). Reached by pressing
   * Continue on an empty required field — which draws "Upload this file" — and
   * then picking a file of the wrong type. The student needs telling about the
   * thing they just did, not re-told the rule they were already trying to meet.
   */
  it("says why the file was refused in preference to the standing rule", () => {
    open()
    click("Continue")

    expect(host.textContent).toContain("Upload this file")

    pickFile(CHOOSE, image("scan.pdf", 500, "application/pdf"))

    expect(host.textContent).toContain(
      "That file type isn't accepted — use JPG, PNG"
    )
    expect(host.textContent).not.toContain("Upload this file")
  })

  /* And once an acceptable file is chosen, neither has anything to say. */
  it("says nothing at all once the field is answered", () => {
    open()
    click("Continue")
    pickFile(CHOOSE, image())
    settle()

    expect(host.textContent).not.toContain("Upload this file")
    expect(host.textContent).not.toContain("isn't accepted")
  })

  /*
   * THE BUILDER'S PREVIEW KEEPS THE CHIP. Without the page's handlers the same
   * component draws what a registrar arranging questions should see: the drawn
   * shape, and nothing to upload into. This is why the surfaces had to be told
   * apart rather than one replacing the other.
   */
  it("draws no input where no page lends it handlers", () => {
    act(() => {
      root.render(
        <FieldRender
          field={PHOTO}
          answer=""
          brand="#7A1F2B"
          onAnswer={() => undefined}
        />
      )
    })

    expect(fileInputs()).toHaveLength(0)
    expect(host.textContent).toContain("Choose file")
    expect(host.textContent).toContain("JPG, PNG · up to 1 MB")
  })
})

/**
 * WHAT THE SUBMIT CARRIES — the bytes, which no answer can hold.
 */
describe("submitting a form with files", () => {
  const PHOTO = field({
    id: 30,
    type: "file",
    label: "O-level result",
    required: true,
    accept: ["PDF"],
    maxMB: 2,
  })

  const sent: Array<{
    answers: Map<number, unknown>
    files: Map<number, File>
  }> = []

  const run = () => {
    sent.length = 0

    act(() => {
      root.render(
        <StudentForm
          form={form({
            steps: [
              {
                id: 1,
                position: 1,
                title: "Documents",
                description: null,
                fields: [PHOTO],
              },
            ],
          })}
          slug="kasu"
          onSubmit={(answers, files) => void sent.push({ answers, files })}
          store={memory()}
          now={AT}
        />
      )
    })
  }

  /* A PDF, so no decode stands between the pick and the answer. */
  const scan = (name: string, bytes: number) =>
    new File([new Uint8Array(bytes)], name, { type: "application/pdf" })

  const pick = (label: string, file: File) => {
    const input = [...host.querySelectorAll('input[type="file"]')].find(
      (each) => each.getAttribute("aria-label") === label
    ) as HTMLInputElement

    act(() => {
      Object.defineProperty(input, "files", {
        value: [file],
        configurable: true,
        writable: true,
      })
      input.dispatchEvent(new Event("change", { bubbles: true }))
    })
  }

  const tickConsent = () => {
    const box = host.querySelector('[role="checkbox"]') as HTMLElement

    act(() => box.click())
  }

  const settle = () => {
    act(() => {
      vi.advanceTimersByTime(2000)
    })
  }

  it("hands the chosen file up beside the answers", () => {
    run()
    pick("Choose file — O-level result", scan("olevel.pdf", 1000))
    settle()
    click("Continue")
    tickConsent()
    click("Submit registration")

    expect(sent).toHaveLength(1)
    expect(sent[0].answers.get(30)).toBe("olevel.pdf")
    expect(sent[0].files.get(30)?.name).toBe("olevel.pdf")
    expect(sent[0].files.get(30)?.size).toBe(1000)
  })

  /*
   * HELD WHILE A CHECK IS RUNNING. Submitting mid-check sends a file the form
   * has not finished measuring; the server would refuse it and the student
   * would be told nothing useful.
   */
  it("refuses to submit while a file is still being checked", () => {
    run()
    pick("Choose file — O-level result", scan("olevel.pdf", 1000))
    settle()
    click("Continue")
    tickConsent()

    /* Replace from the review, then submit before the check finishes. */
    click("Edit")
    pick("Replace — O-level result", scan("better.pdf", 900))
    click("Continue")
    click("Submit registration")

    expect(sent).toHaveLength(0)
    expect(host.textContent).toContain(
      "Wait for your files to finish checking."
    )
  })

  it("submits once the check has finished, and stops saying to wait", () => {
    run()
    pick("Choose file — O-level result", scan("olevel.pdf", 1000))
    settle()
    click("Continue")
    tickConsent()
    click("Edit")
    pick("Replace — O-level result", scan("better.pdf", 900))
    click("Continue")
    click("Submit registration")

    expect(sent).toHaveLength(0)

    settle()

    expect(host.textContent).not.toContain(
      "Wait for your files to finish checking."
    )

    click("Submit registration")

    expect(sent).toHaveLength(1)
    expect(sent[0].files.get(30)?.name).toBe("better.pdf")
  })

  /*
   * A FORM WITH NO FILE FIELD HANDS UP AN EMPTY MAP, which is what keeps the
   * submit on its JSON path: `submit-client` switches to multipart only once
   * there is something to send.
   */
  it("hands up no files where the form asks for none", () => {
    sent.length = 0

    act(() => {
      root.render(
        <StudentForm
          form={form()}
          slug="kasu"
          onSubmit={(answers, files) => void sent.push({ answers, files })}
          store={memory()}
          now={AT}
        />
      )
    })

    type("Matric number", "KASU/2026/10234")
    click("Continue")
    type("Surname", "Adeyemi")
    click("Continue")
    tickConsent()
    click("Submit registration")

    expect(sent).toHaveLength(1)
    expect(sent[0].files.size).toBe(0)
  })
})

/**
 * B209 §5 · A RESULTS GRID DRAWS ITS SUBJECTS.
 *
 * ⚠ THIS IS THE TEST THAT WOULD HAVE CAUGHT THE THREAD BEING MISSING. The grid
 * renders either way; what breaks without `examReference` is only the contents
 * of its subject pickers, so a form with a grid on it looks finished, shows
 * thirty-six empty dropdowns, and refuses every answer with nothing on screen
 * saying why. Nothing about that state throws, and no type complains — the
 * prop is optional, because a response cached from before the deploy is real.
 *
 * So the assertion is on the OPTIONS, not on the grid being drawn.
 */
describe("B209 · the subjects a results grid offers", () => {
  const GRID = field({
    id: 30,
    type: "results",
    label: "O-level results",
    exams: ["WAEC (WASSCE)"],
    sittings: 1,
    credit: "C6",
    minCredits: 5,
    mustSubjects: [],
  })

  const withGrid = (
    reference: PublicFormOpen["examReference"]
  ): Partial<PublicFormOpen> => ({
    examReference: reference,
    steps: [
      {
        id: 1,
        position: 1,
        title: "Results",
        description: null,
        fields: [GRID],
      },
    ],
  })

  const subjectPickers = () =>
    [...host.querySelectorAll("select")].filter((each) =>
      [...each.options].some((option) => option.value === "Mathematics")
    )

  it("offers the served subjects in every row", () => {
    mount(
      withGrid({
        subjects: ["English Language", "Mathematics", "Biology"],
        grades: ["A1", "B2", "C6", "F9"],
      })
    )

    const pickers = subjectPickers()

    expect(pickers.length).toBeGreaterThan(0)
    expect([...pickers[0].options].map((option) => option.value)).toContain(
      "Biology"
    )
  })

  /**
   * THE FAILURE THE THREAD PREVENTS, asserted directly: served nothing, the
   * grid offers no subject at all. A grid in this state cannot be answered.
   */
  it("offers nothing when the lists were not served", () => {
    mount(withGrid(null))

    expect(subjectPickers()).toHaveLength(0)
  })

  /**
   * THE GRADES FALL BACK and the subjects do not — the asymmetry is the whole
   * design. Nine ranked grades are stable, so a missing strip would stop the
   * grid dead for no reason; thirty-six subjects are not, and a stale copy
   * would offer one the server does not hold.
   */
  it("still offers grades when none were served", () => {
    mount(withGrid({ subjects: ["Mathematics"], grades: [] }))

    const grades = [...host.querySelectorAll("select")].filter((each) =>
      [...each.options].some((option) => option.value === "A1")
    )

    expect(grades.length).toBeGreaterThan(0)
  })
})

/**
 * B209 §1 · WHAT AN APPLY FORM DOES DIFFERENTLY.
 *
 * ⚠ THE TWO DIFFER IN BEHAVIOUR, NOT ONLY IN WORDING, which is why the fee
 * case is here and not left to a copy test. An apply form raises no fees on
 * submit — the fee, where a school charges one, is paid at the admission hub's
 * Pay step before the form ever opens — so drawing the box would quote an
 * applicant a second charge for something they have already paid.
 */
describe("B209 · an apply form against a register form", () => {
  const FEES = <div data-testid="fees">Fees due now: ₦25,000</div>

  const mountWithFees = (kind: string | undefined) => {
    act(() => {
      root.render(
        <StudentForm
          form={form({ kind })}
          slug="kasu"
          onSubmit={() => undefined}
          store={memory()}
          now={AT}
          fees={FEES}
        />
      )
    })
  }

  /*
   * THE REQUIRED FIELDS MUST BE ANSWERED TO REACH REVIEW, and that is the
   * whole reason this helper exists rather than two bare Continue clicks.
   *
   * ⚠ WITHOUT THE ANSWERS THE FORM NEVER LEAVES STEP 1, so "no fee box" would
   * be true on BOTH kinds and the apply case would pass for a reason that has
   * nothing to do with the kind. The register cases below are the positive
   * control that catches exactly that.
   */
  const toReview = () => {
    type("Matric number", "KASU/2026/10234")
    click("Continue")
    type("Surname", "Okafor")
    click("Continue")
  }

  it("says 'Submit application' on an apply form", () => {
    expect(submitLabel("apply")).toBe("Submit application")
  })

  it("says 'Submit registration' on a register form", () => {
    expect(submitLabel("register")).toBe("Submit registration")
  })

  /**
   * A FORM SERVED NO KIND IS A REGISTRATION FORM — what every row in
   * production carries, and what a cached response from before the deploy
   * means. Falling back the other way would drop the fee box from forms that
   * charge one.
   */
  it("treats a kindless form as a registration form", () => {
    expect(submitLabel(undefined)).toBe("Submit registration")
  })

  it("draws no fee box on an apply form", () => {
    mountWithFees("apply")
    toReview()

    expect(host.querySelector('[data-testid="fees"]')).toBeNull()
  })

  it("draws the fee box on a register form", () => {
    mountWithFees("register")
    toReview()

    expect(host.querySelector('[data-testid="fees"]')).not.toBeNull()
  })

  /** The same fallback, asserted where it actually matters. */
  it("draws the fee box on a form served no kind", () => {
    mountWithFees(undefined)
    toReview()

    expect(host.querySelector('[data-testid="fees"]')).not.toBeNull()
  })
})

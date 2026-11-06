// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { RenderableField } from "@/modules/registration-form/components/field-renderer"
import { StudentForm } from "@/modules/registration-form/public/StudentForm"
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
})

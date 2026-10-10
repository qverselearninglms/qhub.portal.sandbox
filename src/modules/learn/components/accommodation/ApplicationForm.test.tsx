// @vitest-environment happy-dom
import { act, useState, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ApplicationForm } from "@/modules/learn/components/accommodation/ApplicationForm"
import {
  EMPTY_DRAFT,
  type FormDraft,
  type FormStep,
} from "@/modules/learn/data/accommodationForm"
import type {
  WireMyApplication,
  WireMyCycle,
  WireMyHall,
  WireMyStudent,
} from "@/services/myAccommodationApi"

/**
 * The form's shell, MOUNTED: the rail, which panel is up, and the footer.
 *
 * The last test drives all five steps through a real harness holding the draft
 * and the step, because that is the one thing neither the model's suite nor the
 * panels' can prove: that a student who ranks a hall, ticks four rules and
 * reaches the review can actually get there, and that the primary submits from
 * the review rather than advancing off the end of the rail.
 */

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
actEnv.IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement

beforeEach(() => {
  host = document.createElement("div")
  document.body.append(host)
})

afterEach(() => {
  host.remove()
})

function mount(element: ReactElement): void {
  const root = createRoot(host)
  act(() => {
    root.render(element)
  })
}

const buttons = () => [...host.querySelectorAll("button")]

function button(label: string): HTMLButtonElement {
  const found = buttons().find((candidate) => candidate.textContent === label)

  if (found === undefined) throw new Error(`no button reads "${label}"`)

  return found
}

function buttonContaining(text: string): HTMLButtonElement {
  const found = buttons().find((candidate) =>
    (candidate.textContent ?? "").includes(text)
  )

  if (found === undefined) throw new Error(`no button carries "${text}"`)

  return found
}

function click(element: Element): void {
  act(() => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })
}

const switches = () => [...host.querySelectorAll("[role='switch']")]

const HALLS: WireMyHall[] = [
  {
    id: 1,
    code: "MOR",
    name: "Moremi Hall",
    roomType: "std4",
    roomTypeLabel: "Standard · 4 per room",
    bedsPerRoom: 4,
    fee: { minor: 18_000_000, display: "₦180,000" },
    vacantBeds: 48,
  },
]

const CYCLE: WireMyCycle = {
  id: 7,
  session: { id: 3, name: "2026/2027" },
  phase: "open",
  applicationsOpen: true,
  appOpenAt: "2026-10-01T09:00:00+01:00",
  appCloseAt: "2026-10-17T23:59:00+01:00",
  allocDate: "2026-10-19T09:00:00+01:00",
  checkinFrom: "2026-10-26T09:00:00+01:00",
  checkinTo: "2026-11-01T17:00:00+01:00",
  offerHours: 48,
  refundPercent: 100,
  priorityGroups: { medical: true, intl: true, sports: true, union: true },
  claimableGroups: ["medical", "intl", "sports", "union"],
  levelEligible: true,
}

const STUDENT: WireMyStudent = {
  matric: "UNILAG/2023/41207",
  level: "200L",
  gender: "F",
}

const SUBMITTED = {
  id: 11,
  status: "SUBMITTED",
  level: "200L",
  gender: "F",
  preferences: [1],
  preferenceCodes: ["MOR"],
  preferenceNames: ["Moremi Hall"],
  roomType: "any",
  roomTypeLabel: null,
  anyHall: true,
  roommateMatric: null,
  roommateMutual: false,
  waitlistRank: null,
  waitlistPosition: null,
  rejoined: false,
  canRejoinWaitlist: false,
  isEditable: true,
  submittedAt: "2026-10-03T10:00:00+01:00",
  offeredAt: null,
  expiresAt: null,
  paidReference: null,
  paidAmountMinor: null,
  offerAmountMinor: null,
  cycle: null,
  claim: null,
  bed: null,
  roommates: null,
  emptyBeds: null,
  charges: [],
  history: [],
} satisfies WireMyApplication

const form = (
  over: {
    step?: FormStep
    draft?: FormDraft
    application?: WireMyApplication | null
    onStep?: (next: FormStep) => void
    onDraftChange?: (next: FormDraft) => void
    onCancel?: () => void
    onSubmit?: () => void
  } = {}
) => (
  <ApplicationForm
    cycle={CYCLE}
    halls={HALLS}
    student={STUDENT}
    application={over.application ?? null}
    step={over.step ?? 0}
    draft={over.draft ?? EMPTY_DRAFT}
    onStep={over.onStep ?? (() => undefined)}
    onDraftChange={over.onDraftChange ?? (() => undefined)}
    onCancel={over.onCancel ?? (() => undefined)}
    onSubmit={over.onSubmit ?? (() => undefined)}
  />
)

describe("the step rail (template:1276-1278)", () => {
  it("numbers the five steps over every panel", () => {
    mount(form())

    expect(host.textContent).toContain("1. Halls")
    expect(host.textContent).toContain("2. Priority")
    expect(host.textContent).toContain("3. Roommate")
    expect(host.textContent).toContain("4. Rules")
    expect(host.textContent).toContain("5. Review")
  })
})

describe("one panel per step (template:1279-1331)", () => {
  it("draws step 0 and nothing from the other four", () => {
    mount(form({ step: 0 }))

    expect(host.textContent).toContain("Rank up to three halls")
    expect(host.textContent).not.toContain("Priority group")
    expect(host.textContent).not.toContain("Roommate (optional)")
    expect(host.textContent).not.toContain("Hall rules")
    expect(host.textContent).not.toContain("Check and submit")
  })

  it("draws step 1", () => {
    mount(form({ step: 1 }))

    expect(host.textContent).toContain("Priority group")
    expect(host.textContent).not.toContain("Rank up to three halls")
  })

  it("draws step 2", () => {
    mount(form({ step: 2 }))

    expect(host.textContent).toContain("Roommate (optional)")
    expect(host.textContent).not.toContain("Priority group")
  })

  it("draws step 3", () => {
    mount(form({ step: 3 }))

    expect(host.textContent).toContain("Hall rules")
    expect(host.textContent).not.toContain("Roommate (optional)")
  })

  it("draws step 4", () => {
    mount(form({ step: 4 }))

    expect(host.textContent).toContain("Check and submit")
    expect(host.textContent).not.toContain("Hall rules")
  })
})

describe("the footer (template:1333-1338)", () => {
  it("draws Cancel, the hint and the primary, and no Back on step 0", () => {
    mount(form({ step: 0 }))

    expect(button("Cancel")).toBeTruthy()
    expect(host.textContent).toContain("Pick at least one hall")
    expect(button("Continue")).toBeTruthy()
    expect(buttons().some((b) => b.textContent === "Back")).toBe(false)
  })

  it("draws Back from step 1 on", () => {
    mount(form({ step: 1 }))

    expect(button("Back")).toBeTruthy()
  })

  it("steps back when Back is clicked", () => {
    const onStep = vi.fn()
    mount(form({ step: 3, onStep }))

    click(button("Back"))

    expect(onStep).toHaveBeenCalledWith(2)
  })

  it("holds the primary inert while the step is incomplete", () => {
    const onStep = vi.fn()
    mount(form({ step: 0, onStep }))

    expect(button("Continue").disabled).toBe(true)

    click(button("Continue"))

    expect(onStep).not.toHaveBeenCalled()
  })

  it("advances when the step is complete", () => {
    const onStep = vi.fn()
    mount(form({ step: 0, draft: { ...EMPTY_DRAFT, prefs: [1] }, onStep }))

    expect(button("Continue").disabled).toBe(false)
    expect(host.textContent).not.toContain("Pick at least one hall")

    click(button("Continue"))

    expect(onStep).toHaveBeenCalledWith(1)
  })

  it("reads 'Submit application' on the review of a new application", () => {
    mount(form({ step: 4 }))

    expect(button("Submit application")).toBeTruthy()
  })

  it("reads 'Save changes' on the review of a SUBMITTED one", () => {
    mount(form({ step: 4, application: SUBMITTED }))

    expect(button("Save changes")).toBeTruthy()
  })

  it("submits from the review rather than advancing", () => {
    const onStep = vi.fn()
    const onSubmit = vi.fn()
    mount(form({ step: 4, onStep, onSubmit }))

    click(button("Submit application"))

    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onStep).not.toHaveBeenCalled()
  })

  it("clears the form when Cancel is clicked", () => {
    const onCancel = vi.fn()
    mount(form({ onCancel }))

    click(button("Cancel"))

    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it("reads the hint for whichever step is held", () => {
    mount(form({ step: 3 }))

    expect(host.textContent).toContain("Tick all four to continue")
  })
})

describe("all five steps, driven", () => {
  /**
   * The harness the integration pass stands in for: the draft and the step
   * held outside the form, which is how a tracker's "Change my choices" can
   * seed one and hand it over.
   */
  function Harness({ onSubmit }: { onSubmit: () => void }) {
    const [step, setStep] = useState<FormStep>(0)
    const [draft, setDraft] = useState<FormDraft>(EMPTY_DRAFT)

    return (
      <ApplicationForm
        cycle={CYCLE}
        halls={HALLS}
        student={STUDENT}
        application={null}
        step={step}
        draft={draft}
        onStep={setStep}
        onDraftChange={setDraft}
        onCancel={() => undefined}
        onSubmit={onSubmit}
      />
    )
  }

  it("walks a student from the halls to a submit", () => {
    const onSubmit = vi.fn()
    mount(<Harness onSubmit={onSubmit} />)

    // Step 0: the primary is held until a hall is ranked.
    expect(button("Continue").disabled).toBe(true)
    click(buttonContaining("Moremi Hall"))
    expect(host.textContent).toContain("1. Moremi Hall")
    click(button("Continue"))

    // Step 1: "None of these" is already selected, so nothing is asked for.
    expect(host.textContent).toContain("Priority group")
    expect(button("Continue").disabled).toBe(false)
    click(button("Continue"))

    // Step 2: an untouched roommate field is not an error.
    expect(host.textContent).toContain("Roommate (optional)")
    expect(button("Continue").disabled).toBe(false)
    click(button("Continue"))

    // Step 3: all four, and the primary is held until the last of them.
    expect(host.textContent).toContain("Hall rules")
    expect(button("Continue").disabled).toBe(true)
    switches().forEach((knob) => click(knob))
    expect(button("Continue").disabled).toBe(false)
    click(button("Continue"))

    // Step 4: the review reads back what was collected, and submits.
    expect(host.textContent).toContain("Check and submit")
    expect(host.textContent).toContain("1. Moremi Hall")
    expect(host.textContent).toContain("Offer me any women's hall")
    click(button("Submit application"))

    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it("will not pass step 1 with a claim that has no document", () => {
    mount(<Harness onSubmit={() => undefined} />)

    click(buttonContaining("Moremi Hall"))
    click(button("Continue"))

    click(buttonContaining("Medical or disability"))

    expect(button("Continue").disabled).toBe(true)
    expect(host.textContent).toContain("Attach the document this claim needs")
  })
})

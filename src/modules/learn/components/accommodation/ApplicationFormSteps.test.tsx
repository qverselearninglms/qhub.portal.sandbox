// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  HallsStep,
  PriorityStep,
  ReviewStep,
  RoommateStep,
  RulesStep,
} from "@/modules/learn/components/accommodation/ApplicationFormSteps"
import {
  EMPTY_DRAFT,
  type FormDraft,
} from "@/modules/learn/data/accommodationForm"
import type { WireMyCycle, WireMyHall } from "@/services/myAccommodationApi"

/**
 * The five panels, MOUNTED.
 *
 * A panel can carry every drawn string and still throw on mount, and a regex
 * over its source would go green on one that never rendered. Each test below
 * asserts the words that reach the screen and the value a control hands back,
 * and the empty branches — a hall with no fee, a record with no level, a cycle
 * with no check-in window, a claim with no drawn name — are asserted as
 * ABSENCES, because every one of them is a withholding this lift chose over a
 * placeholder.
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

function buttonContaining(text: string): HTMLButtonElement {
  const found = buttons().find((button) =>
    (button.textContent ?? "").includes(text)
  )

  if (found === undefined) throw new Error(`no button carries "${text}"`)

  return found
}

function click(element: Element): void {
  act(() => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })
}

/**
 * Types the way a person does: through the prototype's value setter, because
 * React's onChange rides the descriptor it patched and a plain assignment
 * skips it.
 */
function type(element: Element, value: string): void {
  const field = element as HTMLInputElement | HTMLTextAreaElement

  const setter = Object.getOwnPropertyDescriptor(
    field instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype,
    "value"
  )?.set

  act(() => {
    if (setter === undefined) field.value = value
    else setter.call(field, value)

    field.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

const switches = () => [...host.querySelectorAll("[role='switch']")]

const hall = (over: Partial<WireMyHall> = {}): WireMyHall => ({
  id: 1,
  code: "MOR",
  name: "Moremi Hall",
  roomType: "std4",
  roomTypeLabel: "Standard · 4 per room",
  bedsPerRoom: 4,
  fee: { minor: 18_000_000, display: "₦180,000" },
  vacantBeds: 48,
  ...over,
})

const HALLS: WireMyHall[] = [
  hall(),
  hall({
    id: 2,
    code: "FAG",
    name: "Fagunwa Hall",
    roomType: "std2",
    roomTypeLabel: "Standard · 2 per room",
    bedsPerRoom: 2,
    fee: { minor: 24_000_000, display: "₦240,000" },
    vacantBeds: 12,
  }),
]

const cycle = (over: Partial<WireMyCycle> = {}): WireMyCycle => ({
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
  priorityGroups: {
    medical: true,
    final: true,
    fresher: true,
    intl: true,
    sports: true,
    union: true,
  },
  claimableGroups: ["medical", "intl", "sports", "union"],
  levelEligible: true,
  ...over,
})

const draftWith = (over: Partial<FormDraft>): FormDraft => ({
  ...EMPTY_DRAFT,
  ...over,
})

// --- step 0 -----------------------------------------------------------------

describe("HallsStep (template:1279-1294)", () => {
  const panel = (draft: FormDraft, onDraftChange = () => undefined) => (
    <HallsStep halls={HALLS} draft={draft} onDraftChange={onDraftChange} />
  )

  it("draws the title, the sub-line, the chips and both halls", () => {
    mount(panel(EMPTY_DRAFT))

    expect(host.textContent).toContain("Rank up to three halls")
    expect(host.textContent).toContain(
      "Tap in order of preference — tap again to remove."
    )
    expect(host.textContent).toContain("Only halls for women are shown")
    expect(host.textContent).toContain("Any room type")
    expect(host.textContent).toContain("Moremi Hall")
    expect(host.textContent).toContain("Fagunwa Hall")
  })

  it("prints each hall's room type, fee and vacancy", () => {
    mount(panel(EMPTY_DRAFT))

    expect(host.textContent).toContain(
      "Standard · 4 per room · ₦180,000 per session"
    )
    expect(host.textContent).toContain("48 vacant beds right now")
    expect(host.textContent).toContain("12 vacant beds right now")
  })

  it("draws NO meta line for a hall this cycle has not priced", () => {
    mount(
      <HallsStep
        halls={[hall({ fee: null })]}
        draft={EMPTY_DRAFT}
        onDraftChange={() => undefined}
      />
    )

    expect(host.textContent).toContain("Moremi Hall")
    expect(host.textContent).toContain("48 vacant beds right now")
    expect(host.textContent).not.toContain("per session")
    expect(host.textContent).not.toContain("Standard · 4 per room ·")
  })

  it("reads 'Pick at least one hall' until a hall is ranked", () => {
    mount(panel(EMPTY_DRAFT))

    expect(host.textContent).toContain("Pick at least one hall")
  })

  it("numbers the ranked halls in the student's own order", () => {
    mount(panel(draftWith({ prefs: [2, 1] })))

    expect(host.textContent).toContain("1. Fagunwa Hall   2. Moremi Hall")
    expect(buttonContaining("Moremi Hall").getAttribute("aria-pressed")).toBe(
      "true"
    )
  })

  it("hands back the next draft when a hall is tapped", () => {
    const onDraftChange = vi.fn()
    mount(panel(EMPTY_DRAFT, onDraftChange))

    click(buttonContaining("Fagunwa Hall"))

    expect(onDraftChange).toHaveBeenCalledWith(
      expect.objectContaining({ prefs: [2] })
    )
  })

  it("dims a hall the room-type chip excludes AND refuses the tap", () => {
    const onDraftChange = vi.fn()
    mount(panel(draftWith({ rtype: "std2" }), onDraftChange))

    const excluded = buttonContaining("Moremi Hall")

    expect(excluded.disabled).toBe(true)
    expect(excluded.style.opacity).toBe(".45")

    click(excluded)

    expect(onDraftChange).not.toHaveBeenCalled()
  })

  it("hands back a pruned draft when a chip is picked", () => {
    const onDraftChange = vi.fn()
    mount(panel(draftWith({ prefs: [1, 2] }), onDraftChange))

    click(buttonContaining("Standard · 2 per room"))

    expect(onDraftChange).toHaveBeenCalledWith(
      expect.objectContaining({ rtype: "std2", prefs: [2] })
    )
  })

  it("draws the any-hall knob on, with its one gendered reading", () => {
    mount(panel(EMPTY_DRAFT))

    expect(switches()[0]?.getAttribute("aria-checked")).toBe("true")
    expect(host.textContent).toContain(
      "If my choices are full, offer me any women's hall"
    )
  })

  it("hands back the flipped knob", () => {
    const onDraftChange = vi.fn()
    mount(panel(EMPTY_DRAFT, onDraftChange))

    click(switches()[0])

    expect(onDraftChange).toHaveBeenCalledWith(
      expect.objectContaining({ anyHall: false })
    )
  })
})

// --- step 1 -----------------------------------------------------------------

describe("PriorityStep (template:1296-1312)", () => {
  const panel = (
    draft: FormDraft,
    over: {
      level?: string | null
      onDraftChange?: (next: FormDraft) => void
    } = {}
  ) => (
    <PriorityStep
      cycle={cycle()}
      level={over.level === undefined ? "200L" : over.level}
      draft={draft}
      onDraftChange={over.onDraftChange ?? (() => undefined)}
    />
  )

  it("draws the title, the automatic line and the tail after it", () => {
    mount(panel(EMPTY_DRAFT))

    expect(host.textContent).toContain("Priority group")
    expect(host.textContent).toContain(
      "Fresher and final-year priority are read from your record — 200L " +
        "isn't either. Priority groups are allocated before the general ballot."
    )
  })

  it("draws the fresher reading for a 100L record", () => {
    mount(panel(EMPTY_DRAFT, { level: "100L" }))

    expect(host.textContent).toContain(
      "As a fresher you're already in a priority group."
    )
  })

  it("drops the automatic line, and keeps the tail, with no level served", () => {
    mount(panel(EMPTY_DRAFT, { level: null }))

    expect(host.textContent).toContain(
      "Priority groups are allocated before the general ballot."
    )
    expect(host.textContent).not.toContain("read from your record")
    expect(host.textContent).not.toContain("null")
  })

  it("draws 'None of these' first and the claimable groups after it", () => {
    mount(panel(EMPTY_DRAFT))

    expect(buttons()[0].textContent).toContain("None of these")
    expect(host.textContent).toContain(
      "Your application goes into the general ballot"
    )
    expect(host.textContent).toContain("Medical or disability")
    expect(host.textContent).toContain(
      "Needs a medical report — the registry verifies it before allocation"
    )
    expect(host.textContent).toContain("International student")
    expect(host.textContent).toContain("Needs your passport data page")
    expect(host.textContent).toContain("University sports team")
    expect(host.textContent).toContain("Student union executive")
  })

  it("draws neither of the two groups a student may not claim", () => {
    mount(panel(EMPTY_DRAFT))

    expect(host.textContent).not.toContain("Final year")
    expect(host.textContent).not.toContain("Fresher\n")
    expect(host.textContent).not.toContain("nothing to upload")
  })

  it("asks for no document until a claim is picked", () => {
    mount(panel(EMPTY_DRAFT))

    expect(host.querySelector("input[type='file']")).toBeNull()
    expect(host.querySelector("textarea")).toBeNull()
    expect(host.textContent).not.toContain("Attach document")
  })

  it("asks for the document and the note once a claim is picked", () => {
    mount(panel(draftWith({ claim: "medical" })))

    expect(host.textContent).toContain("Attach document")
    expect(host.querySelector("input[type='file']")).not.toBeNull()
    expect(host.querySelector("textarea")?.getAttribute("placeholder")).toBe(
      "Anything the registry should know (optional)"
    )
  })

  it("names the chosen file in mono once there is one", () => {
    mount(panel(draftWith({ claim: "medical", doc: "report.pdf" })))

    expect(host.textContent).toContain("📎 report.pdf")
  })

  it("hands back the claim, and clears a document from the old one", () => {
    const onDraftChange = vi.fn()
    mount(
      panel(draftWith({ claim: "medical", doc: "report.pdf" }), {
        onDraftChange,
      })
    )

    click(buttonContaining("International student"))

    expect(onDraftChange).toHaveBeenCalledWith(
      expect.objectContaining({ claim: "intl", doc: "" })
    )
  })

  it("hands back the typed note", () => {
    const onDraftChange = vi.fn()
    mount(panel(draftWith({ claim: "medical" }), { onDraftChange }))

    const note = host.querySelector("textarea")

    if (note === null) throw new Error("no note field")

    type(note, "on file with the clinic")

    expect(onDraftChange).toHaveBeenCalledWith(
      expect.objectContaining({ note: "on file with the clinic" })
    )
  })
})

// --- step 2 -----------------------------------------------------------------

describe("RoommateStep (template:1314-1320)", () => {
  const panel = (
    draft: FormDraft,
    over: {
      ownMatric?: string | null
      onDraftChange?: (next: FormDraft) => void
    } = {}
  ) => (
    <RoommateStep
      draft={draft}
      ownMatric={
        over.ownMatric === undefined ? "UNILAG/2023/41207" : over.ownMatric
      }
      onDraftChange={over.onDraftChange ?? (() => undefined)}
    />
  )

  it("draws the title, the sub-line and the placeholder", () => {
    mount(panel(EMPTY_DRAFT))

    expect(host.textContent).toContain("Roommate (optional)")
    expect(host.textContent).toContain(
      "Honoured only if they name you too and you're both offered beds in " +
        "the same hall."
    )
    expect(host.querySelector("input")?.getAttribute("placeholder")).toBe(
      "UNILAG/2023/12345"
    )
  })

  it("reads no error on an untouched field", () => {
    mount(panel(EMPTY_DRAFT))

    expect(host.textContent).not.toContain("Use the full matric number")
    expect(host.textContent).not.toContain("That's your own matric number")
  })

  it("names the format for a part-typed matric", () => {
    mount(panel(draftWith({ mate: "UNILAG/2023" })))

    expect(host.textContent).toContain(
      "Use the full matric number — UNILAG/2024/12345"
    )
  })

  it("names the student's own matric back to them", () => {
    mount(panel(draftWith({ mate: "UNILAG/2023/41207" })))

    expect(host.textContent).toContain("That's your own matric number")
  })

  it("hands back what was typed, uppercased", () => {
    const onDraftChange = vi.fn()
    mount(panel(EMPTY_DRAFT, { onDraftChange }))

    const input = host.querySelector("input")

    if (input === null) throw new Error("no roommate field")

    type(input, "unilag/2024/12345")

    expect(onDraftChange).toHaveBeenCalledWith(
      expect.objectContaining({ mate: "UNILAG/2024/12345" })
    )
  })
})

// --- step 3 -----------------------------------------------------------------

describe("RulesStep (template:1322-1326)", () => {
  const panel = (
    draft: FormDraft,
    over: {
      cycle?: WireMyCycle
      onDraftChange?: (next: FormDraft) => void
    } = {}
  ) => (
    <RulesStep
      cycle={over.cycle ?? cycle()}
      draft={draft}
      onDraftChange={over.onDraftChange ?? (() => undefined)}
    />
  )

  it("draws the title and all four undertakings, two of them quoting the cycle", () => {
    mount(panel(EMPTY_DRAFT))

    expect(host.textContent).toContain("Hall rules")
    expect(host.textContent).toContain(
      "I'll pay within 48 hours of an offer, or it lapses and the bed goes " +
        "to the next student"
    )
    expect(host.textContent).toContain(
      "I'll check in during 26 Oct – 1 Nov 2026 with my student ID"
    )
    expect(host.textContent).toContain(
      "I've read the hall rules — visitors out by 21:00, quiet hours " +
        "22:00–06:00, no cooking appliances in rooms"
    )
    expect(host.textContent).toContain(
      "My details are true — a false priority claim cancels my allocation"
    )
    expect(switches().length).toBe(4)
  })

  it("opens with all four knobs off", () => {
    mount(panel(EMPTY_DRAFT))

    expect(switches().map((knob) => knob.getAttribute("aria-checked"))).toEqual(
      ["false", "false", "false", "false"]
    )
  })

  it("keeps the check-in row tickable when the cycle has no window", () => {
    mount(
      panel(EMPTY_DRAFT, {
        cycle: cycle({ checkinFrom: null, checkinTo: null }),
      })
    )

    expect(host.textContent).not.toContain("I'll check in during")
    expect(host.textContent).not.toContain("null")
    expect(switches().length).toBe(4)
  })

  it("hands back the one knob that was tapped", () => {
    const onDraftChange = vi.fn()
    mount(panel(EMPTY_DRAFT, { onDraftChange }))

    click(switches()[3])

    expect(onDraftChange).toHaveBeenCalledWith(
      expect.objectContaining({
        rules: { pay: false, checkin: false, rules: false, true: true },
      })
    )
  })

  it("draws a ticked knob as checked", () => {
    mount(
      panel(
        draftWith({
          rules: { pay: true, checkin: true, rules: true, true: true },
        })
      )
    )

    expect(switches().map((knob) => knob.getAttribute("aria-checked"))).toEqual(
      ["true", "true", "true", "true"]
    )
  })
})

// --- step 4 -----------------------------------------------------------------

describe("ReviewStep (template:1328-1331)", () => {
  it("draws the five rows with the values the draft holds", () => {
    mount(
      <ReviewStep
        halls={HALLS}
        draft={draftWith({
          prefs: [1, 2],
          rtype: "std4",
          anyHall: true,
          claim: "medical",
          doc: "report.pdf",
          mate: "UNILAG/2024/12345",
        })}
      />
    )

    expect(host.textContent).toContain("Check and submit")
    expect(host.textContent).toContain("Halls")
    expect(host.textContent).toContain("1. Moremi Hall · 2. Fagunwa Hall")
    expect(host.textContent).toContain("Room type")
    expect(host.textContent).toContain("Standard · 4 per room")
    expect(host.textContent).toContain("If my choices are full")
    expect(host.textContent).toContain("Offer me any women's hall")
    expect(host.textContent).toContain("Priority")
    expect(host.textContent).toContain("Medical or disability · report.pdf")
    expect(host.textContent).toContain("Roommate")
    expect(host.textContent).toContain("UNILAG/2024/12345")
  })

  it("reads 'Any' and 'None' for a draft that touched nothing", () => {
    mount(<ReviewStep halls={HALLS} draft={EMPTY_DRAFT} />)

    expect(host.textContent).toContain("Any")
    expect(host.textContent).toContain("None")
  })

  it("reads the waitlist-only half of 'If my choices are full'", () => {
    mount(<ReviewStep halls={HALLS} draft={draftWith({ anyHall: false })} />)

    expect(host.textContent).toContain("Waitlist me for my choices only")
  })

  it("drops the priority row for a claim type no drawn group carries", () => {
    mount(<ReviewStep halls={HALLS} draft={draftWith({ claim: "postgrad" })} />)

    expect(host.textContent).not.toContain("Priority")
    expect(host.textContent).not.toContain("postgrad")
    expect(host.textContent).not.toContain("undefined")
    expect(host.textContent).toContain("Roommate")
  })
})

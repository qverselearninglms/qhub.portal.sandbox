// @vitest-environment happy-dom
import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The Fees & contract tab MOUNTED.
 *
 * What is worth mounting for: the STATUS PILL and the PUBLISH BUTTON, which
 * turn on the same two facts and are the two things on this surface that cost
 * money when they are wrong — a pill reading PUBLISHED over a moved draft
 * tells an operator their terms are live when students are still billed from
 * the older version, and a Publish that looks pressable on a blocked
 * checklist sends them into a refusal.
 *
 * The derivations themselves are tested without a render in
 * feeContractStatus / feeContractChecks / feeContractScope / feeContractMoney.
 * This file is about what reaches the screen.
 *
 * The HOOK is mocked rather than the transport, so a test can put the card in
 * a state and read what the tab draws from it.
 */
const mocks = vi.hoisted(() => ({
  read: vi.fn(),
  save: vi.fn(),
  publish: vi.fn(),
  setActive: vi.fn(),
  setActiveState: { isPending: false, isError: false, error: null as unknown },
}))

vi.mock("@/modules/institutions/hooks/use-fee-contract", () => ({
  useFeeContract: () => mocks.read(),
  useSaveContractDraft: () => ({
    mutate: mocks.save,
    isPending: false,
    error: null,
  }),
  usePublishContract: () => ({
    mutate: mocks.publish,
    isPending: false,
    error: null,
  }),
  useSetFeeActive: () => ({
    mutate: mocks.setActive,
    ...mocks.setActiveState,
  }),
}))

import { FeesContractTab } from "./FeesContractTab"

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

const tab = () => (
  <FeesContractTab tenantId={7} school="University of Lagos" short="Unilag" />
)

const aFee = (over: Record<string, unknown> = {}) => ({
  feeTypeId: 1,
  appliesTo: {
    programId: null,
    programCategory: null,
    levelId: null,
    sessionId: null,
    studentType: null,
  },
  feeKey: "reg",
  name: "Registration fee",
  category: "ACCEPTANCE",
  isActive: true,
  revenueOwner: "SCHOOL",
  qverseSplitPct: null,
  landsWith: "QVERSE",
  destination: "QVERSE",
  inContract: true,
  commissionBps: 1000,
  raisedWhen: null,
  cadence: null,
  gate: null,
  dueDays: null,
  pricingMode: "flat",
  amountMinor: 2500000,
  rules: [],
  late: {
    on: false,
    graceDays: 0,
    mode: "flat_minor",
    value: 0,
    capMinor: 0,
    waivable: true,
  },
  remitCadence: "monthly",
  remitApplies: true,
  refundPolicy: "none",
  refundDays: 14,
  refundHasAWindow: false,
  invoiceGrouping: "own",
  allowsWaivers: true,
  allowsCodes: false,
  allowsInstalments: false,
  family: "reg",
  familyLabel: "Registration fee",
  ...over,
})

const aCard = (over: Record<string, unknown> = {}) => ({
  liveVersion: 0,
  hasEverPublished: false,
  draftSavedAt: null,
  versions: [],
  checklist: { canPublish: true, blocks: [], warns: [], informs: [] },
  live: { format: 2, fees: [aFee()] },
  hasUnpublishedChanges: true,
  scopes: {
    program: { "14": "Medicine" },
    level: { "3": "300 Level" },
    session: { "7": "2029/2030" },
    programCategory: { DEGREE: "Degree" },
    studentType: {},
  },
  ...over,
})

const loaded = (card: Record<string, unknown>) => ({
  data: card,
  isLoading: false,
  error: null,
})

beforeEach(() => {
  mocks.read.mockReset()
  mocks.save.mockReset()
  mocks.publish.mockReset()
  mocks.setActive.mockReset()
  mocks.setActiveState.isPending = false
  mocks.setActiveState.isError = false
  mocks.setActiveState.error = null
})

describe("the per-row on/off knob", () => {
  const knobs = () =>
    Array.from(host?.querySelectorAll('[role="switch"]') ?? [])

  /**
   * THE KNOB THIS LIST'S HEADING HAS ALWAYS PROMISED. "Switch on what Qverse
   * collects for {short}" — and until now nothing here could, so the console
   * could author a fee and never activate it. Since B133 §2 seeds every new
   * school three INACTIVE rows, that was the state it met first.
   */
  it("stands one switch per fee, reading its state", () => {
    mocks.read.mockReturnValue(
      loaded(
        aCard({
          live: {
            format: 2,
            fees: [
              {
                feeTypeId: 1,
                name: "Registration fee",
                isActive: false,
                inContract: true,
                appliesTo: {},
                familyLabel: "Registration fee",
              },
              {
                feeTypeId: 2,
                name: "Access fee",
                isActive: true,
                inContract: true,
                appliesTo: {},
                familyLabel: "Access fee",
              },
            ],
          },
        })
      )
    )
    mount(tab())

    const [off, on] = knobs()

    expect(knobs()).toHaveLength(2)
    expect(off?.getAttribute("aria-checked")).toBe("false")
    expect(on?.getAttribute("aria-checked")).toBe("true")
  })

  /**
   * A `role="switch"` AND NOT A STYLED DIV, which is what the canvas draws.
   * The row beside it is already a real button for the same reason: a canvas
   * has no keyboard and this surface does.
   */
  it("names what each switch would do, for a screen reader", () => {
    mocks.read.mockReturnValue(
      loaded(
        aCard({
          live: {
            format: 2,
            fees: [
              {
                feeTypeId: 1,
                name: "Registration fee",
                isActive: false,
                inContract: true,
                appliesTo: {},
                familyLabel: "Registration fee",
              },
            ],
          },
        })
      )
    )
    mount(tab())

    expect(knobs()[0]?.getAttribute("aria-label")).toBe(
      "Switch on Registration fee"
    )
  })

  /**
   * BOTH DIRECTIONS, AND THAT IS THE POINT OF THE PAIR.
   *
   * A single OFF fee cannot discriminate: `active: !fee.isActive` and a
   * hard-coded `active: true` both send true for it, so the test would pass on
   * a knob that could only ever switch things ON. The second fee is ON and
   * must send false.
   */
  it("sends the fee and the direction it is being moved, both ways", () => {
    mocks.read.mockReturnValue(
      loaded(
        aCard({
          live: {
            format: 2,
            fees: [
              {
                feeTypeId: 42,
                name: "Registration fee",
                isActive: false,
                inContract: true,
                appliesTo: {},
                familyLabel: "Registration fee",
              },
              {
                feeTypeId: 43,
                name: "Access fee",
                isActive: true,
                inContract: true,
                appliesTo: {},
                familyLabel: "Access fee",
              },
            ],
          },
        })
      )
    )
    mount(tab())

    act(() => {
      ;(knobs()[0] as HTMLButtonElement).click()
    })

    expect(mocks.setActive).toHaveBeenLastCalledWith({
      feeTypeId: 42,
      active: true,
    })

    act(() => {
      ;(knobs()[1] as HTMLButtonElement).click()
    })

    expect(mocks.setActive).toHaveBeenLastCalledWith({
      feeTypeId: 43,
      active: false,
    })
  })

  /**
   * THE SERVER'S OWN SENTENCE, NOT A LOCAL GUESS. Activation is refused for an
   * unpriced fee (FEE_ACTIVATION_NOT_PRICED), and since B133 §2 that is the
   * state the console meets first — so the refusal has to be legible rather
   * than silent. The rule is NOT re-derived here: a second copy of it on the
   * client is a second answer that can disagree.
   */
  it("shows the server's words when a switch is refused", () => {
    mocks.setActiveState.isError = true
    mocks.setActiveState.error = {
      response: {
        data: {
          message:
            "This fee has no amount, so activating it would raise nothing.",
        },
      },
    }
    mocks.read.mockReturnValue(
      loaded(
        aCard({
          live: {
            format: 2,
            fees: [
              {
                feeTypeId: 1,
                name: "Registration fee",
                isActive: false,
                inContract: true,
                appliesTo: {},
                familyLabel: "Registration fee",
              },
            ],
          },
        })
      )
    )
    mount(tab())

    expect(text()).toContain("activating it would raise nothing")
  })
})

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  host = null
  root = null
})

describe("the status pill", () => {
  it("reads DRAFT before anything is published", () => {
    mocks.read.mockReturnValue(loaded(aCard()))
    mount(tab())

    expect(text()).toContain("DRAFT · NOT PUBLISHED")
  })

  /**
   * THE STATE THAT COSTS MONEY. v2 is live and the draft has moved; the pill
   * must say so. Asserted as both "says unpublished" and "does NOT say
   * V2 PUBLISHED", because the wrong string is the whole hazard.
   */
  it("warns when a live version has unpublished changes", () => {
    mocks.read.mockReturnValue(
      loaded(
        aCard({
          liveVersion: 2,
          hasEverPublished: true,
          hasUnpublishedChanges: true,
        })
      )
    )
    mount(tab())

    expect(text()).toContain("V2 LIVE · CHANGES UNPUBLISHED")
    expect(text()).not.toContain("V2 PUBLISHED")
  })

  it("says published when the draft matches the live version", () => {
    mocks.read.mockReturnValue(
      loaded(
        aCard({
          liveVersion: 2,
          hasEverPublished: true,
          hasUnpublishedChanges: false,
        })
      )
    )
    mount(tab())

    expect(text()).toContain("V2 PUBLISHED")
  })
})

describe("publishing", () => {
  const publishButton = () =>
    Array.from(host?.querySelectorAll("button") ?? []).find((b) =>
      (b.textContent ?? "").startsWith("Publish")
    )

  it("names the next version on the button", () => {
    mocks.read.mockReturnValue(
      loaded(aCard({ liveVersion: 2, hasUnpublishedChanges: true }))
    )
    mount(tab())

    expect(publishButton()?.textContent).toBe("Publish v3")
  })

  it("publishes when pressed", () => {
    mocks.read.mockReturnValue(loaded(aCard()))
    mount(tab())

    act(() => publishButton()?.click())

    expect(mocks.publish).toHaveBeenCalledTimes(1)
  })

  /**
   * A blocked checklist disables the button AND says why. Either alone is
   * half an answer: a disabled button with no sentence is a dead end, and a
   * sentence beside a live button sends the operator into a refusal.
   */
  it("refuses to publish a blocked checklist, and says why", () => {
    mocks.read.mockReturnValue(
      loaded(
        aCard({
          checklist: {
            canPublish: false,
            blocks: [
              { code: "FEE_HAS_NO_AMOUNT", context: { name: "Tuition" } },
            ],
            warns: [],
            informs: [],
          },
        })
      )
    )
    mount(tab())

    expect(publishButton()?.disabled).toBe(true)
    expect(text()).toContain("Fix the items marked ✕ first")

    act(() => publishButton()?.click())
    expect(mocks.publish).not.toHaveBeenCalled()
  })

  it("refuses an unchanged contract, naming the version", () => {
    mocks.read.mockReturnValue(
      loaded(
        aCard({
          liveVersion: 2,
          hasEverPublished: true,
          hasUnpublishedChanges: false,
        })
      )
    )
    mount(tab())

    expect(publishButton()?.disabled).toBe(true)
    expect(text()).toContain("Nothing changed since v2")
  })

  it("saves the draft when Save draft is pressed", () => {
    mocks.read.mockReturnValue(loaded(aCard()))
    mount(tab())

    const save = Array.from(host?.querySelectorAll("button") ?? []).find(
      (b) => b.textContent === "Save draft"
    )
    act(() => save?.click())

    expect(mocks.save).toHaveBeenCalledTimes(1)
  })
})

describe("the fee list", () => {
  it("draws a fee with its tag and its price", () => {
    mocks.read.mockReturnValue(loaded(aCard()))
    mount(tab())

    expect(text()).toContain("Registration fee")
    expect(text()).toContain("UNILAG")
    expect(text()).toContain("₦25,000")
    expect(text()).toContain("In the contract")
  })

  it("marks a switched-off fee as not collected rather than pricing it", () => {
    mocks.read.mockReturnValue(
      loaded(aCard({ live: { format: 2, fees: [aFee({ isActive: false })] } }))
    )
    mount(tab())

    expect(text()).toContain("OFF")
    expect(text()).toContain("Not collected for Unilag")
    expect(text()).not.toContain("₦25,000")
  })

  it("tags a Qverse-owned fee as Qverse, not as the school", () => {
    mocks.read.mockReturnValue(
      loaded(
        aCard({ live: { format: 2, fees: [aFee({ revenueOwner: "QVERSE" })] } })
      )
    )
    mount(tab())

    expect(text()).toContain("QVERSE")
  })

  /**
   * THE REASON `appliesTo` WAS ADDED TO THE SNAPSHOT. Two rows of one family
   * differ only in scope, so both have to be on screen distinguishably —
   * before this they drew identically.
   */
  it("tells two rows of one family apart by their scope", () => {
    mocks.read.mockReturnValue(
      loaded(
        aCard({
          live: {
            format: 2,
            fees: [
              aFee({
                feeTypeId: 1,
                name: "Tuition A",
                appliesTo: {
                  programId: 14,
                  programCategory: null,
                  levelId: null,
                  sessionId: null,
                  studentType: null,
                },
              }),
              aFee({
                feeTypeId: 2,
                name: "Tuition B",
                appliesTo: {
                  programId: null,
                  programCategory: null,
                  levelId: 3,
                  sessionId: null,
                  studentType: null,
                },
              }),
            ],
          },
        })
      )
    )
    mount(tab())

    expect(text()).toContain("Applies to Medicine")
    expect(text()).toContain("Applies to 300 Level")
  })

  it("says so when the contract has no fees at all", () => {
    mocks.read.mockReturnValue(loaded(aCard({ live: { format: 2, fees: [] } })))
    mount(tab())

    expect(text()).toContain("No fees on this contract yet.")
  })
})

describe("versions and the checklist", () => {
  it("says nothing is published before the first version", () => {
    mocks.read.mockReturnValue(loaded(aCard()))
    mount(tab())

    expect(text()).toContain("Nothing published yet.")
  })

  it("marks the live version and admits the draft has moved past it", () => {
    mocks.read.mockReturnValue(
      loaded(
        aCard({
          liveVersion: 2,
          hasEverPublished: true,
          hasUnpublishedChanges: true,
          versions: [
            {
              id: 9,
              version: 2,
              publishedAt: "2026-01-14T09:12:00.000Z",
              publishedBy: "A. Rivera",
              feesOn: 3,
              isLive: true,
              snapshotFormat: 2,
            },
          ],
        })
      )
    )
    mount(tab())

    expect(text()).toContain("LIVE")
    expect(text()).toContain("Published 14 Jan 2026 · A. Rivera")
    expect(text()).toContain("draft has unpublished changes")
  })

  it("says nothing to fix on a clean checklist", () => {
    mocks.read.mockReturnValue(loaded(aCard()))
    mount(tab())

    expect(text()).toContain("✓ Nothing to fix.")
  })

  /** A publishable contract with warnings is NOT "nothing to fix". */
  it("shows warnings even when the contract can publish", () => {
    mocks.read.mockReturnValue(
      loaded(
        aCard({
          checklist: {
            canPublish: true,
            blocks: [],
            warns: [{ code: "FEE_IS_FREE", context: { name: "ID card" } }],
            informs: [],
          },
        })
      )
    )
    mount(tab())

    expect(text()).toContain("ID card is free (₦0)")
    expect(text()).not.toContain("Nothing to fix")
  })

  it("names the school in the sentences that are about the school", () => {
    mocks.read.mockReturnValue(
      loaded(
        aCard({
          checklist: {
            canPublish: true,
            blocks: [],
            warns: [],
            informs: [{ code: "NO_ACCESS_FEE", context: {} }],
          },
        })
      )
    )
    mount(tab())

    expect(text()).toContain("Unilag's students get LMS access")
  })
})

describe("the header line", () => {
  it("names the parties and says the draft is unsaved", () => {
    mocks.read.mockReturnValue(loaded(aCard()))
    mount(tab())

    expect(text()).toContain(
      "Contract between Qverse Technologies and University of Lagos"
    )
    expect(text()).toContain("not saved yet")
  })

  /**
   * The canvas also prints "effective from the 2026/2027 session" (:583),
   * hardcoded. `fee_contracts` holds no session, so printing one would invent
   * a contract term on the surface where a term is the whole point. Deferred,
   * and pinned here so it is not quietly added back from the canvas.
   */
  it("does not print an effective session the contract does not record", () => {
    mocks.read.mockReturnValue(loaded(aCard()))
    mount(tab())

    expect(text()).not.toContain("effective from")
  })
})

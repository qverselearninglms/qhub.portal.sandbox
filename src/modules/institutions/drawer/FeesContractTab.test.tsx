// @vitest-environment happy-dom
import { readFileSync } from "node:fs"
import path from "node:path"

import { act, type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The component's source, comments stripped, for the two things a mounted
 * render cannot show: a timer this suite does not drive, and a teardown that
 * only runs when the tree goes away.
 */
const CODE = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/institutions/drawer/FeesContractTab.tsx"
  ),
  "utf8"
)
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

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
  addFee: vi.fn(),
  addFeeState: { isPending: false, isError: false, error: null as unknown },
  removeFee: vi.fn(),
  removeFeeState: { isPending: false, isError: false, error: null as unknown },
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
  useAddContractFee: () => ({
    mutate: mocks.addFee,
    ...mocks.addFeeState,
  }),
  useRemoveContractFee: () => ({
    mutate: mocks.removeFee,
    ...mocks.removeFeeState,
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
  partMinBps: 5000,
  // §5b — FORMAT 4. `full` is what the API defaults an unset fee to, so a
  // fixture that left these out would be testing a shape the wire never
  // sends.
  extraYear: "full",
  extraYearAmountMinor: 0,
  extraYearPerUnitHonoured: true,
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
  mocks.addFee.mockReset()
  mocks.addFeeState.isPending = false
  mocks.addFeeState.isError = false
  mocks.addFeeState.error = null
  mocks.removeFee.mockReset()
  mocks.removeFeeState.isPending = false
  mocks.removeFeeState.isError = false
  mocks.removeFeeState.error = null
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

    /*
     * THE WHOLE SENTENCE, because B165 §11 ADDED the second clause and a
     * substring assertion on the first one passes either way — which is how
     * an added clause goes missing. "Authored, keep it" was the ruling: the
     * canvas draws no empty arm for this list, so the ruling is the drawing.
     */
    expect(text()).toContain(
      "No fees on this contract yet. Add one with + Add another fee."
    )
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

/* ──────── "+ Add another fee", and the ✕ that is the family rule ──────── */

/**
 * ===================================================================
 * THE TWO DRAWN WRITES THIS PANE HAD NO CONTROL FOR
 * ===================================================================
 * `Fee Contract Setup.dc.html` draws a dashed "+ Add another fee" with a
 * caption under it (:96-97) and a per-row ✕ (:85). Neither shipped — and
 * EVERYTHING UNDER THEM already existed with no caller: the endpoints
 * (`POST`/`DELETE …/fee-contract/fees`), the service methods (`addFee`,
 * `removeFee`) and the hooks (`useAddContractFee`, `useRemoveContractFee`).
 * So the contract could be authored by curl and not by the screen that is
 * for authoring it.
 */
describe("adding a fee", () => {
  const addButton = () =>
    Array.from(host?.querySelectorAll("button") ?? []).find(
      (b) => b.textContent === "+ Add another fee"
    ) as HTMLButtonElement | undefined

  it("draws the control and its caption as the canvas writes them", () => {
    mocks.read.mockReturnValue(loaded(aCard()))
    mount(tab())

    expect(addButton()).toBeTruthy()
    expect(text()).toContain(
      "For anything else the contract names — acceptance, ID card, convocation."
    )
    /*
     * The dashed accent border is the drawing (:96), not a house button —
     * asserted in PARTS because jsdom splits a `border` shorthand that holds
     * a custom property into `border-width/style/color` all set to the
     * variable. The browser resolves it correctly; this is the test
     * environment's parse, and the two parts still fail on a solid border or
     * a different token.
     */
    const style = addButton()?.getAttribute("style") ?? ""

    expect(style).toContain("dashed")
    expect(style).toContain("var(--accent-brd)")
  })

  /**
   * THE CANVAS'S OWN DEFAULTS (`addFee` :605 over `mk` :389), and the two
   * that are NOT the canvas's are the ones to watch: `category: "OTHER"`
   * because the three session-scoped categories would make `sessionId`
   * required, and NO `feeKey` because the API's is `Rule::in(FeeFamilies::
   * ALL)` and a generated one would 422.
   */
  it("sends the drawn defaults, and no family key", () => {
    mocks.read.mockReturnValue(loaded(aCard()))
    mount(tab())

    act(() => addButton()?.click())

    expect(mocks.addFee).toHaveBeenCalledTimes(1)

    const [body] = mocks.addFee.mock.calls[0] as [Record<string, unknown>]

    expect(body).toEqual({
      name: "New fee",
      category: "OTHER",
      amount: 0,
      trigger: "bursary",
      cadence: "once",
    })
    expect("feeKey" in body).toBe(false)
  })

  it("says so in the server's own words when the write is refused", () => {
    mocks.read.mockReturnValue(loaded(aCard()))
    mocks.addFeeState.isError = true
    mocks.addFeeState.error = {
      response: {
        data: {
          message:
            "This institution already has a fee with that name and category for the same programme type, session and currency.",
        },
      },
    }
    mount(tab())

    // The server's sentence, not "That fee could not be added." — on this
    // pane the refusal is always more specific than anything written here.
    expect(text()).toContain("already has a fee with that name")
  })
})

describe("the per-row ✕, which is the family rule", () => {
  const crosses = () =>
    Array.from(host?.querySelectorAll("button") ?? []).filter(
      (b) => b.getAttribute("title") === "Remove this fee"
    )

  /**
   * ===================================================================
   * THE DISCRIMINATING CASE, AND IT IS WHY THIS GUARD EXISTS
   * ===================================================================
   * `TenantFeeDraftService::delete()` validates NOTHING about families. It
   * writes the trail, deletes the row, and lets the database refuse only
   * where an invoice was raised. So on a sole-member reg/acc/tui row, hiding
   * this control is the WHOLE of B133 §2's immutable-key rule as far as any
   * surface is concerned — offer it and an operator can take Registration
   * off a school's contract and the server will agree.
   */
  it("is withheld from a fee that is the only member of its family", () => {
    mocks.read.mockReturnValue(
      loaded(aCard({ live: { format: 2, fees: [aFee({ feeKey: "reg" })] } }))
    )
    mount(tab())

    expect(crosses()).toHaveLength(0)
  })

  it("is offered on a custom fee, which has no family at all", () => {
    mocks.read.mockReturnValue(
      loaded(
        aCard({
          live: {
            format: 2,
            fees: [aFee({ feeTypeId: 9, feeKey: null, name: "ID card" })],
          },
        })
      )
    )
    mount(tab())

    expect(crosses()).toHaveLength(1)
  })

  it("is offered on a family fee once a sibling shares the key", () => {
    // Two rows of one family: either can go, and one is left behind.
    mocks.read.mockReturnValue(
      loaded(
        aCard({
          live: {
            format: 2,
            fees: [
              aFee({ feeTypeId: 1, feeKey: "tui", name: "Tuition" }),
              aFee({
                feeTypeId: 2,
                feeKey: "tui",
                name: "Tuition · part-time",
              }),
            ],
          },
        })
      )
    )
    mount(tab())

    expect(crosses()).toHaveLength(2)
  })

  /*
   * ===================================================================
   * B165 §9 — CONFIRM BEFORE REMOVE, NO UNDO
   * ===================================================================
   * This case used to assert that the ✕ removed the fee on its own press. It
   * did, and that is exactly what §9 answers: "Confirm before remove, no
   * Undo." So the assertion moved rather than being deleted — the ✕ now ASKS,
   * and the second press is the red Remove inside the drawn toast.
   *
   * The drawn mechanism is a TOAST and not a dialog, which is why it can time
   * out at 6 s (Fee Contract Setup.dc.html:402-408); `useConfirm()` next door
   * on the accounts card cannot, and B134 §1 drew a dialog there.
   */
  const toastVerb = () =>
    Array.from(host?.querySelectorAll("button") ?? []).find(
      (b) => b.textContent === "Remove" && b.getAttribute("title") === null
    ) as HTMLButtonElement | undefined

  const oneRemovable = () =>
    loaded(
      aCard({
        live: {
          format: 2,
          fees: [aFee({ feeTypeId: 42, feeKey: null, name: "ID card" })],
        },
      })
    )

  it("asks before it removes, in the drawn words", () => {
    mocks.read.mockReturnValue(oneRemovable())
    mount(tab())

    act(() => (crosses()[0] as HTMLButtonElement).click())

    // Curly double quotes around the name and a STRAIGHT apostrophe in
    // "can't", which is what the canvas types.
    expect(text()).toContain(
      "Remove \u201cID card\u201d? This can't be undone."
    )
    expect(mocks.removeFee).not.toHaveBeenCalled()
  })

  it("removes it on the second press, from inside the toast", () => {
    mocks.read.mockReturnValue(oneRemovable())
    mount(tab())

    act(() => (crosses()[0] as HTMLButtonElement).click())
    act(() => toastVerb()?.click())

    expect(mocks.removeFee).toHaveBeenCalledTimes(1)
    expect(mocks.removeFee.mock.calls[0]?.[0]).toBe(42)
  })

  it("says it is gone only once the write succeeded", () => {
    mocks.read.mockReturnValue(oneRemovable())
    // The real hook refreshes on success; here the mock has to invoke the
    // callback the component passes, or the notice could never be asserted.
    mocks.removeFee.mockImplementation(
      (_id: number, opts?: { onSuccess?: () => void }) => opts?.onSuccess?.()
    )
    mount(tab())

    act(() => (crosses()[0] as HTMLButtonElement).click())
    act(() => toastVerb()?.click())

    expect(text()).toContain("\u201cID card\u201d removed")
    // And the confirm is gone with it, so the toast cannot be pressed twice.
    expect(toastVerb()).toBeUndefined()
  })

  it("draws the toast where the canvas draws it", () => {
    mocks.read.mockReturnValue(oneRemovable())
    mount(tab())

    act(() => (crosses()[0] as HTMLButtonElement).click())

    const toast = Array.from(host?.querySelectorAll("div") ?? []).find(
      (d) => d.getAttribute("role") === "status"
    )
    const style = toast?.getAttribute("style") ?? ""

    // MI's sibling canvas :352 — fixed, bottom-centre, on the pop shadow.
    expect(style).toContain("position: fixed")
    expect(style).toContain("bottom: 28px")
    expect(style).toContain("var(--surface-solid)")
    expect(style).toContain("var(--shadow-pop)")
    // The verb is the drawn red, at the drawn weight.
    expect(toastVerb()?.getAttribute("style")).toContain("var(--neg)")
    expect(toastVerb()?.getAttribute("style")).toContain("font-weight: 600")
  })

  /*
   * ON A REFUSAL THE TOAST STAYS ON THE QUESTION. The canvas says the removed
   * sentence only after the row is gone (`removeNow`, :405-406). A confirm
   * that announced success on a write the server rejected would be worse than
   * no confirm — and the server does refuse this one, where an invoice was
   * raised against the fee.
   */
  it("does not say it is gone when the write was refused", () => {
    mocks.read.mockReturnValue(oneRemovable())
    // The mutation errors: the callback the component passes is never invoked.
    mocks.removeFee.mockImplementation(() => undefined)
    mocks.removeFeeState.isError = true
    mocks.removeFeeState.error = {
      response: {
        data: { message: "An invoice was raised against that fee." },
      },
    }
    mount(tab())

    act(() => (crosses()[0] as HTMLButtonElement).click())
    act(() => toastVerb()?.click())

    expect(text()).not.toContain("removed")
    expect(text()).toContain(
      "Remove \u201cID card\u201d? This can't be undone."
    )
    expect(text()).toContain("An invoice was raised against that fee.")
  })

  it("reads its own timeout from the drawn value, and clears it on unmount", () => {
    // Timers are not driven here; what is pinned is that the component takes
    // the canvas's 6000ms rather than a number of its own, and that it tears
    // the timer down — a pane closed mid-confirm would otherwise set state on
    // an unmounted tree. `componentWillUnmount` does this in the canvas (:409).
    expect(CODE).toContain("REMOVE_FEE_CONFIRM_MS")
    /*
     * THE TEARDOWN SPECIFICALLY, and not a `clearTimeout` anywhere: the same
     * call sits inside `say()`, which clears the previous timer before
     * starting a new one. An assertion on the bare call PASSED with the whole
     * unmount effect deleted — it was reading the other occurrence, and the
     * mutation that proved it survived is why this reads the effect's shape.
     */
    expect(CODE).toMatch(/useEffect\(\s*\(\) => \(\) => \{/)
  })

  it("carries no Undo, because restoring a fee is not one write", () => {
    mocks.read.mockReturnValue(oneRemovable())
    mocks.removeFee.mockImplementation(
      (_id: number, opts?: { onSuccess?: () => void }) => opts?.onSuccess?.()
    )
    mount(tab())

    act(() => (crosses()[0] as HTMLButtonElement).click())
    act(() => toastVerb()?.click())

    // §9 is explicit: "Confirm before remove, no Undo." Three keys the editor
    // writes live only on the UPDATE validator, so restoring one fee is
    // create + patch + activation + N rule posts under a new id.
    expect(text()).not.toContain("Undo")
  })

  it("leaves room for itself so it cannot sit under the knob", () => {
    // The knob is laid over the row at right:12 and is 34 wide; the ✕ is 24
    // at right:54. Without the wider padding the row's text runs under both.
    mocks.read.mockReturnValue(
      loaded(
        aCard({
          live: {
            format: 2,
            fees: [aFee({ feeTypeId: 9, feeKey: null, name: "ID card" })],
          },
        })
      )
    )
    mount(tab())

    const row = Array.from(host?.querySelectorAll("button") ?? []).find((b) =>
      b.textContent?.includes("ID card")
    )

    expect(row?.getAttribute("style")).toContain("padding: 11px 84px 11px 12px")
  })

  it("says so in the server's own words when the delete is refused", () => {
    mocks.read.mockReturnValue(
      loaded(
        aCard({
          live: {
            format: 2,
            fees: [aFee({ feeTypeId: 9, feeKey: null, name: "ID card" })],
          },
        })
      )
    )
    mocks.removeFeeState.isError = true
    mocks.removeFeeState.error = {
      response: {
        data: { message: "An invoice was raised against that fee." },
      },
    }
    mount(tab())

    expect(text()).toContain("An invoice was raised against that fee.")
  })
})

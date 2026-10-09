import { describe, expect, it } from "vitest"

import {
  FEES_SUB,
  FEES_TITLE,
  LEVELS_LABEL,
  METHOD_LABEL,
  OFFER_HOURS,
  OFFER_HOURS_LABEL,
  PRIORITY_SUB,
  RESET_DEMO_LIFTED,
  SAVE_NOTICE,
  SAVE_REFUSAL,
  SETTINGS_DATES_EDITABLE,
  SETTINGS_FOOTER,
  feeRows,
  levelChips,
  levelsAccepted,
  methodChips,
  methodNote,
  offerHoursChips,
  priorityToggles,
  saveAvailable,
  settingsDateFields,
  settingsDirty,
  settingsDraft,
} from "@/modules/portal/data/accommodationSettings"

import type { CycleRow } from "@/services/accommodationApi"

/** Accommodation → Cycle & settings. */

const localIso = (y: number, m: number, d: number) =>
  new Date(y, m, d).toISOString()

const cycle: CycleRow = {
  id: 7,
  sessionId: 3,
  phase: "open",
  method: "priority",
  offerHours: 72,
  ballotSeed: 4127,
  eligibleLevels: {
    "100L": true,
    "200L": true,
    "300L": true,
    "400L": true,
    "500L": false,
  },
  priorityGroups: {
    medical: true,
    final: true,
    fresher: true,
    intl: true,
    sports: true,
    union: false,
  },
  appOpenAt: localIso(2026, 9, 1),
  appCloseAt: localIso(2026, 9, 17),
  allocDate: localIso(2026, 9, 19),
  checkinFrom: localIso(2026, 9, 26),
  checkinTo: localIso(2026, 10, 1),
  ranAt: null,
  autoOffersFreedBeds: false,
  refundPercent: 100,
  methodEditable: true,
}

describe("the Dates card (acCfg.fields, js:469)", () => {
  it("is the four drawn labels in the drawn order", () => {
    expect(settingsDateFields(cycle).map((f) => f.label)).toEqual([
      "Applications open",
      "Applications close",
      "Allocation runs",
      "Check-in window",
    ])
  })

  it("fills each from the server's own instants, the window as one range", () => {
    expect(settingsDateFields(cycle).map((f) => f.value)).toEqual([
      "1 Oct 2026",
      "17 Oct 2026",
      "19 Oct 2026",
      "26 Oct – 1 Nov 2026",
    ])
  })

  /*
   * The drawn inputs are free-text PROSE; the endpoint wants five ISO
   * instants, with the check-in window split in two. Parsing prose into two
   * instants, and picking a date widget, are both Design decisions — so the
   * drawn inputs stay drawn and inert until one is made.
   */
  it("is not editable, pending a ruling on the date control", () => {
    expect(SETTINGS_DATES_EDITABLE).toBe(false)
  })
})

describe("the draft and its dirty flag", () => {
  it("starts from the cycle as the server holds it", () => {
    expect(settingsDraft(cycle)).toEqual({
      offerHours: 72,
      method: "priority",
      eligibleLevels: cycle.eligibleLevels,
      priorityGroups: cycle.priorityGroups,
    })
  })

  it("is clean until something moves", () => {
    expect(settingsDirty(cycle, settingsDraft(cycle))).toBe(false)
    expect(
      settingsDirty(cycle, { ...settingsDraft(cycle), offerHours: 48 })
    ).toBe(true)
    expect(
      settingsDirty(cycle, {
        ...settingsDraft(cycle),
        eligibleLevels: { ...cycle.eligibleLevels, "500L": true },
      })
    ).toBe(true)
  })

  it("copies the maps rather than sharing them with the cycle", () => {
    const draft = settingsDraft(cycle)
    draft.eligibleLevels["500L"] = true

    expect(cycle.eligibleLevels["500L"]).toBe(false)
  })
})

describe("the offers & allocation card (js:470)", () => {
  it("is the drawn label and the API's own three offer windows", () => {
    expect(OFFER_HOURS_LABEL).toBe(
      "Time to pay after an offer — unpaid offers lapse and go to the waitlist"
    )
    expect(OFFER_HOURS).toEqual([24, 48, 72])
    expect(offerHoursChips(settingsDraft(cycle)).map((c) => c.label)).toEqual([
      "24 hours",
      "48 hours",
      "72 hours",
    ])
    expect(
      offerHoursChips(settingsDraft(cycle)).find((c) => c.key === "72")?.weight
    ).toBe(600)
  })

  it("is the drawn label and the two drawn methods", () => {
    expect(METHOD_LABEL).toBe("Allocation method")
    expect(methodChips(settingsDraft(cycle)).map((c) => c.label)).toEqual([
      "Priority groups, then ballot",
      "First come, first served",
    ])
    expect(methodChips(settingsDraft(cycle)).map((c) => c.key)).toEqual([
      "priority",
      "fcfs",
    ])
  })

  it("notes the method in each of the three drawn variants", () => {
    expect(methodNote(cycle, settingsDraft(cycle))).toBe(
      "Verified priority groups first, in the order below; everyone else by a seeded ballot anyone can re-run and check."
    )
    expect(methodNote(cycle, { ...settingsDraft(cycle), method: "fcfs" })).toBe(
      "Earliest application first. Priority claims are ignored."
    )
  })

  /*
   * The lock is the SERVER'S `methodEditable`, which adds `draft` to the
   * canvas's two editable phases.
   */
  it("locks the note on the server's own methodEditable", () => {
    expect(
      methodNote({ ...cycle, methodEditable: false }, settingsDraft(cycle))
    ).toBe("Locked — the allocation has already run this cycle.")
  })

  it("drives the level chips off the institution's own levels", () => {
    expect(LEVELS_LABEL).toBe("Eligible levels")
    expect(levelChips(settingsDraft(cycle)).map((c) => c.label)).toEqual([
      "100L",
      "200L",
      "300L",
      "400L",
      "500L",
    ])
    expect(
      levelChips(settingsDraft(cycle)).find((c) => c.key === "500L")?.weight
    ).toBe(500)
  })

  it("holds the chip set for a level vocabulary the canvas never drew", () => {
    const sixHundred = {
      ...settingsDraft(cycle),
      eligibleLevels: { "100L": true, "600L": true, "Pre-degree": false },
    }

    expect(levelChips(sixHundred).map((c) => c.label)).toEqual([
      "100L",
      "600L",
      "Pre-degree",
    ])
  })

  it("refuses a save with no eligible level, in the drawn words", () => {
    expect(levelsAccepted(settingsDraft(cycle))).toBe(true)
    expect(
      levelsAccepted({
        ...settingsDraft(cycle),
        eligibleLevels: { "100L": false },
      })
    ).toBe(false)
    expect(SAVE_REFUSAL).toBe("Pick at least one eligible level")
  })
})

describe("the priority groups card (acCfg.prio, js:474)", () => {
  it("is the drawn sub and the six drawn rows in the drawn order", () => {
    expect(PRIORITY_SUB).toBe(
      "Allocated first, in this order, when the method is priority · claims that need a document are verified by the registry"
    )
    expect(priorityToggles(settingsDraft(cycle)).map((p) => p.label)).toEqual([
      "Medical or disability",
      "Final year",
      "Fresher",
      "International student",
      "University sports team",
      "Student union executive",
    ])
  })

  it("reads each toggle off the cycle, knob and all", () => {
    const rows = priorityToggles(settingsDraft(cycle))

    expect(rows[0]).toMatchObject({
      on: true,
      kbg: "var(--accent)",
      kx: "18px",
    })
    expect(rows[5]).toMatchObject({
      on: false,
      kbg: "var(--line-strong)",
      kx: "2px",
    })
  })
})

describe("the hostel fees card (acCfg.fees, js:475)", () => {
  it("is the drawn title, sub and three labels in the API's own order", () => {
    expect(FEES_TITLE).toBe("Hostel fees · per session")
    expect(FEES_SUB).toBe(
      "Charged at offer acceptance · a change applies to offers sent from now on, never to paid beds"
    )
    expect(feeRows().map((f) => f.label)).toEqual([
      "Standard · 4 per room",
      "Standard · 2 per room",
      "En-suite · 2 per room",
    ])
    expect(feeRows().map((f) => f.roomType)).toEqual(["std4", "std2", "ens2"])
  })

  /*
   * THE BLOCKING GAP. `PUT /cycles/{cycle}` requires the whole fee map
   * (`fees` is required|min:1, each amountMinor an integer min:1) and NO READ
   * ON THE MODULE SERVES IT — cycleRow carries no `fees` key and hallRow
   * carries no price. A client cannot echo a map it cannot read, so there is
   * no amount to show and no save to send.
   */
  it("has no amount to show, because no read serves one", () => {
    expect(feeRows().every((f) => f.value === "")).toBe(true)
  })

  it("refuses the save for that reason, and says so in one predicate", () => {
    expect(saveAvailable()).toBe(false)
  })
})

describe("the footer", () => {
  it("is the drawn line and the drawn save toast", () => {
    expect(SETTINGS_FOOTER).toBe(
      "Nothing changes until you save. Saving is logged with your name."
    )
    expect(SAVE_NOTICE).toBe(
      "Cycle settings saved — fee changes apply to offers sent from now on"
    )
  })

  /*
   * "Reset demo data · canvas-only" says so in its own label and again in its
   * confirm. It clears a localStorage key with no counterpart in a tenant's
   * database.
   */
  it("does not lift the canvas-only reset", () => {
    expect(RESET_DEMO_LIFTED).toBe(false)
  })
})

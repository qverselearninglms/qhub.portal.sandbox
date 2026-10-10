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
  pickMethod,
  pickOfferHours,
  priorityToggles,
  settingsDateFields,
  settingsDirty,
  settingsDraft,
  settingsSaveRequest,
  toggleLevel,
  togglePriority,
  typeFeeAmount,
} from "@/modules/portal/data/accommodationSettings"

import type { CycleFee, CycleWithFees } from "@/services/accommodationApi"

/** Accommodation → Cycle & settings. */

const localIso = (y: number, m: number, d: number) =>
  new Date(y, m, d).toISOString()

/** One row of the READ shape — a list, with the formatted amount on it. */
const fee = (
  roomType: string,
  minor: number,
  feeTypeId: number | null
): CycleFee => ({
  roomType,
  amount: { minor, display: "₦" + String(minor / 100) },
  bedsPerRoom: roomType === "std4" ? 4 : 2,
  label: roomType,
  feeTypeId,
  billable: feeTypeId !== null,
})

const cycle: CycleWithFees = {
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
  // Ordered by room type, as the read serves them — which is NOT the drawn
  // order of the three rows.
  fees: [
    fee("ens2", 18_000_000, 31),
    fee("std2", 14_000_000, 30),
    fee("std4", 12_000_000, 29),
  ],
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
      fees: {
        ens2: {
          amount: "180000",
          feeTypeId: 31,
          seeded: "180000",
          edited: false,
        },
        std2: {
          amount: "140000",
          feeTypeId: 30,
          seeded: "140000",
          edited: false,
        },
        std4: {
          amount: "120000",
          feeTypeId: 29,
          seeded: "120000",
          edited: false,
        },
      },
    })
  })

  /*
   * `roomTypeFeeFor()` reads `<= 0` as "not priced", so a row carrying one is
   * a room type with no price and the box has to be empty: "0" in it would
   * draw a price the cycle does not have, and would be saved back as one.
   */
  it("seeds an empty box for a row the API reads as unpriced", () => {
    const unpriced = { ...cycle, fees: [fee("std4", 0, 29)] }

    expect(settingsDraft(unpriced).fees.std4.amount).toBe("")
    // And the same digits are what an edit is measured against, so typing a
    // price into an unpriced box is a move and clearing it again is not.
    expect(settingsDraft(unpriced).fees.std4.seeded).toBe("")
  })

  /*
   * THE ONE PATH TO `settingsFeeMap`'s FALLBACK: an unedited draft row with no
   * served amount. Only a room type the read did not price can be one, and only
   * by being typed into and cleared again.
   */
  it("drops a room type the read never priced, typed into and cleared", () => {
    const onlyStd4 = { ...cycle, fees: [fee("std4", 12_000_000, 29)] }
    const typed = typeFeeAmount(settingsDraft(onlyStd4), "ens2", "180000")
    const cleared = typeFeeAmount(typed, "ens2", "")

    expect(cleared.fees.ens2.edited).toBe(false)
    expect(Object.keys(settingsSaveRequest(onlyStd4, cleared).fees)).toEqual([
      "std4",
    ])
    expect(settingsDirty(onlyStd4, cleared)).toBe(false)
  })

  it("is clean on a freshly-read cycle", () => {
    expect(settingsDirty(cycle, settingsDraft(cycle))).toBe(false)
  })

  /*
   * ONE EDIT PER CONTROL TYPE, because the dirty flag is what puts Discard on
   * screen and what makes Save available: a control whose change the flag
   * cannot see is a change the officer cannot save.
   */
  it("is dirty after one edit, whichever control made it", () => {
    const clean = settingsDraft(cycle)

    for (const [control, draft] of [
      ["offer hours", pickOfferHours(clean, "48")],
      ["method", pickMethod(clean, "fcfs")],
      ["eligible level", toggleLevel(clean, "500L")],
      ["priority group", togglePriority(clean, "union")],
      ["fee amount", typeFeeAmount(clean, "std4", "130000")],
    ] as const) {
      expect(settingsDirty(cycle, draft), control).toBe(true)
    }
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

  /*
   * `offer_hours` is guarded on the model AND by a CHECK constraint on the
   * table, and the figure is multiplied into every offer's deadline.
   */
  it("takes one of the three offer windows and no other number", () => {
    expect(pickOfferHours(settingsDraft(cycle), "48").offerHours).toBe(48)
    expect(pickOfferHours(settingsDraft(cycle), "9999").offerHours).toBe(72)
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

  it("takes one of the two methods the endpoint accepts and no other", () => {
    expect(pickMethod(settingsDraft(cycle), "fcfs").method).toBe("fcfs")
    expect(pickMethod(settingsDraft(cycle), "ballot").method).toBe("priority")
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

  /*
   * The endpoint refuses an unknown level BY NAME against the institution's
   * own `levels` table, and the chips are built from the map, so a key that is
   * not in it cannot have been clicked.
   */
  it("turns a level the map names on and off, and adds no new one", () => {
    const on = toggleLevel(settingsDraft(cycle), "500L")

    expect(on.eligibleLevels["500L"]).toBe(true)
    expect(toggleLevel(on, "500L").eligibleLevels["500L"]).toBe(false)
    expect(
      Object.keys(toggleLevel(settingsDraft(cycle), "600L").eligibleLevels)
    ).not.toContain("600L")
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

  /*
   * The six drawn types ARE `PriorityClaim::TIERS`, the key space the endpoint
   * validates against, so a group an older cycle's map never carried is one
   * that has never been switched on — and switching it on adds the key.
   */
  it("switches a group the cycle's map never carried on", () => {
    const sparse = { ...cycle, priorityGroups: { medical: true } }
    const added = togglePriority(settingsDraft(sparse), "sports")

    expect(added.priorityGroups.sports).toBe(true)
    expect(
      Object.keys(
        togglePriority(settingsDraft(sparse), "alumni").priorityGroups
      )
    ).not.toContain("alumni")
  })
})

describe("the hostel fees card (acCfg.fees, js:475)", () => {
  it("is the drawn title, sub and three labels in the API's own order", () => {
    expect(FEES_TITLE).toBe("Hostel fees · per session")
    expect(FEES_SUB).toBe(
      "Charged at offer acceptance · a change applies to offers sent from now on, never to paid beds"
    )
    expect(feeRows(settingsDraft(cycle)).map((f) => f.label)).toEqual([
      "Standard · 4 per room",
      "Standard · 2 per room",
      "En-suite · 2 per room",
    ])
    expect(feeRows(settingsDraft(cycle)).map((f) => f.roomType)).toEqual([
      "std4",
      "std2",
      "ens2",
    ])
  })

  /*
   * THE DRAWN ORDER IS NOT THE SERVED ORDER. The read is alphabetical by room
   * type (ens2, std2, std4) and the three rows are `Object.keys(RT)` (js:475),
   * so a row that took the fee at its own index would price every room type
   * wrongly.
   */
  it("shows each room type's own amount in whole naira, in the drawn order", () => {
    expect(feeRows(settingsDraft(cycle)).map((f) => f.value)).toEqual([
      "120000",
      "140000",
      "180000",
    ])
  })

  it("shows an empty box for a room type the cycle does not price", () => {
    const one = { ...cycle, fees: [fee("std4", 12_000_000, 29)] }

    expect(feeRows(settingsDraft(one)).map((f) => f.value)).toEqual([
      "120000",
      "",
      "",
    ])
  })

  /** The drawn box is digits, as the fee schedule's own editor filters it. */
  it("takes digits and nothing else", () => {
    const typed = typeFeeAmount(settingsDraft(cycle), "std4", "₦1 3o,000.50")

    expect(typed.fees.std4.amount).toBe("1300050")
  })

  it("keeps the served fee-type pointer, which no control draws", () => {
    const typed = typeFeeAmount(settingsDraft(cycle), "std4", "130000")

    expect(typed.fees.std4.feeTypeId).toBe(29)
  })
})

describe("what Save sends", () => {
  /*
   * THE SAVE REPLACES. A room type missing from `fees` is DELETED from the
   * cycle, so a save about the offer window has to carry every price the
   * cycle holds or it quietly unprices the room types nobody touched — and
   * every offer in their halls is then unbillable.
   */
  it("sends every room type the cycle prices, on a save about something else", () => {
    const draft = pickOfferHours(settingsDraft(cycle), "24")
    const body = settingsSaveRequest(cycle, draft)

    expect(body.offerHours).toBe(24)
    expect(body.fees).toEqual({
      std4: { amountMinor: 12_000_000, feeTypeId: 29 },
      std2: { amountMinor: 14_000_000, feeTypeId: 30 },
      ens2: { amountMinor: 18_000_000, feeTypeId: 31 },
    })
  })

  /*
   * `fees.*.amountMinor` is `min:1` because `roomTypeFeeFor()` reads `<= 0` as
   * "not priced": a zero would save a cycle that LOOKS priced and refuses
   * every offer in that room type's halls. Clearing a price is an omitted key.
   */
  it("leaves a cleared box's key out rather than sending a zero", () => {
    const cleared = typeFeeAmount(settingsDraft(cycle), "std2", "")
    const body = settingsSaveRequest(cycle, cleared)

    expect(Object.keys(body.fees)).toEqual(["ens2", "std4"])
    expect(JSON.stringify(body.fees)).not.toContain("std2")
    expect(JSON.stringify(body.fees)).not.toContain('"amountMinor":0')
  })

  /** Whole naira in the box, kobo in the column — the multiply happens once. */
  it("multiplies the box into minor units", () => {
    const typed = typeFeeAmount(settingsDraft(cycle), "std4", "130000")

    expect(settingsSaveRequest(cycle, typed).fees.std4.amountMinor).toBe(
      13_000_000
    )
  })

  /*
   * THE FIVE DATES ARE THE SERVER'S OWN INSTANTS. They are `present` on the
   * endpoint — the key goes out even when the value is null — and the drawn
   * boxes hold PROSE ("26 Oct – 1 Nov 2026"), which no parse turns back into
   * two instants. A save that read them out of the boxes would rewrite the
   * cycle's calendar on a save about something else.
   */
  it("echoes the cycle's own five instants, including a null one", () => {
    const noCheckout: CycleWithFees = { ...cycle, checkinTo: null }
    const body = settingsSaveRequest(noCheckout, settingsDraft(noCheckout))

    expect(body.appOpenAt).toBe(cycle.appOpenAt)
    expect(body.appCloseAt).toBe(cycle.appCloseAt)
    expect(body.allocDate).toBe(cycle.allocDate)
    expect(body.checkinFrom).toBe(cycle.checkinFrom)
    expect(body.checkinTo).toBe(null)

    // `present`, not `sometimes`: all five keys are on the body.
    for (const key of [
      "appOpenAt",
      "appCloseAt",
      "allocDate",
      "checkinFrom",
      "checkinTo",
    ])
      expect(Object.keys(body)).toContain(key)
  })

  /*
   * The discriminating check: the drawn boxes' own value is prose, and prose
   * is what a save that read them would carry.
   */
  it("carries no word of what the drawn date boxes show", () => {
    const body = JSON.stringify(
      settingsSaveRequest(cycle, settingsDraft(cycle))
    )

    for (const field of settingsDateFields(cycle))
      expect(body).not.toContain(field.value)
  })

  it("sends the rest of the form from the draft", () => {
    const draft = togglePriority(
      toggleLevel(pickMethod(settingsDraft(cycle), "fcfs"), "500L"),
      "union"
    )
    const body = settingsSaveRequest(cycle, draft)

    expect(body.method).toBe("fcfs")
    expect(body.eligibleLevels["500L"]).toBe(true)
    expect(body.priorityGroups.union).toBe(true)
  })
})

describe("a price the officer never opened", () => {
  /*
   * KOBO THE DRAWN BOX CANNOT SHOW. `amount_minor` is kobo and the box is
   * whole naira, so ₦120,000.50 draws as "120000" — and a save that read the
   * box back writes ₦120,000.00 over it. On a save about the offer window that
   * is 50 kobo written off a row nobody opened, which the endpoint cannot tell
   * from a deliberate re-price because the PUT replaces.
   */
  const withKobo: CycleWithFees = {
    ...cycle,
    fees: [fee("ens2", 18_000_099, 31), fee("std4", 12_000_050, 29)],
  }

  it("carries an untouched row's exact minor amount through a save about offer hours", () => {
    const draft = pickOfferHours(settingsDraft(withKobo), "24")
    const body = settingsSaveRequest(withKobo, draft)

    expect(body.offerHours).toBe(24)
    expect(body.fees.std4.amountMinor).toBe(12_000_050)
    expect(body.fees.ens2.amountMinor).toBe(18_000_099)
  })

  /*
   * THE DISCRIMINATING HALF: the exact amount is not simply the server's for
   * every row. A row the officer typed in sends what they typed, or the box
   * would be inert.
   */
  it("sends major*100 for the one row the officer did edit", () => {
    const typed = typeFeeAmount(settingsDraft(withKobo), "std4", "130000")
    const body = settingsSaveRequest(withKobo, typed)

    expect(body.fees.std4.amountMinor).toBe(13_000_000)
    // And the row beside it still keeps its kobo.
    expect(body.fees.ens2.amountMinor).toBe(18_000_099)
  })

  /*
   * Typing the box's own digits back into it IS a re-price — ₦120,000.50 to
   * ₦120,000.00 — and it is the officer's, made in the drawn box, not a
   * silent one on a save about something else.
   */
  it("treats retyping a kobo row's own digits as no edit at all", () => {
    /*
     * THE EXPECTATION HERE WAS THE OTHER WAY AROUND, and the reason it flipped
     * is a fact about the backend rather than a change of taste. This case used
     * to assert that clicking into a ₦120,000.50 box and retyping its own
     * "120000" is an edit, which sent 12_000_000 and wrote the ₦0.50 off a row
     * the officer did not mean to re-price.
     *
     * The capability that bought: an officer could deliberately round a
     * kobo-bearing price down to whole naira, since the drawn box cannot spell
     * kobo. It guards a state no shipped path can create —
     * `CycleController::saveRoomTypeFee()` is the ONLY writer of
     * `room_type_fees.amount_minor` and is reached only through this form,
     * whose every amount is `major * 100`. So the trade was a real loss on any
     * row that somehow carries kobo against a deliberate action on a row that
     * cannot exist.
     *
     * If a cycle ever does need a price this box cannot spell, that is a box
     * that can spell kobo, which is a drawn control nobody has drawn.
     */
    const retyped = typeFeeAmount(settingsDraft(withKobo), "std4", "120000")

    expect(settingsSaveRequest(withKobo, retyped).fees.std4.amountMinor).toBe(
      12_000_050
    )
    expect(settingsDirty(withKobo, retyped)).toBe(false)
  })

  it("is still the officer's own price once the digits actually move", () => {
    // The discriminating half: the comparison must not make the box inert.
    const moved = typeFeeAmount(settingsDraft(withKobo), "std4", "130000")

    expect(settingsSaveRequest(withKobo, moved).fees.std4.amountMinor).toBe(
      13_000_000
    )
    expect(settingsDirty(withKobo, moved)).toBe(true)
  })

  it("keeps a kobo row exact when another row is the one edited", () => {
    const other = typeFeeAmount(settingsDraft(withKobo), "ens2", "200000")
    const body = settingsSaveRequest(withKobo, other)

    expect(body.fees.std4.amountMinor).toBe(12_000_050)
    expect(body.fees.ens2.amountMinor).toBe(20_000_000)
  })

  it("counts a cleared kobo box as the edit it is, and drops the key", () => {
    // Clearing is a move from "120000" to "", so it is an edit; the key then
    // goes out because the API reads <= 0 as not priced.
    const cleared = typeFeeAmount(settingsDraft(withKobo), "std4", "")

    expect(
      Object.keys(settingsSaveRequest(withKobo, cleared).fees).sort()
    ).not.toContain("std4")
    expect(settingsDirty(withKobo, cleared)).toBe(true)
  })

  it("is not dirty on a freshly-read cycle whose prices carry kobo", () => {
    expect(settingsDirty(withKobo, settingsDraft(withKobo))).toBe(false)
  })
})

describe("what the dirty flag is a question about", () => {
  /*
   * THE DIRTY FLAG IS A QUESTION ABOUT THE REQUEST BODY. Typing into a room
   * type the cycle does not price adds a key to the draft and clearing the box
   * leaves it there, so a draft-object comparison reads a form nobody changed
   * as dirty — Discard on screen, Save offered, and a body byte-identical to
   * the one a clean form would send.
   */
  it("is clean after a box the cycle does not price is typed in and cleared", () => {
    const onlyStd4: CycleWithFees = {
      ...cycle,
      fees: [fee("std4", 12_000_000, 29)],
    }
    const clean = settingsDraft(onlyStd4)
    const roundTrip = typeFeeAmount(
      typeFeeAmount(clean, "ens2", "50000"),
      "ens2",
      ""
    )

    // The draft keeps the key — which is why the predicate cannot read it.
    expect(Object.keys(roundTrip.fees)).toContain("ens2")
    expect(JSON.stringify(settingsSaveRequest(onlyStd4, roundTrip))).toBe(
      JSON.stringify(settingsSaveRequest(onlyStd4, clean))
    )
    expect(settingsDirty(onlyStd4, roundTrip)).toBe(false)
  })

  /*
   * THE SAME BUG, WORSE: `togglePriority` adds a key for a tier an older
   * cycle's map never carried, and switching it back off leaves that key
   * holding `false`. Sent, it WRITES a row the cycle never had.
   */
  it("sends no key for a priority group toggled on and then off", () => {
    const sparse: CycleWithFees = {
      ...cycle,
      priorityGroups: { medical: true },
    }
    const clean = settingsDraft(sparse)
    const roundTrip = togglePriority(togglePriority(clean, "union"), "union")

    expect(roundTrip.priorityGroups.union).toBe(false)
    expect(
      Object.keys(settingsSaveRequest(sparse, roundTrip).priorityGroups)
    ).toEqual(["medical"])
    expect(JSON.stringify(settingsSaveRequest(sparse, roundTrip))).toBe(
      JSON.stringify(settingsSaveRequest(sparse, clean))
    )
    expect(settingsDirty(sparse, roundTrip)).toBe(false)
  })

  /*
   * AND THE TWO CHANGES THAT MUST STILL GO OUT, because a predicate that
   * dropped every `false` would lose both: switching a tier on for the first
   * time, and switching one the cycle names off.
   */
  it("sends a group switched on for the first time, and keeps the form dirty", () => {
    const sparse: CycleWithFees = {
      ...cycle,
      priorityGroups: { medical: true },
    }
    const added = togglePriority(settingsDraft(sparse), "union")

    expect(settingsSaveRequest(sparse, added).priorityGroups.union).toBe(true)
    expect(settingsDirty(sparse, added)).toBe(true)
  })

  it("sends a group the cycle names, switched off", () => {
    const off = togglePriority(settingsDraft(cycle), "medical")

    expect(settingsSaveRequest(cycle, off).priorityGroups.medical).toBe(false)
    expect(settingsDirty(cycle, off)).toBe(true)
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

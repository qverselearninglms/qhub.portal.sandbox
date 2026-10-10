import {
  PRIORITY_GROUPS,
  accDate,
  checkInWindow,
  chip,
  knob,
  roomTypeLabel,
  type Chip,
} from "@/modules/portal/data/accommodation"

import type {
  CycleFee,
  CycleRow,
  CycleWithFees,
  SaveCycleSettings,
} from "@/services/accommodationApi"

/**
 * Accommodation → Cycle & settings (`acTCfg`).
 *
 * Canvas authority: the `<!-- settings -->` block and js:463-483.
 *
 * ================================================================
 * THE SAVE IS WIRED, AND THE READ THAT BLOCKED IT HAS LANDED.
 * ================================================================
 *
 * This file used to argue that no save was possible: `PUT /cycles/{cycle}`
 * validates `fees` as `required|array|min:1` and nothing on the module served
 * the fee map, so a client could not echo a map it could not read. `GET
 * /cycles/{cycle}` now serves it — `fees`, a list ordered by room type,
 * carrying the amount, the label, the `feeTypeId` pointer and `billable` —
 * which is the one thing the form was waiting for. The draft, the Discard link
 * and the Save are all live again.
 *
 * THE READ IS A LIST AND THE WRITE IS A MAP, and `CycleFee` versus
 * `SaveCycleSettings` on the client says so. What the form holds between them
 * is `SettingsDraft.fees`, keyed by room type as the write is, because that is
 * the shape the save has to produce and keying it on the way in means the save
 * cannot lose a room type on the way out.
 *
 * THE SAVE REPLACES. A room type omitted from `fees` is DELETED from the
 * cycle, so `settingsSaveRequest` sends every room type the read served a
 * price for, and not only the one somebody typed in. Which is also why the
 * draft marks WHICH boxes were typed in: an unmarked row's amount is read off
 * the served row and never back out of the whole-naira box, so a price with
 * kobo in it survives a save about something else. See its own note.
 *
 * TWO DRAWN-VERSUS-SERVED MISMATCHES REMAIN, reported rather than resolved:
 *   - THE DATES. Four free-text PROSE inputs are drawn ("26 Oct – 1 Nov
 *     2026"); the endpoint wants five ISO instants, with the check-in window
 *     split across `checkinFrom` and `checkinTo`. Parsing prose into two
 *     instants, or choosing a date widget, are both decisions Design has to
 *     make — so the four inputs are drawn as drawn, filled from the server's
 *     own instants, and `readOnly`. `readOnly` is a platform attribute, not a
 *     restyle: not one drawn pixel moves. The save echoes the SERVER'S five
 *     instants for the same reason, and never anything read back out of those
 *     boxes.
 *   - `feeTypeId` HAS NO DRAWN CONTROL at all, and it is the only writer of
 *     `accommodation_room_type_fees.fee_type_id` — without which
 *     `configuredFeeType()` never resolves and no hostel charge can be
 *     raised. A per-room-type fee-type picker is needed and is not drawn, so
 *     the draft carries each room type's served pointer and the save hands it
 *     back unchanged. A cycle whose room types are unpriced today therefore
 *     stays unbillable until that picker is designed.
 */

export type SettingsDateField = { key: string; label: string; value: string }

/** The four drawn date fields (acCfg.fields, js:469). */
export function settingsDateFields(cycle: CycleRow): SettingsDateField[] {
  return [
    {
      key: "appOpenAt",
      label: "Applications open",
      value: accDate(cycle.appOpenAt),
    },
    {
      key: "appCloseAt",
      label: "Applications close",
      value: accDate(cycle.appCloseAt),
    },
    {
      key: "allocDate",
      label: "Allocation runs",
      value: accDate(cycle.allocDate),
    },
    {
      key: "checkin",
      label: "Check-in window",
      value: checkInWindow(cycle.checkinFrom, cycle.checkinTo),
    },
  ]
}

/** Whether the drawn date inputs can be edited at all — see the note above. */
export const SETTINGS_DATES_EDITABLE = false

/**
 * One room type's price as the form holds it.
 *
 * `amount` IS WHOLE NAIRA AS A STRING, which is what the drawn box accepts and
 * what an empty box is: "" is "nothing typed", and the save leaves such a room
 * type out rather than sending a zero the endpoint refuses. `feeTypeId` is the
 * served pointer, carried through because no control draws it.
 *
 * `edited` IS WHETHER THE OFFICER TYPED IN THIS BOX, and the box's kobo is
 * what hangs on it. Whole naira cannot say whether a row holds ₦120,000.00 or
 * ₦120,000.50, so for a row nobody typed in the amount is NOT read back out
 * of `amount` at all: `settingsFeeMap` takes the exact minor off the served
 * row instead, which is where it has not been rounded. That is why the drawn
 * box can stay whole naira without losing the kobo — the box never becomes
 * the source of a price it cannot express.
 */
export type SettingsFeeDraft = {
  amount: string
  feeTypeId: number | null
  /**
   * The digits the READ put in this box, kept so that typing them back is not
   * an edit.
   *
   * `edited` is what admits the whole-naira box as the price, and the box
   * cannot spell kobo, so anything it admits rounds a kobo-bearing row down.
   * Marking the row edited on every keystroke made clicking into a ₦120,000.50
   * box and retyping its own "120000" write ₦120,000.00 — a loss on a row
   * whose price the officer did not mean to change. Comparing against this
   * instead means the mark is set by whether the digits MOVED, not by whether
   * the box was touched.
   */
  seeded: string
  edited: boolean
}

export type SettingsDraft = {
  offerHours: number
  method: string
  eligibleLevels: Record<string, boolean>
  priorityGroups: Record<string, boolean>
  /** Keyed by room type, as the endpoint's own `fees` is. */
  fees: Record<string, SettingsFeeDraft>
}

/**
 * The draft the form starts from — the cycle as the server holds it.
 *
 * A FEE OF ZERO OR LESS SEEDS AS AN EMPTY BOX, because that is what the API
 * means by it: `roomTypeFeeFor()` reads `<= 0` as "not priced", so showing "0"
 * would draw a price where the cycle has none.
 *
 * AND NO BOX HAS BEEN TYPED IN YET, which is what `edited: false` says on
 * every row: each one's price is still the served one, to the kobo.
 */
export function settingsDraft(cycle: CycleWithFees): SettingsDraft {
  return {
    offerHours: cycle.offerHours,
    method: cycle.method,
    eligibleLevels: { ...cycle.eligibleLevels },
    priorityGroups: { ...cycle.priorityGroups },
    fees: Object.fromEntries(
      cycle.fees.map((fee) => [
        fee.roomType,
        {
          amount:
            fee.amount.minor <= 0
              ? ""
              : String(Math.trunc(fee.amount.minor / 100)),
          feeTypeId: fee.feeTypeId,
          seeded:
            fee.amount.minor <= 0
              ? ""
              : String(Math.trunc(fee.amount.minor / 100)),
          edited: false,
        },
      ])
    ),
  }
}

/**
 * Whether this form has changed anything — A QUESTION ABOUT THE REQUEST BODY.
 *
 * The body this draft would send, against the body a clean form would send: if
 * the two are identical there is nothing to save, whatever the draft object
 * holds. Asked of the draft instead, KEY PRESENCE counted as a change — a box
 * typed into and cleared, a knob switched on and off — and the tab drew
 * Discard and offered Save over a request byte-for-byte identical to the one a
 * form nobody had touched would send. It also offered to WRITE the knob's
 * leftover key, a `false` the cycle never carried; asking the question of the
 * body closes that as the same bug rather than as a second patch, because a
 * map `settingsPriorityMap` will not send cannot make the form dirty either.
 */
export function settingsDirty(
  cycle: CycleWithFees,
  draft: SettingsDraft
): boolean {
  return (
    JSON.stringify(settingsSaveRequest(cycle, draft)) !==
    JSON.stringify(settingsSaveRequest(cycle, settingsDraft(cycle)))
  )
}

export const OFFER_HOURS_LABEL =
  "Time to pay after an offer — unpaid offers lapse and go to the waitlist"

/** `Cycle::OFFER_HOURS` — the three the chips offer. */
export const OFFER_HOURS = [24, 48, 72] as const

export function offerHoursChips(draft: SettingsDraft): Chip<string>[] {
  return OFFER_HOURS.map((n) =>
    chip(String(n), `${n} hours`, draft.offerHours === n)
  )
}

/**
 * Picking an offer window, AND ONLY ONE OF THE THREE.
 *
 * An unknown key leaves the draft alone rather than writing the number into
 * it: `offer_hours` is guarded on the model AND by a CHECK constraint on the
 * table, so a fourth value is a 409 at best and is multiplied into every
 * offer's deadline at worst.
 */
export function pickOfferHours(
  draft: SettingsDraft,
  key: string
): SettingsDraft {
  const hours = OFFER_HOURS.find((n) => String(n) === key)

  return hours === undefined ? draft : { ...draft, offerHours: hours }
}

export const METHOD_LABEL = "Allocation method"

/** The two drawn methods and their labels (js:471), which are the API's two. */
const METHODS: readonly [string, string][] = [
  ["priority", "Priority groups, then ballot"],
  ["fcfs", "First come, first served"],
]

export function methodChips(draft: SettingsDraft): Chip<string>[] {
  return METHODS.map(([key, label]) => chip(key, label, draft.method === key))
}

/** Picking a method, and only one of the two the endpoint accepts. */
export function pickMethod(draft: SettingsDraft, key: string): SettingsDraft {
  return METHODS.some(([method]) => method === key)
    ? { ...draft, method: key }
    : draft
}

/**
 * `methodNote` (js:472), three variants, verbatim.
 *
 * The lock is the SERVER'S `methodEditable`, read rather than recomputed from
 * the phase: the API adds `draft` to the canvas's two editable phases, because
 * a cycle nobody has been told about is the one place the method is most
 * obviously still a setting.
 */
export function methodNote(cycle: CycleRow, draft: SettingsDraft): string {
  if (!cycle.methodEditable)
    return "Locked — the allocation has already run this cycle."

  if (draft.method === "fcfs")
    return "Earliest application first. Priority claims are ignored."

  return (
    "Verified priority groups first, in the order below; everyone else by a " +
    "seeded ballot anyone can re-run and check."
  )
}

export const LEVELS_LABEL = "Eligible levels"

/**
 * The level chips, DATA-DRIVEN from `cycle.eligibleLevels`.
 *
 * The canvas hard-codes 100L–500L; the API reads the institution's own
 * `levels` table, so a school with a 600L must be able to make it eligible.
 * The chip chrome is the canvas's and the vocabulary is the tenant's.
 */
export function levelChips(draft: SettingsDraft): Chip<string>[] {
  return Object.keys(draft.eligibleLevels).map((level) =>
    chip(level, level, draft.eligibleLevels[level] === true)
  )
}

/**
 * Turning one level on or off, AND ONLY A LEVEL THE MAP ALREADY NAMES.
 *
 * The endpoint refuses an unknown key by name against the institution's own
 * `levels` table, and the chips are built from the map itself, so a key that
 * is not in it cannot have been clicked.
 */
export function toggleLevel(
  draft: SettingsDraft,
  level: string
): SettingsDraft {
  if (!(level in draft.eligibleLevels)) return draft

  return {
    ...draft,
    eligibleLevels: {
      ...draft.eligibleLevels,
      [level]: draft.eligibleLevels[level] !== true,
    },
  }
}

export const PRIORITY_SUB =
  "Allocated first, in this order, when the method is priority · claims that need a document are verified by the registry"

export type PriorityToggle = {
  type: string
  label: string
  desc: string
  kbg: string
  kx: string
  on: boolean
}

/** The six drawn toggle rows, in the drawn order (acCfg.prio, js:474). */
export function priorityToggles(draft: SettingsDraft): PriorityToggle[] {
  return PRIORITY_GROUPS.map((group) => {
    const on = draft.priorityGroups[group.type] === true
    const k = knob(on)

    return { ...group, kbg: k.bg, kx: k.x, on }
  })
}

/**
 * Turning one priority group on or off.
 *
 * A GROUP THE CYCLE'S MAP DOES NOT NAME IS ADDED rather than ignored, which is
 * the opposite of `toggleLevel` and for a stated reason: the six drawn types
 * ARE `PriorityClaim::TIERS`, the key space the endpoint validates against, so
 * a group missing from an older cycle's map is a row that has never been
 * switched on and not an unknown key. A level, by contrast, is the tenant's own
 * vocabulary and the client has no list of the valid ones.
 */
export function togglePriority(
  draft: SettingsDraft,
  type: string
): SettingsDraft {
  if (!PRIORITY_GROUPS.some((group) => group.type === type)) return draft

  return {
    ...draft,
    priorityGroups: {
      ...draft.priorityGroups,
      [type]: draft.priorityGroups[type] !== true,
    },
  }
}

export const FEES_TITLE = "Hostel fees · per session"

export const FEES_SUB =
  "Charged at offer acceptance · a change applies to offers sent from now on, never to paid beds"

/** The three drawn fee rows (`Object.keys(RT)`, js:475), in the drawn order. */
const FEE_ROOM_TYPES = ["std4", "std2", "ens2"] as const

export type SettingsFeeRow = { roomType: string; label: string; value: string }

/**
 * The three drawn fee rows, with the cycle's own amounts in them.
 *
 * THE LABELS AND THEIR ORDER ARE THE CANVAS'S `Object.keys(RT)` (js:475),
 * which is the API's own `RoomTypeFee::LABELS` order — not the read's, which
 * is alphabetical by room type. The three are also the whole key space the
 * endpoint accepts (`RoomTypeFee::BEDS_PER_ROOM`), so every room type a cycle
 * can price has a row here.
 *
 * THE VALUE IS THE DRAFT'S, which `settingsDraft` seeds from the served fee
 * map, so the box shows what the officer has typed and otherwise what the
 * cycle charges. A room type the cycle has no price for shows an empty box.
 */
export function feeRows(draft: SettingsDraft): SettingsFeeRow[] {
  return FEE_ROOM_TYPES.map((roomType) => ({
    roomType,
    label: roomTypeLabel(roomType),
    value: draft.fees[roomType]?.amount ?? "",
  }))
}

/**
 * Typing in one room type's fee box — DIGITS OR NOTHING, as the fee schedule's
 * own editor filters it (IP:3239).
 *
 * THE ROW IS MARKED EDITED ONLY IF THE DIGITS MOVED, and that comparison is
 * against `seeded` — the digits the read itself put in the box — not against
 * whether the box was touched. Marked, the save multiplies the box (whole
 * naira) into kobo; unmarked, it echoes the served minor untouched. The
 * multiply happens once, in `settingsFeeMap`.
 *
 * WHY THE COMPARISON AND NOT THE KEYSTROKE. The box cannot spell kobo, so
 * admitting it rounds a kobo-bearing row down: clicking into a ₦120,000.50 box
 * and retyping its own "120000" wrote ₦120,000.00, and the PUT replaces, so the
 * ₦0.50 was gone. The cost of comparing is that an officer cannot deliberately
 * re-price ₦120,000.50 to ₦120,000.00 through this box — which guards nothing,
 * because `CycleController::saveRoomTypeFee()` is the ONLY writer of
 * `room_type_fees.amount_minor` and it is reached only through this form. No
 * shipped path can put kobo in that column, so the capability traded away
 * applies to a state that cannot arise, while the loss it caused applies to any
 * row that ever did.
 *
 * A room type with no draft row yet gets one, carrying no `feeTypeId` — there
 * is no drawn control for the pointer, so a room type the read did not serve
 * is priced and still unbillable, which is the gap this file's header reports.
 */
export function typeFeeAmount(
  draft: SettingsDraft,
  roomType: string,
  text: string
): SettingsDraft {
  const row = draft.fees[roomType]
  const digits = text.replace(/[^0-9]/g, "")
  const seeded = row?.seeded ?? ""

  return {
    ...draft,
    fees: {
      ...draft.fees,
      [roomType]: {
        amount: digits,
        feeTypeId: row?.feeTypeId ?? null,
        seeded,
        edited: digits !== seeded,
      },
    },
  }
}

export const SETTINGS_FOOTER =
  "Nothing changes until you save. Saving is logged with your name."

/** The drawn refusal, said when Save is pressed with no level on (js:477). */
export const SAVE_REFUSAL = "Pick at least one eligible level"

export const SAVE_NOTICE =
  "Cycle settings saved — fee changes apply to offers sent from now on"

/** The drawn save-time check: at least one level must be eligible. */
export function levelsAccepted(draft: SettingsDraft): boolean {
  return Object.values(draft.eligibleLevels).some((on) => on === true)
}

/**
 * The drawn box's digits as kobo, and 0 for a box with nothing in it.
 *
 * 0 is what the API means by "not priced" (`roomTypeFeeFor()` reads `<= 0`),
 * so an empty box and a cleared one land on the one value the caller drops the
 * key for. `parseInt` over a digits-only string is an integer and the multiply
 * keeps it one: ₦120,000 is 12000000 kobo and never 1.2e7 of anything else.
 */
function feeBoxMinor(amount: string): number {
  const major = parseInt(amount, 10)

  return Number.isFinite(major) ? major * 100 : 0
}

/**
 * The fee map the save sends, keyed by room type.
 *
 * THE SERVED AMOUNT, TO THE KOBO, FOR EVERY ROW THE OFFICER DID NOT TYPE IN —
 * which is what `served` is indexed for before anything else happens here. The
 * drawn box is whole naira and `amount_minor` is kobo, so a cycle holding
 * ₦120,000.50 draws "120000", and reading that box back on a save about offer
 * hours would write ₦0.50 off a room type nobody opened. `fee.edited` is the
 * one thing that admits the box: a row the officer typed in sends their digits
 * multiplied, and every other row sends the exact minor the read served.
 *
 * THE SERVED ROW IS THE SAME `cycle` THE FIVE DATES COME OFF, which is the
 * reason the exact amount can live there rather than in the draft: the page
 * binds the draft to the row it was typed over and discards it when that row
 * is re-read, so the amount this looks up is never read 1's beside read 2's
 * dates.
 *
 * MAJOR UNITS IN, MINOR UNITS OUT FOR AN EDITED ROW, as the fee schedule's
 * editor does the same multiply (feeSchedule.ts:315-334) — and that editor's
 * own promise, "never a silent re-round of what was there", holds there
 * because it sends the ONE row the bursar typed. This map sends all of them,
 * so the promise has to be kept per row rather than per request.
 *
 * EVERY ROOM TYPE WITH AN AMOUNT, AND NOT ONLY THE ONE SOMEBODY TYPED IN.
 * `PUT /cycles/{cycle}` REPLACES: a room type missing from `fees` is deleted
 * from the cycle, and the next offer in its halls is then unbillable. The
 * draft carries a row per room type the read served, so sending the whole
 * draft map is what keeps changing an unrelated field from unpricing a room
 * type nobody touched.
 *
 * A CLEARED BOX LEAVES ITS KEY OUT RATHER THAN SENDING A ZERO.
 * `fees.*.amountMinor` is `min:1` because the API reads `<= 0` as "not
 * priced", so a zero would save a cycle that looks priced and refuses every
 * offer in that room type's halls.
 */
function settingsFeeMap(
  served: readonly CycleFee[],
  fees: Record<string, SettingsFeeDraft>
): SaveCycleSettings["fees"] {
  const exact = new Map(served.map((row) => [row.roomType, row.amount.minor]))
  const out: SaveCycleSettings["fees"] = {}

  for (const [roomType, fee] of Object.entries(fees)) {
    /*
     * `edited` IS EVALUATED FIRST AND IT DECIDES: the box's digits when the
     * officer moved them, and otherwise the amount the read served, untouched,
     * so a kobo-bearing row the officer never changed keeps its kobo.
     *
     * THE FALLBACK IS REACHED, and by exactly one path: a room type the read
     * did not price, typed into and then cleared. `typeFeeAmount` seeds such a
     * row's `seeded` as "" so clearing it back to "" is not an edit, which
     * leaves an unedited row with no served amount. `feeBoxMinor("")` is 0 and
     * the guard below drops the key — which is the right answer, and the only
     * reason the key is not sent as a price the cycle never had.
     */
    const minor = fee.edited
      ? feeBoxMinor(fee.amount)
      : (exact.get(roomType) ?? feeBoxMinor(fee.amount))

    if (minor <= 0) continue

    out[roomType] = { amountMinor: minor, feeTypeId: fee.feeTypeId }
  }

  return out
}

/**
 * The priority-group map the save sends.
 *
 * EVERY GROUP THE CYCLE ALREADY NAMES, PLUS EVERY ONE THE DRAFT SWITCHED ON.
 * `togglePriority` ADDS a key for a tier an older cycle's map never carried —
 * which is what lets such a cycle gain one — and switching it back off leaves
 * that key behind holding `false`. Sent, it WRITES a row the cycle never had.
 * Off and absent are the same thing to every reader of this map:
 * `priorityToggles` and `togglePriority` both ask `=== true`. So the only
 * `false` worth sending is one for a group the cycle itself names, which is a
 * group being switched OFF — a change, and one that has to go out.
 */
function settingsPriorityMap(
  served: Record<string, boolean>,
  draft: Record<string, boolean>
): Record<string, boolean> {
  /*
   * EVERY GROUP THE CYCLE NAMES IS WALKED FIRST, so the promise above does not
   * depend on the draft containing them. Iterating the draft alone kept the
   * same keys only because `settingsDraft` seeds from the read and the draft is
   * therefore a superset of the served map — true today, not true by
   * construction, and nothing in this signature says it. A draft that had lost
   * a served key would have dropped that group from the body and the replace
   * deletes what it does not carry, so the group would be silently un-named.
   */
  const out: Record<string, boolean> = {}

  for (const type of Object.keys(served))
    out[type] = draft[type] === true ? true : false

  // Then the groups the officer switched ON that the cycle did not name. An
  // off-and-absent group is not sent at all: every reader of this map asks
  // `=== true`, so a `false` for a group the cycle never named would write a
  // key that changes nothing and makes a clean form look dirty.
  for (const [type, on] of Object.entries(draft))
    if (on === true && !(type in served)) out[type] = true

  return out
}

/**
 * What Save sends.
 *
 * THE FIVE DATES ARE THE SERVER'S OWN INSTANTS, ECHOED. They are `present` on
 * the endpoint, so each key goes out even when its value is null, and the
 * drawn date boxes are `readOnly` prose ("26 Oct – 1 Nov 2026") that no parse
 * turns back into two instants. Reading them out of the boxes would rewrite a
 * cycle's calendar on a save about something else, so they come off the cycle
 * the form was read from and from nowhere else.
 *
 * EVERYTHING ELSE IS THE DRAFT'S, which is the whole point of the draft: the
 * offer window, the method, the eligible levels, the priority groups and the
 * fee map are what the officer can change on this tab. Two of them are the
 * draft's AGAINST THE CYCLE rather than the draft's alone — the fee map, so an
 * untouched row keeps its kobo, and the priority map, so a group switched on
 * and off again is not written as a key the cycle never had.
 */
export function settingsSaveRequest(
  cycle: CycleWithFees,
  draft: SettingsDraft
): SaveCycleSettings {
  return {
    appOpenAt: cycle.appOpenAt,
    appCloseAt: cycle.appCloseAt,
    allocDate: cycle.allocDate,
    checkinFrom: cycle.checkinFrom,
    checkinTo: cycle.checkinTo,
    offerHours: draft.offerHours,
    method: draft.method,
    eligibleLevels: { ...draft.eligibleLevels },
    priorityGroups: settingsPriorityMap(
      cycle.priorityGroups,
      draft.priorityGroups
    ),
    fees: settingsFeeMap(cycle.fees, draft.fees),
  }
}

/**
 * "Reset demo data · canvas-only" is NOT LIFTED.
 *
 * The canvas labels it canvas-only in the control's own text and its confirm
 * says so again ("Canvas-only. Puts every hall, application, payment and
 * request back to the seeded state"). It clears a localStorage key; there is
 * nothing it could mean against a tenant's database.
 */
export const RESET_DEMO_LIFTED = false

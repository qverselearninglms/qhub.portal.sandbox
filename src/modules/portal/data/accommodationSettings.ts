import {
  PRIORITY_GROUPS,
  accDate,
  checkInWindow,
  chip,
  knob,
  roomTypeLabel,
  type Chip,
} from "@/modules/portal/data/accommodation"

import type { CycleRow } from "@/services/accommodationApi"

/**
 * Accommodation → Cycle & settings (`acTCfg`).
 *
 * Canvas authority: the `<!-- settings -->` block and js:463-483.
 *
 * ================================================================
 * THE SAVE IS BLOCKED, AND NOT BY A CHOICE MADE HERE.
 * ================================================================
 *
 * `PUT /cycles/{cycle}` validates `fees` as `required|array|min:1`, with
 * `fees.*.amountMinor` an integer `min:1` and `fees.*.feeTypeId`
 * `present|nullable`. So no save is accepted without the whole fee map.
 *
 * AND NO READ ON THE MODULE SERVES THE FEE MAP. `cycleRow()` answers the
 * phase, method, offer hours, ballot seed, eligible levels, priority groups
 * and five date instants — and no `fees` key. `hallRow()` answers `roomType`
 * and no price. `PUT` itself ECHOES the fees it just wrote, which is no use
 * to a form that has to send them.
 *
 * A client cannot echo a map it cannot read, and inventing amounts would
 * re-price every offer in flight. So the Save control is drawn in the
 * canvas's OWN not-dirty treatment (`var(--panel)` / `var(--txt4)`, js:477)
 * and the tab is read-only until a fee read exists. Nothing is stubbed and
 * nothing is hidden. Reported as the blocking design/API gap of this slice.
 *
 * AND READ-ONLY NOW MEANS READ-ONLY. The tab shipped with the offer-hours,
 * method, level and priority controls still live, which put the drawn Discard
 * link on screen beside a Save the server would never take — and its save
 * handler cleared the draft, which on screen is indistinguishable from a save
 * that worked. `SettingsTab` takes no draft and no handlers any more; the
 * draft, `settingsDirty` and `SAVE_NOTICE` stay here, unused by the component,
 * for the slice that lands the fee read.
 *
 * TWO MORE DRAWN-VERSUS-SERVED MISMATCHES, reported rather than resolved:
 *   - THE DATES. Four free-text PROSE inputs are drawn ("26 Oct – 1 Nov
 *     2026"); the endpoint wants five ISO instants, with the check-in window
 *     split across `checkinFrom` and `checkinTo`. Parsing prose into two
 *     instants, or choosing a date widget, are both decisions Design has to
 *     make — so the four inputs are drawn as drawn, filled from the server's
 *     own instants, and `readOnly`. `readOnly` is a platform attribute, not a
 *     restyle: not one drawn pixel moves.
 *   - `feeTypeId` HAS NO DRAWN CONTROL at all, and it is the only writer of
 *     `accommodation_room_type_fees.fee_type_id` — without which
 *     `configuredFeeType()` never resolves and no hostel charge can be
 *     raised. A per-room-type fee-type picker is needed and is not drawn.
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

export type SettingsDraft = {
  offerHours: number
  method: string
  eligibleLevels: Record<string, boolean>
  priorityGroups: Record<string, boolean>
}

/** The draft the form starts from — the cycle as the server holds it. */
export function settingsDraft(cycle: CycleRow): SettingsDraft {
  return {
    offerHours: cycle.offerHours,
    method: cycle.method,
    eligibleLevels: { ...cycle.eligibleLevels },
    priorityGroups: { ...cycle.priorityGroups },
  }
}

export function settingsDirty(cycle: CycleRow, draft: SettingsDraft): boolean {
  return JSON.stringify(settingsDraft(cycle)) !== JSON.stringify(draft)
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

export const METHOD_LABEL = "Allocation method"

export function methodChips(draft: SettingsDraft): Chip<string>[] {
  return (
    [
      ["priority", "Priority groups, then ballot"],
      ["fcfs", "First come, first served"],
    ] as const
  ).map(([key, label]) => chip(key, label, draft.method === key))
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

export const FEES_TITLE = "Hostel fees · per session"

export const FEES_SUB =
  "Charged at offer acceptance · a change applies to offers sent from now on, never to paid beds"

/**
 * The three drawn fee rows, with NO AMOUNT TO SHOW.
 *
 * The labels and their order are the canvas's `Object.keys(RT)` (js:475),
 * which is the API's own `RoomTypeFee::LABELS` order. The value is empty
 * because no read serves it — see the note at the top of this file.
 */
export function feeRows(): {
  roomType: string
  label: string
  value: string
}[] {
  return ["std4", "std2", "ens2"].map((roomType) => ({
    roomType,
    label: roomTypeLabel(roomType),
    value: "",
  }))
}

export const SETTINGS_FOOTER =
  "Nothing changes until you save. Saving is logged with your name."

/**
 * Whether a save would be accepted at all.
 *
 * FALSE ALWAYS, today, and for one reason: the fee map the endpoint requires
 * cannot be read. Kept as a named predicate rather than an inlined `false` so
 * the day a fee read lands there is one line to change and a test to change
 * it against.
 */
export function saveAvailable(): boolean {
  return false
}

/** The drawn refusal, for the day the save is wired (js:477). */
export const SAVE_REFUSAL = "Pick at least one eligible level"

export const SAVE_NOTICE =
  "Cycle settings saved — fee changes apply to offers sent from now on"

/** The drawn save-time check: at least one level must be eligible. */
export function levelsAccepted(draft: SettingsDraft): boolean {
  return Object.values(draft.eligibleLevels).some((on) => on === true)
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

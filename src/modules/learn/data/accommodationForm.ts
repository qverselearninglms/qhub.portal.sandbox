import { checkInWindow, longDate } from "./accommodationCycle"

import type {
  EditApplicationBody,
  SubmitAcknowledgements,
  SubmitApplicationBody,
  WireMyApplication,
  WireMyCycle,
  WireMyHall,
} from "@/services/myAccommodationApi"

/**
 * The five-step application form, shaped — `acFormOn` / `acF`.
 *
 * Template: `Student App.dc.html:1273-1339`. Model: `accommodation.js:664-729`
 * (`const F` at js:664, the step index at js:666, `out.acF` at js:686-703,
 * `stepOk` at js:706, the review rows at js:707-708, the footer at js:709-713,
 * the submit at js:714-729) and the edit seeding at js:758.
 *
 * EVERY STRING BELOW IS THE CANVAS'S OWN, and every value that is a fact about
 * the institution comes from a served field. The two are kept apart on purpose:
 * where the canvas composed a sentence out of its own store (`RT[h.rt]`,
 * `naira(fee(st, h))`, `hallOf(st, id).name`) the sentence is composed here out
 * of `/me/halls` and `/me/cycle`, in the canvas's order and with its own
 * separators. Where the canvas carried copy the API deliberately does not serve
 * — the priority groups' labels and descriptions (controller:200-206) — the
 * copy is lifted verbatim from `PRIO` (js:65-72).
 *
 * A VALUE THE API DOES NOT SERVE IS WITHHELD, NEVER STOOD IN FOR. Four places
 * in this file return `null` where the canvas would have printed something out
 * of its own seed, and each says which field would close it. They are in the
 * slice report with the question each one needs answered.
 *
 * THE DRAFT IS LOCAL AND THE PHASE IS THE SERVER'S. `formOn` is
 * `!!S.form && ph === "open"` (js:667): a local flag AND the cycle's phase. The
 * flag lives with whatever mounts the form; this file holds the draft's shape,
 * its predicates and its words, and nothing that fetches.
 */

// --- dates ------------------------------------------------------------------

/*
 * THE TWO CYCLE-DATE FORMATTERS COME FROM `accommodationCycle.ts`.
 *
 * This file held its own copy of `dIso` (js:18) and the check-in range (js:33),
 * with a note saying the duplicate was only there to avoid depending on a
 * sibling file mid-flight and that the cycle's module was the better home. The
 * integration pass collapsed all three copies onto it. ONE NAME SURVIVED OF THE
 * TWO SPELLINGS: this file spelled the range with a lower-case i and the other
 * two spelled it `checkInWindow`, which is the canvas's own `cy.checkIn`, so
 * that is the one kept — the two behaved identically, so only the name had to
 * be chosen.
 */
export { checkInWindow, longDate }

// --- the step rail ----------------------------------------------------------

/** The five steps, by index. `acF.s0`…`acF.s4` (js:686). */
export type FormStep = 0 | 1 | 2 | 3 | 4

/** The last step's index — the one the footer submits from. */
export const REVIEW_STEP: FormStep = 4

/** The rail's five words (js:687). The "1. " is the canvas's, not a list style. */
export const STEP_NAMES = [
  "Halls",
  "Priority",
  "Roommate",
  "Rules",
  "Review",
] as const

/**
 * The step before this one, and the step after it (js:712, js:714).
 *
 * The two ends hold rather than wrap: "Back" is not drawn on step 0 at all, and
 * the primary on step 4 submits instead of advancing. Written as adjacency so
 * that a step index stays one of the five the rail draws.
 */
const BEFORE: Record<FormStep, FormStep> = { 0: 0, 1: 0, 2: 1, 3: 2, 4: 3 }
const AFTER: Record<FormStep, FormStep> = { 0: 1, 1: 2, 2: 3, 3: 4, 4: 4 }

export function previousStep(step: FormStep): FormStep {
  return BEFORE[step]
}

export function nextStep(step: FormStep): FormStep {
  return AFTER[step]
}

export type StepRailEntry = {
  /** "1. Halls". */
  label: string
  color: string
  weight: number
  /** The 3px bar over the label. */
  bar: string
}

/**
 * The rail over the form (js:687): current in `var(--txt)`/600, done in
 * `var(--accent)`/500, still to come in `var(--txt4)`/500, and the bar accent
 * for every step up to and including the current one.
 */
export function stepRail(step: number): StepRailEntry[] {
  return STEP_NAMES.map((name, index) => ({
    label: `${index + 1}. ${name}`,
    color:
      index === step
        ? "var(--txt)"
        : index < step
          ? "var(--accent)"
          : "var(--txt4)",
    weight: index === step ? 600 : 500,
    bar: index <= step ? "var(--accent)" : "var(--line-strong)",
  }))
}

// --- the draft --------------------------------------------------------------

/**
 * The four acknowledgement keys AS THE CANVAS NAMES THEM (js:702).
 *
 * `checkin` and `true` are the canvas's spellings; the body takes `checkIn` and
 * `details` (SubmitApplicationRequest:121-124). The mapping is `acknowledgements
 * ()` below, and it exists because posting the canvas's four keys verbatim is a
 * 422 on all four.
 */
export const RULE_KEYS = ["pay", "checkin", "rules", "true"] as const

export type RuleKey = (typeof RULE_KEYS)[number]

/** "any" — `Application::ROOM_TYPE_ANY`, and the chip the form opens on. */
export const ROOM_TYPE_ANY = "any"

/** "none" — `PriorityClaim::TYPE_NONE`. */
export const CLAIM_NONE = "none"

/** `Application::MAX_PREFERENCES`. The drawn cap is the server's own (js:691). */
export const MAX_PREFERENCES = 3

/**
 * The whole of what the five steps collect, local until the footer posts it.
 *
 * `prefs` IS HALL IDS, in the student's own order, because order is the data:
 * the allocation walks the choices in it and `preferences` is what the body
 * takes. `doc` is a FILENAME and not a file — see `withDocument()`.
 */
export type FormDraft = {
  prefs: number[]
  /** `ROOM_TYPE_ANY`, or one of the catalogue's `roomType` values. */
  rtype: string
  anyHall: boolean
  /** `CLAIM_NONE`, or one of `cycle.claimableGroups`. */
  claim: string
  note: string
  doc: string
  mate: string
  rules: Record<RuleKey, boolean>
}

/**
 * A form opened from "Apply for a bed" (js:664).
 *
 * `anyHall` STARTS ON, which is the canvas's own default and not a convenience:
 * the drawn knob is drawn on, and a student who never touches it has said yes to
 * being offered a hall outside their three. The canvas starts `rules` as `{}`
 * and reads `F.rules[k]` for falsiness; the four `false`s here are that, typed.
 */
export const EMPTY_DRAFT: FormDraft = {
  prefs: [],
  rtype: ROOM_TYPE_ANY,
  anyHall: true,
  claim: CLAIM_NONE,
  note: "",
  doc: "",
  mate: "",
  rules: { pay: false, checkin: false, rules: false, true: false },
}

/**
 * The draft "Change my choices" opens with — `acTrack.edit`'s seeding (js:758).
 *
 * THE CLAIM'S `auto` FLAG IS READ BEFORE ITS TYPE, and that order is the point.
 * An automatic claim — `fresher`, `final` — was derived from the student's level
 * and is not one of the groups the form may offer, so it presents as "none" and
 * has to come back as "none": the submit validator refuses both types by name,
 * and the service re-derives the automatic claim from the level on the way in.
 * Deriving `auto` from the type instead would be a guess that a cycle automating
 * a third group broke silently, which is why `auto` is served (controller:814).
 *
 * ALL FOUR RULES COME BACK TICKED. The student made the undertaking when they
 * submitted; the edit is not a second asking.
 */
export function seedFromApplication(application: WireMyApplication): FormDraft {
  const claim = application.claim
  const auto = claim !== null && claim.auto

  return {
    prefs: [...application.preferences],
    rtype: application.roomType === "" ? ROOM_TYPE_ANY : application.roomType,
    anyHall: application.anyHall,
    claim: auto ? CLAIM_NONE : claim === null ? CLAIM_NONE : claim.type,
    note: auto || claim === null || claim.note === null ? "" : claim.note,
    doc: claim === null || claim.document === null ? "" : claim.document,
    mate: application.roommateMatric ?? "",
    rules: { pay: true, checkin: true, rules: true, true: true },
  }
}

// --- step 0 · halls ---------------------------------------------------------

export const HALLS_TITLE = "Rank up to three halls"

/**
 * The sub-line under it (template:1281).
 *
 * GENDERED, AND THE CANVAS DRAWS NO OTHER READING. "Only halls for women are
 * shown" is the one sentence drawn for a catalogue that is gender-filtered
 * server-side for every student; there is no male string anywhere in the
 * drawing. Lifted as drawn and reported — see the slice report.
 */
export const HALLS_SUB =
  "Tap in order of preference — tap again to remove. Only halls for women " +
  "are shown, from your record."

/** The first chip (js:692). */
export const ANY_ROOM_TYPE_LABEL = "Any room type"

/**
 * The canvas's `RT` key order (js:63), which `RoomTypeFee::LABELS` matches.
 *
 * THE ORDER ONLY. The words are the catalogue's `roomTypeLabel`, because they
 * are served; what is not served is which of the three comes first, and the
 * chips are drawn in this order rather than in the halls' order. A `roomType`
 * outside these three has no drawn chip position — see the slice report.
 */
export const ROOM_TYPE_ORDER = ["std4", "std2", "ens2"] as const

export type RoomTypeChip = {
  /** `ROOM_TYPE_ANY`, or the catalogue's own `roomType`. */
  value: string
  label: string
  selected: boolean
}

/** The words the catalogue uses for a room type, or null if no hall has one. */
function roomTypeLabelOf(halls: WireMyHall[], roomType: string): string | null {
  const hall = halls.find((candidate) => candidate.roomType === roomType)

  return hall === undefined ? null : hall.roomTypeLabel
}

/**
 * "Any room type", then one chip per room type PRESENT IN THE CATALOGUE (js:692).
 *
 * The set is the catalogue's and so are the words; only the order is the
 * canvas's. A room type no hall of this student's gender has is not drawn — the
 * canvas's own `filter`, and the reason it is a filter is that a chip that
 * excludes every hall dims the whole list.
 */
export function roomTypeChips(
  halls: WireMyHall[],
  draft: FormDraft
): RoomTypeChip[] {
  const present = ROOM_TYPE_ORDER.filter((roomType) =>
    halls.some((hall) => hall.roomType === roomType)
  )

  return [
    {
      value: ROOM_TYPE_ANY,
      label: ANY_ROOM_TYPE_LABEL,
      selected: draft.rtype === ROOM_TYPE_ANY,
    },
    ...present.map((roomType) => ({
      value: roomType,
      label: roomTypeLabelOf(halls, roomType) ?? roomType,
      selected: draft.rtype === roomType,
    })),
  ]
}

export type HallCard = {
  /** What `preferences` posts back. */
  id: number
  name: string
  /**
   * "Standard · 4 per room · ₦180,000 per session".
   *
   * NULL FOR A HALL THIS CYCLE HAS NOT PRICED. `/me/halls` serves `fee: null`
   * rather than ₦0 for a room type with no `RoomTypeFee` row, deliberately, and
   * the canvas has no reading for one — it always has a fee, because its own
   * `fee()` falls back to 0. Half the sentence is not drawn: "Standard · 4 per
   * room · " is a worse thing to show than one fewer line.
   */
  meta: string | null
  /** "48 vacant beds right now". */
  vacancy: string
  /** "1" · "2" · "3", or "" when this hall is not ranked. */
  rank: string
  ranked: boolean
  /** False when the room-type chip excludes this hall: dim AND inert (js:691). */
  selectable: boolean
  background: string
  border: string
  opacity: string
}

/**
 * The catalogue as the drawn grid of rankable cards (js:688-691).
 *
 * The list, its order, every hall's name, its room type, its fee and its
 * vacancy count are all `/me/halls`. What is local is the rank on the card and
 * whether the chip excludes it.
 */
export function hallCards(halls: WireMyHall[], draft: FormDraft): HallCard[] {
  return halls.map((hall) => {
    const rank = draft.prefs.indexOf(hall.id)
    const ranked = rank >= 0
    const selectable =
      draft.rtype === ROOM_TYPE_ANY || draft.rtype === hall.roomType

    return {
      id: hall.id,
      name: hall.name,
      meta:
        hall.fee === null
          ? null
          : `${hall.roomTypeLabel} · ${hall.fee.display} per session`,
      vacancy: `${hall.vacantBeds} vacant beds right now`,
      rank: ranked ? String(rank + 1) : "",
      ranked,
      selectable,
      background: ranked ? "var(--accent-soft)" : "var(--panel)",
      border: ranked ? "var(--accent-brd)" : "var(--line-strong)",
      opacity: selectable ? "1" : ".45",
    }
  })
}

/**
 * Tapping a hall: ranked halls come off, unranked ones go on the end (js:691).
 *
 * Capped at `MAX_PREFERENCES`, and a tap past the cap does NOTHING rather than
 * displacing the third choice — the canvas's own `else if (p.length < 3)`. The
 * cap is `Application::MAX_PREFERENCES` and the body is refused above it.
 */
export function withHallToggled(draft: FormDraft, hallId: number): FormDraft {
  const rank = draft.prefs.indexOf(hallId)

  if (rank >= 0) {
    const prefs = [...draft.prefs]
    prefs.splice(rank, 1)

    return { ...draft, prefs }
  }

  if (draft.prefs.length >= MAX_PREFERENCES) return draft

  return { ...draft, prefs: [...draft.prefs, hallId] }
}

/**
 * Picking a room-type chip, WHICH PRUNES THE CHOICES IT EXCLUDES (js:692).
 *
 * A ranked hall the new chip no longer admits is dropped from the draft rather
 * than left ranked and dimmed, and the rest keep their order. Without this a
 * student could submit a std2 choice under an ens2 filter they could see was
 * excluding it.
 */
export function withRoomType(
  draft: FormDraft,
  halls: WireMyHall[],
  value: string
): FormDraft {
  const prefs = draft.prefs.filter((id) => {
    if (value === ROOM_TYPE_ANY) return true

    const hall = halls.find((candidate) => candidate.id === id)

    return hall !== undefined && hall.roomType === value
  })

  return { ...draft, rtype: value, prefs }
}

/**
 * The knob's label (template:1291).
 *
 * GENDERED, as `HALLS_SUB` is, and drawn in one reading only. Reported.
 */
export const ANY_HALL_LABEL =
  "If my choices are full, offer me any women's hall"

/** The knob (js:693). */
export function withAnyHall(draft: FormDraft): FormDraft {
  return { ...draft, anyHall: !draft.anyHall }
}

/** The line under step 0 when nothing is ranked yet (js:694). */
export const PICK_A_HALL = "Pick at least one hall"

/**
 * "1. Moremi Hall" for each ranked choice, NUMBERED BY ITS PLACE IN THE DRAFT.
 *
 * A ranked id the catalogue no longer carries contributes no entry and does not
 * renumber the others: a hall closed to allocation since the application was
 * submitted leaves a seeded id with no name behind it, and the canvas's own
 * `hallOf(st, id).name` throws on that. The remaining choices keep the numbers
 * the student gave them, which is the part of this line that is load-bearing.
 */
export function rankedHallNames(
  halls: WireMyHall[],
  prefs: number[]
): string[] {
  return prefs.flatMap((id, index) => {
    const hall = halls.find((candidate) => candidate.id === id)

    return hall === undefined ? [] : [`${index + 1}. ${hall.name}`]
  })
}

/** Step 0's own summary line (js:694) — three spaces between choices. */
export function prefLine(halls: WireMyHall[], draft: FormDraft): string {
  const names = rankedHallNames(halls, draft.prefs)

  return names.length === 0 ? PICK_A_HALL : names.join("   ")
}

// --- step 1 · priority ------------------------------------------------------

export const PRIORITY_TITLE = "Priority group"

/** The sentence every reading of `autoLine` is followed by (template:1297). */
export const PRIORITY_TAIL =
  "Priority groups are allocated before the general ballot."

const FRESHER_AUTO_LINE = "As a fresher you're already in a priority group."

const FINAL_AUTO_LINE =
  "As a final-year student you're already in a priority group."

/**
 * Which automatic group the student's own level earns them (js:697).
 *
 * THE LEVELS ARE THE CANVAS'S AND ARE NOT SERVED. The server publishes
 * `PriorityClaim::AUTOMATIC_BY_LEVEL` — `100L => fresher`, `400L`/`500L` =>
 * `final` — and `GET /me/cycle` does not carry it, so these three branches are a
 * verbatim lift of an unserved mapping: a cycle that automated a third level
 * would leave this copy wrong and say nothing. Reported.
 *
 * Null for a student whose record carries no level, because the third branch
 * prints the level in the middle of the sentence and there is no reading of it
 * without one.
 */
export function autoLine(level: string | null): string | null {
  if (level === null || level === "") return null
  if (level === "100L") return FRESHER_AUTO_LINE
  if (level === "400L" || level === "500L") return FINAL_AUTO_LINE

  return (
    "Fresher and final-year priority are read from your record — " +
    `${level} isn't either.`
  )
}

/**
 * `PRIO` (js:65-72), VERBATIM, including the two entries no form may offer.
 *
 * THE LABELS AND DESCRIPTIONS ARE DELIBERATELY NOT SERVED
 * (controller:200-206): what `/me/cycle` carries is the membership —
 * `claimableGroups` — so that a seventh group or a group moved into the
 * automatic pair changes the form without anybody editing a client, while the
 * group's wording stays the design's. `selfClaimable` is the canvas's own `p[3]`
 * and is kept beside the copy for the record; the list the form offers is
 * decided by `claimableGroups`, not by this flag.
 */
export const PRIORITY_GROUPS = [
  {
    type: "medical",
    label: "Medical or disability",
    description:
      "Needs a medical report — the registry verifies it before allocation",
    selfClaimable: true,
  },
  {
    type: "final",
    label: "Final year",
    description: "Read from your record (400L / 500L) — nothing to upload",
    selfClaimable: false,
  },
  {
    type: "fresher",
    label: "Fresher",
    description: "Read from your record (100L) — nothing to upload",
    selfClaimable: false,
  },
  {
    type: "intl",
    label: "International student",
    description: "Needs your passport data page",
    selfClaimable: true,
  },
  {
    type: "sports",
    label: "University sports team",
    description: "Needs a letter from the Sports Council",
    selfClaimable: true,
  },
  {
    type: "union",
    label: "Student union executive",
    description: "Needs a letter from the Dean of Student Affairs",
    selfClaimable: true,
  },
] as const

/** `PNAME` (js:74) — a group's drawn name, or null when none is drawn for it. */
export function priorityName(type: string): string | null {
  const group = PRIORITY_GROUPS.find((candidate) => candidate.type === type)

  return group === undefined ? null : group.label
}

/** The first claim row, which is not a group (js:695). */
export const CLAIM_NONE_LABEL = "None of these"
export const CLAIM_NONE_DESCRIPTION =
  "Your application goes into the general ballot"

export type ClaimOption = {
  /** What `claimType` posts. */
  type: string
  label: string
  description: string
  selected: boolean
  background: string
  border: string
  dot: string
}

/**
 * "None of these", then the groups this student may claim for themselves
 * (js:695).
 *
 * MEMBERSHIP IS THE SERVER'S, IN TWO TERMS AND BOTH REQUIRED. A group is
 * offered when it is in `claimableGroups` — `PriorityClaim::selfClaimableTypes()`,
 * the same expression the submit validator reads — AND the cycle has it switched
 * on in `priorityGroups`. The first bars `fresher` and `final`, which are read
 * off the record; the second is the registry's own per-cycle switch. The canvas
 * had both terms as `p[3] && cy.prio[p[0]]`, where the first was a client-side
 * flag nothing kept in step with the validator.
 *
 * ORDER IS `PRIORITY_GROUPS`'S, not `claimableGroups`', because the order is
 * drawn and the membership is served. A claimable group `PRIORITY_GROUPS` does
 * not carry is NOT DRAWN: it has no label and no description anywhere in the
 * drawing, and a row reading its wire type would be copy this file invented.
 * Reported.
 */
export function claimOptions(
  cycle: Pick<WireMyCycle, "claimableGroups" | "priorityGroups">,
  draft: FormDraft
): ClaimOption[] {
  const offered = PRIORITY_GROUPS.filter(
    (group) =>
      cycle.claimableGroups.includes(group.type) &&
      cycle.priorityGroups[group.type] === true
  )

  return [
    {
      type: CLAIM_NONE,
      label: CLAIM_NONE_LABEL,
      description: CLAIM_NONE_DESCRIPTION,
    },
    ...offered.map((group) => ({
      type: group.type,
      label: group.label,
      description: group.description,
    })),
  ].map((option) => {
    const selected = draft.claim === option.type

    return {
      ...option,
      selected,
      background: selected ? "var(--accent-soft)" : "var(--panel)",
      border: selected ? "var(--accent-brd)" : "var(--line-strong)",
      dot: selected ? "var(--accent)" : "transparent",
    }
  })
}

/**
 * Picking a claim, WHICH CLEARS THE DOCUMENT WHEN THE CLAIM CHANGES (js:695).
 *
 * A medical report is not a passport data page. Re-tapping the claim already
 * selected keeps the file, because that tap changed nothing.
 */
export function withClaim(draft: FormDraft, type: string): FormDraft {
  return {
    ...draft,
    claim: type,
    doc: type === draft.claim ? draft.doc : "",
  }
}

/** The file-input's label (template:1307). */
export const ATTACH_DOCUMENT = "Attach document"

/**
 * The chosen file, BY NAME ONLY (js:698).
 *
 * THERE IS NO UPLOAD ENDPOINT IN THIS TREE. The canvas's handler stores
 * `f.name` and nothing else, and `claimDocument` is validated as a
 * `string|max:255` — so what the form can post is a filename, and the file the
 * student picked goes nowhere. Lifted as drawn, because the alternative is
 * inventing a route and the progress and error copy for one. Reported.
 */
export function withDocument(draft: FormDraft, filename: string): FormDraft {
  return { ...draft, doc: filename }
}

/** The note's placeholder (template:1310). */
export const NOTE_PLACEHOLDER = "Anything the registry should know (optional)"

export function withNote(draft: FormDraft, note: string): FormDraft {
  return { ...draft, note }
}

/** Whether step 1 asks for a document at all (js:698). */
export function claimNeedsDocument(draft: FormDraft): boolean {
  return draft.claim !== CLAIM_NONE
}

// --- step 2 · roommate ------------------------------------------------------

export const ROOMMATE_TITLE = "Roommate (optional)"

export const ROOMMATE_SUB =
  "Honoured only if they name you too and you're both offered beds in the " +
  "same hall."

/** The field's placeholder (template:1319) — the canvas's own example year. */
export const ROOMMATE_PLACEHOLDER = "UNILAG/2023/12345"

/**
 * The format the drawn field insists on (js:701).
 *
 * TENANT-SPECIFIC, AND THE SERVER HAS NO SUCH RULE: `roommateMatric` is
 * validated `nullable|string|max:64`. This pattern is one school's numbering, so
 * lifting it puts a client gate in front of an API that has none and a school
 * with another matric format would be refused by a pattern nobody serves. It is
 * lifted because it is the drawn predicate `stepOk` reads, and it is named here
 * so that it is one line to change. Reported.
 */
export const MATRIC_PATTERN = /^UNILAG\/\d{4}\/\d{5}$/

export const ROOMMATE_FORMAT_ERROR =
  "Use the full matric number — UNILAG/2024/12345"

export const ROOMMATE_SELF_ERROR = "That's your own matric number"

/**
 * The typed matric, UPPERCASED (js:700).
 *
 * The canvas uppercases on change, which is also what makes the self-check
 * below an exact comparison: both sides are upper case for a school whose
 * matric numbers are.
 */
export function withRoommate(draft: FormDraft, typed: string): FormDraft {
  return { ...draft, mate: typed.toUpperCase() }
}

/**
 * Which of the two errors the field is reading, or "" for neither (js:701).
 *
 * THE EMPTY FIELD IS CHECKED FIRST, which the canvas gets for free and this
 * cannot. Its `ME.matric` is always a real matric, so `"" === ME.matric` is
 * false and an untouched field reads clean; `student.matric` is nullable here,
 * and without this guard a student whose record carries no matric would be told
 * they had named themselves before typing anything.
 */
export function roommateError(mate: string, ownMatric: string | null): string {
  if (mate === "") return ""
  if (!MATRIC_PATTERN.test(mate)) return ROOMMATE_FORMAT_ERROR
  if (ownMatric !== null && mate === ownMatric) return ROOMMATE_SELF_ERROR

  return ""
}

/** `mateBad` (js:705) — the gate step 2 is held by. */
export function roommateIsBad(mate: string, ownMatric: string | null): boolean {
  return roommateError(mate, ownMatric) !== ""
}

// --- step 3 · rules ---------------------------------------------------------

export const RULES_TITLE = "Hall rules"

export type RuleRow = {
  key: RuleKey
  /**
   * NULL FOR THE CHECK-IN UNDERTAKING WHEN THE CYCLE HAS NO WINDOW. The
   * sentence names the window and `checkin_from` / `checkin_to` are nullable
   * columns; the row is still drawn and still tickable, because dropping it
   * would leave a form `stepOk` can never clear. Reported.
   */
  text: string | null
  on: boolean
}

/**
 * The four undertakings (js:702), two of them quoting the cycle.
 *
 * All four are `accepted` by the validator, so each is a refusal and not a
 * default — they are what the student says about a deadline that repossesses
 * their bed.
 */
export function ruleRows(
  cycle: Pick<WireMyCycle, "offerHours" | "checkinFrom" | "checkinTo">,
  draft: FormDraft
): RuleRow[] {
  const window = checkInWindow(cycle.checkinFrom, cycle.checkinTo)

  return [
    {
      key: "pay" as const,
      text:
        `I'll pay within ${cycle.offerHours} hours of an offer, or it lapses ` +
        "and the bed goes to the next student",
    },
    {
      key: "checkin" as const,
      text:
        window === null
          ? null
          : `I'll check in during ${window} with my student ID`,
    },
    {
      key: "rules" as const,
      text:
        "I've read the hall rules — visitors out by 21:00, quiet hours " +
        "22:00–06:00, no cooking appliances in rooms",
    },
    {
      key: "true" as const,
      text: "My details are true — a false priority claim cancels my allocation",
    },
  ].map((rule) => ({ ...rule, on: draft.rules[rule.key] }))
}

/**
 * Whether all four undertakings can be read at all.
 *
 * A HANDLE FOR WHATEVER OPENS THE FORM, not a state of its own: a student asked
 * to tick a sentence that is missing has been asked nothing, and this says so
 * before the form is mounted rather than after.
 */
export function ruleRowsAreDrawable(
  cycle: Pick<WireMyCycle, "offerHours" | "checkinFrom" | "checkinTo">
): boolean {
  return ruleRows(cycle, EMPTY_DRAFT).every((rule) => rule.text !== null)
}

/** One knob (js:703). */
export function withRule(draft: FormDraft, key: RuleKey): FormDraft {
  return { ...draft, rules: { ...draft.rules, [key]: !draft.rules[key] } }
}

// --- step 4 · review --------------------------------------------------------

export const REVIEW_TITLE = "Check and submit"

export type ReviewRow = {
  k: string
  /** Null for a row whose value has no drawn reading — the row is dropped. */
  v: string | null
}

/**
 * The five rows of the review (js:707-708).
 *
 * "If my choices are full" IS GENDERED in its yes reading — "Offer me any
 * women's hall" — as `ANY_HALL_LABEL` and `HALLS_SUB` are. Reported.
 *
 * "Priority" reads null, and the row is dropped, for a claim type no drawn group
 * carries: a seventh group added server-side arrives with no label, and printing
 * its wire type where a name belongs would be copy invented here. The canvas's
 * `PNAME[F.claim]` yields `undefined` and prints it.
 */
export function reviewRows(halls: WireMyHall[], draft: FormDraft): ReviewRow[] {
  const claimed = priorityName(draft.claim)

  return [
    { k: "Halls", v: rankedHallNames(halls, draft.prefs).join(" · ") },
    {
      k: "Room type",
      v:
        draft.rtype === ROOM_TYPE_ANY
          ? "Any"
          : roomTypeLabelOf(halls, draft.rtype),
    },
    {
      k: "If my choices are full",
      v: draft.anyHall
        ? "Offer me any women's hall"
        : "Waitlist me for my choices only",
    },
    {
      k: "Priority",
      v:
        draft.claim === CLAIM_NONE
          ? "None"
          : claimed === null
            ? null
            : `${claimed} · ${draft.doc}`,
    },
    { k: "Roommate", v: draft.mate === "" ? "None" : draft.mate },
  ]
}

// --- the footer -------------------------------------------------------------

export const CANCEL = "Cancel"
export const BACK = "Back"
export const CONTINUE = "Continue"
export const SAVE_CHANGES = "Save changes"
export const SUBMIT_APPLICATION = "Submit application"

/**
 * `stepOk` (js:706) — whether the footer's primary is live on this step.
 *
 * Step 4 is always ready, because the four steps behind it were each gated on
 * the way through. Every one of these mirrors a rule the body is refused on:
 * `preferences.min`, `claimDocument`'s `required`, the self-naming roommate
 * check, and the four `accepted` acknowledgements.
 */
export function stepIsComplete(
  draft: FormDraft,
  step: number,
  ownMatric: string | null
): boolean {
  if (step === 0) return draft.prefs.length > 0
  if (step === 1) return draft.claim === CLAIM_NONE || draft.doc !== ""
  if (step === 2) return !roommateIsBad(draft.mate, ownMatric)
  if (step === 3) return RULE_KEYS.every((key) => draft.rules[key])

  return true
}

/**
 * The five hints (js:711) — "" on a step that is ready.
 *
 * Each mirrors `SubmitApplicationRequest`'s own message for the same rule
 * (:159-165), so a student reading the hint and a student reading a 422 are
 * reading the same sentence.
 */
export const STEP_HINTS = [
  "Pick at least one hall",
  "Attach the document this claim needs",
  "Fix the roommate's matric number",
  "Tick all four to continue",
  "",
] as const

export function stepHint(
  draft: FormDraft,
  step: number,
  ownMatric: string | null
): string {
  if (stepIsComplete(draft, step, ownMatric)) return ""

  return STEP_HINTS[step] ?? ""
}

/**
 * The primary's label (js:709).
 *
 * "Save changes" ONLY FOR AN APPLICATION THAT IS STILL `SUBMITTED`, which is
 * the one status the edit is open in — it is also the status `acTrack.edit`
 * opens the form from, and the two agree deliberately: a form opened over a
 * WAITLISTED application would say "Submit application" and post to a route
 * that refuses it.
 */
export function nextLabel(
  step: number,
  application: WireMyApplication | null
): string {
  if (step < REVIEW_STEP) return CONTINUE

  return application !== null && application.status === "SUBMITTED"
    ? SAVE_CHANGES
    : SUBMIT_APPLICATION
}

// --- what the footer posts --------------------------------------------------

/**
 * The canvas's four rule keys, UNDER THE NAMES THE BODY TAKES.
 *
 * `checkin` → `checkIn` and `true` → `details`. Not a gap — a mapping — and it
 * is written down because posting the drawn keys verbatim is a 422 on all four
 * `accepted` rules at once, which is the one way a verbatim lift of this form
 * could not work.
 */
export function acknowledgements(
  rules: Record<RuleKey, boolean>
): SubmitAcknowledgements {
  return {
    pay: rules.pay,
    checkIn: rules.checkin,
    rules: rules.rules,
    details: rules.true,
  }
}

/**
 * The draft as `POST /me/application` takes it.
 *
 * THE CLAIM IS ALL-OR-NOTHING, as the canvas writes it (js:717): a "none" claim
 * carries neither a note nor a document, because the note's textarea and the
 * file input are both drawn INSIDE the `needDoc` branch and a student who
 * claimed nothing was never shown either. The validator agrees from the other
 * side — `claimDocument` is `exclude_if:claimType,none` — so sending a document
 * with "none" is sending a field that is thrown away.
 *
 * `roommateMatric` goes as null and not "" for an empty field, which is the
 * shape the API's own tests post.
 */
export function submitBody(draft: FormDraft): SubmitApplicationBody {
  const body: SubmitApplicationBody = {
    preferences: [...draft.prefs],
    roomType: draft.rtype,
    anyHall: draft.anyHall,
    claimType: draft.claim,
    roommateMatric: draft.mate === "" ? null : draft.mate,
    acknowledgements: acknowledgements(draft.rules),
  }

  if (draft.claim === CLAIM_NONE) return body

  return { ...body, claimNote: draft.note.trim(), claimDocument: draft.doc }
}

/**
 * The same draft as `PUT /me/application` takes it.
 *
 * THE DRAWN FORM ALWAYS SENDS THE CLAIM, and that is why this is not simply the
 * submit body. `EditApplicationRequest` makes `claimType` `sometimes` so that a
 * body saying nothing about the claim means "I did not touch it" rather than
 * "clear it" — but the drawn form holds all five steps in one local draft and
 * has a claim in it either way, seeded from the application it is editing. What
 * the optionality protects is the document: a re-opened form has no file in its
 * file input, so `seedFromApplication()` re-posts the stored filename, and an
 * edit that posted a null there would delete a pending medical claim's report.
 */
export function editBody(draft: FormDraft): EditApplicationBody {
  return submitBody(draft)
}

/** The notice a submit leaves behind (js:729) — the cycle's own date. */
export function submittedNotice(allocDate: string | null): string | null {
  const on = longDate(allocDate)

  return on === null ? null : `Application submitted — allocation runs ${on}`
}

/** The notice an edit leaves behind (js:729). */
export function savedNotice(appCloseAt: string | null): string | null {
  const on = longDate(appCloseAt)

  return on === null ? null : `Changes saved — you can edit until ${on}`
}

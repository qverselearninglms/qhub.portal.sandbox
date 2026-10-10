import { describe, expect, it } from "vitest"

import {
  acknowledgements,
  ANY_HALL_LABEL,
  ANY_ROOM_TYPE_LABEL,
  autoLine,
  checkInWindow,
  claimNeedsDocument,
  claimOptions,
  CLAIM_NONE,
  CLAIM_NONE_DESCRIPTION,
  CLAIM_NONE_LABEL,
  editBody,
  EMPTY_DRAFT,
  hallCards,
  HALLS_SUB,
  HALLS_TITLE,
  longDate,
  MAX_PREFERENCES,
  nextLabel,
  nextStep,
  PICK_A_HALL,
  prefLine,
  previousStep,
  PRIORITY_GROUPS,
  PRIORITY_TAIL,
  priorityName,
  rankedHallNames,
  reviewRows,
  ROOMMATE_FORMAT_ERROR,
  ROOMMATE_SELF_ERROR,
  ROOMMATE_SUB,
  roommateError,
  roommateIsBad,
  ROOM_TYPE_ANY,
  roomTypeChips,
  ruleRows,
  ruleRowsAreDrawable,
  seedFromApplication,
  stepHint,
  stepIsComplete,
  stepRail,
  STEP_HINTS,
  STEP_NAMES,
  submitBody,
  submittedNotice,
  savedNotice,
  withAnyHall,
  withClaim,
  withDocument,
  withHallToggled,
  withNote,
  withRoommate,
  withRoomType,
  withRule,
  type FormDraft,
} from "@/modules/learn/data/accommodationForm"
import type {
  WireMyApplication,
  WireMyCycle,
  WireMyHall,
} from "@/services/myAccommodationApi"

/**
 * The five-step form's model, against the shapes the API actually serves.
 *
 * Every assertion below names a drawn string or a drawn predicate and cites the
 * canvas line it came from, so that a lift that drifts fails here rather than on
 * a screen. The branches the canvas does NOT draw — a hall with no fee, a
 * student with no level, a cycle with no check-in window, a claim type no group
 * carries — are asserted too, because each of them is a withholding this file
 * chose and a later edit could quietly turn into a placeholder.
 */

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
  hall({
    id: 3,
    code: "KOF",
    name: "Kofo Ademola Hall",
    roomType: "ens2",
    roomTypeLabel: "En-suite · 2 per room",
    bedsPerRoom: 2,
    fee: { minor: 31_000_000, display: "₦310,000" },
    vacantBeds: 4,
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

const application = (over: Partial<WireMyApplication> = {}) =>
  ({
    id: 11,
    status: "SUBMITTED",
    level: "200L",
    gender: "F",
    preferences: [1, 2],
    preferenceCodes: ["MOR", "FAG"],
    preferenceNames: ["Moremi Hall", "Fagunwa Hall"],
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
    ...over,
  }) satisfies WireMyApplication

const draftWith = (over: Partial<FormDraft>): FormDraft => ({
  ...EMPTY_DRAFT,
  ...over,
})

// --- dates ------------------------------------------------------------------

describe("the two date readings (js:18, js:33)", () => {
  it("writes a date as the canvas does", () => {
    expect(longDate("2026-10-17T23:59:00+01:00")).toBe("17 Oct 2026")
  })

  it("returns null for an instant that is absent or unparseable", () => {
    expect(longDate(null)).toBeNull()
    expect(longDate("")).toBeNull()
    expect(longDate("not a date")).toBeNull()
  })

  it("writes the year once when the window does not cross one", () => {
    expect(
      checkInWindow("2026-10-26T09:00:00+01:00", "2026-11-01T17:00:00+01:00")
    ).toBe("26 Oct – 1 Nov 2026")
  })

  it("writes the year twice when the window crosses one", () => {
    expect(
      checkInWindow("2026-12-28T09:00:00+01:00", "2027-01-04T17:00:00+01:00")
    ).toBe("28 Dec 2026 – 4 Jan 2027")
  })

  it("returns null when either end is missing", () => {
    expect(checkInWindow(null, "2026-11-01T17:00:00+01:00")).toBeNull()
    expect(checkInWindow("2026-10-26T09:00:00+01:00", null)).toBeNull()
  })
})

// --- the rail ---------------------------------------------------------------

describe("the step rail (js:687)", () => {
  it("numbers the five drawn names", () => {
    expect(stepRail(0).map((entry) => entry.label)).toEqual([
      "1. Halls",
      "2. Priority",
      "3. Roommate",
      "4. Rules",
      "5. Review",
    ])
    expect(STEP_NAMES.length).toBe(5)
  })

  it("colours done, current and still-to-come differently", () => {
    const rail = stepRail(2)

    expect(rail[1]).toMatchObject({ color: "var(--accent)", weight: 500 })
    expect(rail[2]).toMatchObject({ color: "var(--txt)", weight: 600 })
    expect(rail[3]).toMatchObject({ color: "var(--txt4)", weight: 500 })
  })

  it("accents the bar up to and including the current step", () => {
    expect(stepRail(2).map((entry) => entry.bar)).toEqual([
      "var(--accent)",
      "var(--accent)",
      "var(--accent)",
      "var(--line-strong)",
      "var(--line-strong)",
    ])
  })

  it("holds at both ends rather than wrapping (js:712, js:714)", () => {
    expect(previousStep(0)).toBe(0)
    expect(nextStep(4)).toBe(4)
    expect(nextStep(0)).toBe(1)
    expect(previousStep(4)).toBe(3)
  })
})

// --- step 0 -----------------------------------------------------------------

describe("step 0 · the halls (js:688-694)", () => {
  it("draws the canvas's own title and sub-line", () => {
    expect(HALLS_TITLE).toBe("Rank up to three halls")
    expect(HALLS_SUB).toBe(
      "Tap in order of preference — tap again to remove. Only halls for " +
        "women are shown, from your record."
    )
  })

  it("opens with 'Any room type' and one chip per room type in the catalogue", () => {
    expect(roomTypeChips(HALLS, EMPTY_DRAFT).map((chip) => chip.label)).toEqual(
      [
        ANY_ROOM_TYPE_LABEL,
        "Standard · 4 per room",
        "Standard · 2 per room",
        "En-suite · 2 per room",
      ]
    )
  })

  it("leaves out a room type no hall in the catalogue has", () => {
    expect(
      roomTypeChips([HALLS[0]], EMPTY_DRAFT).map((chip) => chip.value)
    ).toEqual([ROOM_TYPE_ANY, "std4"])
  })

  it("marks the selected chip and only that one", () => {
    const chips = roomTypeChips(HALLS, draftWith({ rtype: "ens2" }))

    expect(
      chips.filter((chip) => chip.selected).map((chip) => chip.value)
    ).toEqual(["ens2"])
  })

  it("composes each card's meta out of the served label and fee", () => {
    expect(hallCards(HALLS, EMPTY_DRAFT)[0]).toMatchObject({
      id: 1,
      name: "Moremi Hall",
      meta: "Standard · 4 per room · ₦180,000 per session",
      vacancy: "48 vacant beds right now",
      rank: "",
      ranked: false,
      selectable: true,
      background: "var(--panel)",
      border: "var(--line-strong)",
      opacity: "1",
    })
  })

  it("draws NO meta at all for a hall this cycle has not priced", () => {
    const cards = hallCards([hall({ fee: null })], EMPTY_DRAFT)

    expect(cards[0].meta).toBeNull()
    expect(cards[0].vacancy).toBe("48 vacant beds right now")
  })

  it("numbers a ranked card and tints it", () => {
    const cards = hallCards(HALLS, draftWith({ prefs: [2, 1] }))

    expect(cards[0]).toMatchObject({
      rank: "2",
      ranked: true,
      background: "var(--accent-soft)",
      border: "var(--accent-brd)",
    })
    expect(cards[1].rank).toBe("1")
  })

  it("dims and refuses a card the room-type chip excludes", () => {
    const cards = hallCards(HALLS, draftWith({ rtype: "ens2" }))

    expect(cards[0]).toMatchObject({ selectable: false, opacity: ".45" })
    expect(cards[2]).toMatchObject({ selectable: true, opacity: "1" })
  })

  it("ranks on tap, unranks on a second tap, and keeps the rest in order", () => {
    const one = withHallToggled(EMPTY_DRAFT, 2)
    const two = withHallToggled(one, 1)

    expect(two.prefs).toEqual([2, 1])
    expect(withHallToggled(two, 2).prefs).toEqual([1])
  })

  it("does nothing at all past the cap rather than displacing a choice", () => {
    const full = draftWith({ prefs: [1, 2, 3] })

    expect(MAX_PREFERENCES).toBe(3)
    expect(withHallToggled(full, 4).prefs).toEqual([1, 2, 3])
  })

  it("prunes the choices a newly picked room type excludes", () => {
    const picked = draftWith({ prefs: [1, 2, 3] })

    expect(withRoomType(picked, HALLS, "std2").prefs).toEqual([2])
    expect(withRoomType(picked, HALLS, ROOM_TYPE_ANY).prefs).toEqual([1, 2, 3])
  })

  it("draws the any-hall knob's one gendered reading", () => {
    expect(ANY_HALL_LABEL).toBe(
      "If my choices are full, offer me any women's hall"
    )
    expect(EMPTY_DRAFT.anyHall).toBe(true)
    expect(withAnyHall(EMPTY_DRAFT).anyHall).toBe(false)
  })

  it("reads 'Pick at least one hall' until something is ranked", () => {
    expect(prefLine(HALLS, EMPTY_DRAFT)).toBe(PICK_A_HALL)
    expect(PICK_A_HALL).toBe("Pick at least one hall")
  })

  it("numbers the ranked halls with three spaces between them", () => {
    expect(prefLine(HALLS, draftWith({ prefs: [1, 2] }))).toBe(
      "1. Moremi Hall   2. Fagunwa Hall"
    )
  })

  it("keeps the numbers the student gave when a ranked hall has left the catalogue", () => {
    expect(rankedHallNames(HALLS, [99, 2])).toEqual(["2. Fagunwa Hall"])
  })
})

// --- step 1 -----------------------------------------------------------------

describe("step 1 · the priority claim (js:695-698)", () => {
  it("carries PRIO verbatim, including the two no form may offer", () => {
    expect(
      PRIORITY_GROUPS.map((group) => [group.type, group.selfClaimable])
    ).toEqual([
      ["medical", true],
      ["final", false],
      ["fresher", false],
      ["intl", true],
      ["sports", true],
      ["union", true],
    ])
    expect(priorityName("medical")).toBe("Medical or disability")
    expect(priorityName("final")).toBe("Final year")
  })

  it("has no name for a group it does not carry", () => {
    expect(priorityName("postgrad")).toBeNull()
  })

  it("offers 'None of these' first, then the claimable groups in PRIO's order", () => {
    const options = claimOptions(cycle(), EMPTY_DRAFT)

    expect(options.map((option) => option.type)).toEqual([
      CLAIM_NONE,
      "medical",
      "intl",
      "sports",
      "union",
    ])
    expect(options[0]).toMatchObject({
      label: CLAIM_NONE_LABEL,
      description: CLAIM_NONE_DESCRIPTION,
    })
    expect(CLAIM_NONE_LABEL).toBe("None of these")
    expect(CLAIM_NONE_DESCRIPTION).toBe(
      "Your application goes into the general ballot"
    )
  })

  it("draws each group's description from PRIO", () => {
    const options = claimOptions(cycle(), EMPTY_DRAFT)

    expect(options.map((option) => option.description)).toEqual([
      "Your application goes into the general ballot",
      "Needs a medical report — the registry verifies it before allocation",
      "Needs your passport data page",
      "Needs a letter from the Sports Council",
      "Needs a letter from the Dean of Student Affairs",
    ])
  })

  it("withholds a group the cycle has switched off", () => {
    const off = cycle({
      priorityGroups: {
        medical: false,
        intl: true,
        sports: true,
        union: true,
      },
    })

    expect(claimOptions(off, EMPTY_DRAFT).map((option) => option.type)).toEqual(
      [CLAIM_NONE, "intl", "sports", "union"]
    )
  })

  it("withholds the automatic pair even when the cycle runs them", () => {
    const options = claimOptions(cycle(), EMPTY_DRAFT)

    expect(options.map((option) => option.type)).not.toContain("fresher")
    expect(options.map((option) => option.type)).not.toContain("final")
  })

  it("draws NO row for a claimable group no drawn group carries", () => {
    const seventh = cycle({
      claimableGroups: ["medical", "postgrad"],
      priorityGroups: { medical: true, postgrad: true },
    })

    expect(
      claimOptions(seventh, EMPTY_DRAFT).map((option) => option.type)
    ).toEqual([CLAIM_NONE, "medical"])
  })

  it("tints the selected row and only that one", () => {
    const options = claimOptions(cycle(), draftWith({ claim: "sports" }))
    const selected = options.find((option) => option.type === "sports")

    expect(selected).toMatchObject({
      selected: true,
      background: "var(--accent-soft)",
      border: "var(--accent-brd)",
      dot: "var(--accent)",
    })
    expect(options[0]).toMatchObject({
      background: "var(--panel)",
      border: "var(--line-strong)",
      dot: "transparent",
    })
  })

  it("clears the document when the claim changes and keeps it when it does not", () => {
    const held = draftWith({ claim: "medical", doc: "report.pdf" })

    expect(withClaim(held, "intl").doc).toBe("")
    expect(withClaim(held, "medical").doc).toBe("report.pdf")
  })

  it("asks for a document for every claim but 'none'", () => {
    expect(claimNeedsDocument(EMPTY_DRAFT)).toBe(false)
    expect(claimNeedsDocument(draftWith({ claim: "medical" }))).toBe(true)
  })

  it("keeps the chosen file's name and nothing else", () => {
    expect(withDocument(EMPTY_DRAFT, "passport.jpg").doc).toBe("passport.jpg")
  })

  it("keeps the note as typed", () => {
    expect(withNote(EMPTY_DRAFT, "  on file  ").note).toBe("  on file  ")
  })

  it("reads the automatic line off the student's own level", () => {
    expect(autoLine("100L")).toBe(
      "As a fresher you're already in a priority group."
    )
    expect(autoLine("400L")).toBe(
      "As a final-year student you're already in a priority group."
    )
    expect(autoLine("500L")).toBe(
      "As a final-year student you're already in a priority group."
    )
    expect(autoLine("200L")).toBe(
      "Fresher and final-year priority are read from your record — 200L " +
        "isn't either."
    )
  })

  it("withholds the automatic line for a record with no level on it", () => {
    expect(autoLine(null)).toBeNull()
    expect(autoLine("")).toBeNull()
  })

  it("follows every reading with the same tail", () => {
    expect(PRIORITY_TAIL).toBe(
      "Priority groups are allocated before the general ballot."
    )
  })
})

// --- step 2 -----------------------------------------------------------------

describe("step 2 · the roommate (js:700-701, js:705)", () => {
  it("draws the canvas's sub-line", () => {
    expect(ROOMMATE_SUB).toBe(
      "Honoured only if they name you too and you're both offered beds in " +
        "the same hall."
    )
  })

  it("uppercases what is typed", () => {
    expect(withRoommate(EMPTY_DRAFT, "unilag/2023/41207").mate).toBe(
      "UNILAG/2023/41207"
    )
  })

  it("reads clean for an empty field", () => {
    expect(roommateError("", "UNILAG/2023/41207")).toBe("")
    expect(roommateIsBad("", "UNILAG/2023/41207")).toBe(false)
  })

  it("reads clean for an empty field even when no matric is served", () => {
    expect(roommateError("", null)).toBe("")
    expect(roommateIsBad("", null)).toBe(false)
  })

  it("names the format first", () => {
    expect(roommateError("UNILAG/2023", "UNILAG/2023/41207")).toBe(
      ROOMMATE_FORMAT_ERROR
    )
    expect(ROOMMATE_FORMAT_ERROR).toBe(
      "Use the full matric number — UNILAG/2024/12345"
    )
  })

  it("names the student's own matric back to them", () => {
    expect(roommateError("UNILAG/2023/41207", "UNILAG/2023/41207")).toBe(
      ROOMMATE_SELF_ERROR
    )
    expect(ROOMMATE_SELF_ERROR).toBe("That's your own matric number")
  })

  it("accepts a well-formed matric that is somebody else's", () => {
    expect(roommateError("UNILAG/2024/12345", "UNILAG/2023/41207")).toBe("")
    expect(roommateIsBad("UNILAG/2024/12345", "UNILAG/2023/41207")).toBe(false)
  })
})

// --- step 3 -----------------------------------------------------------------

describe("step 3 · the four undertakings (js:702)", () => {
  it("quotes the cycle's own hours and window", () => {
    const rows = ruleRows(cycle(), EMPTY_DRAFT)

    expect(rows.map((row) => row.key)).toEqual([
      "pay",
      "checkin",
      "rules",
      "true",
    ])
    expect(rows[0].text).toBe(
      "I'll pay within 48 hours of an offer, or it lapses and the bed goes " +
        "to the next student"
    )
    expect(rows[1].text).toBe(
      "I'll check in during 26 Oct – 1 Nov 2026 with my student ID"
    )
    expect(rows[2].text).toBe(
      "I've read the hall rules — visitors out by 21:00, quiet hours " +
        "22:00–06:00, no cooking appliances in rooms"
    )
    expect(rows[3].text).toBe(
      "My details are true — a false priority claim cancels my allocation"
    )
  })

  it("withholds only the check-in sentence when the cycle has no window", () => {
    const rows = ruleRows(
      cycle({ checkinFrom: null, checkinTo: null }),
      EMPTY_DRAFT
    )

    expect(rows[1].text).toBeNull()
    expect(rows.filter((row) => row.text === null).length).toBe(1)
    expect(ruleRowsAreDrawable(cycle({ checkinTo: null }))).toBe(false)
    expect(ruleRowsAreDrawable(cycle())).toBe(true)
  })

  it("reports each knob's own state and toggles one at a time", () => {
    const ticked = withRule(EMPTY_DRAFT, "checkin")

    expect(ticked.rules).toEqual({
      pay: false,
      checkin: true,
      rules: false,
      true: false,
    })
    expect(ruleRows(cycle(), ticked).map((row) => row.on)).toEqual([
      false,
      true,
      false,
      false,
    ])
    expect(withRule(ticked, "checkin").rules.checkin).toBe(false)
  })
})

// --- step 4 -----------------------------------------------------------------

describe("step 4 · the review (js:707-708)", () => {
  const full = draftWith({
    prefs: [1, 2],
    rtype: "std4",
    anyHall: true,
    claim: "medical",
    doc: "report.pdf",
    mate: "UNILAG/2024/12345",
  })

  it("draws the five rows with the canvas's own keys", () => {
    expect(reviewRows(HALLS, full).map((row) => row.k)).toEqual([
      "Halls",
      "Room type",
      "If my choices are full",
      "Priority",
      "Roommate",
    ])
  })

  it("joins the halls with ' · ' rather than step 0's three spaces", () => {
    expect(reviewRows(HALLS, full)[0].v).toBe(
      "1. Moremi Hall · 2. Fagunwa Hall"
    )
  })

  it("reads 'Any' for the any-room-type chip and the served label otherwise", () => {
    expect(reviewRows(HALLS, draftWith({ rtype: ROOM_TYPE_ANY }))[1].v).toBe(
      "Any"
    )
    expect(reviewRows(HALLS, full)[1].v).toBe("Standard · 4 per room")
  })

  it("draws both readings of 'If my choices are full'", () => {
    expect(reviewRows(HALLS, full)[2].v).toBe("Offer me any women's hall")
    expect(reviewRows(HALLS, draftWith({ anyHall: false }))[2].v).toBe(
      "Waitlist me for my choices only"
    )
  })

  it("names the claim and the document, or 'None'", () => {
    expect(reviewRows(HALLS, full)[3].v).toBe(
      "Medical or disability · report.pdf"
    )
    expect(reviewRows(HALLS, EMPTY_DRAFT)[3].v).toBe("None")
  })

  it("withholds the priority row for a claim type no drawn group carries", () => {
    expect(reviewRows(HALLS, draftWith({ claim: "postgrad" }))[3].v).toBeNull()
  })

  it("reads the roommate back, or 'None'", () => {
    expect(reviewRows(HALLS, full)[4].v).toBe("UNILAG/2024/12345")
    expect(reviewRows(HALLS, EMPTY_DRAFT)[4].v).toBe("None")
  })
})

// --- the footer -------------------------------------------------------------

describe("the footer's gate and its words (js:706, js:709, js:711)", () => {
  const ticked = { pay: true, checkin: true, rules: true, true: true }

  it("holds step 0 until something is ranked", () => {
    expect(stepIsComplete(EMPTY_DRAFT, 0, "UNILAG/2023/41207")).toBe(false)
    expect(
      stepIsComplete(draftWith({ prefs: [1] }), 0, "UNILAG/2023/41207")
    ).toBe(true)
  })

  it("holds step 1 until a claim that needs a document has one", () => {
    expect(stepIsComplete(EMPTY_DRAFT, 1, null)).toBe(true)
    expect(stepIsComplete(draftWith({ claim: "medical" }), 1, null)).toBe(false)
    expect(
      stepIsComplete(draftWith({ claim: "medical", doc: "r.pdf" }), 1, null)
    ).toBe(true)
  })

  it("holds step 2 only on a roommate the drawn pattern refuses", () => {
    expect(stepIsComplete(EMPTY_DRAFT, 2, "UNILAG/2023/41207")).toBe(true)
    expect(
      stepIsComplete(draftWith({ mate: "12345" }), 2, "UNILAG/2023/41207")
    ).toBe(false)
  })

  it("holds step 3 until all four are ticked", () => {
    expect(stepIsComplete(EMPTY_DRAFT, 3, null)).toBe(false)
    expect(
      stepIsComplete(draftWith({ rules: { ...ticked, true: false } }), 3, null)
    ).toBe(false)
    expect(stepIsComplete(draftWith({ rules: ticked }), 3, null)).toBe(true)
  })

  it("lets step 4 through, because the four behind it were gated", () => {
    expect(stepIsComplete(EMPTY_DRAFT, 4, null)).toBe(true)
  })

  it("reads the hint for the step that is held and nothing when it is not", () => {
    expect(stepHint(EMPTY_DRAFT, 0, null)).toBe("Pick at least one hall")
    expect(stepHint(draftWith({ claim: "medical" }), 1, null)).toBe(
      "Attach the document this claim needs"
    )
    expect(stepHint(draftWith({ mate: "x" }), 2, null)).toBe(
      "Fix the roommate's matric number"
    )
    expect(stepHint(EMPTY_DRAFT, 3, null)).toBe("Tick all four to continue")
    expect(stepHint(draftWith({ prefs: [1] }), 0, null)).toBe("")
    expect(STEP_HINTS[4]).toBe("")
  })

  it("mirrors SubmitApplicationRequest's own messages", () => {
    expect(STEP_HINTS[0]).toBe("Pick at least one hall")
    expect(STEP_HINTS[3]).toBe("Tick all four to continue")
  })

  it("says Continue until the review, then Submit or Save", () => {
    expect(nextLabel(0, null)).toBe("Continue")
    expect(nextLabel(3, null)).toBe("Continue")
    expect(nextLabel(4, null)).toBe("Submit application")
    expect(nextLabel(4, application())).toBe("Save changes")
    expect(nextLabel(4, application({ status: "WAITLISTED" }))).toBe(
      "Submit application"
    )
  })
})

// --- what it posts ----------------------------------------------------------

describe("the body (SubmitApplicationRequest:68-124)", () => {
  const ticked = { pay: true, checkin: true, rules: true, true: true }

  it("renames the canvas's two odd acknowledgement keys", () => {
    expect(acknowledgements(ticked)).toEqual({
      pay: true,
      checkIn: true,
      rules: true,
      details: true,
    })
    expect(
      acknowledgements({ pay: true, checkin: false, rules: true, true: false })
    ).toEqual({ pay: true, checkIn: false, rules: true, details: false })
  })

  it("posts the ids, the room type, the knob and the four ticks", () => {
    const body = submitBody(
      draftWith({ prefs: [2, 1], rtype: "std2", anyHall: false, rules: ticked })
    )

    expect(body).toEqual({
      preferences: [2, 1],
      roomType: "std2",
      anyHall: false,
      claimType: "none",
      roommateMatric: null,
      acknowledgements: {
        pay: true,
        checkIn: true,
        rules: true,
        details: true,
      },
    })
  })

  it("sends neither a note nor a document with a 'none' claim", () => {
    const body = submitBody(
      draftWith({ prefs: [1], claim: "none", note: "hello", doc: "r.pdf" })
    )

    expect(body).not.toHaveProperty("claimNote")
    expect(body).not.toHaveProperty("claimDocument")
  })

  it("sends both with a claim, and trims the note", () => {
    const body = submitBody(
      draftWith({
        prefs: [1],
        claim: "medical",
        note: "  on file  ",
        doc: "r.pdf",
      })
    )

    expect(body.claimType).toBe("medical")
    expect(body.claimNote).toBe("on file")
    expect(body.claimDocument).toBe("r.pdf")
  })

  it("sends the roommate as null for an empty field and as typed otherwise", () => {
    expect(submitBody(EMPTY_DRAFT).roommateMatric).toBeNull()
    expect(
      submitBody(draftWith({ mate: "UNILAG/2024/12345" })).roommateMatric
    ).toBe("UNILAG/2024/12345")
  })

  it("posts the same body on an edit, claim and all", () => {
    const edited = draftWith({
      prefs: [1],
      claim: "medical",
      doc: "report.pdf",
      rules: ticked,
    })

    expect(editBody(edited)).toEqual(submitBody(edited))
    expect(editBody(edited).claimDocument).toBe("report.pdf")
  })
})

// --- the edit's seeding -----------------------------------------------------

describe("seedFromApplication (js:758)", () => {
  it("re-opens the form on what was submitted", () => {
    const seeded = seedFromApplication(
      application({
        preferences: [3, 1],
        roomType: "ens2",
        anyHall: false,
        roommateMatric: "UNILAG/2024/12345",
        claim: {
          type: "medical",
          status: "PENDING",
          auto: false,
          note: "on file with the clinic",
          document: "report.pdf",
          reason: null,
        },
      })
    )

    expect(seeded).toEqual({
      prefs: [3, 1],
      rtype: "ens2",
      anyHall: false,
      claim: "medical",
      note: "on file with the clinic",
      doc: "report.pdf",
      mate: "UNILAG/2024/12345",
      rules: { pay: true, checkin: true, rules: true, true: true },
    })
  })

  it("presents an AUTOMATIC claim as 'none' and drops its note", () => {
    const seeded = seedFromApplication(
      application({
        claim: {
          type: "fresher",
          status: "VERIFIED",
          auto: true,
          note: "From the student record",
          document: null,
          reason: null,
        },
      })
    )

    expect(seeded.claim).toBe(CLAIM_NONE)
    expect(seeded.note).toBe("")
  })

  it("re-posts the stored document, because a re-opened file input holds none", () => {
    const seeded = seedFromApplication(
      application({
        claim: {
          type: "intl",
          status: "PENDING",
          auto: false,
          note: null,
          document: "passport.jpg",
          reason: null,
        },
      })
    )

    expect(seeded.doc).toBe("passport.jpg")
    expect(editBody(seeded).claimDocument).toBe("passport.jpg")
  })

  it("falls back to 'none' and 'any' for an application with neither", () => {
    const seeded = seedFromApplication(
      application({ claim: null, roomType: "", roommateMatric: null })
    )

    expect(seeded.claim).toBe(CLAIM_NONE)
    expect(seeded.rtype).toBe(ROOM_TYPE_ANY)
    expect(seeded.mate).toBe("")
  })

  it("brings all four undertakings back ticked", () => {
    expect(seedFromApplication(application()).rules).toEqual({
      pay: true,
      checkin: true,
      rules: true,
      true: true,
    })
    expect(stepIsComplete(seedFromApplication(application()), 3, null)).toBe(
      true
    )
  })
})

// --- the two notices --------------------------------------------------------

describe("the notices the footer leaves behind (js:729)", () => {
  it("names the allocation date on a submit", () => {
    expect(submittedNotice("2026-10-19T09:00:00+01:00")).toBe(
      "Application submitted — allocation runs 19 Oct 2026"
    )
  })

  it("names the close date on an edit", () => {
    expect(savedNotice("2026-10-17T23:59:00+01:00")).toBe(
      "Changes saved — you can edit until 17 Oct 2026"
    )
  })

  it("withholds each when the cycle has no such date", () => {
    expect(submittedNotice(null)).toBeNull()
    expect(savedNotice(null)).toBeNull()
  })
})

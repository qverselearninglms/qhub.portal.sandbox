import apiClient, { createApiQueryOptions } from "@/lib/clients/apiClient"

/**
 * The resident's own half of the accommodation module — `/accommodation/me/*`
 * and nothing else.
 *
 * SEPARATE FROM A STAFF CLIENT, DELIBERATELY, AND FOR TWO REASONS. The first
 * is the wire: every staff read in this module serves money as the pair
 * `{ minor, display }` (`PresentsAccommodation::money()`), and the `/me` tree
 * serves bare `*Minor` integers. A reader that silently accepted both would
 * eventually format a kobo integer as naira. The second is reach: the student
 * shell must not be able to address a staff path at all, and the cheapest way
 * to guarantee that is for the file it imports to contain none.
 *
 * THE ONE EXCEPTION TO THE MINOR-UNITS RULE IS `/me/halls`, AND IT IS THE
 * SERVER'S. `MyAccommodationController::halls()` (controller:329) serves each
 * hall's `fee` through the shared `money()` helper, so the applicant catalogue
 * — alone on this tree — carries `{ minor, display }` and carries `null` for a
 * room type the cycle has not priced. Every other figure here is an integer:
 * `offerAmountMinor` (controller:706), `paidAmountMinor` (controller:681) and
 * the charge rows (controller:1013). The paragraph above used to say the whole
 * tree was integers, and a reader that believed it would have formatted
 * `{minor, display}` as a number.
 *
 * SELF-SCOPE IS THE API'S AND IS NOT RE-IMPLEMENTED HERE. Not one path below
 * carries an owner identifier: the application, the offer, the residency and
 * the bed are resolved from the bearer inside `AuthorizesResident`, and the two
 * acts that do name a row — confirming and reopening a repair — are narrowed to
 * the caller's own student record inside the query and asserted again in the
 * service. So there is nothing to pass and nothing to get wrong; what this file
 * must not do is DEFEAT that, which is why no query key here is keyed by a
 * student id and why nothing reads an id out of anything but the session.
 *
 * ONE QUERY KEY PER READ, unkeyed by identity. The answer depends on the bearer
 * and the host, neither of which is an argument, so there is nothing to key by
 * — the same reasoning `tenantFeatureApi` writes down. A sign-out empties the
 * cache, as it does for every other read on these pages.
 *
 * ALL SEVEN READS ARE BEHIND `feature:accommodation`, so each can answer 403
 * with the B81 #5 envelope. That is read by `@/modules/learn/data/accommodation
 * Gate`, not here: a service that translated a refusal into a view state would
 * put copy in the wrong layer.
 *
 * WHAT CHANGED IN THIS FILE, AND WHY IT IS A CORRECTION RATHER THAN A WIDENING.
 * Every type below was written against the API as it stood before the three
 * rounds that closed the six withheld states, and each one UNDERSTATED the
 * response: `WireMyBed` carried neither the block the offer card labels nor the
 * room type both the card and the slip print, `WireMyApplicationCycle` carried
 * neither the session name every state's header opens with nor the waitlist
 * size the tracker counts against, and the application carried no pinned offer
 * price, no hall names, no room, and no charges. Nothing here is a field this
 * client would like to exist: every addition is cited to the controller line
 * that writes it and, where one exists, to the test that asserts its value.
 */

const AUTH = { access_token: true }

const BASE = "/accommodation"

/**
 * The six phases of a cycle a student's screen can see it in — `Cycle::PHASE_*`
 * verbatim. The comment here used to say "four", and the union has listed six
 * since it was written.
 */
export type MyCyclePhase =
  | "draft"
  | "open"
  | "closed"
  | "offers"
  | "checkin"
  | "session"

/**
 * A figure in both of the shapes this module writes money in.
 *
 * Served on this tree by `/me/halls`'s `fee` and by nothing else — see the file
 * docblock. `PresentsAccommodation::money()` (trait:57).
 */
export type WireMoney = {
  minor: number
  display: string
}

/** The session a cycle belongs to: its id, and the name a header prints. */
export type WireMySession = {
  id: number
  name: string
}

/**
 * The cycle AS THE APPLICATION'S OWN, nested on `/me/application`.
 *
 * NOT THE SAME ROW AS `GET /me/cycle`, AND THE DIVERGENCE IS ORDINARY.
 * `/me/cycle` answers `Cycle::applicantCycle()`; this answers the cycle the
 * application in hand belongs to, which for a resident between sessions is last
 * session's while the applicant cycle is next session's draft (controller:
 * 745-757). Anything drawn beside this application's status, stepper or
 * waitlist size is read from here, never from the other read.
 */
export type WireMyApplicationCycle = {
  id: number
  phase: MyCyclePhase
  offerHours: number
  /** 100 before check-in opens, 50 after — the cycle's own, never computed. */
  refundPercent: number

  /**
   * How many of the caller's OWN gender are waiting, counted in the same
   * request as `waitlistPosition` so the two numbers on one line agree.
   * Null for an application with no gender on it. (controller:727)
   */
  waitlistSize: number | null

  /** The name every drawn state's header opens with. (controller:770) */
  session: WireMySession | null

  /** ISO 8601. The tracker's "Allocation" sub. (controller:774) */
  allocDate: string | null

  /**
   * The check-in window, AS TWO INSTANTS AND NOT ONE STRING. The canvas carries
   * it as the free text "26 Oct – 1 Nov 2026" because it only ever prints it;
   * the separator and the date format are this client's.
   * (controller:778-779)
   */
  checkinFrom: string | null
  checkinTo: string | null
}

/**
 * The cycle AS THE APPLICANT'S, served by `GET /me/cycle` (controller:161).
 *
 * This is the read the two no-application states are drawn from: a student who
 * has not applied gets `application: null` from `/me/application`, which
 * carries no cycle block at all, and both the intro and "applications aren't
 * open" print the session name and the dates. (routes:380-392)
 */
export type WireMyCycle = {
  id: number
  session: WireMySession | null
  phase: MyCyclePhase
  /** `phase === "open"`, the server's own. (controller:172) */
  applicationsOpen: boolean

  /** The five instants, ISO 8601. (controller:173-184) */
  appOpenAt: string | null
  appCloseAt: string | null
  allocDate: string | null
  checkinFrom: string | null
  checkinTo: string | null

  offerHours: number
  refundPercent: number

  /**
   * Which priority groups this cycle RUNS, by type — `{ medical: true, union:
   * false, … }`. It carries `fresher` and `final` with `true` while the submit
   * validator refuses both, so it is not the list a student may tick.
   * (controller:187)
   */
  priorityGroups: Record<string, boolean>

  /**
   * Which of those groups a student may claim FOR THEMSELVES, which is the list
   * step 1 of the form is built from. `PriorityClaim::selfClaimableTypes()` —
   * the same expression the submit validator reads. The labels and the
   * one-line descriptions are the design's copy and are NOT served.
   * (controller:207)
   */
  claimableGroups: string[]

  /** The caller's own level against this cycle. (controller:208) */
  levelEligible: boolean
}

/**
 * The caller's own three, read off their own student record and from nowhere
 * else. `gender` is the hall vocabulary — "F" | "M" — through
 * `Hall::genderFromStudentRegister()`, null for anything it does not
 * recognise. (controller:212-216)
 */
export type WireMyStudent = {
  matric: string | null
  level: string | null
  gender: string | null
}

/** What `GET /me/cycle` answers: both keys, always, either possibly null. */
export type WireMyCycleRead = {
  cycle: WireMyCycle | null
  student: WireMyStudent
}

/**
 * One hall in the applicant's catalogue — `GET /me/halls` (controller:322).
 *
 * SELF-SCOPED STRUCTURALLY: the list is the caller's own gender, open to
 * allocation, and there is no parameter for either. A hall of the other gender
 * or closed to allocation is EXCLUDED rather than served and disabled, and
 * `closedToAllocation` is not a field. No bed-level or room-level occupancy is
 * served — `vacantBeds` is a count over the hall and is the whole of it.
 *
 * The warden's name is NOT here. It is on `/me/application`'s `bed.warden`, for
 * a student who holds a bed in that hall.
 */
export type WireMyHall = {
  id: number
  code: string
  name: string
  /** "std4" · "std2" · "ens2" — `RoomTypeFee::TYPE_*`. */
  roomType: string
  /** "Standard · 4 per room" — `RoomTypeFee::LABELS`. */
  roomTypeLabel: string
  bedsPerRoom: number | null
  /**
   * NULL AND NOT ₦0 for a room type this cycle has not priced — the hall is
   * real and unbudgeted, and drawing the zero would put a free bed on a
   * screen. Asserted both ways in one response by the catalogue test
   * (catalogue test:377-383).
   */
  fee: WireMoney | null
  /** The drawn "48 vacant beds right now". (controller:330) */
  vacantBeds: number
}

export type WireMyClaim = {
  /** "medical" · "final" · "fresher" · "intl" · "sports" · "union" · "none". */
  type: string
  /** "PENDING" · "VERIFIED" · "REJECTED" · "NONE". */
  status: string
  /**
   * TRUE FOR A CLAIM THE SERVER DERIVED FROM THE STUDENT'S LEVEL — `fresher`
   * and `final` — and it is the discriminator the edit form's seeding asks for
   * before it asks the type: an automatic claim presents to the form as "none"
   * and has to come back as "none", and a manual one comes back as itself.
   * Deriving it from `type` would be a guess that a cycle automating a third
   * group broke silently. Served although no state prints it.
   * (controller:814)
   */
  auto: boolean
  note: string | null
  /**
   * The student's own upload, as a PATH and not a URL — issuing a signed
   * download is another surface's decision. Served on `/me/application` only.
   * The edit form re-posts it, because a re-opened form has no file in its file
   * input. (controller:816)
   */
  document: string | null
  /** The registry's words, when it rejected the claim. */
  reason: string | null
}

/**
 * The bed an application holds — `/me/application`'s `bed` (controller:820).
 *
 * This is the offer card's and the slip's whole geometry. Five of its eleven
 * fields were missing from this type, which is why neither surface could be
 * drawn: `hallId`, `block`, `roomType`, `roomTypeLabel` and `bedsPerRoom`.
 */
export type WireMyBed = {
  id: number
  /** "Moremi Hall · Room A104 · Bed B" — composed server-side. */
  label: string
  hall: string | null
  /**
   * The hall's id beside its name, because one drawn control joins on it: the
   * room-change modal's chips are every hall open to me EXCEPT the one I am in,
   * and `/me/halls` is keyed by id while `accommodation_halls.name` carries no
   * UNIQUE. (controller:839)
   */
  hallId: number | null
  warden: string | null
  roomNumber: string | null
  /**
   * The block LETTER, which is what `accommodation_rooms.block` holds — one of
   * the entries of the hall's own `blocks` array, not a row id and not an index
   * into it. The room number carries the same letter as its first character
   * (A104), which is exactly why this is served rather than parsed: a hall that
   * numbers rooms any other way would have its block read out of a digit.
   * (controller:872; tracker test:303-311)
   */
  block: string | null
  letter: string
  /**
   * WHAT THEY WERE GIVEN, read off the HALL and not off the application — the
   * application's own `roomType` is what they ASKED for and "any" is one of its
   * legal values, so drawing the request where the outcome belongs would print
   * "Any" on a slip. (controller:885)
   */
  roomType: string | null
  roomTypeLabel: string | null
  /** The drawn "4 beds in the room" — `RoomTypeFee::BEDS_PER_ROOM`. */
  bedsPerRoom: number | null
}

export type WireMyApplication = {
  id: number
  /**
   * One of the twelve `Application::*` statuses: SUBMITTED, WAITLISTED,
   * OFFERED, PAID, CHECKED_IN, CHECKED_OUT, LAPSED, DECLINED, WITHDRAWN,
   * REVOKED, NOT_OFFERED, SURRENDERED. The count is asserted (tracker
   * test:978), so a thirteenth would fail there before it reached a screen.
   */
  status: string
  /** The level and gender the application was MADE under, frozen onto the row. */
  level: string | null
  gender: string | null
  /**
   * The ranked choices, three parallel lists, same length and same order.
   *
   * `preferences` IS THE IDS — what an edit posts back, and what
   * `SubmitApplicationRequest` validates `preferences.*` as. The column itself
   * holds CODES, which is `preferenceCodes`, and `preferenceNames` is the line
   * the tracker prints ("1. Moremi Hall"). The comment that used to sit on this
   * field said names were not served; all three have been since
   * controller:630-632. A code with no hall behind it any more is dropped from
   * all three together rather than left as a null in one of them — order is the
   * data here, because the allocation walks the choices in it.
   */
  preferences: number[]
  preferenceCodes: string[]
  preferenceNames: string[]
  /** What they ASKED for: "any" · "std4" · "std2" · "ens2". */
  roomType: string
  roomTypeLabel: string | null
  anyHall: boolean
  roommateMatric: string | null
  /**
   * WHETHER THE ROOMMATE REQUEST TOOK. Derived — the pairing is mutual-only and
   * there is no column for the reciprocal state. It NAMES NOBODY: a boolean,
   * never the other student's row. (controller:650)
   */
  roommateMutual: boolean
  /**
   * The queue's TICKET NUMBER, which is what the auto-offer reads and is never
   * renumbered.
   */
  waitlistRank: number | null
  /**
   * THE PLACE THE TRACKER PRINTS — "You're #3 on the waitlist" — counted over
   * the rows still waiting, and NOT the rank. The two diverge the moment anyone
   * ahead withdraws, which is how a card came to read "#3 of 2". Served beside
   * `cycle.waitlistSize` in the same breath. (controller:672; tracker
   * test:511-512)
   */
  waitlistPosition: number | null
  rejoined: boolean
  /** The server's own gate on "Rejoin the waitlist". Never recomputed here. */
  canRejoinWaitlist: boolean
  /** The server's own gate on editing the choices. */
  isEditable: boolean
  submittedAt: string | null
  offeredAt: string | null
  expiresAt: string | null
  paidReference: string | null
  paidAmountMinor: number | null
  /**
   * THE PRICE THE OFFER WENT OUT AT, pinned at the offer and not recomputed —
   * the offer card's central figure, and the only way "a student pays what they
   * were offered" is checkable from their side. Minor units, as
   * `paidAmountMinor` above it is. NULL and not 0 for a student with no offer:
   * drawing an unpinned offer as ₦0 would put a free bed on a screen.
   * (controller:706; tracker test:224-273)
   */
  offerAmountMinor: number | null
  cycle: WireMyApplicationCycle | null
  claim: WireMyClaim | null
  bed: WireMyBed | null
  /**
   * WHO ELSE IS IN THE ROOM, AND THE REST OF ITS BEDS — the same two keys as
   * `/me/residency`, out of the same walk (`RoomOccupants::inTheRoomWith()`).
   * Drawn in the PAID state, which `/me/residency` cannot answer at all: there
   * is no residency row until the hall office checks a student in.
   *
   * NULL, NOT `[]`, FOR A CALLER WHO IS NOT IN THE ROOM. `[]` says "nobody else
   * is in it" and null says "you are not in it yet" — an OFFERED student
   * holding a reserved bed is deliberately outside the room, and drawing the
   * first would tell them their room was empty when it may be full. The gate is
   * `RoomOccupants::IN_THE_ROOM` = PAID and CHECKED_IN. (controller:919-920;
   * tracker test:928-929)
   */
  roommates: WireMyRoommate[] | null
  emptyBeds: WireMyEmptyBed[] | null
  /**
   * THE CALLER'S OWN ACCOMMODATION CHARGES, newest first.
   *
   * Three drawn tracker branches read this and had nothing to read: SURRENDERED
   * needs the refund figure and whether it is still with the bursary,
   * CHECKED_OUT needs the damages total and its item list, and the pay-damages
   * control needs an unpaid damages charge to exist. `giveUpBed()` returns the
   * refund in its own response, so before this the figure survived exactly one
   * render. (controller:937)
   */
  charges: WireMyCharge[]
  /** Newest first, as both drawn readers scan it. */
  history: { body: string; at: string | null }[]
}

export type WireMyResidencyPlace = {
  label: string
  hall: string | null
  warden: string | null
  roomNumber: string | null
  block: string | null
  floor: number | null
  letter: string
}

export type WireMyCondition = {
  /** "pending" · "confirmed" · "disputed". */
  state: string
  /** What the resident reported, when they reported anything. */
  items: string[]
  recordedAt: string | null
  dueAt: string | null
  overdue: boolean
  hoursAllowed: number
  /** The hall office's own list — what the form has to tick. */
  itemsOffered: string[]
}

export type WireMyRoommate = {
  bedLetter: string
  /** True for a hall-register occupant, whose name this API does not hold. */
  imported: boolean
  /** "Adaeze O." — a first name and a surname initial, server-composed. */
  name: string | null
  level: string | null
  program: string | null
}

/**
 * One of the room's other beds WITH NOBODY IN IT — the half of the drawn grid
 * the resident read did not serve at all.
 *
 * THE STATE AND THE LETTER AND NOTHING ELSE. `block_reason` and `blocked_by`
 * are on that row and are not served, by the same rule that keeps the warden's
 * name off the catalogue. Disjoint from `roommates` and complete with it: every
 * other bed in the room is in exactly one of the two lists, both in letter
 * order (`RoomOccupants`; tracker test:861-870).
 */
export type WireMyEmptyBed = {
  bedLetter: string
  /**
   * `Bed::VACANT` "vac" · `Bed::RESERVED` "res" · `Bed::BLOCKED` "blk". The
   * FACT, not copy: the canvas's "Offer out" and "Not yet allocated" stay the
   * design's words for the first two states. (RoomOccupants:201)
   */
  state: string
}

export type WireMyResidency = {
  id: number
  checkedInAt: string | null
  keyNumber: string | null
  place: WireMyResidencyPlace | null
  condition: WireMyCondition
  roommates: WireMyRoommate[]
  /**
   * The rest of the room's beds. Byte-identical to `/me/application`'s
   * `emptyBeds` for a student who is both PAID and checked in, because both
   * reads call the one walk — asserted as such (tracker test:895-896).
   * (MyResidencyController:197)
   */
  emptyBeds: WireMyEmptyBed[]
}

export type WireMyRepair = {
  id: number
  reference: string
  category: string
  /** "NORMAL" · "URGENT". */
  urgency: string
  description: string
  status: string
  mayEnter: boolean
  hall: string | null
  /** The tradesperson, or null while nobody is on it. */
  assignee: string | null
  fixNote: string | null
  reportedAt: string | null
  dueAt: string | null
  /** Derived server-side, so no drawn button is offered for a refusing state. */
  canConfirm: boolean
  canReopen: boolean
  history: { body: string; at: string | null }[]
}

export type WireMyRequest = {
  id: number
  /** "ROOM_CHANGE" · "CHECK_OUT". */
  kind: string
  /** "PENDING" · "APPROVED" · "DECLINED" · "DONE". */
  status: string
  reason: string
  preferredHall: string | null
  leavingOn: string | null
  requestedAt: string | null
  decidedAt: string | null
  /** The office's answer, read as written. */
  declineReason: string | null
  /** The bed they were moved to, when the office approved a room change. */
  movedTo: string | null
}

/**
 * The four acknowledgements step 3 of the form ticks. All four are `accepted`
 * by the validator, so `false` is a refusal and not a value.
 * (SubmitApplicationRequest:121-124)
 */
export type SubmitAcknowledgements = {
  pay: boolean
  checkIn: boolean
  rules: boolean
  details: boolean
}

/**
 * The whole five-step form, as `POST /me/application` takes it
 * (SubmitApplicationRequest:68-124).
 *
 * `preferences` IS HALL IDS, between one and `3` of them, distinct.
 * `claimDocument` is REQUIRED with any claim other than "none" and is excluded
 * outright for "none" — the validator's `exclude_if` + `required` pair, which
 * is why it is optional on this type and not nullable.
 */
export type SubmitApplicationBody = {
  preferences: number[]
  /** "any" · "std4" · "std2" · "ens2". */
  roomType: string
  anyHall: boolean
  /** "none", or one of `cycle.claimableGroups`. Never "fresher" or "final". */
  claimType: string
  claimNote?: string | null
  claimDocument?: string
  roommateMatric?: string | null
  acknowledgements: SubmitAcknowledgements
}

/**
 * The same form, as `PUT /me/application` takes it.
 *
 * THE ONE DIFFERENCE IS THE CLAIM, AND IT IS THE WHOLE REASON
 * `EditApplicationRequest` EXISTS: on an edit a body that says nothing about
 * the claim means "I did not touch it", not "clear it". It used to mean the
 * second, and the drawn form cannot send anything else — a re-opened form has
 * no file in its file input — so a student fixing a typo in a roommate's matric
 * had their pending medical claim and its document deleted.
 * (EditApplicationRequest:56-75)
 */
export type EditApplicationBody = Omit<
  SubmitApplicationBody,
  "claimType" | "claimDocument"
> & {
  claimType?: string
  claimDocument?: string | null
}

export type ReportRepairBody = {
  category: string
  urgency: string
  description: string
  mayEnter: boolean
}

export type RoomChangeBody = {
  reason: string
  /** Absent means "same hall", which is what a null says to the service. */
  preferredHallId: number | null
}

export type CheckOutBody = {
  reason: string
  /** The day they are leaving, as the student typed it. */
  leavingOn: string
}

/** "CARD" · "BANK_TRANSFER" · "USSD" — the three the dialog draws a chip for. */
export type AcceptOfferMethod = "CARD" | "BANK_TRANSFER" | "USSD"

/**
 * What `PaymentService::initiatePayment()` hands back, per its own return
 * annotation. `checkoutUrl` is where the student goes to pay, and it is null
 * for a method that opens no hosted page.
 */
export type WireCheckout = {
  paymentId: number
  referenceNumber: string
  checkoutUrl: string | null
  status: string
  amount: string
  currency: string
}

/**
 * One of the caller's own accommodation charges — `serializeCharge()`
 * (controller:1008).
 *
 * `chargeRow()`'S SHAPE MINUS ITS ATTRIBUTION: the staff row carries
 * `studentId`, `userId` and `paymentId` and this one carries none of them.
 */
export type WireMyCharge = {
  id: number
  reference: string
  /** `Charge::KIND_HOSTEL_FEE` "HOSTEL_FEE" · `KIND_DAMAGES` "DAMAGES". */
  kind: string
  /** "UNPAID" · "PAID" · "REFUND_DUE" · "REFUNDED". */
  status: string
  amountMinor: number
  refundMinor: number | null
  place: string | null
  /**
   * WHAT WAS CHARGED FOR. The drawn checked-out body names the items rather
   * than printing a total a student could only dispute in person. Empty for a
   * charge with no itemisation. (controller:1020; tracker test:641)
   */
  items: string[]
  /** When the charge was RAISED. */
  chargedAt: string | null
  /**
   * WHEN THE MONEY ARRIVED, which is not when the charge was raised — the slip
   * prints "₦120,000 paid 14 Oct", and `chargedAt` is the wrong half of that
   * line. Read through the charge's payment; null until it is paid.
   * (controller:1040)
   */
  paidAt: string | null
  /**
   * Whether the refund has MOVED, as against merely being due. REFUND_DUE is
   * the bursary's work item and REFUNDED is the money having gone, and the
   * drawn surrendered body says which. (controller:1046; tracker test:581)
   */
  refundedAt: string | null
  invoiceId: number | null
}

export const myAccommodationApi = {
  /** Where the caller stands. 200 with a null application IS a state. */
  application: async (): Promise<WireMyApplication | null> =>
    (
      await apiClient.get<{ data: { application: WireMyApplication | null } }>(
        `${BASE}/me/application`,
        AUTH
      )
    ).data.application,

  /**
   * THE CYCLE THE CALLER IS APPLYING TO, and their own three facts with it.
   *
   * ITS OWN READ AND NOT A KEY ON `application()`, because the deciding case is
   * the student who has NOT applied: that read answers `application: null` and
   * carries no cycle block at all, and the no-application state is where every
   * student starts and is TWO of the drawn states. A header that disappears
   * when there is nothing under it is not a header. (routes:380-392)
   *
   * `cycle: null` for an institution whose registry has not made one — a state,
   * not a fault.
   */
  cycle: async (): Promise<WireMyCycleRead> =>
    (await apiClient.get<{ data: WireMyCycleRead }>(`${BASE}/me/cycle`, AUTH))
      .data,

  /**
   * THE HALLS THIS CALLER COULD BE PLACED IN — the applicant's catalogue, read
   * by the intro's "Halls open to you" and by step 0 of the form.
   *
   * `GET /halls` is the staff rail and is not addressable from this file. The
   * gender filter is the caller's own student record and there is NO PARAMETER
   * FOR IT: a `?gender=` would let any student page the other half of the
   * institution's halls. `[]` for a caller whose record carries no gender the
   * hall vocabulary recognises. (routes:394-400)
   */
  halls: async (): Promise<WireMyHall[]> =>
    (
      await apiClient.get<{ data: { halls: WireMyHall[] } }>(
        `${BASE}/me/halls`,
        AUTH
      )
    ).data.halls,

  /** The slip, the roommates and the condition. Null before check-in. */
  residency: async (): Promise<WireMyResidency | null> =>
    (
      await apiClient.get<{ data: { residency: WireMyResidency | null } }>(
        `${BASE}/me/residency`,
        AUTH
      )
    ).data.residency,

  repairs: async (): Promise<WireMyRepair[]> =>
    (
      await apiClient.get<{ data: WireMyRepair[] }>(
        `${BASE}/me/maintenance`,
        AUTH
      )
    ).data,

  /**
   * The caller's requests, and whether one is still waiting.
   *
   * `hasPendingRequest` is the server's, and it is the drawn gate on both "Ask
   * for a room change" and "Check out early" — one at a time. Counted from the
   * page here, it would be the same number today and a wrong one the moment the
   * list is ever paged.
   */
  requests: async (): Promise<{
    rows: WireMyRequest[]
    hasPendingRequest: boolean
  }> => {
    const body = await apiClient.get<{
      data: WireMyRequest[]
      meta: { hasPendingRequest: boolean }
    }>(`${BASE}/me/requests`, AUTH)

    return { rows: body.data, hasPendingRequest: body.meta.hasPendingRequest }
  },

  /**
   * Submit the application. 201, with the application the five-step form built.
   *
   * SUBMIT AND EDIT ARE TWO VERBS AND NOT ONE UPSERT: they write a different
   * history line, a different notice and a different audit token, and an edit
   * must not touch `submittedAt` — the tracker's first dot prints it and `fcfs`
   * allocation orders the whole cohort by it, so an upsert that reset it would
   * move a student up the queue for changing their mind. (routes:309-316)
   */
  submit: async (body: SubmitApplicationBody): Promise<WireMyApplication> =>
    (
      await apiClient.post<
        { data: { application: WireMyApplication } },
        SubmitApplicationBody
      >(`${BASE}/me/application`, body, AUTH)
    ).data.application,

  /**
   * Change the choices — the form's "Save changes".
   *
   * PUT RATHER THAN PATCH, for the reason the cycle's settings save is a PUT:
   * the drawn form holds all five steps in one local draft and posts the whole
   * of it.
   */
  edit: async (body: EditApplicationBody): Promise<WireMyApplication> =>
    (
      await apiClient.put<
        { data: { application: WireMyApplication } },
        EditApplicationBody
      >(`${BASE}/me/application`, body, AUTH)
    ).data.application,

  /**
   * Withdraw the application. No body — the drawn confirm has no field in it.
   *
   * NOT PHASE-GATED, and deliberately: the drawn gate has no phase term, and
   * the confirm's copy BRANCHES on the phase to say either "You can apply again
   * until {appClose}" or "Applications are closed — you won't be able to apply
   * again this cycle". Withdrawing is legal after `open` closes; only
   * re-applying is not. (routes:318-322)
   */
  withdraw: async (): Promise<WireMyApplication> =>
    (
      await apiClient.post<{ data: { application: WireMyApplication } }>(
        `${BASE}/me/application/withdraw`,
        undefined,
        AUTH
      )
    ).data.application,

  /**
   * Confirm the room's condition, or report what is wrong with it.
   *
   * ONE CALL FOR BOTH, because it is one act with one button whose label
   * changes: an empty list confirms, a non-empty one disputes and comes back
   * with the repair it raised.
   */
  recordCondition: async (
    faultyItems: string[]
  ): Promise<{
    residency: WireMyResidency
    repair: { id: number; reference: string; status: string } | null
  }> =>
    (
      await apiClient.post<
        {
          data: {
            residency: WireMyResidency
            repair: { id: number; reference: string; status: string } | null
          }
        },
        { faultyItems: string[] }
      >(`${BASE}/me/residency/condition`, { faultyItems }, AUTH)
    ).data,

  reportRepair: async (body: ReportRepairBody): Promise<WireMyRepair> =>
    (
      await apiClient.post<{ data: WireMyRepair }, ReportRepairBody>(
        `${BASE}/me/maintenance`,
        body,
        AUTH
      )
    ).data,

  confirmRepair: async (id: number): Promise<WireMyRepair> =>
    (
      await apiClient.post<{ data: WireMyRepair }>(
        `${BASE}/me/maintenance/${id}/confirm`,
        undefined,
        AUTH
      )
    ).data,

  reopenRepair: async (id: number): Promise<WireMyRepair> =>
    (
      await apiClient.post<{ data: WireMyRepair }>(
        `${BASE}/me/maintenance/${id}/reopen`,
        undefined,
        AUTH
      )
    ).data,

  requestRoomChange: async (body: RoomChangeBody): Promise<WireMyRequest> =>
    (
      await apiClient.post<{ data: WireMyRequest }, RoomChangeBody>(
        `${BASE}/me/requests/room-change`,
        body,
        AUTH
      )
    ).data,

  requestCheckOut: async (body: CheckOutBody): Promise<WireMyRequest> =>
    (
      await apiClient.post<{ data: WireMyRequest }, CheckOutBody>(
        `${BASE}/me/requests/check-out`,
        body,
        AUTH
      )
    ).data,

  /**
   * Give up a paid bed.
   *
   * The refund is a RECORD and not a payout — no provider refund is called —
   * and the percentage is the cycle's own, so the figure the confirm quoted and
   * the figure recorded come from the same place. Idempotent server-side: a
   * second call returns the refund charge the first one raised.
   */
  giveUpBed: async (): Promise<{
    refund: WireMyCharge
    application: WireMyApplication
  }> =>
    (
      await apiClient.post<{
        data: { refund: WireMyCharge; application: WireMyApplication }
      }>(`${BASE}/me/bed/give-up`, undefined, AUTH)
    ).data,

  /**
   * Accept the offer by paying for it — which opens a GATEWAY CHECKOUT.
   *
   * It does NOT move the application to PAID: the bed is confirmed by the
   * payment-verification hook, which no client can observe. See the slice
   * report on what that does to the drawn dialog's `busy` → `done` phases.
   */
  acceptOffer: async (
    method: AcceptOfferMethod
  ): Promise<{ charge: WireMyCharge; checkout: WireCheckout }> =>
    (
      await apiClient.post<
        { data: { charge: WireMyCharge; checkout: WireCheckout } },
        { method: AcceptOfferMethod }
      >(`${BASE}/me/offer/accept`, { method }, AUTH)
    ).data,

  declineOffer: async (): Promise<WireMyApplication> =>
    (
      await apiClient.post<{ data: { application: WireMyApplication } }>(
        `${BASE}/me/offer/decline`,
        undefined,
        AUTH
      )
    ).data.application,

  rejoinWaitlist: async (): Promise<WireMyApplication> =>
    (
      await apiClient.post<{ data: { application: WireMyApplication } }>(
        `${BASE}/me/waitlist/rejoin`,
        undefined,
        AUTH
      )
    ).data.application,
}

export const myAccommodationKeys = {
  application: ["my-accommodation", "application"] as const,
  cycle: ["my-accommodation", "cycle"] as const,
  halls: ["my-accommodation", "halls"] as const,
  residency: ["my-accommodation", "residency"] as const,
  repairs: ["my-accommodation", "repairs"] as const,
  requests: ["my-accommodation", "requests"] as const,
}

export const myAccommodationQueryOptions = {
  application: () =>
    createApiQueryOptions({
      queryKey: myAccommodationKeys.application,
      queryFn: async () => await myAccommodationApi.application(),
    }),

  cycle: () =>
    createApiQueryOptions({
      queryKey: myAccommodationKeys.cycle,
      queryFn: async () => await myAccommodationApi.cycle(),
    }),

  halls: () =>
    createApiQueryOptions({
      queryKey: myAccommodationKeys.halls,
      queryFn: async () => await myAccommodationApi.halls(),
    }),

  residency: () =>
    createApiQueryOptions({
      queryKey: myAccommodationKeys.residency,
      queryFn: async () => await myAccommodationApi.residency(),
    }),

  repairs: () =>
    createApiQueryOptions({
      queryKey: myAccommodationKeys.repairs,
      queryFn: async () => await myAccommodationApi.repairs(),
    }),

  requests: () =>
    createApiQueryOptions({
      queryKey: myAccommodationKeys.requests,
      queryFn: async () => await myAccommodationApi.requests(),
    }),
}

import type {
  WireMyApplication,
  WireMyApplicationCycle,
  WireMyBed,
  WireMyCharge,
} from "@/services/myAccommodationApi"

/**
 * One `/me/application` fixture, in the shapes the API actually serves.
 *
 * TEST SUPPORT ONLY — imported by the six suites in this bucket and by nothing
 * the app builds. It lives beside the modules it feeds rather than inside one
 * suite, because the same application is read by three data modules and four
 * render tests and a second copy of it would drift.
 *
 * THE VALUES ARE THE CANVAS'S SEED WHERE THE CANVAS HAS ONE — Moremi Hall,
 * room A104, bed B, Mrs. B. Ogunleye, a 120,000 naira en-suite fee — so an
 * assertion in a suite below reads the same words as the drawing. Money is
 * MINOR UNITS, as this tree serves it: 120,000 naira is 12_000_000.
 */

export function cycleFixture(
  over: Partial<WireMyApplicationCycle> = {}
): WireMyApplicationCycle {
  return {
    id: 7,
    phase: "offers",
    offerHours: 48,
    refundPercent: 100,
    waitlistSize: 15,
    session: { id: 3, name: "2026/2027" },
    allocDate: "2026-10-19T09:00:00+01:00",
    checkinFrom: "2026-10-26T08:00:00+01:00",
    checkinTo: "2026-11-01T17:00:00+01:00",
    ...over,
  }
}

export function bedFixture(over: Partial<WireMyBed> = {}): WireMyBed {
  return {
    id: 41,
    label: "Moremi Hall · Room A104 · Bed B",
    hall: "Moremi Hall",
    hallId: 2,
    warden: "Mrs. B. Ogunleye",
    roomNumber: "A104",
    block: "A",
    letter: "B",
    roomType: "ens2",
    roomTypeLabel: "En-suite · 2 per room",
    bedsPerRoom: 2,
    ...over,
  }
}

export function chargeFixture(over: Partial<WireMyCharge> = {}): WireMyCharge {
  return {
    id: 90,
    reference: "HST-1042",
    kind: "HOSTEL_FEE",
    status: "PAID",
    amountMinor: 12_000_000,
    refundMinor: null,
    place: "Moremi Hall A104",
    items: [],
    chargedAt: "2026-10-13T10:00:00+01:00",
    paidAt: "2026-10-14T11:20:00+01:00",
    refundedAt: null,
    invoiceId: null,
    ...over,
  }
}

export function applicationFixture(
  over: Partial<WireMyApplication> = {}
): WireMyApplication {
  return {
    id: 12,
    status: "SUBMITTED",
    level: "200L",
    gender: "F",
    preferences: [2, 5],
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
    isEditable: false,
    submittedAt: "2026-10-12T14:05:00+01:00",
    offeredAt: null,
    expiresAt: null,
    paidReference: null,
    paidAmountMinor: null,
    offerAmountMinor: null,
    cycle: cycleFixture(),
    claim: null,
    bed: null,
    roommates: null,
    emptyBeds: null,
    charges: [],
    history: [],
    ...over,
  }
}

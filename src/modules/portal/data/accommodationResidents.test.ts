import { describe, expect, it } from "vitest"

import { DASH } from "@/modules/portal/data/accommodation"
import {
  CHECKIN_FOOTNOTE,
  CHECKIN_ID_LABEL,
  CHECKIN_KEY_LABEL,
  CHECKIN_KEY_PLACEHOLDER,
  CHECKIN_NOTES_LABEL,
  CHECKIN_NOTES_PLACEHOLDER,
  CHECKOUT_DAMAGE_LABEL,
  DECLINE_PLACEHOLDER,
  MINIMUM_DECLINE_REASON,
  MINIMUM_KEY_NUMBER,
  REQUESTS_COLUMNS,
  REQUESTS_EMPTY,
  REQUESTS_SUB,
  RESIDENTS_COLUMNS,
  RESIDENTS_EMPTY,
  RESIDENTS_HEADERS,
  RESIDENTS_SEARCH_PLACEHOLDER,
  RESIDENTS_SUB,
  checkInAccepted,
  checkInDialog,
  checkOutDialog,
  checkedOutNotice,
  damageToggles,
  damageTotal,
  damageTotalLine,
  declineDialog,
  movedNotice,
  noVacantBedNotice,
  requestRows,
  residentChips,
  residentRows,
  roomChangeConfirm,
  roomNumberOf,
} from "@/modules/portal/data/accommodationResidents"

import type {
  DamagePrice,
  HallWithBeds,
  ResidentRequestRow,
  ResidentRow,
} from "@/services/accommodationApi"

/** Accommodation → Residents, and the check-in, check-out and decline dialogs. */

const localIso = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m, d, h, min).toISOString()

const hall: HallWithBeds = {
  id: 2,
  code: "FAG",
  name: "Fagunwa Hall",
  gender: "F",
  warden: "Dr. (Mrs.) T. Bello",
  roomType: "std2",
  blocks: ["A", "B"],
  floors: 3,
  roomsPerFloor: 8,
  bedsPerRoom: 2,
  closedToAllocation: false,
  bedCount: 96,
  beds: { occupied: 80, reserved: 2, vacant: 12, blocked: 2, total: 96 },
}

describe("the requests card (acReqRows, js:413)", () => {
  const request: ResidentRequestRow = {
    id: 51,
    kind: "ROOM_CHANGE",
    status: "PENDING",
    applicationId: 41,
    residentName: "Uzoamaka Adeyemi",
    residentMatric: "UNILAG/2023/41207",
    reason: "Roommate conflict — the hall warden suggested a move",
    preferredHallId: 2,
    leavingOn: null,
    requestedAt: localIso(2026, 9, 12, 14, 30),
    decidedAt: null,
    declineReason: null,
    bed: { id: 101, label: "Moremi Hall · Room A104 · Bed B" },
    movedToBedId: null,
  }

  it("carries the drawn sub, empty line and grid", () => {
    expect(REQUESTS_SUB).toBe(
      "Room changes and check-outs from residents — decide each one; the resident reads your answer"
    )
    expect(REQUESTS_EMPTY).toBe("No requests waiting.")
    expect(REQUESTS_COLUMNS).toBe("110px minmax(0,1.4fr) minmax(0,1.6fr) auto")
  })

  it("pills a room change in the drawn words and tone", () => {
    const row = requestRows([request], [hall])[0]

    expect(row.kind).toBe("ROOM CHANGE")
    expect(row.kindTone).toBe("var(--series2)")
    expect(row.kindBg).toBe("var(--accent-soft)")
    expect(row.okLabel).toBe("Approve & move")
  })

  it("pills a check-out in the drawn words and tone", () => {
    const row = requestRows(
      [
        {
          ...request,
          kind: "CHECK_OUT",
          preferredHallId: null,
          leavingOn: "2026-11-30",
        },
      ],
      [hall]
    )[0]

    expect(row.kind).toBe("CHECK-OUT")
    expect(row.kindTone).toBe("var(--warn)")
    expect(row.kindBg).toBe("var(--warn-bg)")
    expect(row.okLabel).toBe("Inspect & check out")
  })

  it("composes the reason with the drawn 'wants' clause", () => {
    expect(requestRows([request], [hall])[0].reason).toBe(
      "Roommate conflict — the hall warden suggested a move · wants Fagunwa Hall"
    )
  })

  it("composes the reason with the drawn 'leaving' clause", () => {
    expect(
      requestRows(
        [
          {
            ...request,
            kind: "CHECK_OUT",
            preferredHallId: null,
            leavingOn: "2026-11-30",
          },
        ],
        [hall]
      )[0].reason
    ).toBe(
      "Roommate conflict — the hall warden suggested a move · leaving 2026-11-30"
    )
  })

  it("leaves the reason alone where the resident named neither", () => {
    expect(
      requestRows([{ ...request, preferredHallId: null }], [hall])[0].reason
    ).toBe("Roommate conflict — the hall warden suggested a move")
  })

  it("names who and where, and timestamps the ask", () => {
    const row = requestRows([request], [hall])[0]

    expect(row.who).toBe("Uzoamaka Adeyemi · UNILAG/2023/41207")
    expect(row.where).toBe("Moremi Hall · Room A104 · Bed B")
    expect(row.when).toBe("12 Oct · 14:30")
  })

  it("draws dashes for a request the API has no name on", () => {
    const row = requestRows(
      [{ ...request, residentName: null, residentMatric: null, bed: null }],
      [hall]
    )[0]

    expect(row.who).toBe(`${DASH} · ${DASH}`)
    expect(row.where).toBe(DASH)
  })

  /*
   * The target bed cannot be named before the click: approve-room-change
   * takes no bed, picks one inside its own transaction and serves no preview.
   * Every drawn word stands and the one unknowable value is the dash.
   */
  it("keeps the drawn confirm, with the dash where the target cannot be known", () => {
    const row = requestRows([request], [hall])[0]

    expect(roomChangeConfirm(row)).toEqual({
      title: "Move Uzoamaka Adeyemi?",
      body: `From Moremi Hall · Room A104 · Bed B to ${DASH}. The old bed is released to the waitlist; the resident is told where to collect the new key.`,
      label: "Approve & move",
    })
  })

  it("reports the move in the drawn words, naming the bed the server chose", () => {
    expect(
      movedNotice("Uzoamaka Adeyemi", "Fagunwa Hall · Room B201 · Bed A")
    ).toBe("Uzoamaka Adeyemi moved to Fagunwa Hall · Room B201 · Bed A")
  })

  it("keeps the drawn no-vacant-bed sentence as the refusal's fallback", () => {
    expect(noVacantBedNotice("Fagunwa Hall")).toBe(
      "No vacant bed in Fagunwa Hall — decline with a reason, or wait for one to free up"
    )
  })
})

describe("the residents table (acRsRows, js:408)", () => {
  const resident: ResidentRow = {
    bed: {
      id: 101,
      roomId: 11,
      letter: "B",
      state: "occ",
      stateLabel: "OCCUPIED",
      keyNumber: "K-114",
      blockReason: null,
      blockedBy: null,
      label: "Fagunwa Hall · Room B201 · Bed B",
    },
    hall,
    imported: false,
    name: "Uzoamaka Adeyemi",
    matric: "UNILAG/2023/41207",
    status: "CHECKED_IN",
    applicationId: 41,
  }

  it("names the five drawn columns in the drawn order", () => {
    expect(RESIDENTS_HEADERS).toEqual([
      "RESIDENT",
      "BED",
      "SOURCE",
      "STATUS",
      "",
    ])
    expect(RESIDENTS_COLUMNS).toBe(
      "minmax(0,1.4fr) minmax(0,1.4fr) 110px 200px 110px"
    )
  })

  it("carries the drawn sub, placeholder and empty line", () => {
    expect(RESIDENTS_SUB).toBe(
      "Everyone holding a bed — check paid students in at the hall office; check residents out after inspection"
    )
    expect(RESIDENTS_SEARCH_PLACEHOLDER).toBe("Search name, matric or room")
    expect(RESIDENTS_EMPTY).toBe("No residents match.")
  })

  it("composes the drawn bed cell from the hall, the room and the letter", () => {
    expect(residentRows([resident], { checkInOpen: true })[0].place).toBe(
      "Fagunwa Hall · B201 · Bed B"
    )
  })

  it("names the source as the canvas names it", () => {
    expect(residentRows([resident], { checkInOpen: true })[0].src).toBe(
      "Qverse"
    )
    expect(
      residentRows([{ ...resident, imported: true }], { checkInOpen: true })[0]
        .src
    ).toBe("Hall register")
  })

  it("offers 'Check out' to a checked-in resident", () => {
    expect(residentRows([resident], { checkInOpen: true })[0].act).toBe(
      "Check out"
    )
  })

  it("offers 'Check in' only while check-in is open, and says so otherwise", () => {
    const open = residentRows([{ ...resident, status: "PAID" }], {
      checkInOpen: true,
    })[0]
    const shut = residentRows([{ ...resident, status: "PAID" }], {
      checkInOpen: false,
    })[0]

    expect(open.act).toBe("Check in")
    expect(open.hint).toBe("")
    expect(shut.act).toBe("")
    expect(shut.hint).toBe("check-in not open")
  })

  it("offers 'View offer' on an offer out", () => {
    expect(
      residentRows([{ ...resident, status: "OFFERED" }], {
        checkInOpen: true,
      })[0].act
    ).toBe("View offer")
  })

  it("draws dashes for a nameless hall-register resident", () => {
    const row = residentRows(
      [
        {
          ...resident,
          imported: true,
          name: null,
          matric: null,
          applicationId: null,
        },
      ],
      { checkInOpen: true }
    )[0]

    expect(row.name).toBe(DASH)
    expect(row.matric).toBe(DASH)
  })

  it("reads the room number out of the bed label", () => {
    expect(roomNumberOf("Fagunwa Hall · Room B201 · Bed B")).toBe("B201")
    expect(roomNumberOf("something else entirely")).toBe(DASH)
  })

  /*
   * No endpoint serves the other three groups' totals — the list is paged and
   * answers one meta.total for the state it was asked with — so the chips go
   * without counts rather than carrying four numbers that move as you page.
   */
  it("draws the four chips with no counts at all", () => {
    const chips = residentChips("all")

    expect(chips.map((c) => c.label)).toEqual([
      "Everyone",
      "Checked in",
      "Paid · awaiting check-in",
      "Offer out",
    ])
    expect(chips.map((c) => c.key)).toEqual(["all", "in", "wait", "offer"])
    expect(chips.every((c) => c.nOn === false)).toBe(true)
  })
})

describe("the check-in dialog (acM.checkin, js:545)", () => {
  it("is the drawn title, sub and receipt label", () => {
    expect(
      checkInDialog({
        name: "Uzoamaka Adeyemi",
        bedLabel: "Fagunwa Hall · Room B201 · Bed B",
        payReference: "HST-1041",
      })
    ).toEqual({
      title: "Check in Uzoamaka Adeyemi",
      sub: "Fagunwa Hall · Room B201 · Bed B · paid HST-1041",
      receiptLabel: "Payment receipt HST-1041 seen",
      label: "Check in",
      notice: "Uzoamaka Adeyemi checked in",
    })
  })

  it("carries the drawn labels, placeholders and footnote", () => {
    expect(CHECKIN_ID_LABEL).toBe("Student ID matches the record")
    expect(CHECKIN_KEY_LABEL).toBe("Key or tag number issued")
    expect(CHECKIN_KEY_PLACEHOLDER).toBe("e.g. K-114")
    expect(CHECKIN_NOTES_LABEL).toBe("Notes (optional)")
    expect(CHECKIN_NOTES_PLACEHOLDER).toBe(
      "Anything the hall office should remember"
    )
    expect(CHECKIN_FOOTNOTE).toBe(
      "The resident confirms the room's condition in their app within 48 hours — anything they report isn't charged at check-out."
    )
  })

  it("needs both toggles and the API's own two-character key", () => {
    expect(MINIMUM_KEY_NUMBER).toBe(2)
    expect(
      checkInAccepted({ idSeen: true, receiptSeen: true, keyNumber: "K-114" })
    ).toBe(true)
    expect(
      checkInAccepted({ idSeen: false, receiptSeen: true, keyNumber: "K-114" })
    ).toBe(false)
    expect(
      checkInAccepted({ idSeen: true, receiptSeen: false, keyNumber: "K-114" })
    ).toBe(false)
    expect(
      checkInAccepted({ idSeen: true, receiptSeen: true, keyNumber: "K" })
    ).toBe(false)
    expect(
      checkInAccepted({ idSeen: true, receiptSeen: true, keyNumber: "  " })
    ).toBe(false)
  })
})

describe("the check-out dialog (acM.checkout, js:554)", () => {
  /*
   * The seven rows and their prices come off GET /damage-prices, served so
   * the modal carries no copy of the figures that bill.
   */
  const prices: DamagePrice[] = [
    {
      item: "Bed frame & mattress",
      amount: { minor: 2500000, display: "₦25,000" },
    },
    {
      item: "Reading table & chair",
      amount: { minor: 1200000, display: "₦12,000" },
    },
    { item: "Wardrobe", amount: { minor: 1500000, display: "₦15,000" } },
    { item: "Ceiling fan", amount: { minor: 1800000, display: "₦18,000" } },
    { item: "Light fittings", amount: { minor: 600000, display: "₦6,000" } },
    { item: "Door lock & key", amount: { minor: 500000, display: "₦5,000" } },
    { item: "Window & net", amount: { minor: 700000, display: "₦7,000" } },
  ]

  it("is the drawn title, sub and damage label", () => {
    expect(
      checkOutDialog({
        name: "Uzoamaka Adeyemi",
        bedLabel: "Fagunwa Hall · Room B201 · Bed B",
      })
    ).toEqual({
      title: "Check out Uzoamaka Adeyemi",
      sub: "Fagunwa Hall · Room B201 · Bed B · inspect the room with the resident",
      label: "Check out & release bed",
    })
    expect(CHECKOUT_DAMAGE_LABEL).toBe(
      "Damages found at inspection — switch on what's damaged"
    )
  })

  it("draws a row per served item, with the server's own figure", () => {
    const rows = damageToggles(prices)

    expect(rows).toHaveLength(7)
    expect(rows[0]).toEqual({
      item: "Bed frame & mattress",
      label: "Bed frame & mattress",
      charge: "₦25,000",
    })
  })

  it("totals only what was switched on", () => {
    expect(damageTotal(prices, ["Wardrobe", "Ceiling fan"])).toBe(3300000)
    expect(damageTotal(prices, [])).toBe(0)
    expect(damageTotal(prices, ["Something unserved"])).toBe(0)
  })

  it("draws the drawn total line, both variants", () => {
    expect(damageTotalLine(3300000)).toBe(
      "Damages: ₦33,000 — billed to the student"
    )
    expect(damageTotalLine(0)).toBe("No damages — nothing billed")
  })

  it("reports the check-out in the drawn words, both variants", () => {
    expect(checkedOutNotice("Uzoamaka Adeyemi", 0)).toBe(
      "Uzoamaka Adeyemi checked out"
    )
    expect(checkedOutNotice("Uzoamaka Adeyemi", 3300000)).toBe(
      "Uzoamaka Adeyemi checked out · ₦33,000 billed"
    )
  })
})

describe("the decline dialog (acM.decline, js:565)", () => {
  const row = requestRows(
    [
      {
        id: 51,
        kind: "ROOM_CHANGE",
        status: "PENDING",
        applicationId: 41,
        residentName: "Uzoamaka Adeyemi",
        residentMatric: "UNILAG/2023/41207",
        reason: "Roommate conflict",
        preferredHallId: null,
        leavingOn: null,
        requestedAt: null,
        decidedAt: null,
        declineReason: null,
        bed: null,
        movedToBedId: null,
      },
    ],
    []
  )[0]

  it("titles by the kind and the resident, as drawn", () => {
    expect(declineDialog(row)).toEqual({
      title: "Decline room change — Uzoamaka Adeyemi",
      sub: "The resident reads your reason as written.",
      label: "Decline",
      notice: "Request declined — Uzoamaka Adeyemi told why",
    })
  })

  it("titles a check-out decline as drawn", () => {
    expect(declineDialog({ ...row, isRoomChange: false }).title).toBe(
      "Decline check-out — Uzoamaka Adeyemi"
    )
  })

  it("carries the drawn placeholder and the API's own reason floor", () => {
    expect(DECLINE_PLACEHOLDER).toBe(
      "Reason — the resident reads this as written"
    )
    expect(MINIMUM_DECLINE_REASON).toBe(5)
  })
})

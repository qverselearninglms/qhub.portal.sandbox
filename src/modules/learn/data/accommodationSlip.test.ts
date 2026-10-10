import { describe, expect, it, vi } from "vitest"

/* The drawn payment date is the student's own local clock — see the tracker suite. */
vi.hoisted(() => {
  process.env.TZ = "Africa/Lagos"
})

import {
  EMPTY_BED_NAMES,
  GIVE_UP_BED_TITLE,
  ROOM_CARD_SUB,
  ROOM_CARD_TITLE,
  SLIP_BRING,
  SLIP_BRING_LABEL,
  SLIP_DOWNLOAD_LABEL,
  SLIP_PILL,
  SLIP_SURRENDER_LABEL,
  giveUpBedCopy,
  roomGridRows,
  slipCard,
  slipIsDrawn,
} from "./accommodationSlip"
import {
  applicationFixture,
  bedFixture,
  chargeFixture,
  cycleFixture,
} from "./accommodationStates.fixtures"

/**
 * The allocation slip, the room grid's merge, and the surrender dialog's
 * figures.
 */

const paid = (over = {}) =>
  applicationFixture({
    status: "PAID",
    paidReference: "HST-1042",
    paidAmountMinor: 12_000_000,
    bed: bedFixture(),
    charges: [chargeFixture()],
    roommates: [],
    emptyBeds: [],
    ...over,
  })

describe("slipIsDrawn", () => {
  /*
   * The MODEL is built for PAID and CHECKED_IN (js:775) and this pair of CARDS
   * is drawn for PAID alone; the resident state, already shipped, is the other.
   */
  it("is PAID and not CHECKED_IN", () => {
    expect(slipIsDrawn("PAID")).toBe(true)
    expect(slipIsDrawn("CHECKED_IN")).toBe(false)
    expect(slipIsDrawn("OFFERED")).toBe(false)
  })
})

describe("slipCard", () => {
  it("draws the reference, the hall, the place and the meta line", () => {
    const card = slipCard(paid())

    expect(card.ref).toBe("HST-1042")
    expect(card.hall).toBe("Moremi Hall")
    expect(card.place).toBe("Room A104 · Bed B")
    expect(card.meta).toBe(
      "En-suite · 2 per room · ₦120,000 paid 14 Oct · Warden: Mrs. B. Ogunleye"
    )
  })

  it("names the pill and the two literal headings", () => {
    expect(SLIP_PILL).toBe("BED CONFIRMED")
    expect(SLIP_BRING_LABEL).toBe("Bring")
    expect(ROOM_CARD_TITLE).toBe("Your room")
    expect(ROOM_CARD_SUB).toBe(
      "Roommates appear once they've paid — first name and level only"
    )
    expect(SLIP_DOWNLOAD_LABEL).toBe("Download allocation slip")
    expect(SLIP_SURRENDER_LABEL).toBe("Give up my bed")
  })

  it("carries the four drawn Bring lines in order", () => {
    expect([...SLIP_BRING]).toEqual([
      "Student ID card",
      "This allocation slip (or the app)",
      "Bedding — mattresses are provided",
      "A padlock for your wardrobe",
    ])
  })

  /*
   * THE PAID LINE READS `paidAt` AND NOT `chargedAt`. A charge is raised at
   * acceptance and paid whenever the student reaches a terminal, and on a slip
   * the second date is the one that means the bed is theirs. This drives the two
   * a day apart so a swap would fail here.
   */
  it("dates the payment from when the money arrived", () => {
    const card = slipCard(
      paid({
        charges: [
          chargeFixture({
            chargedAt: "2026-10-13T10:00:00+01:00",
            paidAt: "2026-10-14T11:20:00+01:00",
          }),
        ],
      })
    )

    expect(card.meta).toContain("₦120,000 paid 14 Oct")
    expect(card.meta).not.toContain("13 Oct")
  })

  it("drops the paid line rather than printing a figure with no date", () => {
    const card = slipCard(paid({ charges: [chargeFixture({ paidAt: null })] }))

    expect(card.meta).toBe("En-suite · 2 per room · Warden: Mrs. B. Ogunleye")
  })

  it("drops the whole meta line when none of its three parts is served", () => {
    expect(
      slipCard(
        paid({
          bed: bedFixture({ roomTypeLabel: null, warden: null }),
          charges: [],
        })
      ).meta
    ).toBeNull()
  })

  it("points at the hall office once check-in has opened", () => {
    expect(
      slipCard(paid({ cycle: cycleFixture({ phase: "checkin" }) })).checkIn
    ).toBe(
      "Check-in is open — go to the Moremi Hall office with your student ID and receipt"
    )
    expect(
      slipCard(paid({ cycle: cycleFixture({ phase: "session" }) })).checkIn
    ).toBe(
      "Check-in is open — go to the Moremi Hall office with your student ID and receipt"
    )
  })

  it("names the window while check-in is still ahead", () => {
    expect(
      slipCard(paid({ cycle: cycleFixture({ phase: "offers" }) })).checkIn
    ).toBe(
      "Check-in opens 26 Oct – 1 Nov 2026 — bring your student ID and this slip"
    )
  })

  it("draws no check-in line when the window is not served", () => {
    expect(
      slipCard(
        paid({
          cycle: cycleFixture({
            phase: "offers",
            checkinFrom: null,
            checkinTo: null,
          }),
        })
      ).checkIn
    ).toBeNull()
  })

  it("offers the surrender on PAID only", () => {
    expect(slipCard(paid()).surrenderOn).toBe(true)
    expect(slipCard(paid({ status: "CHECKED_IN" })).surrenderOn).toBe(false)
  })

  /*
   * THE PERCENTAGE IS THE CYCLE'S OWN. The canvas hardcodes 50 and 100 and
   * derives both from the same two phases; the served `refundPercent` is
   * preferred, so a registry that set 75 reads 75 here.
   */
  it("quotes the cycle's own refund percentage, before and after check-in", () => {
    expect(
      slipCard(
        paid({ cycle: cycleFixture({ phase: "offers", refundPercent: 100 }) })
      ).refundLine
    ).toBe(
      "Before check-in opens, giving up your bed refunds the full ₦120,000."
    )

    expect(
      slipCard(
        paid({ cycle: cycleFixture({ phase: "checkin", refundPercent: 50 }) })
      ).refundLine
    ).toBe(
      "Check-in has opened, so giving up your bed now refunds 50% — ₦60,000."
    )

    expect(
      slipCard(
        paid({ cycle: cycleFixture({ phase: "session", refundPercent: 75 }) })
      ).refundLine
    ).toBe(
      "Check-in has opened, so giving up your bed now refunds 75% — ₦90,000."
    )
  })

  it("draws no refund line without a cycle or a paid figure", () => {
    expect(slipCard(paid({ cycle: null })).refundLine).toBeNull()
    expect(slipCard(paid({ paidAmountMinor: null })).refundLine).toBeNull()
  })
})

describe("roomGridRows — the merge", () => {
  /*
   * The two lists are disjoint and complete over the room's other beds, each
   * already in letter order and each already excluding the caller's own bed
   * (tracker test:861-870). The grid is ONE ordered list, so the merge must
   * interleave them rather than concatenate.
   */
  it("interleaves roommates and empty beds back into one letter order", () => {
    const rows = roomGridRows(
      [
        {
          bedLetter: "A",
          imported: false,
          name: "Chiamaka O.",
          level: "300L",
          program: "Law",
        },
        {
          bedLetter: "D",
          imported: false,
          name: "Zainab B.",
          level: "100L",
          program: "Pharmacy",
        },
      ],
      [
        { bedLetter: "B", state: "res" },
        { bedLetter: "C", state: "vac" },
      ]
    )

    expect(rows.map((row) => row.bedLabel)).toEqual([
      "Bed A",
      "Bed B",
      "Bed C",
      "Bed D",
    ])
    expect(rows.map((row) => row.name)).toEqual([
      "Chiamaka O.",
      "Offer out",
      "Not yet allocated",
      "Zainab B.",
    ])
    expect(rows.map((row) => row.sub)).toEqual([
      "300L · Law",
      "",
      "",
      "100L · Pharmacy",
    ])
  })

  it("reads the two empty-bed states the canvas draws copy for", () => {
    expect(EMPTY_BED_NAMES).toEqual({
      res: "Offer out",
      vac: "Not yet allocated",
    })
  })

  /*
   * A BLOCKED BED HAS NO DRAWN COPY — accepted known gap. The canvas's own
   * expression would read it as "Not yet allocated", which tells a student a
   * bed under repair is a bed they might get a roommate into. The row keeps its
   * letter and loses its name.
   */
  it("draws no name for a blocked bed, and keeps its row", () => {
    const rows = roomGridRows([], [{ bedLetter: "C", state: "blk" }])

    expect(rows).toHaveLength(1)
    expect(rows[0]?.bedLabel).toBe("Bed C")
    expect(rows[0]?.name).toBeNull()
  })

  /* An imported occupant is the absence of a row, so no store holds a name. */
  it("draws no name for an imported occupant, and keeps its row", () => {
    const rows = roomGridRows(
      [
        {
          bedLetter: "A",
          imported: true,
          name: null,
          level: null,
          program: null,
        },
      ],
      []
    )

    expect(rows).toHaveLength(1)
    expect(rows[0]?.bedLabel).toBe("Bed A")
    expect(rows[0]?.name).toBeNull()
    expect(rows[0]?.sub).toBe("")
  })

  it("joins the sub from whichever halves are served", () => {
    const rows = roomGridRows(
      [
        {
          bedLetter: "A",
          imported: false,
          name: "Kemi A.",
          level: "200L",
          program: null,
        },
        {
          bedLetter: "B",
          imported: false,
          name: "Ngozi E.",
          level: null,
          program: null,
        },
      ],
      []
    )

    expect(rows.map((row) => row.sub)).toEqual(["200L", ""])
  })

  /*
   * BOTH LISTS ARE NULL, NOT [], FOR A CALLER WHO IS NOT IN THE ROOM. `[]` says
   * "nobody else is in it" and null says "you are not in it yet" — so null
   * draws no rows rather than a room drawn empty.
   */
  it("draws no rows at all when the caller is not in the room", () => {
    expect(roomGridRows(null, null)).toEqual([])
  })
})

describe("giveUpBedCopy", () => {
  it("quotes one figure in the sub, the primary and the notice", () => {
    const copy = giveUpBedCopy(
      paid({ cycle: cycleFixture({ phase: "offers", refundPercent: 100 }) })
    )

    expect(copy.title).toBe(GIVE_UP_BED_TITLE)
    expect(copy.sub).toBe(
      "You get ₦120,000 back (100%) through the bursary. The bed goes to the next student on the waitlist. This can't be undone."
    )
    expect(copy.goLabel).toBe("Give up bed · refund ₦120,000")
    expect(copy.goBackground).toBe("var(--neg)")
    expect(copy.notice).toBe("Bed given up — refund of ₦120,000 requested")
    expect(copy.refundMinor).toBe(12_000_000)
  })

  it("halves the figure once check-in has opened, off the served percentage", () => {
    const copy = giveUpBedCopy(
      paid({ cycle: cycleFixture({ phase: "checkin", refundPercent: 50 }) })
    )

    expect(copy.sub).toContain("You get ₦60,000 back (50%)")
    expect(copy.goLabel).toBe("Give up bed · refund ₦60,000")
    expect(copy.refundMinor).toBe(6_000_000)
  })

  it("withholds every figure when there is none to quote", () => {
    const copy = giveUpBedCopy(paid({ paidAmountMinor: null }))

    expect(copy.title).toBe(GIVE_UP_BED_TITLE)
    expect(copy.sub).toBeNull()
    expect(copy.goLabel).toBeNull()
    expect(copy.notice).toBeNull()
    expect(copy.refundMinor).toBeNull()
  })
})

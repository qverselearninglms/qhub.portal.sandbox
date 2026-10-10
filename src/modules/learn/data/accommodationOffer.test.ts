import { describe, expect, it, vi } from "vitest"

/* The drawn deadline is the student's own local clock — see the tracker suite. */
vi.hoisted(() => {
  process.env.TZ = "Africa/Lagos"
})

import {
  DECLINE_DIALOG,
  OFFER_DECLINE_LABEL,
  OFFER_FEE_LABEL,
  OFFER_LAPSE_NOTE,
  OFFER_PILL_PREFIX,
  offerCard,
  offerIsDrawn,
  timeLeft,
} from "./accommodationOffer"
import { applicationFixture, bedFixture } from "./accommodationStates.fixtures"

/**
 * The offer card — its countdown, its geometry, its pinned figure, and the two
 * halves of it this API cannot serve.
 */

/** 19 Oct 2026, 14:05 Lagos — the deadline every case below counts towards. */
const EXPIRES = "2026-10-19T14:05:00+01:00"
const at = (iso: string) => new Date(iso).getTime()

const offered = (over = {}) =>
  applicationFixture({
    status: "OFFERED",
    expiresAt: EXPIRES,
    offerAmountMinor: 12_000_000,
    bed: bedFixture(),
    history: [
      { body: "Offered — first choice, medical priority", at: null },
      { body: "Application submitted", at: null },
    ],
    ...over,
  })

describe("offerIsDrawn", () => {
  it("is OFFERED and nothing else", () => {
    expect(offerIsDrawn("OFFERED")).toBe(true)
    expect(offerIsDrawn("WAITLISTED")).toBe(false)
    expect(offerIsDrawn("PAID")).toBe(false)
  })
})

describe("timeLeft", () => {
  it("counts whole days and the remaining hours past 24h", () => {
    expect(timeLeft(EXPIRES, at("2026-10-17T11:05:00+01:00"))).toBe(
      "2d 3h left"
    )
  })

  it("switches to hours and minutes under a day", () => {
    expect(timeLeft(EXPIRES, at("2026-10-19T06:24:00+01:00"))).toBe(
      "7h 41m left"
    )
  })

  /* The canvas crosses at the 24-hour mark, so 24h exactly reads as a day. */
  it("reads exactly 24 hours as a day", () => {
    expect(timeLeft(EXPIRES, at("2026-10-18T14:05:00+01:00"))).toBe(
      "1d 0h left"
    )
  })

  it("reads the deadline itself, and anything past it, as passed", () => {
    expect(timeLeft(EXPIRES, at("2026-10-19T14:05:00+01:00"))).toBe(
      "deadline passed"
    )
    expect(timeLeft(EXPIRES, at("2026-10-20T09:00:00+01:00"))).toBe(
      "deadline passed"
    )
  })

  it("answers null for an instant the API did not send", () => {
    expect(timeLeft(null, at(EXPIRES))).toBeNull()
    expect(timeLeft("", at(EXPIRES))).toBeNull()
    expect(timeLeft("not a date", at(EXPIRES))).toBeNull()
  })
})

describe("offerCard", () => {
  const now = at("2026-10-19T06:24:00+01:00")

  it("draws the pill, the reason, the geometry and the figure", () => {
    const card = offerCard(offered(), now)

    expect(card.pill).toBe("OFFER · 7h 41m left")
    expect(card.why).toBe("first choice, medical priority")
    expect(card.hall).toBe("Moremi Hall")
    expect(card.room).toBe("Room A104 · Bed B")
    expect(card.fee).toBe("₦120,000")
    expect(card.deadline).toBe("Pay by 19 Oct · 14:05")
    expect(card.payLabel).toBe("Accept & pay ₦120,000")
    expect(card.paySub).toBe("Hostel fee · Moremi Hall A104")
    expect(card.amountMinor).toBe(12_000_000)
  })

  it("names the literals the template carries", () => {
    expect(OFFER_PILL_PREFIX).toBe("OFFER ·")
    expect(OFFER_FEE_LABEL).toBe("Hostel fee · this session")
    expect(OFFER_DECLINE_LABEL).toBe("Decline")
    expect(OFFER_LAPSE_NOTE).toBe(
      "If it isn't paid by the deadline the offer lapses and the bed goes to the next student on the waitlist — you can rejoin the waitlist once."
    )
  })

  /*
   * THE FLOOR-CLAUSE GAP, PINNED. The canvas draws "Block A · 1st floor" and
   * derives the floor from the room number's second character; `bed.floor` is
   * not served and parsing `room_number` is forbidden. This asserts the line is
   * the block alone, so a later round cannot reintroduce the parse and stay
   * green.
   */
  it("draws the block letter and NOT the floor clause", () => {
    expect(offerCard(offered(), now).meta).toBe(
      "Block A · En-suite · 2 per room · 2 beds in the room"
    )
  })

  it("joins the meta line with the template's separator, dropping absences", () => {
    expect(
      offerCard(offered({ bed: bedFixture({ block: null }) }), now).meta
    ).toBe("En-suite · 2 per room · 2 beds in the room")

    expect(
      offerCard(
        offered({
          bed: bedFixture({ roomTypeLabel: null, bedsPerRoom: null }),
        }),
        now
      ).meta
    ).toBe("Block A")

    expect(
      offerCard(
        offered({
          bed: bedFixture({
            block: null,
            roomTypeLabel: null,
            bedsPerRoom: null,
          }),
        }),
        now
      ).meta
    ).toBeNull()
  })

  it("reads the newest Offered line and drops the head before the dash", () => {
    const card = offerCard(
      offered({
        history: [
          { body: "Offered — a bed freed up on the waitlist", at: null },
          { body: "Offered — first choice", at: null },
        ],
      }),
      now
    )

    expect(card.why).toBe("a bed freed up on the waitlist")
  })

  it("draws no reason when no history line opens with Offered", () => {
    expect(offerCard(offered({ history: [] }), now).why).toBeNull()
    expect(
      offerCard(
        offered({ history: [{ body: "Application submitted", at: null }] }),
        now
      ).why
    ).toBeNull()
  })

  /*
   * THE UNPINNED-OFFER GAP, PINNED. The controller serves null rather than 0,
   * because drawing the zero would put a free bed on a screen, and the canvas
   * has no card for an offer with no figure. So the figure AND the primary's
   * label both go.
   */
  it("draws neither a figure nor a pay label when no price is pinned", () => {
    const card = offerCard(offered({ offerAmountMinor: null }), now)

    expect(card.fee).toBeNull()
    expect(card.payLabel).toBeNull()
    expect(card.amountMinor).toBeNull()
    // Everything else on the card is still true and still drawn.
    expect(card.hall).toBe("Moremi Hall")
    expect(card.deadline).toBe("Pay by 19 Oct · 14:05")
  })

  it("drops a line at a time when the bed is not served at all", () => {
    const card = offerCard(offered({ bed: null }), now)

    expect(card.hall).toBeNull()
    expect(card.room).toBeNull()
    expect(card.meta).toBeNull()
    expect(card.paySub).toBeNull()
    expect(card.pill).toBe("OFFER · 7h 41m left")
  })

  it("drops the room line rather than half of it", () => {
    expect(
      offerCard(offered({ bed: bedFixture({ roomNumber: null }) }), now).room
    ).toBeNull()
  })
})

describe("the decline dialog", () => {
  it("carries the canvas's four values", () => {
    expect(DECLINE_DIALOG).toEqual({
      title: "Decline your offer?",
      sub: "The bed goes to the next student on the waitlist straight away. You can't apply again this cycle.",
      goLabel: "Decline offer",
      goBackground: "var(--neg)",
    })
  })
})

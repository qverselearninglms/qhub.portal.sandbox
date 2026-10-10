// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest"

/* The drawn payment date is the student's own local clock — see the data suites. */
vi.hoisted(() => {
  process.env.TZ = "Africa/Lagos"
})

import { act } from "react"
import { createRoot } from "react-dom/client"

import { AllocationSlip } from "@/modules/learn/components/accommodation/AllocationSlip"
import { roomGridRows, slipCard } from "@/modules/learn/data/accommodationSlip"
import {
  applicationFixture,
  bedFixture,
  chargeFixture,
  cycleFixture,
} from "@/modules/learn/data/accommodationStates.fixtures"

import type {
  WireMyApplication,
  WireMyEmptyBed,
  WireMyRoommate,
} from "@/services/myAccommodationApi"

/**
 * The allocation slip and the room grid, MOUNTED.
 *
 * What only a mount proves here. That the slip's own lines reach the screen in
 * the drawn order. That the room grid is ONE ordered list and not two
 * concatenated ones — the merge is the whole of this lift's work on that card.
 * And that "Download allocation slip", whose document needs two identity fields
 * no `/me` read serves, is drawn and REFUSED rather than producing a slip with
 * two of its four identity lines.
 */

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
actEnv.IS_REACT_ACT_ENVIRONMENT = true

function render(node: React.ReactElement) {
  const host = document.createElement("div")
  document.body.appendChild(host)
  act(() => createRoot(host).render(node))

  return host
}

const noop = () => {}

const button = (host: HTMLElement, label: string) =>
  [...host.querySelectorAll("button")].find(
    (candidate) => candidate.textContent === label
  )

const MATES: WireMyRoommate[] = [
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
]

const EMPTY: WireMyEmptyBed[] = [
  { bedLetter: "B", state: "res" },
  { bedLetter: "C", state: "vac" },
]

function application(over: Partial<WireMyApplication> = {}) {
  return applicationFixture({
    status: "PAID",
    paidReference: "HST-1042",
    paidAmountMinor: 12_000_000,
    bed: bedFixture(),
    charges: [chargeFixture()],
    roommates: MATES,
    emptyBeds: EMPTY,
    cycle: cycleFixture({ phase: "offers", refundPercent: 100 }),
    ...over,
  })
}

const slip = (over: Partial<WireMyApplication> = {}, handlers = {}) => {
  const read = application(over)

  return render(
    <AllocationSlip
      card={slipCard(read)}
      rows={roomGridRows(read.roommates, read.emptyBeds)}
      onGiveUpBed={noop}
      {...handlers}
    />
  )
}

describe("AllocationSlip — the slip", () => {
  it("draws the pill, the reference, the place, the meta and the Bring list", () => {
    const host = slip()

    expect(host.textContent).toContain("BED CONFIRMED")
    expect(host.textContent).toContain("HST-1042")
    expect(host.textContent).toContain("Moremi Hall")
    expect(host.textContent).toContain("Room A104 · Bed B")
    expect(host.textContent).toContain(
      "En-suite · 2 per room · ₦120,000 paid 14 Oct · Warden: Mrs. B. Ogunleye"
    )
    expect(host.textContent).toContain("Bring")
    expect(host.textContent).toContain("Student ID card")
    expect(host.textContent).toContain("This allocation slip (or the app)")
    expect(host.textContent).toContain("Bedding — mattresses are provided")
    expect(host.textContent).toContain("A padlock for your wardrobe")
  })

  it("names the window while check-in is ahead, and the office once it opens", () => {
    expect(slip().textContent).toContain(
      "Check-in opens 26 Oct – 1 Nov 2026 — bring your student ID and this slip"
    )

    expect(
      slip({ cycle: cycleFixture({ phase: "checkin", refundPercent: 50 }) })
        .textContent
    ).toContain(
      "Check-in is open — go to the Moremi Hall office with your student ID and receipt"
    )
  })

  it("quotes the refund under the controls, off the cycle's own percentage", () => {
    expect(slip().textContent).toContain(
      "Before check-in opens, giving up your bed refunds the full ₦120,000."
    )

    expect(
      slip({ cycle: cycleFixture({ phase: "checkin", refundPercent: 50 }) })
        .textContent
    ).toContain(
      "Check-in has opened, so giving up your bed now refunds 50% — ₦60,000."
    )
  })

  it("draws the surrender control and calls its handler", () => {
    const onGiveUpBed = vi.fn()
    const host = slip({}, { onGiveUpBed })

    const give = button(host, "Give up my bed")

    expect(give).toBeDefined()

    act(() => {
      give?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    expect(onGiveUpBed).toHaveBeenCalledTimes(1)
  })

  it("hides the surrender control once the student has checked in", () => {
    expect(
      button(slip({ status: "CHECKED_IN" }), "Give up my bed")
    ).toBeUndefined()
  })

  /*
   * THE DOWNLOAD HAS NO SERVABLE DOCUMENT. Its identity block prints the
   * student's name, matric, level and programme, and only matric and level are
   * reachable — off `GET /me/cycle`, which answers the APPLICANT cycle while the
   * slip is the APPLICATION's. So the control keeps its place and refuses the
   * press, and this is the assertion that stops a later round shipping a slip
   * with half an identity on it.
   */
  it("draws the download and refuses it, because the slip is not servable", () => {
    const host = slip()

    const download = button(host, "Download allocation slip")

    expect(download).toBeDefined()
    expect(download?.disabled).toBe(true)
    expect(download?.style.color).toBe("var(--txt4)")
    // A refused control takes no handler at all — there is nothing to wire.
    expect(download?.getAttribute("onclick")).toBeNull()
  })
})

describe("AllocationSlip — the room grid", () => {
  it("draws its heading, its sub, and one row per other bed in letter order", () => {
    const host = slip()

    expect(host.textContent).toContain("Your room")
    expect(host.textContent).toContain(
      "Roommates appear once they've paid — first name and level only"
    )

    const letters = [...host.querySelectorAll("span")]
      .filter((span) => span.style.width === "44px")
      .map((span) => span.textContent)

    expect(letters).toEqual(["Bed A", "Bed B", "Bed C", "Bed D"])
  })

  it("reads the paid roommates and the two drawn empty-bed states", () => {
    const host = slip()

    expect(host.textContent).toContain("Chiamaka O.")
    expect(host.textContent).toContain("300L · Law")
    expect(host.textContent).toContain("Offer out")
    expect(host.textContent).toContain("Not yet allocated")
    expect(host.textContent).toContain("Zainab B.")
    expect(host.textContent).toContain("100L · Pharmacy")
  })

  it("keeps an imported occupant's row and draws no name on it", () => {
    const host = slip({
      roommates: [
        {
          bedLetter: "A",
          imported: true,
          name: null,
          level: null,
          program: null,
        },
      ],
      emptyBeds: [],
    })

    const letters = [...host.querySelectorAll("span")].filter(
      (span) => span.style.width === "44px"
    )

    expect(letters).toHaveLength(1)
    expect(letters[0]?.textContent).toBe("Bed A")
    expect(host.textContent).not.toContain("A resident")
  })

  it("keeps a blocked bed's row and draws no copy on it", () => {
    const host = slip({
      roommates: [],
      emptyBeds: [{ bedLetter: "C", state: "blk" }],
    })

    const letters = [...host.querySelectorAll("span")].filter(
      (span) => span.style.width === "44px"
    )

    expect(letters).toHaveLength(1)
    expect(letters[0]?.textContent).toBe("Bed C")
    expect(host.textContent).not.toContain("Not yet allocated")
    expect(host.textContent).not.toContain("Offer out")
  })

  it("draws the card with no rows when the caller is not in the room", () => {
    const host = slip({ roommates: null, emptyBeds: null })

    expect(host.textContent).toContain("Your room")
    expect(
      [...host.querySelectorAll("span")].filter(
        (span) => span.style.width === "44px"
      )
    ).toHaveLength(0)
  })
})

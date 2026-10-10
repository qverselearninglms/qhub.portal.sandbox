// @vitest-environment happy-dom
import { describe, expect, it } from "vitest"
import { createRoot } from "react-dom/client"
import { act } from "react"

import { ApplyIntro } from "@/modules/learn/components/accommodation/ApplyIntro"
import {
  applyIntro,
  type ApplyIntroModel,
} from "@/modules/learn/data/accommodationIntro"
import type {
  WireMyCycle,
  WireMyCycleRead,
  WireMyHall,
} from "@/services/myAccommodationApi"

/**
 * "Before applying", MOUNTED.
 *
 * Not a source scan: a card can hold every drawn string and still throw on
 * mount. This drives the real model through the real component and asserts the
 * canvas's words, the canvas's colours on the one control, and each branch the
 * model withholds — so a future placeholder in place of a withheld line fails
 * here rather than shipping.
 */

const actEnv = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
actEnv.IS_REACT_ACT_ENVIRONMENT = true

function render(node: React.ReactElement) {
  const host = document.createElement("div")
  document.body.appendChild(host)
  act(() => createRoot(host).render(node))

  return host
}

const click = (element: Element | undefined) =>
  act(() => {
    element?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
  })

const iso = (y: number, m: number, d: number) =>
  new Date(y, m, d, 12).toISOString()

const cycle = (over: Partial<WireMyCycle> = {}): WireMyCycle => ({
  id: 7,
  session: { id: 3, name: "2026/2027" },
  phase: "open",
  applicationsOpen: true,
  appOpenAt: iso(2026, 9, 1),
  appCloseAt: iso(2026, 9, 17),
  allocDate: iso(2026, 9, 19),
  checkinFrom: iso(2026, 9, 26),
  checkinTo: iso(2026, 10, 1),
  offerHours: 72,
  refundPercent: 100,
  priorityGroups: { medical: true },
  claimableGroups: ["medical"],
  levelEligible: true,
  ...over,
})

const halls: WireMyHall[] = [
  {
    id: 1,
    code: "MOR",
    name: "Moremi Hall",
    roomType: "std4",
    roomTypeLabel: "Standard · 4 per room",
    bedsPerRoom: 4,
    fee: { minor: 12_000_000, display: "₦120,000" },
    vacantBeds: 48,
  },
  {
    id: 3,
    code: "KOF",
    name: "Kofo Ademola Hall",
    roomType: "ens2",
    roomTypeLabel: "En-suite · 2 per room",
    bedsPerRoom: 2,
    fee: null,
    vacantBeds: 2,
  },
]

/** The real model, from the two reads, with the null case ruled out. */
function model(
  overCycle: Partial<WireMyCycle> = {},
  student: Partial<WireMyCycleRead["student"]> = {},
  catalogue: WireMyHall[] = halls
): ApplyIntroModel {
  const built = applyIntro(
    {
      cycle: cycle(overCycle),
      student: {
        matric: "UNILAG/2023/41207",
        level: "300L",
        gender: "F",
        ...student,
      },
    },
    catalogue
  )

  if (built === null) throw new Error("applyIntro answered null")

  return built
}

const noop = () => {}

const startButton = (host: HTMLElement) =>
  [...host.querySelectorAll("button")].find(
    (button) => button.textContent === "Start application"
  )

describe("ApplyIntro", () => {
  it("draws the canvas's two cards", () => {
    const host = render(<ApplyIntro model={model()} onStart={noop} />)

    expect(host.textContent).toContain("Apply for a bed — 2026/2027")
    expect(host.textContent).toContain(
      "Applications close 17 Oct 2026 · allocation runs 19 Oct 2026 · check-in 26 Oct – 1 Nov 2026"
    )
    expect(host.textContent).toContain("How it works")
    expect(host.textContent).toContain("Halls open to you")
    expect(host.textContent).toContain(
      "Fees are per session, paid when you accept an offer"
    )
  })

  /** The grid the canvas draws: 1.2fr beside 1fr, with a 16px gutter. */
  it("lays the two cards out at the drawn ratio", () => {
    const host = render(<ApplyIntro model={model()} onStart={noop} />)
    const grid = host.firstElementChild as HTMLElement

    expect(grid.style.gridTemplateColumns).toBe("minmax(0,1.2fr) minmax(0,1fr)")
    expect(grid.style.gap).toBe("16px")
    expect(grid.style.alignItems).toBe("start")
  })

  it("draws the eligibility check and the women's-halls check", () => {
    const host = render(<ApplyIntro model={model()} onStart={noop} />)

    expect(host.textContent).toContain("300L is eligible this cycle")
    expect(host.textContent).toContain(
      "Women's halls — read from your student record"
    )
  })

  it("draws the ineligible wording with its own mark and colour", () => {
    const host = render(
      <ApplyIntro
        model={model({ levelEligible: false }, { level: "200L" })}
        onStart={noop}
      />
    )

    expect(host.textContent).toContain("200L isn't eligible this cycle")

    const mark = [...host.querySelectorAll("span")].find(
      (span) => span.textContent === "✕"
    )

    expect(mark?.style.color).toBe("var(--neg)")
  })

  /** The two withheld checks, asserted as absent strings and not row counts. */
  it("draws no gender row for M and no outstanding-fees row at all", () => {
    const host = render(
      <ApplyIntro model={model({}, { gender: "M" })} onStart={noop} />
    )

    expect(host.textContent).not.toContain("halls — read from your")
    expect(host.textContent).not.toContain("Men's")
    expect(host.textContent).not.toContain("outstanding fees")
  })

  it("draws the four how-it-works steps", () => {
    const host = render(<ApplyIntro model={model()} onStart={noop} />)

    expect(host.textContent).toContain("Rank up to three halls")
    expect(host.textContent).toContain("Claim a priority group if one applies")
    expect(host.textContent).toContain(
      "Name a roommate if you both want to share"
    )
    expect(host.textContent).toContain(
      "Get an offer on 19 Oct 2026 — pay within 72 hours to keep it"
    )
  })

  it("drops the title and sub-line rather than half-drawing them", () => {
    const host = render(
      <ApplyIntro
        model={model({ session: null, allocDate: null })}
        onStart={noop}
      />
    )

    expect(host.textContent).not.toContain("Apply for a bed")
    expect(host.textContent).not.toContain("Applications close")
    // The literals and the catalogue still stand around the holes.
    expect(host.textContent).toContain("How it works")
    expect(host.textContent).toContain("Moremi Hall")
  })

  describe("the start control", () => {
    it("is the canvas's accent button and calls back once", () => {
      let starts = 0
      const host = render(
        <ApplyIntro
          model={model()}
          onStart={() => {
            starts += 1
          }}
        />
      )
      const start = startButton(host)

      expect(start?.style.background).toBe("var(--accent)")
      expect(start?.style.color).toBe("#fff")
      expect(start?.style.padding).toBe("11px 20px")
      expect(start?.disabled).toBe(false)

      click(start)

      expect(starts).toBe(1)
    })

    /** Dim AND inert, which is the canvas's handler returning early. */
    it("is refused for an ineligible level", () => {
      let starts = 0
      const host = render(
        <ApplyIntro
          model={model({ levelEligible: false })}
          onStart={() => {
            starts += 1
          }}
        />
      )
      const start = startButton(host)

      expect(start?.style.background).toBe("var(--panel)")
      expect(start?.style.color).toBe("var(--txt4)")
      expect(start?.disabled).toBe(true)

      click(start)

      expect(starts).toBe(0)
    })
  })

  describe("the hall catalogue", () => {
    it("draws each hall's name, room type and served figure", () => {
      const host = render(<ApplyIntro model={model()} onStart={noop} />)

      expect(host.textContent).toContain("Moremi Hall")
      expect(host.textContent).toContain("Standard · 4 per room")
      expect(host.textContent).toContain("₦120,000")
    })

    /** An unpriced hall keeps its row and shows no figure — never ₦0. */
    it("leaves the figure out for a hall the cycle has not priced", () => {
      const host = render(<ApplyIntro model={model()} onStart={noop} />)

      expect(host.textContent).toContain("Kofo Ademola Hall")
      expect(host.textContent).toContain("En-suite · 2 per room")
      expect(host.textContent).not.toContain("₦0")
    })

    it("draws no rows when the catalogue is empty", () => {
      const host = render(
        <ApplyIntro model={model({}, {}, [])} onStart={noop} />
      )

      expect(host.textContent).toContain("Halls open to you")
      expect(host.textContent).not.toContain("Moremi Hall")
    })
  })
})

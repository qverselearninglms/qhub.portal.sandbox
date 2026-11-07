// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { SupportSessionsCard } from "@/modules/institutions/drawer/SupportSessionsCard"
import type { SupportSessionRow } from "@/modules/institutions/drawer/support-sessions"

/**
 * The Support sessions card, rendered — MI:3768-3790.
 *
 * The drawn subtitle promises the institution sees this, so the cases below
 * pin the three things it would hold us to: that a live session is marked as
 * live, that the reason it was opened for is printed as given, and that every
 * name on the card is marked as ours.
 */

let host: HTMLElement
let root: ReturnType<typeof createRoot>

const session = (over: Partial<SupportSessionRow> = {}): SupportSessionRow => ({
  id: 7,
  reference: "SUP-4468",
  by: "A. Rivera",
  reason: "Verifying the SIS sync failure the registry reported in TKT-4468",
  readOnly: true,
  startedAt: "2026-09-19T08:12:00Z",
  expiresAt: "2026-09-19T08:42:00Z",
  endedAt: null,
  live: true,
  ip: "102.89.33.14",
  ...over,
})

const render = async (sessions: SupportSessionRow[]) => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(<SupportSessionsCard sessions={sessions} />)
  })
}

beforeEach(() => {
  document.body.innerHTML = ""
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

describe("the card's own words", () => {
  it("carries the drawn heading and the promise under it", async () => {
    await render([])

    expect(host.textContent).toContain("Support access")
    expect(host.textContent).toContain(
      "every session QHub staff opened into this tenant — theirs to see too"
    )
  })

  it("is not the withheld card", async () => {
    // THE CANVAS DRAWS TWO SUPPORT CARDS. "Support sessions" (MI:3769-3790)
    // is behind `ssBlockOn: false` (MI:8978) and is never drawn; "Support
    // access" (MI:3791-3808) is what ships. This card was lifted from the
    // withheld one, so the heading and the promise BOTH have a wrong value
    // that looks plausible — asserting the right ones is not enough on its
    // own, because a card drawing both would pass that.
    await render([])

    expect(host.textContent).not.toContain("Support sessions")
    expect(host.textContent).not.toContain("always visible to the tenant")
  })

  it("draws no column heads, because the live card has none", async () => {
    // The withheld card's four. Their ABSENCE is the claim: a head row here
    // is the tell that the wrong card came back.
    await render([session()])

    for (const head of ["WHO", "REASON GIVEN", "WHEN", "DURATION"]) {
      expect(host.textContent).not.toContain(head)
    }
  })

  it("quotes the reason, as the canvas does", async () => {
    // `"{{ s.why }}"` at MI:3800 — the quotes are part of the drawing, and
    // they are what makes an operator's own words read as a quotation
    // rather than as a field this console wrote.
    await render([session({ reason: "Checking the SIS mapping" })])

    expect(host.textContent).toContain('"Checking the SIS mapping"')
  })
})

describe("a session on the card", () => {
  it("prints the reason exactly as it was given", async () => {
    await render([session()])

    expect(host.textContent).toContain(
      "Verifying the SIS sync failure the registry reported in TKT-4468"
    )
  })

  it("marks the staff name as ours", async () => {
    await render([session()])

    expect(host.textContent).toContain("A. Rivera (QHub Support)")
  })

  it("marks a live session with the drawn dot and ends-at", async () => {
    await render([session()])

    expect(host.textContent).toContain("LIVE · ends 09:42")
    expect(host.querySelectorAll('[title="Live now"]')).toHaveLength(1)
  })

  it("gives a finished session no dot", async () => {
    await render([session({ live: false, endedAt: "2026-09-19T08:34:00Z" })])

    expect(host.textContent).toContain("22 min")
    expect(host.querySelectorAll('[title="Live now"]')).toHaveLength(0)
  })

  it("lists every session it is given, in the order it is given them", async () => {
    await render([
      session({ id: 1, by: "A. Rivera" }),
      session({
        id: 2,
        by: "K. Osei",
        live: false,
        endedAt: "2026-09-19T08:34:00Z",
      }),
      session({
        id: 3,
        by: "T. Banda",
        live: false,
        endedAt: "2026-09-19T08:21:00Z",
      }),
    ])

    const text = host.textContent ?? ""

    expect(text.indexOf("A. Rivera")).toBeGreaterThan(-1)
    expect(text.indexOf("K. Osei")).toBeGreaterThan(text.indexOf("A. Rivera"))
    expect(text.indexOf("T. Banda")).toBeGreaterThan(text.indexOf("K. Osei"))
  })
})

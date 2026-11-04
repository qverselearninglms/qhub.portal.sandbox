// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it } from "vitest"

import { DrawerPaneHeader } from "@/modules/institutions/drawer/DrawerPaneHeader"
import {
  CALENDAR_PANE_PURPOSE,
  CALENDAR_PANE_TITLE,
  FEES_CONTRACT_PANE_PURPOSE,
  FEES_CONTRACT_PANE_TITLE,
  PROGRAMMES_PANE_PURPOSE,
  PROGRAMMES_PANE_TITLE,
  STREAMING_PANE_PURPOSE,
  STREAMING_PANE_TITLE,
  programmesRouteFor,
} from "@/modules/institutions/drawer/pane-signposts"
import {
  COLLECTION_PANE_OPEN_FULL_SCREEN,
  COLLECTION_PANE_PURPOSE,
  COLLECTION_PANE_TITLE,
} from "@/modules/platform-fee-collection/signpost"
import {
  SETTLEMENTS_PANE_OPEN_FULL_SCREEN,
  SETTLEMENTS_PANE_PURPOSE,
  SETTLEMENTS_PANE_TITLE,
  settlementsRouteFor,
} from "@/modules/platform-settlements/signpost"

/**
 * B132 §3's signpost row, and the four panes' words.
 *
 * Three of the four panes shipped with no header at all. These cases pin the
 * copy character for character against the MI canvas, and pin the one rule
 * that is not about copy: the link is drawn only where a route exists.
 */

let host: HTMLElement
let root: ReturnType<typeof createRoot>

const render = async (el: React.ReactElement) => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(el)
  })
}

afterEach(async () => {
  await act(async () => {
    root?.unmount()
  })
  host?.remove()
})

const text = () => host.textContent ?? ""
const link = () => host.querySelector("a")

describe("the drawn words, verbatim", () => {
  it("Settlements — MI:3452, including the three-way list", () => {
    expect(SETTLEMENTS_PANE_TITLE).toBe("Settlements")
    expect(SETTLEMENTS_PANE_PURPOSE).toBe(
      "Monthly remittance statements, Qverse revenue, and this school's waivers, discount codes and late fees."
    )
  })

  it("Streaming — MI:3410", () => {
    expect(STREAMING_PANE_TITLE).toBe("Streaming")
    expect(STREAMING_PANE_PURPOSE).toBe(
      "Which platform carries this school's broadcast lectures."
    )
  })

  it("Fees & contract — MI:3468, with the entity decoded and both sentences", () => {
    // The canvas writes `Fees &amp; contract` because it is HTML. A lift that
    // carried the entity through would print it.
    expect(FEES_CONTRACT_PANE_TITLE).toBe("Fees & contract")
    expect(FEES_CONTRACT_PANE_TITLE).not.toContain("&amp;")
    expect(FEES_CONTRACT_PANE_PURPOSE).toBe(
      "What Qverse collects for this school, whose money each fee is, and where it lands. Published versions never change; editing publishes the next one."
    )
  })

  it("Fee collection — MI:3420, with B139 §6a's replacement purpose", () => {
    // The only one of the four whose purpose is NOT the canvas's: §6a replaced
    // MI:3420's, because two thirds of the drawn line pointed at controls this
    // surface does not have. Pinned here so the replacement is not "corrected"
    // back to the canvas by a later verbatim sweep.
    expect(COLLECTION_PANE_TITLE).toBe("Fee collection")
    expect(COLLECTION_PANE_PURPOSE).toBe(
      "Who collects this school's fees, and how a fee is marked paid when the school collects it. Set by Qverse."
    )
  })

  it("Programmes — MI:3436", () => {
    expect(PROGRAMMES_PANE_TITLE).toBe("Programmes")
    expect(PROGRAMMES_PANE_PURPOSE).toBe(
      "Programmes, courses by level, coordinators and lecturer assignments."
    )
  })

  it("Academic calendar — MI:3444", () => {
    expect(CALENDAR_PANE_TITLE).toBe("Academic calendar")
    expect(CALENDAR_PANE_PURPOSE).toBe(
      "Choose who sets this school's session dates, and see or approve them."
    )
  })

  it("carries the school into the Programmes route", () => {
    expect(programmesRouteFor(41)).toBe("/platform/programmes?tenant=41")
  })

  it("all four panes say 'Open full screen ↗' the same way", () => {
    expect(SETTLEMENTS_PANE_OPEN_FULL_SCREEN).toBe("Open full screen ↗")
    expect(COLLECTION_PANE_OPEN_FULL_SCREEN).toBe(
      SETTLEMENTS_PANE_OPEN_FULL_SCREEN
    )
  })

  it("gives the six panes six different purposes", () => {
    const purposes = [
      SETTLEMENTS_PANE_PURPOSE,
      STREAMING_PANE_PURPOSE,
      FEES_CONTRACT_PANE_PURPOSE,
      COLLECTION_PANE_PURPOSE,
      PROGRAMMES_PANE_PURPOSE,
      CALENDAR_PANE_PURPOSE,
    ]

    expect(new Set(purposes).size).toBe(6)
  })
})

describe("the row", () => {
  it("draws the title and the purpose", async () => {
    await render(
      <DrawerPaneHeader title="Settlements" purpose="A purpose line." />
    )

    expect(text()).toContain("Settlements")
    expect(text()).toContain("A purpose line.")
  })

  it("draws no link when there is no route", async () => {
    // Streaming and Fees & contract. A CTA to a 404 is worse than none.
    await render(<DrawerPaneHeader title="Streaming" purpose="A purpose." />)

    expect(link()).toBeNull()
    expect(text()).not.toContain("Open full screen")
  })

  it("draws the link, to the school's own route, when there is one", async () => {
    await render(
      <DrawerPaneHeader
        title={SETTLEMENTS_PANE_TITLE}
        purpose={SETTLEMENTS_PANE_PURPOSE}
        href={settlementsRouteFor(41)}
        openLabel={SETTLEMENTS_PANE_OPEN_FULL_SCREEN}
      />
    )

    expect(link()?.getAttribute("href")).toBe("/platform/settlements?tenant=41")
    expect(text()).toContain("Open full screen ↗")
  })

  it("carries the school, so the link does not land on an empty typeahead", () => {
    expect(settlementsRouteFor(41)).toContain("tenant=41")
    expect(settlementsRouteFor(7)).toContain("tenant=7")
  })

  it("draws no link from a label alone, or a route alone", async () => {
    await render(
      <DrawerPaneHeader title="X" purpose="Y" href="/platform/settlements" />
    )

    expect(link()).toBeNull()
  })
})

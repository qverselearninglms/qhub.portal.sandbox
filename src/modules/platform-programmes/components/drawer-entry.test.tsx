// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The Programmes entry in the institution drawer's menu — S8.15.
 *
 * ITS OWN FILE because InstitutionDrawer.test.ts mocks DrawerMenu away
 * (`DrawerMenu: () => null`), so the entry cannot be exercised there. The
 * shipped precedent for asserting a menu entry from the slice that added it is
 * SettlementsTab.test.ts:1094-1110.
 *
 * Every value below survived a mutation pass with nothing asserting it, which
 * is why this file exists.
 */
vi.mock("@/modules/tickets/hooks/use-tickets", () => ({
  useTicketQueue: () => ({ data: { meta: { total: 0 } } }),
}))

import { DrawerMenu } from "@/modules/institutions/drawer/DrawerMenu"

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let asked: string[]

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  asked = []
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

async function open() {
  await act(async () => {
    root.render(
      <DrawerMenu
        tab="overview"
        onTab={(tab) => asked.push(tab)}
        tenantId={7}
      />
    )
  })
}

const row = (label: string) =>
  Array.from(host.querySelectorAll("*")).find(
    (node) => node.textContent?.trim() === label
  )

describe("the drawer's Programmes entry", () => {
  /**
   * THE ICON PATH IS BYTE-EXACT (MI menuDefs:5516). A path is exactly the kind
   * of value a reformat quietly shortens, and the drawn mortarboard has a
   * second subpath — the book under the cap — that a tidy would drop.
   */
  it("carries the drawn icon", async () => {
    await open()

    expect(host.innerHTML).toContain("M3 8l9-4 9 4-9 4zM7 10v5c3 2 7 2 10 0v-5")
  })

  it("is labelled Programmes", async () => {
    await open()

    expect(row("Programmes")).toBeTruthy()
  })

  /**
   * THE KEY IS SPELLED OUT, not the canvas's `progs` — and pressing the item
   * is the only check that touches the value the dispatch uses.
   *
   * `DrawerTab` is a string union and the drawer compares the key against it,
   * so `progs` renders a row that selects a tab nothing renders: it highlights
   * and shows an empty pane. A first version of this test read
   * `DrawerMenu.toString()` for the string, which proved nothing — ITEMS is
   * module-level, so it is not in the function's source and the assertion
   * passed under the very mutation it was written for.
   */
  it("reports the spelled-out key when pressed", async () => {
    await open()

    await act(async () => {
      row("Programmes")?.dispatchEvent(
        new MouseEvent("click", { bubbles: true })
      )
    })

    expect(asked).toEqual(["programmes"])
  })

  /**
   * AND IT SITS BETWEEN INFRASTRUCTURE AND SETTLEMENTS.
   *
   * In the canvas it sits between `stream` and `calendar`, neither of which
   * ships — so the drawn order is reconstructed from the neighbours that do,
   * and that reconstruction is a decision worth pinning. Read off the rendered
   * order rather than off index-of on the HTML, which an icon path containing
   * a neighbour's letters could confuse.
   */
  it("sits between Infrastructure and Settlements", async () => {
    await open()

    const labels = Array.from(host.querySelectorAll("button, [role='button']"))
      .map((node) => node.textContent?.trim())
      .filter((label): label is string => Boolean(label))

    const at = (label: string) => labels.indexOf(label)

    expect(at("Programmes")).toBeGreaterThan(-1)
    expect(at("Infrastructure")).toBeLessThan(at("Programmes"))
    expect(at("Programmes")).toBeLessThan(at("Settlements"))
  })
})

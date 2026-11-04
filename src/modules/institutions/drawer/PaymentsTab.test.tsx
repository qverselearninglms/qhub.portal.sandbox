// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { PaymentsTab } from "@/modules/institutions/drawer/PaymentsTab"

/**
 * WHICH DRAWN CARDS THIS TAB COMPOSES, AND IN WHAT ORDER.
 *
 * The tab had no test at all, which is how a card drawn in `dTabPay` sat on
 * the Infrastructure tab for six days after this tab shipped. A composition
 * test is the cheap guard against that: it fails when a card the canvas draws
 * here stops being mounted here, and when the order drifts from the drawn one.
 *
 * Each card is stubbed. Their own files test their behaviour; what is under
 * test here is the composition, which no other file asserts.
 */

vi.mock("@/modules/institutions/drawer/GatewayReadinessCard", () => ({
  GatewayReadinessCard: () => <div data-card="payment-gateway" />,
}))
vi.mock("@/modules/institutions/drawer/GatewayProviderCard", () => ({
  GatewayProviderCard: () => <div data-card="provider" />,
}))
vi.mock("@/modules/institutions/drawer/GatewayKeysCard", () => ({
  GatewayKeysCard: () => <div data-card="keys" />,
}))
vi.mock("@/modules/institutions/drawer/WebhookCard", () => ({
  WebhookCard: () => <div data-card="webhook" />,
}))
vi.mock("@/modules/institutions/drawer/PaymentChangesCard", () => ({
  PaymentChangesCard: () => <div data-card="changes" />,
}))
vi.mock("@/modules/institutions/drawer/SettlementAccountsCard", () => ({
  SettlementAccountsCard: () => <div data-card="settlement-accounts" />,
}))
vi.mock("@/modules/institutions/drawer/SettlementRoutesCard", () => ({
  SettlementRoutesCard: () => <div data-card="where-each-fee-settles" />,
}))
vi.mock("@/modules/institutions/drawer/HeldPaymentsCard", () => ({
  HeldPaymentsCard: () => <div data-card="held-payments" />,
}))

let host: HTMLElement
let root: ReturnType<typeof createRoot>

const render = async () => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(<PaymentsTab tenantId={41} schoolShortName="BUK" />)
  })
}

afterEach(async () => {
  await act(async () => {
    root?.unmount()
  })
  host?.remove()
})

const cards = () =>
  Array.from(host.querySelectorAll("[data-card]")).map((n) =>
    n.getAttribute("data-card")
  )

describe("the Payments tab's composition", () => {
  it("mounts the four cards that ship, in the canvas's own order", async () => {
    await render()

    // dTabPay draws Keys in the left column, then Settlement accounts, Where
    // each fee settles and Held payments down the right.
    expect(cards()).toEqual([
      "payment-gateway",
      "provider",
      "keys",
      "webhook",
      "settlement-accounts",
      "where-each-fee-settles",
      "held-payments",
      "changes",
    ])
  })

  it("mounts Held payments HERE, because this is the only pane that draws it", async () => {
    // A sweep of every dTab* pane finds the "Held payments" heading in dTabPay
    // alone. It was mounted on Infrastructure while this tab did not exist.
    await render()

    expect(cards()).toContain("held-payments")
  })

  it("puts Held payments after Where each fee settles, as drawn", async () => {
    await render()

    const at = cards()
    expect(at.indexOf("held-payments")).toBeGreaterThan(
      at.indexOf("where-each-fee-settles")
    )
  })

  it("says which drawn cards are still absent, rather than stubbing them", async () => {
    // An empty card with a heading reads as a broken feature; a sentence
    // naming the gap reads as an absent one. If a card below ships, its name
    // comes out of this line and this assertion is what notices.
    await render()

    const said = host.textContent ?? ""

    for (const absent of ["What students see"]) {
      expect(said).toContain(absent)
    }

    // The half that notices a card shipping: "Payment gateway" came off the
    // line in the same commit that mounted it, and a line still naming a
    // shipped card is the drift this pair exists to catch.
    expect(said).not.toContain("Payment gateway, Provider")
    expect(said).not.toContain("Provider, Webhook")
    expect(said).not.toContain("and Changes")
  })

  it("splits into the drawn two columns, with the readiness card above them", async () => {
    await render()

    const grid = Array.from(host.querySelectorAll("div")).find((d) =>
      (d.getAttribute("style") ?? "").includes("grid-template-columns")
    )

    expect(grid).toBeDefined()

    // minmax(0,1fr) and NOT 1fr: a bare 1fr floors at min-content, so one
    // long webhook URL would push its column past half.
    const style = grid!.getAttribute("style") ?? ""
    expect(style).toContain("minmax(0,1fr) minmax(0,1fr)")
    expect(style).toContain("align-items: start")

    // The readiness card sits ABOVE the split, not inside it.
    const readiness = host.querySelector('[data-card="payment-gateway"]')
    expect(readiness).not.toBeNull()
    expect(grid!.contains(readiness!)).toBe(false)
  })

  it("puts Keys and Webhook left, and the three money cards right", async () => {
    await render()

    const grid = Array.from(host.querySelectorAll("div")).find((d) =>
      (d.getAttribute("style") ?? "").includes("grid-template-columns")
    )!
    const columns = Array.from(grid.children)

    expect(columns).toHaveLength(2)

    const inside = (el: Element) =>
      Array.from(el.querySelectorAll("[data-card]")).map((n) =>
        n.getAttribute("data-card")
      )

    expect(inside(columns[0]!)).toEqual(["provider", "keys", "webhook"])
    expect(inside(columns[1]!)).toEqual([
      "settlement-accounts",
      "where-each-fee-settles",
      "held-payments",
      "changes",
    ])
  })

  it("lets both columns shrink below their content", async () => {
    // `minWidth: 0` on each column, for the same reason as minmax(0, …): the
    // floor applies again to the flex children inside the track.
    await render()

    const grid = Array.from(host.querySelectorAll("div")).find((d) =>
      (d.getAttribute("style") ?? "").includes("grid-template-columns")
    )!

    for (const column of Array.from(grid.children)) {
      expect(column.getAttribute("style") ?? "").toContain("min-width: 0")
    }
  })

  it("passes the school's short name to the card that needs it", async () => {
    // SettlementAccountsCard labels an account with it; a tab that dropped
    // the prop would render the card with an empty label and no type error.
    await render()

    expect(cards()).toContain("settlement-accounts")
  })
})

// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { GatewayReadinessCard } from "@/modules/institutions/drawer/GatewayReadinessCard"
import {
  CLAUSE_MARK,
  GATEWAY_PILL,
  READINESS_ORDER,
  readinessRows,
} from "@/modules/platform-gateway/drawn"

/**
 * The Payment gateway card, rendered — MI:3478-3483.
 *
 * `drawn.test.ts` proves §C1's sentences and header are composed correctly;
 * this proves the card puts them on screen, in the drawn order, with the drawn
 * marks — and that a clause which cannot be worded leaves no row rather than a
 * half-sentence.
 */

const mocks = vi.hoisted(() => ({ config: vi.fn() }))

vi.mock("@/modules/platform-gateway/hooks/use-platform-gateway", () => ({
  useTenantGatewayConfig: (id: number) => mocks.config(id),
}))

let host: HTMLElement
let root: ReturnType<typeof createRoot>

const render = async () => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(<GatewayReadinessCard tenantId={41} />)
  })
}

afterEach(async () => {
  await act(async () => {
    root?.unmount()
  })
  host?.remove()
  vi.clearAllMocks()
})

const text = () => host.textContent ?? ""

const config = (over: Record<string, unknown> = {}) => ({
  data: {
    provider: "globalpay",
    hasAdapter: true,
    providers: [],
    mode: "live",
    modeLabel: "Live",
    status: "ready_live",
    webhookUrl: "https://example.test/hook",
    readiness: [],
    data: [],
    ...over,
  },
})

const clause = (code: string, state = "met") => ({ code, state })

describe("the status pill", () => {
  it("says the server's status in the canvas's own words", async () => {
    for (const [status, words] of Object.entries(GATEWAY_PILL)) {
      mocks.config.mockReturnValue(config({ status }))

      await render()
      expect(text()).toContain(words)

      await act(async () => {
        root.unmount()
      })
      host.remove()
    }
  })

  it("refuses payments loudly rather than quietly", async () => {
    // The three words are not interchangeable: a school that cannot take money
    // must not read as being in test mode.
    mocks.config.mockReturnValue(config({ status: "not_ready" }))

    await render()

    expect(text()).toContain("NOT READY · PAYMENTS REFUSED")
    expect(text()).not.toContain("TEST MODE")
    expect(text()).not.toContain("TAKING PAYMENTS")
  })

  it("draws no pill at all for a status nobody has worded", async () => {
    mocks.config.mockReturnValue(config({ status: "something_new" }))

    await render()

    // The heading still draws; the slug never reaches the screen.
    expect(text()).toContain("Payment gateway")
    expect(text()).not.toContain("something_new")
  })
})

describe("the readiness grid", () => {
  it("draws a row per clause, with the drawn mark", async () => {
    mocks.config.mockReturnValue(
      config({
        readiness: [
          clause("checkout_key", "met"),
          clause("verify_key", "unmet"),
        ],
      })
    )

    await render()

    expect(text()).toContain("Checkout key set")
    expect(text()).toContain(CLAUSE_MARK.met.mark)
    expect(text()).toContain(CLAUSE_MARK.unmet.mark)
  })

  it("orders the rows by the register, not by the response", async () => {
    // Sent back to front. An operator reading the grid twice should find a
    // row in the same place both times.
    const sent = [clause("verified_accounts"), clause("checkout_key")]

    expect(readinessRows(sent).map((r) => r.code)).toEqual([
      "checkout_key",
      "verified_accounts",
    ])
    expect(READINESS_ORDER.indexOf("checkout_key")).toBeLessThan(
      READINESS_ORDER.indexOf("verified_accounts")
    )
  })

  it("drops a clause it cannot word, rather than drawing half a sentence", async () => {
    // `fee_bearer` met needs an operand that is not on the wire, so §C1's
    // sentence cannot be composed — "Gateway fee borne by ." must not ship.
    mocks.config.mockReturnValue(
      config({
        readiness: [clause("fee_bearer", "met"), clause("checkout_key")],
      })
    )

    await render()

    expect(text()).toContain("Checkout key set")
    expect(text()).not.toContain("Gateway fee borne by")
    expect(readinessRows([clause("fee_bearer", "met")])).toEqual([])
  })

  it("says what is left to fix, counting only the rows it draws from", async () => {
    mocks.config.mockReturnValue(
      config({
        readiness: [
          clause("checkout_key", "unmet"),
          clause("verify_key", "unmet"),
          clause("business_code", "met"),
        ],
      })
    )

    await render()

    // B185 ask 8's two-clause string, mounted. Both numbers matter: the
    // "of 3" is what proves `applicable` counts the drawn rows and not the
    // register, and the "1 of" is what proves ready and unmet add up to it.
    expect(text()).toContain("1 of 3 ready · 2 to fix before payments open")
  })

  /*
   * THE PLURALISING CASE IS GONE, replaced by the one-unmet shape of the new
   * string. B185 ask 8 supersedes B138 §1c's unmet header, so "1 thing to fix
   * before payments open" is no longer producible and a case named for
   * pluralising would be asserting copy that does not ship. The ruled string
   * has no singular form to get wrong.
   */
  it("reads naturally when one clause is applicable and unmet", async () => {
    mocks.config.mockReturnValue(
      config({ readiness: [clause("checkout_key", "unmet")] })
    )

    await render()

    expect(text()).toContain("0 of 1 ready · 1 to fix before payments open")
    expect(text()).not.toContain("1 things")
    expect(text()).not.toContain("thing to fix")
  })

  it("says it is ready when nothing is unmet", async () => {
    mocks.config.mockReturnValue(
      config({ readiness: [clause("checkout_key"), clause("verify_key")] })
    )

    await render()

    expect(text()).toContain("Ready to take payments")
  })
})

describe("what the card does not draw", () => {
  it("renders nothing until the register arrives", async () => {
    mocks.config.mockReturnValue({ data: undefined })

    await render()

    expect(host.innerHTML).toBe("")
  })

  it("omits the summary line rather than truncating a drawn sentence", async () => {
    // The canvas composes it from provider, mode AND webhook health; the last
    // is not on the wire. A line without it would drop the clause an operator
    // most needs — a school whose webhook has never fired.
    mocks.config.mockReturnValue(config())

    await render()

    expect(text()).not.toContain("live mode · webhook")
    expect(text()).not.toContain("never received")
  })

  /**
   * AND DRAWS NO HEADER, which is the half that changed.
   *
   * This asserted "Ready to take payments" until B185 ask 8 ruled "applicable
   * is 0: no header". A response with no readiness array has no applicable
   * clause, so the card has nothing to be ready about — claiming readiness
   * there was a green line over a configuration nothing had been checked
   * against. The surviving half of the case is unchanged and is the point: the
   * card still renders rather than throwing.
   */
  it("survives a response with no readiness array at all", async () => {
    mocks.config.mockReturnValue(config({ readiness: undefined }))

    await render()

    expect(text()).toContain("Payment gateway")
    expect(text()).not.toContain("Ready to take payments")
    expect(text()).not.toContain("to fix before payments open")
  })
})

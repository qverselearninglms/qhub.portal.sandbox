// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { GatewayProviderCard } from "@/modules/institutions/drawer/GatewayProviderCard"

/**
 * The Provider card, rendered — MI:3487-3496.
 *
 * The chips are a WRITE on a money path: the row they set decides which
 * adapter a checkout resolves. So the cases that matter are which providers
 * are offered, and that the card cannot offer one the server refuses.
 */

const mocks = vi.hoisted(() => ({ config: vi.fn(), mutate: vi.fn() }))

vi.mock("@/modules/platform-gateway/hooks/use-platform-gateway", () => ({
  useTenantGatewayConfig: (id: number) => mocks.config(id),
  useSetGatewayRow: () => ({ mutate: mocks.mutate, isPending: false }),
}))

let host: HTMLElement
let root: ReturnType<typeof createRoot>

const render = async () => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(<GatewayProviderCard tenantId={41} />)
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
const chips = () =>
  Array.from(host.querySelectorAll("button")).map((b) =>
    (b.textContent ?? "").trim()
  )

const config = (over: Record<string, unknown> = {}) => ({
  data: {
    provider: "globalpay",
    hasAdapter: true,
    providers: [
      { provider: "globalpay", hasAdapter: true, opensCheckouts: true },
      { provider: "paystack", hasAdapter: true, opensCheckouts: true },
      // Verify-only: registered, opens nothing, and B84 says not selectable.
      { provider: "credo", hasAdapter: true, opensCheckouts: false },
      { provider: "remita", hasAdapter: false, opensCheckouts: false },
    ],
    mode: "live",
    modeLabel: "Live",
    apiHost: "paygw.globalpay.com.ng",
    legacy: null,
    status: "ready_live",
    webhookUrl: null,
    readiness: [],
    data: [
      {
        key: "globalpay_checkout_key",
        label: "Checkout key",
        kind: "secret",
        owner: "platform",
        requiredFor: "checkout",
        set: true,
        value: null,
      },
      {
        key: "globalpay_verify_key",
        label: "Verify key",
        kind: "secret",
        owner: "institution",
        requiredFor: "verify",
        set: false,
        value: null,
      },
      {
        key: "gateway_provider",
        label: "Payment gateway",
        kind: "choice",
        owner: "platform",
        requiredFor: "nothing",
        set: true,
        value: "globalpay",
      },
    ],
    ...over,
  },
})

describe("the chips", () => {
  it("offers only providers that open checkouts", async () => {
    mocks.config.mockReturnValue(config())

    await render()

    expect(chips()).toEqual(["Global Pay", "Paystack"])
  })

  it("does NOT offer the verify-only provider", async () => {
    // B84: Credo "never opens a checkout and isn't selectable". It has an
    // adapter, so a card drawn off `hasAdapter` would have offered it — and
    // the write refuses it, so the chip would 422 on press.
    mocks.config.mockReturnValue(config())

    await render()

    expect(chips()).not.toContain("Credo")
    expect(text()).not.toContain("Credo")
  })

  it("writes the pointer row when another provider is pressed", async () => {
    mocks.config.mockReturnValue(config())

    await render()

    const paystack = Array.from(host.querySelectorAll("button")).find(
      (b) => (b.textContent ?? "").trim() === "Paystack"
    )

    await act(async () => {
      paystack?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    expect(mocks.mutate).toHaveBeenCalledTimes(1)
    expect(mocks.mutate.mock.calls[0]![0]).toEqual({
      tenantId: 41,
      key: "gateway_provider",
      payload: { value: "paystack" },
    })
  })

  it("writes nothing when the school's current provider is pressed", async () => {
    // Not a no-op for politeness: the write is audited, so a press that
    // changes nothing would put a row on the trail saying it did.
    mocks.config.mockReturnValue(config())

    await render()

    const current = Array.from(host.querySelectorAll("button")).find(
      (b) => (b.textContent ?? "").trim() === "Global Pay"
    )

    await act(async () => {
      current?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    expect(mocks.mutate).not.toHaveBeenCalled()
  })
})

describe("the field list", () => {
  it("draws a row per credential, with its tier and its owner", async () => {
    mocks.config.mockReturnValue(config())

    await render()

    expect(text()).toContain("Checkout key")
    expect(text()).toContain("Before checkout")
    expect(text()).toContain("Platform-owned · Qverse config")
    expect(text()).toContain("Verify key")
    expect(text()).toContain("Before verify")
    expect(text()).toContain("Institution-owned · this school")
  })

  it("leaves the pointer row out of its own field list", async () => {
    // `gateway_provider` is `required_for: nothing` — it is this card's
    // control, not one of its fields.
    mocks.config.mockReturnValue(config())

    await render()

    expect(text()).not.toContain("Payment gateway")
  })

  it("heads the list with the school's provider", async () => {
    mocks.config.mockReturnValue(config())

    await render()

    expect(text()).toContain("Global Pay fields")
  })
})

describe("the verify-only legacy block", () => {
  it("appears for a school with Credo history, and says why Credo is absent", async () => {
    mocks.config.mockReturnValue(
      config({
        legacy: { credo: { payments: 1284, last: "2026-08-14T10:00:00Z" } },
      })
    )

    await render()

    expect(text()).toContain("VERIFY-ONLY")
    expect(text()).toContain("1,284 past Credo payments")
    expect(text()).toContain("it can't be selected.")
  })

  it("is absent for a school that never used Credo", async () => {
    mocks.config.mockReturnValue(config({ legacy: null }))

    await render()

    expect(text()).not.toContain("VERIFY-ONLY")
    expect(text()).not.toContain("Credo")
  })
})

describe("the API host row", () => {
  it("states the address a charge actually reaches", async () => {
    mocks.config.mockReturnValue(config())

    await render()

    expect(text()).toContain("API host")
    expect(text()).toContain("paygw.globalpay.com.ng")
  })

  it("draws the em dash when there is no adapter to ask", async () => {
    // Null rather than a guess from the provider's name: the address is the
    // adapter's to own, and a wrong one sends an operator to the wrong
    // dashboard looking for a payment.
    mocks.config.mockReturnValue(config({ apiHost: null, hasAdapter: false }))

    await render()

    expect(text()).toContain("API host")
    expect(text()).toContain("—")
  })

  it("never composes a host from the provider slug", async () => {
    mocks.config.mockReturnValue(config({ apiHost: null }))

    await render()

    expect(text()).not.toContain("globalpay.com")
  })
})

describe("the drawn prose", () => {
  it("carries the subtitle and the footer", async () => {
    mocks.config.mockReturnValue(config())

    await render()

    expect(text()).toContain("money settles to the school, never to Qverse")
    expect(text()).toContain("Qverse never takes money it can't verify.")
  })

  it("renders nothing before the read lands", async () => {
    mocks.config.mockReturnValue({ data: undefined })

    await render()

    expect(host.innerHTML).toBe("")
  })
})

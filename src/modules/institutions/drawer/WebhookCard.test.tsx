// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { WebhookCard } from "@/modules/institutions/drawer/WebhookCard"
import { WEBHOOK_NO_TEST_MODE } from "@/modules/platform-gateway/drawn"

/**
 * The Webhook card, rendered — MI:3505-3510.
 *
 * The URL is the thing worth guarding: an operator pastes it into a gateway's
 * dashboard, and a wrong one leaves a school whose payments never confirm.
 * Two surfaces in this repo compose a webhook path and they disagree, so these
 * cases pin that this card renders the SERVER's string and builds nothing.
 */

const mocks = vi.hoisted(() => ({ config: vi.fn() }))

vi.mock("@/modules/platform-gateway/hooks/use-platform-gateway", () => ({
  useTenantGatewayConfig: (id: number) => mocks.config(id),
}))

let host: HTMLElement
let root: ReturnType<typeof createRoot>
let written: string[]

const render = async () => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root.render(<WebhookCard tenantId={41} />)
  })
}

beforeEach(() => {
  written = []
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: (t: string) => {
        written.push(t)

        return Promise.resolve()
      },
    },
  })
})

afterEach(async () => {
  await act(async () => {
    root?.unmount()
  })
  host?.remove()
  vi.clearAllMocks()
})

const text = () => host.textContent ?? ""
const copyBtn = () =>
  Array.from(host.querySelectorAll("button")).find(
    (b) => (b.textContent ?? "").trim() === "Copy"
  )

const config = (over: Record<string, unknown> = {}) => ({
  data: {
    provider: "globalpay",
    hasAdapter: true,
    providers: [],
    mode: "live",
    modeLabel: "Live",
    status: "ready_live",
    webhookUrl: "https://buk.qhub.test/api/webhooks/globalpay",
    readiness: [],
    data: [],
    ...over,
  },
})

describe("the URL", () => {
  it("renders the server's string exactly, composing nothing", async () => {
    mocks.config.mockReturnValue(config())

    await render()

    expect(text()).toContain("https://buk.qhub.test/api/webhooks/globalpay")
  })

  it("does not drop the provider segment the server appended", async () => {
    // The discriminating case. A client-composed path would be the bare
    // `/api/webhooks` the SecretsCard builds, and Global Pay's deliveries
    // would go to a route that does not handle them.
    mocks.config.mockReturnValue(config())

    await render()

    expect(text()).toContain("/globalpay")
  })

  it("copies that same string to the clipboard", async () => {
    mocks.config.mockReturnValue(config())

    await render()
    await act(async () => {
      copyBtn()?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    expect(written).toEqual(["https://buk.qhub.test/api/webhooks/globalpay"])
  })

  it("offers no Copy, and no URL, before the school has a domain", async () => {
    mocks.config.mockReturnValue(config({ webhookUrl: null }))

    await render()

    expect(copyBtn()).toBeUndefined()
    expect(text()).toContain("—")
    expect(text()).not.toContain("http")
  })

  it("survives a browser that refuses the clipboard", async () => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: () => Promise.reject(new Error("denied")),
      },
    })
    mocks.config.mockReturnValue(config())

    await render()
    await act(async () => {
      copyBtn()?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })

    // The URL is still on screen to select by hand, and nothing threw.
    expect(text()).toContain("https://buk.qhub.test/api/webhooks/globalpay")
  })
})

describe("the sub-line", () => {
  it("names the provider the operator must register with", async () => {
    mocks.config.mockReturnValue(config())

    await render()

    expect(text()).toContain(
      "Register this URL with Global Pay — one route for every provider."
    )
  })

  it("says why Global Pay has no test charge", async () => {
    mocks.config.mockReturnValue(config())

    await render()

    expect(text()).toContain(WEBHOOK_NO_TEST_MODE.trim())
  })

  it("withholds that sentence for a provider it is not true of", async () => {
    mocks.config.mockReturnValue(config({ provider: "paystack" }))

    await render()

    expect(text()).toContain("Register this URL with Paystack")
    expect(text()).not.toContain("no test mode yet")
  })

  it("falls through to the drawn generic for a provider with no name", async () => {
    // "the school's gateway", which is what the canvas reaches for here —
    // NOT the slug, because this sentence is one an operator acts on.
    mocks.config.mockReturnValue(config({ provider: "" }))

    await render()

    expect(text()).toContain("Register this URL with the school's gateway")
  })
})

describe("what the card does not draw", () => {
  it("renders nothing before the read lands", async () => {
    mocks.config.mockReturnValue({ data: undefined })

    await render()

    expect(host.innerHTML).toBe("")
  })

  it("offers no Send test event, because no endpoint exists", async () => {
    // Drawn, and absent on purpose: the handler a real test event would
    // exercise is the one that credits a payment, so it needs a dry-run
    // design rather than a button. A control that 404s is worse than none.
    mocks.config.mockReturnValue(config())

    await render()

    expect(text()).not.toContain("Send test event")
  })
})

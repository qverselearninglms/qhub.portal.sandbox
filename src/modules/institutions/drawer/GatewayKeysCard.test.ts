import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The gateway card replaces a surface that was reporting the wrong thing: the
 * one credentials screen in the console writes the legacy CREDO key set and
 * calls that "payments fully configured", while new checkouts run on Global
 * Pay, whose keys had no screen at all. An operator could read a green line on
 * a school that could not take a payment.
 *
 * Two cases carry the weight:
 *
 *  - A PROVIDER THAT DOES NOT OPEN CHECKOUTS SAYS SO. That is the sentence the
 *    old card could not say, and it is asserted against its opposite, because
 *    a card that never says it looks identical to one pointed at a working
 *    provider.
 *  - AN INSTITUTION-OWNED KEY IS LISTED AND NOT EDITABLE. PUT
 *    /gateway-config/{key} answers 422 INSTITUTION_OWNED_KEY for those, so an
 *    input here would be the surface offering what the API takes away.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), put: vi.fn() },
}))

vi.mock("@/lib/api-error", () => ({
  envelopeMessage: (_error: unknown, fallback: string) => fallback,
}))

let answer: unknown

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: answer }),
  useMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

const config = (over: Record<string, unknown> = {}) => ({
  provider: "globalpay",
  hasAdapter: true,
  mode: "live",
  descriptors: [
    {
      key: "globalpay_public_key",
      group: "globalpay",
      label: "Public key",
      kind: "public",
      owner: "platform",
      mode: "live",
    },
  ],
  credentials: {},
  providers: [
    { provider: "globalpay", hasAdapter: true, opensCheckouts: true },
  ],
  ...over,
})

async function render(state: unknown): Promise<string> {
  answer = state
  const { GatewayKeysCard } = await import("./GatewayKeysCard")

  return renderToStaticMarkup(createElement(GatewayKeysCard, { tenantId: 7 }))
}

describe("the gateway keys card", () => {
  it("says when the provider opens new checkouts", async () => {
    const html = await render(config())

    expect(html).toContain("New checkouts open on this provider")
    expect(html).not.toContain("does not open new checkouts")
  })

  /**
   * The sentence the old card could not say. Credo is kept only so historical
   * payments verify; a school pointed at it takes no new money, and calling
   * that configured is the bug this card exists to end.
   */
  it("warns when the provider takes no new money", async () => {
    const html = await render(
      config({
        provider: "credo",
        providers: [
          { provider: "credo", hasAdapter: true, opensCheckouts: false },
        ],
      })
    )

    expect(html).toContain("does not open new checkouts")
    expect(html).toContain("existing payments still verify")
  })

  it("shows whether each key is set, never its value", async () => {
    const unset = await render(config())
    expect(unset).toContain("Not set")

    const set = await render(
      config({
        credentials: { globalpay_public_key: { key: "globalpay_public_key" } },
      })
    )
    expect(set).toContain("Set")
    expect(set).toContain("Replace it")
  })

  /**
   * `globalpay_merchant_id` is the school's own merchant account. The server
   * answers 422 INSTITUTION_OWNED_KEY, so offering an input would be the
   * surface promising something the API refuses.
   */
  it("lists an institution-owned key without offering to write it", async () => {
    const html = await render(
      config({
        descriptors: [
          {
            key: "globalpay_merchant_id",
            group: "globalpay",
            label: "Merchant ID",
            kind: "identifier",
            owner: "institution",
            mode: "live",
          },
        ],
      })
    )

    expect(html).toContain("Merchant ID")
    expect(html).toContain("The school owns this one")
    expect(html).not.toContain("Enter it")
    expect(html).not.toContain("Replace it")
  })

  /** And a platform-owned key DOES get the input — the discriminating half. */
  it("offers an input for a key the platform may write", async () => {
    const html = await render(config())

    expect(html).toContain("Enter it")
    expect(html).not.toContain("The school owns this one")
  })

  it("renders nothing until the read answers", async () => {
    expect(await render(undefined)).toBe("")
  })
})

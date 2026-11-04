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

/**
 * THE FIXTURE IS THE ENDPOINT'S REAL PAYLOAD, AND IT DID NOT USED TO BE.
 *
 * This fixture previously carried `descriptors: [...]` and a separate
 * `credentials: {}` map, with `group` and `mode` on each row. The endpoint
 * returns none of that. `TenantGatewayConfigService::describe()` answers
 * `{ provider, hasAdapter, providers, mode, modeLabel, status, webhookUrl,
 * readiness, data }` with the credential rows under `data`, each shaped
 * `{ key, label, kind, owner, requiredFor, set, value }`.
 *
 * So the card read `data.descriptors.map` on a payload with no `descriptors`
 * key and white-screened the whole Payments tab in production — and THIS TEST
 * PASSED THROUGHOUT, because it fed the card the same invented shape the card
 * expected. The type did not catch it either: the type declared `descriptors`,
 * so tsc was asserting the lie rather than checking it.
 *
 * That is the failure worth remembering: a fixture written from the same
 * assumption as the code cannot discriminate. Verified by calling describe()
 * against a real tenant, not by reading the service.
 */
const config = (over: Record<string, unknown> = {}) => ({
  provider: "globalpay",
  hasAdapter: true,
  mode: "live",
  data: [
    /*
     * THE REAL DECLARATION, which is not what this said.
     *
     * `GatewayKeys.php:594-601` declares `globalpay_public_key` with
     * `'owner' => self::OWNER_INSTITUTION`, and the endpoint projects the
     * declaration raw. This fixture said `owner: "platform"` — a value the
     * endpoint never answers for this key — so the card's ownership gate was
     * being exercised against a payload that could not exist, and the one row
     * the gate got WRONG never reached it.
     *
     * Same failure as the `descriptors` lie above, and from the same cause: a
     * fixture written from the code's assumption cannot discriminate.
     */
    {
      key: "globalpay_public_key",
      label: "Public key (sent as apiKey)",
      kind: "public",
      owner: "institution",
      platformWritten: true,
      requiredFor: "checkout",
      set: false,
      value: null,
    },
  ],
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
  /**
   * THE CASE THAT WOULD HAVE CAUGHT THE PRODUCTION CRASH.
   *
   * A payload with no credential rows at all — which is what the card was
   * effectively handed, because it was reading a key the endpoint never sends.
   * Rendering must survive it. Asserted by rendering rather than by checking a
   * guard exists, because the guard is not the point: not white-screening the
   * Payments tab is.
   *
   * AND THE PAIR MATTERS. The next case renders the SAME card WITH rows and
   * asserts a row is drawn — so this one cannot pass by the card having quietly
   * stopped rendering rows altogether, which is the other way to never crash.
   */
  it("renders when the payload carries no credential rows", async () => {
    const { data: _omitted, ...withoutRows } = config()

    const html = await render(withoutRows)

    // The card still draws, and its provider line is still there.
    expect(html).toContain("globalpay")
    expect(html).toContain("New checkouts open on this provider")
  })

  it("draws a credential row when the payload has one", async () => {
    const html = await render(config())

    expect(html).toContain("Public key")
    expect(html).toContain("globalpay_public_key")
  })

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
        // `set` is the ROW's own fact now. There is no credentials map to
        // cross-reference, which is one fewer shape to get wrong.
        data: [
          {
            key: "globalpay_public_key",
            label: "Public key",
            kind: "public",
            owner: "platform",
            requiredFor: "checkout",
            set: true,
            value: null,
          },
        ],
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
        data: [
          {
            key: "globalpay_merchant_id",
            label: "Merchant ID",
            kind: "identifier",
            owner: "institution",
            platformWritten: false,
            requiredFor: "checkout",
            set: false,
            value: null,
          },
        ],
      })
    )

    expect(html).toContain("Merchant ID")
    expect(html).toContain("The school owns this one")
    expect(html).not.toContain("Enter it")
    expect(html).not.toContain("Replace it")
  })

  /**
   * ===================================================================
   * THE ROW THAT MAKES `owner` UNSAFE AS A WRITABILITY TEST
   * ===================================================================
   * `globalpay_public_key` is declared OWNER_INSTITUTION and is the
   * platform's to write: it is the AES key a Global Pay webhook delivery is
   * decrypted with, so `GatewayKeys::isPlatformWritten()` admits it and
   * `accepts()` takes the write. The school cannot write it either — its
   * generic CRUD is refused the row by
   * `SettingController::refuseWhatAuthenticatesADelivery` — so a console that
   * withholds the input leaves the row writable from nowhere at all.
   *
   * The card graded its inputs off `owner` and did exactly that, for four of
   * Global Pay's five rows. `platform-gateway/schemas/index.test.ts:115-134`
   * had named this hazard in as many words since the second provider landed:
   * "A console grading its Edit buttons off this field would disable the one
   * Global Pay row it can actually write."
   *
   * THIS IS THE DISCRIMINATING PAIR WITH THE CASE ABOVE: both rows carry
   * `owner: "institution"`, and only `platformWritten` differs. A pair that
   * varied the owner too would pass against the old gate.
   */
  it("offers an input for an institution-owned row the platform writes", async () => {
    const html = await render(config())

    expect(html).toContain("Public key (sent as apiKey)")
    expect(html).toContain("Enter it")
    expect(html).not.toContain("The school owns this one")
  })

  /**
   * AND IT FALLS BACK TO `owner` FOR AN API THAT PREDATES THE FIELD, which is
   * wrong for one row out of fourteen rather than for all of them — the state
   * this card was in. Asserted so the fallback is a decision rather than an
   * accident of `?? undefined`.
   */
  it("falls back to the ownership when writability is not served", async () => {
    const withoutTheField = await render(
      config({
        data: [
          {
            key: "globalpay_base_url",
            label: "Base URL",
            kind: "identifier",
            owner: "platform",
            requiredFor: "checkout",
            set: false,
            value: null,
          },
        ],
      })
    )

    expect(withoutTheField).toContain("Enter it")
    expect(withoutTheField).not.toContain("The school owns this one")
  })

  it("renders nothing until the read answers", async () => {
    expect(await render(undefined)).toBe("")
  })
})

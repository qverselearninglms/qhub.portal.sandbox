import { describe, expect, it } from "vitest"

import {
  CLAUSE_STATES,
  GATEWAY_STATUSES,
  gatewayConfigSchema,
  gatewayRowSchema,
  readinessClauseSchema,
  setGatewayRowSchema,
} from "@/modules/platform-gateway/schemas"

/** A Global Pay school with its checkout open. */
const CARD = {
  provider: "globalpay",
  hasAdapter: true,
  providers: [
    { provider: "globalpay", hasAdapter: true, opensCheckouts: true },
    { provider: "credo", hasAdapter: true, opensCheckouts: true },
  ],
  mode: "live",
  modeLabel: "Live",
  apiHost: null,
  status: "ready_live",
  webhookUrl: "https://pay.kasu.edu.ng/api/v1/webhooks/globalpay",
  readiness: [
    {
      code: "checkout_key",
      sentenceKey: "gateway.readiness.checkout_key",
      owner: "platform",
      blocks: "checkout",
      state: "met",
      key: "globalpay_public_key",
    },
  ],
  data: [
    {
      key: "globalpay_public_key",
      label: "Public key (sent as apiKey)",
      kind: "public",
      owner: "institution",
      requiredFor: "checkout",
      set: true,
      value: "a".repeat(64),
    },
  ],
}

describe("the gateway card as the console reads it", () => {
  it("parses a configured Global Pay school", () => {
    const parsed = gatewayConfigSchema.parse(CARD)

    expect(parsed.status).toBe("ready_live")
    expect(parsed.providers).toHaveLength(2)
  })

  /**
   * `describe()` asks the registry for a mode only behind `hasAdapter`
   * (TenantGatewayConfigService:670), so a provider with no adapter answers
   * null for both — and that guard is what a latent 500 sits behind.
   */
  it("accepts a provider with no adapter and so no mode", () => {
    const parsed = gatewayConfigSchema.parse({
      ...CARD,
      hasAdapter: false,
      mode: null,
      modeLabel: null,
      apiHost: null,
      status: "not_ready",
    })

    expect(parsed.mode).toBeNull()
    expect(parsed.modeLabel).toBeNull()
  })

  it("accepts a school with no webhook address", () => {
    // Null when the school has no custom domain: the service refuses to
    // substitute the primary one, because a gateway is given that URL once
    // and left on it for years.
    expect(
      gatewayConfigSchema.parse({ ...CARD, webhookUrl: null }).webhookUrl
    ).toBeNull()
  })

  it("keeps a field the server adds that this schema does not name", () => {
    const parsed = gatewayConfigSchema.parse({ ...CARD, settlement: { ok: 1 } })

    expect(parsed).toHaveProperty("settlement")
  })

  it("refuses a card with no provider at all", () => {
    const { provider, ...rest } = CARD

    expect(provider).toBe("globalpay")
    expect(() => gatewayConfigSchema.parse(rest)).toThrow()
  })
})

describe("a configurable row", () => {
  it("reads a secret back as set with no value", () => {
    const parsed = gatewayRowSchema.parse({
      key: "globalpay_secret_key",
      label: "Secret key",
      kind: "secret",
      owner: "institution",
      requiredFor: "verify",
      set: true,
      value: null,
    })

    // `set` is how a surface tells "no value" from "a value it may not see".
    expect(parsed.set).toBe(true)
    expect(parsed.value).toBeNull()
  })

  /**
   * THE ROW THAT MAKES `owner` UNSAFE AS A WRITABILITY TEST.
   *
   * `globalpay_public_key` is declared institution-owned and is the
   * platform's to write, because it is the AES key a Global Pay delivery is
   * decrypted with. A console grading its Edit buttons off this field would
   * disable the one Global Pay row it can actually write.
   */
  it("carries an institution owner on a row the platform writes", () => {
    const parsed = gatewayRowSchema.parse({
      key: "globalpay_public_key",
      label: "Public key (sent as apiKey)",
      kind: "public",
      owner: "institution",
      requiredFor: "checkout",
      set: false,
      value: null,
    })

    expect(parsed.owner).toBe("institution")
  })
})

describe("a readiness clause", () => {
  it("carries an address for its copy and never the copy", () => {
    // GatewayReadiness:288-296 — "two fields that must agree are two chances
    // to disagree". There is no copy behind these addresses in either repo,
    // which is why no checklist renders from this register yet.
    const parsed = readinessClauseSchema.parse(CARD.readiness[0])

    /*
     * CAMELCASE, because that is what the console's endpoint sends —
     * `TenantGatewayConfigService.php:920` maps the server register's
     * `sentence_key` to `sentenceKey` on the way out. The fixture and the
     * schema agreed with each other and with neither the wire nor B144 §C1's
     * card, which reads this field for every one of its eleven rows.
     */
    expect(parsed.sentenceKey).toBe("gateway.readiness.checkout_key")
    expect(parsed).not.toHaveProperty("sentence")
    expect(parsed).not.toHaveProperty("text")
  })

  it("accepts a clause backed by no settings row", () => {
    const parsed = readinessClauseSchema.parse({
      ...CARD.readiness[0],
      code: "webhook_address",
      key: null,
      owner: "ops",
    })

    expect(parsed.key).toBeNull()
  })

  /**
   * FOUR STATES, NOT TWO. The canvas's checklist has a tick and a cross and
   * no third mark; `not_applicable` and `pending_slice` are both real.
   */
  it("knows the two states the canvas cannot draw", () => {
    expect(CLAUSE_STATES).toContain("not_applicable")
    expect(CLAUSE_STATES).toContain("pending_slice")
    expect(CLAUSE_STATES).toHaveLength(4)
  })
})

describe("the three statuses", () => {
  it("are the server's own lowercase values", () => {
    // `GatewayReadiness::compose` can only answer these three, and they are
    // LOWERCASE — unlike FeeOwnership, which this estate serves uppercase.
    // Which casing applies is a per-enum fact, not a rule.
    expect([...GATEWAY_STATUSES]).toEqual([
      "not_ready",
      "ready_test",
      "ready_live",
    ])

    for (const status of GATEWAY_STATUSES) {
      expect(status).toBe(status.toLowerCase())
    }
  })
})

describe("setting a row", () => {
  it("sends the value and nothing else", () => {
    expect(setGatewayRowSchema.parse({ value: "abc" })).toEqual({
      value: "abc",
    })
  })

  it("refuses an empty value rather than sending it", () => {
    // The server's validator would refuse it too; refusing here means the
    // request is never made and the operator is not told "Conflict".
    expect(() => setGatewayRowSchema.parse({ value: "" })).toThrow()
  })
})

describe("a provider's bearer flag — B186", () => {
  const provider = (over: Record<string, unknown> = {}) =>
    gatewayConfigSchema.parse({
      ...CARD,
      providers: [
        {
          provider: "globalpay",
          hasAdapter: true,
          opensCheckouts: true,
          ...over,
        },
      ],
    }).providers[0]

  it("keeps the server's answer when the server sends one", () => {
    expect(provider({ bearerRecordable: false })?.bearerRecordable).toBe(false)
    expect(provider({ bearerRecordable: true })?.bearerRecordable).toBe(true)
  })

  it("reads an older API's silence as `true`, which is the fail-safe direction", () => {
    /*
     * THE DIRECTION IS THE WHOLE DECISION, and this is the case that pins it.
     * B186's predicate is `hasAdapter && opensCheckouts && !bearerRecordable`.
     * Absent parsed as `undefined` or `false` makes that term TRUE, so a
     * console deployed against an API older than the flag draws EVERY
     * connected, selectable provider disabled — Global Pay included, at every
     * school — under a reason line saying nothing can be chosen.
     *
     * `true` instead reproduces exactly today's behaviour on an older API:
     * the chips stay selectable and the pointer write's own 422 remains the
     * only refusal. The harm is asymmetric, so the default follows the
     * smaller one.
     */
    const said = provider()

    expect(said?.bearerRecordable).toBe(true)
    expect(said?.bearerRecordable).not.toBe(false)
    expect(said?.bearerRecordable).not.toBeUndefined()
  })

  it("does not make the flag required, so an older API still renders the card", () => {
    // Required would turn a missing flag into a missing page: the whole parse
    // throws and the operator gets no card at all rather than a card with one
    // chip state out of date.
    expect(() =>
      gatewayConfigSchema.parse({
        ...CARD,
        providers: [
          { provider: "globalpay", hasAdapter: true, opensCheckouts: true },
        ],
      })
    ).not.toThrow()
  })
})

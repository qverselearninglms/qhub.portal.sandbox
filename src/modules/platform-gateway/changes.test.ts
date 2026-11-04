import { describe, expect, it } from "vitest"

import {
  accountLabel,
  changeSaid,
  WORDED_ACTIONS,
  type ChangeAccount,
  type PaymentChange,
} from "@/modules/platform-gateway/changes"

/**
 * `pgAudit`'s four sentences, quoted from `gateway.js`.
 *
 * Each is asserted whole rather than by fragment: these are drawn sentences
 * and a paraphrase is the failure this file exists to catch.
 */

const ACC: ChangeAccount[] = [
  {
    id: 7,
    bankName: "Zenith",
    accountNumberMasked: "******4821",
    addedBy: "A. Rivera",
  },
  { id: 9, bankName: "GTBank", accountNumberMasked: "******1055" },
]

const row = (over: Partial<PaymentChange>): PaymentChange => ({
  id: 1,
  action: "TENANT_GATEWAY_CONFIG_SET",
  actor: "C. Agu",
  at: "2026-11-04T09:30:00Z",
  entityId: null,
  newValues: null,
  oldValues: null,
  ...over,
})

const said = (over: Partial<PaymentChange>, provider = "globalpay") =>
  changeSaid(row(over), { short: "BUK", provider, accounts: ACC })

describe("the account label (gateway.js's L4)", () => {
  it("is the bank and the last four, with four bullets", () => {
    expect(accountLabel(ACC[0])).toBe("Zenith ••••4821")
  })

  it("answers nothing for an account the card cannot find", () => {
    // "verified ••••" names nothing, and a sentence about money moving to an
    // account the operator cannot identify is worse than no sentence.
    expect(accountLabel(undefined)).toBeNull()
    expect(
      accountLabel({ id: 1, bankName: "X", accountNumberMasked: null })
    ).toBeNull()
  })
})

describe("a gateway credential", () => {
  it("says it was SET, naming the provider and the key", () => {
    expect(
      said({
        newValues: { key: "globalpay_secret_key" },
        entityId: "globalpay_secret_key",
      })
    ).toBe("C. Agu set Global Pay's globalpay_secret_key for BUK.")
  })

  it("says it was REMOVED when the service recorded it cleared", () => {
    // `[cleared]` on the values is the only statement of which of the two
    // happened — the row carries no verb of its own.
    expect(
      said({
        entityId: "credo_base_url",
        oldValues: { key: "credo_base_url", value: "[cleared]" },
        newValues: { key: "credo_base_url", value: "[cleared]" },
      })
    ).toBe("C. Agu removed Global Pay's credo_base_url for BUK.")
  })

  it("names the school's own provider, not a fixed one", () => {
    expect(said({ newValues: { key: "k" } }, "paystack")).toBe(
      "C. Agu set Paystack's k for BUK."
    )
  })

  it("answers nothing when the row names no key", () => {
    expect(said({ newValues: {}, entityId: null })).toBeNull()
  })
})

describe("fee routing", () => {
  it("names one destination when there is one", () => {
    expect(
      said({
        action: "TENANT_SETTLEMENT_ROUTING_SET",
        entityId: "tuition",
        newValues: {
          category: "tuition",
          routes: [{ accountId: 7, percent: 100 }],
        },
      })
    ).toBe("C. Agu routed BUK's tuition fees to Zenith ••••4821.")
  })

  it("is a different sentence for a split, with each percentage", () => {
    expect(
      said({
        action: "TENANT_SETTLEMENT_ROUTING_SET",
        entityId: "tuition",
        newValues: {
          category: "tuition",
          routes: [
            { accountId: 7, percent: 70 },
            { accountId: 9, percent: 30 },
          ],
        },
      })
    ).toBe(
      "C. Agu split BUK's tuition fees: 70% to Zenith ••••4821, 30% to GTBank ••••1055."
    )
  })

  it("answers nothing when an account in the split cannot be named", () => {
    // Half a split — "70% to Zenith ••••4821, 30% to" — is worse than none.
    expect(
      said({
        action: "TENANT_SETTLEMENT_ROUTING_SET",
        entityId: "tuition",
        newValues: {
          category: "tuition",
          routes: [
            { accountId: 7, percent: 70 },
            { accountId: 404, percent: 30 },
          ],
        },
      })
    ).toBeNull()
  })

  it("answers nothing for a routing row with no routes", () => {
    expect(
      said({
        action: "TENANT_SETTLEMENT_ROUTING_SET",
        entityId: "tuition",
        newValues: { category: "tuition", routes: [] },
      })
    ).toBeNull()
  })
})

describe("verifying an account", () => {
  it("names the account, the school and who added it", () => {
    expect(
      said({ action: "TENANT_SETTLEMENT_ACCOUNT_VERIFIED", entityId: "7" })
    ).toBe("C. Agu verified Zenith ••••4821 for BUK (added by A. Rivera).")
  })

  it("falls back to the canvas's words when the adder is not recorded", () => {
    // The wire carries `verifiedByName` and not the adder, so this is the
    // sentence that ships today. The four-eyes point is the reason the clause
    // stays rather than being dropped.
    expect(
      said({ action: "TENANT_SETTLEMENT_ACCOUNT_VERIFIED", entityId: "9" })
    ).toBe(
      "C. Agu verified GTBank ••••1055 for BUK (added by another operator)."
    )
  })
})

describe("the four actions, and the three with no words", () => {
  it("words exactly the actions pgAudit draws", () => {
    expect([...WORDED_ACTIONS].sort()).toEqual(
      [
        "TENANT_GATEWAY_CONFIG_SET",
        "TENANT_SETTLEMENT_ACCOUNT_VERIFIED",
        "TENANT_SETTLEMENT_ROUTING_SET",
      ].sort()
    )
  })

  it("answers nothing for a logged action nobody has worded", () => {
    // An account added, one removed, the terms set, a held payment refunded.
    // The card drops these rather than inventing operator copy.
    for (const action of [
      "TENANT_SETTLEMENT_ACCOUNT_ADDED",
      "TENANT_SETTLEMENT_ACCOUNT_REMOVED",
      "TENANT_SETTLEMENT_TERMS_SET",
      "TENANT_HELD_PAYMENT_REFUNDED",
    ]) {
      expect(said({ action, entityId: "7" }), action).toBeNull()
    }
  })

  it("answers nothing for an action it has never heard of", () => {
    expect(said({ action: "SOMETHING_NEW" })).toBeNull()
  })
})

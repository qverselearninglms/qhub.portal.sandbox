import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  CLAUSE_MARK,
  GATEWAY_PILL,
  GATEWAY_PILL_TONE,
  READINESS_ORDER,
  READINESS_READY,
  READINESS_REMEDY,
  READINESS_SENTENCES,
  readinessHead,
  readinessSaid,
  PROVIDER_FOOTER,
  PROVIDER_SUBTITLE,
  fieldOwner,
  fieldTier,
  fieldsHead,
  SPLIT_FEE_ACCOUNT_NOTE,
  hasSplit,
  splitNote,
  legacyNote,
  notAvailableYetNote,
  GATEWAY_FEE_BPS,
  GATEWAY_FEE_CAP_MINOR,
  gatewayFeeTerms,
  studentsSee,
  bearerUnselectableNote,
  chipDisabledTone,
  chipTone,
  chipsRefusedForBearer,
} from "@/modules/platform-gateway/drawn"
import {
  CLAUSE_STATES,
  GATEWAY_STATUSES,
} from "@/modules/platform-gateway/schemas"

/**
 * B144 §C1 — the gateway readiness register's copy.
 *
 * `GatewayReadiness` carries a `sentence_key` and no sentence, by design
 * (:87: "NOTHING HERE WRITES COPY"), and there was no copy behind those keys
 * anywhere in either repo. This suite is what pins the copy that fills them,
 * and what pins the three rows that still cannot be filled.
 */

/** A clause as the console's envelope sends one. */
const clause = (code: string, state: string) => ({ code, state })

/** §C1's own table, transcribed — the eleven codes in the server's order. */
const ELEVEN = [
  "provider_supported",
  "checkout_key",
  "business_code",
  "fee_bearer",
  "payment_channels",
  "return_url",
  "verify_key",
  "webhook_address",
  "live_keys",
  "settlement_routing",
  "verified_accounts",
]

describe("the eleven keys", () => {
  /**
   * ASSERTED AGAINST THE API'S OWN REGISTER, not just against §C1's table.
   *
   * §C1 says "the eleven REAL gateway keys, in server order", and the thing
   * that makes it true is `GatewayReadiness::REGISTER`. The portal cannot
   * import PHP, so the fixture above is §C1's table and this test reads the
   * API's constants out of the sibling checkout — which is where the two
   * agreeing or disagreeing actually shows.
   *
   * It SKIPS rather than fails when the checkout is absent, because a
   * contributor with only this repo cloned has not broken anything.
   */
  it("matches the API's register, in its order", () => {
    const register = path.resolve(
      process.cwd(),
      "../qhub_backend_api/app/Modules/Fee/Support/GatewayReadiness.php"
    )

    let php: string

    try {
      php = readFileSync(register, "utf8")
    } catch {
      return
    }

    const codes = [
      ...php.matchAll(/public const CLAUSE_[A-Z_]+ = '([a-z_]+)';/gu),
    ].map((m) => m[1])

    expect(codes).toEqual(ELEVEN)
  })

  it("keeps §C1's order, and sends each one somewhere", () => {
    expect(READINESS_ORDER).toEqual(ELEVEN)
    expect(Object.keys(READINESS_REMEDY)).toEqual(ELEVEN)

    for (const code of ELEVEN) {
      expect(READINESS_REMEDY[code]).not.toBe("")
    }
  })

  /**
   * THE TWO §C1 MOVED OUT are not in the server's register either, which is
   * what "re-paired to the eleven REAL keys" means: they were in the canvas's
   * own `checks()` list, and B141 §2 already lists them on the go-live
   * checklist.
   */
  it("carries neither of the two §C1 moved to go-live", () => {
    expect(READINESS_REMEDY.bursary_contact).toBeUndefined()
    expect(READINESS_REMEDY.contract).toBeUndefined()
    expect(READINESS_SENTENCES.bursary_contact).toBeUndefined()
    expect(READINESS_SENTENCES.contract).toBeUndefined()
  })
})

describe("the seven sentences that need nothing but the clause", () => {
  it("words each met and unmet pair exactly as §C1 words it", () => {
    expect(READINESS_SENTENCES).toEqual({
      checkout_key: { met: "Checkout key set", unmet: "Checkout key not set" },
      business_code: {
        met: "Business code set",
        unmet:
          "Business code not set — it's on Global Pay's merchant welcome email",
      },
      return_url: {
        met: "Return address set",
        unmet: "Return address not set",
      },
      verify_key: { met: "Verify key set", unmet: "Verify key not set" },
      webhook_address: {
        met: "Webhook address registered with Global Pay",
        unmet:
          "Webhook address not registered — copy it into Global Pay's dashboard",
      },
      live_keys: { met: "Live keys set", unmet: "Still on test keys" },
      verified_accounts: {
        met: "A verified settlement account",
        unmet:
          "No verified settlement account — add one and have a second person verify it",
      },
    })
  })

  it("picks met or unmet by the clause's state", () => {
    expect(readinessSaid(clause("live_keys", "met"))).toBe("Live keys set")
    expect(readinessSaid(clause("live_keys", "unmet"))).toBe(
      "Still on test keys"
    )
  })

  /**
   * THE SERVER HAS TWO OTHER STATES and §C1 words neither.
   * `pending_slice` means "nothing has established this clause", which is not
   * the same claim as either met or unmet — a card that spelled it as one
   * would be asserting a setup state nobody measured.
   */
  it("says nothing for not_applicable or pending_slice", () => {
    expect(readinessSaid(clause("live_keys", "not_applicable"))).toBeNull()
    expect(readinessSaid(clause("live_keys", "pending_slice"))).toBeNull()
  })

  it("says nothing for a code outside the eleven", () => {
    expect(readinessSaid(clause("bursary_contact", "unmet"))).toBeNull()
  })
})

describe("provider_supported, whose sentence names one provider", () => {
  /**
   * §C1 WORDS THIS ROW'S MET HALF AS A LITERAL — "Global Pay chosen" — AND
   * THE CLAUSE IT LABELS IS PROVIDER-AGNOSTIC.
   *
   * The server answers `$declares ? MET : UNMET`
   * (`GatewayReadiness.php:657`), and `GatewayKeys::DECLARATIONS` carries a
   * `credo` entry, so `declaresKeys('credo')` is true and a Credo-pointed
   * school answers MET. A literal lift would have told that school's operator
   * that Global Pay was chosen — the wrong processor, to the one person whose
   * job is to know which it is.
   *
   * This test exists because the literal WAS shipped, in the first version of
   * this file, and nothing here caught it: the sentence was right against
   * §C1's words and wrong against the clause's meaning.
   */
  it("says §C1's sentence only where the pointer agrees with it", () => {
    expect(
      readinessSaid(clause("provider_supported", "met"), {
        provider: "globalpay",
      })
    ).toBe("Global Pay chosen")
  })

  it("says nothing rather than naming a provider Design has not worded", () => {
    expect(
      readinessSaid(clause("provider_supported", "met"), { provider: "credo" })
    ).toBeNull()
    expect(readinessSaid(clause("provider_supported", "met"))).toBeNull()
  })

  /**
   * THE UNMET HALF IS UNAFFECTED. §C1 words it as advice — "— choose Global
   * Pay" — which is true whatever the pointer currently holds, so it needs no
   * operand and ships for every provider.
   */
  it("gives the same advice when no processor is chosen", () => {
    expect(readinessSaid(clause("provider_supported", "unmet"))).toBe(
      "No payment processor chosen — choose Global Pay"
    )
    expect(
      readinessSaid(clause("provider_supported", "unmet"), {
        provider: "credo",
      })
    ).toBe("No payment processor chosen — choose Global Pay")
  })
})

describe("the three that interpolate what the wire does not carry", () => {
  /**
   * THE UNMET HALF OF EACH IS PLAIN, and ships. It is only the met sentence
   * of two of them, and the unmet sentence of the third, that needs an
   * operand — which is why these three are not simply absent.
   */
  it("ships every half that needs no operand", () => {
    expect(readinessSaid(clause("fee_bearer", "unmet"))).toBe(
      "Gateway fee payer not chosen"
    )
    expect(readinessSaid(clause("payment_channels", "unmet"))).toBe(
      "No payment method switched on — students would have no way to pay"
    )
    expect(readinessSaid(clause("settlement_routing", "met"))).toBe(
      "Every fee category is routed"
    )
  })

  it("composes each one when it is handed its operand", () => {
    expect(
      readinessSaid(clause("fee_bearer", "met"), { feeBearer: "school" })
    ).toBe("Gateway fee borne by the school")
    expect(
      readinessSaid(clause("fee_bearer", "met"), { feeBearer: "qverse" })
    ).toBe("Gateway fee borne by Qverse")

    expect(
      readinessSaid(clause("payment_channels", "met"), {
        channels: ["card", "transfer", "USSD"],
      })
    ).toBe("Payment methods on: card · transfer · USSD")

    expect(
      readinessSaid(clause("settlement_routing", "unmet"), {
        unroutedCategories: 3,
      })
    ).toBe("3 fee categories aren't routed to an account")
  })

  /** The canvas's own pluralisation (`gateway.js:89`), which §C1 does not restate. */
  it("uses the canvas's singular for one unrouted category", () => {
    expect(
      readinessSaid(clause("settlement_routing", "unmet"), {
        unroutedCategories: 1,
      })
    ).toBe("1 fee category isn't routed to an account")
  })

  /**
   * NULL, NOT A HALF-SENTENCE — the point of the whole file.
   *
   * The clause schema records what this prevents: a type promised a `string`
   * where the runtime held `undefined`, and "every row of B144 §C1's
   * eleven-key readiness card would have rendered a blank sentence with both
   * halves of the code looking well-formed". "Gateway fee borne by ." on a
   * readiness card is worse than a row that is visibly not there, because the
   * card's whole job is to be believed about what is set up.
   */
  it("answers null rather than a sentence with a hole in it", () => {
    expect(readinessSaid(clause("fee_bearer", "met"))).toBeNull()
    expect(readinessSaid(clause("payment_channels", "met"))).toBeNull()
    expect(
      readinessSaid(clause("payment_channels", "met"), { channels: [] })
    ).toBeNull()
    expect(readinessSaid(clause("settlement_routing", "unmet"))).toBeNull()
    expect(
      readinessSaid(clause("settlement_routing", "unmet"), {
        unroutedCategories: 0,
      })
    ).toBeNull()
  })
})

describe("§C1's header, as B185 ask 8 rules it", () => {
  /*
   * THE PLURALISING VERSION IS GONE, and the rename is the point: B185 ask 8
   * supersedes B138 §1c's header for the unmet state, so "1 thing to fix
   * before payments open" is no longer a string this module can produce. A
   * method name left as "pluralises them" over the new assertion would read
   * as though the old copy still shipped.
   */
  it("says how many are ready and how many are left", () => {
    expect(
      readinessHead([clause("live_keys", "unmet"), clause("verify_key", "met")])
    ).toBe("1 of 2 ready · 1 to fix before payments open")

    expect(
      readinessHead([
        clause("live_keys", "unmet"),
        clause("verify_key", "unmet"),
        clause("return_url", "unmet"),
      ])
    ).toBe("0 of 3 ready · 3 to fix before payments open")
  })

  it("says so when there is nothing to fix", () => {
    expect(readinessHead([clause("live_keys", "met")])).toBe(
      "Ready to take payments"
    )
  })

  /*
   * AN EMPTY CARD IS NOT A READY ONE. This asserted READINESS_READY until
   * B185 ask 8 ruled "applicable is 0: no header" — a school with no
   * applicable clause has not been found ready, there is nothing to be ready
   * about, and the card drops the element rather than claiming it.
   */
  it("draws no header at all when nothing is applicable", () => {
    expect(readinessHead([])).toBe("")

    expect(
      readinessHead([
        clause("live_keys", "not_applicable"),
        clause("verified_accounts", "not_applicable"),
      ])
    ).toBe("")
  })

  /*
   * `pending_slice` IS ON THE READY SIDE, so the two numbers add up to the
   * total. Counting it as neither would print a total with a gap in it and
   * send an operator hunting for a row the card cannot show them. B138 §1c
   * stands: it never turns the header red.
   */
  it("keeps n + unmet equal to applicable when a clause is pending", () => {
    expect(
      readinessHead([
        clause("live_keys", "unmet"),
        clause("verify_key", "pending_slice"),
        clause("return_url", "met"),
        clause("verified_accounts", "not_applicable"),
      ])
    ).toBe("2 of 3 ready · 1 to fix before payments open")
  })

  /**
   * "FROM THIS SET ONLY" IS THE OPERATIVE CLAUSE, and this is the assertion
   * that holds it. The register grows, and `GatewayReadiness::compose()` folds
   * go-live blockers in as well — a header that counted those would send an
   * operator looking for a row the card does not draw.
   */
  it("counts nothing outside the eleven", () => {
    expect(
      readinessHead([
        clause("bursary_contact", "unmet"),
        clause("contract", "unmet"),
        clause("live_keys", "met"),
      ])
    ).toBe(READINESS_READY)
  })

  /** Only `unmet` counts: a pending clause has not been established either way. */
  it("counts neither not_applicable nor pending_slice", () => {
    expect(
      readinessHead([
        clause("live_keys", "pending_slice"),
        clause("verified_accounts", "not_applicable"),
      ])
    ).toBe(READINESS_READY)
  })
})

describe("the two vocabularies the card pairs", () => {
  it("has a mark for every state the server can send", () => {
    // CLAUSE_MARK maps the wire's names onto the canvas's four marks. A state
    // added to the schema and not here drops its rows silently — the card
    // would simply draw fewer than the register holds, which is the one
    // failure mode of `readinessRows`'s null-drops-the-row rule.
    for (const state of CLAUSE_STATES) {
      expect(CLAUSE_MARK[state], `no mark for "${state}"`).toBeDefined()
    }

    expect(Object.keys(CLAUSE_MARK).sort()).toEqual([...CLAUSE_STATES].sort())
  })

  it("has a pill and a tone for every status the server can send", () => {
    for (const status of GATEWAY_STATUSES) {
      expect(GATEWAY_PILL[status], `no pill for "${status}"`).toBeDefined()
      expect(GATEWAY_PILL_TONE[status], `no tone for "${status}"`).toBeDefined()
    }

    expect(Object.keys(GATEWAY_PILL).sort()).toEqual(
      [...GATEWAY_STATUSES].sort()
    )
  })

  it("gives the three statuses three different words and three different inks", () => {
    // A table that mapped two statuses onto one pill would pass the coverage
    // assertions above and still tell an operator that a school refusing
    // payments was live.
    const words = GATEWAY_STATUSES.map((s) => GATEWAY_PILL[s])
    const inks = GATEWAY_STATUSES.map((s) => GATEWAY_PILL_TONE[s].ink)

    expect(new Set(words).size).toBe(GATEWAY_STATUSES.length)
    expect(new Set(inks).size).toBe(GATEWAY_STATUSES.length)
  })

  it("marks met and unmet differently, in mark AND in tone", () => {
    expect(CLAUSE_MARK.met.mark).not.toBe(CLAUSE_MARK.unmet.mark)
    expect(CLAUSE_MARK.met.tone).not.toBe(CLAUSE_MARK.unmet.tone)
  })
})

describe("the Provider card's field tiers", () => {
  it("names the two tiers the canvas draws, each in its own ink", () => {
    expect(fieldTier("checkout")).toEqual({
      label: "Before checkout",
      ink: "var(--series2)",
    })
    expect(fieldTier("verify")).toEqual({
      label: "Before verify",
      ink: "var(--warn)",
    })
  })

  it("gives the two tiers different inks, so the badge is readable as a pair", () => {
    expect(fieldTier("checkout")!.ink).not.toBe(fieldTier("verify")!.ink)
  })

  it("answers nothing for a row required for nothing", () => {
    // `nothing` is what the POINTER row carries, and the pointer is the card's
    // own control rather than one of its fields. A third badge would be
    // invented, so the row is dropped instead.
    expect(fieldTier("nothing")).toBeNull()
    expect(fieldTier("something_new")).toBeNull()
  })

  it("says who writes each row, in the canvas's own words", () => {
    expect(fieldOwner("platform")).toBe("Platform-owned · Qverse config")
    expect(fieldOwner("institution")).toBe("Institution-owned · this school")
  })

  it("treats an owner it does not know as the school's, not the platform's", () => {
    // The conservative direction: a row this console is not sure it owns must
    // not be labelled as Qverse config, which would tell an operator to go
    // and change something that is not theirs.
    expect(fieldOwner("whoever")).toBe("Institution-owned · this school")
  })
})

describe("the Provider card's heading and its drawn prose", () => {
  it("names the school's provider", () => {
    expect(fieldsHead("globalpay")).toBe("Global Pay fields")
    expect(fieldsHead("paystack")).toBe("Paystack fields")
  })

  it("falls through to the generic, NOT to the slug", () => {
    // A heading is not a sentence an operator acts on, and "nonesuch fields"
    // would read as a bug rather than as a provider nobody has named.
    expect(fieldsHead("nonesuch")).toBe("Gateway fields")
    expect(fieldsHead(null)).toBe("Gateway fields")
    expect(fieldsHead("")).toBe("Gateway fields")
  })

  it("carries the drawn subtitle and footer verbatim", () => {
    expect(PROVIDER_SUBTITLE).toBe(
      "The school's own merchant account — money settles to the school, never to Qverse"
    )
    expect(PROVIDER_FOOTER).toBe(
      "A checkout opens only when both tiers are complete — Qverse never takes money it can't verify."
    )
  })
})

describe("the split warning on 'Where each fee settles' (MI:3534)", () => {
  const cat = (n: number) => ({ routes: Array.from({ length: n }, () => ({})) })

  it("fires only when a category reaches more than one account", () => {
    expect(hasSplit([cat(1), cat(1)])).toBe(false)
    expect(hasSplit([cat(1), cat(2)])).toBe(true)
    expect(hasSplit([])).toBe(false)
    expect(hasSplit([cat(0)])).toBe(false)
  })

  it("says the split is COMPUTED and not executed, naming the provider", () => {
    const said = splitNote("globalpay")

    expect(said).toBe(
      "Global Pay settles each payment to one account — it has no split or sub-account API that Qverse can call. So the split is computed, not executed: the full payment settles to the first account listed, Qverse works out every other account's share per payment, and the settlement report lists what the bursary must transfer on. Nothing moves automatically."
    )
  })

  it("warns that nothing moves automatically, which is the operative clause", () => {
    // Without it an operator reads a 70/30 split as an instruction to the
    // gateway and expects money in an account that never receives any.
    expect(splitNote("paystack")).toContain("computed, not executed")
    expect(splitNote("paystack")).toContain("Nothing moves automatically.")
    expect(splitNote("paystack")).toContain("Paystack settles each payment")
  })

  it("still says it for a provider it cannot name", () => {
    expect(splitNote(null)).toContain("This gateway settles each payment")
    expect(splitNote("")).toContain("This gateway settles each payment")
  })

  it("explains why every other share is exact", () => {
    expect(SPLIT_FEE_ACCOUNT_NOTE).toBe(
      "Shares are computed on the full amount the student paid. The gateway's charge isn't divided — it all comes off the account picked here, so every other share is exact."
    )
  })
})

describe("the verify-only legacy block (MI:3491)", () => {
  const day = (iso: string) => (iso === "" ? "" : "14 Aug 2026")

  it("says what Credo still verifies, with the count grouped", () => {
    expect(
      legacyNote(
        { credo: { payments: 1284, last: "2026-08-14T10:00:00Z" } },
        day
      )
    ).toBe(
      "Credo · legacy — verifies this school's 1,284 past Credo payments (last 14 Aug 2026). No new checkout opens through it; it can't be selected."
    )
  })

  it("says it opens no checkout and cannot be selected", () => {
    // The operative half: B84 made Credo verify-only, and this is where an
    // operator is told why its chip is absent from the picker above.
    const said = legacyNote({ credo: { payments: 3, last: null } }, day)!

    expect(said).toContain("No new checkout opens through it")
    expect(said).toContain("it can't be selected.")
  })

  it("drops the parenthesis rather than printing '(last )'", () => {
    const said = legacyNote({ credo: { payments: 3, last: null } }, day)!

    expect(said).not.toContain("(last")
    expect(said).toContain("3 past Credo payments.")
  })

  it("says nothing at all for a school that never used Credo", () => {
    // `pgLegacyOn` gates the whole block on this, so a school with no Credo
    // history is not told about a gateway it never had.
    expect(legacyNote(null, day)).toBeNull()
    expect(legacyNote({ credo: null }, day)).toBeNull()
    expect(legacyNote({}, day)).toBeNull()
    expect(legacyNote({ credo: { payments: 0, last: null } }, day)).toBeNull()
  })
})

describe("the 'Not available yet' line — B170 §11", () => {
  /*
   * THE SERVER'S OWN CATALOGUE, in `PaymentGatewayRegistry::PROVIDERS` order:
   * credo, paystack, flutterwave, remita, interswitch, transactpay, globalpay.
   * Written out in full rather than trimmed to the interesting rows, because
   * both the ORDER and Credo's presence are what the assertions below turn on.
   *
   * TRANSACTPAY'S TWO BOOLEANS ARE THE ONES THAT MOVED. This fixture claimed
   * to mirror the server and said `hasAdapter: false` for TransactPay until
   * 2026-11-20, which was true when B170 §11 was drawn and stopped being true
   * when B164 registered the adapter: `ADAPTERS` maps it to
   * `TransactPayGatewayClient`, whose `opensCheckouts()` returns true
   * (`TransactPayGatewayClient.php:209-212`). Nothing failed, because a pure
   * composer accepts any booleans it is handed — a fixture that ASSERTS it is
   * the server's catalogue is the only thing that can go stale here, and it
   * did. So §11's four-name sentence is now history: the live card names
   * three, and TransactPay is a chip.
   */
  const catalogue = [
    { provider: "credo", hasAdapter: true, opensCheckouts: false },
    { provider: "paystack", hasAdapter: true, opensCheckouts: true },
    { provider: "flutterwave", hasAdapter: false, opensCheckouts: false },
    { provider: "remita", hasAdapter: false, opensCheckouts: false },
    { provider: "interswitch", hasAdapter: false, opensCheckouts: false },
    { provider: "transactpay", hasAdapter: true, opensCheckouts: true },
    { provider: "globalpay", hasAdapter: true, opensCheckouts: true },
  ]

  it("names today's waiting providers in §11's sentence, to the byte", () => {
    /*
     * §11's SENTENCE, NOT §11'S PROVIDER LIST. The frame, the separator and
     * the trailing clause are the ruling's to the byte; which names go in it
     * is the server's answer, and the server's answer changed when
     * TransactPay's adapter shipped. Asserting the ruling's four names here
     * would be asserting the estate of the day it was written.
     */
    expect(notAvailableYetNote(catalogue)).toBe(
      "Not available yet: Flutterwave · Remita · Interswitch. Each one appears here once Qverse connects it."
    )
  })

  it("leaves Credo off the line although it opens no checkout", () => {
    /*
     * THE ONE ASSERTION THAT CATCHES THE WRONG PREDICATE. Credo answers
     * `opensCheckouts: false`, so a line composed from `!opensCheckouts` —
     * the predicate the chips immediately above this line use, and therefore
     * the one a reader reaches for — would read "Credo · Flutterwave · …".
     * §11: "Credo is unchanged: its own VERIFY-ONLY legacy block, never on
     * this line."
     *
     * Asserted as the EXACT value, not just `not.toContain("Credo")`: a
     * one-sided assertion also passes when the composer collapses to null or
     * to the empty string, which is a different bug that would hide this one.
     */
    const said = notAvailableYetNote(catalogue)

    expect(said).toBe(
      "Not available yet: Flutterwave · Remita · Interswitch. Each one appears here once Qverse connects it."
    )
    expect(said).not.toContain("Credo")
  })

  it("keeps the catalogue's order rather than sorting", () => {
    /*
     * DISCRIMINATING BECAUSE THE TWO ORDERS DIFFER. Alphabetically the three
     * are Flutterwave · Interswitch · Remita; in the catalogue they are
     * Flutterwave · Remita · Interswitch. Interswitch and Remita swap, so a
     * `.sort()` creeping in fails here instead of passing by coincidence —
     * and the pair that discriminates is still present now that TransactPay
     * has left the line, which is what this test needed re-checking for.
     */
    expect(notAvailableYetNote(catalogue)).toContain(
      "Flutterwave · Remita · Interswitch"
    )
    expect(notAvailableYetNote(catalogue)).not.toContain(
      "Flutterwave · Interswitch · Remita"
    )
  })

  it("reads the input's order, not a hardcoded one", () => {
    // Reversed input, so the output must reverse too. Without this, a
    // composer that happened to emit the four in a fixed order would pass
    // every assertion above.
    const reversed = [...catalogue].reverse()

    expect(notAvailableYetNote(reversed)).toBe(
      "Not available yet: Interswitch · Remita · Flutterwave. Each one appears here once Qverse connects it."
    )
  })

  it("hides when every provider has an adapter", () => {
    // §11: "The line hides when the list is empty." The state the estate
    // reaches once the last three adapters ship — at which point this line
    // must disappear rather than read "Not available yet: ." with nothing in
    // it. TransactPay's adapter was the fourth of those to land.
    const allWired = catalogue.map((entry) => ({ ...entry, hasAdapter: true }))

    expect(notAvailableYetNote(allWired)).toBeNull()
  })

  it("hides for an absent or empty provider list", () => {
    // The read is in flight, or the server served none: the card must draw
    // nothing rather than a sentence with an empty list in it.
    expect(notAvailableYetNote(null)).toBeNull()
    expect(notAvailableYetNote(undefined)).toBeNull()
    expect(notAvailableYetNote([])).toBeNull()
  })

  it("names a slug Design has not named yet by its slug", () => {
    // `providerName`'s own fall-through, exercised here because this line is
    // the first surface that lists providers the drawn name map may not
    // carry. A readable slug beats a guessed capitalisation.
    // No `opensCheckouts` key: the parameter type does not admit one, which
    // is the type-level half of the predicate argument — this composer
    // CANNOT read the boolean the chips use, so the two can never converge
    // by a careless edit.
    expect(
      notAvailableYetNote([{ provider: "newgateway", hasAdapter: false }])
    ).toBe(
      "Not available yet: newgateway. Each one appears here once Qverse connects it."
    )
  })
})

describe("the reason line for a connected provider that cannot be chosen — B186", () => {
  /*
   * THE ESTATE AS IT WAS — AND, SINCE 2026-11-21, A CONSTRUCTED STATE.
   * `PaymentGatewayRegistry::PROVIDERS` order, `ADAPTERS` for `hasAdapter`,
   * each client's `opensCheckouts()`, and `GatewayChargePayer::
   * RECORDS_THE_BEARER` for `bearerRecordable` — which held Credo and Global
   * Pay when this was written and holds FOUR providers since the payer-bears
   * ruling (credo, paystack, transactpay, globalpay).
   *
   * So the `false` on Paystack and TransactPay below is no longer read off
   * the server. This line's live set is EMPTY and every case in this describe
   * constructs a provider in B186's dormant state. B190 rules the state stays
   * drawn and stays tested, so do NOT align these rows with production — that
   * deletes the only coverage it has. The guard keeping the live set empty is
   * the API's
   * `WhoBoreTheGatewayChargeTest::test_nothing_a_school_can_pay_through_is_unremittable`.
   *
   * Credo is the row worth reading twice: its bearer IS recordable — it is
   * the provider `credo_bearer` exists for — and it is still not a chip,
   * because it opens no checkout. So it must appear on neither this line nor
   * the chip row, and it is what makes the conjunction's second term
   * observable.
   */
  const catalogue = [
    {
      provider: "credo",
      hasAdapter: true,
      opensCheckouts: false,
      bearerRecordable: true,
    },
    {
      provider: "paystack",
      hasAdapter: true,
      opensCheckouts: true,
      bearerRecordable: false,
    },
    {
      provider: "flutterwave",
      hasAdapter: false,
      opensCheckouts: false,
      bearerRecordable: false,
    },
    {
      provider: "remita",
      hasAdapter: false,
      opensCheckouts: false,
      bearerRecordable: false,
    },
    {
      provider: "interswitch",
      hasAdapter: false,
      opensCheckouts: false,
      bearerRecordable: false,
    },
    {
      provider: "transactpay",
      hasAdapter: true,
      opensCheckouts: true,
      bearerRecordable: false,
    },
    {
      provider: "globalpay",
      hasAdapter: true,
      opensCheckouts: true,
      bearerRecordable: true,
    },
  ]

  it("is B186's plural sentence, to the byte, for today's estate", () => {
    expect(bearerUnselectableNote(catalogue)).toBe(
      "Paystack and TransactPay are connected, but can't be selected until Qverse records who bears their charge."
    )
  })

  it("names only the two, and names them in the card's order", () => {
    // By exact value and not `toContain`: the list IS the claim, and a
    // containment assertion also passes for a composer that names all five
    // providers with no recordable bearer.
    expect(chipsRefusedForBearer(catalogue)).toEqual([
      "paystack",
      "transactpay",
    ])
  })

  it("leaves the adapter-less providers to the other line", () => {
    /*
     * THE ASSERTION THAT CATCHES `!bearerRecordable` ON ITS OWN. Flutterwave,
     * Remita and Interswitch all answer `bearerRecordable: false`, so a
     * predicate that dropped `hasAdapter` would name five providers here and
     * print "Flutterwave, Interswitch, ... are connected" about three
     * gateways Qverse has not connected — while B170 §11's line goes on
     * naming them as waiting. Both lines would then be true of nothing.
     */
    const said = bearerUnselectableNote(catalogue)

    expect(said).toBe(
      "Paystack and TransactPay are connected, but can't be selected until Qverse records who bears their charge."
    )
    expect(said).not.toContain("Flutterwave")
    expect(said).not.toContain("Remita")
    expect(said).not.toContain("Interswitch")
  })

  it("ignores `opensCheckouts` on a provider with no adapter", () => {
    /*
     * THE CASE THAT MAKES `hasAdapter` OBSERVABLE, and it exists because the
     * first attempt did not: dropping that term from the conjunction passed
     * all sixty-one cases in this file.
     *
     * The reason is a SERVER INVARIANT, not an oversight in the ruling.
     * `checkoutProviders()` iterates the adapter map and asks each class
     * `opensCheckouts()`, so a provider with no adapter can never answer
     * `opensCheckouts: true` — which makes B186's first term redundant
     * against every payload the estate can currently produce, and makes a
     * fixture built from the real catalogue unable to tell the two predicates
     * apart.
     *
     * So the payload below is INCOHERENT ON PURPOSE. It is not a state the
     * server can reach; it is the state the ruled term guards against, and
     * the only input under which the term changes the answer. Keeping the
     * term is the right call even so: the alternative is editing Design's
     * predicate down to what today's server happens to make necessary, and
     * then the line starts naming unconnected gateways the first time
     * anything serves the two flags independently — with nothing failing when
     * it stopped being true.
     */
    expect(
      bearerUnselectableNote([
        {
          provider: "flutterwave",
          hasAdapter: false,
          opensCheckouts: true,
          bearerRecordable: false,
        },
      ])
    ).toBeNull()

    expect(
      chipsRefusedForBearer([
        {
          provider: "flutterwave",
          hasAdapter: false,
          opensCheckouts: true,
          bearerRecordable: false,
        },
      ])
    ).toEqual([])
  })

  it("leaves a verify-only provider off the line even with no recordable bearer", () => {
    /*
     * THE ASSERTION THAT CATCHES A DROPPED `opensCheckouts`. Nothing is
     * "refused" that was never offered: a verify-only provider has no chip,
     * so saying it "can't be selected until Qverse records who bears its
     * charge" names a restriction that is not the reason it is absent. Credo
     * itself cannot show this — its bearer IS recordable — so the case uses
     * a verify-only provider that answers false, which is the shape a second
     * legacy gateway would arrive in.
     */
    expect(
      bearerUnselectableNote([
        {
          provider: "credo",
          hasAdapter: true,
          opensCheckouts: false,
          bearerRecordable: false,
        },
      ])
    ).toBeNull()
  })

  it("uses the singular sentence, with `is` and `its`, for one provider", () => {
    // Three words move between the two sentences, not one: the verb and the
    // possessive. A plural template with a pluralised noun says neither.
    expect(
      bearerUnselectableNote([
        {
          provider: "paystack",
          hasAdapter: true,
          opensCheckouts: true,
          bearerRecordable: false,
        },
      ])
    ).toBe(
      "Paystack is connected, but can't be selected until Qverse records who bears its charge."
    )
  })

  it("joins three with commas and a final `and`, without an Oxford comma", () => {
    // B186: "{Provider list} joins with \", \" and a final \" and \"."
    expect(
      bearerUnselectableNote([
        {
          provider: "paystack",
          hasAdapter: true,
          opensCheckouts: true,
          bearerRecordable: false,
        },
        {
          provider: "transactpay",
          hasAdapter: true,
          opensCheckouts: true,
          bearerRecordable: false,
        },
        {
          provider: "globalpay",
          hasAdapter: true,
          opensCheckouts: true,
          bearerRecordable: false,
        },
      ])
    ).toBe(
      "Paystack, TransactPay and Global Pay are connected, but can't be selected until Qverse records who bears their charge."
    )
  })

  it("reads the input's order rather than a fixed one", () => {
    // Reversed input must reverse the names, or a composer that happened to
    // emit them in registry order would pass every case above.
    const reversed = [...catalogue].reverse()

    expect(bearerUnselectableNote(reversed)).toBe(
      "TransactPay and Paystack are connected, but can't be selected until Qverse records who bears their charge."
    )
  })

  it("hides once every connected provider's bearer can be recorded", () => {
    // The state the estate reaches when B185 ask 12 §1 is answered: the line
    // disappears and the chips turn interactive with no redraw.
    const answered = catalogue.map((entry) => ({
      ...entry,
      bearerRecordable: true,
    }))

    expect(bearerUnselectableNote(answered)).toBeNull()
    expect(chipsRefusedForBearer(answered)).toEqual([])
  })

  it("hides for an absent or empty provider list", () => {
    expect(bearerUnselectableNote(null)).toBeNull()
    expect(bearerUnselectableNote(undefined)).toBeNull()
    expect(bearerUnselectableNote([])).toBeNull()
  })

  it("names a slug Design has not named yet by its slug", () => {
    expect(
      bearerUnselectableNote([
        {
          provider: "newgateway",
          hasAdapter: true,
          opensCheckouts: true,
          bearerRecordable: false,
        },
      ])
    ).toBe(
      "newgateway is connected, but can't be selected until Qverse records who bears its charge."
    )
  })
})

describe("the disabled chip's tone — B186", () => {
  it("is the unselected chip with `--txt4` text", () => {
    /*
     * ASSERTED AGAINST `chipTone(false)` AND NOT AGAINST FOUR LITERALS. B186
     * says the disabled chip "uses the selectable geometry with `--txt4` text
     * and `--panel` fill", so the claim under test is a RELATION between the
     * two tones: everything the unselected chip sets, except the text. Four
     * literals here would pass just as happily if the disabled chip stopped
     * tracking the unselected one.
     */
    const off = chipTone(false)

    expect(chipDisabledTone()).toEqual({ ...off, color: "var(--txt4)" })
    expect(chipDisabledTone().color).not.toBe(off.color)
  })

  it("fills with `--panel`, which is the ruled fill and the unselected one", () => {
    expect(chipDisabledTone().background).toBe("var(--panel)")
  })

  it("is never the selected chip's tone", () => {
    // A disabled chip that read as chosen would say the school IS pointed at
    // a provider the pointer write refuses to store.
    expect(chipDisabledTone()).not.toEqual(chipTone(true))
  })
})

/* ------------------------- B183 §10 · What students see (B187 final) ----- */

/**
 * The card's six ruled branches, each asserted WHOLE and as a TRIPLE.
 *
 * Every expectation is a complete sentence written out, never assembled from
 * the composer's own parts: a fixture built out of the thing under test agrees
 * with the bug. Each is transcribed from the ruling that worded it — B183 §10,
 * B184 asks 8/10/11, B185 asks 3/4/5/6, B187 asks 1/3 — and the citation sits
 * on the case so a reader can check it without finding the bundle.
 *
 * The triple matters: B187 gave the link a per-branch table and the sixth
 * state its own ink, so a case that checked only the body would pass a build
 * that put the link on the wrong branch.
 */

/** Every operand the composer reads, with the common case as the default. */
const seeState = (over: Partial<Parameters<typeof studentsSee>[0]> = {}) => ({
  provider: "credo",
  credoBearer: "1",
  settlementBearer: "school",
  shortName: "EBSU",
  ...over,
})

describe("the gateway fee's one constant pair", () => {
  /**
   * PINNED ACROSS THE REPOS, not just declared here.
   *
   * B184 ask 9 exported this pair so there would be one place for a rate
   * change to land. That only helps if the place agrees with the API that
   * prices the money — a frontend 1.5% against a backend 2% is two true-looking
   * surfaces and one wrong invoice. Skips rather than fails when the sibling
   * checkout is absent, as the register case above does.
   */
  it("matches FeeGatewayFee's own constants", () => {
    const support = path.resolve(
      process.cwd(),
      "../qhub_backend_api/app/Modules/Fee/Support/FeeGatewayFee.php"
    )

    let php: string

    try {
      php = readFileSync(support, "utf8")
    } catch {
      return
    }

    const bps = /public const BPS = (\d+);/u.exec(php)
    const cap = /public const CAP_MINOR = (\d+);/u.exec(php)

    expect(bps?.[1]).toBe(String(GATEWAY_FEE_BPS))
    expect(cap?.[1]).toBe(String(GATEWAY_FEE_CAP_MINOR))
  })

  it("words B185 ask 5's pair as the numbers, formatted at render", () => {
    expect(gatewayFeeTerms()).toBe("1.5%, capped at ₦2,000")
  })

  it("reproduces the string SettlementTermsCard already pins", () => {
    // SettlementTermsCard.test.ts:216 pins "Gateway fee (1.5%, capped at
    // ₦2,000) borne by" byte-exact. Adopting the pair must not move it.
    expect(`Gateway fee (${gatewayFeeTerms()}) borne by`).toBe(
      "Gateway fee (1.5%, capped at ₦2,000) borne by"
    )
  })

  it("drops a trailing zero rather than reading 2.0%", () => {
    expect(gatewayFeeTerms(200, 500000)).toBe("2%, capped at ₦5,000")
  })

  it("keeps a second decimal where the rate has one", () => {
    expect(gatewayFeeTerms(125, 200000)).toBe("1.25%, capped at ₦2,000")
  })
})

describe("what students see · branch 5, a non-Credo provider", () => {
  /** B185 ask 3's third bullet, with B187 ask 1's "no link" for this row. */
  it("words ask 3's sentence for each provider ask 3 names", () => {
    for (const [slug, name] of [
      ["globalpay", "Global Pay"],
      ["paystack", "Paystack"],
      ["transactpay", "TransactPay"],
    ]) {
      expect(studentsSee(seeState({ provider: slug }))).toEqual({
        body:
          `Students pay the invoice amount. Whether ${name}'s charge is ` +
          "added at checkout or deducted at settlement depends on the " +
          "merchant account. Each line on the monthly statement says which.",
        link: null,
        tone: "muted",
      })
    }
  })

  /**
   * THE TRAP THIS CASE EXISTS FOR.
   *
   * `bearerRecordable` is served per provider and looks exactly like this
   * branch's predicate. It is not: `GatewayChargePayer::RECORDS_THE_BEARER`
   * held `[credo, globalpay]` when this was written and holds four providers
   * since the payer-bears ruling, so the flag is TRUE for Global Pay,
   * Paystack and TransactPay — while ask 3 puts all three inside this branch
   * by name. The trap has WIDENED, not closed. A composer keyed on the flag
   * would send Global Pay looking for a `credo_bearer` row it has no
   * declaration for, and would word the fee-deducted sentence at a school
   * whose students may be paying the charge on top.
   */
  it("keys on the provider and not on the served bearerRecordable flag", () => {
    const copy = studentsSee(
      seeState({ provider: "globalpay", credoBearer: "1" })
    )

    expect(copy?.body).toContain("depends on the merchant account")
    expect(copy?.body).not.toContain("deducted at settlement and borne by")
  })

  it("calls a provider Design has not named 'the gateway'", () => {
    /*
     * NOT the slug, and no longer silence either.
     *
     * An earlier version pinned "Whether monnify's charge is added at
     * checkout", which put a word Design never worded inside ruled copy — and
     * because the case pinned it, the test and the code agreed while both
     * diverged from ask 3. We then rendered nothing and asked. B188 ruled the
     * fallback: "the gateway", "a single possessive and true for any
     * provider".
     */
    expect(studentsSee(seeState({ provider: "monnify" }))?.body).toBe(
      "Students pay the invoice amount. Whether the gateway's charge is " +
        "added at checkout or deducted at settlement depends on the merchant " +
        "account. Each line on the monthly statement says which."
    )

    expect(studentsSee(seeState({ provider: "monnify" }))?.body).not.toContain(
      "monnify"
    )
  })

  it("still words every provider Design HAS named", () => {
    // The other half: a guard this tight would also silence the real estate
    // if it were keyed on the wrong map. All six selectable names must word.
    for (const slug of [
      "globalpay",
      "paystack",
      "flutterwave",
      "remita",
      "interswitch",
      "transactpay",
    ]) {
      expect(studentsSee(seeState({ provider: slug }))?.body).toContain(
        "depends on the merchant account"
      )
    }
  })

  it("says nothing at all for a school that has chosen no provider", () => {
    // Branch 5's sentence interpolates a gateway name and there is none;
    // "Whether 's charge is added" is not a sentence. The empty string is what
    // this field carries for an unchosen school, not null — the same fact
    // WebhookCard's own guard is written against.
    expect(studentsSee(seeState({ provider: "" }))).toBeNull()
    expect(studentsSee(seeState({ provider: "   " }))).toBeNull()
  })
})

describe("what students see · branch 3, the payer bears it", () => {
  /** B184 ask 8 as B185 ask 4 reworded it — "shown at checkout" dropped. */
  it("words the payer-bears sentence, with no link", () => {
    expect(studentsSee(seeState({ credoBearer: "0" }))).toEqual({
      body:
        "Students pay the invoice amount plus the gateway's charge on top. " +
        "Nothing is deducted at settlement.",
      link: null,
      tone: "muted",
    })
  })

  it("does not claim the charge is shown at checkout", () => {
    // B185 ask 4: QHub does not compose that display, so it cannot assert it.
    expect(studentsSee(seeState({ credoBearer: "0" }))?.body).not.toContain(
      "shown at checkout"
    )
  })
})

describe("what students see · branches 1 and 2, the institution bears it", () => {
  /** B184 ask 8's body, ask 11's naming, B187 ask 1's link. */
  it("names the school by its SHORT name and offers the Settlements link", () => {
    expect(studentsSee(seeState({ settlementBearer: "school" }))).toEqual({
      body:
        "Students pay the invoice amount. Nothing is added at checkout. The " +
        "gateway fee (1.5%, capped at ₦2,000) is deducted at settlement and " +
        "borne by EBSU.",
      link: "Change in Settlements",
      tone: "muted",
    })
  })

  it("names Qverse by name when Qverse bears it", () => {
    expect(studentsSee(seeState({ settlementBearer: "qverse" }))).toEqual({
      body:
        "Students pay the invoice amount. Nothing is added at checkout. The " +
        "gateway fee (1.5%, capped at ₦2,000) is deducted at settlement and " +
        "borne by Qverse.",
      link: "Change in Settlements",
      tone: "muted",
    })
  })

  it("never words ask 11's rejected generic", () => {
    // drawn.ts's dead `fee_bearer` composer still reads "the school". B184
    // ask 11 replaced that wording; this card must not reintroduce it.
    expect(
      studentsSee(seeState({ settlementBearer: "school" }))?.body
    ).not.toContain("borne by the school")
  })

  it("treats a defaulted 'school' as the setting, not as a fallback", () => {
    /*
     * B185 ask 6: "Only to `null`. A row that defaulted to 'school' isn't a
     * fallback the card invents. It is the setting settlement actually runs
     * on." The column is NOT NULL DEFAULT 'school', so most rows ARE
     * defaulted — reading them as unset would word branch 4 at nearly every
     * school and send operators to change a setting that is already doing
     * what the sentence says.
     */
    const defaulted = studentsSee(seeState({ settlementBearer: "school" }))

    expect(defaulted?.body).toContain("borne by EBSU")
    expect(defaulted?.body).not.toContain("isn't set")
  })
})

describe("what students see · branch 4, no terms row", () => {
  /**
   * B187 ask 1 SUPERSEDES B184 ask 10's sentence: the body drops its final
   * "Set it in Settlements." and the link carries it, "so the action isn't
   * said twice".
   */
  it("words B187's shortened sentence and puts the action on the link", () => {
    expect(studentsSee(seeState({ settlementBearer: null }))).toEqual({
      body:
        "Students pay the invoice amount. Who bears the gateway fee isn't " +
        "set for EBSU yet.",
      link: "Set it in Settlements",
      tone: "muted",
    })
  })

  it("does not say the action twice, which is why B187 shortened it", () => {
    // The discriminating half of the supersession. B184 ask 10's body ENDED
    // "Set it in Settlements." — if that clause came back while the link
    // stayed, the card would say it in both places, which is the exact thing
    // B187 reworded to avoid.
    const copy = studentsSee(seeState({ settlementBearer: null }))

    expect(copy?.body).not.toContain("Set it in Settlements")
    expect(copy?.link).toBe("Set it in Settlements")
  })
})

describe("what students see · branch 6, the flag is missing", () => {
  /**
   * B187 ask 3. This branch was SILENT until B187 ruled against silence —
   * "It's the only state that blocks money, and the one an operator can
   * actually act on." The ledger still refuses to guess (`credoPayerPays`
   * throws `chargePayerUnknown`) and so does the sentence: it names the gap
   * and makes no claim about who pays.
   */
  it("words ask 3's sentence in warn, with no link", () => {
    for (const flag of [null, "", "  ", "2", "school", "qverse", "true"]) {
      expect(studentsSee(seeState({ credoBearer: flag }))).toEqual({
        body:
          "EBSU's Credo charge setting is missing, so its monthly statement " +
          "can't be produced until Qverse sets it.",
        link: null,
        tone: "warn",
      })
    }
  })

  it("is the only branch that is not muted", () => {
    const tones = [
      seeState({ provider: "globalpay" }),
      seeState({ credoBearer: "0" }),
      seeState({ settlementBearer: "school" }),
      seeState({ settlementBearer: "qverse" }),
      seeState({ settlementBearer: null }),
      seeState({ credoBearer: null }),
    ].map((st) => studentsSee(st)?.tone)

    expect(tones).toEqual(["muted", "muted", "muted", "muted", "muted", "warn"])
  })

  it("makes no claim about who pays", () => {
    const copy = studentsSee(seeState({ credoBearer: null }))

    expect(copy?.body).not.toContain("borne by")
    expect(copy?.body).not.toContain("deducted at settlement")
    expect(copy?.body).not.toContain("on top")
  })
})

describe("what students see · B187 ask 1's link table, as a table", () => {
  it("draws a link on exactly the three branches ask 1 lists", () => {
    const rows = [
      {
        branch: "1 · school bears",
        st: seeState({ settlementBearer: "school" }),
      },
      {
        branch: "2 · Qverse bears",
        st: seeState({ settlementBearer: "qverse" }),
      },
      { branch: "3 · payer bears", st: seeState({ credoBearer: "0" }) },
      { branch: "4 · no terms row", st: seeState({ settlementBearer: null }) },
      { branch: "5 · non-Credo", st: seeState({ provider: "globalpay" }) },
      { branch: "6 · flag missing", st: seeState({ credoBearer: null }) },
    ].map((r) => ({ branch: r.branch, link: studentsSee(r.st)?.link ?? null }))

    expect(rows).toEqual([
      { branch: "1 · school bears", link: "Change in Settlements" },
      { branch: "2 · Qverse bears", link: "Change in Settlements" },
      { branch: "3 · payer bears", link: null },
      { branch: "4 · no terms row", link: "Set it in Settlements" },
      { branch: "5 · non-Credo", link: null },
      { branch: "6 · flag missing", link: null },
    ])
  })
})

describe("what students see · the states that render nothing", () => {
  it("calls a school with no short name 'this school', in all three branches", () => {
    /*
     * B188: "use **this school** for {short} in every branch that
     * interpolates it … The card is kept, as B184 ask 10 meant." All three of
     * these rendered nothing before it.
     */
    expect(
      studentsSee(seeState({ settlementBearer: "school", shortName: "   " }))
        ?.body
    ).toContain("borne by this school.")

    expect(
      studentsSee(seeState({ settlementBearer: null, shortName: "" }))?.body
    ).toBe(
      "Students pay the invoice amount. Who bears the gateway fee isn't set " +
        "for this school yet."
    )
  })

  it("capitalises it at the head of the sixth state's sentence", () => {
    // B188 gives that branch its own form, and only that branch: the other
    // two interpolate mid-sentence and take the lower-case one.
    expect(
      studentsSee(seeState({ credoBearer: null, shortName: "" }))?.body
    ).toBe(
      "This school's Credo charge setting is missing, so its monthly " +
        "statement can't be produced until Qverse sets it."
    )
  })

  it("still names Qverse where the school's own name is missing", () => {
    // Qverse's branch does not interpolate the school, so a missing short
    // name does not silence it.
    expect(
      studentsSee(seeState({ settlementBearer: "qverse", shortName: "" }))?.body
    ).toContain("borne by Qverse")
  })

  /**
   * B187 ask 4 CONFIRMED this order — "If the payer carries the charge,
   * nothing is deducted, so the settlement bearer doesn't matter. Keep the
   * pin." Pinned so a later change to it is deliberate.
   */
  it("lets payer-bears win over a missing terms row", () => {
    expect(
      studentsSee(seeState({ credoBearer: "0", settlementBearer: null }))?.body
    ).toBe(
      "Students pay the invoice amount plus the gateway's charge on top. " +
        "Nothing is deducted at settlement."
    )
  })

  it("opens the five money sentences with the invoice amount", () => {
    /*
     * The one clause B183 §10 made the card's point: "Students pay the invoice
     * amount". Branches 1-5 all open with it, so a composer that dropped it
     * from one branch would still pass that branch's own case if that case
     * were ever loosened to a substring.
     *
     * BRANCH 6 IS DELIBERATELY EXCLUDED. B187 ask 3's sentence opens on the
     * school's name and says nothing about what students pay, because the
     * whole point of that branch is that nobody can say yet.
     */
    const five = [
      seeState({ provider: "globalpay" }),
      seeState({ credoBearer: "0" }),
      seeState({ settlementBearer: "school" }),
      seeState({ settlementBearer: "qverse" }),
      seeState({ settlementBearer: null }),
    ].map((st) => studentsSee(st)?.body)

    expect(five.filter((b) => b !== undefined)).toHaveLength(5)

    for (const body of five) {
      expect(body).toContain("Students pay the invoice amount")
    }

    expect(studentsSee(seeState({ credoBearer: null }))?.body).not.toContain(
      "Students pay the invoice amount"
    )
  })
})

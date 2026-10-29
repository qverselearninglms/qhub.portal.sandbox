import type { ReadinessClause } from "@/modules/platform-gateway/types"

/**
 * WHAT THE GATEWAY READINESS REGISTER SAYS — B144 §C1.
 *
 *   "Re-paired to the eleven real gateway keys, in server order.
 *    `bursary_contact` and `contract` move to the go-live checklist, where
 *    B141 §2 already lists them. For each key: the met text, then the unmet
 *    text, then where its remedy link goes. Header: counts unmet rows from
 *    this set only."
 *
 * ===================================================================
 * THE ELEVEN MATCH THE SERVER EXACTLY, WHICH WAS WORTH CHECKING
 * ===================================================================
 * §C1's table and `GatewayReadiness::REGISTER` carry the same eleven codes in
 * the same order — `provider_supported` first, `verified_accounts` last. The
 * two it moves out, `bursary_contact` and `contract`, are NOT in the server's
 * register at all: they were in the canvas's own `checks()` list
 * (`gateway.js:74-92`), which is what "re-paired to the eleven REAL gateway
 * keys" means.
 *
 * ===================================================================
 * WHY THE COPY IS HERE AND NOT ON THE WIRE
 * ===================================================================
 * `GatewayReadiness` says it in as many words (:87): "NOTHING HERE WRITES
 * COPY. Every clause carries a `sentence_key` and not a sentence." The keys
 * are `gateway.readiness.{code}` and there was no copy behind them anywhere
 * in either repo — no lang file, no map — which is what the clause schema
 * recorded as the reason no surface could render the register. This is that
 * copy.
 *
 * ===================================================================
 * SEVEN OF THE ELEVEN SHIP WHOLE. FOUR NEED AN OPERAND
 * ===================================================================
 * A clause arrives as `{ code, sentenceKey, owner, blocks, state, key }`, and
 * the envelope around it as `{ provider, hasAdapter, providers, mode,
 * modeLabel, status, webhookUrl, readiness, data }`. Three of §C1's sentences
 * interpolate a value that is in neither:
 *
 *  - `fee_bearer` met — "Gateway fee borne by {the school/Qverse}". The bearer
 *    is a settlements setting and is on no console payload the portal types.
 *  - `payment_channels` met — "Payment methods on: {card · transfer · USSD}".
 *    The enabled channels are likewise absent.
 *  - `settlement_routing` unmet — "{n} fee categories aren't routed to an
 *    account". `GatewayReadiness::clauses()` is HANDED a settlement summary
 *    with `offBalanceCategories`, and the clause it emits keeps only the
 *    state, so the count does not survive to the client.
 *
 * So those three take their operands as arguments and `readinessSaid` answers
 * null without them, rather than rendering "Gateway fee borne by ." The three
 * fields the API would have to add are named in the escalation; until they
 * are, a card built on this can draw eight rows and must not claim a count.
 *
 * THE CARD IS NOT BUILT HERE, for that reason and one more: §C1's remedy links
 * name seven destinations ("Provider", "Credentials", "Settlements", "Payment
 * methods", "Webhook", "Settlement routing", "Settlement accounts") and a CTA
 * implying a working route is the claim this estate checks before lifting.
 */

/** Where §C1 sends an operator to fix each clause. */
export const READINESS_REMEDY: Record<string, string> = {
  provider_supported: "Provider",
  checkout_key: "Credentials",
  business_code: "Credentials",
  fee_bearer: "Settlements",
  payment_channels: "Payment methods",
  return_url: "Credentials",
  verify_key: "Credentials",
  webhook_address: "Webhook",
  live_keys: "Credentials",
  settlement_routing: "Settlement routing",
  verified_accounts: "Settlement accounts",
}

/** The eleven, in the server's own register order. */
export const READINESS_ORDER = Object.keys(READINESS_REMEDY)

/**
 * The eight sentences that need nothing but the clause.
 *
 * Keyed by `code` rather than by `sentenceKey`, because the key is the code
 * under a prefix (`GatewayReadiness::SENTENCE_PREFIX`) and one of the two has
 * to be the lookup. The code is the half the server also puts on `code`, so a
 * prefix change cannot silently empty this table.
 */
export const READINESS_SENTENCES: Record<
  string,
  { met: string; unmet: string }
> = {
  checkout_key: {
    met: "Checkout key set",
    unmet: "Checkout key not set",
  },
  business_code: {
    met: "Business code set",
    unmet:
      "Business code not set — it's on Global Pay's merchant welcome email",
  },
  return_url: {
    met: "Return address set",
    unmet: "Return address not set",
  },
  verify_key: {
    met: "Verify key set",
    unmet: "Verify key not set",
  },
  webhook_address: {
    met: "Webhook address registered with Global Pay",
    unmet:
      "Webhook address not registered — copy it into Global Pay's dashboard",
  },
  live_keys: {
    met: "Live keys set",
    unmet: "Still on test keys",
  },
  verified_accounts: {
    met: "A verified settlement account",
    unmet:
      "No verified settlement account — add one and have a second person verify it",
  },
}

/** The operands the other three need, none of which is on the wire today. */
export type ReadinessOperands = {
  /**
   * `provider_supported`: the school's stored provider pointer.
   *
   * §C1 words this row's met half as the literal "Global Pay chosen", and the
   * server's clause is provider-AGNOSTIC — `$declares ? MET : UNMET`
   * (`GatewayReadiness.php:657`), where `declaresKeys()` is true for Credo
   * too (`GatewayKeys::DECLARATIONS` carries a `credo` entry). A Credo-pointed
   * school therefore answers MET, and the literal would have told its
   * operator that Global Pay was chosen.
   */
  provider?: string
  /** `fee_bearer` met: who bears the gateway fee. */
  feeBearer?: "school" | "qverse"
  /** `payment_channels` met: the channels switched on, in the server's order. */
  channels?: readonly string[]
  /** `settlement_routing` unmet: how many fee categories reach no account. */
  unroutedCategories?: number
}

/**
 * §C1's sentence for one clause, or null when it cannot be composed.
 *
 * NULL AND NOT A HALF-SENTENCE. The three interpolated rows have no operands
 * on the wire, and "Gateway fee borne by ." is worse on a readiness card than
 * a row that is visibly not there — the card's whole job is to be believed
 * about what is and is not set up.
 *
 * `not_applicable` and `pending_slice` are the server's other two states
 * (`GatewayReadiness::STATE_*`). §C1 words neither, so they compose nothing:
 * `pending_slice` means "nothing has established this clause", which is not
 * the same claim as either met or unmet, and a card must not spell it as one.
 */
export function readinessSaid(
  clause: Pick<ReadinessClause, "code" | "state">,
  operands: ReadinessOperands = {}
): string | null {
  const plain = READINESS_SENTENCES[clause.code]

  if (plain !== undefined) {
    if (clause.state === "met") return plain.met
    if (clause.state === "unmet") return plain.unmet

    return null
  }

  if (clause.code === "provider_supported") {
    if (clause.state === "unmet") {
      return "No payment processor chosen — choose Global Pay"
    }
    if (clause.state !== "met") return null

    /*
     * §C1's SENTENCE NAMES ONE PROVIDER, AND THE CLAUSE IT LABELS DOES NOT.
     *
     * "Global Pay chosen" is drawn as a literal (`gateway.js:80`) and is only
     * true where the pointer says so. Credo is still a selectable provider
     * that declares its own rows, so the server answers MET for a Credo
     * school — and a literal lift would have reported the wrong processor to
     * the one operator whose job is to know which it is.
     *
     * NULL RATHER THAN "Credo chosen", which no bundle has drawn. The unmet
     * half is unaffected: §C1 words it as advice ("— choose Global Pay"),
     * which is true whatever the pointer currently holds.
     *
     * A slug→name map DOES exist and is rendered — `PROVIDER_NAMES` in
     * `portal/data/billing.ts`, built from the canvas's own
     * `PROVIDERS`/`LEGACY` pair — so interpolating is possible the moment
     * Design words the sentence with a slot in it. Raised.
     */
    return operands.provider === "globalpay" ? "Global Pay chosen" : null
  }

  if (clause.code === "fee_bearer") {
    if (clause.state === "unmet") return "Gateway fee payer not chosen"
    if (clause.state !== "met" || operands.feeBearer === undefined) return null

    return `Gateway fee borne by ${
      operands.feeBearer === "qverse" ? "Qverse" : "the school"
    }`
  }

  if (clause.code === "payment_channels") {
    if (clause.state === "unmet") {
      return "No payment method switched on — students would have no way to pay"
    }
    if (clause.state !== "met") return null

    const on = operands.channels ?? []

    return on.length === 0 ? null : `Payment methods on: ${on.join(" · ")}`
  }

  if (clause.code === "settlement_routing") {
    if (clause.state === "met") return "Every fee category is routed"
    if (clause.state !== "unmet") return null

    const n = operands.unroutedCategories

    if (n === undefined || n <= 0) return null

    /* The canvas's own pluralisation (`gateway.js:89`). */
    return n === 1
      ? "1 fee category isn't routed to an account"
      : `${n} fee categories aren't routed to an account`
  }

  return null
}

/**
 * §C1's header, which "counts unmet rows from this set only".
 *
 * FROM THIS SET ONLY is the operative clause, and it is why the count is taken
 * here rather than off the server's `status`: the register answers for clauses
 * outside the eleven as it grows, and `compose()` folds go-live blockers in
 * too. A header that counted those would send an operator looking for a row
 * the card does not draw.
 *
 * The wording is the canvas's (`gateway.js:120`), which §C1 does not restate.
 */
export const READINESS_READY = "Ready to take payments"

export function readinessHead(
  clauses: ReadonlyArray<Pick<ReadinessClause, "code" | "state">>
): string {
  const unmet = clauses.filter(
    (clause) =>
      READINESS_REMEDY[clause.code] !== undefined && clause.state === "unmet"
  ).length

  if (unmet === 0) return READINESS_READY

  return unmet === 1
    ? "1 thing to fix before payments open"
    : `${unmet} things to fix before payments open`
}

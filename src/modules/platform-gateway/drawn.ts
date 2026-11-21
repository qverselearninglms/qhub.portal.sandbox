import { joinWithAnd } from "@/modules/platform-programmes/components/programme-duration"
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

/**
 * THE TWO-CLAUSE STRING — B185 ask 8, which supersedes B138 §1c's header for
 * the UNMET STATE ONLY.
 *
 * Three answers, and the third is the one that is easy to miss:
 *   something to fix  "{n} of {applicable} ready · {unmet} to fix before payments open"
 *   nothing to fix    "Ready to take payments"  (B138 §1c, unchanged)
 *   applicable === 0  no header at all, so the empty string
 *
 * `applicable` EXCLUDES `not_applicable` AND NOTHING ELSE, which is the only
 * arithmetic that makes the sentence add up: `pending_slice` stays applicable
 * and therefore counts toward `n`, so `n + unmet === applicable` always and
 * the reader is never shown a total with a gap in it. B138 §1c's state table
 * stands — only `unmet` counts against readiness, and `pending_slice` never
 * turns the header red — and keeping pending on the ready side is what honours
 * it. Counting pending as neither would print "1 of 3 ready · 1 to fix" with a
 * silent third clause nobody can find on the card.
 *
 * "FROM THIS SET ONLY" still governs both counts: the register grows and
 * `compose()` folds go-live blockers in, so a clause with no `READINESS_REMEDY`
 * entry is not drawn and must not be counted. A header counting those would
 * send an operator looking for a row the card does not draw.
 *
 * NO HEADER WHEN NOTHING IS APPLICABLE, rather than "Ready to take payments".
 * A school with no applicable clause has not been found ready; there is simply
 * nothing to be ready about, and claiming readiness there is the green-line-
 * over-a-configuration-that-collects-nothing failure this estate keeps finding.
 * The card drops the element entirely — an empty string in a 13px bold div
 * still occupies its `marginTop`.
 */
export function readinessHead(
  clauses: ReadonlyArray<Pick<ReadinessClause, "code" | "state">>
): string {
  const drawn = clauses.filter(
    (clause) => READINESS_REMEDY[clause.code] !== undefined
  )

  const applicable = drawn.filter(
    (clause) => clause.state !== "not_applicable"
  ).length

  if (applicable === 0) return ""

  const unmet = drawn.filter((clause) => clause.state === "unmet").length

  if (unmet === 0) return READINESS_READY

  return `${applicable - unmet} of ${applicable} ready · ${unmet} to fix before payments open`
}

/* ── The status pill, and the marks beside each clause ──────────────────── */

/**
 * The pill's words, by the server's own status — MI:3479, `gateway.js:127`.
 *
 * THE CANVAS DERIVES THESE FROM TWO FACTS and the server from one. The canvas
 * writes `ok ? (mode === "live" ? … : …) : …`, computing `ok` from its own
 * checks and reading `mode` separately; the wire carries a single `status`
 * that has already folded both together (`not_ready` wins over either mode —
 * schemas/index.ts: "any blocking clause makes it `not_ready`, otherwise it is
 * the selected mode"). So the three canvas branches map one-to-one onto the
 * three statuses, and taking the server's is strictly better than recomputing
 * `ok` here from the eleven clauses: the register folds in go-live blockers
 * this card does not draw, which is the same reason `readinessHead` counts
 * only its own set.
 */
export const GATEWAY_PILL: Record<string, string> = {
  not_ready: "NOT READY · PAYMENTS REFUSED",
  ready_test: "TEST MODE · NO REAL MONEY",
  ready_live: "LIVE · TAKING PAYMENTS",
}

/**
 * The pill's ink and ground, from the canvas's own `TONE` table
 * (`gateway.js:17`): `good` for live, `warn` for test, `neg` for not ready.
 */
export const GATEWAY_PILL_TONE: Record<string, { ink: string; bg: string }> = {
  not_ready: { ink: "var(--neg)", bg: "var(--neg-bg)" },
  ready_test: { ink: "var(--warn)", bg: "var(--warn-bg)" },
  ready_live: { ink: "var(--accent)", bg: "var(--good-bg)" },
}

/**
 * The mark and tone for one clause state — `gateway.js:130`'s `MK`.
 *
 * The canvas keys this by its own four names (`met`, `unmet`, `na`,
 * `pending`); the wire's are `met`, `unmet`, `not_applicable`,
 * `pending_slice` (`CLAUSE_STATES`). Mapped here rather than at the surface so
 * a state the server adds later lands in one place, and so the pairing of the
 * two vocabularies is a thing a test can read.
 */
export const CLAUSE_MARK: Record<string, { mark: string; tone: string }> = {
  met: { mark: "✓", tone: "var(--accent)" },
  unmet: { mark: "✕", tone: "var(--neg)" },
  not_applicable: { mark: "—", tone: "var(--txt4)" },
  pending_slice: { mark: "◷", tone: "var(--txt4)" },
}

/** One drawn row of the readiness grid. */
export type ReadinessRow = {
  code: string
  mark: string
  tone: string
  text: string
}

/**
 * The card's rows, in the register's order, dropping every clause that cannot
 * be worded.
 *
 * ORDERED BY `READINESS_ORDER` AND NOT BY THE RESPONSE, because the drawn grid
 * fills left-to-right and an operator reading it twice should find a row in
 * the same place both times; the server's array order is not promised. A
 * clause the server sends that is not in the order sinks to the end rather
 * than vanishing, so a register that grows still draws.
 *
 * A NULL SENTENCE DROPS THE ROW, which is `readinessSaid`'s contract and the
 * reason it answers null at all: "Gateway fee borne by ." is worse on a
 * readiness card than a row that is visibly not there. That means the grid can
 * be shorter than the register, and `readinessHead` counts the register — the
 * two numbers are deliberately about different things, which the header's own
 * note explains.
 */
export function readinessRows(
  clauses: ReadonlyArray<Pick<ReadinessClause, "code" | "state">>,
  operands: ReadinessOperands = {}
): ReadinessRow[] {
  const rank = (code: string) => {
    const at = READINESS_ORDER.indexOf(code)

    return at === -1 ? READINESS_ORDER.length : at
  }

  return [...clauses]
    .sort((a, b) => rank(a.code) - rank(b.code))
    .map((clause) => {
      const text = readinessSaid(clause, operands)
      const mark = CLAUSE_MARK[clause.state]

      if (text === null || mark === undefined) return null

      return { code: clause.code, mark: mark.mark, tone: mark.tone, text }
    })
    .filter((row): row is ReadinessRow => row !== null)
}

/* ── The Webhook card ───────────────────────────────────────────────────── */

/**
 * The providers the canvas names, and the one it keeps for verifying only.
 *
 * `gateway.js:21-22` holds both tables and a `NAME` helper that falls through
 * `PROVIDERS → LEGACY → the slug`. Mirrored here rather than imported: the one
 * slug→name map in this repo is `PROVIDER_NAMES` in `portal/data/billing.ts`,
 * which is module-private, carries two of the five, and belongs to the TENANT
 * portal's billing data — reaching into it from the platform console would
 * couple two apps through a private const to save six lines.
 *
 * FIVE, NOT TWO, because the canvas names five and the registry owns a
 * six-provider vocabulary; a school re-pointed at Paystack should read
 * "Paystack" rather than a slug the day the adapter lands.
 */
export const GATEWAY_PROVIDER_NAMES: Record<string, string> = {
  globalpay: "Global Pay",
  paystack: "Paystack",
  flutterwave: "Flutterwave",
  remita: "Remita",
  interswitch: "Interswitch",

  /*
   * B164's sixth, and it is a NAME ONLY on purpose. The ruling adds
   * TransactPay to the gateway list and draws its four credential rows, and
   * is explicit that the ADAPTER waits on an integration document the repo
   * does not have: "The key set, test and live hosts, amount unit (kobo or
   * naira), webhook signing scheme and verify endpoint all come from it", and
   * "no webhook verifier is written from a guess".
   *
   * So the slug gets its drawn name — which is all a list needs to read
   * correctly — and nothing here implied an adapter existed.
   *
   * THE ADAPTER SHIPPED, 2026-11-07, and the "shows as unavailable, like
   * Flutterwave, Remita and Interswitch" half of this note is no longer true
   * of TransactPay. It opens checkouts, its amount unit is settled (MAJOR —
   * naira, unlike Paystack's and Credo's kobo), and since the 2026-11-21
   * payer-bears ruling a school can be pointed at it and remitted. Paystack
   * the same, from 2026-10-31.
   *
   * THE THREE ABOVE IT ARE STILL NAME-ONLY. Flutterwave, Remita and
   * Interswitch have no adapter, so they do not open checkouts and cannot be
   * selected — which is why this map is still a map of names and not of
   * capabilities, and why a surface that offers providers reads the API's
   * per-provider flags rather than iterating this.
   */
  transactpay: "TransactPay",
}

/**
 * Verify-only, and deliberately separate from the table above.
 *
 * B84 made Credo verify-only: it opens no new checkout and is not selectable,
 * while its past payments must keep verifying. Keeping it out of
 * `GATEWAY_PROVIDER_NAMES` means a surface that lists selectable providers
 * cannot accidentally offer it by iterating the map.
 */
export const GATEWAY_LEGACY_NAMES: Record<string, string> = {
  credo: "Credo",
}

/**
 * A provider's drawn name, falling through to its own slug — `gateway.js:23`.
 *
 * The slug is a truthful label where a guessed capitalisation is not, and it
 * means a provider added to the backend draws something readable before Design
 * has named it.
 */
export function providerName(slug: string | null | undefined): string | null {
  const key = (slug ?? "").trim()

  if (key === "") return null

  return GATEWAY_PROVIDER_NAMES[key] ?? GATEWAY_LEGACY_NAMES[key] ?? key
}

/** What "Send test event" would be for — kept out of the sub-line's slot. */
export const WEBHOOK_NO_TEST_MODE =
  " Global Pay has no test mode yet, so there's no test charge; the go-live test registration is waived instead."

/**
 * The Webhook card's sub-line — `gateway.js`'s `pgHookSub`.
 *
 * "Register this URL with {name} — one route for every provider.", and for
 * Global Pay a second sentence saying why there is no test charge. Note the
 * canvas reaches for `PROVIDERS[provider]` here and NOT its `NAME` helper, so
 * an unknown slug falls through to "the school's gateway" rather than to the
 * slug itself — which is right in a sentence an operator is meant to act on.
 */
export function webhookSub(provider: string | null | undefined): string {
  const key = (provider ?? "").trim()
  const named = GATEWAY_PROVIDER_NAMES[key] ?? "the school's gateway"

  return (
    `Register this URL with ${named} — one route for every provider.` +
    (key === "globalpay" ? WEBHOOK_NO_TEST_MODE : "")
  )
}

/* ── The Provider card ──────────────────────────────────────────────────── */

/**
 * A credential row's tier — `gateway.js`'s `pgFieldTiers`.
 *
 * `requiredFor` on the wire is the canvas's `f[3]`: `checkout` or `verify`.
 * The third value, `nothing`, is what the pointer itself carries and is not a
 * tier — a row that is required for nothing is not drawn in this list at all,
 * which is why this answers null rather than inventing a third badge.
 */
export function fieldTier(
  requiredFor: string
): { label: string; ink: string } | null {
  if (requiredFor === "checkout") {
    return { label: "Before checkout", ink: "var(--series2)" }
  }

  if (requiredFor === "verify") {
    return { label: "Before verify", ink: "var(--warn)" }
  }

  return null
}

/** Who writes a credential row — `pgFieldTiers`'s `owner` half. */
export function fieldOwner(owner: string): string {
  return owner === "platform"
    ? "Platform-owned · Qverse config"
    : "Institution-owned · this school"
}

/**
 * The Provider card's field list heading — `pgFieldsHead`.
 *
 * "{Provider} fields" when the school's provider has a drawn name, and the
 * canvas's own generic when it does not. Note it falls through to the GENERIC
 * and not to the slug: a heading is not a sentence an operator acts on, and
 * "globalpay fields" would read as a bug.
 */
export function fieldsHead(provider: string | null | undefined): string {
  const named = GATEWAY_PROVIDER_NAMES[(provider ?? "").trim()]

  return named === undefined ? "Gateway fields" : `${named} fields`
}

/** The footer under the field list, drawn verbatim (MI:3496). */
export const PROVIDER_FOOTER =
  "A checkout opens only when both tiers are complete — Qverse never takes money it can't verify."

/**
 * The settings key the provider pointer is stored under —
 * `GatewayKeys::POINTER_KEY` on the server.
 *
 * EXPORTED BECAUSE IT WAS GUESSED ONCE AND FAILED OPEN. The Configuration
 * history card tested `key === "payments.gateway.provider"`, a string that
 * exists nowhere in either repo: the server writes `gateway_provider`, and
 * the only near-match anywhere is `payments.gateway_provider`, which is a
 * TABLE COLUMN read by `RemittanceStatementLines` and has nothing to do with
 * a settings key. So the provider branch never fired, every gateway change
 * fell through to the generic `Set {key}` arm, and a school's history read
 * "Set gateway_provider" over and over instead of naming the gateway.
 *
 * It failed OPEN — a sentence, just the wrong one — which is why nothing
 * caught it. One exported spelling, imported by every surface that needs it,
 * is what stops the next one being guessed.
 */
export const GATEWAY_POINTER_KEY = "gateway_provider"

/** The card's subtitle, drawn verbatim (MI:3487). */
export const PROVIDER_SUBTITLE =
  "The school's own merchant account — money settles to the school, never to Qverse"

/**
 * The muted line under the chip row — B170 §11, drawn at MI:3491 through
 * `gateway.js:146-147`'s `pgSoonOn` / `pgSoon`.
 *
 * It exists because the chips are deliberately NOT the whole catalogue. The
 * chip row is the validator's own list, so a provider with no adapter was
 * dropped silently and read as if the estate had never heard of it — which is
 * the question that produced this ruling.
 *
 * ===================================================================
 * THE PREDICATE IS `hasAdapter`, NOT `!opensCheckouts`
 * ===================================================================
 * Reusing the chips' predicate is the obvious move and the wrong one. Credo's
 * adapter EXISTS and answers `opensCheckouts: false`, so `!opensCheckouts`
 * would put Credo on this line — and §11 forbids exactly that in as many
 * words: "Credo is unchanged: its own VERIFY-ONLY legacy block, never on this
 * line." §11 names the narrower set instead: "every `hasAdapter: false`
 * provider, in catalogue order."
 *
 * So the card draws THREE DISJOINT GROUPS off two booleans, and no provider
 * can fall in two or in none:
 *
 *   hasAdapter && opensCheckouts   → a chip            Paystack, TransactPay, Global Pay
 *   hasAdapter && !opensCheckouts  → the legacy block  Credo
 *   !hasAdapter                    → this line         the other three
 *
 * THE MEMBERSHIPS ABOVE ARE TODAY'S ESTATE, NOT A FIXED LIST, and the row
 * that proves it is TransactPay's. §11 was drawn when TransactPay had no
 * adapter, so §11's own sentence names FOUR providers — "Flutterwave ·
 * Remita · Interswitch · TransactPay". B164 then registered its adapter, and
 * `PaymentGatewayRegistry::ADAPTERS` says so in its own comment: "THIS LINE
 * IS WHAT MAKES TRANSACTPAY SELECTABLE, and it is also what takes it off
 * B170 §11's 'Not available yet' line". So this composer now answers three
 * names where the ruling printed four, and that is the composer being RIGHT:
 * it reads `hasAdapter` off the server rather than reproducing the sentence
 * the ruling was written against. A lift that pinned §11's four-name string
 * as the expected output would have had to be unpinned the day an adapter
 * shipped, which is the whole reason the line is composed and not drawn.
 *
 * CATALOGUE ORDER IS THE SERVER'S ORDER, NOT A SORT. `providers()` answers
 * `[credo, paystack, flutterwave, remita, interswitch, transactpay,
 * globalpay]`, and filtering it in place keeps the waiting providers in the
 * server's relative order, as the canvas has them. A `.sort()` here would
 * agree with the ruling today and diverge the first time a seventh slug is
 * registered anywhere but the end — agreeing by coincidence is the failure
 * mode, because nothing would fail when it stopped.
 *
 * NULL WHEN THE LIST IS EMPTY, which is §11's "The line hides when the list
 * is empty". That is the state the estate reaches once every adapter has
 * shipped, and answering null rather than a sentence with nothing after its
 * colon is what makes the line disappear instead of reading "Not available
 * yet: . Each one appears here once Qverse connects it."
 *
 * THE PARAMETER TYPE IS THE OTHER HALF OF THE PREDICATE ARGUMENT. It admits
 * `provider` and `hasAdapter` and nothing else, so this function cannot read
 * `opensCheckouts` even by accident — the compiler refuses the fresh literal
 * that would hand it one. The prose above says which boolean is right; the
 * signature makes the wrong one unreachable.
 */
export function notAvailableYetNote(
  providers:
    | readonly { provider: string; hasAdapter: boolean }[]
    | null
    | undefined
): string | null {
  const waiting = (providers ?? []).filter((entry) => !entry.hasAdapter)

  if (waiting.length === 0) return null

  const named = waiting.map(
    (entry) => providerName(entry.provider) ?? entry.provider
  )

  return `Not available yet: ${named.join(" · ")}. Each one appears here once Qverse connects it.`
}

/**
 * The providers a school may NOT be pointed at although the estate is
 * connected to them — B186, in the card's own order.
 *
 * ===================================================================
 * DORMANT SINCE 2026-11-21, AND KEPT ON PURPOSE — B190
 * ===================================================================
 * "Dormant: no provider is in this state today. Guarded by
 * test_nothing_a_school_can_pay_through_is_unremittable."
 *
 * The payer-bears ruling put Paystack and TransactPay on
 * `GatewayChargePayer::RECORDS_THE_BEARER`, so it now holds FOUR providers
 * and the live set this function answers over is EMPTY. B190 rules the state
 * stays drawn and stays tested anyway: deleting the drawing would mean the
 * next adapter without a bearer answer lands with no designed state, which
 * is "the three-week gap this whole thread came from".
 *
 * SO EVERY CASE THAT RENDERS A SENTENCE FOR THIS LINE NOW CONSTRUCTS ITS
 * PROVIDER. None of those fixtures is a wire shape the server sends today.
 * Do not align them with production — that deletes the only coverage this
 * state has, which is the thing B190 ruled against.
 *
 * The guard that keeps the live set empty is in the API, not here:
 * `WhoBoreTheGatewayChargeTest::test_nothing_a_school_can_pay_through_is_unremittable`
 * reddens on the day an adapter opens checkouts with no bearer answer, so
 * this drawing is reached deliberately and not at some month end.
 *
 * ===================================================================
 * WHY THIS IS NOT THE "NOT AVAILABLE YET" LINE
 * ===================================================================
 * The two are adjacent and say opposite things. That line is about providers
 * Qverse has not connected (`!hasAdapter`), and its ruled copy says so in as
 * many words: "Each one appears here once Qverse connects it." These
 * providers ARE connected. Putting them on that line would print a sentence
 * that is false of every name on it, and B186 ruled against the fourth group
 * for exactly that reason — so B170 §11's three groups keep their shape and
 * each group's copy stays true, and this is drawn as a STATE of the
 * selectable chip instead.
 *
 * THE PREDICATE IS A CONJUNCTION AND EVERY TERM EARNS ITS PLACE.
 * `!bearerRecordable` alone names Flutterwave, Remita and Interswitch too,
 * which belong on the other line, and it would also name a verify-only
 * provider whose chip is never offered. Nothing is "refused" that was never
 * on offer: this answers only providers the card draws as a choice and the
 * pointer write then rejects, which is the gap B186 exists to close.
 *
 * THE BEARER FACT IS THE SERVER'S AND IS NEVER DERIVED HERE. It arrives as
 * `bearerRecordable` per provider. Recomputing it from a slug list would make
 * the console a second authority on a money fact — this card's own rule is
 * that "the chips and the validator are ONE list" — and it would agree by
 * coincidence until the day a third provider's bearer became recordable, with
 * nothing failing when it stopped being true.
 */
export function chipsRefusedForBearer(
  providers:
    | readonly {
        provider: string
        hasAdapter: boolean
        opensCheckouts: boolean
        bearerRecordable: boolean
      }[]
    | null
    | undefined
): string[] {
  return (providers ?? [])
    .filter(
      (entry) =>
        entry.hasAdapter && entry.opensCheckouts && !entry.bearerRecordable
    )
    .map((entry) => entry.provider)
}

/**
 * The reason line under the chip row — B186, both of its ruled sentences.
 *
 * one:     "{Provider} is connected, but can't be selected until Qverse
 *          records who bears its charge."
 * several: "{Provider list} are connected, but can't be selected until Qverse
 *          records who bears their charge."
 *
 * THREE WORDS MOVE BETWEEN THEM, not one: the verb (`is`/`are`) and the
 * possessive (`its`/`their`). A single template with a pluralised noun cannot
 * say both, which is why the ruling writes the sentences out and why they are
 * kept as two literals here rather than assembled from fragments.
 *
 * THE JOINER IS THE ONE ALREADY IN THE REPO. B186 specifies ", " with a final
 * " and ", which is `joinWithAnd`'s exact rule, written for B107's own two
 * example sentences ("no Oxford comma, 'and' before the last"). One
 * punctuation rule with one implementation cannot drift; a second copy of it
 * here would.
 *
 * NULL AND NOT AN EMPTY STRING when nothing is refused, matching
 * `notAvailableYetNote` beside it, so the card's `!== null` guard reads the
 * same way for both lines and neither can render as an empty muted div.
 */
export function bearerUnselectableNote(
  providers:
    | readonly {
        provider: string
        hasAdapter: boolean
        opensCheckouts: boolean
        bearerRecordable: boolean
      }[]
    | null
    | undefined
): string | null {
  const refused = chipsRefusedForBearer(providers)

  if (refused.length === 0) return null

  const named = refused.map((slug) => providerName(slug) ?? slug)

  if (named.length === 1) {
    return `${named[0] as string} is connected, but can't be selected until Qverse records who bears its charge.`
  }

  return `${joinWithAnd(named)} are connected, but can't be selected until Qverse records who bears their charge.`
}

/* ── The two drawn controls the pane reuses ─────────────────────────────── */

/**
 * A selected / unselected chip — `gateway.js:117`'s `chip()`.
 *
 * The Provider card's provider chips, the fee-bearer chips and the
 * gateway-charge chips are all this one drawing, so the four values live here
 * rather than inline in each. Weight moves with selection as well as colour:
 * the canvas sets 600 on and 500 off, so a chip reads as chosen without
 * relying on the accent alone.
 */
export function chipTone(on: boolean): {
  background: string
  border: string
  color: string
  fontWeight: number
} {
  return {
    background: on ? "var(--accent-soft)" : "var(--panel)",
    border: `1px solid ${on ? "var(--accent-brd)" : "var(--line-strong)"}`,
    color: on ? "var(--txt)" : "var(--txt2)",
    fontWeight: on ? 600 : 500,
  }
}

/**
 * A chip that cannot be chosen — B186: "the chip uses the selectable
 * geometry with `--txt4` text and `--panel` fill, no pointer, no hover, and
 * isn't focusable as a choice."
 *
 * SPREAD FROM `chipTone(false)` RATHER THAN RESTATED, because that is what the
 * ruling describes rather than a second drawing. The unselected chip already
 * fills with `--panel`, so the only value B186 moves is the text, `--txt2` to
 * `--txt4`. Restating the border and the weight here would let the disabled
 * chip and the unselected chip drift apart the first time the canvas changes
 * one of them, and they are the same geometry by ruling.
 *
 * TONE ONLY. "No pointer" is the cursor and "isn't focusable as a choice" is
 * the element kind; both belong to whoever draws the chip, not to a function
 * that answers four style values. The repo's own disabled control is a span
 * with `aria-disabled` rather than a disabled button
 * (SettlementAccountsCard.tsx:432-441), and that precedent is the one to
 * follow when this is mounted.
 */
export function chipDisabledTone(): ReturnType<typeof chipTone> {
  return { ...chipTone(false), color: "var(--txt4)" }
}

/**
 * A toggle knob — `gateway.js:118`'s `knob()`.
 *
 * The drawn switch is a 34×18 pill with a 14×14 dot inset 2px, so the dot
 * travels from `2px` to `18px` — 34 − 14 − 2, i.e. the same 2px gutter on the
 * other side. The numbers are the canvas's and are kept as the literals it
 * wrote rather than derived, because a derivation would invite someone to
 * "correct" the geometry.
 */
export const KNOB = {
  width: 34,
  height: 18,
  dot: 14,
} as const

export function knobTone(on: boolean): { background: string; left: string } {
  return {
    background: on ? "var(--accent)" : "var(--line-strong)",
    left: on ? "18px" : "2px",
  }
}

/* ── The split warning on "Where each fee settles" ──────────────────────── */

/**
 * Whether any fee category is split across more than one account —
 * `gateway.js`'s `pgSplitOn`.
 *
 * `FEETYPES.some(f => (g.routes[f[0]] || []).length > 1)`. One account is a
 * destination; two or more is a split, and a split is the only case the
 * warning below is true of.
 */
export function hasSplit(
  categories: ReadonlyArray<{ routes: ReadonlyArray<unknown> }>
): boolean {
  return categories.some((row) => (row.routes ?? []).length > 1)
}

/**
 * What a split actually does — `gateway.js`'s `pgSplitNote`, verbatim.
 *
 * THIS IS THE SENTENCE AN OPERATOR MOST NEEDS ON THIS CARD, and it was
 * missing. The card lets them divide a fee category across accounts by
 * percentage, which reads as an instruction to the gateway. It is not: the
 * provider settles the whole payment to one account and Qverse works out the
 * rest on paper. An operator who configured a 70/30 split believing the
 * gateway honoured it would expect money in an account that never receives
 * any, and would find out from a bursar rather than from this screen.
 *
 * Drawn as a warn block (MI:3534) and shown only when a split exists, which
 * is `hasSplit`.
 */
export function splitNote(provider: string | null | undefined): string {
  const named = providerName(provider) ?? "This gateway"

  return (
    `${named} settles each payment to one account — it has no split or ` +
    "sub-account API that Qverse can call. So the split is computed, not " +
    "executed: the full payment settles to the first account listed, Qverse " +
    "works out every other account's share per payment, and the settlement " +
    "report lists what the bursary must transfer on. Nothing moves " +
    "automatically."
  )
}

/**
 * How the gateway's own charge is handled on a split — `pgFeeAccNote`,
 * verbatim.
 *
 * Drawn under the chips that pick the bearing account. The chips are NOT
 * shipped — they write `g.feeAcc`, an account id, and `SettlementTermsStore`
 * answers `{gatewayFeeBearer, gatewayFeeBearers, remitAccountId}` with no
 * field for it. The sentence ships without them because it is true regardless
 * of which account bears the charge: it is what makes every other share
 * exact, and an operator reading a split needs it whether or not they can
 * choose the bearer yet.
 */
export const SPLIT_FEE_ACCOUNT_NOTE =
  "Shares are computed on the full amount the student paid. The gateway's charge isn't divided — it all comes off the account picked here, so every other share is exact."

/* ── The Provider card's verify-only legacy block ───────────────────────── */

/** This school's Credo history, as the gateway read answers it. */
export type GatewayLegacy = {
  credo?: { payments: number; last: string | null } | null
} | null

/**
 * The VERIFY-ONLY block's sentence — `gateway.js`'s `pgLegacy`, verbatim.
 *
 * "Credo · legacy — verifies this school's 1,284 past Credo payments (last 14
 * Aug 2026). No new checkout opens through it; it can't be selected."
 *
 * NULL WHEN THE SCHOOL HAS NO CREDO HISTORY, which is what `pgLegacyOn` gates
 * the block on — a school that never used Credo is not told about it.
 *
 * The count is grouped with thousands separators, as the canvas does
 * (`toLocaleString`), because the figure it carries is a payment count an
 * operator reads rather than a code.
 */
export function legacyNote(
  legacy: GatewayLegacy,
  day: (iso: string) => string
): string | null {
  const credo = legacy?.credo

  if (credo == null || credo.payments <= 0) return null

  const when = credo.last === null ? null : day(credo.last)

  // The canvas interpolates a date into the parenthesis; with none to put
  // there the clause goes rather than reading "(last )".
  const seen = when === null || when === "" ? "" : ` (last ${when})`

  return (
    `Credo · legacy — verifies this school's ${credo.payments.toLocaleString(
      "en-NG"
    )} past Credo payments${seen}. ` +
    "No new checkout opens through it; it can't be selected."
  )
}

/* --------------------------------- B183 §10 · What students see --------- */

/**
 * The gateway fee's rate and cap, as ONE pair.
 *
 * B184 ask 9: "Export one pair from `platform-gateway/drawn.ts`, have
 * `SettlementTermsCard` adopt it, and don't add a third literal."
 *
 * THE NUMBERS, NOT THE WORDS. B185 ask 5 ruled the pair as "the numbers: `150`
 * and `200000`, formatted at render. That way the pair survives a per-school
 * rate." A `"1.5%"` string would not survive it: the moment a rate is
 * per-school the string is false everywhere it was pasted, while a number
 * still divides.
 *
 * They mirror `FeeGatewayFee::BPS` and `FeeGatewayFee::CAP_MINOR`
 * (`app/Modules/Fee/Support/FeeGatewayFee.php:77,80`) and this module's test
 * pins them against that file, because a frontend constant that has drifted
 * from the one the money is actually priced with is the worst kind of
 * correct-looking copy — it reads as authoritative and nothing fails.
 *
 * A CONSTANT IS THE ONLY OPTION HERE, not a convenience: the backend serves
 * neither figure over any endpoint the console reads. Checked, not assumed.
 */
export const GATEWAY_FEE_BPS = 150
export const GATEWAY_FEE_CAP_MINOR = 200000

/**
 * "1.5%, capped at ₦2,000" — the fragment BOTH live surfaces interpolate.
 *
 * Shared rather than duplicated because the two sites word one fact:
 * `SettlementTermsCard`'s "Gateway fee (…) borne by" and B184 ask 8's "The
 * gateway fee (…) is deducted at settlement". One function is one place for a
 * rate change to land, which is the whole point of ask 9.
 *
 * TRAILING ZEROS GO. 150bps is "1.5%" and 200bps is "2%", never "2.0%" — a
 * locale format with no minimum does that by itself. The cap is grouped
 * `en-NG` exactly as `legacyNote` groups its payment count, so ₦2,000 keeps
 * its comma.
 */
export function gatewayFeeTerms(
  bps: number = GATEWAY_FEE_BPS,
  capMinor: number = GATEWAY_FEE_CAP_MINOR
): string {
  const rate = (bps / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })
  const cap = Math.round(capMinor / 100).toLocaleString("en-NG")

  return `${rate}%, capped at ₦${cap}`
}

/**
 * What the console knows about who bears this school's gateway charge.
 *
 * FOUR OPERANDS FROM TWO STORES — written out rather than inlined, because
 * B185 ask 3's wording names an operand that cannot carry the fact it is asked
 * to carry, and the next reader needs to know that before trusting the ruling's
 * literal words.
 *
 * Ask 3 reads "Credo, `credo_bearer` set to school or Qverse". `credo_bearer`
 * cannot be set to either: it is the provider's own payer/institution flag,
 * `'0'` or `'1'`, and `GatewayChargePayer::credoPayerPays` REFUSES anything
 * else rather than defaulting. The school/Qverse fact is a different column, in
 * a different table, on a different endpoint —
 * `settlement_terms.gateway_fee_bearer`, served as `terms.gatewayFeeBearer` by
 * `SettlementTermsStore::describe` — and `FeeGatewayFee.php:50` says so in as
 * many words: "deliberately NOT `credo_bearer` … a different question". So the
 * composer below reads ask 3's INTENT (school-or-Qverse) off the operand that
 * holds it, and ask 3's named operand for the payer branch only.
 *
 * BOTH READS ARE ALREADY MOUNTED on the Payments tab, so the card costs no
 * extra request: `useTenantGatewayConfig` serves the provider and the
 * `credo_bearer` row, and the shared `["institutions", tenantId, "settlement"]`
 * key — held by `SettlementRoutesCard`, `SettlementAccountsCard` and
 * `PaymentChangesCard` — serves the terms.
 */
export type StudentsSeeState = {
  /** `gateway_provider`; the EMPTY STRING for a school that has chosen none. */
  readonly provider: string
  /** `credo_bearer`: `"0"` the payer bears it, `"1"` the institution does. */
  readonly credoBearer: string | null
  /** `terms.gatewayFeeBearer` — `"school"` or `"qverse"`; null with no row. */
  readonly settlementBearer: string | null
  /** B184 ask 11: the school's SHORT name, never the generic "the school". */
  readonly shortName: string
}

/** `settlement_terms.gateway_fee_bearer`'s two members — `FeeGatewayFee::BEARERS`. */
const BEARER_SCHOOL = "school"
const BEARER_QVERSE = "qverse"

/**
 * What fills a slot the estate has no proper noun for — B188.
 *
 * Neither is a placeholder we chose: the gateway one is ruled for a provider
 * Design has not named, and the school one for a school with no short name,
 * "in every branch that interpolates it".
 */
const UNNAMED_GATEWAY = "the gateway"

const UNNAMED_SCHOOL = "this school"

/** `credo_bearer`'s two members — `GatewayChargePayer::CREDO_PAYER_PAYS` is "0". */
const CREDO_PAYER_PAYS = "0"
const CREDO_INSTITUTION_PAYS = "1"

/**
 * What the card renders: the sentence, the link beside it, and the ink.
 *
 * ONE COMPOSER RETURNING THREE THINGS, not three composers branching the same
 * six ways. B187 gave the link a per-branch table and the sixth state its own
 * colour, so each branch now decides a body, a link and a tone together — and
 * a second entry point that re-derived the branch would be a second place for
 * the table to drift from the ruling.
 *
 * `null` means render no card at all.
 */
export type StudentsSeeCopy = {
  /** The ruled sentence, already interpolated. */
  readonly body: string
  /** B187 ask 1's table: the ruled link text, or null where it draws none. */
  readonly link: string | null
  /**
   * Which ink the body takes. `muted` is the pane's subtitle colour,
   * `var(--txt3)`; `warn` is B187 ask 3's `var(--warn)` for the sixth state.
   * A token NAME rather than a CSS value, so the one place that knows this
   * card's chrome stays the component.
   */
  readonly tone: "muted" | "warn"
}

/**
 * "What students see" — B183 §10's redraw, as B184, B185 and B187 worded it.
 *
 * ===================================================================
 * THE SIX RULED BRANCHES, IN THE ORDER THEY ARE TESTED
 * ===================================================================
 * Branch numbers are B187's, which adopted the ones our B186 reply used.
 *
 *  5. NOT CREDO (B185 ask 3). Keyed on the PROVIDER and deliberately not on
 *     the served `bearerRecordable` flag, which looks like the predicate and
 *     is not: `GatewayChargePayer::RECORDS_THE_BEARER` held `[credo,
 *     globalpay]` when this was written and holds FOUR providers since the
 *     payer-bears ruling (credo, paystack, transactpay, globalpay), so that
 *     flag is TRUE for Global Pay, Paystack and TransactPay while ask 3 puts
 *     all three inside this branch by name. The gap keying on the flag would
 *     open has WIDENED since; it has not closed. `credo_bearer` is still the
 *     only bearer row among the
 *     declared gateway keys, so `provider !== "credo"` is the set ask 3 names.
 *     No link: B187 — "the sentence points at the statement, and there's
 *     nothing in Settlements to change".
 *  3. CREDO, PAYER BEARS (B184 ask 8, reworded by B185 ask 4, which dropped
 *     "shown at checkout" because QHub does not compose that display). No
 *     link: that fact is `credo_bearer`, not a Settlements field.
 *  6. CREDO, FLAG UNSET OR MALFORMED (B187 ask 3). This was silent until B187
 *     ruled against silence — "It's the only state that blocks money, and the
 *     one an operator can actually act on." It is the one branch in `warn`,
 *     and it carries no link because the fix is on Credo's gateway
 *     configuration, not in Settlements.
 *  1/2. CREDO, INSTITUTION BEARS, terms known (B184 ask 8's body, bearer named
 *     by B184 ask 11: the short name, or "Qverse"). Link: "Change in
 *     Settlements", because the bearer is set there.
 *  4. CREDO, INSTITUTION BEARS, NO TERMS ROW. **B187 SUPERSEDES B184 ask 10's
 *     sentence**: the body drops its final "Set it in Settlements." and the
 *     link carries it instead, so the action is not said twice. B185 ask 6
 *     still scopes this branch to `null` only — a row that defaulted to
 *     'school' is "the setting settlement actually runs on" and takes branch 1.
 *
 * ===================================================================
 * ONE STATE RENDERS NOTHING, DOWN FROM THREE
 * ===================================================================
 * B187 ask 3 worded the sixth state and B188 worded the other two, so the
 * silences this composer kept while the questions were open are gone:
 *
 *  - A PROVIDER DESIGN HAS NOT NAMED now takes **"the gateway"** (B188) —
 *    "a single possessive and true for any provider. Don't stay silent, and
 *    don't print the slug."
 *  - NO SHORT NAME now takes **"this school"** (B188), in every branch that
 *    interpolates it, capitalised at the head of the sixth state's sentence.
 *
 * What is left is one case, and B188 did not reach it:
 *
 *  - NO PROVIDER CHOSEN AT ALL. Not the same as an unnamed one — a school
 *    that has chosen no gateway takes no payments through any, so "Whether
 *    the gateway's charge is added at checkout" would describe a checkout
 *    that cannot happen. It renders nothing and is asked.
 */
export function studentsSee(state: StudentsSeeState): StudentsSeeCopy | null {
  const provider = state.provider.trim()

  /*
   * B188: a school with no short name takes **"this school"** rather than
   * silence — "The card is kept, as B184 ask 10 meant." So every branch that
   * interpolates the name has one to interpolate, and the only state this
   * composer still declines to word is a school that has chosen no provider
   * at all, which B188 did not reach and which takes no payments anyway.
   */
  const short = state.shortName.trim() || UNNAMED_SCHOOL

  if (provider === "") return null

  if (provider !== "credo") {
    /*
     * `GATEWAY_PROVIDER_NAMES` DIRECTLY, and deliberately not `providerName`.
     *
     * `providerName` falls through to the raw slug, which is the right answer
     * for a LABEL — a chip or a heading, where "the slug is a truthful label
     * where a guessed capitalisation is not". It is the wrong answer inside a
     * sentence, and this module already says so twenty lines up: `webhookSub`
     * reaches for the name map rather than the helper because the canvas does,
     * so "an unknown slug falls through to 'the school's gateway' rather than
     * to the slug itself — which is right in a sentence an operator is meant
     * to act on."
     *
     * Ask 3's slot is `{Gateway}`, capitalised, and every gateway it names is
     * a proper name. Rendering "Whether monnify's charge is added at checkout"
     * would put a word Design never worded into ruled copy. `webhookSub`'s own
     * generic cannot be borrowed into THIS sentence either — "the school's
     * gateway's charge" is a double possessive — so the honest answer is to
     * render nothing and ask.
     *
     * An earlier version of this used `providerName` AND a test pinned the
     * slug, so the test and the code agreed while both diverged from ask 3.
     * That is why the guard is written against the map it must be written
     * against, with the reason beside it.
     *
     * B188 RULED THE FALLBACK, so this branch is no longer silent: **"the
     * gateway"**, which "reads 'Whether the gateway's charge is added at
     * checkout or deducted at settlement…'. That's a single possessive and
     * true for any provider. Don't stay silent, and don't print the slug."
     */
    const gateway = GATEWAY_PROVIDER_NAMES[provider] ?? UNNAMED_GATEWAY

    return {
      body:
        `Students pay the invoice amount. Whether ${gateway}'s charge is ` +
        "added at checkout or deducted at settlement depends on the merchant " +
        "account. Each line on the monthly statement says which.",
      link: null,
      tone: "muted",
    }
  }

  const flag = (state.credoBearer ?? "").trim()

  if (flag === CREDO_PAYER_PAYS) {
    return {
      body:
        "Students pay the invoice amount plus the gateway's charge on top. " +
        "Nothing is deducted at settlement.",
      link: null,
      tone: "muted",
    }
  }

  if (flag !== CREDO_INSTITUTION_PAYS) {
    // B187 ask 3. The ledger refuses to guess here — `credoPayerPays` throws
    // `chargePayerUnknown` rather than defaulting — and so does this sentence:
    // it names the gap and makes no claim about who pays.
    /*
     * CAPITALISED HERE AND NOWHERE ELSE. B188 gives the sixth state's own
     * form: "This school's Credo charge setting is missing, …". The other two
     * branches interpolate mid-sentence and take the lower-case form.
     */
    const named = short === UNNAMED_SCHOOL ? "This school" : short

    return {
      body:
        `${named}'s Credo charge setting is missing, so its monthly ` +
        "statement can't be produced until Qverse sets it.",
      link: null,
      tone: "warn",
    }
  }

  const bearer = (state.settlementBearer ?? "").trim()

  if (bearer === BEARER_SCHOOL || bearer === BEARER_QVERSE) {
    const named = bearer === BEARER_QVERSE ? "Qverse" : short

    return {
      body:
        "Students pay the invoice amount. Nothing is added at checkout. " +
        `The gateway fee (${gatewayFeeTerms()}) is deducted at settlement ` +
        `and borne by ${named}.`,
      link: "Change in Settlements",
      tone: "muted",
    }
  }

  // B187 shortened this sentence so the link could carry its action; B184
  // ask 10's own final clause is now the link text below.
  return {
    body:
      "Students pay the invoice amount. Who bears the gateway fee isn't set " +
      `for ${short} yet.`,
    link: "Set it in Settlements",
    tone: "muted",
  }
}

import { z } from "zod"

/**
 * The console's gateway card — `GET /platform/tenants/{tenant}/gateway-config`,
 * served by `TenantGatewayConfigService::describe()`.
 *
 * A BARE BODY, no `{ data }` envelope: the controller answers
 * `response()->json($this->config->describe($tenant))` and nothing in the
 * `api` group wraps it — the same shape the settlements routes use.
 *
 * NOTHING HERE IS PARSED AT RUNTIME. This module follows platform-settlements:
 * the schemas are the one written record of the wire, read through `z.infer`.
 * That makes a field declared wrongly a lie in the types rather than a throw,
 * which is why every nullable below is checked against the emitting line
 * rather than against what a sample response happened to contain.
 */

/**
 * Whether the gateway can take money, and in which mode
 * (`GatewayReadiness::compose`, :533-542).
 *
 * Three values and no more: any blocking clause makes it `not_ready`,
 * otherwise it is the selected mode. LOWERCASE on the wire, unlike
 * `FeeOwnership` — this estate serves both casings and which is which is a
 * per-enum fact, not a rule.
 */
export const GATEWAY_STATUSES = [
  "not_ready",
  "ready_test",
  "ready_live",
] as const

/** What an unmet clause stops (`BLOCKS_*`, :109-115). */
export const CLAUSE_BLOCKS = [
  "checkout",
  "verify",
  "webhook",
  "go_live",
] as const

/**
 * A clause's state (`STATE_*`, :206-212).
 *
 * FOUR, NOT TWO. The canvas's checklist draws a tick or a cross and has no
 * third mark; `not_applicable` (a clause this provider does not have) and
 * `pending_slice` (one whose backing is not built) are both real and both
 * undrawn, which is why no checklist is rendered from this yet.
 */
export const CLAUSE_STATES = [
  "met",
  "unmet",
  "not_applicable",
  "pending_slice",
] as const

/** Who a clause sends an operator to — the WRITER of the row it resolved. */
export const CLAUSE_OWNERS = ["platform", "institution", "ops"] as const

/**
 * One clause of the readiness register.
 *
 * `sentenceKey` IS AN ADDRESS AND NEVER THE COPY, which GatewayReadiness
 * states in as many words (:288-296): "two fields that must agree are two
 * chances to disagree". There is no copy behind those addresses anywhere in
 * either repo — no lang file, no map — so a surface cannot render this
 * register today. Typed now because the field exists and a later slice will
 * need it the moment the sentences are written.
 *
 * `owner` is the writer of the row the clause ACTUALLY RESOLVED TO, not the
 * register's declared one. For `globalpay_public_key` those differ: Design
 * owns the value to the institution and the platform writes the row.
 */
export const readinessClauseSchema = z
  .object({
    code: z.string(),
    /*
     * `sentenceKey`, NOT `sentence_key` — B144 §C1's prerequisite.
     *
     * The server's own register names it `sentence_key`
     * (`GatewayReadiness.php:473`), and this schema copied that spelling. But
     * the CONSOLE's service camelCases it on the way out, deliberately:
     * `TenantGatewayConfigService.php:920` maps `'sentenceKey' =>
     * $clause['sentence_key']`, because "a response carrying `sentence_key`
     * beside `requiredFor` would" be inconsistent with the rest of the
     * envelope. So the wire this schema describes sends camelCase.
     *
     * A TYPE LIE RATHER THAN A THROW, which is why it survived. Nothing
     * `.parse()`s a response with this schema — it is consumed only through
     * `z.infer` (`types/index.ts:19`) and the service casts the body
     * (`platform-gateway.service.ts:22`). So TypeScript promised a `string`
     * and the runtime held `undefined`, and every row of B144 §C1's
     * eleven-key readiness card would have rendered a blank sentence with
     * both halves of the code looking well-formed.
     */
    sentenceKey: z.string(),
    owner: z.string(),
    blocks: z.string(),
    state: z.string(),
    /** The settings row behind the clause, when one backs it. */
    key: z.string().nullable(),
  })
  .passthrough()

/**
 * One configurable row.
 *
 * `owner` IS NOT WRITABILITY and a surface must not read it as such. It is
 * Design's declaration of whose VALUE this is; who may put bytes in the row
 * is a second question, answered by `GatewayKeys::writerOf()` and not
 * currently on this payload. The two differ for exactly one row today —
 * `globalpay_public_key`, owner `institution`, written by the platform
 * because it is the AES key a Global Pay delivery is decrypted with.
 *
 * `value` is null for a secret: those are stored encrypted and never read
 * back. `set` is how a surface knows the difference between "no value" and
 * "a value it may not see".
 */
export const gatewayRowSchema = z
  .object({
    key: z.string(),
    label: z.string(),
    kind: z.string(),
    owner: z.string(),
    /**
     * WHETHER THIS CONSOLE MAY WRITE THE ROW — `GatewayKeys::
     * isPlatformWritten()`, and the only field that answers it.
     *
     * `owner` is Design's, and it is NOT this question: `globalpay_public_key`
     * is declared institution-owned and is the platform's to write, because
     * it is the AES key a Global Pay delivery is decrypted with. The schema
     * suite beside this file has said so since the second provider landed —
     * "A console grading its Edit buttons off this field would disable the one
     * Global Pay row it can actually write" — and the card did exactly that
     * until the API served this.
     *
     * OPTIONAL, because a console deployed against an API that predates the
     * field must not throw on a parse. Absent falls back to the old test,
     * which is wrong for one row out of fourteen rather than for all of them.
     */
    platformWritten: z.boolean().optional(),
    requiredFor: z.string(),
    set: z.boolean(),
    value: z.string().nullable(),
  })
  .passthrough()

/** One provider the estate knows about. */
export const gatewayProviderSchema = z
  .object({
    provider: z.string(),
    hasAdapter: z.boolean(),
    /**
     * Whether this provider OPENS CHECKOUTS, which is not the same as having
     * an adapter — and the difference is Credo.
     *
     * B84 made Credo verify-only: its adapter stays registered so historical
     * payments keep verifying, and it "never opens a checkout and isn't
     * selectable". `hasAdapter` is true of it, so a picker built on that would
     * offer a provider the pointer refuses and a school that could not take a
     * payment. This is the flag the chips are drawn from, and it is the same
     * set `choicesFor()` validates the write against.
     *
     * The server has answered it since the card shipped; the schema simply did
     * not declare it, and `.passthrough()` kept it flowing.
     */
    opensCheckouts: z.boolean(),
    /**
     * Whether QHub can SAY WHO BORE THIS PROVIDER'S CHARGE once the money has
     * moved — B186, and the third term of the disabled chip's predicate,
     * `hasAdapter && opensCheckouts && !bearerRecordable`.
     *
     * It is a fourth and different question from the three flags beside it.
     * `hasAdapter` says this build can talk to the provider; `opensCheckouts`
     * says new money may be taken through it; `servesWebhook` says it can
     * receive a delivery; this says a statement can be issued afterwards.
     * Paystack and TransactPay are where it differs from `opensCheckouts` on
     * a live provider: both have adapters, both open checkouts, and the
     * pointer write refuses to store either because no bearer can be recorded
     * for them.
     *
     * `.default(true)` AND NOT `.optional()`, AND THE DIRECTION IS THE WHOLE
     * DECISION. The field is absent only against an API older than the commit
     * that added it. Left `.optional()`, it parses to `undefined`, and
     * `!undefined` is TRUE — so every connected, selectable provider would
     * draw disabled, at every school, with a reason line under a row where
     * nothing can be chosen. Global Pay works everywhere and would be the
     * loudest casualty. Defaulting to `true` instead keeps exactly today's
     * drawing on an older API: the chips stay selectable and the pointer
     * write's own 422 remains the only refusal, which is the state the estate
     * is in right now.
     *
     * Required (`z.boolean()`) was the other candidate and is worse than
     * both: an older API fails the whole parse and blanks the card, turning a
     * missing flag into a missing page.
     */
    bearerRecordable: z.boolean().default(true),
  })
  .passthrough()

/**
 * The whole card.
 *
 * `mode` and `modeLabel` are null when the selected provider has no adapter:
 * `describe()` only asks the registry for a mode behind `hasAdapter`
 * (TenantGatewayConfigService:670), which is the guard a latent 500 sits
 * behind.
 *
 * `webhookUrl` is null when the school has no custom domain. It is NOT
 * composed client-side: the shipped SecretsCard builds a Credo-shaped bare
 * path (SecretsCard.tsx:229-238) while `Tenant::webhookUrl` appends the
 * provider segment for Global Pay (Tenant.php:475-479), so the two disagree
 * and only this one is authoritative.
 */
export const gatewayConfigSchema = z
  .object({
    provider: z.string(),
    hasAdapter: z.boolean(),
    providers: z.array(gatewayProviderSchema),
    mode: z.string().nullable(),
    modeLabel: z.string().nullable(),
    /**
     * The host a charge actually reaches — live or sandbox, by this school's
     * mode (MI:3494's `pgHost`).
     *
     * Null when the selected provider has no adapter: there is no client to
     * ask, and the card draws the drawn em dash rather than guessing an
     * address from the provider's name.
     */
    apiHost: z.string().nullable(),
    /**
     * This school's Credo history, for the verify-only block (MI:3491).
     * Null when it has none — a school that never used Credo is not told
     * about it.
     */
    legacy: z
      .object({
        credo: z
          .object({ payments: z.number(), last: z.string().nullable() })
          .nullish(),
      })
      .nullish(),
    status: z.string(),
    webhookUrl: z.string().nullable(),
    readiness: z.array(readinessClauseSchema),
    data: z.array(gatewayRowSchema),
  })
  .passthrough()

/** `PUT …/gateway-config/{key}` — the value, and nothing else. */
export const setGatewayRowSchema = z.object({
  value: z.string().min(1),
})

/**
 * The refusals this pair answers with, by status.
 *
 * `INSTITUTION_OWNED_KEY` is the one worth naming: it means the row is the
 * SCHOOL's to write in its own settings, and after the write-authority fix
 * it no longer catches `globalpay_public_key`.
 */
export const GATEWAY_REFUSAL_CODES = [
  // 404
  "UNKNOWN_GATEWAY_KEY",
  // 422
  "INSTITUTION_OWNED_KEY",
] as const

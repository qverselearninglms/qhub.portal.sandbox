"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useRef, useState } from "react"
import { toast } from "sonner"

import { envelopeMessage } from "@/lib/api-error"
import apiClient from "@/lib/clients/apiClient"

/**
 * The provider credentials an institution runs on (README D10, ITEM 16, Q23),
 * lifted from MI:2882-2915 and MI:6918-6956.
 *
 * Write-only in the strict sense the copy promises: nothing on this card ever
 * reads a value back. The GET answers whether a row holds one and which
 * health line to draw; the PUT answers the same two things about the row it
 * just wrote. A value exists on this screen for exactly as long as the entry
 * panel is open, in a password field, and the save closes the panel — see
 * `entryAfterStore`.
 *
 * Between the affirmative and the answer it waits in one box (`beginStore`
 * puts it there, `storeOptions` empties it however the write settles) rather
 * than in react-query's variables, which outlive a write by minutes and are
 * printed verbatim by the devtools this app mounts in development. What
 * react-query is handed is the key.
 *
 * Deliberately outside the 30-minute infrastructure write window (Q23). Each
 * write is confirmed and logged individually instead, and the card says so.
 * The confirmation is the drawn entry panel itself: it is opened from one
 * row, names that one key, and takes a second deliberate act to store. The
 * wire carries the same confirmation — `confirm` is the key being written, so
 * one "yes" can never cover a credential the operator was not looking at.
 * There is no second dialog because the handoff draws none, and a confirm
 * needs words nobody has written.
 */

/** Q23: "Minimum 8 characters (enforced + stated)." Stated in the panel. */
export const MINIMUM_SECRET_LENGTH = 8

/** What the API answers about one row. Never a value — there is no field. */
export type SecretRow = {
  key: string
  set: boolean
  /**
   * When the row was last stored. Answered by the API, drawn nowhere: the
   * canvas draws a key, a state and an action, and a timestamp beside "Not
   * set" would be the moment a credential was emptied posing as the moment it
   * was set.
   */
  setAt: string | null
}

/** GET /platform/tenants/{id}/secrets. */
export type SecretsRead = { data: SecretRow[]; health: string }

/** PUT /platform/tenants/{id}/secrets/{key}. */
export type SecretWrite = { data: SecretRow; health: string }

/** The key being entered, and what has been pasted for it so far. */
export type SecretEntry = { key: string; value: string }

/**
 * The health lines, one per code the API answers.
 *
 * The API names which line (W2-INF-4 returns a code, never copy); the console
 * draws the sentence. Q23 scopes the health table to payments and live only.
 * There was a sixth key outside that scope — the LMS token — and it is gone
 * with the integration, so the card now draws five rows, all of them in
 * scope. D-17's "no LMS product name on this card" is satisfied by absence.
 *
 * Four are MI:6932-6937 verbatim. Two are not, for reasons that are rulings
 * rather than taste:
 *
 *  - LIVE_MISSING is README 1248-1249. The canvas falls through to "All five
 *    set" when the payment secrets are in and the SDK pair is not; the README
 *    gives that case its own line and the README wins.
 *  - LIVE_KEYS_NO_WEBHOOK withholds one clause of the drawn line. The canvas
 *    says the provider webhook "only reconciles". That is true of LIVE status
 *    and false of attendance: who was in the room comes only from provider
 *    deliveries, so with no webhook secret every class sweeps as unmeasured —
 *    no attendance rows, attendance_swept_at set. The line now says what it
 *    can prove, in the drawn wording around it (wave 1 close-out, carried
 *    from W1-LIVE-2).
 *
 * PAYMENTS_MISSING NAMES NO PROVIDER SINCE B84, and the replacement is
 * Design's own sentence rather than this console's paraphrase. The line used
 * to quote the refusal as "Credo is not configured", which was the operator
 * sentence CredoGatewayClient raised; B84 makes Credo verify-only and Global
 * Pay the provider new checkouts open through, so a line naming Credo would
 * tell an operator to go and fill in rows for a gateway that no longer takes
 * money. Design rules the quoted refusal "Online payments aren't set up for
 * this school yet." — a sentence naming no provider, which is also the shape
 * the backend actually serves a payer (GatewayPayerRefusal::PAYER_PAUSED names
 * none either). The words around the quotation are the drawn ones and are
 * untouched; the quotation carries its own full stop, so no second one follows
 * it.
 */
export const HEALTH_LINES: Record<string, string> = {
  NONE_SET:
    "Nothing set — gateway payments refuse and live classes cannot open until these land.",
  LIVE_KEYS_NO_WEBHOOK:
    "SDK keys set · webhook secret missing — rooms open and go LIVE when the host arrives, but no attendance is recorded; store the secret BEFORE registering the URL or every delivery is refused.",
  PAYMENTS_MISSING:
    "Live classes fully configured · payment secrets missing — gateway payments refuse with “Online payments aren't set up for this school yet.”",
  LIVE_MISSING: "Payment secrets set · live keys missing — rooms cannot open.",
  ALL_SET:
    "All five set · payments and live classes fully configured for this school.",
}

/**
 * Which sentence the health row carries, or null for a code this console does
 * not know.
 *
 * Null rather than a guess: a card whose whole job is to say what is missing
 * must not invent a claim about money from a code it cannot read. The row
 * collapses and the rows above it still say, key by key, what is set.
 */
export function healthLine(health: string | undefined): string | null {
  if (health === undefined) return null

  return HEALTH_LINES[health] ?? null
}

/**
 * The health row's dot and band (MI:6939-6940).
 *
 * The canvas computes these from its own booleans — good when all five are
 * in, warn when either half is, negative when neither is — which the codes
 * reproduce exactly: NONE_SET is the "neither" arm, ALL_SET the "all" arm,
 * and every remaining code is reached only with one half already configured.
 *
 * The one substitution: the canvas's good tone is `var(--good, #4C9F70)`, and
 * `--good` is not a token this product defines, so the literal green would be
 * the colour that actually rendered — in both themes. The shipped good tone
 * on this very surface is `var(--accent)` (MediaTab, OperationsPage, the
 * Database card's own badge). The band stays the drawn `--accent-soft`.
 */
export function healthTone(health: string | undefined): {
  tone: string
  bg: string
} {
  if (health === "ALL_SET") {
    return { tone: "var(--accent)", bg: "var(--accent-soft)" }
  }

  if (health === "NONE_SET") {
    return { tone: "var(--neg)", bg: "var(--neg-bg)" }
  }

  return { tone: "var(--warn)", bg: "var(--warn-bg)" }
}

/** A row's state words, their tone, and what the action offers (MI:6925-6929). */
export function rowState(set: boolean): {
  state: string
  tone: string
  actLabel: string
} {
  return set
    ? {
        state: "Set · stored encrypted · never shown",
        tone: "var(--txt3)",
        actLabel: "Replace",
      }
    : { state: "Not set", tone: "var(--neg)", actLabel: "Enter" }
}

/**
 * Whether what has been pasted is storable.
 *
 * Eight characters, counted the way the API counts them — trimmed. The canvas
 * counts the raw string (`length > 7`), which would light the affirmative for
 * eight spaces and earn a 422 from a write the operator was told was ready.
 * Matching the server's own rule is not a visual decision.
 */
export function canStore(value: string): boolean {
  return value.trim().length >= MINIMUM_SECRET_LENGTH
}

/** The affirmative's treatment, live or inert (MI:6952-6953). */
export function storeTone(value: string): {
  background: string
  color: string
} {
  return canStore(value)
    ? { background: "var(--accent)", color: "#fff" }
    : { background: "var(--line-strong)", color: "var(--txt4)" }
}

/**
 * The body of a write.
 *
 * `confirm` carries the key being stored rather than a bare true: W2-INF-4
 * refuses any other value, which is what stops one confirmation from covering
 * a credential the operator was not looking at.
 */
export function storeBody(entry: SecretEntry): {
  value: string
  confirm: string
} {
  return { value: entry.value, confirm: entry.key }
}

/**
 * The entry state after a stored write: none.
 *
 * The panel is the only place on this console a secret exists, so closing it
 * is what makes "never displayed" true a moment after it was pasted. Nothing
 * else on this card can hold a value — the rows are built from `key`, `set`
 * and a state string.
 */
export function entryAfterStore(): SecretEntry | null {
  return null
}

/**
 * The webhook URLs to register with the providers (MI:6948-6949), or null.
 *
 * Q15 puts these on the instant address permanently — stable and independent
 * of a certificate the school's own domain may not have yet. Until D5's
 * instant address is switched on there is no such host to name, so Q13's rule
 * stands in: the address links actually use, which is the institution's
 * primary domain and is what the infrastructure read already answers.
 *
 * With no host at all the block is withheld rather than drawn around a blank:
 * the same rule the sign-in chrome follows (`drawsHost`, bundle 62 ruling
 * 6e). A URL with a hole in it is one somebody pastes into a provider
 * dashboard.
 */
export function webhookUrls(
  host: string | null | undefined
): { pay: string; live: string } | null {
  const named = host?.trim() ?? ""

  if (named === "") return null

  return {
    pay: `https://${named}/api/v1/fees/payments/webhook`,
    live: `https://${named}/api/v1/live/webhook`,
  }
}

const AUTH = { access_token: true } as const

const base = (tenantId: number) => `/platform/tenants/${tenantId}/secrets`

export const secretsKeys = {
  tenant: (id: number) => ["platform-tenant-secrets", id] as const,
}

/**
 * Kept here rather than in the shared infrastructure service because this is
 * the only surface that speaks to these two endpoints, and because nothing
 * that reads infrastructure should acquire a function that takes a secret.
 */
export const tenantSecretsService = {
  index: (tenantId: number) => apiClient.get<SecretsRead>(base(tenantId), AUTH),

  store: (tenantId: number, entry: SecretEntry) =>
    apiClient.put<SecretWrite, ReturnType<typeof storeBody>>(
      `${base(tenantId)}/${encodeURIComponent(entry.key)}`,
      storeBody(entry),
      AUTH
    ),
}

/**
 * What the affirmative does.
 *
 * The paste goes into a holder the write reads once, and what react-query is
 * handed as the mutation's variable is the KEY. That is the difference
 * between a credential that exists for exactly as long as the entry panel is
 * open — which is what this card's copy promises — and one that sits in the
 * MutationCache after the write settles, readable at `store.variables` and
 * printed verbatim by the query devtools this app mounts in development
 * (Providers.tsx). A card whose whole subject is "never shown again" must not
 * leave the value somewhere a panel can show it.
 *
 * The eight-character rule is applied here as well as on the control: the
 * affirmative is already inert below eight, and a second refusal is one line.
 */
export function beginStore(
  entry: SecretEntry | null,
  pending: { current: string },
  mutate: (key: string) => void
): void {
  if (entry === null || !canStore(entry.value)) return

  pending.current = entry.value
  mutate(entry.key)
}

/**
 * The write, as the options react-query is given.
 *
 * Built by a function rather than written inline so that every arm of it can
 * be driven directly: what a write sends, what a stored write leaves behind,
 * what a refusal says, and what happens however the write settles.
 */
export function storeOptions({
  tenantId,
  readPending,
  dropPending,
  setEntry,
  invalidate,
}: {
  tenantId: number
  /** The paste this write is for, read once, when the write is sent. */
  readPending: () => string
  /** Drop it. Called however the write settles. */
  dropPending: () => void
  setEntry: (entry: SecretEntry | null) => void
  invalidate: () => void
}) {
  return {
    mutationFn: (key: string) =>
      tenantSecretsService.store(tenantId, { key, value: readPending() }),

    // The saver is never notified of their own action (README 1249-1250): no
    // bell entry, and nothing to read but the row, which now says
    // "Set · stored encrypted · never shown". The write is on the trail.
    // Closing the panel is what makes "never displayed" true a moment after
    // the paste — it is the only place on this console a value exists.
    onSuccess: () => setEntry(entryAfterStore()),

    // The API's own words, not a generic failure: a refused write here is
    // either the eight-character rule or W2-INF-4's 500 for a write whose
    // audit row could not be written, and that second one is the difference
    // between "nothing was stored" and "something was stored untraceably".
    // The panel stays open, holding what was pasted, so a retry costs a click.
    onError: (error: unknown) =>
      toast.error("That operation did not run", {
        description: envelopeMessage(error, "Nothing was changed."),
      }),

    // However the write settles. The plaintext the write was holding is
    // dropped whether the server took it or not; and the read is re-asked on
    // a refusal as well as on a success, because an ambiguous failure — a
    // timeout, a connection dropped after the row was written — must not
    // leave the rows and the health line asserting a state nobody has
    // checked since.
    onSettled: () => {
      dropPending()
      invalidate()
    },
  }
}

/**
 * The credentials card, and the entry panel that is its only write surface.
 *
 * Two siblings rather than one nested block, because the canvas draws them as
 * two cards in the same column (MI:2883, MI:2911) and the column's own gap is
 * what separates them.
 */
export function SecretsCard({
  tenantId,
  host,
}: {
  tenantId: number
  /** The school's served host (Q13), from the infrastructure read. */
  host: string | null
}) {
  const queryClient = useQueryClient()
  const [entry, setEntry] = useState<SecretEntry | null>(null)
  /**
   * Where a paste waits for its write, and nowhere else.
   *
   * A ref rather than the mutation's variables: react-query keeps
   * `mutation.state.variables` after a write settles and only collects it
   * minutes after the last observer goes away, so the value would outlive the
   * panel that promised it would not.
   */
  const pending = useRef("")

  const { data } = useQuery({
    queryKey: secretsKeys.tenant(tenantId),
    queryFn: () => tenantSecretsService.index(tenantId),
    enabled: Number.isFinite(tenantId) && tenantId > 0,
  })

  const store = useMutation(
    /*
     * The two closures below touch the paste, and are invoked only by
     * react-query's mutation lifecycle — when the write is sent and when it
     * settles. Neither runs during a render, and nothing on this card renders
     * from them; the lint rule cannot see either fact. Holding the paste off
     * to one side is the whole point: a mutation's variables survive the
     * write by minutes and are printed by the devtools this app mounts in
     * development, so the value must not be one.
     */
    // eslint-disable-next-line react-hooks/refs -- read only inside the mutation's own callbacks, never during a render
    storeOptions({
      tenantId,
      readPending: () => pending.current,
      dropPending: () => {
        pending.current = ""
      },
      setEntry,
      invalidate: () =>
        void queryClient.invalidateQueries({
          queryKey: secretsKeys.tenant(tenantId),
        }),
    })
  )

  const rows = data?.data ?? []
  const line = healthLine(data?.health)
  const tone = healthTone(data?.health)
  const hooks = webhookUrls(host)

  return (
    <>
      <div
        style={{
          background: "var(--card)",
          borderRadius: 18,
          boxShadow: "var(--shadow-card)",
          padding: "16px 20px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ fontSize: 14, fontWeight: 600 }}>Secrets</div>
          <span style={{ fontSize: 10, color: "var(--series2)" }}>
            + net-new
          </span>
        </div>
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 3 }}>
          Write-only — entered once, stored encrypted, never shown again;
          replacing is the only edit. Each write is confirmed and logged
          individually; the 30-minute writes gate does not apply here.
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            marginTop: 12,
          }}
        >
          {/* Every key the API answers, in the order it answers them — six,
              not the canvas's five: a credential with no row here has no
              write surface anywhere in the product (D10 keeps these rows out
              of the school's own App Config list). */}
          {rows.map((row) => {
            const state = rowState(row.set)

            return (
              <div
                key={row.key}
                style={{
                  display: "grid",
                  gridTemplateColumns: "190px minmax(0,1fr) auto",
                  columnGap: 12,
                  alignItems: "center",
                  padding: "8px 10px",
                  background: "var(--panel)",
                  borderRadius: 10,
                }}
              >
                <div className="qhub-mono" style={{ fontSize: 11 }}>
                  {row.key}
                </div>
                <div style={{ fontSize: 11.5, color: state.tone }}>
                  {state.state}
                </div>
                <button
                  type="button"
                  onClick={() => setEntry({ key: row.key, value: "" })}
                  disabled={store.isPending}
                  style={{
                    fontSize: 11.5,
                    fontWeight: 500,
                    color: "var(--txt2)",
                    border: "1px solid var(--line-strong)",
                    borderRadius: 8,
                    padding: "5px 12px",
                    cursor: store.isPending ? "default" : "pointer",
                    whiteSpace: "nowrap",
                    background: "transparent",
                    fontFamily: "inherit",
                  }}
                >
                  {state.actLabel}
                </button>
              </div>
            )
          })}
        </div>

        {/* Drawn only once the API has said which line is true. A health
            claim about payments assembled from no reading is the one thing
            this row exists to prevent. */}
        {line !== null && (
          <div
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 9,
              background: tone.bg,
              borderRadius: 10,
              padding: "9px 12px",
              marginTop: 10,
            }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: 999,
                background: tone.tone,
                marginTop: 4,
                flex: "0 0 7px",
              }}
            />
            <div
              style={{
                fontSize: 11.5,
                color: "var(--txt2)",
                lineHeight: 1.55,
              }}
            >
              {line}
            </div>
          </div>
        )}

        {hooks !== null && (
          <div
            style={{
              fontSize: 11,
              color: "var(--txt4)",
              marginTop: 10,
              lineHeight: 1.6,
            }}
          >
            Webhook URLs to register with the providers — on this school&rsquo;s
            live host:
            <br />
            <span
              className="qhub-mono"
              style={{ fontSize: 10.5, color: "var(--txt3)" }}
            >
              {hooks.pay}
            </span>
            <br />
            <span
              className="qhub-mono"
              style={{ fontSize: 10.5, color: "var(--txt3)" }}
            >
              {hooks.live}
            </span>
          </div>
        )}
      </div>

      <SecretEntryPanel
        entry={entry}
        storing={store.isPending}
        onChange={(value) =>
          setEntry((open) => (open === null ? null : { ...open, value }))
        }
        onCancel={() => setEntry(null)}
        onStore={() => beginStore(entry, pending, store.mutate)}
      />
    </>
  )
}

/**
 * Where a credential is pasted, and the only place on this console one exists.
 *
 * Exported so the promise the copy makes can be tested as a promise: with no
 * entry open this renders nothing at all, which is the state a stored write
 * leaves behind.
 */
export function SecretEntryPanel({
  entry,
  storing,
  onChange,
  onCancel,
  onStore,
}: {
  entry: SecretEntry | null
  storing: boolean
  onChange: (value: string) => void
  onCancel: () => void
  onStore: () => void
}) {
  if (entry === null) return null

  const ready = canStore(entry.value)

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "16px 20px",
        borderLeft: "3px solid var(--series2)",
      }}
    >
      {/* "Enter {key}" whether the row is empty or being replaced — the
          canvas titles both the same way (MI:6950). */}
      <div style={{ fontSize: 13, fontWeight: 600 }}>Enter {entry.key}</div>
      <div
        style={{
          fontSize: 11.5,
          color: "var(--txt4)",
          margin: "3px 0 10px",
        }}
      >
        Pasted once, stored encrypted, never displayed. At least 8 characters.
        Closing without saving stores nothing.
      </div>

      <input
        type="password"
        value={entry.value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Paste the secret"
        aria-label={`Enter ${entry.key}`}
        // Non-visual, and the shipped treatment for the value of a secret
        // setting (SettingFormModal, PlatformTeamPanel): without it a browser
        // may autofill the operator's own platform password into a field that
        // writes a school's provider credential, and may offer to save that
        // credential into the operator's personal vault.
        autoComplete="new-password"
        className="qhub-mono"
        style={{
          width: "100%",
          background: "var(--panel)",
          border: "1px solid var(--line-strong)",
          borderRadius: 10,
          padding: "10px 13px",
          fontSize: 12.5,
          color: "var(--txt)",
          // No inline `outline`: the ruled ring — "2px accent outline, 2px
          // offset" (bundle 65 ruling #8, README:1418-1419) — is a stylesheet
          // rule in platform-tokens.css, and an inline outline beats it
          // outright.
        }}
      />

      <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
        <button
          type="button"
          onClick={onCancel}
          style={{
            fontSize: 12,
            color: "var(--txt3)",
            padding: "8px 6px",
            cursor: "pointer",
            background: "none",
            border: "none",
            fontFamily: "inherit",
          }}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onStore}
          // The eight-character rule, on the control rather than in a toast
          // after the fact: the panel has already stated it.
          disabled={!ready || storing}
          style={{
            marginLeft: "auto",
            ...storeTone(entry.value),
            fontSize: 12,
            fontWeight: 500,
            padding: "8px 16px",
            borderRadius: 9,
            cursor: ready && !storing ? "pointer" : "default",
            border: "none",
            fontFamily: "inherit",
          }}
        >
          Store encrypted
        </button>
      </div>
    </div>
  )
}

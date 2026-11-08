"use client"

import { writeFailure } from "@/modules/platform-fee-collection/drawn"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"

import apiClient from "@/lib/clients/apiClient"
import { providerName } from "@/modules/platform-gateway/drawn"

/**
 * The gateway keys a school's checkouts actually run on — MI `dTabPay`, the
 * Provider and Keys cards.
 *
 * ===================================================================
 * THE SCREEN THAT EXISTED WAS REPORTING THE WRONG THING
 * ===================================================================
 * The one credentials surface in the console writes the legacy CREDO key set
 * and reports "payments fully configured" from it. Credo is kept only so
 * historical payments still verify; new checkouts run on Global Pay, whose
 * keys had no screen at all. So an operator could read a green line on a
 * school that could not take a payment — which is worse than a missing
 * screen, because a missing one sends somebody looking.
 *
 * ===================================================================
 * IT OFFERS ONLY WHAT THE SERVER WILL ACCEPT
 * ===================================================================
 * `GatewayKeys` marks every descriptor `owner: platform` or
 * `owner: institution`, and PUT /gateway-config/{key} answers 422
 * INSTITUTION_OWNED_KEY for the second kind. `globalpay_merchant_id` is one of
 * those: it is the school's own merchant account, created on the school's App
 * Config screen, and no amount of console UI can set it.
 *
 * So institution-owned rows are LISTED AND NOT EDITABLE, with who owns them
 * said in words. Drawing an input that the server refuses would be the surface
 * offering something and the API taking it away — the exact failure the
 * project's disciplines name.
 *
 * ===================================================================
 * WRITE-ONLY, SO "SET" IS ALL THERE IS TO SHOW
 * ===================================================================
 * Credentials are entered, stored encrypted and never shown again; replacing
 * is the only edit. The card therefore shows whether a row exists, never a
 * value, and a filled input is a replacement rather than a correction.
 */

/**
 * ONE CREDENTIAL ROW, as `TenantGatewayConfigService::describe()` actually
 * returns it.
 *
 * TYPED FROM THE ENDPOINT AND NOT FROM THE CANVAS, which is what went wrong
 * the first time: this was written as `{ key, group, label, kind, owner, mode }`
 * with the rows under `descriptors` and a separate `credentials` map, none of
 * which the API has. The real payload is
 * `{ provider, hasAdapter, providers, mode, modeLabel, status, webhookUrl,
 * readiness, data }` with the rows under `data`, each carrying its own `set`.
 * `data.descriptors.map` therefore read `undefined.map` and white-screened the
 * whole Payments tab.
 *
 * `set` REPLACES THE OLD credentials LOOKUP. Whether a credential exists is the
 * row's own fact, so there is nothing to cross-reference and no second shape to
 * get wrong. The value is never sent back — `value` is null for a secret —
 * which is why the input is a replacement rather than a correction.
 */
type CredentialRow = {
  key: string
  label: string
  kind: string
  /** Design's ownership. NOT a writability test — see the gate below. */
  owner: string
  /** Whether THIS console may write the row (`isPlatformWritten`). */
  platformWritten?: boolean
  requiredFor: string
  set: boolean
  value: string | null
}

type GatewayConfig = {
  provider: string
  hasAdapter: boolean
  mode: string | null
  /** The credential rows. Named `data` by the endpoint, aliased on use below. */
  data: CredentialRow[]
  providers: {
    provider: string
    hasAdapter: boolean
    opensCheckouts: boolean
    /** B172 §3 — whether this provider can RECEIVE a delivery. */
    servesWebhook: boolean
  }[]
}

const PLATFORM = "platform"

/**
 * The tier chip beside a key's label — `k.tier` / `k.tierC` (MI:3501).
 *
 * `gateway.js:153` derives it: `s[3] === "checkout" ? "Before checkout" :
 * "Before verify"`, in `var(--series2)` and `var(--warn)` respectively. B84's
 * rule is what it is for — a checkout never opens unless BOTH tiers are
 * complete, so "which of the two does this row block" is the question an
 * operator is actually asking of this list.
 *
 * It reads `requiredFor`, which the API already serves
 * (`TenantGatewayConfigService::describe()`, the row's `'requiredFor' =>
 * $descriptor['required_for']`).
 *
 * NO CHIP FOR `nothing`. The canvas's derivation is a two-armed ternary, so a
 * third tier has no drawn treatment — and one row really is in it,
 * `globalpay_base_url` (`GatewayKeys.php`, `required_for` FOR_NOTHING). Its
 * own declaration explains why: there is no readiness clause for a missing
 * API host, an unset host defaults to the documented one, "so unset is a
 * configured state and never a gap". A chip reading "Before checkout" on it
 * would contradict the register. Returning null is the honest answer until
 * Design draws a third.
 */
function tierChip(
  requiredFor: string
): { label: string; color: string } | null {
  if (requiredFor === "checkout") {
    return { label: "Before checkout", color: "var(--series2)" }
  }

  if (requiredFor === "verify") {
    return { label: "Before verify", color: "var(--warn)" }
  }

  return null
}

/**
 * The state line under a key's label — `k.state` / `k.stateC` (MI:3501).
 *
 * `gateway.js:150` is `v ? (s[2] ? "Set · stored encrypted · never shown" :
 * v.val) : "Not set"`, toned `var(--txt2)` when set and `var(--neg)` when not.
 *
 * THREE STATES, AND THE SHIPPED CARD HAD ONE AND A HALF. It printed a
 * right-aligned "Set" / "Not set" and never a value — so a row the API
 * discloses IN FULL was displayed as the word "Set", and the drawn
 * distinction between a withheld credential and a readable one was gone.
 *
 * READ OFF THE WIRE RATHER THAN OFF `kind`. `value` is null exactly when the
 * API would not disclose the row — `shownValue()` returns null for a
 * credential or an unset row, and `set` carries the difference between them.
 * So "withheld" is `set && value === null`, which is the server's own answer
 * to the disclosure question rather than this card's second guess at it.
 * `kind === "secret"` is ALMOST that test and not quite: a row stranded by an
 * APP_KEY rotation answers `set: false`, and a public row held encrypted
 * answers `value: null` without being a secret.
 */
/**
 * The field's placeholder — B165 §6.
 *
 * It was WITHHELD, and for a good reason at the time: the drawn `k.hint` was
 * keyed off `km`, the selected test/live key set, which Global Pay has not got
 * — one host serves both worlds — so for every row but the merchant ID the
 * drawn hint had no value on this surface. §6 answers it and the canvas now
 * carries the answer (`gateway.js:157`):
 *
 *   hint: "Paste the " + s[1].toLowerCase() + " from "
 *       + (PROVIDERS[g.provider] || "the gateway")
 *
 * Provider-neutral, mode-free, and the example merchant ID is gone. The name
 * comes from `providerName()`, which is already this estate's lift of the same
 * `PROVIDERS` map and falls through to the slug — so a provider the backend
 * gains before Design names it still reads.
 *
 * The canvas lowercases the whole label, which is why "API host" becomes
 * "api host". Lifted as drawn rather than title-cased on the way past.
 */
export function placeholderFor(label: string, provider: string | null): string {
  return `Paste the ${label.toLowerCase()} from ${
    providerName(provider) ?? "the gateway"
  }`
}

/**
 * The edit verb — `k.btn` (gateway.js:151): `v ? (s[2] ? "Replace" : "Change")
 * : "Set"`.
 *
 * READ OFF `value`, NOT OFF `kind`. The canvas's `s[2]` is the field's
 * declared write-only-ness, and `kind === "secret"` is that declaration — but
 * the question the verb answers is "can this be read back", and the server
 * already answers it per row: `value` is null exactly where it will not
 * disclose. The two agree on every row that exists today and come apart on
 * one that could: a PUBLIC row held encrypted answers `value: null` without
 * being a secret, and "Replace" is the honest verb there while "Change"
 * would imply the operator can see what they are changing.
 */
function editVerb(descriptor: CredentialRow): string {
  if (!descriptor.set) return "Set"

  return descriptor.value === null ? "Replace" : "Change"
}

function stateLine(descriptor: CredentialRow): { text: string; color: string } {
  if (!descriptor.set) {
    return { text: "Not set", color: "var(--neg)" }
  }

  return {
    text:
      descriptor.value === null
        ? "Set · stored encrypted · never shown"
        : descriptor.value,
    color: "var(--txt2)",
  }
}

export function GatewayKeysCard({ tenantId }: { tenantId: number }) {
  const queryClient = useQueryClient()
  const [drafts, setDrafts] = useState<Record<string, string>>({})

  /*
   * WHICH ROW IS OPEN — `S.kEdit` (gateway.js:151-153). One at a time, as the
   * canvas has it: the form is `k.editOn`, the button `k.editOff`, and they
   * are alternatives.
   *
   * The card used to render the input for every writable row at once, so a
   * pane with five rows showed five live credential fields the moment it
   * opened, and "Replace is the only edit" was a sentence under a form that
   * was already waiting for a value.
   */
  const [editing, setEditing] = useState<string | null>(null)

  const queryKey = ["institutions", tenantId, "gateway-config"]

  const { data } = useQuery({
    queryKey,
    queryFn: () =>
      apiClient.get<GatewayConfig>(
        `/platform/tenants/${tenantId}/gateway-config`,
        {
          access_token: true,
        }
      ),
  })

  const save = useMutation({
    mutationFn: ({ key, value }: { key: string; value: string }) =>
      apiClient.put(
        `/platform/tenants/${tenantId}/gateway-config/${key}`,
        { value },
        { access_token: true }
      ),
    onSuccess: (_result, { key }) => {
      setDrafts((all) => {
        const next = { ...all }
        delete next[key]

        return next
      })
      queryClient.invalidateQueries({ queryKey })
      /*
       * THE SECOND CLAUSE WENT, BECAUSE IT WAS FALSE FOR MOST OF THESE ROWS.
       * This fired for EVERY row the card writes, with no reference to
       * `descriptor.kind`, and only `KIND_SECRET` is encrypted
       * (`TenantCredential::put()` — `$encrypted = kind === KIND_SECRET`).
       * `globalpay_public_key`, `globalpay_base_url`, `globalpay_merchant_id`,
       * `paystack_public_key`, `credo_mode` and `credo_business_code` are all
       * stored in the clear and handed straight back by `shownValue()`, so the
       * toast told an operator a value was unreadable and the very next read
       * printed it.
       *
       * The claim is not lost: it is DRAWN as a per-row state —
       * "Set · stored encrypted · never shown" (MI:3501), now shipped in
       * `stateLine()`, where it appears only on the rows the API actually
       * withholds.
       *
       * AND "Saved." IS NOT THE DRAWN SENTENCE EITHER. `gateway.js:157` says
       * "{actor} set {Provider}'s {key} for {SHORT}." (+ " Run a new test
       * charge." while the live mode is the one in use), composed from
       * `pgAudit.config`. That needs the operator's name and the school's
       * short name, and this card is handed neither — it takes `tenantId`
       * alone. Raised with Design with that dependency named rather than
       * half-composed here; dropping a false clause is a deletion, inventing
       * the replacement sentence would not be.
       */
      toast.success("Saved.")
    },
    /*
     * B165 §5 — THE REFUSAL SURFACES UNDER THE FIELD, not in a toast.
     *
     * The ruling drops the drawn client length gate and both its sentences:
     * "The server's per-row refusals surface verbatim under the field. There's
     * no client length check; an empty value simply doesn't save."
     *
     * A toast was the wrong place for these. They are the SPECIFIC ones —
     * exactly 32 characters or 64 hex for the Global Pay key, a required
     * `0PUB` prefix on Credo's, an https host — and a sentence that explains
     * what to type belongs beside the thing being typed, not somewhere that
     * fades. The row also stays OPEN on a refusal, so the typed value is
     * still there to correct; a toast over a closed row would explain a
     * value the operator could no longer see.
     *
     * The error stays on the mutation and is read below; `writeFailure`
     * carries the server's sentence verbatim through `envelopeMessage`, and
     * answers the no-connection and missing-grant cases in the console's own
     * voice when there is no sentence to carry.
     */
  })

  if (!data) {
    return null
  }

  return (
    <section
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "18px 22px",
      }}
    >
      {/*
        ===================================================================
        THE DRAWN HEAD IS "Keys" (MI:3497), AND THIS CARD WAS DRAWING ANOTHER
        CARD'S CONTENT
        ===================================================================
        It opened with a mono 11px .14em uppercase "PAYMENT GATEWAY" eyebrow,
        then the provider name, the mode, and a sentence about whether the
        provider opens checkouts. All four of those now belong elsewhere on
        the same pane:

          - "Payment gateway" is `GatewayReadinessCard`'s head (MI:3478), the
            pane's FIRST card.
          - the provider and the mode are `GatewayProviderCard`'s, whose head
            is "Provider" (MI:3487) and whose lit chip IS the current one.
          - "No new checkout opens through it; it can't be selected" is the
            DRAWN sentence for a verify-only provider (MI:3491), carried by
            `legacyNote` in that same card. The version here was authored.

        So the pane was drawing the provider twice and the words "payment
        gateway" twice, and re-casing this eyebrow to the drawn 15px/600 —
        which is what the audit finding literally asks for — would have
        shipped a SECOND "Payment gateway" head. The block goes instead, and
        the card takes the head the canvas gives it.

        The rest of the drawn head row — `pgKeyModes`' test/live chips — and
        the three-sentence sub-line are the high finding against this card and
        travel with it.
      */}
      <div style={{ fontSize: 15, fontWeight: 600 }}>Keys</div>

      {/*
        MI:3498's sub-line, UNDER THE HEAD at its drawn treatment — it had been
        re-authored into one sentence and moved to the foot of the card, after
        the row loop, at `var(--txt4)`/1.6.

        SENTENCES ONE AND THREE, VERBATIM. Both are true of this API:
         - Only `KIND_SECRET` is encrypted (`TenantCredential::put()`), and
           `KIND_SECRET` is absent from `SHOWN_KINDS`, so `shownValue()`
           returns null for exactly the two rows this sentence names. The
           re-authored version said "Keys are", universally, which was false
           for every public, URL, identifier and choice row on the card.
         - `TenantGatewayConfigService` writes the audit row FIRST and abandons
           the write if the trail could not be written, and
           `PaymentChangesCard` — the "Changes" this points at — mounts beside
           this card on the same pane.

        THE MIDDLE SENTENCE IS WITHHELD: "The public key is made for the
        browser and shown in full." True on Credo and on Paystack, whose own
        declaration note says "the public key is for Paystack's client-side
        Inline" — and FALSE on Global Pay, the provider new checkouts run on,
        where `globalpay_public_key` is the AES-256 key a delivery is
        decrypted with and the sole entry of `WEBHOOK_AES_KEY_ROWS`. The
        canvas draws this sub-line ONCE, above a provider-dependent loop, so
        one sentence has to be true of all three and is not. Raised in
        DESIGN_NOTE_the_keys_sub_line_calls_a_webhook_auth_key_a_browser_key.md
        — it asks whether such a row should be disclosed at all, which is a
        server question, so the sentence waits on that rather than being
        reworded here.
      */}
      <div
        style={{
          fontSize: 12,
          color: "var(--txt3)",
          marginTop: 2,
          lineHeight: 1.5,
        }}
      >
        Secret key and webhook secret are write-only — stored encrypted, never
        shown; Replace is the only edit. Who changed what, and when, is in
        Changes.
      </div>

      {/*
        `?? []` LIKE EVERY OTHER CARD IN THIS DRAWER (HeldPaymentsCard:171 is
        `queue.data ?? []`). A card must not white-screen a whole tab because a
        payload arrived thinner than its type promised — the type is a claim
        about the server, and this is the one place that claim is cheap to
        survive being wrong.
      */}
      {(data.data ?? []).map((descriptor) => {
        /*
         * ===================================================================
         * WRITABILITY IS `platformWritten`, NOT `owner`
         * ===================================================================
         * This read `descriptor.owner !== PLATFORM`, and `owner` is a
         * different question. `GatewayKeys::isPlatformWritten()` says so
         * directly — "who owns a value and who may put bytes in its row are
         * two questions" — and the schema suite next door has carried the
         * counter-example since the second provider landed:
         *
         *   "THE ROW THAT MAKES `owner` UNSAFE AS A WRITABILITY TEST.
         *    `globalpay_public_key` is declared institution-owned and is the
         *    platform's to write, because it is the AES key a Global Pay
         *    delivery is decrypted with. A console grading its Edit buttons
         *    off this field would disable the one Global Pay row it can
         *    actually write."
         *
         * Which is what this card did. Of Global Pay's five declared rows it
         * offered an input for exactly one — `globalpay_base_url`, the only
         * `owner: "platform"` row — and told the operator the four credential
         * rows belonged to the school. The school cannot write that one
         * either: `SettingController::refuseWhatAuthenticatesADelivery`
         * closes its generic CRUD on it. So the row was writable from
         * nowhere, and `accepts()` would have taken it all along.
         *
         * The fallback keeps the old test for an API that predates the field,
         * which is wrong for one row rather than for every row.
         */
        const writable =
          descriptor.platformWritten ?? descriptor.owner === PLATFORM
        const draft = drafts[descriptor.key] ?? ""
        const tier = tierChip(descriptor.requiredFor)
        const state = stateLine(descriptor)

        return (
          <div
            key={descriptor.key}
            // MI:3500's own `padding:11px 0`.
            style={{ padding: "11px 0", borderBottom: "1px solid var(--line)" }}
          >
            {/*
              MI:3501. The label and its tier chip share a baseline, the state
              line sits under them at `margin-top:2px`, and the edit control
              is the row's third child rather than a right-aligned word.

              THE RAW ROW NAME IS GONE. A mono `globalpay_secret_key` was
              printed beside the drawn label, and the canvas draws no such
              cell — it draws the tier there. The key spelling is a storage
              detail; the tier is what decides whether this row is stopping a
              checkout or a verification.
            */}
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    gap: 8,
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 500 }}>
                    {descriptor.label}
                  </div>

                  {tier !== null && (
                    <span
                      className="qhub-mono"
                      style={{ fontSize: 9.5, color: tier.color }}
                    >
                      {tier.label}
                    </span>
                  )}
                </div>

                <div
                  className="qhub-mono"
                  style={{ fontSize: 11, color: state.color, marginTop: 2 }}
                >
                  {state.text}
                </div>
              </div>

              {/*
                `k.editOff` — the accent-bordered pill that OPENS the form,
                and the row's third child, which is why it sits inside the
                head row rather than under it (MI:3501).
              */}
              {writable && editing !== descriptor.key && (
                <button
                  type="button"
                  onClick={() => setEditing(descriptor.key)}
                  style={{
                    fontSize: 12,
                    fontWeight: 500,
                    fontFamily: "inherit",
                    color: "var(--accent)",
                    border: "1px solid var(--accent-brd)",
                    borderRadius: 9,
                    padding: "6px 12px",
                    background: "none",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  {editVerb(descriptor)}
                </button>
              )}
            </div>

            {!writable ? (
              <div
                style={{ fontSize: 12, color: "var(--txt4)", paddingTop: 6 }}
              >
                The school owns this one — it is set on their own App Config
                screen and cannot be written from here.
              </div>
            ) : editing === descriptor.key ? (
              /*
                `k.editOn` — the drawn form (MI:3502): a password input at
                flex:1, an accent `Save`, and a muted `Cancel`, in a flex row
                with the drawn 8px gap and 8px above it.

                THE INPUT IS A PASSWORD ON EVERY ROW, as the canvas draws it
                (`type="password"` is on the markup, not behind a condition) —
                not only on the ones whose kind is secret. A value being typed
                into this card is a live credential whatever the row's
                declaration says, and the shoulder reading it is the same
                either way.

                NO PLACEHOLDER. The drawn `k.hint` is keyed off the test/live
                key set, which Global Pay does not have, so for every row but
                the merchant ID the drawn hint has no value at all on this
                surface. Asked of Design rather than invented; the field is
                labelled, so nothing is lost but a hint.

                AND NO LENGTH GATE. The drawn one is `>= 12` with "That
                doesn't look like a full key", and it would be WORSE than what
                the server enforces per row — the Global Pay public key must
                be exactly 32 characters or 64 hex, and a 16-character value
                passing a client gate is the measured incident behind that
                rule. The server's refusal reaches the operator through
                `writeFailure`. Also with Design.
              */
              <div style={{ display: "flex", gap: 8, paddingTop: 8 }}>
                <input
                  aria-label={descriptor.label}
                  type="password"
                  placeholder={placeholderFor(descriptor.label, data.provider)}
                  value={draft}
                  onChange={(event) =>
                    setDrafts((all) => ({
                      ...all,
                      [descriptor.key]: event.target.value,
                    }))
                  }
                  style={{
                    flex: 1,
                    border: "1px solid var(--line-strong)",
                    background: "var(--panel)",
                    color: "var(--txt)",
                    borderRadius: 10,
                    padding: "8px 11px",
                    fontFamily: "'Geist Mono', monospace",
                    fontSize: 12.5,
                  }}
                />

                <button
                  type="button"
                  disabled={draft.trim() === "" || save.isPending}
                  onClick={() =>
                    save.mutate(
                      { key: descriptor.key, value: draft.trim() },
                      {
                        // The canvas closes the row and clears the draft on a
                        // successful write (`{ kEdit: null, kVal: "" }`), and
                        // leaves both alone on a refusal so the typed value
                        // survives the error the operator has to read.
                        onSuccess: () => {
                          setEditing(null)
                          setDrafts((all) => ({ ...all, [descriptor.key]: "" }))
                        },
                      }
                    )
                  }
                  style={{
                    border: "none",
                    borderRadius: 9,
                    padding: "8px 13px",
                    fontSize: 12,
                    fontWeight: 500,
                    fontFamily: "inherit",
                    cursor: draft.trim() === "" ? "default" : "pointer",
                    background:
                      draft.trim() === "" ? "var(--panel)" : "var(--accent)",
                    color: draft.trim() === "" ? "var(--txt4)" : "#fff",
                  }}
                >
                  Save
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditing(null)
                    setDrafts((all) => ({ ...all, [descriptor.key]: "" }))
                  }}
                  style={{
                    border: "none",
                    background: "none",
                    padding: "8px 4px",
                    fontSize: 12,
                    fontFamily: "inherit",
                    color: "var(--txt4)",
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
              </div>
            ) : null}

            {/*
              B165 §5's refusal, under the field it is about and only on the
              row that was written — `save.variables` names it, so a refusal
              on one key cannot print under another.
            */}
            {editing === descriptor.key &&
              save.isError &&
              save.variables?.key === descriptor.key && (
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--neg)",
                    paddingTop: 8,
                    lineHeight: 1.5,
                  }}
                >
                  {writeFailure(save.error)}
                </div>
              )}
          </div>
        )
      })}
    </section>
  )
}

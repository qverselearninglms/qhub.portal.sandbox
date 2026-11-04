"use client"

import { writeFailure } from "@/modules/platform-fee-collection/drawn"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"

import apiClient from "@/lib/clients/apiClient"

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
  }[]
}

const PLATFORM = "platform"

export function GatewayKeysCard({ tenantId }: { tenantId: number }) {
  const queryClient = useQueryClient()
  const [drafts, setDrafts] = useState<Record<string, string>>({})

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
      toast.success("Saved. It is stored encrypted and cannot be read back.")
    },
    onError: (error) => toast.error(writeFailure(error)),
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
        `?? []` LIKE EVERY OTHER CARD IN THIS DRAWER (HeldPaymentsCard:171 is
        `queue.data ?? []`). A card must not white-screen a whole tab because a
        payload arrived thinner than its type promised — the type is a claim
        about the server, and this is the one place that claim is cheap to
        survive being wrong.
      */}
      {(data.data ?? []).map((descriptor) => {
        const isSet = descriptor.set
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

        return (
          <div
            key={descriptor.key}
            style={{ padding: "12px 0", borderBottom: "1px solid var(--line)" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 13, color: "var(--txt)" }}>
                {descriptor.label}
              </span>
              <span
                style={{
                  fontFamily: "var(--mono, ui-monospace), monospace",
                  fontSize: 11,
                  color: "var(--txt4)",
                }}
              >
                {descriptor.key}
              </span>
              <span
                style={{
                  marginLeft: "auto",
                  fontSize: 12,
                  color: isSet ? "var(--accent)" : "var(--txt4)",
                }}
              >
                {isSet ? "Set" : "Not set"}
              </span>
            </div>

            {!writable ? (
              <div
                style={{ fontSize: 12, color: "var(--txt4)", paddingTop: 6 }}
              >
                The school owns this one — it is set on their own App Config
                screen and cannot be written from here.
              </div>
            ) : (
              <div style={{ display: "flex", gap: 8, paddingTop: 8 }}>
                <input
                  aria-label={descriptor.label}
                  type={descriptor.kind === "secret" ? "password" : "text"}
                  placeholder={isSet ? "Replace it" : "Enter it"}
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
                    padding: "8px 10px",
                    fontSize: 13,
                  }}
                />
                <button
                  type="button"
                  disabled={draft.trim() === "" || save.isPending}
                  onClick={() =>
                    save.mutate({ key: descriptor.key, value: draft.trim() })
                  }
                  style={{
                    border: "none",
                    padding: "8px 15px",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: draft.trim() === "" ? "default" : "pointer",
                    background:
                      draft.trim() === "" ? "var(--panel)" : "var(--accent)",
                    color: draft.trim() === "" ? "var(--txt4)" : "#fff",
                  }}
                >
                  Save
                </button>
              </div>
            )}
          </div>
        )
      })}

      <div
        style={{
          fontSize: 12,
          color: "var(--txt4)",
          paddingTop: 12,
          lineHeight: 1.6,
        }}
      >
        Keys are stored encrypted and never shown again; replacing is the only
        edit.
      </div>
    </section>
  )
}

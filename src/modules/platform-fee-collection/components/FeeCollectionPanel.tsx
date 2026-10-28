"use client"

import { useState } from "react"
import { toast } from "sonner"

import { envelopeMessage } from "@/lib/api-error"
import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import { naira } from "@/modules/institutions/drawer/feeContractMoney"
import {
  BANK_FIELDS,
  bankFieldBody,
  effectsDrawn,
  minorFromTypedNaira,
  modeLine,
  toggleWaysToPay,
  type BankWireKey,
} from "@/modules/platform-fee-collection/drawn"
import { useFeeCollection } from "@/modules/platform-fee-collection/hooks/use-fee-collection"
import { useSaveFeeCollection } from "@/modules/platform-fee-collection/hooks/use-fee-collection-mutations"
import {
  accessRateMinorSchema,
  drawnBankError,
  updateFeeCollectionSchema,
} from "@/modules/platform-fee-collection/schemas"
import {
  ACCESS_WAY_LABELS,
  MODE_LABELS,
  WAY_TO_PAY_LABELS,
  type FeeCollection,
} from "@/modules/platform-fee-collection/types"

import { CollectionPill } from "./CollectionIdentity"

/**
 * HOW A SCHOOL'S FEES ARE COLLECTED — `Fee Collection.dc.html`'s first card
 * (:28-49), which is the console's whole half of that screen.
 *
 * ===================================================================
 * WHAT THIS CARD IS, AND WHAT IT DELIBERATELY IS NOT
 * ===================================================================
 * The canvas draws five things on this screen. This is the first: the mode, the
 * bursary account, the ways to pay, the Qverse access fee and the four effect
 * cards the choice produces — every part of it backed by the shipped
 * `GET`/`PUT …/fee-collection` pair.
 *
 * The other four — the paid-list uploads, the payment-API settings, the
 * couldn't-match list and the payments table with its KPIs — read and write
 * state that endpoint does not carry (`st.lists`, `st.api`, `st.claims`, all of
 * it the canvas's own `localStorage`). They are not built here, and not stubbed
 * either: a card drawn over a read that does not exist is a surface that can
 * only ever be empty.
 *
 * ===================================================================
 * THE GRANT IS THE CANVAS'S `canSet`, AND IT IS A PAIR
 * ===================================================================
 * `canSet = !portal && !ro` there; here it is `infrastructure.manage`, which is
 * what the route is actually behind, while the read is `infrastructure.read`.
 * So an operator who can open this card may not be able to write it, which is
 * exactly the state the canvas draws with `roSet`: the mode chips are not
 * offered at all (:30 wraps them in `canSet`), and every field and chip below
 * is inert.
 *
 * Hiding a control is a courtesy and not a control — the API enforces both
 * grants independently — which is why nothing here re-derives a refusal: a
 * write that is refused shows the SERVER's sentence, through the mutation hook.
 *
 * ===================================================================
 * WRITES LAND ON BLUR, NOT ON EVERY KEYSTROKE
 * ===================================================================
 * The canvas writes on each change (`act()`, :139) because its store is
 * `localStorage`. The same cadence against this endpoint would PUT every
 * intermediate value of an account number, and the server refuses anything
 * that is not exactly ten digits — so an operator typing one would be refused
 * nine times before being told nothing was wrong. The typed value is therefore
 * held locally and committed when the field is left, and a value this client's
 * own mirror of the server's rules refuses is not sent at all: the drawn bank
 * sentence (:37) already says why, in the same words the server would.
 *
 * No control is added for it. The canvas draws no save button, and this does
 * not draw one either.
 */

/** The canvas's `ch()` (:140), as a real button. */
function Chip({
  label,
  on,
  disabled,
  choose,
  onPress,
}: {
  label: string
  on: boolean
  disabled: boolean
  /** One of a set, or any of a set — the aria, never the drawing. */
  choose: "one" | "many"
  onPress: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onPress}
      role={choose === "one" ? "radio" : undefined}
      aria-checked={choose === "one" ? on : undefined}
      aria-pressed={choose === "many" ? on : undefined}
      style={{
        appearance: "none",
        font: "inherit",
        fontSize: 12.5,
        fontWeight: on ? 600 : 500,
        color: on ? "var(--txt)" : "var(--txt2)",
        background: on ? "var(--accent-soft)" : "var(--panel)",
        border: `1px solid ${on ? "var(--accent-brd)" : "var(--line-strong)"}`,
        padding: "7px 12px",
        borderRadius: 9,
        cursor: disabled ? "default" : "pointer",
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </button>
  )
}

/** The fields' one face (:36, :44). No inline outline: the ring is the sheet's. */
const FIELD: React.CSSProperties = {
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 9,
  padding: "8px 10px",
  fontSize: 13,
  color: "var(--txt)",
}

const MONO = "var(--font-mono), 'Geist Mono', monospace"

const CHIP_ROW: React.CSSProperties = {
  display: "flex",
  gap: 6,
  flexWrap: "wrap",
}

const SECTION_LABEL: React.CSSProperties = { fontSize: 13, fontWeight: 600 }

export function FeeCollectionPanel({
  tenantId,
  short,
}: {
  tenantId: number
  short: string
}) {
  const { can } = usePlatformPermissions()
  const canSet = can("infrastructure.manage")

  const collection = useFeeCollection(tenantId)
  const save = useSaveFeeCollection(tenantId)

  /*
   * WHAT IS TYPED BUT NOT YET STORED, per field — and held until the server
   * confirms, not cleared on blur. A refused write leaves the operator's own
   * value in front of them to correct; clearing it would put the stored value
   * back under a toast explaining why it was rejected.
   */
  const [bankDraft, setBankDraft] = useState<
    Partial<Record<BankWireKey, string>>
  >({})
  const [rateDraft, setRateDraft] = useState<string | null>(null)

  if (collection.data === undefined) {
    /*
     * A refusal is said in the SERVER's words — `infrastructure.read` is a
     * grant an operator may not hold, and "could not load" would send them
     * looking for a broken page instead of for a permission.
     *
     * NEITHER SENTENCE IS DESIGN'S. The canvas stores in `localStorage`, so it
     * draws no loading or refused state and there was nothing to lift. Both are
     * authored here, in the slot `WebsiteTab` established, and they are the
     * only copy on this screen Design did not write.
     */
    return (
      <div style={{ fontSize: 13, color: "var(--txt3)" }}>
        {collection.isError
          ? envelopeMessage(
              collection.error,
              "This school's fee collection is unreadable."
            )
          : "Reading how this school collects its fees…"}
      </div>
    )
  }

  const data: FeeCollection = collection.data

  const forget = (wire: BankWireKey) =>
    setBankDraft((held) => {
      const next = { ...held }
      delete next[wire]

      return next
    })

  /*
   * THE BANK AS IT STANDS IN FRONT OF THE OPERATOR — stored, with anything
   * typed over it. The drawn error (:37) is computed from THIS and not from
   * the stored row, because the sentence is about what the field says now.
   */
  const bank = {
    name: bankDraft.bankName ?? data.bank.name,
    accountNumber: bankDraft.bankAccountNumber ?? data.bank.accountNumber,
    accountName: bankDraft.bankAccountName ?? data.bank.accountName,
  }

  const bankError = drawnBankError(bank)

  const commitBank = (field: (typeof BANK_FIELDS)[number], typed: string) => {
    const body = bankFieldBody(field.wire, typed)

    // Unchanged, or a value the server's own rules refuse: nothing to send.
    // The drawn sentence under the fields is already saying why.
    if (typed.trim() === (data.bank[field.read] ?? "")) return
    if (!updateFeeCollectionSchema.safeParse(body).success) return

    save.mutate(body, { onSuccess: () => forget(field.wire) })
  }

  /*
   * READ OFF THE FIELD, not off the draft — as `commitBank` reads it, and as
   * the fee contract's amount field reads its own. The draft exists to DRAW
   * what was typed; the value being committed is the one the operator is
   * looking at when they leave the field.
   */
  const commitRate = (typed: string) => {
    const minor = minorFromTypedNaira(typed)

    if (!accessRateMinorSchema.safeParse(minor).success) return
    if (minor === data.accessRateMinor) {
      setRateDraft(null)

      return
    }

    save.mutate(
      { accessRateMinor: minor },
      { onSuccess: () => setRateDraft(null) }
    )
  }

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "18px 20px",
        display: "flex",
        flexDirection: "column",
        gap: 12,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 600 }}>
          Who collects {short}&apos;s fees
        </div>

        <CollectionPill mode={data.mode} />
      </div>

      {/* :30 — the mode chips are not offered at all without the grant. */}
      {canSet && (
        <div
          style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
          role="radiogroup"
          aria-label={`Who collects ${short}'s fees`}
        >
          {data.modes.map((mode) => (
            <Chip
              key={mode}
              label={MODE_LABELS[mode]}
              on={mode === data.mode}
              disabled={save.isPending}
              choose="one"
              onPress={() => save.mutate({ mode })}
            />
          ))}
        </div>
      )}

      <div style={{ fontSize: 13, color: "var(--txt2)", lineHeight: 1.6 }}>
        {modeLine(data.mode, short)}
      </div>

      {/*
       * :32 — everything below is drawn only while the school holds the money.
       * `schoolCollects` is the SERVER's answer (`mode !== 'qverse'`), read
       * rather than re-derived: the cost of the two mistakes is not symmetric.
       */}
      {data.schoolCollects && (
        <>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
            <div
              style={{
                flex: "1 1 300px",
                minWidth: 0,
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <div style={SECTION_LABEL}>Students pay into</div>

              {BANK_FIELDS.map((field) => (
                <div key={field.wire}>
                  <label
                    htmlFor={`fee-collection-${field.wire}`}
                    style={{
                      display: "block",
                      fontSize: 12,
                      color: "var(--txt3)",
                      marginBottom: 4,
                    }}
                  >
                    {field.label}
                  </label>

                  <input
                    id={`fee-collection-${field.wire}`}
                    value={bankDraft[field.wire] ?? data.bank[field.read] ?? ""}
                    disabled={!canSet}
                    onChange={(event) => {
                      /*
                       * :148 — the account number takes digits only, ten of
                       * them. Filtered as it is typed, as the canvas filters
                       * it, so the field can never hold a value the server
                       * would refuse for its shape.
                       */
                      const typed =
                        field.wire === "bankAccountNumber"
                          ? event.target.value.replace(/\D/g, "").slice(0, 10)
                          : event.target.value

                      setBankDraft((held) => ({ ...held, [field.wire]: typed }))
                    }}
                    onBlur={(event) => commitBank(field, event.target.value)}
                    style={{
                      ...FIELD,
                      width: "100%",
                      fontFamily: field.mono ? MONO : "inherit",
                    }}
                  />
                </div>
              ))}

              {bankError !== null && (
                <div style={{ fontSize: 12, color: "var(--neg)" }}>
                  {bankError}
                </div>
              )}
            </div>

            <div
              style={{
                flex: "1 1 300px",
                minWidth: 0,
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <div style={SECTION_LABEL}>Ways to pay</div>

              <div style={CHIP_ROW} role="group" aria-label="Ways to pay">
                {data.allWaysToPay.map((way) => (
                  <Chip
                    key={way}
                    label={WAY_TO_PAY_LABELS[way]}
                    on={data.waysToPay.includes(way)}
                    disabled={!canSet || save.isPending}
                    choose="many"
                    onPress={() => {
                      const change = toggleWaysToPay(data.waysToPay, way)

                      /*
                       * :41/:150 — the last way cannot be unchecked, and the
                       * refusal is the drawn sentence the controller also
                       * holds. Nothing is sent.
                       */
                      if (change.refusal !== undefined) {
                        toast.error(change.refusal)

                        return
                      }

                      save.mutate({ waysToPay: change.ways })
                    }}
                  />
                ))}
              </div>

              <div style={{ ...SECTION_LABEL, marginTop: 8 }}>
                Qverse access fee
              </div>

              <div
                style={CHIP_ROW}
                role="radiogroup"
                aria-label="Qverse access fee"
              >
                {data.accessWays.map((way) => (
                  <Chip
                    key={way}
                    label={ACCESS_WAY_LABELS[way]}
                    on={way === data.accessVia}
                    disabled={!canSet || save.isPending}
                    choose="one"
                    onPress={() => save.mutate({ accessVia: way })}
                  />
                ))}
              </div>

              {/* :44 — the rate is only meaningful on `invoice`, and is drawn
                  only there. The server keeps it through a switch either way,
                  so a school that moves to online access and back does not
                  have to be asked again. */}
              {data.accessVia === "invoice" && (
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <label
                    htmlFor="fee-collection-access-rate"
                    style={{ fontSize: 12, color: "var(--txt3)" }}
                  >
                    Per registered student, per session
                  </label>

                  <input
                    id="fee-collection-access-rate"
                    value={rateDraft ?? naira(data.accessRateMinor)}
                    disabled={!canSet}
                    onChange={(event) => setRateDraft(event.target.value)}
                    onBlur={(event) => commitRate(event.target.value)}
                    style={{ ...FIELD, width: 110, fontFamily: MONO }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* :47 — what the choice does, in the canvas's four cards. */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {effectsDrawn(data, short).map((effect) => (
              <div
                key={effect.title}
                style={{
                  flex: "1 1 220px",
                  background: "var(--panel)",
                  borderRadius: 12,
                  padding: "10px 12px",
                }}
              >
                <div style={{ fontSize: 12.5, fontWeight: 600 }}>
                  {effect.title}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--txt2)",
                    marginTop: 3,
                    lineHeight: 1.5,
                  }}
                >
                  {effect.said}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

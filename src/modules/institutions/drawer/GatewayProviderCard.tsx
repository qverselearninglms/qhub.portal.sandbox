"use client"

import { toast } from "sonner"

import { writeFailure } from "@/modules/platform-fee-collection/drawn"
import { dayYearWat } from "@/lib/datetime"
import {
  bearerUnselectableNote,
  chipDisabledTone,
  chipTone,
  chipsRefusedForBearer,
  fieldOwner,
  fieldsHead,
  fieldTier,
  GATEWAY_POINTER_KEY,
  legacyNote,
  notAvailableYetNote,
  providerName,
  PROVIDER_FOOTER,
  PROVIDER_SUBTITLE,
} from "@/modules/platform-gateway/drawn"
import {
  useSetGatewayRow,
  useTenantGatewayConfig,
} from "@/modules/platform-gateway/hooks/use-platform-gateway"

/**
 * The pointer row's key — declared platform-owned, so this card writes it.
 *
 * Imported rather than spelled again: a second copy of this string is how the
 * Configuration history card came to test `"payments.gateway.provider"`, which
 * nothing writes. `GATEWAY_POINTER_KEY` carries that history.
 */
const POINTER_KEY = GATEWAY_POINTER_KEY

/**
 * The Payments pane's "Provider" card — MI:3487-3496.
 *
 * ===================================================================
 * THE CHIPS WRITE A ROW THAT ALREADY EXISTED
 * ===================================================================
 * `gateway_provider` is declared in `GatewayKeys::CROSS_PROVIDER_DECLARATIONS`
 * as `KIND_CHOICE` and `OWNER_PLATFORM`, so `PUT …/gateway-config/{key}` is
 * its writer and this card needed no new endpoint — only the discovery that
 * the route was already there. What it DID need was the pointer's choice list
 * narrowing from "has an adapter" to "opens checkouts", because Credo is
 * registered verify-only and the console would otherwise have stored it.
 *
 * SO THE CHIPS AND THE VALIDATOR ARE ONE LIST. Selectable is
 * `opensCheckouts` off the read, and the write accepts exactly
 * `checkoutProviders()` — asserted equal on the server side, which is what
 * stops this card offering something the API answers 422 to.
 *
 * ===================================================================
 * THREE DRAWN PIECES ARE ABSENT, AND EACH NEEDS A FIELD
 * ===================================================================
 *  - `pgProvCap`, the caption under the chips: "Global Pay · used by 3
 *    schools · Paystack · no school configured yet — available to set up". It
 *    is an ESTATE-WIDE count per provider, and this read answers one school.
 *  - `pgHost`, the API host: the canvas takes it from its own CAPS table by
 *    provider and mode. The wire carries neither host.
 *  - `pgLegacyOn`/`pgLegacy`, the VERIFY-ONLY block: "Credo · legacy —
 *    verifies this school's 1,284 past Credo payments (last 14 Aug 2026)". It
 *    needs a count and a latest date for that school's Credo payments.
 *
 * None is composable from what the response carries, and each would be a
 * guess rather than a lift. Filed with the three fields they need.
 */
export function GatewayProviderCard({ tenantId }: { tenantId: number }) {
  const { data } = useTenantGatewayConfig(tenantId)
  const setRow = useSetGatewayRow()

  if (data === undefined) return null

  const selectable = (data.providers ?? []).filter((p) => p.opensCheckouts)

  /*
   * B170 §11's line, and it reads a DIFFERENT boolean from the chips above on
   * purpose — `hasAdapter`, not `opensCheckouts`, so Credo stays in its own
   * VERIFY-ONLY block and off this line. `notAvailableYetNote` argues the
   * three-way split in full.
   */
  const notAvailable = notAvailableYetNote(data.providers ?? null)

  /*
   * B186's refused chips, and the line that says why — mounted together,
   * which is the whole reason this waited.
   *
   * Regrading two chips WITHOUT the line greys them and explains nothing,
   * which is the opposite of what this card's disabled state exists for: the
   * question an operator has is "why can't I remove this one". So the mount
   * waited on B188 item 1 for the one value B186 did not give — where the
   * line sits relative to §11's muted line in the same slot.
   */
  const refused = chipsRefusedForBearer(data.providers ?? null)
  const bearerNote = bearerUnselectableNote(data.providers ?? null)

  // `dayYearWat` so the date reads as every other date in the console does.
  const legacy = legacyNote(data.legacy ?? null, dayYearWat)

  /*
   * Rows that belong to a tier. The pointer itself is `required_for: nothing`
   * and is this card's own control rather than one of its fields, so
   * `fieldTier` answers null for it and it is dropped — which is also what
   * keeps a future `nothing` row from drawing an unlabelled badge.
   */
  const fields = (data.data ?? [])
    .map((row) => ({ row, tier: fieldTier(row.requiredFor) }))
    .filter(
      (
        entry
      ): entry is {
        row: (typeof entry)["row"]
        tier: NonNullable<(typeof entry)["tier"]>
      } => entry.tier !== null
    )

  const choose = (provider: string) => {
    if (provider === data.provider || setRow.isPending) return

    setRow.mutate(
      { tenantId, key: POINTER_KEY, payload: { value: provider } },
      {
        /*
         * §A1'S COMPOSER, ARITY ONE. `writeFailure` IS the console's failure
         * voice — "the useful sentence IS the toast" — so a surface that
         * wrapped it in `errorMessage` would be composing a second fallback
         * privately, which `failure-voice.test.ts` catches and which was the
         * habit §A1 inverted. The server's own refusal reaches the operator
         * either way; this just stops a per-verb headline growing over it.
         */
        onError: (error) => toast.error(writeFailure(error)),
      }
    )
  }

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "18px 22px",
      }}
    >
      <div style={{ fontSize: 15, fontWeight: 600 }}>Provider</div>

      <div
        style={{
          fontSize: 12,
          color: "var(--txt3)",
          marginTop: 2,
          lineHeight: 1.5,
        }}
      >
        {PROVIDER_SUBTITLE}
      </div>

      <div
        style={{
          display: "flex",
          gap: 6,
          flexWrap: "wrap",
          marginTop: 12,
        }}
      >
        {selectable.map((entry) => {
          const on = entry.provider === data.provider

          /*
           * B186: a provider whose charge bearer Qverse cannot record is
           * connected but not choosable. STILL A `<button>` and still
           * `disabled` — the ruling says it "isn't focusable as a choice",
           * and `disabled` is what takes it out of the tab order while
           * keeping the element the product-wide focus ruling asks for.
           */
          const cannot = refused.includes(entry.provider)
          const frozen = setRow.isPending || cannot

          return (
            <button
              key={entry.provider}
              type="button"
              onClick={() => choose(entry.provider)}
              disabled={frozen}
              style={{
                fontSize: 12,
                ...(cannot ? chipDisabledTone() : chipTone(on)),
                padding: "6px 11px",
                borderRadius: 9,
                cursor: frozen ? "default" : "pointer",
                whiteSpace: "nowrap",
                fontFamily: "inherit",
              }}
            >
              {providerName(entry.provider) ?? entry.provider}
            </button>
          )
        })}
      </div>

      {/*
        B186's reason line, and it comes FIRST.

        B188 item 1 settles the order these two have waited on: "The reason
        line comes first, directly under the chip row at `marginTop: 6`. B170
        §11's muted line follows it with its own unchanged spacing. The reason
        line explains why the chips above it look the way they do, so it sits
        against them. The muted line is general and goes last."

        12px `--txt3` is B186's own; the 1.5 line height is B188's, for both.
      */}
      {bearerNote !== null && (
        <div
          style={{
            fontSize: 12,
            color: "var(--txt3)",
            marginTop: 6,
            lineHeight: 1.5,
          }}
        >
          {bearerNote}
        </div>
      )}

      {/*
        B170 §11's muted line — MI:3491, `<sc-if value="{{ pgSoonOn }}">`.

        IT SITS IN `pgProvCap`'S SLOT. The canvas draws this line 4px under
        that caption, and the caption is one of the three pieces this card has
        filed as absent (it needs estate-wide per-provider counts, which a
        one-school read cannot answer). The 4px is lifted verbatim rather than
        re-chosen to fill the gap: picking 8px here would be a spacing
        decision of mine, where keeping the drawn value means the card becomes
        exactly the drawing the day `pgProvCap` lands above it.

        NOT A BUTTON AND NOT CLICKABLE — §11 is explicit, and the whole point
        of the line is that these providers cannot be selected yet. A div with
        no handler is the drawing; anything focusable would offer the write the
        server refuses.
      */}
      {notAvailable !== null && (
        <div
          style={{
            fontSize: 11.5,
            color: "var(--txt4)",
            marginTop: 4,
            lineHeight: 1.5,
          }}
        >
          {notAvailable}
        </div>
      )}

      {/*
        MI:3492's VERIFY-ONLY block, between the chips and the field list. It
        appears only for a school with Credo history, which is what
        `legacyNote` answers null for.

        ONE LINE LATER THAN IT USED TO BE: B170 inserted `pgSoon` above it, so
        the block the b168 canvas drew at :3491 is at :3492 in b170. The
        citation is moved rather than left to rot, because a stale line number
        is how the next lift reads the wrong element.
      */}
      {legacy !== null && (
        <div
          style={{
            display: "flex",
            gap: 10,
            alignItems: "flex-start",
            background: "var(--panel)",
            borderRadius: 10,
            padding: "9px 12px",
            marginTop: 10,
            opacity: 0.85,
          }}
        >
          <span
            style={{
              fontFamily: "'Geist Mono', monospace",
              fontSize: 9,
              letterSpacing: ".06em",
              padding: "2px 7px",
              borderRadius: 999,
              color: "var(--txt3)",
              background: "var(--card)",
              border: "1px solid var(--line-strong)",
              whiteSpace: "nowrap",
            }}
          >
            VERIFY-ONLY
          </span>
          <div style={{ fontSize: 12, color: "var(--txt2)", lineHeight: 1.5 }}>
            {legacy}
          </div>
        </div>
      )}

      <div style={{ fontSize: 12, fontWeight: 600, marginTop: 14 }}>
        {fieldsHead(data.provider)}
      </div>

      {/*
        MI:3494 — the drawn row above the field list: the label, then the host
        in mono. The em dash is the canvas's own stand-in for an address it
        cannot name, which is the case for a provider with no adapter.
      */}
      <div style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
        <div style={{ fontSize: 12, color: "var(--txt3)" }}>API host</div>
        <div
          style={{
            fontFamily: "'Geist Mono', monospace",
            fontSize: 11,
            color: "var(--txt2)",
            marginTop: 2,
            wordBreak: "break-all",
          }}
        >
          {data.apiHost ?? "—"}
        </div>
      </div>

      {fields.map(({ row, tier }) => (
        <div
          key={row.key}
          style={{ padding: "7px 0", borderBottom: "1px solid var(--line)" }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 500 }}>{row.label}</span>
            <span
              style={{
                fontFamily: "'Geist Mono', monospace",
                fontSize: 9.5,
                letterSpacing: ".05em",
                color: tier.ink,
                whiteSpace: "nowrap",
              }}
            >
              {tier.label}
            </span>
          </div>
          <div style={{ fontSize: 11, color: "var(--txt4)", marginTop: 2 }}>
            {fieldOwner(row.owner)}
          </div>
        </div>
      ))}

      <div
        style={{
          fontSize: 11,
          color: "var(--txt4)",
          marginTop: 8,
          lineHeight: 1.5,
        }}
      >
        {PROVIDER_FOOTER}
      </div>
    </div>
  )
}

"use client"

import { useQuery } from "@tanstack/react-query"
import { useState } from "react"

import apiClient from "@/lib/clients/apiClient"
import {
  litRow,
  litRowHandlers,
} from "@/modules/institutions/components/PlatformShell"
import { studentsSee } from "@/modules/platform-gateway/drawn"
import { useTenantGatewayConfig } from "@/modules/platform-gateway/hooks/use-platform-gateway"

/**
 * WHAT STUDENTS SEE — the Payments pane's ninth card, `dTabPay`.
 *
 * ===================================================================
 * THE COPY IS ENTIRELY RULED; NONE OF IT IS DRAWN
 * ===================================================================
 * The newest canvas carrying this card is b181 "Marketing
 * Intelligence.dc.html":3550-3558, and what it draws is a WRITER that B183 §10
 * withdrew — method toggles, two bearer chips and a %/cap input pair, all
 * backed by `gateway.js` values that assert a student-paid surcharge this
 * backend does not charge. `DESIGN_REQUEST_B163_what_students_see.md` is the
 * record of that conflation; §10 resolved it as the settlement deduction and
 * redrew the card read-only in prose.
 *
 * So nothing below 3551 is lifted. The wrapper and the title are the canvas's
 * (3550, 3551); the six sentences are B183 §10, B184 asks 8/10/11 and B185
 * asks 3/4/6, composed in `platform-gateway/drawn.ts`; the link and the sixth
 * state's colour are B187 asks 1 and 3.
 *
 * ===================================================================
 * TWO READS, BOTH ALREADY MOUNTED ON THIS TAB
 * ===================================================================
 * The branch needs the provider and the `credo_bearer` row (the gateway read)
 * and `terms.gatewayFeeBearer` (the settlement read). Both queries are already
 * held by sibling cards in this pane — `useTenantGatewayConfig` by three of
 * them, and the settlement key by `SettlementRoutesCard`,
 * `SettlementAccountsCard` and `PaymentChangesCard` — so this card adds no
 * request. The settlement type is declared locally and narrowly, as each of
 * those cards declares its own: widening a shared type for this card's benefit
 * would re-type three shipped cards for no ruling's sake.
 *
 * ===================================================================
 * THE LINK IS A REAL BUTTON, AND THAT DEPARTS FROM B187's WORD
 * ===================================================================
 * B187 ask 1 says "an `onClick` div, matching the pane's other affordances.
 * Don't use an anchor." Its treatment, placement, action and per-branch table
 * are followed exactly. The ELEMENT is a `<button>`, for two reasons, and the
 * departure is on the record in `DESIGN_REPLY_B188`:
 *
 *  1. THE PREMISE IS WRONG, AND IT WAS OURS. Our own ask told Design "the pane
 *     uses `onClick` divs for every other affordance". Counted: the pane's
 *     cards carry FIFTEEN `<button>` elements and ZERO clickable divs. Design
 *     ruled on a fact we supplied and got wrong.
 *  2. A PRODUCT-WIDE RULING ALREADY DECIDES IT. Every bundle README since b75
 *     carries ruling 8 at :1420-1421 — "Focus: 2px accent outline, 2px offset
 *     — the product-wide rule; buttons are real buttons to a keyboard" — and
 *     b181's README still carries it. A div with an onClick is not reachable
 *     by a keyboard at all.
 *
 * Nothing visual changes: a reset button renders pixel-identically to the
 * styled div B187 describes. No `outline: none` anywhere here, because
 * `focus-ring.test.ts` reads this module's source for exactly that and an
 * inline outline beats the sheet by cascade origin.
 *
 * THE UNDERLINE ANSWERS FOCUS AS WELL AS HOVER. B187 ruled "underline on hover
 * only", and a bare `onMouseEnter` is forbidden across this module for the
 * reason `focus-ring.test.ts` states: a wash painted out of React state "is
 * not in the cascade at all, and a row whose hover is a lone boolean has to
 * answer FOCUS itself or a keyboard sits on it while it stays flat". So the
 * shared `litRow`/`litRowHandlers` pair tracks both sources, which is the
 * module's own closure of this deviation on three other surfaces.
 */

/** Only what this card reads. Each card on this tab declares its own shape. */
type Settlement = {
  terms: { gatewayFeeBearer: string } | null
}

/**
 * The gateway row that carries Credo's payer/institution flag.
 *
 * Named rather than inlined because it is the operand B185 ask 3 misnamed —
 * ask 3 words branch 1 as "`credo_bearer` set to school or Qverse", which this
 * row cannot hold: it is `'0'` or `'1'`, and B187 ask 2 confirmed the
 * correction ("`credo_bearer` only decides payer versus institution").
 */
const CREDO_BEARER = "credo_bearer"

export function StudentsSeeCard({
  tenantId,
  schoolShortName,
  onSettlements,
}: {
  tenantId: number
  schoolShortName: string
  /** B187 ask 1: switches the drawer to Settlements and scrolls to the terms. */
  onSettlements: () => void
}) {
  const [hovered, setHovered] = useState<"link" | null>(null)
  const [focused, setFocused] = useState<"link" | null>(null)

  const { data: gateway } = useTenantGatewayConfig(tenantId)

  const { data: settlement } = useQuery({
    queryKey: ["institutions", tenantId, "settlement"],
    queryFn: () =>
      apiClient.get<Settlement>(`/platform/tenants/${tenantId}/settlement`, {
        access_token: true,
      }),
  })

  /*
   * BOTH READS, not either — the branch is undecidable without the pair, and a
   * card that rendered on the first to arrive would show branch 4's "isn't set
   * yet" to every school for as long as the settlement read was in flight.
   * `undefined` is react-query's not-yet, which is the same test the pane's
   * other read-only cards use.
   */
  if (gateway === undefined || settlement === undefined) return null

  const copy = studentsSee({
    provider: gateway.provider ?? "",
    credoBearer:
      gateway.data.find((row) => row.key === CREDO_BEARER)?.value ?? null,
    settlementBearer: settlement.terms?.gatewayFeeBearer ?? null,
    shortName: schoolShortName,
  })

  // The composer's own null — a state no ruling words. Its docblock lists the
  // three and says why each renders nothing rather than a guess.
  if (copy === null) return null

  const underlined = litRow(hovered, focused) !== null

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        padding: "18px 22px",
      }}
    >
      <div style={{ fontSize: 15, fontWeight: 600 }}>What students see</div>

      <div
        style={{
          fontSize: 12,
          // B187 ask 3: the sixth state takes `--warn`, everything else the
          // pane's subtitle ink. The composer answers which; this card knows
          // what each name paints.
          color: copy.tone === "warn" ? "var(--warn)" : "var(--txt3)",
          marginTop: 2,
          lineHeight: 1.5,
        }}
      >
        {copy.body}
      </div>

      {copy.link !== null && (
        <button
          type="button"
          onClick={onSettlements}
          {...litRowHandlers("link", setHovered, setFocused)}
          style={{
            // The UA's own button chrome is reset so this reads as the text
            // link B187 ruled: 12px, weight 500, accent, no border, no fill,
            // no arrow and no icon. `display: block` and `marginTop: 6` put it
            // on its own line under the sentence rather than inline at its end.
            appearance: "none",
            font: "inherit",
            fontSize: 12,
            fontWeight: 500,
            color: "var(--accent)",
            background: "transparent",
            border: "none",
            padding: 0,
            display: "block",
            marginTop: 6,
            cursor: "pointer",
            textDecoration: underlined ? "underline" : "none",
          }}
        >
          {copy.link}
        </button>
      )}
    </div>
  )
}

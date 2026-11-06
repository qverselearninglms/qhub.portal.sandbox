"use client"

import {
  COULD_NOT_MATCH_NOTE,
  couldNotMatchHeading,
  refusedWhere,
} from "../drawn"
import { useFeeCollection } from "../hooks/use-fee-collection"

/**
 * THE ROWS THAT PAID NOTHING — `Fee Collection.dc.html:96-101`, B152 §1's
 * card and the third of this screen's five.
 *
 * ===================================================================
 * WHY IT IS WORTH DRAWING IN THE CONSOLE AT ALL
 * ===================================================================
 * "Couldn't match" is a sink that loses quietly: a row refused by the
 * importer leaves a student's invoice unpaid, and nothing else on any screen
 * says so. An operator taking a support call — "we sent that list, why is she
 * still locked out" — has had no way to answer it.
 *
 * `api.refused` arrives on the read this console already makes, across BOTH
 * sources, which is deliberate on the server's part: the card draws "Line
 * {n}" for an upload and "From the API" for a pull, and that distinction is
 * only worth drawing if the two appear in the same list. A bursary fixing its
 * data does not care which door a bad row came through.
 *
 * ===================================================================
 * READ-ONLY, AND `Dismiss` IS WHY
 * ===================================================================
 * The canvas gives each row a `Dismiss` (`:99`). The verb exists only on the
 * school's own host — `POST …/refusals/{row}/dismiss` — and the platform
 * route table has no equivalent, so the control is not drawn: a press that
 * 404s is worse than an absent one, and the user's ruling of 2026-10-26 put
 * the couldn't-match ACTIONS in the school's portal behind `payments.manage`
 * for exactly this reason. Seeing the rows is a support question; clearing
 * them is the bursary's own work.
 *
 * ===================================================================
 * NOTHING IS DRAWN WHEN NOTHING IS REFUSED
 * ===================================================================
 * `unOn = A.unmatched.length > 0` (`:203`). An empty card headed
 * "Couldn't match · 0" would be a standing invitation to read a list that is
 * not there, and the sentence under the heading only makes sense over rows.
 */
export function CouldNotMatchCard({ tenantId }: { tenantId: number }) {
  const collection = useFeeCollection(tenantId)

  const rows = collection.data?.api.refused ?? []

  /* `:203` — the card is the rows, so no rows is no card. */
  if (rows.length === 0) {
    return null
  }

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "16px 18px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>
          {couldNotMatchHeading(rows.length)}
        </div>
        <span style={{ fontSize: 12, color: "var(--txt3)" }}>
          {COULD_NOT_MATCH_NOTE}
        </span>
      </div>

      {rows.map((row) => (
        <div
          key={row.id}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "9px 0",
            borderBottomWidth: 1,
            borderBottomStyle: "solid",
            borderBottomColor: "var(--line)",
            fontSize: 12.5,
          }}
        >
          <span
            style={{
              fontSize: 11.5,
              color: "var(--txt3)",
              width: 84,
              flex: "0 0 84px",
            }}
          >
            {refusedWhere(row)}
          </span>
          <span
            style={{
              fontFamily: "var(--font-mono), 'Geist Mono', monospace",
              width: 150,
            }}
          >
            {row.matricNumber ?? ""}
          </span>
          <span style={{ width: 70 }}>{row.fee ?? ""}</span>
          <span
            style={{
              fontFamily: "var(--font-mono), 'Geist Mono', monospace",
              width: 100,
              textAlign: "right",
            }}
          >
            {/*
              THE SERVER'S OWN NAIRA SPELLING. `amountNaira` is composed by
              `PaidListRefusalCopy::naira()`, which is the same function the
              refusal sentence beside it is composed by — so the figure in the
              row and the figure inside "why" cannot disagree about one
              payment. A client formatting `amountMinor` itself would be a
              second spelling of the same money.
            */}
            {row.amountNaira ?? row.amount ?? ""}
          </span>
          <span style={{ flex: 1, minWidth: 0, color: "var(--neg)" }}>
            {row.why ?? ""}
          </span>
        </div>
      ))}
    </div>
  )
}

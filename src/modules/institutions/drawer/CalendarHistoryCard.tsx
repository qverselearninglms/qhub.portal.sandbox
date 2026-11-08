"use client"

import { useQuery } from "@tanstack/react-query"

import apiClient from "@/lib/clients/apiClient"
import {
  AUDIT_RECORDED,
  recordedEvent,
} from "@/modules/platform-team/audit-sentence"
import {
  configSentence,
  type ConfigHistoryRow,
} from "@/modules/institutions/drawer/config-history"
import {
  CALENDAR_TRAIL_ACTIONS,
  HISTORY_DEPTH,
  HISTORY_HEAD,
  historySubtitle,
} from "@/modules/institutions/drawer/academic-calendar-drawn"

/**
 * THE CALENDAR'S HISTORY CARD — `Academic Calendar.dc.html:52-55`.
 *
 * ===================================================================
 * THE CARD WAS DROPPED BECAUSE THE TRAIL DID NOT EXIST
 * ===================================================================
 * The canvas writes a log line for every mutation its screen performs and
 * draws the last twelve beside the session list. The shipped tab performed
 * three of those mutations and showed none of them back — and the reason was
 * not a UI omission: the academic calendar wrote NOTHING to the platform
 * trail. Not one calendar code path touched `PlatformAuditService`, and
 * `AuditCategory` named no calendar action. The settings row kept only the
 * LAST owner change; the date writes kept nothing at all.
 *
 * So a school's session start date — the date its fees are raised on — could
 * move with no record of who moved it. The eight actions now written are what
 * this card reads.
 *
 * ===================================================================
 * THROUGH THE PER-SCHOOL TRAIL, NOT A SECOND ENDPOINT
 * ===================================================================
 * `GET /platform/tenants/{tenant}/config-history` is the platform audit trail
 * scoped to one school, and the Audit pane's Configuration history card
 * already reads it. This asks for the same rows and keeps the calendar's
 * eight, so the two cards cannot disagree about what happened — and the
 * sentences come from the one composer both share.
 *
 * NO EMPTY STATE, which is the canvas's own shape: `sc-for` over `log` with
 * no empty branch, because the drawn calendar always has at least one line
 * (its own "Calendar created at onboarding"). Inventing one here is the exact
 * deviation the audit found on the support-access card, so the head stands
 * alone over nothing when there is nothing.
 */
export function CalendarHistoryCard({ tenantId }: { tenantId: number }) {
  /*
   * THE SAME QUERY KEY the Audit pane's card uses, so opening that pane after
   * this one re-reads nothing — one school's trail is one list, however many
   * cards are looking at it.
   */
  const { data } = useQuery({
    queryKey: ["institutions", tenantId, "config-history"],
    queryFn: () =>
      apiClient.get<{ data: ConfigHistoryRow[] }>(
        `/platform/tenants/${tenantId}/config-history`,
        { access_token: true }
      ),
  })

  /*
   * Newest first and twelve deep (`:62`). The endpoint already serves newest
   * first, and the slice is taken AFTER the filter — twelve of the whole
   * school's trail would be twelve rows with no calendar line in them on any
   * school anybody has configured.
   */
  // `Array.isArray` and not `?? []`: a body whose `data` is an object rather
  // than a list satisfies neither the type nor `.filter`, and a card in a
  // drawer must not take the pane down over a payload shape.
  const served = Array.isArray(data?.data) ? data.data : []

  const rows = served
    .filter((row) =>
      (CALENDAR_TRAIL_ACTIONS as readonly string[]).includes(row.action)
    )
    .slice(0, HISTORY_DEPTH)

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "14px 16px",
      }}
    >
      <div style={{ fontSize: 13, fontWeight: 600 }}>{HISTORY_HEAD}</div>

      {rows.map((row) => {
        const said = configSentence(row)

        return (
          <div
            key={row.id}
            style={{
              padding: "7px 0",
              borderBottom: "1px solid var(--line)",
              fontSize: 12,
            }}
          >
            <div>
              {said.kind === "said" ? (
                said.text
              ) : (
                <>
                  {AUDIT_RECORDED}{" "}
                  <span className="qhub-mono">{recordedEvent(said.event)}</span>
                </>
              )}
            </div>
            <div style={{ fontSize: 10.5, color: "var(--txt4)", marginTop: 1 }}>
              {historySubtitle(row.actor, row.at)}
            </div>
          </div>
        )
      })}
    </div>
  )
}

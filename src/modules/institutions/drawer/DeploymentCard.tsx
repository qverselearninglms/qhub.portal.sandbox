"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import apiClient from "@/lib/clients/apiClient"
import { writeFailure } from "@/modules/platform-fee-collection/drawn"
import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import { AUDIT_RECORDED } from "@/modules/platform-team/audit-sentence"

import {
  configArea,
  configSentence,
  type ConfigHistoryRow,
} from "./config-history"

import {
  DEPLOYMENT_KICKER,
  FULL_CHANGE_HISTORY,
  LATEST_CHANGES,
  NEW_OWNER_OPTION,
  NO_OWNER_LINE,
  OWNER_PILL,
  REASON_PLACEHOLDER,
  SYSTEMS_OVERVIEW_PROVISIONING,
  TRANSFER,
  TRANSFER_CANCEL,
  TRANSFER_OWNERSHIP,
  candidateLabel,
  latestChanges,
  ownerInitials,
  ownerSubLine,
  provisioningFailure,
  transferRefusal,
  type DeploymentChange,
  type DeploymentOwner,
  type OwnerCandidate,
} from "./deployment-owner"

const FIELD: React.CSSProperties = {
  background: "var(--card)",
  border: "1px solid var(--line-strong)",
  borderRadius: 9,
  padding: "7px 9px",
  fontSize: 12.5,
  color: "var(--txt)",
  fontFamily: "inherit",
  /*
   * NO `outline: "none"`, though the drawn field carries one (MI:2499-2500).
   *
   * Bundle 65 ruling #8 is product-wide — "Focus: 2px accent outline, 2px
   * offset" — and an inline `outline` beats the stylesheet by cascade origin,
   * not specificity. Fifteen of these across this module were fifteen
   * controls a keyboard could sit on with no focus state at all; they were
   * deleted rather than out-specified, and `focus-ring.test.ts` holds the
   * whole module to it. The canvas's `outline:none` is a canvas-ism the
   * ruling already overrides.
   */
}

/**
 * The DEPLOYMENT card — MI:2489-2509.
 *
 * Who owns this school's deployment, how they came to own it, a verb that
 * moves that ownership with a reason that stays on the record, the last
 * provisioning failure if there was one, and the four most recent changes
 * anybody made to the school.
 *
 * DRAWN BETWEEN GO-LIVE AND IDENTITY, full width — which is why it is mounted
 * from `OverviewTab`'s own stack and not from the narrow right column. The
 * drawn Overview reads GO-LIVE, DEPLOYMENT, IDENTITY and then the split.
 *
 * `Latest changes` reads the SAME endpoint the Audit tab's Configuration
 * history card reads, under the same query key, so the two cannot disagree
 * about what happened to the school and opening the drawer costs one request
 * for both. That is also why "Full change history →" goes to the Audit tab
 * rather than to a page of its own: `dOwnHist` is `setState({ dTab: "audit" })`.
 */
export function DeploymentCard({
  tenantId,
  owner,
  lastRun,
  onFullHistory,
}: {
  tenantId: number
  owner: DeploymentOwner | null
  /**
   * The most recent provisioning run, for the drawn failure line.
   *
   * `failedAt` is optional and not merely nullable because the schema reads
   * it off an API that may not serve it yet — see `provisioningRunSchema`.
   */
  lastRun: {
    status: string
    failedAt?: string | null
    finishedAt: string | null
  } | null
  onFullHistory: () => void
}) {
  const client = useQueryClient()
  const { can } = usePlatformPermissions()
  const mayTransfer = can("institutions.update")

  const [panel, setPanel] = useState(false)
  const [draft, setDraft] = useState<{
    ownerId: number | null
    reason: string
  }>({
    ownerId: null,
    reason: "",
  })
  const [error, setError] = useState<string | null>(null)

  const openPanel = () => {
    setPanel((open) => !open)
    setError(null)
  }

  /*
   * THE SAME KEY THE CONFIGURATION HISTORY CARD USES. Both read the whole
   * list; this card shows its first four. A second key would buy the list
   * twice per drawer open and let the two cards drift by a request.
   */
  const { data: history } = useQuery({
    queryKey: ["institutions", tenantId, "config-history"],
    queryFn: () =>
      apiClient.get<{ data: ConfigHistoryRow[] }>(
        `/platform/tenants/${tenantId}/config-history`,
        { access_token: true }
      ),
  })

  /*
   * THE CANDIDATE LIST IS BOUGHT WHEN THE PANEL OPENS, not on every drawer
   * open — the drawn select does not exist until the button is pressed, and
   * the route exists separately for exactly that reason.
   */
  const { data: candidates } = useQuery({
    queryKey: ["institutions", tenantId, "deployment-owner", "candidates"],
    queryFn: () =>
      apiClient.get<{ data: OwnerCandidate[] }>(
        `/platform/tenants/${tenantId}/deployment-owner/candidates`,
        { access_token: true }
      ),
    enabled: panel,
  })

  const transfer = useMutation({
    mutationFn: (body: { ownerId: number; reason: string }) =>
      apiClient.put(`/platform/tenants/${tenantId}/deployment-owner`, body, {
        access_token: true,
      }),
    onSuccess: () => {
      setPanel(false)
      setDraft({ ownerId: null, reason: "" })
      setError(null)
      void client.invalidateQueries({ queryKey: ["institutions", tenantId] })
    },
    /*
     * THE SERVER'S OWN WORDS FIRST. Both refusals it can answer are the two
     * drawn sentences, so a 422 that reached here is already drawn copy;
     * `writeFailure` covers everything else without this file authoring a
     * sentence for it.
     */
    onError: (e) => setError(writeFailure(e)),
  })

  /*
   * THE SAME AREA AND THE SAME SENTENCE THE AUDIT TAB RENDERS.
   *
   * `configArea` and `configSentence` are the Configuration history card's
   * derivations, keyed on (action, entityType) and carrying B144 §G3's ruled
   * fallback for a row with no worded sentence. Composing a second answer
   * here would put two different descriptions of one event on two tabs of
   * the same drawer.
   */
  const rows: DeploymentChange[] = useMemo(
    () =>
      (history?.data ?? []).map((row) => {
        const said = configSentence(row)

        return {
          at: row.at,
          by: row.actor,
          area: configArea(row.action, row.entityType),
          text:
            said.kind === "said"
              ? said.text
              : `${AUDIT_RECORDED} ${said.event}`,
        }
      }),
    [history]
  )

  const failure =
    lastRun === null
      ? null
      : provisioningFailure({
          status: lastRun.status,
          step: lastRun.failedAt ?? null,
          at: lastRun.finishedAt,
        })

  const send = () => {
    const refusal = transferRefusal(draft)

    if (refusal !== null) {
      setError(refusal)

      return
    }

    transfer.mutate({
      ownerId: draft.ownerId as number,
      reason: draft.reason.trim(),
    })
  }

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "16px 20px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div
          style={{
            fontSize: 10.5,
            letterSpacing: ".09em",
            color: "var(--txt4)",
            fontWeight: 600,
          }}
        >
          {DEPLOYMENT_KICKER}
        </div>
        <button
          type="button"
          onClick={onFullHistory}
          style={{
            marginLeft: "auto",
            fontSize: 12,
            color: "var(--accent)",
            cursor: "pointer",
            background: "transparent",
            border: "none",
            padding: 0,
            fontFamily: "inherit",
          }}
        >
          {FULL_CHANGE_HISTORY}
        </button>
      </div>

      {owner !== null && (
        <>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              marginTop: 12,
            }}
          >
            <div
              aria-hidden="true"
              style={{
                width: 38,
                height: 38,
                borderRadius: 99,
                background: "var(--accent-soft)",
                color: "var(--accent)",
                fontSize: 13,
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flex: "0 0 38px",
              }}
            >
              {ownerInitials(owner.name)}
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>
                {owner.name}{" "}
                <span
                  className="qhub-mono"
                  style={{
                    fontSize: 9.5,
                    letterSpacing: ".07em",
                    padding: "2px 7px",
                    borderRadius: 999,
                    color: "var(--accent)",
                    background: "var(--accent-soft)",
                    marginLeft: 4,
                  }}
                >
                  {OWNER_PILL}
                </span>
              </div>
              <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
                {ownerSubLine(owner)}
              </div>
            </div>

            {/*
              WITHHELD WITHOUT THE GRANT rather than rendered inert: the
              treatment MaintenancePanel already ships for a control this
              account cannot use, and the drawn panel has no disabled state.
            */}
            {mayTransfer && <TransferOpener onOpen={openPanel} />}
          </div>
        </>
      )}

      {panel && (
        <div
          style={{
            background: "var(--panel)",
            borderRadius: 12,
            padding: 12,
            marginTop: 12,
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <select
              aria-label={NEW_OWNER_OPTION}
              value={draft.ownerId === null ? "" : String(draft.ownerId)}
              onChange={(e) => {
                setDraft((d) => ({
                  ...d,
                  ownerId:
                    e.target.value === "" ? null : Number(e.target.value),
                }))
                setError(null)
              }}
              style={{ ...FIELD, flex: 1, minWidth: 160 }}
            >
              <option value="">{NEW_OWNER_OPTION}</option>
              {(candidates?.data ?? []).map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {candidateLabel(c)}
                </option>
              ))}
            </select>
          </div>

          <input
            value={draft.reason}
            onChange={(e) => {
              setDraft((d) => ({ ...d, reason: e.target.value }))
              setError(null)
            }}
            placeholder={REASON_PLACEHOLDER}
            aria-label={REASON_PLACEHOLDER}
            style={FIELD}
          />

          {error !== null && (
            <div style={{ fontSize: 12, color: "var(--neg)" }}>{error}</div>
          )}

          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              onClick={send}
              disabled={transfer.isPending}
              style={{
                background: "var(--accent)",
                color: "#fff",
                fontSize: 12.5,
                fontWeight: 500,
                padding: "7px 13px",
                borderRadius: 9,
                cursor: "pointer",
                border: "none",
                fontFamily: "inherit",
              }}
            >
              {TRANSFER}
            </button>
            <button
              type="button"
              onClick={() => {
                setPanel(false)
                setError(null)
              }}
              style={{
                fontSize: 12.5,
                color: "var(--txt3)",
                padding: "7px 6px",
                cursor: "pointer",
                background: "transparent",
                border: "none",
                fontFamily: "inherit",
              }}
            >
              {TRANSFER_CANCEL}
            </button>
          </div>
        </div>
      )}

      {failure !== null && (
        <div
          style={{
            marginTop: 12,
            background: "var(--neg-bg)",
            borderRadius: 10,
            padding: "9px 12px",
            fontSize: 12.5,
            color: "var(--neg)",
            lineHeight: 1.5,
          }}
        >
          {failure}{" "}
          {/*
            A LINK, because the drawn span carries `cursor:pointer` and an
            underline and names a destination that exists. The canvas defines
            no handler for it — it is a wayfinding phrase on a canvas with one
            page — so the destination is read off `PlatformShell`'s own NAV
            entry rather than guessed, and `?tab=provisioning` is the tab the
            sentence names.
          */}
          <Link
            href="/platform/overview?tab=provisioning"
            style={{
              fontWeight: 600,
              textDecoration: "underline",
              cursor: "pointer",
              color: "inherit",
            }}
          >
            {SYSTEMS_OVERVIEW_PROVISIONING}
          </Link>
        </div>
      )}

      {owner === null && (
        <div
          style={{
            fontSize: 12.5,
            color: "var(--txt3)",
            marginTop: 10,
            lineHeight: 1.5,
          }}
        >
          {NO_OWNER_LINE}
        </div>
      )}

      {/*
        THE OPENER IN THE NO-OWNER STATE TOO — a completion, and it is
        recorded in `DESIGN_NOTE_deployment_card_no_owner_has_no_opener.md`.

        The canvas gates `dOwnTrOpen` on `dOwnOn`, so a school with no owner
        draws the sentence "Assign one with Transfer ownership once someone
        takes it on." and no "Transfer ownership" control anywhere on the
        card. That is a drawn dead end: the sentence instructs the operator to
        use a button the same state does not draw.

        It reads as an oversight rather than a decision, because the canvas's
        OWN handler implements this exact path: `dOwnTrGo` (MI:7716) branches
        `if (o) CLg.transfer(...) else CLg.deployed(co, tr.to, em, "Assigned
        deployment owner " + ...)`, which is dead code unless the panel can be
        opened without an owner. The API has the matching verb
        (`TenantDeploymentOwnerService::AUDIT_ASSIGNED`).

        So the same drawn button, with the drawn label and the drawn styles,
        is rendered beside the sentence that names it. No new copy and no new
        treatment — if Design would rather the sentence changed, that is the
        other way to close it.
      */}
      {owner === null && mayTransfer && (
        <div style={{ marginTop: 10 }}>
          <TransferOpener onOpen={openPanel} />
        </div>
      )}

      <div style={{ fontSize: 12, fontWeight: 600, marginTop: 14 }}>
        {LATEST_CHANGES}
      </div>
      {latestChanges(rows).map((row, i) => (
        <div
          key={`${row.at ?? "none"}-${i}`}
          style={{
            display: "grid",
            gridTemplateColumns: "118px minmax(0,1fr)",
            columnGap: 12,
            padding: "7px 0",
            borderTop: "1px solid var(--line)",
            fontSize: 12.5,
          }}
        >
          <span
            className="qhub-mono"
            style={{ fontSize: 11, color: "var(--txt3)" }}
          >
            {row.when}
          </span>
          <span style={{ minWidth: 0 }}>
            <b style={{ fontWeight: 600 }}>{row.by}</b>{" "}
            <span style={{ color: "var(--txt3)" }}>· {row.area} ·</span>{" "}
            {row.text}
          </span>
        </div>
      ))}
    </div>
  )
}

/**
 * The drawn "Transfer ownership" control — MI:2496.
 *
 * One definition for the two states that render it: beside the owner's name
 * as drawn, and beside the no-owner sentence that names it. Two copies is how
 * the same button comes to have two paddings.
 */
function TransferOpener({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      style={{
        fontSize: 12,
        color: "var(--txt2)",
        border: "1px solid var(--line-strong)",
        borderRadius: 9,
        padding: "6px 11px",
        cursor: "pointer",
        whiteSpace: "nowrap",
        background: "transparent",
        fontFamily: "inherit",
      }}
    >
      {TRANSFER_OWNERSHIP}
    </button>
  )
}

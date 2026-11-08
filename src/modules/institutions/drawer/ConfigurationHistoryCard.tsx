"use client"

import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import apiClient from "@/lib/clients/apiClient"
import {
  AUDIT_RECORDED,
  recordedEvent,
} from "@/modules/platform-team/audit-sentence"
import { writeFailure } from "@/modules/platform-fee-collection/drawn"

import {
  CONFIG_FILTERS_CLEARED,
  CONFIG_HISTORY_EMPTY,
  CONFIG_HISTORY_NO_OWNER,
  CONFIG_HISTORY_SUBTITLE,
  configArea,
  configAreaOptions,
  configHistoryCount,
  configHistoryCsv,
  configHistoryFilename,
  configSentence,
  configStaffOptions,
  configStamp,
  matchesConfigFilters,
  ownerTag,
  resolveConfigFilters,
  type ConfigFilters,
  type ConfigHistoryRow,
} from "./config-history"

const SELECT: React.CSSProperties = {
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 9,
  padding: "6px 9px",
  fontSize: 12.5,
  color: "var(--txt)",
  fontFamily: "inherit",
}

/**
 * Configuration history — the Audit tab's first drawn card (MI:3753-3767).
 *
 * Every change QHub staff made to one school, newest first, filterable by
 * area and by who made it, with the whole filtered list exportable.
 *
 * The export is built in the browser from rows already on screen — it is the
 * list the reader is looking at, written out, which is why there is no second
 * endpoint for it and why it carries the filters.
 */
export function ConfigurationHistoryCard({
  tenantId,
  institution,
  owner,
}: {
  tenantId: number
  institution: string
  owner: string | null
}) {
  const [picked, setPicked] = useState<ConfigFilters>(CONFIG_FILTERS_CLEARED)
  const client = useQueryClient()

  const { data } = useQuery({
    queryKey: ["institutions", tenantId, "config-history"],
    queryFn: () =>
      apiClient.get<{
        data: ConfigHistoryRow[]
        meta?: { settlementsWithheld?: boolean }
      }>(`/platform/tenants/${tenantId}/config-history`, {
        access_token: true,
      }),
  })

  const all = useMemo(() => data?.data ?? [], [data])

  // A selection that is no longer on its list reads as "all" rather than as
  // nothing, which is the canvas's own rule (MI:7706).
  const filters = useMemo(
    () => resolveConfigFilters(picked, all),
    [picked, all]
  )

  const rows = useMemo(
    () => all.filter((r) => matchesConfigFilters(r, filters)),
    [all, filters]
  )

  const areas = useMemo(() => configAreaOptions(all), [all])
  const staff = useMemo(() => configStaffOptions(all), [all])

  /**
   * Records the export, then writes the file.
   *
   * THIS ORDER IS THE PANE'S OWN PROMISE. The audit card beside this one says
   * "Append-only · exports are themselves logged", and the file is composed
   * here in the browser — so a row written after the download would depend on
   * a request this machine might never make. Asking first means a failed
   * write produces no file rather than an unlogged one, which is what the
   * endpoint's own refusal says too.
   *
   * The filters travel with it, because "exported the change history" does
   * not say which rows left.
   */
  const recordExport = useMutation({
    mutationFn: () =>
      apiClient.post(
        `/platform/tenants/${tenantId}/config-history/exports`,
        {
          area: filters.area,
          staff: filters.staff,
          rows: rows.length,
        },
        { access_token: true }
      ),
    onSuccess: () => {
      const blob = new Blob([configHistoryCsv(rows)], { type: "text/csv" })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")

      link.href = url
      link.download = configHistoryFilename(institution)
      document.body.append(link)
      link.click()
      link.remove()
      // Revoked on a later tick rather than immediately: the click is
      // asynchronous and a URL revoked under it downloads nothing.
      setTimeout(() => URL.revokeObjectURL(url), 1500)

      // The row it just wrote belongs in the list it was exported from.
      void client.invalidateQueries({
        queryKey: ["institutions", tenantId, "config-history"],
      })
    },
    onError: (error) => toast.error(writeFailure(error)),
  })

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "16px 22px",
        marginBottom: 16,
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
        <div style={{ fontSize: 14, fontWeight: 600, color: "var(--txt)" }}>
          Configuration history
        </div>
        <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
          {CONFIG_HISTORY_SUBTITLE}
          {owner ?? CONFIG_HISTORY_NO_OWNER}
        </div>
        <button
          type="button"
          onClick={() => recordExport.mutate()}
          disabled={recordExport.isPending}
          style={{
            marginLeft: "auto",
            fontSize: 12,
            color: "var(--txt2)",
            border: "1px solid var(--line-strong)",
            borderRadius: 9,
            padding: "6px 11px",
            cursor: "pointer",
            background: "transparent",
            fontFamily: "inherit",
          }}
        >
          Export CSV
        </button>
      </div>

      <div
        style={{
          display: "flex",
          gap: 8,
          marginTop: 12,
          flexWrap: "wrap",
        }}
      >
        <select
          value={filters.area}
          onChange={(e) => setPicked({ ...filters, area: e.target.value })}
          aria-label="Filter the history by area"
          style={SELECT}
        >
          {areas.map((area) => (
            <option key={area} value={area}>
              {area}
            </option>
          ))}
        </select>

        <select
          value={filters.staff}
          onChange={(e) => setPicked({ ...filters, staff: e.target.value })}
          aria-label="Filter the history by who made the change"
          style={SELECT}
        >
          {staff.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>

        <span
          style={{
            fontSize: 12,
            color: "var(--txt3)",
            alignSelf: "center",
          }}
        >
          {configHistoryCount(rows.length)}
        </span>
      </div>

      <div style={{ marginTop: 10 }} />

      {rows.map((row) => {
        const said = configSentence(row)

        return (
          <div
            key={row.id}
            style={{
              padding: "9px 2px",
              borderTop: "1px solid var(--line2)",
            }}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "4px 8px",
                alignItems: "baseline",
                fontSize: 11,
                color: "var(--txt3)",
              }}
            >
              <span className="qhub-mono">{configStamp(row.at)}</span>
              <span>·</span>
              <span style={{ fontWeight: 600, color: "var(--txt2)" }}>
                {row.actor}
                {ownerTag(row.actor, owner)}
              </span>
              <span>·</span>
              <span>{configArea(row.action, row.entityType)}</span>
            </div>
            <div
              style={{
                fontSize: 12.5,
                color: "var(--txt)",
                lineHeight: 1.45,
                marginTop: 3,
              }}
            >
              {said.kind === "said" ? (
                said.text
              ) : (
                <>
                  {AUDIT_RECORDED}{" "}
                  <span className="qhub-mono">{recordedEvent(said.event)}</span>
                </>
              )}
            </div>
          </div>
        )
      })}

      {rows.length === 0 && (
        <div
          style={{
            fontSize: 12.5,
            color: "var(--txt4)",
            padding: "12px 2px",
            borderTop: "1px solid var(--line2)",
          }}
        >
          {CONFIG_HISTORY_EMPTY}
        </div>
      )}
    </div>
  )
}

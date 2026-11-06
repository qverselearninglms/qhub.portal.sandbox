"use client"

import { useState } from "react"

import { usePlatformPermissions } from "@/lib/auth/platform-permissions"

import {
  API_ENDPOINT_LABEL,
  API_ENDPOINT_PLACEHOLDER,
  API_FIELD_MAP_LABEL,
  API_FIELD_ROWS,
  API_KEY_LABEL,
  API_KEY_SAVE,
  API_SCHEDULE_LABEL,
  API_UNIT_LABEL,
  apiKeyPlaceholder,
  apiPill,
  lastSyncSaid,
  syncRunLine,
  unitLabel,
  unitNote,
} from "../drawn"
import { useFeeCollection } from "../hooks/use-fee-collection"
import {
  useSaveFeeCollectionApi,
  useStoreFeeCollectionApiKey,
} from "../hooks/use-fee-collection-mutations"
import { dayYearWat } from "@/lib/datetime"

/**
 * HOW QVERSE READS A SCHOOL'S OWN PAYMENT SYSTEM — `Fee Collection.dc.html`
 * `:71-94`, the second of that screen's five cards.
 *
 * ===================================================================
 * IN API MODE ONLY, WHICH IS THE CANVAS'S OWN CONDITION
 * ===================================================================
 * `apiOn = isApi` (`:174`), and `isApi` is `mode === "api"`. A school whose
 * fees Qverse collects, or one that uploads a list, has no API to read — and
 * the server agrees: `blockedBy()` answers "Qverse collects this school's
 * fees, so there is no payments API to read." for the first of those.
 *
 * Drawing the card in every mode and letting that sentence explain itself
 * would put a configuration surface in front of an operator for a connection
 * their school will never have.
 *
 * ===================================================================
 * THE CONFIG HALF ONLY — AND THE ROUTE TABLE IS WHY
 * ===================================================================
 * The canvas draws `Test connection` and `Sync now` in this card's header.
 * Neither exists on the platform host: `POST …/api/test` and
 * `POST …/api/sync` are the SCHOOL's routes. The console configures the
 * connection and the school operates it, which is the split `updateApi`'s own
 * refusal states once a school is live — "its payments API is its own to
 * change in its portal."
 *
 * So the header carries the status, the last sync and nothing to press. The
 * two labels are enumerated in `API_CONTROLS_WITHOUT_A_CONSOLE_ROUTE` rather
 * than left as an absence nobody wrote down.
 *
 * ===================================================================
 * `blockedBy` IS SHOWN STANDING, WHERE THE CANVAS SHOWS IT ON A PRESS
 * ===================================================================
 * `:78`'s slot holds `apiErr`, which the canvas fills from `need()` when
 * Test or Sync is pressed. Those two presses are the only things that could
 * fill it — and they are not here — so the slot would never show anything.
 *
 * The server composes the same four sentences as `blockedBy`, continuously,
 * and each names exactly what is still missing before the school can use the
 * connection. Standing is the only reading that keeps the slot doing its job
 * once its trigger is gone, and it is what an operator setting the connection
 * up actually needs: the list of what is left.
 *
 * ===================================================================
 * WRITES LAND ON BLUR FOR THE FIELDS, AT ONCE FOR THE CHIPS
 * ===================================================================
 * The same division the mode card above already makes, and for the same
 * reason. `endpoint` is validated `url` and `starts_with:https://`, so a PUT
 * per keystroke would refuse an operator eight times while they typed
 * "https://" — and the field-map values are trimmed before they are sent,
 * which the canvas also does (`:200`). A chip is a finished choice and goes
 * immediately.
 *
 * THE KEY IS ITS OWN ROUTE AND ITS OWN BUTTON. `PUT …/api/key` takes `key`
 * as `present|nullable`, so there is no partial form of it and an empty
 * string CLEARS the key rather than leaving it alone — which is exactly why
 * it cannot ride on blur with the others. `Save key` appears when something
 * has been typed, as `apiKeySaveOn` (`:190`) draws it.
 */

const FIELD: React.CSSProperties = {
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 9,
  padding: "8px 10px",
  fontSize: 13,
  color: "var(--txt)",
}

const MONO = "var(--font-mono), 'Geist Mono', monospace"

const FIELD_LABEL: React.CSSProperties = {
  fontSize: 12,
  color: "var(--txt3)",
  marginBottom: 4,
}

const COLUMN: React.CSSProperties = {
  flex: "1 1 300px",
  minWidth: 0,
  display: "flex",
  flexDirection: "column",
  gap: 8,
}

/** `:80`, `:84` — a row of chips. */
const CHIP_ROW: React.CSSProperties = {
  display: "flex",
  gap: 6,
  flexWrap: "wrap",
}

/** The canvas's `ch()` at this card's two sizes (`:80` 12.5px, `:84` 12px). */
function Chip({
  label,
  on,
  disabled,
  size,
  onPress,
}: {
  label: string
  on: boolean
  disabled: boolean
  size: 12 | 12.5
  onPress: () => void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      disabled={disabled}
      onClick={onPress}
      style={{
        appearance: "none",
        font: "inherit",
        fontSize: size,
        fontWeight: on ? 600 : 500,
        color: on ? "var(--txt)" : "var(--txt2)",
        background: on ? "var(--accent-soft)" : "var(--panel)",
        border: `1px solid ${on ? "var(--accent-brd)" : "var(--line-strong)"}`,
        padding: size === 12 ? "6px 11px" : "7px 12px",
        borderRadius: 9,
        cursor: disabled ? "default" : "pointer",
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </button>
  )
}

export function PaymentApiCard({
  tenantId,
  short,
}: {
  tenantId: number
  short: string
}) {
  const { can } = usePlatformPermissions()
  const canSet = can("infrastructure.manage")

  const collection = useFeeCollection(tenantId)
  const saveApi = useSaveFeeCollectionApi(tenantId)
  const saveKey = useStoreFeeCollectionApiKey(tenantId)

  /*
   * WHAT IS TYPED BUT NOT YET STORED, held until the server confirms rather
   * than cleared on blur — the mode card's own rule, for its own reason: a
   * refused write leaves the operator's value in front of them to correct.
   */
  const [endpointDraft, setEndpointDraft] = useState<string | null>(null)
  const [keyDraft, setKeyDraft] = useState("")
  const [mapDraft, setMapDraft] = useState<Record<string, string>>({})

  const data = collection.data

  /* `:174` — this card is API mode's. */
  if (data === undefined || data.api.mode !== "api") {
    return null
  }

  const api = data.api
  const pill = apiPill(api.status)

  const endpointValue = endpointDraft ?? api.endpoint ?? ""

  const commitEndpoint = () => {
    const typed = endpointValue.trim()
    const stored = api.endpoint ?? ""

    if (typed === stored) {
      return
    }

    saveApi.mutate({ endpoint: typed === "" ? null : typed })
  }

  const commitMap = (key: string) => {
    const typed = (mapDraft[key] ?? "").trim()
    const stored = api.fieldMap[key] ?? ""

    if (typed === "" || typed === stored) {
      return
    }

    saveApi.mutate({ fieldMap: { [key]: typed } })
  }

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 18,
        boxShadow: "var(--shadow-card)",
        padding: "16px 18px",
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      {/* `:73` — the title, the status pill and the last sync. */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 600 }}>
          {short}&apos;s payment API
        </div>

        <span
          style={{
            fontFamily: MONO,
            fontSize: 9.5,
            letterSpacing: "0.07em",
            padding: "4px 10px",
            borderRadius: 999,
            whiteSpace: "nowrap",
            color: pill.color,
            background: pill.background,
          }}
        >
          {pill.text}
        </span>

        <span style={{ fontSize: 12, color: "var(--txt3)" }}>
          {lastSyncSaid(api.lastSyncAt)}
        </span>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
        <div style={COLUMN}>
          {/* `:76` — the endpoint, in mono because it is an address. */}
          <div>
            <div style={FIELD_LABEL}>{API_ENDPOINT_LABEL}</div>
            <input
              value={endpointValue}
              placeholder={API_ENDPOINT_PLACEHOLDER}
              disabled={!canSet}
              aria-label={API_ENDPOINT_LABEL}
              onChange={(event) => setEndpointDraft(event.target.value)}
              onBlur={commitEndpoint}
              style={{ ...FIELD, width: "100%", fontFamily: MONO }}
            />
          </div>

          {/* `:77` — the key, write-only, with its own button. */}
          <div>
            <div style={FIELD_LABEL}>{API_KEY_LABEL}</div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="password"
                value={keyDraft}
                placeholder={apiKeyPlaceholder(api.keySet, short)}
                disabled={!canSet}
                aria-label={API_KEY_LABEL}
                onChange={(event) => setKeyDraft(event.target.value)}
                style={{
                  ...FIELD,
                  flex: 1,
                  minWidth: 0,
                  fontFamily: MONO,
                }}
              />
              {keyDraft.trim() !== "" && (
                <button
                  type="button"
                  disabled={!canSet}
                  onClick={() =>
                    saveKey.mutate(keyDraft.trim(), {
                      onSuccess: () => setKeyDraft(""),
                    })
                  }
                  style={{
                    appearance: "none",
                    font: "inherit",
                    fontSize: 12.5,
                    color: "var(--txt2)",
                    background: "transparent",
                    border: "1px solid var(--line-strong)",
                    borderRadius: 9,
                    padding: "8px 12px",
                    cursor: canSet ? "pointer" : "default",
                    whiteSpace: "nowrap",
                  }}
                >
                  {API_KEY_SAVE}
                </button>
              )}
            </div>
          </div>

          {/* `:78` — what is still missing. See the docblock on why standing. */}
          {api.blockedBy !== null && (
            <div style={{ fontSize: 12, color: "var(--neg)" }}>
              {api.blockedBy}
            </div>
          )}

          {/* `:79-80` — how often Qverse looks. */}
          <div
            style={{ fontSize: 12, color: "var(--txt3)", marginTop: 4 }}
            id={`api-schedule-${tenantId}`}
          >
            {API_SCHEDULE_LABEL}
          </div>
          <div
            style={CHIP_ROW}
            role="radiogroup"
            aria-labelledby={`api-schedule-${tenantId}`}
          >
            {api.schedules.map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                on={api.schedule === option.value}
                disabled={!canSet}
                size={12.5}
                onPress={() => saveApi.mutate({ schedule: option.value })}
              />
            ))}
          </div>
        </div>

        <div style={{ ...COLUMN, gap: 6 }}>
          {/* `:83-85` — the unit, and what it means. */}
          <div
            style={{ fontSize: 12, color: "var(--txt3)" }}
            id={`api-unit-${tenantId}`}
          >
            {API_UNIT_LABEL}
          </div>
          <div
            style={CHIP_ROW}
            role="radiogroup"
            aria-labelledby={`api-unit-${tenantId}`}
          >
            {api.units.map((unit) => (
              <Chip
                key={unit}
                label={unitLabel(unit)}
                on={api.unit === unit}
                disabled={!canSet}
                size={12}
                onPress={() => saveApi.mutate({ unit })}
              />
            ))}
          </div>
          <div
            style={{
              fontSize: 11.5,
              color: "var(--txt3)",
              lineHeight: 1.5,
              marginBottom: 6,
            }}
          >
            {unitNote(api.unit)}
          </div>

          {/* `:86-87` — theirs → ours, five rows whatever is stored. */}
          <div style={{ fontSize: 12, color: "var(--txt3)" }}>
            {API_FIELD_MAP_LABEL}
          </div>
          {API_FIELD_ROWS.map((row) => (
            <div
              key={row.key}
              style={{ display: "flex", alignItems: "center", gap: 8 }}
            >
              <input
                value={mapDraft[row.key] ?? api.fieldMap[row.key] ?? ""}
                disabled={!canSet}
                aria-label={row.label}
                onChange={(event) =>
                  setMapDraft((held) => ({
                    ...held,
                    [row.key]: event.target.value,
                  }))
                }
                onBlur={() => commitMap(row.key)}
                style={{
                  ...FIELD,
                  flex: 1,
                  minWidth: 0,
                  padding: "6px 9px",
                  fontFamily: MONO,
                  fontSize: 12,
                }}
              />
              <span style={{ color: "var(--txt4)" }}>→</span>
              <span style={{ width: 110, fontSize: 12.5 }}>{row.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* `:92` — the last five runs: when, and what came of it. */}
      {api.runs.map((run) => (
        <div
          key={run.id}
          style={{
            display: "flex",
            gap: 10,
            fontSize: 12.5,
            padding: "7px 0",
            borderBottomWidth: 1,
            borderBottomStyle: "solid",
            borderBottomColor: "var(--line)",
          }}
        >
          <span style={{ flex: 1 }}>
            {dayYearWat(run.finishedAt ?? run.startedAt ?? "")}
          </span>
          <span style={{ color: "var(--txt3)" }}>
            {syncRunLine({
              rows: run.counts.rows,
              matched: run.counts.matched,
              unreadable: run.counts.unreadable,
            })}
          </span>
        </div>
      ))}
    </div>
  )
}

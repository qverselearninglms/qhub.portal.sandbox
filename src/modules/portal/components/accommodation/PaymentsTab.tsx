"use client"

import {
  AccEmpty,
  Card,
  CardSub,
  CardTitle,
  KpiStrip,
  Mono,
  OutlineAccentButton,
  StatusPill,
  TableHead,
} from "@/modules/portal/components/accommodation/parts"
import { Pager } from "@/modules/portal/components/Pager"
import {
  CHARGES_COLUMNS,
  CHARGES_EMPTY,
  CHARGES_HEADERS,
  CHARGES_SUB,
  chargeKpis,
  chargeRows,
  type ChargeTableRow,
} from "@/modules/portal/data/accommodationCharges"
import {
  TableError,
  TableSkeleton,
} from "@/modules/learn/components/TableStates"

import type { ChargeMeta, ChargeRow } from "@/services/accommodationApi"

/**
 * Accommodation → Payments (`acTPy`).
 *
 * The view model builds a `method` field and the drawn table has NO method
 * column. None is added here.
 */
export function PaymentsTab({
  rows,
  meta,
  loading,
  failed,
  hostelPayments,
  offersOut,
  canManageMoney,
  busy,
  onRetry,
  onPage,
  onPerPage,
  onMarkRefunded,
}: {
  rows: readonly ChargeRow[]
  meta: ChargeMeta | undefined
  loading: boolean
  failed: boolean
  hostelPayments: number
  offersOut: number
  canManageMoney: boolean
  busy: boolean
  onRetry: () => void
  onPage: (page: number) => void
  onPerPage: (perPage: number) => void
  onMarkRefunded: (row: ChargeTableRow) => void
}) {
  const tableRows = chargeRows(rows)

  return (
    <>
      {meta !== undefined && (
        <KpiStrip
          tiles={chargeKpis(meta, { hostelPayments, offersOut })}
          minWidth={170}
        />
      )}

      <Card>
        <CardTitle>Hostel payments</CardTitle>
        <CardSub>{CHARGES_SUB}</CardSub>

        <TableHead columns={CHARGES_COLUMNS} headers={CHARGES_HEADERS} />

        {loading && <TableSkeleton columns={CHARGES_COLUMNS} textColumn={1} />}
        {!loading && failed && <TableError onRetry={onRetry} />}
        {!loading && !failed && tableRows.length === 0 && (
          <AccEmpty padding="18px 4px">{CHARGES_EMPTY}</AccEmpty>
        )}

        {!loading &&
          !failed &&
          tableRows.map((row) => (
            <div
              key={row.id}
              style={{
                display: "grid",
                gridTemplateColumns: CHARGES_COLUMNS,
                columnGap: 14,
                alignItems: "center",
                padding: "11px 4px",
                borderBottom: "1px solid var(--line)",
                fontSize: 12.5,
              }}
            >
              <div>
                <Mono color="var(--txt3)">{row.ref}</Mono>
              </div>
              <div
                style={{
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {row.who}
              </div>
              <div
                style={{
                  color: "var(--txt2)",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {row.kind}
              </div>
              <div>
                <Mono size={12} color="var(--txt)">
                  {row.amount}
                </Mono>
              </div>
              <div style={{ fontSize: 11.5, color: "var(--txt3)" }}>
                {row.when}
              </div>
              <div>
                <StatusPill badge={row.status} />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                {row.actOn && canManageMoney && (
                  <OutlineAccentButton
                    disabled={busy}
                    onClick={() => onMarkRefunded(row)}
                  >
                    Mark refunded
                  </OutlineAccentButton>
                )}
              </div>
            </div>
          ))}

        {meta !== undefined && (
          <Pager
            page={meta.currentPage}
            perPage={meta.perPage}
            total={meta.total}
            onPage={onPage}
            onPerPage={onPerPage}
          />
        )}
      </Card>
    </>
  )
}

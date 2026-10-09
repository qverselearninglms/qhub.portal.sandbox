"use client"

import {
  AccEmpty,
  Card,
  CardSub,
  CardTitle,
  ChipRow,
  Mono,
  OutlineAccentButton,
  StatusPill,
} from "@/modules/portal/components/accommodation/parts"
import { Pager } from "@/modules/portal/components/Pager"
import {
  MAINTENANCE_COLUMNS,
  MAINTENANCE_EMPTY,
  MAINTENANCE_SUB,
  maintenanceChips,
  maintenanceRows,
  type MaintenanceGroup,
  type MaintenanceTableRow,
} from "@/modules/portal/data/accommodationMaintenance"
import {
  TableError,
  TableSkeleton,
} from "@/modules/learn/components/TableStates"

import type {
  HallWithBeds,
  MaintenanceRow,
  PageMeta,
} from "@/services/accommodationApi"

/** Accommodation → Maintenance (`acTMt`). */
export function MaintenanceTab({
  rows,
  meta,
  loading,
  failed,
  halls,
  group,
  canManage,
  busy,
  onRetry,
  onGroup,
  onPage,
  onPerPage,
  onNext,
}: {
  rows: readonly MaintenanceRow[]
  meta: PageMeta | undefined
  loading: boolean
  failed: boolean
  halls: readonly HallWithBeds[]
  group: MaintenanceGroup
  canManage: boolean
  busy: boolean
  onRetry: () => void
  onGroup: (group: MaintenanceGroup) => void
  onPage: (page: number) => void
  onPerPage: (perPage: number) => void
  onNext: (row: MaintenanceTableRow) => void
}) {
  const tableRows = maintenanceRows(rows, halls)

  return (
    <Card>
      <CardTitle>Maintenance</CardTitle>
      <CardSub>{MAINTENANCE_SUB}</CardSub>

      <ChipRow chips={maintenanceChips(group)} onPick={onGroup} />

      {loading && (
        <TableSkeleton columns={MAINTENANCE_COLUMNS} textColumn={1} />
      )}
      {!loading && failed && <TableError onRetry={onRetry} />}
      {!loading && !failed && tableRows.length === 0 && (
        <AccEmpty padding="18px 0 4px">{MAINTENANCE_EMPTY}</AccEmpty>
      )}

      {!loading &&
        !failed &&
        tableRows.map((row) => (
          <div
            key={row.id}
            style={{
              display: "grid",
              gridTemplateColumns: MAINTENANCE_COLUMNS,
              columnGap: 14,
              alignItems: "center",
              padding: "13px 0",
              borderBottom: "1px solid var(--line)",
              fontSize: 12.5,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <Mono color="var(--txt3)">{row.ref}</Mono>
              <span
                style={{
                  fontSize: 9,
                  fontWeight: 600,
                  letterSpacing: ".06em",
                  color: row.urgencyTone,
                  background: row.urgencyBg,
                  padding: "2px 6px",
                  borderRadius: 5,
                  alignSelf: "flex-start",
                }}
              >
                {row.urgency}
              </span>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: "var(--txt)", lineHeight: 1.45 }}>
                {row.desc}
              </div>
              <div style={{ fontSize: 11, color: "var(--txt4)", marginTop: 2 }}>
                {row.meta}
              </div>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12, color: "var(--txt2)" }}>
                {row.staff}
              </div>
              <div style={{ fontSize: 11, color: row.dueColor, marginTop: 2 }}>
                {row.due}
              </div>
            </div>
            <div>
              <StatusPill badge={row.status} />
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                minWidth: 110,
              }}
            >
              {row.next !== null && canManage && (
                <OutlineAccentButton
                  disabled={busy}
                  onClick={() => onNext(row)}
                >
                  {row.next.label}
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
  )
}

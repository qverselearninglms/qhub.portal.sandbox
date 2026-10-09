"use client"

import {
  AccEmpty,
  AccInput,
  Card,
  CardSub,
  CardTitle,
  ChipRow,
  Mono,
  OutlineAccentButton,
  OutlineButton,
  StatusPill,
  TableHead,
} from "@/modules/portal/components/accommodation/parts"
import { Pager } from "@/modules/portal/components/Pager"
import {
  REQUESTS_COLUMNS,
  REQUESTS_EMPTY,
  REQUESTS_SUB,
  RESIDENTS_COLUMNS,
  RESIDENTS_EMPTY,
  RESIDENTS_HEADERS,
  RESIDENTS_SEARCH_PLACEHOLDER,
  RESIDENTS_SUB,
  requestRows,
  residentChips,
  residentRows,
  type RequestRow,
  type ResidentState,
  type ResidentTableRow,
} from "@/modules/portal/data/accommodationResidents"
import {
  TableError,
  TableSkeleton,
} from "@/modules/learn/components/TableStates"

import type {
  HallWithBeds,
  PageMeta,
  ResidentRequestRow,
  ResidentRow,
} from "@/services/accommodationApi"

/** Accommodation → Residents (`acTRs`). */
export function ResidentsTab({
  requests,
  requestsLoading,
  requestsFailed,
  halls,
  residents,
  residentsMeta,
  residentsLoading,
  residentsFailed,
  state,
  search,
  checkInOpen,
  canDecideRequests,
  canManageResidents,
  busy,
  onRetryRequests,
  onRetryResidents,
  onApprove,
  onDecline,
  onState,
  onSearch,
  onPage,
  onPerPage,
  onResidentAction,
}: {
  requests: readonly ResidentRequestRow[]
  requestsLoading: boolean
  requestsFailed: boolean
  halls: readonly HallWithBeds[]
  residents: readonly ResidentRow[]
  residentsMeta: PageMeta | undefined
  residentsLoading: boolean
  residentsFailed: boolean
  state: ResidentState
  search: string
  checkInOpen: boolean
  canDecideRequests: boolean
  canManageResidents: boolean
  busy: boolean
  onRetryRequests: () => void
  onRetryResidents: () => void
  onApprove: (row: RequestRow) => void
  onDecline: (row: RequestRow) => void
  onState: (state: ResidentState) => void
  onSearch: (search: string) => void
  onPage: (page: number) => void
  onPerPage: (perPage: number) => void
  onResidentAction: (row: ResidentTableRow) => void
}) {
  const reqRows = requestRows(requests, halls)
  const rsRows = residentRows(residents, { checkInOpen })

  return (
    <>
      <Card>
        <CardTitle>Requests</CardTitle>
        <CardSub>{REQUESTS_SUB}</CardSub>
        {requestsLoading && (
          <TableSkeleton columns={REQUESTS_COLUMNS} textColumn={1} />
        )}
        {!requestsLoading && requestsFailed && (
          <TableError onRetry={onRetryRequests} />
        )}
        {!requestsLoading && !requestsFailed && reqRows.length === 0 && (
          <AccEmpty padding="14px 0 2px">{REQUESTS_EMPTY}</AccEmpty>
        )}
        {!requestsLoading &&
          !requestsFailed &&
          reqRows.map((row) => (
            <div
              key={row.id}
              style={{
                display: "grid",
                gridTemplateColumns: REQUESTS_COLUMNS,
                columnGap: 14,
                alignItems: "center",
                padding: "12px 0",
                borderBottom: "1px solid var(--line)",
                fontSize: 12.5,
              }}
            >
              <div>
                <StatusPill
                  badge={{ text: row.kind, tone: row.kindTone, bg: row.kindBg }}
                />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 500 }}>{row.who}</div>
                <div
                  style={{ fontSize: 11, color: "var(--txt4)", marginTop: 1 }}
                >
                  {row.where}
                </div>
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ color: "var(--txt2)", lineHeight: 1.45 }}>
                  {row.reason}
                </div>
                <div
                  style={{ fontSize: 11, color: "var(--txt4)", marginTop: 1 }}
                >
                  {row.when}
                </div>
              </div>
              {canDecideRequests && (
                <div style={{ display: "flex", gap: 8 }}>
                  <OutlineAccentButton
                    disabled={busy}
                    onClick={() => onApprove(row)}
                  >
                    {row.okLabel}
                  </OutlineAccentButton>
                  <OutlineButton disabled={busy} onClick={() => onDecline(row)}>
                    Decline
                  </OutlineButton>
                </div>
              )}
            </div>
          ))}
      </Card>

      <Card>
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div>
            <CardTitle>Residents</CardTitle>
            <CardSub>{RESIDENTS_SUB}</CardSub>
          </div>
          <div style={{ marginLeft: "auto", width: 240 }}>
            <AccInput
              value={search}
              onChange={onSearch}
              placeholder={RESIDENTS_SEARCH_PLACEHOLDER}
            />
          </div>
        </div>

        <ChipRow chips={residentChips(state)} onPick={onState} />

        <TableHead columns={RESIDENTS_COLUMNS} headers={RESIDENTS_HEADERS} />

        {residentsLoading && (
          <TableSkeleton columns={RESIDENTS_COLUMNS} textColumn={0} />
        )}
        {!residentsLoading && residentsFailed && (
          <TableError onRetry={onRetryResidents} />
        )}
        {!residentsLoading && !residentsFailed && rsRows.length === 0 && (
          <AccEmpty padding="18px 4px">{RESIDENTS_EMPTY}</AccEmpty>
        )}

        {!residentsLoading &&
          !residentsFailed &&
          rsRows.map((row) => (
            <div
              key={row.bedId}
              style={{
                display: "grid",
                gridTemplateColumns: RESIDENTS_COLUMNS,
                columnGap: 14,
                alignItems: "center",
                padding: "10px 4px",
                borderBottom: "1px solid var(--line)",
                fontSize: 12.5,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontWeight: 500,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {row.name}
                </div>
                <div>
                  <Mono>{row.matric}</Mono>
                </div>
              </div>
              <div
                style={{
                  color: "var(--txt2)",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {row.place}
              </div>
              <div style={{ fontSize: 11.5, color: "var(--txt3)" }}>
                {row.src}
              </div>
              <div>
                <StatusPill badge={row.status} />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                {row.act !== "" && canManageResidents && (
                  <OutlineAccentButton
                    disabled={busy}
                    onClick={() => onResidentAction(row)}
                  >
                    {row.act}
                  </OutlineAccentButton>
                )}
                {row.hint !== "" && (
                  <span style={{ fontSize: 11, color: "var(--txt4)" }}>
                    {row.hint}
                  </span>
                )}
              </div>
            </div>
          ))}

        {residentsMeta !== undefined && (
          <Pager
            page={residentsMeta.currentPage}
            perPage={residentsMeta.perPage}
            total={residentsMeta.total}
            onPage={onPage}
            onPerPage={onPerPage}
          />
        )}
      </Card>
    </>
  )
}

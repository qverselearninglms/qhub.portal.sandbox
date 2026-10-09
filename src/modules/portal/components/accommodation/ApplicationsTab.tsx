"use client"

import { useState } from "react"

import {
  AccEmpty,
  AccInput,
  Card,
  CardSub,
  CardTitle,
  ChipRow,
  Mono,
  StatusPill,
  TableHead,
} from "@/modules/portal/components/accommodation/parts"
import { Pager } from "@/modules/portal/components/Pager"
import {
  APPLICATIONS_COLUMNS,
  APPLICATIONS_EMPTY,
  APPLICATIONS_HEADERS,
  APPLICATIONS_SEARCH_PLACEHOLDER,
  appGenderChips,
  appGroupChips,
  applicationRows,
  applicationsNote,
  type AppGender,
  type AppGroup,
} from "@/modules/portal/data/accommodationApplications"
import {
  TableError,
  TableSkeleton,
} from "@/modules/learn/components/TableStates"

import type {
  ApplicationRow,
  CycleOverview,
  HallWithBeds,
  PageMeta,
} from "@/services/accommodationApi"

/** Accommodation → Applications (`acTAp`). */
export function ApplicationsTab({
  phase,
  rows,
  meta,
  loading,
  failed,
  overview,
  halls,
  waitlistPositions,
  group,
  gender,
  search,
  now,
  onRetry,
  onGroup,
  onGender,
  onSearch,
  onPage,
  onPerPage,
  onOpen,
}: {
  phase: string
  rows: readonly ApplicationRow[]
  meta: PageMeta | undefined
  loading: boolean
  failed: boolean
  overview: CycleOverview | undefined
  halls: readonly HallWithBeds[]
  waitlistPositions: Map<number, number>
  group: AppGroup
  gender: AppGender
  search: string
  now: number
  onRetry: () => void
  onGroup: (group: AppGroup) => void
  onGender: (gender: AppGender) => void
  onSearch: (search: string) => void
  onPage: (page: number) => void
  onPerPage: (perPage: number) => void
  onOpen: (applicationId: number) => void
}) {
  const narrowed = gender !== "all" || search.trim() !== ""
  const tableRows = applicationRows(rows, { halls, waitlistPositions, now })

  /** Which row the pointer (or the keyboard) is on — the drawn row hover. */
  const [hovered, setHovered] = useState<number | null>(null)

  return (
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
          <CardTitle>Applications</CardTitle>
          <CardSub>{applicationsNote(phase)}</CardSub>
        </div>
        <div style={{ marginLeft: "auto", width: 240 }}>
          <AccInput
            value={search}
            onChange={onSearch}
            placeholder={APPLICATIONS_SEARCH_PLACEHOLDER}
          />
        </div>
      </div>

      <ChipRow
        chips={appGroupChips(group, overview, narrowed)}
        onPick={onGroup}
      />
      <ChipRow chips={appGenderChips(gender)} onPick={onGender} marginTop={8} />

      <TableHead
        columns={APPLICATIONS_COLUMNS}
        headers={APPLICATIONS_HEADERS}
      />

      {loading && (
        <TableSkeleton columns={APPLICATIONS_COLUMNS} textColumn={0} />
      )}
      {!loading && failed && <TableError onRetry={onRetry} />}
      {!loading && !failed && tableRows.length === 0 && (
        <AccEmpty padding="18px 4px">{APPLICATIONS_EMPTY}</AccEmpty>
      )}

      {!loading &&
        !failed &&
        tableRows.map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={() => onOpen(row.id)}
            /*
             * THE DRAWN HOVER. The row carries
             * `style-hover="background:var(--row-hover)"` in the canvas and
             * had none here. Done with the pointer handlers rather than a CSS
             * rule because that is how this repo already draws a hover on a
             * row it renders inline (`TicketQueueTable`), and the token is the
             * canvas's own, already in `portal-tokens.css`.
             *
             * POINTER ONLY. The canvas draws `style-hover` and nothing for
             * focus; the keyboard treatment on these rows is the product-wide
             * focus ring, and a second fill on focus would be a state nobody
             * drew.
             */
            onMouseEnter={() => setHovered(row.id)}
            onMouseLeave={() => setHovered((id) => (id === row.id ? null : id))}
            style={{
              display: "grid",
              gridTemplateColumns: APPLICATIONS_COLUMNS,
              columnGap: 14,
              alignItems: "center",
              padding: "11px 4px",
              fontSize: 12.5,
              cursor: "pointer",
              width: "100%",
              background:
                hovered === row.id ? "var(--row-hover)" : "transparent",
              border: "none",
              borderBottom: "1px solid var(--line)",
              textAlign: "left",
              fontFamily: "inherit",
              color: "var(--txt)",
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
            <div style={{ color: "var(--txt3)" }}>{row.level}</div>
            <div
              style={{
                fontFamily: "'Geist Mono', monospace",
                fontSize: 11,
                color: "var(--txt2)",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {row.prefs}
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 7,
                minWidth: 0,
              }}
            >
              <span
                style={{
                  color: "var(--txt2)",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {row.claim}
              </span>
              {row.claimOn && <StatusPill badge={row.claimBadge} />}
            </div>
            <div style={{ color: "var(--txt3)" }}>{row.when}</div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-end",
                gap: 3,
              }}
            >
              <StatusPill badge={row.status} />
              <span
                style={{
                  fontSize: 10.5,
                  color: "var(--txt4)",
                  whiteSpace: "nowrap",
                }}
              >
                {row.sub}
              </span>
            </div>
          </button>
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

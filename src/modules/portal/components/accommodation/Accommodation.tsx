"use client"

import { useMemo, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"

import { ConfirmBeat } from "@/modules/portal/components/ConfirmBeat"
import { ModuleNotEnabled } from "@/modules/portal/components/ModuleNotEnabled"
import { ApplicationsTab } from "@/modules/portal/components/accommodation/ApplicationsTab"
import { ApplicationDialog } from "@/modules/portal/components/accommodation/ApplicationDialog"
import { HallsTab } from "@/modules/portal/components/accommodation/HallsTab"
import { MaintenanceTab } from "@/modules/portal/components/accommodation/MaintenanceTab"
import { OverviewTab } from "@/modules/portal/components/accommodation/OverviewTab"
import { PaymentsTab } from "@/modules/portal/components/accommodation/PaymentsTab"
import { ResidentsTab } from "@/modules/portal/components/accommodation/ResidentsTab"
import { SettingsTab } from "@/modules/portal/components/accommodation/SettingsTab"
import {
  AssignRepairDialog,
  CheckInDialog,
  CheckOutDialog,
  ManualAllocateDialog,
  ReasonDialog,
  RunAllocationDialog,
} from "@/modules/portal/components/accommodation/dialogs"
import {
  TableError,
  TableSkeleton,
} from "@/modules/learn/components/TableStates"

import {
  ACC_PAGE_SIZES,
  accommodationApi,
  accommodationKeys,
  accommodationQueryOptions,
  type AccPageSize,
} from "@/services/accommodationApi"
import { feeManagementQueryOptions } from "@/services/feeManagementApi"

import {
  DASH,
  accCycleLine,
  accTabPills,
  canAllocate as phaseAllocates,
  canCheckIn as phaseChecksIn,
  gridSelectionDefaults,
  waitlistPositions,
  type AccTab,
} from "@/modules/portal/data/accommodation"
import {
  allocationRunNotice,
  accBadgeCounts,
  type PhaseAction,
  type TodoRow,
  REOPEN_NOTICE,
} from "@/modules/portal/data/accommodationOverview"
import {
  REVOKE_NOTICE,
  revokeConfirm,
  type AppGender,
  type AppGroup,
} from "@/modules/portal/data/accommodationApplications"
import {
  BLOCK_PLACEHOLDER,
  blockDialog,
  gridSelection,
  hallToggleConfirm,
  unblockNotice,
} from "@/modules/portal/data/accommodationHalls"
import {
  DECLINE_PLACEHOLDER,
  checkInDialog,
  checkOutDialog,
  checkedOutNotice,
  declineDialog,
  movedNotice,
  noVacantBedNotice,
  roomChangeConfirm,
  type RequestRow,
  type ResidentState,
  type ResidentTableRow,
} from "@/modules/portal/data/accommodationResidents"
import {
  RESOLVE_PLACEHOLDER,
  assignDialog,
  assignedNotice,
  defaultAssignee,
  resolveDialog,
  startedNotice,
  type MaintenanceGroup,
  type MaintenanceTableRow,
} from "@/modules/portal/data/accommodationMaintenance"
import {
  refundConfirm,
  refundedNotice,
  type ChargeTableRow,
} from "@/modules/portal/data/accommodationCharges"
import {
  accommodationPortalGateNotice,
  firstFeatureRefusal,
} from "@/modules/portal/data/accommodationGate"
import type { ModuleTicket } from "@/modules/portal/data/moduleGate"

/**
 * Accommodation & hostels, the staff surface (B75).
 *
 * SELF-CONTAINED, as `FeeSchedule` is: the shell page hands it the permission
 * booleans and the two reporters and this owns its own reads, writes and view
 * state. The alternative — thirteen queries and fourteen mutations inside a
 * 3,400-line page — is the contention point the lift plan warns about.
 *
 * NOTICES GO TO THE BELL, not to a toast. `sonner` is only in the legacy
 * `(dashboard)` and `(authentication)` apps; the portal shell delivers every
 * notification through `notices`, so each drawn `notify("…")` becomes one bell
 * line with `when: "Just now"` — which the page's `onNotice` does.
 *
 * ONE CYCLE, AND NO SELECTOR IS DRAWN. `GET /cycles` answers newest first and
 * the canvas draws no way to choose between cycles, so the newest is the one
 * shown. A school running two at once has no drawn control for it; reported.
 */
export function Accommodation({
  school,
  canManage,
  canManageResidents,
  canManageMaintenance,
  canManageRequests,
  canManageMoney,
  onNotice,
  onRefused,
  onRaiseTicket,
}: {
  /** The institution's own name; the refusal card's body names it. */
  school: string
  canManage: boolean
  canManageResidents: boolean
  canManageMaintenance: boolean
  canManageRequests: boolean
  canManageMoney: boolean
  onNotice: (text: string) => void
  /**
   * A refusal, said in the SERVER'S OWN WORDS and in no others.
   *
   * `drawn` is the one exception and it is not a generic line: it is a
   * sentence the canvas draws for that exact refusal, passed only where there
   * is one. Every other call site passes the error alone, and the page says
   * nothing when the refusal carried nothing — see `serverWords`. This prop
   * used to take a required `fallback: string`, and eighteen call sites each
   * authored one; the canvas draws no failure state for any of them, so the
   * sentences were this lift's own invention and are gone.
   */
  onRefused: (error: unknown, drawn?: string) => void
  onRaiseTicket: (ticket: ModuleTicket) => void
}) {
  const client = useQueryClient()

  const [tab, setTab] = useState<AccTab>("overview")
  const [dialog, setDialog] = useState<Dialog>(null)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const [busy, setBusy] = useState(false)

  const [appFilters, setAppFilters] = useState<{
    group: AppGroup
    gender: AppGender
    search: string
    page: number
    perPage: AccPageSize
  }>({ group: "all", gender: "all", search: "", page: 1, perPage: 8 })

  const [grid, setGrid] = useState<{
    hallId: number | null
    block: string | null
    floor: number | null
    bedId: number | null
  }>({ hallId: null, block: null, floor: null, bedId: null })

  const [residentView, setResidentView] = useState<{
    state: ResidentState
    search: string
    page: number
    perPage: AccPageSize
  }>({ state: "all", search: "", page: 1, perPage: 8 })

  const [maintView, setMaintView] = useState<{
    group: MaintenanceGroup
    page: number
    perPage: AccPageSize
  }>({ group: "open", page: 1, perPage: 8 })

  const [chargeView, setChargeView] = useState<{
    page: number
    perPage: AccPageSize
  }>({ page: 1, perPage: 8 })

  /*
   * The clock, read once per render rather than per row: the drawn offer
   * countdown is the one thing on these screens that moves on its own, and the
   * row shaping stays pure by taking it as a value.
   */
  const now = Date.now()

  const cyclesQuery = useQuery(accommodationQueryOptions.cycles())
  const cycle = cyclesQuery.data?.[0]

  const sessionQuery = useQuery({
    ...feeManagementQueryOptions.sessionDetail(cycle?.sessionId ?? 0),
    enabled: cycle !== undefined,
  })

  const overviewQuery = useQuery({
    ...accommodationQueryOptions.overview(cycle?.id ?? 0),
    enabled: cycle !== undefined,
  })

  const hallsQuery = useQuery(accommodationQueryOptions.halls())
  const halls = hallsQuery.data ?? []

  const hall = halls.find((h) => h.id === grid.hallId) ?? halls[0]
  const selection =
    hall === undefined
      ? gridSelectionDefaults
      : gridSelection(hall, grid.block, grid.floor)

  const roomsQuery = useQuery({
    ...accommodationQueryOptions.rooms(
      hall?.id ?? 0,
      selection.block,
      selection.floor
    ),
    enabled: tab === "rooms" && hall !== undefined && selection.block !== "",
  })

  const bedQuery = useQuery({
    ...accommodationQueryOptions.bed(grid.bedId ?? 0),
    enabled: grid.bedId !== null,
  })

  const applicationsQuery = useQuery({
    ...accommodationQueryOptions.applications(cycle?.id ?? 0, {
      group: appFilters.group,
      ...(appFilters.gender === "all" ? {} : { gender: appFilters.gender }),
      ...(appFilters.search.trim() === ""
        ? {}
        : { search: appFilters.search.trim() }),
      perPage: appFilters.perPage,
      page: appFilters.page,
    }),
    enabled: cycle !== undefined && tab === "apps",
  })

  const residentsQuery = useQuery({
    ...accommodationQueryOptions.residents({
      state: residentView.state,
      ...(residentView.search.trim() === ""
        ? {}
        : { search: residentView.search.trim() }),
      perPage: residentView.perPage,
      page: residentView.page,
    }),
    enabled: tab === "res",
  })

  const requestsQuery = useQuery({
    ...accommodationQueryOptions.requests({ status: "PENDING", perPage: 32 }),
    enabled: tab === "res",
  })

  const maintQuery = useQuery({
    ...accommodationQueryOptions.maintenance({
      group: maintView.group,
      perPage: maintView.perPage,
      page: maintView.page,
    }),
    enabled: tab === "maint",
  })

  const chargesQuery = useQuery({
    ...accommodationQueryOptions.charges(cycle?.id ?? 0, {
      perPage: chargeView.perPage,
      page: chargeView.page,
    }),
    enabled: cycle !== undefined && tab === "pay",
  })

  /** The "Collected" tile's own count: HOSTEL_FEE rows, not every charge. */
  const hostelChargesQuery = useQuery({
    queryKey: accommodationKeys.charges(cycle?.id ?? 0, {
      kind: "HOSTEL_FEE",
      perPage: 8,
    }),
    queryFn: () =>
      accommodationApi.charges(cycle?.id ?? 0, {
        kind: "HOSTEL_FEE",
        perPage: 8,
      }),
    enabled: cycle !== undefined && tab === "pay",
  })

  const planQuery = useQuery({
    ...accommodationQueryOptions.allocationPlan(cycle?.id ?? 0),
    enabled: cycle !== undefined && dialog?.kind === "run",
  })

  const damageQuery = useQuery({
    ...accommodationQueryOptions.damagePrices(),
    enabled: dialog?.kind === "checkout",
  })

  const applicationQuery = useQuery({
    ...accommodationQueryOptions.application(
      dialog?.kind === "app" ? dialog.applicationId : 0
    ),
    enabled: dialog?.kind === "app",
  })

  /**
   * The waitlist, read for the one thing it answers that nothing else does:
   * a waitlisted applicant's POSITION IN THEIR OWN GENDER'S QUEUE, which is
   * what "#3 on the women's list" counts. `waitlistRank` on the row is one
   * monotonic sequence over the whole cycle and is not that number.
   */
  const waitlist = useQuery({
    queryKey: [...accommodationKeys.cycle(cycle?.id ?? 0), "waitlist"],
    queryFn: () => accommodationApi.waitlist(cycle?.id ?? 0),
    enabled:
      cycle !== undefined &&
      (tab === "apps" || dialog?.kind === "app" || dialog?.kind === "manual"),
  })

  const positions = useMemo(
    () => waitlistPositions(waitlist.data ?? []),
    [waitlist.data]
  )

  const refreshAll = () => {
    void client.invalidateQueries({ queryKey: accommodationKeys.all })
  }

  /**
   * One act: the call, the drawn toast on success, and the server's words on a
   * refusal.
   *
   * `drawn` is for the ONE act whose refusal Design wrote a sentence for
   * (js:425). Everywhere else the refusal speaks for itself or the page stays
   * quiet; no option here composes a sentence.
   */
  const write = <T,>(
    run: () => Promise<T>,
    options: { notice: (result: T) => string; drawn?: string }
  ) => {
    setBusy(true)

    return run()
      .then((result) => {
        onNotice(options.notice(result))
        refreshAll()
      })
      .catch((error: unknown) => onRefused(error, options.drawn))
      .finally(() => setBusy(false))
  }

  const phase = cycle?.phase ?? ""
  const checkInOpen = phaseChecksIn(phase)
  const allocates = phaseAllocates(phase)

  // ---- the gated shell ------------------------------------------------------

  /*
   * THE MODULE IS OFF, AND THE API SAID SO (B81 #5 / B82 #1).
   *
   * This is not the flag branch — the page draws that one, off a flags read
   * that is three minutes stale by design. This one answers the API refusing a
   * module the flag said was on, which is the state accommodation is in while
   * its catalogue entry marks a surface pending. The server's own sentence is
   * the heading, verbatim; FEATURE_NOT_RELEASED drops the ticket.
   */
  const refusalNotice = accommodationPortalGateNotice(
    firstFeatureRefusal([
      cyclesQuery.error,
      overviewQuery.error,
      hallsQuery.error,
    ]),
    school
  )

  if (refusalNotice !== null)
    return (
      <ModuleNotEnabled notice={refusalNotice} onRaiseTicket={onRaiseTicket} />
    )

  if (cyclesQuery.isPending)
    return <TableSkeleton columns="minmax(0,1fr)" textColumn={0} />

  if (cyclesQuery.isError)
    return <TableError onRetry={() => void cyclesQuery.refetch()} />

  if (cycle === undefined)
    /*
     * No cycle at all. The canvas has no state for it — its store seeds one —
     * and `POST /cycles` has no drawn control either, so there is nothing
     * drawn to put here. Reported as a design gap rather than filled in.
     */
    return null

  const badges =
    overviewQuery.data === undefined
      ? {}
      : accBadgeCounts(overviewQuery.data.todo)

  const onTab = (next: AccTab) => {
    // Switching a tab clears any open dialog (js:302, `set({ tab, m: null })`).
    setTab(next)
    setDialog(null)
  }

  const openTodo = (row: TodoRow) => {
    const go = row.go

    setDialog(null)
    setTab(go.tab)

    if (go.tab === "apps") {
      const group = go.group
      setAppFilters((f) => ({ ...f, group, page: 1 }))
    }

    if (go.tab === "maint" && "group" in go) {
      const group = go.group
      setMaintView((f) => ({ ...f, group, page: 1 }))
    }
  }

  const onPhaseAction = (action: PhaseAction) => {
    if (action.act === "run") {
      setDialog({ kind: "run" })
      return
    }

    if (action.confirm === null) return

    setConfirm({
      ...action.confirm,
      onConfirm: () => {
        setConfirm(null)
        const call =
          action.act === "close"
            ? () => accommodationApi.closeApplications(cycle.id)
            : action.act === "openCheckIn"
              ? () => accommodationApi.openCheckIn(cycle.id)
              : () => accommodationApi.endCheckIn(cycle.id)

        void write(call, {
          notice: () => action.notice,
        })
      },
    })
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          gap: 14,
          flexWrap: "wrap",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: 22,
              fontWeight: 600,
              letterSpacing: "-0.02em",
            }}
          >
            Accommodation
          </div>
          <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 3 }}>
            {accCycleLine(cycle, sessionQuery.data?.name ?? DASH)}
          </div>
        </div>
        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            gap: 2,
            background: "var(--panel)",
            borderRadius: 12,
            padding: 3,
            flexWrap: "wrap",
          }}
        >
          {accTabPills(tab, badges).map((pill) => (
            <button
              key={pill.key}
              type="button"
              onClick={() => onTab(pill.key)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "7px 12px",
                borderRadius: 9,
                background: pill.bg,
                boxShadow: pill.shadow,
                color: pill.color,
                fontSize: 12.5,
                fontWeight: pill.weight,
                cursor: "pointer",
                whiteSpace: "nowrap",
                border: "none",
                fontFamily: "inherit",
              }}
            >
              {pill.label}
              {pill.nOn && (
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 600,
                    color: "#fff",
                    background: "var(--series2)",
                    borderRadius: 999,
                    padding: "1px 6px",
                  }}
                >
                  {pill.n}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {tab === "overview" &&
        (overviewQuery.isPending ? (
          <TableSkeleton columns="minmax(0,1fr)" textColumn={0} />
        ) : overviewQuery.isError || overviewQuery.data === undefined ? (
          <TableError onRetry={() => void overviewQuery.refetch()} />
        ) : (
          <OverviewTab
            cycle={cycle}
            sessionEndDate={sessionQuery.data?.endDate ?? null}
            overview={overviewQuery.data}
            halls={halls}
            hallsLoading={hallsQuery.isPending}
            hallsFailed={hallsQuery.isError}
            submittedCount={
              overviewQuery.data.applications.byStatus.SUBMITTED ?? 0
            }
            canManage={canManage}
            busy={busy}
            onRetryHalls={() => void hallsQuery.refetch()}
            onOpenHall={(hallId) => {
              setGrid({ hallId, block: null, floor: null, bedId: null })
              onTab("rooms")
            }}
            onTodo={openTodo}
            onReopen={() =>
              void write(() => accommodationApi.reopenApplications(cycle.id), {
                notice: () => REOPEN_NOTICE,
              })
            }
            onPhaseAction={onPhaseAction}
          />
        ))}

      {tab === "apps" && (
        <ApplicationsTab
          phase={phase}
          rows={applicationsQuery.data?.data ?? []}
          meta={applicationsQuery.data?.meta}
          loading={applicationsQuery.isPending}
          failed={applicationsQuery.isError}
          overview={overviewQuery.data}
          halls={halls}
          waitlistPositions={positions}
          group={appFilters.group}
          gender={appFilters.gender}
          search={appFilters.search}
          now={now}
          onRetry={() => void applicationsQuery.refetch()}
          onGroup={(group) => setAppFilters((f) => ({ ...f, group, page: 1 }))}
          onGender={(gender) =>
            setAppFilters((f) => ({ ...f, gender, page: 1 }))
          }
          onSearch={(search) =>
            setAppFilters((f) => ({ ...f, search, page: 1 }))
          }
          onPage={(page) => setAppFilters((f) => ({ ...f, page }))}
          onPerPage={(perPage) =>
            setAppFilters((f) => ({
              ...f,
              perPage: asPageSize(perPage),
              page: 1,
            }))
          }
          onOpen={(applicationId) => setDialog({ kind: "app", applicationId })}
        />
      )}

      {tab === "rooms" && (
        <HallsTab
          halls={halls}
          hallsLoading={hallsQuery.isPending}
          hallsFailed={hallsQuery.isError}
          selectedHallId={hall?.id ?? null}
          block={selection.block}
          floor={selection.floor}
          rooms={roomsQuery.data?.rooms ?? []}
          roomsLoading={roomsQuery.isPending}
          roomsFailed={roomsQuery.isError}
          bed={bedQuery.data}
          bedLoading={bedQuery.isPending}
          selectedBedId={grid.bedId}
          canAllocate={allocates}
          candidateCount={(waitlist.data ?? []).length}
          canManage={canManage}
          busy={busy}
          onRetryHalls={() => void hallsQuery.refetch()}
          onRetryRooms={() => void roomsQuery.refetch()}
          onSelectHall={(hallId) =>
            setGrid({ hallId, block: null, floor: null, bedId: null })
          }
          onBlock={(block) => setGrid((g) => ({ ...g, block, bedId: null }))}
          onFloor={(floor) => setGrid((g) => ({ ...g, floor, bedId: null }))}
          onSelectBed={(bedId) => setGrid((g) => ({ ...g, bedId }))}
          onCloseBed={() => setGrid((g) => ({ ...g, bedId: null }))}
          onToggleHall={() => {
            if (hall === undefined) return
            const beat = hallToggleConfirm(hall)
            setConfirm({
              title: beat.title,
              body: beat.body,
              label: beat.label,
              onConfirm: () => {
                setConfirm(null)
                void write(
                  () =>
                    hall.closedToAllocation
                      ? accommodationApi.reopenHall(hall.id)
                      : accommodationApi.closeHall(hall.id),
                  {
                    notice: () => beat.notice,
                  }
                )
              },
            })
          }}
          onAllocate={() => {
            if (bedQuery.data === undefined) return
            setDialog({
              kind: "manual",
              bedId: bedQuery.data.id,
              bedLabel: bedQuery.data.label,
              gender: bedQuery.data.hall?.gender ?? null,
              applicationId: null,
              hallId: null,
              reason: "",
            })
          }}
          onBlockBed={() => {
            if (bedQuery.data === undefined) return
            setDialog({
              kind: "block",
              bedId: bedQuery.data.id,
              bedLabel: bedQuery.data.label,
              reason: "",
            })
          }}
          onUnblockBed={() => {
            if (grid.bedId === null) return
            const bedId = grid.bedId
            void write(() => accommodationApi.unblockBed(cycle.id, bedId), {
              notice: () => unblockNotice(cycle.autoOffersFreedBeds),
            })
          }}
          onOpenApplication={(applicationId) =>
            setDialog({ kind: "app", applicationId })
          }
          onCheckOut={() => {
            if (bedQuery.data === undefined) return
            setDialog({
              kind: "checkout",
              bedId: bedQuery.data.id,
              bedLabel: bedQuery.data.label,
              name: bedQuery.data.occupant?.name ?? DASH,
              chosen: [],
              requestId: null,
            })
          }}
        />
      )}

      {tab === "res" && (
        <ResidentsTab
          requests={requestsQuery.data?.data ?? []}
          requestsLoading={requestsQuery.isPending}
          requestsFailed={requestsQuery.isError}
          halls={halls}
          residents={residentsQuery.data?.data ?? []}
          residentsMeta={residentsQuery.data?.meta}
          residentsLoading={residentsQuery.isPending}
          residentsFailed={residentsQuery.isError}
          state={residentView.state}
          search={residentView.search}
          checkInOpen={checkInOpen}
          canDecideRequests={canManageRequests}
          canManageResidents={canManageResidents}
          busy={busy}
          onRetryRequests={() => void requestsQuery.refetch()}
          onRetryResidents={() => void residentsQuery.refetch()}
          onApprove={(row) => onApproveRequest(row)}
          onDecline={(row) => setDialog({ kind: "decline", row, reason: "" })}
          onState={(state) =>
            setResidentView((v) => ({ ...v, state, page: 1 }))
          }
          onSearch={(search) =>
            setResidentView((v) => ({ ...v, search, page: 1 }))
          }
          onPage={(page) => setResidentView((v) => ({ ...v, page }))}
          onPerPage={(perPage) =>
            setResidentView((v) => ({
              ...v,
              perPage: asPageSize(perPage),
              page: 1,
            }))
          }
          onResidentAction={onResidentAction}
        />
      )}

      {tab === "maint" && (
        <MaintenanceTab
          rows={maintQuery.data?.data ?? []}
          meta={maintQuery.data?.meta}
          loading={maintQuery.isPending}
          failed={maintQuery.isError}
          halls={halls}
          group={maintView.group}
          canManage={canManageMaintenance}
          busy={busy}
          onRetry={() => void maintQuery.refetch()}
          onGroup={(group) => setMaintView((v) => ({ ...v, group, page: 1 }))}
          onPage={(page) => setMaintView((v) => ({ ...v, page }))}
          onPerPage={(perPage) =>
            setMaintView((v) => ({
              ...v,
              perPage: asPageSize(perPage),
              page: 1,
            }))
          }
          onNext={onRepairNext}
        />
      )}

      {tab === "pay" && (
        <PaymentsTab
          rows={chargesQuery.data?.data ?? []}
          meta={chargesQuery.data?.meta}
          loading={chargesQuery.isPending}
          failed={chargesQuery.isError}
          hostelPayments={hostelChargesQuery.data?.meta.total ?? 0}
          offersOut={overviewQuery.data?.applications.byStatus.OFFERED ?? 0}
          canManageMoney={canManageMoney}
          busy={busy}
          onRetry={() => void chargesQuery.refetch()}
          onPage={(page) => setChargeView((v) => ({ ...v, page }))}
          onPerPage={(perPage) =>
            setChargeView({ perPage: asPageSize(perPage), page: 1 })
          }
          onMarkRefunded={onMarkRefunded}
        />
      )}

      {/*
        THE SETTINGS TAB TAKES NO DRAFT AND NO HANDLERS, because it cannot
        save: `PUT /cycles/{cycle}` requires the whole room-type fee map and no
        read serves it. It used to take both, and its `onSave` was
        `() => setDraft(null)` — no endpoint, the draft cleared, and nothing on
        screen to tell the save from one that worked. The tab's own header
        argues the read-only state; the missing explanatory sentence is a
        reported design gap.
      */}
      {tab === "cfg" && <SettingsTab cycle={cycle} />}

      {dialog?.kind === "app" && (
        <ApplicationDialog
          application={applicationQuery.data}
          loading={applicationQuery.isPending}
          halls={halls}
          waitlistPosition={
            applicationQuery.data === undefined
              ? null
              : (positions.get(applicationQuery.data.id) ?? null)
          }
          checkInOpen={checkInOpen}
          now={now}
          canManage={canManage}
          canManageResidents={canManageResidents}
          busy={busy}
          revokeReason={dialog.revokeReason ?? ""}
          onRevokeReason={(revokeReason) =>
            setDialog({ ...dialog, revokeReason })
          }
          onClose={() => setDialog(null)}
          onManual={() => {
            const row = applicationQuery.data
            if (row === undefined) return
            setDialog({
              kind: "manual",
              bedId: null,
              bedLabel: null,
              gender: row.gender,
              applicationId: row.id,
              hallId: null,
              reason: "",
            })
          }}
          onCheckIn={() => {
            const row = applicationQuery.data
            if (row === undefined || row.bed === null) return
            setDialog({
              kind: "checkin",
              applicationId: row.id,
              name: row.name,
              bedLabel: row.bed.label,
              payReference: row.paidReference,
              form: {
                idSeen: false,
                receiptSeen: false,
                keyNumber: "",
                notes: "",
              },
            })
          }}
          onRevoke={() => {
            const row = applicationQuery.data
            if (row === undefined) return
            const reason = (dialog.revokeReason ?? "").trim()
            const beat = revokeConfirm(row.name, reason)
            setConfirm({
              ...beat,
              onConfirm: () => {
                setConfirm(null)
                setDialog(null)
                void write(() => accommodationApi.revokeOffer(row.id, reason), {
                  notice: () => REVOKE_NOTICE,
                })
              },
            })
          }}
        />
      )}

      {dialog?.kind === "run" && (
        <RunAllocationDialog
          summary={planQuery.data?.summary}
          loading={planQuery.isPending}
          offerHours={cycle.offerHours}
          busy={busy}
          onClose={() => setDialog(null)}
          onRun={() => {
            setDialog(null)
            void write(() => accommodationApi.runAllocation(cycle.id), {
              notice: (result) => allocationRunNotice(result.data.summary),
            }).then(() => {
              // On success the screen jumps to Applications filtered to
              // "Offer out" (js:544).
              setTab("apps")
              setAppFilters((f) => ({ ...f, group: "OFFERED", page: 1 }))
            })
          }}
        />
      )}

      {dialog?.kind === "manual" && (
        <ManualAllocateDialog
          fromBed={dialog.bedId !== null}
          bedLabel={dialog.bedLabel}
          gender={dialog.gender}
          waitlist={waitlist.data ?? []}
          halls={halls}
          offerHours={cycle.offerHours}
          selectedApplicationId={dialog.applicationId}
          selectedHallId={dialog.hallId}
          applicantLabel={manualApplicantLabel(
            dialog.applicationId,
            waitlist.data ?? [],
            applicationQuery.data ?? null
          )}
          reason={dialog.reason}
          busy={busy}
          onPickApplication={(applicationId) =>
            setDialog({ ...dialog, applicationId })
          }
          onPickHall={(hallId) => setDialog({ ...dialog, hallId })}
          onReason={(reason) => setDialog({ ...dialog, reason })}
          onClose={() => setDialog(null)}
          onSend={() => {
            const applicationId = dialog.applicationId
            if (applicationId === null) return

            const body =
              dialog.bedId !== null
                ? { bedId: dialog.bedId, reason: dialog.reason.trim() }
                : dialog.hallId !== null
                  ? { hallId: dialog.hallId, reason: dialog.reason.trim() }
                  : null
            if (body === null) return

            setDialog(null)
            setGrid((g) => ({ ...g, bedId: null }))
            void write(
              () =>
                accommodationApi.allocateByHand(cycle.id, applicationId, body),
              {
                notice: (result) =>
                  `Offer sent to ${result.data.name} — ${result.data.bed?.label ?? DASH}`,
              }
            )
          }}
        />
      )}

      {dialog?.kind === "checkin" && (
        <CheckInDialog
          title={checkInDialog(dialog).title}
          sub={checkInDialog(dialog).sub}
          receiptLabel={checkInDialog(dialog).receiptLabel}
          form={dialog.form}
          busy={busy}
          onForm={(form) => setDialog({ ...dialog, form })}
          onClose={() => setDialog(null)}
          onCheckIn={() => {
            const { applicationId, form, name } = dialog
            setDialog(null)
            void write(
              () =>
                accommodationApi.checkIn(applicationId, {
                  idSeen: form.idSeen,
                  receiptSeen: form.receiptSeen,
                  keyNumber: form.keyNumber.trim(),
                  ...(form.notes.trim() === ""
                    ? {}
                    : { notes: form.notes.trim() }),
                }),
              {
                notice: () => `${name} checked in`,
              }
            )
          }}
        />
      )}

      {dialog?.kind === "checkout" && (
        <CheckOutDialog
          title={checkOutDialog(dialog).title}
          sub={checkOutDialog(dialog).sub}
          prices={damageQuery.data ?? []}
          pricesLoading={damageQuery.isPending}
          chosen={dialog.chosen}
          busy={busy}
          onChosen={(chosen) => setDialog({ ...dialog, chosen })}
          onClose={() => setDialog(null)}
          onCheckOut={() => {
            const { bedId, chosen, name, requestId } = dialog
            const totalMinor = (damageQuery.data ?? [])
              .filter((price) => chosen.includes(price.item))
              .reduce((total, price) => total + price.amount.minor, 0)

            setDialog(null)
            setGrid((g) => ({ ...g, bedId: null }))
            void write(
              () =>
                accommodationApi.checkOut(cycle.id, bedId, {
                  damagedItems: [...chosen],
                  ...(requestId === null ? {} : { requestId }),
                }),
              {
                notice: () => checkedOutNotice(name, totalMinor),
              }
            )
          }}
        />
      )}

      {dialog?.kind === "block" && (
        <ReasonDialog
          title={blockDialog(dialog.bedLabel).title}
          sub={blockDialog(dialog.bedLabel).sub}
          label={blockDialog(dialog.bedLabel).label}
          placeholder={BLOCK_PLACEHOLDER}
          value={dialog.reason}
          busy={busy}
          onChange={(reason) => setDialog({ ...dialog, reason })}
          onClose={() => setDialog(null)}
          onGo={() => {
            const { bedId, reason } = dialog
            setDialog(null)
            void write(() => accommodationApi.blockBed(bedId, reason.trim()), {
              notice: () => blockDialog(dialog.bedLabel).notice,
            })
          }}
        />
      )}

      {dialog?.kind === "assign" && (
        <AssignRepairDialog
          title={assignDialog(dialog.row).title}
          sub={assignDialog(dialog.row).sub}
          selected={dialog.staff}
          busy={busy}
          onSelect={(staff) => setDialog({ ...dialog, staff })}
          onClose={() => setDialog(null)}
          onAssign={() => {
            const { row, staff } = dialog
            setDialog(null)
            void write(() => accommodationApi.assignRepair(row.id, staff), {
              notice: () => assignedNotice(row.ref, staff),
            })
          }}
        />
      )}

      {dialog?.kind === "resolve" && (
        <ReasonDialog
          title={resolveDialog(dialog.row).title}
          sub={resolveDialog(dialog.row).sub}
          label={resolveDialog(dialog.row).label}
          placeholder={RESOLVE_PLACEHOLDER}
          value={dialog.note}
          busy={busy}
          onChange={(note) => setDialog({ ...dialog, note })}
          onClose={() => setDialog(null)}
          onGo={() => {
            const { row, note } = dialog
            setDialog(null)
            void write(
              () => accommodationApi.resolveRepair(row.id, note.trim()),
              {
                notice: () => resolveDialog(row).notice,
              }
            )
          }}
        />
      )}

      {dialog?.kind === "decline" && (
        <ReasonDialog
          title={declineDialog(dialog.row).title}
          sub={declineDialog(dialog.row).sub}
          label={declineDialog(dialog.row).label}
          placeholder={DECLINE_PLACEHOLDER}
          value={dialog.reason}
          busy={busy}
          tone="neg"
          onChange={(reason) => setDialog({ ...dialog, reason })}
          onClose={() => setDialog(null)}
          onGo={() => {
            const { row, reason } = dialog
            setDialog(null)
            void write(
              () => accommodationApi.declineRequest(row.id, reason.trim()),
              {
                notice: () => declineDialog(row).notice,
              }
            )
          }}
        />
      )}

      {confirm !== null && (
        <ConfirmBeat
          title={confirm.title}
          body={confirm.body}
          label={confirm.label}
          onCancel={() => setConfirm(null)}
          onConfirm={confirm.onConfirm}
        />
      )}
    </div>
  )

  // ---- handlers that need the closures above -------------------------------

  function onApproveRequest(row: RequestRow) {
    // Re-asserted because this is a function declaration in the same scope as
    // the early return above: TypeScript cannot know it is not called first.
    if (cycle === undefined) return

    if (!row.isRoomChange) {
      /*
       * "Inspect & check out" WRITES NOTHING. It hands back the bed to
       * inspect, so the check-out modal can open and discover a stale
       * request — which is why the endpoint is not called "approve".
       */
      setBusy(true)
      accommodationApi
        .requestInspection(row.id)
        .then((result) => {
          const bed = result.data.bed
          if (bed === null) {
            /*
             * A 200 WITH NO BED, which is not a refusal and carries no words:
             * `beginCheckOutInspection()` writes nothing and hands back the
             * bed to inspect, and a request whose bed has since been released
             * answers with none. The canvas has no state for it — the control
             * is drawn only on a PENDING row and its store cannot reach this —
             * so nothing is drawn here rather than a sentence invented for it.
             * Reported as a design gap.
             */
            return
          }
          setDialog({
            kind: "checkout",
            bedId: bed.id,
            bedLabel: bed.label,
            name: row.residentName,
            chosen: [],
            requestId: row.id,
          })
        })
        .catch((error: unknown) => onRefused(error))
        .finally(() => setBusy(false))
      return
    }

    const beat = roomChangeConfirm(row)
    setConfirm({
      ...beat,
      onConfirm: () => {
        setConfirm(null)
        void write(() => accommodationApi.approveRoomChange(cycle.id, row.id), {
          notice: (result) =>
            movedNotice(row.residentName, result.data.bed?.label ?? DASH),
          drawn: noVacantBedNotice(row.where),
        })
      },
    })
  }

  function onResidentAction(row: ResidentTableRow) {
    if (row.statusKey === "PAID" && row.applicationId !== null) {
      setDialog({
        kind: "checkin",
        applicationId: row.applicationId,
        name: row.name,
        bedLabel: row.place,
        payReference: null,
        form: { idSeen: false, receiptSeen: false, keyNumber: "", notes: "" },
      })
      return
    }

    if (row.statusKey === "CHECKED_IN") {
      setDialog({
        kind: "checkout",
        bedId: row.bedId,
        bedLabel: row.place,
        name: row.name,
        chosen: [],
        requestId: null,
      })
      return
    }

    if (row.applicationId !== null)
      setDialog({ kind: "app", applicationId: row.applicationId })
  }

  function onRepairNext(row: MaintenanceTableRow) {
    if (row.next === null) return

    if (row.next.act === "start") {
      void write(() => accommodationApi.startRepair(row.id), {
        notice: () => startedNotice(row.ref),
      })
      return
    }

    if (row.next.act === "assign") {
      setDialog({ kind: "assign", row, staff: defaultAssignee(row) })
      return
    }

    setDialog({ kind: "resolve", row, note: "" })
  }

  function onMarkRefunded(row: ChargeTableRow) {
    const beat = refundConfirm(row)
    setConfirm({
      ...beat,
      onConfirm: () => {
        setConfirm(null)
        void write(() => accommodationApi.markRefundPaid(row.id), {
          notice: () => refundedNotice(row),
        })
      },
    })
  }
}

type Confirm = {
  title: string
  body: string
  label: string
  onConfirm: () => void
} | null

type CheckInForm = {
  idSeen: boolean
  receiptSeen: boolean
  keyNumber: string
  notes: string
}

type Dialog =
  | null
  | { kind: "app"; applicationId: number; revokeReason?: string }
  | { kind: "run" }
  | {
      kind: "manual"
      bedId: number | null
      bedLabel: string | null
      gender: string | null
      applicationId: number | null
      hallId: number | null
      reason: string
    }
  | {
      kind: "checkin"
      applicationId: number
      name: string
      bedLabel: string
      payReference: string | null
      form: CheckInForm
    }
  | {
      kind: "checkout"
      bedId: number
      bedLabel: string
      name: string
      chosen: string[]
      requestId: number | null
    }
  | { kind: "block"; bedId: number; bedLabel: string; reason: string }
  | { kind: "assign"; row: MaintenanceTableRow; staff: string }
  | { kind: "resolve"; row: MaintenanceTableRow; note: string }
  | { kind: "decline"; row: RequestRow; reason: string }

function asPageSize(value: number): AccPageSize {
  return (ACC_PAGE_SIZES.find((size) => size === value) ??
    ACC_PAGE_SIZES[0]) as AccPageSize
}

/** "{name} · {matric}" for whichever applicant the by-hand dialog has. */
function manualApplicantLabel(
  applicationId: number | null,
  waitlist: readonly { id: number; name: string; matric: string }[],
  application: { id: number; name: string; matric: string } | null
): string | null {
  if (applicationId === null) return null

  if (application !== null && application.id === applicationId)
    return `${application.name} · ${application.matric}`

  const row = waitlist.find((candidate) => candidate.id === applicationId)

  return row === undefined ? null : `${row.name} · ${row.matric}`
}

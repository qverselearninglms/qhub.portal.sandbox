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
  type CycleRow,
  type CycleWithFees,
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
  SAVE_NOTICE,
  SAVE_REFUSAL,
  levelsAccepted,
  settingsDraft,
  settingsSaveRequest,
  type SettingsDraft,
} from "@/modules/portal/data/accommodationSettings"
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
   * The Cycle & settings draft AND THE ROW IT WAS TYPED OVER, null until
   * something moves.
   *
   * Null is "the cycle as the server holds it" rather than a copy of it, which
   * is what makes the form clean on a fresh read, keeps Discard off the screen
   * and keeps Save refused: there is one value for "nothing has been changed"
   * and it cannot drift from the row underneath it.
   *
   * THE ROW TRAVELS WITH THE DRAFT because the row can move while the draft is
   * open — any write on this page invalidates, and this tab's read answers
   * again — and a draft is only a draft OF a row. `settingsForm` below is
   * where the pair is checked.
   */
  const [settings, setSettings] = useState<{
    row: CycleWithFees
    draft: SettingsDraft
  } | null>(null)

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

  /*
   * The Activity card's own read, NOT SCOPED TO THE CYCLE: `GET
   * /accommodation/audit` is the module's whole trail and takes no cycle
   * filter, which is the read's own shape — a bed blocked or a hall closed is
   * not an act inside one cycle, and the card's claim is "every change".
   *
   * `perPage: 32` AND NOT THE 8 THE CARD DRAWS SEVEN OF. The server drops the
   * rows whose action has no ruled sentence AFTER it has paged, so a page of 8
   * can arrive with fewer than 7 drawable rows — or none. Two of the four
   * unruled keys, `ACCOMMODATION_CHARGE_RAISED` (the hostel-fee bill, written
   * once per student who accepts an offer) and `ACCOMMODATION_REFUND_DUE`, are
   * written in ordinary flows rather than rare ones, so during the accept
   * window the newest rows are full of them. 32 is the API's own default size
   * and leaves the drawn seven a 25-row cushion. The card still draws seven.
   */
  const auditQuery = useQuery({
    ...accommodationQueryOptions.audit({ perPage: 32 }),
    enabled: tab === "overview",
  })

  /*
   * THE CYCLE AGAIN, AND NOT THE ROW THE LIST ALREADY GAVE: `GET /cycles`
   * serves no `fees` key and `GET /cycles/{cycle}` serves the cycle and its
   * room-type fee map together. The settings form reads both from this one
   * response, which is the API's own reason for folding them into it — a form
   * whose window dates and whose prices came from two reads of the same row
   * could show a pair that never existed together.
   */
  const cycleQuery = useQuery({
    ...accommodationQueryOptions.cycle(cycle?.id ?? 0),
    enabled: cycle !== undefined && tab === "cfg",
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
    options: {
      notice: (result: T) => string
      drawn?: string
      /**
       * For the one act whose own response is the answer, instead of
       * `refreshAll()`.
       *
       * `PUT /cycles/{cycle}` REPLACES the room-type fee map, so only what it
       * sends back says which room types the save left priced — a re-read
       * would answer the same question a moment later, but the form has to
       * repopulate from the write that changed it, not from a race with it.
       */
      reconcile?: (result: T) => void
    }
  ) => {
    setBusy(true)

    return run()
      .then((result) => {
        onNotice(options.notice(result))

        if (options.reconcile === undefined) refreshAll()
        else options.reconcile(result)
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

  /*
   * The settings tab's own cycle, RE-READ WHENEVER ANYTHING INVALIDATES: this
   * is whatever the last `GET /cycles/{cycle}` answered, and a write made
   * anywhere on this page (or by another officer, picked up by the same
   * refresh) can land a second answer under an open form.
   */
  const settingsCycle = cycleQuery.data

  /**
   * The form over ONE row: the draft if it was typed over THIS row, and the
   * row's own values if it was not.
   *
   * A DRAFT WHOSE ROW HAS BEEN RE-READ IS DISCARDED, and that is the whole of
   * the fix for a body composed out of two reads. `PUT /cycles/{cycle}`
   * replaces the row and carries no version or etag, so last-write-wins is the
   * endpoint's and no client can take it back; what a client CAN do is make
   * sure every field it sends describes one row.
   *
   * AND IT IS THE LEVELS AND THE PRIORITY GROUPS THAT A STALE DRAFT DESTROYS,
   * not the prices — an earlier version of this paragraph named the prices and
   * was wrong, which matters because it is the argument for the row check
   * earning its place. `settingsFeeMap` takes an untouched row's amount off
   * THE CYCLE BEING SAVED, so a stale draft's fees are rescued and come out as
   * read 2's figures anyway. `eligibleLevels` and the switched-on half of
   * `priorityGroups` have no such rescue: they are sent from the draft alone.
   * Measured with the row check removed — a level another officer had just
   * added came back `undefined` in the body and the replace DELETED it. That is
   * what this check is actually for.
   *
   * SO THE SERVER'S COPY WINS, as `mergeStaffRows` already rules for the
   * Lecturers list: a row the API has answered again is drawn from the API's
   * copy and the session's is dropped. On this form that lands exactly on the
   * drawn Discard behaviour, arriving by itself — the boxes go back to the
   * server's values, the Discard link has nothing left to put back and leaves,
   * and Save is refused on a clean form. Nothing new is drawn and nothing is
   * said. REPORTED as a design gap: telling the officer their unsaved change
   * was dropped because the cycle moved would need a sentence nobody drew, so
   * the change goes quietly rather than in words this lift invented.
   *
   * IDENTITY IS THE TEST, and a refresh that changed nothing is not a move:
   * the cache's structural sharing hands back the SAME object when the read
   * returns the same row, so the draft survives every refresh that did not
   * actually move the cycle.
   */
  const settingsForm = (row: CycleWithFees): SettingsDraft =>
    settings !== null && settings.row === row
      ? settings.draft
      : settingsDraft(row)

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
            activity={auditQuery.data?.data ?? []}
            activityLoading={auditQuery.isPending}
            activityFailed={auditQuery.isError}
            canManage={canManage}
            busy={busy}
            onRetryHalls={() => void hallsQuery.refetch()}
            onRetryActivity={() => void auditQuery.refetch()}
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
        THE SETTINGS TAB READS ITS OWN CYCLE, for the fee map `GET /cycles`
        does not carry, and it is the one tab whose read can therefore be
        pending or refused on its own. The skeleton and the retry card are the
        two the Overview branch above already draws for the same case.
      */}
      {tab === "cfg" &&
        (cycleQuery.isPending ? (
          <TableSkeleton columns="minmax(0,1fr)" textColumn={0} />
        ) : cycleQuery.isError || settingsCycle === undefined ? (
          <TableError onRetry={() => void cycleQuery.refetch()} />
        ) : (
          <SettingsTab
            cycle={settingsCycle}
            draft={settingsForm(settingsCycle)}
            canManage={canManage}
            busy={busy}
            onDraft={(draft) => setSettings({ row: settingsCycle, draft })}
            onDiscard={() => setSettings(null)}
            onSave={() => onSaveSettings(settingsCycle)}
          />
        ))}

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

  /**
   * "Save settings" — the whole cycle to `PUT /cycles/{cycle}`.
   *
   * THE DRAWN SAVE-TIME CHECK FIRST (js:477): a cycle with no eligible level
   * is refused here, in the canvas's own sentence, rather than sent for the
   * endpoint to refuse in its. Every other refusal this save can take — the
   * 409 on a frozen method, a fee type that does not exist, a cycle left with
   * no price at all — speaks for itself through `write`'s own `onRefused`,
   * which is the path every act on this screen already uses.
   */
  function onSaveSettings(current: CycleWithFees) {
    /*
     * THE SAME PAIR THE FORM IS DRAWN FROM, through the same function: a
     * draft typed over another read of this cycle is not this cycle's draft,
     * and `settingsForm` is where that is decided for the screen too.
     */
    const draft = settingsForm(current)

    if (!levelsAccepted(draft)) {
      onNotice(SAVE_REFUSAL)

      return
    }

    void write(
      () =>
        accommodationApi.saveSettings(
          current.id,
          settingsSaveRequest(current, draft)
        ),
      {
        notice: () => SAVE_NOTICE,
        /*
         * THE SAVED ROW, FROM THE RESPONSE. The save REPLACES the fee map, so
         * the response is the only thing that knows which room types it left
         * priced — a room type whose box was cleared is gone from it.
         *
         * Into the single-cycle cache, which is what the form reads, and into
         * the list, which is the row the header line is drawn from, so the
         * two cannot disagree about the cycle they both describe. And the
         * draft goes with it: re-opening the tab then shows what the server
         * holds, not what somebody typed into the save that has landed.
         */
        reconcile: (result) => {
          const saved = result.data

          client.setQueryData(accommodationKeys.cycle(saved.id), saved)
          client.setQueryData(
            accommodationKeys.cycles(),
            (rows: CycleRow[] | undefined) =>
              rows?.map((row) => (row.id === saved.id ? saved : row))
          )
          setSettings(null)
        },
      }
    )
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

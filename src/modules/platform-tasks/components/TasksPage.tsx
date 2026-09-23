"use client"

import { useState } from "react"
import { useSession } from "next-auth/react"

import { clockWat, dayTimeWat, dayWat, relDayTimeWat } from "@/lib/datetime"
import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import {
  useConfirm,
  type ConfirmRequest,
} from "@/modules/platform-shared/ConfirmProvider"
import { NewTaskDialog } from "@/modules/platform-tasks/components/NewTaskDialog"
import {
  useAcceptTask,
  useAddTaskStep,
  useCompleteTaskStep,
  useCancelTask,
  useResolveTask,
  useTasks,
  useTagColleague,
  useTeamMetrics,
} from "@/modules/platform-tasks/hooks/use-platform-tasks"
import {
  TASK_TIMELINES,
  type PlatformTask,
  type TaskScope,
  type TaskTimeline,
  type TeamMetric,
} from "@/modules/platform-tasks/types"

/** The four tabs the draft draws, in its order. */
export const TASK_TABS = [
  "All",
  "Awaiting acceptance",
  "In progress",
  "Resolved",
] as const

export type TaskTab = (typeof TASK_TABS)[number]

/**
 * Which tab a task belongs under.
 *
 * Read off the status the server derives rather than re-derived here from the
 * timestamps: cancelling does not clear accepted_at, so "accepted and not
 * resolved" would file a cancelled task under In progress — the one thing
 * cancelling means it is not. A cancelled or unassigned task appears under
 * All and nowhere else, which is the truthful place for it.
 */
export function matchesTab(
  task: Pick<PlatformTask, "status">,
  tab: TaskTab
): boolean {
  if (tab === "All") return true
  if (tab === "Awaiting acceptance")
    return task.status === "AWAITING_ACCEPTANCE"
  if (tab === "In progress") return task.status === "ACCEPTED"

  return task.status === "RESOLVED"
}

/** Every tab counts the whole pool, not the rows the current tab is showing. */
export function countForTab(
  pool: Array<Pick<PlatformTask, "status">>,
  tab: TaskTab
): number {
  return pool.filter((task) => matchesTab(task, tab)).length
}

/**
 * This account's row of the team table, which is where the individual figures
 * beside each team average come from.
 *
 * Matched on the username the API reports as `staff`, with the platform user
 * id as the fallback. Undefined where the account has had no task in the
 * window at all — the caller renders that as an em dash, not as a zero.
 */
export function teamRowFor(
  team: TeamMetric[] | undefined,
  username?: string | null,
  userId?: string | null
): TeamMetric | undefined {
  return (team ?? []).find(
    (row) =>
      (!!username && row.staff === username) ||
      (!!userId && String(row.id) === userId)
  )
}

/** The drawn second figure: the team average beside your own. */
export function teamDelta(
  team: TeamMetric[] | undefined,
  key: "avgAcceptMinutes" | "avgResolveMinutes"
): string {
  return `team ${averageOf(team, key)}`
}

/**
 * The confirm that cancelling raises.
 *
 * Copy is the draft's, word for word. It asks for no reason: the API records
 * one when it is sent, and the console has nowhere drawn to type it, so
 * demanding it here is what forced the native prompt this replaced.
 */
export function cancelTaskConfirm(reference: string): ConfirmRequest {
  return {
    title: `Cancel ${reference}?`,
    body: "Cancelling writes the cancelled timestamp — status is derived from timestamps, never set by hand. The task keeps its thread and steps, and the assigner is notified.",
    label: "Cancel task",
  }
}

/**
 * Whether the My Tasks header draws its "New task" button.
 *
 * README:1599-1601 (bundle 70 #1) rules the control SHOWN only with
 * tasks.manage — deliberately not disabled-with-a-banner. This is the one
 * control in the console where withholding beats refusing: a reader who
 * cannot raise tasks has not been turned away from anything they came for,
 * and an empty header is their normal rather than a closed door.
 *
 * Takes `can` rather than the boolean so the permission string itself is
 * pinned here, where the ruling that names it is quoted.
 */
export function showsNewTask(can: (permission: string) => boolean): boolean {
  return can("tasks.manage")
}

/**
 * My Tasks, lifted from the draft.
 *
 * Status is derived from timestamps server-side, so there is no status picker
 * anywhere here — the controls are accept, tick a step, cancel, and resolve.
 */
export function TasksPage() {
  const { can } = usePlatformPermissions()
  const { data: session } = useSession()
  const canSeeEveryone = can("tasks.manage")
  const canRaise = showsNewTask(can)

  const [newTask, setNewTask] = useState(false)
  const [scope, setScope] = useState<TaskScope>("mine")
  const [tab, setTab] = useState<TaskTab>("All")
  const [openId, setOpenId] = useState<number | null>(null)

  /*
    One pool per scope for the three live tabs, filtered here rather than by
    the API: each of them carries a count of the whole pool, so asking the
    server for one status at a time would leave the counts counting only the
    rows the other filter had already excluded — and "In progress" (accepted,
    not yet resolved) is not one of the statuses the endpoint filters on.

    Resolved keeps its own request. The list endpoint returns at most 200 rows
    ordered unresolved-first, so a scope holding 200 open tasks would push
    every resolved row out of the pool and leave the tab reading "Resolved 0"
    over the empty state while resolved tasks existed. Asking for them
    separately gives them a window of their own, as the page did before the
    tabs moved client-side.
  */
  const { data, isLoading } = useTasks(scope, "")
  const { data: resolvedData, isLoading: resolvedLoading } = useTasks(
    scope,
    "resolved"
  )
  const { data: team } = useTeamMetrics()

  // The Resolved tab waits on its own request as well, so its first paint is
  // the skeleton rather than "Nothing here" over rows still in flight.
  const loading = isLoading || (tab === "Resolved" && resolvedLoading)

  const pool = data?.data ?? []

  // `resolved` in the endpoint's sense is "has a resolved timestamp", which a
  // task cancelled after it was ticked off still has; matchesTab keeps those
  // out, because cancelled outranks resolved.
  const resolved = (resolvedData?.data ?? []).filter((task) =>
    matchesTab(task, "Resolved")
  )
  const rows =
    tab === "Resolved" ? resolved : pool.filter((task) => matchesTab(task, tab))

  // The individual figures are this account's row of the team table; the team
  // figure beside each one is the average across the whole table.
  const mine = teamRowFor(team, session?.user.username, session?.user.id)
  const awaitingMine = mine?.awaitingAcceptance ?? 0

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
        <div>
          <h1
            style={{
              fontSize: 20,
              fontWeight: 600,
              letterSpacing: "-0.015em",
              color: "var(--txt)",
              margin: 0,
            }}
          >
            My Tasks
          </h1>
          <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 3 }}>
            Tickets and escalations assigned to you · accepting starts your
            response clock, and whoever assigned it sees whether you have
          </div>
        </div>

        {/* B70, MI:1043-1044: raise a task directly. Shown only with
            tasks.manage — readers see the queue without it, and no banner
            stands in its place (README:1599-1601). A real <button>, so the
            product-wide focus ring reaches it from the keyboard. */}
        {canRaise && (
          <button
            type="button"
            onClick={() => setNewTask(true)}
            style={{
              marginLeft: "auto",
              background: "var(--accent)",
              color: "#fff",
              fontSize: 12.5,
              fontWeight: 500,
              padding: "9px 16px",
              borderRadius: 10,
              border: "none",
              cursor: "pointer",
              whiteSpace: "nowrap",
              fontFamily: "inherit",
            }}
          >
            New task
          </button>
        )}
      </div>

      {/* The stat strip is one card divided by hairlines, not four cards. */}
      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          padding: 4,
          boxShadow: "var(--shadow-card)",
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
        }}
      >
        <Stat
          label="Open tasks (you)"
          value={data?.meta.openForYou ?? 0}
          delta={`${awaitingMine} not yet accepted`}
          deltaColor={awaitingMine > 0 ? "var(--warn)" : "var(--txt4)"}
        />
        <Stat
          label="Awaiting acceptance (team)"
          value={data?.meta.awaitingAcceptance ?? 0}
          delta="counts response time"
          deltaColor="var(--txt4)"
        />
        <Stat
          label="Avg time to accept"
          value={formatMinutes(mine?.avgAcceptMinutes ?? null)}
          delta={teamDelta(team, "avgAcceptMinutes")}
          deltaColor="var(--accent)"
        />
        <Stat
          label="Avg time to resolve"
          value={formatMinutes(mine?.avgResolveMinutes ?? null)}
          delta={teamDelta(team, "avgResolveMinutes")}
          deltaColor="var(--accent)"
          last
        />
      </div>

      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          boxShadow: "var(--shadow-card)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 4,
            padding: "14px 18px 0",
            flexWrap: "wrap",
          }}
        >
          {TASK_TABS.map((label) => (
            <TabPill
              key={label}
              label={label}
              count={
                label === "Resolved"
                  ? resolved.length
                  : countForTab(pool, label)
              }
              active={tab === label}
              onClick={() => setTab(label)}
            />
          ))}

          {canSeeEveryone && (
            <div
              style={{
                marginLeft: "auto",
                display: "flex",
                background: "var(--panel)",
                borderRadius: 10,
                padding: 3,
              }}
            >
              <Segment
                label="My tasks"
                active={scope === "mine"}
                onClick={() => setScope("mine")}
              />
              <Segment
                label="All tasks · admin"
                active={scope === "all"}
                onClick={() => setScope("all")}
              />
            </div>
          )}
        </div>

        <div style={{ height: 10 }} />

        {loading && (
          <div
            style={{
              padding: "26px 24px",
              borderTop: "1px solid var(--line2)",
              fontSize: 13,
              color: "var(--txt3)",
            }}
          >
            Loading…
          </div>
        )}

        {!loading && rows.length === 0 && (
          <div
            style={{
              padding: "26px 24px",
              borderTop: "1px solid var(--line2)",
              fontSize: 13,
              color: "var(--txt3)",
            }}
          >
            Nothing here — no tasks in this state.
          </div>
        )}

        {rows.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            teamScope={scope === "all"}
            expanded={openId === task.id}
            onToggle={() => setOpenId(openId === task.id ? null : task.id)}
            colleagues={team ?? []}
          />
        ))}
      </div>

      {canSeeEveryone && team && team.length > 0 && <TeamTable rows={team} />}

      {/* Mounted only while open, which is what resets the draft between
          raises (the draft's nkOpen clears every field, MI:6103). It closes
          itself on create, Cancel, the backdrop and Escape. */}
      {newTask && <NewTaskDialog onClose={() => setNewTask(false)} />}
    </div>
  )
}

// --- Row --------------------------------------------------------------------

const ROW_GRID =
  "104px minmax(0,1.9fr) minmax(0,1fr) 84px 180px minmax(0,1.2fr)"

function TaskRow({
  task,
  teamScope,
  expanded,
  onToggle,
  colleagues,
}: {
  task: PlatformTask
  teamScope: boolean
  expanded: boolean
  onToggle: () => void
  /** Who can be pulled onto the thread. Passed in rather than fetched per
      row: one list for the page, not one request per task. */
  colleagues: TeamMetric[]
}) {
  const [timeline, setTimeline] = useState<TaskTimeline | null>(null)
  const [stepBody, setStepBody] = useState("")

  const confirm = useConfirm()
  const accept = useAcceptTask()
  const resolve = useResolveTask()
  const cancel = useCancelTask()
  const addStep = useAddTaskStep()
  const completeStep = useCompleteTaskStep()
  const tagColleague = useTagColleague()

  const done = task.steps.filter((s) => s.done).length
  const stepsNote = `${done} of ${task.steps.length} steps`
  const mine = !teamScope

  return (
    <div style={{ borderTop: "1px solid var(--line2)" }}>
      <button
        type="button"
        onClick={onToggle}
        style={{
          display: "grid",
          gridTemplateColumns: ROW_GRID,
          columnGap: 16,
          alignItems: "center",
          width: "100%",
          textAlign: "left",
          padding: "13px 24px",
          fontSize: 13.5,
          background: expanded ? "var(--row-open)" : "transparent",
          border: "none",
          cursor: "pointer",
          fontFamily: "inherit",
          color: "var(--txt)",
        }}
      >
        <span
          className="qhub-mono"
          style={{ fontSize: 11.5, color: "var(--txt2)" }}
        >
          {task.reference}
        </span>

        <span
          style={{
            fontWeight: 500,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {task.title}
        </span>

        <span
          style={{
            color: "var(--txt2)",
            fontSize: 12.5,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {task.institution ?? "—"}
        </span>

        <span>
          <Tag tone={priorityTone(task.priority)} size={10.5}>
            {task.priority}
          </Tag>
        </span>

        <span>
          <Tag tone={statusTone(task)} size={9.5}>
            {task.status}
          </Tag>
        </span>

        <span style={{ minWidth: 0 }}>
          <span
            style={{
              display: "block",
              fontSize: 12,
              color: task.overdue ? "var(--neg)" : "var(--txt3)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {dueText(task)}
          </span>
          {teamScope && (
            <span
              style={{
                display: "block",
                fontSize: 11,
                color: "var(--txt4)",
                marginTop: 2,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {task.assignee ?? "unassigned"} · {stepsNote}
            </span>
          )}
        </span>
      </button>

      {expanded && (
        <div
          style={{
            padding: "4px 24px 18px 24px",
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          {task.body && (
            <div
              style={{
                border: "1px solid var(--line2)",
                borderRadius: 12,
                background: "var(--panel)",
                padding: "13px 16px",
              }}
            >
              <div
                style={{
                  fontSize: 11.5,
                  color: "var(--txt4)",
                  marginBottom: 5,
                }}
              >
                {task.assigner ? `${task.assigner} · ` : ""}
                {task.source ?? "task"}
                {task.assignedAt
                  ? ` · opened ${relDayTimeWat(task.assignedAt)}`
                  : ""}
              </div>
              <div
                style={{ fontSize: 13, color: "var(--txt2)", lineHeight: 1.6 }}
              >
                {task.body}
              </div>
            </div>
          )}

          {/* Acceptance. A task that arrived with its own resolve-by is not the
              assignee's to schedule, so no timeline is asked for. */}
          {mine && !task.acceptedAt && !task.resolvedAt && (
            <>
              {task.deadlineSetAtCreation ? (
                <div
                  style={{
                    fontSize: 12.5,
                    color: "var(--txt2)",
                    background: "var(--accent-soft)",
                    border: "1px solid var(--accent-brd)",
                    borderRadius: 10,
                    padding: "10px 13px",
                  }}
                >
                  This one arrived with its own deadline
                  {task.resolveBy ? ` — due ${dayTimeWat(task.resolveBy)}` : ""}
                  . No timeline to pick.
                </div>
              ) : null}

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                {!task.deadlineSetAtCreation &&
                  TASK_TIMELINES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTimeline(t)}
                      style={{
                        fontSize: 12,
                        fontWeight: 500,
                        color: timeline === t ? "var(--accent)" : "var(--txt3)",
                        border: `1px solid ${timeline === t ? "var(--accent-brd)" : "var(--line-strong)"}`,
                        background:
                          timeline === t ? "var(--accent-soft)" : "transparent",
                        padding: "6px 13px",
                        borderRadius: 999,
                        cursor: "pointer",
                        fontFamily: "inherit",
                      }}
                    >
                      {t}
                    </button>
                  ))}

                <button
                  type="button"
                  onClick={() =>
                    accept.mutate({
                      id: task.id,
                      timeline: task.deadlineSetAtCreation
                        ? undefined
                        : (timeline ?? undefined),
                    })
                  }
                  disabled={
                    (!task.deadlineSetAtCreation && !timeline) ||
                    accept.isPending
                  }
                  style={{
                    background:
                      task.deadlineSetAtCreation || timeline
                        ? "var(--accent)"
                        : "var(--line-strong)",
                    color:
                      task.deadlineSetAtCreation || timeline
                        ? "#fff"
                        : "var(--txt4)",
                    fontSize: 12.5,
                    fontWeight: 500,
                    padding: "8px 16px",
                    borderRadius: 10,
                    border: "none",
                    cursor:
                      task.deadlineSetAtCreation || timeline
                        ? "pointer"
                        : "default",
                    whiteSpace: "nowrap",
                    fontFamily: "inherit",
                  }}
                >
                  Accept
                </button>
              </div>
            </>
          )}

          {/* Somebody else's unaccepted task, in the admin scope. */}
          {teamScope && task.awaitingAcceptance && task.assignee && (
            <div
              style={{
                fontSize: 12.5,
                color: "var(--warn)",
                background: "var(--warn-bg)",
                borderRadius: 10,
                padding: "9px 13px",
              }}
            >
              Assigned to {task.assignee} — not accepted yet. The response clock
              is running.
            </div>
          )}

          {/* Gated on the derived status, like the tabs: "accepted and not
              resolved" is still true of a cancelled task — cancelling clears
              no timestamp — so the timestamp form would offer Cancel task
              (which 409s) and Mark resolved (which does not) on work that was
              called off, and a resolved cancelled task then counts toward the
              avg-time-to-resolve figure at the top of this page. */}
          {mine && task.status === "ACCEPTED" && (
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ fontSize: 12.5, color: "var(--txt3)" }}>
                {/* ACCEPTED carries an accepted timestamp by construction; the
                    fallback is only there because the type does not say so,
                    and renders nothing if it ever fired. */}
                Accepted {relDayTimeWat(task.acceptedAt ?? "")}
                {task.resolveBy ? ` · due ${dayTimeWat(task.resolveBy)}` : ""}
              </div>
              {/* Cancelling is not resolving. Resolved means the work was
                  done; cancelled means it should not have been asked for, and
                  counting the two together would make the resolution times
                  measure work nobody did.

                  It goes through the one console confirm, which says what
                  cancelling does and takes no typing: the dialog the page used
                  to raise was the browser's own prompt, which no draft draws
                  and which the rest of the console does not use. */}
              <button
                type="button"
                onClick={async () => {
                  const ok = await confirm(cancelTaskConfirm(task.reference))

                  if (ok) cancel.mutate({ id: task.id })
                }}
                disabled={cancel.isPending}
                style={{
                  marginLeft: "auto",
                  border: "1px solid var(--line-strong)",
                  borderRadius: 9,
                  background: "transparent",
                  color: "var(--txt3)",
                  fontSize: 12,
                  fontWeight: 500,
                  padding: "7px 13px",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Cancel task
              </button>

              <button
                type="button"
                onClick={() => resolve.mutate(task.id)}
                disabled={resolve.isPending}
                style={{
                  border: "1px solid var(--line-strong)",
                  borderRadius: 9,
                  background: "transparent",
                  color: "var(--accent)",
                  fontSize: 12,
                  fontWeight: 500,
                  padding: "7px 13px",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Mark resolved
              </button>
            </div>
          )}

          {(task.steps.length > 0 || (mine && task.acceptedAt)) && (
            <div
              style={{
                border: "1px solid var(--line2)",
                borderRadius: 12,
                padding: "12px 16px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div
                  style={{ fontSize: 12, fontWeight: 600, color: "var(--txt)" }}
                >
                  Resolution steps
                </div>
                <div style={{ fontSize: 11, color: "var(--txt4)" }}>
                  {stepsNote} · each tick is timestamped and notifies the
                  assigner
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                  marginTop: 10,
                }}
              >
                {task.steps.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => !s.done && mine && completeStep.mutate(s.id)}
                    disabled={s.done || !mine || !task.acceptedAt}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      background: "none",
                      border: "none",
                      padding: 0,
                      width: "100%",
                      textAlign: "left",
                      cursor: s.done || !mine ? "default" : "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    <span
                      style={{
                        width: 16,
                        height: 16,
                        flex: "0 0 16px",
                        boxSizing: "border-box",
                        borderRadius: 4,
                        border: `1.5px solid ${s.done ? "var(--accent)" : "var(--line-strong)"}`,
                        background: s.done ? "var(--accent)" : "transparent",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {s.done && (
                        <svg
                          width="10"
                          height="10"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="#fff"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M4 12l5 5L20 6" />
                        </svg>
                      )}
                    </span>

                    <span
                      style={{
                        fontSize: 12.5,
                        color: s.done ? "var(--txt4)" : "var(--txt2)",
                        textDecoration: s.done ? "line-through" : "none",
                      }}
                    >
                      {s.body}
                    </span>

                    {s.done && s.completedAt && (
                      <span
                        className="qhub-mono"
                        style={{
                          marginLeft: "auto",
                          fontSize: 10.5,
                          color: "var(--txt4)",
                        }}
                      >
                        {clockWat(s.completedAt)}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              {/* Same derivation as the action row above: a cancelled task is
                  not work in hand, so it takes no new steps. */}
              {mine && task.status === "ACCEPTED" && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    marginTop: 10,
                  }}
                >
                  <input
                    value={stepBody}
                    onChange={(e) => setStepBody(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && stepBody.trim()) {
                        addStep.mutate(
                          { id: task.id, body: stepBody.trim() },
                          { onSuccess: () => setStepBody("") }
                        )
                      }
                    }}
                    placeholder="Add a step — optional, but it shows your working"
                    aria-label="Add a resolution step"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      background: "var(--panel)",
                      border: "1px solid var(--line-strong)",
                      borderRadius: 9,
                      padding: "8px 11px",
                      fontSize: 12,
                      color: "var(--txt)",
                      // No inline `outline`: the ruled ring — "2px accent
                      // outline, 2px offset" (bundle 65 ruling #8,
                      // README:1418-1419) — is a stylesheet rule in
                      // platform-tokens.css, and an inline outline beats it
                      // outright.
                      fontFamily: "inherit",
                    }}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      stepBody.trim() &&
                      addStep.mutate(
                        { id: task.id, body: stepBody.trim() },
                        { onSuccess: () => setStepBody("") }
                      )
                    }
                    disabled={!stepBody.trim() || addStep.isPending}
                    style={{
                      border: "1px solid var(--line-strong)",
                      borderRadius: 9,
                      background: "transparent",
                      color: "var(--txt2)",
                      fontSize: 11.5,
                      fontWeight: 500,
                      padding: "7px 12px",
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                      fontFamily: "inherit",
                    }}
                  >
                    Add step
                  </button>
                </div>
              )}
            </div>
          )}

          {/*
            Always shown, not only once somebody has already been tagged.
            The row was rendering only when tags existed and phrased in the
            past — "Tagged — they were notified" — so the one thing it is for,
            pulling a colleague in, was unreachable from a task with none.
          */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            <span style={{ fontSize: 11.5, color: "var(--txt4)" }}>
              Tag a colleague — they get notified and see the thread:
            </span>

            {task.tags.map((g, i) => (
              <span
                key={`${g.user}-${i}`}
                style={{
                  fontSize: 11.5,
                  fontWeight: 500,
                  color: "var(--accent)",
                  background: "var(--accent-soft)",
                  padding: "5px 11px",
                  borderRadius: 999,
                }}
              >
                {g.user}
              </span>
            ))}

            {/* Anyone not already on the thread. Offering somebody who is
                already tagged would send a second notification for nothing. */}
            {colleagues
              .filter((c) => !task.tags.some((g) => g.user === c.staff))
              .map((c) => (
                <button
                  key={c.id}
                  type="button"
                  disabled={tagColleague.isPending}
                  onClick={() =>
                    tagColleague.mutate({ id: task.id, platformUserId: c.id })
                  }
                  style={{
                    fontSize: 11.5,
                    color: "var(--txt3)",
                    border: "1px dashed var(--line-strong)",
                    background: "transparent",
                    padding: "5px 11px",
                    borderRadius: 999,
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  + {c.staff}
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  )
}

// --- Team -------------------------------------------------------------------

const TEAM_GRID = "minmax(0,1.6fr) 110px 170px 150px 150px"

function TeamTable({ rows }: { rows: TeamMetric[] }) {
  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        boxShadow: "var(--shadow-card)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          padding: "16px 24px 4px",
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 600, color: "var(--txt)" }}>
          Team response &amp; resolution
        </div>
        <div style={{ marginLeft: "auto", fontSize: 12, color: "var(--txt3)" }}>
          Status derived from timestamps (started · completed · cancelled) ·
          averages over 30 days
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: TEAM_GRID,
          columnGap: 16,
          padding: "12px 24px 10px",
          fontSize: 10.5,
          letterSpacing: ".09em",
          color: "var(--txt4)",
        }}
      >
        <div>STAFF</div>
        <div>OPEN</div>
        <div>AWAITING ACCEPTANCE</div>
        <div>AVG ACCEPT</div>
        <div>AVG RESOLVE</div>
      </div>

      {rows.map((r) => (
        <div
          key={r.id}
          style={{
            display: "grid",
            gridTemplateColumns: TEAM_GRID,
            columnGap: 16,
            alignItems: "center",
            padding: "11px 24px",
            fontSize: 13,
            borderTop: "1px solid var(--line2)",
          }}
        >
          <div style={{ fontWeight: 500, color: "var(--txt)" }}>{r.staff}</div>
          <div style={{ color: "var(--txt2)" }}>{r.open}</div>
          <div style={{ color: "var(--warn)", fontWeight: 500 }}>
            {r.awaitingAcceptance}
          </div>
          <div
            className="qhub-mono"
            style={{ fontSize: 12, color: "var(--txt2)" }}
          >
            {formatMinutes(r.avgAcceptMinutes)}
          </div>
          <div
            className="qhub-mono"
            style={{ fontSize: 12, color: "var(--txt2)" }}
          >
            {formatMinutes(r.avgResolveMinutes)}
          </div>
        </div>
      ))}
    </div>
  )
}

// --- Small pieces -----------------------------------------------------------

function Stat({
  label,
  value,
  delta,
  deltaColor,
  last,
}: {
  label: string
  value: number | string
  /** Sits beside the figure on the same baseline, not under it. */
  delta: string
  /** The draft colours the delta, never the figure. */
  deltaColor: string
  last?: boolean
}) {
  return (
    <div
      style={{
        padding: "18px 20px",
        borderRight: last ? "none" : "1px solid var(--line)",
      }}
    >
      <div style={{ fontSize: 13, color: "var(--txt3)", marginBottom: 7 }}>
        {label}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 8,
          whiteSpace: "nowrap",
        }}
      >
        <div
          style={{
            fontSize: 23,
            fontWeight: 600,
            letterSpacing: "-0.02em",
            color: "var(--txt)",
          }}
        >
          {value}
        </div>
        <div style={{ fontSize: 12.5, fontWeight: 500, color: deltaColor }}>
          {delta}
        </div>
      </div>
    </div>
  )
}

function TabPill({
  label,
  count,
  active,
  onClick,
}: {
  label: TaskTab
  /** Always drawn: a tab with nothing under it says so rather than going
      blank, which is how "none" and "not counted" stopped looking alike. */
  count: number
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 7,
        padding: "9px 15px",
        borderRadius: 999,
        fontSize: 12.5,
        fontWeight: active ? 600 : 400,
        color: active ? "var(--txt)" : "var(--txt3)",
        background: active ? "var(--panel)" : "transparent",
        border: "none",
        cursor: "pointer",
        fontFamily: "inherit",
      }}
    >
      {label}
      <span
        style={{
          fontSize: 11,
          fontWeight: 600,
          color: active ? "var(--accent)" : "var(--txt4)",
        }}
      >
        {count}
      </span>
    </button>
  )
}

function Segment({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        fontSize: 12,
        fontWeight: active ? 600 : 500,
        color: active ? "var(--txt)" : "var(--txt3)",
        background: active ? "var(--card)" : "transparent",
        boxShadow: active ? "var(--shadow-sm)" : "none",
        padding: "6px 12px",
        borderRadius: 8,
        border: "none",
        cursor: "pointer",
        whiteSpace: "nowrap",
        fontFamily: "inherit",
      }}
    >
      {label}
    </button>
  )
}

function Tag({
  children,
  tone,
  size,
}: {
  children: React.ReactNode
  tone: { c: string; bg: string }
  size: number
}) {
  return (
    <span
      className="qhub-mono"
      style={{
        fontSize: size,
        letterSpacing: ".05em",
        padding: "4px 8px",
        borderRadius: 7,
        color: tone.c,
        background: tone.bg,
      }}
    >
      {children}
    </span>
  )
}

function priorityTone(priority: string) {
  if (priority === "P1") return { c: "var(--neg)", bg: "var(--neg-bg)" }
  if (priority === "P2") return { c: "var(--warn)", bg: "var(--warn-bg)" }

  return { c: "var(--txt3)", bg: "var(--panel)" }
}

function statusTone(task: PlatformTask) {
  if (task.resolvedAt) return { c: "var(--accent)", bg: "var(--accent-soft)" }
  if (task.overdue) return { c: "var(--neg)", bg: "var(--neg-bg)" }
  if (task.awaitingAcceptance) return { c: "var(--warn)", bg: "var(--warn-bg)" }

  return { c: "var(--txt3)", bg: "var(--panel)" }
}

function dueText(task: PlatformTask): string {
  if (task.resolvedAt) {
    return `resolved ${dayWat(task.resolvedAt)}`
  }

  if (!task.resolveBy) {
    // Never rendered as healthy — a task with no target is not on time, it is
    // untracked, and the draft is explicit that the two must not look alike.
    return "no target"
  }

  return `due ${dayTimeWat(task.resolveBy)}`
}

function formatMinutes(m: number | null): string {
  if (m === null) return "—"
  if (m < 60) return `${m}m`
  if (m < 1440) return `${Math.round(m / 60)}h`

  return `${Math.round(m / 1440)}d`
}

/**
 * Team average of an average.
 *
 * Returns an em dash rather than zero when nobody has completed anything —
 * "no data" and "instant" must not read the same.
 */
function averageOf(
  team: TeamMetric[] | undefined,
  key: "avgAcceptMinutes" | "avgResolveMinutes"
): string {
  const values = (team ?? [])
    .map((t) => t[key])
    .filter((v): v is number => v !== null)

  if (values.length === 0) return "—"

  return formatMinutes(
    Math.round(values.reduce((sum, v) => sum + v, 0) / values.length)
  )
}

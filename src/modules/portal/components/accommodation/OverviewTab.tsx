"use client"

import {
  AccEmpty,
  Card,
  CardSub,
  CardTitle,
  KpiStrip,
  OutlineAccentButton,
  OutlineButton,
  PrimaryButton,
} from "@/modules/portal/components/accommodation/parts"
import {
  ACTIVITY_SUB,
  TODO_EMPTY,
  activityRows,
  hallBars,
  overviewKpis,
  overviewTracker,
  phaseAction,
  phaseNote,
  reopenShown,
  todoRows,
  type TodoRow,
} from "@/modules/portal/data/accommodationOverview"
import {
  TableError,
  TableSkeleton,
} from "@/modules/learn/components/TableStates"

import type {
  AuditRow,
  CycleOverview,
  CycleRow,
  HallWithBeds,
} from "@/services/accommodationApi"

/**
 * Accommodation → Overview.
 *
 * THE "ACTIVITY" CARD IS DRAWN, LAST IN THE RIGHT COLUMN — heading "Activity",
 * sub "Every change is logged with who made it", rows of the sentence over a
 * second line (markup:1592-1601, js:369).
 *
 * This note used to argue it could not be built, and all three of its
 * objections are now closed — by `GET /accommodation/audit`, which is the
 * module's OWN read and not the generic `GET /audit/logs` the old note was
 * describing:
 *
 *  1. THE SENTENCE IS SERVED. `text` arrives ruled and rendered, filled
 *     server-side from the Bundle 85 templates and the labels each write site
 *     snapshotted onto the row. This file draws it as sent.
 *  2. THE EIGHT ENTITY TYPES COME INTERLEAVED. The read is scoped to a
 *     published list of the module's types in one `whereIn`, so "every change"
 *     is one page of the newest rows rather than eight merged feeds.
 *  3. IT IS THIS TAB'S OWN PERMISSION. `accommodation.read` plus the staff
 *     check, so the hall officer the rest of the screen is drawn for reaches
 *     it, and a student does not.
 *
 * THIS CARD COMPOSES NOTHING. `row.text` is carried through untouched: the
 * sentence names the actor, the student, the bed and — where there is one —
 * the amount, all inside itself. There is no figure column, because the money
 * rule puts the figure in the sentence. The second line is the actor's ROLE
 * and the time, never their name.
 *
 * TWO THINGS THE CANVAS DOES NOT DRAW FOR THIS CARD, and neither is invented
 * here: no empty state (its siblings "Needs you" and Applications both have
 * one, this card has none), and no pager (it draws seven rows and stops). The
 * empty case therefore renders the heading and the sub over nothing, and both
 * gaps are reported rather than papered over with copy this client wrote.
 *
 * The loading and failed states are the repo's existing `TableSkeleton` and
 * `TableError`, the same pair the occupancy card above uses — shared
 * primitives carrying their own copy, not new words for this card.
 */
export function OverviewTab({
  cycle,
  sessionEndDate,
  overview,
  halls,
  hallsLoading,
  hallsFailed,
  submittedCount,
  activity,
  activityLoading,
  activityFailed,
  canManage,
  busy,
  onRetryHalls,
  onRetryActivity,
  onOpenHall,
  onTodo,
  onReopen,
  onPhaseAction,
}: {
  cycle: CycleRow
  /** `GET /academic/sessions/{id}` → `endDate`; the tracker's last sub. */
  sessionEndDate: string | null
  overview: CycleOverview
  halls: readonly HallWithBeds[]
  hallsLoading: boolean
  hallsFailed: boolean
  submittedCount: number
  /** `GET /accommodation/audit` → `data`, newest first. */
  activity: readonly AuditRow[]
  activityLoading: boolean
  activityFailed: boolean
  /** `accommodation.manage`: the phase controls are decisions, not reads. */
  canManage: boolean
  busy: boolean
  onRetryHalls: () => void
  onRetryActivity: () => void
  onOpenHall: (hallId: number) => void
  onTodo: (row: TodoRow) => void
  onReopen: () => void
  onPhaseAction: (action: NonNullable<ReturnType<typeof phaseAction>>) => void
}) {
  const bars = hallBars(halls)
  const action = phaseAction(cycle, submittedCount)
  const todo = todoRows(overview.todo)
  const logged = activityRows(activity)

  return (
    <>
      <KpiStrip tiles={overviewKpis(overview, halls.length)} minWidth={150} />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0,1.5fr) minmax(0,1fr)",
          gap: 16,
          alignItems: "start",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 16,
            minWidth: 0,
          }}
        >
          <Card>
            <CardTitle>Allocation cycle</CardTitle>
            <div style={{ display: "flex", marginTop: 16 }}>
              {overviewTracker(cycle, sessionEndDate).map((step) => (
                <div key={step.label} style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center" }}>
                    <span
                      style={{
                        width: 12,
                        height: 12,
                        borderRadius: 999,
                        background: step.dot,
                        flex: "0 0 12px",
                      }}
                    />
                    {step.lineOn && (
                      <span
                        style={{
                          flex: 1,
                          height: 2,
                          background: step.line,
                          margin: "0 6px",
                        }}
                      />
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: step.weight,
                      color: step.color,
                      marginTop: 8,
                      paddingRight: 8,
                    }}
                  >
                    {step.label}
                  </div>
                  <div
                    style={{ fontSize: 11, color: "var(--txt4)", marginTop: 2 }}
                  >
                    {step.sub}
                  </div>
                </div>
              ))}
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                marginTop: 16,
                paddingTop: 14,
                borderTop: "1px solid var(--line)",
                flexWrap: "wrap",
              }}
            >
              <div
                style={{
                  fontSize: 12.5,
                  color: "var(--txt2)",
                  lineHeight: 1.55,
                  flex: 1,
                  minWidth: 240,
                }}
              >
                {phaseNote(cycle)}
              </div>
              {reopenShown(cycle) && canManage && (
                <OutlineButton disabled={busy} onClick={onReopen}>
                  Reopen applications
                </OutlineButton>
              )}
              {action !== null && canManage && (
                <PrimaryButton
                  disabled={busy}
                  onClick={() => onPhaseAction(action)}
                >
                  {action.label}
                </PrimaryButton>
              )}
            </div>
          </Card>

          <Card>
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <CardTitle>Occupancy by hall</CardTitle>
              <div
                style={{
                  display: "flex",
                  gap: 12,
                  fontSize: 11,
                  color: "var(--txt4)",
                  marginLeft: "auto",
                }}
              >
                {(
                  [
                    ["Occupied", "var(--accent)"],
                    ["Reserved", "var(--warn)"],
                    ["Blocked", "var(--neg)"],
                    ["Vacant", "var(--line-strong)"],
                  ] as const
                ).map(([label, colour]) => (
                  <span
                    key={label}
                    style={{ display: "flex", alignItems: "center", gap: 5 }}
                  >
                    <span
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: 3,
                        background: colour,
                      }}
                    />
                    {label}
                  </span>
                ))}
              </div>
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 12,
                marginTop: 14,
              }}
            >
              {hallsLoading && (
                <TableSkeleton columns="minmax(0,1fr)" textColumn={0} />
              )}
              {!hallsLoading && hallsFailed && (
                <TableError onRetry={onRetryHalls} />
              )}
              {!hallsLoading &&
                !hallsFailed &&
                bars.map((bar) => (
                  <button
                    key={bar.id}
                    type="button"
                    onClick={() => onOpenHall(bar.id)}
                    style={{
                      cursor: "pointer",
                      background: "transparent",
                      border: "none",
                      padding: 0,
                      textAlign: "left",
                      fontFamily: "inherit",
                      color: "var(--txt)",
                      display: "block",
                      width: "100%",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "baseline",
                        gap: 8,
                        fontSize: 12.5,
                      }}
                    >
                      <span style={{ fontWeight: 500 }}>{bar.name}</span>
                      <span style={{ fontSize: 11, color: "var(--txt4)" }}>
                        {bar.gender}
                      </span>
                      {bar.closedOn && (
                        <span
                          style={{
                            fontSize: 9.5,
                            fontWeight: 600,
                            letterSpacing: ".06em",
                            color: "var(--warn)",
                            background: "var(--warn-bg)",
                            padding: "2px 7px",
                            borderRadius: 6,
                          }}
                        >
                          CLOSED TO ALLOCATION
                        </span>
                      )}
                      <span
                        style={{
                          marginLeft: "auto",
                          fontSize: 11.5,
                          color: "var(--txt3)",
                        }}
                      >
                        {bar.label}
                      </span>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        height: 8,
                        borderRadius: 999,
                        overflow: "hidden",
                        background: "var(--line-strong)",
                        marginTop: 6,
                      }}
                    >
                      <span
                        style={{ width: bar.occW, background: "var(--accent)" }}
                      />
                      <span
                        style={{ width: bar.resW, background: "var(--warn)" }}
                      />
                      <span
                        style={{ width: bar.blkW, background: "var(--neg)" }}
                      />
                    </div>
                  </button>
                ))}
            </div>
          </Card>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 16,
            minWidth: 0,
          }}
        >
          <Card>
            <CardTitle>Needs you</CardTitle>
            {todo.length === 0 && (
              <AccEmpty padding="12px 0 2px">{TODO_EMPTY}</AccEmpty>
            )}
            {todo.map((row) => (
              <div
                key={row.text}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "12px 0",
                  borderBottom: "1px solid var(--line)",
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>
                    {row.text}
                  </div>
                  <div
                    style={{
                      fontSize: 11.5,
                      color: "var(--txt4)",
                      marginTop: 2,
                    }}
                  >
                    {row.sub}
                  </div>
                </div>
                <OutlineAccentButton onClick={() => onTodo(row)}>
                  {row.label}
                </OutlineAccentButton>
              </div>
            ))}
          </Card>

          <Card>
            <CardTitle>Activity</CardTitle>
            <CardSub>{ACTIVITY_SUB}</CardSub>

            {activityLoading && (
              <TableSkeleton columns="minmax(0,1fr)" textColumn={0} />
            )}
            {!activityLoading && activityFailed && (
              <TableError onRetry={onRetryActivity} />
            )}

            {!activityLoading &&
              !activityFailed &&
              logged.map((row) => (
                <div
                  key={row.id}
                  style={{
                    padding: "10px 0",
                    borderBottom: "1px solid var(--line)",
                  }}
                >
                  <div
                    style={{
                      fontSize: 12.5,
                      color: "var(--txt2)",
                      lineHeight: 1.5,
                    }}
                  >
                    {row.text}
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--txt4)",
                      marginTop: 2,
                    }}
                  >
                    {row.second}
                  </div>
                </div>
              ))}
          </Card>
        </div>
      </div>
    </>
  )
}

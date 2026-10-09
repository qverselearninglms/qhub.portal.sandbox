"use client"

import {
  AccEmpty,
  Card,
  CardTitle,
  KpiStrip,
  OutlineAccentButton,
  OutlineButton,
  PrimaryButton,
} from "@/modules/portal/components/accommodation/parts"
import {
  TODO_EMPTY,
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
  CycleOverview,
  CycleRow,
  HallWithBeds,
} from "@/services/accommodationApi"

/**
 * Accommodation → Overview.
 *
 * THE "ACTIVITY" CARD IS NOT HERE, AND THE REASON IS SHARPER THAN THIS NOTE
 * USED TO SAY. The canvas draws it last in the right column — heading
 * "Activity", sub "Every change is logged with who made it", rows of
 * "{x.text}" over "{x.who} · {x.when}".
 *
 * There IS a tenant audit read, and this note previously said there was not:
 * `GET /audit/logs` (routes/api/audit.php), paged, newest id first, filtered
 * by `userId` / `action` / `entityType` / `entityId` / `startDate` / `endDate`
 * / `limit`. Three things stop it drawing this card, and none of them is
 * something a client may paper over:
 *
 *  1. IT HAS NO SENTENCE. It serves `action`, `entityType`, `entityId` and the
 *     old/new value blobs. The drawn row's `x.text` is PROSE — the canvas's
 *     own `log(s, "…")` lines, "Mrs. B. Ogunleye checked Adaeze Okafor into
 *     Moremi A104-B" — and composing that here out of an action name and an id
 *     would be this client authoring the module's audit copy.
 *  2. IT FILTERS ONE ENTITY TYPE AT A TIME. The module writes eight
 *     (`AccommodationApplication`, `…Bed`, `…Charge`, `…Cycle`, `…Hall`,
 *     `…Maintenance`, `…Request`, `…Residency`), and "every change" is all
 *     eight interleaved. Eight requests merged client-side give a feed that is
 *     not the newest rows of the module, only the newest of each kind.
 *  3. IT IS A DIFFERENT PERMISSION. `audit.read`, where this whole tab is
 *     `accommodation.read` — so the card would 403 for the hall officer the
 *     rest of the screen is drawn for.
 *
 * A card with a heading over nothing is a box that claims a feed it has not
 * got, so the dependency is reported with the signature that would close it
 * rather than drawn empty or filled from somewhere else.
 */
export function OverviewTab({
  cycle,
  sessionEndDate,
  overview,
  halls,
  hallsLoading,
  hallsFailed,
  submittedCount,
  canManage,
  busy,
  onRetryHalls,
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
  /** `accommodation.manage`: the phase controls are decisions, not reads. */
  canManage: boolean
  busy: boolean
  onRetryHalls: () => void
  onOpenHall: (hallId: number) => void
  onTodo: (row: TodoRow) => void
  onReopen: () => void
  onPhaseAction: (action: NonNullable<ReturnType<typeof phaseAction>>) => void
}) {
  const bars = hallBars(halls)
  const action = phaseAction(cycle, submittedCount)
  const todo = todoRows(overview.todo)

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
        </div>
      </div>
    </>
  )
}

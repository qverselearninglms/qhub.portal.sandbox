"use client"

import {
  Card,
  CardTitle,
  ChipRow,
  Mono,
  OutlineAccentButton,
  OutlineButton,
  StatusPill,
} from "@/modules/portal/components/accommodation/parts"
import {
  ADD_HALL_HAS_ROUTE,
  ADD_HALL_LABEL,
  ROOM_LEGEND,
  ROOM_LEGEND_HINT,
  bedDrawer,
  blockChips,
  floorChips,
  hallHeader,
  hallTiles,
  roomTiles,
} from "@/modules/portal/data/accommodationHalls"
import {
  TableError,
  TableSkeleton,
} from "@/modules/learn/components/TableStates"

import type {
  BedDetail,
  HallWithBeds,
  RoomRow,
} from "@/services/accommodationApi"

/**
 * Accommodation → Halls & rooms (`acTRm`).
 *
 * "ADD HALL" IS DRAWN AND HAS NO ROUTE. There is no `POST /halls`: creating a
 * hall generates its rooms and beds through `BedMapService`, and the API's own
 * route file argues that two ports of one geometry walk is a bed map that
 * disagrees with itself. The button keeps its place and is inert, in the
 * canvas's own dim treatment — neither hidden nor wired to a stub — and the
 * drawn `hall` dialog behind it is not built, because a dialog whose primary
 * 404s is the plainest dead control there is. Reported.
 */
export function HallsTab({
  halls,
  hallsLoading,
  hallsFailed,
  selectedHallId,
  block,
  floor,
  rooms,
  roomsLoading,
  roomsFailed,
  bed,
  bedLoading,
  selectedBedId,
  canAllocate,
  candidateCount,
  canManage,
  busy,
  onRetryHalls,
  onRetryRooms,
  onSelectHall,
  onBlock,
  onFloor,
  onSelectBed,
  onCloseBed,
  onToggleHall,
  onAllocate,
  onBlockBed,
  onUnblockBed,
  onOpenApplication,
  onCheckOut,
}: {
  halls: readonly HallWithBeds[]
  hallsLoading: boolean
  hallsFailed: boolean
  selectedHallId: number | null
  block: string
  floor: number
  rooms: readonly RoomRow[]
  roomsLoading: boolean
  roomsFailed: boolean
  bed: BedDetail | undefined
  bedLoading: boolean
  selectedBedId: number | null
  canAllocate: boolean
  candidateCount: number
  canManage: boolean
  busy: boolean
  onRetryHalls: () => void
  onRetryRooms: () => void
  onSelectHall: (hallId: number) => void
  onBlock: (block: string) => void
  onFloor: (floor: number) => void
  onSelectBed: (bedId: number) => void
  onCloseBed: () => void
  onToggleHall: () => void
  onAllocate: () => void
  onBlockBed: () => void
  onUnblockBed: () => void
  onOpenApplication: (applicationId: number) => void
  onCheckOut: () => void
}) {
  const hall = halls.find((h) => h.id === selectedHallId) ?? halls[0]
  const header = hall === undefined ? null : hallHeader(hall)
  const drawer =
    bed === undefined ? null : bedDrawer(bed, { canAllocate, candidateCount })

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "280px minmax(0,1fr)",
        gap: 16,
        alignItems: "start",
      }}
    >
      <div
        style={{
          background: "var(--card)",
          borderRadius: 20,
          boxShadow: "var(--shadow-card)",
          padding: 14,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            padding: "2px 4px 10px",
          }}
        >
          <CardTitle>Halls</CardTitle>
          <div style={{ marginLeft: "auto" }}>
            <OutlineAccentButton disabled={!ADD_HALL_HAS_ROUTE}>
              {ADD_HALL_LABEL}
            </OutlineAccentButton>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {hallsLoading && (
            <TableSkeleton columns="minmax(0,1fr)" textColumn={0} />
          )}
          {!hallsLoading && hallsFailed && (
            <TableError onRetry={onRetryHalls} />
          )}
          {!hallsLoading &&
            !hallsFailed &&
            hallTiles(halls, hall?.id ?? null).map((tile) => (
              <button
                key={tile.id}
                type="button"
                onClick={() => onSelectHall(tile.id)}
                style={{
                  background: tile.bg,
                  border: `1px solid ${tile.brd}`,
                  borderRadius: 12,
                  padding: "10px 12px",
                  cursor: "pointer",
                  textAlign: "left",
                  fontFamily: "inherit",
                  color: "var(--txt)",
                  width: "100%",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>
                    {tile.name}
                  </div>
                  {tile.closedOn && (
                    <span
                      style={{
                        fontSize: 9,
                        fontWeight: 600,
                        color: "var(--warn)",
                      }}
                    >
                      CLOSED
                    </span>
                  )}
                </div>
                <div
                  style={{ fontSize: 11, color: "var(--txt4)", marginTop: 2 }}
                >
                  {tile.meta}
                </div>
                <div
                  style={{
                    display: "flex",
                    height: 6,
                    borderRadius: 999,
                    overflow: "hidden",
                    background: "var(--line-strong)",
                    marginTop: 8,
                  }}
                >
                  <span
                    style={{ width: tile.occW, background: "var(--accent)" }}
                  />
                  <span
                    style={{ width: tile.resW, background: "var(--warn)" }}
                  />
                  <span
                    style={{ width: tile.blkW, background: "var(--neg)" }}
                  />
                </div>
                <div
                  style={{ fontSize: 11, color: "var(--txt3)", marginTop: 5 }}
                >
                  {tile.nums}
                </div>
              </button>
            ))}
        </div>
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
          {hall !== undefined && header !== null && (
            <>
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 17, fontWeight: 600 }}>
                    {header.name}
                  </div>
                  <div
                    style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}
                  >
                    {header.meta}
                  </div>
                  <div
                    style={{
                      fontSize: 11.5,
                      color: "var(--txt4)",
                      marginTop: 2,
                    }}
                  >
                    {header.warden}
                  </div>
                </div>
                {canManage && (
                  <div style={{ marginLeft: "auto" }}>
                    <OutlineButton disabled={busy} onClick={onToggleHall}>
                      {header.toggleLabel}
                    </OutlineButton>
                  </div>
                )}
              </div>

              <div
                style={{
                  display: "flex",
                  gap: 6,
                  flexWrap: "wrap",
                  marginTop: 14,
                  alignItems: "stretch",
                }}
              >
                <ChipRow
                  chips={blockChips(hall, block)}
                  onPick={onBlock}
                  marginTop={0}
                />
                <span
                  style={{
                    width: 1,
                    background: "var(--line-strong)",
                    margin: "0 4px",
                  }}
                />
                <ChipRow
                  chips={floorChips(hall, floor)}
                  onPick={(key) => onFloor(Number(key))}
                  marginTop={0}
                />
              </div>

              <div
                style={{
                  display: "flex",
                  gap: 14,
                  fontSize: 11,
                  color: "var(--txt4)",
                  marginTop: 12,
                }}
              >
                {ROOM_LEGEND.map((item) => (
                  <span
                    key={item.label}
                    style={{ display: "flex", alignItems: "center", gap: 5 }}
                  >
                    <span
                      style={{
                        width: 12,
                        height: 12,
                        borderRadius: 4,
                        background: item.bg,
                        border: `1px solid ${item.brd}`,
                      }}
                    />
                    {item.label}
                  </span>
                ))}
                <span style={{ marginLeft: "auto" }}>{ROOM_LEGEND_HINT}</span>
              </div>

              {roomsLoading && (
                <TableSkeleton columns="minmax(0,1fr)" textColumn={0} />
              )}
              {!roomsLoading && roomsFailed && (
                <TableError onRetry={onRetryRooms} />
              )}
              {/* No empty state is drawn for a floor with no rooms, and an
                  unknown block or floor answers an empty grid rather than a
                  404 — so the grid simply renders with nothing in it rather
                  than carrying a sentence Design never wrote. Reported. */}
              {!roomsLoading && !roomsFailed && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fill, minmax(118px, 1fr))",
                    gap: 10,
                    marginTop: 12,
                  }}
                >
                  {roomTiles(rooms, selectedBedId).map((room) => (
                    <div
                      key={room.id}
                      style={{
                        background: "var(--panel)",
                        borderRadius: 12,
                        padding: "10px 11px",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "baseline" }}>
                        <Mono size={12} color="var(--txt)">
                          <span style={{ fontWeight: 600 }}>{room.no}</span>
                        </Mono>
                        <span
                          style={{
                            marginLeft: "auto",
                            fontSize: 10.5,
                            color: "var(--txt4)",
                          }}
                        >
                          {room.line}
                        </span>
                      </div>
                      <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                        {room.beds.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            title={`Bed ${b.letter}`}
                            onClick={() => onSelectBed(b.id)}
                            style={{
                              width: 22,
                              height: 22,
                              borderRadius: 6,
                              background: b.bg,
                              border: `1px solid ${b.brd}`,
                              boxShadow: b.ring,
                              fontSize: 9.5,
                              fontWeight: 600,
                              color: "var(--txt3)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              cursor: "pointer",
                              padding: 0,
                              fontFamily: "inherit",
                            }}
                          >
                            {b.letter}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </Card>

        {selectedBedId !== null && (
          <Card bordered>
            {bedLoading && (
              <TableSkeleton columns="minmax(0,1fr)" textColumn={0} />
            )}
            {!bedLoading && drawer !== null && (
              <>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ fontSize: 14, fontWeight: 600 }}>
                    {drawer.label}
                  </div>
                  <StatusPill badge={drawer.state} />
                  <button
                    type="button"
                    title="Close"
                    onClick={onCloseBed}
                    style={{
                      marginLeft: "auto",
                      width: 30,
                      height: 30,
                      borderRadius: 9,
                      border: "1px solid var(--line-strong)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                      color: "var(--txt3)",
                      background: "transparent",
                      fontFamily: "inherit",
                    }}
                  >
                    ✕
                  </button>
                </div>

                {drawer.whoOn && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>
                      {drawer.who}
                    </div>
                    <div
                      style={{
                        fontSize: 11.5,
                        color: "var(--txt4)",
                        marginTop: 2,
                      }}
                    >
                      {drawer.whoSub}
                    </div>
                  </div>
                )}

                {drawer.reasonOn && (
                  <div
                    style={{
                      marginTop: 10,
                      fontSize: 12.5,
                      color: "var(--txt2)",
                    }}
                  >
                    {drawer.reason}
                    <div
                      style={{
                        fontSize: 11,
                        color: "var(--txt4)",
                        marginTop: 2,
                      }}
                    >
                      {drawer.reasonBy}
                    </div>
                  </div>
                )}

                {drawer.allocHintOn && (
                  <div
                    style={{
                      marginTop: 10,
                      fontSize: 12,
                      color: "var(--txt4)",
                    }}
                  >
                    {drawer.allocHint}
                  </div>
                )}

                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    marginTop: 14,
                    flexWrap: "wrap",
                  }}
                >
                  {drawer.allocOn && canManage && (
                    <OutlineAccentButton onClick={onAllocate}>
                      Allocate to a student
                    </OutlineAccentButton>
                  )}
                  {drawer.blockOn && canManage && (
                    <OutlineButton onClick={onBlockBed}>
                      Block bed
                    </OutlineButton>
                  )}
                  {drawer.unblockOn && canManage && (
                    <OutlineAccentButton disabled={busy} onClick={onUnblockBed}>
                      Unblock
                    </OutlineAccentButton>
                  )}
                  {drawer.applicationId !== null && (
                    <OpenApplicationButton
                      applicationId={drawer.applicationId}
                      onOpen={onOpenApplication}
                    />
                  )}
                  {drawer.outOn && (
                    <OutlineButton onClick={onCheckOut}>
                      Check out
                    </OutlineButton>
                  )}
                </div>
              </>
            )}
          </Card>
        )}
      </div>
    </div>
  )
}

/** Split out so the id is narrowed once rather than asserted at the call. */
function OpenApplicationButton({
  applicationId,
  onOpen,
}: {
  applicationId: number
  onOpen: (applicationId: number) => void
}) {
  return (
    <OutlineButton onClick={() => onOpen(applicationId)}>
      Open application
    </OutlineButton>
  )
}

"use client"

import {
  conditionIsPending,
  conditionLine,
  residentHeader,
  roommateRows,
  type RepairRow,
  type RequestRow,
} from "@/modules/learn/data/accommodation"
import type {
  WireMyApplication,
  WireMyResidency,
} from "@/services/myAccommodationApi"
import {
  ConditionRecordedCard,
  ResidentCard,
  RoomConditionCard,
} from "@/modules/learn/components/accommodation/ResidentPlace"
import {
  RepairsCard,
  ResidentRequestsCard,
} from "@/modules/learn/components/accommodation/ResidentActivity"

/**
 * The student's Accommodation screen (SA, the ACCOMMODATION block).
 *
 * WHAT IS HERE: the resident state — `acResOn`, the screen a student sees once
 * the hall office has checked them in. The header, the two-column grid, the
 * resident card and its roommates, the room-condition card and the line it
 * leaves behind, the repair list with its two resident replies, and the two
 * requests with the one-at-a-time gate on them.
 *
 * WHAT IS NOT HERE, AND WHY NOT ONE LINE OF IT WAS IMPROVISED. The canvas
 * draws six other states on this screen and each of them reads at least one
 * value this API does not serve to a student:
 *
 *   · the header's own sub-line (`acCycleLine`) opens "Cycle {session}", and
 *     the session name is not on any `/me` read.
 *   · the five-step tracker's subs are the allocation date, the check-in window
 *     and the session — none served.
 *   · "before applying" needs the cycle's dates, the student's eligibility and
 *     a hall catalogue with fees; `GET /halls` calls requireStaff() and
 *     `/me/application` carries no catalogue at all.
 *   · "applications aren't open" names the session and its open/close dates.
 *   · the five-step form has no endpoint to submit to — `SubmitApplication
 *     Request` is shipped unrouted — and neither has "Change my choices" nor
 *     "Withdraw application".
 *   · the tracker card's titles quote the allocation date, the number of
 *     students waiting, the damages billed and the refund due, and its fact
 *     grid prints hall NAMES from `preferences`, which carries hall ids.
 *   · the offer card's central figure is the offer's pinned price, which
 *     `/me/application` does not serialise — so neither the fee nor the
 *     "Accept & pay ₦{fee}" label can be drawn.
 *
 * Each of those is in the slice report with the exact field or endpoint it
 * waits on. Drawing a state with one of its values guessed, or a card with a
 * hole where a figure should be, is the invention this lift is forbidden to
 * make — so for a student who is not a resident this view draws NOTHING, and
 * that is why the module's nav door stays shut (`MODULE_SURFACE_BUILT`) until
 * those reads exist. The alternative is a blank screen behind a live nav pill.
 */
export function AccommodationView({
  application,
  residency,
  repairs,
  requests,
  requestsBlocked,
  requestBlockLine,
  marked,
  savingCondition,
  onToggleItem,
  onSubmitCondition,
  onReportRepair,
  onConfirmRepair,
  onReopenRepair,
  onRoomChange,
  onCheckOut,
}: {
  application: WireMyApplication | null
  residency: WireMyResidency | null
  repairs: RepairRow[]
  requests: RequestRow[]
  requestsBlocked: boolean
  requestBlockLine: string
  /** Which condition items the resident has marked, before they confirm. */
  marked: Record<string, boolean>
  savingCondition: boolean
  onToggleItem: (item: string) => void
  onSubmitCondition: () => void
  onReportRepair: () => void
  onConfirmRepair: (id: number) => void
  onReopenRepair: (id: number) => void
  onRoomChange: () => void
  onCheckOut: () => void
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 16,
        maxWidth: 980,
        width: "100%",
      }}
    >
      <div>
        <div
          style={{ fontSize: 22, fontWeight: 600, letterSpacing: "-0.02em" }}
        >
          Accommodation
        </div>
        {/*
          The drawn sub-line is `acCycleLine` — "Cycle 2026/2027 · Adaeze
          Okafor · UNILAG/2023/41207 · women's halls". Its first clause names
          the cycle's session, which no `/me` read serves, so the line is
          withheld whole rather than shipped with its opening clause dropped.
          Two further questions about it are in the slice report: whether the
          trailing clause has only the two forms "women's halls" / "men's
          halls", and what it reads when the student record carries no gender.
        */}
      </div>

      {residency === null ? null : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)",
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
            <ResidentCard
              header={residentHeader(residency, application)}
              roommates={roommateRows(residency.roommates)}
            />

            {conditionIsPending(residency.condition) ? (
              <RoomConditionCard
                itemsOffered={residency.condition.itemsOffered}
                marked={marked}
                saving={savingCondition}
                onToggle={onToggleItem}
                onSubmit={onSubmitCondition}
              />
            ) : null}

            {(() => {
              const line = conditionLine(residency.condition)

              return line === null ? null : (
                <ConditionRecordedCard line={line} />
              )
            })()}
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 16,
              minWidth: 0,
            }}
          >
            <RepairsCard
              rows={repairs}
              onReport={onReportRepair}
              onConfirm={onConfirmRepair}
              onReopen={onReopenRepair}
            />

            <ResidentRequestsCard
              rows={requests}
              blockLine={requestBlockLine}
              blocked={requestsBlocked}
              onRoomChange={onRoomChange}
              onCheckOut={onCheckOut}
            />
          </div>
        </div>
      )}
    </div>
  )
}

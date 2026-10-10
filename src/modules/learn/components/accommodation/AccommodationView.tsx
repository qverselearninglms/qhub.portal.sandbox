"use client"

import {
  conditionIsPending,
  conditionLine,
  residentHeader,
  type RepairRow,
  type RequestRow,
} from "@/modules/learn/data/accommodation"
import { accommodationScreen } from "@/modules/learn/data/accommodationScreen"
import { applyIntro } from "@/modules/learn/data/accommodationIntro"
import { applicationsClosedText } from "@/modules/learn/data/accommodationClosed"
import { applicationSteps } from "@/modules/learn/data/accommodationTracker"
import { trackerCard } from "@/modules/learn/data/accommodationTracker"
import { offerCard } from "@/modules/learn/data/accommodationOffer"
import { roomGridRows, slipCard } from "@/modules/learn/data/accommodationSlip"
import type {
  FormDraft,
  FormStep,
} from "@/modules/learn/data/accommodationForm"
import type {
  WireMyApplication,
  WireMyCycleRead,
  WireMyHall,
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
import { ApplyIntro } from "@/modules/learn/components/accommodation/ApplyIntro"
import { ApplicationsClosed } from "@/modules/learn/components/accommodation/ApplicationsClosed"
import { ApplicationSteps } from "@/modules/learn/components/accommodation/ApplicationSteps"
import { ApplicationForm } from "@/modules/learn/components/accommodation/ApplicationForm"
import { TrackerCard } from "@/modules/learn/components/accommodation/TrackerCard"
import { OfferCard } from "@/modules/learn/components/accommodation/OfferCard"
import { AllocationSlip } from "@/modules/learn/components/accommodation/AllocationSlip"

/**
 * The student's Accommodation screen (SA, the ACCOMMODATION block; B75).
 *
 * ALL SEVEN DRAWN STATES ARE HERE. The header, the five-dot rail, the intro and
 * its hall catalogue, the "applications aren't open" notice, the five-step
 * application form, the tracker card, the offer card, the allocation slip with
 * its room grid, and the resident surface. One of them draws at a time, and
 * which one is `accommodationScreen` — a named predicate in a data module, so a
 * test CALLS the selection rather than grepping this file for it.
 *
 * ===================================================================
 * WHAT THIS DOCBLOCK USED TO SAY, AND WHY IT IS GONE
 * ===================================================================
 * It said six of the seven states were withheld, listed the read each was
 * waiting on, and explained that the module's nav door stayed shut because of
 * it. Every read on that list is now served — the cycle's session name and its
 * five instants, a student-visible hall catalogue with fees and vacancy counts,
 * eligibility, the offer's pinned amount, hall names resolved from preference
 * ids, the waitlist size, the damages and refund charges, the bed's block, the
 * paid state's roommates and the room's empty beds, and the submit / edit /
 * withdraw acts. The six states are drawn, so the paragraph that said they were
 * not is deleted rather than amended: a docblock asserting the opposite of what
 * its file does is worse than no docblock.
 *
 * ===================================================================
 * WHAT IS STILL WITHHELD — LINES AND CLAUSES, NOT STATES
 * ===================================================================
 * Each card's own model carries its own withholdings with the canvas symbol and
 * the field that would close it; these are the ones that belong to THIS file.
 *
 *   · THE HEADER'S SUB-LINE, `acCycleLine` (js:668), is not drawn at all. It is
 *     "Cycle {session} · {name} · {matric} · women's halls" and two of its four
 *     clauses cannot be served: `GET /me/cycle`'s `student` block carries
 *     matric, level and gender and NO NAME (controller:212-216), and the
 *     trailing clause exists in the canvas only in its women's form. The
 *     session name IS served now, so this is a shorter list than it was — but a
 *     header line is one string, and three of four clauses is not it. Closes
 *     with: `name` on the `student` block, and the drawn reading of the last
 *     clause for a male student and for a record with no gender.
 *
 *   · THE FORM OPENS AGAINST A CYCLE WITH NO CHECK-IN WINDOW, and one of its
 *     four undertakings then has a knob and no sentence.
 *     `ruleRowsAreDrawable(cycle)` is exported for whatever opens the form and
 *     is deliberately NOT consulted as a refusal here: refusing would make
 *     "Start application" a control that does nothing, and the canvas draws no
 *     copy for that refusal — the one disabled colourway it draws belongs to
 *     the LEVEL check and says so in words. So the drawn behaviour is kept and
 *     the gap reported. Closes with: either a drawn reading for a cycle with no
 *     window, or a ruling that the form must not open against one, with the
 *     copy that says so.
 */
export function AccommodationView({
  screen,
  cycleRead,
  halls,
  application,
  residency,
  repairs,
  requests,
  requestsBlocked,
  requestBlockLine,
  marked,
  savingCondition,
  now,
  formStep,
  formDraft,
  onStartApplication,
  onEditApplication,
  onFormStep,
  onFormDraftChange,
  onCancelForm,
  onSubmitForm,
  onWithdraw,
  onRejoinWaitlist,
  onPayDamages,
  onAcceptOffer,
  onDeclineOffer,
  onGiveUpBed,
  onToggleItem,
  onSubmitCondition,
  onReportRepair,
  onConfirmRepair,
  onReopenRepair,
  onRoomChange,
  onCheckOut,
}: {
  /** Which of the seven is on — `accommodationScreen`, computed by the caller. */
  screen: ReturnType<typeof accommodationScreen>
  /**
   * `GET /me/cycle`, or null while it is in flight. The APPLICANT cycle and the
   * caller's own three facts; read by the intro, the closed notice and the
   * form, and by nothing drawn beside an application.
   */
  cycleRead: WireMyCycleRead | null
  /** `GET /me/halls` — the caller's own catalogue, in the server's order. */
  halls: WireMyHall[]
  application: WireMyApplication | null
  residency: WireMyResidency | null
  repairs: RepairRow[]
  requests: RequestRow[]
  requestsBlocked: boolean
  requestBlockLine: string
  /** Which condition items the resident has marked, before they confirm. */
  marked: Record<string, boolean>
  savingCondition: boolean
  /**
   * The render instant the offer's countdown is measured against.
   *
   * Passed in rather than read here, so "OFFER · 7h 41m left" is a pure
   * function of its inputs and the suite can assert the string instead of the
   * clock. The canvas recomputes it on every render of a store it also owns.
   */
  now: number
  formStep: FormStep
  formDraft: FormDraft
  onStartApplication: () => void
  onEditApplication: () => void
  onFormStep: (next: FormStep) => void
  onFormDraftChange: (next: FormDraft) => void
  onCancelForm: () => void
  onSubmitForm: () => void
  onWithdraw: () => void
  onRejoinWaitlist: () => void
  onPayDamages: () => void
  onAcceptOffer: () => void
  onDeclineOffer: () => void
  onGiveUpBed: () => void
  onToggleItem: (item: string) => void
  onSubmitCondition: () => void
  onReportRepair: () => void
  onConfirmRepair: (id: number) => void
  onReopenRepair: (id: number) => void
  onRoomChange: () => void
  onCheckOut: () => void
}) {
  const cycle = cycleRead?.cycle ?? null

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
          `acCycleLine` is not drawn. The session name it opens with is served
          now; the student's NAME, which is its second clause, is on no `/me`
          read, and its last clause is drawn only in its women's form. See the
          file docblock for the two things that close it.
        */}
      </div>

      {/*
        THE RAIL, ABOVE WHATEVER CARD IS SELECTED (js:668). True for a WITHDRAWN
        application too, which is the one case it sits above the intro rather
        than above a tracker — the canvas's behaviour, asserted in the
        selector's suite.
      */}
      {screen.stepsOn && application !== null ? (
        <ApplicationSteps steps={applicationSteps(application)} />
      ) : null}

      {/*
        THE FORM REPLACES EVERYTHING BELOW THE HEADER (js:667-673): every other
        state is guarded by `!formOn`, so this is not an overlay. `formOn` is
        only true when the applicant cycle is open, so the cycle is really here;
        the guard is the typecheck's, not a second condition.
      */}
      {screen.formOn && cycle !== null && cycleRead !== null ? (
        <ApplicationForm
          cycle={cycle}
          halls={halls}
          student={cycleRead.student}
          application={application}
          step={formStep}
          draft={formDraft}
          onStep={onFormStep}
          onDraftChange={onFormDraftChange}
          onCancel={onCancelForm}
          onSubmit={onSubmitForm}
        />
      ) : null}

      {screen.card === "intro" && cycleRead !== null
        ? (() => {
            /*
             * `applyIntro` is null only for `cycle === null`, which the intro
             * branch cannot be selected under — it needs `applicationsOpen`.
             * The null is answered rather than asserted away because a card
             * drawn from a model that is not there is the hole this lift
             * refuses.
             */
            const model = applyIntro(cycleRead, halls)

            return model === null ? null : (
              <ApplyIntro model={model} onStart={onStartApplication} />
            )
          })()
        : null}

      {screen.card === "closed" ? (
        <ApplicationsClosed text={applicationsClosedText(cycle)} />
      ) : null}

      {screen.card === "tracker" && application !== null ? (
        <TrackerCard
          card={trackerCard(
            application,
            /*
             * The applicant cycle's close instant, for the SUBMITTED-while-open
             * body alone. `trackerBody` says why that branch's cycle and this
             * read are the same row.
             */
            cycleRead?.cycle?.appCloseAt ?? null
          )}
          onEdit={onEditApplication}
          onRejoin={onRejoinWaitlist}
          onPayDamages={onPayDamages}
          onWithdraw={onWithdraw}
        />
      ) : null}

      {screen.card === "offer" && application !== null ? (
        <OfferCard
          card={offerCard(application, now)}
          onAccept={onAcceptOffer}
          onDecline={onDeclineOffer}
        />
      ) : null}

      {screen.card === "paid" && application !== null ? (
        <AllocationSlip
          card={slipCard(application)}
          rows={roomGridRows(application.roommates, application.emptyBeds)}
          onGiveUpBed={onGiveUpBed}
        />
      ) : null}

      {/*
        THE RESIDENT STATE, which was this file's only one. `acResOn` is the
        status; the residency read is what the cards are made of, so a
        CHECKED_IN application whose residency has not arrived draws no grid
        rather than an empty one.
      */}
      {screen.card === "resident" && residency !== null ? (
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
              /*
               * THE WHOLE ROOM, NOT ONLY ITS OCCUPANTS. The canvas's resident
               * block draws `acSlip.mates` (js:776-779), which is EVERY other
               * bed in the room — an occupant's name, "Offer out" for a
               * reserved bed and "Not yet allocated" for a vacant one. This
               * passed `roommateRows(residency.roommates)`, which maps
               * occupants alone, so a resident in a four-bed room with two
               * empty beds saw two rows where the canvas draws four — and
               * `residency.emptyBeds`, served by MyResidencyController to close
               * exactly this, had no reader.
               */
              roommates={roomGridRows(residency.roommates, residency.emptyBeds)}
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
      ) : null}
    </div>
  )
}

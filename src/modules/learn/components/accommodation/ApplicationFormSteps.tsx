"use client"

import {
  ANY_HALL_LABEL,
  ATTACH_DOCUMENT,
  autoLine,
  claimNeedsDocument,
  claimOptions,
  hallCards,
  HALLS_SUB,
  HALLS_TITLE,
  NOTE_PLACEHOLDER,
  prefLine,
  PRIORITY_TAIL,
  PRIORITY_TITLE,
  REVIEW_TITLE,
  reviewRows,
  ROOMMATE_PLACEHOLDER,
  ROOMMATE_SUB,
  ROOMMATE_TITLE,
  roommateError,
  roomTypeChips,
  RULES_TITLE,
  ruleRows,
  withAnyHall,
  withClaim,
  withDocument,
  withHallToggled,
  withNote,
  withRoommate,
  withRoomType,
  withRule,
  type FormDraft,
} from "@/modules/learn/data/accommodationForm"
import { Chip, Toggle } from "@/modules/learn/components/accommodation/controls"
import type { WireMyCycle, WireMyHall } from "@/services/myAccommodationApi"

/**
 * The five panels of the application form — template:1279-1331.
 *
 * One panel per step, and the shell that switches between them is
 * `ApplicationForm`. Each is pure: the draft and the served reads come in, the
 * drawn panel goes out, and a change hands the whole next draft back. Nothing
 * here fetches and nothing here holds state.
 *
 * EVERY CONTROL THE CANVAS DRAWS AS A `<div onClick>` IS A REAL BUTTON, with
 * the UA chrome reset — the module's settled translation (`controls.tsx`), for
 * the reason given there: a keyboard cannot reach a div.
 */

/** The UA chrome a borderless `<button>` drawn as a row has to lose. */
const RESET = {
  border: 0,
  font: "inherit",
  textAlign: "left" as const,
  cursor: "pointer",
}

/*
 * NO INLINE `outline`, which the canvas's own field style carries on both the
 * note textarea (template:1310) and the roommate input (template:1319).
 *
 * Bundle 65 #8 is product-wide: "Focus: 2px accent outline, 2px offset", and an
 * inline outline beats the stylesheet outright — an `outline: none` left on a
 * field is a control with no focus state at all. This repo stripped all nine of
 * them from the student app and pins the count at zero (`focus-ring.test.ts`),
 * and the resident state's dialogs dropped the same declaration on the same
 * grounds. So it is dropped here too, under the repo's own settled ruling;
 * nothing else about either drawn field changes.
 */

/** The 16px/600 heading each panel opens with (template:1280). */
function StepTitle({ text }: { text: string }) {
  return (
    <div style={{ fontSize: 16, fontWeight: 600, marginTop: 20 }}>{text}</div>
  )
}

/** The 12px `var(--txt3)` line under it (template:1281). */
function StepSub({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
      {children}
    </div>
  )
}

/**
 * Step 0 — rank the halls (template:1279-1294).
 *
 * The catalogue is `/me/halls`: its order, each hall's name, its room type, its
 * fee and the vacancy count on it. The rank, the dimming and the room-type
 * filter are the local draft's.
 */
export function HallsStep({
  halls,
  draft,
  onDraftChange,
}: {
  halls: WireMyHall[]
  draft: FormDraft
  onDraftChange: (next: FormDraft) => void
}) {
  const cards = hallCards(halls, draft)

  return (
    <>
      <StepTitle text={HALLS_TITLE} />
      <StepSub>{HALLS_SUB}</StepSub>

      <div
        style={{
          display: "flex",
          gap: 6,
          flexWrap: "wrap",
          marginTop: 14,
        }}
      >
        {roomTypeChips(halls, draft).map((chip) => (
          <Chip
            key={chip.value}
            label={chip.label}
            selected={chip.selected}
            onSelect={() =>
              onDraftChange(withRoomType(draft, halls, chip.value))
            }
          />
        ))}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))",
          gap: 10,
          marginTop: 12,
        }}
      >
        {cards.map((card) => (
          <button
            key={card.id}
            type="button"
            aria-pressed={card.ranked}
            disabled={!card.selectable}
            onClick={() => onDraftChange(withHallToggled(draft, card.id))}
            style={{
              ...RESET,
              display: "flex",
              gap: 12,
              alignItems: "flex-start",
              background: card.background,
              borderStyle: "solid",
              borderWidth: 1,
              borderColor: card.border,
              borderRadius: 14,
              padding: 14,
              opacity: card.opacity,
              cursor: card.selectable ? "pointer" : "default",
            }}
          >
            <span
              style={{
                width: 26,
                height: 26,
                borderRadius: 999,
                borderStyle: "solid",
                borderWidth: 1.5,
                borderColor: "var(--accent-brd)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 12,
                fontWeight: 700,
                color: "var(--accent)",
                flex: "0 0 26px",
              }}
            >
              {card.rank}
            </span>
            <span style={{ minWidth: 0 }}>
              <span
                style={{
                  display: "block",
                  fontSize: 13.5,
                  fontWeight: 600,
                }}
              >
                {card.name}
              </span>
              {/*
                A hall this cycle has not priced has no drawn meta line at all:
                the sentence is the room type AND the fee, `/me/halls` serves
                `fee: null` rather than ₦0 for it, and half the sentence is
                worse than none of it. See the slice report.
              */}
              {card.meta === null ? null : (
                <span
                  style={{
                    display: "block",
                    fontSize: 11.5,
                    color: "var(--txt3)",
                    marginTop: 2,
                  }}
                >
                  {card.meta}
                </span>
              )}
              <span
                style={{
                  display: "block",
                  fontSize: 11,
                  color: "var(--txt4)",
                  marginTop: 4,
                }}
              >
                {card.vacancy}
              </span>
            </span>
          </button>
        ))}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          marginTop: 16,
        }}
      >
        <Toggle
          on={draft.anyHall}
          label={ANY_HALL_LABEL}
          onToggle={() => onDraftChange(withAnyHall(draft))}
        />
        <div style={{ flex: 1, minWidth: 0, fontSize: 13 }}>
          {ANY_HALL_LABEL}
        </div>
      </div>

      <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 12 }}>
        {prefLine(halls, draft)}
      </div>
    </>
  )
}

/**
 * Step 1 — the priority claim (template:1296-1312).
 *
 * The rows a student may tick are the server's `claimableGroups` crossed with
 * the cycle's own `priorityGroups` switches; their words are the design's and
 * are not served (controller:200-206).
 */
export function PriorityStep({
  cycle,
  level,
  draft,
  onDraftChange,
}: {
  cycle: Pick<WireMyCycle, "claimableGroups" | "priorityGroups">
  /** `student.level`, the caller's own. Null drops the automatic sentence. */
  level: string | null
  draft: FormDraft
  onDraftChange: (next: FormDraft) => void
}) {
  const automatic = autoLine(level)

  return (
    <>
      <StepTitle text={PRIORITY_TITLE} />
      {/*
        The automatic sentence names the student's level in two of its three
        readings, so a record with no level on it drops the sentence and leaves
        the tail — which is true of every cycle. See the slice report.
      */}
      <StepSub>
        {automatic === null ? PRIORITY_TAIL : `${automatic} ${PRIORITY_TAIL}`}
      </StepSub>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 8,
          marginTop: 14,
        }}
      >
        {claimOptions(cycle, draft).map((option) => (
          <button
            key={option.type}
            type="button"
            aria-pressed={option.selected}
            onClick={() => onDraftChange(withClaim(draft, option.type))}
            style={{
              ...RESET,
              display: "flex",
              gap: 12,
              alignItems: "flex-start",
              background: option.background,
              borderStyle: "solid",
              borderWidth: 1,
              borderColor: option.border,
              borderRadius: 12,
              padding: "12px 14px",
            }}
          >
            <span
              style={{
                width: 16,
                height: 16,
                borderRadius: 999,
                borderStyle: "solid",
                borderWidth: 1.5,
                borderColor: "var(--accent-brd)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                marginTop: 1,
                flex: "0 0 16px",
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 999,
                  background: option.dot,
                }}
              />
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 13, fontWeight: 500 }}>
                {option.label}
              </span>
              <span
                style={{
                  display: "block",
                  fontSize: 11.5,
                  color: "var(--txt4)",
                  marginTop: 2,
                }}
              >
                {option.description}
              </span>
            </span>
          </button>
        ))}
      </div>

      {claimNeedsDocument(draft) ? (
        <>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              marginTop: 14,
              flexWrap: "wrap",
            }}
          >
            {/*
              THE FILE GOES NOWHERE AND ONLY ITS NAME IS KEPT. The canvas's own
              handler stores `f.name`, and `claimDocument` is validated as a
              string — there is no upload route in this tree. Lifted as drawn
              and reported.
            */}
            <label
              style={{
                fontSize: 12.5,
                color: "var(--txt2)",
                borderStyle: "solid",
                borderWidth: 1,
                borderColor: "var(--line-strong)",
                borderRadius: 10,
                padding: "9px 14px",
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              {ATTACH_DOCUMENT}
              <input
                type="file"
                onChange={(event) => {
                  const file = event.target.files?.[0]

                  if (file !== undefined) {
                    onDraftChange(withDocument(draft, file.name))
                  }
                }}
                style={{ display: "none" }}
              />
            </label>
            {draft.doc === "" ? null : (
              <span
                style={{
                  fontFamily: "'Geist Mono', monospace",
                  fontSize: 12,
                  color: "var(--accent)",
                }}
              >
                📎 {draft.doc}
              </span>
            )}
          </div>

          <textarea
            value={draft.note}
            onChange={(event) =>
              onDraftChange(withNote(draft, event.target.value))
            }
            rows={2}
            placeholder={NOTE_PLACEHOLDER}
            style={{
              background: "var(--panel)",
              borderStyle: "solid",
              borderWidth: 1,
              borderColor: "var(--line-strong)",
              borderRadius: 10,
              padding: "10px 13px",
              fontSize: 13,
              color: "var(--txt)",
              fontFamily: "Geist, sans-serif",
              width: "100%",
              boxSizing: "border-box",
              marginTop: 10,
              resize: "vertical",
            }}
          />
        </>
      ) : null}
    </>
  )
}

/**
 * Step 2 — the roommate (template:1314-1320).
 *
 * The field uppercases what is typed into it (js:700), which is also what makes
 * the self-check an exact comparison against the student's own matric.
 */
export function RoommateStep({
  draft,
  ownMatric,
  onDraftChange,
}: {
  draft: FormDraft
  /** `student.matric`, for the "that's your own" reading. */
  ownMatric: string | null
  onDraftChange: (next: FormDraft) => void
}) {
  return (
    <>
      <StepTitle text={ROOMMATE_TITLE} />
      <StepSub>{ROOMMATE_SUB}</StepSub>

      <input
        value={draft.mate}
        onChange={(event) =>
          onDraftChange(withRoommate(draft, event.target.value))
        }
        placeholder={ROOMMATE_PLACEHOLDER}
        aria-label={ROOMMATE_TITLE}
        style={{
          background: "var(--panel)",
          borderStyle: "solid",
          borderWidth: 1,
          borderColor: "var(--line-strong)",
          borderRadius: 10,
          padding: "10px 13px",
          fontSize: 13,
          color: "var(--txt)",
          width: 280,
          marginTop: 14,
          // The canvas declares `font-family` twice on this input; the mono one
          // is second and wins.
          fontFamily: "'Geist Mono', monospace",
        }}
      />

      <div style={{ fontSize: 12, color: "var(--neg)", marginTop: 6 }}>
        {roommateError(draft.mate, ownMatric)}
      </div>
    </>
  )
}

/**
 * Step 3 — the four undertakings (template:1322-1326).
 *
 * Two of the four quote the cycle: the hours an offer stands for, and the
 * check-in window.
 */
export function RulesStep({
  cycle,
  draft,
  onDraftChange,
}: {
  cycle: Pick<WireMyCycle, "offerHours" | "checkinFrom" | "checkinTo">
  draft: FormDraft
  onDraftChange: (next: FormDraft) => void
}) {
  return (
    <>
      <StepTitle text={RULES_TITLE} />

      {ruleRows(cycle, draft).map((rule) => (
        <div
          key={rule.key}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "11px 0",
            borderBottom: "1px solid var(--line)",
          }}
        >
          <Toggle
            on={rule.on}
            label={rule.text ?? rule.key}
            onToggle={() => onDraftChange(withRule(draft, rule.key))}
          />
          {/*
            The check-in undertaking names the cycle's window, and both ends of
            it are nullable columns. The row stays drawn and stays tickable when
            the sentence cannot be built — dropping it would leave a form step 3
            can never clear. Reported.
          */}
          <div
            style={{
              flex: 1,
              minWidth: 0,
              fontSize: 13,
              lineHeight: 1.5,
            }}
          >
            {rule.text}
          </div>
        </div>
      ))}
    </>
  )
}

/**
 * Step 4 — the review (template:1328-1331).
 *
 * A row whose value has no drawn reading is dropped rather than printed as a
 * wire value: a claim type no drawn group carries has no name, and the canvas's
 * own `PNAME[F.claim]` prints `undefined` for one.
 */
export function ReviewStep({
  halls,
  draft,
}: {
  halls: WireMyHall[]
  draft: FormDraft
}) {
  return (
    <>
      <StepTitle text={REVIEW_TITLE} />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "170px minmax(0,1fr)",
          gap: "9px 14px",
          marginTop: 14,
          fontSize: 13,
        }}
      >
        {reviewRows(halls, draft).map((row) =>
          row.v === null ? null : (
            <div key={row.k} style={{ display: "contents" }}>
              <div style={{ color: "var(--txt4)" }}>{row.k}</div>
              <div>{row.v}</div>
            </div>
          )
        )}
      </div>
    </>
  )
}

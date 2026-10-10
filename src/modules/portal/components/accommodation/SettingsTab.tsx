"use client"

import {
  AccInput,
  Card,
  CardSub,
  CardTitle,
  ChipRow,
  PrimaryButton,
  Toggle,
} from "@/modules/portal/components/accommodation/parts"
import {
  FEES_SUB,
  FEES_TITLE,
  LEVELS_LABEL,
  METHOD_LABEL,
  OFFER_HOURS_LABEL,
  PRIORITY_SUB,
  SETTINGS_DATES_EDITABLE,
  SETTINGS_FOOTER,
  feeRows,
  levelChips,
  methodChips,
  methodNote,
  offerHoursChips,
  pickMethod,
  pickOfferHours,
  priorityToggles,
  settingsDateFields,
  settingsDirty,
  toggleLevel,
  togglePriority,
  typeFeeAmount,
  type SettingsDraft,
} from "@/modules/portal/data/accommodationSettings"

import type { CycleWithFees } from "@/services/accommodationApi"

/**
 * Accommodation → Cycle & settings (`acTCfg`).
 *
 * THE DRAFT IS BACK, because the read it was waiting for has landed. This tab
 * shipped read-only — `PUT /cycles/{cycle}` requires the whole room-type fee
 * map and nothing served it, so no save this client could assemble would be
 * accepted — and this header said "the day a fee read lands the draft comes
 * back and this link with it". `GET /cycles/{cycle}` now serves `fees`, so the
 * offer window, the method, the levels, the priority groups and the three fee
 * boxes all take changes again, the drawn Discard link appears as soon as one
 * lands, and Save puts the whole cycle to the endpoint.
 *
 * ===================================================================
 * WHAT IS STILL LOCKED, AND WHY — THREE DIFFERENT REASONS
 * ===================================================================
 *  1. THE FOUR DATE BOXES. `SETTINGS_DATES_EDITABLE` is false: they are drawn
 *     as free-text PROSE ("26 Oct – 1 Nov 2026") and the endpoint wants five
 *     instants, with the check-in window split in two. Parsing the prose, or
 *     picking a date widget, are Design's decisions. The save echoes the
 *     server's own instants, so this lock cannot silently rewrite a calendar.
 *  2. THE METHOD CHIPS, on the SERVER'S `methodEditable`, read rather than
 *     recomputed from the phase. The model refuses a `method` change once the
 *     cycle leaves its editable phases and the module answers 409, which the
 *     page's own refusal path says in the server's words.
 *  3. EVERYTHING, for a reader without `accommodation.manage` — see
 *     `canManage` below.
 *
 * "RESET DEMO DATA · CANVAS-ONLY" IS NOT LIFTED — the control says so itself,
 * and it clears a localStorage key that has no counterpart in a tenant's
 * database.
 */
export function SettingsTab({
  cycle,
  draft,
  canManage,
  busy,
  onDraft,
  onDiscard,
  onSave,
}: {
  cycle: CycleWithFees
  draft: SettingsDraft
  /**
   * `accommodation.manage`, which is the permission the save itself requires.
   *
   * Without it every control renders exactly as this whole tab did while the
   * save was blocked — disabled chips and knobs, read-only boxes, no Discard,
   * Save in `btn()`'s refused treatment — because that is the only read-only
   * state this canvas has drawn. A live form over a save that 403s is the one
   * thing worse than a form that says it cannot be saved.
   */
  canManage: boolean
  busy: boolean
  onDraft: (draft: SettingsDraft) => void
  onDiscard: () => void
  onSave: () => void
}) {
  const dirty = settingsDirty(cycle, draft)

  /*
   * `!busy && <the form's own check>`, which is how every dialog footer in
   * this module computes its own `enabled`, and the two drawn treatments
   * follow it: `btn()` draws an unavailable save in `var(--panel)` /
   * `var(--txt4)` (js:477) and the gate beside it is the dirty flag.
   */
  const canSave = !busy && canManage && dirty

  return (
    <>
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
          <Card>
            <CardTitle>Dates</CardTitle>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 12,
                marginTop: 12,
              }}
            >
              {settingsDateFields(cycle).map((field) => (
                <div key={field.key}>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--txt3)",
                      marginBottom: 6,
                    }}
                  >
                    {field.label}
                  </div>
                  <AccInput
                    value={field.value}
                    readOnly={!SETTINGS_DATES_EDITABLE}
                  />
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardTitle>Offers &amp; allocation</CardTitle>
            <div
              style={{
                fontSize: 12,
                color: "var(--txt3)",
                margin: "12px 0 7px",
              }}
            >
              {OFFER_HOURS_LABEL}
            </div>
            <ChipRow
              chips={offerHoursChips(draft)}
              marginTop={0}
              disabled={!canManage}
              onPick={(key) => onDraft(pickOfferHours(draft, key))}
            />
            <div
              style={{
                fontSize: 12,
                color: "var(--txt3)",
                margin: "16px 0 7px",
              }}
            >
              {METHOD_LABEL}
            </div>
            <ChipRow
              chips={methodChips(draft)}
              marginTop={0}
              /*
               * The SERVER'S own lock, and `methodNote` below says which one
               * is on: the method freezes once the allocation has run, and
               * the model refuses the change with a 409 whatever this client
               * draws.
               */
              disabled={!canManage || !cycle.methodEditable}
              onPick={(key) => onDraft(pickMethod(draft, key))}
            />
            <div
              style={{
                fontSize: 11.5,
                color: "var(--txt4)",
                marginTop: 8,
                lineHeight: 1.55,
              }}
            >
              {methodNote(cycle, draft)}
            </div>
            <div
              style={{
                fontSize: 12,
                color: "var(--txt3)",
                margin: "16px 0 7px",
              }}
            >
              {LEVELS_LABEL}
            </div>
            <ChipRow
              chips={levelChips(draft)}
              marginTop={0}
              disabled={!canManage}
              onPick={(key) => onDraft(toggleLevel(draft, key))}
            />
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
            <CardTitle>Priority groups</CardTitle>
            <CardSub>{PRIORITY_SUB}</CardSub>
            {priorityToggles(draft).map((group) => (
              <div
                key={group.type}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "10px 0",
                  borderBottom: "1px solid var(--line)",
                }}
              >
                <Toggle
                  on={group.on}
                  ariaLabel={group.label}
                  disabled={!canManage}
                  onToggle={() => onDraft(togglePriority(draft, group.type))}
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13 }}>{group.label}</div>
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--txt4)",
                      marginTop: 1,
                    }}
                  >
                    {group.desc}
                  </div>
                </div>
              </div>
            ))}
          </Card>

          <Card>
            <CardTitle>{FEES_TITLE}</CardTitle>
            <CardSub>{FEES_SUB}</CardSub>
            {feeRows(draft).map((fee) => (
              <div
                key={fee.roomType}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "9px 0",
                  borderBottom: "1px solid var(--line)",
                }}
              >
                <div style={{ fontSize: 13, flex: 1 }}>{fee.label}</div>
                <span style={{ fontSize: 12, color: "var(--txt4)" }}>₦</span>
                <AccInput
                  value={fee.value}
                  width={120}
                  mono
                  readOnly={!canManage}
                  onChange={(value) =>
                    onDraft(typeFeeAmount(draft, fee.roomType, value))
                  }
                />
              </div>
            ))}
          </Card>
        </div>
      </div>

      <Card>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div
            style={{
              fontSize: 12,
              color: "var(--txt4)",
              flex: 1,
              minWidth: 240,
            }}
          >
            {SETTINGS_FOOTER}
          </div>
          {/*
            DISCARD IS DRAWN ONLY WHEN THE FORM IS DIRTY (`acCfg.dirty`,
            js:477), which is `settingsDirty` and no other predicate.

            ITS CHROME IS THIS MODULE'S OWN SECONDARY-BESIDE-PRIMARY LINK,
            value for value: `AccDialog`'s footer draws Cancel at 13px over
            `var(--txt2)` with `10px 6px` of padding, no border and no
            background, beside a primary in exactly the `btn()` pair the Save
            below uses. REPORTED: the Discard control's own line in the canvas
            is not in this repo to check it against, so the treatment is the
            nearest lifted sibling rather than a verified copy, and wants a
            Design confirmation.
          */}
          {dirty && (
            <button
              type="button"
              onClick={onDiscard}
              style={{
                fontSize: 13,
                color: "var(--txt2)",
                padding: "10px 6px",
                cursor: "pointer",
                background: "transparent",
                border: "none",
                fontFamily: "inherit",
              }}
            >
              Discard
            </button>
          )}
          <PrimaryButton
            disabled={!canSave}
            background={canSave ? "var(--accent)" : "var(--panel)"}
            color={canSave ? "#fff" : "var(--txt4)"}
            onClick={onSave}
          >
            Save settings
          </PrimaryButton>
        </div>
      </Card>
    </>
  )
}

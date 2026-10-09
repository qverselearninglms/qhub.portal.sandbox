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
  priorityToggles,
  saveAvailable,
  settingsDateFields,
  settingsDraft,
} from "@/modules/portal/data/accommodationSettings"

import type { CycleRow } from "@/services/accommodationApi"

/**
 * `ChipRow` requires an `onPick`, and a disabled chip row has nothing to pick.
 *
 * Named rather than written inline at three call sites so that a grep for a
 * handler that does nothing finds one place and this paragraph: the row is
 * `disabled`, so the browser never dispatches the click, and this exists only
 * to satisfy the prop.
 */
const NO_PICK = () => {}

/**
 * Accommodation → Cycle & settings (`acTCfg`).
 *
 * READ-ONLY, AND NOT BY A CHOICE MADE HERE. `PUT /cycles/{cycle}` requires the
 * whole room-type fee map and no read on the module serves it, so no save this
 * client could assemble would be accepted — the argument is on
 * `accommodationSettings.ts`. Every drawn control keeps its drawn place, its
 * drawn chrome and its drawn value; the Save button is drawn in `btn()`'s own
 * refused treatment (`var(--panel)` / `var(--txt4)`, js:477), and nothing is
 * stubbed.
 *
 * ===================================================================
 * WHY THERE IS NO DRAFT HERE ANY MORE
 * ===================================================================
 * This tab used to hold an editable draft: the offer-hours, method, level and
 * priority controls took changes, the drawn Discard link appeared as soon as
 * one landed, and the Save button beside it was refused forever with no
 * sentence anywhere saying why. Worse, the save handler was
 * `() => setDraft(null)` — no endpoint, the draft cleared, indistinguishable
 * from a save that worked.
 *
 * So the draft is gone rather than guarded. The controls read the cycle as the
 * server holds it and are `disabled`, which is the choice this tab ALREADY
 * made twice: the four date inputs are `readOnly` (prose in, five instants
 * wanted) and the method chips are disabled off the server's own
 * `methodEditable`. Nothing dims and nothing moves — a knob's position and a
 * chip's fill ARE the row's data, and dimming them would misreport the cycle.
 *
 * REPORTED, NOT INVENTED: the canvas draws no sentence explaining a settings
 * tab that cannot be saved, and none is written here. Design treatment
 * requested in the slice report.
 *
 * "RESET DEMO DATA · CANVAS-ONLY" IS NOT LIFTED — the control says so itself,
 * and it clears a localStorage key that has no counterpart in a tenant's
 * database.
 */
export function SettingsTab({ cycle }: { cycle: CycleRow }) {
  /*
   * The cycle as the server holds it, which is also the only value any of
   * these controls can show while there is nothing to save it with.
   */
  const draft = settingsDraft(cycle)
  const canSave = saveAvailable()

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
              disabled
              onPick={NO_PICK}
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
               * Disabled for both reasons at once, and `methodNote` below
               * still says which: the server's own `methodEditable` is false
               * once the allocation has run, and nothing in this tab can be
               * saved either way.
               */
              disabled
              onPick={NO_PICK}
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
              disabled
              onPick={NO_PICK}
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
                <Toggle on={group.on} ariaLabel={group.label} disabled />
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
            {feeRows().map((fee) => (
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
                {/* No read serves the cycle's room-type fees, so there is no
                    amount to show and none to send. Reported. */}
                <AccInput value={fee.value} width={120} mono readOnly />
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
            js:477), and nothing in this tab can become dirty, so it is not
            drawn. It is not removed from the lift: `settingsDirty` is still
            the predicate, and the day a fee read lands the draft comes back
            and this link with it.
          */}
          <PrimaryButton
            disabled={!canSave}
            background={canSave ? "var(--accent)" : "var(--panel)"}
            color={canSave ? "#fff" : "var(--txt4)"}
          >
            Save settings
          </PrimaryButton>
        </div>
      </Card>
    </>
  )
}

"use client"

import {
  AccDialog,
  DialogLabel,
} from "@/modules/portal/components/accommodation/AccDialog"
import {
  AccInput,
  ChipRow,
  Toggle,
} from "@/modules/portal/components/accommodation/parts"
import {
  allocationLines,
  allocationMethodNote,
  runAllocationLabel,
  runDialogSub,
  unreviewedWarning,
} from "@/modules/portal/data/accommodationOverview"
import {
  MANUAL_CANDIDATES_EMPTY,
  MANUAL_CANDIDATES_LABEL,
  MANUAL_NO_BED,
  MANUAL_PICK_STUDENT,
  MANUAL_REASON_PLACEHOLDER,
  manualCandidates,
  manualDialogSub,
  manualHallChips,
} from "@/modules/portal/data/accommodationHalls"
import {
  CHECKIN_FOOTNOTE,
  CHECKIN_ID_LABEL,
  CHECKIN_KEY_LABEL,
  CHECKIN_KEY_PLACEHOLDER,
  CHECKIN_NOTES_LABEL,
  CHECKIN_NOTES_PLACEHOLDER,
  CHECKOUT_DAMAGE_LABEL,
  checkInAccepted,
  damageToggles,
  damageTotal,
  damageTotalLine,
} from "@/modules/portal/data/accommodationResidents"
import { repairStaffChips } from "@/modules/portal/data/accommodationMaintenance"
import { reasonAccepted } from "@/modules/portal/data/accommodationApplications"
import { DASH } from "@/modules/portal/data/accommodation"
import { TableSkeleton } from "@/modules/learn/components/TableStates"

import type {
  AllocationSummary,
  ApplicationRow,
  DamagePrice,
  HallWithBeds,
} from "@/services/accommodationApi"

/** The drawn `run` dialog (`acM.run`), 520px. */
export function RunAllocationDialog({
  summary,
  loading,
  offerHours,
  busy,
  onClose,
  onRun,
}: {
  summary: AllocationSummary | undefined
  loading: boolean
  offerHours: number
  busy: boolean
  onClose: () => void
  onRun: () => void
}) {
  const sub = runDialogSub(offerHours)

  if (loading || summary === undefined)
    return (
      <AccDialog
        title="Run the allocation"
        sub={sub}
        width={520}
        onClose={onClose}
      >
        <TableSkeleton columns="minmax(0,1fr)" textColumn={0} />
      </AccDialog>
    )

  const warning = unreviewedWarning(summary)

  return (
    <AccDialog
      title="Run the allocation"
      sub={sub}
      width={520}
      onClose={onClose}
      footer={{
        label: runAllocationLabel(summary),
        onGo: onRun,
        enabled: !busy,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 8,
          marginTop: 16,
        }}
      >
        {allocationLines(summary).map((line) => (
          <div
            key={line.t}
            style={{
              display: "flex",
              alignItems: "baseline",
              gap: 12,
              fontSize: 13,
            }}
          >
            <span
              style={{
                fontFamily: "'Geist Mono', monospace",
                fontSize: 16,
                fontWeight: 600,
                width: 44,
                textAlign: "right",
              }}
            >
              {line.n}
            </span>
            <span style={{ color: "var(--txt2)" }}>{line.t}</span>
          </div>
        ))}
      </div>

      {warning !== "" && (
        <div
          style={{
            background: "var(--warn-bg)",
            border: "1px solid var(--warn)",
            borderRadius: 11,
            padding: "10px 13px",
            fontSize: 12.5,
            marginTop: 14,
            lineHeight: 1.5,
          }}
        >
          {warning}
        </div>
      )}

      <div
        style={{
          fontSize: 11.5,
          color: "var(--txt4)",
          marginTop: 12,
          lineHeight: 1.55,
        }}
      >
        {allocationMethodNote(summary)}
      </div>
    </AccDialog>
  )
}

/**
 * The drawn `manual` dialog (`acM.manual`), 640px.
 *
 * TWO WAYS IN, as drawn. From a bed, the chips are the students waiting for
 * that hall's gender, in waitlist order. From an application, the chips are
 * the halls, each with its vacant count, and the server takes the first
 * vacant bed in the one chosen (`bedId` and `hallId` prohibit each other).
 *
 * The target bed is named only when the caller came in from a bed; entered
 * from an application, the bed is the server's choice and the panel says so
 * with the drawn "{hall} · {n} vacant" chip instead.
 */
export function ManualAllocateDialog({
  fromBed,
  bedLabel,
  gender,
  waitlist,
  halls,
  offerHours,
  selectedApplicationId,
  selectedHallId,
  applicantLabel,
  reason,
  busy,
  onPickApplication,
  onPickHall,
  onReason,
  onClose,
  onSend,
}: {
  fromBed: boolean
  bedLabel: string | null
  gender: string | null
  waitlist: readonly ApplicationRow[]
  halls: readonly HallWithBeds[]
  offerHours: number
  selectedApplicationId: number | null
  selectedHallId: number | null
  /** "{name} · {matric}", or the drawn "Pick a student". */
  applicantLabel: string | null
  reason: string
  busy: boolean
  onPickApplication: (applicationId: number) => void
  onPickHall: (hallId: number) => void
  onReason: (reason: string) => void
  onClose: () => void
  onSend: () => void
}) {
  const candidates = manualCandidates(waitlist, gender, selectedApplicationId)
  const hallChips = manualHallChips(halls, gender, selectedHallId)
  const chosenHall = halls.find((h) => h.id === selectedHallId) ?? null

  /*
   * The drawn target line is a BED LABEL, or the drawn "No vacant bed in this
   * hall". Entered from an application the client cannot name the bed: the
   * endpoint takes `hallId` and chooses the first vacant bed in it, and no
   * read turns a hall into that bed without walking every block and floor.
   * So the label is the canvas's own absent-value dash rather than a third
   * sentence Design never drew. Reported as a design gap.
   */
  const target = fromBed
    ? (bedLabel ?? MANUAL_NO_BED)
    : chosenHall === null || chosenHall.beds.vacant === 0
      ? MANUAL_NO_BED
      : DASH

  const hasTarget = fromBed
    ? bedLabel !== null
    : chosenHall !== null && chosenHall.beds.vacant > 0

  const enabled =
    !busy &&
    selectedApplicationId !== null &&
    hasTarget &&
    reasonAccepted(reason)

  return (
    <AccDialog
      title="Allocate a bed by hand"
      sub={manualDialogSub(offerHours)}
      width={640}
      onClose={onClose}
      footer={{ label: "Send offer", onGo: onSend, enabled }}
    >
      {fromBed && candidates.length > 0 && (
        <>
          <DialogLabel>{MANUAL_CANDIDATES_LABEL}</DialogLabel>
          <ChipRow
            chips={candidates}
            marginTop={0}
            onPick={(key) => onPickApplication(Number(key))}
          />
        </>
      )}
      {fromBed && candidates.length === 0 && (
        <div style={{ fontSize: 12.5, color: "var(--txt4)", marginTop: 14 }}>
          {MANUAL_CANDIDATES_EMPTY}
        </div>
      )}
      {!fromBed && (
        <>
          <DialogLabel>Hall</DialogLabel>
          <ChipRow
            chips={hallChips}
            marginTop={0}
            onPick={(key) => onPickHall(Number(key))}
          />
        </>
      )}

      <div
        style={{
          background: "var(--panel)",
          borderRadius: 12,
          padding: "12px 14px",
          marginTop: 14,
          fontSize: 12.5,
        }}
      >
        <div style={{ color: "var(--txt4)", fontSize: 11.5 }}>Offer</div>
        <div style={{ fontWeight: 500, marginTop: 3 }}>
          {applicantLabel ?? MANUAL_PICK_STUDENT}
        </div>
        <div style={{ color: "var(--txt2)", marginTop: 2 }}>{target}</div>
      </div>

      <div style={{ marginTop: 12 }}>
        <AccInput
          value={reason}
          onChange={onReason}
          placeholder={MANUAL_REASON_PLACEHOLDER}
        />
      </div>
    </AccDialog>
  )
}

/** The drawn `checkin` dialog (`acM.checkin`), 520px. */
export function CheckInDialog({
  title,
  sub,
  receiptLabel,
  form,
  busy,
  onForm,
  onClose,
  onCheckIn,
}: {
  title: string
  sub: string
  receiptLabel: string
  form: {
    idSeen: boolean
    receiptSeen: boolean
    keyNumber: string
    notes: string
  }
  busy: boolean
  onForm: (form: {
    idSeen: boolean
    receiptSeen: boolean
    keyNumber: string
    notes: string
  }) => void
  onClose: () => void
  onCheckIn: () => void
}) {
  return (
    <AccDialog
      title={title}
      sub={sub}
      width={520}
      onClose={onClose}
      footer={{
        label: "Check in",
        onGo: onCheckIn,
        enabled: !busy && checkInAccepted(form),
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          marginTop: 16,
        }}
      >
        <Toggle
          on={form.idSeen}
          label={CHECKIN_ID_LABEL}
          onToggle={() => onForm({ ...form, idSeen: !form.idSeen })}
        />
        <Toggle
          on={form.receiptSeen}
          label={receiptLabel}
          onToggle={() => onForm({ ...form, receiptSeen: !form.receiptSeen })}
        />
      </div>

      <DialogLabel marginTop={14}>{CHECKIN_KEY_LABEL}</DialogLabel>
      <AccInput
        value={form.keyNumber}
        onChange={(keyNumber) => onForm({ ...form, keyNumber })}
        placeholder={CHECKIN_KEY_PLACEHOLDER}
        width={180}
        mono
      />

      <DialogLabel marginTop={14}>{CHECKIN_NOTES_LABEL}</DialogLabel>
      <textarea
        value={form.notes}
        rows={2}
        onChange={(e) => onForm({ ...form, notes: e.target.value })}
        placeholder={CHECKIN_NOTES_PLACEHOLDER}
        style={{
          background: "var(--panel)",
          border: "1px solid var(--line-strong)",
          borderRadius: 10,
          padding: "9px 12px",
          fontSize: 13,
          color: "var(--txt)",
          fontFamily: "Geist, sans-serif",
          // No inline `outline` — see `AccInput`.
          width: "100%",
          boxSizing: "border-box",
          resize: "vertical",
        }}
      />

      <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 8 }}>
        {CHECKIN_FOOTNOTE}
      </div>
    </AccDialog>
  )
}

/** The drawn `checkout` dialog (`acM.checkout`), 520px. */
export function CheckOutDialog({
  title,
  sub,
  prices,
  pricesLoading,
  chosen,
  busy,
  onChosen,
  onClose,
  onCheckOut,
}: {
  title: string
  sub: string
  prices: readonly DamagePrice[]
  pricesLoading: boolean
  chosen: readonly string[]
  busy: boolean
  onChosen: (chosen: string[]) => void
  onClose: () => void
  onCheckOut: () => void
}) {
  const total = damageTotal(prices, chosen)

  return (
    <AccDialog
      title={title}
      sub={sub}
      width={520}
      onClose={onClose}
      footer={{
        label: "Check out & release bed",
        onGo: onCheckOut,
        enabled: !busy && !pricesLoading,
      }}
    >
      <DialogLabel marginTop={16}>{CHECKOUT_DAMAGE_LABEL}</DialogLabel>
      {pricesLoading && (
        <TableSkeleton columns="minmax(0,1fr) 80px" textColumn={0} />
      )}
      {!pricesLoading &&
        damageToggles(prices).map((row) => (
          <div
            key={row.item}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "8px 0",
              borderBottom: "1px solid var(--line)",
            }}
          >
            <Toggle
              on={chosen.includes(row.item)}
              ariaLabel={row.label}
              onToggle={() =>
                onChosen(
                  chosen.includes(row.item)
                    ? chosen.filter((item) => item !== row.item)
                    : [...chosen, row.item]
                )
              }
            />
            <div style={{ fontSize: 13, flex: 1 }}>{row.label}</div>
            <span
              style={{
                fontFamily: "'Geist Mono', monospace",
                fontSize: 11.5,
                color: "var(--txt4)",
              }}
            >
              {row.charge}
            </span>
          </div>
        ))}
      <div style={{ fontSize: 13, fontWeight: 500, marginTop: 12 }}>
        {damageTotalLine(total)}
      </div>
    </AccDialog>
  )
}

/**
 * The drawn one-input dialogs — `block`, `resolve` and `decline`.
 *
 * ONE COMPONENT BECAUSE THE CANVAS DRAWS ONE SHAPE: three `<sc-if>` branches
 * side by side in the same panel, each a single full-width input with its own
 * placeholder, over the shared footer, each gated on the same five-character
 * floor. The differences are the title, the sub, the placeholder, the primary
 * label and — on decline only — the primary's `var(--neg)`.
 */
export function ReasonDialog({
  title,
  sub,
  placeholder,
  label,
  value,
  busy,
  tone,
  onChange,
  onClose,
  onGo,
}: {
  title: string
  sub: string
  placeholder: string
  label: string
  value: string
  busy: boolean
  tone?: "neg"
  onChange: (value: string) => void
  onClose: () => void
  onGo: () => void
}) {
  return (
    <AccDialog
      title={title}
      sub={sub}
      width={520}
      onClose={onClose}
      footer={{
        label,
        onGo,
        enabled: !busy && reasonAccepted(value),
        ...(tone === undefined ? {} : { tone }),
      }}
    >
      <div style={{ marginTop: 16 }}>
        <AccInput value={value} onChange={onChange} placeholder={placeholder} />
      </div>
    </AccDialog>
  )
}

/** The drawn `assign` dialog (`acM.assign`), 520px. */
export function AssignRepairDialog({
  title,
  sub,
  selected,
  busy,
  onSelect,
  onClose,
  onAssign,
}: {
  title: string
  sub: string
  selected: string
  busy: boolean
  onSelect: (staff: string) => void
  onClose: () => void
  onAssign: () => void
}) {
  return (
    <AccDialog
      title={title}
      sub={sub}
      width={520}
      onClose={onClose}
      footer={{ label: "Assign", onGo: onAssign, enabled: !busy }}
    >
      <ChipRow
        chips={repairStaffChips(selected)}
        marginTop={16}
        onPick={onSelect}
      />
    </AccDialog>
  )
}

"use client"

import { useState } from "react"

import {
  REPAIR_CATEGORIES,
  REPAIR_URGENCIES,
  repairIsSendable,
} from "@/modules/learn/data/accommodation"
import type { ReportRepairBody } from "@/services/myAccommodationApi"
import {
  AccommodationDialog,
  DialogFooter,
} from "@/modules/learn/components/accommodation/AccommodationDialog"
import {
  Chip,
  RefusalBox,
  Toggle,
} from "@/modules/learn/components/accommodation/controls"

/*
 * NO INLINE `outline`, which the canvas's own field style carries.
 *
 * Bundle 65 #8 is product-wide: "Focus: 2px accent outline, 2px offset", and
 * an inline outline beats the stylesheet outright — a single `outline: none`
 * left on a field is a control with no focus state at all. This repo stripped
 * all nine of them from the student app and pins the count at zero
 * (`focus-ring.test.ts`). So the declaration is dropped here rather than
 * lifted, under the repo's own settled ruling; nothing else about the drawn
 * field changes.
 */
const FIELD = {
  background: "var(--panel)",
  borderStyle: "solid" as const,
  borderWidth: 1,
  borderColor: "var(--line-strong)",
  borderRadius: 10,
  padding: "10px 13px",
  fontSize: 13,
  color: "var(--txt)",
  fontFamily: "inherit",
  width: "100%",
  boxSizing: "border-box" as const,
  resize: "vertical" as const,
}

const LABEL = {
  fontSize: 12,
  color: "var(--txt3)",
}

/**
 * "Report a repair" (SA, the `acM.maint` branch; js:817-821).
 *
 * The urgency wording is the student's own promise back to them — "within 3
 * days", "within 24h" — and the API holds the same two windows (24 and 72
 * hours on `MaintenanceRequest::DUE_HOURS`), so the drawn chip and the due date
 * the hall office works to cannot disagree.
 *
 * `mayEnter` defaults ON, as the canvas opens it (`enter: true`, js:780).
 */
export function ReportRepairDialog({
  bedLabel,
  refusal,
  sending,
  onSend,
  onClose,
}: {
  /** The sub-line: the resident's own bed, as the office will read it. */
  bedLabel: string
  /** The server's own words, when it refused. Never composed here. */
  refusal: string | null
  sending: boolean
  onSend: (body: ReportRepairBody) => void
  onClose: () => void
}) {
  const [category, setCategory] = useState("")
  const [urgency, setUrgency] = useState<string>(REPAIR_URGENCIES[0].value)
  const [description, setDescription] = useState("")
  const [mayEnter, setMayEnter] = useState(true)

  const sendable = repairIsSendable({ category, description }) && !sending

  return (
    <AccommodationDialog
      title="Report a repair"
      sub={bedLabel}
      label="Report a repair"
      onClose={onClose}
    >
      {refusal === null ? null : <RefusalBox>{refusal}</RefusalBox>}

      <div style={{ ...LABEL, margin: "16px 0 7px" }}>What needs fixing</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {REPAIR_CATEGORIES.map((name) => (
          <Chip
            key={name}
            label={name}
            selected={category === name}
            onSelect={() => setCategory(name)}
          />
        ))}
      </div>

      <div style={{ ...LABEL, margin: "14px 0 7px" }}>How urgent</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {REPAIR_URGENCIES.map((option) => (
          <Chip
            key={option.value}
            label={option.label}
            selected={urgency === option.value}
            onSelect={() => setUrgency(option.value)}
          />
        ))}
      </div>

      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        rows={3}
        placeholder="Describe it — where in the room, since when"
        style={{ ...FIELD, marginTop: 14 }}
      />

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          marginTop: 12,
        }}
      >
        <Toggle
          on={mayEnter}
          label="Staff may enter while I'm out"
          onToggle={() => setMayEnter((on) => !on)}
        />
        <div style={{ flex: 1, minWidth: 0, fontSize: 13 }}>
          Staff may enter while I&apos;m out
        </div>
      </div>

      <DialogFooter
        goLabel="Send to the hall office"
        goEnabled={sendable}
        onCancel={onClose}
        onGo={() =>
          onSend({
            category,
            urgency,
            description: description.trim(),
            mayEnter,
          })
        }
      />
    </AccommodationDialog>
  )
}

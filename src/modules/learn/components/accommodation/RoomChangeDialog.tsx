"use client"

import { useState } from "react"

import {
  SAME_HALL_CHIP,
  roomChangeIsSendable,
} from "@/modules/learn/data/accommodation"
import type { RoomChangeBody } from "@/services/myAccommodationApi"
import {
  AccommodationDialog,
  DialogFooter,
} from "@/modules/learn/components/accommodation/AccommodationDialog"
import {
  Chip,
  RefusalBox,
} from "@/modules/learn/components/accommodation/controls"

/**
 * "Ask for a room change" (SA, the `acM.change` branch; js:823-826).
 *
 * THE "WHERE TO" CHIPS ARE ONE CHIP, and that is a missing read rather than a
 * redrawn control. The canvas offers "Same hall" and then every other hall of
 * the student's gender; `GET /halls` is staff-only and `/me/application`
 * carries hall ids with no names, so there is no catalogue to list. The
 * canvas's own chip builder emits exactly the "Same hall" chip when that list
 * is empty — this is that case, not a variant of a longer set. A student-
 * readable hall list is asked for in the slice report.
 *
 * A null `preferredHallId` is what "same hall" means to the service, which
 * reads it as "no preferred hall" rather than resolving it to the current one.
 */
export function RoomChangeDialog({
  refusal,
  sending,
  onSend,
  onClose,
}: {
  refusal: string | null
  sending: boolean
  onSend: (body: RoomChangeBody) => void
  onClose: () => void
}) {
  const [reason, setReason] = useState("")

  const sendable = roomChangeIsSendable({ reason }) && !sending

  return (
    <AccommodationDialog
      title="Ask for a room change"
      sub="The hall office approves it when a bed is free, or tells you why not."
      label="Ask for a room change"
      onClose={onClose}
    >
      {refusal === null ? null : <RefusalBox>{refusal}</RefusalBox>}

      {/*
        No inline `outline`: bundle 65 #8 is product-wide and an inline one
        beats the sheet, so the canvas's `outline:none` is dropped under this
        repo's own settled ruling. See ReportRepairDialog for the full note.
      */}
      <textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={3}
        placeholder="Why you need to move"
        style={{
          background: "var(--panel)",
          borderStyle: "solid",
          borderWidth: 1,
          borderColor: "var(--line-strong)",
          borderRadius: 10,
          padding: "10px 13px",
          fontSize: 13,
          color: "var(--txt)",
          fontFamily: "inherit",
          width: "100%",
          boxSizing: "border-box",
          marginTop: 16,
          resize: "vertical",
        }}
      />

      <div style={{ fontSize: 12, color: "var(--txt3)", margin: "14px 0 7px" }}>
        Where to
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <Chip
          label={SAME_HALL_CHIP.label}
          selected
          onSelect={() => undefined}
        />
      </div>

      <DialogFooter
        goLabel="Send request"
        goEnabled={sendable}
        onCancel={onClose}
        onGo={() =>
          onSend({
            reason: reason.trim(),
            preferredHallId: SAME_HALL_CHIP.id,
          })
        }
      />
    </AccommodationDialog>
  )
}

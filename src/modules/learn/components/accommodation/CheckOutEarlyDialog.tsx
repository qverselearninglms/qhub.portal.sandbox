"use client"

import { useState } from "react"

import { checkOutIsSendable } from "@/modules/learn/data/accommodation"
import type { CheckOutBody } from "@/services/myAccommodationApi"
import {
  AccommodationDialog,
  DialogFooter,
} from "@/modules/learn/components/accommodation/AccommodationDialog"
import { RefusalBox } from "@/modules/learn/components/accommodation/controls"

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
}

/**
 * "Check out early" (SA, the `acM.checkout` branch; js:827-830).
 *
 * THE DAY IS A FREE-TEXT FIELD, as drawn: the placeholder is "Date you're
 * leaving — e.g. 30 Nov 2026" and the canvas's floor on it is four characters.
 * `RequestCheckOutRequest` validates `leavingOn` as a date, so a string it
 * cannot read is refused by the server and the refusal is shown in the box
 * above — which is the honest arrangement while the drawn control is a text
 * field. Substituting a date picker would be a visual decision; it is asked
 * for in the slice report instead.
 */
export function CheckOutEarlyDialog({
  refusal,
  sending,
  onSend,
  onClose,
}: {
  refusal: string | null
  sending: boolean
  onSend: (body: CheckOutBody) => void
  onClose: () => void
}) {
  const [leavingOn, setLeavingOn] = useState("")
  const [reason, setReason] = useState("")

  const sendable = checkOutIsSendable({ reason, leavingOn }) && !sending

  return (
    <AccommodationDialog
      title="Check out early"
      sub="The hall office inspects the room with you before you hand back the key. There's no refund after check-in."
      label="Check out early"
      onClose={onClose}
    >
      {refusal === null ? null : <RefusalBox>{refusal}</RefusalBox>}

      <input
        value={leavingOn}
        onChange={(e) => setLeavingOn(e.target.value)}
        placeholder="Date you're leaving — e.g. 30 Nov 2026"
        style={{ ...FIELD, marginTop: 16 }}
      />

      <textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={2}
        placeholder="Reason"
        style={{ ...FIELD, marginTop: 10, resize: "vertical" }}
      />

      <DialogFooter
        goLabel="Request check-out"
        goEnabled={sendable}
        onCancel={onClose}
        onGo={() =>
          onSend({ reason: reason.trim(), leavingOn: leavingOn.trim() })
        }
      />
    </AccommodationDialog>
  )
}

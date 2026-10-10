"use client"

import { DECLINE_DIALOG } from "@/modules/learn/data/accommodationOffer"
import {
  AccommodationDialog,
  DialogFooter,
} from "@/modules/learn/components/accommodation/AccommodationDialog"
import { RefusalBox } from "@/modules/learn/components/accommodation/controls"

/**
 * "Decline your offer?" (js:845-846).
 *
 * NO FIELD IN IT, as drawn: the canvas's decline branch sets a title, a sub, a
 * label and the `var(--neg)` fill and nothing else, so there is nothing for the
 * student to fill in and the primary is live the moment the dialog opens. The
 * sub says the thing that makes this irreversible — the bed goes to the next
 * student straight away, and there is no applying again this cycle — which is
 * why the drawn scrim does not dismiss it.
 */
export function DeclineOfferDialog({
  refusal,
  sending,
  onDecline,
  onClose,
}: {
  /** The server's own words when `POST /me/offer/decline` refuses. */
  refusal: string | null
  sending: boolean
  onDecline: () => void
  onClose: () => void
}) {
  return (
    <AccommodationDialog
      title={DECLINE_DIALOG.title}
      sub={DECLINE_DIALOG.sub}
      label={DECLINE_DIALOG.title}
      onClose={onClose}
    >
      {refusal === null ? null : <RefusalBox>{refusal}</RefusalBox>}

      <DialogFooter
        goLabel={DECLINE_DIALOG.goLabel}
        goEnabled={!sending}
        goBackground={DECLINE_DIALOG.goBackground}
        onCancel={onClose}
        onGo={onDecline}
      />
    </AccommodationDialog>
  )
}

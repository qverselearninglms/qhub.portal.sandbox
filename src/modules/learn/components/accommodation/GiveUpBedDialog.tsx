"use client"

import type { GiveUpBedCopy } from "@/modules/learn/data/accommodationSlip"
import {
  AccommodationDialog,
  DialogFooter,
} from "@/modules/learn/components/accommodation/AccommodationDialog"
import { RefusalBox } from "@/modules/learn/components/accommodation/controls"

/**
 * "Give up your bed?" (js:849-852).
 *
 * THE FIGURE IS IN THREE PLACES AND IS ONE NUMBER: the sub says what comes
 * back and at what percentage, the primary repeats it in its own label, and the
 * bell repeats it again afterwards. All three come from `giveUpBedCopy()`, off
 * the cycle's served `refundPercent` and the application's `paidAmountMinor`,
 * so they cannot disagree with each other. The figure shown AFTER the act is
 * the one `POST /me/bed/give-up` returns in its own response.
 *
 * NO FIGURE, NO DIALOG. `giveUpBedCopy` answers nulls when the cycle or the
 * paid amount is missing, and a dialog whose whole content is "you get {blank}
 * back" is the hole this lift is forbidden to draw. In the PAID state that
 * cannot arise — the amount is written at payment and the cycle is the
 * application's own — so this is a defensive branch rather than a drawn state,
 * and it withholds rather than guesses.
 */
export function GiveUpBedDialog({
  copy,
  refusal,
  sending,
  onGiveUp,
  onClose,
}: {
  copy: GiveUpBedCopy
  /** The server's own words when `POST /me/bed/give-up` refuses. */
  refusal: string | null
  sending: boolean
  onGiveUp: () => void
  onClose: () => void
}) {
  if (copy.sub === null || copy.goLabel === null) return null

  return (
    <AccommodationDialog
      title={copy.title}
      sub={copy.sub}
      label={copy.title}
      onClose={onClose}
    >
      {refusal === null ? null : <RefusalBox>{refusal}</RefusalBox>}

      <DialogFooter
        goLabel={copy.goLabel}
        goEnabled={!sending}
        goBackground={copy.goBackground}
        onCancel={onClose}
        onGo={onGiveUp}
      />
    </AccommodationDialog>
  )
}

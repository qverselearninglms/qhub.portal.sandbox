"use client"

import {
  WITHDRAW_DIALOG_GO_LABEL,
  WITHDRAW_DIALOG_TITLE,
} from "@/modules/learn/data/accommodationTracker"
import {
  AccommodationDialog,
  DialogFooter,
} from "@/modules/learn/components/accommodation/AccommodationDialog"
import { RefusalBox } from "@/modules/learn/components/accommodation/controls"

/**
 * "Withdraw your application?" (js:847-848).
 *
 * THE SUB IS THE CALLER'S, from `withdrawDialogSub(status, phase)`, because it
 * branches three ways and one of the three is not servable — "You can apply
 * again until {appClose}" reads a date that is not on `application.cycle`. Null
 * draws no sub, which is `AccommodationDialog`'s own behaviour for a dialog
 * that has none, and the gap is reported rather than filled from the other
 * cycle read.
 *
 * NOT PHASE-GATED, deliberately: withdrawing is legal after applications close
 * and only re-applying is not, which is why the closed reading of the sub says
 * so instead of the control disappearing.
 */
export function WithdrawApplicationDialog({
  sub,
  refusal,
  sending,
  onWithdraw,
  onClose,
}: {
  sub: string | null
  /** The server's own words when `POST /me/application/withdraw` refuses. */
  refusal: string | null
  sending: boolean
  onWithdraw: () => void
  onClose: () => void
}) {
  return (
    <AccommodationDialog
      title={WITHDRAW_DIALOG_TITLE}
      {...(sub === null ? {} : { sub })}
      label={WITHDRAW_DIALOG_TITLE}
      onClose={onClose}
    >
      {refusal === null ? null : <RefusalBox>{refusal}</RefusalBox>}

      <DialogFooter
        goLabel={WITHDRAW_DIALOG_GO_LABEL}
        goEnabled={!sending}
        goBackground="var(--neg)"
        onCancel={onClose}
        onGo={onWithdraw}
      />
    </AccommodationDialog>
  )
}

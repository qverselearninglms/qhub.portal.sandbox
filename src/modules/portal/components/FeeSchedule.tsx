"use client"

import {
  FEE_AMOUNT_PLACEHOLDER,
  FEE_CANCEL,
  FEE_SAVE,
  FEE_SCHEDULE_FOOTER,
  FEE_SCHEDULE_PERMISSION,
  FEE_SCHEDULE_READ_FAILED,
  FEE_SCHEDULE_SUB,
  closeEditor,
  feeSetNotice,
  groupLabel,
  openEditor,
  owesReadFailure,
  saveRequest,
  toScheduleCard,
  typeDraft,
  type FeeEditor,
  type FeeSaveRequest,
  type ScheduleCard,
  type ScheduleFeeRow,
} from "@/modules/portal/data/feeSchedule"
import {
  scopedDraftKey,
  takeScopedSessionDraft,
  useSessionDraft,
} from "@/lib/session/drafts"
import { useDelayed } from "@/modules/portal/useDelayed"
import {
  feeScheduleApi,
  feeScheduleKeys,
  feeScheduleQueryOptions,
} from "@/services/feeScheduleApi"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"

/**
 * Billing → "Fee schedule · {session}", the first card in the column
 * (bundle 68, README:1574-1585; drawn at IP:1360-1394).
 *
 * What this institution charges, one group per programme type, because a fee
 * belongs to a KIND of programme: "a PGD student is never charged a degree
 * fee". A fee nobody has priced says so in warn rather than showing a figure,
 * and it is that gap the charge path refuses on (FEE_NOT_CONFIGURED, bundle
 * 67 ruling 12) — the card is where a bursar finds out why.
 *
 * Setting an amount changes the fee type and nothing else: "Changing a fee
 * never touches invoices already issued — it applies from the next charge."
 * The card re-reads itself afterwards rather than patching the row it sent,
 * because the row that comes back may be a new one — an institution-wide fee
 * edited from one group's card is split so the other types keep their price
 * (FeeScheduleService::copyFor).
 *
 * Nothing crosses to the Billing card below it: student fees are the
 * institution's own money, and what Qverse invoices the institution is a
 * different ledger.
 */

/** IP:1373 — name · mono amount · when charged · the control. */
const GRID = "minmax(0,1.6fr) 150px 130px auto"

export function FeeSchedule({
  canManage = false,
  onNotice,
  onRefused,
}: {
  /**
   * Whether this account holds fees.manage — the permission the write is
   * gated on, and NOT the one the read is.
   *
   * README:1633, "No dead controls — everything clickable does something
   * real": reading what an institution charges and deciding it are two
   * permissions, and an account holding only the first would otherwise be
   * offered an Edit on every row that answers 403 on Save. The schedule
   * itself still reads, which is the whole of what that account came for.
   *
   * False by default, so a caller that has not said withholds rather than
   * offers.
   */
  canManage?: boolean
  /** The bell line a set writes (IP:3242-3243). */
  onNotice?: (text: string) => void
  /**
   * A refusal or a failure, said in the server's own words where it gave any
   * — the page's own `withServerReason`. A set is refused with the permission
   * it takes (PERMISSION_DENIED · fees.manage) or with what was wrong about
   * the amount, and either is worth more than a generic line; a READ that
   * failed comes through here too, because a card that drew nothing and said
   * nothing would read as an institution that has priced nothing.
   */
  onRefused?: (error: unknown, fallback: string) => void
}) {
  const client = useQueryClient()
  const query = useQuery(feeScheduleQueryOptions.list())
  const card = toScheduleCard(query)
  const [editor, setEditor] = useState<FeeEditor>(null)

  /**
   * An amount half-typed when the session went, under the canvas's own key
   * (`fsDraft`, IP:3308-3312) and the fee it was typed against.
   *
   * Reopened rather than merely remembered, which takes an effect: the fee's
   * row carries the programme type the save is addressed to, and the row only
   * exists once the schedule has been read. Taken in the initialiser so the
   * claim happens on this card's first render — whichever render finally has
   * rows is then the one that opens the editor — and `takeScopedSessionDraft`
   * clears it as it reads, so a later remount opens nothing.
   */
  const [kept, setKept] = useState(() =>
    takeScopedSessionDraft("portal", "fsDraft")
  )

  useEffect(() => {
    // `canManage` as well, and not only because the editor would be useless
    // without it: the row that carries this draft was opened by somebody who
    // held fees.manage, and the account signing in now on the same machine need
    // not. Restoring it would hand them an open amount field the save endpoint
    // refuses — the card's own Edit is gated on exactly this.
    if (kept === null || !canManage || card.groups === null) return

    const row = card.groups
      .flatMap((group) => group.fees)
      .find((fee) => String(fee.id) === kept.scope)
    if (row === undefined) return

    // The row's own amount first, then the digits that were being typed over
    // it — so the editor opens exactly as it was left, not as the fee stands.
    setEditor(typeDraft(openEditor(row), kept.value))
    // And SPENT, so this can happen once however many times the rows come and
    // go. The dependency below is only "are there rows", and there being rows is
    // not a one-way door: `toScheduleCard` reports `groups: null` for a failed
    // READ, and React Query keeps a query in error with its old data cached —
    // so a background refetch that 500s and then succeeds flips it null and back
    // again. Without this the effect fires a second time and resets the amount
    // the bursar has been typing since the restore, silently, back to the digits
    // the last session left. It would also reopen an editor they had cancelled.
    setKept(null)
    // Once the rows arrive, therefore — not once per read of the schedule.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.groups !== null])

  // What the warning promises: "open drafts are kept on this device". Scoped to
  // the fee, because an amount restored onto the wrong fee is a price nobody
  // set.
  useSessionDraft(
    "portal",
    scopedDraftKey("fsDraft", editor?.feeId ?? ""),
    editor?.draft ?? ""
  )

  /**
   * A schedule that could not be READ says so.
   *
   * The card draws no rows on a failure, and there is no drawn empty sentence
   * here to suppress, so a 500 and an institution with no fees priced are the
   * same picture — the conclusion this surface exists to stop anybody drawing
   * by accident. The held queue one card down owes the same line for the same
   * reason (page.tsx:1541-1561), through this same channel, in the server's
   * own words.
   *
   * A refusal is NOT routed here: the card names it on its own face.
   */
  useEffect(() => {
    if (!owesReadFailure(card)) return

    onRefused?.(query.error, FEE_SCHEDULE_READ_FAILED)
    // Owed once per failed read, not once per render: the error object is a
    // new identity on every retry and would queue a line each time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.failed])

  const save = useMutation({
    mutationFn: (request: FeeSaveRequest) => feeScheduleApi.setAmount(request),
    onSuccess: (answer) => {
      const notice = feeSetNotice(
        groupLabel(card.groups, answer.typeKey),
        answer.fee
      )

      if (notice !== null) onNotice?.(notice)

      setEditor(closeEditor())
      void client.invalidateQueries({ queryKey: feeScheduleKeys.all })
    },
    onError: (error) => onRefused?.(error, "That fee could not be saved."),
  })

  return (
    <FeeScheduleCard
      card={card}
      editor={editor}
      canManage={canManage}
      busy={save.isPending}
      onEdit={(row) => setEditor(openEditor(row))}
      onDraft={(text) => setEditor((open) => typeDraft(open, text))}
      onCancel={() => setEditor(closeEditor())}
      onSave={() => {
        const request = saveRequest(editor)

        // IP:3242's own guard: an unfinished field asks for nothing. The
        // editor stays open on it rather than closing on a change nobody
        // made.
        if (request === null) return

        save.mutate(request)
      }}
    />
  )
}

/**
 * The card itself, given what to draw.
 *
 * Split from the read above it for the reason the picker beside it is: what
 * this draws is money, and it is worth being able to put a schedule in front
 * of it without a server.
 */
export function FeeScheduleCard({
  card,
  editor = null,
  canManage = false,
  busy = false,
  onEdit,
  onDraft,
  onSave,
  onCancel,
}: {
  card: ScheduleCard
  editor?: FeeEditor
  /** fees.manage: without it the rows read and none of them is editable. */
  canManage?: boolean
  /** True while a set is with the server: the editor's controls mute. */
  busy?: boolean
  onEdit?: (row: ScheduleFeeRow) => void
  onDraft?: (text: string) => void
  onSave?: () => void
  onCancel?: () => void
}) {
  const slow = useDelayed(card.loading)

  return (
    <div
      style={{
        background: "var(--card)",
        borderRadius: 20,
        padding: "18px 22px",
        boxShadow: "var(--shadow-card)",
      }}
    >
      <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>{card.title}</div>
        <div style={{ fontSize: 11.5, color: "var(--txt4)" }}>
          {FEE_SCHEDULE_SUB}
        </div>
      </div>

      {/* A reader who may not make this read is told why, rather than shown
          a schedule with nothing on it — an empty card here reads as an
          institution that has priced nothing, which is the one conclusion
          this surface exists to stop anybody drawing by accident.

          The server's own sentence, because this endpoint refuses for TWO
          reasons: a self-scoped caller first and a missing fees.read second
          (AuthorizesFee.php:43-45). Naming the permission for both would tell
          an account that holds it that it does not. The lifted treatment —
          the portal's own, shipped for exactly this case
          (Results.tsx:215-218) — is what a refusal with no words falls back
          to. */}
      {card.refused && (
        <div
          style={{
            padding: "22px 4px",
            fontSize: 13,
            color: "var(--txt4)",
            textAlign: "center",
          }}
        >
          {card.refusedWords ?? (
            <>
              Missing permission:{" "}
              <span className="portal-mono" style={{ fontSize: 12 }}>
                {FEE_SCHEDULE_PERMISSION}
              </span>
            </>
          )}
        </div>
      )}

      {/* Bundle 33's loading rule, as the card above it applies it: nothing
          at all under ~400ms, and the word only for a read slower than that.
          A read that FAILED draws no rows here and is not silent: the
          container hands the page the server's own words for the bell (the
          effect above), so the card never claims an empty schedule by saying
          nothing at all. */}
      {slow && (
        <div
          style={{
            fontSize: 12.5,
            color: "var(--txt4)",
            padding: "14px 0 4px",
          }}
        >
          Loading…
        </div>
      )}

      {(card.groups ?? []).map((group) => (
        <div key={group.typeKey} style={{ marginTop: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 600 }}>{group.type}</div>
            <div style={{ fontSize: 11, color: "var(--txt4)" }}>
              {group.meta}
            </div>
          </div>

          {group.fees.map((row) => {
            // The fee AND the group it is drawn in. A fee id is not unique
            // across this card: an institution-wide row (program_category
            // null) is emitted into EVERY group carrying the same id
            // (FeeScheduleController.php:287-320), which on a tenant alive
            // today is every row there is (FeeScheduleService.php:56-58).
            // Keyed on the id alone, one Edit opens a writable editor on
            // every group's copy of that fee, all bound to one draft, while
            // Save writes the group the Edit was first pressed in — a bursar
            // typing into the copy under another programme type re-prices the
            // wrong one. The canvas keys on `f.id` because ITS ids are unique
            // per group ("dg-acc" · "pgd-acc", IP:3217-3227); the pair is
            // that same identity in the shape the server actually sends.
            const editing =
              editor !== null &&
              editor.feeId === row.id &&
              editor.typeKey === group.typeKey

            return (
              <div
                key={`${group.typeKey}-${row.id}`}
                style={{
                  display: "grid",
                  gridTemplateColumns: GRID,
                  columnGap: 14,
                  alignItems: "center",
                  padding: "8px 0",
                  borderBottom: "1px solid var(--line)",
                  fontSize: 12.5,
                }}
              >
                <div
                  style={row.isActive ? undefined : { color: "var(--txt4)" }}
                >
                  {row.name}
                </div>
                {/* IP:1375 / IP:3234 — warn is the whole statement for a fee
                    nobody has priced, and the cell carries the sentence
                    rather than a figure.

                    A DEACTIVATED fee keeps its exact amount and loses the
                    live colour. The canvas binds this cell's colour per row
                    (`{{ f.amtColor }}`, IP:1375) and gives no state for
                    `isActive`; muting to the card's own --txt4 — the token
                    the meta, the when column and the footer already use —
                    adds nothing that is not drawn here, where drawing the row
                    in --txt would assert a price this institution will not
                    charge. The amount is still the reader's only explanation
                    for why a charge under that name refuses
                    (FeeScheduleController.php:274-277), so it is never
                    hidden. */}
                <div
                  className="portal-mono"
                  style={{
                    fontSize: 12,
                    color: row.unset
                      ? "var(--warn)"
                      : row.isActive
                        ? "var(--txt)"
                        : "var(--txt4)",
                  }}
                >
                  {row.amount}
                </div>
                <div style={{ fontSize: 11, color: "var(--txt4)" }}>
                  {row.when}
                </div>
                {/* The control, and nothing at all where it would be dead:
                    the cell keeps its column so the rows stay aligned
                    (IP:1373's fourth track), and a reader who may not price
                    this fee is left the price and the gap, which is what
                    they came to read. */}
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  {canManage && editing ? (
                    <div
                      style={{ display: "flex", alignItems: "center", gap: 8 }}
                    >
                      <input
                        value={editor.draft}
                        onChange={(e) => onDraft?.(e.target.value)}
                        placeholder={FEE_AMOUNT_PLACEHOLDER}
                        aria-label={`${row.name} amount for ${group.type}`}
                        className="portal-mono"
                        style={{
                          width: 110,
                          background: "var(--panel)",
                          border: "1px solid var(--line-strong)",
                          borderRadius: 8,
                          padding: "6px 10px",
                          fontSize: 12,
                          color: "var(--txt)",
                          // No inline `outline`: the ruled ring — "2px accent
                          // outline, 2px offset" (bundle 65 ruling #8,
                          // README:1418-1419) — is a stylesheet rule in
                          // portal-tokens.css, and an inline outline beats it
                          // outright.
                        }}
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onSave?.()}
                        style={{
                          fontSize: 11.5,
                          fontWeight: 500,
                          color: "#fff",
                          background: busy
                            ? "var(--line-strong)"
                            : "var(--accent)",
                          border: "none",
                          borderRadius: 8,
                          padding: "6px 12px",
                          cursor: busy ? "default" : "pointer",
                          fontFamily: "inherit",
                        }}
                      >
                        {FEE_SAVE}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onCancel?.()}
                        style={{
                          fontSize: 11.5,
                          color: "var(--txt4)",
                          background: "transparent",
                          border: "none",
                          cursor: busy ? "default" : "pointer",
                          padding: "6px 4px",
                          fontFamily: "inherit",
                        }}
                      >
                        {FEE_CANCEL}
                      </button>
                    </div>
                  ) : canManage ? (
                    <button
                      type="button"
                      onClick={() => onEdit?.(row)}
                      style={{
                        fontSize: 11.5,
                        fontWeight: 500,
                        color: "var(--accent)",
                        background: "transparent",
                        border: "1px solid var(--accent-brd)",
                        borderRadius: 8,
                        padding: "6px 12px",
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                        fontFamily: "inherit",
                      }}
                    >
                      {row.editLabel}
                    </button>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      ))}

      <div
        style={{
          fontSize: 11,
          color: "var(--txt4)",
          marginTop: 12,
          lineHeight: 1.6,
        }}
      >
        {FEE_SCHEDULE_FOOTER}
      </div>
    </div>
  )
}

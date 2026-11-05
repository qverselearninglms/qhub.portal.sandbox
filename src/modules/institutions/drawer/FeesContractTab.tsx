"use client"

import { useEffect, useMemo, useRef, useState } from "react"

import { serverWords } from "@/lib/api-error"
import { dayYearTimeWat } from "@/lib/datetime"
import { DrawerPaneHeader } from "@/modules/institutions/drawer/DrawerPaneHeader"
import {
  FEES_CONTRACT_PANE_PURPOSE,
  FEES_CONTRACT_PANE_TITLE,
} from "@/modules/institutions/drawer/pane-signposts"
import {
  useAddContractFee,
  useFeeContract,
  usePublishContract,
  useRemoveContractFee,
  useSaveContractDraft,
  useSetFeeActive,
} from "@/modules/institutions/hooks/use-fee-contract"
import {
  drawChecklist,
  nothingToFix,
  type DrawnCheck,
} from "@/modules/institutions/drawer/feeContractChecks"
import {
  NO_FEES_YET,
  REMOVE_FEE_CONFIRM_MS,
  REMOVE_FEE_CONFIRM_VERB,
  removeFeeConfirm,
  removedFeeNotice,
} from "@/modules/institutions/drawer/feeContractStatus"
import { FeeEditor } from "@/modules/institutions/drawer/FeeEditor"
import { amountRangeText } from "@/modules/institutions/drawer/feeContractMoney"
import {
  isScoped,
  scopeLabel,
} from "@/modules/institutions/drawer/feeContractScope"
import {
  feeContractStatus,
  publishLabel,
  publishState,
  versionRow,
} from "@/modules/institutions/drawer/feeContractStatus"
import type {
  WireContractFee,
  WireFeeContract,
} from "@/modules/institutions/services/feeContract"

/**
 * THE DRAWER'S FEES & CONTRACT TAB.
 *
 * Lifted from `Fee Contract Setup.dc.html` — the header (:49-58), the fee
 * list (:73-96), the Versions card (:98-104) and "Before publishing"
 * (:314-321). The per-fee editor (its §0–§7) is the next slice; this is the
 * contract as a whole: what is on it, what has been published, and what stops
 * a publish.
 *
 * WHO EDITS IT. Qverse's onboarding staff, holding `contracts.manage` — B93
 * ruling 9, and the user's ruling of 2026-10-24 that supersedes B106's
 * look-only reading of this pane. The school does not: the tenant-host fee
 * endpoints refuse every write to Qverse-owned revenue with "raise a ticket
 * on Support", and this surface is what answers that ticket.
 *
 * ===================================================================
 * TWO THINGS THE CANVAS DRAWS THAT THIS DELIBERATELY DOES NOT
 * ===================================================================
 *  - "EFFECTIVE FROM THE 2026/2027 SESSION" (:583). Hardcoded in the canvas,
 *    and `fee_contracts` holds only `id`, `draft_saved_at` and timestamps —
 *    there is no fact behind it. Printing a session the contract does not
 *    record would be inventing a term, on the one surface where a term is the
 *    whole point. Deferred pending a ruling on where the session comes from;
 *    the rest of the line ships.
 *  - THE PREVIEW COLUMN. Its sample students are three hardcoded fictional
 *    profiles (:357-361) with no production source, and whether it ships at
 *    all is unspecified. Filed rather than guessed at.
 */

const CARD: React.CSSProperties = {
  background: "var(--card)",
  borderRadius: 18,
  boxShadow: "var(--shadow-card)",
  padding: 16,
}

const TONE_STYLE: Record<string, { color: string; background: string }> = {
  draft: { color: "var(--txt3)", background: "var(--panel)" },
  unpublished: { color: "var(--warn)", background: "var(--warn-bg)" },
  published: { color: "var(--accent)", background: "var(--accent-soft)" },
}

const MARK_TONE: Record<DrawnCheck["severity"], string> = {
  block: "var(--neg)",
  warn: "var(--warn)",
  inform: "var(--txt3)",
}

/**
 * The tag on a fee row — whose money it is, or OFF.
 *
 * `tagOf` (:407): Qverse revenue, a split, or the school's. A row that is not
 * collected reads OFF whatever it is owned by, because the ownership of a fee
 * nobody is charged is not what the operator is scanning for.
 */
function feeTag(
  fee: WireContractFee,
  short: string
): { text: string; color: string; background: string } {
  if (!fee.isActive) {
    return { text: "OFF", color: "var(--txt3)", background: "var(--panel)" }
  }

  if (fee.revenueOwner === "QVERSE") {
    return {
      text: "QVERSE",
      color: "var(--accent)",
      background: "var(--accent-soft)",
    }
  }

  if (fee.revenueOwner === "SPLIT") {
    return { text: "SPLIT", color: "var(--warn)", background: "var(--warn-bg)" }
  }

  return {
    text: short.toUpperCase(),
    color: "var(--series2)",
    background: "var(--warn-bg)",
  }
}

export function FeesContractTab({
  tenantId,
  school,
  short,
}: {
  tenantId: number
  school: string
  /** The school's short name, as the canvas's copy uses it throughout. */
  short: string
}) {
  const { data, isLoading, error } = useFeeContract(tenantId)

  /*
   * WHICH ROW THE EDITOR IS SHOWING, by fee id and not by index. A write
   * refetches the whole card — the checklist and the pill turn on the SET of
   * fees, not one of them — and an index would then point at whichever row
   * had moved into that position, so an operator editing the second fee would
   * find themselves editing a different one after a save.
   */
  const [selected, setSelected] = useState<number | null>(null)
  const saveDraft = useSaveContractDraft(tenantId)
  const publish = usePublishContract(tenantId)

  const checks = useMemo(
    () => (data ? drawChecklist(data.checklist, short) : []),
    [data, short]
  )

  if (isLoading) {
    return <Muted>Loading this institution&apos;s fee contract…</Muted>
  }

  if (error || !data) {
    /*
     * The server's own sentence where it sent one, and a fallback only here —
     * a failed READ has no drawn copy and "something went wrong" with no
     * words at all tells the operator nothing. Every REFUSAL below renders
     * verbatim with no fallback, because those sentences are composed for the
     * operator and a client sentence over them would be authored copy.
     */
    return (
      <Muted>{serverWords(error) ?? "That contract could not be read."}</Muted>
    )
  }

  /*
   * Resolved from the CARD on each render rather than copied into state, so
   * the row in the editor is always the row the server last answered. A copy
   * in state goes stale the moment a write refetches, and the editor would be
   * showing terms that had already changed.
   */
  const selectedFee =
    data.live.fees.find((fee) => fee.feeTypeId === selected) ?? null

  const status = feeContractStatus(data)
  const tone = TONE_STYLE[status.tone]
  const canPublish = publishState(data)

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* MI:3468's signpost row. No full-screen link, for the same reason as
          Streaming: no `/platform/fee-contract` page exists to open. */}
      <DrawerPaneHeader
        title={FEES_CONTRACT_PANE_TITLE}
        purpose={FEES_CONTRACT_PANE_PURPOSE}
      />
      <Header
        school={school}
        contract={data}
        statusText={status.text}
        tone={tone}
        canPublish={canPublish}
        onSaveDraft={() => saveDraft.mutate()}
        onPublish={() => publish.mutate()}
        busy={saveDraft.isPending || publish.isPending}
        refusal={serverWords(publish.error) ?? serverWords(saveDraft.error)}
      />

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 18,
          alignItems: "flex-start",
        }}
      >
        <div
          style={{
            flex: "1 1 260px",
            minWidth: 240,
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          <FeeList
            tenantId={tenantId}
            contract={data}
            short={short}
            selected={selected}
            onSelect={setSelected}
          />
          <Versions contract={data} />
        </div>

        {/*
         * The editor takes the space, as the canvas gives it (flex:999 at
         * :141): it is the column being worked in, and the fee list and the
         * checklist are both references beside it.
         */}
        {selectedFee !== null && (
          <div style={{ flex: "999 1 460px", minWidth: 0 }}>
            <FeeEditor tenantId={tenantId} fee={selectedFee} short={short} />
          </div>
        )}

        <div style={{ flex: "1 1 280px", minWidth: 260 }}>
          <BeforePublishing
            checks={checks}
            clean={nothingToFix(data.checklist)}
          />
        </div>
      </div>
    </div>
  )
}

function Muted({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 13, color: "var(--txt3)", padding: "18px 2px" }}>
      {children}
    </div>
  )
}

function Header({
  school,
  contract,
  statusText,
  tone,
  canPublish,
  onSaveDraft,
  onPublish,
  busy,
  refusal,
}: {
  school: string
  contract: WireFeeContract
  statusText: string
  tone: { color: string; background: string }
  canPublish: { can: boolean; refusal: string | null }
  onSaveDraft: () => void
  onPublish: () => void
  busy: boolean
  refusal: string | null
}) {
  /*
   * The canvas's line minus its hardcoded session clause — see the note at
   * the top. "not saved yet" is the canvas's own wording for a draft nobody
   * has stamped, and it is about the STAMP rather than about the rows: every
   * row edit is written when it is made.
   */
  const line =
    `Contract between Qverse Technologies and ${school} · ` +
    (contract.draftSavedAt
      ? `draft saved ${dayYearTimeWat(contract.draftSavedAt)}`
      : "not saved yet")

  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 16,
        flexWrap: "wrap",
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>Fees &amp; contract</div>
        <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 4 }}>
          {line}
        </div>
        {(canPublish.refusal || refusal) && (
          <div style={{ fontSize: 12, color: "var(--warn)", marginTop: 6 }}>
            {refusal ?? canPublish.refusal}
          </div>
        )}
      </div>

      <div
        style={{
          marginLeft: "auto",
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <span
          style={{
            fontFamily: "'Geist Mono', monospace",
            fontSize: 9.5,
            letterSpacing: ".07em",
            padding: "4px 10px",
            borderRadius: 999,
            whiteSpace: "nowrap",
            ...tone,
          }}
        >
          {statusText}
        </span>

        <button
          type="button"
          onClick={onSaveDraft}
          disabled={busy}
          style={{
            fontSize: 13,
            color: "var(--txt2)",
            border: "1px solid var(--line-strong)",
            borderRadius: 10,
            padding: "9px 14px",
            background: "transparent",
            cursor: busy ? "default" : "pointer",
            whiteSpace: "nowrap",
            fontFamily: "inherit",
          }}
        >
          Save draft
        </button>

        <button
          type="button"
          onClick={onPublish}
          disabled={busy || !canPublish.can}
          style={{
            background: canPublish.can ? "var(--accent)" : "var(--panel)",
            color: canPublish.can ? "#fff" : "var(--txt4)",
            fontSize: 13,
            fontWeight: 500,
            padding: "10px 16px",
            borderRadius: 10,
            border: "none",
            cursor: busy || !canPublish.can ? "default" : "pointer",
            whiteSpace: "nowrap",
            fontFamily: "inherit",
          }}
        >
          {publishLabel(contract.liveVersion)}
        </button>
      </div>
    </div>
  )
}

/**
 * Whether a fee's ✕ shows — `r.rmOn`, Fee Contract Setup.dc.html:445 and :451.
 *
 * The canvas is `x.kind === "Custom" || famN(x.key) > 1`: a fee with no family
 * can always go, and a fee in a family can go while a sibling is left behind.
 * In production terms a family is `feeKey`, which the API serves as null for a
 * custom fee and never lets a row re-point once written.
 *
 * ===================================================================
 * THIS RULE IS THE ONLY THING KEEPING THE THREE STANDARD FEES ON A CONTRACT
 * ===================================================================
 * `TenantFeeDraftService::delete()` validates NOTHING about families — it
 * writes the trail, deletes the row, and lets the DATABASE refuse where an
 * invoice was raised against it. So hiding the ✕ is not a courtesy here, it
 * is the whole of B133 §2's immutable-key rule as far as this surface is
 * concerned: offer it on a sole-member reg/acc/tui row and an operator can
 * take Registration off a school's contract.
 *
 * That is the INVERSE of the usual hazard on this pane — a UI offering what
 * the backend refuses. Here the backend would accept it. If the rule is meant
 * to be a rule, it belongs on the server as well; raised, and the control is
 * drawn as the canvas draws it meanwhile.
 */
export function removableFee(
  fee: Pick<WireContractFee, "feeKey">,
  fees: Array<Pick<WireContractFee, "feeKey">>
): boolean {
  if (fee.feeKey === null) return true

  return fees.filter((other) => other.feeKey === fee.feeKey).length > 1
}

function FeeList({
  tenantId,
  contract,
  short,
  selected,
  onSelect,
}: {
  tenantId: number
  contract: WireFeeContract
  short: string
  selected: number | null
  onSelect: (feeTypeId: number) => void
}) {
  const fees = contract.live.fees

  /*
   * THE KNOB THIS LIST'S OWN HEADING HAS ALWAYS PROMISED. It says "Switch on
   * what Qverse collects for {short}" and until now nothing here could: the
   * console could author a fee and never activate it, which since B133 §2
   * seeds every new school three INACTIVE rows is the state it meets first.
   */
  const setActive = useSetFeeActive(tenantId)
  const addFee = useAddContractFee(tenantId)
  const removeFee = useRemoveContractFee(tenantId)

  /*
   * B165 §9 — CONFIRM BEFORE REMOVE, NO UNDO, and the drawn mechanism is a
   * two-press TOAST rather than a dialog: `removeFee()` sets `rmPend` and
   * `say()` shows the question with a red Remove beside it, clearing both
   * after 6000ms (Fee Contract Setup.dc.html:402-408).
   *
   * The ✕ no longer deletes on its own press. It could not before either —
   * it deleted on the FIRST press, which is what §9 answers.
   */
  const [pending, setPending] = useState<WireContractFee | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const dismiss = useRef<ReturnType<typeof setTimeout> | null>(null)

  const say = (text: string, holding: WireContractFee | null) => {
    setNotice(text)
    setPending(holding)

    if (dismiss.current !== null) clearTimeout(dismiss.current)

    dismiss.current = setTimeout(() => {
      setNotice(null)
      setPending(null)
    }, REMOVE_FEE_CONFIRM_MS)
  }

  // `componentWillUnmount` clears the timer in the canvas (:409); a pane that
  // closed mid-confirm would otherwise set state on an unmounted tree.
  useEffect(
    () => () => {
      if (dismiss.current !== null) clearTimeout(dismiss.current)
    },
    []
  )

  return (
    <div style={CARD}>
      <div style={{ fontSize: 15, fontWeight: 600 }}>Fees in this contract</div>
      <div
        style={{
          fontSize: 12,
          color: "var(--txt3)",
          marginTop: 2,
          lineHeight: 1.5,
        }}
      >
        Switch on what Qverse collects for {short}. Each fee says whose money it
        is, when it&apos;s raised and what it unlocks.
      </div>

      {setActive.isError && (
        <div
          style={{
            fontSize: 12,
            color: "var(--neg)",
            marginTop: 8,
            lineHeight: 1.5,
          }}
        >
          {serverWords(setActive.error) ??
            "That fee could not be switched over."}
        </div>
      )}

      {fees.length === 0 && (
        <div
          style={{ fontSize: 12, color: "var(--txt4)", padding: "12px 0 2px" }}
        >
          {/* B165 §11: "Authored, keep it" — and the ruling added the second
              clause this sentence did not have. */}
          {NO_FEES_YET}
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
          gap: 8,
          marginTop: 12,
        }}
      >
        {fees.map((fee) => {
          const tag = feeTag(fee, short)
          const scoped = isScoped(fee.appliesTo)
          const removable = removableFee(fee, fees)

          return (
            /*
             * THE ROW IS WRAPPED SO THE KNOB CAN LIVE BESIDE THE BUTTON, NOT
             * INSIDE IT.
             *
             * The canvas draws the knob as an onClick div within the row and
             * stops propagation. That cannot be lifted literally: this row is a
             * real <button> — "the canvas draws an onClick div because a canvas
             * has no keyboard", as the note below says — and a button inside a
             * button is invalid HTML that React refuses to nest meaningfully.
             *
             * So the selecting button keeps the whole row, and the knob is a
             * sibling laid over its top-right corner. Both stay reachable by
             * keyboard and neither swallows the other's click.
             */
            <div key={fee.feeTypeId} style={{ position: "relative" }}>
              <button
                type="button"
                aria-pressed={fee.feeTypeId === selected}
                onClick={() => onSelect(fee.feeTypeId)}
                style={{
                  /*
                   * A BUTTON, not a clickable div. The row selects what the
                   * editor shows, so it is a control and has to be reachable by
                   * keyboard — the canvas draws an onClick div because a canvas
                   * has no keyboard.
                   */
                  textAlign: "left",
                  font: "inherit",
                  cursor: "pointer",
                  display: "block",
                  width: "100%",
                  background:
                    fee.feeTypeId === selected
                      ? "var(--accent-soft)"
                      : "var(--panel)",
                  border: `1px solid ${
                    fee.feeTypeId === selected
                      ? "var(--accent-brd)"
                      : "transparent"
                  }`,
                  borderRadius: 13,
                  /*
                   * Room on the right for the knob, which is laid over the
                   * row — and for the ✕ beside it when the fee can go. The
                   * canvas puts both in one flex row after a `flex:1` name
                   * block (Fee Contract Setup.dc.html:80-86); here they are
                   * laid over a real <button>, so the room is padding.
                   */
                  padding: removable
                    ? "11px 84px 11px 12px"
                    : "11px 52px 11px 12px",
                  opacity: fee.isActive ? 1 : 0.6,
                }}
              >
                <div
                  style={{
                    fontSize: 13.5,
                    fontWeight: 600,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {fee.name}
                </div>
                <div
                  style={{ fontSize: 10.5, color: "var(--txt4)", marginTop: 1 }}
                >
                  {scoped
                    ? `Applies to ${scopeLabel(fee.appliesTo, contract.scopes)}`
                    : (fee.familyLabel ?? "Other fee")}
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    marginTop: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <span
                    style={{
                      fontFamily: "'Geist Mono', monospace",
                      fontSize: 9,
                      letterSpacing: ".07em",
                      padding: "2px 7px",
                      borderRadius: 999,
                      color: tag.color,
                      background: tag.background,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {tag.text}
                  </span>
                  <span style={{ fontSize: 11.5, color: "var(--txt3)" }}>
                    {fee.isActive
                      ? amountRangeText(fee)
                      : `Not collected for ${short}`}
                  </span>
                </div>

                {/*
                 * "In the contract" is the API's own `inContract`, not a thing
                 * derived here: whether Qverse's books carry a fee is the
                 * ownership rule's answer, and a second copy of it on the
                 * client is a second answer that can disagree.
                 */}
                {fee.isActive && (
                  <div
                    style={{
                      fontSize: 10.5,
                      marginTop: 5,
                      color: fee.inContract ? "var(--accent)" : "var(--txt4)",
                    }}
                  >
                    {fee.inContract
                      ? "In the contract"
                      : `Recorded only — paid to ${short} directly`}
                  </div>
                )}
              </button>

              {/*
                THE ✕ — Fee Contract Setup.dc.html:85. 24×24, radius 7, a
                `var(--line-strong)` border, an 11px `var(--txt3)` glyph, and
                the drawn `title="Remove this fee"`.

                LEFT OF THE KNOB, which is where the canvas's flex row puts
                it, and laid over the row for the same reason the knob is: the
                row is a real <button> and a button cannot nest. `right` is
                the knob's 12 + its 34 + the canvas's 8px gap.

                DELETED, NOT DEACTIVATED, and the two really are different
                acts — the knob is `is_active` and keeps the row's history,
                the ✕ takes the fee off the contract. The server says so in
                its own words and refuses the delete where an invoice was
                raised against the fee, which is the refusal that matters.

                NO UNDO. The canvas draws one on its toast (`:352`) and it is
                not liftable: three keys the editor writes — `commissionBps`,
                `waivers` and `codes` — exist only on the UPDATE validator,
                and `validated()` strips an unlisted key before the write. So
                restoring one fee is create + patch + activation + N rule
                posts, under a NEW id, non-atomic. A confirm-before-remove is
                asked of Design instead; until then the ✕ is a single press
                and the server's refusals are what protect it.
              */}
              {removable && (
                <button
                  type="button"
                  title="Remove this fee"
                  aria-label={`Remove ${fee.name}`}
                  disabled={removeFee.isPending}
                  onClick={() => say(removeFeeConfirm(fee.name), fee)}
                  style={{
                    position: "absolute",
                    top: 12,
                    right: 54,
                    width: 24,
                    height: 24,
                    flex: "0 0 24px",
                    borderRadius: 7,
                    border: "1px solid var(--line-strong)",
                    background: "none",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 11,
                    fontFamily: "inherit",
                    color: "var(--txt3)",
                    cursor: "pointer",
                  }}
                >
                  ✕
                </button>
              )}

              {/*
              THE KNOB. 34×18, accent when on — Fee Contract Setup.dc.html's
              `knob(on, toggle)`: `bg: on ? var(--accent) : var(--line-strong)`
              with the dot at 18px or 2px.

              A `role="switch"` rather than a styled div, so a keyboard and a
              screen reader get the same control the mouse does.

              IT DOES NOT CHECK WHETHER THE FEE IS PRICED. The server refuses an
              unpriced activation with FEE_ACTIVATION_NOT_PRICED and its own
              sentence; re-deriving that rule here would be the second answer
              this file already warns about two comments down.
            */}
              <button
                type="button"
                role="switch"
                aria-checked={fee.isActive}
                aria-label={`${fee.isActive ? "Switch off" : "Switch on"} ${fee.name}`}
                disabled={setActive.isPending}
                onClick={() =>
                  setActive.mutate({
                    feeTypeId: fee.feeTypeId,
                    active: !fee.isActive,
                  })
                }
                style={{
                  position: "absolute",
                  top: 12,
                  right: 12,
                  width: 34,
                  height: 18,
                  flex: "0 0 34px",
                  borderRadius: 999,
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  background: fee.isActive
                    ? "var(--accent)"
                    : "var(--line-strong)",
                }}
              >
                <span
                  style={{
                    position: "absolute",
                    top: 2,
                    left: fee.isActive ? 18 : 2,
                    width: 14,
                    height: 14,
                    borderRadius: 999,
                    background: "var(--card)",
                    display: "block",
                  }}
                />
              </button>
            </div>
          )
        })}
      </div>

      {/*
        "+ Add another fee" — Fee Contract Setup.dc.html:96, and its caption
        at :97. A dashed accent border, centred, 12.5px/500.

        A real <button>, as every other control on this pane is: the canvas
        draws an onClick div because a canvas has no keyboard.

        THE DEFAULTS ARE THE CANVAS'S OWN (`addFee`, :605, over `mk`, :389):
        `name: "New fee"`, `trigger: "bursary"`, `cadence: "once"` and a flat
        amount of 0 — and `on: true`, which is why nothing here switches the
        new fee off. `bursary` and `once` are both real enum values
        (`FeeTriggers::BURSARY`, `FeeCadences::ONCE`), and `OTHER` is the
        category a custom fee takes: the three session-scoped categories
        would make `sessionId` required, which the canvas's new fee has not
        got.

        NO `feeKey`. The canvas generates one; the API's `feeKey` is
        `Rule::in(FeeFamilies::ALL)` and a family is written once and never
        re-pointed, so a generated key would 422. Null is what the server
        serves for a custom fee and is what makes this one removable.

        A SECOND PRESS DOES NOT 422, AND AN EARLIER VERSION OF THIS COMMENT
        SAID IT DID. Correcting it here because the wrong version is the more
        dangerous one: it described a protection that does not exist.

        `fee_types` has one unique index besides the primary key —
        `fee_types_schedule_key_unique (program_category, category, name,
        session_key, currency)` — and `program_category` is nullable with no
        default and writable through NO fee request, neither Create nor
        Update. So every fee made through an API has it NULL, MySQL treats
        NULLs in a unique index as DISTINCT, and the key never fires.
        `refusingADuplicate`'s sentence ("Edit that fee instead of adding a
        second one") is dead copy on both hosts. Recorded in
        DEFERRED_BACKLOG.md under S7.9's write path, which is where this rolls
        into rather than becoming new scope.

        So pressing this twice makes two fees called "New fee". THAT IS ALSO
        WHAT THE CANVAS DOES — `addFee` (:605) names every one of them "New
        fee" with no dedupe of its own — and the editor opens on the row just
        made, which is where the operator renames it. The behaviour matches
        the drawing; what was wrong was claiming a refusal stood behind it.

        The refusal line below still earns its place: the write has OTHER
        refusals that do fire — an impossible late-charge term, a commission
        on a fee Qverse does not collect — and those reach the operator in
        the server's own words.
      */}
      <button
        type="button"
        disabled={addFee.isPending}
        onClick={() =>
          addFee.mutate(
            {
              name: "New fee",
              category: "OTHER",
              amount: 0,
              trigger: "bursary",
              cadence: "once",
            },
            // The canvas selects the fee it just made (`sel: id`), so the
            // editor beside the list opens on it.
            { onSuccess: (created) => onSelect(created.feeTypeId) }
          )
        }
        style={{
          marginTop: 10,
          width: "100%",
          fontSize: 12.5,
          fontWeight: 500,
          fontFamily: "inherit",
          color: "var(--accent)",
          border: "1px dashed var(--accent-brd)",
          borderRadius: 12,
          padding: 10,
          textAlign: "center",
          background: "none",
          cursor: "pointer",
        }}
      >
        + Add another fee
      </button>

      <div
        style={{
          fontSize: 11,
          color: "var(--txt4)",
          marginTop: 8,
          lineHeight: 1.5,
        }}
      >
        For anything else the contract names — acceptance, ID card, convocation.
      </div>

      {/*
        Both writes answer in the shipped failure voice, beside the knob's own
        refusal above — B144 §A1's one voice across the console. The server's
        sentence first, because on this pane it is always more specific than
        anything written here: an invoice raised against a fee, a duplicate in
        the same scope, a term the model refuses.
      */}
      {addFee.isError && (
        <div
          style={{
            fontSize: 12,
            color: "var(--neg)",
            marginTop: 8,
            lineHeight: 1.5,
          }}
        >
          {serverWords(addFee.error) ?? "That fee could not be added."}
        </div>
      )}

      {removeFee.isError && (
        <div
          style={{
            fontSize: 12,
            color: "var(--neg)",
            marginTop: 8,
            lineHeight: 1.5,
          }}
        >
          {serverWords(removeFee.error) ?? "That fee could not be removed."}
        </div>
      )}

      {/*
        THE DRAWN TOAST — Fee Contract Setup.dc.html:352. Fixed, bottom-centre,
        `var(--surface-solid)` on `var(--shadow-pop)`, radius 12, 11px 16px,
        13px type, z-index 50, and a 14px gap to the verb beside it.

        The canvas's `undo` slot is REUSED as the confirm: `undoOn` is
        `!!S.rmPend` and `undoL` is "Remove", in `var(--neg)` at weight 600
        (:610). So the second press lives in the toast, which is why this is
        not `useConfirm()` — and why it can time out, which a dialog cannot.
      */}
      {notice !== null && (
        <div
          role="status"
          style={{
            position: "fixed",
            left: "50%",
            bottom: 28,
            transform: "translateX(-50%)",
            background: "var(--surface-solid)",
            color: "var(--txt)",
            boxShadow: "var(--shadow-pop)",
            borderRadius: 12,
            padding: "11px 16px",
            fontSize: 13,
            zIndex: 50,
            display: "flex",
            alignItems: "center",
            gap: 14,
          }}
        >
          {notice}

          {pending !== null && (
            <button
              type="button"
              disabled={removeFee.isPending}
              onClick={() => {
                const going = pending

                removeFee.mutate(going.feeTypeId, {
                  // The canvas says the removed sentence only after the row is
                  // gone (`removeNow`, :405-406). On a refusal the toast stays
                  // on the question and the inline line above carries the
                  // server's words — a confirm that reported success on a
                  // write the server rejected would be worse than no confirm.
                  onSuccess: () => say(removedFeeNotice(going.name), null),
                })
              }}
              style={{
                border: "none",
                background: "none",
                padding: 0,
                fontFamily: "inherit",
                fontSize: 13,
                fontWeight: 600,
                color: "var(--neg)",
                cursor: "pointer",
              }}
            >
              {REMOVE_FEE_CONFIRM_VERB}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function Versions({ contract }: { contract: WireFeeContract }) {
  return (
    <div style={CARD}>
      <div style={{ fontSize: 13, fontWeight: 600 }}>Versions</div>
      <div
        style={{
          fontSize: 11.5,
          color: "var(--txt3)",
          marginTop: 4,
          lineHeight: 1.5,
        }}
      >
        Published versions never change. Invoices keep the version they were
        raised under.
      </div>

      {contract.versions.length === 0 && (
        <div
          style={{ fontSize: 12, color: "var(--txt4)", padding: "10px 0 2px" }}
        >
          Nothing published yet.
        </div>
      )}

      {contract.versions.map((version) => {
        const row = versionRow(version, contract.hasUnpublishedChanges)

        return (
          <div
            key={version.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "9px 0",
              borderBottom: "1px solid var(--line)",
            }}
          >
            <span
              style={{
                fontFamily: "'Geist Mono', monospace",
                fontSize: 12,
                fontWeight: 600,
                width: 28,
              }}
            >
              {row.n}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12 }}>{row.when}</div>
              <div style={{ fontSize: 10.5, color: "var(--txt4)" }}>
                {row.sub}
              </div>
            </div>
            {row.isLive && (
              <span
                style={{
                  fontFamily: "'Geist Mono', monospace",
                  fontSize: 9,
                  letterSpacing: ".07em",
                  padding: "2px 7px",
                  borderRadius: 999,
                  color: "var(--accent)",
                  background: "var(--accent-soft)",
                }}
              >
                LIVE
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}

function BeforePublishing({
  checks,
  clean,
}: {
  checks: DrawnCheck[]
  clean: boolean
}) {
  return (
    <div style={{ ...CARD, padding: "16px 18px" }}>
      <div style={{ fontSize: 15, fontWeight: 600 }}>Before publishing</div>

      {clean && (
        <div
          style={{
            fontSize: 12.5,
            color: "var(--accent)",
            padding: "10px 0 2px",
          }}
        >
          ✓ Nothing to fix.
        </div>
      )}

      {checks.map((check, index) => (
        <div
          key={`${check.code}-${index}`}
          style={{
            display: "flex",
            gap: 9,
            padding: "8px 0",
            borderBottom: "1px solid var(--line)",
            fontSize: 12,
            lineHeight: 1.5,
          }}
        >
          <span
            style={{
              color: MARK_TONE[check.severity],
              fontWeight: 700,
              width: 12,
              flex: "0 0 12px",
            }}
          >
            {check.mark}
          </span>
          <span style={{ color: "var(--txt2)" }}>{check.text}</span>
        </div>
      ))}
    </div>
  )
}

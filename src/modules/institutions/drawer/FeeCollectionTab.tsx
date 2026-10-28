"use client"

import Link from "next/link"

import { CollectionIdentity } from "@/modules/platform-fee-collection/components/CollectionIdentity"
import {
  READ_FAILED_BUTTON,
  readState,
} from "@/modules/platform-fee-collection/drawn"
import { useFeeCollection } from "@/modules/platform-fee-collection/hooks/use-fee-collection"
import {
  feeCollectionRouteFor,
  COLLECTION_PANE_OPEN_FULL_SCREEN,
  COLLECTION_PANE_PURPOSE,
  COLLECTION_PANE_TITLE,
} from "@/modules/platform-fee-collection/signpost"

/**
 * THE DRAWER'S FEE COLLECTION PANE — B132 §3's signpost, as the Website pane
 * before it.
 *
 * ===================================================================
 * WHERE THE CANVAS'S IFRAME GOES, AND WHY THAT IS NOT A GAP
 * ===================================================================
 * MI:3350 is an `<iframe src="{{ dCollectSrc }}">`, because on a canvas the
 * only way to show another drawn screen is to frame its file. Production has
 * translated that element on every signposted tab before this one, and the
 * screen it frames is a console ROUTE here — a form that writes a school's
 * collection mode, with the mode chips, the bursary account and the access fee
 * in it. Mounting it in the drawer as well would be two surfaces writing one
 * row, where a save in either silently stales the other.
 *
 * So the embed becomes the link, which is what "Open full screen ↗" was for —
 * and B94 §12 puts that link on drawer tabs and nowhere else, which is exactly
 * here. It carries the school, so an operator who arrived by opening one
 * institution is not then asked to find it in a typeahead.
 *
 * ===================================================================
 * AND THE PANE IS NOT DRAWN EMPTY, WHICH §3 ALSO FORBIDS
 * ===================================================================
 * It draws the first thing its purpose line promises — who collects this
 * school's fees — through `CollectionIdentity`, which is the full screen's own
 * pill and mode line rather than a second statement of them.
 *
 * THE OTHER TWO CLAUSES OF THAT LINE ARE NOT DRAWN HERE, and they are not
 * invented either: "the gateway and split behind them" is the Fees & contract
 * tab's subject and has its own endpoints, and "today's collection status" is a
 * payments figure that `…/fee-collection` does not answer. A signpost that
 * made up a number would be worse than one that points at the screen that has
 * it.
 */
export function FeeCollectionTab({
  tenantId,
  schoolShortName,
}: {
  tenantId: number
  schoolShortName: string
}) {
  /*
   * The same query the full screen reads, through the same hook, so opening
   * "Open full screen ↗" after this pane does not re-fetch what is already in
   * hand — and a write there invalidates this.
   */
  const collection = useFeeCollection(tenantId)

  // §6a's three states, resolved once rather than at the slot, so the branch
  // is the same expression the full screen uses.
  const paneState = readState(collection.error, collection.isError)

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 10,
          flexWrap: "wrap",
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 600 }}>
          {COLLECTION_PANE_TITLE}
        </div>

        <div style={{ fontSize: 12, color: "var(--txt3)" }}>
          {COLLECTION_PANE_PURPOSE}
        </div>

        <Link
          href={feeCollectionRouteFor(tenantId)}
          style={{
            marginLeft: "auto",
            fontSize: 12,
            whiteSpace: "nowrap",
            color: "var(--accent)",
          }}
        >
          {COLLECTION_PANE_OPEN_FULL_SCREEN}
        </Link>
      </div>

      <div
        style={{
          background: "var(--card)",
          border: "1px solid var(--line)",
          borderRadius: 10,
          boxShadow: "var(--shadow-card)",
          padding: "12px 14px",
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
          minHeight: 58,
        }}
      >
        {collection.data ? (
          <CollectionIdentity
            mode={collection.data.mode}
            short={schoolShortName}
          />
        ) : (
          /*
           * §6a's THREE READ STATES, and they are Design's now.
           *
           * The two sentences that stood here recorded themselves as "the only
           * copy on this surface that Design did not write — so they are the
           * first thing to replace if it ever treats these states". B139 §6a
           * treats them, and `readState` is the single place the choice between
           * them is made, so this pane and the full screen cannot drift.
           */
          <span style={{ fontSize: 12.5, color: "var(--txt3)" }}>
            {paneState.text}
            {paneState.retry && (
              <button
                type="button"
                onClick={() => void collection.refetch()}
                style={{
                  marginLeft: 8,
                  fontSize: 12.5,
                  fontFamily: "inherit",
                  color: "var(--accent)",
                  background: "transparent",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                }}
              >
                {READ_FAILED_BUTTON}
              </button>
            )}
          </span>
        )}
      </div>
    </div>
  )
}

"use client"

import Link from "next/link"

import { envelopeMessage } from "@/lib/api-error"
import { CollectionIdentity } from "@/modules/platform-fee-collection/components/CollectionIdentity"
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
           * A refusal is said in the SERVER's words, the way every other tab in
           * this drawer says one: `infrastructure.read` is a grant an operator
           * may not hold, and "could not load" would send them looking for a
           * broken page instead of for a permission.
           *
           * AND THESE TWO SENTENCES ARE NOT DESIGN'S. The canvas stores in
           * `localStorage`, so it draws neither a loading nor a refused state
           * and there was nothing to lift. They are authored here, in the slot
           * and shape `WebsiteTab` established, and they are the only copy on
           * this surface that Design did not write — so they are the first
           * thing to replace if it ever treats these states.
           */
          <span style={{ fontSize: 12.5, color: "var(--txt3)" }}>
            {collection.isError
              ? envelopeMessage(
                  collection.error,
                  "This school's fee collection is unreadable."
                )
              : "Reading how this school collects its fees…"}
          </span>
        )}
      </div>
    </div>
  )
}

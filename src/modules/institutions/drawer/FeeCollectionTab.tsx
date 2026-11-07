"use client"

import { DrawerPaneHeader } from "@/modules/institutions/drawer/DrawerPaneHeader"
import { EmbeddedScreen } from "@/modules/institutions/drawer/EmbeddedScreen"
import { FeeCollectionPanel } from "@/modules/platform-fee-collection/components/FeeCollectionPanel"
import {
  feeCollectionRouteFor,
  COLLECTION_PANE_OPEN_FULL_SCREEN,
  COLLECTION_PANE_PURPOSE,
  COLLECTION_PANE_TITLE,
} from "@/modules/platform-fee-collection/signpost"

/**
 * THE DRAWER'S FEE COLLECTION PANE — B132 §3, in full.
 *
 * ===================================================================
 * §3's PATTERN IS FOUR THINGS AND THIS PANE SHIPPED THREE
 * ===================================================================
 * "Pattern: both now follow the Settlements / Academic calendar signpost:
 * title, one-line purpose, 'Open full screen ↗', THEN THE EMBEDDED SCREEN."
 * The screen was missing, and §3 names this tab and the Website tab as the
 * two it was ruling on.
 *
 * What stood here instead was a one-line identity card, and its docblock
 * argued the embed away: "Mounting it in the drawer as well would be two
 * surfaces writing one row, where a save in either silently stales the
 * other." That is answered the same way the Website pane's was — the drawer
 * and the console route are different pages and are never mounted together,
 * and both read through `useFeeCollection(tenantId)`, so there is one cache
 * entry and a save replaces it for whichever is open.
 *
 * ===================================================================
 * THE IDENTITY CARD IS RETIRED, NOT MOVED
 * ===================================================================
 * It drew `CollectionIdentity`, which the retired docblock itself described
 * as "the full screen's own pill and mode line rather than a second statement
 * of them". With the full screen embedded, that is literally what it would
 * be: the same pill twice, one above the other.
 *
 * It also carried a note that the purpose line's other two clauses — "the
 * gateway and split behind them" and "today's collection status" — were not
 * drawn, because a signpost could not answer them. The embedded screen does:
 * that is what the purpose line was describing all along.
 *
 * ===================================================================
 * THE LINK STAYS
 * ===================================================================
 * B94 §12 puts "Open full screen ↗" on drawer tabs and nowhere else. The
 * drawer is 95vw with a 236px menu taken out of it, so an operator doing real
 * work still wants the whole width; the link carries the school so they are
 * not asked to find it in a typeahead.
 */
export function FeeCollectionTab({
  tenantId,
  schoolShortName,
}: {
  tenantId: number
  schoolShortName: string
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <DrawerPaneHeader
        title={COLLECTION_PANE_TITLE}
        purpose={COLLECTION_PANE_PURPOSE}
        href={feeCollectionRouteFor(tenantId)}
        openLabel={COLLECTION_PANE_OPEN_FULL_SCREEN}
      />

      <EmbeddedScreen label={COLLECTION_PANE_TITLE}>
        <FeeCollectionPanel tenantId={tenantId} short={schoolShortName} />
      </EmbeddedScreen>
    </div>
  )
}

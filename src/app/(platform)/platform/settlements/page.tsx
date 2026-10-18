import { SettlementsTab } from "@/modules/institutions/drawer/SettlementsTab"

/**
 * The console's Settlements & revenue view (MI:277-280 in the nav, MI:2041-2052
 * for the pane).
 *
 * THE CANVAS DRAWS THIS PANE AS AN IFRAME over `Settlements.dc.html`
 * (MI:2052), parameterised by the school the picker above it chose. A console
 * route is not an embed, so what the iframe stands for is the real component —
 * and the component is the one the institution drawer already mounts.
 *
 * NO PICKER YET. `SettlementsTab` takes no tenant: the estate revenue read it
 * renders is estate-wide by construction, which is the whole-estate view this
 * route is for. The per-school pickers (MI:2045) select which school's
 * STATEMENTS to read, and those arrive with S7.3 and S7.8a.
 */
export default function PlatformSettlementsPage() {
  return <SettlementsTab />
}

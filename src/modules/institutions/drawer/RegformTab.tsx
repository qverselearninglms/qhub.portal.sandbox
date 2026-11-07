"use client"

import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import { DrawerPaneHeader } from "@/modules/institutions/drawer/DrawerPaneHeader"
import { EmbeddedScreen } from "@/modules/institutions/drawer/EmbeddedScreen"
import { useInstitution } from "@/modules/institutions/hooks/use-institutions"
import {
  REGFORM_PANE_OPEN_FULL_SCREEN,
  REGFORM_PANE_PURPOSE,
  REGFORM_PANE_TITLE,
  regformRouteFor,
} from "@/modules/platform-regform/signpost"
import { RegistrationFormScreen } from "@/modules/registration-form/components/RegistrationFormScreen"
import { CONSOLE_TAB_KEYS } from "@/modules/registration-form/components/registration-form-shell"
import {
  RegistrationFormHostProvider,
  consoleHost,
} from "@/modules/registration-form/host"

/**
 * THE DRAWER'S REGISTRATION-FORM PANE — B132 §3's pattern, with B143 §1's
 * withdrawal reversed by the user on 2026-11-07.
 *
 * ===================================================================
 * WHAT CHANGED, AND ON WHOSE SAY
 * ===================================================================
 * B143 §1 withdrew the canvas's iframe here on record: "The pane is a
 * signpost and the builder is the full-screen route", with the corrected
 * reason "the builder is seven panes deep (six in the console), with its own
 * inspector and preview, and it needs the full width."
 *
 * The user reversed it, having compared the shipped pane against the canvas:
 * "we can embed in the drawer pane and still leave the full screen opener."
 * So both ship — the screen is embedded AND "Open full screen ↗" stays.
 *
 * §1's size argument did not survive the comparison. The drawer is 95vw, and
 * the canvas's own drawer — which draws this builder whole, at
 * `Marketing Intelligence.dc.html:3464` — is NARROWER than the shipped one.
 * A width that fits the drawing fits here.
 *
 * WHAT B143 KEEPS. §1 also ruled the link's words ("Open full screen ↗", over
 * B141 §1.3's "Open form builder ↗") and that is untouched. §2's one-function
 * status rule is untouched: `registrationFormStatus()` still has exactly one
 * caller shape, the builder's own header — the signpost no longer composes a
 * second copy, which is §2's point made more strongly rather than less.
 *
 * §3's four elements are what this pane stops drawing. They were the
 * stand-in for the missing screen: purpose line (kept, in the header),
 * status, checklist count, link (kept). The status and the count are the
 * first two things the embedded builder's own header says, and two copies of
 * a publish state is two answers to "is this form live" — the hazard
 * `WebsiteBuilder` names in its own comment about status pills.
 *
 * ===================================================================
 * THE HOST PROVIDER IS WHY THIS COULD NOT BE DONE BY ACCIDENT
 * ===================================================================
 * The retired pane carried a warning: "`useRegistrationFormDraft` reads the
 * host from context, and this pane sits in the institution drawer where no
 * provider is — it would ask the registry's path on the console host and
 * 404." That is exactly right, and it is why the embed is wrapped in
 * `RegistrationFormHostProvider` with `consoleHost(tenantId)`, which is what
 * the full-screen route does. With the provider in place the module's own
 * hooks work, and the two hand-rolled queries the pane needed to dodge the
 * missing context are gone.
 *
 * `key={tenantId}` so switching schools in the drawer remounts the builder
 * rather than letting one school's draft state survive into another's.
 */
export function RegformTab({ tenantId }: { tenantId: number }) {
  const { can } = usePlatformPermissions()
  const named = useInstitution(tenantId)

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <DrawerPaneHeader
        title={REGFORM_PANE_TITLE}
        purpose={REGFORM_PANE_PURPOSE}
        href={regformRouteFor(tenantId)}
        openLabel={REGFORM_PANE_OPEN_FULL_SCREEN}
      />

      <EmbeddedScreen label={REGFORM_PANE_TITLE}>
        <RegistrationFormHostProvider
          key={tenantId}
          host={consoleHost(tenantId)}
        >
          <RegistrationFormScreen
            /*
             * THE CONSOLE MUST PASS THIS. `RegistrationFormScreen` defaults
             * `mayWrite` to true because the registry shell that mounts it is
             * already behind a permission gate; the drawer is not, and SUPPORT
             * holds `regforms.read` without `regforms.manage`.
             */
            mayWrite={can("regforms.manage")}
            visibleTabs={CONSOLE_TAB_KEYS}
            /*
             * B139 §6e — the console uploads a school's admission list until
             * it goes live, and not after. Read off the institution the drawer
             * is already showing, through the same hook and key, so this costs
             * no request.
             *
             * `?? null` while the read is in flight resolves to NOT live: the
             * cards show and the server refuses a late write with its own 409.
             * Defaulting the other way would withhold the upload every time
             * the read was slow.
             */
            schoolIsLive={(named.data?.liveAt ?? null) !== null}
          />
        </RegistrationFormHostProvider>
      </EmbeddedScreen>
    </div>
  )
}

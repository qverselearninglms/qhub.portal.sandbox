"use client"

import { PermissionGate } from "@/lib/permissions/PermissionGate"
import { RegistrationFormScreen } from "@/modules/registration-form/components/RegistrationFormScreen"

/**
 * THE REGISTRATION FORM BUILDER — S9A, finally reachable.
 *
 * ===================================================================
 * THE SCREEN WAS BUILT BEFORE IT HAD ANYWHERE TO BE
 * ===================================================================
 * Every tab of it has shipped and nothing mounted it, so no registrar has
 * been able to open the form they are supposed to build. This is the route
 * and nothing else — no tab was changed to add it.
 *
 * ===================================================================
 * GATED ON THE PERMISSION THE API ENFORCES, NOT THE ONE THE DOCBLOCK NAMED
 * ===================================================================
 * `admissions.manage`, which `PermissionSeeder` stores as
 * `resource: "admissions", action: "manage"` — the tuple `can()` compares.
 * `RegistrationFormScreen`'s own docblock says "admissions:manage" with a
 * COLON, which is not a permission that exists anywhere; a gate written from
 * it would have been closed to everybody. The seeder row is the authority.
 *
 * `GuardsTheRegistry::PERMISSION` is the same string on the API side, which
 * is the point: this gate hides a screen whose every call the API would
 * refuse anyway, so the two cannot drift into a screen that loads and then
 * 403s on everything.
 *
 * ===================================================================
 * WHERE IT IS LINKED FROM IS NOT DECIDED HERE
 * ===================================================================
 * The institution console's own navigation (Institution Portal canvas, the
 * `NAVA` list) has no admissions or registration entry at all, so the
 * builder has no designed home in it. Adding one would be a navigation
 * decision this file is not entitled to make. REPORTED — until it is drawn,
 * the screen is reachable by address and absent from the menu.
 */
export default function RegistrationFormBuilderPage() {
  return (
    <PermissionGate require={{ resource: "admissions", action: "manage" }}>
      <RegistrationFormScreen />
    </PermissionGate>
  )
}

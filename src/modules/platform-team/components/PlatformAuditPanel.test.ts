import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  ACTORS,
  readable,
} from "@/modules/platform-team/components/PlatformAuditPanel"

/**
 * The fleet audit log reads two trails now: QHub's own, and a mirror of what
 * the institutions did inside their own portals (README 348-351, G28).
 *
 * Three things follow for this panel, and each is a way the table could lie
 * rather than a preference about how it looks.
 */

describe("the actor-class segments", () => {
  /* MI:7748 — ["All", "Tenant", "QHub", "System"], in that order. */
  it("offers Tenant, in the drawn order", () => {
    expect([...ACTORS]).toEqual(["All", "Tenant", "QHub", "System"])
  })

  /*
   * The segment is the whole of the filter: the panel sends the label as
   * `actorClass` for every segment but All, and the merged read answers
   * "Tenant" by reading the mirror alone. A segment spelt any other way would
   * filter to nothing rather than fail.
   */
  it("spells the class the way the API filters on it", () => {
    expect(ACTORS).toContain("Tenant")
    expect(ACTORS).not.toContain("tenant")
    expect(ACTORS).not.toContain("Institution")
  })
})

describe("the ACTION column's sentences", () => {
  /*
   * The machine-name fallback, which every action without a sentence of its
   * own still gets.
   */
  it("makes an unnamed action readable", () => {
    expect(readable("TENANT_DATA_EXPORT")).toBe("Tenant data export")
    expect(readable("PLATFORM_ROLE_PERMISSIONS_UPDATED")).toBe(
      "Platform role permissions updated"
    )
  })

  /* MI:5240 and MI:5100 both write the acronym; the fallback wrote "Mfa". */
  it("writes MFA as an acronym", () => {
    expect(readable("MFA_POLICY_SCAN")).toBe("MFA policy scan")
    expect(readable("MFA_POLICY_SCAN")).not.toContain("Mfa")
  })

  /*
   * The count in the drawn row — "MFA policy scan — 2 admin accounts flagged
   * without MFA" — is in the audit row's new_values, which neither the paged
   * fleet read nor the cursor feed serves. A sentence is allowed to say less
   * than the canvas; it is not allowed to state a number nothing measured.
   */
  it("does not invent the flagged count", () => {
    expect(readable("MFA_POLICY_SCAN")).not.toMatch(/\d/)
  })

  /*
   * The four provisioning events, which had no sentence at all: the table
   * read them as "Tenant provisioning started" and the rest of the machine
   * names.
   */
  it("says what each provisioning event was", () => {
    expect(readable("TENANT_PROVISIONING_STARTED")).toBe("Provisioning started")
    expect(readable("TENANT_PRIMARY_ADMIN_INVITED")).toBe(
      "Invited the primary admin"
    )
    expect(readable("TENANT_PROVISIONED")).toBe("Provisioning completed")
    expect(readable("TENANT_PROVISIONING_FAILED")).toBe("Provisioning failed")
  })

  /*
   * A started run and a finished one must not read the same, which is the
   * only failure here that would mislead an operator reading the trail.
   */
  it("keeps the four provisioning sentences distinct", () => {
    const sentences = [
      readable("TENANT_PROVISIONING_STARTED"),
      readable("TENANT_PRIMARY_ADMIN_INVITED"),
      readable("TENANT_PROVISIONED"),
      readable("TENANT_PROVISIONING_FAILED"),
    ]

    expect(new Set(sentences).size).toBe(4)
  })

  it("names the two actions whose category moved", () => {
    expect(readable("PLATFORM_INVITE_REVOKED")).toBe(
      "Revoked a platform invitation"
    )
    expect(readable("TENANT_SECRET_SET")).toBe("Stored a tenant secret")
  })

  /*
   * The row prints the entity after the sentence — "· Tenant 12", "· Setting
   * credo_secret_key" — so a sentence that named it too would say it twice.
   */
  it("leaves the entity to the row", () => {
    expect(readable("TENANT_SECRET_SET")).not.toContain("credo")
    expect(readable("TENANT_PROVISIONED")).not.toContain("Tenant")
  })
})

describe("where the live feed starts", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-team/components/PlatformAuditPanel.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  /*
   * The cursor endpoint takes a `platform_audit_logs` id, and a mirrored row
   * carries an id from the mirror's own space offset clear of those
   * (PlatformTeamController::TENANT_ROW_ID_BASE). Starting the poll from the
   * newest row on the page therefore asked for everything after an id no
   * platform row reaches, on any page whose newest row was an institution's:
   * the endpoint accepts it and answers empty every six seconds, so the feed
   * goes quiet under a console still drawing LIVE.
   */
  it("takes the cursor the server served, not the newest row on the page", () => {
    expect(code).toContain("meta?.liveCursor")
    expect(code).not.toContain("(meta?.total ?? 0) === 0")
  })
})

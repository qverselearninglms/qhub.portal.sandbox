import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The drawer's chrome: the header's meta line and data-residency line, the
 * storage chip beside the lifecycle pills, and the footer's tenant reference.
 *
 * What was shipped said less than the draft draws and, in two places, said
 * something the platform cannot support. The header repeated the slug, the
 * plan and the regulator — three facts already visible a row above in the
 * estate table — instead of the five the draft puts there; the data-residency
 * line bundle 13 asked for was nowhere in the header; there was no storage
 * chip at all, so a school over its file quota looked exactly like one at
 * 3%; and the footer's reference was the slug rather than a tenant reference
 * an operator can read out.
 *
 * Every slot the platform does not measure — country, region — renders as the
 * em dash, which is what the estate table beside this drawer already does
 * with its drawn REGION column. Rendered to a string on the server: no DOM,
 * no JSX in this file.
 */
const { infrastructure } = vi.hoisted(() => ({
  infrastructure: { current: undefined as unknown },
}))

vi.mock("@/lib/clients/apiClient", () => ({ default: {} }))

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

vi.mock("@tanstack/react-query", () => ({
  useMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

vi.mock("@/modules/platform-shared/ConfirmProvider", () => ({
  useConfirm: () => vi.fn(async () => false),
}))

vi.mock("@/modules/platform-observability/hooks/use-observability", () => ({
  useInstitutionObservability: () => ({
    data: {
      current: { students: 12_480, stale: false },
      series: [
        { capturedAt: "2026-08-14T02:00:00Z" },
        { capturedAt: "2026-09-13T02:00:00Z" },
      ],
    },
    isPending: false,
    refetch: vi.fn(),
  }),
}))

vi.mock("@/modules/platform-infrastructure/hooks/use-infrastructure", () => ({
  useInfrastructure: () => ({ data: infrastructure.current }),
}))

vi.mock("@/modules/platform-shared/SupportSessionDialog", () => ({
  SupportSessionDialog: () => null,
  SupportSessionFrame: () => null,
}))

vi.mock("@/modules/institutions/drawer/EscalateDialog", () => ({
  EscalateDialog: () => null,
}))

vi.mock("@/modules/institutions/drawer/ExportProfileDialog", () => ({
  ExportProfileDialog: () => null,
  useProfileExport: () => ({ dismiss: vi.fn() }),
}))

vi.mock("@/modules/institutions/drawer/DrawerMenu", () => ({
  DrawerMenu: () => null,
}))

vi.mock("@/modules/institutions/drawer/OverviewTab", () => ({
  OverviewTab: () => null,
}))

vi.mock("@/modules/institutions/drawer/PeopleTab", () => ({
  PeopleTab: () => null,
}))

vi.mock("@/modules/institutions/drawer/FeatureFlagsTab", () => ({
  FeatureFlagsTab: () => null,
}))

vi.mock("@/modules/institutions/drawer/MaintenanceTab", () => ({
  MaintenanceTab: () => null,
}))

vi.mock("@/modules/institutions/drawer/AuditTab", () => ({
  AuditTab: () => null,
}))

vi.mock("@/modules/institutions/drawer/MediaTab", () => ({
  MediaTab: () => null,
}))

vi.mock("@/modules/institutions/drawer/BillingTab", () => ({
  BillingTab: () => null,
}))

vi.mock("@/modules/institutions/drawer/TicketsTab", () => ({
  TicketsTab: () => null,
}))

vi.mock("@/modules/institutions/drawer/BulkImportTab", () => ({
  BulkImportTab: () => null,
}))

vi.mock("@/modules/institutions/drawer/InfrastructureTab", () => ({
  InfrastructureTab: () => null,
}))

import {
  InstitutionDrawer,
  dataHome,
  headerMeta,
  lastCapture,
  storageChip,
  tenantRef,
} from "@/modules/institutions/drawer/InstitutionDrawer"
import type { Infrastructure } from "@/modules/platform-infrastructure/types"
import type { Institution } from "@/modules/institutions/types"

function institution(over: Partial<Institution> = {}): Institution {
  return {
    id: 7,
    uuid: "2f6f0f4e-2a1a-4c5b-9a1e-6c3d0b7f4a11",
    name: "University of Lagos",
    slug: "unilag",
    shortName: "UNILAG",
    status: "ACTIVE",
    plan: "SCALE",
    maintenance: null,
    logoUrl: null,
    supportEmail: "registry@unilag.edu.ng",
    supportPhone: null,
    dedicatedDatabaseServer: false,
    provisionedAt: "2024-02-03T09:00:00Z",
    createdAt: "2023-11-01T09:00:00Z",
    domains: [],
    ...over,
  }
}

function database(
  over: Partial<Infrastructure["database"]> = {}
): Infrastructure["database"] {
  return {
    name: "qhub_unilag",
    dedicated: true,
    host: "db.unilag.edu.ng:3306",
    sslVerified: true,
    bytes: 9_400_000_000,
    trendPct: 2,
    reachable: true,
    migrations: { pending: 0, current: true },
    tables: [],
    ...over,
  }
}

function fileStorage(
  over: Partial<NonNullable<Infrastructure["fileStorage"]>> = {}
): NonNullable<Infrastructure["fileStorage"]> {
  return {
    state: "DONE",
    prefix: "nairobi/",
    bucket: "qhub-tenants",
    region: "af-south-1",
    providerConfigured: true,
    bytesUsed: 8_900_000_000,
    quotaBytes: 10_000_000_000,
    usedPercent: 89,
    overWarningLine: true,
    full: false,
    warnAtPercent: 85,
    trendBytes: 310_000_000,
    migration: {
      totalBytes: null,
      movedBytes: null,
      percent: null,
      batch: 0,
      startedAt: null,
      completedAt: null,
      failedReason: null,
    },
    measuredAt: "2026-09-13T02:00:00Z",
    ...over,
  }
}

function chrome(over: Partial<Institution> = {}): string {
  return renderToStaticMarkup(
    createElement(InstitutionDrawer, {
      institution: institution(over),
      onClose: () => undefined,
    })
  )
}

describe("the header's meta line", () => {
  it("is the drawn five, not the slug and the plan again", () => {
    expect(headerMeta(institution(), "13 Sep")).toBe(
      "— · registry@unilag.edu.ng · prod · tenant since 3 Feb 2024 · last sync 13 Sep"
    )
  })

  it("leaves country as the em dash rather than guessing one", () => {
    // No country or region is recorded against a tenant anywhere in the
    // platform — the estate table draws the same blank in REGION, and bundle
    // 16 dropped the column rather than fill it from the regulator or a
    // domain suffix.
    expect(headerMeta(institution(), "13 Sep").startsWith("— · ")).toBe(true)
  })

  it("falls back to the created day, and to the em dash with neither", () => {
    expect(headerMeta(institution({ provisionedAt: null }), null)).toContain(
      "tenant since 1 Nov 2023"
    )

    expect(
      headerMeta(institution({ provisionedAt: null, createdAt: null }), null)
    ).toContain("tenant since —")
  })

  it("says nothing it cannot read when the window holds no capture", () => {
    // Not "never": the series is the drawer's 30-day window, so an empty one
    // cannot tell a tenant that has never been captured from one whose
    // captures stopped five weeks ago — and the estate row this drawer opens
    // from reads an unwindowed last capture, which would then contradict it.
    expect(headerMeta(institution(), null)).toContain("last sync —")
    expect(headerMeta(institution(), null)).not.toContain("never")
    expect(lastCapture(undefined)).toBeNull()
    expect(lastCapture([])).toBeNull()
  })

  it("reads the last capture, not the first", () => {
    expect(
      lastCapture([
        { capturedAt: "2026-08-14T02:00:00Z" },
        { capturedAt: "2026-09-13T02:00:00Z" },
      ] as never)
    ).toBe("13 Sep")
  })

  it("carries no address when the school has none recorded", () => {
    expect(headerMeta(institution({ supportEmail: null }), "13 Sep")).toContain(
      "— · — · prod"
    )
  })

  it("renders in the header, and the slug line it replaced does not", () => {
    infrastructure.current = undefined

    const markup = chrome()

    expect(markup).toContain(
      "— · registry@unilag.edu.ng · prod · tenant since 3 Feb 2024 · last sync 13 Sep"
    )
    expect(markup).not.toContain("unilag · SCALE")
  })
})

describe("the data-residency line", () => {
  it("says shared cluster, with the region it cannot measure", () => {
    expect(dataHome(undefined, false)).toBe(
      "Shared cluster · — region · managed backups"
    )
  })

  it("names the host and the CA state on a dedicated server", () => {
    expect(dataHome(database(), true)).toBe(
      "Dedicated server · db.unilag.edu.ng:3306 · — region · CA verified · tenant-run backups"
    )
  })

  it("does not claim a verified bundle where there is none", () => {
    expect(dataHome(database({ sslVerified: false }), true)).toContain(
      "· no CA bundle ·"
    )
  })

  it("says neither while the infrastructure answer is still out", () => {
    // The institution record knows WHETHER, never where, so the line can say
    // "dedicated" before the host arrives — but it must not assert a CA
    // bundle it has not seen.
    expect(dataHome(undefined, true)).toBe(
      "Dedicated server · — · — region · — · tenant-run backups"
    )
  })

  it("follows the infrastructure answer over a stale record flag", () => {
    expect(dataHome(database({ dedicated: false }), true)).toContain(
      "Shared cluster"
    )
  })

  it("is drawn in the header, behind the drawn database cylinder", () => {
    infrastructure.current = { database: database() }

    const markup = chrome({ dedicatedDatabaseServer: true })

    expect(markup).toContain(
      "Dedicated server · db.unilag.edu.ng:3306 · — region · CA verified · tenant-run backups"
    )
    expect(markup).toContain('<ellipse cx="12" cy="6" rx="7" ry="2.6"')
  })
})

describe("the storage chip", () => {
  it("appears at the warning line and not a percentage before it", () => {
    expect(storageChip(fileStorage({ usedPercent: 84 }))).toBeNull()
    expect(storageChip(fileStorage({ usedPercent: 85 }))).toBe(
      "STORAGE 85% · quota"
    )
    expect(storageChip(fileStorage({ usedPercent: 89 }))).toBe(
      "STORAGE 89% · quota"
    )
    expect(storageChip(fileStorage({ usedPercent: 100 }))).toBe(
      "STORAGE 100% · quota"
    )
  })

  it("takes the line from the API rather than hardcoding 85", () => {
    // warnAtPercent is served precisely so no screen re-derives it.
    expect(
      storageChip(fileStorage({ usedPercent: 84, warnAtPercent: 80 }))
    ).toBe("STORAGE 84% · quota")

    expect(
      storageChip(fileStorage({ usedPercent: 89, warnAtPercent: 90 }))
    ).toBeNull()
  })

  it("stays away with no quota, and with no answer at all", () => {
    // A percentage of no ceiling is not a percentage. That school's exposure
    // is a different sentence, and the Infrastructure tab says it.
    expect(
      storageChip(fileStorage({ quotaBytes: null, usedPercent: null }))
    ).toBeNull()
    expect(storageChip(null)).toBeNull()
    expect(storageChip(undefined)).toBeNull()
  })

  it("renders over the line, as a control into the tab that can fix it", () => {
    infrastructure.current = { fileStorage: fileStorage() }

    expect(chrome()).toContain("STORAGE 89% · quota")
  })

  it("is absent below the line", () => {
    infrastructure.current = {
      fileStorage: fileStorage({ usedPercent: 22, overWarningLine: false }),
    }

    expect(chrome()).not.toContain("STORAGE")
  })
})

describe("the footer", () => {
  it("carries a tenant reference, not the slug", () => {
    expect(tenantRef("2f6f0f4e-2a1a-4c5b-9a1e-6c3d0b7f4a11")).toBe(
      "TEN-2F6F0F · prod"
    )
  })

  it("renders that reference and the DPA line", () => {
    infrastructure.current = undefined

    const markup = chrome()

    expect(markup).toContain("TEN-2F6F0F · prod")
    expect(markup).toContain("DPA signed · data resides in —")

    // The sentence it replaced asserted a residency off a boolean on the
    // institution record; where the data sits is now the header's line, read
    // from the infrastructure answer.
    expect(markup).not.toContain("data resides on the shared cluster")
  })
})

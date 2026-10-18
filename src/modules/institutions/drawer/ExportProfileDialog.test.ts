import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * Exporting an institution's profile (MI:3351, MI:4600-4640).
 *
 * The drawer's footer had "View audit log" and nothing else on that side of
 * the divider, so the only caller of the export endpoint in the whole console
 * was a usage panel nothing imports. The control is drawn first in that group,
 * and the modal behind it is drawn in three states — what the archive holds
 * and what it never holds, the run, and the prepared link.
 *
 * The ready state is the one that matters: the link is handed to the
 * institution itself, the recipient has no account here, and it lapses in a
 * day. So the state has to say when, in the reader's Lagos clock, and that a
 * lapsed link is re-exported rather than renewed.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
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
    data: { current: { students: 12_480, stale: false } },
    isPending: false,
    refetch: vi.fn(),
  }),
}))

// The drawer header's data-residency line and storage chip read what the
// school runs on. This suite is about the export modal, so the answer is
// simply absent — and the react-query mock above exports no useQuery for the
// hook to reach for.
vi.mock("@/modules/platform-infrastructure/hooks/use-infrastructure", () => ({
  useInfrastructure: () => ({ data: undefined }),
}))

vi.mock("@/modules/platform-shared/SupportSessionDialog", () => ({
  SupportSessionDialog: () => null,
  SupportSessionFrame: () => null,
}))

vi.mock("@/modules/institutions/drawer/EscalateDialog", () => ({
  EscalateDialog: () => null,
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
  ExportProfileDialog,
  exportPhase,
  expiryLine,
  type PreparedExport,
  type ProfileExport,
} from "@/modules/institutions/drawer/ExportProfileDialog"
import { InstitutionDrawer } from "@/modules/institutions/drawer/InstitutionDrawer"
import type { Institution } from "@/modules/institutions/types"

const LINK: PreparedExport = {
  url: "https://api.qhub.qverselearning.org/api/platform/exports/unilag/2f6f0f4e2a1a4c5b9a1e6c3d0b7f4a1100000000?expires=1787832300&signature=4kf29d",
  // 13:05 UTC is 14:05 on the Lagos clock, which does not move all year.
  expiresAt: "2026-08-27T13:05:00.000Z",
}

const source = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/institutions/drawer/InstitutionDrawer.tsx"
  ),
  "utf8"
)

function held(over: Partial<ProfileExport> = {}): ProfileExport {
  return {
    phase: "idle",
    link: null,
    start: () => undefined,
    dismiss: () => undefined,
    ...over,
  }
}

function modal(over: Partial<ProfileExport> = {}): string {
  return renderToStaticMarkup(
    createElement(ExportProfileDialog, {
      name: "University of Lagos",
      profileExport: held(over),
      onClose: () => undefined,
    })
  )
}

/**
 * The words the operator actually reads.
 *
 * The bar's keyframes are a `<style>` block carrying "0%", "100%" and "250%",
 * and this suite asserts the run quotes no percentage — so the stylesheet goes
 * before the tags do.
 */
function plain(markup: string): string {
  return decoded(
    markup.replace(/<style[^>]*>[\s\S]*?<\/style>/g, "").replace(/<[^>]*>/g, "")
  )
    .replace(/\s+/g, " ")
    .trim()
}

/**
 * The escapes the server renderer adds on the way into markup, undone.
 *
 * `&amp;` is the `&` a signed URL carries between its expiry and its
 * signature. `&#x27;` is how the renderer writes a straight apostrophe — the
 * body copy carries two of them since the &apos; sweep, and neither is
 * visible on screen, so asserting around them would pin the renderer instead
 * of the copy. Same treatment as CustomDomainCard.test.ts's `reads`.
 */
function decoded(markup: string): string {
  return markup.replace(/&amp;/g, "&").replace(/&#x27;/g, "'")
}

function institution(): Institution {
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
    supportEmail: null,
    supportPhone: null,
    dedicatedDatabaseServer: false,
    provisionedAt: null,
    createdAt: null,
    domains: [],
  }
}

describe("which state the modal is in", () => {
  it("is idle until an export has been asked for", () => {
    expect(exportPhase(false, null)).toBe("idle")
  })

  it("is running while the request is in flight", () => {
    expect(exportPhase(true, null)).toBe("running")
  })

  it("is ready once a link has come back", () => {
    expect(exportPhase(false, LINK)).toBe("ready")
  })

  it("shows the new run rather than the link it is about to replace", () => {
    expect(exportPhase(true, LINK)).toBe("running")
  })
})

describe("when the link stops working", () => {
  it("reads the expiry on the Lagos clock, day first", () => {
    expect(expiryLine(LINK.expiresAt)).toBe(
      "Expires in 24h — 27 Aug · 14:05 WAT"
    )
  })

  it("is the Lagos day, not the UTC one, either side of midnight", () => {
    // 23:30Z on the 27th is already 00:30 on the 28th in Lagos.
    expect(expiryLine("2026-08-27T23:30:00.000Z")).toBe(
      "Expires in 24h — 28 Aug · 00:30 WAT"
    )
  })

  it("is an em dash when the instant cannot be read, never a guess", () => {
    expect(expiryLine("")).toBe("Expires in 24h — — WAT")
    expect(expiryLine("not a date")).toBe("Expires in 24h — — WAT")
  })

  it("is not formatted in the reader's own locale or zone", () => {
    const dialog = readFileSync(
      path.resolve(
        process.cwd(),
        "src/modules/institutions/drawer/ExportProfileDialog.tsx"
      ),
      "utf8"
    )

    expect(dialog).toContain("dayTimeWat")
    expect(dialog).not.toContain("toLocale")
  })
})

describe("the idle state", () => {
  const markup = modal()

  it("names the institution in its title, as drawn", () => {
    expect(plain(markup)).toContain("Export profile — University of Lagos")
  })

  it("says what the archive holds and what it never holds", () => {
    expect(plain(markup)).toContain(
      "The export contains the institution record, health history, invoices, tickets, audit events and configuration — as JSON + CSV in one archive. Credentials, API keys and learner personal data are never included. Large exports run server-side; you'll be notified when it's ready."
    )
  })

  it("draws the exclusions in bold, where the weight is drawn", () => {
    expect(markup).toContain(
      "<b>Credentials, API keys and learner personal data are never included.</b>"
    )
  })

  it("offers Cancel and Start export, and nothing a run has not produced", () => {
    expect(plain(markup)).toContain("Cancel")
    expect(plain(markup)).toContain("Start export")
    expect(plain(markup)).not.toContain("Collecting records")
    expect(plain(markup)).not.toContain("PREPARED LINK")
  })
})

describe("the running state", () => {
  const markup = modal({ phase: "running" })

  it("says what it is doing and that leaving does not stop it", () => {
    expect(plain(markup)).toContain("Collecting records…")
    expect(plain(markup)).toContain(
      "Safe to close — the export continues server-side and lands in your notifications."
    )
  })

  it("quotes no percentage, because the endpoint reports none", () => {
    // The drawn run carries {{ exPctN }}% (MI:4622). The export is one
    // request that streams no progress, so the bar sweeps — the same answer
    // the bulk import's commit gives on this same surface — rather than
    // animating a number nobody measured.
    expect(plain(markup)).not.toMatch(/\d+\s*%/)
    expect(markup).toContain("qhub-export-sweep")
  })

  it("keeps the drawn bar treatment", () => {
    expect(markup).toContain(
      "linear-gradient(90deg, var(--accent), var(--series2))"
    )
  })

  it("offers nothing to press mid-run", () => {
    expect(plain(markup)).not.toContain("Start export")
    expect(plain(markup)).not.toContain("Done")
  })
})

describe("the ready state", () => {
  const markup = modal({ phase: "ready", link: LINK })

  it("says the export is ready, downloadable, and logged", () => {
    expect(plain(markup)).toContain(
      "Export ready — Download archive · this export was logged."
    )
  })

  it("points Download archive at the signed link itself", () => {
    expect(decoded(markup)).toContain(`href="${LINK.url}"`)
  })

  it("labels the link for what the operator does with it", () => {
    expect(plain(markup)).toContain(
      "PREPARED LINK — FOR HANDING TO THE INSTITUTION"
    )
    expect(plain(markup)).toContain(LINK.url)
    expect(markup).toContain('class="qhub-mono"')
  })

  it("says when it lapses, and that a lapsed link is re-exported not renewed", () => {
    expect(plain(markup)).toContain("Expires in 24h — 27 Aug · 14:05 WAT")
    expect(plain(markup)).toContain(
      "· signed for this file only · after it lapses, generate a new export; the link cannot be renewed"
    )
  })

  it("closes on Done, with nothing left to start", () => {
    expect(plain(markup)).toContain("Done")
    expect(plain(markup)).not.toContain("Start export")
    expect(plain(markup)).not.toContain("Collecting records")
  })
})

describe("the footer control that opens it", () => {
  const footer = renderToStaticMarkup(
    createElement(InstitutionDrawer, {
      institution: institution(),
      onClose: () => undefined,
    })
  )

  it("is there at all — it was the missing entry point", () => {
    expect(footer).toContain("Export profile")
  })

  it("sits before View audit log, as drawn (MI:3351)", () => {
    expect(footer.indexOf("Export profile")).toBeLessThan(
      footer.indexOf("View audit log")
    )
  })

  it("is offered on a live institution, not only a departing one", () => {
    // Drawn on the left of the divider with View audit log, outside the
    // lifecycle group — an export is not part of winding an institution down.
    expect(footer.indexOf("Export profile")).toBeLessThan(
      footer.indexOf("Suspend tenant")
    )
  })

  it("holds the export above the modal, so closing it abandons nothing", () => {
    // The drawn running state promises the run is safe to close. That is only
    // true while the mutation outlives the modal, so the drawer owns it and
    // hands it down.
    expect(source).toMatch(/const profileExport = useProfileExport\(/)
    expect(source).toMatch(/profileExport=\{profileExport\}/)
  })

  it("clears a finished export on close, so the next press prepares a fresh one", () => {
    expect(source).toMatch(/profileExport\.dismiss\(\)/)
  })
})

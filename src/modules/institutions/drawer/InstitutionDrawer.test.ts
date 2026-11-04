import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The drawer's footer is where an institution's portal is closed, reopened or
 * wound down, and each of those controls owes the operator the same beat: what
 * happens, to whom, and whether it can be undone.
 *
 * The shipped bodies were shorter than the drawn ones and said less — the
 * suspend beat did not say how many learners lose access mid-session or that
 * the primary admin is told, the archive beat did not name the 24-month NDPR
 * retention, and reopening took no beat at all. These pin the drawn wording
 * (MI:6241, MI:6247-6249, MI:6255, MI:6261-6263).
 *
 * They also pin the control that was missing entirely: with no "Offboard…" in
 * the footer, the four-step offboarding tracker could never appear on any
 * institution. It is drawn beside Resume and Restore, but it is offered on
 * ARCHIVED only — requestOffboarding refuses anything else outright
 * ("Archive this institution first."), so the drawn suspended placement would
 * be a control that can only ever be refused.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
const { students } = vi.hoisted(() => ({
  students: { current: undefined as number | undefined },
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
    data: { current: { students: students.current, stale: false } },
    isPending: false,
    refetch: vi.fn(),
  }),
}))

// The header's data-residency line and storage chip read what the school
// runs on. This suite is about the footer's lifecycle beats, so the answer is
// simply absent.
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
  InstitutionDrawer,
  archiveConfirm,
  learnerCount,
  offboardConfirm,
  offboardPost,
  offboardReasonReady,
  offboardRequest,
  resumeConfirm,
  suspendConfirm,
  suspendLearners,
  ownerInitials,
  ownerName,
  ownerWhen,
} from "@/modules/institutions/drawer/InstitutionDrawer"
import type { Institution } from "@/modules/institutions/types"

function institution(status: Institution["status"]): Institution {
  return {
    id: 7,
    uuid: "2f6f0f4e-2a1a-4c5b-9a1e-6c3d0b7f4a11",
    name: "University of Lagos",
    slug: "unilag",
    shortName: "UNILAG",
    status,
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

const source = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/institutions/drawer/InstitutionDrawer.tsx"
  ),
  "utf8"
)

const confirmSource = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/platform-shared/ConfirmProvider.tsx"
  ),
  "utf8"
)

function footer(status: Institution["status"]): string {
  return renderToStaticMarkup(
    createElement(InstitutionDrawer, {
      institution: institution(status),
      onClose: () => undefined,
    })
  )
}

describe("the suspend beat", () => {
  it("says what closes, who loses access, what survives and who is told", () => {
    students.current = 12_480

    expect(suspendConfirm("University of Lagos", 12_480)).toEqual({
      title: "Suspend University of Lagos?",
      body: "Suspension closes the tenant portal on its very next request — 12,480 learners and all staff lose access mid-session. Data, billing and history are untouched. You can resume at any time; resuming is immediate. This action is logged and the tenant's primary admin is notified.",
      label: "Suspend tenant",
      danger: true,
    })
  })

  it("no longer says only that nothing is deleted", () => {
    const { body } = suspendConfirm("University of Lagos", 1)

    expect(body).not.toContain("Their portal closes on the next request")
    expect(body).toContain("mid-session")
    expect(body).toContain("primary admin is notified")
  })

  it("carries a count it has actually read, and an em dash when it has not", () => {
    expect(learnerCount(12_480)).toBe("12,480")
    expect(learnerCount(0)).toBe("0")
    expect(learnerCount(undefined)).toBe("—")
    expect(suspendConfirm("Ridgemont", undefined).body).toContain(
      "— learners and all staff"
    )
  })

  it("keeps the em dash for unmeasured, not for not-yet-arrived", async () => {
    const reread = vi.fn(async () => 12_480)

    // The first read has landed: quote it, ask nothing again.
    expect(await suspendLearners(false, 12_480, reread)).toBe(12_480)
    expect(reread).not.toHaveBeenCalled()

    // Clicked inside the first read: wait for it rather than telling the
    // operator the count could not be measured when nobody has tried yet.
    expect(await suspendLearners(true, undefined, reread)).toBe(12_480)
    expect(reread).toHaveBeenCalledTimes(1)

    // The tenant database genuinely did not answer. That IS the em dash.
    expect(await suspendLearners(false, undefined, reread)).toBeUndefined()
  })

  it("waits for that read at the click, not after the beat", () => {
    expect(source).toMatch(/await suspendLearners\(\s*countPending,/)
  })
})

describe("the archive beat", () => {
  it("names the retention, the invoices and the restore, as drawn", () => {
    expect(archiveConfirm("University of Lagos")).toEqual({
      title: "Archive University of Lagos?",
      body: "Archiving is for institutions leaving the platform in good standing: the portal closes, data is kept in full for 24 months (NDPR retention), invoices remain collectable, and the tenant can be restored without loss. After 24 months data is erased on schedule.",
      label: "Archive tenant",
      danger: true,
    })
  })

  it("affirms with the act, not the bare word", () => {
    expect(archiveConfirm("Ridgemont").label).toBe("Archive tenant")
  })
})

describe("reopening", () => {
  it("takes a beat of its own, in the drawn words", () => {
    expect(resumeConfirm("University of Lagos")).toEqual({
      title: "Resume University of Lagos?",
      body: "The portal reopens immediately for all learners and staff. The suspension stays in the audit history.",
      label: "Resume tenant",
    })
  })

  it("is not dressed as a destructive act", () => {
    expect(resumeConfirm("Ridgemont").danger).toBeUndefined()
  })
})

describe("the offboarding request", () => {
  it("says that asking starts nothing, in the drawn words", () => {
    expect(offboardConfirm("University of Lagos")).toEqual({
      title: "Request offboarding of University of Lagos?",
      body: "Requesting only asks — no clock starts. A second owner must approve (you cannot approve your own request); approval starts the 30-day clock; a full export must be delivered to the institution before erasure is even possible; erasure writes a certificate counting everything destroyed. Cancelling is available right up to erasure.",
      label: "Request offboarding",
      danger: true,
    })
  })

  it("holds its affirmative shut until the reason says something", () => {
    expect(offboardReasonReady("")).toBe(false)
    expect(offboardReasonReady("   ")).toBe(false)
    expect(offboardReasonReady("no")).toBe(false)
    expect(offboardReasonReady("  x  ")).toBe(false)
    expect(offboardReasonReady("Merging into the federal system")).toBe(true)
  })

  it("holds it shut at nineteen characters and opens at twenty", () => {
    // README:1505-1507 rules the floor at twenty, over the five characters
    // this carried before. The boundary is the whole of the ruling, so both
    // sides of it are pinned here.
    expect("Our contract ended.").toHaveLength(19)
    expect(offboardReasonReady("Our contract ended.")).toBe(false)

    expect("Their contract ended").toHaveLength(20)
    expect(offboardReasonReady("Their contract ended")).toBe(true)

    // Padding is not a reason, so the floor is measured after the trim the
    // post does anyway.
    expect(offboardReasonReady("   Our contract ended.   ")).toBe(false)
    expect(offboardReasonReady("   Their contract ended   ")).toBe(true)
  })

  it("counts the floor the way the API counts it, above the basic plane", () => {
    // The API's `min:20` is measured by mb_strlen, which counts code points.
    // Ten emoji are twenty UTF-16 units and ten characters, so a `.length`
    // floor here would open the affirmative on a reason the post refuses.
    const ten = "\u{1F600}".repeat(10)
    expect(ten).toHaveLength(20)
    expect(offboardReasonReady(ten)).toBe(false)

    const twenty = "\u{1F600}".repeat(20)
    expect(twenty).toHaveLength(40)
    expect(offboardReasonReady(twenty)).toBe(true)
  })

  it("carries the drawn words into the ONE shared confirm, over a reason field", () => {
    const request = offboardRequest("University of Lagos", () => undefined)

    // The words are the drawn confirm's, unchanged — the field is the only
    // addition, exactly as D-30's quota confirm adds only its input.
    expect(request.title).toBe(offboardConfirm("University of Lagos").title)
    expect(request.body).toBe(offboardConfirm("University of Lagos").body)
    expect(request.label).toBe("Request offboarding")
    expect(request.danger).toBe(true)

    // The ruled sentence, character for character (README:1505-1507), and the
    // accessible name is the same sentence because it is the only one drawn.
    expect(request.field).toMatchObject({
      label:
        "Why is this institution leaving? This lands in the erasure certificate.",
      placeholder:
        "Why is this institution leaving? This lands in the erasure certificate.",
      initial: "",
      multiline: true,
      ready: offboardReasonReady,
    })
  })

  it("is not a second dialog hand-copied beside the shared one", () => {
    // README:68-72 — every consequential action routes through the one
    // confirm, offboarding named among them. The canvas agrees: dOffboard is
    // itself a confirm({…}) call (MI:6261).
    expect(source).toMatch(/await confirm\(\s*offboardRequest\(/)
    expect(source).not.toContain("OffboardDialog")
    expect(source).not.toContain('role="alertdialog"')
  })

  it("hands every keystroke back to the caller", () => {
    const typed: string[] = []

    offboardRequest("X", (v) => typed.push(v)).field?.onChange("Merging")

    expect(typed).toEqual(["Merging"])
  })

  it("draws that reason inside the shared dialog, as the drawn modal draws it", async () => {
    const actual = await vi.importActual<
      typeof import("@/modules/platform-shared/ConfirmProvider")
    >("@/modules/platform-shared/ConfirmProvider")

    const field = offboardRequest("X", () => undefined).field

    if (field === undefined) {
      throw new Error("the offboarding request must carry its reason")
    }

    const markup = renderToStaticMarkup(
      createElement(actual.ConfirmFieldRow, {
        field,
        onSubmit: () => undefined,
      })
    )

    expect(markup).toContain("<textarea")
    expect(markup).toContain(
      'aria-label="Why is this institution leaving? This lands in the erasure certificate."'
    )
    expect(markup).toContain(
      'placeholder="Why is this institution leaving? This lands in the erasure certificate."'
    )
  })

  it("holds the shared dialog's affirmative shut below the floor", async () => {
    const actual = await vi.importActual<
      typeof import("@/modules/platform-shared/ConfirmProvider")
    >("@/modules/platform-shared/ConfirmProvider")

    const field = offboardRequest("X", () => undefined).field

    expect(actual.affirmativeReady(field, "")).toBe(false)
    expect(actual.affirmativeReady(field, "no")).toBe(false)
    // The ruled floor reaches the button, not just the helper beside it.
    expect(actual.affirmativeReady(field, "Our contract ended.")).toBe(false)
    expect(actual.affirmativeReady(field, "Their contract ended")).toBe(true)
    expect(
      actual.affirmativeReady(field, "Merging into the federal system")
    ).toBe(true)
    // A field with no floor — every confirm written before this one — is
    // always reachable, so an empty quota still means "clear it".
    expect(
      actual.affirmativeReady(
        { label: "Q", initial: "", onChange: () => {} },
        ""
      )
    ).toBe(true)
  })

  it("is the affirmative that reads it, not just its colour", () => {
    // Both the disabled attribute and the click consult the same gate, so a
    // one-character reason cannot reach the mutation by keyboard either.
    expect(confirmSource).toMatch(
      /const ready = affirmativeReady\(field, fieldValue\)/
    )
    expect(confirmSource).toMatch(/disabled=\{!ready\}/)
    expect(confirmSource).toMatch(
      /onClick=\{\(\) => \{\s*if \(ready\) settle\(true\)/
    )
  })

  it("posts the reason the API requires, trimmed", () => {
    expect(offboardPost("  Merging into the federal system  ")).toEqual({
      path: "offboard",
      body: { reason: "Merging into the federal system" },
    })
  })
})

describe("the footer's lifecycle controls", () => {
  it("offers a suspended institution Resume, and no Offboard… it cannot use", () => {
    const markup = footer("SUSPENDED")

    expect(markup).toContain("Resume tenant")
    // Drawn beside Resume (MI:3359-3360), withheld here: requestOffboarding
    // aborts unless the tenant is ARCHIVED, so offering it on a suspended
    // institution is a control that 409s on every press.
    expect(markup).not.toContain("Offboard…")
  })

  it("offers an archived institution Restore and Offboard…", () => {
    const markup = footer("ARCHIVED")

    expect(markup).toContain("Restore")
    expect(markup).toContain("Offboard…")
  })

  it("never offers to offboard an institution that is still serving", () => {
    const markup = footer("ACTIVE")

    expect(markup).toContain("Suspend tenant")
    expect(markup).toContain("Archive")
    expect(markup).not.toContain("Offboard…")
  })

  it("offers Offboard… on archived alone — the one status the API accepts", () => {
    expect(footer("ARCHIVED")).toContain("Offboard…")
    expect(footer("ACTIVE")).not.toContain("Offboard…")
    expect(footer("SUSPENDED")).not.toContain("Offboard…")
    expect(footer("PROVISIONING")).not.toContain("Offboard…")
  })

  it("takes every lifecycle change through its beat, reopening included", () => {
    // Reopening used to call the mutation straight from the click. It is the
    // one of the four that is not destructive, which is exactly why it was
    // the one that lost its beat.
    expect(source).toMatch(/await confirm\(\s*resumeConfirm\(/)
    expect(source).toMatch(/await confirm\(\s*archiveConfirm\(/)
    expect(source).toMatch(/await confirm\(\s*suspendConfirm\(/)
    expect(source).not.toMatch(
      /onClick=\{\(\) => act\.mutate\(\{ path: "resume"/
    )
  })
})

describe("the drawer's Programmes tab", () => {
  /**
   * THE DRAWER MOUNTS IT WITH THE SCHOOL'S ID.
   *
   * Read off the source rather than rendered, because this file mocks
   * DrawerMenu away and mounting the whole drawer pulls in every tab. The id
   * The component is `ProgrammesScreen`, which holds the two drawn tabs; the
   * id is the point, because three shipped tabs take a prop literally named
   * `institution` that holds the school's NAME string, so passing the wrong
   * one of the two is a mistake this file invites. The menu entry itself —
   * key, label, icon, position — is asserted in
   * src/modules/platform-programmes/components/drawer-entry.test.ts, where
   * the real DrawerMenu can render.
   */
  it("mounts the tab with the institution's id", () => {
    /*
     * Matched in two pieces rather than as one literal: prettier breaks the
     * branch across three lines, so a single-line expectation passes only
     * until the file is next formatted. The two halves are what matter — the
     * key the dispatch compares, and the id it hands over.
     */
    expect(source).toContain('{tab === "programmes" && (')
    expect(source).toContain("<ProgrammesScreen")
    expect(source).toContain("tenantId={institution.id}")

    /*
     * AND B144 §B1's LINK IS WIRED. The sentence names "the Lecturers tab",
     * which only this drawer has — so the drawer is the only mount that can
     * honour it, and the standalone /platform/programmes page draws the same
     * sentence as plain guidance. A screen mounted here WITHOUT the callback
     * would show a signpost to a tab that is one click away and not offer the
     * click.
     */
    expect(source).toContain('onOpenLecturers={() => setTab("lecturers")}')
  })
})

describe("the header's owner row (MI:2411)", () => {
  it("takes initials from spaces AND dots, so an initialled name is not '.R'", () => {
    expect(ownerInitials("A. Rivera")).toBe("AR")
    expect(ownerInitials("Chidi Agu")).toBe("CA")
    expect(ownerInitials("ops")).toBe("O")
  })

  it("keeps at most two, as drawn", () => {
    expect(ownerInitials("One Two Three Four")).toBe("OT")
  })

  it("names the operator when there is one", () => {
    expect(ownerName({ name: "A. Rivera", at: null, email: "", how: "" })).toBe(
      "A. Rivera"
    )
  })

  it("uses the canvas's own words when nobody is recorded", () => {
    // Drawn copy (`dOwnName`'s else branch), which is why the row ships for a
    // school with no provisioning row instead of disappearing.
    expect(ownerName(null)).toBe("not recorded")
    expect(ownerName(undefined)).toBe("not recorded")
  })

  it("appends the DAY it was deployed, not the time", () => {
    // `dOwnHWhen` is the day half of the canvas's stamp.
    const when = ownerWhen({
      name: "A. Rivera",
      at: "2026-09-13T09:30:00Z",
      email: "a.rivera@qhub.io",
      how: "Deployed with the onboarding wizard",
    })

    expect(when.startsWith(" · ")).toBe(true)
    expect(when).not.toMatch(/\d\d:\d\d/)
  })

  it("appends nothing at all when there is no timestamp", () => {
    // A separator with nothing after it is worse than no separator.
    expect(ownerWhen({ name: "A. Rivera", at: null, email: "", how: "" })).toBe(
      ""
    )
    expect(ownerWhen(null)).toBe("")
  })
})

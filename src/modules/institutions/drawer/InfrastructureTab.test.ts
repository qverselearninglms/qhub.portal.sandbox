import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The Infrastructure tab's one rule is that it opens READ-ONLY: a 30-minute
 * write window has to be deliberately opened, every named operation states
 * its own effect and is confirmed, and both the switch and the operation are
 * audited (README 1544-1551, canvas MI:6975-7005).
 *
 * These pin the three ways that rule used to leak — a switch that opened the
 * window on a single click, a generic per-operation body that said the same
 * thing about all four, and a migrate button wired straight to its mutation
 * so that every click with writes closed earned a 409 toast — plus the
 * bundle-19 placard (MI:3056-3061) that replaced the bundle-14 one.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

vi.mock("@/modules/platform-infrastructure/hooks/use-infrastructure", () => ({
  useInfrastructure: () => ({ data: undefined, isPending: true }),
  useRetryDomain: () => ({ isPending: false, mutate: vi.fn() }),
  useMigrateStorage: () => ({ isPending: false, mutate: vi.fn() }),
  useInfrastructureOperation: () => ({ isPending: false, mutate: vi.fn() }),
  useRestoreBackup: () => ({ isPending: false, mutate: vi.fn() }),
  useSetStorageQuota: () => ({ isPending: false, mutate: vi.fn() }),
  useComputeGate: () => ({ isPending: false, mutate: vi.fn() }),
}))

vi.mock("@/modules/platform-shared/ConfirmProvider", () => ({
  useConfirm: () => vi.fn(async () => false),
}))

vi.mock("@/modules/platform-settings/hooks/use-platform-settings", () => ({
  useMfaStatus: () => ({ data: { enabled: true } }),
}))

// The secrets card reads and writes through react-query directly, which needs
// a provider this file deliberately does not stand up — these tests render to
// a string with no DOM. Its own copy and its gates are pinned in
// SecretsCard.test.ts; here it only has to not be the reason the tab fails to
// render.
vi.mock("@/modules/institutions/drawer/SecretsCard", () => ({
  SecretsCard: () => null,
}))

// The restore POST is proved against the client it actually calls, so the
// route in the URL is pinned rather than described.
vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}))

// The primary admin line reads and writes through react-query directly, and
// B144 §G12 moved it onto this tab — so this suite, which stands up no
// QueryClient, now has one component in its tree that needs the three hooks.
//
// MOCKED RATHER THAN STUBBED TO NULL, which is how the two other react-query
// cards above are handled: the card is the subject of §G12's assertion at the
// foot of this file, so it has to actually render. Mocking the hooks is the
// same answer OverviewTab.test.ts gives in this directory, and it keeps the
// no-DOM rule — nothing here mounts a provider.
//
// The answers are the row's opening state: no invitation read yet, no press
// out, nothing to invalidate. Its states are pinned in OverviewTab.test.ts.
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: undefined, isError: false, error: undefined }),
  useMutation: () => ({ mutate: vi.fn() }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

import {
  BackupsCard,
  InfrastructureTab,
  enableWritesConfirm,
  migrateStorageConfirm,
  nextWritesOperation,
  operationConfirm,
  permitted,
  quotaConfirm,
  quotaInstruction,
  restoreArmed,
  restoreConfirm,
  writesStillOpen,
  writesToggleLabel,
} from "@/modules/institutions/drawer/InfrastructureTab"
import type { ConfirmRequest } from "@/modules/platform-shared/ConfirmProvider"
import apiClient from "@/lib/clients/apiClient"
import { dayTimeWat } from "@/lib/datetime"
import { infrastructureService } from "@/modules/platform-infrastructure/services/infrastructure.service"
import type { InfraBackup } from "@/modules/platform-infrastructure/types"

const markup = renderToStaticMarkup(
  createElement(InfrastructureTab, {
    tenantId: 7,
    institution: "University of Lagos",
    slug: "unilag",
  })
)

const source = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/institutions/drawer/InfrastructureTab.tsx"
  ),
  "utf8"
)

// The restore hook is pinned the same way the call site is: what it
// invalidates cannot be observed from a suite with no QueryClient in it, and
// it is the difference between a stale tab and a correct one.
const hookSource = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/platform-infrastructure/hooks/use-infrastructure.ts"
  ),
  "utf8"
)

// Overview is read as SOURCE and not as markup because no suite renders that
// tab — it is the only way to assert that B144 §G12's move left nothing
// behind. See the foot of this file.
const overviewSource = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/institutions/drawer/OverviewTab.tsx"
  ),
  "utf8"
)

/** A confirm that records what it was asked and answers as told. */
function stubConfirm(answer: boolean) {
  const asked: ConfirmRequest[] = []

  return {
    asked,
    confirm: async (request: ConfirmRequest) => {
      asked.push(request)

      return answer
    },
  }
}

const NEVER = async (): Promise<boolean> => {
  throw new Error("the confirm dialog should not have been raised")
}

describe("the write window switch", () => {
  it("cannot open the window without the operator confirming it", async () => {
    const { confirm, asked } = stubConfirm(false)

    await expect(
      nextWritesOperation(false, "University of Lagos", confirm)
    ).resolves.toBeNull()
    expect(asked).toHaveLength(1)
  })

  it("opens it only once the confirm is accepted", async () => {
    const { confirm } = stubConfirm(true)

    await expect(
      nextWritesOperation(false, "University of Lagos", confirm)
    ).resolves.toBe("enableWrites")
  })

  it("closes an open window with no confirmation beat", async () => {
    await expect(
      nextWritesOperation(true, "University of Lagos", NEVER)
    ).resolves.toBe("disableWrites")
  })

  it("asks the drawn question, naming the institution", async () => {
    const { confirm, asked } = stubConfirm(false)

    await nextWritesOperation(false, "Makerere", confirm)

    expect(asked[0]).toEqual({
      title: "Enable writes for this session?",
      body: "Infrastructure operations open read-only, like a support session. Enabling writes lets the named operations below run against Makerere's live database for the next 30 minutes. The switch, and every operation, is written to the audit trail.",
      label: "Enable writes · 30 min",
      danger: true,
    })
    expect(enableWritesConfirm("Makerere")).toEqual(asked[0])
  })

  it("is the only thing the switch can do — no bare mutate remains", () => {
    expect(source).toMatch(/onClick=\{\(\) => void onToggleWrites\(\)\}/)
    expect(source).toMatch(
      /const next = await nextWritesOperation\(enabled, institution, confirm\)/
    )
    expect(source).not.toMatch(/run\.mutate\(\{ kind: "enableWrites" \}\)/)
  })
})

describe("the switch label", () => {
  it("says the tab is read-only while the window is closed", () => {
    expect(writesToggleLabel(undefined)).toBe(
      "Read-only · enable writes for this session"
    )
    expect(
      writesToggleLabel({
        enabled: false,
        expiresAt: null,
        openedBy: null,
        minutes: 30,
      })
    ).toBe("Read-only · enable writes for this session")
  })

  it("counts the open window down in minutes, not to a clock time", () => {
    const now = Date.parse("2026-09-19T10:00:00Z")

    expect(
      writesToggleLabel(
        {
          enabled: true,
          expiresAt: "2026-09-19T10:12:00Z",
          openedBy: "A. Rivera",
          minutes: 30,
        },
        now
      )
    ).toBe("Writes enabled · 12 min left · turn off")
  })

  it("never counts below zero once the window has run out", () => {
    const now = Date.parse("2026-09-19T10:00:00Z")

    expect(
      writesToggleLabel(
        {
          enabled: true,
          expiresAt: "2026-09-19T09:30:00Z",
          openedBy: "A. Rivera",
          minutes: 30,
        },
        now
      )
    ).toBe("Writes enabled · 0 min left · turn off")
  })

  it("renders the read-only label on a tab nobody has opened", () => {
    expect(markup).toContain("Read-only · enable writes for this session")
    expect(markup).not.toContain("Enable writes for this session<")
    expect(markup).not.toContain("Writes open · until")
  })
})

const SHUT = () => false
const OPEN = () => true

describe("every operation", () => {
  it("runs nothing while the window is closed, and says why", async () => {
    let blocked = 0

    await expect(
      permitted(
        SHUT,
        migrateStorageConfirm("University of Lagos"),
        NEVER,
        () => {
          blocked += 1
        }
      )
    ).resolves.toBe(false)
    expect(blocked).toBe(1)
  })

  it("runs nothing when the confirm is declined", async () => {
    const { confirm, asked } = stubConfirm(false)

    await expect(
      permitted(OPEN, migrateStorageConfirm("X"), confirm, () => {
        throw new Error("an open window must not raise the blocked banner")
      })
    ).resolves.toBe(false)
    expect(asked).toHaveLength(1)
  })

  it("runs only with the window open and the confirm accepted", async () => {
    const { confirm } = stubConfirm(true)

    await expect(
      permitted(OPEN, migrateStorageConfirm("X"), confirm, () => {
        throw new Error("an open window must not raise the blocked banner")
      })
    ).resolves.toBe(true)
  })

  it("re-reads the window after the dialog, so one that ran out blocks", async () => {
    let open = true
    let blocked = 0

    await expect(
      permitted(
        () => open,
        migrateStorageConfirm("X"),
        async () => {
          // The 30 minutes elapse while the dialog sits on screen.
          open = false

          return true
        },
        () => {
          blocked += 1
        }
      )
    ).resolves.toBe(false)
    // The operator sees the read-only band, not a generic failure toast.
    expect(blocked).toBe(1)
  })

  it("reads the live window, never the one captured at render", () => {
    expect(source).toMatch(/const writesRef = useRef\(writes\)/)
    expect(source).toMatch(/writesRef\.current = writes/)
    // A `() => enabled` thunk would be just as stale as the boolean was:
    // the handler closes over the render it was created in.
    expect(source).toMatch(
      /const windowOpen = \(\) => writesStillOpen\(writesRef\.current\)/
    )
  })

  it("counts a window whose 30 minutes have run out as shut", () => {
    const opened = {
      enabled: true,
      expiresAt: "2026-09-19T10:30:00Z",
      openedBy: "A. Rivera",
      minutes: 30,
    }

    expect(writesStillOpen(opened, Date.parse("2026-09-19T10:29:00Z"))).toBe(
      true
    )
    expect(writesStillOpen(opened, Date.parse("2026-09-19T10:31:00Z"))).toBe(
      false
    )
    expect(writesStillOpen(undefined)).toBe(false)
    expect(
      writesStillOpen({
        enabled: false,
        expiresAt: null,
        openedBy: null,
        minutes: 30,
      })
    ).toBe(false)
  })

  it("does not shut the window over an expiry it cannot read", () => {
    expect(
      writesStillOpen({
        enabled: true,
        expiresAt: "not a date",
        openedBy: "A. Rivera",
        minutes: 30,
      })
    ).toBe(true)
  })

  it("is asked through that one gate at every call site", () => {
    // A floor, not an exact count: two other slices add controls to this
    // tab, and a new one routed through the gate is the right thing to do.
    expect(
      (source.match(/await permitted\(/g) ?? []).length
    ).toBeGreaterThanOrEqual(3)
    expect(source).toMatch(/onMigrate=\{\(\) => void onMigrateStorage\(\)\}/)
    expect(source).not.toMatch(
      /onMigrate=\{\(\) => migrateStorage\.mutate\(\)\}/
    )
  })

  it("cannot be started twice while one is still running", () => {
    // The restore joined this flag rather than getting one of its own: an
    // operation that rewrites the database while a migration is mid-flight,
    // or a second one on top of the first, is the same accident whichever of
    // the two was clicked second.
    expect(source).toMatch(
      /const opBusy =\s*run\.isPending \|\| setQuota\.isPending \|\| restore\.isPending/
    )
    expect(source).toMatch(/disabled=\{opBusy\}/)
  })

  it("tells the file storage card about the window, so it dims too", () => {
    expect(source).toMatch(/writesEnabled=\{enabled\}/)
    expect(source).toMatch(/onBlocked=\{blockedBanner\}/)
  })
})

describe("the per-operation confirmation", () => {
  const op = (kind: "backup" | "migrate" | "rotate" | "quota") => ({
    kind,
    label: {
      backup: "Take backup now",
      migrate: "Re-run migrations",
      rotate: "Rotate DB credentials",
      quota: "Set storage quota",
    }[kind],
    mark: "+ net-new" as const,
    note: "",
  })

  it("names the operation and the institution in its title", () => {
    expect(
      operationConfirm(op("backup"), "University of Lagos", "qhub_unilag").title
    ).toBe("Take backup now — University of Lagos?")
    expect(operationConfirm(op("rotate"), "Makerere", "qhub_mak").title).toBe(
      "Rotate DB credentials — Makerere?"
    )
  })

  it("states what a backup does, naming the database", () => {
    expect(
      operationConfirm(op("backup"), "University of Lagos", "qhub_unilag")
    ).toEqual({
      title: "Take backup now — University of Lagos?",
      body: "A full snapshot of qhub_unilag is written to the backup store. The tenant is not interrupted.",
      label: "Take backup now",
      danger: false,
    })
  })

  it("states what re-running migrations does", () => {
    expect(operationConfirm(op("migrate"), "X", "qhub_x").body).toBe(
      "Pending migrations run in order and stop at the first failure. Nothing is rolled back — a failed migration leaves the schema where it stopped, logged."
    )
  })

  it("states what a rotation does to open connections", () => {
    expect(operationConfirm(op("rotate"), "X", "qhub_x").body).toBe(
      "A new secret is generated into encrypted storage and the tenant's connections cut over on their next cycle. The old credential stays valid for 24 hours, then dies."
    )
  })

  it("states that a quota is a ceiling and touches no data", () => {
    expect(operationConfirm(op("quota"), "X", "qhub_x").body).toBe(
      "The quota is a soft ceiling: the tenant is warned at 85% and blocked from new uploads at 100%. Existing data is never touched."
    )
  })

  it("no longer says the same generic thing about all four", () => {
    expect(source).not.toMatch(/This runs against \$\{institution\}/)
    expect(
      new Set([
        operationConfirm(op("backup"), "X", "qhub_x").body,
        operationConfirm(op("migrate"), "X", "qhub_x").body,
        operationConfirm(op("rotate"), "X", "qhub_x").body,
        operationConfirm(op("quota"), "X", "qhub_x").body,
      ]).size
    ).toBe(4)
  })

  it("asks the drawn question before a file move", () => {
    expect(migrateStorageConfirm("University of Lagos")).toEqual({
      title: "Migrate University of Lagos's files to object storage?",
      body: "A one-time move. During it the school's files exist in two places and reads keep serving from local disk — nothing goes missing mid-move. Local copies are deleted only after every file verifies at the destination. It can be safely retried from where it stopped.",
      label: "Start migration",
      danger: false,
    })
  })
})

describe("the quota value", () => {
  it("is typed into the tab, never into a browser prompt", () => {
    expect(source).not.toMatch(/window\.prompt/)
  })

  it("is collected by the confirm that explains what a quota does (D-30)", () => {
    const request = quotaConfirm("X", "qhub_x", "50", 21_000_000_000, () => {})

    expect(request.title).toBe("Set storage quota — X?")
    expect(request.body).toBe(
      operationConfirm(
        {
          kind: "quota",
          label: "Set storage quota",
          mark: "+ net-new",
          note: "",
        },
        "X",
        "qhub_x"
      ).body
    )
    expect(request.field).toEqual({
      label: "Storage quota in gigabytes",
      unit: "GB",
      hint: "21.0 GB / 50.0 GB · 42% · Leave empty to clear it.",
      initial: "50",
      numeric: true,
      onChange: expect.any(Function),
    })
  })

  it("hands every keystroke back to the caller", () => {
    const typed: string[] = []
    const request = quotaConfirm("X", "qhub_x", "50", 21_000_000_000, (v) =>
      typed.push(v)
    )

    request.field?.onChange("120")

    expect(typed).toEqual(["120"])
  })

  it("draws that input inside the dialog, with its unit and its hint", async () => {
    const actual = await vi.importActual<
      typeof import("@/modules/platform-shared/ConfirmProvider")
    >("@/modules/platform-shared/ConfirmProvider")

    const field = quotaConfirm(
      "X",
      "qhub_x",
      "50",
      21_000_000_000,
      () => {}
    ).field

    if (field === undefined) {
      throw new Error("the quota confirm must carry its input")
    }

    const dialog = renderToStaticMarkup(
      createElement(actual.ConfirmFieldRow, { field, onSubmit: () => {} })
    )

    expect(dialog).toContain('aria-label="Storage quota in gigabytes"')
    expect(dialog).toContain('type="number"')
    expect(dialog).toContain('value="50"')
    expect(dialog).toContain("GB")
    expect(dialog).toContain("Leave empty to clear it.")
  })

  /**
   * Bundle 67 ruling 24 (README:1508-1509): the confirm carries the GB
   * stepper AND the current usage beside it. Before it, the dialog asked for
   * a ceiling without ever saying what was already under it.
   */
  it("shows the current usage against the ceiling in force, in the shipped quota-row format (ruling 24)", () => {
    // 21 GB of database — what this ceiling governs — under a 50 GB ceiling.
    const hint = quotaConfirm("X", "qhub_x", "50", 21_000_000_000, () => {})
      .field?.hint

    // Only the FORMAT is the storage card's (FileStorageCard.tsx:298):
    // used / ceiling · percent.
    expect(hint).toContain("21.0 GB / 50.0 GB · 42%")
    // …and the shipped instruction line is still there, word for word.
    expect(hint).toContain("Leave empty to clear it.")
  })

  it("shows the used side and no invented ceiling when no quota is set", () => {
    const hint = quotaConfirm("X", "qhub_x", "", 21_000_000_000, () => {}).field
      ?.hint

    expect(hint).toBe("21.0 GB / — · Leave empty to clear it.")
    // A ceiling that does not exist is never drawn as a number, and never as
    // 0% full either.
    expect(hint).not.toMatch(/%/)
    expect(hint).not.toMatch(/\/ 0/)
  })

  it("says only the shipped line while there is no usage figure to show", () => {
    const hint = quotaConfirm("X", "qhub_x", "50", null, () => {}).field?.hint

    expect(hint).toBe("Leave empty to clear it.")
  })

  /**
   * The field writes tenants.storage_quota_bytes, which caps the DATABASE,
   * and the API's own 85% warning compares that ceiling against the database
   * bytes (TenantInfrastructureService.php:136-142). So the figure beside the
   * input has to be database.bytes. volume.usedBytes is the whole droplet's
   * `/` — identical for every institution and moving when an unrelated tenant
   * writes — and fileStorage.bytesUsed answers a second, separate ceiling.
   * Both are pinned out negatively: volume.usedBytes legitimately stays in
   * the file for the shared-volume row, so presence alone proves nothing.
   */
  it("measures the usage against the same database bytes the quota warning is computed from", () => {
    const start = source.indexOf(
      "quotaConfirm(",
      source.indexOf("await permitted(")
    )
    const end = source.indexOf("(value) => {", start)

    if (start === -1 || end === -1) {
      throw new Error("the quota confirm call site moved")
    }

    // The arguments only, comments dropped: the line above the figure names
    // the field it is deliberately NOT reading, and a token check would trip
    // over the warning itself.
    const args = source
      .slice(start, end)
      .split("\n")
      .filter((line) => !line.trim().startsWith("//"))
      .join("\n")

    expect(args).toContain("data?.database.bytes ?? null")
    // Presence alone proves nothing for the negatives: volume.usedBytes
    // legitimately stays in the file for the shared-volume row (:810).
    expect(args).not.toContain("volume.usedBytes")
    expect(args).not.toContain("fileStorage.bytesUsed")
  })

  it("reaches the API in bytes", () => {
    expect(quotaInstruction("50")).toEqual({ set: 50_000_000_000 })
    expect(quotaInstruction(" 2.5 ")).toEqual({ set: 2_500_000_000 })
    expect(source).toMatch(
      /setQuota\.mutate\("clear" in instruction \? null : instruction\.set\)/
    )
  })

  it("clears the ceiling on an empty field, the one way back from 100%", () => {
    expect(quotaInstruction("")).toEqual({ clear: true })
    expect(quotaInstruction("   ")).toEqual({ clear: true })
  })

  it("treats a non-number, zero or negative as no instruction at all", () => {
    expect(quotaInstruction("0")).toBeNull()
    expect(quotaInstruction("-5")).toBeNull()
    expect(quotaInstruction("plenty")).toBeNull()
  })
})

describe("the named operations list", () => {
  it("says a rotated secret goes to encrypted storage, not to a vault", () => {
    expect(markup).toContain(
      "new secret to encrypted storage; old one valid 24h"
    )
    expect(markup).not.toContain("new secret to the vault")
  })

  it("keeps the four drawn operations and their effects", () => {
    expect(markup).toContain(
      "snapshot to the backup store; appears in history below"
    )
    expect(markup).toContain("runs pending migrations only — never rolls back")
    expect(markup).toContain("soft ceiling with a warning at 85%")
  })
})

describe("the tier-3 placard", () => {
  it("records that the provider is decided", () => {
    expect(markup).toContain(
      "Provider decided — files AWS S3, compute DigitalOcean. Three opens remain:"
    )
  })

  it("lists the three opens that are actually open", () => {
    expect(markup).toContain("Region ⚠")
    expect(markup).toContain(
      "Cape Town is the candidate, shown above as a displayed fact — never a chooser. Pending an NDPA legal read."
    )
    expect(markup).toContain("Who pays")
    expect(markup).toContain(
      "Per-school storage appears on someone&#x27;s invoice. Commercial decision, unresolved."
    )
    expect(markup).toContain("Accounts")
    expect(markup).toContain(
      "The current DO account is temporary; production moves. Nothing on these screens names an account, deliberately."
    )
  })

  it("drops the bundle-14 rows the decision superseded", () => {
    expect(markup).not.toContain("Not provisioned")
    expect(markup).not.toContain("Object storage / buckets")
    expect(markup).not.toContain("Per-school volumes / droplets")
    expect(markup).not.toContain("DigitalOcean API")
  })
})

/**
 * Restore, the one operation on this tab that overwrites what a school
 * already has (bundle 67 ruling 25, README:1510-1511).
 *
 * Until this it was a sentence under the backup rows and nothing else — the
 * card promised "typed confirmation naming the institution" with no control
 * to type into. These pin the control the ruling asks for and, above all, the
 * arm: a restore must not be reachable from a stray click.
 */
const READY_BACKUP: InfraBackup = {
  id: 42,
  reference: "bk_20260918_2200",
  bytes: 2_100_000_000,
  status: "READY",
  isPreRestore: false,
  createdAt: "2026-09-18T21:00:00Z",
  completedAt: "2026-09-18T21:04:00Z",
  // `where` is the disk, not a phrase: the API serialises
  // 'where' => $b->disk (TenantInfrastructureService.php:800) and takeBackup
  // writes 'local' (:463). The fixture said "local disk", which is not a
  // value the wire can carry.
  where: "local",
}

const OFFSITE_BACKUP: InfraBackup = {
  ...READY_BACKUP,
  id: 44,
  reference: "bk_20260917_2200",
  createdAt: "2026-09-17T21:00:00Z",
  completedAt: "2026-09-17T21:05:00Z",
  where: "spaces",
}

const RUNNING_BACKUP: InfraBackup = {
  ...READY_BACKUP,
  id: 43,
  reference: "bk_20260919_0900",
  status: "RUNNING",
  createdAt: "2026-09-19T08:00:00Z",
  completedAt: null,
}

function backupsMarkup(props: Partial<Parameters<typeof BackupsCard>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(BackupsCard, {
      backups: [READY_BACKUP, RUNNING_BACKUP],
      onRestore: () => {},
      writesEnabled: true,
      busy: false,
      ...props,
    })
  )
}

describe("the restore control", () => {
  it("offers the drawn row link on a finished backup", () => {
    // MI:3122, with the single-character ellipsis it is drawn with.
    expect(backupsMarkup()).toContain("Restore…")
    expect(backupsMarkup()).not.toContain("Restore...")
  })

  it("offers it once — on the READY row, never on the one still running", () => {
    const markup = backupsMarkup()

    expect(markup.match(/Restore…/g) ?? []).toHaveLength(1)
    // The service refuses an unfinished backup by name
    // (TenantInfrastructureService.php:603-607); a control that exists only
    // to be refused is the dead prose this card already had one of.
    expect(
      renderToStaticMarkup(
        createElement(BackupsCard, {
          backups: [RUNNING_BACKUP],
          onRestore: () => {},
          writesEnabled: true,
          busy: false,
        })
      )
    ).not.toContain("Restore…")
  })

  it("withholds it on a dump this server cannot read", () => {
    // The service refuses a non-local dump by name — "That backup is not on
    // this server — only a local dump can be restored."
    // (TenantInfrastructureService.php:616-619) — so offering it on that row
    // would be a live control whose only possible outcome is a failure
    // toast. Same rule as the unfinished row above it.
    const markup = renderToStaticMarkup(
      createElement(BackupsCard, {
        backups: [OFFSITE_BACKUP],
        onRestore: () => {},
        writesEnabled: true,
        busy: false,
      })
    )

    expect(markup).toContain("spaces")
    expect(markup).not.toContain("Restore…")
  })

  it("offers it on a row whose disk the API left empty, as the service does", () => {
    // The service resolves an empty disk to local — `($backup->disk ?: 'local')`
    // (TenantInfrastructureService.php:616) — so the row must not be stricter
    // than the operation behind it.
    expect(
      renderToStaticMarkup(
        createElement(BackupsCard, {
          backups: [{ ...READY_BACKUP, where: "" }],
          onRestore: () => {},
          writesEnabled: true,
          busy: false,
        })
      )
    ).toContain("Restore…")
  })

  it("keeps the caption that promised it, word for word", () => {
    expect(backupsMarkup()).toContain(
      "Restore is a named operation: typed confirmation naming the institution, then a fresh backup is taken before the restore runs."
    )
  })

  it("is a real button, not the canvas anchor", () => {
    const markup = backupsMarkup()

    // Bundle 65 ruling 8 (README:1418-1419): buttons are real buttons to a
    // keyboard. The drawn accent treatment stays.
    expect(markup).toContain('type="button"')
    expect(markup).not.toContain('href="#restore"')
    expect(markup).toContain("color:var(--accent)")
  })

  it("dims while the write window is shut, like the operations beside it", () => {
    expect(backupsMarkup({ writesEnabled: false })).not.toContain(
      "color:var(--accent)"
    )
    // Dimmed, not withheld: the press is still handed back so the tab raises
    // exactly one read-only band.
    expect(backupsMarkup({ writesEnabled: false })).toContain("Restore…")
  })

  it("goes dead while another operation is still running", () => {
    expect(backupsMarkup({ busy: true })).toContain("disabled=")
    expect(backupsMarkup({ busy: false })).not.toContain("disabled=")
  })
})

describe("the typed restore confirmation", () => {
  const request = restoreConfirm("University of Lagos", READY_BACKUP, () => {})

  it("is inert until the institution's name is typed exactly", () => {
    const ready = request.field?.ready

    if (ready === undefined) {
      throw new Error("the restore confirm must hold its affirmative shut")
    }

    expect(ready("")).toBe(false)
    expect(ready("University")).toBe(false)
    // Case-sensitive, because the API compares with !== and would refuse
    // this post (TenantInfrastructureService.php:595).
    expect(ready("university of lagos")).toBe(false)
    expect(ready("UNIVERSITY OF LAGOS")).toBe(false)
    expect(ready("University of Lagos!")).toBe(false)
  })

  it("arms on the name, and on the name with the whitespace the API trims", () => {
    const ready = request.field?.ready

    expect(ready?.("University of Lagos")).toBe(true)
    expect(ready?.("  University of Lagos  ")).toBe(true)
  })

  it("is the same gate the posting code checks, exported to be provable", () => {
    expect(restoreArmed("University of Lagos", "University of Lagos")).toBe(
      true
    )
    expect(restoreArmed("University of Lagos", " University of Lagos\n")).toBe(
      true
    )
    expect(restoreArmed("University of Lagos", "university of lagos")).toBe(
      false
    )
    expect(restoreArmed("Makerere", "")).toBe(false)
    // An enforcement point open on the empty string is not one.
    expect(restoreArmed("", "")).toBe(false)
    expect(restoreArmed("", "   ")).toBe(false)
  })

  it("names the backup's own date and that current data is replaced", () => {
    // The row's own stamp, through the same function the row renders it
    // with, so the dialog and the row it opened from cannot disagree.
    expect(request.body).toContain(dayTimeWat("2026-09-18T21:00:00Z"))
    expect(request.body).toContain(
      "University of Lagos's current data is replaced with the backup from "
    )
    // The caption's promise, repeated at the moment it is relied on.
    expect(request.body).toContain(
      "A fresh backup is taken before the restore runs."
    )
  })

  it("carries no string this slice authored", () => {
    // Both clauses are already on this card or in the ruling: "current data
    // is replaced" is ruling 25's own phrase (README:1510-1511), the second
    // sentence is the shipped caption's tail (MI:3125).
    expect(request.body).toBe(
      "University of Lagos's current data is replaced with the backup from " +
        dayTimeWat("2026-09-18T21:00:00Z") +
        ". A fresh backup is taken before the restore runs."
    )
  })

  it("asks in this tab's named-operation shape, and reads as destructive", () => {
    expect(request.title).toBe("Restore — University of Lagos?")
    // The drawn ellipsis says a dialog follows; inside the dialog it has.
    expect(request.label).toBe("Restore")
    expect(request.danger).toBe(true)
  })

  it("asks for the name in this drawer's own shipped words", () => {
    // Character for character the strings the destroy-volume arm beside it
    // already ships for the same value and the same gate
    // (ComputeCard.tsx:526-527). Two irreversible controls in one drawer must
    // not ask for the institution's name in two different sentences.
    expect(request.field?.label).toBe("Type the institution's name to confirm")
    expect(request.field?.placeholder).toBe("Type the institution's full name")
    expect(request.field?.initial).toBe("")
  })

  it("hands every keystroke back to the caller", () => {
    const typed: string[] = []
    const watched = restoreConfirm("Makerere", READY_BACKUP, (v) =>
      typed.push(v)
    )

    watched.field?.onChange("Maker")
    watched.field?.onChange("Makerere")

    expect(typed).toEqual(["Maker", "Makerere"])
  })

  it("holds the dialog's own affirmative shut until it arms", async () => {
    const actual = await vi.importActual<
      typeof import("@/modules/platform-shared/ConfirmProvider")
    >("@/modules/platform-shared/ConfirmProvider")

    expect(actual.affirmativeReady(request.field, "")).toBe(false)
    expect(actual.affirmativeReady(request.field, "University of Lago")).toBe(
      false
    )
    expect(actual.affirmativeReady(request.field, "University of Lagos")).toBe(
      true
    )
  })

  it("draws that field inside the dialog, with the name to type in it", async () => {
    const actual = await vi.importActual<
      typeof import("@/modules/platform-shared/ConfirmProvider")
    >("@/modules/platform-shared/ConfirmProvider")

    const field = request.field

    if (field === undefined) {
      throw new Error("the restore confirm must carry its input")
    }

    const dialog = renderToStaticMarkup(
      createElement(actual.ConfirmFieldRow, { field, onSubmit: () => {} })
    )

    expect(dialog).toContain(
      'aria-label="Type the institution&#x27;s name to confirm"'
    )
    expect(dialog).toContain(
      'placeholder="Type the institution&#x27;s full name"'
    )
    expect(dialog).toContain('value=""')
    // A name is typed, not stepped.
    expect(dialog).not.toContain('type="number"')
  })

  it("is refused outside the write window, the way the other named ops are", async () => {
    let blocked = 0

    await expect(
      permitted(SHUT, request, NEVER, () => {
        blocked += 1
      })
    ).resolves.toBe(false)
    expect(blocked).toBe(1)
  })

  it("runs nothing when the dialog is declined", async () => {
    const { confirm, asked } = stubConfirm(false)

    await expect(
      permitted(OPEN, request, confirm, () => {
        throw new Error("an open window must not raise the blocked banner")
      })
    ).resolves.toBe(false)
    expect(asked).toHaveLength(1)
  })
})

describe("the restore post", () => {
  it("goes through the gate, and checks the typed name again before posting", () => {
    const start = source.indexOf(
      "const onRestore = async (backup: InfraBackup)"
    )
    const end = source.indexOf("const onOp = async (op: Op)", start)

    if (start === -1 || end === -1) {
      throw new Error("the restore call site moved")
    }

    const site = source.slice(start, end)

    // The window and the confirm, through the one gate every operation here
    // takes — never a mutation wired straight to the control.
    expect(site).toMatch(/await permitted\(\s*windowOpen,\s*restoreConfirm\(/)
    // `ready` holds the dialog's affirmative shut; this is what posts, and a
    // control whose only gate lives in the dialog it opened has none.
    expect(site).toContain(
      "if (!restoreArmed(institution, typedName.current)) return"
    )
    expect(site).toMatch(/restore\.mutate\(\{/)
    expect(site).toContain("backupId: backup.id")
    expect(site).toContain("confirm: typedName.current.trim()")
    // One post per confirmed restore.
    expect(site.match(/restore\.mutate\(/g) ?? []).toHaveLength(1)
  })

  it("drops every cache read out of the database it replaced", () => {
    const start = hookSource.indexOf("export function useRestoreBackup")

    if (start === -1) {
      throw new Error("the restore hook moved")
    }

    const hook = hookSource.slice(
      start,
      hookSource.indexOf("export function", start + 1)
    )

    // Not `infrastructureKeys.tenant` — that is what migrate, backup and
    // rotate invalidate, and none of those replaces the school's rows. A
    // restore does, so the institution record and the drawer's people, audit,
    // media and billing tabs are all holding rows from a database that no
    // longer exists.
    expect(hook).not.toContain("queryKey: infrastructureKeys.tenant")
    // Both arms: a restore that stopped part-way still changed what is there.
    expect(hook.match(/invalidateQueries\(\)/g) ?? []).toHaveLength(2)

    // The operations that do NOT replace the rows stay narrow, so this is a
    // distinction the file keeps rather than a blanket it fell into.
    const ops = hookSource.slice(
      hookSource.indexOf("export function useInfrastructureOperation"),
      start
    )

    expect(ops).toContain("queryKey: infrastructureKeys.tenant(tenantId)")
  })

  it("reaches the restore route for that one backup, once", async () => {
    const post = vi.mocked(apiClient.post)

    post.mockClear()
    post.mockResolvedValue({ data: null } as never)

    await infrastructureService.restoreBackup(7, 42, "University of Lagos")

    expect(post).toHaveBeenCalledTimes(1)
    expect(post).toHaveBeenCalledWith(
      "/platform/tenants/7/infrastructure/backups/42/restore",
      { confirm: "University of Lagos" },
      { access_token: true }
    )
  })
})

/**
 * WHICH TAB THE PRIMARY ADMIN LINE IS ON — B144 §G12: "the Primary admin line
 * sits under the domain card on Infrastructure."
 *
 * It used to be mounted on Overview, at the top of that tab's right-hand
 * column, and `PrimaryAdminCard`'s own docblock records why: bundle 67 ruling
 * 37 named the domain card as the line's neighbour, the domain card is drawn
 * and shipped HERE, and the lift would not move a card no ruling had asked it
 * to touch. §G12 settles it the other way round — the line moves.
 *
 * SO WHAT HAS TO HOLD IS AN ORDER, NOT A PRESENCE. "Under the domain card" is
 * the whole of the instruction, and a mount that landed at the top of this
 * tab's column would satisfy "on Infrastructure" while reading as under
 * nothing. Both indices are checked so that a card which stopped rendering
 * cannot pass as a card which rendered in the right place.
 *
 * "Primary admin" is the card's own heading — a module-local const in
 * OverviewTab.tsx, not an export. The WORD is pinned in OverviewTab.test.ts;
 * here it is only how the card is located in the markup.
 */
describe("the primary admin line's place (B144 §G12)", () => {
  it("renders under the custom domain card", () => {
    const domain = markup.indexOf("Custom domain")
    const admin = markup.indexOf("Primary admin")

    expect(domain).toBeGreaterThan(-1)
    expect(admin).toBeGreaterThan(-1)
    expect(admin).toBeGreaterThan(domain)
  })

  it("is mounted here once and on Overview not at all", () => {
    expect(source.split("<PrimaryAdminCard").length - 1).toBe(1)
    expect(overviewSource.split("<PrimaryAdminCard").length - 1).toBe(0)
  })
})

/* ─────────── two authored sentences the canvas does not draw ──────────── */

/**
 * Both cards close where the canvas closes them.
 *
 * The Database card's canvas (:3185-3200) ends after its table rows and
 * draws nothing under them; `ifBackups` (:3319) is a bare loop with no empty
 * branch. Each had gained a sentence of its own.
 *
 * The Backups one also was not TRUE for most of the time it was on screen:
 * the tab mounts that card empty while the panel is loading, so a school
 * whose backups were still arriving read a sentence saying it had none.
 */
describe("the Infrastructure cards author no copy of their own", () => {
  const SOURCE = readFileSync(
    path.join(
      process.cwd(),
      "src/modules/institutions/drawer/InfrastructureTab.tsx"
    ),
    "utf8"
  )
  const BARE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, "").replace(
    /(^|[^:"'`])\/\/.*$/gm,
    "$1"
  )

  it("closes the Database card after its rows, as drawn", () => {
    expect(BARE).not.toContain("InnoDB")
    expect(BARE).not.toContain("exact totals")
  })

  it("gives Backups no empty state, because the canvas gives it none", () => {
    expect(BARE).not.toContain("None taken yet.")
  })

  it("still draws the cards themselves", () => {
    // So the two deletions above cannot be satisfied by an empty file.
    expect(BARE).toContain("Backups")
    expect(BARE).toContain("TABLE")
  })
})

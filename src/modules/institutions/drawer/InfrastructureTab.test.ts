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

import {
  InfrastructureTab,
  enableWritesConfirm,
  migrateStorageConfirm,
  nextWritesOperation,
  operationConfirm,
  permitted,
  quotaConfirm,
  quotaInstruction,
  writesStillOpen,
  writesToggleLabel,
} from "@/modules/institutions/drawer/InfrastructureTab"
import type { ConfirmRequest } from "@/modules/platform-shared/ConfirmProvider"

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
    expect(source).toMatch(
      /const opBusy = run\.isPending \|\| setQuota\.isPending/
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
    const request = quotaConfirm("X", "qhub_x", "50", () => {})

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
      hint: "Leave empty to clear it.",
      initial: "50",
      numeric: true,
      onChange: expect.any(Function),
    })
  })

  it("hands every keystroke back to the caller", () => {
    const typed: string[] = []
    const request = quotaConfirm("X", "qhub_x", "50", (v) => typed.push(v))

    request.field?.onChange("120")

    expect(typed).toEqual(["120"])
  })

  it("draws that input inside the dialog, with its unit and its hint", async () => {
    const actual = await vi.importActual<
      typeof import("@/modules/platform-shared/ConfirmProvider")
    >("@/modules/platform-shared/ConfirmProvider")

    const field = quotaConfirm("X", "qhub_x", "50", () => {}).field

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

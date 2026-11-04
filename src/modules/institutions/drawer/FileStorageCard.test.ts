import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  FileStorageCard,
  pressMigrate,
} from "@/modules/institutions/drawer/FileStorageCard"
import type { Infrastructure } from "@/modules/platform-infrastructure/types"

/**
 * The storage card states three things it cannot measure and must not guess
 * at: the provider, the bucket and the region. Bundle 19 closed that decision,
 * so the card now states it — AWS S3, s3://qhub-tenants/<slug>/, af-south-1 ·
 * Cape Town — instead of reading whatever the local config happens to hold.
 * These pin that, the no-quota row (which used to say "No ceiling set" and so
 * hid the usage), the over-quota line's deliberate omission of a notification
 * nobody sends yet, and the writes gate on the migrate controls.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */

type Storage = NonNullable<Infrastructure["fileStorage"]>

function storage(over: Partial<Storage> = {}): Storage {
  return {
    state: "DONE",
    prefix: "unilag",
    // Config values that are NOT what the card shows any more.
    bucket: "qhub-sandbox-bucket",
    region: "eu-west-1",
    providerConfigured: true,
    bytesUsed: 9_556_302_233,
    quotaBytes: 10_737_418_240,
    usedPercent: 89,
    overWarningLine: false,
    full: false,
    warnAtPercent: 85,
    trendBytes: null,
    migration: {
      totalBytes: null,
      movedBytes: null,
      percent: null,
      batch: 13,
      startedAt: null,
      completedAt: null,
      failedReason: null,
    },
    measuredAt: null,
    ...over,
  }
}

function markup(
  over: Partial<Storage> = {},
  props: { writesEnabled?: boolean } = {}
): string {
  return renderToStaticMarkup(
    createElement(FileStorageCard, {
      storage: storage(over),
      onMigrate: () => {},
      migrating: false,
      ...props,
    })
  )
}

/** What an operator reads, with the drawn spans flattened out of the way. */
function text(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function buttonStyle(html: string): string {
  const found = html.match(/<button[^>]*style="([^"]*)"/)

  if (!found) throw new Error("no button rendered")

  return found[1]
}

describe("the file storage header", () => {
  it("states the decided provider, prefix rule and region", () => {
    expect(text(markup())).toContain(
      "File storage + net-new AWS S3 · per-school prefix + net-new · region Cape Town ⚠ pending NDPA legal read"
    )
  })

  it("says the same thing before a bucket exists", () => {
    const before = markup({ state: "LOCAL", providerConfigured: false })

    expect(text(before)).toContain(
      "AWS S3 · per-school prefix + net-new · region Cape Town ⚠ pending NDPA legal read"
    )
    expect(before).not.toContain("not provisioned yet")
  })

  it("no longer reads the bucket and region back off config", () => {
    expect(markup()).not.toContain("qhub-sandbox-bucket")
    expect(markup()).not.toContain("eu-west-1")
  })
})

describe("the migrated rows", () => {
  it("renders the prefix under the one bucket, with its trailing slash", () => {
    expect(markup()).toContain("s3://qhub-tenants/unilag/")
  })

  it("does not double the slash when the slug already carries one", () => {
    expect(markup({ prefix: "unilag/" })).toContain("s3://qhub-tenants/unilag/")
  })

  it("shows a dash when no prefix has been written yet", () => {
    expect(markup({ prefix: null })).not.toContain("s3://qhub-tenants")
  })

  it("names the region as a fact, with the legal read still open", () => {
    expect(text(markup())).toContain(
      "Region af-south-1 · Cape Town ⚠ pending legal read"
    )
  })

  it("keeps the footer on IAM policy rather than convention", () => {
    expect(text(markup())).toContain(
      "One IAM credential per school, scoped to its prefix — S3 policy, not convention. The database-per-school rule, applied to files."
    )
    expect(markup()).not.toContain("One credential per school")
  })
})

describe("the quota row", () => {
  it("shows usage against the ceiling when there is one", () => {
    expect(text(markup())).toContain("Quota 8.9 GB / 10 GB · 89%")
    // The bar only means something against a ceiling.
    expect(markup()).toContain("height:6px")
  })

  it("still shows the usage when no ceiling is set, and what that costs", () => {
    const none = markup({
      quotaBytes: null,
      usedPercent: null,
      bytesUsed: 2_791_728_742,
    })

    expect(text(none)).toContain(
      "Quota 2.6 GB / — · no quota set — nothing warns before the disk does; set one from Named operations"
    )
    expect(none).not.toContain("No ceiling set")
  })

  it("draws no bar and no weight when there is nothing to be a share of", () => {
    const none = markup({ quotaBytes: null, usedPercent: null })

    // No ceiling is not 0% full.
    expect(none).not.toContain("height:6px")
    // The quota cell itself, drawn with no weight of its own.
    expect(none).toContain("font-size:12px;font-weight:500;color:var(--txt4)")
  })

  it("does not claim the school was told it is over the line", () => {
    const over = text(markup({ overWarningLine: true, usedPercent: 89 }))

    expect(over).toContain(
      "Over the 85% warning line — uploads are blocked at 100%. Raise the quota or help them prune."
    )
    expect(over).not.toContain("notified")
  })
})

describe("the migrate controls under the writes gate", () => {
  it("dims the migrate button while the writes window is shut", () => {
    const shut = markup(
      { state: "LOCAL", bytesUsed: 2_038_431_744 },
      { writesEnabled: false }
    )

    expect(shut).toContain("Migrate to object storage…")
    expect(buttonStyle(shut)).toContain("border:1px solid var(--line2)")
    expect(buttonStyle(shut)).toContain("color:var(--txt4)")
  })

  it("draws it live once the window is open", () => {
    const open = markup(
      { state: "LOCAL", bytesUsed: 2_038_431_744 },
      { writesEnabled: true }
    )

    expect(buttonStyle(open)).toContain("border:1px solid var(--line-strong)")
    expect(buttonStyle(open)).toContain("color:var(--txt2)")
  })

  it("dims the resume button on a failed move the same way", () => {
    const shut = markup({ state: "FAILED" }, { writesEnabled: false })

    expect(shut).toContain("Retry from batch 14")
    expect(buttonStyle(shut)).toContain("background:var(--line-strong)")
    expect(buttonStyle(shut)).toContain("color:var(--txt4)")
  })

  it("draws the resume button as the accent action once writes are open", () => {
    const open = markup({ state: "FAILED" }, { writesEnabled: true })

    expect(buttonStyle(open)).toContain("background:var(--accent)")
    expect(buttonStyle(open)).toContain("color:#fff")
  })

  it("offers nothing to press when there is nowhere to move to", () => {
    const nowhere = markup({ state: "LOCAL", providerConfigured: false })

    expect(nowhere).not.toContain("<button")
  })

  it("raises the read-only band instead of a refusal while writes are shut", () => {
    const onMigrate = vi.fn()
    const onBlocked = vi.fn()

    pressMigrate({ writesEnabled: false, onMigrate, onBlocked })

    expect(onMigrate).not.toHaveBeenCalled()
    expect(onBlocked).toHaveBeenCalledOnce()
  })

  it("hands a shut-window press back when given no way to raise the band", () => {
    const onMigrate = vi.fn()

    // The tab holds the same gate in front of the mutation, so this is the
    // band again — never a dead button.
    pressMigrate({ writesEnabled: false, onMigrate })

    expect(onMigrate).toHaveBeenCalledOnce()
  })

  it("runs the migration once the window is open", () => {
    const onMigrate = vi.fn()
    const onBlocked = vi.fn()

    pressMigrate({ writesEnabled: true, onMigrate, onBlocked })

    expect(onMigrate).toHaveBeenCalledOnce()
    expect(onBlocked).not.toHaveBeenCalled()
  })
})

/* ────────── the over-quota banner's withheld clause ───────────────────── */

/**
 * canvas:3308 draws "Over the 85% warning line — the school's admin was
 * notified; uploads are blocked at 100%. Raise the quota or help them prune."
 *
 * The middle clause is NOT shipped, and must not be: grepped the whole API,
 * not one code path that touches `quota` touches a notification, a mail or
 * `notifyHolders`. Nothing warns a school's admin at 85%.
 *
 * This guard exists because the fidelity audit filed the absence as
 * `[medium/altered-copy]` — a later pass reading only the canvas would
 * "restore" it and put a false statement in front of an operator deciding
 * whether anyone at the school already knows.
 */
describe("the over-quota banner", () => {
  const SOURCE = readFileSync(
    path.join(
      process.cwd(),
      "src/modules/institutions/drawer/FileStorageCard.tsx"
    ),
    "utf8"
  )
  const BARE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, "").replace(
    /(^|[^:"'`])\/\/.*$/gm,
    "$1"
  )

  it("claims no notification, because the platform sends none", () => {
    expect(BARE).not.toContain("was notified")
    expect(BARE).not.toContain("admin was notified")
  })

  it("still carries the two clauses that are true", () => {
    // So the guard cannot be satisfied by dropping the banner altogether.
    expect(BARE).toContain("uploads are")
    expect(BARE).toContain("Raise the quota or help them prune.")
  })
})

import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  isSecretRow,
  visibleSettings,
} from "@/app/(dashboard)/admin/(routes)/configurations/app-config/components/SettingsTable"
import type { Setting } from "@/types/school"

/**
 * App Config lists settings, not credentials.
 *
 * The API stopped sending `value` for the credential keys: those rows come
 * back with `set` and no value at all (SettingController::serialize). Drawing
 * one left an empty value cell and an edit form that prefilled nothing, which
 * reads as "not set" for a key that is set. Secret entry lives on the console
 * — write-only fields, entered once, shown never — so the portal leaves these
 * rows out, which also puts them out of reach of Edit and Delete.
 */

/** A row shaped as the API sends it. */
function plain(id: number, key: string, value: string): Setting {
  return {
    id,
    key,
    value,
    group: "university",
    createdAt: "2026-09-01T09:00:00.000Z",
    updatedAt: "2026-09-01T09:00:00.000Z",
  }
}

/** A credential row: `set` answered, no `value` key at all. */
function secret(id: number, key: string, set: boolean): Setting {
  return {
    id,
    key,
    set,
    group: "payment",
    createdAt: "2026-09-01T09:00:00.000Z",
    updatedAt: "2026-09-01T09:00:00.000Z",
  }
}

describe("visibleSettings", () => {
  it("leaves the secret row out and keeps the plain ones", () => {
    const settings = [
      plain(1, "university_name", "University of Lagos"),
      secret(2, "credo_secret_key", true),
      plain(3, "session_label", "2026/2027"),
    ]

    expect(visibleSettings(settings).map((s) => s.key)).toEqual([
      "university_name",
      "session_label",
    ])
  })

  it("leaves a secret out whether or not it is set", () => {
    const settings = [
      secret(1, "live_sdk_secret", true),
      secret(2, "live_webhook_secret", false),
      plain(3, "university_name", "University of Lagos"),
    ]

    expect(visibleSettings(settings)).toEqual([
      plain(3, "university_name", "University of Lagos"),
    ])
  })

  it("keeps a plain row whose value is empty", () => {
    const settings = [plain(1, "support_email", "")]

    expect(visibleSettings(settings)).toEqual(settings)
  })

  it("holds no credential key and no credential value", () => {
    const settings = [
      plain(1, "university_name", "University of Lagos"),
      secret(2, "credo_secret_key", true),
      // Two secrets, not one, so the assertion cannot pass by hiding only the
      // first. This was moodle_api_token until the LMS integration was
      // removed; live_webhook_secret is another real SECRET_KEYS entry.
      secret(3, "live_webhook_secret", true),
    ]

    const listed = JSON.stringify(visibleSettings(settings))

    expect(listed).not.toContain("credo_secret_key")
    expect(listed).not.toContain("live_webhook_secret")
    expect(listed).not.toContain('"set"')
  })
})

describe("isSecretRow", () => {
  it("marks the row the API answers `set` for, and no other", () => {
    expect(isSecretRow(secret(1, "credo_webhook_secret", true))).toBe(true)
    expect(isSecretRow(secret(2, "live_sdk_key", false))).toBe(true)
    expect(isSecretRow(plain(3, "credo_public_key", "pk_test"))).toBe(false)
  })
})

/**
 * This suite has no JSX runner (vitest.config.ts), so nothing renders the
 * page. The filter is tested directly above; this guards the other half —
 * that the page still puts the API's answer through it, before the tabs, the
 * count, the search and the table read the list.
 */
describe("the page's wiring of the filter", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/app/(dashboard)/admin/(routes)/configurations/app-config/page.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  it("filters what the hook answers", () => {
    expect(code).toMatch(/=\s*useSettings\(\)/)
    expect(code).toMatch(
      /const allSettings\s*=\s*useMemo\(\s*\(\)\s*=>\s*visibleSettings\(\s*settings\s*\)/
    )
  })

  it("draws the table from that filtered list", () => {
    // `filtered` and `groupCounts` both derive from allSettings, so the rows
    // drawn and the counts beside them come from the same list.
    expect(code).toMatch(/\?\s*allSettings\s*$/m)
    expect(code).toMatch(/<SettingsTable\s+settings=\{filtered\}/)
  })
})

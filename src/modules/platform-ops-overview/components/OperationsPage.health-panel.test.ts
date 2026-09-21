import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it, vi } from "vitest"

/**
 * The expanded Tenant Health row, as the draft draws it (canvas MI:430-437,
 * MI:463-474, MI:4884-4885; README 131-133, 1159-1161, 1311-1313).
 *
 * Four things had drifted on this panel. The storage figure was printed
 * against an unnamed limit, so the file-storage quota and the database quota
 * read as one number that neither of them is. A school with no quota set was
 * told it had "no ceiling", which sounds like headroom rather than the fact
 * that nothing will warn before the disk fills. An institution nobody had
 * scored yet got a sentence where the rest of the console puts "—". And the
 * panel promised notes were "internal and timestamped" without ever showing
 * one, so the last person's note was two clicks away in a dialog that only
 * writes.
 *
 * Pure functions and source assertions only — no DOM, no JSX in this file.
 */
vi.mock("@/lib/clients/apiClient", () => ({ default: {} }))

import {
  NO_QUOTA_NOTE,
  latestNoteLine,
  noteStamp,
  storageQuotaLine,
  suspendConfirm,
  type TenantNote,
} from "@/modules/platform-ops-overview/components/OperationsPage"

const SOURCE = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/platform-ops-overview/components/OperationsPage.tsx"
  ),
  "utf8"
)

/** The source without its comments, so prose about a bug is not the bug. */
const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/^[ \t]*\/\/.*$/gm, "")
  .replace(/\s+/g, " ")

const TB = 1024 ** 4
const GB = 1024 ** 3

function note(over: Partial<TenantNote> = {}): TenantNote {
  return {
    id: 7,
    body: "Exam-week load spike degraded video delivery for 40 minutes.",
    author: "a.rivera",
    createdAt: "2026-08-03T14:17:00.000Z",
    ...over,
  }
}

describe("tenant health storage", () => {
  it("names the limit the figure is measured against", () => {
    expect(storageQuotaLine(2 * TB)).toBe(
      "(files · of 2.0 TB file-storage quota — the database quota is separate, in the drawer)"
    )
  })

  it("marks a quota nobody has set as unmeasured, not as no ceiling", () => {
    expect(storageQuotaLine(null)).toBe(
      "(files · of — file-storage quota — the database quota is separate, in the drawer)"
    )
  })

  it("says what no quota means, in the drawn words", () => {
    expect(NO_QUOTA_NOTE).toBe(
      "no quota set — nothing warns before the disk does; set one from Named operations"
    )
  })

  it("shows that sentence only where there is no quota", () => {
    // The note is the no-quota state's own line (canvas MI:7070), so it is
    // rendered under the limit line and only when the limit is missing.
    expect(CODE).toContain(
      '{institution.storage.quotaBytes === null && ( <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 4 }}> {NO_QUOTA_NOTE} </div> )}'
    )
  })

  it("keeps no trace of the wording that read the two quotas as one", () => {
    expect(CODE).not.toContain("(no ceiling set)")
    expect(CODE).not.toContain("plan)`")
  })

  it("still reads file bytes against the file-storage quota", () => {
    expect(CODE).toContain("{storageQuotaLine(institution.storage.quotaBytes)}")
    expect(CODE).toContain("{formatBytes(institution.storage.usedBytes)}")
  })
})

describe("health score", () => {
  it("shows the console's unmeasured mark, not a sentence", () => {
    expect(CODE).toContain(
      '{institution.healthScore === null ? ( <span style={{ color: "var(--txt3)" }}>—</span> )'
    )
    expect(CODE).not.toContain("Not yet scored")
  })
})

describe("latest internal note", () => {
  it("dates the header from the note it is showing", () => {
    expect(noteStamp(note())).toBe("(3 Aug · 15:17)")
  })

  it("leaves the header undated when there is no note to date", () => {
    expect(noteStamp(null)).toBe("")
    expect(noteStamp(note({ createdAt: null }))).toBe("")
  })

  it("renders the note as text, author and day", () => {
    expect(latestNoteLine(note(), new Date("2026-08-10T09:00:00.000Z"))).toBe(
      "Exam-week load spike degraded video delivery for 40 minutes. — a.rivera, 3 Aug · 15:17"
    )
  })

  it("names today's note as today's", () => {
    expect(latestNoteLine(note(), new Date("2026-08-03T18:00:00.000Z"))).toBe(
      "Exam-week load spike degraded video delivery for 40 minutes. — a.rivera, Today · 15:17"
    )
  })

  it("leaves out what the API did not send rather than guessing", () => {
    expect(
      latestNoteLine(
        note({ author: null }),
        new Date("2026-08-10T09:00:00.000Z")
      )
    ).toBe(
      "Exam-week load spike degraded video delivery for 40 minutes. — 3 Aug · 15:17"
    )

    expect(
      latestNoteLine({
        id: 1,
        body: "Registrar called back.",
        author: null,
        createdAt: null,
      })
    ).toBe("Registrar called back.")
  })

  it("keeps the standing line about what notes are", () => {
    expect(CODE).toContain(
      "Internal and timestamped. The institution never sees these."
    )
  })

  it("fetches the open row's notes, under the key a new note invalidates", () => {
    expect(CODE).toContain(
      'queryKey: ["platform", "tenant-notes", institution.id]'
    )
    expect(CODE).toContain("`/platform/tenants/${institution.id}/notes`")
    expect(CODE).toContain("const latestNote = notes.data?.[0] ?? null")
  })

  it("shows nothing in the note's place until one has arrived", () => {
    expect(CODE).toContain("{latestNote !== null && ( <div")
    expect(CODE).toContain("{latestNoteLine(latestNote)}")
  })
})

describe("suspending from the health panel", () => {
  it("says who loses access, what survives, and what is on the record", () => {
    expect(suspendConfirm("University of Lagos", 12_480)).toEqual({
      title: "Suspend University of Lagos?",
      body: "Suspension closes the tenant portal on its very next request — 12,480 learners and all staff lose access mid-session. Data, billing and history are untouched; resuming is immediate. Logged, and the primary admin is notified.",
      label: "Suspend tenant",
      danger: true,
    })
  })

  it("is the body the panel actually confirms with", () => {
    expect(CODE).toContain("confirm(suspendConfirm(r.name, r.students))")
    expect(CODE).not.toContain(
      "Their portal closes on the next request. Nothing is deleted and every record is kept"
    )
  })
})

describe("the SIS row", () => {
  it("is gone with the rest of the SIS survivals", () => {
    // README Q26: QHub runs no student-information-system sync, so a row
    // naming one described something that does not exist.
    expect(CODE).not.toContain("SIS Integration")
    expect(CODE).not.toContain("integrations.sis")
    expect(CODE).not.toContain("None connected")
  })

  it("leaves the rest of the panel's facts standing", () => {
    expect(CODE).toContain("Modules Enabled")
    expect(CODE).toContain("Storage Consumed")
    expect(CODE).toContain("Health Score")
  })
})

describe("byte formatting the panel depends on", () => {
  it("is the same helper above and below the slash", () => {
    // 1.8 TB as the canvas prints it (MI:464) — the figure and its limit are
    // formatted by one function, so they cannot disagree about units.
    expect(storageQuotaLine(10 * GB)).toBe(
      "(files · of 10 GB file-storage quota — the database quota is separate, in the drawer)"
    )
  })
})

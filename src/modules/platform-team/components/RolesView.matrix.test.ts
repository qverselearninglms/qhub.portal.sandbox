import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  matrixDirtyText,
  memberInitials,
  memberLastSeen,
  memberName,
  moduleChevron,
  moduleGrantedCount,
  moduleUnsavedChip,
  permissionChanges,
  permissionMatches,
  roleMemberCount,
  roleMemberWarning,
  togglePermission,
} from "@/modules/platform-team/components/RolesView"

/**
 * The permission matrix as the draft draws it (MI:1174-1265, MI:6620-6684).
 *
 * The console had drifted from it in five places that all cost the same
 * thing — knowing what you are about to save. There was no search across
 * twenty-six permissions, the module header counted "3/5" with a "show/hide"
 * word where the draft has "3 of 5" and a chevron, a collapsed module hid its
 * UNSAVED rows entirely because the count lived only on the rows, the rows
 * showed a bare mono key with no sentence, and the sticky bar said "Unsaved
 * changes" without saying how many.
 */

const NOW = new Date("2026-09-13T09:00:00Z")

describe("the module header", () => {
  it("counts what is granted of what there is, spelled out", () => {
    expect(moduleGrantedCount(3, 5)).toBe("3 of 5")
    expect(moduleGrantedCount(0, 2)).toBe("0 of 2")
  })

  it("carries a chevron rather than a word for the collapse", () => {
    expect(moduleChevron(true)).toBe("›")
    expect(moduleChevron(false)).toBe("⌄")
  })
})

describe("the search box", () => {
  const refund = {
    name: "billing.refund",
    description: "Issue refunds and credit notes",
  }

  it("keeps everything while nothing has been typed", () => {
    expect(permissionMatches(refund, "")).toBe(true)
    expect(permissionMatches(refund, "   ")).toBe(true)
  })

  it("matches the identifier", () => {
    expect(permissionMatches(refund, "billing")).toBe(true)
    expect(permissionMatches(refund, "BILLING.REF")).toBe(true)
  })

  it("matches the sentence under it, for somebody who remembers the word and not the key", () => {
    expect(permissionMatches(refund, "credit notes")).toBe(true)
  })

  it("drops what it does not match", () => {
    expect(permissionMatches(refund, "institutions")).toBe(false)
  })

  it("survives a permission with no sentence", () => {
    expect(permissionMatches({ name: "audit.read" }, "audit")).toBe(true)
    expect(
      permissionMatches({ name: "audit.read", description: null }, "export")
    ).toBe(false)
  })
})

describe("what the draft has actually moved", () => {
  it("is nothing at all until a box is touched", () => {
    expect(permissionChanges([1, 2, 3], null)).toEqual([])
  })

  it("names both directions — a box ticked and a box unticked", () => {
    expect(permissionChanges([1, 2, 3], [1, 3, 5]).sort()).toEqual([2, 5])
  })

  it("is empty again once a toggle is undone", () => {
    const saved = [1, 2, 3]
    const there = togglePermission(saved, 4)
    const back = togglePermission(there, 4)

    expect(permissionChanges(saved, there)).toEqual([4])
    expect(permissionChanges(saved, back)).toEqual([])
  })

  it("does not care what order the draft holds them in", () => {
    expect(permissionChanges([1, 2, 3], [3, 2, 1])).toEqual([])
  })
})

describe("the counted sticky bar", () => {
  it("says how many, and that nothing has happened yet", () => {
    expect(matrixDirtyText(1)).toBe(
      "1 unsaved change · nothing applies until you save"
    )
    expect(matrixDirtyText(4)).toBe(
      "4 unsaved changes · nothing applies until you save"
    )
  })
})

/**
 * The slice's first named test: a module can be shut without the work inside
 * it going quiet.
 */
describe("collapsing a module keeps its unsaved count visible", () => {
  // Two modules; the operator unticks billing.refund and ticks audit.export.
  const billing = [
    { id: 1, name: "billing.read" },
    { id: 2, name: "billing.manage" },
    { id: 3, name: "billing.refund" },
  ]
  const audit = [
    { id: 4, name: "audit.read" },
    { id: 5, name: "audit.export" },
  ]

  const saved = [1, 2, 3, 4]
  const draft = togglePermission(togglePermission(saved, 3), 5)
  const changes = permissionChanges(saved, draft)

  function unsavedIn(module: Array<{ id: number }>): number {
    return module.filter((p) => changes.includes(p.id)).length
  }

  it("counts the module's pending toggles without reading a single row", () => {
    expect(changes.sort()).toEqual([3, 5])
    expect(moduleUnsavedChip(unsavedIn(billing))).toBe("1 unsaved")
    expect(moduleUnsavedChip(unsavedIn(audit))).toBe("1 unsaved")
  })

  it("gives the same count whether the module is open or shut", () => {
    // The count is a function of the draft alone: nothing about it takes the
    // collapsed flag, so there is no state in which shutting a module can
    // change it.
    for (const collapsed of [true, false]) {
      expect(moduleChevron(collapsed)).toBe(collapsed ? "›" : "⌄")
      expect(moduleUnsavedChip(unsavedIn(billing))).toBe("1 unsaved")
    }
  })

  it("agrees with the bar, which counts every module at once", () => {
    expect(unsavedIn(billing) + unsavedIn(audit)).toBe(changes.length)
    expect(matrixDirtyText(changes.length)).toBe(
      "2 unsaved changes · nothing applies until you save"
    )
  })
})

/** The slice's second named test: the save carries the toggles that were made. */
describe("saving sends the drafted set, toggle for toggle", () => {
  const saved = [1, 2, 3]

  it("carries a newly ticked box and drops a newly unticked one", () => {
    const draft = togglePermission(togglePermission(saved, 2), 5)

    // What the mutation is handed is `current`, which is the draft once one
    // exists — the saved set with exactly the pending toggles applied.
    expect(draft.sort()).toEqual([1, 3, 5])
    expect(permissionChanges(saved, draft).sort()).toEqual([2, 5])
  })

  it("sends the saved set back unchanged when every toggle was undone", () => {
    const draft = togglePermission(togglePermission(saved, 3), 3)

    expect(draft.sort()).toEqual([1, 2, 3])
    expect(permissionChanges(saved, draft)).toEqual([])
  })

  it("can empty a role completely", () => {
    const draft = saved.reduce(togglePermission, saved)

    expect(draft).toEqual([])
    expect(permissionChanges(saved, draft).sort()).toEqual([1, 2, 3])
  })
})

describe("the Who-holds card", () => {
  it("counts the holders in the draft's own words", () => {
    expect(roleMemberCount(0)).toBe("Nobody holds this role")
    expect(roleMemberCount(1)).toBe("1 person holds this role")
    expect(roleMemberCount(6)).toBe("6 people hold this role")
  })

  it("warns that a save lands immediately, agreeing with the count", () => {
    expect(roleMemberWarning(1, false)).toBe(
      "Saving changes what this person can do, immediately."
    )
    expect(roleMemberWarning(3, false)).toBe(
      "Saving changes what these people can do, immediately."
    )
  })

  it("says nothing when there is nobody to warn about", () => {
    expect(roleMemberWarning(0, false)).toBe("")
  })

  it("says nothing for a superuser, whose boxes cannot be saved at all", () => {
    expect(roleMemberWarning(3, true)).toBe("")
  })

  it("names the account, falling back to the username when it has no name", () => {
    expect(
      memberName({ firstName: "Amara", lastName: "Eze", username: "a.eze" })
    ).toBe("Amara Eze")
    expect(
      memberName({ firstName: null, lastName: null, username: "a.eze" })
    ).toBe("a.eze")
    expect(
      memberName({ firstName: "  ", lastName: null, username: "a.eze" })
    ).toBe("a.eze")
    expect(
      memberName({ firstName: "Amara", lastName: null, username: "a.eze" })
    ).toBe("Amara")
  })

  it("takes two initials, dropping the stop in an initialled name", () => {
    expect(memberInitials("Amara Eze")).toBe("AE")
    expect(memberInitials("N. Adeyemi")).toBe("NA")
    expect(memberInitials("Prof. F. Adebayo")).toBe("PF")
    expect(memberInitials("a.eze")).toBe("A")
  })

  it("reads last-seen on the Lagos clock, and dashes what was never measured", () => {
    expect(memberLastSeen("2026-09-13T07:00:00Z", NOW)).toBe("Today · 08:00")
    expect(memberLastSeen("2026-09-12T13:20:00Z", NOW)).toBe(
      "Yesterday · 14:20"
    )
    expect(memberLastSeen("2026-08-28T14:02:00Z", NOW)).toBe("28 Aug · 15:02")
    expect(memberLastSeen(null, NOW)).toBe("—")
    expect(memberLastSeen("not a date", NOW)).toBe("—")
  })
})

/**
 * The other half: that the matrix hands these functions its state and draws
 * what they return, in the places the draft draws them.
 */
describe("the matrix's wiring", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-team/components/RolesView.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  it("offers the search the draft drew, by its own placeholder", () => {
    expect(code).toContain('placeholder="Find a permission…"')
    expect(code).toMatch(/onChange=\{\(e\) => setQuery\(e\.target\.value\)\}/)
    expect(code).toMatch(/permissionMatches\(p, query\)/)
  })

  it("puts the unsaved chip in the module header, above the rows it counts", () => {
    const chip = code.indexOf("moduleUnsavedChip(moduleChanges)")
    const body = code.indexOf("{!isCollapsed &&")

    expect(chip).toBeGreaterThan(-1)
    expect(body).toBeGreaterThan(-1)
    // The chip is drawn before the collapse gate, so it is drawn whether or
    // not the gate lets the rows through.
    expect(chip).toBeLessThan(body)

    // And nothing between the count and that gate re-tests the collapse: a
    // chip that only survives while the module is open is the bug this
    // header exists to fix.
    const header = code.slice(code.indexOf("const moduleChanges ="), body)

    expect(header).toContain("moduleUnsavedChip(moduleChanges)")
    expect(header).not.toMatch(/isCollapsed\s*&&/)
    expect(header).toContain("moduleChevron(isCollapsed)")
  })

  it("counts the module's chip off the same change set as the bar", () => {
    expect(code).toMatch(
      /const moduleChanges = permissions\.filter\(\(p\) =>\s*changes\.includes\(p\.id\)\s*\)\.length/
    )
    expect(code).toMatch(/const changes = permissionChanges\(saved, draft\)/)
    expect(code).toMatch(/const dirty = changes\.length > 0/)
  })

  it("heads each module with the spelled count and the chevron", () => {
    expect(code).toMatch(/moduleGrantedCount\(granted, permissions\.length\)/)
    expect(code).toMatch(/moduleChevron\(isCollapsed\)/)
    expect(code).not.toMatch(/\{granted\}\/\{permissions\.length\}/)
    expect(code).not.toMatch(/isCollapsed \? "show" : "hide"/)
  })

  it("opens every module a search hit and hides the ones it missed", () => {
    expect(code).toMatch(
      /if \(searching && matching\.length === 0\) return null/
    )
    expect(code).toMatch(
      /const isCollapsed = !searching && collapsed\.includes\(module\)/
    )
  })

  it("draws the row with its sentence and its UNSAVED badge, not a bare key", () => {
    // The draft draws a human name beside the identifier; the catalogue has
    // no such label to read, so the identifier keeps the name's place and the
    // sentence underneath is what the row gained.
    expect(code).toMatch(/\{p\.name\}/)
    expect(code).toMatch(/\{p\.description\}/)
    expect(code).toMatch(/UNSAVED/)
  })

  it("leaves the row clickable for a read-only account, and refuses it by name", () => {
    expect(code).toMatch(/raiseRefusal\("roles\.manage"\)/)
    expect(code).not.toMatch(/disabled=\{!canManage\}/)
  })

  it("says how many changes are pending, and offers Save changes", () => {
    expect(code).toMatch(/\{matrixDirtyText\(changes\.length\)\}/)
    expect(code).toMatch(/Save changes\s*\n\s*<\/button>/)
    expect(code).not.toMatch(/Unsaved changes · nothing applies until you save/)
    // The bar is gated on there being something to save, not on the account
    // that could save it — a read-only account never reaches a draft.
    expect(code).not.toMatch(/canManage && dirty/)
  })

  it("sends the drafted set to the API and clears the draft on success", () => {
    expect(code).toMatch(/roleId: role\.id, permissionIds: current/)
    expect(code).toMatch(/onSuccess: \(\) => setDraft\(null\)/)
    expect(code).toMatch(/const current = draft \?\? saved/)
    expect(code).toMatch(/togglePermission\(prev \?\? saved, p\.id\)/)
  })

  it("gives the superuser the shield panel's own words", () => {
    expect(code).toContain("This role bypasses permission checks.")
    expect(code).toContain("Superuser cannot be granted to any other role.")
    expect(code).toMatch(/Owner holds everything — including permissions added/)
  })

  it("names the role in the Who-holds card and counts its holders", () => {
    expect(code).toMatch(/Who holds \{role\.name\}/)
    expect(code).toMatch(/\{roleMemberCount\(holders\.length\)\}/)
    expect(code).toMatch(
      /roleMemberWarning\(holders\.length, role\?\.isSuperuser \?\? false\)/
    )
    expect(code).toMatch(/\{memberLastSeen\(h\.lastLoginAt\)\}/)
    expect(code).not.toMatch(/Nobody yet\./)
  })
})

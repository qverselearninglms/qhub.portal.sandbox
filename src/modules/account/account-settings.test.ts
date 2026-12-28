import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { navConfig } from "@/config/nav.config"

const source = (path: string) => readFileSync(path, "utf8")

const SCREEN = "src/modules/account/components/AccountSettings.tsx"
const CLIENT = "src/services/myAccountApi.ts"

/**
 * ONE ACCOUNT SETTINGS FOR EVERY ROLE — B219 §31.
 */
describe("the shared account Settings", () => {
  /*
   * THE POINT OF THE CLAUSE: the Settings entries the sidebar offers now
   * resolve. Swept from the nav rather than listed here, so a role whose
   * Settings href is added later is covered without editing this test —
   * except the guest one, whose whole shell is absent and which the
   * acknowledged-missing list still carries with its reason.
   */
  it("serves every Settings link in the nav but the guest shell's", () => {
    const settingsHrefs = new Set<string>()

    for (const groups of Object.values(navConfig)) {
      for (const group of groups) {
        for (const item of group.items) {
          if (item.href?.endsWith("/settings") === true) {
            settingsHrefs.add(item.href)
          }
        }
      }
    }

    expect(settingsHrefs.size).toBeGreaterThan(1)

    const served = [...settingsHrefs].filter((h) => h !== "/guest/settings")

    expect(served.sort()).toEqual([
      "/admin/account/settings",
      "/admin/settings",
      "/manager/settings",
      "/student/settings",
      "/tutor/settings",
    ])
  })

  /*
   * FINANCE IS NOT HERE, which §31 says outright: "Finance settings live in
   * Fees & contract, not Settings." The guarantee is that the file it imports
   * contains no fee path at all, so this asserts on the CLIENT rather than on
   * the absence of a word in the screen.
   */
  it("cannot address a fee path", () => {
    const client = source(CLIENT)

    expect(client).not.toMatch(/["'`][^"'`]*\/(fee|fees|contract)/)
  })

  /*
   * THE SPARSE PATCH IS THE WHOLE CORRECTNESS ARGUMENT for the switches: one
   * key per call, so two screens on two devices cannot overwrite each other.
   * A refactor that "tidied" this into one whole-set write would pass a
   * render test and lose a switch.
   */
  it("sends one category per write, not the whole set", () => {
    const client = source(CLIENT)

    expect(client).toContain("{ categories: { [key]: enabled } }")
  })

  /*
   * THE NOTIFICATION COPY IS THE SERVER'S. The screen must hold no catalogue
   * of labels: the controller's own note is that duplicating the table for
   * one role was "one place too many for drawn copy".
   */
  it("draws the notification rows from the served groups", () => {
    const screen = source(SCREEN)

    expect(screen).toContain("notifications.data.groups.map")
    expect(screen).toContain("{row.label}")
    expect(screen).toContain("{row.description}")
    expect(screen).toContain("notifications.data.quietOptions.map")
  })

  /* Ruling 4.6's sentence, which the controller serves the zone for. */
  it("says the quiet-hours times are the school's", () => {
    expect(source(SCREEN)).toContain("Times are your school&apos;s local time.")
  })

  /*
   * THE PASSWORD REFUSALS ARE THE SERVER'S SENTENCES. Both are copy already,
   * so a second wording on this side would be a different sentence for the
   * same state.
   */
  it("shows the server's refusal rather than wording its own", () => {
    const screen = source(SCREEN)

    expect(screen).toContain("errorMessage(error,")

    /*
     * COMMENTS STRIPPED FIRST. The screen's docblock QUOTES both server
     * sentences, which is the right place for them — it says where the copy
     * comes from. An assertion over the raw file would read that quotation
     * as the screen wording its own refusal, which is the opposite of what
     * it does.
     */
    const drawn = screen
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")

    expect(drawn).not.toContain("your current password")
    expect(drawn).not.toContain("already your password")
  })

  /*
   * THE PROFILE BLOCK READS AND DOES NOT WRITE, because the only profile
   * write in the estate is student-only — an editable name for a bursary
   * officer would offer a save that answers 403.
   */
  it("offers no profile write", () => {
    const client = source(CLIENT)

    expect(client).not.toContain("/me/profile")
  })
})

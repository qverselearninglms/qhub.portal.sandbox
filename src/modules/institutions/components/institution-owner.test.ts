import { describe, expect, it } from "vitest"

import {
  OWNER_NOT_RECORDED,
  OWNER_NO_INITIALS,
  ownerCell,
} from "@/modules/institutions/components/institution-owner"

/**
 * THE ESTATE LIST'S OWNER CELL — MI:705, drawn and unbuilt until B172's pass.
 *
 * The canvas draws eight columns and OWNER is the second; the console shipped
 * seven. The column was not merely missing — `InstitutionsView.test.ts` had
 * pinned the six as "the columns the draft draws", so the drop was held in
 * place by the guard meant to catch it.
 *
 * These cases are the cell's own composition, off `MI:5574`.
 */
describe("the owner cell", () => {
  it("takes up to two initials, splitting on spaces AND full stops", () => {
    /*
     * `/[ .]+/` is the canvas's own expression and it is load-bearing for
     * this estate: platform usernames read "A. Rivera", and splitting on
     * whitespace alone takes "A." as one word and renders "A." where the
     * drawing shows "AR".
     */
    expect(ownerCell("A. Rivera").initials).toBe("AR")
    expect(ownerCell("T. Banda").initials).toBe("TB")
    expect(ownerCell("Kwame Osei").initials).toBe("KO")
  })

  it("stops at two, however many words the name has", () => {
    expect(ownerCell("A. B. C. Rivera").initials).toBe("AB")
  })

  it("leaves a one-word name at one initial", () => {
    // 'System' is a real and common owner here — an unattended provisioning
    // run — so this is not an edge case.
    expect(ownerCell("System").initials).toBe("S")
  })

  it("does not uppercase, because the canvas does not", () => {
    /*
     * THE DRAWN EXPRESSION ENDS AT `.slice(0, 2)`. Its demo owners are
     * "A. Rivera" and "T. Banda", so the drawing SHOWS capitals without ever
     * asking for them — and this estate's usernames are lowercase
     * ("a.rivera", "clintonemeka05"), so uppercasing would make every real
     * avatar differ from the canvas's own rule.
     *
     * Pinned rather than left implicit: the uppercase is the obvious thing
     * for the next reader to add, and whether it is right is Design's.
     */
    expect(ownerCell("a.rivera").initials).toBe("ar")
    expect(ownerCell("clintonemeka05").initials).toBe("c")
  })

  it("draws the accent treatment for a recorded owner", () => {
    const cell = ownerCell("A. Rivera")

    expect(cell.name).toBe("A. Rivera")
    expect(cell.background).toBe("var(--accent-soft)")
    expect(cell.initialsColor).toBe("var(--accent)")
    expect(cell.nameColor).toBe("var(--txt2)")
  })

  it("draws the muted treatment and the canvas's words for nobody", () => {
    const cell = ownerCell(null)

    expect(cell.name).toBe(OWNER_NOT_RECORDED)
    expect(cell.name).toBe("Not recorded")
    expect(cell.initials).toBe(OWNER_NO_INITIALS)
    expect(cell.background).toBe("var(--panel)")
    expect(cell.initialsColor).toBe("var(--txt4)")
    expect(cell.nameColor).toBe("var(--txt4)")
  })

  it("treats a blank name as nobody rather than composing an empty avatar", () => {
    /*
     * The server answers null for a school with nobody recorded, but an
     * empty or whitespace string would otherwise build an avatar with no
     * initials beside an empty cell — indistinguishable from a rendering
     * fault rather than from a fact.
     */
    for (const blank of ["", "   ", undefined]) {
      expect(ownerCell(blank).name).toBe(OWNER_NOT_RECORDED)
      expect(ownerCell(blank).initials).toBe(OWNER_NO_INITIALS)
    }
  })

  it("keeps 'System' an OWNER rather than folding it into not-recorded", () => {
    /*
     * THE PAIR THAT CARRIES THE MEANING, and the distinction the API comment
     * makes too: a school stood up by an unattended run HAS an owner and it
     * is System; a school with neither a stored owner nor a provisioning row
     * has nobody. Asserting only the null case would pass for an
     * implementation that treated both as absent.
     */
    const system = ownerCell("System")
    const nobody = ownerCell(null)

    expect(system.name).toBe("System")
    expect(system.background).toBe("var(--accent-soft)")
    expect(system.background).not.toBe(nobody.background)
    expect(system.nameColor).not.toBe(nobody.nameColor)
  })
})

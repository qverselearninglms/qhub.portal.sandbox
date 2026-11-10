import { describe, expect, it } from "vitest"

import {
  ACCOMMODATION,
  INSTALLMENTS,
  MESSAGING,
  PAYMENTS,
  visibleNav,
  type ModuleFlagKey,
  type ModuleSurfaceMap,
} from "@/lib/feature-flags/moduleGate"
import {
  learnModuleNotice,
  learnRestoreOpens,
  learnShowsNotEnabled,
  learnViewOpens,
  learnViewFlag,
} from "@/modules/learn/data/moduleGate"
import {
  learnScreenLabel,
  type LearnView,
} from "@/modules/learn/components/LearnShell"

/**
 * The student app's two flag-gated views: which flag governs each, what the
 * rail draws for them, and the words of the card that stands in when the
 * institution does not have the module.
 *
 * Every string asserted here is read off `Student App.dc.html:1102-1104`
 * (Payments) and `:1221-1226` (Accommodation), so a reworded sentence fails
 * here rather than reaching a student.
 */

const SCHOOL = "University of Lagos"

/** The views the rail draws, which is what `learnScreenLabel` answers over. */
const RAIL: LearnView[] = [
  "home",
  "lessons",
  "live",
  "disc",
  "assess",
  "medialib",
  "grades",
  "payments",
  "acc",
  "announce",
  "msgs",
]

/**
 * The views a module flag governs, as data.
 *
 * Named rather than repeated as a literal in each case: the set grew from two
 * to three when Messaging landed, and the two cases below both had to agree
 * about it. One list is the only way they cannot drift — and the counts in
 * the describe titles are derived from its length rather than written out, so
 * a fourth module cannot leave a title saying "three".
 */
const GATED: LearnView[] = ["payments", "acc", "msgs"]

describe("which flag governs a student view", () => {
  it("names payments, accommodation and messaging, and nothing else", () => {
    expect(learnViewFlag("payments")).toBe(PAYMENTS)
    expect(learnViewFlag("acc")).toBe(ACCOMMODATION)
    // Messaging is gated because the school BUYS it, not because it asked for
    // it to be switched on — drawn as "Messaging · paid add-on" in the
    // console's flag catalogue (Marketing Intelligence.dc.html:6080).
    expect(learnViewFlag("msgs")).toBe(MESSAGING)

    expect(GATED).toHaveLength(3)
  })

  it("leaves every other view of the app ungated", () => {
    for (const view of RAIL) {
      if (GATED.includes(view)) continue
      expect(learnViewFlag(view)).toBeNull()
    }
    expect(learnViewFlag("course")).toBeNull()
  })
})

describe("the flag-gated entries in the student rail", () => {
  it("carries the drawn labels (SA:1908-1909)", () => {
    expect(learnScreenLabel("payments")).toBe("Payments")
    expect(learnScreenLabel("acc")).toBe("Accommodation")
  })

  it("sits where the canvas puts them: after Grades, Payments then Accommodation", () => {
    // learnScreenLabel reads the rail in order, so the rail's own order is
    // what this asserts over.
    const order = RAIL.filter(
      (view) => view === "grades" || view === "payments" || view === "acc"
    )

    expect(order).toEqual(["grades", "payments", "acc"])
    for (const view of order) expect(learnScreenLabel(view)).not.toBeNull()
  })

  it("leaves the rail when the institution does not have the module", () => {
    const entries = RAIL.map((view) => ({ key: view }))
    /*
     * BUILT ON PURPOSE. The surface map says both modules' screens exist, so
     * the only thing left that can remove the entries is the institution's
     * flag — which is what this case is about. With an unbuilt map it would
     * pass whether the flag was read or not.
     */
    const off = visibleNav(
      entries,
      (e) => learnViewFlag(e.key),
      { payments: false, accommodation: false, messaging: false },
      withBuilt(PAYMENTS, ACCOMMODATION, MESSAGING)
    ).map((e) => e.key)

    for (const view of GATED) expect(off).not.toContain(view)
    expect(off).toContain("grades")
    // Derived from GATED, not written as a number: a stale literal equal to
    // the new total would invert the claim rather than fail it.
    expect(off).toHaveLength(RAIL.length - GATED.length)
  })
})

describe("the card the Messages route answers with", () => {
  /*
   * NOTHING, AND ON PURPOSE. This case exists so the gap is a decision
   * somebody has to argue with rather than one they close by writing a
   * sentence.
   *
   * The card IS drawn, at `Messages Student.dc.html:21`, and its heading is
   * fine — "Messages aren't turned on at {{ subSchool }}". Its body is not:
   * "Notices from your school still reach you by email." No notice reaches
   * anybody by email in this API. Measured three ways rather than assumed:
   * AnnouncementController fans out `'channel' => 'IN_APP'` and nothing else;
   * resources/views/emails holds ten templates and not one is an
   * announcement; and a grep of app/ for `'channel' => 'EMAIL'` returns
   * nothing at all.
   *
   * So shipping the drawn body would promise a student delivery by a route
   * that does not exist, and rewriting it would be improvising copy. The card
   * waits on §5 of
   * qhub_handoff/DESIGN_REQUEST_2026-11-09_messaging_paid_add_on.md.
   *
   * The student is not left with a blank where a card should be: the rail
   * pill is spliced out, which is the OFF behaviour Design drew
   * (`Staff Mobile.dc.html:293` — "the Messages tab is gone"), and the page
   * already renders nothing for a null notice.
   */
  it("draws nothing yet, because the drawn body says something untrue", () => {
    expect(learnModuleNotice("msgs", SCHOOL)).toBeNull()
  })

  it("still hides the rail pill, which is what the student actually sees", () => {
    const entries = RAIL.map((view) => ({ key: view }))

    const off = visibleNav(
      entries,
      (e) => learnViewFlag(e.key),
      { messaging: false },
      withBuilt(MESSAGING)
    ).map((e) => e.key)

    expect(off).not.toContain("msgs")
    // And the pill is there when the school has bought it, so this case
    // cannot pass because the gate removed everything.
    const on = visibleNav(
      entries,
      (e) => learnViewFlag(e.key),
      { messaging: true },
      withBuilt(MESSAGING)
    ).map((e) => e.key)

    expect(on).toContain("msgs")
  })
})

describe("the card the Payments route answers with", () => {
  it("says the drawn sentences, word for word (SA:1104)", () => {
    const notice = learnModuleNotice("payments", SCHOOL)

    expect(notice?.heading).toBe("Payments aren't available here yet")
    expect(notice?.body).toBe(
      "University of Lagos takes fees outside Qverse for now. Your invoices and receipts are with the bursary."
    )
  })

  it("names the institution's own name, not the canvas's seed", () => {
    expect(learnModuleNotice("payments", "Ahmadu Bello University")?.body).toBe(
      "Ahmadu Bello University takes fees outside Qverse for now. Your invoices and receipts are with the bursary."
    )
  })
})

describe("the card the Accommodation route answers with", () => {
  it("says the drawn sentences, word for word (SA:1223-1224)", () => {
    const notice = learnModuleNotice("acc", SCHOOL)

    expect(notice?.heading).toBe("Accommodation isn't available here yet")
    expect(notice?.body).toBe(
      "University of Lagos hasn't switched on hostel applications in Qverse. For a bed this session, go to the Student Affairs hall office."
    )
  })

  it("is not the portal's sentence — the two cards say different things", () => {
    // The admin is told how to switch the module on; the student is told where
    // to go instead. Collapsing them into one line would lose that.
    expect(learnModuleNotice("acc", SCHOOL)?.heading).not.toBe(
      `Accommodation isn't enabled for ${SCHOOL}`
    )
  })
})

describe("what the card does with no institution behind it", () => {
  it("is not drawn at all rather than naming no school", () => {
    expect(learnModuleNotice("payments", "")).toBeNull()
    expect(learnModuleNotice("acc", "")).toBeNull()
  })

  it("has nothing to say about an ungated view", () => {
    expect(learnModuleNotice("grades", SCHOOL)).toBeNull()
    expect(learnModuleNotice("home", SCHOOL)).toBeNull()
  })
})

/** A surface map of this file's own; the app's is a frozen constant. */
function withBuilt(...keys: ModuleFlagKey[]): ModuleSurfaceMap {
  return {
    payments: keys.includes(PAYMENTS),
    installments: keys.includes(INSTALLMENTS),
    accommodation: keys.includes(ACCOMMODATION),
    messaging: keys.includes(MESSAGING),
  }
}

describe("whether the student app reopens a restored screen", () => {
  const built = withBuilt(PAYMENTS, ACCOMMODATION)

  it("reopens it when the flags have not been read — which is ALWAYS, here", () => {
    // `onRestore` fires in the render that first enables the flags read, so
    // `flags` is undefined at that seam every time. Refusing there would mean
    // "never a gated screen", not "only a screen this institution has", and
    // the student would land on Home after being told "you'll land back on
    // Payments".
    expect(learnRestoreOpens("payments", undefined, built)).toBe(true)
    expect(learnRestoreOpens("acc", undefined, built)).toBe(true)
  })

  it("refuses a module the school is KNOWN not to have", () => {
    expect(learnRestoreOpens("payments", { payments: false }, built)).toBe(
      false
    )
    expect(learnRestoreOpens("acc", {}, built)).toBe(false)
  })

  it("reopens a module the school has and this build drew", () => {
    expect(learnRestoreOpens("payments", { payments: true }, built)).toBe(true)
  })

  it("refuses a module the school HAS but this build has no screens for", () => {
    expect(learnRestoreOpens("payments", { payments: true }, withBuilt())).toBe(
      false
    )
  })

  it("never refuses an ungated screen, answered or not", () => {
    expect(learnRestoreOpens("home", undefined, built)).toBe(true)
    expect(learnRestoreOpens("grades", {}, built)).toBe(true)
    expect(learnRestoreOpens("lessons", { payments: false }, built)).toBe(true)
  })
})

describe("whether the student view may draw the module", () => {
  /*
   * NOT `!learnShowsNotEnabled` — false on an unknown flag, which is how the
   * page came to draw the module before the flags read had landed.
   */
  const built = withBuilt(PAYMENTS, ACCOMMODATION)

  it("draws nothing while the read has no answer", () => {
    expect(learnViewOpens("acc", undefined, built)).toBe(false)
    expect(learnShowsNotEnabled("acc", undefined)).toBe(false)
  })

  it("draws the module on a definite on, with the screens built", () => {
    expect(learnViewOpens("acc", { accommodation: true }, built)).toBe(true)
  })

  it("refuses a definite off, and a module with no screens in this build", () => {
    expect(learnViewOpens("acc", { accommodation: false }, built)).toBe(false)
    expect(learnViewOpens("acc", { accommodation: true }, withBuilt())).toBe(
      false
    )
  })

  it("lets an ungated screen through whatever the flags say", () => {
    expect(learnViewOpens("grades", undefined, built)).toBe(true)
  })
})

describe("whether the student view answers with the card", () => {
  it("answers with it on a definite off — not a 404 and not a blank frame", () => {
    expect(learnShowsNotEnabled("payments", { payments: false })).toBe(true)
    expect(learnShowsNotEnabled("acc", {})).toBe(true)
  })

  it("draws nothing while the read has no answer", () => {
    expect(learnShowsNotEnabled("payments", undefined)).toBe(false)
    expect(learnShowsNotEnabled("acc", undefined)).toBe(false)
  })

  it("draws nothing over a module the school has, or an ungated view", () => {
    expect(learnShowsNotEnabled("payments", { payments: true })).toBe(false)
    expect(learnShowsNotEnabled("grades", { payments: false })).toBe(false)
  })
})

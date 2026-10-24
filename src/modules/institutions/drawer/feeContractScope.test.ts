import { describe, expect, it } from "vitest"

import type {
  WireFeeScope,
  WireScopeNames,
} from "@/modules/institutions/services/feeContract"

import {
  ALL_STUDENTS,
  isScoped,
  scopeLabel,
  scopeName,
  scopeParts,
} from "./feeContractScope"

const scopes: WireScopeNames = {
  program: { "14": "Medicine" },
  level: { "3": "300 Level" },
  session: { "7": "2029/2030" },
  programCategory: { DEGREE: "Degree", SECONDARY_SCHOOL: "Secondary school" },
  // No table: the stored string IS the name, which is why the API sends {}.
  studentType: {},
}

const unscoped: WireFeeScope = {
  programId: null,
  programCategory: null,
  levelId: null,
  sessionId: null,
  studentType: null,
}

describe("scopeName", () => {
  it("resolves an id to its name", () => {
    expect(scopeName(scopes.program, 14)).toBe("Medicine")
  })

  it("maps a category's column value to the drawn sentence", () => {
    expect(scopeName(scopes.programCategory, "SECONDARY_SCHOOL")).toBe(
      "Secondary school"
    )
  })

  /**
   * The fallback. A deleted programme leaves an id the table no longer
   * carries, and `studentType` has no table at all — so the raw value has to
   * print. Dropping the dimension would silently widen the row's apparent
   * scope to "all students", which is a different contract.
   */
  it("falls back to the raw value when nothing resolves it", () => {
    expect(scopeName(scopes.program, 999)).toBe("999")
    expect(scopeName(scopes.studentType, "NEW")).toBe("NEW")
    expect(scopeName(undefined, "NEW")).toBe("NEW")
  })

  it("treats null and empty as no value at all", () => {
    expect(scopeName(scopes.program, null)).toBeNull()
    expect(scopeName(scopes.studentType, "")).toBeNull()
  })

  /** An id of 0 is a value, not an absence — `!value` would drop it. */
  it("does not mistake a zero id for an absence", () => {
    expect(scopeName({ "0": "Foundation" }, 0)).toBe("Foundation")
  })
})

describe("scopeParts", () => {
  it("lists the parts in the canvas's order", () => {
    expect(
      scopeParts(
        {
          programId: 14,
          programCategory: "DEGREE",
          levelId: 3,
          sessionId: 7,
          studentType: "NEW",
        },
        scopes
      )
    ).toEqual(["Medicine", "Degree", "300 Level", "2029/2030", "NEW"])
  })

  it("omits only the dimensions that carry no value", () => {
    expect(scopeParts({ ...unscoped, levelId: 3 }, scopes)).toEqual([
      "300 Level",
    ])
  })

  it("is empty for a row with no scope", () => {
    expect(scopeParts(unscoped, scopes)).toEqual([])
  })
})

describe("scopeLabel", () => {
  it("joins the parts the way the row draws them", () => {
    expect(scopeLabel({ ...unscoped, programId: 14, levelId: 3 }, scopes)).toBe(
      "Medicine · 300 Level"
    )
  })

  /**
   * A fee with no scope bills EVERYBODY. "none" or a blank would read as a fee
   * that bills nobody, which is the opposite of what the row means.
   */
  it("says all students for an unscoped row, not nothing", () => {
    expect(scopeLabel(unscoped, scopes)).toBe(ALL_STUDENTS)
    expect(scopeLabel(unscoped, scopes)).not.toBe("")
  })

  /**
   * THE PAIR THIS WHOLE MODULE EXISTS FOR. Two rows of one family differ only
   * in scope, so their labels have to differ — a label that collapsed them
   * would draw two identical rows for two different contracts.
   */
  it("tells two rows of one family apart", () => {
    const a = scopeLabel({ ...unscoped, sessionId: 7 }, scopes)
    const b = scopeLabel({ ...unscoped, sessionId: 8 }, scopes)

    expect(a).not.toBe(b)
    expect(a).toBe("2029/2030")
    // Unresolved, so it prints the id rather than collapsing onto the other row.
    expect(b).toBe("8")
  })
})

describe("isScoped", () => {
  it("is false only when every dimension is empty", () => {
    expect(isScoped(unscoped)).toBe(false)
    expect(isScoped({ ...unscoped, studentType: "" })).toBe(false)
  })

  it.each([
    ["programId", { programId: 14 }],
    ["programCategory", { programCategory: "DEGREE" }],
    ["levelId", { levelId: 3 }],
    ["sessionId", { sessionId: 7 }],
    ["studentType", { studentType: "NEW" }],
  ])("is true when %s alone is set", (_name, partial) => {
    expect(isScoped({ ...unscoped, ...partial })).toBe(true)
  })

  /** A zero id is a scope. `!scope.programId` would read it as unscoped. */
  it("counts a zero id as scoped", () => {
    expect(isScoped({ ...unscoped, programId: 0 })).toBe(true)
  })
})

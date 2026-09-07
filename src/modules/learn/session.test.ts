import { describe, expect, it } from "vitest"

import { toLearnSession, type BackendMe } from "@/modules/learn/session"

/**
 * Whether a bearer that outlived the page belongs to a student.
 *
 * The gate here is the sign-in form's gate, re-applied. A refresh must not be
 * a way past it: the student app and the staff portal share an origin and a
 * token store, so the token in localStorage may be a lecturer's.
 */
const me = (over: Partial<BackendMe> = {}): BackendMe => ({
  id: 2,
  email: "amaka.obi@student.unilag.edu.ng",
  username: "UNILAG/2023/41207",
  firstName: "Amaka",
  lastName: "Obi",
  isActive: true,
  // /auth/me answers roles as OBJECTS, and the roles table stores the names
  // lowercase. The login payload's flat string[] is a different shape.
  roles: [{ id: 8, name: "student" }],
  student: {
    id: 1,
    matricNumber: "UNILAG/2023/41207",
    status: "ACTIVE",
    level: { name: "100 Level", numericValue: 100 },
    programme: { name: "SSS Science", code: "SSS-SCI" },
    academicWeek: { current: 6, total: 13 },
    homeStats: {
      attendance: { percent: 82, attended: 9, of: 11 },
      semesterAverage: { percent: 65, graded: 2, of: 3 },
      unread: 7,
    },
  },
  ...over,
})

describe("toLearnSession", () => {
  it("rebuilds the student from a bearer that survived the page", () => {
    const s = toLearnSession(me())

    expect(s?.name).toBe("Amaka Obi")
    expect(s?.matric).toBe("UNILAG/2023/41207")
    expect(s?.profile?.id).toBe(1)
  })

  it("reads the role name off the object, not off the object itself", () => {
    // `String({id,name}).toUpperCase()` is "[OBJECT OBJECT]", which is how the
    // login path's gate would fail every student if it were reused here.
    expect(toLearnSession(me())).not.toBeNull()
  })

  it("matches the role case-insensitively, because the table is lowercase", () => {
    expect(toLearnSession(me({ roles: [{ name: "STUDENT" }] }))).not.toBeNull()
  })

  it("refuses a lecturer's token — the two apps share one token store", () => {
    expect(toLearnSession(me({ roles: [{ id: 6, name: "tutor" }] }))).toBeNull()
  })

  it("lets through a student who also holds a staff role", () => {
    expect(
      toLearnSession(me({ roles: [{ name: "tutor" }, { name: "student" }] }))
    ).not.toBeNull()
  })

  it("refuses an account the registry has deactivated", () => {
    // Login checks is_active; /auth/me does not, so without this a suspended
    // student keeps the app until their token happens to expire.
    expect(toLearnSession(me({ isActive: false }))).toBeNull()
  })

  it("refuses a payload carrying no roles at all", () => {
    expect(toLearnSession(me({ roles: [] }))).toBeNull()
    expect(toLearnSession(me({ roles: null }))).toBeNull()
    expect(toLearnSession(me({ roles: undefined }))).toBeNull()
  })

  it("does not throw on a payload shaped nothing like the contract", () => {
    expect(toLearnSession({} as BackendMe)).toBeNull()
  })

  it("takes the matric off the record, not off what somebody typed", () => {
    const s = toLearnSession(
      me({ student: { ...me().student!, matricNumber: "UNILAG/2023/00001" } })
    )

    expect(s?.matric).toBe("UNILAG/2023/00001")
  })

  it("degrades an unknown name to empty rather than to a stand-in", () => {
    // The login path falls back to the literal "Portal User"; on a student's
    // own home screen that reads as somebody else's name.
    const s = toLearnSession(
      me({ firstName: null, lastName: null, username: "", email: "" })
    )

    expect(s?.name).toBe("UNILAG/2023/41207")
    expect(s).not.toBeNull()
  })

  it("is a student with no student record — signed in, nothing to show", () => {
    // A user holding the student role whose student row has not been created.
    // Degrade to EMPTY: they are in, and every figure reads as unmeasured.
    const s = toLearnSession(me({ student: null }))

    expect(s).not.toBeNull()
    expect(s?.profile).toBeNull()
    expect(s?.matric).toBe("")
  })
})

import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  INVITE_AGAIN,
  lastCell,
  mergeStaffRows,
  reinvitedNotice,
  replaceRow,
  RESEND,
  REVOKE,
  revokedNotice,
  rowResendNotice,
  rowResentNotice,
  rowStatus,
  statusTone,
  toStaffRow,
  type StaffRow,
} from "@/modules/portal/data/lecturers"
import { resentNotice } from "@/modules/portal/data/inviteLecturer"
import type { LecturerAccountStatus, Tutor } from "@/types/users"

const codePoints = (s: string) => [...s].map((c) => c.codePointAt(0))

/**
 * Every sentence below was extracted from the bundle 39 handoff by script
 * (scratchpad/p4rows/extract.py) and is compared here code point for code
 * point — the em dash is U+2014 in all three notify lines and does not
 * survive a retype.
 */
describe("the drawn copy", () => {
  it("lifts the three row controls (IP39:621, 622, 626)", () => {
    expect(codePoints(RESEND)).toEqual(codePoints("Resend"))
    expect(codePoints(REVOKE)).toEqual(codePoints("Revoke"))
    expect(codePoints(INVITE_AGAIN)).toEqual(codePoints("Invite again"))
  })

  it("lifts the bell line after Invite again (IP39:2929)", () => {
    expect(codePoints(reinvitedNotice("a.bello@unilag.edu.ng"))).toEqual(
      codePoints(
        "Invited again — a fresh 7-day invitation went to a.bello@unilag.edu.ng; the revoked one stays dead"
      )
    )
  })

  it("lifts the bell line after the row's Resend (IP39:2931)", () => {
    expect(codePoints(rowResentNotice("a.bello@unilag.edu.ng"))).toEqual(
      codePoints(
        "Invitation resent to a.bello@unilag.edu.ng — the old link is dead; the new one expires in 7 days"
      )
    )
  })

  it("lifts the bell line after Revoke (IP39:2933)", () => {
    expect(codePoints(revokedNotice("a.bello@unilag.edu.ng"))).toEqual(
      codePoints(
        "Invitation revoked for a.bello@unilag.edu.ng — the link is dead; the email and staff number are free to invite again"
      )
    )
  })

  /**
   * Two drawn sentences begin "Invitation resent to". The row's (IP39:2931)
   * says the old link is dead, because the row is where somebody resends a
   * link they believe is still live; the invite modal's (IP39:2941) does not,
   * because the invitation it resends is seconds old and never went anywhere.
   * Collapsing them to one would silently drop half of a drawn line.
   */
  it("keeps the row's Resend line distinct from the modal's (IP39:2931 vs 2941)", () => {
    expect(rowResentNotice("x@y.ng")).not.toEqual(resentNotice("x@y.ng"))
  })
})

describe("the STATUS pill's colours (IP39:2925-2926)", () => {
  it("draws ACTIVE in the accent", () => {
    expect(statusTone("ACTIVE")).toEqual({
      color: "var(--accent)",
      background: "var(--accent-soft)",
    })
  })

  it("draws INVITED in warn", () => {
    expect(statusTone("INVITED")).toEqual({
      color: "var(--warn)",
      background: "var(--warn-bg)",
    })
  })

  it("draws EXPIRED in neg — a lapsed invitation is not a pending one", () => {
    expect(statusTone("EXPIRED")).toEqual({
      color: "var(--neg)",
      background: "var(--neg-bg)",
    })
  })

  it("draws REVOKED muted", () => {
    expect(statusTone("REVOKED")).toEqual({
      color: "var(--txt4)",
      background: "var(--panel)",
    })
  })
})

describe("what the LAST ACTIVE cell draws (IP39:2927)", () => {
  it("shows the date on an ACTIVE row and no controls", () => {
    expect(lastCell("ACTIVE")).toBe("last")
  })

  it("offers Resend and Revoke on INVITED and on EXPIRED", () => {
    expect(lastCell("INVITED")).toBe("invitation")
    expect(lastCell("EXPIRED")).toBe("invitation")
  })

  it("offers Invite again on REVOKED, and never Resend/Revoke", () => {
    expect(lastCell("REVOKED")).toBe("reinvite")
  })

  it("keeps the date slot for a state the canvas has no branch for", () => {
    expect(lastCell("ACCEPTED")).toBe("last")
  })
})

/** A lecturer as `GET /users/lecturers` answers, after usersApi's mapper. */
function tutor(over: Partial<Tutor> = {}): Tutor {
  return {
    id: 41,
    user_id: 900,
    staff_number: "UL/AC/1187",
    department_id: 3,
    department_name: "Computer Science",
    faculty_name: "Faculty of Science",
    designation: "Senior Lecturer",
    specialization: null,
    office_location: null,
    office_phone: null,
    qualifications: null,
    research_areas: null,
    bio: null,
    created_at: "2026-09-01T09:00:00.000000Z",
    updated_at: "2026-09-01T09:00:00.000000Z",
    user: {
      id: 900,
      email: "a.bello@unilag.edu.ng",
      username: "a.bello",
      first_name: "Amina",
      middle_name: null,
      last_name: "Bello",
      phone_number: null,
      avatar: null,
      is_active: true,
    },
    account_status: "INVITED",
    ...over,
  }
}

describe("the row the list is built from", () => {
  it("takes its status from accountStatus, not from is_active", () => {
    // An invitation that has lapsed, on an account the registry left active.
    // Read off `is_active` this row said ACTIVE and offered nothing.
    const row = toStaffRow(
      tutor({ account_status: "EXPIRED", user: { ...tutor().user } })
    )

    expect(row.status).toBe("EXPIRED")
    expect(lastCell(row.status)).toBe("invitation")
  })

  it("carries REVOKED through, so the row can offer Invite again", () => {
    expect(toStaffRow(tutor({ account_status: "REVOKED" })).status).toBe(
      "REVOKED"
    )
  })

  it("carries the lecturer id the resend and revoke endpoints take", () => {
    expect(toStaffRow(tutor({ id: 41 })).id).toBe(41)
  })

  it("renders an account the API cannot place as ACTIVE, with no controls", () => {
    // Neither a password nor an invitation — a registry-created row from
    // before invitations existed. Nothing is drawn for it, so it keeps the
    // rendering it had before this field arrived.
    const row = toStaffRow(tutor({ account_status: null }))

    expect(row.status).toBe("ACTIVE")
    expect(lastCell(row.status)).toBe("last")
  })

  it("reads a status the wire did not send as ACTIVE too", () => {
    expect(rowStatus(null)).toBe("ACTIVE")
  })

  it.each<LecturerAccountStatus>(["ACTIVE", "INVITED", "EXPIRED", "REVOKED"])(
    "passes %s through untouched",
    (status) => {
      expect(rowStatus(status)).toBe(status)
    }
  )
})

const row = (id: number, status: LecturerAccountStatus): StaffRow => ({
  id,
  name: "Amina Bello",
  email: `l${id}@unilag.edu.ng`,
  dept: "Computer Science",
  codes: [],
  students: 0,
  status,
  last: "—",
  faculty: "Faculty of Science",
})

describe("the bell line after a row's resend, from what the API said", () => {
  it("bells the drawn line when the invitation email went", () => {
    expect(rowResendNotice("resend", "x@y.ng", true)).toBe(
      rowResentNotice("x@y.ng")
    )
    expect(rowResendNotice("reinvite", "x@y.ng", true)).toBe(
      reinvitedNotice("x@y.ng")
    )
  })

  /**
   * 200 with invitationSent:false is the school's mail still being down. The
   * drawn lines say a fresh invitation went out, so neither may be written.
   */
  it("says nothing when the API reports the email did not go", () => {
    expect(rowResendNotice("resend", "x@y.ng", false)).toBeNull()
    expect(rowResendNotice("reinvite", "x@y.ng", false)).toBeNull()
  })
})

describe("the Lecturers list: this session's invites, then the API's page", () => {
  it("draws a row the API's page also holds once, not twice", () => {
    const merged = mergeStaffRows(
      [row(7, "INVITED")],
      [row(7, "INVITED"), row(3, "ACTIVE")]
    )

    expect(merged.map((r) => r.id)).toEqual([7, 3])
  })

  it("draws the API's copy of that row, so a stale session copy cannot linger", () => {
    // Invited here, then set up (or revoked) elsewhere: the refetched page
    // says ACTIVE, and the row must stop offering Resend and Revoke.
    const merged = mergeStaffRows(
      [row(7, "INVITED")],
      [row(9, "ACTIVE"), row(7, "ACTIVE")]
    )

    expect(merged.map((r) => [r.id, r.status])).toEqual([
      [7, "ACTIVE"],
      [9, "ACTIVE"],
    ])
  })

  it("keeps a session row the page does not hold yet, at the top", () => {
    expect(
      mergeStaffRows([row(7, "INVITED")], [row(3, "ACTIVE")]).map((r) => r.id)
    ).toEqual([7, 3])
  })

  it("never draws one id twice, whichever list repeats it", () => {
    const merged = mergeStaffRows(
      [row(7, "INVITED"), row(7, "INVITED")],
      [row(7, "EXPIRED")]
    )

    expect(merged.map((r) => [r.id, r.status])).toEqual([[7, "EXPIRED"]])
  })

  it("is the API's page alone when nothing was invited this session", () => {
    const page = [row(2, "ACTIVE"), row(1, "REVOKED")]

    expect(mergeStaffRows([], page)).toEqual(page)
  })
})

describe("redrawing one row from what the API answered", () => {
  it("replaces the row the call was made on", () => {
    const after = replaceRow([row(1, "INVITED"), row(2, "EXPIRED")], {
      ...row(2, "REVOKED"),
    })

    expect(after.map((r) => r.status)).toEqual(["INVITED", "REVOKED"])
  })

  it("leaves a list that does not hold the row alone", () => {
    const before = [row(1, "INVITED")]

    expect(replaceRow(before, row(9, "REVOKED"))).toEqual(before)
  })
})

/**
 * The other half of the slice is JSX and a service call, neither of which this
 * suite can run (vitest.config.ts is pure logic — no React plugin installs
 * against this dependency tree). What it CAN pin is that the component and
 * the page still reach for the functions above, and that the endpoint is the
 * one the API registered. Scanned as source, comments stripped.
 */
const SRC = path.resolve(process.cwd(), "src")

function code(rel: string): string {
  return readFileSync(path.join(SRC, rel), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

describe("the row, as the component draws it", () => {
  const staff = code("modules/portal/components/TeachingStaff.tsx")

  it("colours the pill from statusTone, not from an ACTIVE/not-ACTIVE flag", () => {
    expect(staff).toMatch(/statusTone\(l\.status\)/)
    expect(staff).not.toMatch(/l\.status === "ACTIVE"/)
  })

  it("picks the LAST ACTIVE cell's contents from lastCell", () => {
    expect(staff).toMatch(/lastCell\(l\.status\)/)
    expect(staff).toMatch(/cell === "last"/)
    expect(staff).toMatch(/cell === "invitation"/)
    expect(staff).toMatch(/cell === "reinvite"/)
  })

  it("labels the three controls from the lifted constants", () => {
    // Through invitationControlLabel since ruling 42 (README:1562-1563): the
    // label is the constant until that control's own request is out, and the
    // ruled in-flight word while it is.
    expect(staff).toMatch(
      /invitationControlLabel\(RESEND, pending === RESEND\)/
    )
    expect(staff).toMatch(
      /invitationControlLabel\(REVOKE, pending === REVOKE\)/
    )
    expect(staff).toMatch(
      /invitationControlLabel\(\s*INVITE_AGAIN,\s*pending === INVITE_AGAIN\s*\)/
    )
  })

  it("keys each row by its lecturer id, not by its address", () => {
    expect(staff).toMatch(/key=\{l\.id\}/)
    expect(staff).not.toMatch(/key=\{l\.email\}/)
  })

  it("disables every control on the row whose request is in flight", () => {
    // Ruling 42 made in-flight a label swap, so the row now carries WHICH
    // control is out rather than a bare row id — but every control on it is
    // still inert, because the other one acts on the same invitation and
    // would race the answer.
    expect(staff).toMatch(
      /const pending = busy\?\.id === l\.id \? busy\.control : null/
    )
    // The same three controls carry a second reason to be inert —
    // lecturers.manage, the permission their endpoints require. The in-flight
    // half is what this pins; TeachingStaff.test.ts pins the permission half.
    expect(
      staff.match(/disabled=\{pending !== null \|\| !canInvite\}/g)
    ).toHaveLength(3)
  })

  it("keeps the drawn control chrome — 11px, radius 7, 4px 10px", () => {
    expect(staff).toMatch(/fontSize: 11,/)
    expect(staff).toMatch(/borderRadius: 7,/)
    expect(staff).toMatch(/padding: "4px 10px",/)
  })
})

describe("the row, as the page wires it", () => {
  const page = code("app/(portal)/portal/page.tsx")

  it("sends Resend and Invite again to the same resend mutation", () => {
    expect(page.match(/resendRow\.mutate\(row\.id/g)).toHaveLength(2)
    expect(page).toMatch(/revokeRow\.mutate\(row\.id/)
  })

  it("bells each of the three with its own drawn line", () => {
    expect(page).toMatch(
      /rowResendNotice\(\s*"resend",\s*res\.data\.user\.email,\s*res\.invitationSent\s*\)/
    )
    expect(page).toMatch(/revokedNotice\(res\.data\.user\.email\)/)
    expect(page).toMatch(
      /rowResendNotice\(\s*"reinvite",\s*res\.data\.user\.email,\s*res\.invitationSent\s*\)/
    )
    // Never the drawn success line on its own, whatever the API said.
    expect(page).not.toMatch(/\browResentNotice\(/)
    expect(page).not.toMatch(/\breinvitedNotice\(/)
  })

  it("bells nothing for an answer that carried no line", () => {
    expect(page).toMatch(
      /const rowAnswered = \(updated: StaffRow, text: string \| null\)/
    )
    expect(page).toMatch(/if \(text !== null\) setBell\(/)
  })

  it("draws the list, and counts pending invites, from mergeStaffRows", () => {
    // Three call sites since bundle 67 ruling 42: the Lecturers table, the
    // pending-invite count, and the Assign lecturer picker — which is handed
    // the same rows so it cannot offer somebody the table says is not here.
    expect(page.match(/mergeStaffRows\(invited, staff\)/g)).toHaveLength(3)
    expect(page).toMatch(/lecturers=\{mergeStaffRows\(invited, staff\)\}/)
    expect(page).not.toMatch(/\[\.\.\.invited, \.\.\.staff\]/)
  })

  it("refetches the list once an invite has created its row", () => {
    expect(page).toMatch(
      /setInvited\(\(v\) => \[lecturer, \.\.\.v\]\)[\s\S]{0,200}?void qc\.invalidateQueries\(\{ queryKey: usersKeys\.tutors\.all \}\)/
    )
  })

  it("redraws the row from what the API answered", () => {
    expect(page).toMatch(/replaceRow\(v, updated\)/)
  })

  /**
   * Both halves refetch, and for different reasons: an answered call has a
   * newer row than the list holds, and a refused one means the row on screen
   * was stale enough to offer a control the API would not honour. Counted,
   * because either alone reads as "the page invalidates somewhere".
   */
  it("refetches the list after an answer AND after a refusal", () => {
    // Three: the row's answer, the row's refusal, and the invite above.
    expect(
      page.match(/invalidateQueries\(\{ queryKey: usersKeys\.tutors\.all \}\)/g)
    ).toHaveLength(3)
    expect(page).toMatch(
      /const rowAnswered = [\s\S]{0,300}?invalidateQueries\(\{ queryKey: usersKeys\.tutors\.all \}\)/
    )
    // The refusal now also says so on the row (ruling 42's inline neg line),
    // and still refetches: a 409 INVITATION_NOT_PENDING means the row on
    // screen is stale whatever the row has been given to say.
    expect(page).toMatch(
      /const rowRefused = \(error: unknown, id: number\) => \{\s*setFailedRow\(\{ id, line: invitationRowFailure\(error\) \}\)\s*void qc\.invalidateQueries\(\{ queryKey: usersKeys\.tutors\.all \}\)/
    )
  })

  it("holds the acting row so its controls go inert — on all three", () => {
    // With the control that was pressed, since ruling 42: only that one swaps
    // its label. rowPressed() also answers the old failure line.
    expect(
      page.match(/rowPressed\(row\.id, (?:RESEND|REVOKE|INVITE_AGAIN)\)/g)
    ).toHaveLength(3)
    expect(page).toMatch(/busy=\{busyRow\}/)
    expect(page).toMatch(/failedRow=\{failedRow\}/)
  })
})

describe("the invite and resend calls", () => {
  const api = code("services/usersApi.ts")

  it("POSTs the invite to the route the API registered", () => {
    expect(api).toMatch(
      /apiClient\.post<WireInvitationResponse>\(\s*"\/users\/lecturers\/invitations",\s*payload,/
    )
  })

  it("POSTs the resend to the route the API registered", () => {
    expect(api).toMatch(
      /apiClient\.post<WireInvitationResponse>\(\s*`\/users\/lecturers\/\$\{lecturerId\}\/invitation\/resend`,/
    )
  })

  /**
   * invitationSent:false is the only way the portal learns the school's mail
   * is down. A mapper that answered `true` would put the drawn success lines
   * over every failed send — so it is read from the response, in both calls.
   */
  it("reads invitationSent from what the API answered, in both calls", () => {
    expect(
      api.match(
        /return \{ data: mapTutor\(res\.data\), invitationSent: res\.invitationSent \}/g
      )
    ).toHaveLength(2)
    expect(api).not.toMatch(/invitationSent: (true|false)\b/)
  })
})

describe("the revoke call", () => {
  const api = code("services/usersApi.ts")

  it("DELETEs the invitation route the API registered", () => {
    expect(api).toMatch(
      /apiClient\.delete<\{ data: WireLecturer \}>\(\s*`\/users\/lecturers\/\$\{lecturerId\}\/invitation`/
    )
  })

  it("maps accountStatus onto the row rather than inferring it", () => {
    expect(api).toMatch(/account_status: l\.accountStatus \?\? null,/)
  })
})

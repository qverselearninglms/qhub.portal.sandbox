import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { TeachingStaff } from "@/modules/portal/components/TeachingStaff"
import {
  invitationControlLabel,
  invitationRowFailure,
  INVITE_AGAIN,
  RESEND,
  REVOKE,
  type InvitationControl,
  type StaffRow,
} from "@/modules/portal/data/lecturers"
import { RECOVERY_LINES } from "@/lib/auth/recovery"

/**
 * Lecturers draws what the reader may actually do (bundle 67 ruling 42,
 * README:1560-1561).
 *
 * Every invitation verb on this card — Invite lecturer, Resend, Revoke,
 * "Invite again" — is LecturerInvitationController's, and it requires
 * lecturers.manage on all three routes. The card shipped offering all four to
 * everybody who holds the admin shell, so an admin without the permission was
 * told they could invite a lecturer and found out otherwise from a 403. That
 * is the console lying about what the reader can do; the API was never the
 * thing at fault.
 *
 * Ruling 42 rules the fix and its shape: the disabled button carries the
 * permission banner rule. So this is NOT product rule 1 ("a control the
 * server would refuse is not offered") — the control stays, disabled, and the
 * banner names the string to ask for.
 *
 * Rendered to markup rather than probed: what is on trial is what the card
 * prints, and that a disabled control is disabled in the DOM is the whole
 * guarantee that pressing it sends nothing.
 */

const row = (over: Partial<StaffRow> = {}): StaffRow => ({
  id: 1,
  name: "Ada Obi",
  email: "ada.obi@unilag.edu.ng",
  dept: "Computer Science",
  faculty: "Faculty of Science",
  codes: [],
  students: 0,
  status: "ACTIVE",
  last: "2 hours ago",
  ...over,
})

function markup(props: {
  lecturers?: StaffRow[]
  canInvite: boolean
  busy?: { id: number; control: InvitationControl } | null
  failedRow?: { id: number; line: string } | null
}) {
  return renderToStaticMarkup(
    createElement(TeachingStaff, {
      lecturers: props.lecturers ?? [row()],
      canInvite: props.canInvite,
      busy: props.busy ?? null,
      failedRow: props.failedRow ?? null,
      onInvite: () => {},
      onResend: () => {},
      onRevoke: () => {},
      onInviteAgain: () => {},
    })
  )
}

/**
 * The rendered tag for a control, by its label.
 *
 * React writes a disabled attribute as a bare `disabled=""`, so the tag is
 * where "may this be pressed" is actually readable.
 */
function tagFor(html: string, label: string): string {
  const at = html.indexOf(`>${label}<`)

  expect(at).toBeGreaterThan(-1)

  const opens = html.lastIndexOf("<button", at)

  return html.slice(opens, at + 1)
}

describe("what an admin who holds lecturers.manage is offered", () => {
  it("has a live Invite lecturer and no banner", () => {
    const html = markup({ canInvite: true })

    expect(tagFor(html, "Invite lecturer")).not.toContain("disabled")
    // Nothing is refused, so nothing is named. A banner shown to a reader who
    // holds the permission would tell them they do not.
    expect(html).not.toContain("Missing permission:")
    expect(html).not.toContain("lecturers.manage")
  })

  it("keeps the row controls live on both invitation states", () => {
    const html = markup({
      lecturers: [
        row({ id: 2, status: "INVITED", email: "new.lecturer@unilag.edu.ng" }),
        row({ id: 3, status: "REVOKED", email: "gone@unilag.edu.ng" }),
      ],
      canInvite: true,
    })

    expect(tagFor(html, "Resend")).not.toContain("disabled")
    expect(tagFor(html, "Revoke")).not.toContain("disabled")
    expect(tagFor(html, "Invite again")).not.toContain("disabled")
  })
})

describe("what an admin without lecturers.manage is offered", () => {
  it("keeps the button, disables it, and names the permission", () => {
    const html = markup({ canInvite: false })

    // Ruling 42: the control is VISIBLE and disabled. Hiding it would leave
    // an admin with nothing to ask their institution for.
    expect(html).toContain(">Invite lecturer<")
    expect(tagFor(html, "Invite lecturer")).toContain("disabled")
    // A disabled button fires no click, so no request leaves the page — that
    // attribute IS the guarantee, which is why it is asserted on the tag.
    expect(tagFor(html, "Invite lecturer")).toContain(`cursor:default`)

    expect(html).toContain("Missing permission:")
  })

  it("names lecturers.manage exactly once, however many rows are refused", () => {
    const html = markup({
      lecturers: [
        row({ id: 2, status: "INVITED", email: "new.lecturer@unilag.edu.ng" }),
        row({ id: 3, status: "EXPIRED", email: "stale@unilag.edu.ng" }),
        row({ id: 4, status: "REVOKED", email: "gone@unilag.edu.ng" }),
      ],
      canInvite: false,
    })

    // Four disabled controls, one refusal. Repeating the string per row would
    // read as four separate refusals of four separate permissions.
    expect(html.split("lecturers.manage").length - 1).toBe(1)
    expect(html.split("Missing permission:").length - 1).toBe(1)
  })

  it("renders the permission in the portal's own mono face", () => {
    const html = markup({ canInvite: false })

    // Not the console's MissingPermissionBanner: its token carries
    // `qhub-mono`, which is declared in platform-tokens.css and never loaded
    // on this page, so the string would print in the body face.
    expect(html).toMatch(
      /class="portal-mono"[^>]*>lecturers\.manage<|Missing permission: <span class="portal-mono"/
    )
    expect(html).not.toContain("qhub-mono")
  })

  it("adds no sentence of its own to the refusal", () => {
    const html = markup({ canInvite: false })

    // The console banner's second line and its dismiss are the console's, not
    // copy ruling 42 drew for this card.
    expect(html).not.toContain("That action needs a permission")
    expect(html).not.toContain("Dismiss")
  })

  it("gates the row controls on the same permission", () => {
    const html = markup({
      lecturers: [
        row({ id: 2, status: "INVITED", email: "new.lecturer@unilag.edu.ng" }),
        row({ id: 3, status: "REVOKED", email: "gone@unilag.edu.ng" }),
      ],
      canInvite: false,
    })

    // Resend, Revoke and "Invite again" hit the same three routes as the
    // header's control, so they cannot be live while it is refused.
    expect(tagFor(html, "Resend")).toContain("disabled")
    expect(tagFor(html, "Revoke")).toContain("disabled")
    expect(tagFor(html, "Invite again")).toContain("disabled")
    // Still drawn, for the same reason the header's button is.
    expect(html).toContain(">Resend<")
    expect(html).toContain(">Revoke<")
    expect(html).toContain(">Invite again<")
  })

  it("still draws the table — the permission gates writes, not the read", () => {
    const html = markup({ canInvite: false })

    expect(html).toContain("Ada Obi")
    expect(html).toContain("Computer Science")
    // The empty-state line is a claim about the institution's staff and would
    // be false here; the refusal must not be mistaken for an empty list.
    expect(html).not.toContain("No teaching staff yet")
  })
})

const SRC = path.resolve(process.cwd(), "src")

describe("the console reads the permission off /auth/me", () => {
  it("passes canInvite from perms, not from the admin shell", () => {
    const page = readFileSync(
      path.join(SRC, "app/(portal)/portal/page.tsx"),
      "utf8"
    )

    // The role names a SHELL; a permission is granted to whichever roles an
    // institution chose to put it on, so the shell can never stand in for it.
    expect(page).toMatch(
      /const mayInviteLecturer = perms\.includes\("lecturers\.manage"\)/
    )
    expect(page).toMatch(/canInvite=\{mayInviteLecturer\}/)
  })
})

/*
 * The invitation rows' two undrawn states, ruled by bundle 67 ruling 42
 * (README:1562-1563) on BOTH surfaces: in-flight is a LABEL SWAP, a failure
 * is an INLINE NEG LINE under the row.
 *
 * This corrects D-28, which read bundle 60's "toast-free inline states, drawn
 * with the rows" against an IP39 that draws only the successes, and so left a
 * control in flight as `disabled` and nothing else and drew no failure state
 * at all. A press that did not land changed nothing on screen and said
 * nothing — the reader's only signal was a control that came back enabled.
 */

/** Two invitation rows, so "on that row only" is a question worth asking. */
const twoInvitations = [
  row({ id: 2, status: "INVITED", email: "new.lecturer@unilag.edu.ng" }),
  row({ id: 3, status: "EXPIRED", email: "stale@unilag.edu.ng" }),
]

describe("a control with its own request out", () => {
  it("says Resending… on the pressed row, and only there", () => {
    const html = markup({
      lecturers: twoInvitations,
      canInvite: true,
      busy: { id: 2, control: RESEND },
    })

    expect(html).toContain(">Resending…<")
    // The second row was not pressed and is still offering a plain Resend.
    expect(html.split(">Resending…<").length - 1).toBe(1)
    expect(html.split(">Resend<").length - 1).toBe(1)
  })

  it("says Revoking… when it was the Revoke that was pressed", () => {
    const html = markup({
      lecturers: twoInvitations,
      canInvite: true,
      busy: { id: 3, control: REVOKE },
    })

    expect(html).toContain(">Revoking…<")
    expect(html.split(">Revoking…<").length - 1).toBe(1)
    // The swap is the pressed control's alone: its neighbour keeps its word.
    expect(html.split(">Resend<").length - 1).toBe(2)
  })

  it("says Inviting again… on a REVOKED row's one control", () => {
    const html = markup({
      lecturers: [
        row({ id: 4, status: "REVOKED", email: "gone@unilag.edu.ng" }),
      ],
      canInvite: true,
      busy: { id: 4, control: INVITE_AGAIN },
    })

    expect(html).toContain(">Inviting again…<")
    expect(html).not.toContain(">Invite again<")
  })

  it("spells the ellipsis as ONE character, as the ruling writes it", () => {
    // "Resending…" — not three full stops. A row that printed "Resending..."
    // would not be the ruled string.
    expect([...invitationControlLabel(RESEND, true)].pop()).toBe("…")
    expect(invitationControlLabel(RESEND, true)).not.toContain("...")
    expect(invitationControlLabel(RESEND, true)).toHaveLength(10)
  })

  it("leaves every label alone while nothing is in flight", () => {
    const html = markup({ lecturers: twoInvitations, canInvite: true })

    expect(html).not.toContain("Resending…")
    expect(html).not.toContain("Revoking…")
    expect(invitationControlLabel(RESEND, false)).toBe(RESEND)
    expect(invitationControlLabel(REVOKE, false)).toBe(REVOKE)
    expect(invitationControlLabel(INVITE_AGAIN, false)).toBe(INVITE_AGAIN)
  })

  it("still disables every control on the row, not only the pressed one", () => {
    const html = markup({
      lecturers: [twoInvitations[0]],
      canInvite: true,
      busy: { id: 2, control: RESEND },
    })

    // The other control acts on the same invitation and would race the
    // answer, so in flight disables the row rather than one button.
    expect(tagFor(html, "Resending…")).toContain("disabled")
    expect(tagFor(html, "Revoke")).toContain("disabled")
  })

  it("leaves the other row's controls live", () => {
    const html = markup({
      lecturers: twoInvitations,
      canInvite: true,
      busy: { id: 2, control: RESEND },
    })

    // Nothing stops a second row being acted on while the first is out.
    expect(tagFor(html, "Resend")).not.toContain("disabled")
  })
})

/*
 * The four refusals these three controls can actually draw, in the shape
 * `ApiClientError` carries them: the body on `.data`, its `message` copied
 * onto `.message`. Every one says what happened and what to do next.
 */
const refusal = (status: number, message: string, code: string) => ({
  status,
  message,
  data: { message, error: { code } },
})

/** The invitee set their password while the list sat open. */
const SET_UP = refusal(
  409,
  "This account has already been set up.",
  "INVITATION_NOT_PENDING"
)

/** A second press, or a second admin who revoked first. */
const NOT_PENDING = refusal(
  409,
  "There is no pending invitation on this account.",
  "INVITATION_NOT_PENDING"
)

/** The invite throttle. */
const TOO_MANY = {
  status: 429,
  message: RECOVERY_LINES.TOO_MANY,
  data: {
    message: RECOVERY_LINES.TOO_MANY,
    error: { code: "TOO_MANY_ATTEMPTS", retryAfter: 600 },
  },
}

describe("a press that did not land", () => {
  it("puts the server's own sentence under that row, in neg", () => {
    const html = markup({
      lecturers: twoInvitations,
      canInvite: true,
      failedRow: { id: 2, line: SET_UP.message },
    })

    expect(html).toContain("This account has already been set up.")

    const at = html.indexOf("This account has already been set up.")
    const opens = html.lastIndexOf("<div", at)

    // The neg tone is the ruling's ("inline NEG line"), and it is what tells
    // a reader at a glance that the press failed rather than landed.
    expect(html.slice(opens, at)).toContain("var(--neg)")
  })

  it("puts it under the row that failed and no other", () => {
    const html = markup({
      lecturers: twoInvitations,
      canInvite: true,
      failedRow: { id: 3, line: NOT_PENDING.message },
    })

    expect(
      html.split("There is no pending invitation on this account.").length - 1
    ).toBe(1)
    // Under the row: the sentence comes AFTER that row's own address, not
    // before it, so it reads as belonging to it.
    expect(html.indexOf("stale@unilag.edu.ng")).toBeLessThan(
      html.indexOf("There is no pending invitation on this account.")
    )
  })

  it("says nothing at all while nothing has failed", () => {
    // One INVITED row: its pill is the warn tone, so any neg in this markup
    // could only be the failure line.
    const html = markup({ lecturers: [twoInvitations[0]], canInvite: true })

    expect(html).not.toContain("var(--neg)")
    expect(html).not.toContain(RECOVERY_LINES.FAILED)
  })
})

describe("what the row's failure line says", () => {
  it("repeats the API's words when the refusal carried any", () => {
    expect(invitationRowFailure(SET_UP)).toBe(
      "This account has already been set up."
    )
    expect(invitationRowFailure(NOT_PENDING)).toBe(
      "There is no pending invitation on this account."
    )
    expect(invitationRowFailure(TOO_MANY)).toBe(
      "Too many tries — wait 10 minutes. Your account is not locked."
    )
  })

  it("claims our own fault only when the failure carried no words", () => {
    expect(
      invitationRowFailure({ status: 500, message: "Server error (500)" })
    ).toBe(RECOVERY_LINES.FAILED)
    expect(
      invitationRowFailure({ status: 500, message: "Server error (500)" })
    ).toBe("Something went wrong on our side — nothing changed. Try again.")
  })

  it("never tells an admin a correct refusal was our fault", () => {
    for (const named of [SET_UP, NOT_PENDING, TOO_MANY]) {
      expect(invitationRowFailure(named)).not.toBe(RECOVERY_LINES.FAILED)
    }
  })

  it("still speaks for a permission refusal, unlike the console's mirror", () => {
    // The console hands that one to its error-driven banner. This card's
    // banner is driven by `canInvite` off /auth/me and is never raised by an
    // error, so a stale-permission refusal is the row's to say or it is said
    // nowhere.
    expect(
      invitationRowFailure({
        status: 403,
        message: "Missing permission: lecturers.manage",
        data: {
          message: "Missing permission: lecturers.manage",
          error: { code: "MISSING_PERMISSION", permission: "lecturers.manage" },
        },
      })
    ).toBe("Missing permission: lecturers.manage")
  })
})

describe("the console drives the two row states", () => {
  const page = () =>
    readFileSync(path.join(SRC, "app/(portal)/portal/page.tsx"), "utf8")

  it("tracks WHICH control was pressed, not just which row", () => {
    // A row-only busy flag cannot swap one label: it does not know which of
    // the row's controls is the one that is doing something.
    expect(page()).toMatch(
      /const \[busyRow, setBusyRow\] = useState<\{\s*id: number\s*control: InvitationControl\s*\} \| null>\(null\)/
    )
    expect(page()).toMatch(/rowPressed\(row\.id, RESEND\)/)
    expect(page()).toMatch(/rowPressed\(row\.id, REVOKE\)/)
    expect(page()).toMatch(/rowPressed\(row\.id, INVITE_AGAIN\)/)
  })

  it("answers the old failure on the next press", () => {
    // The line was about the press before it and is no longer true of
    // anything on screen.
    expect(page()).toMatch(
      /const rowPressed = \(id: number, control: InvitationControl\) => \{\s*setBusyRow\(\{ id, control \}\)\s*setFailedRow\(null\)\s*\}/
    )
  })

  it("keeps the refetch a refusal already earned", () => {
    // A 409 INVITATION_NOT_PENDING means the row on screen is stale, whatever
    // the row now says about the press.
    expect(page()).toMatch(
      /const rowRefused = \(error: unknown, id: number\) => \{\s*setFailedRow\(\{ id, line: invitationRowFailure\(error\) \}\)\s*void qc\.invalidateQueries\(\{ queryKey: usersKeys\.tutors\.all \}\)\s*setBusyRow\(null\)\s*\}/
    )
  })

  it("hands both states to the card", () => {
    expect(page()).toMatch(/busy=\{busyRow\}/)
    expect(page()).toMatch(/failedRow=\{failedRow\}/)
  })

  it("no longer quotes the struck Refund & re-invoice copy", () => {
    // Ruling 1 (README:1450-1454; IP:3250-3253) made the action a RECORD —
    // "Mark refunded". A docblock still naming the struck control sends the
    // next reader looking for a button that is not there.
    expect(page()).not.toContain("re-invoice")
    expect(page()).toContain('"Mark refunded"')
  })
})

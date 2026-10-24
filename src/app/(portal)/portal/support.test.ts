import { readFileSync } from "node:fs"
import path from "node:path"

import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * A lecturer's Support screen, and the request behind it (PORTAL-07 · G23).
 *
 * README 409-410 and 429 put Support in both navs, but the screen only ever
 * answered for one of them: `/support/tickets` was `role:admin`, so the page
 * did not even make the request for a lecturer — it drew the TICKETS seed
 * instead, and the quick action beside it posted a raise that came back 403.
 * A lecturer was therefore shown somebody else's TKT-5102, and a reply typed
 * under it returned silently because the ticket existed nowhere but the
 * browser.
 *
 * The endpoint now admits tutors and narrows the answer to what they raised
 * (LecturerSupportTicketsTest), so this half is: one request, made in either
 * shell, and no seed behind it.
 *
 * There is no JSX runner here (vitest.config.ts), so the two halves are
 * tested the way the rest of this suite tests a page — the transport against
 * a mocked client, the wiring by scanning the source that calls it.
 */

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get, post },
}))

import { supportApi } from "@/services/supportApi"
import type { WireTicket } from "@/services/supportApi"

/** Every one of these reads is authenticated — apiClient's own flag. */
const AUTH = { access_token: true }

const wire = (over: Partial<WireTicket> = {}): WireTicket => ({
  id: 12,
  reference: "TKT-5102",
  subject: "Result upload validation rejecting a whole faculty",
  category: "BUG",
  priority: "HIGH",
  status: "OPEN",
  raisedBy: "R. Osei",
  createdAt: "2026-09-02T14:20:00+00:00",
  lastActivityAt: "2026-09-02T16:05:00+00:00",
  ...over,
})

const read = (file: string) =>
  readFileSync(path.join(process.cwd(), file), "utf8")

/** The page with its comments removed, so only code is scanned. */
const PAGE = read("src/app/(portal)/portal/page.tsx")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

/**
 * One region of the page rather than the whole file: everything else on it
 * belongs to another slice, and a scan that reached into it would fail for
 * their reasons.
 */
function block(from: string, to: string): string {
  const start = PAGE.indexOf(from)

  expect(start).toBeGreaterThan(-1)

  const end = PAGE.indexOf(to, start)

  expect(end).toBeGreaterThan(start)

  return PAGE.slice(start, end)
}

describe("what the ticket list answers", () => {
  beforeEach(() => {
    get.mockReset()
    post.mockReset()
  })

  it("is one authenticated read of the institution's own host", async () => {
    get.mockResolvedValue({ data: [wire()] })

    await expect(supportApi.list()).resolves.toEqual([wire()])
    // No tenant named by the client: the host carries it (supportApi's own
    // docblock), so the path is the same one an admin reads.
    expect(get).toHaveBeenCalledWith("/support/tickets", AUTH)
  })

  it("is the rows the endpoint sent, which for a lecturer are their own", async () => {
    // The endpoint filters by raiser for a non-admin, so "their own" is the
    // server's word, not a second sweep here.
    const mine = [
      wire({ id: 41, reference: "TKT-5210", subject: "Zoom link not posting" }),
      wire({ id: 42, reference: "TKT-5214", subject: "Marks stuck SUBMITTED" }),
    ]

    get.mockResolvedValue({ data: mine })

    await expect(supportApi.list()).resolves.toEqual(mine)
  })

  it("is empty for a lecturer who has raised nothing — not a seed", async () => {
    get.mockResolvedValue({ data: [] })

    const answered = await supportApi.list()

    expect(answered).toEqual([])
    // The defect this closes, asserted by presence over the whole answer: the
    // seeded TKT-5102 was drawn for every lecturer in the estate, subject and
    // all, and the empty list is what replaces it.
    expect(JSON.stringify(answered)).not.toContain("TKT-5102")
    expect(JSON.stringify(answered)).not.toContain(
      "Result upload validation rejecting a whole faculty"
    )
  })

  it("answers nothing rather than throwing when the body carries no data", async () => {
    get.mockResolvedValue({})

    await expect(supportApi.list()).resolves.toEqual([])
  })
})

describe("raising a ticket", () => {
  beforeEach(() => {
    get.mockReset()
    post.mockReset()
  })

  it("posts the subject and body, and is answered with the real reference", async () => {
    post.mockResolvedValue({ data: wire({ reference: "TKT-5311" }) })

    await expect(
      supportApi.raise({
        subject: "Zoom link not posting to Moodle",
        body: "Thursday's class link never appeared on the course page.",
      })
    ).resolves.toMatchObject({ reference: "TKT-5311" })

    expect(post).toHaveBeenCalledWith(
      "/support/tickets",
      {
        subject: "Zoom link not posting to Moodle",
        body: "Thursday's class link never appeared on the course page.",
      },
      AUTH
    )
  })

  it("sends no priority — the platform team sets it when they pick it up", async () => {
    // Bundle 30 removed the chips, and the receipt the page writes says the
    // team will set one. A priority sent from here would be discarded, so
    // asserted over the whole body rather than by shape alone.
    post.mockResolvedValue({ data: wire() })

    await supportApi.raise({ subject: "Marks stuck", body: "Since Monday." })

    const body = post.mock.calls[0]?.[1]

    expect(Object.keys(body as object)).toEqual(["subject", "body"])
    expect(JSON.stringify(body)).not.toContain("priority")
    expect(JSON.stringify(body)).not.toContain("URGENT")
  })

  it("addresses a reply to the ticket's own id", async () => {
    post.mockResolvedValue({ data: wire() })

    await supportApi.reply(12, "Any news on this?")

    expect(post).toHaveBeenCalledWith(
      "/support/tickets/12/reply",
      { body: "Any news on this?" },
      AUTH
    )
  })
})

describe("the portal page's Support screen", () => {
  it("asks for the ticket list in either shell", () => {
    const query = block("const ticketsQuery = useQuery({", "})")

    expect(query).toMatch(/enabled: role !== null,/)
    // The shell decided whether the request was made at all, so a lecturer's
    // screen never had a server row to draw.
    expect(query).not.toMatch(/role !== null && admin/)
  })

  it("keeps no seeded tickets behind the screen", () => {
    expect(PAGE).not.toMatch(/\bTICKETS\b/)
    expect(PAGE).not.toMatch(/admin \? serverTickets/)
    expect(PAGE).not.toMatch(/\bsupportTickets\b/)
  })

  it("hands Support the server's rows and the server's pending state", () => {
    const screen = block('{view === "support" && (', "onNew=")

    expect(screen).toMatch(/tickets=\{serverTickets\}/)
    // A lecturer's list was never in flight, so the delayed "Loading…" was
    // gated on the shell as well. One request now, one pending state.
    expect(screen).toMatch(/loading=\{ticketsQuery\.isPending\}/)
    expect(screen).not.toMatch(/admin && ticketsQuery\.isPending/)
  })

  it("counts the badge and the dashboard figure off that same list", () => {
    // Three readings of one list, as the canvas derives them — a badge that
    // counted a seed would point at a screen that disagreed with it.
    expect(PAGE).toMatch(
      /support: serverTickets\.filter\(\(t\) => t\.status === "OPEN"\)\.length/
    )
    expect(PAGE).toMatch(
      /serverTickets\.filter\(\(t\) => t\.status === "OPEN"\)\.length\s*\),/
    )
  })

  it("replies to an id from the list the screen drew, then reads both again", () => {
    const reply = block("onReply={async (ref, text) => {", "/>")

    expect(reply).toMatch(
      /serverTickets\.find\(\(t\) => t\.ref === ref\)\?\.id/
    )
    expect(reply).toMatch(/supportApi\.reply\(id, text\)/)
    expect(reply).toMatch(/ticketsQuery\.refetch\(\)/)
    expect(reply).toMatch(/openTicketQuery\.refetch\(\)/)
  })

  it("raises against the server and reads the list again, keeping no local copy", () => {
    const raise = block("{raising && (", "/>")

    /*
     * `category` joined the body at B126 §7 — undefined for every role but the
     * bursary, whose four chips send one. Matched with the category rather
     * than loosened to `.raise(` so this still pins that the WHOLE payload
     * goes to the server and nothing is held locally, which is the test's
     * point.
     */
    expect(raise).toMatch(/supportApi\.raise\(\{ subject, body, category \}\)/)
    expect(raise).toMatch(/ticketsQuery\.refetch\(\)/)
    // The receipt names the reference the server gave back, so a raise that
    // failed leaves no row and no bell line behind it.
    expect(raise).toMatch(/created\.reference/)
    expect(raise).not.toMatch(/setTickets\(/)
  })

  it("offers the raise from the lecturer's quick actions as well as the admin's", () => {
    // Both arms of the quickActions ternary (README 429 puts Support in the
    // lecturer nav); the action's own copy is the canvas's.
    expect(PAGE.match(/label: "Raise a support ticket"/g)).toHaveLength(2)
  })
})

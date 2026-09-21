import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it, vi } from "vitest"

/**
 * Who the console may hand a ticket to.
 *
 * Both dialogs that assign a ticket used to read the team directory, GET
 * /platform/team, which is gated on team.read. PlatformRbacSeeder does not
 * grant the seeded SUPPORT role team.read — the role that actually works the
 * queue — so the one person most likely to assign a ticket saw an empty list
 * and MI-044-01 stayed owner-only. The list now comes from a route of its
 * own, under the permission the assignment itself needs.
 */
const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({ default: { get } }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@tanstack/react-query", () => ({
  useMutation: (options: unknown) => options,
  useQuery: (options: unknown) => options,
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  queryOptions: (options: unknown) => options,
}))

import { ticketAssigneesQuery } from "@/modules/tickets/hooks/use-tickets"
import { ticketKeys } from "@/modules/tickets/services/tickets.service"

/** A source file with its comments stripped, so a pin reads code only. */
function source(relative: string): string {
  return readFileSync(path.resolve(process.cwd(), relative), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")
}

describe("the assignee directory", () => {
  it("asks the tickets route, not the team directory", async () => {
    get.mockResolvedValueOnce({
      data: [{ id: 4, username: "T. Banda", email: "t.banda@qhub.io" }],
    })

    const fetchAssignees = ticketAssigneesQuery(true)
      .queryFn as () => Promise<unknown>
    const people = await fetchAssignees()

    expect(get).toHaveBeenCalledWith("/platform/tickets/assignees", {
      access_token: true,
    })
    expect(people).toEqual([
      { id: 4, username: "T. Banda", email: "t.banda@qhub.io" },
    ])
  })

  it("is asked for only by a session that may assign a ticket", () => {
    expect(ticketAssigneesQuery(false).enabled).toBe(false)
    expect(ticketAssigneesQuery(true).enabled).toBe(true)
  })

  it("does not retry a refusal", () => {
    // A 403 here is an answer, not a transport failure: asking again cannot
    // change it, and three more asks per open is what the team directory did.
    expect(ticketAssigneesQuery(true).retry).toBe(false)
  })

  it("keeps its own cache entry, not the team page's", () => {
    // Sharing platformTeamKeys.users() would hand a tickets.manage holder a
    // cache entry the team page fills with accounts, roles and invitation
    // state — which is the whole reason this route is separate.
    expect(ticketAssigneesQuery(true).queryKey).toEqual(ticketKeys.assignees())
    expect(ticketKeys.assignees()).toEqual(["tickets", "assignees"])
  })

  it("gates the hook on tickets.manage, in one place", () => {
    const code = source("src/modules/tickets/hooks/use-tickets.ts")

    expect(code).toMatch(/const \{ can \} = usePlatformPermissions\(\)/)
    expect(code).toMatch(
      /useQuery\(ticketAssigneesQuery\(can\("tickets\.manage"\)\)\)/
    )
    expect(code).not.toMatch(/team\.read/)
  })
})

describe("the dialogs that hand a ticket over", () => {
  const dialogs = [
    "src/modules/tickets/components/AssignTicketDialog.tsx",
    "src/modules/tickets/components/LogTicketDialog.tsx",
  ]

  it.each(dialogs)("takes its staff list from the hook: %s", (file) => {
    const code = source(file)

    expect(code).toMatch(/const \{ data: team \} = useTicketAssignees\(\)/)
  })

  it.each(dialogs)("no longer reads the team directory: %s", (file) => {
    const code = source(file)

    expect(code).not.toMatch(/staffDirectoryQuery/)
    expect(code).not.toMatch(/team\.read/)
    expect(code).not.toMatch(/platform-team/)
  })
})

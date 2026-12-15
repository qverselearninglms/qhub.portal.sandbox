import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * "Other administrators" — a school's admins besides its primary admin,
 * invited from the console only (ruled 2026-12-15).
 *
 * Pinned: the routes each press calls, that the primary-admin row's controls
 * and tones are reused per row, the form's own check, and the two lines an
 * invite can end in (sent, or created-but-not-emailed).
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("@/lib/clients/apiClient", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}))

type Captured = {
  mutationFn: (arg: never) => unknown
  onSuccess?: (answer: never) => void
}

let listAnswer: AdditionalAdmin[] | undefined
let mutations: Captured[] = []

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: listAnswer, isError: false, error: undefined }),
  useMutation: (options: unknown) => {
    mutations = [...mutations, options as Captured]

    return { mutate: vi.fn(), isPending: false }
  },
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

import apiClient from "@/lib/clients/apiClient"
import {
  ADDITIONAL_ADMINS_TITLE,
  AdditionalAdminsCard,
  INVITE_NOT_EMAILED,
  NO_ADDITIONAL_ADMINS,
  adminRowName,
  inviteAdminProblem,
  invitedLine,
} from "@/modules/institutions/drawer/AdditionalAdminsCard"
import {
  INVITE_AGAIN,
  RESEND,
  REVOKE,
} from "@/modules/institutions/drawer/OverviewTab"
import {
  additionalAdminsService,
  type AdditionalAdmin,
} from "@/modules/institutions/services"

const TENANT = 7

function admin(over: Partial<AdditionalAdmin> = {}): AdditionalAdmin {
  return {
    id: 41,
    name: "Ada Obi",
    email: "ada@unilag.edu.ng",
    accountStatus: "INVITED",
    invitation: {
      status: "INVITED",
      expiresAt: "2026-12-22T09:00:00Z",
      invitedAt: "2026-12-15T09:00:00Z",
      invitedByName: "Emeka",
      lastSentAt: "2026-12-15T09:00:00Z",
    },
    ...over,
  }
}

function card(): string {
  return renderToStaticMarkup(
    createElement(AdditionalAdminsCard, { tenantId: TENANT })
  )
}

beforeEach(() => {
  listAnswer = undefined
  mutations = []
  vi.mocked(apiClient.get).mockReset().mockResolvedValue({ data: [] })
  vi.mocked(apiClient.post)
    .mockReset()
    .mockResolvedValue({ data: { admin: admin(), emailed: true } })
  vi.mocked(apiClient.delete)
    .mockReset()
    .mockResolvedValue({ data: { admin: admin() } })
})

describe("the service calls the console's own routes", () => {
  it("lists, invites, resends and revokes under /platform/tenants/{id}/admins", async () => {
    await additionalAdminsService.list(TENANT)
    expect(apiClient.get).toHaveBeenCalledWith(
      "/platform/tenants/7/admins",
      expect.anything()
    )

    const payload = { firstName: "Ada", lastName: "Obi", email: "a@b.ng" }
    await additionalAdminsService.invite(TENANT, payload)
    expect(apiClient.post).toHaveBeenCalledWith(
      "/platform/tenants/7/admins/invitations",
      payload,
      expect.anything()
    )

    await additionalAdminsService.resend(TENANT, 41)
    expect(apiClient.post).toHaveBeenLastCalledWith(
      "/platform/tenants/7/admins/41/invitation/resend",
      undefined,
      expect.anything()
    )

    await additionalAdminsService.revoke(TENANT, 41)
    expect(apiClient.delete).toHaveBeenCalledWith(
      "/platform/tenants/7/admins/41/invitation",
      expect.anything()
    )
  })
})

describe("the card", () => {
  it("says so when the school has no other administrators", () => {
    listAnswer = []
    const html = card()

    expect(html).toContain(ADDITIONAL_ADMINS_TITLE)
    expect(html).toContain(NO_ADDITIONAL_ADMINS)
  })

  it("draws each row with the primary-admin row's controls for its state", () => {
    listAnswer = [
      admin({ id: 1, email: "one@x.ng", accountStatus: "INVITED" }),
      admin({ id: 2, email: "two@x.ng", accountStatus: "REVOKED" }),
      admin({ id: 3, email: "three@x.ng", accountStatus: "ACTIVE" }),
    ]
    const html = card()

    expect(html).toContain("one@x.ng")
    expect(html).toContain("two@x.ng")
    expect(html).toContain("three@x.ng")
    // INVITED: Resend + Revoke. REVOKED: Invite again. ACTIVE: nothing.
    expect(html.match(new RegExp(`>${RESEND}<`, "g"))).toHaveLength(1)
    expect(html.match(new RegExp(`>${REVOKE}<`, "g"))).toHaveLength(1)
    expect(html.match(new RegExp(`>${INVITE_AGAIN}<`, "g"))).toHaveLength(1)
  })

  it("routes a row's Revoke to revoke and everything else to resend", async () => {
    listAnswer = [admin()]
    card()

    const rowWrite = mutations[1]
    await rowWrite.mutationFn({ id: 41, control: REVOKE } as never)
    expect(apiClient.delete).toHaveBeenCalledTimes(1)

    await rowWrite.mutationFn({ id: 41, control: INVITE_AGAIN } as never)
    expect(apiClient.post).toHaveBeenCalledWith(
      "/platform/tenants/7/admins/41/invitation/resend",
      undefined,
      expect.anything()
    )
  })
})

describe("the form", () => {
  it("asks for both names and a real address before sending", () => {
    expect(
      inviteAdminProblem({ firstName: "", lastName: "Obi", email: "a@b.ng" })
    ).not.toBeNull()
    expect(
      inviteAdminProblem({ firstName: "Ada", lastName: "Obi", email: "nope" })
    ).not.toBeNull()
    expect(
      inviteAdminProblem({ firstName: "Ada", lastName: "Obi", email: "a@b.ng" })
    ).toBeNull()
  })

  it("names the address only when the email went", () => {
    expect(invitedLine("ada@unilag.edu.ng")).toContain("ada@unilag.edu.ng")
    expect(INVITE_NOT_EMAILED).toContain("Resend")
  })

  it("falls back to the address for a row with no name", () => {
    expect(adminRowName(admin({ name: " " }))).toBe("ada@unilag.edu.ng")
    expect(adminRowName(admin())).toBe("Ada Obi")
  })
})

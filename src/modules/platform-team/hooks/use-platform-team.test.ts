import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * A refusal raises the banner and nothing else (README:268-269).
 *
 * "Read-only mode … any attempt raises a persistent banner 'Missing
 * permission: roles.manage' naming the exact permission — never a toast."
 * Every mutation on the console used to call reportRefusal() and then
 * toast.error() regardless, so a refused operator got both: the banner that
 * names the permission to go and ask for, and a toast saying "Could not
 * delete that role · Forbidden" that expires while they are still reading it.
 * Two notices for one event, and the one that survives is the one with no
 * next step in it.
 *
 * Non-permission failures still toast: a 409 from the last-owner guard says
 * something the banner has no place for, and there is nothing persistent to
 * act on.
 *
 * The suite is node-only (see vitest.config.ts), so react-query is replaced by
 * an identity useMutation: what is under test is the onError each hook hands
 * it, which is the function react-query calls.
 */

const { toastError, toastSuccess } = vi.hoisted(() => ({
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}))

const { reportRefusal } = vi.hoisted(() => ({ reportRefusal: vi.fn() }))

vi.mock("sonner", () => ({
  toast: { error: toastError, success: toastSuccess },
}))

vi.mock("@tanstack/react-query", () => ({
  useMutation: (options: unknown) => options,
  useQuery: (options: unknown) => options,
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

// The service is imported for its mutationFns, which no test here calls.
vi.mock("@/lib/clients/apiClient", () => ({ default: {} }))

// The real missingPermission() decides; only the banner call is observed.
vi.mock(
  "@/modules/platform-shared/MissingPermissionBanner",
  async (original) => {
    const actual =
      await original<
        typeof import("@/modules/platform-shared/MissingPermissionBanner")
      >()

    return { ...actual, reportRefusal }
  }
)

import {
  useCreatePlatformUser,
  useCreateRole,
  useDeleteRole,
  useUpdatePlatformUser,
  useUpdateRole,
  useUpdateRolePermissions,
} from "@/modules/platform-team/hooks/use-platform-team"

type Failing = { onError: (error: unknown) => void }

/*
 * Not a render: useMutation is mocked above, so each call below reads back the
 * options the hook builds rather than mounting anything.
 */
/* eslint-disable react-hooks/rules-of-hooks */

/** Every console mutation, named the way its toast names itself. */
function mutations(): [string, Failing][] {
  return [
    ["add that account", useCreatePlatformUser() as unknown as Failing],
    ["update that account", useUpdatePlatformUser() as unknown as Failing],
    ["create that role", useCreateRole() as unknown as Failing],
    ["update that role", useUpdateRole() as unknown as Failing],
    ["delete that role", useDeleteRole() as unknown as Failing],
    ["save permissions", useUpdateRolePermissions() as unknown as Failing],
  ]
}

/* eslint-enable react-hooks/rules-of-hooks */

/** What the API sends when the account does not hold the permission. */
const refusal = (permission: string) => ({
  status: 403,
  message: "Forbidden",
  data: {
    error: {
      code: "MISSING_PERMISSION",
      permission,
      message: `Missing permission: ${permission}`,
    },
  },
})

/** A failure that is not a refusal: the last-owner guard's 409. */
const conflict = {
  status: 409,
  message: "Conflict",
  data: { message: "The last owner cannot be deactivated." },
}

beforeEach(() => {
  toastError.mockClear()
  toastSuccess.mockClear()
  reportRefusal.mockClear()
})

describe("a console mutation that is refused for want of a permission", () => {
  it("raises the banner and never a toast", () => {
    for (const [what, mutation] of mutations()) {
      reportRefusal.mockClear()
      toastError.mockClear()

      const error = refusal("roles.manage")

      mutation.onError(error)

      expect(reportRefusal, what).toHaveBeenCalledTimes(1)
      expect(reportRefusal, what).toHaveBeenCalledWith(error)
      expect(toastError, what).not.toHaveBeenCalled()
    }
  })

  it("raises it for whichever permission the refusal named", () => {
    const [, first] = mutations()[0] as [string, Failing]
    const error = refusal("staff.invite")

    first.onError(error)

    expect(reportRefusal).toHaveBeenCalledWith(error)
    expect(toastError).not.toHaveBeenCalled()
  })
})

describe("a console mutation that fails for any other reason", () => {
  it("toasts, because there is no banner to read instead", () => {
    for (const [what, mutation] of mutations()) {
      reportRefusal.mockClear()
      toastError.mockClear()

      mutation.onError(conflict)

      expect(toastError, what).toHaveBeenCalledTimes(1)
      expect(reportRefusal, what).not.toHaveBeenCalled()

      const [said] = toastError.mock.calls[0] as [string]

      /*
       * THE SERVER'S OWN WORDS, AND NOTHING ABOVE THEM — B144 §A1. Each of
       * these six mutations used to put a per-verb headline ("Could not add
       * that account") over the sentence that actually explained the refusal;
       * §A1 deleted the headlines, so the refusal is the toast.
       */
      expect(said, what).toBe("The last owner cannot be deactivated.")
      expect(toastError.mock.calls[0], what).toHaveLength(1)
    }
  })

  it("toasts a 403 that is not a permission refusal", () => {
    const [, first] = mutations()[0] as [string, Failing]

    first.onError({
      status: 403,
      message: "Forbidden",
      data: { error: { code: "ACCOUNT_SUSPENDED", message: "Forbidden" } },
    })

    expect(toastError).toHaveBeenCalledTimes(1)
    expect(reportRefusal).not.toHaveBeenCalled()
  })
})

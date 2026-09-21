import { readFileSync } from "node:fs"
import path from "node:path"

import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * The student app's Messages badge counts what the server says is waiting.
 *
 * It was the literal 0, under a comment saying there was no messaging table at
 * all — true when it was written, stale since /messages shipped: the inbox the
 * same page already reads answers with meta.unread, and a rail that says
 * nothing is waiting while a lecturer's reply sits in the inbox is worse than
 * no badge.
 */

const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock("@/lib/clients/apiClient", () => ({
  default: { get },
}))

import { messagesApi } from "@/services/messagesApi"

const read = (file: string) =>
  readFileSync(path.join(process.cwd(), file), "utf8")

const PAGE = read("src/app/(learn)/learn/page.tsx")
const SHELL = read("src/modules/learn/components/LearnShell.tsx")

/**
 * The badge object the page hands the shell, without the rest of the file:
 * other counts on the same object are other slices' business.
 */
function badgesBlock(): string {
  const start = PAGE.indexOf("badges={{")

  expect(start).toBeGreaterThan(-1)

  return PAGE.slice(start, PAGE.indexOf("}}", start))
}

describe("what the inbox answers", () => {
  beforeEach(() => get.mockReset())

  it("carries the server's unread count", async () => {
    get.mockResolvedValue({ data: [], meta: { unread: 12 } })

    await expect(messagesApi.inbox()).resolves.toMatchObject({ unread: 12 })
  })

  it("counts nothing when the response carries no count", async () => {
    // A response from before meta.unread shipped must not badge a guess.
    get.mockResolvedValue({ data: [] })

    await expect(messagesApi.inbox()).resolves.toMatchObject({ unread: 0 })
  })
})

describe("the Messages badge", () => {
  it("is the number the inbox read returned", () => {
    expect(badgesBlock()).toMatch(
      /msgs:\s*messagesQuery\.data\?\.unread \?\? 0/
    )
  })

  it("is not a literal any more", () => {
    expect(badgesBlock()).not.toMatch(/msgs:\s*\d/)
  })

  it("no longer claims there is nothing to count", () => {
    expect(PAGE).not.toContain("there is no messaging table")
    expect(PAGE).not.toContain("Messages have no source at all")
  })
})

describe("how the rail prints a count", () => {
  // The suite is node-only, so the rule is read where it is written
  // (LearnShell is a hook-holding component and cannot be called here).
  it("hides it at zero, prints it to nine, and caps it at 9+", () => {
    expect(SHELL).toContain("n !== undefined && n > 0")
    expect(SHELL).toContain('{n > 9 ? "9+" : n}')
  })
})

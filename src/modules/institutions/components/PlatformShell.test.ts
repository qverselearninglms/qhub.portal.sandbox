import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it, vi } from "vitest"

import {
  consoleSearchHref,
  isMacPlatform,
  isSearchShortcut,
  searchShortcutHandler,
  searchSubmitHandler,
} from "@/modules/institutions/components/PlatformShell"

const MAC = true
const NOT_MAC = false

/** A keydown as the document listener receives it. */
function keydown(
  key: string,
  mods: Partial<
    Record<
      "metaKey" | "ctrlKey" | "altKey" | "shiftKey" | "defaultPrevented",
      boolean
    >
  > = {}
) {
  return {
    key,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    defaultPrevented: false,
    ...mods,
    preventDefault: vi.fn(),
  }
}

describe("the top-bar search's ⌘K shortcut", () => {
  it("focuses the search box on ⌘K", () => {
    const input = { focus: vi.fn() }
    const e = keydown("k", { metaKey: true })

    searchShortcutHandler(() => input, MAC)(e)

    expect(input.focus).toHaveBeenCalledTimes(1)
    expect(e.preventDefault).toHaveBeenCalledTimes(1)
  })

  it("focuses the search box on Ctrl+K, and with caps lock on", () => {
    const input = { focus: vi.fn() }
    const handler = searchShortcutHandler(() => input, NOT_MAC)

    handler(keydown("k", { ctrlKey: true }))
    handler(keydown("K", { ctrlKey: true }))

    expect(input.focus).toHaveBeenCalledTimes(2)
  })

  it("leaves plain typing and other chords alone", () => {
    const input = { focus: vi.fn() }
    const handler = searchShortcutHandler(() => input, NOT_MAC)
    const events = [
      keydown("k"),
      keydown("j", { ctrlKey: true }),
      keydown("k", { ctrlKey: true, shiftKey: true }),
      keydown("k", { ctrlKey: true, altKey: true }),
    ]

    for (const e of events) handler(e)

    expect(input.focus).not.toHaveBeenCalled()
    for (const e of events) expect(e.preventDefault).not.toHaveBeenCalled()
  })

  it("leaves Ctrl+K to the system on a Mac, where it deletes to end of line", () => {
    const input = { focus: vi.fn() }
    const e = keydown("k", { ctrlKey: true })

    searchShortcutHandler(() => input, MAC)(e)

    expect(input.focus).not.toHaveBeenCalled()
    expect(e.preventDefault).not.toHaveBeenCalled()
  })

  it("leaves an event another handler has already acted on alone", () => {
    const input = { focus: vi.fn() }
    const mac = keydown("k", { metaKey: true, defaultPrevented: true })
    const other = keydown("k", { ctrlKey: true, defaultPrevented: true })

    searchShortcutHandler(() => input, MAC)(mac)
    searchShortcutHandler(() => input, NOT_MAC)(other)

    expect(input.focus).not.toHaveBeenCalled()
    expect(mac.preventDefault).not.toHaveBeenCalled()
    expect(other.preventDefault).not.toHaveBeenCalled()
  })

  it("reads ⌘ as the modifier on Apple platforms only", () => {
    expect(isMacPlatform("MacIntel")).toBe(true)
    expect(isMacPlatform("iPhone")).toBe(true)
    expect(isMacPlatform("iPad")).toBe(true)
    expect(isMacPlatform("Win32")).toBe(false)
    expect(isMacPlatform("Linux x86_64")).toBe(false)
  })

  it("leaves the browser's own Ctrl+K alone when no search box is on screen", () => {
    const e = keydown("k", { ctrlKey: true })

    searchShortcutHandler(() => null, NOT_MAC)(e)

    expect(e.preventDefault).not.toHaveBeenCalled()
  })

  it("does not throw on the key-less keydown Chrome's autofill dispatches", () => {
    const e = { ...keydown("k", { metaKey: true }), key: undefined }

    expect(isSearchShortcut(e as unknown as KeyboardEvent, MAC)).toBe(false)
  })
})

describe("the top-bar search's Enter", () => {
  it("pushes the typed query to the institutions list as ?q=", () => {
    const push = vi.fn()

    searchSubmitHandler(push)({
      key: "Enter",
      currentTarget: { value: "  unilag " },
    })

    expect(push).toHaveBeenCalledExactlyOnceWith("/platform?q=unilag")
  })

  it("encodes the query", () => {
    expect(consoleSearchHref("Yaba Tech & co")).toBe(
      "/platform?q=Yaba%20Tech%20%26%20co"
    )
  })

  it("sends an empty query to the unfiltered list, not to ?q=", () => {
    expect(consoleSearchHref("   ")).toBe("/platform")
  })

  it("does not navigate on keys other than Enter", () => {
    const push = vi.fn()

    searchSubmitHandler(push)({ key: "u", currentTarget: { value: "u" } })

    expect(push).not.toHaveBeenCalled()
  })
})

/**
 * This suite has no JSX runner (vitest.config.ts), so nothing renders the
 * shell. The functions above are tested directly; this guards the other half —
 * that the shell still hands them the search box and the router.
 */
describe("the shell's wiring of the search box", () => {
  const code = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/institutions/components/PlatformShell.tsx"
    ),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  it("listens for ⌘K on the document and points it at the search box", () => {
    expect(code).toMatch(
      /searchShortcutHandler\(\s*\(\)\s*=>[\s\S]*?searchRef\.current,\s*isMac,?\s*\)[\s\S]*?document\.addEventListener\("keydown", onKeyDown\)/
    )
    expect(code).toMatch(
      /document\.removeEventListener\("keydown", onKeyDown\)/
    )
    expect(code).toMatch(/<input\s+ref=\{searchRef\}/)
  })

  it("refuses the search box while an aria-modal dialog is open", () => {
    expect(code).toMatch(
      /searchShortcutHandler\(\s*\(\)\s*=>\s*document\.querySelector\('\[aria-modal="true"\]'\)\s*\?\s*null\s*:\s*searchRef\.current,/
    )
  })

  it("asks the platform which modifier to bind", () => {
    expect(code).toMatch(/const isMac = isMacPlatform\(navigator\.platform\)/)
  })

  it("keeps the drawn footer label when the build arg arrives empty", () => {
    expect(code).toMatch(
      /process\.env\.NEXT_PUBLIC_CONSOLE_VERSION \|\|\s*"estate console"/
    )
  })

  it("routes Enter through the router", () => {
    expect(code).toMatch(
      /onKeyDown=\{searchSubmitHandler\(\(href\) => router\.push\(href\)\)\}/
    )
  })

  it("keeps the placeholder D-04 rules in, not the drawn one", () => {
    expect(code).toContain('placeholder="Search institutions…"')
    expect(code).not.toContain("Search institutions, admins, incidents")
  })
})

import { readFileSync } from "node:fs"
import path from "node:path"

import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

/**
 * The compute card makes two promises an operator reads literally: what the
 * estate runs on, and what pressing a control will do.
 *
 * Bundle 19 closed the provider question — compute stays DigitalOcean, and no
 * screen names an account — so the pre-bundle-19 hedge ("provider undecided")
 * is now simply untrue. What is still open is the volumes: there is no
 * resize, detach or destroy endpoint behind this card, so the three
 * operations must not behave like controls. They used to: with compute open,
 * Resize and Detach ran an empty handler and Destroy armed a typed
 * confirmation whose button had nothing behind it.
 *
 * These pin the header, the lock label's two states, the gate note, and the
 * fact that the three operations are disabled and arm nothing.
 *
 * Rendered to a string on the server — no DOM, no JSX in this file.
 */
vi.mock("@/modules/platform-infrastructure/hooks/use-infrastructure", () => ({
  useComputeGate: () => ({ isPending: false, mutate: vi.fn() }),
}))

import { PLATFORM_MFA_CODE_NAME } from "@/lib/auth/platformSetPassword"
import {
  ComputeCard,
  lockLabel,
  minutesLeft,
} from "@/modules/institutions/drawer/ComputeCard"
import type { Infrastructure } from "@/modules/platform-infrastructure/types"

type Compute = Infrastructure["compute"]

const INSTITUTION = "University of Lagos"

function compute(enabled: boolean, expiresAt: string | null = null): Compute {
  return {
    enabled,
    expiresAt,
    openedBy: enabled ? "a.rivera" : null,
    minutes: 10,
    providerConfigured: true,
  }
}

function markup(state: Compute | undefined): string {
  return renderToStaticMarkup(
    createElement(ComputeCard, {
      tenantId: 7,
      institution: INSTITUTION,
      compute: state,
      mfaEnrolled: true,
      onGoToSettings: vi.fn(),
    })
  )
}

/** The rendered <button> an operation's label sits inside. */
function opRow(rendered: string, label: string): string {
  const chunk = rendered
    .split("<button")
    .find((part) => part.includes(`>${label}</div>`))

  if (chunk === undefined) throw new Error(`no row rendered for ${label}`)

  return chunk.slice(0, chunk.indexOf("</button>"))
}

const OPERATIONS = ["Resize volume", "Detach / re-attach", "Destroy volume"]

const source = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/institutions/drawer/ComputeCard.tsx"
  ),
  "utf8"
)

describe("the compute card header", () => {
  it("says compute stays DigitalOcean and names no account", () => {
    expect(markup(compute(false))).toContain(
      "compute stays DigitalOcean · never names an account"
    )
  })

  it("carries the volumes marker rather than the pre-bundle-19 hedge", () => {
    const rendered = markup(compute(false))

    expect(rendered).toContain("⚠ volumes not provisioned yet")
    expect(rendered).not.toContain("provider undecided")
    expect(rendered).not.toContain("nothing here is wired until it is")
  })

  it("says one challenge per window and that only Destroy re-challenges", () => {
    const rendered = markup(compute(false))

    expect(rendered).toContain(
      "One challenge per 10-minute window; only Destroy re-challenges."
    )
    expect(rendered).not.toContain("only Destroy asks again")
  })
})

describe("the lock control label", () => {
  it("names its price and its length while it is locked", () => {
    expect(lockLabel(compute(false))).toBe(
      "Locked · verify a 6-digit code to open · 10 min"
    )
    expect(lockLabel(undefined)).toBe(
      "Locked · verify a 6-digit code to open · 10 min"
    )
  })

  it("counts the window down and says how to close it", () => {
    const now = new Date("2026-09-19T10:00:00Z")

    expect(lockLabel(compute(true, "2026-09-19T10:09:00Z"), now)).toBe(
      "Compute writes open · 9 min left · close"
    )
  })

  it("no longer reads as a wall clock", () => {
    const rendered = markup(compute(true, "2026-09-19T10:09:00Z"))

    expect(rendered).not.toContain("Unlock compute")
    expect(rendered).not.toContain("Compute open · until")
    expect(rendered).toContain("min left · close")
  })

  it("shows the unmeasured em-dash rather than guessing a number", () => {
    expect(lockLabel(compute(true, null))).toBe(
      "Compute writes open · — min left · close"
    )
  })
})

describe("minutes left on an open window", () => {
  const now = new Date("2026-09-19T10:00:00Z")

  it("rounds up, so a window that is still open never reads zero", () => {
    expect(minutesLeft("2026-09-19T10:00:40Z", now)).toBe(1)
    expect(minutesLeft("2026-09-19T10:09:01Z", now)).toBe(10)
  })

  it("never counts below zero once the window has passed", () => {
    expect(minutesLeft("2026-09-19T09:50:00Z", now)).toBe(0)
  })

  it("says nothing when there is nothing to read", () => {
    expect(minutesLeft(null, now)).toBeNull()
    expect(minutesLeft("not a date", now)).toBeNull()
  })
})

describe("the volume operations, while no volume is provisioned", () => {
  for (const label of OPERATIONS) {
    it(`renders ${label} disabled, with no pointer, even inside an open window`, () => {
      const row = opRow(markup(compute(true, "2026-09-19T10:09:00Z")), label)

      expect(row).toContain('disabled=""')
      expect(row).toContain("cursor:default")
      expect(row).not.toContain("cursor:pointer")
    })

    it(`renders ${label} disabled while the gate is closed too`, () => {
      expect(opRow(markup(compute(false)), label)).toContain('disabled=""')
    })
  }

  it("keeps each operation's drawn name and note", () => {
    const rendered = markup(compute(false))

    expect(rendered).toContain("grow only — never shrinks; applied live")
    expect(rendered).toContain("brief IO pause; the tenant is warned first")
    expect(rendered).toContain(
      "irreversible — typed confirmation names the institution"
    )
  })

  it("arms nothing: the destroy confirmation cannot be reached", () => {
    const open = markup(compute(true, "2026-09-19T10:09:00Z"))

    expect(open).not.toContain("Destroy volume — irreversible")
    expect(open).not.toContain("Type the institution")
  })

  it("leaves no other enabled control on the card than the lock itself", () => {
    const rendered = markup(compute(true, "2026-09-19T10:09:00Z"))

    expect(rendered.match(/disabled=""/g)).toHaveLength(OPERATIONS.length)
  })

  it("attaches a handler to an operation only once volumes exist", () => {
    expect(source).toMatch(/const VOLUMES_PROVISIONED = false/)
    expect(source).toMatch(/disabled=\{!VOLUMES_PROVISIONED\}/)
    expect(source).toMatch(/onClick=\{\s*VOLUMES_PROVISIONED\s*\?/)
  })
})

describe("the destroy confirmation the operation comes back with", () => {
  it("keeps the drawn copy for when there is a volume to destroy", () => {
    const flat = source.replace(/\s+/g, " ")

    expect(flat).toContain(
      "— to arm the button. A fresh backup is required within the last 24h or this is refused."
    )
    expect(flat).not.toContain(
      "Refused outright if there is no completed backup"
    )
  })
})

/**
 * B144 §G6's accessible name on this card's code box.
 *
 * The NAME was already right — the same two words, spelled out in the JSX —
 * so what changed is where it comes from, and that is what these pin. Four
 * console MFA boxes now read one const; a fifth spelling of "Authenticator
 * code" is exactly how they drift apart, and no sighted reader would ever
 * see it happen.
 *
 * PINNED AS SOURCE, NOT MARKUP, AND NOT BY PREFERENCE. The box lives behind
 * `challenging`, which only a click sets, so nothing this suite renders to a
 * string can reach it: `markup(compute(false))` draws the locked card with
 * the challenge box closed. The card has no render seam for that state the
 * way `CustomDomainCard` and `PrimaryAdminCard` have for theirs — which
 * leaves the whole challenge box unasserted, and an unrendered write surface
 * is one that can be reworded or deleted with this suite green. That gap is
 * wider than §G6 and is raised rather than closed here.
 *
 * The two assertions are a pair on purpose: the first says the name comes
 * from the const, the second that it is not ALSO spelled out — and the
 * second is the one that fails if somebody "tidies" the import away by
 * inlining the string it resolves to.
 */
describe("B144 §G6 — the code box's accessible name", () => {
  it("reads the name from the const", () => {
    expect(source).toContain("aria-label={PLATFORM_MFA_CODE_NAME}")
  })

  it("does not spell the same name out a second time", () => {
    expect(source).not.toContain('aria-label="Authenticator code"')
    expect(PLATFORM_MFA_CODE_NAME).toBe("Authenticator code")
  })
})

/* ──────────────── the gate's drawn alarm colour — canvas:7942-7943 ─────── */

/**
 * `cgBrd` and `cgColor` are `var(--neg)` when `cgOn` — an OPEN compute-write
 * window is drawn red, the same alarm treatment the sibling writes toggle
 * beside it uses (`ifWritesBrd`, canvas:7919).
 *
 * It shipped accent, which made the MORE dangerous of the two gates on this
 * tab read calmer than the less dangerous one. Compute operations are the
 * ones that can destroy an institution's estate; the card says so itself.
 *
 * Read off the source with comments stripped: the fix is explained in a
 * comment that names both tokens, so prose about `var(--neg)` would read as
 * the declaration.
 */
describe("the compute gate's colour", () => {
  const BARE = readFileSync(
    path.join(process.cwd(), "src/modules/institutions/drawer/ComputeCard.tsx"),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  /** The gate button's own declaration — not the whole card. */
  const GATE = (() => {
    const at = BARE.indexOf('"var(--line-strong)"')

    expect(at).toBeGreaterThan(-1)

    return BARE.slice(Math.max(0, at - 400), at + 200)
  })()

  it("alarms when the window is open", () => {
    expect(GATE).toContain('open ? "var(--neg)"')
    expect(GATE).not.toContain('open ? "var(--accent)"')
  })

  it("is quiet when it is locked", () => {
    // The inverse, so the case above cannot be satisfied by painting the
    // whole control red whatever the window is doing.
    expect(GATE).toContain('"var(--line-strong)"')
    expect(GATE).toContain('"var(--txt2)"')
  })
})

/* ────────── the volume row states no size, because nothing has one ─────── */

/**
 * `cgVols` (canvas:7945) draws "Block volume · 200 GB · attached". The size
 * is withheld, and the canvas itself is the reason: the row carries
 * `mark: "⚠ verify"` and the card's own head reads "⚠ volumes not
 * provisioned yet", which this card renders.
 *
 * A card that says "volumes not provisioned yet" at the top and "200 GB" two
 * rows down is making a claim about a volume that does not exist. The second
 * drawn row is lifted whole, which is what makes this omission specific.
 */
describe("the compute resource rows", () => {
  const BARE = readFileSync(
    path.join(process.cwd(), "src/modules/institutions/drawer/ComputeCard.tsx"),
    "utf8"
  )
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1")

  it("claims no size for a volume nothing provisions", () => {
    expect(BARE).not.toContain("200 GB")
    expect(BARE).toContain("Block volume · attached")
  })

  it("still says volumes are not provisioned", () => {
    // The sentence that makes the omission above coherent rather than a trim.
    expect(BARE).toContain("volumes not provisioned yet")
  })

  it("lifts the object-storage row whole", () => {
    // So the guard cannot be satisfied by shortening both rows.
    expect(BARE).toContain("Object storage · per-school prefix or bucket")
  })
})

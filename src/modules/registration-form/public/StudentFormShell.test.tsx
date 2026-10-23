// @vitest-environment happy-dom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  FOOTER_NOTICE_DRAWN,
  StudentFormFooter,
  StudentFormNotice,
  StudentFormShell,
  chromeFor,
} from "@/modules/registration-form/public/StudentFormShell"
import type { PublicBrand } from "@/modules/registration-form/public/types"

/**
 * THE STUDENT FORM'S CHROME, MOUNTED — S9B.2.
 *
 * WHAT ONLY A MOUNT SHOWS: which of the two header tiles is drawn, that the
 * one not drawn is absent rather than hidden, and that a payload with no
 * branding draws no header at all — the case where a hidden-not-absent header
 * would put a school's name above a card the server refused to brand.
 */

const BRAND: PublicBrand = {
  color: "#7A1F2B",
  logo: "registration-form-logos/kasu/abc.png",
  logoUrl: "https://cdn.example.test/kasu/abc.png",
  title: "Registration 2026/2027",
  welcome: "It takes about ten minutes.",
  helpEmail: "admissions@kasu.edu.ng",
}

/*
 * React asks for this before `act()` is used, and without it React warns that
 * the environment is not configured to support it — a warning the one other
 * mount test in this module currently prints. Set here rather than globally
 * because it changes how React batches, and only the mounting tests want it.
 */
;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const mount = (node: React.ReactNode) => {
  act(() => root.render(node))
}

describe("the branded header", () => {
  it("draws the lettermark when the school has no logo", () => {
    mount(
      <StudentFormShell
        chrome={chromeFor({ ...BRAND, logoUrl: null }, "Kaduna State", "KASU")}
      >
        <div />
      </StudentFormShell>
    )

    expect(host.textContent).toContain("KASU")
    expect(host.querySelector('[role="img"]')).toBeNull()
  })

  /**
   * AND THE LOGO WHEN THERE IS ONE, from `logoUrl` and not `logo`. The stored
   * path is frozen in the snapshot and the URL is resolved on every read,
   * "which is what keeps a published form's logo working across a change of
   * APP_URL or of storage disk" — a client drawing the path would draw a
   * broken image for every form published before such a change.
   */
  it("draws the logo from the resolved URL, not the stored path", () => {
    mount(
      <StudentFormShell chrome={chromeFor(BRAND, "Kaduna State", "KASU")}>
        <div />
      </StudentFormShell>
    )

    const tile = host.querySelector('[role="img"]')

    expect(tile).not.toBeNull()
    expect(tile?.getAttribute("style")).toContain(
      "https://cdn.example.test/kasu/abc.png"
    )
    expect(tile?.getAttribute("style")).not.toContain(
      "registration-form-logos/kasu/abc.png"
    )
    expect(tile?.getAttribute("aria-label")).toBe("Kaduna State logo")
  })

  /** The two tiles are alternatives: the lettermark is gone, not hidden. */
  it("does not draw both tiles at once", () => {
    mount(
      <StudentFormShell chrome={chromeFor(BRAND, "Kaduna State", "KASU")}>
        <div />
      </StudentFormShell>
    )

    expect(host.textContent).not.toContain("KASU")
  })

  it("paints the bar in the school's own colour", () => {
    mount(
      <StudentFormShell chrome={chromeFor(BRAND, "Kaduna State", "KASU")}>
        <div />
      </StudentFormShell>
    )

    /*
     * ASSERTED AS THE HEX IT WAS WRITTEN AS. happy-dom keeps an inline
     * `background` verbatim rather than normalising it to `rgb(...)`, which a
     * browser's computed style would — so this reads the attribute's own text,
     * not a colour conversion.
     */
    expect(host.innerHTML).toContain("background: #7A1F2B")
  })

  /**
   * AND FALLS BACK TO THE CANVAS'S OWN BLUE, which `brandV` applies as
   * `B.color || "#1D5FBF"` (`:206`) — reachable, because `color` is nullable
   * on the wire.
   */
  it("falls back to the drawn default colour", () => {
    expect(
      chromeFor({ ...BRAND, color: null }, "Kaduna State", "KASU")
    ).toMatchObject({ color: "#1D5FBF" })
  })
})

describe("a payload with no branding", () => {
  /**
   * NO HEADER, AND SO NO SCHOOL NAME. The server refuses to serve branding for
   * an unpublished form because "reading a title or a welcome paragraph out of
   * it would put an unpublished edit at a public address", and `publicBrand()`
   * answers null for a published version with no brand map either.
   */
  it("draws no header, and names no school", () => {
    expect(chromeFor(null, "Kaduna State", "KASU")).toBeNull()

    mount(
      <StudentFormShell chrome={null}>
        <StudentFormNotice title="Registration isn't open yet" body="Soon." />
      </StudentFormShell>
    )

    expect(host.textContent).toContain("Registration isn't open yet")
    expect(host.textContent).not.toContain("Kaduna State")
    expect(host.querySelector('[role="img"]')).toBeNull()
  })
})

describe("the notice card", () => {
  it("draws the title and the body it is given", () => {
    mount(
      <StudentFormNotice
        title="Registration closed on 15 Nov 2026"
        body="Late registration goes through the registry — contact a@b.ng."
      />
    )

    expect(host.textContent).toBe(
      "Registration closed on 15 Nov 2026Late registration goes through the registry — contact a@b.ng."
    )
  })
})

describe("the fixed footer", () => {
  it("names the school and the platform", () => {
    mount(<StudentFormFooter school="Kaduna State University" />)

    expect(host.textContent).toContain("© Kaduna State University")
    expect(host.textContent).toContain("Powered by")
    expect(host.textContent).toContain("Qverse Technologies")
  })

  /**
   * THE COPYRIGHT LINE DROPS WITH NO SCHOOL TO NAME, rather than reading "©"
   * on its own. An unpublished form carries no school at all — the server
   * refuses to serve anything but the state for one.
   */
  it("drops the copyright line when there is no school", () => {
    for (const school of [null, "", "   "]) {
      mount(<StudentFormFooter school={school} />)

      expect(host.textContent).not.toContain("©")
      expect(host.textContent).toContain("Qverse Technologies")
    }
  })

  /**
   * THE DRIFT GUARD. The notice is DRAWN here rather than interpolated from
   * the payload, because the canvas splits it into a lockup, the words
   * "Powered by" and the company in bold — and the wire sends it as one
   * string, which would lose that treatment.
   *
   * SO THE TWO HAVE TO BE ASSERTED EQUAL. `RegistrationFormSnapshot`'s
   * `FOOTER_NOTICE` is "fixed on every form and not a column anything can
   * blank"; if the platform ever renames itself, this fails here instead of
   * leaving one surface saying the old name for ever.
   */
  it("says exactly what the server sends as the footer", () => {
    const fromTheWire = "Powered by Qverse Technologies"

    expect(FOOTER_NOTICE_DRAWN).toBe(fromTheWire)

    mount(<StudentFormFooter school="Kaduna State University" />)

    expect(host.textContent).toContain(FOOTER_NOTICE_DRAWN)
  })

  it("links the privacy notice and the terms", () => {
    mount(<StudentFormFooter school="Kaduna State University" />)

    expect(
      [...host.querySelectorAll("a")].map((each) => each.getAttribute("href"))
    ).toEqual([
      "https://qverselearning.org/privacy",
      "https://qverselearning.org/terms",
    ])
  })

  /** The shell carries it, so every state gets it without asking. */
  it("is drawn under every notice card", () => {
    mount(
      <StudentFormShell chrome={null} school={null}>
        <StudentFormNotice title="Registration isn't open yet" body="Soon." />
      </StudentFormShell>
    )

    expect(host.textContent).toContain("Qverse Technologies")
  })

  /** And takes the school from the header when it is not told one. */
  it("falls back to the header's school", () => {
    mount(
      <StudentFormShell chrome={chromeFor(BRAND, "Kaduna State", "KASU")}>
        <div />
      </StudentFormShell>
    )

    expect(host.textContent).toContain("© Kaduna State")
  })
})

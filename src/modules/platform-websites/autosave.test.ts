import { readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  socialStored,
  textDirty,
  trimmedOrNull,
} from "@/modules/platform-websites/autosave"

/**
 * THE WEBSITE BUILDER SAVES ITSELF — `Website Builder.dc.html:162`.
 *
 * The canvas has no Save control anywhere: every field's `onChange` calls
 * `act()`, which writes the draft and re-renders from it. What the console
 * shipped was a "Save section" button, a "Save settings" button, and a
 * second saved line beside the header's — so an operator could fill in a
 * hero, switch to Theme, and lose it.
 *
 * ===================================================================
 * WHAT THIS SUITE IS ANSWERABLE FOR
 * ===================================================================
 * The three comparisons, each of which is a loop if it is wrong — a guard
 * that mis-reads "unchanged" writes on every blur for ever — and the ONE
 * structural claim the pane now rests on: that every text control in it
 * saves when it is left. `WebsiteBuilder.test.tsx` drives the behaviour;
 * this scan is what catches the field somebody adds next.
 */

const SOURCE = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/platform-websites/components/WebsiteBuilder.tsx"
  ),
  "utf8"
)

/** Comments stripped, so a sentence about a control is not read as one. */
const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, "").replace(
  /(^|[^:"'`])\/\/.*$/gm,
  "$1"
)

/**
 * Every JSX text control in the pane, each sliced from its opening tag to
 * the `/>` that closes it.
 *
 * ENUMERATED RATHER THAN COUNTED. A `toContain` of four `onBlur`s would pass
 * on a pane where one control had two and another had none, and a count
 * would have to be edited by whoever adds the fifth — which is the moment
 * the guard is meant to speak up.
 */
function controls(code: string): string[] {
  const found: string[] = []
  const opening = /<(input|textarea)\b/g
  let at: RegExpExecArray | null

  while ((at = opening.exec(code)) !== null) {
    const closed = code.indexOf("/>", at.index)

    expect(closed).toBeGreaterThan(at.index)
    found.push(code.slice(at.index, closed))
  }

  return found
}

describe("whether a text field holds something new", () => {
  /*
   * NULL AND "" ARE ONE STATE. A field never filled in arrives as `null`
   * from JSON and the control hands back `""`, so comparing them by identity
   * would call an untouched field dirty: the first blur would write `""`
   * over the `null`, the answer would come back as `null` again, and every
   * blur after it would write the same thing for ever.
   */
  it("reads an untouched empty field as unchanged", () => {
    expect(textDirty("", null)).toBe(false)
    expect(textDirty("", undefined)).toBe(false)
    expect(textDirty(null, "")).toBe(false)
  })

  /*
   * AND SO ARE 1 AND "1". `seedListRow` seeds a version row's `lv` as the
   * STRING "1" but a row the server already holds can carry the number,
   * because the column is JSON. Same loop otherwise.
   */
  it("reads a number and its own digits as unchanged", () => {
    expect(textDirty("1", 1)).toBe(false)
    expect(textDirty(1, "1")).toBe(false)
  })

  it("sees a real edit", () => {
    expect(textDirty("Open day", null)).toBe(true)
    expect(textDirty("", "Open day")).toBe(true)
    expect(textDirty("Open day", "Open Day")).toBe(true)
  })

  /*
   * IT DOES NOT TRIM. A section field is stored as it is typed, so a trailing
   * space IS a change the server will keep — unlike a contact detail below,
   * which the write trims before sending.
   */
  it("counts a trailing space as a change, because the column keeps it", () => {
    expect(textDirty("Open day ", "Open day")).toBe(true)
  })
})

describe("a contact detail on its way to the settings PUT", () => {
  /*
   * AN EMPTIED FIELD HAS TO ARRIVE AS `null`. `updateSettings` validates
   * `nullable|string` and fills the column with what it is given, so `""`
   * would store a phone number that is blank where `null` means the school
   * has none — and the published page reads the column.
   */
  it("sends nothing as null, not as an empty string", () => {
    expect(trimmedOrNull("")).toBe(null)
    expect(trimmedOrNull("   ")).toBe(null)
  })

  /*
   * IT TRIMS, because the guard compares against what was STORED. An
   * untrimmed `"abc "` would be dirty for ever against the `"abc"` the
   * server just answered with.
   */
  it("trims what it does send", () => {
    expect(trimmedOrNull(" 0803 000 1122 ")).toBe("0803 000 1122")
    expect(trimmedOrNull("info@school.edu.ng")).toBe("info@school.edu.ng")
  })
})

describe("a social link as the server will hold it", () => {
  /*
   * `updateSettings` filters the record it is handed on `trim($url) !== ''`
   * (`TenantSiteService.php:535`), so a link of spaces is stored as ABSENT.
   * The guard has to compare against that and not against what was typed.
   */
  it("reads a link of spaces as the absence the server will store", () => {
    expect(socialStored("")).toBe("")
    expect(socialStored("   ")).toBe("")
  })

  /*
   * THE ASYMMETRY WITH `trimmedOrNull`, asserted rather than left to be
   * rediscovered: `array_filter` TESTS `trim()` and keeps the VALUE, so a
   * social link is stored untrimmed. A guard that trimmed this side would
   * call a stored `" x "` unchanged against a typed `"x"` and never send the
   * correction.
   */
  it("keeps a real link exactly as the server keeps it, spaces and all", () => {
    expect(socialStored(" https://fb.com/kasu ")).toBe(" https://fb.com/kasu ")
  })
})

describe("the one write that answers in the field, not in a toast", () => {
  /*
   * B137 §2(c) puts the photo upload's refusal IN THE SLOT: "the slot clears
   * and shows the server's refusal sentence, or 'That photo didn't upload.
   * Try again.' when the server sends none." Every other write on this screen
   * answers through sonner, and this one did too — a toast as well would say
   * it twice, and the toast is the half that disappears while the empty slot
   * stays.
   *
   * A SOURCE SCAN, BECAUSE NO RENDERED CASE CAN SEE IT. The builder's suite
   * mocks `useUploadPhoto` whole, so the hook's own `onError` never runs
   * there: a mutation that put `toast.error(writeFailure(error))` back into
   * the factory passed all 231 cases. This is the only guard that fails on
   * it.
   */
  const HOOKS = readFileSync(
    path.resolve(
      process.cwd(),
      "src/modules/platform-websites/hooks/use-site-mutations.ts"
    ),
    "utf8"
  ).replace(/\/\*[\s\S]*?\*\//g, "")

  /** `useUploadPhoto`'s own body, to the end of the file. */
  const uploadPhoto = () =>
    HOOKS.slice(HOOKS.indexOf("export function useUploadPhoto"))

  it("raises no toast of its own", () => {
    expect(uploadPhoto()).not.toContain("toast")
  })

  it("still runs under the key the publish gate counts", () => {
    expect(uploadPhoto()).toContain("mutationKey: uploadKey")
  })

  /*
   * AND SO DOES THE LOGO — B167 §2.
   *
   * The gate was built for section photos because §2(c) was written about
   * them, and the logo upload went ungated: same route shape, same race,
   * same consequence — a publish landing between the press and the answer
   * mints a version without the crest. B167 §2 widened the ruling to both.
   *
   * BOTH HALVES, because only the pair discriminates. Asserting the upload
   * carries the key says nothing about whether the key is being handed out
   * to every site write — `useSiteWrite` takes it as an optional argument
   * now, and passing it from the factory instead of from this one call site
   * would gate the builder on every blur. The removal is the control: it
   * goes through the same factory, it must NOT be counted, and the note the
   * gate shows ("Wait for uploads to finish.") is why.
   */
  it("counts the logo upload and not the logo removal", () => {
    const logo = HOOKS.slice(
      HOOKS.indexOf("export function useUploadLogo"),
      HOOKS.indexOf("export function useRemoveLogo")
    )
    const remove = HOOKS.slice(
      HOOKS.indexOf("export function useRemoveLogo"),
      HOOKS.indexOf("export function usePublishSite")
    )

    expect(logo).toContain("uploadKey")
    expect(remove).not.toContain("uploadKey")
  })

  /*
   * AND THE GATE STILL FILTERS ON IT — a source assertion, because nothing
   * else can make this one.
   *
   * `photo-upload-key.test.tsx` proves the two keys match against a real
   * client, but it asks `useIsMutating` in a probe of its own. The builder's
   * suite MOCKS the hook and feeds the count in, so the shell's own filter
   * argument is never exercised anywhere: a mutation dropping it to a bare
   * `useIsMutating()` passed all 250 cases.
   *
   * What that would do is not subtle. Every blur on this pane starts a
   * section save, so an unfiltered count would grey Publish on and off
   * through an ordinary editing session — and the gate's note, which says
   * uploads, would be on screen while nothing was uploading.
   */
  it("counts uploads and not every write in flight", () => {
    expect(CODE).toContain("useIsMutating({ mutationKey: uploadKey })")
    expect(CODE).not.toContain("useIsMutating()")
  })

  /*
   * AND EVERY OTHER WRITE STILL TOASTS. The factory above it is what carries
   * them, so taking the photo upload out of that voice must not have taken
   * the rest with it.
   */
  it("leaves the shared factory's own voice alone", () => {
    expect(HOOKS).toContain(
      "onError: (error) => toast.error(writeFailure(error))"
    )
  })
})

describe("the pane that rests on them", () => {
  it("has a text control, and every one of them saves when it is left", () => {
    const found = controls(CODE)

    expect(found.length).toBeGreaterThan(0)

    for (const control of found) {
      expect(control).toContain("onBlur=")
    }
  })

  /*
   * THE FOUR PRESSES THAT ARE NOT TYPING. An icon, a photo, a photo removed,
   * a row added, a row reordered, a row removed — there is nothing
   * half-finished about any of them, so each saves on the press through
   * `act()` rather than waiting for a blur that may never come. A `setDraft`
   * left among them is a change that reaches the screen and not the server.
   */
  it("leaves no draft-only write among the presses", () => {
    const presses = CODE.split("const act = (")[1] ?? ""

    expect(presses).not.toContain("setDraft((d) => ({\n          ...d,")
    expect(CODE).toContain("setNow(icon)")
    expect(CODE).toContain("setNow(path)")
    expect(CODE).toContain("setNow(null)")
  })

  /*
   * A WRITE CARRIES THE CONTROL THAT FIRED IT AND NOTHING ELSE.
   *
   * The settings button sent all four contact values on every press, so a
   * phone number the server refused took the email with it. `updateSettings`
   * validates every key `sometimes` and fills only the columns the body
   * carries (`TenantSiteService.php:522`), so a patch of one key is what the
   * endpoint was built for.
   *
   * THE THEME PRESS IS THE ONE DIRECT CALL LEFT, and it is right to be: a
   * swatch is a press rather than typing, so it saves itself, carrying its
   * one key. The canvas does the same with it (`act(…, t.name + " theme
   * applied")`, :211).
   *
   * ASSERTED AS THE PAYLOAD, not as the whole call. This read
   * `"saveSettings.mutate({ theme: id })"` until the press gained its drawn
   * success sentence, which split the call across lines and reddened a guard
   * that had nothing to say about what changed. The payload is the claim.
   */
  it("keeps every settings write to the control that fired it", () => {
    expect(CODE).not.toContain("phone: phone.trim() || null")
    expect(CODE).toContain("saveSettings.mutate(patch, { onError: revert })")
    expect(CODE).toContain("{ theme: id },")
  })

  /*
   * The section write, likewise, is reached only through `commit` — which
   * carries the revert. `{ type: section.type, data: draft }` was the Save
   * button's own payload.
   */
  it("keeps every section write behind the commit that can revert it", () => {
    expect(CODE).not.toContain("data: draft }")
    expect(CODE).toContain("commit(change(draft))")
    expect(CODE).toContain("commit(draft)")
    expect(CODE).toContain("onError: () => setDraft({ ...section.data })")
  })
})

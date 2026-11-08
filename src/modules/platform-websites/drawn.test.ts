import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

import {
  COPY_TO_DRAFT_VERB,
  LOGO_REMOVED,
  LOGO_UPDATED,
  REMOVE_ITEM_BODY,
  REMOVE_ITEM_VERB,
  SOCIAL_LABELS,
  SOCIAL_NETWORKS,
  CONTACT_ROWS,
  REGISTER_PATH,
  SOCIAL_PLACEHOLDER,
  TEMPLATE_IN_USE,
  PUBLISH_WAITS_FOR_UPLOADS,
  addTone,
  addressNote,
  checklistMarker,
  copiedToDraft,
  copyToDraftBody,
  copyToDraftTitle,
  publishedSaid,
  templateName,
  templateSub,
  themeApplied,
  themeBands,
  themeCardEdge,
  themeMark,
  themeNameWeight,
  visibilitySaid,
  iconAsset,
  iconCellTone,
  domainLabel,
  domainTone,
  liveHost,
  nothingToPublish,
  publishBody,
  publishLabel,
  publishOffered,
  publishTitle,
  publishTone,
  listCapRefusal,
  listCount,
  listFloorRefusal,
  listRowTitle,
  removeItemConfirm,
  photoRemovable,
  photoThumb,
  photoVerb,
  removeTone,
  seedListRow,
  previewFrame,
  previewNote,
} from "@/modules/platform-websites/drawn"

/**
 * THE WEBSITE BUILDER'S DRAWN COPY — `Website Builder.dc.html`, bundle 165.
 *
 * ===================================================================
 * THREE OF THESE REPLACE A RAW WIRE VALUE THAT WAS REACHING THE SCREEN
 * ===================================================================
 * The social rows printed their wire KEY, so an operator read "linkedin" and
 * "x". The custom-domain row printed the service's CONSTANT, so an operator
 * read `WAITING_FOR_DNS` with an underscore. And the publish button said a
 * bare "Publish" where the canvas names the version the press produces.
 *
 * None of them had a test. This pane is 1,494 lines and carried 24, so the
 * nine strings corrected alongside this file all changed without reddening
 * anything — which is the argument for the file rather than a note about it.
 */

const SOURCE = readFileSync(
  path.resolve(
    process.cwd(),
    "src/modules/platform-websites/components/WebsiteBuilder.tsx"
  ),
  "utf8"
)
const CODE = SOURCE.replace(/\/\*[\s\S]*?\*\//g, "").replace(
  /(^|[^:"'`])\/\/.*$/gm,
  "$1"
)

/**
 * `CODE` with every run of whitespace collapsed to one space.
 *
 * A SENTENCE IN JSX IS WRAPPED BY THE FORMATTER, so a `CODE.toContain` of
 * anything longer than one line matches nothing and the assertion is written
 * as a PREFIX instead — which is how :111's empty state rendered
 * "…publish the first version is published." under a guard titled "verbatim,
 * subject and all". The guard stopped at "publish the", the last token of the
 * first line, one word before the residue on the second.
 *
 * Assert a whole drawn sentence against this, never a prefix against `CODE`.
 */
const FLAT = CODE.replace(/\s+/g, " ")

/**
 * `FLAT` with the whitespace INSIDE tag boundaries removed, so a short
 * element and a wrapped one read alike: `>Template</div>` and `> Colour theme
 * </div>` both come back tight.
 *
 * Use this for a drawn LABEL between tags. `FLAT` alone is not enough,
 * because whether prettier wraps an element depends on how long its
 * attributes happen to be — adding a `marginTop` to the "Colour theme"
 * heading pushed it over the line width and broke a guard that had nothing
 * to say about the change. Two guards have now been rewritten for that same
 * reason; this is the shape that stops a third.
 */
const TIGHT = FLAT.replace(/>\s+/g, ">").replace(/\s+</g, "<")

describe("the social rows", () => {
  it("names each network as `socF` names it", () => {
    // :216 — the canvas pairs every wire key with its own capitalisation.
    expect(SOCIAL_LABELS).toEqual({
      facebook: "Facebook",
      instagram: "Instagram",
      linkedin: "LinkedIn",
      x: "X",
    })
  })

  it("falls through to the key for a network Design has not named", () => {
    // So a network the backend gains still renders, readably, rather than
    // vanishing — `providerName()`'s rule for gateways, applied here.
    expect(SOCIAL_LABELS["threads"] ?? "threads").toBe("threads")
  })

  it("carries the drawn placeholder", () => {
    expect(SOCIAL_PLACEHOLDER).toBe("Leave empty to hide")
  })

  it("is wired, and the raw key no longer reaches the label", () => {
    /*
      THE LABEL IS NOT A `label` PROP ANY MORE. `:102` puts it BESIDE the
      input in a span of its own rather than above it in a `Field`, so the
      assertion follows the lift: the lookup is what matters, not the shape
      that carries it.
    */
    expect(TIGHT).toContain(">{SOCIAL_LABELS[network] ?? network}</span>")
    expect(CODE).not.toContain("<Field key={network} label={network}>")
  })

  /*
   * THE PLACEHOLDER WAS DECLARED AND NOT USED, and the guard above is why it
   * went unnoticed: it asserted the CONSTANT's value in one case and the
   * component's own LITERAL in another, so both passed while nothing
   * connected them. The pane held its own copy of the sentence.
   *
   * The two halves are one assertion now — the constant is what the input
   * reads, and the literal is gone from the component.
   */
  it("reads the placeholder from the constant, not a second copy of it", () => {
    expect(CODE).toContain("placeholder={SOCIAL_PLACEHOLDER}")
    expect(CODE).not.toContain('placeholder="Leave empty to hide"')
  })

  /*
   * THE DRAWN FOUR, ALWAYS. `socF` (:216) is a fixed list and the pane
   * derived its rows from the served record instead — which the server does
   * not promise, because `updateSettings` drops an empty link rather than
   * storing it (`TenantSiteService.php:535`). A school with four links that
   * cleared one answered with three, and the fourth row left the pane.
   *
   * It mattered more once the pane saved on blur: the row would go out from
   * under the cursor mid-edit rather than after a press.
   */
  it("draws the four `socF` names, whatever the wire carries", () => {
    expect(SOCIAL_NETWORKS).toEqual(["facebook", "instagram", "linkedin", "x"])
    expect(Object.keys(SOCIAL_LABELS)).toEqual([...SOCIAL_NETWORKS])
  })

  it("no longer takes its rows from the served record", () => {
    expect(CODE).toContain("{SOCIAL_NETWORKS.map((network) => (")
    expect(CODE).not.toContain("Object.keys(site.socials)")
  })

  /*
   * An invented sentence above the rows. :100 puts the heading straight
   * against them, and each row's own placeholder already says it.
   */
  it("draws no sentence the canvas does not draw above the rows", () => {
    expect(CODE).not.toContain("An empty link is hidden on the site")
  })
})

describe("the custom domain's four drawn states", () => {
  /*
   * THE ONE THAT MATTERED. `TenantSiteService::DOMAIN_WAITING` is
   * `'WAITING_FOR_DNS'` and the card printed the constant, so an operator read
   * an underscore. The other three labels happen to equal their constants,
   * which is exactly why the one that does not went unnoticed — a test that
   * only checked CONNECTED would have passed throughout.
   */
  it("spaces the one the wire spells with underscores", () => {
    expect(domainLabel("WAITING_FOR_DNS")).toBe("WAITING FOR DNS")
    expect(domainLabel("WAITING_FOR_DNS")).not.toContain("_")
  })

  it("carries the other three, which the wire happens to match", () => {
    expect(domainLabel("NONE")).toBe("NONE")
    expect(domainLabel("CONNECTED")).toBe("CONNECTED")
    expect(domainLabel("INVALID")).toBe("INVALID")
  })

  it("tones each as :218 draws it", () => {
    expect(domainTone("NONE")).toBe("var(--txt3)")
    expect(domainTone("WAITING_FOR_DNS")).toBe("var(--warn)")
    expect(domainTone("CONNECTED")).toBe("var(--accent)")
    expect(domainTone("INVALID")).toBe("var(--neg)")
  })

  it("prints an unknown status rather than swallowing it", () => {
    // A state the backend gains is a thing an operator should see, not a
    // blank: it is the one case where the raw value IS the honest answer.
    expect(domainLabel("DELEGATED")).toBe("DELEGATED")
    expect(domainTone("DELEGATED")).toBe("var(--txt3)")
  })

  it("is wired, and the constant no longer reaches the screen", () => {
    expect(CODE).toContain("domainLabel(site.domain.custom.status)")
    expect(CODE).not.toContain(
      "{site.domain.custom.host} — {site.domain.custom.status}"
    )
  })
})

describe("the publish button", () => {
  /*
   * `pubLabel` (:177) names the version the press PRODUCES, not the one that
   * is live — with v3 live it reads "Publish v4". An operator can then tell a
   * second press from a first, which a bare "Publish" cannot.
   */
  it("names the version the press will produce", () => {
    expect(publishLabel(3)).toBe("Publish v4")
    expect(publishLabel(0)).toBe("Publish v1")
  })

  it("is a bare verb before the first publish", () => {
    expect(publishLabel(null)).toBe("Publish")
  })

  it("greys when the draft matches what is live", () => {
    // `pubBg` (:177) — the visual half of "Nothing to publish" being a real
    // state rather than a dialog that opens on nothing.
    expect(publishTone(true)).toBe("var(--accent)")
    expect(publishTone(false)).toBe("var(--txt4)")
  })

  it("says nothing to publish against the live version by number", () => {
    expect(nothingToPublish(3)).toBe(
      "Nothing to publish — the draft matches v3."
    )
  })

  it("is wired, and the bare label is gone", () => {
    expect(CODE).toContain("publishLabel(site.liveVersion)")
    expect(CODE).not.toMatch(/>\s*Publish\s*<\/Btn>/)
  })
})

describe("the header's saved line", () => {
  /*
   * `savedLine` (:172) is `"Saved " + HH:MM`, and the EMPTY STRING when
   * nothing has been saved — the canvas draws no "not saved" sentence at all.
   * Both shipped strings were invented, and the second put a line on screen
   * where the drawing puts none.
   */
  it("is Saved and a clock, with no day and no verb", () => {
    expect(CODE).toContain("Saved {clockWat(site.draftSavedAt)}")
  })

  /*
   * AND IT IS THE ONLY ONE. A second "Draft saved" used to sit beside the
   * inspector's "Save section" button, and that button was itself undrawn:
   * `Website Builder.dc.html:162` has every field's `onChange` call `act()`
   * directly, so the canvas has no Save control anywhere and no line beside
   * one.
   *
   * The pair was PINNED HERE until autosave landed, because taking the line
   * away first would have left a Save button with no feedback — worse than
   * either state. Autosave has landed (`../autosave`), so the guard inverts:
   * both are gone, and neither can come back without reddening this.
   *
   * THE SETTINGS BUTTON WAS PINNED BY NOTHING, which is why it is named here
   * too. It sent all four contact values on every press, so a refused phone
   * number took the email with it.
   */
  it("is the only saved line, and no Save button survives", () => {
    expect(CODE).not.toContain("Draft saved")
    /*
     * UNQUOTED, which is not a detail. These read `'"Save section"'` at
     * first — the literal from the old `{save.isPending ? "Saving…" :
     * "Save section"}` — and a mutation put the button back as plain JSX
     * text, `<Btn …>Save section</Btn>`, which the guard sailed past. It was
     * the rendered case next door that caught it. A guard shaped around the
     * one spelling the code happened to use only ever catches that spelling.
     */
    expect(CODE).not.toContain("Save section")
    expect(CODE).not.toContain("Save settings")
    expect(CODE).not.toContain("Saving\u2026")
  })

  it("draws nothing at all when nothing has been saved", () => {
    expect(CODE).not.toContain("Draft not saved yet")
    expect(CODE).toContain("site.draftSavedAt !== null && (")
  })
})

describe("the headings and labels the canvas spells differently", () => {
  /*
   * AGAINST `FLAT`, not `CODE`. This read `">Colour theme</div>"` and
   * reddened the moment the heading gained a `marginTop` and prettier wrapped
   * it across three lines — a guard with nothing to say about what changed,
   * which is the same shape as the prefix that could not see across a line
   * break in the first place. `FLAT` is what that lesson added; using it is
   * what the lesson was for.
   */
  it("calls the palette what :90 calls it", () => {
    expect(TIGHT).toContain(">Colour theme</div>")
    expect(CODE).not.toContain("Palette")
  })

  it("calls the contact block what :98 calls it", () => {
    // `TIGHT`, for the reason the palette heading above is: whether this
    // element wraps depends on how long its attributes happen to be.
    expect(TIGHT).toContain(">Contact details</div>")
    expect(TIGHT).not.toContain(">Contact</div>")
  })

  it("names the second device Phone, as `devs` does", () => {
    expect(CODE).toContain('["Desktop", "Phone"] as const')
    // Including every reader of it — the preview's width and scale both
    // compared against the undrawn word.
    expect(CODE).not.toContain('"Mobile"')
  })

  it("labels a version `v3`, not `Version 3`", () => {
    expect(CODE).toContain("v{version.version}")
    expect(CODE).not.toContain("Version {version.version}")
  })

  it("carries :111's empty state verbatim, subject and all", () => {
    // The shipped line had moved the subject from "the site" to "the public
    // site" and reordered the clause into the passive.
    //
    // AGAINST `FLAT`, AND WHOLE. The prefix this used to assert against
    // `CODE` was green while the sentence rendered
    // "…publish the first version is published." — the residue sat on the
    // next JSX line, past where the prefix ended.
    expect(FLAT).toContain(
      "Nothing published yet. The site isn&apos;t live until you publish the first version."
    )

    expect(CODE).not.toContain("The public site says it")
    // The residue itself, named: the half-applied edit left the old passive
    // clause's tail behind.
    expect(FLAT).not.toContain("first version is published")
  })
})

/* ───────────────────────── the publish dialog — :227 ─────────────────────── */

describe("the publish dialog's title", () => {
  it("names the count when something blocks, and agrees with it", () => {
    expect(publishTitle(1, 3)).toBe("Fix 1 thing before publishing")
    expect(publishTitle(2, 3)).toBe("Fix 2 things before publishing")
  })

  it("names the version the press produces when nothing blocks", () => {
    expect(publishTitle(0, 3)).toBe("Publish v4?")
  })

  it("counts from zero before the first publish", () => {
    // `(L ? L.v : 0) + 1` — so the first publish is v1, not v0 or vNaN.
    expect(publishTitle(0, null)).toBe("Publish v1?")
  })

  it("is neither of the two sentences that shipped", () => {
    const titles = [publishTitle(0, 3), publishTitle(2, 3)]

    // "Publish this website" was shown whether or not the site could be
    // published, which is the one thing a title here should distinguish.
    expect(titles).not.toContain("Publish this website")
  })
})

describe("the publish dialog's body", () => {
  it("names the address and says straight away", () => {
    expect(publishBody(0, 0, "kasu.qhub.qverselearning.org")).toBe(
      "It goes live on kasu.qhub.qverselearning.org straight away."
    )
  })

  it("adds the notes clause only when there are notes under it", () => {
    expect(publishBody(0, 2, "kasu.test")).toBe(
      "It goes live on kasu.test straight away. A few notes:"
    )
    // So the colon never dangles over an empty list.
    expect(publishBody(0, 0, "kasu.test")).not.toContain("A few notes")
  })

  it("says what blocks instead, when something does", () => {
    expect(publishBody(1, 0, "kasu.test")).toBe(
      "The site can't go live until these are done."
    )
  })

  it("does not talk about the version, which is what shipped", () => {
    const body = publishBody(0, 0, "kasu.test")

    expect(body).not.toContain("replaces version")
    expect(body).not.toContain("for the first time")
  })
})

describe("where the site goes live", () => {
  /*
   * THE HALF THAT MATTERS. `host` (:163) is
   * `D.domain.custom && D.domain.status === "live" ? D.domain.custom : fb` —
   * the custom domain ONLY once it is connected. A pending domain is not where
   * the site will be, so naming it in "It goes live on …" would tell an
   * operator the site is about to appear at an address that does not resolve.
   */
  it("names a pending custom domain NOT at all", () => {
    expect(
      liveHost("kasu.qhub.qverselearning.org", "kasu.edu.ng", "WAITING_FOR_DNS")
    ).toBe("kasu.qhub.qverselearning.org")
  })

  it("names an invalid one not at all either", () => {
    expect(
      liveHost("kasu.qhub.qverselearning.org", "kasu.edu.ng", "INVALID")
    ).toBe("kasu.qhub.qverselearning.org")
  })

  it("names the custom domain once it is connected", () => {
    expect(
      liveHost("kasu.qhub.qverselearning.org", "kasu.edu.ng", "CONNECTED")
    ).toBe("kasu.edu.ng")
  })

  it("falls back to the instant address when there is no custom one", () => {
    expect(liveHost("kasu.qhub.qverselearning.org", null, null)).toBe(
      "kasu.qhub.qverselearning.org"
    )
  })

  it("reads as a sentence even with no address at all", () => {
    // A school with neither is a state the payload allows, and the body still
    // has to be a sentence rather than "It goes live on null straight away."
    expect(publishBody(0, 0, liveHost(null, null, null))).toBe(
      "It goes live on its address straight away."
    )
  })
})

describe("the checklist's markers, and whether the verb is offered", () => {
  it("marks a blocker and a note differently, as :227 draws them", () => {
    expect(checklistMarker("block")).toEqual({
      mark: "\u2715",
      tone: "var(--neg)",
    })
    expect(checklistMarker("warn")).toEqual({
      mark: "!",
      tone: "var(--warn)",
    })
  })

  it("treats anything that is not a blocker as a note", () => {
    // The canvas's test is `x.lvl === "block"`, so a level it has not seen
    // reads as a note rather than as a blocker — the safe direction for a
    // marker, since it does not hide the verb.
    expect(checklistMarker("info").mark).toBe("!")
  })

  /*
   * ABSENT, NOT DISABLED. `okOn: !blk.length` puts the button behind an
   * `sc-if`. What shipped rendered it disabled with a `title` tooltip, which a
   * keyboard user never reads, and which offers a press that cannot succeed.
   */
  it("offers the verb only when nothing blocks", () => {
    expect(publishOffered(0)).toBe(true)
    expect(publishOffered(1)).toBe(false)
  })
})

/* ───────────────────── the repeating list inside a section ─────────────── */

describe("a section's repeating list", () => {
  /*
   * THE TWO REFUSALS NAME DIFFERENT THINGS, and that is the whole point of
   * reading :201 and :206 side by side. The cap belongs to the LIST being
   * added to (`LL.label`); the floor belongs to the SECTION that would stop
   * rendering (`T.label`). The shipped code used the list's label for both.
   */
  it("names the list in the cap and the section in the floor", () => {
    expect(listCapRefusal("News rail", 4)).toBe("News rail: up to 4.")
    expect(listFloorRefusal("Hero & news", 1)).toBe(
      "Hero & news needs at least 1."
    )

    // The same list, the same section: the sentences are not interchangeable.
    expect(listCapRefusal("News rail", 4)).not.toContain("Hero")
    expect(listFloorRefusal("Hero & news", 1)).not.toContain("News rail")
  })

  it("states the cap before the press, as the count", () => {
    expect(listCount(2, 4)).toBe("2 of 4")
    expect(listCount(4, 4)).toBe("4 of 4")
  })

  /*
   * TINTED, NOT DISABLED. Both controls stay pressable at their limit and
   * answer with a sentence; the tone is the warning that arrives first.
   */
  it("tints the add control at the cap and the remove at the floor", () => {
    expect(addTone(3, 4)).toBe("var(--accent)")
    expect(addTone(4, 4)).toBe("var(--txt4)")

    expect(removeTone(2, 1)).toBe("var(--neg)")
    expect(removeTone(1, 1)).toBe("var(--line-strong)")
  })

  /*
   * TWO FALLBACKS, TWO LENGTHS — :202 and :206, reproduced rather than
   * normalised. A collapsed row has to say something, so an unnamed one reads
   * "Untitled"; a confirm that said "Remove “Untitled”?" would quote a
   * placeholder back as though the operator had typed it.
   */
  it("names a row by its first field, and the confirm differently", () => {
    expect(listRowTitle("Admissions")).toBe("Admissions")
    expect(listRowTitle("")).toBe("Untitled")
    expect(listRowTitle(null)).toBe("Untitled")

    expect(removeItemConfirm("Admissions")).toBe("Remove “Admissions”?")
    expect(removeItemConfirm("")).toBe("Remove “this item”?")
    expect(removeItemConfirm(null)).toBe("Remove “this item”?")

    // 60 in the row, 50 in the confirm.
    const long = "x".repeat(80)

    expect(listRowTitle(long)).toHaveLength(60)
    expect(removeItemConfirm(long)).toContain("x".repeat(50))
    expect(removeItemConfirm(long)).not.toContain("x".repeat(51))
  })

  it("uses curly quotes in the confirm, not straight ones", () => {
    expect(removeItemConfirm("Apply")).toContain("“")
    expect(removeItemConfirm("Apply")).toContain("”")
    expect(removeItemConfirm("Apply")).not.toContain('"')
  })

  it("says what the removal does and does not do", () => {
    expect(REMOVE_ITEM_BODY).toBe(
      "It comes off the draft. The live site keeps it until you publish."
    )
    expect(REMOVE_ITEM_VERB).toBe("Remove")
  })

  /*
   * NOT AN EMPTY OBJECT. `add` (:201) seeds every field, and each of the four
   * branches matters: a collapsed row needs a title, an icon cell needs an
   * icon to render, and the quick-links `lv` column decides which tab the row
   * belongs to — a blank there puts the row on no tab at all.
   */
  it("seeds a new row rather than appending a blank", () => {
    const row = seedListRow(
      [
        { key: "label", kind: "text" },
        { key: "img", kind: "img" },
        { key: "icon", kind: "icon" },
        { key: "lv", kind: "text" },
      ],
      ["square-academic-cap-2", "diploma"]
    )

    expect(row).toEqual({
      label: "New",
      img: null,
      icon: "square-academic-cap-2",
      lv: "1",
    })
  })

  it("leaves an icon null rather than guessing when the registry is empty", () => {
    expect(seedListRow([{ key: "icon", kind: "icon" }], [])).toEqual({
      icon: null,
    })
  })
})

/* ───────────────────────── a photo field and an icon field ─────────────── */

describe("a photo field", () => {
  /*
   * THE FIELD HOLDS A RENDERABLE URL — `pickPhoto` stores `SitePhoto::url()`,
   * not the path — so the thumbnail needs nothing the inspector does not
   * already have. What shipped printed that URL as TEXT, so the one question
   * the field exists to answer could not be answered from the console.
   */
  it("shows the photo itself once there is one", () => {
    expect(photoThumb("https://api.example.ng/storage/site/9/a.jpg")).toBe(
      'url("https://api.example.ng/storage/site/9/a.jpg") center / cover no-repeat'
    )
  })

  it("hatches the empty state rather than naming it", () => {
    const empty = photoThumb(null)

    // :168 — a 135° hatch over `--panel`. It reads as "nothing here yet"
    // without a sentence, and holds the field's height so nothing jumps when
    // a photo arrives.
    expect(empty).toContain("repeating-linear-gradient(135deg")
    expect(empty).toContain("var(--panel)")
    expect(empty).not.toContain("url(")

    // And an empty string is as absent as null: the server answers `null`,
    // but a cleared field has passed through `set(null)` either way.
    expect(photoThumb("")).toBe(empty)
  })

  /*
   * `upL: val ? "Replace" : "Upload"`. The shipped control said "Choose" in
   * both states — on a field that already holds a photo, the one word that
   * does not say what the press will do to it.
   */
  it("says what the press will do to what is already there", () => {
    expect(photoVerb(null)).toBe("Upload")
    expect(photoVerb("")).toBe("Upload")
    expect(photoVerb("https://x/y.jpg")).toBe("Replace")
  })

  /*
   * `rmOn: k === "img" && !!val` — ABSENT on an empty field, and absent
   * entirely before this slice: once a photo was chosen the only way back to
   * the placeholder was choosing another photo.
   */
  it("offers to clear itself only when it holds something", () => {
    expect(photoRemovable("img", "https://x/y.jpg")).toBe(true)
    expect(photoRemovable("img", null)).toBe(false)
    expect(photoRemovable("img", "")).toBe(false)

    // And the kind is part of the predicate, not decoration: a text field
    // with a value is not a photo field with one.
    expect(photoRemovable("text", "Admissions")).toBe(false)
  })
})

describe("an icon field", () => {
  /*
   * `brd` and `bg` at :193. A TRANSPARENT EDGE on an unselected cell, not a
   * missing one — every cell reserves the same 1.5px, so selecting one does
   * not move the grid under the pointer.
   */
  it("marks the chosen cell and reserves the edge on the rest", () => {
    expect(iconCellTone("diploma", "diploma")).toEqual({
      edge: "var(--accent)",
      ground: "var(--accent-soft)",
    })

    expect(iconCellTone("diploma", "global")).toEqual({
      edge: "transparent",
      ground: "var(--card)",
    })

    // Nothing chosen yet is the same as something else chosen.
    expect(iconCellTone("diploma", null).edge).toBe("transparent")
  })

  /*
   * A MASK over `var(--txt2)`, not an `<img>`: the artwork is monochrome line
   * work and has to take the console's text tone in both themes.
   */
  it("points at this app's own served artwork", () => {
    expect(iconAsset("users-group-rounded")).toBe(
      "url(/site-icons/users-group-rounded.svg) center / contain no-repeat"
    )

    // Absolute from the app root, not the canvas's own relative `assets/`.
    expect(iconAsset("diploma")).not.toContain("assets/")
  })
})

/*
 * THE PICKER IS A LIFT, NOT AN ASSET IMPORT — and that is checked rather than
 * asserted in prose. Every name in `ICONS` must resolve to a file under
 * `public/site-icons/`, or the grid renders empty cells with no error
 * anywhere: a masked span whose mask 404s is simply invisible.
 */
describe("the icon artwork", () => {
  it("is served for every name the picker offers", () => {
    const types = readFileSync(
      path.join(process.cwd(), "src/modules/platform-websites/types/index.ts"),
      "utf8"
    )

    // BOUNDED TO THE ARRAY. A regex run from the declaration to the end of
    // the file picks up every other quoted slug in the module — the first
    // run of this case "found" a `block.svg` that the picker never offers.
    const open = types.indexOf("export const ICONS")
    const names = Array.from(
      types.slice(open, types.indexOf("]", open)).matchAll(/"([a-z0-9-]+)"/g)
    ).map((m) => m[1])

    expect(names).toHaveLength(23)

    const missing = names.filter(
      (name) =>
        !existsSync(
          path.join(process.cwd(), "public/site-icons", `${name}.svg`)
        )
    )

    expect(missing).toEqual([])
  })
})

describe("what a press says back", () => {
  /*
   * :185 — `T.label + (s.on ? " hidden" : " shown")`.
   *
   * `s.on` IS THE STATE BEFORE THE PRESS. Read as the state after, every one
   * of these inverts — and an inverted sentence is still a grammatical
   * sentence about a real section, which is exactly why it would survive a
   * reading. The argument is named `wasVisible` for the same reason.
   */
  it("names the section and what just happened to it", () => {
    expect(visibilitySaid("Hero & news", true)).toBe("Hero & news hidden")
    expect(visibilitySaid("Hero & news", false)).toBe("Hero & news shown")
  })

  it("names the palette that was applied", () => {
    // :211 — `t.name + " theme applied"`, the NAME and not the wire id.
    expect(themeApplied("Savanna")).toBe("Savanna theme applied")
    expect(themeApplied("Harmattan")).toBe("Harmattan theme applied")
  })

  it("says the two flat logo sentences", () => {
    // :212 and :213. "Logo updated" is said for a replacement as well as a
    // first upload, because the canvas says the same for both.
    expect(LOGO_UPDATED).toBe("Logo updated")
    expect(LOGO_REMOVED).toBe("Logo removed")
  })

  /*
   * :228 — `"v" + v + " is live on " + host`. It names the ADDRESS, like the
   * dialog body that offered it, and the press said nothing at all before.
   */
  it("names the version that went live and where it landed", () => {
    expect(publishedSaid(4, "kasu.qhub.qverselearning.org")).toBe(
      "v4 is live on kasu.qhub.qverselearning.org"
    )
  })

  /*
   * A SITE WITH NO ADDRESS YET falls back to the same words `publishBody`
   * uses, rather than printing "null" into the one sentence that is supposed
   * to tell an operator where to look.
   */
  it("falls back to the body's own words when there is no host", () => {
    expect(publishedSaid(1, null)).toBe("v1 is live on its address")
  })

  /*
   * A SOURCE SCAN, because one of these six has no other guard.
   *
   * `WebsiteBuilder.test.tsx` drives five of them through the real controls.
   * The logo UPLOAD is the exception: `pickLogo` builds its `<input
   * type="file">` with `document.createElement` and presses it, so there is
   * no element in the tree to drive and no file to hand it. A mutation that
   * dropped `toast(LOGO_UPDATED)` reddened this case and nothing else —
   * which is the whole reason it is here rather than being left to the
   * rendered suite.
   */
  it("is wired at every press, and none of them is silent", () => {
    expect(CODE).toContain("toast(said)")
    expect(CODE).toContain("toast(themeApplied(theme.name))")
    expect(CODE).toContain("toast(LOGO_UPDATED)")
    expect(CODE).toContain("toast(LOGO_REMOVED)")
    expect(CODE).toContain("toast(copiedToDraft(going))")
    expect(CODE).toContain("publishedSaid(")
  })
})

describe("copying a version back to the draft", () => {
  it("names the version in the question", () => {
    expect(copyToDraftTitle(2)).toBe("Copy v2 to the draft?")
  })

  /*
   * TWO SENTENCES, and the second is the one that matters: the press sounds
   * like a rollback and is not one. The inline confirm it replaced said
   * "This replaces the draft." — the first half, and not the half an
   * operator is deciding on.
   */
  it("says the draft moves and the live site does not", () => {
    expect(copyToDraftBody(2)).toBe(
      "The draft is replaced with v2. The live site doesn't change until you publish."
    )
    expect(copyToDraftBody(2)).toContain("doesn't")
  })

  it("offers the verb, not a bare Confirm", () => {
    expect(COPY_TO_DRAFT_VERB).toBe("Copy to draft")
  })

  it("answers with the version that was copied", () => {
    expect(copiedToDraft(2)).toBe("v2 copied to the draft")
  })

  it("no longer draws the inline confirm it replaced", () => {
    expect(CODE).not.toContain("This replaces the draft")
    expect(CODE).toContain("title={copyToDraftTitle(confirming)}")
  })
})

describe("the template card, :87-88", () => {
  /*
   * ITS WORDS ARE IN THE MARKUP, not in the data. `website.js` carries
   * `template: "campus"` and nothing else — no name, no description — so the
   * card types both into the drawing itself.
   */
  it("names Campus and says what the template contains", () => {
    expect(templateName("campus")).toBe("Campus")
    expect(templateSub("campus")).toBe(
      "Hero with news, photo tiles, programmes grid"
    )
  })

  /*
   * A TEMPLATE DESIGN HAS NOT NAMED reads as its id and gets NO sub-line.
   * Falling through to Campus's description would tell an operator a page
   * contains things it does not, which is worse than telling them nothing —
   * and inventing one here is what this file may not do.
   */
  it("falls through to the id, and offers no borrowed description", () => {
    expect(templateName("civic")).toBe("civic")
    expect(templateSub("civic")).toBe(null)
  })

  it("says IN USE, because the card is not a choice", () => {
    // Campus is the only template, the wizard picks it, and
    // `updateSettings` validates no `template` key at all.
    expect(TEMPLATE_IN_USE).toBe("IN USE")
  })

  it("is wired, and the pane no longer opens on the palette", () => {
    expect(CODE).toContain("templateName(site.template)")
    expect(TIGHT).toContain(">Template</div>")
  })
})

describe("a palette card, :90", () => {
  const theme = { dark: "#2E3F73", soft: "#3C4F88", accent: "#F28C28" }

  /*
   * ONE STRIP OF THREE, in the canvas's own order and weights. What shipped
   * drew four separate 20×20 squares — `dark`, `deep`, `accent`, `soft` —
   * each with its own border, so every palette read as four equal colours.
   * The drawing shows the PROPORTIONS a page uses.
   */
  it("weights the three bands as the strip draws them", () => {
    expect(themeBands(theme)).toEqual([
      { hex: "#2E3F73", flex: 3 },
      { hex: "#3C4F88", flex: 2 },
      { hex: "#F28C28", flex: 1.4 },
    ])
  })

  /*
   * `deep` IS DELIBERATELY ABSENT. The registry carries it, the strip does
   * not — it is the hover/pressed shade, and including it is what made four
   * bands out of three.
   */
  it("leaves the hover shade out of the strip", () => {
    const bands = themeBands({ ...theme })

    expect(bands).toHaveLength(3)
    expect(bands.map((b) => b.hex)).not.toContain("#1C2748")
    expect(CODE).not.toContain("theme.deep")
  })

  /*
   * THE EDGE DOES NOT CHANGE WIDTH, only colour. The `2px`/`1px` pair that
   * shipped made the chosen card 1px bigger in every direction, so choosing
   * a palette nudged the grid around it.
   */
  it("changes the edge's colour and not its width", () => {
    expect(themeCardEdge(true)).toBe("var(--accent)")
    expect(themeCardEdge(false)).toBe("var(--line-strong)")
    expect(CODE).toContain("`1.5px solid ${themeCardEdge(picked)}`")
    expect(CODE).not.toContain('"2px solid var(--accent)"')
  })

  it("weights the chosen palette's name, and only that one", () => {
    expect(themeNameWeight(true)).toBe(600)
    expect(themeNameWeight(false)).toBe(500)
  })

  /*
   * THE TICK WAS ABSENT ENTIRELY. Which palette was in use was readable only
   * from the card's border width — which is also what `readOnly` greys and
   * what the focus ring draws over.
   */
  it("ticks the chosen palette, and renders the slot either way", () => {
    expect(themeMark(true)).toBe("\u2713")
    expect(themeMark(false)).toBe("")
  })

  it("draws two columns flatly, not as many as will fit", () => {
    expect(CODE).toContain('gridTemplateColumns: "1fr 1fr"')
    expect(CODE).not.toContain("minmax(150px, 1fr)")
  })
})

describe("the Settings pane's drawn rows and sentence", () => {
  /*
   * :215's PLACEHOLDERS, which were dropped. An empty contact field says
   * nothing about what belongs in it, and "Address" is ambiguous on a pane
   * whose next heading is also "Address" — one is the school's street, the
   * other is the site's web address. "Street, city" settles it where the
   * label cannot.
   */
  it("carries each contact row's drawn placeholder", () => {
    expect(CONTACT_ROWS).toEqual([
      ["phone", "Phone", "0803 000 1122"],
      ["email", "Email", "info@school.edu.ng"],
      ["address", "Address", "Street, city"],
    ])
  })

  /*
   * :104 — THE SENTENCE, not the bare host. What shipped printed the instant
   * host on a line of its own, which answers "what is the address" and none
   * of the three things this says.
   */
  it("says the address is always there, and what the two buttons do", () => {
    expect(addressNote("kasu.qhub.qverselearning.org")).toBe(
      "Always available at kasu.qhub.qverselearning.org. Apply now opens " +
        "/register on the same address; Student login opens the LMS."
    )
  })

  it("names the path Apply now lands on", () => {
    expect(REGISTER_PATH).toBe("/register")
  })

  /*
   * ONE HEADING RULE FOR THE WHOLE RAIL. All six of :87, :90, :91, :98, :100
   * and :103 are 13/600, and all six shipped at 12.5 — so the rail read a
   * half-step smaller than drawn throughout.
   *
   * The margin is the other half. The canvas's left column is
   * `flex-direction:column; gap:10px` and those headings carry
   * `margin-top:6px` on top of it, so the drawn distance is 16. Inside a
   * tab's own content there is no column gap here, so the 16 is spelled out
   * — which is what the shipped 14, 16, 18 and 20 were each approximating
   * separately.
   */
  it("gives every pane heading one treatment, at the drawn size", () => {
    expect(CODE).toContain(
      "const PANE_HEADING: React.CSSProperties = { fontSize: 13, fontWeight: 600 }"
    )
    expect(CODE).toContain("marginTop: 16,")
    expect(CODE).not.toContain("fontSize: 12.5, fontWeight: 600")
  })

  /*
   * EVERY HEADING THROUGH THE CONSTANT, enumerated — which is what makes the
   * claim about headings and not about the file. A first attempt forbade
   * `marginTop: 14 | 18 | 20` anywhere, and the 18 it caught was the
   * dialog footer's own drawn value (`:135`): a guard that would have had to
   * be weakened the next time a drawing used one of three ordinary numbers.
   */
  it("draws each of the six headings through that one treatment", () => {
    const first = ["Template", "Contact details"]
    const after = ["Colour theme", "Logo", "Social links", "Address"]

    for (const heading of first) {
      expect(TIGHT, heading).toContain(
        `<div style={PANE_HEADING}>${heading}</div>`
      )
    }

    for (const heading of after) {
      expect(TIGHT, heading).toContain(
        `<div style={PANE_HEADING_AFTER}>${heading}</div>`
      )
    }

    // Six, and no seventh spelling its own numbers.
    expect(TIGHT.match(/style=\{PANE_HEADING(_AFTER)?\}/g)).toHaveLength(6)
  })

  /*
   * :105 ROLLS INTO AN EXISTING DEFERRAL rather than being built. The canvas
   * draws an editable custom-domain field with a status pill, a validation
   * sentence, a CNAME block and a "Check connection" press;
   * `DEFERRED_BACKLOG.md:2354` holds the endpoint it needs as OWED. Drawing
   * the field would offer a write the API answers with a 404 — the exact
   * failure the project disciplines name.
   */
  it("offers no custom-domain write, because there is no endpoint", () => {
    expect(CODE).not.toContain("Check connection")
    expect(CODE).not.toContain("sites.qverselearning.org")
    expect(CODE).not.toContain("CNAME")
  })
})

describe("the preview's own note, :121 (B167 §3)", () => {
  /*
   * COMPOSED IN THE CANVAS AND DRAWN NOWHERE until B167 §3 placed it. Both
   * sentences are `pvNote`'s, unchanged — `Website Builder.dc.html:233-234`.
   */
  it("says what the phone preview is", () => {
    expect(previewNote("Phone", 0.9)).toBe(
      "Phone preview · 390 px wide. Edits show here as you type."
    )
  })

  /*
   * THE DESKTOP SENTENCE IS THE ONE THAT EARNS ITS PLACE: "this is the draft.
   * The live site changes only when you publish." is a fact no other element
   * on the pane states, and the misreading it prevents — editing for ten
   * minutes believing the public site is following along — is the expensive
   * one.
   */
  it("says what the desktop preview is, and that it is the draft", () => {
    expect(previewNote("Desktop", 0.42)).toBe(
      "Desktop preview at 42% · this is the draft. " +
        "The live site changes only when you publish."
    )
  })

  /*
   * AND THE PERCENTAGE IS THE SCALE IT IS GIVEN, not a literal. The canvas
   * derives it from the container (`Math.min(1, cw / 1280)`); this console
   * renders at a fixed scale and the sentence must report THAT one. A
   * hard-coded 42 would pass the case above and lie the moment the frame's
   * scale changed, which is exactly the drift this asserts against.
   */
  it("reports whatever scale the frame is actually at", () => {
    expect(previewNote("Desktop", 0.5)).toContain("at 50%")
    expect(previewNote("Desktop", 1)).toContain("at 100%")
  })

  /*
   * THE GATE'S NOTE, re-worded by B167 §2 — it said "photos" while the gate
   * it explains now counts the logo too.
   */
  it("asks for uploads rather than for photos", () => {
    expect(PUBLISH_WAITS_FOR_UPLOADS).toBe("Wait for uploads to finish.")
  })
})

describe("the preview frame's geometry", () => {
  /*
   * ===================================================================
   * THE CASE THAT KILLS THE DEFECT
   * ===================================================================
   * The console shipped `PREVIEW_SCALE = { Desktop: 0.42, Phone: 0.9 }` — two
   * literals with no canvas behind them — so every school's site drew at 42%
   * inside a column wide enough for 90%, with the rest of the column empty
   * beside it. The note under the frame reported "42%" truthfully, and the
   * component guard asserted that literal, so nothing read as broken.
   *
   * TWO WIDTHS, TWO SCALES, and that pair is the whole point: a fixed-scale
   * implementation passes any single-width assertion. It can only fail a case
   * that asks what happens when the column CHANGES.
   */
  it("scales a desktop page to the column it is measured in", () => {
    const narrow = previewFrame("Desktop", 640, 900, true)
    const wide = previewFrame("Desktop", 1216, 900, true)

    expect(narrow.scale).toBeCloseTo(640 / 1280, 5)
    expect(wide.scale).toBeCloseTo(1216 / 1280, 5)

    /* The discriminating half: the two must not be the same number. */
    expect(narrow.scale).not.toBe(wide.scale)
  })

  it("never blows a page up past its own size", () => {
    /*
     * `Math.min(1, cw / 1280)` is a CEILING and not a fit. A column wider
     * than the page would otherwise paint the site at 150%, which shows an
     * operator type and images no visitor sees.
     */
    expect(previewFrame("Desktop", 1920, 900, true).scale).toBe(1)
    expect(previewFrame("Desktop", 1280, 900, true).scale).toBe(1)
  })

  it("lays a desktop page out to 1280, or to the column when that is wider", () => {
    /*
     * `Math.max(1280, cw)` — NOT the same number as the scale's divisor, and
     * not the 1200 that shipped. A narrow column lays out at 1280 and is
     * scaled down whole; a wide one lays out to the column so the site fills
     * it instead of leaving a margin.
     */
    expect(previewFrame("Desktop", 640, 900, true).width).toBe(1280)
    expect(previewFrame("Desktop", 1920, 900, true).width).toBe(1920)
  })

  it("falls back to the canvas's own 900 before the first measure", () => {
    /*
     * `cw = Math.max(320, S.cw || 900)`. A ResizeObserver has not fired on
     * the first paint, so the width is 0 — and a frame derived from 0 would
     * collapse to the 320 floor and draw the site at 25%.
     */
    const unmeasured = previewFrame("Desktop", 0, 900, true)

    expect(unmeasured).toEqual(previewFrame("Desktop", 900, 900, true))
    expect(unmeasured.scale).toBeCloseTo(900 / 1280, 5)
  })

  it("holds a floor of 320 for a genuinely tiny column", () => {
    expect(previewFrame("Desktop", 100, 900, true).scale).toBeCloseTo(
      320 / 1280,
      5
    )
  })

  it("leaves a phone preview unscaled and centres it", () => {
    /*
     * `fs: 1`. The 0.9 that shipped made every phone preview 351px wide — a
     * width no device has, so the site's own media queries resolved for a
     * screen nobody owns.
     */
    const phone = previewFrame("Phone", 900, 900, true)

    expect(phone.scale).toBe(1)
    expect(phone.width).toBe(390)
    expect(phone.offsetX).toBe(Math.round((900 - 390) / 2))
    expect(phone.offsetY).toBe(16)
    expect(phone.radius).toBe("22px")
    expect(phone.background).toBe("var(--panel)")
  })

  it("keeps the phone frame unscaled however wide the column is", () => {
    /*
     * The pair again, in the other direction: the desktop scale MUST move
     * with the column and the phone scale MUST NOT. Asserting only one of
     * those passes for an implementation that scales both or neither.
     */
    expect(previewFrame("Phone", 400, 900, true).scale).toBe(1)
    expect(previewFrame("Phone", 1920, 900, true).scale).toBe(1)
  })

  it("takes the embedded height from the drawer and the route's from the viewport", () => {
    /*
     * `H = embed ? 720 : Math.max(560, window.innerHeight - 200)`.
     */
    expect(previewFrame("Desktop", 900, 1200, true).height).toBe(720)
    expect(previewFrame("Desktop", 900, 1200, false).height).toBe(1000)

    /* The 560 floor, for a short window. */
    expect(previewFrame("Desktop", 900, 600, false).height).toBe(560)
  })

  it("gives the desktop frame white behind it and no corners", () => {
    const desk = previewFrame("Desktop", 900, 900, true)

    expect(desk.background).toBe("#fff")
    expect(desk.radius).toBe("0")
    expect(desk.offsetX).toBe(0)
    expect(desk.offsetY).toBe(0)
  })

  it("reports a scale the note can print as the canvas prints it", () => {
    /*
     * The two halves have to agree or the sentence under the frame lies. The
     * note's own wording is pinned elsewhere; what matters here is that it is
     * fed the frame's scale and not a second literal.
     */
    const frame = previewFrame("Desktop", 1216, 900, true)

    expect(previewNote("Desktop", frame.scale)).toContain(
      `Desktop preview at ${Math.round(frame.scale * 100)}%`
    )
  })
})

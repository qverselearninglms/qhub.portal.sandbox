"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { usePlatformPermissions } from "@/lib/auth/platform-permissions"
import { clockWat, dayTimeWat } from "@/lib/datetime"

import { toast } from "sonner"

import { socialStored, textDirty, trimmedOrNull } from "../autosave"
import { writeFailure } from "@/modules/platform-fee-collection/drawn"
import { useIsMutating } from "@tanstack/react-query"

import {
  CONTACT_ROWS,
  COPY_TO_DRAFT_VERB,
  LOGO_REMOVED,
  LOGO_UPDATED,
  PHOTO_UPLOADING,
  PHOTO_UPLOAD_FAILED,
  isSample,
  previewFrame,
  previewNote,
  SAMPLE_TAG,
  SAMPLE_TAG_TITLE,
  sampleNotice,
  withoutSample,
  PUBLISH_WAITS_FOR_UPLOADS,
  REMOVE_ITEM_BODY,
  REMOVE_ITEM_VERB,
  SOCIAL_LABELS,
  SOCIAL_NETWORKS,
  SOCIAL_PLACEHOLDER,
  TEMPLATE_IN_USE,
  REGISTER_PATH,
  addTone,
  checklistMarker,
  copiedToDraft,
  copyToDraftBody,
  copyToDraftTitle,
  domainLabel,
  domainTone,
  iconAsset,
  iconCellTone,
  listCapRefusal,
  listCount,
  listFloorRefusal,
  listRowTitle,
  liveHost,
  logoPlate,
  logoVerb,
  templateName,
  templateSub,
  themeBands,
  themeCardEdge,
  themeMark,
  themeNameWeight,
  publishBody,
  publishLabel,
  nothingToPublish,
  publishOffered,
  publishTitle,
  publishTone,
  photoRemovable,
  photoThumb,
  photoVerb,
  publishedSaid,
  removeItemConfirm,
  removeTone,
  seedListRow,
  themeApplied,
  visibilitySaid,
} from "../drawn"
import { SitePreview } from "./SitePreview"
import { SiteIdentity, schoolHeadline } from "./SiteIdentity"
import { useSite } from "../hooks/use-site"
import {
  useCopyVersionToDraft,
  usePublishSite,
  useRemoveLogo,
  useReorderSections,
  useSaveSection,
  useSaveSettings,
  useSetSectionVisibility,
  uploadKey,
  useUploadLogo,
  useUploadPhoto,
} from "../hooks/use-site-mutations"
import {
  ICONS,
  SECTION_TYPES,
  THEMES,
  type Site,
  type SiteContact,
  type SiteSection,
  type SiteSettingsPayload,
  themeById,
} from "../types"

/**
 * The per-school website builder — B114, lifted from `Website Builder.dc.html`.
 *
 * ===================================================================
 * WHY THIS IS A CONSOLE SURFACE AND NOT A SCHOOL ONE
 * ===================================================================
 * The canvas is drawn school-side, and B137 §3 nonetheless rules the builder
 * console-side: "Website builder | **Console**: Qverse sets it up at
 * onboarding and edits it after | None in v1; schools don't edit their site."
 * The API agrees — every route is `/platform/tenants/{tenant}/site` behind
 * `platform.can:sites.*`, with the school in the path. So this component takes
 * a `tenantId` and the school never sees it.
 *
 * B132 §3 settles the placement with it: the institution drawer's Website pane
 * is a SIGNPOST with "Open full screen ↗", and this is the full-screen route
 * it points at. A tab whose route does not exist is withheld from the nav
 * rather than drawn empty (B94 §1), which is why `DrawerMenu` has listed
 * Website as UNBUILT until now.
 *
 * ===================================================================
 * WHAT IS DELIBERATELY NOT HERE
 * ===================================================================
 * THE LIVE PREVIEW. B114's editing model has the preview scroll to a section
 * and outline it, which needs an in-process renderer for all twelve section
 * types — `University Site.dc.html`'s whole job. That is its own slice and is
 * named as such rather than approximated: a half-faithful preview would be
 * this file inventing how a school's site looks, which is exactly what the
 * project disciplines forbid.
 *
 * THE DOMAIN WRITE. B114's Settings tab offers a custom domain with a CNAME
 * and a four-state status. The API exposes the domain READ only — there is no
 * write route — so the custom-domain control is absent rather than drawn
 * inert. The instant host is shown because the read carries it.
 *
 * THE TEMPLATE PICKER. The settings PUT validates no `template` key; Campus is
 * the only template and the wizard chooses it. Drawing a picker the backend
 * would reject is the failure mode CLAUDE.md names.
 */

const PANEL: React.CSSProperties = {
  background: "var(--card)",
  border: "1px solid var(--line)",
  borderRadius: 10,
  boxShadow: "var(--shadow-card)",
}

/**
 * A pane's section heading — `:87`, `:90`, `:91`, `:98`, `:100`, `:103`.
 *
 * ALL SIX ARE 13/600 IN THE CANVAS and all six shipped at 12.5, so the rail
 * read a half-step smaller than drawn throughout.
 *
 * `PANE_HEADING_AFTER` is the same heading when something precedes it. The
 * canvas's left column is `flex-direction:column; gap:10px` and those
 * headings carry `margin-top:6px` ON TOP of it, so the drawn distance is 16.
 * Inside a tab's own content there is no column gap here, so the 16 is
 * spelled out — which is what the shipped 14, 16, 18 and 20 were each
 * approximating separately.
 */
const PANE_HEADING: React.CSSProperties = { fontSize: 13, fontWeight: 600 }

/**
 * The drawn mono stack. The canvas writes `'Geist Mono', monospace`;
 * production spells the same stack with the Next font variable in front of
 * it, as the platform sign-in card, the enrolment walk and the session
 * dialog already do. Same font, loaded the way this app loads it.
 */
const MONO = "var(--font-mono), 'Geist Mono', monospace"

const PANE_HEADING_AFTER: React.CSSProperties = {
  ...PANE_HEADING,
  marginTop: 16,
}

const TABS = ["Sections", "Theme", "Settings", "Versions"] as const

/**
 * B144 §G2 — the instant address a school has not been given yet.
 *
 * NO FULL STOP, AND THAT IS THE RULING. §G2 lists four strings and punctuates
 * them inconsistently: "No description yet." and "No message set yet." take a
 * stop, "No address yet" and this one do not. Reproduced as drawn rather than
 * normalised — §G2 names each string on its own, so the difference is Design's
 * to withdraw.
 */
export const NO_INSTANT_ADDRESS = "No instant address yet"

type TabName = (typeof TABS)[number]

/**
 * THE DRAWN DIALOG CHROME — `:125-135`, one shape the canvas uses twice.
 *
 * The canvas has a SINGLE confirm dialog. `cf` (:227 for publish, :206 for a
 * list item) is one object shape — title, body, optional marked items, an
 * optional OK whose ground comes from `cf.okBg` — rendered by one element at
 * :126. The publish confirm and the list-item remove confirm are that element
 * with different copy.
 *
 * What shipped gave the publish dialog geometry of its own: `PANEL` at 520px
 * wide, with the card's 1px border, radius 10 and `--shadow-card`, over a
 * `rgba(0,0,0,0.38)` scrim at z-index 60. The drawing is a borderless
 * `--surface-solid` panel at `max-width:440px`, radius 18, `--shadow-pop`,
 * over `rgba(10,14,20,.42)` at z-index 90 — and its two buttons are not this
 * file's `Btn` (radius 8, padding 7/13, weight 600, a border on the solid
 * one) but radius 10 at padding 9/14, the OK at weight 500 with no border.
 *
 * So the chrome is lifted ONCE, here, rather than a second treatment arriving
 * beside the first the moment the remove confirm ships.
 *
 * `role="alertdialog"` and `aria-modal` are the drawn attributes (:126) and
 * were both absent. They are what tells a screen reader this is a decision
 * blocking the surface behind it, rather than a region that happens to be on
 * top.
 */
function SiteDialog({
  title,
  body,
  children,
  confirm,
  onCancel,
}: {
  title: string
  body: React.ReactNode
  children?: React.ReactNode
  /** `cf.okOn` (:133) — null when the dialog offers Cancel and nothing else. */
  confirm: {
    label: string
    /** `cf.okBg` — the ground the drawing decides, per dialog. */
    tone: string
    disabled?: boolean
    onPress: () => void
  } | null
  onCancel: () => void
}) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 90,
        background: "rgba(10,14,20,.42)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="wb-t"
        style={{
          width: "100%",
          maxWidth: 440,
          background: "var(--surface-solid)",
          color: "var(--txt)",
          borderRadius: 18,
          boxShadow: "var(--shadow-pop)",
          padding: "20px 22px 18px",
        }}
      >
        <div
          id="wb-t"
          style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.35 }}
        >
          {title}
        </div>

        <div
          style={{
            fontSize: 13,
            color: "var(--txt2)",
            marginTop: 6,
            lineHeight: 1.55,
          }}
        >
          {body}
        </div>

        {children}

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 8,
            marginTop: 18,
          }}
        >
          <button
            type="button"
            onClick={onCancel}
            style={{
              fontSize: 13,
              color: "var(--txt2)",
              background: "transparent",
              border: "1px solid var(--line-strong)",
              borderRadius: 10,
              padding: "9px 14px",
              cursor: "pointer",
            }}
          >
            Cancel
          </button>

          {confirm && (
            <button
              type="button"
              onClick={confirm.onPress}
              disabled={confirm.disabled}
              style={{
                fontSize: 13,
                fontWeight: 500,
                color: "#fff",
                background: confirm.tone,
                border: "none",
                borderRadius: 10,
                padding: "9px 14px",
                cursor: confirm.disabled ? "not-allowed" : "pointer",
                opacity: confirm.disabled ? 0.55 : 1,
              }}
            >
              {confirm.label}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * The publish dialog — B113.1's confirm shape, with the SERVER's checklist.
 *
 * Blockers and warnings both come from `site.checklist`, which
 * `SitePublishChecklist` computes. The client does not recompute them: a
 * second implementation would be a second authority on whether a school's site
 * may go live, and the two would eventually disagree about a list below its
 * minimum. Publish is disabled while any `block` stands; warnings are shown
 * and do not stop it.
 */
function PublishDialog({
  site,
  busy,
  onCancel,
  onConfirm,
}: {
  site: Site
  busy: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  const blockers = site.checklist.filter((c) => c.level === "block")
  const warnings = site.checklist.filter((c) => c.level === "warn")

  /*
    THE DRAWN DIALOG — `cf` at :227, rendered at :126-134.

    IT IS TWO DIALOGS IN ONE, and the shipped title was neither: it read
    "Publish this website" whether or not the site could be published. The
    drawn title names the COUNT when something blocks, so an operator knows
    what the dialog is for before reading a list.

    ONE MARKED LIST, NOT TWO HEADED SECTIONS. "MUST BE FIXED FIRST" and
    "WORTH KNOWING" were both authored; :227 draws a single `items` list with
    a marker per row — `✕` in `var(--neg)` for a blocker, `!` in
    `var(--warn)` for a note — at weight 700 beside text in `var(--txt2)`.

    And the clear body names the ADDRESS and says "straight away", which is
    the fact being decided on. What shipped talked about the version instead.
  */
  return (
    <SiteDialog
      title={publishTitle(blockers.length, site.liveVersion)}
      body={publishBody(
        blockers.length,
        warnings.length,
        liveHost(
          site.domain.instant.host,
          site.domain.custom?.host ?? null,
          site.domain.custom?.status ?? null
        )
      )}
      onCancel={onCancel}
      /*
        ABSENT WHEN BLOCKED, not disabled — `okOn: !blk.length` (:227) puts the
        button behind an `sc-if`, so a blocked dialog has Cancel and nothing
        else. What shipped rendered it disabled with a `title` tooltip:
        invisible to a keyboard, and an offer of a press that cannot succeed.
      */
      confirm={
        publishOffered(blockers.length)
          ? {
              label: busy ? "Publishing…" : "Publish",
              tone: "var(--accent)",
              disabled: busy,
              onPress: onConfirm,
            }
          : null
      }
    >
      {site.checklist.map((item) => {
        const marker = checklistMarker(item.level)

        return (
          <div
            key={item.text}
            style={{
              display: "flex",
              gap: 8,
              fontSize: 12.5,
              lineHeight: 1.5,
              marginTop: 8,
            }}
          >
            <span style={{ color: marker.tone, fontWeight: 700 }}>
              {marker.mark}
            </span>
            <span style={{ color: "var(--txt2)" }}>{item.text}</span>
          </div>
        )
      })}
    </SiteDialog>
  )
}
function Btn({
  children,
  onClick,
  disabled,
  kind = "solid",
  title,
  tone,
}: {
  children: React.ReactNode
  onClick?: () => void
  disabled?: boolean
  kind?: "solid" | "quiet"
  title?: string
  /** `pubBg` (:177) — a solid button whose ground the drawing decides. */
  tone?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      style={{
        fontSize: 13,
        fontWeight: 600,
        padding: "7px 13px",
        borderRadius: 8,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.55 : 1,
        border:
          kind === "solid"
            ? "1px solid var(--accent-brd)"
            : "1px solid var(--line-strong)",
        background:
          kind === "solid" ? (tone ?? "var(--accent)") : "transparent",
        color: kind === "solid" ? "#fff" : "var(--txt2)",
      }}
    >
      {children}
    </button>
  )
}

/**
 * THE CANVAS HAS TWO FIELD RENDERERS, and this file had one.
 *
 * `:61-66` draws a section's own fields; `:73-79` draws the fields inside a
 * list row. They share `fieldVM` — the same values, the same handlers — and
 * nothing else: every size differs, and the row's inputs sit on `--card`
 * because the row itself is already on `--panel`, where a `--panel` input
 * would have no edge of its own.
 *
 * One table rather than two copies of the markup, so a value can be read
 * against the drawing without reading past the JSX around it.
 *
 * TWO, AND ONLY TWO. A third entry sat here called `settings`, holding the
 * Settings pane's shipped numbers unchanged while the inspector's were
 * lifted. It was nobody's drawing — `:99` gives a contact row the SECTION
 * scale value for value, and `:102` gives a social row a layout rather than
 * a scale, with its label beside the input. One renderer trying to be both
 * treatments matched neither, so it is gone and each pane uses what it is
 * drawn as.
 */
type FieldScale = "section" | "row"

const FIELD_SCALES: Record<
  FieldScale,
  {
    label: { fontSize: number; marginBottom: number }
    input: {
      fontSize: number
      padding: string
      borderRadius: number
      background: string
    }
    /** `rows` on the textarea — 3 in a section, 2 in a row. */
    textRows: number
    photo: { gap: number; width: number; height: number; borderRadius: number }
    upload: {
      fontSize: number
      padding: string
      borderRadius: number
      background: string
    }
    icon: { gap: number; borderRadius: number; glyph: number }
  }
> = {
  section: {
    label: { fontSize: 12, marginBottom: 5 },
    input: {
      fontSize: 13,
      padding: "8px 10px",
      borderRadius: 9,
      background: "var(--panel)",
    },
    textRows: 3,
    photo: { gap: 10, width: 84, height: 56, borderRadius: 8 },
    upload: {
      fontSize: 12.5,
      padding: "7px 11px",
      borderRadius: 9,
      background: "transparent",
    },
    icon: { gap: 4, borderRadius: 8, glyph: 18 },
  },
  row: {
    label: { fontSize: 11.5, marginBottom: 4 },
    input: {
      fontSize: 12.5,
      padding: "7px 9px",
      borderRadius: 8,
      background: "var(--card)",
    },
    textRows: 2,
    photo: { gap: 8, width: 64, height: 42, borderRadius: 7 },
    upload: {
      fontSize: 12,
      padding: "6px 10px",
      borderRadius: 8,
      background: "var(--card)",
    },
    icon: { gap: 3, borderRadius: 7, glyph: 16 },
  },
}

function Field({
  label,
  scale,
  children,
}: {
  label: string
  scale: FieldScale
  children: React.ReactNode
}) {
  const size = FIELD_SCALES[scale].label

  return (
    <label
      style={{
        display: "block",
        // A section's fields are spaced by the inspector panel's own
        // `gap:10px` (:40); inside a row the body supplies `gap:8` (:73), so
        // the field adds nothing there.
        marginTop: scale === "row" ? 0 : 10,
      }}
    >
      <div
        style={{
          fontSize: size.fontSize,
          color: "var(--txt3)",
          marginBottom: size.marginBottom,
        }}
      >
        {label}
      </div>
      {children}
    </label>
  )
}

const fieldInputStyle = (scale: FieldScale): React.CSSProperties => ({
  width: "100%",
  border: "1px solid var(--line-strong)",
  color: "var(--txt)",
  ...FIELD_SCALES[scale].input,
})

function SectionsTab({
  site,
  tenantId,
  readOnly,
  selected,
  onSelect,
}: {
  site: Site
  tenantId: number
  readOnly: boolean
  selected: string | null
  onSelect: (type: string) => void
}) {
  const reorder = useReorderSections(tenantId)
  const setVisibility = useSetSectionVisibility(tenantId)

  const ordered = useMemo(
    () => [...site.sections].sort((a, b) => a.position - b.position),
    [site.sections]
  )

  /** The rows the arrows may move: everything that is neither pinned nor fixed. */
  const movable = ordered.filter((s) => !s.pinned && !s.alwaysOn)

  const move = (type: string, delta: number) => {
    const at = movable.findIndex((s) => s.type === type)
    const to = at + delta

    if (at < 0 || to < 0 || to >= movable.length) return

    const shuffled = [...movable]
    const [row] = shuffled.splice(at, 1)

    shuffled.splice(to, 0, row)

    /*
     * The full sequence, with the fixed rows back in their own places: the
     * server is sent an order, so anything left out of it is an order that
     * does not mention a section it holds.
     */
    const fixedFirst = ordered.filter((s) => s.pinned || s.alwaysOn)
    const header = fixedFirst.filter((s) => s.type !== "footer")
    const footer = fixedFirst.filter((s) => s.type === "footer")

    reorder.mutate([
      ...header.map((s) => s.type),
      ...shuffled.map((s) => s.type),
      ...footer.map((s) => s.type),
    ])
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {ordered.map((section) => {
        const spec = SECTION_TYPES[section.type]
        const canMove = !section.pinned && !section.alwaysOn
        const at = movable.findIndex((s) => s.type === section.type)

        return (
          /*
           * A ROW IS A CONTROL, SO IT ANSWERS A KEYBOARD. `clickable-elements`
           * sweeps the repo for exactly this shape and caught it here: a bare
           * `onClick` on a div is reachable by a mouse and by nothing else.
           *
           * NOT A `<button>`, because the row CONTAINS buttons — the arrows and
           * the show/hide switch — and a button inside a button is invalid and
           * breaks the inner one's activation. So the row takes the role, the
           * tab stop and a key handler answering BOTH Enter and Space, which is
           * what the guard requires of a non-native control.
           */
          <div
            key={section.type}
            role="button"
            tabIndex={0}
            onClick={() => onSelect(section.type)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return

              /*
               * Space scrolls the page by default, and the row is in a list an
               * operator is arrowing through, so the default has to go.
               */
              e.preventDefault()
              onSelect(section.type)
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "9px 11px",
              borderRadius: 8,
              cursor: "pointer",
              border:
                selected === section.type
                  ? "1px solid var(--accent)"
                  : "1px solid var(--line)",
              background:
                selected === section.type
                  ? "var(--accent-soft)"
                  : "var(--card)",
              opacity: section.visible ? 1 : 0.6,
            }}
          >
            {/*
              :48 — A VERTICAL STACK AT THE ROW'S LEFT EDGE, before the label:
              `▲` over `▼` at 10px, gap 2, `padding:1px 3px`. No border and no
              background — the disabled tone is on the GLYPH itself
              (`var(--line-strong)`), not on a button around it.

              What shipped used `↑` / `↓` — different glyphs — as two 24×24
              bordered buttons laid out horizontally on the row's RIGHT, so
              the control that reorders sat where the control that hides sits,
              on the far side of the row from the thing it moves.
            */}
            {canMove && !readOnly && (
              <span
                style={{ display: "flex", flexDirection: "column", gap: 2 }}
              >
                <button
                  type="button"
                  aria-label={`Move ${spec?.label ?? section.type} up`}
                  disabled={at <= 0 || reorder.isPending}
                  onClick={(e) => {
                    e.stopPropagation()
                    move(section.type, -1)
                  }}
                  style={{
                    border: "none",
                    background: "none",
                    padding: "1px 3px",
                    fontSize: 10,
                    lineHeight: 1,
                    cursor: at <= 0 ? "default" : "pointer",
                    color: at <= 0 ? "var(--line-strong)" : "var(--txt3)",
                  }}
                >
                  ▲
                </button>
                <button
                  type="button"
                  aria-label={`Move ${spec?.label ?? section.type} down`}
                  disabled={at >= movable.length - 1 || reorder.isPending}
                  onClick={(e) => {
                    e.stopPropagation()
                    move(section.type, 1)
                  }}
                  style={{
                    border: "none",
                    background: "none",
                    padding: "1px 3px",
                    fontSize: 10,
                    lineHeight: 1,
                    cursor: at >= movable.length - 1 ? "default" : "pointer",
                    color:
                      at >= movable.length - 1
                        ? "var(--line-strong)"
                        : "var(--txt3)",
                  }}
                >
                  ▼
                </button>
              </span>
            )}

            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{ fontSize: 13, fontWeight: 600, color: "var(--txt)" }}
              >
                {spec?.label ?? section.type}
                {isSample(section.data) && (
                  <span
                    /*
                      B173, `Website Builder.dc.html:49`. Every style value is
                      the canvas's: 9.5px, 600, .05em, `--warn` on `--warn-bg`,
                      2px 6px, radius 6.

                      THE GAP IS THE ONE TRANSLATED VALUE. The canvas makes the
                      row a flex line with `gap:6px`; here the label and its
                      sub-line are a stack, and the tag sits beside the label
                      text exactly where ALWAYS ON already does. So the
                      canvas's 6 is spent as a margin rather than a gap — its
                      number, in the mechanism this row already uses, rather
                      than a new one chosen here.

                      `title` IS NOT DECORATION. "SAMPLE" alone says nothing;
                      the attribute is the only place the tag explains itself,
                      which is why the canvas gives it one.
                    */
                    title={SAMPLE_TAG_TITLE}
                    style={{
                      fontSize: 9.5,
                      fontWeight: 600,
                      letterSpacing: ".05em",
                      color: "var(--warn)",
                      background: "var(--warn-bg)",
                      padding: "2px 6px",
                      borderRadius: 6,
                      marginLeft: 6,
                    }}
                  >
                    {SAMPLE_TAG}
                  </span>
                )}
                {section.alwaysOn && (
                  <span
                    /* :50 — a pill on `var(--panel)` at radius 999, with the
                       drawn `title` that says what the words mean. What
                       shipped was bare text: no ground, no radius, no title,
                       so the only explanation of "ALWAYS ON" was itself. */
                    title="Always shown"
                    style={{
                      fontSize: 10,
                      fontWeight: 600,
                      letterSpacing: ".05em",
                      color: "var(--txt3)",
                      background: "var(--panel)",
                      padding: "3px 7px",
                      borderRadius: 999,
                      marginLeft: 7,
                    }}
                  >
                    ALWAYS ON
                  </span>
                )}
              </div>
              <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 1 }}>
                {spec?.sub ?? ""}
              </div>
            </div>

            {!section.alwaysOn && (
              <button
                type="button"
                aria-label={`${section.visible ? "Hide" : "Show"} ${spec?.label ?? section.type}`}
                disabled={readOnly || setVisibility.isPending}
                onClick={(e) => {
                  e.stopPropagation()
                  /*
                    :185 — `act(…, T.label + (s.on ? " hidden" : " shown"))`.
                    The press wrote and said nothing, so switching a section
                    off was indistinguishable from a press that missed: the
                    switch moves either way, and the preview beside it only
                    redraws once the answer lands.

                    `section.visible` IS THE STATE BEFORE THE PRESS, which is
                    what the canvas reads too — a section that was on says
                    "hidden".
                  */
                  const said = visibilitySaid(
                    spec?.label ?? section.type,
                    section.visible
                  )

                  setVisibility.mutate(
                    { type: section.type, visible: !section.visible },
                    { onSuccess: () => toast(said) }
                  )
                }}
                style={{
                  /* :51 — 32×18 with NO border, and the off track is
                     `var(--line-strong)` rather than `var(--panel)`. The
                     shipped 38×22 carried a border the canvas does not draw,
                     which on a panel ground read as a third state. */
                  width: 32,
                  height: 18,
                  flex: "0 0 32px",
                  borderRadius: 999,
                  border: "none",
                  background: section.visible
                    ? "var(--accent)"
                    : "var(--line-strong)",
                  position: "relative",
                  cursor: readOnly ? "not-allowed" : "pointer",
                }}
              >
                <span
                  style={{
                    /* :51/:181 — a 14px knob at `left: 16px` on and `2px`
                       off, inside the 32×18 track above. The shipped 16px
                       knob at 18px sat 2px short of the track's own edge. */
                    position: "absolute",
                    top: 2,
                    left: section.visible ? 16 : 2,
                    width: 14,
                    height: 14,
                    borderRadius: 999,
                    background: "#fff",
                    transition: "left 120ms",
                  }}
                />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}

/**
 * A bare glyph control — `:72`, where the list row's three controls are
 * `<span role="button">`s carrying a tone and nothing else.
 *
 * NOT `IconBtn`, which is a bordered 24×24 cell on `--panel`: inside a row
 * that is ITSELF on `--panel` with a `--line-strong` edge, three of those
 * read as a second row of cards. The drawing gives the glyph the tone and
 * lets the padding be the hit area.
 *
 * A real `<button>` rather than the drawn `<span role="button">`, so the
 * control is in the tab order and the estate's focus ring applies — the one
 * place this file does not reproduce the canvas's element, and for the reason
 * `focus-ring.test.ts` exists.
 */
function Glyph({
  children,
  label,
  size,
  tone,
  onPress,
  disabled,
}: {
  children: React.ReactNode
  label: string
  /** 10 for the arrows, 12 for the remove — `:72`. */
  size: number
  /** `var(--txt3)` for the arrows; `rmC` for the remove. */
  tone: string
  onPress: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation()
        onPress()
      }}
      style={{
        fontSize: size,
        color: tone,
        background: "transparent",
        border: "none",
        padding: "2px 4px",
        lineHeight: 1,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.4 : 1,
      }}
    >
      {children}
    </button>
  )
}

/* =====================================================================
 * THE INSPECTOR
 * ===================================================================== */

/**
 * One section's fields and its list, composed and saved whole.
 *
 * THE WHOLE `data` OBJECT GOES UP. `PUT /site/sections/{type}` replaces the
 * JSON column, so a save that sent only the edited field would delete every
 * other field on that section. The draft below is seeded from the section as
 * read and sent complete.
 *
 * THE LIST'S MIN AND MAX ARE THE CANVAS'S. The server enforces neither on
 * write — `data` is validated as `required|array` and persisted with
 * `json_encode` — and enforces `min` only later, as a publish blocker. So the
 * caps here are what stops an operator writing a list the site cannot render,
 * and the floor is drawn as a reason rather than a silent disabled button.
 */
/** The draft with one list row's field replaced. */
function withRow(
  draft: Record<string, unknown>,
  listKey: string,
  index: number,
  key: string,
  value: unknown
): Record<string, unknown> {
  const next = [...((draft[listKey] as unknown[] | undefined) ?? [])]

  next[index] = { ...(next[index] as Record<string, unknown>), [key]: value }

  return { ...draft, [listKey]: next }
}

/**
 * What the server holds for one list row — the blur guard's other side.
 *
 * An empty row rather than a throw for an index the server has never seen:
 * every way a row appears saves itself, so the only way to be here is a save
 * that was refused, and that reverts the draft anyway.
 */
function storedRow(
  data: Record<string, unknown>,
  listKey: string,
  index: number
): Record<string, unknown> {
  const held = (data[listKey] as unknown[] | undefined) ?? []

  return (held[index] as Record<string, unknown> | undefined) ?? {}
}

/**
 * The selected section's fields.
 *
 * IT IS KEYED ON `section.type` BY ITS CALLER, and the render-phase re-seed
 * block that did the same job is gone — along with the `forType` state and
 * the three `setState` calls it needed.
 *
 * THE BLOCK WAS DEAD CODE, which is worth stating plainly because I first
 * wrote this docblock claiming it had closed a live defect — a photo upload
 * resolving after a selection change and writing into the next section — and
 * then could not make a mutation prove it. The shell renders `current ?
 * <Inspector/> : <SectionsTab/>`, and `onSelect` exists only on the tab that
 * is NOT shown while the inspector is open. So the only route from one
 * section to another passes through "‹ All sections", which unmounts this
 * component: there has never been a render where `section.type` changed
 * under a live instance, and the re-seed never ran.
 *
 * The `key` is kept anyway, for one reason: it makes "this component holds
 * one section's draft" structural rather than a consequence of that
 * exclusivity continuing to hold. The day the preview can select a section —
 * the canvas posts `qvSiteSel` for exactly that — the key is already right
 * and the block would not have been.
 *
 * IT TAKES NO `site`. It used to, for the saved line beside its Save button;
 * the one saved line the canvas draws is the header's, and that one is drawn
 * by the screen.
 */
function Inspector({
  tenantId,
  section,
  readOnly,
  shortName,
}: {
  tenantId: number
  section: SiteSection
  readOnly: boolean
  /** The school's short name — B173's notice names it. */
  shortName: string
}) {
  const spec = SECTION_TYPES[section.type]
  const save = useSaveSection(tenantId)
  const photo = useUploadPhoto(tenantId)

  const [draft, setDraft] = useState<Record<string, unknown>>(() => ({
    ...section.data,
  }))

  /**
   * Which list row is expanded — `S.open`, `:202-203`.
   *
   * ONE AT A TIME. `tog` sets `open` to an index or to `-1`, so opening a
   * second row closes the first; `null` here is that `-1`.
   */
  const [openRow, setOpenRow] = useState<number | null>(null)

  /** The row whose removal is being confirmed — `cf`, `:206`. */
  const [pendingRemove, setPendingRemove] = useState<number | null>(null)

  /**
   * Which photo field is uploading, and the local preview to stand in the
   * slot while it does — B137 §2(c).
   *
   * PER FIELD, because §2(c) says "each upload is independent": a hero's
   * background and a tile's photo can be in flight together, and a single
   * boolean would dim both slots and claim both were busy.
   */
  const [uploading, setUploading] = useState<{
    at: string
    preview: string
  } | null>(null)

  /** The slot's own refusal, per field — §2(c). */
  const [photoRefusal, setPhotoRefusal] = useState<{
    at: string
    said: string
  } | null>(null)

  /**
   * Set by anything that wants the draft saved; cleared by the save it asks
   * for. The write itself happens in the effect below, against the draft as
   * that render drew it.
   *
   * WHY NOT SAVE FROM THE HANDLER: the photo field's setter runs after two
   * waits — the operator choosing a file, then the upload answering — and by
   * then the render that pressed Upload can be several keystrokes old. A
   * handler that read its own render's `draft` would send the section as it
   * looked BEFORE those keystrokes, and the server's answer would draw them
   * away. Asking for the save instead, and letting a functional `setDraft`
   * merge the photo into whatever the draft has become, keeps both.
   */

  if (!spec) {
    return (
      <div style={{ fontSize: 13, color: "var(--txt3)" }}>
        This section has no editor in this build.
      </div>
    )
  }

  const list = spec.list
  const rows =
    (list ? (draft[list.key] as unknown[] | undefined) : undefined) ?? []

  /**
   * Save the section as `after` leaves it, and put the draft back to what the
   * server holds if the write is refused.
   *
   * THE REVERT IS THE CANVAS'S OWN BEHAVIOUR. `act()` (:162) applies a change
   * to the store and re-renders from it, so a change the store refuses is
   * simply not on screen afterwards. Here the draft is a copy and nothing
   * undoes it unless this does — and a control still holding a value the
   * server rejected is the one state worse than refusing it, because the
   * operator walks away believing it saved.
   *
   * NO SENTENCE IS DRAWN HERE. `useSiteWrite` already answers a refused write
   * with the server's own words, and a line beside the control would say it
   * twice. That is where this parts from the Registration Form Builder, whose
   * save hook is silent and whose inspector draws the sentence itself.
   */
  const commit = (after: Record<string, unknown>) =>
    save.mutate(
      /*
       * B173 — ANY WRITE CLEARS THE SAMPLE FLAG, and this is the one place to
       * do it on this side.
       *
       * The canvas clears it in `setD()` and `setItems()`, which are its two
       * writers. Here they are not: a text field does not go through `act()`
       * at all — it writes locally on each keystroke and saves on blur through
       * `leave()`. Both `act()` and `leave()` end here, so clearing here
       * covers typing, pressing, list edits and photos alike; clearing where
       * the canvas clears would have left a rewritten headline saved with the
       * flag still on, and the publish block still firing on a section the
       * operator had just finished replacing.
       *
       * THE DRAFT KEEPS THE FLAG until the server answers. `onError` restores
       * `section.data`, which still has it, so a refused write leaves the tag
       * and the notice exactly where a refused write should leave them.
       */
      { type: section.type, data: withoutSample(after) },
      { onError: () => setDraft({ ...section.data }) }
    )

  /**
   * The canvas's own `act()` (:162), under its own name — change the draft
   * and save the result. Every press that is not typing goes through it.
   *
   * THE DRAFT IS UPDATED FUNCTIONALLY AND THE PAYLOAD IS NOT, deliberately.
   * The photo field's setter runs after two waits — the operator choosing a
   * file, then the upload answering — so `draft` here can be a few keystrokes
   * old by the time it runs. Those keystrokes stay on screen, because the
   * functional update merges the photo into whatever the draft has become,
   * and they save themselves when their own field is left. What this write
   * misses is carrying them EARLY, which costs nothing. A copy of the draft
   * kept outside React to avoid that would be a second source of truth for
   * the one thing on this pane that has to have one.
   */
  const act = (
    change: (d: Record<string, unknown>) => Record<string, unknown>
  ) => {
    setDraft(change)
    commit(change(draft))
  }

  /**
   * A text field has been LEFT. It saves only if it holds something other
   * than what the server holds, so tabbing through an untouched inspector
   * writes nothing at all.
   *
   * `draft` is current here: a keystroke's render is flushed before the
   * browser delivers the blur that follows it.
   */
  const leave = (value: unknown, stored: unknown) => {
    if (textDirty(value, stored)) commit(draft)
  }

  const put = (key: string, value: unknown) =>
    setDraft((d) => ({ ...d, [key]: value }))

  const putRow = (index: number, key: string, value: unknown) =>
    setDraft((d) => withRow(d, list!.key, index, key, value))

  const pickPhoto = (at: string, onPath: (path: string) => void) => {
    const input = document.createElement("input")

    input.type = "file"
    input.accept = "image/png,image/jpeg,image/webp"
    input.onchange = async () => {
      const file = input.files?.[0]

      if (!file) return

      /*
       * THE LOCAL PREVIEW, shown while the bytes are in flight — B137 §2(c).
       * The slot used to hold its hatch throughout, so a 300 KB photo on a
       * slow line looked like a press that had done nothing.
       *
       * An object URL rather than a FileReader data URL: it is synchronous,
       * so the slot changes in the same frame as the press, and it costs one
       * revoke instead of holding the whole file in a string.
       */
      const preview = URL.createObjectURL(file)

      setPhotoRefusal(null)
      setUploading({ at, preview })

      try {
        const stored = await photo.mutateAsync(file)

        /*
         * THE URL, NOT THE PATH. website.js holds a data URL in `img` — a
         * RENDERABLE value — and the preview beside this inspector, plus any
         * public renderer later, can do nothing with a storage path. The
         * server answers both precisely so the caller can choose, and the
         * field's own semantics choose for us.
         *
         * The trade-off, stated: an absolute URL goes stale if the disk
         * moves, where a path would not. `SitePhoto::url()` is the only
         * thing that resolves one, so the path is recoverable from the URL
         * if that day comes — which is the cheaper of the two problems.
         */
        onPath(stored.url)
      } catch (error) {
        /*
         * §2(c) — "the slot clears and shows the server's refusal sentence,
         * or 'That photo didn't upload. Try again.' when the server sends
         * none". `writeFailure` asks the envelope first and falls back to the
         * drawn line, which is that sentence in that order.
         *
         * THE SLOT CLEARS OF THE PREVIEW, not of the field. A photo the
         * field already held is still its value — the upload that failed was
         * a replacement, and losing the old one as well would be a second
         * loss the ruling does not ask for.
         */
        setPhotoRefusal({ at, said: writeFailure(error, PHOTO_UPLOAD_FAILED) })
      } finally {
        URL.revokeObjectURL(preview)
        setUploading(null)
      }
    }
    input.click()
  }

  /**
   * One field, in one of the two drawn scales.
   *
   * `set` writes the draft and nothing else — it is what a keystroke calls,
   * and the write waits for `leave`. `setNow` writes the draft AND saves,
   * which is what a press that is not typing calls: an icon chosen, a photo
   * chosen, a photo removed. `stored` is what the server holds for this
   * field, which is the other side of the blur guard.
   */
  const renderField = (field: {
    key: string
    label: string
    kind: string
    value: unknown
    stored: unknown
    set: (v: unknown) => void
    setNow: (v: unknown) => void
    /** `"section"` for `:61-66`, `"row"` for `:73-79`. */
    scale: FieldScale
  }) => {
    const { key, label, kind, value, stored, set, setNow, scale } = field
    const size = FIELD_SCALES[scale]

    if (kind === "area") {
      return (
        <Field key={key} label={label} scale={scale}>
          <textarea
            rows={size.textRows}
            disabled={readOnly}
            value={String(value ?? "")}
            onChange={(e) => set(e.target.value)}
            onBlur={() => leave(value, stored)}
            style={{
              ...fieldInputStyle(scale),
              resize: "vertical",
              lineHeight: 1.5,
            }}
          />
        </Field>
      )
    }

    if (kind === "img") {
      /*
       * This field's own upload, not any field's — §2(c)'s independence.
       *
       * DEFENSIVE RATHER THAN OBSERVABLE TODAY, and said so rather than
       * chased with a test: no section type in `SECTION_TYPES` has both a
       * section-level and a row-level photo, and one list row is open at a
       * time, so at most ONE photo field is on screen. Dropping `at === key`
       * changes nothing a case could see — an equivalent mutation, not a
       * coverage gap. It earns its place the day a section is drawn with two.
       */
      const busy = uploading !== null && uploading.at === key

      return (
        <Field key={key} label={label} scale={scale}>
          {/*
            THE DRAWN PHOTO FIELD — `:65` and `:77`.

            What shipped printed the stored VALUE as text beside a button
            marked "Choose": a hero's background photo read as
            `https://api…/storage/site-photos/9/f3a1….jpg`, so the one
            question the field exists to answer — which photo is on the
            school's front page — could not be answered from the console at
            all. The drawing answers it with the photo.
          */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: size.photo.gap,
            }}
          >
            <div
              aria-hidden="true"
              style={{
                position: "relative",
                width: size.photo.width,
                height: size.photo.height,
                flex: `0 0 ${size.photo.width}px`,
                borderRadius: size.photo.borderRadius,
                border: "1px solid var(--line-strong)",
                overflow: "hidden",
              }}
            >
              {/*
                `thumb()` (:168) — the photo itself, or a 135° hatch over
                `--panel` when there is none. A hatch reads as "nothing here
                yet" without a sentence, and holds the field's height so the
                row does not jump when a photo arrives.

                WHILE UPLOADING it is the chosen file's LOCAL preview at 50%
                — B137 §2(c). On its own layer, so the dimming applies to the
                picture and not to the word over it.
              */}
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: photoThumb(busy ? uploading.preview : value),
                  opacity: busy ? 0.5 : 1,
                }}
              />
              {busy && (
                <span
                  style={{
                    position: "absolute",
                    inset: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    /*
                      §2(c) GIVES NO SIZE for this word, so it takes the
                      control's own drawn one — the upload button's
                      `upload.fontSize` beside it, which is the nearest thing
                      the canvas does set. Stated rather than silently chosen:
                      if Design means another, this is the number to change.
                    */
                    fontSize: size.upload.fontSize,
                    color: "var(--txt2)",
                  }}
                >
                  {PHOTO_UPLOADING}
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={readOnly || busy}
              onClick={() => pickPhoto(key, (path) => setNow(path))}
              style={{
                fontSize: size.upload.fontSize,
                color: "var(--txt2)",
                background: size.upload.background,
                border: "1px solid var(--line-strong)",
                borderRadius: size.upload.borderRadius,
                padding: size.upload.padding,
                cursor: readOnly ? "not-allowed" : "pointer",
                opacity: readOnly ? 0.55 : 1,
              }}
            >
              {/*
                `upL: val ? "Replace" : "Upload"` (:192). The shipped control
                said "Choose" in both states — on a field that already holds
                a photo, the one word that does not say what the press does
                to it.
              */}
              {busy ? PHOTO_UPLOADING : photoVerb(value)}
            </button>

            {/*
              `rmOn: k === "img" && !!val` (:192) — ABSENT ENTIRELY BEFORE
              THIS. Once a photo was chosen there was no way back to the
              placeholder except choosing another photo.
            */}
            {photoRemovable(kind, value) && !readOnly && !busy && (
              <button
                type="button"
                onClick={() => setNow(null)}
                style={{
                  fontSize: size.upload.fontSize,
                  color: "var(--neg)",
                  background: "transparent",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                }}
              >
                Remove
              </button>
            )}
          </div>

          {/*
            §2(c)'s refusal, in the FIELD rather than in a toast — and that is
            why `useUploadPhoto` no longer raises one: a toast as well would
            say it twice, and the toast is the half that disappears while the
            empty slot stays.

            Its numbers are the estate's own for an inline refusal
            (`FieldInspector`'s `FieldRefusal`: 11.5px `var(--neg)` at
            `margin-top:6` and `line-height:1.5`), because §2(c) words the
            sentence and sets none. `role="alert"` so it is announced where a
            toast would have been.
          */}
          {photoRefusal?.at === key && (
            <div
              role="alert"
              style={{
                fontSize: 11.5,
                color: "var(--neg)",
                marginTop: 6,
                lineHeight: 1.5,
              }}
            >
              {photoRefusal.said}
            </div>
          )}
        </Field>
      )
    }

    if (kind === "icon") {
      return (
        <Field key={key} label={label} scale={scale}>
          {/*
            THE DRAWN PICKER — `:66` and `:79`: an eight-column grid of the
            artwork itself.

            What shipped was a `<select>` of RAW SLUGS, so choosing a tile's
            icon meant reading "square-academic-cap-2" and
            "users-group-rounded" and guessing which drawing each one was.
            All 23 of `ICONS` are already served from this app's own
            `public/site-icons/`, checked name by name against that list, so
            this is a lift rather than an asset import.
          */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(8, 1fr)",
              gap: size.icon.gap,
            }}
          >
            {ICONS.map((icon) => {
              const tone = iconCellTone(icon, value)

              return (
                <button
                  type="button"
                  key={icon}
                  title={icon}
                  aria-label={icon}
                  aria-pressed={icon === value}
                  disabled={readOnly}
                  onClick={() => setNow(icon)}
                  style={{
                    aspectRatio: "1",
                    borderRadius: size.icon.borderRadius,
                    // 1.5px on EVERY cell, transparent when unselected, so
                    // selecting one does not move the grid.
                    border: `1.5px solid ${tone.edge}`,
                    background: tone.ground,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: readOnly ? "not-allowed" : "pointer",
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: size.icon.glyph,
                      height: size.icon.glyph,
                      background: "var(--txt2)",
                      // A MASK, not an `<img>`: the artwork is monochrome
                      // line work and has to take the console's text tone in
                      // both themes.
                      WebkitMaskImage: iconAsset(icon),
                      maskImage: iconAsset(icon),
                    }}
                  />
                </button>
              )
            })}
          </div>
        </Field>
      )
    }

    return (
      <Field key={key} label={label} scale={scale}>
        <input
          type="text"
          disabled={readOnly}
          value={String(value ?? "")}
          onChange={(e) => set(e.target.value)}
          onBlur={() => leave(value, stored)}
          style={fieldInputStyle(scale)}
        />
      </Field>
    )
  }

  return (
    <div>
      <div style={{ fontSize: 14, fontWeight: 650 }}>{spec.label}</div>
      <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>
        {spec.sub}
      </div>

      {/*
        :59, GATED ON `offOn: !cur.on` — ABSENT ENTIRELY BEFORE THIS.

        The inspector gave no sign that the section being edited was switched
        off, so an operator could fill in a hero, save it, look at the preview
        and see nothing — with the explanation one tab away in a list they had
        just left. The sentence also says where to fix it, which is the half a
        bare "hidden" badge would not.
      */}
      {!section.visible && (
        <div
          style={{
            fontSize: 12,
            background: "var(--warn-bg)",
            color: "var(--warn)",
            padding: "8px 10px",
            borderRadius: 9,
            marginTop: 10,
          }}
        >
          Hidden on the site. Switch it on in the section list to show it.
        </div>
      )}

      {/*
        B173's notice — `Website Builder.dc.html:60`, and it sits exactly where
        the canvas puts it: after `:59`'s hidden note, before the fields.

        Its styles are the canvas's: 12px, `--warn` on `--warn-bg`, 8px 10px,
        radius 9, line-height 1.5. The hidden note above it is the same
        treatment minus the line-height, which is why the two read as one
        family rather than two inventions — and a section that is BOTH hidden
        and still sample shows both, which is honest: they are different facts
        and the second one stops blocking publish only because of the first.

        READ OFF THE SECTION, NOT THE DRAFT. The draft is cleared optimistically
        the moment a field is committed, and the server's answer is what decides
        whether the flag is really gone — so this follows the saved section and
        disappears when the write lands, not when the key is pressed.
      */}
      {isSample(section.data) && (
        <div
          style={{
            fontSize: 12,
            background: "var(--warn-bg)",
            color: "var(--warn)",
            padding: "8px 10px",
            borderRadius: 9,
            lineHeight: 1.5,
            marginTop: 10,
          }}
        >
          {sampleNotice(shortName)}
        </div>
      )}

      {spec.fields.map((field) =>
        renderField({
          key: field.key,
          label: field.label,
          kind: field.kind,
          value: draft[field.key],
          stored: section.data[field.key],
          set: (v) => put(field.key, v),
          setNow: (v) => act((d) => ({ ...d, [field.key]: v })),
          scale: "section",
        })
      )}

      {list && (
        <div
          style={{
            marginTop: 6,
            paddingTop: 10,
            borderTop: "1px solid var(--line)",
          }}
        >
          {/*
            THE HEADER ROW — `:69`. Label, count and the add control on ONE
            line, the control pushed right by `margin-left:auto`.

            What shipped put the count at the far right of a
            `space-between` row and the add control on a line of its own
            BELOW every row, so on a seven-item menu the way to add an
            eighth was off the bottom of the list.
          */}
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>{list.label}</div>
            <span style={{ fontSize: 11.5, color: "var(--txt4)" }}>
              {listCount(rows.length, list.max)}
            </span>

            {/*
              TINTED AT THE CAP, NOT DISABLED — `addC` (:200) and `add`
              (:201). The press is accepted and answered with the cap
              sentence. What shipped disabled the button and hung that
              sentence in a `title` tooltip: a keyboard user never reads it,
              and a pointer user has to hover a dead control to find out
              why it is dead.
            */}
            <button
              type="button"
              disabled={readOnly}
              onClick={() => {
                if (rows.length >= list.max) {
                  toast(listCapRefusal(list.label, list.max))

                  return
                }

                act((d) => ({
                  ...d,
                  [list.key]: [
                    ...((d[list.key] as unknown[]) ?? []),
                    seedListRow(list.fields, ICONS),
                  ],
                }))

                // `setState({ open: arr.length })` — the new row opens
                // itself, so the operator is typing into it rather than
                // hunting for which of eight collapsed rows just appeared.
                setOpenRow(rows.length)
              }}
              style={{
                marginLeft: "auto",
                fontSize: 12,
                fontWeight: 500,
                color: addTone(rows.length, list.max),
                background: "transparent",
                border: "1px solid var(--line-strong)",
                borderRadius: 8,
                padding: "5px 10px",
                cursor: readOnly ? "not-allowed" : "pointer",
                opacity: readOnly ? 0.55 : 1,
              }}
            >
              + Add
            </button>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              marginTop: 8,
            }}
          >
            {rows.map((row, index) => {
              const cells = row as Record<string, unknown>
              const first = cells[list.fields[0].key]
              const open = openRow === index

              return (
                <div
                  key={index}
                  style={{
                    border: "1px solid var(--line-strong)",
                    borderRadius: 11,
                    background: "var(--panel)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "8px 10px",
                    }}
                  >
                    {/*
                      THE ROW IS NAMED BY ITS OWN FIRST FIELD and collapses
                      — `title`, `caret` and `tog` at :202-203. What shipped
                      numbered the rows `1`, `2`, `3` and left every field
                      open beneath each one, so a seven-item menu was a wall
                      of inputs with nothing to scan.
                    */}
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() =>
                        setOpenRow((current) =>
                          current === index ? null : index
                        )
                      }
                      style={{
                        flex: 1,
                        minWidth: 0,
                        textAlign: "left",
                        background: "transparent",
                        border: "none",
                        padding: 0,
                        fontSize: 12.5,
                        fontWeight: 500,
                        color: "var(--txt)",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        cursor: "pointer",
                      }}
                    >
                      {open ? "▾" : "▸"} {listRowTitle(first)}
                    </button>

                    {/*
                      THE DRAWN GLYPHS — :72. Bare ▲ ▼ ✕ at 10px/10px/12px
                      in `padding:2px 4px` with no border, in place of three
                      bordered 24×24 `IconBtn`s carrying ↑ ↓ ×.

                      `up` and `down` (:204-205) are SILENT NO-OPS at the
                      ends — `if (i === 0) return` — not disabled controls,
                      and they carry the open row with the item they move.
                    */}
                    <Glyph
                      label={`Move ${list.label} ${index + 1} up`}
                      size={10}
                      tone="var(--txt3)"
                      disabled={readOnly}
                      onPress={() => {
                        if (index === 0) return

                        act((d) => {
                          const next = [...((d[list.key] as unknown[]) ?? [])]
                          const held = next[index]

                          next[index] = next[index - 1]
                          next[index - 1] = held

                          return { ...d, [list.key]: next }
                        })

                        setOpenRow(index - 1)
                      }}
                    >
                      ▲
                    </Glyph>

                    <Glyph
                      label={`Move ${list.label} ${index + 1} down`}
                      size={10}
                      tone="var(--txt3)"
                      disabled={readOnly}
                      onPress={() => {
                        if (index >= rows.length - 1) return

                        act((d) => {
                          const next = [...((d[list.key] as unknown[]) ?? [])]
                          const held = next[index]

                          next[index] = next[index + 1]
                          next[index + 1] = held

                          return { ...d, [list.key]: next }
                        })

                        setOpenRow(index + 1)
                      }}
                    >
                      ▼
                    </Glyph>

                    {/*
                      TINTED AT THE FLOOR, NOT DISABLED — `rmC` (:202) and
                      `rm` (:206), on the add control's rule. Above the
                      floor the press opens a CONFIRM: what shipped removed
                      the row on a single click with nothing to undo it, on
                      a surface whose every other destructive press asks.
                    */}
                    <Glyph
                      label={`Remove ${list.label} ${index + 1}`}
                      size={12}
                      tone={removeTone(rows.length, list.min)}
                      disabled={readOnly}
                      onPress={() => {
                        if (rows.length <= list.min) {
                          toast(listFloorRefusal(spec.label, list.min))

                          return
                        }

                        setPendingRemove(index)
                      }}
                    >
                      ✕
                    </Glyph>
                  </div>

                  {open && (
                    <div
                      style={{
                        padding: "2px 10px 10px",
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      {list.fields.map((field) =>
                        renderField({
                          key: `${index}-${field.key}`,
                          label: field.label,
                          kind: field.kind,
                          value: cells[field.key],
                          stored: storedRow(section.data, list.key, index)[
                            field.key
                          ],
                          set: (v) => putRow(index, field.key, v),
                          setNow: (v) =>
                            act((d) =>
                              withRow(d, list.key, index, field.key, v)
                            ),
                          scale: "row",
                        })
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {pendingRemove !== null && rows[pendingRemove] !== undefined && (
            <SiteDialog
              title={removeItemConfirm(
                (rows[pendingRemove] as Record<string, unknown>)[
                  list.fields[0].key
                ]
              )}
              body={REMOVE_ITEM_BODY}
              onCancel={() => setPendingRemove(null)}
              confirm={{
                label: REMOVE_ITEM_VERB,
                tone: "var(--neg)",
                onPress: () => {
                  const going = pendingRemove

                  act((d) => ({
                    ...d,
                    [list.key]: ((d[list.key] as unknown[]) ?? []).filter(
                      (_, i) => i !== going
                    ),
                  }))

                  setOpenRow(null)
                  setPendingRemove(null)
                },
              }}
            />
          )}
        </div>
      )}

      {/*
        NO SAVE BUTTON HERE, AND NO SAVED LINE BESIDE ONE — the canvas has
        neither. Every field's `onChange` calls `act()` (:162), and the
        header's `savedLine` (:32) is the whole of the feedback, which is
        already drawn.

        What stood here was a "Save section" button and a second "Draft
        saved" line. The pair was pinned by a guard that said so, because
        taking the line away first would have left a Save button with no
        feedback — a worse state than either. Both go now, together, and
        `../autosave` holds the rule that replaces them.
      */}
    </div>
  )
}

/* =====================================================================
 * THEME / SETTINGS / VERSIONS
 * ===================================================================== */

/**
 * The eight palettes and the logo.
 *
 * THE CHOICES COME FROM THE WIRE. `site.themes` is the server's list, and the
 * swatch hexes come from the ported registry — so a theme the server adds
 * appears here with a fallback name rather than vanishing, and a theme the
 * server drops stops being offered without a frontend change.
 */
function ThemeTab({
  site,
  tenantId,
  readOnly,
}: {
  site: Site
  tenantId: number
  readOnly: boolean
}) {
  const saveSettings = useSaveSettings(tenantId)
  const uploadLogo = useUploadLogo(tenantId)
  const removeLogo = useRemoveLogo(tenantId)

  const pickLogo = () => {
    const input = document.createElement("input")

    input.type = "file"
    // PNG or JPG per B114. SVG is refused server-side, by name.
    input.accept = "image/png,image/jpeg"
    input.onchange = () => {
      const file = input.files?.[0]

      // :212 — a flat "Logo updated", said for a replacement as well as a
      // first upload, because the canvas says the same for both.
      if (file) {
        uploadLogo.mutate(file, { onSuccess: () => toast(LOGO_UPDATED) })
      }
    }
    input.click()
  }

  /*
   * The school's CURRENT theme, which two things on this pane read: the
   * template card's thumbnail and the empty logo plate's short name. Named
   * `inUse` rather than `theme` because the palette grid below binds its own
   * `theme` per card, and a shadowed name there would be the kind of thing
   * that reads correctly and is wrong.
   */
  const inUse = themeById(site.theme)
  const sub = templateSub(site.template)

  return (
    <div>
      {/*
        :87-88 — THE TEMPLATE CARD, ABSENT ENTIRELY BEFORE THIS. The pane
        opened straight on "Colour theme", so which template a school's site
        was built from — and therefore what pages it has at all — was not
        readable from the console.

        IT IS INFORMATIONAL AND THAT IS NOT AN OVERSIGHT. Campus is the only
        template, the wizard chooses it, and `updateSettings` validates no
        `template` key at all (`TenantSiteService.php:508`) — a template
        cannot be changed after provisioning. So the card SAYS what is in use
        rather than offering a choice, which is why the chip reads "IN USE"
        and nothing on it is pressable.
      */}
      <div style={PANE_HEADING}>Template</div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          border: "1.5px solid var(--accent-brd)",
          background: "var(--accent-soft)",
          borderRadius: 12,
          padding: "10px 12px",
          marginTop: 8,
        }}
      >
        {/*
          The 44×34 thumbnail: the theme's own dark with a 4px bar of its
          accent across 60% of the bottom. A page, at the size a page is
          recognisable at — and it restates the chosen palette, which is why
          it takes `thDark`/`thAcc` rather than tokens.
        */}
        <div
          aria-hidden="true"
          style={{
            width: 44,
            height: 34,
            flex: "0 0 44px",
            borderRadius: 6,
            background: inUse.dark,
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-end",
            padding: 4,
          }}
        >
          <div
            style={{
              height: 4,
              width: "60%",
              background: inUse.accent,
              borderRadius: 2,
            }}
          />
        </div>

        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>
            {templateName(site.template)}
          </div>
          {/*
            The sub-line is ABSENT for a template Design has not named, not
            borrowed from Campus: a wrong list of what a page contains is
            worse than no list.
          */}
          {sub !== null && (
            <div style={{ fontSize: 11.5, color: "var(--txt3)" }}>{sub}</div>
          )}
        </div>

        <span style={{ fontSize: 10, fontWeight: 600, color: "var(--accent)" }}>
          {TEMPLATE_IN_USE}
        </span>
      </div>

      {/* :90 — "Colour theme". "Palette" is not drawn anywhere. */}
      <div style={PANE_HEADING_AFTER}>Colour theme</div>
      <div
        style={{
          display: "grid",
          // :90 — TWO COLUMNS, flatly. `auto-fill` with a 150px floor drew
          // three or four across a wide pane, which turns a strip meant to
          // be compared side by side into a row of thumbnails.
          gridTemplateColumns: "1fr 1fr",
          gap: 8,
          marginTop: 8,
        }}
      >
        {site.themes.map((id) => {
          const theme = themeById(id)
          const known = THEMES.some((t) => t.id === id)
          const picked = site.theme === id

          return (
            <button
              key={id}
              type="button"
              disabled={readOnly || saveSettings.isPending}
              onClick={() =>
                // :211 — `t.name + " theme applied"`. The swatch gains its
                // ring from the answer, which is otherwise the only sign the
                // press did anything.
                saveSettings.mutate(
                  { theme: id },
                  { onSuccess: () => toast(themeApplied(theme.name)) }
                )
              }
              style={{
                textAlign: "left",
                padding: 8,
                borderRadius: 12,
                cursor: readOnly ? "not-allowed" : "pointer",
                // 1.5px ON EVERY CARD. The `2px`/`1px` pair that shipped made
                // the chosen card 1px bigger in every direction, so choosing
                // a palette nudged the grid around it.
                border: `1.5px solid ${themeCardEdge(picked)}`,
                background: "var(--card)",
              }}
            >
              {/*
                ONE CONTINUOUS STRIP OF THREE — `:90`. What shipped drew
                `dark`, `deep`, `accent` and `soft` as four separate 20×20
                squares, each with its own `rgba(0,0,0,0.12)` border, so every
                palette read as four equal colours. The drawing shows the
                PROPORTIONS a page uses: a wide field of the dark, a narrower
                band of the soft, a sliver of the accent.
              */}
              <div
                style={{
                  display: "flex",
                  height: 34,
                  borderRadius: 7,
                  overflow: "hidden",
                }}
              >
                {themeBands(theme).map((band) => (
                  <span
                    key={band.hex}
                    style={{ flex: band.flex, background: band.hex }}
                  />
                ))}
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  marginTop: 6,
                  fontSize: 12.5,
                  fontWeight: themeNameWeight(picked),
                  color: "var(--txt)",
                }}
              >
                {known ? theme.name : id}
                {/*
                  `mark` (:211) — ABSENT ENTIRELY BEFORE THIS. Which palette
                  was in use was readable only from the card's border width,
                  which is also what `readOnly` greys and what the focus ring
                  draws over — so on a keyboard, or for anyone who could not
                  compare two border widths across a grid, the pane did not
                  say which theme the site had.

                  Rendered either way, empty when not picked, so a tick
                  appearing cannot move the name beside it.
                */}
                <span
                  style={{
                    marginLeft: "auto",
                    color: "var(--accent)",
                    fontSize: 12,
                  }}
                >
                  {themeMark(picked)}
                </span>
              </div>
            </button>
          )
        })}
      </div>

      <div style={PANE_HEADING_AFTER}>Logo</div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginTop: 8,
        }}
      >
        {/*
          THE DRAWN PLATE — `:93`.

          What shipped printed the stored PATH as text:
          `site-logos/11/f3a1….png`, beside a button marked "Upload". So the
          one question this control exists to answer — which crest is on the
          school's site — could not be answered from the console at all, and
          an operator checking a replacement had a changed hash to compare.
          The same defect the inspector's photo field had, in the same words.

          A WHITE PLATE, NOT A TRANSPARENT ONE. `background:#fff` is drawn
          and is not a theme token: a crest is artwork made for paper and for
          the site's own white header, and in the console's dark theme a
          transparent PNG's dark linework would vanish into the panel. It is
          the one hard-coded colour on this pane, drawn deliberately.
        */}
        <div
          style={{
            width: 96,
            height: 56,
            flex: "0 0 96px",
            borderRadius: 10,
            border: "1px solid var(--line-strong)",
            background: "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          {site.logoUrl === null ? (
            /*
              `logoOff` (:93) — the SHORT NAME at 18px/800 in the theme's own
              dark, which is what the published site shows in the logo's
              place. The sentence that stood here said so in words ("No logo
              — the school's short name is shown in its place.") where the
              drawing simply shows it.
            */
            <span
              style={{
                fontSize: 18,
                fontWeight: 800,
                color: inUse.dark,
              }}
            >
              {site.shortName}
            </span>
          ) : (
            <div
              aria-label="The school's logo"
              role="img"
              style={{
                width: 86,
                height: 46,
                background: logoPlate(site.logoUrl),
              }}
            />
          )}
        </div>
        <Btn
          kind="quiet"
          disabled={readOnly || uploadLogo.isPending}
          onClick={pickLogo}
        >
          {/*
            `logoUpL` (:211) is "Upload logo" before there is one — not the
            bare "Upload" that shipped. This pane has a SECOND upload control
            on it, the inspector's photo field, whose own drawn verb is the
            bare word; the short one here said nothing about which of the two
            was about to happen.
          */}
          {uploadLogo.isPending ? "Uploading…" : logoVerb(site.logoUrl)}
        </Btn>
        {site.logoUrl !== null && (
          <Btn
            kind="quiet"
            disabled={readOnly || removeLogo.isPending}
            onClick={() =>
              // :213.
              removeLogo.mutate(undefined, {
                onSuccess: () => toast(LOGO_REMOVED),
              })
            }
          >
            Remove
          </Btn>
        )}
      </div>
      <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 6 }}>
        PNG or JPG, up to 300 KB.
      </div>
    </div>
  )
}

function SettingsTab({
  site,
  tenantId,
  readOnly,
}: {
  site: Site
  tenantId: number
  readOnly: boolean
}) {
  const saveSettings = useSaveSettings(tenantId)

  const [contact, setContact] = useState<Record<string, string>>(() => ({
    phone: site.contact.phone ?? "",
    email: site.contact.email ?? "",
    address: site.contact.address ?? "",
  }))
  const [socials, setSocials] = useState<Record<string, string>>(() => ({
    ...site.socials,
  }))

  /**
   * One detail, saved on its own when its field is left.
   *
   * THE PUT IS A PATCH. `updateSettings` validates every key `sometimes` and
   * fills only the columns the body carries (`TenantSiteService.php:522`), so
   * a field saves itself and cannot carry a neighbour it has no business
   * writing. A refused write puts that one control back to what the server
   * holds; the sentence is the hook's, as everywhere else on this screen.
   */
  const commit = (patch: SiteSettingsPayload, revert: () => void) =>
    saveSettings.mutate(patch, { onError: revert })

  return (
    <div>
      {/* :98 — "Contact details". */}
      <div style={PANE_HEADING}>Contact details</div>
      {/*
        THE SAME TREATMENT AS THE INSPECTOR'S FIELDS, which is what `:99`
        draws: `background:var(--panel); border-radius:9px; padding:8px 10px;
        font-size:13px` under a `12px` label with `margin-bottom:5px` — value
        for value the `section` scale. The pane had a `settings` scale of its
        own carrying 7/9 at radius 7, which was nobody's drawing; it is gone,
        and `FIELD_SCALES` holds the two the canvas actually has.
      */}
      {CONTACT_ROWS.map(([key, label, placeholder]) => (
        <Field key={key} label={label} scale="section">
          <input
            type="text"
            disabled={readOnly}
            placeholder={placeholder}
            value={contact[key] ?? ""}
            onChange={(e) =>
              setContact((c) => ({ ...c, [key]: e.target.value }))
            }
            onBlur={() => {
              const of = key as keyof SiteContact
              const stored = site.contact[of]
              const next = trimmedOrNull(contact[key] ?? "")

              if (next === stored) return

              const patch: SiteSettingsPayload = {}

              patch[of] = next

              commit(patch, () =>
                setContact((c) => ({ ...c, [key]: stored ?? "" }))
              )
            }}
            style={fieldInputStyle("section")}
          />
        </Field>
      ))}

      <div style={PANE_HEADING_AFTER}>Social links</div>
      {/*
        THE DRAWN LABELS, not the wire keys. `socF` (:216) pairs each key with
        its own capitalisation — Facebook · Instagram · LinkedIn · X — and the
        shipped rows printed the raw lower-case key, so an operator read
        "linkedin" and "x".

        AND THE DRAWN FOUR, not the keys the wire happens to carry. The rows
        came from `Object.keys(site.socials)`, which the server does not
        promise: it drops an empty link rather than storing it
        (`TenantSiteService.php:535`), so a school with four links that
        cleared one answered with three, and the fourth row left the pane.
        Behind a Save button that happened on the press. On blur it would
        happen mid-edit, taking the row out from under the cursor — which is
        why the undrawn derivation goes with this slice rather than its own.

        The sentence that stood above these rows ("An empty link is hidden on
        the site.") is drawn nowhere. :100 puts the heading straight against
        the rows, and each row's own placeholder already says it.
      */}
      {/*
        AND A ROW OF ITS OWN, not a stacked field. `:102` puts a 76px label
        BESIDE its input rather than above it, and the input is 12.5px at
        `padding:7px 9px` — a tighter row than a contact detail, because four
        of them sit together and none needs a line to itself.

        This is why the pane's old `settings` scale existed at all: it was
        one renderer trying to be both treatments, and it matched neither.
      */}
      {SOCIAL_NETWORKS.map((network) => (
        <label
          key={network}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginTop: 10,
          }}
        >
          <span style={{ width: 76, fontSize: 12, color: "var(--txt3)" }}>
            {SOCIAL_LABELS[network] ?? network}
          </span>
          <input
            type="text"
            disabled={readOnly}
            placeholder={SOCIAL_PLACEHOLDER}
            value={socials[network] ?? ""}
            onChange={(e) =>
              setSocials((s) => ({ ...s, [network]: e.target.value }))
            }
            onBlur={() => {
              const stored = site.socials[network] ?? ""

              if (socialStored(socials[network] ?? "") === stored) return

              /*
                THE WHOLE RECORD, not this one link. `updateSettings` REPLACES
                `socials` with what the body carries — it is one JSON column —
                so a patch of one key would clear the other three.
              */
              commit({ socials }, () =>
                setSocials((s) => ({ ...s, [network]: stored }))
              )
            }}
            style={{
              ...fieldInputStyle("section"),
              flex: 1,
              minWidth: 0,
              width: "auto",
              fontSize: 12.5,
              padding: "7px 9px",
            }}
          />
        </label>
      ))}

      {/*
        NO "Save settings" BUTTON — :99 and :102 give every field's `onChange`
        a direct `act()` and the canvas draws no Save control on this pane
        either. What it replaced also sent all four values on every press, so
        a refused phone number took the email with it.
      */}

      {/*
        THE ADDRESS, READ-ONLY, AND STILL READ-ONLY DELIBERATELY.

        `:105` draws an editable custom-domain field with a status pill, a
        validation sentence, a CNAME instruction block and a "Check
        connection" press. None of it is built, and that is not an omission
        to be closed here: `DEFERRED_BACKLOG.md:2354` holds the endpoint it
        needs — "an endpoint to ADD a domain after provisioning (rows are
        created only in `TenantProvisioningService` today), and the
        promote-to-primary flip when a domain reaches LIVE" — as OWED, with
        the verification flow the provisioner itself admits is missing.
        Drawing the field now would offer a write the API answers with a 404.

        So this block keeps to what the server can answer: the instant host,
        the drawn sentence about it, and a served custom domain's status in
        the drawn words.
      */}
      <div style={PANE_HEADING_AFTER}>Address</div>
      {site.domain.instant.host === null ? (
        <div style={{ fontSize: 13, color: "var(--txt2)", marginTop: 6 }}>
          {/*
            B144 §G2 — "No instant address yet", drawn WITHOUT a full stop
            while its three siblings in the same list take one ("No
            description yet." · "No message set yet."). The mixed punctuation
            is reproduced as ruled rather than tidied: §G2 lists each string
            separately, so the difference is Design's to withdraw, not ours to
            normalise.
          */}
          {NO_INSTANT_ADDRESS}
        </div>
      ) : (
        /*
          `:104` — THE SENTENCE, not the bare host. What shipped printed the
          instant host on a line of its own, which answers "what is the
          address" and none of: that it is ALWAYS available, so a custom
          domain is an addition rather than a replacement and nothing breaks
          while DNS is pending; that *Apply now* lands on `/register` under
          the same host; and that *Student login* goes to the LMS rather than
          anywhere on this site.

          Rendered in parts because the host and the path are drawn in Geist
          Mono inside it. `addressNote()` is the same sentence as one string,
          and a rendered case reads this block's own text back against it —
          which is what keeps the parts and the sentence one thing.
        */
        <div
          style={{
            fontSize: 12,
            color: "var(--txt2)",
            background: "var(--panel)",
            borderRadius: 10,
            padding: "10px 12px",
            lineHeight: 1.55,
            marginTop: 10,
          }}
        >
          Always available at{" "}
          <span style={{ fontFamily: MONO, color: "var(--txt)" }}>
            {site.domain.instant.host}
          </span>
          . Apply now opens{" "}
          <span style={{ fontFamily: MONO }}>{REGISTER_PATH}</span> on the same
          address; Student login opens the LMS.
        </div>
      )}
      {/*
        THE DRAWN WORDS, not the wire constant. `TenantSiteService` declares
        `DOMAIN_WAITING = 'WAITING_FOR_DNS'`, so an operator was reading an
        underscore. :218 draws four labels, all spaced, each with its own tone
        — NONE · WAITING FOR DNS · CONNECTED · INVALID.
      */}
      {site.domain.custom && (
        <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 6 }}>
          {site.domain.custom.host} —{" "}
          <span style={{ color: domainTone(site.domain.custom.status) }}>
            {domainLabel(site.domain.custom.status)}
          </span>
        </div>
      )}
    </div>
  )
}

function VersionsTab({
  site,
  tenantId,
  readOnly,
}: {
  site: Site
  tenantId: number
  readOnly: boolean
}) {
  const copy = useCopyVersionToDraft(tenantId)
  const [confirming, setConfirming] = useState<number | null>(null)

  if (site.versions.length === 0) {
    return (
      <div
        style={{
          fontSize: 12.5,
          color: "var(--txt3)",
          padding: "10px 4px",
          lineHeight: 1.5,
        }}
      >
        {/*
          :111, AND IT WAS NOT VERBATIM — it rendered
          "…until you publish the first version is published."

          The earlier correction moved the subject back from "the public site"
          to "the site" and undid the passive, but left "is published." behind
          as residue of the clause it replaced. The comment here claimed
          verbatim and the guard in `drawn.test.ts` claimed "subject and all",
          and both were green: the assertion is a PREFIX of the source that
          stops at "publish the", the last token of the first JSX line, one
          word before the residue on the second. A prefix match against
          comment-stripped source cannot see across a JSX line break, so the
          sentence an operator read could not redden anything.

          The geometry was never lifted either: 13px for the drawn 12.5, and
          `padding:10px 4px` and `line-height:1.5` both absent.
        */}
        Nothing published yet. The site isn&apos;t live until you publish the
        first version.
      </div>
    )
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {site.versions.map((version) => (
        /*
          :112 — A RULED LIST, NOT A STACK OF CARDS.

          Each version is a row with a `1px solid var(--line)` rule under it
          and `padding:10px 4px` — no panel, no ground, no radius. What
          shipped gave every row the `PANEL` card with its own padding and
          radius, so a school with six published versions read as six objects
          to act on rather than as a history to scan. The rule is the drawing
          and it is also the lighter thing to read down.
        */
        <div
          key={version.version}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 4px",
            /*
              LONGHANDS, not the `borderBottom` shorthand, and the reason is
              testability rather than style: happy-dom splits a border whose
              colour is a custom property and DROPS the shorthand, so
              `border-bottom-width` comes back as `var(--line)` and the drawn
              1px cannot be read at all. Written this way the value renders
              identically and a case can guard it. The same quirk cost two
              other cases on this pane; where a border takes a token, spell
              it out.
            */
            borderBottomWidth: 1,
            borderBottomStyle: "solid",
            borderBottomColor: "var(--line)",
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {/* :112 draws a lower-case `v` with no space — `v3`, not
                  `Version 3`. */}
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                v{version.version}
              </span>

              {/*
                THE LIVE PILL, which had no pill. :112 draws it as the header
                pill's smaller sibling — 9px of tracked mono on
                `var(--accent-soft)` at `padding:2px 7px` and radius 999 —
                and what shipped was a bare 10.5px/700 word in the accent
                with no ground at all. On a row whose version number is also
                accent-adjacent and bold, a bolder word beside it reads as
                part of the number rather than as a state.

                A SPACED ROW rather than `margin-left`: the number and the
                pill are a flex line with `gap:8`, so the pill cannot sit on
                the number's own baseline box and the two stay aligned
                whatever either says.
              */}
              {version.live && (
                <span
                  style={{
                    fontFamily: MONO,
                    fontSize: 9,
                    letterSpacing: "0.07em",
                    padding: "2px 7px",
                    borderRadius: 999,
                    color: "var(--accent)",
                    background: "var(--accent-soft)",
                  }}
                >
                  LIVE
                </span>
              )}
            </div>
            {/* :112 — `--txt3`, two pixels under the number, not `--txt4` at
                one. The same sub-line treatment as the header's address. */}
            <div style={{ fontSize: 11.5, color: "var(--txt3)", marginTop: 2 }}>
              {version.publishedAt ? dayTimeWat(version.publishedAt) : "—"}
              {version.publishedByName ? ` · ${version.publishedByName}` : ""}
            </div>
          </div>

          {/*
            :112 DRAWS A LINK, not a button: 12px in the accent, no border,
            no ground. `Btn kind="quiet"` put a bordered control on every row
            of a list whose rows are separated by a hairline — six of them
            read as a column of buttons, which is the weight Publish has.
          */}
          {!readOnly && (
            <button
              type="button"
              onClick={() => setConfirming(version.version)}
              style={{
                fontSize: 12,
                color: "var(--accent)",
                background: "transparent",
                border: "none",
                padding: 0,
                whiteSpace: "nowrap",
                cursor: "pointer",
              }}
            >
              Copy to draft
            </button>
          )}
        </div>
      ))}

      {/*
        :223 — THE PANE'S OWN DIALOG, not a confirm built into the row.

        What stood here was an inline treatment: a `var(--warn)` sentence,
        "This replaces the draft.", beside a Confirm and a Cancel, swapped in
        where the button had been. The canvas hands this press the same `cf`
        dialog as the remove confirm and the publish confirm (`:125-135`), so
        all three destructive presses on this screen ask the same way — and
        the inline sentence is drawn nowhere.

        The body is the half that was missing. The press SOUNDS like a
        rollback and is not one: it replaces the draft, and the public site
        keeps serving whatever is live until someone publishes.
      */}
      {confirming !== null && (
        <SiteDialog
          title={copyToDraftTitle(confirming)}
          body={copyToDraftBody(confirming)}
          onCancel={() => setConfirming(null)}
          confirm={{
            label: COPY_TO_DRAFT_VERB,
            tone: "var(--accent)",
            onPress: () => {
              const going = confirming

              copy.mutate(going, {
                onSuccess: () => toast(copiedToDraft(going)),
              })
              setConfirming(null)
            },
          }}
        />
      )}
    </div>
  )
}

/* =====================================================================
 * THE SHELL
 * ===================================================================== */

/**
 * The viewport height assumed until measured — the canvas's own fallback
 * (`Website Builder.dc.html:231` reads
 * `typeof window !== "undefined" ? window.innerHeight : 900`).
 *
 * There is no companion constant for the WIDTH here: the canvas's
 * `cw = Math.max(320, S.cw || 900)` falls back inside the derivation, so
 * `previewFrame()` owns that one and a second copy of 900 in this file would
 * be a number with no reader.
 */
const PREVIEW_ASSUMED_VIEWPORT = 900

export function WebsiteBuilder({
  tenantId,
  embedded = false,
}: {
  tenantId: number
  /**
   * Whether this is the drawer's embedded screen rather than the full-screen
   * route — the canvas's `embed` flag (`:157`).
   *
   * It is the frame's height and nothing else here: `H = embed ? 720 :
   * Math.max(560, window.innerHeight - 200)`. The other half of `embed`,
   * `full: !embed`, suppresses the standalone page's breadcrumb and H1, and
   * this component never drew either — the route supplies that chrome and the
   * drawer supplies `DrawerPaneHeader` — so there is nothing to suppress.
   */
  embedded?: boolean
}) {
  const { data: site, isLoading, isError } = useSite(tenantId)
  const { can } = usePlatformPermissions()
  const publish = usePublishSite(tenantId)

  /**
   * How many uploads are in flight anywhere in the builder — B137 §2(c), as
   * widened by B167 §2 to count the logo as well as section photos.
   */
  const uploads = useIsMutating({ mutationKey: uploadKey })

  const [tab, setTab] = useState<TabName>("Sections")
  const [selected, setSelected] = useState<string | null>(null)
  const [publishing, setPublishing] = useState(false)
  const [device, setDevice] = useState<"Desktop" | "Phone">("Desktop")

  /*
   * ===================================================================
   * THE PREVIEW IS MEASURED, NOT ASSUMED
   * ===================================================================
   * `Website Builder.dc.html:149-150` keeps a ref on the preview box and
   * observes it:
   *
   *   const m = () => { const el = this.wrapRef.current;
   *                     if (el) this.setState({ cw: el.clientWidth }); };
   *   this._ro = window.ResizeObserver ? new ResizeObserver(m) : null;
   *   if (this._ro && this.wrapRef.current) this._ro.observe(this.wrapRef.current);
   *   setTimeout(m, 60);
   *
   * A RESIZE OBSERVER AND A DEFERRED FIRST MEASURE, because both cases happen
   * here. The drawer animates open, so a width read during the first paint is
   * the width of a box mid-transition — that is the `setTimeout(m, 60)`. And
   * the drawer is resizable and the rail collapses, so the width changes after
   * that — that is the observer. Reading it once at mount is how a measured
   * scale silently becomes a fixed one again.
   *
   * THE REF SITS ON A BARE WRAPPER around the preview rather than on the
   * panel, so `clientWidth` is the box's own width with no padding to
   * subtract. The arithmetic version of this drifts the moment the panel's
   * padding changes.
   */
  const [columnWidth, setColumnWidth] = useState(0)
  const [viewportHeight, setViewportHeight] = useState(PREVIEW_ASSUMED_VIEWPORT)

  const watching = useRef<{ observer: ResizeObserver | null; timer: number }>({
    observer: null,
    timer: 0,
  })

  /*
   * A CALLBACK REF, NOT `useRef` + `useEffect([])`, AND THAT IS THE WHOLE BUG
   * THIS SHAPE EXISTS TO PREVENT.
   *
   * Written as an effect with an empty dependency list, the measure runs once
   * — at mount, while this component is still rendering its loading state and
   * returning early at `isLoading` below. The preview box does not exist yet,
   * so `ref.current` is null, the effect returns, and with `[]` it never runs
   * again. The site then loads, the box mounts at its real width, and nothing
   * ever measures it: every school draws at the 900 fallback forever.
   *
   * THAT IS NOT HYPOTHETICAL — it shipped in the first cut of this fix and was
   * caught on the box, not in the suite: the wrapper measured 1580px while the
   * painted scale was 900/1280, so the preview was still a third narrower than
   * the column it sat in. jsdom has no layout and no `ResizeObserver`, so a
   * width assertion cannot see this; what the suite CAN see is whether the
   * observer is ever handed the node, and that is what it now asserts.
   *
   * A callback ref fires when the node ATTACHES, whenever that is, and again
   * with null when it detaches — which is exactly the question being asked.
   */
  const previewWrap = useCallback((node: HTMLDivElement | null) => {
    const held = watching.current

    held.observer?.disconnect()
    window.clearTimeout(held.timer)
    held.observer = null
    held.timer = 0

    if (node === null) return

    const measure = () => setColumnWidth(node.clientWidth)

    /*
     * Deferred, as the canvas defers it (`setTimeout(m, 60)`, `:150`). The
     * drawer animates open, so a width read in the same frame the box
     * attaches is the width of a box mid-transition.
     */
    held.timer = window.setTimeout(measure, 60)

    if (typeof ResizeObserver === "undefined") return

    held.observer = new ResizeObserver(measure)
    held.observer.observe(node)
  }, [])

  /*
   * `window.innerHeight - 200`, read in an effect rather than at render.
   * Reading `window` while rendering gives the server a different answer from
   * the client and React replaces the markup on hydration; the fallback is the
   * canvas's own 900. Only the full-screen route uses it — embedded, `H` is a
   * fixed 720.
   */
  useEffect(() => {
    const measure = () => setViewportHeight(window.innerHeight)

    measure()
    window.addEventListener("resize", measure)

    return () => window.removeEventListener("resize", measure)
  }, [])

  const frame = previewFrame(device, columnWidth, viewportHeight, embedded)

  /*
   * `sites.manage` is the write grant and `sites.publish` is its own, so a
   * reader sees the builder and can change nothing — B114's `?ro=1`, expressed
   * as a permission rather than a query string, because the console already
   * knows who is looking.
   */
  const readOnly = !can("sites.manage")

  if (isLoading) {
    return (
      <div
        style={{ ...PANEL, padding: 18, fontSize: 13, color: "var(--txt3)" }}
      >
        Loading this school&apos;s website…
      </div>
    )
  }

  if (isError || !site) {
    return (
      <div style={{ ...PANEL, padding: 18, fontSize: 13, color: "var(--neg)" }}>
        This school&apos;s website could not be read.
      </div>
    )
  }

  const current =
    selected === null
      ? null
      : (site.sections.find((s) => s.type === selected) ?? null)

  const blockers = site.checklist.filter((c) => c.level === "block").length

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/*
        THE HEADER CARD, in the canvas's own order: the school's address, the
        pill, the saved line, then the device toggle, the live link and
        Publish.
      */}
      <div
        style={{
          ...PANEL,
          padding: "12px 14px",
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        {/* The headline, the address and the pill. Shared with the drawer's
            signpost pane (B132 §3), because two copies of a status pill is
            two answers to "is this school's site live" and the one an operator
            glances at would be the one to go stale. */}
        <SiteIdentity site={site} headline={schoolHeadline(site)} />

        {/*
          `savedLine` (:172) is `"Saved " + HH:MM`, and the EMPTY STRING when
          nothing has been saved — the canvas draws no "not saved" sentence at
          all. Both shipped strings were invented, and the second one put a
          line on screen where the drawing puts nothing.
        */}
        {site.draftSavedAt !== null && (
          <span style={{ fontSize: 11.5, color: "var(--txt4)" }}>
            Saved {clockWat(site.draftSavedAt)}
          </span>
        )}

        {/* The canvas's `devs` toggle. The preview is the only thing it moves,
            so it lives with the preview's own width. */}
        <span
          style={{
            marginLeft: "auto",
            display: "flex",
            gap: 2,
            background: "var(--panel)",
            borderRadius: 10,
            padding: 3,
          }}
        >
          {/* The drawn pair is Desktop / Phone — `devs` at :179. "Mobile" is not
              a word this canvas uses. */}
          {(["Desktop", "Phone"] as const).map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setDevice(name)}
              style={{
                fontSize: 12.5,
                padding: "6px 12px",
                borderRadius: 8,
                border: "none",
                cursor: "pointer",
                background: device === name ? "var(--card)" : "transparent",
                boxShadow: device === name ? "var(--shadow-sm)" : "none",
                color: device === name ? "var(--txt)" : "var(--txt3)",
                fontWeight: device === name ? 600 : 500,
              }}
            >
              {name}
            </button>
          ))}
        </span>

        {site.status !== "DRAFT_NOT_LIVE" && site.domain.instant.host && (
          <a
            href={`https://${site.domain.instant.host}`}
            target="_blank"
            rel="noreferrer"
            style={{
              fontSize: 12.5,
              whiteSpace: "nowrap",
              color: "var(--accent)",
            }}
          >
            Open live site ↗
          </a>
        )}

        {/*
          B137 §2(c) — PUBLISH IS REFUSED WHILE A PHOTO IS IN FLIGHT, with
          the note beside it.

          The defect it closes is a real one: `uploadPhoto` stores bytes and
          answers a path, and it is the SECTION SAVE that puts the path into
          the draft. Publishing between those two mints a version with the
          photo missing, and nothing afterwards says so — the operator sees
          the photo in the console, because the draft has it by then, and the
          public page does not.

          THE GATE IS READ THROUGH THE MUTATION KEY. Publish is here and the
          section-photo uploads are inside the inspector, two components
          apart; `useIsMutating` answers "is any file in flight" without
          threading state down through the section list, and it keeps counting
          when two fields upload at once, which §2(c) explicitly allows.

          BOTH UPLOADS, per B167 §2. The logo had the same shape and the same
          risk, and the gate did not cover it: §2(c) was written about section
          photos and its note said "photos", so widening the gate meant
          widening that sentence, and the sentence was Design's. It is now
          "Wait for uploads to finish." — one gate, one note, counted across
          both mutations.

          A LOGO REMOVAL IS NOT COUNTED. It is not an upload, so the note
          would be wrong over it, and unlike an upload it answers the site it
          changed, so there is no window in which this console holds a draft
          the server has already moved past.
        */}
        {can("sites.publish") && uploads > 0 && (
          <span style={{ fontSize: 11.5, color: "var(--warn)" }}>
            {PUBLISH_WAITS_FOR_UPLOADS}
          </span>
        )}

        {can("sites.publish") && (
          <Btn
            disabled={uploads > 0}
            tone={publishTone(site.hasUnpublishedChanges)}
            onClick={() => {
              /*
                :226 — THE PRESS IS REFUSED WHEN THERE IS NOTHING TO PUBLISH,
                and the dialog does not open:

                  if (L && !changed) {
                    this.say("Nothing to publish — the draft matches v"
                             + L.v + "."); return;
                  }

                What shipped opened the dialog unconditionally, so an operator
                with no changes was asked to confirm a publish that would do
                nothing — and `pubBg` had no state to grey, which is why the
                tone above and this guard are one change.

                THE TOAST GOES THROUGH SONNER, which is this pane's voice:
                `use-site-mutations.ts` carries every refusal through it and
                the Registration Form Builder's own B144 §A5 voice is sonner
                too. The canvas draws its own bottom-centre toast (:138);
                lifting that chrome here would put a second toast treatment
                on a console that has one, which is a question for Design
                about the estate rather than one to settle in this pane.
              */
              if (site.liveVersion !== null && !site.hasUnpublishedChanges) {
                toast(nothingToPublish(site.liveVersion))

                return
              }

              setPublishing(true)
            }}
            title={
              blockers > 0
                ? `${blockers} thing${blockers === 1 ? "" : "s"} must be fixed first.`
                : undefined
            }
          >
            {/*
              `pubLabel` (:177) is "Publish v{next}" once a version is live,
              and a bare "Publish" before the first — so an operator can see
              WHICH version the press produces. `pubBg` goes `var(--txt4)`
              when the draft matches the live version, which is the other half
              of "Nothing to publish" being a real state.
            */}
            {publishLabel(site.liveVersion)}
          </Btn>
        )}
      </div>

      {/* The drawn read-only notice, in its own words. */}
      {readOnly && (
        <div
          style={{
            background: "var(--warn-bg)",
            color: "var(--warn)",
            fontSize: 12.5,
            padding: "9px 12px",
            borderRadius: 10,
          }}
        >
          View only — your role can&apos;t make changes here.
        </div>
      )}

      {/* 340px rail, preview filling the rest — the canvas's own split. */}
      <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
        <div
          style={{
            ...PANEL,
            flex: "0 0 340px",
            width: 340,
            maxWidth: "100%",
            padding: 12,
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div
            style={{
              display: "flex",
              gap: 2,
              background: "var(--panel)",
              borderRadius: 10,
              padding: 3,
            }}
          >
            {TABS.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setTab(name)}
                style={{
                  flex: 1,
                  textAlign: "center",
                  fontSize: 12.5,
                  padding: "7px 0",
                  borderRadius: 8,
                  border: "none",
                  cursor: "pointer",
                  background: tab === name ? "var(--card)" : "transparent",
                  boxShadow: tab === name ? "var(--shadow-sm)" : "none",
                  color: tab === name ? "var(--txt)" : "var(--txt3)",
                  fontWeight: tab === name ? 600 : 500,
                }}
              >
                {name}
              </button>
            ))}
          </div>

          {tab === "Sections" &&
            (current ? (
              <div>
                {/*
                  :57 — plain accent text, and U+2039 SINGLE LEFT-POINTING
                  ANGLE QUOTATION MARK. What shipped was U+2190 (a full
                  arrow) inside a bordered quiet button, which reads as a
                  control of the same weight as Publish rather than as a way
                  back up a level.

                  Still a real <button>: the canvas draws an onClick div
                  because a canvas has no keyboard.
                */}
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  style={{
                    border: "none",
                    background: "none",
                    padding: 0,
                    fontFamily: "inherit",
                    fontSize: 12.5,
                    color: "var(--accent)",
                    cursor: "pointer",
                  }}
                >
                  ‹ All sections
                </button>
                <div style={{ marginTop: 10 }}>
                  <Inspector
                    key={current.type}
                    tenantId={tenantId}
                    section={current}
                    readOnly={readOnly}
                    shortName={site.shortName}
                  />
                </div>
              </div>
            ) : (
              <SectionsTab
                site={site}
                tenantId={tenantId}
                readOnly={readOnly}
                selected={selected}
                onSelect={setSelected}
              />
            ))}
          {tab === "Theme" && (
            <ThemeTab site={site} tenantId={tenantId} readOnly={readOnly} />
          )}
          {tab === "Settings" && (
            <SettingsTab site={site} tenantId={tenantId} readOnly={readOnly} />
          )}
          {tab === "Versions" && (
            <VersionsTab site={site} tenantId={tenantId} readOnly={readOnly} />
          )}
        </div>

        <div style={{ ...PANEL, flex: 1, minWidth: 0, padding: 10 }}>
          {/* The measured box — `wrapRef`, `:118`. */}
          <div ref={previewWrap}>
            <SitePreview site={site} selected={selected} frame={frame} />
          </div>

          {/*
            `:121` — WHAT THE PREVIEW IS, under the frame. 12px `var(--txt3)`,
            8px above, `0 2px` either side, line-height 1.5.

            Drawn by B167 §3. Both sentences were composed in the canvas's
            view-model and rendered nowhere, so the placement was Design's to
            make; the desktop one is the half that earns it, because "this is
            the draft" is a fact no other element on this pane states.

            THE PERCENTAGE COMES OFF THE SAME CONSTANT THE FRAME SCALES BY.
            Two literals would be one sentence reporting a number the screen
            does not show.
          */}
          <div
            style={{
              fontSize: 12,
              color: "var(--txt3)",
              marginTop: 8,
              padding: "0 2px",
              lineHeight: 1.5,
            }}
          >
            {previewNote(device, frame.scale)}
          </div>
        </div>
      </div>

      {publishing && (
        <PublishDialog
          site={site}
          busy={publish.isPending}
          onCancel={() => setPublishing(false)}
          onConfirm={() => {
            /*
              :228 — `"v" + v + " is live on " + host`. The press answered
              with nothing at all, so the one fact an operator wants after
              publishing — where the site now is — was only readable by going
              back to Settings.

              THE VERSION COMES OFF THE ANSWER, not off `site`. `useSiteWrite`
              hands this callback the site the server replied with, and the
              version it just minted is only in there; the cached `site` in
              this render is the one that did not have it yet.
            */
            publish.mutate(undefined, {
              onSuccess: (published) => {
                setPublishing(false)
                toast(
                  publishedSaid(
                    published.liveVersion ?? 0,
                    liveHost(
                      published.domain.instant.host,
                      published.domain.custom?.host ?? null,
                      published.domain.custom?.status ?? null
                    )
                  )
                )
              },
            })
          }}
        />
      )}
    </div>
  )
}

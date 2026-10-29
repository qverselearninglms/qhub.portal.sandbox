"use client"

import { useRef, useState } from "react"
import { toast } from "sonner"

import { REFUSAL_FALLBACK } from "@/modules/registration-form/components/refusal-copy"
import {
  BRAND_COLOUR_HEADING,
  BRAND_SWATCHES,
  COLOUR_ERROR,
  FOOTER_LOCKED_NOTE,
  FORM_TITLE_LABEL,
  HELP_EMAIL_LABEL,
  HOW_IT_LOOKS_HEADING,
  LOGO_ACCEPT,
  LOGO_HEADING,
  LOGO_NOTE,
  REMOVE_LOGO_LABEL,
  SVG_LOGO_REFUSED,
  WELCOME_LABEL,
  WORDS_HEADING,
  colourUsable,
  logoButtonLabel,
  logoTile,
  logoTooBig,
  logoIsSvg,
  oversizeLogo,
  previewColour,
} from "@/modules/registration-form/components/branding-tab"
import {
  useUpdateBranding,
  useUploadLogo,
} from "@/modules/registration-form/hooks/use-registration-form"
import type { RegistrationDraft } from "@/modules/registration-form/types"

const CARD = {
  background: "var(--card)",
  borderRadius: 18,
  boxShadow: "var(--shadow-card)",
  padding: "16px 18px",
} as const

const HEADING = { fontSize: 14, fontWeight: 600 } as const

const LABEL = {
  fontSize: 12,
  color: "var(--txt3)",
  margin: "12px 0 6px",
} as const

const BOX = {
  width: "100%",
  background: "var(--panel)",
  border: "1px solid var(--line-strong)",
  borderRadius: 10,
  padding: "8px 11px",
  fontSize: 13,
  color: "var(--txt)",
  fontFamily: "inherit",
} as const

const NOTE = {
  fontSize: 11.5,
  color: "var(--txt4)",
  marginTop: 8,
  lineHeight: 1.5,
} as const

/**
 * The square mark, or the short name when there is no logo.
 *
 * B113 §5 RULES BOTH HALVES, and they differ. With a logo the tile is
 * DECORATIVE: `aria-hidden="true"` and no role, because the school's name
 * sits beside it and carries the meaning. Without one the lettermark is real
 * text and is read, so it is left alone — hiding it would hide the only
 * thing identifying the card.
 *
 * NO `role="img"` IN EITHER CASE, which was already true here and which the
 * canvas has now been corrected to match: it drew `role="img"
 * aria-label="Logo"` on the with-logo tile until B113. A role with a
 * made-up name is worse than no role, and a role with no name worse still —
 * it announces an image and then refuses to say what of.
 */
function LogoTile({
  address,
  lettermark,
  size,
  colour,
}: {
  address: string | null
  lettermark: string
  size: number
  colour: string
}) {
  return (
    <div
      data-logo={address === null ? "none" : "set"}
      /* Decorative only once there is a logo to hide; the lettermark is text. */
      aria-hidden={address === null ? undefined : true}
      style={{
        width: size,
        height: size,
        flex: `0 0 ${size}px`,
        borderRadius: 12,
        border: "1px solid var(--line-strong)",
        background:
          address === null
            ? "var(--panel)"
            : `#fff center/contain no-repeat url("${address}")`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: size / 3,
        fontWeight: 700,
        color: colour,
        overflow: "hidden",
      }}
    >
      {address === null ? lettermark : null}
    </div>
  )
}

/**
 * THE BRANDING TAB — S9A.5.
 *
 * TEXT COMMITS ON BLUR, SWATCHES AND THE FILE ON CHANGE, which is this
 * module's settled split.
 *
 * THE SIZE IS CHECKED HERE AS WELL AS AT THE ENDPOINT, and that is not a
 * duplicated rule for its own sake: the canvas checks before it reads the
 * file, so an oversized logo is reported without a round trip, and the
 * endpoint's own `max:300` is what a client that skips this cannot get past.
 */
export function BrandingTab({
  draft,
  mayWrite,
}: {
  draft: RegistrationDraft | undefined
  mayWrite: boolean
}) {
  const save = useUpdateBranding()
  const upload = useUploadLogo()
  const picker = useRef<HTMLInputElement | null>(null)

  const brand = draft?.brand
  const tile = logoTile(draft)

  const [colour, setColour] = useState(brand?.color ?? "")
  const [title, setTitle] = useState(brand?.title ?? "")
  const [welcome, setWelcome] = useState(brand?.welcome ?? "")
  const [helpEmail, setHelpEmail] = useState(brand?.helpEmail ?? "")

  const commit = (patch: Record<string, unknown>) =>
    save.mutate(patch, {
      onError: () => toast.error(REFUSAL_FALLBACK),
    })

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={CARD}>
        <div style={HEADING}>{LOGO_HEADING}</div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            marginTop: 12,
            flexWrap: "wrap",
          }}
        >
          <LogoTile
            address={tile.address}
            lettermark={tile.lettermark}
            size={56}
            colour={previewColour(brand)}
          />

          <input
            ref={picker}
            type="file"
            accept={LOGO_ACCEPT}
            /*
             * NO aria-label: `display: none` takes this out of the
             * accessibility tree, so a name on it would be inert — the
             * labelled control is the button that clicks it.
             */
            style={{ display: "none" }}
            onChange={(event) => {
              const file = event.target.files?.[0]

              /* The picker is cleared either way, so choosing the same file
                 twice still fires a change. */
              event.target.value = ""

              if (file === undefined) {
                return
              }

              if (logoIsSvg(file)) {
                toast.error(SVG_LOGO_REFUSED)

                return
              }

              if (logoTooBig(file.size)) {
                toast.error(oversizeLogo(file.size))

                return
              }

              upload.mutate(
                { file },
                { onError: () => toast.error(REFUSAL_FALLBACK) }
              )
            }}
          />

          <button
            type="button"
            disabled={!mayWrite}
            onClick={() => picker.current?.click()}
            style={{
              fontSize: 12.5,
              color: "var(--txt2)",
              border: "1px solid var(--line-strong)",
              borderRadius: 9,
              padding: "7px 12px",
              cursor: mayWrite ? "pointer" : "default",
              background: "none",
              fontFamily: "inherit",
            }}
          >
            {logoButtonLabel(brand)}
          </button>

          {mayWrite && (brand?.logo ?? null) !== null ? (
            <button
              type="button"
              /* The branding PATCH's explicit null — there is no remove
                 route, because `assign()` already honours it. */
              onClick={() => commit({ logo: null })}
              style={{
                fontSize: 12.5,
                color: "var(--neg)",
                cursor: "pointer",
                background: "none",
                border: "none",
                padding: 0,
                fontFamily: "inherit",
              }}
            >
              {REMOVE_LOGO_LABEL}
            </button>
          ) : null}
        </div>

        <div style={NOTE}>{LOGO_NOTE}</div>
      </div>

      <div style={CARD}>
        <div style={HEADING}>{BRAND_COLOUR_HEADING}</div>

        <div
          style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}
        >
          {BRAND_SWATCHES.map((swatch) => {
            const chosen =
              (brand?.color ?? "").toLowerCase() === swatch.toLowerCase()

            return (
              <button
                key={swatch}
                type="button"
                disabled={!mayWrite}
                aria-pressed={chosen}
                aria-label={swatch}
                onClick={() => {
                  setColour(swatch)
                  commit({ color: swatch })
                }}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 999,
                  background: swatch,
                  border: "none",
                  cursor: mayWrite ? "pointer" : "default",
                  boxShadow: chosen
                    ? `0 0 0 2px var(--card), 0 0 0 4px ${swatch}`
                    : "none",
                }}
              />
            )
          })}
        </div>

        <input
          value={colour}
          onChange={(event) => setColour(event.target.value)}
          onBlur={() => {
            const typed = colour.trim()

            /* Trimmed as the canvas trims, and sent even when it is not a
               usable colour: the design keeps the keystroke and makes the
               bad value a publish block, not a refused write. */
            if (typed !== (brand?.color ?? "")) {
              commit({ color: typed })
            }
          }}
          disabled={!mayWrite}
          aria-label={BRAND_COLOUR_HEADING}
          style={{
            ...BOX,
            marginTop: 12,
            fontFamily: "var(--font-geist-mono), monospace",
          }}
        />

        {colourUsable(brand?.color) ? null : (
          <div
            role="alert"
            style={{ fontSize: 11.5, color: "var(--neg)", marginTop: 6 }}
          >
            {COLOUR_ERROR}
          </div>
        )}
      </div>

      <div style={CARD}>
        <div style={HEADING}>{WORDS_HEADING}</div>

        <div style={LABEL}>{FORM_TITLE_LABEL}</div>
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={() => title !== (brand?.title ?? "") && commit({ title })}
          disabled={!mayWrite}
          aria-label={FORM_TITLE_LABEL}
          style={BOX}
        />

        <div style={LABEL}>{WELCOME_LABEL}</div>
        <textarea
          value={welcome}
          onChange={(event) => setWelcome(event.target.value)}
          onBlur={() =>
            welcome !== (brand?.welcome ?? "") && commit({ welcome })
          }
          disabled={!mayWrite}
          rows={2}
          aria-label={WELCOME_LABEL}
          style={{ ...BOX, resize: "vertical" }}
        />

        <div style={LABEL}>{HELP_EMAIL_LABEL}</div>
        <input
          value={helpEmail}
          onChange={(event) => setHelpEmail(event.target.value)}
          onBlur={() =>
            helpEmail !== (brand?.helpEmail ?? "") && commit({ helpEmail })
          }
          disabled={!mayWrite}
          aria-label={HELP_EMAIL_LABEL}
          style={BOX}
        />
      </div>

      <div style={CARD}>
        <div style={HEADING}>{HOW_IT_LOOKS_HEADING}</div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            marginTop: 12,
            padding: "14px 16px",
            borderRadius: 14,
            border: "1px solid var(--line)",
            background: "var(--panel)",
          }}
        >
          <LogoTile
            address={tile.address}
            lettermark={tile.lettermark}
            size={40}
            colour={previewColour(brand)}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, color: "var(--txt3)" }}>
              {draft?.school ?? ""}
            </div>
            <div
              style={{
                fontSize: 15,
                fontWeight: 600,
                color: previewColour(brand),
              }}
            >
              {brand?.title ?? ""}
            </div>
          </div>
        </div>

        {(brand?.welcome ?? "") === "" ? null : (
          <div
            style={{
              fontSize: 12.5,
              color: "var(--txt2)",
              marginTop: 10,
              lineHeight: 1.6,
            }}
          >
            {brand?.welcome}
          </div>
        )}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginTop: 12,
            fontSize: 11.5,
            color: "var(--txt4)",
            flexWrap: "wrap",
          }}
        >
          <span>© {draft?.school ?? ""}</span>
          {/* The server's own line, never composed here. */}
          <span>{draft?.footer?.notice ?? ""}</span>
        </div>

        <div style={NOTE}>{FOOTER_LOCKED_NOTE}</div>
      </div>
    </div>
  )
}

"use client"

import { useState } from "react"

import {
  REGISTRATION_LOADING,
  type RegistrationTabKey,
  registrationHeadLine,
  registrationPublishLabel,
  registrationStatusChip,
  registrationTabs,
} from "@/modules/registration-form/components/registration-form-shell"
import {
  useAdmissionListCount,
  useRegistrationFormDraft,
  useRegistrationFormVersions,
} from "@/modules/registration-form/hooks/use-registration-form"

const MONO = { fontFamily: "var(--font-geist-mono), monospace" } as const

/**
 * THE REGISTRATION-FORM BUILDER — S9A.1: the header, the status chip and the
 * seven-tab strip.
 *
 * ===================================================================
 * THE SHELL ONLY. SIX OF THE SEVEN TABS ARE NOT BUILT YET
 * ===================================================================
 * Each tab is its own slice (S9A.2 to S9A.10), and each is drawn here as a
 * named placeholder rather than left blank — a pressed tab that shows nothing
 * reads as a broken screen, and the canvas has no empty-tab state because in
 * the canvas every tab is full.
 *
 * ===================================================================
 * THE CANVAS'S OWN HEADER BLOCK IS NOT LIFTED
 * ===================================================================
 * `Registration Form Builder.dc.html:51` draws a 24px title over a
 * breadcrumb reading "Institutions › {school}". That is the EMBEDDED screen's
 * chrome, suppressed whenever `embed=1` — and this lift is a portal screen,
 * so the breadcrumb would name a console path the registrar never sees. The
 * shipped precedent for the identical question is
 * `app/(platform)/platform/programmes/page.tsx`, which drops the embedded
 * block and uses its own host's title instead. The portal shell supplies the
 * chrome here, so this draws from the subtitle down.
 *
 * The status chip, the Preview and publish buttons and the head line ARE the
 * canvas's, verbatim where the data exists for them.
 */
export function RegistrationFormScreen() {
  const [tab, setTab] = useState<RegistrationTabKey>("build")

  const draft = useRegistrationFormDraft()
  const versions = useRegistrationFormVersions()
  const admits = useAdmissionListCount()

  /*
   * THE DRAFT IS WHAT THE SCREEN WAITS ON, and only the draft. The canvas
   * gates the whole screen on one `ready` flag (`:412`), and the draft is the
   * read that decides whether there is a form at all — the version and count
   * reads feed a chip and a badge, and the header is more useful without them
   * than the screen is without a form.
   */
  if (draft.isPending) {
    return (
      <div
        style={{
          padding: 60,
          textAlign: "center",
          fontSize: 13,
          color: "var(--txt3)",
        }}
      >
        {REGISTRATION_LOADING}
      </div>
    )
  }

  if (draft.isError) {
    /*
     * THE CANVAS HAS NO ERROR STATE — it reads from localStorage, which does
     * not fail. A real read does, and a screen that showed "Loading…" for
     * ever would be the worse answer. The sentence names the thing and the
     * retry, per the platform convention that a refusal names the missing
     * thing.
     */
    return (
      <div
        style={{
          padding: 60,
          textAlign: "center",
          fontSize: 13,
          color: "var(--txt3)",
        }}
      >
        This form could not be loaded. Reload the page to try again.
      </div>
    )
  }

  const chip = registrationStatusChip(versions.data?.liveVersion ?? 0)
  const rows = registrationTabs(
    tab,
    admits.data === undefined ? {} : { admits: admits.data }
  )

  return (
    <div className="space-y-8">
      <div>
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 14,
            flexWrap: "wrap",
          }}
        >
          {/* `:52` — the head line, which carries the address and the
              version. */}
          <div style={{ fontSize: 12.5, color: "var(--txt3)", marginTop: 4 }}>
            {registrationHeadLine(versions.data)}
          </div>

          <div
            style={{
              marginLeft: "auto",
              display: "flex",
              alignItems: "center",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            {/* `:55` — the status chip. 9.5px mono, letter-spaced, pill. */}
            <span
              style={{
                ...MONO,
                fontSize: 9.5,
                letterSpacing: ".07em",
                padding: "4px 10px",
                borderRadius: 999,
                color: chip.color,
                background: chip.background,
                whiteSpace: "nowrap",
              }}
            >
              {chip.text}
            </span>

            {/* `:56` — Preview, which only moves the tab. */}
            <button
              type="button"
              onClick={() => setTab("preview")}
              style={{
                fontSize: 13,
                color: "var(--txt2)",
                background: "none",
                border: "1px solid var(--line-strong)",
                borderRadius: 10,
                padding: "9px 14px",
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              Preview
            </button>

            {/* `:57` — the publish button, which also only moves the tab:
                publishing itself is S9A.9's, behind its own checklist. */}
            <button
              type="button"
              onClick={() => setTab("publish")}
              style={{
                background: "var(--accent)",
                color: "#fff",
                fontSize: 13,
                fontWeight: 500,
                padding: "10px 16px",
                borderRadius: 10,
                border: "none",
                cursor: "pointer",
                whiteSpace: "nowrap",
                fontFamily: "inherit",
              }}
            >
              {registrationPublishLabel(versions.data?.liveVersion ?? 0)}
            </button>
          </div>
        </div>

        {/* `:61-62` — the strip: a panel-coloured track, 2px gaps, 3px pad. */}
        <div
          style={{
            display: "flex",
            gap: 2,
            background: "var(--panel)",
            borderRadius: 12,
            padding: 3,
            marginTop: 16,
            overflowX: "auto",
          }}
        >
          {rows.map((row) => (
            <button
              key={row.key}
              type="button"
              onClick={() => setTab(row.key)}
              aria-pressed={row.active}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "8px 14px",
                borderRadius: 9,
                background: row.background,
                boxShadow: row.boxShadow,
                color: row.color,
                fontSize: 13,
                fontWeight: row.fontWeight,
                cursor: "pointer",
                whiteSpace: "nowrap",
                border: "none",
                fontFamily: "inherit",
              }}
            >
              {row.label}

              {row.count === null ? null : (
                <span style={{ ...MONO, fontSize: 10.5, color: "var(--txt4)" }}>
                  {row.count}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/*
        Each tab is its own slice. Named rather than blank, because a pressed
        tab showing nothing reads as a broken screen.
      */}
      <div style={{ fontSize: 12.5, color: "var(--txt4)", padding: "4px 2px" }}>
        {rows.find((row) => row.active)?.label} is not built yet.
      </div>
    </div>
  )
}

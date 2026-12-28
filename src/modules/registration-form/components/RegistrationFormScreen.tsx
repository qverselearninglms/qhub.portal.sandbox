"use client"

import { missingPermission } from "@/modules/platform-shared/MissingPermissionBanner"
import { useState } from "react"

import "@/modules/registration-form/components/registration-form-builder-tokens.css"

import { FieldInspector } from "@/modules/registration-form/components/FieldInspector"
import { StepEditor } from "@/modules/registration-form/components/StepEditor"
import {
  CONSENT_CHIP,
  REVIEW_HEADING,
  consentRow,
  reviewDescription,
  selectedField,
} from "@/modules/registration-form/components/review-card"
import { AdmissionListTab } from "@/modules/registration-form/components/AdmissionListTab"
import { BrandingTab } from "@/modules/registration-form/components/BrandingTab"
import { PreviewTab } from "@/modules/registration-form/components/PreviewTab"
import { PublishTab } from "@/modules/registration-form/components/PublishTab"
import { SettingsTab } from "@/modules/registration-form/components/SettingsTab"
import { SubmissionsTab } from "@/modules/registration-form/components/SubmissionsTab"
import { StepStrip } from "@/modules/registration-form/components/StepStrip"
import { storedSteps } from "@/modules/registration-form/components/step-strip"
import {
  REGISTRATION_LOADING,
  type RegistrationTabKey,
  registrationHeadLine,
  registrationPublishLabel,
  registrationStatusChip,
  registrationTabs,
  FORM_KIND_TABS,
  kindTabIsOn,
  switchingToKind,
} from "@/modules/registration-form/components/registration-form-shell"
import {
  useAdmissionListCount,
  useSubmissions,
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
export function RegistrationFormScreen({
  mayWrite = true,
  visibleTabs,
  schoolIsLive = false,
}: {
  /**
   * Whether this operator may change the form.
   *
   * DEFAULTS TO TRUE because the shell that mounts it is already behind a
   * `PermissionGate` on `admissions:manage`, which is the same permission the
   * API enforces in-controller. The prop exists so a read-only mode can be
   * passed in without this component reaching for a second source of truth
   * about the same grant.
   *
   * THE CONSOLE MUST PASS IT, and the default is why. On that host every write
   * route is gated on `regforms.manage`, which SUPPORT does not hold while
   * holding `regforms.read` — so a console mount that let this default would
   * offer fifteen write controls to an operator the API refuses, which is
   * precisely the failure this project's own rules name. The console page
   * passes `can("regforms.manage")`.
   */
  mayWrite?: boolean
  /**
   * Which of the seven tabs this host draws — B141 §1.1.
   *
   * Omitted means all seven, which is the registry. The console passes
   * `CONSOLE_TAB_KEYS`, the six without Submissions.
   */
  visibleTabs?: readonly RegistrationTabKey[]
  /**
   * Whether this school has passed go-live — B139 §6e's window on the
   * admission list's write cards.
   *
   * ONLY THE CONSOLE PASSES IT, and only the admission list reads it: §6e
   * keeps the console read-only on a list a live school now owns, and the
   * registry's own registrar is never gated by it.
   *
   * DEFAULTS TO FALSE, the writable side, so a host that does not know yet
   * shows the cards rather than silently withholding them while a read is in
   * flight.
   */
  schoolIsLive?: boolean
}) {
  const [tab, setTab] = useState<RegistrationTabKey>("build")

  /*
   * WHICH OF THE TWO FORMS IS OPEN — B209 §5, stage 2.
   *
   * ⚠ IT KEYS THE DRAFT QUERY, so switching re-reads rather than re-renders.
   * The two are separate rows with their own steps and fields; without the
   * kind in the key they would share one cache entry and the application's
   * steps would appear under the registration tab.
   */
  const [kind, setKind] = useState("register")
  /** Which step the Build tab is editing — a stored id, or the review step. */
  const [stepId, setStepId] = useState<number | "review" | null>(null)
  /**
   * Which field the inspector is on.
   *
   * CLEARED WHEN THE STEP CHANGES. The ids are global, so a stale one would
   * usually just not be found — but leaving it set means the next step's list
   * could highlight a row the registrar did not choose, if that id happened to
   * belong to it.
   */
  const [fieldId, setFieldId] = useState<number | null>(null)

  const draft = useRegistrationFormDraft(kind)
  const versions = useRegistrationFormVersions()
  const admits = useAdmissionListCount()

  /*
   * THE UNFILTERED VIEW, FOR THE BADGE AND THE HEAD LINE — and it is the same
   * query the tab's own default view uses, so opening Submissions is instant
   * and nothing is fetched twice. The alternative, a dedicated count
   * endpoint like the admission list's, would be a second read of the same
   * table for a number this one already carries.
   */
  const subs = useSubmissions("all", "")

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

  const steps = draft.data?.draft.steps ?? []
  const stored = storedSteps(steps)

  /*
   * THE FIRST STEP WHEN NOTHING IS CHOSEN, which is the canvas's own default
   * (`sel: "s1"`). Derived rather than held in state, so a removal that takes
   * the selected step does not leave the editor pointing at an id the draft no
   * longer has.
   */
  const selected =
    stepId === "review"
      ? undefined
      : (stored.find((step) => step.id === stepId) ?? stored[0])

  const chip = registrationStatusChip(versions.data?.liveVersion ?? 0)
  const rows = registrationTabs(
    tab,
    {
      ...(admits.data === undefined ? {} : { admits: admits.data }),
      ...(subs.data === undefined ? {} : { subs: subs.data.summary.submitted }),
    },
    visibleTabs
  )

  return (
    /*
     * `qhub-registry` IS WHERE THE TOKENS COME FROM. Every style below reads
     * `var(--surface-solid)`, `var(--line-strong)` and the rest, and they are
     * scoped to this class — see registration-form-builder-tokens.css for why
     * they are not on the document.
     */
    <div className="qhub-registry space-y-8">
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
            {registrationHeadLine(versions.data, subs.data?.summary.submitted)}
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

        {/*
         * `:64` — the two-form switcher, above the tab strip. Each tab carries
         * a label and a line saying who the form is for, because "Registration
         * form" and "Admission application" are not self-explanatory to a
         * registrar meeting the second one for the first time.
         */}
        <div
          style={{
            display: "flex",
            gap: 2,
            background: "var(--panel)",
            borderRadius: 12,
            padding: 3,
            marginTop: 16,
          }}
          role="tablist"
          aria-label="Which form"
        >
          {FORM_KIND_TABS.map((each) => {
            const on = kindTabIsOn(each, kind)

            return (
              <button
                key={each.kind}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => {
                  const next = switchingToKind(each.kind)

                  setKind(next.kind)
                  setTab(next.tab)
                  setStepId(next.stepId)
                  setFieldId(next.fieldId)
                }}
                style={{
                  flex: "1 1 220px",
                  textAlign: "left",
                  border: 0,
                  borderRadius: 11,
                  padding: "10px 14px",
                  background: on ? "var(--card)" : "transparent",
                  boxShadow: on ? "var(--shadow-nav)" : "none",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                <div
                  style={{
                    fontSize: 13.5,
                    fontWeight: on ? 600 : 500,
                    color: on ? "var(--txt)" : "var(--txt3)",
                  }}
                >
                  {each.label}
                </div>
                <div
                  style={{ fontSize: 11.5, color: "var(--txt3)", marginTop: 2 }}
                >
                  {each.sub}
                </div>
              </button>
            )
          })}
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

      {tab === "build" ? (
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
          <StepStrip
            steps={steps}
            selectedId={selected?.id ?? (stepId === "review" ? "review" : null)}
            onSelect={setStepId}
            mayWrite={mayWrite}
          />

          <div
            style={{
              flex: "999 1 420px",
              minWidth: 0,
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            {selected === undefined ? null : (
              <StepEditor
                /*
                 * KEYED BY STEP ID so React remounts the card on a selection
                 * change and its two drafts initialise from the new step.
                 * Without the key they would hold the previous step's title,
                 * and syncing them in an effect is both the wrong shape and a
                 * way to clobber in-flight typing when a read lands.
                 */
                key={selected.id}
                step={selected}
                steps={steps}
                palette={draft.data?.palette ?? []}
                fieldId={fieldId}
                onPickField={setFieldId}
                onSelect={setStepId}
                mayWrite={mayWrite}
              />
            )}

            {/*
              THE REVIEW STEP HAS NO EDITOR, because it is not a row — the
              serializer composes it, so the note replaces the card rather
              than sitting under it.

              The sentence that used to sit here for an ordinary step — "This
              step's fields are not built yet." — was invented copy, and it
              went on being drawn after the field list and the palette shipped
              into the same card: false in every state where the step had
              fields, directly below a strip row counting them. The field
              list's own empty state is the canvas's, and it lives in the card.
            */}
            {stepId === "review" ? (
              <div
                style={{
                  background: "var(--card)",
                  borderRadius: 18,
                  boxShadow: "var(--shadow-card)",
                  padding: "16px 18px",
                }}
              >
                <div style={{ fontSize: 18, fontWeight: 600 }}>
                  {REVIEW_HEADING}
                </div>

                {reviewDescription(draft.data?.draft) === null ? null : (
                  <div
                    style={{
                      fontSize: 12.5,
                      color: "var(--txt2)",
                      marginTop: 6,
                      lineHeight: 1.6,
                    }}
                  >
                    {reviewDescription(draft.data?.draft)}
                  </div>
                )}

                {/*
                  THE ONLY WAY TO REACH THE CONSENT BOX. It is the eleventh
                  locked field and the one carried outside `steps`, so no step
                  list can select it — the canvas selects it from here.
                */}
                {(() => {
                  const consent = consentRow(draft.data?.draft, fieldId)

                  return consent === null ? null : (
                    <button
                      type="button"
                      onClick={() => setFieldId(consent.id)}
                      aria-pressed={consent.selected}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        width: "100%",
                        textAlign: "left",
                        background: consent.selected
                          ? "var(--accent-soft)"
                          : "var(--panel)",
                        border: `1px solid ${
                          consent.selected ? "var(--accent-brd)" : "transparent"
                        }`,
                        borderRadius: 12,
                        padding: "10px 12px",
                        cursor: "pointer",
                        marginTop: 12,
                        fontFamily: "inherit",
                        color: "inherit",
                      }}
                    >
                      <span
                        style={{
                          fontFamily: "var(--font-geist-mono), monospace",
                          fontSize: 10,
                          color: "var(--txt3)",
                          background: "var(--card)",
                          border: "1px solid var(--line-strong)",
                          borderRadius: 6,
                          padding: "3px 6px",
                        }}
                      >
                        {CONSENT_CHIP}
                      </span>
                      <span
                        style={{
                          flex: 1,
                          minWidth: 0,
                          fontSize: 12.5,
                          lineHeight: 1.45,
                        }}
                      >
                        {consent.label}
                      </span>
                    </button>
                  )
                })()}
              </div>
            ) : null}
          </div>

          {/*
            The third column: the inspector for whichever field is chosen.

            DRAWN ON REVIEW AS WELL. The canvas's inspector column sits
            outside both the step branch and the review branch, with
            `insOn = !!f` — it follows the SELECTION, not the strip. Hiding it
            on Review made the consent box unreachable even once the row above
            could select it.
          */}
          {
            <div
              style={{
                flex: "1 1 300px",
                minWidth: 280,
                background: "var(--card)",
                borderRadius: 18,
                boxShadow: "var(--shadow-card)",
                padding: "16px 18px",
              }}
            >
              <FieldInspector
                field={selectedField(draft.data?.draft, fieldId)}
                draft={draft.data?.draft}
                palette={draft.data?.palette ?? []}
                mayWrite={mayWrite}
                onSelectField={setFieldId}
              />
            </div>
          }
        </div>
      ) : tab === "admits" ? (
        <AdmissionListTab
          draft={draft.data?.draft}
          mayWrite={mayWrite}
          schoolIsLive={schoolIsLive}
        />
      ) : tab === "publish" ? (
        <PublishTab
          draft={draft.data?.draft}
          checklist={draft.data?.checklist}
          versions={versions.data}
          mayWrite={mayWrite}
          /*
            B144 §E1's admission-list row. The count is the same read the tab
            bar's badge uses, and the grant is read off its ERROR the way
            `AdmissionListTab` reads it — a 403 naming a permission is how the
            console learns the operator does not hold `contracts.read`.
          */
          admissionList={{
            students: admits.data ?? null,
            mayRead:
              !admits.isError || missingPermission(admits.error) === null,
          }}
        />
      ) : tab === "preview" ? (
        <PreviewTab draft={draft.data?.draft} />
      ) : tab === "brand" ? (
        <BrandingTab draft={draft.data?.draft} mayWrite={mayWrite} />
      ) : tab === "settings" ? (
        <SettingsTab draft={draft.data?.draft} mayWrite={mayWrite} />
      ) : tab === "subs" ? (
        <SubmissionsTab draft={draft.data?.draft} mayWrite={mayWrite} />
      ) : (
        /*
          Each tab is its own slice. Named rather than blank, because a pressed
          tab showing nothing reads as a broken screen.
        */
        <div
          style={{ fontSize: 12.5, color: "var(--txt4)", padding: "4px 2px" }}
        >
          {rows.find((row) => row.active)?.label} is not built yet.
        </div>
      )}
    </div>
  )
}

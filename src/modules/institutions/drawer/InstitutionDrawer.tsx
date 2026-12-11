"use client"

import { writeFailure } from "@/modules/platform-fee-collection/drawn"
import { useRef, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import apiClient from "@/lib/clients/apiClient"
import { dayWat, dayYearWat } from "@/lib/datetime"
import { ownerInitials } from "@/modules/institutions/drawer/deployment-owner"
import {
  useConfirm,
  type ConfirmRequest,
} from "@/modules/platform-shared/ConfirmProvider"
import {
  SupportSessionDialog,
  SupportSessionFrame,
  type SupportSession,
} from "@/modules/platform-shared/SupportSessionDialog"
import { drawerStaleChip } from "@/modules/institutions/drawer/drawer-read-state"
import { InstitutionDrawerShell } from "@/modules/institutions/drawer/InstitutionDrawerStates"
import { EscalateDialog } from "@/modules/institutions/drawer/EscalateDialog"
import {
  ExportProfileDialog,
  useProfileExport,
} from "@/modules/institutions/drawer/ExportProfileDialog"
import { useInstitutionObservability } from "@/modules/platform-observability/hooks/use-observability"
import { useInfrastructure } from "@/modules/platform-infrastructure/hooks/use-infrastructure"
import type { Infrastructure } from "@/modules/platform-infrastructure/types"
import type { MetricPoint } from "@/modules/platform-observability/types"

import type { Institution } from "@/modules/institutions/types"
import {
  DrawerMenu,
  type DrawerTab,
} from "@/modules/institutions/drawer/DrawerMenu"
import { OverviewTab } from "@/modules/institutions/drawer/OverviewTab"
import { PeopleTab } from "@/modules/institutions/drawer/PeopleTab"
import { FeatureFlagsTab } from "@/modules/institutions/drawer/FeatureFlagsTab"
import { MaintenanceTab } from "@/modules/institutions/drawer/MaintenanceTab"
import { AuditTab } from "@/modules/institutions/drawer/AuditTab"
import { MediaTab } from "@/modules/institutions/drawer/MediaTab"
import { AcademicCalendarTab } from "@/modules/institutions/drawer/AcademicCalendarTab"
import { PaymentsTab } from "@/modules/institutions/drawer/PaymentsTab"
import { StreamingTab } from "@/modules/institutions/drawer/StreamingTab"
import { BillingTab } from "@/modules/institutions/drawer/BillingTab"
import { ProgrammesScreen } from "@/modules/platform-programmes/components/ProgrammesScreen"
import { SettlementsTab } from "@/modules/institutions/drawer/SettlementsTab"
import { SETTLEMENT_TERMS_ANCHOR } from "@/modules/institutions/drawer/SettlementTermsCard"
import type {
  GoLiveClause,
  GoLiveJump,
} from "@/modules/institutions/drawer/go-live-jumps"
import {
  backToChecklist,
  flashRing,
  staysHere,
  revealAndFocus,
  visibleBanner,
  whenPresent,
} from "@/modules/institutions/drawer/go-live-jump-run"
import {
  GoLiveJumpBanner,
  type GoLiveJumpOrigin,
} from "@/modules/institutions/drawer/GoLiveJumpBanner"
import { tabLabel } from "@/modules/institutions/drawer/DrawerMenu"
import { FeesContractTab } from "@/modules/institutions/drawer/FeesContractTab"
import { TicketsTab } from "@/modules/institutions/drawer/TicketsTab"
import { BulkImportTab } from "@/modules/institutions/drawer/BulkImportTab"
import { InfrastructureTab } from "@/modules/institutions/drawer/InfrastructureTab"
import { RegformTab } from "@/modules/institutions/drawer/RegformTab"
import { WebsiteTab } from "@/modules/institutions/drawer/WebsiteTab"
import { FeeCollectionTab } from "@/modules/institutions/drawer/FeeCollectionTab"

/**
 * The institution profile drawer, lifted from the draft.
 *
 * 95vw, sliding right-to-left over .4s, with its own 236px side menu. A drawer
 * rather than a page on purpose: the operator is looking INTO one institution
 * from the estate, and closing it should put them back exactly where they
 * were rather than navigating them somewhere and back.
 */
export function InstitutionDrawer({
  institution,
  onClose,
  stale = null,
  alreadyOpen = false,
}: {
  institution: Institution
  onClose: () => void
  /**
   * A later read failed and this record is the last good one — B163 §3.
   *
   * Null in the ordinary case, which is why the drawer mounted directly by
   * its two tests is unaffected. `at` is the {HH:MM} the data on screen was
   * read, NOT when the refresh failed.
   */
  stale?: { at: string; onRetry: () => void } | null
  /** A read state's shell is already open for this drawer — B163. */
  alreadyOpen?: boolean
}) {
  const [tab, setTab] = useState<DrawerTab>("overview")

  /**
   * B187 ask 1's link action, for "What students see" on the Payments tab:
   * switch to Settlements and scroll to the terms card.
   *
   * THE SCROLL IS A MACROTASK LATER, not in this tick. `setTab` only schedules
   * a render; the Settlements pane — and the element being scrolled to — does
   * not exist in the DOM until React commits, so a scroll issued here finds
   * nothing and silently does nothing. A `setTimeout(…, 0)` is the module's
   * own way of waiting for a commit, and the one the suite converges on.
   *
   * NO `behavior: "smooth"`. B187 ruled the action and not a motion, and this
   * card's whole history is copy that was drawn once and wrong, so an undrawn
   * animation is not the thing to add to it.
   *
   * The optional chain is load-bearing rather than defensive: a school with no
   * settlement terms card rendered — a permission this operator lacks — is a
   * tab switch and no scroll, which is the right outcome and not an error.
   */
  const openSettlementTerms = () => {
    setTab("settlements")

    window.setTimeout(() => {
      document
        .getElementById(SETTLEMENT_TERMS_ANCHOR)
        ?.scrollIntoView({ block: "start" })
    }, 0)
  }

  /*
   * B206 §1's jump, performed HERE because both halves of it are the drawer's:
   * the tab is this component's state, and the thing that scrolls is the body
   * below, which the checklist card does not own.
   *
   * TWO SHAPES, and §4 is explicit that they are not the same gesture. A row
   * fixed on Overview does not switch tab and gets no banner — it scrolls, the
   * card is ringed and its input takes focus. A row fixed elsewhere switches
   * tab, puts the body back to the top, and then scrolls its named card into
   * view if it has one.
   *
   * THE SCROLL WAITS FOR THE ELEMENT, not for a number of milliseconds
   * (B207 ask 7). Two of these destinations paint nothing until their own read
   * resolves, so a fixed delay lands on an empty tab on a slow morning and on
   * the right card on a fast one — the worst kind of bug to be told about.
   */
  const jumpToFix = (clause: GoLiveClause, jump: GoLiveJump) => {
    if (staysHere(jump) && jump.anchor !== undefined) {
      const anchor = jump.anchor

      whenPresent(document, anchor, revealAndFocus, window.setTimeout)
      flashRing(document, anchor, window.setTimeout)
      return
    }

    setTab(jump.tab)

    setJumpOrigin({
      schoolId: institution.id,
      row: clause.label,
      area: tabLabel(jump.tab),
    })

    const body = bodyRef.current

    if (body !== null) body.scrollTop = 0

    if (jump.anchor !== undefined) {
      whenPresent(
        document,
        jump.anchor,
        (el) => el.scrollIntoView({ block: "start" }),
        window.setTimeout
      )
    }
  }
  const [openingSession, setOpeningSession] = useState(false)
  const [escalating, setEscalating] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [session, setSession] = useState<SupportSession | null>(null)
  const [reason, setReason] = useState("")

  /*
   * The drawer body — the element that scrolls, and the one B206 §3 means by
   * "the drawer body scrolls to the top". A ref rather than an id, because
   * this component owns it and nothing outside needs to find it.
   */
  const bodyRef = useRef<HTMLDivElement | null>(null)

  /*
   * B206 §3's banner, raised ONLY by a cross-tab jump — a row fixed on
   * Overview never leaves, so there is nothing to explain and nowhere to go
   * back to.
   */
  const [jumpOrigin, setJumpOrigin] = useState<GoLiveJumpOrigin | null>(null)

  /*
   * ASK 6's FOUR CLEARS, and where each one lives:
   *
   *   1. the Back button      — `clearJump`, below
   *   2. a menu tab click     — `DrawerMenu`'s `onTab`, which wraps `setTab`
   *                             rather than replacing it, since the jump's
   *                             OWN `setTab` must not clear the banner it is
   *                             raising in the same gesture
   *   3. the drawer closing   — structural: the drawer is unmounted when it
   *                             closes (`openId !== null &&` at its call
   *                             site), so this state cannot outlive it
   *   4. the school changing  — the guard below, NOT an effect: the drawer is
   *                             reused across schools (no `key` on the
   *                             loader), so a stale banner would otherwise
   *                             hang over another school's tab naming a row
   *                             that is not theirs
   */
  const banner = visibleBanner(jumpOrigin, institution.id)

  const clearJump = () => setJumpOrigin(null)

  // Read back once the offboarding confirm settles — the same ref the quota
  // confirm uses to carry its value out of the shared dialog.
  const why = useRef("")

  const confirm = useConfirm()
  const queryClient = useQueryClient()

  // The suspend beat names how many learners lose access mid-session, so it
  // has to read the same count the Overview stat strip reads rather than
  // guess at one. Same query key, so opening the drawer does not fetch twice.
  const {
    data: observability,
    isPending: countPending,
    refetch: refetchCount,
  } = useInstitutionObservability(institution.id)

  // What this institution runs on: the header's data-residency line and its
  // storage chip both read it, and bundle 13 puts that line in the header
  // rather than in the tab. The Infrastructure tab asks for the same key, so
  // opening the tab does not fetch it twice. A reader without
  // infrastructure.read gets no answer and no chip — the header simply says
  // less, rather than raising a refusal over a line nobody asked for.
  const { data: infrastructure } = useInfrastructure(institution.id)

  // Held here rather than inside the modal, so that the drawn "Safe to close"
  // is true: closing the modal mid-run leaves the run going, and reopening it
  // lands back on the run or on the link it produced.
  const profileExport = useProfileExport(institution.id)

  const act = useMutation({
    mutationFn: async (input: {
      path: string
      body?: Record<string, unknown>
    }) =>
      apiClient.post(
        `/platform/tenants/${institution.id}/${input.path}`,
        input.body ?? {},
        { access_token: true }
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["platform"] })
      void queryClient.invalidateQueries({
        queryKey: ["platform-observability"],
      })
    },
    onError: (e) => toast.error(writeFailure(e)),
  })

  /*
   * NO ESCAPE HANDLER, AND NO SCRIM CLICK — Bundle 75: "DRAWERS CLOSE ONLY
   * FROM THEIR CLOSE BUTTON: the institution drawer, ticket drawer and report
   * viewer no longer close on a scrim click; the duplicate back-arrow in the
   * institution and ticket drawers is gone."
   *
   * THIS LOOKS LIKE IT CONTRADICTS Q114 ("every dismissible overlay takes
   * Escape") AND DOES NOT. Q114's own sweep defines dismissible as a
   * full-bleed `inset: 0` element with an onClick, and requires the key of
   * exactly those. Taking the click off the scrim below takes this drawer out
   * of that set, so the ruling no longer reaches it — which is why this file
   * also comes off the sweep's WIRED list rather than being exempted from it.
   * A drawer with one way out is the later and more specific ruling of the two.
   *
   * WHAT IT COSTS: a keyboard user has to reach the ✕ rather than pressing
   * Escape. The drawer holds a school's lifecycle actions, and a stray Escape
   * over a half-filled form closing it is what the ruling is answering.
   */

  const badge = lifecycleBadge(institution.status)
  const chip = storageChip(infrastructure?.fileStorage)

  /*
   * THE DIALOGS STAY OUTSIDE THE PANEL. Each is a plain `position: fixed`
   * card, not a portal, and the panel carries a `transform` — which makes
   * it the containing block for its fixed descendants AND clips them with
   * its `overflow: hidden`. Inside the panel they would be trapped in it,
   * so the shell renders them as its siblings, which is where they have
   * always been.
   */
  const overlays = (
    <>
      {openingSession && (
        <SupportSessionDialog
          tenantId={institution.id}
          name={institution.name}
          slug={institution.slug}
          onReason={setReason}
          onClose={() => setOpeningSession(false)}
          onOpened={setSession}
        />
      )}

      {session !== null && (
        <SupportSessionFrame
          session={session}
          institution={institution.name}
          slug={institution.slug}
          reason={reason}
          onEnd={() => setSession(null)}
        />
      )}

      {escalating && (
        <EscalateDialog
          tenantId={institution.id}
          name={institution.name}
          onClose={() => setEscalating(false)}
        />
      )}

      {exporting && (
        <ExportProfileDialog
          name={institution.name}
          profileExport={profileExport}
          onClose={() => {
            setExporting(false)
            profileExport.dismiss()
          }}
        />
      )}
    </>
  )

  return (
    <InstitutionDrawerShell
      ariaLabel={institution.name}
      overlays={overlays}
      alreadyOpen={alreadyOpen}
    >
      <header
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          padding: "18px 26px",
          borderBottom: "1px solid var(--line-strong)",
          background: "var(--card)",
        }}
      >
        {/*
            THE DUPLICATE BACK-ARROW IS GONE (Bundle 75). It called the same
            `onClose` as the ✕ in the header, so the drawer drew two controls
            for one act and announced the second as "Back to the estate" —
            which read as navigation rather than as closing what is open.
          */}

        <div style={{ minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                fontSize: 18,
                fontWeight: 600,
                letterSpacing: "-0.015em",
                whiteSpace: "nowrap",
                color: "var(--txt)",
              }}
            >
              {institution.name}
            </div>
            <span
              className="qhub-mono"
              style={{
                fontSize: 10.5,
                letterSpacing: ".06em",
                padding: "4px 9px",
                borderRadius: 7,
                ...badge.tone,
              }}
            >
              {badge.label}
            </span>
          </div>
          <div
            style={{
              fontSize: 12,
              color: "var(--txt3)",
              marginTop: 2,
              whiteSpace: "nowrap",
            }}
          >
            {headerMeta(institution, lastCapture(observability?.series))}
          </div>

          {/*
            WHO DEPLOYED THIS SCHOOL — MI:2411, and the drawer shipped without
            it. The canvas draws an avatar, "Deployed by {name}{ · day}" and an
            OWNER pill, under the meta line and above the data-residency row.

            IT IS A CONTROL, and its destination exists: `dOwnHist` is
            `setState({ dTab: "audit" })`, so the row opens the Audit tab —
            which ships. That is why this is a button rather than a line of
            text.

            `deployedBy` is null on the estate list, which does not carry it,
            and null for a school with no provisioning row. The canvas words
            the second case ("not recorded"), so the row draws either way
            rather than vanishing and leaving the school looking unowned.
          */}
          <button
            type="button"
            onClick={() => setTab("audit")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              marginTop: 5,
              cursor: "pointer",
              background: "transparent",
              border: "none",
              padding: 0,
              font: "inherit",
              textAlign: "left",
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: 18,
                height: 18,
                borderRadius: 99,
                background:
                  institution.deployedBy == null
                    ? "var(--panel)"
                    : "var(--accent-soft)",
                color:
                  institution.deployedBy == null
                    ? "var(--txt4)"
                    : "var(--accent)",
                fontSize: 8.5,
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flex: "0 0 18px",
              }}
            >
              {institution.deployedBy == null
                ? ""
                : ownerInitials(institution.deployedBy.name)}
            </span>

            <span style={{ fontSize: 12, color: "var(--txt2)" }}>
              Deployed by{" "}
              <b style={{ fontWeight: 600, color: "var(--txt)" }}>
                {ownerName(institution.deployedBy)}
              </b>
              {ownerWhen(institution.deployedBy)}
            </span>

            <span
              style={{
                fontFamily: "'Geist Mono', monospace",
                fontSize: 9,
                letterSpacing: ".07em",
                padding: "2px 6px",
                borderRadius: 999,
                color: "var(--accent)",
                background: "var(--accent-soft)",
              }}
            >
              OWNER
            </span>
          </button>

          {/* Where this school's data actually sits (bundle 13, README:1510
                -1513). The canvas draws it under the meta line behind the
                database cylinder, and the drawn icon is lifted with it. */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              fontSize: 11.5,
              color: "var(--txt4)",
              marginTop: 3,
              whiteSpace: "nowrap",
            }}
          >
            <svg
              width="11"
              height="11"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--txt4)"
              strokeWidth="1.8"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <ellipse cx="12" cy="6" rx="7" ry="2.6" />
              <path d="M5 6v12c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6V6" />
              <path d="M5 12c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6" />
            </svg>
            {dataHome(
              infrastructure?.database,
              institution.dedicatedDatabaseServer
            )}
          </div>
        </div>

        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            gap: 9,
            alignItems: "center",
          }}
        >
          <button
            type="button"
            onClick={() => setOpeningSession(true)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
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
            Open tenant console
          </button>

          <button
            type="button"
            onClick={() => setEscalating(true)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: "var(--accent-soft)",
              color: "var(--accent)",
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
            Escalate
          </button>

          {institution.status === "SUSPENDED" && (
            <Pill tone="neg">SUSPENDED · portal closed</Pill>
          )}
          {institution.status === "ARCHIVED" && (
            <Pill tone="muted">ARCHIVED · data retained 24 months</Pill>
          )}
          {institution.maintenance?.active && (
            <Pill tone="warn">IN MAINTENANCE</Pill>
          )}

          {/* The file-storage warning, drawn beside the lifecycle chips and
                clickable through to the tab that can do something about it
                (MI:2199). It appears only over the warning line, so a chip in
                the header always means a school worth looking at. */}
          {chip !== null && (
            <button
              type="button"
              onClick={() => setTab("infra")}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 7,
                background: "var(--neg-bg)",
                color: "var(--neg)",
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: ".05em",
                padding: "10px 14px",
                borderRadius: 10,
                whiteSpace: "nowrap",
                border: "none",
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              {chip}
            </button>
          )}

          {/*
              THE REFRESH THAT FAILED, not the read that did (MI:2432). §3:
              the drawer keeps showing what it has and says so here, so the
              operator keeps their tab and their place instead of being
              dropped onto the failure card they did not ask for. Clicking it
              retries.
            */}
          {stale !== null && (
            <button
              type="button"
              onClick={stale.onRetry}
              title="Retry"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 7,
                background: "var(--warn-bg)",
                color: "var(--warn)",
                fontSize: 11.5,
                fontWeight: 500,
                padding: "9px 12px",
                borderRadius: 10,
                whiteSpace: "nowrap",
                border: "none",
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              {drawerStaleChip(stale.at)}
            </button>
          )}

          <div
            style={{
              width: 1,
              height: 22,
              background: "var(--divider)",
              margin: "0 2px",
            }}
          />

          <button
            type="button"
            onClick={onClose}
            title="Close"
            aria-label="Close"
            style={{
              width: 38,
              height: 38,
              borderRadius: 11,
              border: "1px solid var(--line-strong)",
              background: "var(--panel)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <svg
              style={{ stroke: "var(--icon-strong)" }}
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      </header>

      {/*
       * NO `?? institution.name` ON THE SHORT NAMES BELOW — B207 ask 11's
       * second half.
       *
       * Seven of these carried that fallback and not one of them could fire.
       * `shortName` is `z.string()` on the institution schema because the
       * SERVER already resolves it: stored short name, else the capitals of
       * the school's name, else the name cut to twenty characters. The
       * fallback was a second copy of a resolver that had already run, and it
       * read as a guard against a null that cannot arrive.
       *
       * It also hid the real defect for a long time, because it looked like
       * the place a missing name was handled — so the question "what if
       * nobody confirmed this name?" appeared to be answered here. It was
       * not: `shortNameConfirmed` answers it, and only the go-live card acts
       * on it (ask 11 scopes the full-name rule to that card and "nowhere
       * else"). The tabs below are unchanged: they take the resolved name,
       * as they always did.
       *
       * `SettlementsTab` below never carried the fallback, which is the
       * shape the other seven now match.
       */}
      <div style={{ flex: "1 1 auto", minHeight: 0, display: "flex" }}>
        <DrawerMenu
          tab={tab}
          onTab={(next) => {
            // Clear 2. Wraps `setTab` rather than replacing it, so the jump's
            // own tab switch keeps the banner it is raising.
            clearJump()
            setTab(next)
          }}
          tenantId={institution.id}
        />

        {/*
         * ASK 6: the banner is OUTSIDE the scroll container and above it, as
         * the first child of this column. Inside the body it would scroll
         * away on the first flick — exactly when an operator dropped on an
         * unfamiliar tab still needs it.
         */}
        <div
          style={{
            flex: "1 1 auto",
            minWidth: 0,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
          }}
        >
          {banner !== null && (
            <GoLiveJumpBanner
              origin={banner}
              onBack={() => {
                // Clear 1, and the only one that also moves the operator.
                clearJump()
                setTab("overview")
                backToChecklist(document, window.setTimeout)
              }}
            />
          )}

          <div
            ref={bodyRef}
            style={{
              flex: "1 1 auto",
              minWidth: 0,
              minHeight: 0,
              overflowY: "auto",
              padding: "20px 26px 30px",
            }}
          >
            {tab === "overview" && (
              <OverviewTab
                institution={institution}
                onAudit={() => setTab("audit")}
                onGoLiveJump={jumpToFix}
              />
            )}

            {tab === "students" && (
              <PeopleTab
                tenantId={institution.id}
                kind="students"
                shortName={institution.shortName}
              />
            )}
            {tab === "lecturers" && (
              <PeopleTab
                tenantId={institution.id}
                kind="lecturers"
                shortName={institution.shortName}
              />
            )}

            {tab === "features" && (
              <FeatureFlagsTab tenantId={institution.id} />
            )}
            {tab === "maint" && <MaintenanceTab institution={institution} />}

            {tab === "infra" && (
              <InfrastructureTab
                tenantId={institution.id}
                institution={institution.name}
                slug={institution.slug}
              />
            )}

            {/* The school AND its readable short name: the month rows read
                "₦x to KASU" and the by-school revenue table beside them
                quotes the same name, so both take it from the one place the
                console payload resolves it (TenantController::present). The
                estate revenue half still crosses every school and still
                takes no tenant — see the note at the top of SettlementsTab. */}
            {/* The same component the console's own ACADEMICS view mounts
                (src/app/(platform)/platform/programmes/page.tsx). It takes
                only the school's id — the header and the picker are the
                mounting surface's, and in here the drawer already supplies
                both. */}
            {tab === "programmes" && (
              <ProgrammesScreen
                tenantId={institution.id}
                /* B144 §B1's link: "the Lecturers tab" is this drawer's. */
                onOpenLecturers={() => setTab("lecturers")}
              />
            )}

            {/* B132 §3's two signposts, in the canvas's own order: Fee
                collection at 10, Website at 11. */}
            {tab === "collect" && (
              <FeeCollectionTab
                tenantId={institution.id}
                schoolShortName={institution.shortName}
              />
            )}

            {tab === "site" && <WebsiteTab tenantId={institution.id} />}

            {tab === "regform" && <RegformTab tenantId={institution.id} />}

            {tab === "stream" && (
              <StreamingTab
                tenantId={institution.id}
                schoolShortName={institution.shortName}
              />
            )}

            {tab === "calendar" && (
              <AcademicCalendarTab
                tenantId={institution.id}
                schoolShortName={institution.shortName}
              />
            )}

            {tab === "settlements" && (
              <SettlementsTab
                tenantId={institution.id}
                shortName={institution.shortName}
                schoolName={institution.name}
                /* B132 §3's signpost row belongs here and only here — B94 §12
                 puts "Open full screen ↗" on drawer tabs and nowhere else. */
                inDrawer
              />
            )}

            {tab === "contract" && (
              <FeesContractTab
                tenantId={institution.id}
                school={institution.name}
                short={institution.shortName}
              />
            )}
            {tab === "payments" && (
              <PaymentsTab
                tenantId={institution.id}
                schoolShortName={institution.shortName}
                onSettlements={openSettlementTerms}
              />
            )}
            {tab === "media" && <MediaTab tenantId={institution.id} />}
            {tab === "audit" && (
              <AuditTab
                tenantId={institution.id}
                institution={institution.name}
                owner={institution.deployedBy?.name ?? null}
              />
            )}
            {tab === "billing" && <BillingTab tenantId={institution.id} />}

            {tab === "tickets" && (
              <TicketsTab
                tenantId={institution.id}
                institution={institution.name}
              />
            )}

            {tab === "import" && (
              <BulkImportTab
                tenantId={institution.id}
                institution={institution.name}
              />
            )}
          </div>
        </div>
      </div>

      <footer
        style={{
          flex: "0 0 auto",
          display: "flex",
          alignItems: "center",
          gap: 16,
          padding: "13px 26px",
          borderTop: "1px solid var(--line-strong)",
          background: "var(--card)",
        }}
      >
        <div
          className="qhub-mono"
          style={{
            fontSize: 11.5,
            color: "var(--txt3)",
            whiteSpace: "nowrap",
          }}
        >
          {tenantRef(institution.uuid)}
        </div>
        <div
          style={{
            fontSize: 12,
            color: "var(--txt4)",
            whiteSpace: "nowrap",
          }}
        >
          {`DPA signed · data resides in ${UNMEASURED}`}
        </div>

        <div
          style={{
            marginLeft: "auto",
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <FooterAction onClick={() => setExporting(true)}>
            Export profile
          </FooterAction>

          <FooterAction onClick={() => setTab("audit")}>
            View audit log
          </FooterAction>

          <div
            style={{
              width: 1,
              height: 20,
              background: "var(--divider)",
              margin: "0 4px",
            }}
          />

          {institution.status === "ACTIVE" && (
            <>
              <FooterAction
                tone="neg"
                onClick={async () => {
                  const students = await suspendLearners(
                    countPending,
                    observability?.current.students,
                    async () => (await refetchCount()).data?.current.students
                  )

                  const ok = await confirm(
                    suspendConfirm(institution.name, students)
                  )

                  if (ok) act.mutate({ path: "suspend" })
                }}
              >
                Suspend tenant
              </FooterAction>

              <FooterAction
                onClick={async () => {
                  const ok = await confirm(archiveConfirm(institution.name))

                  if (ok) act.mutate({ path: "archive" })
                }}
              >
                Archive
              </FooterAction>
            </>
          )}

          {institution.status !== "ACTIVE" && (
            <FooterAction
              tone="accent"
              onClick={async () => {
                const ok = await confirm(resumeConfirm(institution.name))

                if (ok) act.mutate({ path: "resume" })
              }}
            >
              {institution.status === "ARCHIVED" ? "Restore" : "Resume tenant"}
            </FooterAction>
          )}

          {/*
              Drawn beside Resume for a suspended tenant too (MI:3359-3360),
              but withheld there: requestOffboarding refuses anything that is
              not ARCHIVED ("Archive this institution first."), so the drawn
              suspended placement is a control that can only ever be refused.
            */}
          {institution.status === "ARCHIVED" && (
            <FooterAction
              tone="neg"
              onClick={async () => {
                why.current = ""

                const ok = await confirm(
                  offboardRequest(institution.name, (value) => {
                    why.current = value
                  })
                )

                if (ok) act.mutate(offboardPost(why.current))
              }}
            >
              Offboard…
            </FooterAction>
          )}
        </div>
      </footer>
    </InstitutionDrawerShell>
  )
}

/* ── the drawer's chrome, as drawn (MI:2170-2203, 8038-8040) ──────────── */

/**
 * A slot that is drawn but has nothing measuring it.
 *
 * The same em dash the estate table draws in its REGION column
 * (InstitutionsView.tsx) and the suspend beat draws for a learner count it
 * could not read: drawn, left unmeasured, never filled with a guess.
 */
const UNMEASURED = "—"

/**
 * The line under the institution's name (MI:8038):
 * "{country} · {email} · prod · tenant since {date} · last sync {date}".
 *
 * Country is the one slot with nothing behind it — no country or region is
 * recorded against a tenant anywhere in the platform, which is why bundle 16
 * dropped REGION from the estate table (README:1577) and why the table's own
 * region cell is an em dash — so it renders as the em dash rather than as a
 * guess off the regulator or a domain suffix.
 *
 * The rest are read: the school's support address, the day it was
 * provisioned, and the day of the last metric capture. "prod" is drawn and
 * stays: it is a statement about this console, which manages production
 * tenants and nothing else, not a figure about the school.
 *
 * The last-sync slot takes the em dash, never the word "never", when there is
 * no day to show. The series behind it is the drawer's 30-day window
 * (useInstitutionObservability defaults to days = 30, and the endpoint filters
 * captured_at to that window), so an empty series cannot tell a tenant that
 * has never been captured from one whose captures stopped five weeks ago. The
 * estate table's LAST CAPTURE reads a different, unwindowed source — the
 * newest metric row per tenant with no date filter — so saying "never" here
 * would contradict the very row this drawer was opened from. The em dash says
 * only what is true: this drawer cannot read a last sync.
 */
export function headerMeta(
  institution: Institution,
  lastSync: string | null
): string {
  const provisioned = institution.provisionedAt ?? institution.createdAt
  const since = provisioned === null ? "" : dayYearWat(provisioned)

  return [
    UNMEASURED,
    institution.supportEmail ?? UNMEASURED,
    "prod",
    `tenant since ${since === "" ? UNMEASURED : since}`,
    `last sync ${lastSync ?? UNMEASURED}`,
  ].join(" · ")
}

/**
 * The day of the most recent metric capture in the window this drawer asked
 * for, or null when the window holds none.
 *
 * Null is "nothing to show", not "never captured": the window is the last
 * thirty days, so a tenant last captured in July comes back empty here while
 * the estate row it was opened from still reads that July day. The meta line
 * therefore draws the em dash for this null rather than a word that would
 * claim more than the window can support.
 */
export function lastCapture(series: MetricPoint[] | undefined): string | null {
  const at = series?.[series.length - 1]?.capturedAt ?? null

  if (at === null) return null

  const day = dayWat(at)

  return day === "" ? null : day
}

/**
 * Where this institution's data lives (MI:6871), the data-residency line
 * bundle 13 puts in the drawer header (README:1510-1513).
 *
 * Read from the infrastructure answer where there is one, and from the
 * institution's own dedicated-server flag before it lands — the record knows
 * WHETHER, never where ("the API deliberately does not send the host"), so
 * the host waits for the tab's own endpoint.
 *
 * Two departures from the drawn string, both forced by what is true here:
 * the region is the em dash, because nothing on the platform records one; and
 * the CA segment takes the Infrastructure tab's own two-sided wording
 * ("CA verified" / "no CA bundle") rather than asserting a verified bundle
 * that may not exist. "tenant-run backups" on a dedicated server is the
 * position the console already states in the provisioning wizard — "Their
 * hardware, their region, their backups".
 */
export function dataHome(
  database: Infrastructure["database"] | undefined,
  dedicated: boolean
): string {
  if (!(database?.dedicated ?? dedicated)) {
    return `Shared cluster · ${UNMEASURED} region · managed backups`
  }

  const ca =
    database === undefined
      ? UNMEASURED
      : database.sslVerified
        ? "CA verified"
        : "no CA bundle"

  return [
    "Dedicated server",
    database?.host ?? UNMEASURED,
    `${UNMEASURED} region`,
    ca,
    "tenant-run backups",
  ].join(" · ")
}

/**
 * The header's storage chip (MI:2199), or null when there is nothing to warn
 * about.
 *
 * FILE storage, not the database: they have separate ceilings, and a school
 * can have a small database and a full bucket. The line is the API's own —
 * `warnAtPercent` is served precisely so no screen hardcodes 85 — and the
 * percentage it warns at is the one the chip shows.
 *
 * Null with no quota set, because a percentage of no ceiling is not a
 * percentage: that school's exposure is drawn on the Infrastructure tab as
 * "no quota set — nothing warns before the disk does", which is a different
 * sentence from this one.
 */
/**
 * The initials in the header's owner avatar — MI's `dOwnHIni`.
 *
 * The canvas splits on spaces AND dots, so "A. Rivera" gives "AR" rather than
 * ".R": an operator recorded with an initial in their username is the common
 * case, and the dot is not a letter. Two at most, as drawn.
 */
/*
 * Re-exported, not defined here any more: it moved to `deployment-owner.ts`
 * with the rest of the DEPLOYMENT card's derivations, so the header row and
 * that card cannot draw different initials for the same person.
 */
export { ownerInitials }

/**
 * The name in "Deployed by …", or the canvas's own words for an unrecorded one.
 *
 * "not recorded" IS DRAWN (`dOwnName`'s else branch), which is why this row
 * ships at all for a school with no provisioning row: the absent case has
 * wording, so the row states the gap instead of disappearing and leaving an
 * operator to wonder whether anyone owns the school.
 */
export function ownerName(deployedBy: Institution["deployedBy"]): string {
  return deployedBy?.name ?? "not recorded"
}

/**
 * " · 13 Sep" — the day the school was deployed, appended to the name.
 *
 * `dOwnHWhen` is `" · " + stamp(o.at).split(" · ")[0]`, i.e. the DAY half of
 * the canvas's stamp and not its time, so this is `dayWat` and not
 * `dayTimeWat`. Empty when there is no row and when the row carries no
 * timestamp — a separator with nothing after it is worse than no separator.
 */
export function ownerWhen(deployedBy: Institution["deployedBy"]): string {
  const at = deployedBy?.at

  if (at === null || at === undefined) return ""

  const day = dayWat(at)

  return day === "" ? "" : ` · ${day}`
}

export function storageChip(
  storage: Infrastructure["fileStorage"] | undefined
): string | null {
  if (storage === undefined || storage === null) return null

  const percent = storage.usedPercent

  if (percent === null || percent < storage.warnAtPercent) return null

  return `STORAGE ${percent}% · quota`
}

/**
 * The footer's tenant reference (MI:8039): "TEN-2F6F0F · prod".
 *
 * Off the uuid rather than the numeric id, because the reference an operator
 * reads out to somebody else should not be a row number, and the uuid is the
 * identifier that survives a database move.
 */
export function tenantRef(uuid: string): string {
  return `TEN-${uuid.replace(/-/g, "").toUpperCase().slice(0, 6)} · prod`
}

/**
 * The count the suspend beat quotes.
 *
 * "—" is the sentence for a count that could not be READ — the tenant
 * database did not answer, and the stat strip says so — not for one that has
 * simply not arrived yet. The first read takes a moment, and an operator who
 * clicks inside it is owed the number, not the em dash, so a click that
 * arrives early waits for the read instead of quoting a gap that isn't one.
 */
export async function suspendLearners(
  pending: boolean,
  read: number | undefined,
  reread: () => Promise<number | undefined>
): Promise<number | undefined> {
  return pending ? await reread() : read
}

/**
 * The beat before an institution's portal closes, worded as drawn (MI:6241).
 *
 * Exported so the words can be read without a DOM to click in. They are the
 * point: what closes, when it closes, that nothing is lost, and that somebody
 * on the other end is told. The count is the same one the Overview stat strip
 * shows, because "how many people is this about" is the first thing the
 * operator weighs.
 */
export function suspendConfirm(
  institution: string,
  students: number | undefined
): ConfirmRequest {
  return {
    title: `Suspend ${institution}?`,
    body: `Suspension closes the tenant portal on its very next request — ${learnerCount(students)} learners and all staff lose access mid-session. Data, billing and history are untouched. You can resume at any time; resuming is immediate. This action is logged and the tenant's primary admin is notified.`,
    label: "Suspend tenant",
    danger: true,
  }
}

/** An unread count is "—", never a zero that reads like a measurement. */
export function learnerCount(students: number | undefined): string {
  return students === undefined ? "—" : students.toLocaleString()
}

/** Archiving, worded as drawn (MI:6255) — the good-standing exit, not deletion. */
export function archiveConfirm(institution: string): ConfirmRequest {
  return {
    title: `Archive ${institution}?`,
    body: "Archiving is for institutions leaving the platform in good standing: the portal closes, data is kept in full for 24 months (NDPR retention), invoices remain collectable, and the tenant can be restored without loss. After 24 months data is erased on schedule.",
    label: "Archive tenant",
    danger: true,
  }
}

/**
 * Reopening, worded as drawn (MI:6247-6249).
 *
 * The draft wires this same confirm to Resume (suspended) and Restore
 * (archived) — one reopening, asked for the same way — and it is not drawn in
 * the danger tone, because reopening a portal is not the dangerous direction.
 */
export function resumeConfirm(institution: string): ConfirmRequest {
  return {
    title: `Resume ${institution}?`,
    body: "The portal reopens immediately for all learners and staff. The suspension stays in the audit history.",
    label: "Resume tenant",
  }
}

/** Asking for an offboarding, worded as drawn (MI:6261-6263). */
export function offboardConfirm(institution: string): ConfirmRequest {
  return {
    title: `Request offboarding of ${institution}?`,
    body: "Requesting only asks — no clock starts. A second owner must approve (you cannot approve your own request); approval starts the 30-day clock; a full export must be delivered to the institution before erasure is even possible; erasure writes a certificate counting everything destroyed. Cancelling is available right up to erasure.",
    label: "Request offboarding",
    danger: true,
  }
}

/**
 * The reason is what the second owner weighs, so it has to say something.
 *
 * Twenty characters, as ruled (README:1505-1507): "Offboard confirm gains a
 * required reason field (min 20 chars)". That ruling overturns the five-
 * character floor this held before, borrowed from the portal's "Return with
 * reason" modal (Results.tsx) — a returned mark can be sent back with a word,
 * but this is the only path that ends in erasure, and the answer has to
 * justify the certificate it lands in.
 *
 * Counted in code points, not in UTF-16 units. The control is the API's
 * `min:20`, which Laravel measures with mb_strlen — code points — so a
 * `String.length` here would disagree with it above the basic plane: ten emoji
 * are twenty units to JavaScript and ten characters to PHP, which would open
 * this affirmative on a reason the post then refuses with a bare 422. The
 * spread iterates code points, so both sides count the same thing.
 */
export function offboardReasonReady(reason: string): boolean {
  return [...reason.trim()].length >= 20
}

/**
 * What the request actually posts.
 *
 * The reason is not optional at the other end — requestOffboarding validates
 * it `required` — so a request that left it behind would be refused with a
 * generic failure toast and the operator would have no idea which field they
 * were supposed to have filled. It rides trimmed, because the whitespace the
 * gate above ignores is not part of anybody's reason.
 */
export function offboardPost(reason: string): {
  path: string
  body: Record<string, unknown>
} {
  return { path: "offboard", body: { reason: reason.trim() } }
}

/**
 * The offboarding request, drawn as a confirm and collecting the one thing
 * the drawn confirm does not: why (README:1505-1507, ruling 23).
 *
 * It goes through the ONE shared confirm, like every other consequential act
 * on this console — the drawn confirm is itself a `confirm({…})` call
 * (MI:6261), and a second dialog hand-copied beside it is the drift the
 * shared one exists to prevent. The field is the drawn "Return with reason"
 * modal's field (Institution Portal.dc.html:997): a textarea, the ruled
 * question as its placeholder, and an affirmative that stays out of reach
 * until the reason is long enough to be one.
 *
 * The label carries the same sentence rather than a shorter caption of it:
 * ConfirmProvider renders it as the textarea's aria-label only, so anything
 * else would read the field out as something other than what it says on
 * screen.
 */
export function offboardRequest(
  institution: string,
  onChange: (value: string) => void
): ConfirmRequest {
  return {
    ...offboardConfirm(institution),
    field: {
      label:
        "Why is this institution leaving? This lands in the erasure certificate.",
      placeholder:
        "Why is this institution leaving? This lands in the erasure certificate.",
      initial: "",
      multiline: true,
      ready: offboardReasonReady,
      onChange,
    },
  }
}

/** One control in the drawer's footer bar. */
function FooterAction({
  children,
  onClick,
  tone,
}: {
  children: React.ReactNode
  onClick: () => void
  tone?: "neg" | "accent"
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 7,
        border: `1px solid ${tone === "accent" ? "var(--accent)" : "var(--line-strong)"}`,
        background: "transparent",
        color:
          tone === "neg"
            ? "var(--neg)"
            : tone === "accent"
              ? "var(--accent)"
              : "var(--txt2)",
        fontSize: 12.5,
        fontWeight: 500,
        padding: "9px 14px",
        borderRadius: 10,
        cursor: "pointer",
        whiteSpace: "nowrap",
        fontFamily: "inherit",
      }}
    >
      {children}
    </button>
  )
}

function Pill({
  children,
  tone,
}: {
  children: React.ReactNode
  tone: "neg" | "warn" | "muted"
}) {
  const tones = {
    neg: { color: "var(--neg)", background: "var(--neg-bg)" },
    warn: { color: "var(--warn)", background: "var(--warn-bg)" },
    muted: { color: "var(--txt3)", background: "var(--panel)" },
  } as const

  return (
    <span
      style={{
        display: "flex",
        alignItems: "center",
        gap: 7,
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: ".05em",
        padding: "10px 14px",
        borderRadius: 10,
        whiteSpace: "nowrap",
        ...tones[tone],
      }}
    >
      {children}
    </span>
  )
}

function lifecycleBadge(status: string) {
  if (status === "SUSPENDED") {
    return {
      label: "SUSPENDED",
      tone: { color: "var(--neg)", background: "var(--neg-bg)" },
    }
  }
  if (status === "ARCHIVED") {
    return {
      label: "ARCHIVED",
      tone: { color: "var(--txt3)", background: "var(--panel)" },
    }
  }
  if (status === "PROVISIONING") {
    return {
      label: "PROVISIONING",
      tone: { color: "var(--warn)", background: "var(--warn-bg)" },
    }
  }

  return {
    label: "ACTIVE",
    tone: { color: "var(--accent)", background: "var(--accent-soft)" },
  }
}

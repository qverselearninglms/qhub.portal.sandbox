"use client"

import { useEffect, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { zodResolver } from "@hookform/resolvers/zod"
import { Controller, useForm, useWatch } from "react-hook-form"

import {
  useProvisionInstitution,
  useProvisioningProgress,
  useRetryProvisioning,
} from "@/modules/institutions/hooks/use-institution-mutations"
import { ProvisioningPanel } from "@/modules/institutions/components/ProvisioningPanel"
import { provisionInstitutionSchema } from "@/modules/institutions/schemas"
import { categoriesAfterTypeChange } from "@/modules/institutions/wizardAdmin"
import {
  prefillFromRuns,
  provisioningRunKeys,
  provisioningRunsService,
} from "@/modules/institutions/services/provisioningRuns.service"
import type { ProvisionInstitutionPayload } from "@/modules/institutions/types"
import type { InstitutionType } from "@/modules/institutions/types"
import {
  AWARD_TYPE_OPTIONS,
  CALENDAR_UNIT_OPTIONS,
  CATEGORY_DEFAULTS,
  DEFAULT_BRAND_COLORS,
  INSTITUTION_TYPE_OPTIONS,
  PROGRAM_CATEGORY_OPTIONS,
  REGULATOR_OPTIONS,
  categoriesForType,
} from "@/modules/institutions/components/onboarding-options"
import {
  ADMIN_EMAIL_CAPTION,
  ADMIN_EMAIL_LABEL,
  ADMIN_NAME_LABEL,
  ADMIN_NAME_PLACEHOLDER,
  adminEmailPlaceholder,
  COURSES_NOTE,
  customHostDefault,
  DEFAULT_LEVELS,
  DEFAULT_ROLL_METHOD,
  HOST_LABEL,
  HOST_PLACEHOLDER,
  hostHint,
  LEVEL_OPTIONS,
  LEVELS_LABEL,
  levelsNote,
  OFFICIAL_DOMAIN_CAPTION,
  OFFICIAL_DOMAIN_LABEL,
  OFFICIAL_DOMAIN_PLACEHOLDER,
  provisionedHost,
  provisionPayload,
  ROLL_METHOD_CARDS,
  ROLL_METHOD_LABEL,
  ROLL_METHOD_NOTE,
  SHORT_NAME_CONFIRMED_PILL,
  SHORT_NAME_LABEL,
  SHORT_NAME_PLACEHOLDER,
  SHORT_NAME_SUGGESTED_PILL,
  shortNameState,
  DEFAULT_SITE_THEME,
  SITE_BLOCK_LABEL,
  SITE_BLOCK_NOTE,
  SITE_LOCKED_SECTIONS_REST,
  SITE_LOCKED_SECTIONS_STRONG,
  SITE_MIN_SECTIONS,
  SITE_TEMPLATE_CAPTION,
  SITE_THEME_LABEL,
  siteHidingWouldEmptyThePage,
  siteSectionsLabel,
  shortNameUseLabel,
  typedShortName,
  WIZARD_STEP_FIELDS,
  feesStepNote,
  PROVISIONED_DONE,
  WIZARD_STEPS,
} from "@/modules/institutions/wizardAdmin"
import {
  instantHost,
  INSTANT_HOST_SUFFIX,
  suggestSlug,
} from "@/lib/tenant/instantHost"
import {
  INSTANT_ENABLED,
  REVIEW_STEP_LABEL,
  WizardReview,
} from "@/modules/institutions/components/WizardReview"
import {
  HIDEABLE_SECTIONS,
  SECTION_TYPES,
  THEMES,
} from "@/modules/platform-websites/types"
import { FeesContractTab } from "@/modules/institutions/drawer/FeesContractTab"
import { WizardFeesStep } from "@/modules/institutions/components/WizardFeesStep"
import { defaultContractFees } from "@/modules/institutions/components/wizardContract"
import type { ProgramCategory } from "@/modules/program-setup/types"

/**
 * THE FIVE STEPS — B140 §1, and the ONE list everything reads.
 *
 * ===================================================================
 * THE BAR AND THE COUNTER CANNOT DISAGREE AGAIN
 * ===================================================================
 * Production drew seven chips over a footer that read "Step 1 of 6", because
 * the bar read `STEPPER` and the counter read `STEPS` and the two were
 * different arrays. §1 rules the footer "is computed from the same list the
 * bar draws", so there is now one list: the four collecting steps plus
 * Review. The bar maps it, the footer counts it, `WIZARD_STEP_FIELDS` is
 * indexed by it, and `isLastStep` is its end.
 *
 * ===================================================================
 * FEES & CONTRACT IS A REAL STEP NOW, NOT A TRAILING CHIP
 * ===================================================================
 * It was a chip outside the form because the step had nothing it could do
 * before the tenant existed — `fee_contracts` is a tenant table — so it ran
 * after provisioning and the bar drew it last to keep it visible.
 *
 * §4 changed what the step has to do rather than when the tables appear: it
 * COLLECTS the three facts Review then lists back ("{Fee} · {amount} ·
 * {owner} · {when raised}"), and `ContractFeeProvisioner` applies them as it
 * creates the rows. Collecting answers needs no tenant, so the step joins the
 * form at §1's position and Review is last — "always last, and the only step
 * with Provision tenant".
 *
 * The real builder still mounts the instant the run succeeds, which is where
 * the sections the wizard does not collect are set and where the contract is
 * published. §4's own sentence is the signpost for it.
 */
const STEPS = [...WIZARD_STEPS, REVIEW_STEP_LABEL]

/**
 * Onboards an institution, lifted from the draft.
 *
 * Split across steps because the answers are not interchangeable: the academic
 * profile decides what actually gets provisioned — how many periods the
 * calendar has and what they are called, which structural nodes exist, whether
 * a certificate template is created — while branding and the admin account are
 * independent of it. One wall of fields hid that distinction.
 *
 * The primary admin is invited, never handed a password (D8a): the last step
 * collects their name and work email (MI39:3588-3596), and step 1's drawn
 * "Official domain" is the staff email-domain rule their address is held to.
 */
export function ProvisionInstitutionDialog() {
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState(0)
  const provision = useProvisionInstitution()
  const queryClient = useQueryClient()

  const form = useForm<ProvisionInstitutionPayload>({
    resolver: zodResolver(provisionInstitutionSchema),
    mode: "onTouched",
    defaultValues: {
      name: "",
      // Left empty, not seeded with the derived initials: the field SHOWS the
      // suggestion (shortNameState resolves it from the name) and the form
      // holds it only once the operator has made it theirs. A seeded default
      // would be a value nobody looked at, which is the whole defect §A1
      // closes.
      shortName: "",
      slug: "",
      domain: "",
      plan: "",
      programCategories: ["DEGREE"],
      awardTypes: ["DEGREE_CERTIFICATE", "TRANSCRIPT"],
      regulator: "NUC",
      calendarUnit: "SEMESTER",
      periodsPerSession: 2,
      // Year 1–4 and Excel / CSV, as the canvas seeds them (MI:4703).
      levels: [...DEFAULT_LEVELS],
      rollMethod: DEFAULT_ROLL_METHOD,
      tagline: "",
      websiteUrl: "",
      logoUrl: "",
      supportEmail: "",
      supportPhone: "",
      branding: { colors: { ...DEFAULT_BRAND_COLORS }, fontFamily: "" },
      // B114's reference look, and `sites.theme`'s own column default, so an
      // operator who never opens the block gets the same site the seeder
      // would have made anyway.
      siteTheme: DEFAULT_SITE_THEME,
      // Every section shown. `SiteProvisioner` seeds all twelve visible, so
      // an empty list is the state the school lands in without this block.
      siteHiddenSections: [],
      staffEmailDomain: "",
      adminName: "",
      adminEmail: "",
      // Every fee switched off and unpriced, on the arrangement the canvas's
      // own default contract draws — see `defaultContractFees`.
      contractFees: defaultContractFees(),
    },
  })

  const nameValue = useWatch({ control: form.control, name: "name" })
  const slugValue = useWatch({ control: form.control, name: "slug" })
  const categories = useWatch({
    control: form.control,
    name: "programCategories",
  })
  /*
   * B160 §6: the categories a school may run depend on what kind of school it
   * is, so the chip list below is derived from this rather than fixed.
   */
  const institutionType = useWatch({
    control: form.control,
    name: "institutionType",
  })
  const colors = useWatch({ control: form.control, name: "branding.colors" })
  // The admin's email placeholder sits on the official domain typed in step 1
  // rather than on the canvas's seed school (D12 FALLBACK).
  const officialDomain = useWatch({
    control: form.control,
    name: "staffEmailDomain",
  })
  const domainValue = useWatch({ control: form.control, name: "domain" })
  // Watched rather than read with getValues, so a chip or a knob repaints the
  // step it was pressed on.
  const contractFees = useWatch({
    control: form.control,
    name: "contractFees",
  })

  const [slugTouched, setSlugTouched] = useState(false)

  /*
   * The short name's own two flags (B105.1 §2). They are not one flag: a
   * value the operator TYPED and a value they ACCEPTED are both confirmed,
   * but only the typed one came from them — and `touched` is also what stops
   * the suggestion effect below overwriting what they wrote.
   */
  const [shortTouched, setShortTouched] = useState(false)
  const [shortConfirmed, setShortConfirmed] = useState(false)
  /** Continue has been pressed at least once (MI39's `wizTried`). */
  const [triedStepOne, setTriedStepOne] = useState(false)
  const [domainTouched, setDomainTouched] = useState(false)
  const [profileTouched, setProfileTouched] = useState(false)
  const [dedicated, setDedicated] = useState(false)

  const shortNameValue = useWatch({ control: form.control, name: "shortName" })

  const siteTheme = useWatch({ control: form.control, name: "siteTheme" })
  const siteHidden = useWatch({
    control: form.control,
    name: "siteHiddenSections",
  })

  /*
   * MI39:8851's `wizSiteMin` — raised when a toggle was REFUSED, cleared by
   * the next one that lands. Not derived from the hidden list: the refused
   * switch does not move, so there is no state the list could be read from
   * (`hidden.length` is one short of the count that would imply it), and the
   * line has to survive until the operator does something about it.
   */
  const [siteMinHit, setSiteMinHit] = useState(false)

  const shortName = shortNameState({
    name: nameValue ?? "",
    typed: shortNameValue ?? "",
    touched: shortTouched,
    confirmed: shortConfirmed,
    tried: triedStepOne,
  })

  /*
   * KEEP THE FORM'S VALUE EQUAL TO WHAT THE FIELD SHOWS.
   *
   * The input is rendered from `shortName.value`, which is the SUGGESTION
   * until the operator touches or accepts it — and the schema validates the
   * form, not the input. Without this the two disagree exactly where it
   * matters: an operator presses "Use KSU", the pill turns ✓, and the POST
   * carries "" because nothing ever wrote it.
   *
   * Guarded on inequality rather than on a flag, because the suggestion moves
   * with the name: every keystroke in "Institution name" changes what the
   * field shows, and the form has to follow it until the operator takes over.
   */
  useEffect(() => {
    if (shortName.value !== (shortNameValue ?? "")) {
      form.setValue("shortName", shortName.value, { shouldValidate: false })
    }
  }, [shortName.value, shortNameValue, form])

  // Set once the tenant record exists, which is when the wizard stops being a
  // form and becomes a progress panel. The run may finish, fail, or stop and
  // wait for a credential; all three are the panel's business, not the form's.
  const [provisioningId, setProvisioningId] = useState<number | null>(null)

  /*
   * THE CANVAS'S FEES & CONTRACT STEP, held until the tenant exists.
   *
   * Set from the provisioning panel's own Done button once the run has
   * SUCCEEDED — see `feesStepNote` in wizardAdmin for why it cannot run where
   * the canvas draws it. Null means the step is not showing, which is every
   * state before a successful run and after the operator finishes.
   */
  const [feesFor, setFeesFor] = useState<number | null>(null)
  // The new institution's primary host, from the POST's answer, for the run's
  // done state (MI40:3571).
  const [provisionedDomain, setProvisionedDomain] = useState("")

  // "Retry as-is" re-runs the run the tenant already has. It takes the tenant
  // id and nothing else — the wizard's answers are the API's to remember.
  const retry = useRetryProvisioning(provisioningId)

  /*
   * The SAME query the panel polls (`["platform", "provisioning", id]`), so
   * reading it here costs no extra request — TanStack dedupes by key. Only the
   * status is wanted: whether the run got far enough for a contract to exist.
   */
  const provisioned =
    useProvisioningProgress(provisioningId).data?.status === "SUCCEEDED"

  // Suggest a slug from the name until the operator edits it themselves — the
  // slug becomes the database name AND the institution's address (D5), so a
  // sane default avoids most validation bounces without ever overwriting a
  // deliberate choice. Alphanumeric and short, per suggestSlug: a suggestion
  // carrying a separator is one the API refuses (Q14).
  useEffect(() => {
    if (slugTouched) return

    const suggestion = suggestSlug(nameValue ?? "")

    if (suggestion !== slugValue) {
      form.setValue("slug", suggestion, { shouldValidate: false })
    }
  }, [nameValue, slugTouched, slugValue, form])

  // Default the custom host to lms.{officialDomain} until the operator edits
  // it themselves (D-15), the same way the slug follows the name above. The
  // canvas composes the Review row as "lms." + (domain || "school.edu.ng");
  // the seed school is a canvas fixture, so an official domain nobody has
  // typed yet leaves this empty rather than defaulting a required field — and
  // a recorded one — to an address that belongs to no institution.
  useEffect(() => {
    if (domainTouched) return

    const suggestion = customHostDefault(officialDomain)

    if (suggestion !== domainValue) {
      form.setValue("domain", suggestion, { shouldValidate: false })
    }
  }, [officialDomain, domainTouched, domainValue, form])

  // Picking programme types pre-fills the calendar, regulator and awards that
  // normally follow from them — an operator choosing "Secondary School" should
  // not have to know that means three terms regulated by WAEC. Stops as soon as
  // they touch those fields themselves.
  useEffect(() => {
    if (profileTouched) return

    const primary = (categories?.[0] ?? "DEGREE") as ProgramCategory
    const defaults = CATEGORY_DEFAULTS[primary]

    if (!defaults) return

    form.setValue("calendarUnit", defaults.calendarUnit as never)
    form.setValue("periodsPerSession", defaults.periodsPerSession)
    form.setValue("regulator", defaults.regulator as never)
    form.setValue("awardTypes", defaults.awards as never)
  }, [categories, profileTouched, form])

  // Validate only the current step, so an operator is not shown errors for
  // fields they have not reached yet.
  const goNext = async () => {
    /*
     * STEP 1 HAS A GATE THE SCHEMA CANNOT EXPRESS (MI39:8957).
     *
     * A short name that is still the derived SUGGESTION is a perfectly valid
     * string, so zod passes it — and §2's whole point is that such a value
     * does not count. The refusal is therefore raised here, by revealing the
     * field's nudge, and the step does not advance. Pressed BEFORE the gate is
     * read, so an operator sees the nudge on the first press rather than the
     * second.
     */
    if (step === 0) {
      setTriedStepOne(true)

      if (shortName.blocksContinue) {
        await form.trigger(WIZARD_STEP_FIELDS[step] as never)

        return
      }
    }

    const valid = await form.trigger(WIZARD_STEP_FIELDS[step] as never)

    if (valid) setStep((s) => Math.min(s + 1, STEPS.length - 1))
  }

  /**
   * Starting the wizard, with a lapsed onboarding's answers if there are any.
   *
   * This is the second half of the line a timed-out run leaves behind:
   * "Start the wizard again; the form's answers are kept for 30 days and
   * prefill" (MI:3543). Starting the wizard again IS this button, so the
   * prefill belongs to the act of opening rather than to a control of its
   * own — the canvas draws none, and the restored answers announce
   * themselves in the first field the operator looks at.
   *
   * The read is awaited rather than watched: the form is only ever filled at
   * the moment it opens, so there is nothing to keep in sync afterwards.
   */
  const openWizard = async () => {
    setOpen(true)

    let prefill: ReturnType<typeof prefillFromRuns> = null

    try {
      const page = await queryClient.fetchQuery({
        queryKey: provisioningRunKeys.list(),
        queryFn: () => provisioningRunsService.list(),
        staleTime: 60_000,
        /*
         * The list takes the onboarding permission, not the reading one. An
         * operator who lacks it is refused, and the only consequence is that
         * the wizard opens empty — which is what it did before this existed.
         * No retry and no error state: there is nothing for the operator to
         * do about a prefill that did not arrive.
         */
        retry: false,
      })

      prefill = prefillFromRuns(page.data)
    } catch {
      return
    }

    /*
     * Never over answers of the form's own: an operator who started typing
     * while the list was in flight keeps what they typed.
     *
     * "Started" is read off the form's own values rather than off
     * formState.isDirty, which react-hook-form maintains only for a form
     * that subscribed to it during render — a handler that reads it without
     * one is handed a flag nothing has been updating. Step 1's answers are
     * the whole of the question anyway: goNext validates them before it
     * moves, so no later field can hold anything while these are all empty.
     */
    const started = WIZARD_STEP_FIELDS[0].some(
      (field) => (form.getValues(field) ?? "") !== ""
    )

    if (prefill === null || started) return

    /*
     * `keepDefaultValues` because this reset fills the wizard, it does not
     * re-found it. Without the option react-hook-form REPLACES the form's
     * defaultValues with what is passed, and this form is mounted once for
     * the life of the page — so close()'s bare `form.reset()` would restore
     * the lapsed run's answers instead of emptying the wizard, and the next
     * institution would be onboarded wearing the last one's name, domains
     * and primary admin.
     */
    form.reset(
      { ...form.getValues(), ...prefill.values },
      { keepDefaultValues: true }
    )

    /*
     * The restored answers are the operator's own earlier ones, so the three
     * effects that fill empty fields for them must not run over them: the
     * slug they chose is not the one suggestSlug would now propose, the
     * custom domain they typed is not lms.{officialDomain}, and the calendar
     * they set is not what their programme types imply. Each of those
     * suggestions stops at its "touched" flag, which is exactly what a
     * restored answer is.
     *
     * The slug is the one that can fail to arrive: what a new slug may be was
     * narrowed after these runs were stored, and the mapper leaves a refused
     * one out. There is then no restored answer to protect, so the flag stays
     * down and the suggestion runs off the restored name — the same slug a
     * fresh wizard would propose, rather than an empty required field the
     * operator never typed and cannot see the reason for.
     */
    setSlugTouched(prefill.values.slug !== undefined)
    /*
     * A RESTORED SHORT NAME IS ONE THE OPERATOR ALREADY CONFIRMED, so both
     * flags go up: the suggestion effect must not overwrite it with the
     * initials of the restored name, and the ✓ must not ask them to confirm
     * a decision they made before the run lapsed. A run stored before §A1
     * carries no short name, which leaves both flags down and the field back
     * at a suggestion — which is exactly what it is.
     */
    setShortTouched(prefill.values.shortName !== undefined)
    setShortConfirmed(prefill.values.shortName !== undefined)
    setDomainTouched(true)
    setProfileTouched(true)
    // A dedicated server is remembered by its host — the password never was.
    setDedicated(prefill.values.dbHost !== undefined)
  }

  const close = () => {
    form.reset()
    setSlugTouched(false)
    setShortTouched(false)
    setShortConfirmed(false)
    setTriedStepOne(false)
    setSiteMinHit(false)
    setDomainTouched(false)
    setProfileTouched(false)
    setDedicated(false)
    setProvisioningId(null)
    setProvisionedDomain("")
    setStep(0)
    setOpen(false)
  }

  /**
   * How the wizard registers an institution.
   *
   * Only the submit comes through here. "Retry as-is" does not: it re-runs
   * the run the tenant already has and never registers a second one.
   */
  const send = async (payload: ProvisionInstitutionPayload) => {
    await provision.mutateAsync(payload, {
      // Hand off to the progress panel rather than closing. The run may
      // still stop and wait for a database credential, and that prompt is
      // the only place it is ever accepted — closing here would strand it.
      onSuccess: (institution) => {
        /*
          The done state's host line (MI40:3571 draws
          `{slug}.qhub.qverselearning.org`). Which address that is, is Q13's
          rule and the same switch the Review's "Reachable today at" row is
          gated on: with `instant_enabled` off there is no wildcard DNS and no
          wildcard certificate, so the line keeps naming the host that answers
          — the institution's recorded primary domain, exactly as before. With
          it on, the drawn instant address is the one the links use, so it is
          the one this screen hands over. A slug that maps to no hostname
          label falls back rather than naming a bare suffix.
        */
        setProvisionedDomain(
          (INSTANT_ENABLED ? instantHost(institution.slug) : "") ||
            provisionedHost(institution)
        )
        setProvisioningId(institution.id)
      },
      onError: () => {},
    })
  }

  const onSubmit = form.handleSubmit(async (values) => {
    await send(provisionPayload(values))
  })

  const isLastStep = step === STEPS.length - 1
  const errors = form.formState.errors

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => void openWizard()}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          background: "var(--accent)",
          color: "#fff",
          fontSize: 13.5,
          fontWeight: 500,
          padding: "11px 18px",
          borderRadius: 11,
          border: "none",
          cursor: "pointer",
          whiteSpace: "nowrap",
          fontFamily: "inherit",
        }}
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
        Onboard institution
      </button>
    )
  }

  return (
    <>
      <button
        type="button"
        disabled
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          background: "var(--accent)",
          color: "#fff",
          fontSize: 13.5,
          fontWeight: 500,
          padding: "11px 18px",
          borderRadius: 11,
          border: "none",
          cursor: "default",
          whiteSpace: "nowrap",
          fontFamily: "inherit",
          opacity: 0.6,
        }}
      >
        Onboard institution
      </button>

      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 110,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 30,
        }}
      >
        <div
          onClick={close}
          style={{
            position: "absolute",
            inset: 0,
            background: "rgba(8,12,18,.5)",
          }}
        />

        <div
          role="dialog"
          aria-modal="true"
          aria-label="Onboard an institution"
          style={{
            position: "relative",
            width: 780,
            maxWidth: "calc(94vw / var(--zoom))",
            maxHeight: "calc(92vh / var(--zoom))",
            overflowY: "auto",
            background: "var(--surface-solid)",
            borderRadius: 20,
            boxShadow: "var(--shadow-pop)",
            padding: "26px 30px",
            color: "var(--txt)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              marginBottom: 6,
            }}
          >
            <div
              style={{
                fontSize: 18,
                fontWeight: 600,
                letterSpacing: "-0.015em",
              }}
            >
              Onboard an institution
            </div>

            <button
              type="button"
              onClick={close}
              aria-label="Close"
              style={{
                marginLeft: "auto",
                width: 32,
                height: 32,
                borderRadius: 9,
                background: "var(--panel)",
                border: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
              }}
            >
              <svg
                style={{ stroke: "var(--icon-strong)" }}
                width="14"
                height="14"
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

          <div
            style={{ fontSize: 12.5, color: "var(--txt3)", marginBottom: 18 }}
          >
            A tenant is provisioned empty — the institution loads its own people
            and courses.
          </div>

          {feesFor !== null ? (
            /*
             * THE CANVAS'S STEP 4 (MI:4203-4206), at the first moment it can
             * run. The canvas draws a one-line note and then an <iframe> of
             * the Fees & contract screen; production cannot frame a console
             * route, so it mounts the real one — the same component the
             * institution drawer's Fees & contract tab mounts, against the
             * tenant the run just created.
             */
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div
                style={{
                  fontSize: 12.5,
                  color: "var(--txt3)",
                  lineHeight: 1.5,
                }}
              >
                {feesStepNote(form.getValues("name"))}
              </div>

              <FeesContractTab
                tenantId={feesFor}
                school={form.getValues("name")}
                short={shortName.value}
              />

              <div style={{ display: "flex", marginTop: 10 }}>
                <button
                  type="button"
                  onClick={close}
                  style={{
                    marginLeft: "auto",
                    background: "var(--accent)",
                    color: "#fff",
                    fontSize: 13.5,
                    fontWeight: 500,
                    padding: "11px 22px",
                    borderRadius: 11,
                    border: 0,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  {PROVISIONED_DONE}
                </button>
              </div>
            </div>
          ) : provisioningId !== null ? (
            <ProvisioningPanel
              tenantId={provisioningId}
              name={form.getValues("name")}
              host={form.getValues("dbHost") ?? null}
              domain={provisionedDomain}
              /*
               * The panel's drawn success button keeps its label and only
               * changes destination: on a SUCCEEDED run it opens the canvas's
               * Fees & contract step instead of closing. Every other state —
               * failed, paused, timed out — still closes, because there is no
               * tenant with a contract to set.
               */
              onDone={
                provisioned && provisioningId !== null
                  ? () => setFeesFor(provisioningId)
                  : close
              }
              onBackToForm={() => {
                setProvisioningId(null)
                setStep(0)
              }}
              /*
                "Retry as-is" (MI:3555) re-runs the run this tenant already
                has — the retry endpoint takes the tenant id and no body, and
                the API re-dispatches the answers it stored when the run was
                created. It deliberately does NOT go back through the register
                endpoint: that resubmit carried the same slug and domain, and
                a FAILED build frees neither (the rollback drops only the
                half-built database and keeps the tenant row, ARCHIVED, with
                its tenant_domains row), so every click 422'd on both fields.
                MI:8172 draws the same thing — the failure clears and the SAME
                run goes again, rather than a second institution being
                registered.

                The guard is not a drawn state — the canvas gives this button
                one treatment — it only stops a second click during the POST
                from queueing the run twice.
              */
              onRetry={() => {
                if (retry.isPending) return

                retry.mutate()
              }}
            />
          ) : (
            <>
              <div style={{ display: "flex", gap: 6, marginBottom: 22 }}>
                {STEPS.map((label, i) => (
                  <div key={label} style={{ flex: 1 }}>
                    <div
                      style={{
                        height: 4,
                        borderRadius: 999,
                        background:
                          i <= step ? "var(--accent)" : "var(--line-strong)",
                      }}
                    />
                    <div
                      style={{
                        fontSize: 11,
                        color: i <= step ? "var(--txt2)" : "var(--txt4)",
                        marginTop: 6,
                        fontWeight: i === step ? 600 : 400,
                      }}
                    >
                      {label}
                    </div>
                  </div>
                ))}
              </div>

              {step === 0 && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "16px 18px",
                  }}
                >
                  <Field
                    label="Institution name"
                    span
                    error={errors.name?.message}
                  >
                    <Text
                      {...form.register("name")}
                      placeholder="e.g. University of Lagos"
                    />
                  </Field>

                  {/*
                    THE SHORT NAME (MI39:4011-4016). Full width, under the
                    institution name it is derived from, because the warn pill,
                    the "Use {SHORT}" button and the help line do not fit a
                    half-width column — which is how the canvas draws it
                    (`grid-column:1 / -1`).
                  */}
                  <Field label={SHORT_NAME_LABEL} span>
                    <div
                      style={{
                        display: "flex",
                        gap: 8,
                        alignItems: "center",
                        flexWrap: "wrap",
                      }}
                    >
                      <Text
                        value={shortName.value}
                        onChange={(event) => {
                          setShortTouched(true)
                          form.setValue(
                            "shortName",
                            typedShortName(event.target.value),
                            { shouldValidate: false }
                          )
                        }}
                        placeholder={SHORT_NAME_PLACEHOLDER}
                        mono
                        tracked
                        invalid={shortName.invalid}
                        muted={shortName.suggested}
                        style={{ width: 220, maxWidth: "100%" }}
                      />

                      {shortName.suggested && (
                        <>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 600,
                              padding: "4px 10px",
                              borderRadius: 999,
                              color: "var(--warn)",
                              background: "var(--warn-bg)",
                            }}
                          >
                            {SHORT_NAME_SUGGESTED_PILL}
                          </span>

                          <button
                            type="button"
                            onClick={() => setShortConfirmed(true)}
                            style={{
                              fontSize: 12.5,
                              color: "var(--accent)",
                              border: "1px solid var(--accent-brd)",
                              borderRadius: 9,
                              padding: "7px 11px",
                              background: "transparent",
                              cursor: "pointer",
                              fontFamily: "inherit",
                            }}
                          >
                            {shortNameUseLabel(shortName.value)}
                          </button>
                        </>
                      )}

                      {shortName.confirmed && (
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: "4px 10px",
                            borderRadius: 999,
                            color: "var(--accent)",
                            background: "var(--accent-soft)",
                          }}
                        >
                          {SHORT_NAME_CONFIRMED_PILL}
                        </span>
                      )}
                    </div>

                    {/*
                      THE HELP AND THE REFUSAL ARE BOTH DRAWN, which is why
                      this field composes them itself rather than handing them
                      to `Field`: that helper shows an error INSTEAD of a hint,
                      and MI39:4015-4016 draws the help line and then the
                      refusal under it. The help names the KASU/KSU trap while
                      the value is a suggestion, and it is the sentence an
                      operator reads to decide whether to confirm — hiding it
                      behind the refusal would take the explanation away at the
                      moment it is needed.
                    */}
                    <div
                      style={{
                        fontSize: 11.5,
                        color: "var(--txt3)",
                        marginTop: 6,
                        lineHeight: 1.5,
                      }}
                    >
                      {shortName.help}
                    </div>

                    {shortName.showError && (
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--neg)",
                          marginTop: 5,
                        }}
                      >
                        {shortName.error}
                      </div>
                    )}
                  </Field>

                  <Field
                    label="Slug"
                    // D5/Q14: the slug is the address as well as the database
                    // name, which is why a new one holds neither underscore
                    // nor hyphen — the hint names the reason rather than
                    // reading as an arbitrary tightening.
                    hint={`Becomes the database name and the institution's address at ${INSTANT_HOST_SUFFIX}. Lowercase letters and digits.`}
                    error={errors.slug?.message}
                  >
                    <Text
                      {...form.register("slug", {
                        onChange: () => setSlugTouched(true),
                      })}
                      placeholder="unilag"
                      mono
                    />
                  </Field>

                  <Field
                    label={OFFICIAL_DOMAIN_LABEL}
                    hint={OFFICIAL_DOMAIN_CAPTION}
                    error={errors.staffEmailDomain?.message}
                  >
                    <Text
                      {...form.register("staffEmailDomain")}
                      placeholder={OFFICIAL_DOMAIN_PLACEHOLDER}
                    />
                  </Field>

                  {/*
                    The custom host (bundle 67 ruling 36, README:1531-1534).
                    This input is the one the ruling names — labelled with the
                    Review row's own "Custom domain", defaulted above to
                    lms.{officialDomain}, sitting under the official-domain
                    field, and recorded by the submit as the tenant's primary
                    domain in the PENDING state the ruled helper describes.
                    The helper names the instant host the school runs on until
                    then, so it is resolved against the slug being typed.
                  */}
                  <Field
                    label={HOST_LABEL}
                    hint={hostHint(slugValue)}
                    error={errors.domain?.message}
                  >
                    <Text
                      {...form.register("domain", {
                        onChange: () => setDomainTouched(true),
                      })}
                      placeholder={HOST_PLACEHOLDER}
                    />
                  </Field>

                  <Field label="Plan" error={errors.plan?.message}>
                    <Text {...form.register("plan")} placeholder="pilot" />
                  </Field>
                </div>
              )}

              {step === 1 && (
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 18 }}
                >
                  {/*
                    B160 §6's institution type, FIRST on this step and
                    immediately above the categories it narrows — the order the
                    canvas draws it in (`wizStep2`'s first block). Single
                    select: B161 §3 rules one value per institution and puts
                    affiliations out of scope, so a university with a
                    polytechnic affiliate is onboarded as two institutions.
                  */}
                  <Controller
                    control={form.control}
                    name="institutionType"
                    render={({ field }) => (
                      <Field
                        label="Institution type"
                        error={errors.institutionType?.message}
                      >
                        <Chips
                          options={INSTITUTION_TYPE_OPTIONS.map((o) => ({
                            value: o.value,
                            label: o.label,
                          }))}
                          selected={field.value ? [field.value] : []}
                          onPick={(value) => {
                            field.onChange(value)

                            // Any category the new type does not offer is
                            // dropped — see `categoriesAfterTypeChange`, which
                            // holds the rule and the reason.
                            form.setValue(
                              "programCategories",
                              categoriesAfterTypeChange(
                                form.getValues("programCategories"),
                                value as InstitutionType
                              ),
                              { shouldValidate: false }
                            )
                          }}
                        />
                      </Field>
                    )}
                  />

                  <Controller
                    control={form.control}
                    name="programCategories"
                    render={({ field }) => (
                      <Field
                        label="Programs they run — pick all that apply"
                        hint="This decides what gets provisioned: the calendar, the structural nodes, and which award templates exist."
                        error={errors.programCategories?.message}
                      >
                        <Chips
                          // Narrowed to what this kind of institution offers
                          // (B161 §3). With no type chosen yet,
                          // `categoriesForType` returns every category, so the
                          // list is never empty and never explains itself by
                          // being blank.
                          options={PROGRAM_CATEGORY_OPTIONS.filter((o) =>
                            categoriesForType(institutionType).includes(o.value)
                          ).map((o) => ({ value: o.value, label: o.label }))}
                          selected={field.value ?? []}
                          multiple
                          onPick={(value) => {
                            const current = field.value ?? []

                            field.onChange(
                              current.includes(value as never)
                                ? current.filter((v) => v !== value)
                                : [...current, value]
                            )
                          }}
                        />
                      </Field>
                    )}
                  />

                  {/*
                    Levels (groups), MI:3641-3647 — drawn immediately under
                    Programs, with the info note between them and the calendar.
                  */}
                  <Controller
                    control={form.control}
                    name="levels"
                    render={({ field }) => (
                      <Field
                        label={LEVELS_LABEL}
                        hint={levelsNote((field.value ?? []).length)}
                        error={errors.levels?.message}
                      >
                        <Chips
                          options={LEVEL_OPTIONS.map((level) => ({
                            value: level,
                            label: level,
                          }))}
                          selected={field.value ?? []}
                          multiple
                          onPick={(value) => {
                            const current = field.value ?? []

                            field.onChange(
                              current.includes(value as never)
                                ? current.filter((v) => v !== value)
                                : [...current, value]
                            )
                          }}
                        />
                      </Field>
                    )}
                  />

                  {/* MI:3649-3652, with D-07's sentence (see COURSES_NOTE). */}
                  <div
                    style={{
                      display: "flex",
                      gap: 10,
                      background: "var(--panel)",
                      borderRadius: 11,
                      padding: "12px 14px",
                      fontSize: 12,
                      color: "var(--txt3)",
                      lineHeight: 1.5,
                    }}
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth="2"
                      strokeLinecap="round"
                      style={{ flex: "0 0 14px", marginTop: 1 }}
                      aria-hidden="true"
                    >
                      <path d="M12 16v-5M12 8v.5" />
                      <circle cx="12" cy="12" r="9" />
                    </svg>
                    <div>{COURSES_NOTE}</div>
                  </div>

                  <Controller
                    control={form.control}
                    name="calendarUnit"
                    render={({ field }) => (
                      <Field label="Academic calendar">
                        <Chips
                          options={CALENDAR_UNIT_OPTIONS.map((o) => ({
                            value: o.value,
                            label: o.label,
                          }))}
                          selected={[field.value]}
                          onPick={(value) => {
                            setProfileTouched(true)
                            field.onChange(value)
                          }}
                        />
                      </Field>
                    )}
                  />

                  <Field
                    label="Periods per session"
                    error={errors.periodsPerSession?.message}
                  >
                    <Text
                      type="number"
                      min={1}
                      max={12}
                      {...form.register("periodsPerSession", {
                        valueAsNumber: true,
                        onChange: () => setProfileTouched(true),
                      })}
                      mono
                    />
                  </Field>

                  <Controller
                    control={form.control}
                    name="regulator"
                    render={({ field }) => (
                      <Field label="Regulator">
                        <Chips
                          options={REGULATOR_OPTIONS.map((o) => ({
                            value: o.value,
                            label: o.label,
                          }))}
                          selected={[field.value]}
                          onPick={(value) => {
                            setProfileTouched(true)
                            field.onChange(value)
                          }}
                        />
                      </Field>
                    )}
                  />

                  <Controller
                    control={form.control}
                    name="awardTypes"
                    render={({ field }) => (
                      <Field
                        label="Awards they issue"
                        error={errors.awardTypes?.message}
                      >
                        <Chips
                          options={AWARD_TYPE_OPTIONS.map((o) => ({
                            value: o.value,
                            label: o.label,
                          }))}
                          selected={field.value ?? []}
                          multiple
                          onPick={(value) => {
                            setProfileTouched(true)

                            const current = field.value ?? []

                            field.onChange(
                              current.includes(value as never)
                                ? current.filter((v) => v !== value)
                                : [...current, value]
                            )
                          }}
                        />
                      </Field>
                    )}
                  />
                </div>
              )}

              {step === 2 && (
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 18 }}
                >
                  {/*
                    The student onboarding method (G02), drawn on the canvas's
                    Platform step above the Database segment (MI:3675-3685).
                    The METHOD only — no student data is collected here, and
                    provisioning never waits on the registry.
                  */}
                  <Controller
                    control={form.control}
                    name="rollMethod"
                    render={({ field }) => (
                      <Field
                        label={ROLL_METHOD_LABEL}
                        hint={ROLL_METHOD_NOTE}
                        error={errors.rollMethod?.message}
                      >
                        <MethodCards
                          cards={ROLL_METHOD_CARDS}
                          selected={field.value}
                          onPick={(value) => field.onChange(value)}
                        />
                      </Field>
                    )}
                  />

                  <Field
                    label="Database"
                    hint={
                      dedicated
                        ? "Their hardware, their region, their backups. The password is NOT collected here — the provisioning job asks for it once, and that prompt is the only place it ever exists in a browser."
                        : "Shared MySQL cluster — isolated schema, managed backups. Most institutions start here."
                    }
                  >
                    <Chips
                      options={[
                        { value: "shared", label: "Shared cluster" },
                        { value: "dedicated", label: "Dedicated server" },
                      ]}
                      selected={[dedicated ? "dedicated" : "shared"]}
                      onPick={(value) => {
                        const on = value === "dedicated"

                        setDedicated(on)

                        if (!on) {
                          // Clear the whole set together. A host left behind with
                          // the toggle off would still reach the API and pause a
                          // run nobody meant to start.
                          form.setValue("dbHost", undefined)
                          form.setValue("dbPort", undefined)
                          form.setValue("dbUsername", undefined)
                          form.setValue("dbSslCa", undefined)
                        }
                      }}
                    />
                  </Field>

                  {dedicated && (
                    <>
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "2fr 90px 1.4fr",
                          gap: 10,
                        }}
                      >
                        <Text
                          {...form.register("dbHost")}
                          placeholder="db.unilag.edu.ng"
                          mono
                        />
                        <Text
                          type="number"
                          {...form.register("dbPort", { valueAsNumber: true })}
                          placeholder="3306"
                          mono
                        />
                        <Text
                          {...form.register("dbUsername")}
                          placeholder="db user"
                        />
                      </div>

                      <Field
                        label="CA bundle"
                        hint="Attached means connections verify the server certificate."
                        error={errors.dbSslCa?.message}
                      >
                        <Text
                          {...form.register("dbSslCa")}
                          placeholder="Paste the CA bundle, or leave empty for no verification"
                        />
                      </Field>
                    </>
                  )}
                </div>
              )}

              {/*
                §3 · BRANDING IS THE WEBSITE'S, SO IT IS ON THE SAME STEP.
                
                "Branding is the website's colour theme and sections (B137
                §1). Step 3 is 'Platform & website': modules switched on, then
                the website block… There's one place to choose how the school
                looks." Declared after the Infrastructure block so it follows
                it on screen, as §3 orders.
              */}
              {step === 2 && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "16px 18px",
                    marginTop: 18,
                  }}
                >
                  <Field label="Tagline" span error={errors.tagline?.message}>
                    <Text
                      {...form.register("tagline")}
                      placeholder="Knowledge for service"
                    />
                  </Field>

                  <Field label="Website" error={errors.websiteUrl?.message}>
                    <Text
                      {...form.register("websiteUrl")}
                      placeholder="https://unilag.edu.ng"
                    />
                  </Field>

                  <Field label="Logo URL" error={errors.logoUrl?.message}>
                    <Text
                      {...form.register("logoUrl")}
                      placeholder="https://…"
                    />
                  </Field>

                  <Field
                    label="Support email"
                    error={errors.supportEmail?.message}
                  >
                    <Text
                      {...form.register("supportEmail")}
                      placeholder="support@unilag.edu.ng"
                    />
                  </Field>

                  <Field
                    label="Support phone"
                    error={errors.supportPhone?.message}
                  >
                    <Text
                      {...form.register("supportPhone")}
                      placeholder="+234…"
                    />
                  </Field>

                  <Field
                    label="Brand colours"
                    span
                    hint="Their portal is painted with these. Nothing in this console uses them."
                  >
                    <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
                      {(
                        Object.keys(DEFAULT_BRAND_COLORS) as Array<
                          keyof typeof DEFAULT_BRAND_COLORS
                        >
                      ).map((key) => (
                        <label
                          key={key}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            fontSize: 12.5,
                            color: "var(--txt2)",
                          }}
                        >
                          <input
                            type="color"
                            {...form.register(
                              `branding.colors.${key}` as never
                            )}
                            style={{
                              width: 30,
                              height: 30,
                              padding: 0,
                              border: "1px solid var(--line-strong)",
                              borderRadius: 8,
                              background: "var(--panel)",
                              cursor: "pointer",
                            }}
                          />
                          {key}
                        </label>
                      ))}

                      <div
                        className="qhub-mono"
                        style={{
                          marginLeft: "auto",
                          fontSize: 11,
                          color: "var(--txt4)",
                          alignSelf: "center",
                        }}
                      >
                        {Object.values(colors ?? {}).join(" · ")}
                      </div>
                    </div>
                  </Field>

                  <Field label="Font family" span>
                    <Text
                      {...form.register("branding.fontFamily")}
                      placeholder="Optional — their portal's typeface"
                    />
                  </Field>

                  {/*
                    THE SCHOOL'S WEBSITE (MI39:4170-4197). Drawn at the end of
                    the step behind a rule, as the canvas draws it, because it
                    is a block rather than another field — and spanning both
                    columns, because the swatch grid and the two-column
                    section list need the width.

                    There is no preview: `sites` is a tenant table and this
                    step runs before the school's database exists, so these are
                    two choices the provisioner applies, not a draft being
                    edited. The note at the bottom is the canvas's own way of
                    saying so.
                  */}
                  <div
                    style={{
                      gridColumn: "1 / -1",
                      borderTop: "1px solid var(--line)",
                      paddingTop: 16,
                      display: "flex",
                      flexDirection: "column",
                      gap: 12,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "baseline",
                        gap: 10,
                        flexWrap: "wrap",
                      }}
                    >
                      <div style={{ fontSize: 14, fontWeight: 600 }}>
                        {SITE_BLOCK_LABEL}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--txt3)" }}>
                        {SITE_TEMPLATE_CAPTION}
                      </div>
                    </div>

                    <div>
                      <div
                        style={{
                          fontSize: 12.5,
                          color: "var(--txt3)",
                          marginBottom: 8,
                        }}
                      >
                        {SITE_THEME_LABEL}
                      </div>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns:
                            "repeat(auto-fill, minmax(118px, 1fr))",
                          gap: 8,
                        }}
                      >
                        {THEMES.map((theme) => {
                          const on = theme.id === (siteTheme ?? "")

                          return (
                            <button
                              key={theme.id}
                              type="button"
                              aria-pressed={on}
                              onClick={() =>
                                form.setValue("siteTheme", theme.id, {
                                  shouldValidate: false,
                                })
                              }
                              style={{
                                border: `1px solid ${on ? "var(--accent-brd)" : "var(--line-strong)"}`,
                                background: on
                                  ? "var(--accent-soft)"
                                  : "var(--panel)",
                                borderRadius: 11,
                                padding: "8px 10px",
                                cursor: "pointer",
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                fontFamily: "inherit",
                                textAlign: "left",
                              }}
                            >
                              {/* The palette's own three stops, which is how
                                  an operator tells Savanna from Lagoon. */}
                              <span
                                aria-hidden="true"
                                style={{
                                  display: "flex",
                                  flex: "0 0 auto",
                                  borderRadius: 6,
                                  overflow: "hidden",
                                  width: 34,
                                  height: 20,
                                }}
                              >
                                <span
                                  style={{ flex: 1, background: theme.dark }}
                                />
                                <span
                                  style={{ flex: 1, background: theme.soft }}
                                />
                                <span
                                  style={{ flex: 1, background: theme.accent }}
                                />
                              </span>

                              <span
                                style={{
                                  fontSize: 12.5,
                                  fontWeight: on ? 600 : 500,
                                  color: on ? "var(--txt)" : "var(--txt2)",
                                }}
                              >
                                {theme.name}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div>
                      <div
                        style={{
                          fontSize: 12.5,
                          color: "var(--txt3)",
                          marginBottom: 8,
                        }}
                      >
                        {siteSectionsLabel(
                          HIDEABLE_SECTIONS.length - (siteHidden?.length ?? 0),
                          HIDEABLE_SECTIONS.length
                        )}
                      </div>

                      {/* The two that are not optional, and why. Drawn as a
                          statement rather than as two switched-on toggles, so
                          nobody tries to switch them off and meets a refusal
                          the control had implied was impossible. */}
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          padding: "8px 12px",
                          background: "var(--panel)",
                          borderRadius: 10,
                          fontSize: 12.5,
                          color: "var(--txt2)",
                        }}
                      >
                        <span aria-hidden="true" style={{ fontSize: 11 }}>
                          🔒
                        </span>
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <b style={{ fontWeight: 600, color: "var(--txt)" }}>
                            {SITE_LOCKED_SECTIONS_STRONG}
                          </b>
                          {SITE_LOCKED_SECTIONS_REST}
                        </span>
                      </div>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns:
                            "repeat(auto-fill, minmax(230px, 1fr))",
                          gap: "0 18px",
                          marginTop: 4,
                        }}
                      >
                        {HIDEABLE_SECTIONS.map((type) => {
                          const spec = SECTION_TYPES[type]
                          const hidden = siteHidden ?? []
                          const on = !hidden.includes(type)

                          return (
                            <button
                              key={type}
                              type="button"
                              role="switch"
                              aria-checked={on}
                              onClick={() => {
                                if (
                                  siteHidingWouldEmptyThePage(
                                    hidden,
                                    type,
                                    HIDEABLE_SECTIONS.length
                                  )
                                ) {
                                  setSiteMinHit(true)

                                  return
                                }

                                setSiteMinHit(false)
                                form.setValue(
                                  "siteHiddenSections",
                                  on
                                    ? [...hidden, type]
                                    : hidden.filter((x) => x !== type),
                                  { shouldValidate: false }
                                )
                              }}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 10,
                                padding: "9px 2px",
                                borderBottom: "1px solid var(--line)",
                                borderTop: "none",
                                borderLeft: "none",
                                borderRight: "none",
                                background: "transparent",
                                cursor: "pointer",
                                fontFamily: "inherit",
                                textAlign: "left",
                              }}
                            >
                              <span
                                aria-hidden="true"
                                style={{
                                  position: "relative",
                                  width: 30,
                                  height: 16,
                                  flex: "0 0 30px",
                                  borderRadius: 999,
                                  background: on
                                    ? "var(--accent)"
                                    : "var(--line-strong)",
                                }}
                              >
                                <span
                                  style={{
                                    position: "absolute",
                                    top: 2,
                                    left: on ? 16 : 2,
                                    width: 12,
                                    height: 12,
                                    borderRadius: 999,
                                    background: "#fff",
                                    boxShadow: "0 1px 3px rgba(8, 12, 18, 0.3)",
                                  }}
                                />
                              </span>

                              <span style={{ minWidth: 0 }}>
                                <span
                                  style={{
                                    display: "block",
                                    fontSize: 12.5,
                                    color: on ? "var(--txt)" : "var(--txt3)",
                                  }}
                                >
                                  {spec?.label ?? type}
                                </span>
                                <span
                                  style={{
                                    display: "block",
                                    fontSize: 11,
                                    color: "var(--txt4)",
                                  }}
                                >
                                  {spec?.sub ?? ""}
                                </span>
                              </span>
                            </button>
                          )
                        })}
                      </div>

                      {siteMinHit && (
                        <div
                          style={{
                            fontSize: 12,
                            color: "var(--warn)",
                            marginTop: 8,
                          }}
                        >
                          {SITE_MIN_SECTIONS}
                        </div>
                      )}
                    </div>

                    <div
                      style={{
                        fontSize: 11.5,
                        color: "var(--txt4)",
                        lineHeight: 1.5,
                      }}
                    >
                      {SITE_BLOCK_NOTE}
                    </div>
                  </div>
                </div>
              )}

              {/*
                §2 · THE SCHOOL ADMINISTRATOR, ON STEP 1.
                
                Fourth in §2's order within the step, after the institution,
                its addresses and the plan. It is on this screen rather than
                one of its own because the email must be on the official
                domain entered three fields above: "with both on one screen,
                the email can be checked as it's typed. Split across steps, a
                mismatch only surfaces at Review."
                
                Declared here rather than inside step 1's own block so the
                grid above keeps its two-column shape and this keeps its own —
                every other step's block is false while `step` is 0, so on
                screen it follows the institution's fields directly.
              */}
              {step === 0 && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "16px 18px",
                    marginTop: 18,
                  }}
                >
                  {/* D8a: invited — no operator-typed password (MI39:3588) */}
                  <Field
                    label={ADMIN_NAME_LABEL}
                    error={errors.adminName?.message}
                  >
                    <Text
                      {...form.register("adminName")}
                      placeholder={ADMIN_NAME_PLACEHOLDER}
                      compact
                    />
                  </Field>

                  <Field
                    label={ADMIN_EMAIL_LABEL}
                    hint={ADMIN_EMAIL_CAPTION}
                    error={errors.adminEmail?.message}
                  >
                    <Text
                      {...form.register("adminEmail")}
                      placeholder={adminEmailPlaceholder(officialDomain)}
                      compact
                    />
                  </Field>
                </div>
              )}

              {/*
                §1's STEP 4 · Fees & contract. `WizardFeesStep` carries the
                reasoning for why it collects answers rather than mounting the
                builder, and `wizardContract.ts` for what it leaves to it.
              */}
              {step === 3 && (
                <WizardFeesStep
                  terms={contractFees ?? defaultContractFees()}
                  short={shortName.value}
                  errors={{
                    reg: errors.contractFees?.reg?.amount?.message,
                    acc: errors.contractFees?.acc?.amount?.message,
                    tui: errors.contractFees?.tui?.amount?.message,
                  }}
                  onPatch={(key, patch) => {
                    const current = form.getValues("contractFees")

                    form.setValue(
                      "contractFees",
                      { ...current, [key]: { ...current[key], ...patch } },
                      // Re-validated on the spot so switching a fee on with no
                      // price says so there, and pricing it clears the line
                      // without waiting for Continue.
                      { shouldValidate: true }
                    )
                  }}
                />
              )}

              {/*
                The Review (MI:8127-8141, drawn MI:3739-3747). Read back from
                the form at render: entering this step is itself a render, and
                the step holds no control that could change an answer while it
                is open. MI:3745's paragraph is drawn under these rows, which
                is where it now sits — it stood on the Administrator step only
                while there was no Review step to draw it on.
              */}
              {isLastStep && (
                <WizardReview values={form.getValues()} dedicated={dedicated} />
              )}

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  marginTop: 22,
                }}
              >
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.max(0, s - 1))}
                  disabled={step === 0}
                  style={{
                    fontSize: 13,
                    color: step === 0 ? "var(--txt4)" : "var(--txt2)",
                    padding: "10px 6px",
                    background: "transparent",
                    border: "none",
                    cursor: step === 0 ? "default" : "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  Back
                </button>

                <div
                  style={{
                    marginLeft: "auto",
                    fontSize: 12,
                    color: "var(--txt4)",
                  }}
                >
                  Step {step + 1} of {STEPS.length}
                </div>

                <button
                  type="button"
                  disabled={provision.isPending}
                  onClick={() => {
                    if (isLastStep) void onSubmit()
                    else void goNext()
                  }}
                  style={{
                    background: provision.isPending
                      ? "var(--panel)"
                      : "var(--accent)",
                    color: provision.isPending ? "var(--txt4)" : "#fff",
                    fontSize: 13.5,
                    fontWeight: 500,
                    padding: "11px 22px",
                    borderRadius: 11,
                    border: "none",
                    cursor: provision.isPending ? "default" : "pointer",
                    whiteSpace: "nowrap",
                    fontFamily: "inherit",
                  }}
                >
                  {/*
                    §1: "On step 5 the button reads 'Provision tenant'." The
                    canvas agrees (`wizNextLabel`, MI:9034); production read
                    "Provision institution".
                  */}
                  {provision.isPending
                    ? "Provisioning…"
                    : isLastStep
                      ? "Provision tenant"
                      : "Continue"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}

/* ── pieces ──────────────────────────────────────────────────────────── */

function Field({
  label,
  hint,
  error,
  span,
  children,
}: {
  label: string
  hint?: string
  error?: string
  span?: boolean
  children: React.ReactNode
}) {
  return (
    <div style={span ? { gridColumn: "1 / -1" } : undefined}>
      <div style={{ fontSize: 12.5, color: "var(--txt3)", marginBottom: 7 }}>
        {label}
      </div>

      {children}

      {error !== undefined && (
        <div style={{ fontSize: 11.5, color: "var(--neg)", marginTop: 6 }}>
          {error}
        </div>
      )}

      {error === undefined && hint !== undefined && (
        <div style={{ fontSize: 11.5, color: "var(--txt4)", marginTop: 6 }}>
          {hint}
        </div>
      )}
    </div>
  )
}

const Text = function Text({
  mono,
  compact,
  invalid,
  muted,
  tracked,
  ref,
  style,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  mono?: boolean
  /** The primary admin's two inputs are drawn at 13px, 10px 13px (MI39:3591, 3595). */
  compact?: boolean
  /** MI39:4012's `wizShortBrd` — the border a refused value is drawn in. */
  invalid?: boolean
  /** MI39:4012's `wizShortTxt` — a suggestion is written in `--txt3`. */
  muted?: boolean
  /** MI39:4012's `letter-spacing:.04em` on the short name. */
  tracked?: boolean
  ref?: React.Ref<HTMLInputElement>
}) {
  return (
    <input
      ref={ref}
      {...props}
      className={mono === true ? "qhub-mono" : undefined}
      style={{
        width: "100%",
        boxSizing: "border-box",
        border: `1px solid ${invalid === true ? "var(--neg)" : "var(--line-strong)"}`,
        borderRadius: 11,
        background: "var(--panel)",
        padding: compact === true ? "10px 13px" : "12px 14px",
        fontSize: compact === true ? 13 : 14,
        color: muted === true ? "var(--txt3)" : "var(--txt)",
        letterSpacing: tracked === true ? ".04em" : undefined,
        // No inline `outline`: the ruled ring — "2px accent outline, 2px
        // offset" (bundle 65 ruling #8, README:1418-1419) — is a stylesheet
        // rule in platform-tokens.css, and an inline outline beats it outright.
        fontFamily: "inherit",
        // Last, so a caller's width wins: the short name is drawn at 220px,
        // not full width (MI39:4012).
        ...style,
      }}
    />
  )
}

/**
 * The three onboarding-method cards (MI:3677-3684): a three-column grid of
 * title-plus-explanation cards, taking the canvas's own chip() pair for the
 * picked card (MI:4907) — accent text on `--accent-soft` inside
 * `--accent-brd`, against `--txt2` inside `--line-strong` unpicked.
 *
 * A button rather than the drawn div, so the choice is reachable from the
 * keyboard and announced; the left alignment and the inherited family undo
 * the UA's button chrome, which is what makes it read as the drawn card.
 */
function MethodCards({
  cards,
  selected,
  onPick,
}: {
  cards: ReadonlyArray<{ value: string; label: string; sub: string }>
  selected: string
  onPick: (value: string) => void
}) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr 1fr",
        gap: 8,
      }}
    >
      {cards.map((card) => {
        const on = card.value === selected

        return (
          <button
            key={card.value}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(card.value)}
            style={{
              border: `1px solid ${on ? "var(--accent-brd)" : "var(--line-strong)"}`,
              background: on ? "var(--accent-soft)" : "transparent",
              borderRadius: 12,
              padding: "12px 14px",
              cursor: "pointer",
              textAlign: "left",
              fontFamily: "inherit",
            }}
          >
            <div
              style={{
                fontSize: 13,
                fontWeight: 500,
                color: on ? "var(--accent)" : "var(--txt2)",
              }}
            >
              {card.label}
            </div>

            <div
              style={{
                fontSize: 11.5,
                color: "var(--txt4)",
                marginTop: 4,
                lineHeight: 1.45,
              }}
            >
              {card.sub}
            </div>
          </button>
        )
      })}
    </div>
  )
}

function Chips({
  options,
  selected,
  multiple,
  onPick,
}: {
  options: Array<{ value: string; label: string }>
  selected: readonly string[]
  multiple?: boolean
  onPick: (value: string) => void
}) {
  return (
    <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
      {options.map((option) => {
        const on = selected.includes(option.value)

        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={multiple === true ? on : undefined}
            onClick={() => onPick(option.value)}
            style={{
              fontSize: 12.5,
              fontWeight: 500,
              padding: "8px 13px",
              borderRadius: 9,
              cursor: "pointer",
              color: on ? "var(--accent)" : "var(--txt2)",
              background: on ? "var(--accent-soft)" : "transparent",
              border: `1px solid ${on ? "var(--accent)" : "var(--line-strong)"}`,
              fontFamily: "inherit",
            }}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

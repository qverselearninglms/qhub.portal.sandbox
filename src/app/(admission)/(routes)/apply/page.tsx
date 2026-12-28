"use client"

import { useQuery } from "@tanstack/react-query"

import {
  StudentFormNotice,
  StudentFormShell,
  chromeFor,
} from "@/modules/registration-form/public/StudentFormShell"
import {
  applicantFormKey,
  fetchApplicantForm,
} from "@/modules/registration-form/public/applicant-form.service"
import { StudentApplication } from "@/modules/registration-form/public/StudentApplication"
import { studentFormView } from "@/modules/registration-form/public/public-form-state"

/**
 * THE SCHOOL'S ADMISSION APPLICATION — B209 §5 stage 4, at the address B213
 * §1A ruled: `/admission/apply`, inside the signed-in shell.
 *
 * ===================================================================
 * ⚠ INSIDE THE PORTAL, NOT AT A PUBLIC ADDRESS
 * ===================================================================
 * §1A: "the application never answers a public address". It sits in the
 * `(admission)` group, which wraps its pages in the portal's role guard — so
 * the applicant is already known, and the form asks for no matric number
 * (§1B drops matric from the locked set for exactly this reason).
 *
 * ===================================================================
 * A CLIENT PAGE, UNLIKE `/register`
 * ===================================================================
 * The public form is server-rendered so the four states are decided before
 * anything paints — "a student who sees the questions for a moment before
 * being told registration closed has been told two different things". Here the
 * read needs the applicant's own token, which lives in the browser, so the
 * same group's own pattern applies instead: read through `apiClient`, and draw
 * nothing of the form until the read lands.
 *
 * ===================================================================
 * THE SAME FOUR STATES, THE SAME THREE NOTICES
 * ===================================================================
 * `studentFormView` unchanged, reading `kind` off the payload — so a closed
 * application says "Applications closed on ..." and names the admissions
 * office, where the registration form says "Registration closed on ..." and
 * names the registry.
 */
export default function AdmissionApplyPage() {
  const read = useQuery({
    queryKey: applicantFormKey,
    queryFn: fetchApplicantForm,
    /*
     * NOT CACHED, for the public read's own reason: the three not-open
     * notices are decided from the server's clock against the form's dates,
     * so a cached answer would hold an application shut past the minute it
     * opened.
     */
    staleTime: 0,
  })

  /*
   * NOTHING OF THE FORM UNTIL THE READ LANDS — an empty shell, not a spinner
   * and not the questions. The shell is what the three notices sit in too, so
   * the page's frame does not jump when the answer arrives.
   */
  if (read.isPending) {
    return (
      <StudentFormShell chrome={null} school={null}>
        {null}
      </StudentFormShell>
    )
  }

  /*
   * A READ THAT FAILED IS NOT A STATE OF THE FORM. Telling an applicant that
   * applications are not open because a fetch failed would send them away from
   * an application that is open, so this says what is true and retryable —
   * the same distinction `public-form.server.ts` draws between `unreadable`
   * and `NOT_PUBLISHED`.
   */
  if (read.isError || read.data === undefined) {
    return (
      <StudentFormShell chrome={null} school={null}>
        <StudentFormNotice
          title="We couldn't load the application"
          body="Something went wrong at our end. Refresh the page to try again."
        />
      </StudentFormShell>
    )
  }

  const form = read.data
  const view = studentFormView(form)

  if (form.state !== "OPEN") {
    const chrome =
      form.state === "NOT_PUBLISHED"
        ? null
        : chromeFor(form.brand, form.school, form.short)

    return (
      <StudentFormShell
        chrome={view.kind === "notice" && view.branded ? chrome : null}
        school={form.state === "NOT_PUBLISHED" ? null : form.school}
      >
        {view.kind === "notice" ? (
          <StudentFormNotice title={view.title} body={view.body} />
        ) : null}
      </StudentFormShell>
    )
  }

  return (
    <StudentFormShell
      chrome={chromeFor(form.brand, form.school, form.short)}
      school={form.school}
    >
      <StudentApplication form={form} />
    </StudentFormShell>
  )
}

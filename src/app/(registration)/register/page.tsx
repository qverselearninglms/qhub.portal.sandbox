import { notFound } from "next/navigation"

import { getTenantBranding } from "@/lib/tenant/branding.server"
import {
  StudentFormNotice,
  StudentFormShell,
  chromeFor,
} from "@/modules/registration-form/public/StudentFormShell"
import { StudentRegistration } from "@/modules/registration-form/public/StudentRegistration"
import { getStudentForm } from "@/modules/registration-form/public/public-form.server"
import { studentFormView } from "@/modules/registration-form/public/public-form-state"

/**
 * THE STUDENT'S REGISTRATION FORM — S9B.1, at the address B93 §8 ruled:
 * `https://<label>.qhub.qverselearning.org/register`.
 *
 * ===================================================================
 * NO SLUG IN THE PATH
 * ===================================================================
 * The institution is bound from the HOST, which is what `ResolveTenant` does
 * for every request, and the form's slug is read from `/tenant/public` rather
 * than from the URL — see `public-form.server.ts` for why the subdomain label
 * will not do.
 *
 * ===================================================================
 * ITS OWN ROUTE GROUP, WITH NO LAYOUT
 * ===================================================================
 * `(root)` wraps its pages in the portal's InfoBar and NavBar, which this page
 * must not have: it draws the SCHOOL's header, it is read by people with no
 * account, and a portal nav offering them a dashboard would be an invitation
 * to a door they cannot open. A group with no layout of its own gets only the
 * root layout, which is the fonts and the tenant provider.
 *
 * ===================================================================
 * SERVER-RENDERED, DOWN TO THE THREE NOTICES
 * ===================================================================
 * The read and all four states are decided here. Only the form itself is a
 * client component, because only it has anything that moves.
 */

/* The window is read against the server's clock, so this cannot be cached. */
export const dynamic = "force-dynamic"

export default async function RegisterPage() {
  const read = await getStudentForm()

  if (!read.ok) {
    /*
     * NO FORM AT THIS ADDRESS IS A 404, which is the same answer the API gives
     * and the same answer `ResolveTenant` gives an unrecognised host — "a 404
     * with no fallback, by explicit argument".
     *
     * AND A READ THAT FAILED IS NOT ONE. Telling a student there is no form
     * because a fetch timed out would send them away from a form that is
     * open, so it throws and Next's error boundary says something went wrong
     * — which is true, and retryable.
     */
    if (read.reason === "not-found") {
      notFound()
    }

    throw new Error("The registration form could not be read")
  }

  const form = read.form
  const view = studentFormView(form)

  /*
   * NARROWED ON THE STATE, NOT ON THE VIEW. `view.kind === "notice"` is true
   * for exactly the three not-open states, but it tells the COMPILER nothing
   * about `form` — and it is right not to: only `state === "OPEN"` carries
   * `steps`, `consent` and the matric settings, which is the whole point of
   * the discriminated union. A first draft branched on the view and then read
   * `form.school` on a value that might be the one-key unpublished shape.
   */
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

  /*
   * THE SLUG THE FORM IS SUBMITTED UNDER, read the same way the form itself
   * was. `getStudentForm()` has already proved there is one — it answers
   * `not-found` when there is not — so this cannot be empty here, and the
   * fallback exists only because the type says it can be.
   */
  const tenant = await getTenantBranding()

  return (
    <StudentFormShell
      chrome={chromeFor(form.brand, form.school, form.short)}
      school={form.school}
    >
      <StudentRegistration form={form} slug={tenant?.slug ?? ""} />
    </StudentFormShell>
  )
}

import { redirect } from "next/navigation"

/**
 * An institution's own address has no homepage: none has been designed, and
 * the template that stood here stated rankings and testimonials that no
 * institution on the platform ever made. The root sends students to their
 * sign-in at /learn; staff sign in at /portal.
 *
 * Only tenant hosts get here — the proxy sends every path on the platform host
 * to /platform before any page renders.
 */
export default function TenantRootPage() {
  redirect("/learn")
}

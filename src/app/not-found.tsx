"use client"

import Link from "next/link"
import { useAppHydrated, useAppStore } from "@/store"
import { roleDashboardPath } from "@/config/nav.config"

/**
 * THE 404 — B219 §31, "an honest not-found.tsx".
 *
 * ===================================================================
 * WHAT WAS THERE BEFORE: NOTHING
 * ===================================================================
 * `find src -name "not-found*"` returned no files, so every 404 in this app
 * fell to Next's own default — an unstyled black-on-white "404 | This page
 * could not be found" with no chrome and no way back. Three places reach it
 * on purpose: `(platform)/platform/[institutionId]/page.tsx` and
 * `(registration)/register/page.tsx` both call `notFound()`, and `proxy.ts`
 * rewrites a tenant host's console routes to `/404`, a path no route serves.
 *
 * ===================================================================
 * THE WAY BACK IS THE READER'S OWN HOME, NOT "/"
 * ===================================================================
 * §31 says "a link back to the role's home", and the roles do not share one.
 * `roleDashboardPath` is the table that already answers this, and it is the
 * same table a denied RoleGuard sends people to — so the 404 and the guard
 * agree about where a given reader belongs rather than each having a guess.
 *
 * SIGNED OUT, OR NOT YET HYDRATED, THE LINK GOES TO SIGN-IN. A reader with no
 * role has no home to be sent to, and guessing one would land them on a guard
 * that bounces them straight back here. The store rehydrates from storage, so
 * `useAppHydrated` is read rather than assuming the first render knows the
 * role: without it the link would render as sign-in for a signed-in reader
 * and then change under them.
 *
 * ===================================================================
 * NO SEARCH, NO SUGGESTIONS, NO ILLUSTRATION
 * ===================================================================
 * §31 words one sentence and one link. A 404 that offers a search box
 * implies the thing exists and was mistyped, which is the opposite of honest
 * when `proxy.ts` sent the reader here for being on the wrong HOST.
 */
export default function NotFound() {
  const hydrated = useAppHydrated()
  const { user } = useAppStore()

  const home =
    hydrated && user !== null ? roleDashboardPath[user.role] : "/sign-in"

  return (
    <main className="grid min-h-[60vh] place-items-center px-6 py-16">
      <div className="max-w-sm text-center">
        <h1 className="text-lg font-semibold text-foreground">
          This page isn&apos;t here.
        </h1>

        <Link
          href={home}
          className="mt-4 inline-block text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Back to your dashboard
        </Link>
      </div>
    </main>
  )
}

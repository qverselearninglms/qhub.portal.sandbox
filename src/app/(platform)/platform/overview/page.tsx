import { Suspense } from "react"

import { SystemsOverviewPage } from "@/modules/platform-ops-overview/components/OperationsPage"

export const metadata = {
  title: "Systems Overview · QHUB Platform",
}

/**
 * SUSPENDED, because the page reads `?tab=`.
 *
 * `useSearchParams` is a client-only read: without a boundary around the
 * component that makes it, Next refuses to prerender this route at build time
 * ("useSearchParams() should be wrapped in a suspense boundary") and the whole
 * build fails rather than the one read. `PlatformShell` does the same thing
 * one layer down for its `?q` box.
 *
 * No fallback: the page draws its own loading states per panel, so a spinner
 * here would be a second one over the top of them.
 */
export default function PlatformOverviewRoute() {
  return (
    <Suspense>
      <SystemsOverviewPage />
    </Suspense>
  )
}

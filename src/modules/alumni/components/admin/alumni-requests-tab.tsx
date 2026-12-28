"use client"

import type { UseQueryResult } from "@tanstack/react-query"
import { Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"

import { useAdvanceRequest } from "../../hooks/use-alumni-mutations"
import type { AlumniOfficeRequestRow, AlumniRequestStatus } from "../../types"

/**
 * The registry's Requests tab — B219 §20.
 *
 * ===================================================================
 * ONE BUTTON PER ROW, AND THE SERVER NAMES IT
 * ===================================================================
 * A paper moves WITH REGISTRY → SENT, or WITH REGISTRY → READY → COLLECTED
 * depending on whether the graduate is collecting it. Which verb a row can take
 * is a rule about its own state, and the server already owns it — so the row
 * carries `nextStep` and `nextStepLabel` and this tab prints them.
 *
 * THE CONSOLE NEVER OFFERS A STEP A ROW CANNOT TAKE. That is why the refusal
 * for a wrong step carries no sentence: reaching it means a stale tab or two
 * officers on one queue, and the answer to both is to re-read the row.
 *
 * PENDING ROWS ARE NOT HERE AT ALL — the server's queue excludes them. An
 * unpaid request is not something the registry is holding.
 */
export function AlumniRequestsTab({
  query,
}: {
  query: UseQueryResult<AlumniOfficeRequestRow[]>
}) {
  const advance = useAdvanceRequest()

  if (query.isPending) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (query.isError) {
    return (
      <p className="py-16 text-center text-sm text-muted-foreground">
        The request queue could not be loaded.
      </p>
    )
  }

  const rows = query.data ?? []

  if (rows.length === 0) {
    return (
      <p className="py-16 text-center text-sm text-muted-foreground">
        No requests with the registry.
      </p>
    )
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-3 font-medium">Graduate</th>
            <th className="px-4 py-3 font-medium">Paper</th>
            <th className="px-4 py-3 font-medium">Where it goes</th>
            <th className="px-4 py-3 font-medium">State</th>
            <th className="px-4 py-3 text-right font-medium">Next</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-border">
              <td className="px-4 py-3 text-foreground">{row.who}</td>
              <td className="px-4 py-3 text-muted-foreground">
                {row.kindLabel}
              </td>
              <td className="px-4 py-3 text-muted-foreground">
                {/*
                  PRINTED AS SERVED. For a collected paper the server already
                  says "Collect in person at the registry"; composing that here
                  would put one sentence in two places.
                */}
                {row.destination}
              </td>
              <td className="px-4 py-3">
                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                  {row.statusBadge}
                </span>
              </td>
              <td className="px-4 py-3 text-right">
                {row.nextStep === null ? (
                  <span className="text-xs text-muted-foreground">—</span>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={advance.isPending}
                    onClick={() =>
                      advance.mutate({
                        id: row.id,
                        step: row.nextStep as Extract<
                          AlumniRequestStatus,
                          "SENT" | "READY" | "COLLECTED"
                        >,
                      })
                    }
                  >
                    {row.nextStepLabel}
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

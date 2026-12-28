"use client"

import type { UseQueryResult } from "@tanstack/react-query"
import { Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"

import {
  useCancelEvent,
  useDeleteDraft,
  useMarkRefunded,
  usePublishEvent,
} from "../../hooks/use-alumni-mutations"
import { useAlumniUi } from "../../store/alumni-ui.store"
import type { AlumniOfficeEventCard, AlumniOfficeEventRow } from "../../types"
import { AlumniEventComposer } from "./alumni-event-composer"

/**
 * The office's Events tab — B219 §22.
 *
 * ===================================================================
 * THREE LISTS, AND UPCOMING HOLDS DRAFTS
 * ===================================================================
 * That reads wrong beside the word "upcoming" until you read the drawing: a
 * draft IS an event the office is preparing for a date that has not come, and
 * it sits in the list carrying "Not published · alumni can't see it" rather
 * than in a fourth pile. The office's view of its programme includes what it
 * has not announced.
 *
 * ===================================================================
 * THE CANCELLED PILL COUNTS WHAT IS STILL OWED
 * ===================================================================
 * "CANCELLED · 2 REFUNDS TO MAKE" → "CANCELLED · ALL REFUNDED" → plain
 * "CANCELLED" for a free event. The count comes from the server, which derives
 * it from the refund rows rather than from anything this tab keeps.
 */
export function AlumniEventsTab({
  query,
}: {
  query: UseQueryResult<AlumniOfficeEventCard>
}) {
  const { composingEventId, composingNew, openComposer } = useAlumniUi()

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
        The events could not be loaded.
      </p>
    )
  }

  const card = query.data

  if (!card) {
    return null
  }

  const composing = composingNew || composingEventId !== null

  const editing =
    composingEventId === null
      ? null
      : ([...card.upcoming, ...card.past, ...card.cancelled].find(
          (event) => event.id === composingEventId
        ) ?? null)

  return (
    <div className="space-y-8">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => openComposer(null)}>
          New event
        </Button>
      </div>

      {composing ? <AlumniEventComposer event={editing} /> : null}

      <EventList title="Upcoming" rows={card.upcoming} />
      <EventList title="Past" rows={card.past} />
      <CancelledList rows={card.cancelled} />
    </div>
  )
}

function EventList({
  title,
  rows,
}: {
  title: string
  rows: AlumniOfficeEventRow[]
}) {
  const publish = usePublishEvent()
  const deleteDraft = useDeleteDraft()
  const cancel = useCancelEvent()
  const { openComposer } = useAlumniUi()

  if (rows.length === 0) {
    return null
  }

  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h2>

      <div className="space-y-2">
        {rows.map((event) => {
          const draft = event.status === "DRAFT"

          return (
            <div
              key={event.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border px-4 py-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {event.title}
                </p>
                <p className="text-xs text-muted-foreground">
                  {/*
                    THE DRAWN LINE FOR A DRAFT, which replaces the attendance
                    line rather than sitting beside it: a draft has nobody
                    going, so "0 going" would be true and useless.
                  */}
                  {draft
                    ? "Not published · alumni can't see it"
                    : `${event.going}${
                        event.capacity === null ? "" : ` of ${event.capacity}`
                      } going`}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => openComposer(event.id)}
                >
                  Change
                </Button>

                {draft ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={publish.isPending}
                      onClick={() => publish.mutate(event.id)}
                    >
                      Publish
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={deleteDraft.isPending}
                      onClick={() => deleteDraft.mutate(event.id)}
                    >
                      Delete the draft
                    </Button>
                  </>
                ) : (
                  /*
                    A PUBLISHED EVENT IS CANCELLED, NEVER DELETED. It may have
                    seats, invoices and refunds hanging off it, and deleting it
                    would take somebody's paid ticket with it. The server
                    refuses the delete too; this is not the only guard.
                  */
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={cancel.isPending}
                    onClick={() => cancel.mutate(event.id)}
                  >
                    Cancel event
                  </Button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function CancelledList({ rows }: { rows: AlumniOfficeEventRow[] }) {
  const markRefunded = useMarkRefunded()

  if (rows.length === 0) {
    return null
  }

  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        Cancelled
      </h2>

      <div className="space-y-2">
        {rows.map((event) => (
          <div
            key={event.id}
            className="space-y-3 rounded-xl border border-border px-4 py-3"
          >
            <div>
              <p className="text-sm font-medium text-foreground">
                {event.title}
              </p>
              <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                {pillFor(event)}
              </p>
            </div>

            {event.refunds.length > 0 ? (
              <ul className="space-y-1">
                {event.refunds.map((refund) => (
                  <li
                    key={refund.id}
                    className="flex items-center justify-between gap-3 text-sm"
                  >
                    <span className="truncate text-muted-foreground">
                      {refund.name} · ₦{refund.amount.toLocaleString()}
                      {refund.how === null ? "" : ` · ${refund.how}`}
                    </span>

                    {refund.done ? (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        Refunded
                      </span>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={markRefunded.isPending}
                        onClick={() =>
                          markRefunded.mutate({
                            eventId: event.id,
                            refundId: refund.id,
                          })
                        }
                        /*
                          THE DRAWN CONFIRM — "Only mark it after the money has
                          moved." — belongs on this press. It is a dialog this
                          module does not yet carry, and the title attribute is
                          not that dialog: see the module's own note in the PR.
                        */
                        title="Only mark it after the money has moved."
                      >
                        Mark refunded
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  )
}

/**
 * The cancelled row's pill, in the drawn wording.
 *
 * A FREE EVENT GETS THE BARE WORD. Nothing is owed, so "ALL REFUNDED" would
 * claim the office had done work it never had to do.
 */
function pillFor(event: AlumniOfficeEventRow): string {
  if (event.price === 0) {
    return "CANCELLED"
  }

  if (event.refundsToMake === 0) {
    return "CANCELLED · ALL REFUNDED"
  }

  return `CANCELLED · ${event.refundsToMake} REFUND${
    event.refundsToMake === 1 ? "" : "S"
  } TO MAKE`
}

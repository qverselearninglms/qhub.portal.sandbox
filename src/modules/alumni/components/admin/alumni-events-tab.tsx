"use client"

import type { UseQueryResult } from "@tanstack/react-query"
import { Loader2 } from "lucide-react"
import { useState } from "react"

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

/*
  EXPORTED FOR ITS TEST — B223 §3's two-press rule is behavioural, and a static
  render cannot falsify a click handler. The panel still renders it directly;
  nothing else imports it.
*/
export function CancelledList({ rows }: { rows: AlumniOfficeEventRow[] }) {
  const markRefunded = useMarkRefunded()

  /*
    WHICH REFUND IS MID-CONFIRM — B223 §3.
    ONE id, not a set: the drawn state is a single row asking, and arming two
    at once would leave a stale sentence sitting under a row the officer moved
    on from. Pressing Mark refunded on a second row re-arms rather than stacks.
  */
  const [asking, setAsking] = useState<number | null>(null)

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
                    {/*
                      "paid by {how}" IS THE DRAWN WORDING, not a bare middle
                      dot: the canvas row reads `{who} · {amt} · paid by {how}`
                      (Alumni Office.dc.html). Without the two words the method
                      reads as another attribute of the person.
                    */}
                    <span className="truncate text-muted-foreground">
                      {refund.name} · ₦{refund.amount.toLocaleString()}
                      {refund.how === null ? "" : ` · paid by ${refund.how}`}
                    </span>

                    {refund.done ? (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        Refunded
                      </span>
                    ) : asking === refund.id ? (
                      /*
                        THE DRAWN CONFIRM — B223 §3, replacing a `title`
                        tooltip.
                        "Only mark it after the money has moved." is a CONFIRM,
                        and the module shipped it as a hover tooltip: invisible
                        on a touch screen, invisible to a keyboard, and it
                        stopped nothing — one press recorded the refund.
                        Design drew the swap, and this is it: the sentence in
                        `--warn` at 12px, then Mark refunded as the PRIMARY and
                        Not yet as plain text. Nothing is recorded until the
                        second press.
                      */
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="text-xs text-[var(--warn)]">
                          Only mark it after the money has moved.
                        </span>

                        <Button
                          size="sm"
                          disabled={markRefunded.isPending}
                          onClick={() => {
                            setAsking(null)
                            markRefunded.mutate({
                              eventId: event.id,
                              refundId: refund.id,
                            })
                          }}
                        >
                          Mark refunded
                        </Button>

                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setAsking(null)}
                        >
                          Not yet
                        </Button>
                      </span>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={markRefunded.isPending}
                        onClick={() => setAsking(refund.id)}
                      >
                        Mark refunded
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}

            {/*
              THE FREE EVENT SAYS WHY THERE IS NOTHING TO DO — B223 §3.
              Without it the row is the bare word CANCELLED over blank space,
              which reads as a list that failed to load rather than one with
              nothing in it. Drawn at 12px in `--txt3` under the pill.
            */}
            {event.price === 0 ? (
              <p className="text-xs text-muted-foreground">
                A free event, so there&apos;s nothing to refund. Everyone going
                was told.
              </p>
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

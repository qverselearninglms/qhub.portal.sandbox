import {
  addDays,
  clockWat,
  dayTimeWat,
  todayWat,
  watDay,
} from "@/modules/portal/data/calendar"
import type { Ticket, TicketMessage } from "@/modules/portal/seed"
import type { WireTicket, WireTicketMessage } from "@/services/supportApi"

/**
 * Support tickets, wire shape to the shape the canvas draws.
 *
 * The canvas keys a ticket by its reference rather than its id, because that
 * is what a person quotes back at you. The numeric id is kept alongside so the
 * single-ticket read and the reply both have something to address.
 */

/**
 * "Yesterday 14:20" — how the canvas writes a thread timestamp — and
 * "28 Aug · 08:05" once it is older: day first, with the ruled time form, in
 * WAT, and today and yesterday are Lagos's days (README bundle 60).
 */
export function threadWhen(iso: string | null, now = new Date()): string {
  if (iso === null) return ""

  const day = watDay(iso)

  if (day === "") return ""

  const today = todayWat(now)

  if (day === today) return `Today ${clockWat(iso)}`
  if (day === addDays(today, -1)) return `Yesterday ${clockWat(iso)}`

  return dayTimeWat(iso)
}

function toMessage(m: WireTicketMessage, now?: Date): TicketMessage {
  return {
    // TicketMessage::SIDE_INSTITUTION — the institution's own messages are
    // theirs; anything else is the platform team, named as the canvas
    // names them.
    who: m.side === "INSTITUTION" ? `${m.author} (you)` : m.author,
    when: threadWhen(m.createdAt, now),
    text: m.body,
  }
}

export function toTicket(t: WireTicket, now?: Date): Ticket & { id: number } {
  return {
    id: t.id,
    ref: t.reference,
    pri: t.priority,
    subject: t.subject,
    status: t.status,
    // Absent on the list endpoint — a thread arrives with the single read.
    thread: (t.messages ?? []).map((m) => toMessage(m, now)),
  }
}

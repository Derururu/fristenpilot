import { addDaysIso, formatIsoDate } from './extract'
import type { Analysis } from './types'

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')
}

/** Fold long lines at 73 chars per RFC 5545 (continuation lines start with a space). */
function foldLine(line: string): string {
  if (line.length <= 73) return line
  const parts: string[] = []
  let rest = line
  parts.push(rest.slice(0, 73))
  rest = rest.slice(73)
  while (rest.length > 72) {
    parts.push(` ${rest.slice(0, 72)}`)
    rest = rest.slice(72)
  }
  if (rest) parts.push(` ${rest}`)
  return parts.join('\r\n')
}

function compactDate(iso: string): string {
  return iso.replace(/-/g, '')
}

export interface IcsOptions {
  /** Days before the deadline for the reminder alarm. Default 3. */
  reminderDays?: number
  /** Injectable clock for deterministic tests. */
  now?: Date
  uid?: string
}

/**
 * Build an .ics calendar file for the primary deadline, with a reminder
 * alarm a few days before. Returns null when there is no deadline.
 */
export function generateICS(analysis: Analysis, options: IcsOptions = {}): string | null {
  const deadline = analysis.primaryDeadline
  if (!deadline?.isoDate) return null
  const reminderDays = options.reminderDays ?? 3
  const now = options.now ?? new Date()
  const dtstamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const senderName = analysis.sender?.value.split(' — ')[0] ?? 'Official letter'
  const title = `FristenPilot deadline: ${senderName} (${formatIsoDate(deadline.isoDate)})`
  const descriptionLines = [
    analysis.summary,
    deadline.uncertain
      ? 'WARNING: this deadline was estimated from relative wording in the letter. Confirm the exact date with the sender.'
      : `Deadline wording in the letter: “${deadline.excerpt}”.`,
    ...analysis.checklist.map((item) => `- ${item.label}`),
    'Generated locally by FristenPilot. Not legal advice — always verify against the original letter.',
  ]

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FristenPilot//Deadline Reminder//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${options.uid ?? `fristenpilot-${compactDate(deadline.isoDate)}-${senderName.replace(/\W+/g, '-').toLowerCase()}@fristenpilot.local`}`,
    `DTSTAMP:${dtstamp}`,
    `DTSTART;VALUE=DATE:${compactDate(deadline.isoDate)}`,
    `DTEND;VALUE=DATE:${compactDate(addDaysIso(deadline.isoDate, 1))}`,
    `SUMMARY:${escapeIcsText(title)}`,
    `DESCRIPTION:${escapeIcsText(descriptionLines.join('\n'))}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Reminder: ${title}`)}`,
    `TRIGGER:-P${reminderDays}D`,
    'END:VALARM',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Due tomorrow: ${title}`)}`,
    'TRIGGER:-P1D',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(foldLine).join('\r\n') + '\r\n'
}

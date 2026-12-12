import type { Analysis } from './types'
import { daysUntil, formatIsoDate } from './extract'

/**
 * Plain-text summary the user can copy/share — e.g. to send to a friend,
 * an advice centre (Migrationsberatung/AStA) or their future self.
 * Pure function of the analysis, so it is unit-testable and can never
 * invent facts that are not in the findings.
 */
export function buildSummaryText(
  analysis: Analysis,
  checked: Record<string, boolean> = {},
  now: Date = new Date(),
): string {
  const lines: string[] = ['FristenPilot summary — German official letter', '']

  if (analysis.sender) lines.push(`Sender: ${analysis.sender.value}`)
  for (const ref of analysis.references) lines.push(`${ref.label}: ${ref.value}`)

  const deadline = analysis.primaryDeadline
  if (deadline?.isoDate) {
    const days = daysUntil(deadline.isoDate, now)
    const when =
      days > 1 ? `in ${days} days` : days === 1 ? 'tomorrow' : days === 0 ? 'today' : `${Math.abs(days)} days ago`
    lines.push(
      `${deadline.uncertain ? 'Estimated deadline' : 'Deadline'}: ${formatIsoDate(deadline.isoDate)} (${when})` +
        `${deadline.uncertain ? ' — UNCERTAIN, please verify' : ''}`,
    )
    lines.push(`  Original wording: “${deadline.excerpt}”`)
    const others = analysis.deadlines.filter((d) => d.id !== deadline.id && d.isoDate)
    for (const other of others) {
      lines.push(
        `Also: ${other.uncertain ? 'estimated deadline' : 'deadline'} ${formatIsoDate(other.isoDate!)} — “${other.excerpt}”`,
      )
    }
  } else {
    lines.push('Deadline: none recognised — check the letter manually.')
  }

  lines.push(`Risk level: ${analysis.riskLevel}`)
  if (analysis.risks.length) {
    lines.push(`Risk wording: ${analysis.risks.map((r) => `${r.label.replace('Risk: ', '')} (${r.value})`).join('; ')}`)
  }
  if (analysis.amounts.length) {
    lines.push(`Amount(s): ${analysis.amounts.map((a) => a.value).join(', ')}`)
  }
  for (const payment of analysis.paymentDetails) {
    lines.push(`${payment.label}: ${payment.value}${payment.uncertain ? ' (CHECKSUM FAILED — verify!)' : ''}`)
  }
  if (analysis.documents.length) {
    lines.push('', 'Required documents:')
    for (const doc of analysis.documents) lines.push(`- ${doc.label} (${doc.value})`)
  }
  if (analysis.checklist.length) {
    lines.push('', 'Action checklist:')
    for (const item of analysis.checklist) {
      lines.push(`- [${checked[item.id] ? 'x' : ' '}] ${item.label}`)
    }
  }
  if (analysis.uncertainties.length) {
    lines.push('', 'Please double-check:')
    for (const item of analysis.uncertainties) lines.push(`- ${item}`)
  }
  lines.push(
    '',
    'Generated locally by FristenPilot. Not legal advice — always verify against the original letter.',
  )
  return lines.join('\n')
}

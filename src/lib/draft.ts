import type { Analysis } from './types'

/**
 * Generate a polite German reply draft from the extracted facts.
 * Placeholders in [brackets] must be filled in by the user.
 * This is a writing aid, not legal advice.
 */
export function generateGermanDraft(analysis: Analysis): string {
  const senderName = analysis.sender?.value.split(' — ')[0] ?? '[Behörde / Institution]'
  const reference = analysis.references[0]
  const deadline = analysis.primaryDeadline

  const subjectParts = ['Ihre Nachricht']
  if (reference) subjectParts.push(`${reference.label}: ${reference.value}`)
  const subject = subjectParts.join(' – ')

  const lines: string[] = []
  lines.push('[Ihr Name]')
  lines.push('[Ihre Straße und Hausnummer]')
  lines.push('[PLZ Ort]')
  lines.push('[E-Mail / Telefon]')
  lines.push('')
  lines.push(`An: ${senderName}`)
  lines.push('[Anschrift der Behörde]')
  lines.push('')
  lines.push(`Betreff: ${subject}`)
  lines.push('')
  lines.push('Sehr geehrte Damen und Herren,')
  lines.push('')
  lines.push(
    'vielen Dank für Ihr Schreiben. Ich habe Ihre Nachricht erhalten und kümmere mich um die darin genannten Punkte.',
  )

  if (analysis.documents.length > 0) {
    lines.push('')
    lines.push('Folgende Unterlagen lege ich bei bzw. reiche ich nach:')
    for (const doc of analysis.documents) {
      lines.push(`- ${doc.label}`)
    }
  }

  if (analysis.amounts.length > 0) {
    lines.push('')
    lines.push(
      `Den genannten Betrag in Höhe von ${analysis.amounts.map((a) => a.value.replace('€', '') + ' EUR').join(' / ')} ` +
        'überweise ich unter Angabe des Verwendungszwecks aus Ihrem Schreiben. ' +
        'Sollte der Betrag aus Ihrer Sicht nicht korrekt sein, bitte ich um eine kurze Rückmeldung.',
    )
  }

  if (deadline) {
    lines.push('')
    if (deadline.uncertain) {
      lines.push(
        `In Ihrem Schreiben ist eine Frist genannt („${deadline.excerpt}“). ` +
          'Damit ich die Frist sicher einhalte, bitte ich Sie freundlich um eine kurze Bestätigung des genauen Fristendes.',
      )
    } else {
      lines.push(
        `Die in Ihrem Schreiben genannte Frist (${deadline.excerpt}) halte ich ein. ` +
          'Sollten noch Unterlagen fehlen, bitte ich um eine kurze Mitteilung, damit ich diese umgehend nachreichen kann.',
      )
    }
  }

  lines.push('')
  lines.push(
    'Ich bitte Sie freundlich um eine kurze schriftliche Bestätigung, dass meine Unterlagen bei Ihnen eingegangen sind.',
  )
  lines.push('')
  lines.push('Mit freundlichen Grüßen')
  lines.push('[Ihr Name]')
  lines.push('')
  lines.push('—')
  lines.push('Entwurf erstellt mit FristenPilot. Bitte vor dem Versenden prüfen und Platzhalter ausfüllen. Keine Rechtsberatung.')

  return lines.join('\n')
}

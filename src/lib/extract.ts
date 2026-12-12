import type { Analysis, ChecklistItem, Extraction, RiskLevel } from './types'

/**
 * FristenPilot local extraction engine.
 *
 * Pure, deterministic, dependency-free heuristics that run entirely in the
 * browser. No letter text ever leaves the device. Every extraction carries
 * the exact character offsets of its source fragment so the UI can highlight
 * the original wording (the "trust layer") — users never have to take a
 * machine-generated deadline on faith.
 */

let counter = 0
function nextId(kind: string): string {
  counter += 1
  return `${kind}-${counter}`
}

function make(
  text: string,
  partial: Omit<Extraction, 'id' | 'excerpt'>,
): Extraction {
  return {
    ...partial,
    id: nextId(partial.kind),
    excerpt: text.slice(partial.start, partial.end),
  }
}

const MONTHS: Record<string, number> = {
  januar: 1, jan: 1, februar: 2, feb: 2, märz: 3, maerz: 3, mär: 3,
  april: 4, apr: 4, mai: 5, juni: 6, jun: 6, juli: 7, jul: 7,
  august: 8, aug: 8, september: 9, sep: 9, sept: 9, oktober: 10, okt: 10,
  november: 11, nov: 11, dezember: 12, dez: 12,
}

const MONTH_NAMES_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

export function isoFromParts(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const d = new Date(Date.UTC(year, month - 1, day))
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    return null
  }
  const mm = String(month).padStart(2, '0')
  const dd = String(day).padStart(2, '0')
  return `${year}-${mm}-${dd}`
}

export function formatIsoDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  return `${d} ${MONTH_NAMES_EN[m - 1]} ${y}`
}

export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + days))
  return date.toISOString().slice(0, 10)
}

function todayIso(now: Date): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Words near a date that mark it as a deadline rather than e.g. the letter date. */
const DEADLINE_CUES = [
  'bis zum', 'bis spätestens', 'spätestens', 'frist', 'einzureichen',
  'eingereicht', 'abzugeben', 'vorzulegen', 'vorlegen', 'einreichen',
  'fällig', 'zahlbar', 'zu zahlen', 'anmelden', 'anmeldung',
  'rückmeldung', 'beantragen', 'termin', 'erscheinen', 'antworten',
  'stellungnahme', 'widerspruch', 'ablauf', 'endet', 'stichtag',
]

const LETTER_DATE_CUES = ['datum', 'den ', ', den', 'vom ']

function contextBefore(text: string, start: number, chars = 90): string {
  return text.slice(Math.max(0, start - chars), start).toLowerCase()
}
function contextAround(text: string, start: number, end: number, chars = 90): string {
  return text
    .slice(Math.max(0, start - chars), Math.min(text.length, end + chars))
    .toLowerCase()
}

interface RawDate { start: number; end: number; iso: string }

function findDates(text: string): RawDate[] {
  const found: RawDate[] = []
  const push = (start: number, end: number, iso: string | null) => {
    if (!iso) return
    if (found.some((f) => start < f.end && end > f.start)) return
    found.push({ start, end, iso })
  }

  // dd.mm.yyyy (also dd/mm/yyyy and dd-mm-yyyy as written in some letters)
  const numeric = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/g
  for (let m = numeric.exec(text); m; m = numeric.exec(text)) {
    push(m.index, m.index + m[0].length, isoFromParts(+m[3], +m[2], +m[1]))
  }

  // 15. Januar 2027 / 15. Jan. 2027
  const named =
    /\b(\d{1,2})\.\s*(Januar|Februar|März|Maerz|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Jan|Feb|Mär|Apr|Jun|Jul|Aug|Sep|Sept|Okt|Nov|Dez)\.?\s+(\d{4})\b/gi
  for (let m = named.exec(text); m; m = named.exec(text)) {
    const month = MONTHS[m[2].toLowerCase()]
    push(m.index, m.index + m[0].length, isoFromParts(+m[3], month, +m[1]))
  }

  return found.sort((a, b) => a.start - b.start)
}

const NUMBER_WORDS: Record<string, number> = {
  ein: 1, eine: 1, einem: 1, einen: 1, einer: 1, eines: 1,
  zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7,
  acht: 8, neun: 9, zehn: 10, vierzehn: 14, dreißig: 30,
}

function extractDatesAndDeadlines(
  text: string,
  now: Date,
): { extractions: Extraction[]; letterDateIso?: string } {
  const extractions: Extraction[] = []
  let letterDateIso: string | undefined

  for (const raw of findDates(text)) {
    const before = contextBefore(text, raw.start)
    // Only look for deadline wording inside the same sentence/line, so the
    // letter date in the header is not mistaken for a deadline because the
    // next sentence happens to contain "bis zum …".
    const sentenceStart = Math.max(
      text.lastIndexOf('\n', raw.start - 1),
      text.lastIndexOf('. ', raw.start - 1),
      raw.start - 90,
    )
    const sentenceBefore = text.slice(sentenceStart + 1, raw.start).toLowerCase()
    const afterEndCandidates = [text.indexOf('\n', raw.end), text.indexOf('. ', raw.end)]
      .filter((i) => i !== -1)
    const sentenceEnd = afterEndCandidates.length
      ? Math.min(...afterEndCandidates, raw.end + 50)
      : raw.end + 50
    const sentenceAfter = text.slice(raw.end, sentenceEnd).toLowerCase()
    const hasCue = DEADLINE_CUES.some(
      (cue) => sentenceBefore.includes(cue) || sentenceAfter.includes(cue),
    )
    const isLetterDate =
      raw.start < 800 &&
      LETTER_DATE_CUES.some(
        (cue) => before.trimEnd().endsWith(cue.trim()) || sentenceBefore.includes(cue),
      )

    if (isLetterDate && !hasCue) {
      letterDateIso ??= raw.iso
      extractions.push(make(text, {
        kind: 'date', label: 'Letter date', value: formatIsoDate(raw.iso),
        detail: 'Date printed on the letter — used to estimate relative deadlines.',
        start: raw.start, end: raw.end, confidence: 'medium', isoDate: raw.iso,
      }))
    } else {
      extractions.push(make(text, {
        kind: 'deadline', label: 'Deadline', value: formatIsoDate(raw.iso),
        detail: hasCue
          ? 'Date appears with deadline wording in the letter.'
          : 'Date found without clear deadline wording — please verify it is a deadline.',
        start: raw.start, end: raw.end,
        confidence: hasCue ? 'high' : 'uncertain',
        uncertain: !hasCue,
        isoDate: raw.iso,
      }))
    }
  }

  // Relative deadlines: "innerhalb von zwei Wochen", "binnen 14 Tagen", …
  const relative =
    /\b(?:innerhalb von|innerhalb eines|innerhalb einer|binnen|innerhalb)\s+(\d+|einem|einer|eines|einen|eine|ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|vierzehn|dreißig)\s+(Tagen?|Wochen?|Monaten?|Monats?)\b/gi
  for (let m = relative.exec(text); m; m = relative.exec(text)) {
    const amount = /^\d+$/.test(m[1]) ? parseInt(m[1], 10) : NUMBER_WORDS[m[1].toLowerCase()]
    if (!amount) continue
    const unit = m[2].toLowerCase()
    const days = unit.startsWith('woche') ? amount * 7 : unit.startsWith('monat') ? amount * 30 : amount
    const base = letterDateIso ?? todayIso(now)
    const estimate = addDaysIso(base, days)
    extractions.push(make(text, {
      kind: 'relative-deadline',
      label: 'Relative deadline (uncertain)',
      value: `≈ ${formatIsoDate(estimate)} (estimated)`,
      detail:
        `“${m[0]}” — counted from ${letterDateIso ? 'the letter date' : 'today (no letter date found)'}. ` +
        'Delivery dates and working-day rules can shift this. Confirm the exact date with the sender.',
      start: m.index, end: m.index + m[0].length,
      confidence: 'uncertain', uncertain: true, isoDate: estimate,
    }))
  }

  return { extractions, letterDateIso }
}

/** Parse a German-formatted number: 1.234,56 -> 1234.56 ; 250 -> 250 */
export function parseGermanAmount(raw: string): number {
  const cleaned = raw.replace(/\s/g, '').replace(/\./g, '').replace(',', '.')
  return parseFloat(cleaned)
}

export function formatEUR(amount: number): string {
  return `€${amount.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function extractAmounts(text: string): Extraction[] {
  const out: Extraction[] = []
  const patterns = [
    // 1.234,56 € / 250 € / 250,00 Euro
    /\b(\d{1,3}(?:\.\d{3})*(?:,\d{2})?|\d+(?:,\d{2})?)\s*(?:€|Euro\b|EUR\b)/g,
    // € 1.234,56 / EUR 250,00
    /(?:€|EUR)\s*(\d{1,3}(?:\.\d{3})*(?:,\d{2})?|\d+(?:,\d{2})?)/g,
  ]
  for (const pattern of patterns) {
    for (let m = pattern.exec(text); m; m = pattern.exec(text)) {
      const start = m.index
      const end = m.index + m[0].length
      if (out.some((o) => start < o.end && end > o.start)) continue
      const amount = parseGermanAmount(m[1])
      if (!Number.isFinite(amount) || amount <= 0) continue
      const around = contextAround(text, start, end, 80)
      const isFee = /(gebühr|kosten|beitrag|steuer|nachzahlung|zahlung|betrag|fällig|säumnis)/.test(around)
      out.push(make(text, {
        kind: 'amount', label: isFee ? 'Amount to pay / verify' : 'Amount mentioned',
        value: formatEUR(amount),
        detail: isFee
          ? 'Amount appears near payment wording. Check what it is for before paying.'
          : 'Amount mentioned in the letter — it may not be a payment demand.',
        start, end, confidence: isFee ? 'high' : 'medium', amountEUR: amount,
      }))
    }
  }
  return out.sort((a, b) => a.start - b.start)
}

interface DocTerm { term: string; en: string; aliases: string[] }

export const DOCUMENT_DICTIONARY: DocTerm[] = [
  { term: 'Passfoto', en: 'biometric passport photo', aliases: ['Passfoto', 'biometrisches Lichtbild', 'biometrisches Passfoto', 'Lichtbild'] },
  { term: 'Krankenversicherungsnachweis', en: 'proof of health insurance', aliases: ['Krankenversicherungsnachweis', 'Krankenversicherung', 'Versicherungsnachweis'] },
  { term: 'Sperrkontonachweis', en: 'blocked-account (Sperrkonto) proof', aliases: ['Sperrkontonachweis', 'Sperrkonto', 'Finanzierungsnachweis'] },
  { term: 'Immatrikulationsbescheinigung', en: 'certificate of enrolment', aliases: ['Immatrikulationsbescheinigung', 'Studienbescheinigung'] },
  { term: 'Mietvertrag', en: 'rental contract', aliases: ['Mietvertrag'] },
  { term: 'Reisepass', en: 'passport (original / copy)', aliases: ['Reisepass', 'Passkopie', 'Kopie Ihres Passes'] },
  { term: 'Aufenthaltstitel', en: 'current residence permit', aliases: ['Aufenthaltstitel', 'Aufenthaltserlaubnis'] },
  { term: 'Meldebescheinigung', en: 'registration certificate (Anmeldung)', aliases: ['Meldebescheinigung', 'Anmeldebestätigung', 'Meldebestätigung'] },
  { term: 'Geburtsurkunde', en: 'birth certificate', aliases: ['Geburtsurkunde'] },
  { term: 'Arbeitsvertrag', en: 'employment contract', aliases: ['Arbeitsvertrag'] },
  { term: 'Gehaltsnachweise', en: 'payslips / proof of income', aliases: ['Gehaltsnachweise', 'Gehaltsnachweis', 'Lohnabrechnungen', 'Einkommensnachweis'] },
  { term: 'Kontoauszüge', en: 'bank statements', aliases: ['Kontoauszüge', 'Kontoauszug'] },
  { term: 'Steuererklärung', en: 'tax return', aliases: ['Steuererklärung'] },
  { term: 'Zahlungsnachweis', en: 'proof of payment', aliases: ['Zahlungsnachweis', 'Überweisungsbeleg'] },
  { term: 'Notenübersicht', en: 'transcript of records', aliases: ['Notenübersicht', 'Transcript of Records', 'Leistungsnachweis'] },
  { term: 'Zeugnis', en: 'certificate / diploma', aliases: ['Hochschulzugangsberechtigung', 'Abiturzeugnis', 'Zeugnis'] },
  { term: 'Lebenslauf', en: 'CV', aliases: ['Lebenslauf'] },
  { term: 'Verpflichtungserklärung', en: 'formal obligation declaration', aliases: ['Verpflichtungserklärung'] },
  { term: 'Sprachzertifikat', en: 'language certificate', aliases: ['Sprachzertifikat', 'Sprachnachweis', 'TestDaF', 'DSH'] },
  { term: 'Antragsformular', en: 'completed application form', aliases: ['Antragsformular', 'ausgefüllter Antrag'] },
]

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function extractDocuments(text: string): Extraction[] {
  const out: Extraction[] = []
  for (const doc of DOCUMENT_DICTIONARY) {
    // Longest alias first so "Sperrkontonachweis" wins over "Sperrkonto".
    const aliases = [...doc.aliases].sort((a, b) => b.length - a.length)
    let matched: { start: number; end: number } | null = null
    for (const alias of aliases) {
      const re = new RegExp(escapeRegExp(alias), 'i')
      const m = re.exec(text)
      if (m) {
        // Skip explicit negations like "X ist nicht erforderlich".
        const after = text.slice(m.index + m[0].length, m.index + m[0].length + 40).toLowerCase()
        if (after.includes('nicht erforderlich') || after.includes('nicht nötig')) continue
        matched = { start: m.index, end: m.index + m[0].length }
        break
      }
    }
    if (matched) {
      out.push(make(text, {
        kind: 'document', label: doc.term, value: doc.en,
        detail: 'Document keyword found in the letter. Check the original wording for exact requirements (original vs. copy, translation, etc.).',
        start: matched.start, end: matched.end, confidence: 'high',
      }))
    }
  }
  return out.sort((a, b) => a.start - b.start)
}

const SENDERS: { term: string; en: string; aliases: string[] }[] = [
  { term: 'Ausländerbehörde', en: 'Immigration office', aliases: ['Ausländerbehörde', 'Auslaenderbehoerde', 'Landesamt für Einwanderung'] },
  { term: 'Finanzamt', en: 'Tax office', aliases: ['Finanzamt'] },
  { term: 'Bürgeramt', en: 'Citizens’ office', aliases: ['Bürgeramt', 'Bürgerbüro', 'Einwohnermeldeamt'] },
  { term: 'Prüfungsamt', en: 'Examinations office', aliases: ['Prüfungsamt'] },
  { term: 'Studierendensekretariat', en: 'Student administration office', aliases: ['Studierendensekretariat', 'Studienbüro', 'Immatrikulationsamt'] },
  { term: 'Universität / Hochschule', en: 'University', aliases: ['Universität', 'Hochschule', 'Fachhochschule'] },
  { term: 'Krankenkasse', en: 'Health insurer', aliases: ['Krankenkasse'] },
  { term: 'Jobcenter', en: 'Job centre', aliases: ['Jobcenter'] },
  { term: 'Bundesagentur für Arbeit', en: 'Federal Employment Agency', aliases: ['Bundesagentur für Arbeit', 'Agentur für Arbeit'] },
  { term: 'Amtsgericht', en: 'Local court', aliases: ['Amtsgericht'] },
  { term: 'Familienkasse', en: 'Family benefits office', aliases: ['Familienkasse'] },
  { term: 'Rundfunkbeitrag (ARD ZDF Deutschlandradio)', en: 'Broadcasting fee service', aliases: ['Rundfunkbeitrag', 'Beitragsservice'] },
]

function extractSender(text: string): Extraction | undefined {
  let best: Extraction | undefined
  for (const sender of SENDERS) {
    for (const alias of sender.aliases) {
      const m = new RegExp(escapeRegExp(alias), 'i').exec(text)
      if (m && (!best || m.index < best.start)) {
        best = make(text, {
          kind: 'sender', label: 'Sender', value: `${sender.term} — ${sender.en}`,
          start: m.index, end: m.index + m[0].length, confidence: 'high',
        })
      }
    }
  }
  return best
}

const RISK_KEYWORDS: { term: string; en: string; severity: 'high' | 'medium' }[] = [
  { term: 'Ablehnung', en: 'rejection of your application', severity: 'high' },
  { term: 'abgelehnt', en: 'application may be rejected', severity: 'high' },
  { term: 'Abschiebung', en: 'deportation', severity: 'high' },
  { term: 'Ausweisung', en: 'expulsion', severity: 'high' },
  { term: 'Exmatrikulation', en: 'de-registration from university', severity: 'high' },
  { term: 'exmatrikuliert', en: 'de-registered from university', severity: 'high' },
  { term: 'Zwangsgeld', en: 'coercive fine', severity: 'high' },
  { term: 'Vollstreckung', en: 'enforcement / collection', severity: 'high' },
  { term: 'erlischt', en: 'permit / right expires', severity: 'high' },
  { term: 'widerrufen', en: 'revoked', severity: 'high' },
  { term: 'Bußgeld', en: 'administrative fine', severity: 'medium' },
  { term: 'Säumniszuschlag', en: 'late-payment surcharge', severity: 'medium' },
  { term: 'Verspätungszuschlag', en: 'late-filing surcharge', severity: 'medium' },
  { term: 'Mahnung', en: 'payment reminder / dunning', severity: 'medium' },
  { term: 'ausgeschlossen', en: 'excluded (e.g. from an exam)', severity: 'medium' },
  { term: 'nicht zugelassen', en: 'not admitted', severity: 'medium' },
  { term: 'Kündigung', en: 'termination (contract / insurance)', severity: 'medium' },
  { term: 'Fristversäumnis', en: 'missed deadline', severity: 'medium' },
]

function extractRisks(text: string): Extraction[] {
  const out: Extraction[] = []
  for (const risk of RISK_KEYWORDS) {
    const m = new RegExp(escapeRegExp(risk.term), 'i').exec(text)
    if (!m) continue
    if (out.some((o) => m.index < o.end && m.index + m[0].length > o.start)) continue
    out.push(make(text, {
      kind: 'risk', label: `Risk: ${risk.term}`, value: risk.en,
      detail: 'Consequence wording found in the letter. Read the full sentence in context — it often describes what happens if the deadline is missed.',
      start: m.index, end: m.index + m[0].length,
      confidence: 'high', severity: risk.severity,
    }))
  }
  return out.sort((a, b) => a.start - b.start)
}

function extractReferences(text: string): Extraction[] {
  const out: Extraction[] = []
  const re =
    /\b(Aktenzeichen|Geschäftszeichen|Steuernummer|Matrikelnummer|Kundennummer|Beitragsnummer|Vorgangsnummer)\s*[:.]?\s*([A-Z0-9][A-Z0-9/-]{2,})/gi
  for (let m = re.exec(text); m; m = re.exec(text)) {
    out.push(make(text, {
      kind: 'reference', label: m[1], value: m[2],
      detail: 'Quote this reference in every reply so your case can be found.',
      start: m.index, end: m.index + m[0].length, confidence: 'high',
    }))
  }
  return out
}

export function analyzeLetter(text: string, now: Date = new Date()): Analysis {
  counter = 0
  const trimmed = text ?? ''
  const { extractions: dateExtractions } = extractDatesAndDeadlines(trimmed, now)
  const amounts = extractAmounts(trimmed)
  const documents = extractDocuments(trimmed)
  const risks = extractRisks(trimmed)
  const sender = extractSender(trimmed)
  const references = extractReferences(trimmed)

  const deadlines = dateExtractions
    .filter((e) => e.kind === 'deadline' || e.kind === 'relative-deadline')
    .sort((a, b) => (a.isoDate ?? '').localeCompare(b.isoDate ?? ''))

  const today = todayIso(now)
  const primaryDeadline =
    deadlines.find((d) => (d.isoDate ?? '') >= today) ?? deadlines[deadlines.length - 1]

  const riskLevel: RiskLevel = risks.some((r) => r.severity === 'high')
    ? 'high'
    : risks.length > 0
      ? 'medium'
      : deadlines.length > 0
        ? 'low'
        : 'unknown'

  const uncertainties: string[] = []
  if (!trimmed.trim()) uncertainties.push('No letter text yet — paste a letter or load a synthetic example.')
  if (trimmed.trim() && deadlines.length === 0) {
    uncertainties.push('No deadline recognised. Check the letter manually for dates or phrases like “innerhalb von …”.')
  }
  for (const d of deadlines) {
    if (d.kind === 'relative-deadline') {
      uncertainties.push(`Relative deadline “${d.excerpt}” is an estimate only — confirm the exact date with the sender.`)
    } else if (d.uncertain) {
      uncertainties.push(`Date ${d.value} (“${d.excerpt}”) has no clear deadline wording nearby — verify what it refers to.`)
    }
    if (d.isoDate && d.isoDate < today) {
      uncertainties.push(`Deadline ${d.value} appears to be in the past. Act immediately and ask about restoring the deadline (Wiedereinsetzung) if needed.`)
    }
  }
  if (trimmed.trim() && !sender) uncertainties.push('Sender institution not recognised — check the letterhead.')
  if (trimmed.trim() && documents.length === 0 && amounts.length === 0) {
    uncertainties.push('No required documents or amounts recognised. The letter may use wording outside the built-in dictionary.')
  }

  const dueIso = primaryDeadline?.isoDate
  const checklist: ChecklistItem[] = []
  for (const doc of documents) {
    checklist.push({
      id: `check-${doc.id}`, label: `Prepare: ${doc.label} (${doc.value})`,
      detail: 'Check original vs. copy and whether a certified translation is needed.',
      dueIso, extractionId: doc.id,
    })
  }
  for (const amount of amounts) {
    checklist.push({
      id: `check-${amount.id}`, label: `Verify and, if correct, pay ${amount.value}`,
      detail: 'Use the reference (Verwendungszweck) from the letter. Keep the payment proof.',
      dueIso, extractionId: amount.id,
    })
  }
  if (primaryDeadline) {
    checklist.push({
      id: 'check-submit',
      label: primaryDeadline.uncertain
        ? `Confirm the exact deadline, then submit / respond (estimated ${primaryDeadline.value})`
        : `Submit everything / respond by ${primaryDeadline.value}`,
      detail: 'Send early enough that it arrives before the deadline, and keep proof of sending.',
      dueIso, extractionId: primaryDeadline.id,
    })
  }
  if (sender) {
    checklist.push({
      id: 'check-confirm',
      label: `Ask ${sender.value.split(' — ')[0]} to confirm receipt in writing`,
      detail: references[0] ? `Quote reference ${references[0].label}: ${references[0].value}.` : undefined,
      dueIso, extractionId: sender.id,
    })
  }

  const summaryParts: string[] = []
  if (sender) summaryParts.push(`Letter from ${sender.value}.`)
  if (primaryDeadline) {
    summaryParts.push(
      primaryDeadline.uncertain
        ? `Estimated deadline: ${primaryDeadline.value} (uncertain — verify).`
        : `Main deadline: ${primaryDeadline.value}.`,
    )
  }
  if (documents.length) summaryParts.push(`${documents.length} required document(s) recognised.`)
  if (amounts.length) summaryParts.push(`Amount(s): ${amounts.map((a) => a.value).join(', ')}.`)
  if (risks.length) summaryParts.push(`Risk wording found: ${risks.map((r) => r.label.replace('Risk: ', '')).join(', ')}.`)

  const extractions = [
    ...(sender ? [sender] : []),
    ...references,
    ...dateExtractions,
    ...amounts,
    ...documents,
    ...risks,
  ].sort((a, b) => a.start - b.start)

  return {
    extractions, deadlines, amounts, documents, risks, sender, references,
    primaryDeadline, riskLevel, uncertainties, checklist,
    summary: summaryParts.join(' ') || 'Paste a German official letter to see what it asks of you.',
  }
}

/** Days from `now` until an ISO date (negative = past). */
export function daysUntil(iso: string, now: Date = new Date()): number {
  const [y, m, d] = iso.split('-').map(Number)
  const target = Date.UTC(y, m - 1, d)
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((target - today) / 86_400_000)
}

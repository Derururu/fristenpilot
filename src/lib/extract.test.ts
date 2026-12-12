import { describe, expect, it } from 'vitest'
import { analyzeLetter, parseGermanAmount } from './extract'
import { generateICS } from './ics'
import { generateGermanDraft } from './draft'
import { analyzeWithFallback, getLLMConfig } from './llm'
import { EXAMPLE_LETTERS } from './examples'

const NOW = new Date(2026, 11, 12) // 12 Dec 2026, local

describe('deadline extraction', () => {
  it('extracts a dd.mm.yyyy deadline after "bis zum"', () => {
    const text = 'Bitte reichen Sie die Unterlagen bis zum 15.01.2027 ein.'
    const a = analyzeLetter(text, NOW)
    expect(a.primaryDeadline?.isoDate).toBe('2027-01-15')
    expect(a.primaryDeadline?.confidence).toBe('high')
    expect(a.primaryDeadline?.excerpt).toBe('15.01.2027')
  })

  it('extracts a named-month date', () => {
    const a = analyzeLetter('Die Frist endet am 3. März 2027.', NOW)
    expect(a.primaryDeadline?.isoDate).toBe('2027-03-03')
  })

  it('treats the letter date as a letter date, not the deadline', () => {
    const text = 'Musterstadt, den 12.12.2026\nBitte zahlen Sie bis zum 20.01.2027.'
    const a = analyzeLetter(text, NOW)
    expect(a.primaryDeadline?.isoDate).toBe('2027-01-20')
    expect(a.extractions.some((e) => e.kind === 'date' && e.isoDate === '2026-12-12')).toBe(true)
  })

  it('flags relative deadlines as uncertain and estimates from the letter date', () => {
    const text =
      'Musterstadt, den 08.12.2026\nDie Anmeldung ist innerhalb von zwei Wochen vorzunehmen.'
    const a = analyzeLetter(text, NOW)
    const rel = a.deadlines.find((d) => d.kind === 'relative-deadline')
    expect(rel).toBeDefined()
    expect(rel?.uncertain).toBe(true)
    expect(rel?.isoDate).toBe('2026-12-22')
    expect(a.uncertainties.join(' ')).toMatch(/estimate/i)
  })

  it('reports uncertainty when no deadline is found', () => {
    const a = analyzeLetter('Sehr geehrte Damen und Herren, vielen Dank.', NOW)
    expect(a.primaryDeadline).toBeUndefined()
    expect(a.uncertainties.join(' ')).toMatch(/No deadline recognised/)
  })

  it('rejects impossible dates', () => {
    const a = analyzeLetter('Frist bis zum 31.02.2027.', NOW)
    expect(a.deadlines).toHaveLength(0)
  })
})

describe('amount extraction', () => {
  it('parses German amounts', () => {
    expect(parseGermanAmount('1.248,50')).toBe(1248.5)
    expect(parseGermanAmount('93,00')).toBe(93)
    expect(parseGermanAmount('250')).toBe(250)
  })

  it('extracts amounts with € suffix and EUR prefix without duplicates', () => {
    const a = analyzeLetter('Nachzahlung 1.248,50 €, Gebühr EUR 93,00, fällig bald.', NOW)
    expect(a.amounts.map((x) => x.amountEUR)).toEqual([1248.5, 93])
    expect(a.amounts[0].value).toBe('€1,248.50')
  })
})

describe('documents, sender, risk, reference', () => {
  it('matches the document dictionary', () => {
    const text =
      'Bitte bringen Sie ein Passfoto, Ihren Krankenversicherungsnachweis, die Immatrikulationsbescheinigung und Ihren Mietvertrag mit.'
    const a = analyzeLetter(text, NOW)
    const terms = a.documents.map((d) => d.label)
    expect(terms).toContain('Passfoto')
    expect(terms).toContain('Krankenversicherungsnachweis')
    expect(terms).toContain('Immatrikulationsbescheinigung')
    expect(terms).toContain('Mietvertrag')
  })

  it('skips documents explicitly marked not required', () => {
    const a = analyzeLetter('Ein Passfoto ist nicht erforderlich.', NOW)
    expect(a.documents).toHaveLength(0)
  })

  it('detects sender, risk keywords and reference numbers', () => {
    const text =
      'Ausländerbehörde Musterstadt. Aktenzeichen: ABH-2026-000123. ' +
      'Ohne Unterlagen kann Ihr Antrag abgelehnt werden (Ablehnung).'
    const a = analyzeLetter(text, NOW)
    expect(a.sender?.value).toContain('Ausländerbehörde')
    expect(a.riskLevel).toBe('high')
    expect(a.references[0]?.value).toBe('ABH-2026-000123')
  })
})

describe('trust layer: offsets', () => {
  it('every extraction excerpt equals text.slice(start, end)', () => {
    for (const example of EXAMPLE_LETTERS) {
      const a = analyzeLetter(example.text, NOW)
      expect(a.extractions.length).toBeGreaterThan(3)
      for (const e of a.extractions) {
        expect(example.text.slice(e.start, e.end)).toBe(e.excerpt)
        expect(e.end).toBeGreaterThan(e.start)
      }
    }
  })

  it('all three synthetic examples yield a deadline and a checklist', () => {
    for (const example of EXAMPLE_LETTERS) {
      const a = analyzeLetter(example.text, NOW)
      expect(a.primaryDeadline, example.id).toBeDefined()
      expect(a.checklist.length, example.id).toBeGreaterThan(0)
      expect(example.text).toContain('SYNTHETIC EXAMPLE')
    }
  })
})

describe('ics generation', () => {
  it('builds a valid all-day event with reminders', () => {
    const a = analyzeLetter(
      'Finanzamt Musterstadt. Bitte zahlen Sie 100,00 € bis zum 20.01.2027.',
      NOW,
    )
    const ics = generateICS(a, { now: new Date(Date.UTC(2026, 11, 12, 10, 0, 0)), reminderDays: 3 })
    expect(ics).not.toBeNull()
    expect(ics).toContain('BEGIN:VCALENDAR')
    expect(ics).toContain('DTSTART;VALUE=DATE:20270120')
    expect(ics).toContain('DTEND;VALUE=DATE:20270121')
    expect(ics).toContain('TRIGGER:-P3D')
    expect(ics).toContain('TRIGGER:-P1D')
    expect(ics).toContain('\r\n')
    expect(ics).toContain('END:VCALENDAR')
  })

  it('returns null without a deadline and warns on uncertain deadlines', () => {
    expect(generateICS(analyzeLetter('Hallo.', NOW))).toBeNull()
    const rel = analyzeLetter('Anmeldung innerhalb von zwei Wochen.', NOW)
    const ics = generateICS(rel, { now: NOW })
    expect(ics).toContain('estimated')
  })
})

describe('german draft', () => {
  it('fills sender, reference, documents and deadline into the template', () => {
    const a = analyzeLetter(EXAMPLE_LETTERS[0].text, NOW)
    const draft = generateGermanDraft(a)
    expect(draft).toContain('Ausländerbehörde')
    expect(draft).toContain('ABH-2026-000123')
    expect(draft).toContain('Passfoto')
    expect(draft).toContain('Sehr geehrte Damen und Herren')
    expect(draft).toContain('Keine Rechtsberatung')
  })
})

describe('llm stub / fallback', () => {
  it('is unconfigured without a key and falls back to local extraction', async () => {
    expect(getLLMConfig({}).isConfigured).toBe(false)
    expect(getLLMConfig({ VITE_LLM_API_KEY: 'test-only' }).isConfigured).toBe(true)
    const result = await analyzeWithFallback(
      'Bitte bis zum 15.01.2027 einreichen.',
      { name: 'none', isConfigured: () => false, analyze: async () => null },
      NOW,
    )
    expect(result.source).toBe('local')
    expect(result.analysis.primaryDeadline?.isoDate).toBe('2027-01-15')
  })
})

export type ExtractionKind =
  | 'deadline'
  | 'relative-deadline'
  | 'date'
  | 'amount'
  | 'document'
  | 'sender'
  | 'risk'
  | 'reference'
  | 'payment'

export type Confidence = 'high' | 'medium' | 'uncertain'
export type RiskLevel = 'high' | 'medium' | 'low' | 'unknown'

export interface Extraction {
  id: string
  kind: ExtractionKind
  /** Human-readable label, e.g. "Deadline" or the document name. */
  label: string
  /** Normalised display value, e.g. "15 Jan 2027" or "€1,250.00". */
  value: string
  detail?: string
  /** Character offsets into the original letter text. */
  start: number
  end: number
  /** Exact substring text.slice(start, end) — the trust-layer source. */
  excerpt: string
  confidence: Confidence
  uncertain?: boolean
  /** ISO date (yyyy-mm-dd) for deadlines / dates. */
  isoDate?: string
  /** Numeric amount in EUR for amount extractions. */
  amountEUR?: number
  /** Normalised IBAN (no spaces) for payment extractions. */
  iban?: string
  /** True when the year was inferred for a date written without one. */
  yearInferred?: boolean
  severity?: 'high' | 'medium'
}

export interface ChecklistItem {
  id: string
  label: string
  detail?: string
  dueIso?: string
  extractionId?: string
}

export interface Analysis {
  extractions: Extraction[]
  deadlines: Extraction[]
  amounts: Extraction[]
  documents: Extraction[]
  risks: Extraction[]
  sender?: Extraction
  references: Extraction[]
  /** IBAN / BIC / Verwendungszweck payment details. */
  paymentDetails: Extraction[]
  primaryDeadline?: Extraction
  riskLevel: RiskLevel
  uncertainties: string[]
  checklist: ChecklistItem[]
  /** Plain-language summary sentence(s). */
  summary: string
}

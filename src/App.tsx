import { useMemo, useRef, useState } from 'react'
import { analyzeLetter, daysUntil, formatIsoDate } from './lib/extract'
import { EXAMPLE_LETTERS } from './lib/examples'
import { generateICS } from './lib/ics'
import { generateGermanDraft } from './lib/draft'
import { getLLMConfig } from './lib/llm'
import { extractTextFromFile } from './lib/fileInput'
import { buildSummaryText } from './lib/summary'
import type { Extraction } from './lib/types'

const KIND_LABEL: Record<Extraction['kind'], string> = {
  deadline: 'Deadline',
  'relative-deadline': 'Relative deadline',
  date: 'Letter date',
  amount: 'Amount',
  document: 'Document',
  sender: 'Sender',
  risk: 'Risk',
  reference: 'Reference',
  payment: 'Payment',
}

function HighlightedText({
  text,
  extractions,
  selectedId,
  onSelect,
}: {
  text: string
  extractions: Extraction[]
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const segments = useMemo(() => {
    const sorted = [...extractions].sort((a, b) => {
      if (a.id === selectedId) return -1
      if (b.id === selectedId) return 1
      return a.start - b.start || b.end - b.start - (a.end - a.start)
    })
    const accepted: Extraction[] = []
    for (const e of sorted) {
      if (accepted.some((a) => e.start < a.end && e.end > a.start)) continue
      accepted.push(e)
    }
    accepted.sort((a, b) => a.start - b.start)
    const out: { key: string; text: string; extraction?: Extraction }[] = []
    let cursor = 0
    for (const e of accepted) {
      if (e.start > cursor) out.push({ key: `t-${cursor}`, text: text.slice(cursor, e.start) })
      out.push({ key: e.id, text: text.slice(e.start, e.end), extraction: e })
      cursor = e.end
    }
    if (cursor < text.length) out.push({ key: `t-${cursor}`, text: text.slice(cursor) })
    return out
  }, [text, extractions, selectedId])

  if (!text.trim()) {
    return <p className="muted">Your letter will appear here with every finding highlighted in place.</p>
  }
  return (
    <pre className="letter-view" aria-label="Original letter with highlighted findings">
      {segments.map((segment) =>
        segment.extraction ? (
          <mark
            key={segment.key}
            id={`mark-${segment.extraction.id}`}
            className={`mark mark-${segment.extraction.kind}${segment.extraction.id === selectedId ? ' mark-selected' : ''}`}
            title={`${KIND_LABEL[segment.extraction.kind]}: ${segment.extraction.label}`}
            role="button"
            tabIndex={0}
            aria-label={`${KIND_LABEL[segment.extraction.kind]}: ${segment.extraction.label} — ${segment.extraction.value}`}
            aria-pressed={segment.extraction.id === selectedId}
            onClick={() => onSelect(segment.extraction!.id)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onSelect(segment.extraction!.id)
              }
            }}
          >
            {segment.text}
          </mark>
        ) : (
          <span key={segment.key}>{segment.text}</span>
        ),
      )}
    </pre>
  )
}

export default function App() {
  const [text, setText] = useState(EXAMPLE_LETTERS[0].text)
  const [activeExample, setActiveExample] = useState<string | null>(EXAMPLE_LETTERS[0].id)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [checked, setChecked] = useState<Record<string, boolean>>({})
  const [copied, setCopied] = useState(false)
  const [summaryCopied, setSummaryCopied] = useState(false)
  const [fileStatus, setFileStatus] = useState<string | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [readingFile, setReadingFile] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [reminderDays, setReminderDays] = useState(3)
  const draftRef = useRef<HTMLTextAreaElement>(null)

  const analysis = useMemo(() => analyzeLetter(text), [text])
  const draft = useMemo(() => generateGermanDraft(analysis), [analysis])
  const llmConfigured = useMemo(() => getLLMConfig().isConfigured, [])
  const deadline = analysis.primaryDeadline
  const days = deadline?.isoDate ? daysUntil(deadline.isoDate) : null
  const doneCount = analysis.checklist.filter((item) => checked[item.id]).length

  const loadExample = (id: string) => {
    const example = EXAMPLE_LETTERS.find((e) => e.id === id)
    if (!example) return
    setText(example.text)
    setActiveExample(id)
    setSelectedId(null)
    setChecked({})
    setCopied(false)
  }

  const selectExtraction = (id: string, scroll = true) => {
    setSelectedId(id)
    if (scroll) {
      requestAnimationFrame(() => {
        document.getElementById(`mark-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      })
    }
  }

  const downloadIcs = () => {
    const ics = generateICS(analysis, { reminderDays })
    if (!ics || !deadline?.isoDate) return
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `fristenpilot-deadline-${deadline.isoDate}.ics`
    a.click()
    URL.revokeObjectURL(url)
  }

  const loadFile = async (file: File | undefined) => {
    if (!file) return
    setReadingFile(true)
    setFileError(null)
    setFileStatus(`Reading “${file.name}” locally…`)
    try {
      const result = await extractTextFromFile(file)
      setText(result.text)
      setActiveExample(null)
      setSelectedId(null)
      setChecked({})
      setCopied(false)
      setFileStatus(`Loaded ${result.sourceLabel} — read on this device, nothing was uploaded.`)
    } catch (error) {
      setFileStatus(null)
      setFileError(error instanceof Error ? error.message : 'Could not read that file.')
    } finally {
      setReadingFile(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const copySummary = async () => {
    const summary = buildSummaryText(analysis, checked)
    try {
      if (navigator.share) {
        await navigator.share({ title: 'FristenPilot summary', text: summary })
        return
      }
      throw new Error('Web Share unavailable')
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return
      try {
        await navigator.clipboard.writeText(summary)
      } catch {
        /* clipboard unavailable: summary stays visible on the page */
      }
    }
    setSummaryCopied(true)
    window.setTimeout(() => setSummaryCopied(false), 2500)
  }

  const copyDraft = async () => {
    try {
      await navigator.clipboard.writeText(draft)
    } catch {
      draftRef.current?.select()
      document.execCommand?.('copy')
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2500)
  }

  return (
    <div className="page">
      <a className="skip-link" href="#letter-input">Skip to letter input</a>

      <div className="print-only">
        <h1>FristenPilot summary</h1>
        <p>Not legal advice — verify against the original letter.</p>
      </div>

      <header className="hero">
        <p className="eyebrow">For international residents in Germany</p>
        <h1>FristenPilot</h1>
        <p className="tagline">
          Got a scary official letter in German? Paste it in — FristenPilot finds the
          deadline, the documents, the amount and the risk, and shows you the exact
          sentence each finding came from.
        </p>
        <ul className="hero-points">
          <li>🔒 100% local — paste text or drop a PDF; your letter never leaves this device</li>
          <li>🔎 Every finding links back to the original wording</li>
          <li>📅 One-click calendar reminder (.ics) + German reply draft</li>
        </ul>
        <p className="disclaimer" role="note">
          <strong>Not legal advice.</strong> FristenPilot is an orientation aid. Deadlines in
          Germany can depend on delivery dates and legal rules — always verify against the
          original letter and, for anything serious, ask a lawyer or advice centre
          (e.g. Migrationsberatung, AStA, Verbraucherzentrale).
        </p>
      </header>

      <main className="layout">
        <section
          className={dragOver ? 'panel panel-dragover' : 'panel'}
          aria-labelledby="input-heading"
          onDragOver={(event) => { event.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(event) => {
            event.preventDefault()
            setDragOver(false)
            void loadFile(event.dataTransfer.files?.[0])
          }}
        >
          <h2 id="input-heading">1 · Your letter</h2>
          <div className="example-row" role="group" aria-label="Load a synthetic example letter">
            {EXAMPLE_LETTERS.map((example) => (
              <button
                key={example.id}
                type="button"
                className={activeExample === example.id ? 'chip chip-active' : 'chip'}
                onClick={() => loadExample(example.id)}
                aria-pressed={activeExample === example.id}
                title={example.description}
              >
                {example.title}
              </button>
            ))}
          </div>
          <p className="muted small">
            Examples are fully synthetic — invented names, addresses and numbers.
            Or paste your own letter below; it is processed only in your browser.
          </p>

          <div className="row no-print">
            <button
              type="button"
              className="button button-ghost"
              disabled={readingFile}
              onClick={() => fileInputRef.current?.click()}
            >
              {readingFile ? '⏳ Reading file…' : '📄 Open PDF / .txt letter (local only)'}
            </button>
            <span className="muted small">…or drag &amp; drop the file onto this panel. Text-layer PDFs only — scans are not OCRed.</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf,text/plain,.txt,.md"
              className="visually-hidden"
              aria-label="Open a PDF or text letter from this device"
              onChange={(event) => void loadFile(event.target.files?.[0])}
            />
          </div>
          {fileStatus && <p className="file-status" role="status">{fileStatus}</p>}
          {fileError && <p className="file-error" role="alert">{fileError}</p>}

          <label htmlFor="letter-input">German official letter (paste text)</label>
          <textarea
            id="letter-input"
            value={text}
            rows={14}
            onChange={(event) => {
              setText(event.target.value)
              setActiveExample(null)
              setSelectedId(null)
            }}
            placeholder="Sehr geehrte Frau … / Sehr geehrter Herr …"
          />
          <div className="row-between">
            <span className="muted small">{text.length} characters · analysed locally, nothing is uploaded</span>
            <button
              type="button"
              className="button button-ghost"
              onClick={() => { setText(''); setActiveExample(null); setSelectedId(null); setChecked({}) }}
            >
              Clear
            </button>
          </div>

          <h3>Original letter — click a highlight or a finding</h3>
          <HighlightedText
            text={text}
            extractions={analysis.extractions}
            selectedId={selectedId}
            onSelect={(id) => selectExtraction(id, false)}
          />
          <ul className="legend" aria-label="Highlight legend">
            <li><span className="swatch mark-deadline" /> Deadline</li>
            <li><span className="swatch mark-amount" /> Amount</li>
            <li><span className="swatch mark-document" /> Document</li>
            <li><span className="swatch mark-risk" /> Risk</li>
            <li><span className="swatch mark-sender" /> Sender</li>
            <li><span className="swatch mark-payment" /> Payment (IBAN)</li>
          </ul>
        </section>

        <section className="panel" aria-labelledby="results-heading">
          <h2 id="results-heading">2 · What it means for you</h2>

          <div className={`risk-card risk-${analysis.riskLevel}`} role="status">
            <p className="risk-title">
              {analysis.riskLevel === 'high' && '⚠️ High risk — act now'}
              {analysis.riskLevel === 'medium' && '🟠 Medium risk — do not ignore this'}
              {analysis.riskLevel === 'low' && '🟢 Deadline found, no severe consequence wording'}
              {analysis.riskLevel === 'unknown' && '❔ Not enough recognised yet'}
            </p>
            <p>{analysis.summary}</p>
            {deadline?.isoDate && (
              <p className="deadline-line">
                <strong>{deadline.uncertain ? 'Estimated deadline' : 'Deadline'}: {formatIsoDate(deadline.isoDate)}</strong>
                {days !== null && (
                  <span className="badge">
                    {days > 1 ? `in ${days} days` : days === 1 ? 'tomorrow' : days === 0 ? 'today' : `${Math.abs(days)} days ago`}
                  </span>
                )}
                {deadline.uncertain && <span className="badge badge-warn">uncertain — verify</span>}
              </p>
            )}
            {analysis.deadlines.length > 1 && (
              <p className="small">
                This letter has {analysis.deadlines.length} deadlines — the soonest is shown
                above. All of them are listed under Findings; do not miss the others.
              </p>
            )}
          </div>

          {analysis.uncertainties.length > 0 && (
            <div className="uncertainty" role="note">
              <h3>Please double-check</h3>
              <ul>
                {analysis.uncertainties.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          )}

          <h3>Findings — click to see the source sentence</h3>
          {analysis.extractions.length === 0 ? (
            <p className="muted">Nothing recognised yet. Paste a letter or load an example.</p>
          ) : (
            <ul className="findings">
              {analysis.extractions.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    className={selectedId === e.id ? 'finding finding-selected' : 'finding'}
                    onClick={() => selectExtraction(e.id)}
                    aria-pressed={selectedId === e.id}
                  >
                    <span className={`finding-kind mark-${e.kind}`}>{KIND_LABEL[e.kind]}</span>
                    <span className="finding-main">
                      <strong>{e.label}: {e.value}</strong>
                      {e.uncertain && <span className="badge badge-warn">uncertain</span>}
                      <span className="finding-excerpt">“{e.excerpt}”</span>
                      {e.detail && <span className="muted small">{e.detail}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <h3>
            Action checklist{' '}
            <span className="muted small">({doneCount}/{analysis.checklist.length} done)</span>
          </h3>
          {analysis.checklist.length === 0 ? (
            <p className="muted">Your checklist will appear here once a deadline or document is recognised.</p>
          ) : (
            <ul className="checklist">
              {analysis.checklist.map((item) => (
                <li key={item.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={Boolean(checked[item.id])}
                      onChange={(event) =>
                        setChecked((prev) => ({ ...prev, [item.id]: event.target.checked }))
                      }
                    />
                    <span className={checked[item.id] ? 'done' : undefined}>
                      {item.label}
                      {item.dueIso && <span className="muted small"> · by {formatIsoDate(item.dueIso)}</span>}
                      {item.detail && <span className="muted small block">{item.detail}</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}

          <div className="row no-print">
            <button type="button" className="button button-ghost" onClick={() => void copySummary()}>
              {summaryCopied ? '✓ Summary copied' : '📋 Copy / share summary'}
            </button>
            <button type="button" className="button button-ghost" onClick={() => window.print()}>
              🖨️ Print / save as PDF
            </button>
            <span className="muted small" aria-live="polite">
              {summaryCopied ? 'Summary copied — paste it anywhere.' : 'For an advice centre, a friend, or your files.'}
            </span>
          </div>

          <h3>3 · Calendar reminder &amp; reply draft</h3>
          <div className="row">
            <label htmlFor="reminder-days">Remind me</label>
            <select
              id="reminder-days"
              value={reminderDays}
              onChange={(event) => setReminderDays(Number(event.target.value))}
            >
              <option value={7}>7 days before</option>
              <option value={3}>3 days before</option>
              <option value={1}>1 day before</option>
            </select>
            <button type="button" className="button" onClick={downloadIcs} disabled={!deadline}>
              📅 Download .ics calendar file
            </button>
          </div>
          {!deadline && <p className="muted small">A calendar file needs a recognised deadline.</p>}

          <label htmlFor="draft">German reply draft (check before sending)</label>
          <textarea id="draft" ref={draftRef} value={draft} rows={14} readOnly />
          <div className="row">
            <button type="button" className="button" onClick={copyDraft}>
              {copied ? '✓ Copied' : 'Copy draft'}
            </button>
            <span className="muted small" aria-live="polite">
              {copied ? 'Draft copied to clipboard.' : 'Fill in the [placeholders] and check every detail.'}
            </span>
          </div>
        </section>
      </main>

      <footer className="footer">
        <p>
          <strong>Privacy:</strong> all analysis runs locally in your browser with built-in
          rules{llmConfigured ? ' (an LLM key is configured, but the provider is still a stub — nothing is sent)' : ''}.
          No account, no upload, no tracking in this demo.
        </p>
        <p>
          <strong>Not legal advice.</strong> FristenPilot can miss or misread things. The
          highlighted original wording is the source of truth — if a finding and the letter
          disagree, trust the letter and get advice.
        </p>
      </footer>
    </div>
  )
}

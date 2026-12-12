/**
 * Local file input: read a letter from a .txt file or a text-layer PDF
 * without uploading anything.
 *
 * pdf.js is loaded lazily (dynamic import) only when the user actually
 * picks a PDF, so the initial page stays small and works offline; the
 * PDF bytes are parsed in a web worker on this device and never sent
 * anywhere. Scanned PDFs without a text layer are reported honestly —
 * this app does not pretend to OCR.
 */

export type FileKind = 'pdf' | 'text' | 'unsupported'

export function detectFileKind(name: string, type = ''): FileKind {
  const lower = name.toLowerCase()
  if (type === 'application/pdf' || lower.endsWith('.pdf')) return 'pdf'
  if (type.startsWith('text/') || /\.(txt|md|text)$/.test(lower)) return 'text'
  return 'unsupported'
}

export interface PdfTextItemLike {
  str: string
  hasEOL?: boolean
}

/** Join pdf.js text items into readable lines (pure, unit-tested). */
export function joinPdfTextItems(items: PdfTextItemLike[]): string {
  let out = ''
  for (const item of items) {
    if (!item.str) {
      if (item.hasEOL && !out.endsWith('\n')) out += '\n'
      continue
    }
    if (out && !out.endsWith('\n') && !out.endsWith(' ') && !item.str.startsWith(' ')) {
      out += ' '
    }
    out += item.str
    if (item.hasEOL) out += '\n'
  }
  return out
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export const MAX_FILE_BYTES = 25 * 1024 * 1024
export const MAX_PDF_PAGES = 20

export interface FileReadResult {
  text: string
  sourceLabel: string
}

export async function extractTextFromFile(file: File): Promise<FileReadResult> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`“${file.name}” is larger than 25 MB — please paste the letter text instead.`)
  }
  const kind = detectFileKind(file.name, file.type)
  if (kind === 'unsupported') {
    throw new Error(
      `“${file.name}” is not a PDF or text file. FristenPilot reads PDFs with a text layer and .txt files locally; for photos/scans, paste the text instead.`,
    )
  }
  if (kind === 'text') {
    const text = (await file.text()).trim()
    if (!text) throw new Error(`“${file.name}” appears to be empty.`)
    return { text, sourceLabel: file.name }
  }

  // PDF: lazy-load pdf.js + its worker from this same static site.
  const [pdfjs, workerUrl] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl.default
  const data = new Uint8Array(await file.arrayBuffer())
  const doc = await pdfjs.getDocument({ data }).promise
  try {
    const pages = Math.min(doc.numPages, MAX_PDF_PAGES)
    const pageTexts: string[] = []
    for (let pageNo = 1; pageNo <= pages; pageNo += 1) {
      const page = await doc.getPage(pageNo)
      const content = await page.getTextContent()
      const items = content.items.filter(
        (item): item is typeof item & PdfTextItemLike => 'str' in item,
      )
      pageTexts.push(joinPdfTextItems(items))
    }
    const text = pageTexts.filter(Boolean).join('\n\n').trim()
    if (text.replace(/\s/g, '').length < 20) {
      throw new Error(
        `No readable text layer found in “${file.name}” — it is probably a scan or photo. ` +
          'FristenPilot does not OCR scans (that would need a large download and can misread digits). ' +
          'Please paste the letter text, or use a text-layer PDF from the authority’s portal.',
      )
    }
    const suffix = doc.numPages > MAX_PDF_PAGES ? ` (first ${MAX_PDF_PAGES} of ${doc.numPages} pages)` : ''
    return { text, sourceLabel: `${file.name}${suffix}` }
  } finally {
    await doc.destroy()
  }
}

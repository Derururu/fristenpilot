# FristenPilot

**A rescue assistant for German official letters — built for international residents in Germany.**

Paste a letter from the Ausländerbehörde, Finanzamt, university or another authority.
FristenPilot finds the **deadline**, the **required documents**, any **amount to pay**,
the **sender**, the **reference number** and the **risk wording** (what happens if you
miss the deadline) — and, crucially, shows you the **exact original wording** behind
every finding. Click a finding and the source fragment is highlighted in the letter.
No finding without a source: that is the trust layer.

It then turns the findings into an action checklist, a calendar reminder (`.ics`
download) and a polite German reply draft you can copy.

> **Not legal advice.** FristenPilot is an orientation aid. German deadlines can depend
> on delivery dates (Bekanntgabe), working-day rules and the specific procedure.
> Always verify against the original letter, and for anything serious get advice
> (Migrationsberatung, AStA / Studierendenwerk, Verbraucherzentrale, or a lawyer).

> **Privacy by design:** all analysis runs locally in the browser with deterministic
> rules. No account, no upload, no tracking, no API key needed for the full demo.
> The three built-in example letters are fully synthetic — invented names, addresses,
> reference numbers and amounts.

## Features

- **Input:** paste German letter text, or load one of 3 synthetic examples
  (residence-permit documents, tax-office payment notice, university
  enrolment/exam registration).
- **Local extraction (pure TypeScript, no backend):**
  - Deadlines in `dd.mm.yyyy` and `15. Januar 2027` formats, distinguished from the
    letter date; deadline wording (`bis zum`, `spätestens`, `fällig`, …) raises confidence.
  - Relative deadlines (`innerhalb von zwei Wochen`, `binnen 14 Tagen`,
    `innerhalb von einem Monat`) are estimated from the letter date and **explicitly
    flagged as uncertain**.
  - Amounts in German format (`1.248,50 €`, `EUR 93,00`).
  - Required documents via a dictionary (Passfoto, Krankenversicherungsnachweis,
    Sperrkonto, Immatrikulationsbescheinigung, Mietvertrag, …), with English glosses.
  - Sender institution, reference numbers (Aktenzeichen, Steuernummer,
    Matrikelnummer, …) and risk keywords (Ablehnung, Zwangsgeld, Exmatrikulation,
    Säumniszuschlag, Vollstreckung, …) with a high/medium/low risk rating.
- **Trust layer:** every extraction carries character offsets (`start`/`end`) into the
  original text; clicking a finding highlights the exact source fragment.
- **Output:** risk card with days-remaining, uncertainty warnings, tickable action
  checklist, `.ics` calendar file with reminders (7/3/1 days before + 1 day before),
  and a German reply draft generated from the extracted facts with one-click copy.
- **Accessible, responsive UI:** English interface, German letter content, labelled
  controls, visible focus, keyboard-reachable findings, system font stack, no external
  CDN assets (works offline after build).

## Architecture

```
src/
  App.tsx            UI: hero, two-column layout, highlighting, checklist, draft
  index.css          styles (no external fonts/images)
  lib/
    types.ts         Extraction / Analysis types (offsets are first-class)
    extract.ts       local rule-based extraction engine (pure, testable)
    examples.ts      3 fully synthetic example letters
    ics.ts           RFC 5545 .ics generation with VALARM reminders
    draft.ts         German reply-draft template filled from the analysis
    llm.ts           optional LLM provider interface + stub (see below)
    extract.test.ts  Vitest unit tests
amplify.yml          AWS Amplify build settings
.env.example         optional LLM env vars (no real keys, ever)
```

Stack: **Vite + React + TypeScript**, static output in `dist/` — ideal for
AWS Amplify Hosting (or any static host).

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest unit tests for the extraction engine
npm run build      # type-check + production build into dist/
npm run preview    # preview the production build
```

Node 20+ recommended. No environment variables are required.

## Deploy on AWS Amplify

1. Push this folder to a GitHub repository.
2. In the AWS Amplify console: **Create new app → Host web app → GitHub**, pick the
   repo and branch.
3. Amplify auto-detects the included `amplify.yml`:
   - build command: `npm run build` (after `npm ci`)
   - artifacts: `dist/`
   If you prefer entering settings manually, use exactly those values.
4. Environment variables: **none required**. Optionally set `VITE_LLM_API_KEY`,
   `VITE_LLM_ENDPOINT`, `VITE_LLM_MODEL` under *App settings → Environment variables*
   if you implement the LLM provider (see below) — never commit keys to the repo.
5. Deploy. Every push to the branch redeploys automatically.

Because the app is a single-page static site with no client-side routing, no rewrite
rules are needed.

## Optional LLM integration

`src/lib/llm.ts` defines an `LLMProvider` interface and a stub. Today
`analyzeWithFallback()` always returns the local analysis — with or without a key —
so the demo is complete and private by default.

To plug in a real model:

1. Copy `.env.example` to `.env.local` (local) or set the variables in Amplify.
2. Implement the provider call in `llm.ts`: request structured JSON matching the
   `Analysis` type.
3. **Validate before trusting:** for every extraction the model returns, check
   `text.slice(start, end) === excerpt`. Discard or flag anything that does not
   verify against the original letter. The trust layer only works if the model
   cannot invent sources.
4. Prefer a backend proxy (e.g. an Amplify Function / Lambda) holding the API key.
   Any `VITE_*` variable is embedded in the browser bundle and is effectively public.

## Known limitations

- Rule-based extraction can miss unusual phrasing, scanned/OCR text with errors, and
  documents outside the built-in dictionary. Uncertain items are flagged, but the
  original letter remains the source of truth.
- Relative-deadline estimates ignore delivery fiction (e.g. the 3-day rule),
  weekends/public holidays and procedure-specific rules.
- One primary deadline is used for the calendar file; letters with several deadlines
  list all of them as findings, but only the soonest upcoming one is exported.
- The reply draft is a polite template, not a legal submission (no Widerspruch
  reasoning, no legal citations).

## Disclaimer

FristenPilot provides general orientation only and is **not legal, tax or immigration
advice**. Example letters are synthetic. Letter text you paste is processed only in
your browser and is not transmitted anywhere by this app.

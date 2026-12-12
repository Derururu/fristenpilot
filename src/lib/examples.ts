export interface ExampleLetter {
  id: string
  title: string
  description: string
  text: string
}

/**
 * Fully synthetic example letters. Every name, address, reference number
 * and amount below is invented for demonstration purposes only.
 */
export const EXAMPLE_LETTERS: ExampleLetter[] = [
  {
    id: 'auslaenderbehoerde',
    title: 'Residence permit — missing documents',
    description: 'Ausländerbehörde asks for documents before a deadline (synthetic).',
    text: `[SYNTHETIC EXAMPLE — all names, addresses and numbers are invented]

Stadt Musterstadt
Ausländerbehörde
Beispielstraße 12, 12345 Musterstadt

An
Frau Amina Beispiel
Musterweg 3
12345 Musterstadt

Musterstadt, den 12.12.2026
Aktenzeichen: ABH-2026-000123

Betreff: Verlängerung Ihrer Aufenthaltserlaubnis – fehlende Unterlagen

Sehr geehrte Frau Beispiel,

Sie haben die Verlängerung Ihrer Aufenthaltserlaubnis beantragt. Für die weitere Bearbeitung benötigen wir noch folgende Unterlagen:

- ein aktuelles biometrisches Passfoto
- einen gültigen Krankenversicherungsnachweis
- eine aktuelle Immatrikulationsbescheinigung
- einen Nachweis über ein Sperrkonto (Sperrkontonachweis)
- eine Kopie Ihres Mietvertrags (Mietvertrag)

Bitte reichen Sie die genannten Unterlagen spätestens bis zum 15.01.2027 bei uns ein. Bringen Sie zu Ihrem Termin außerdem Ihren Reisepass und Ihren bisherigen Aufenthaltstitel im Original mit.

Wir weisen darauf hin, dass Ihr Antrag ohne die vollständigen Unterlagen abgelehnt werden kann (Ablehnung). Eine Fristversäumnis kann außerdem zum Erlöschen Ihres Aufenthaltsrechts führen; Ihr Aufenthaltstitel erlischt in diesem Fall.

Für die Bearbeitung wird eine Gebühr in Höhe von 93,00 € erhoben, die bei der Vorsprache zu zahlen ist.

Mit freundlichen Grüßen
Im Auftrag
Sachbearbeitung Ausländerbehörde Musterstadt`,
  },
  {
    id: 'finanzamt',
    title: 'Tax office — payment notice',
    description: 'Finanzamt notice with an amount, a deadline and a surcharge warning (synthetic).',
    text: `[SYNTHETIC EXAMPLE — all names, addresses and numbers are invented]

Finanzamt Musterstadt
Steuerstraße 1, 12345 Musterstadt

An
Herrn Jonas Beispiel
Musterweg 3
12345 Musterstadt

Datum: 10.12.2026
Steuernummer: 12/345/67890

Betreff: Einkommensteuerbescheid – Nachzahlung

Sehr geehrter Herr Beispiel,

für das vergangene Kalenderjahr ergibt sich eine Nachzahlung in Höhe von 1.248,50 €. Der Betrag ist bis zum 20.01.2027 fällig und auf das Konto IBAN DE89 3704 0044 0532 0130 00 (BIC: COBADEHDXXX) zu überweisen.
Verwendungszweck: Steuernummer 12/345/67890

Bitte beachten Sie: Bei verspäteter Zahlung wird ein Säumniszuschlag erhoben. Nach fruchtlosem Ablauf der Frist kann die Vollstreckung eingeleitet werden. Sie erhalten dann eine Mahnung mit weiteren Kosten.

Sollten Sie mit diesem Bescheid nicht einverstanden sein, können Sie innerhalb von einem Monat nach Bekanntgabe schriftlich Widerspruch einlegen. Legen Sie in diesem Fall bitte Ihre Steuererklärung und die entsprechenden Kontoauszüge bei.

Mit freundlichen Grüßen
Finanzamt Musterstadt`,
  },
  {
    id: 'universitaet',
    title: 'University — enrolment & exam registration',
    description: 'Studierendensekretariat / Prüfungsamt deadline with relative wording (synthetic).',
    text: `[SYNTHETIC EXAMPLE — all names, addresses and numbers are invented]

Universität Musterstadt
Studierendensekretariat und Prüfungsamt
Campusplatz 1, 12345 Musterstadt

An
Frau Lena Beispiel
Musterweg 3
12345 Musterstadt

Musterstadt, den 08.12.2026
Matrikelnummer: 1234567

Betreff: Rückmeldung und Prüfungsanmeldung Sommersemester

Sehr geehrte Frau Beispiel,

für die Rückmeldung zum kommenden Semester überweisen Sie bitte den Semesterbeitrag in Höhe von 312,40 € bis spätestens 28.02.2027. Reichen Sie außerdem eine aktuelle Krankenversicherung (Krankenversicherungsnachweis) ein.

Die Anmeldung zu den Prüfungen ist innerhalb von zwei Wochen nach Erhalt dieses Schreibens über das Studierendenportal vorzunehmen. Halten Sie dafür Ihre Immatrikulationsbescheinigung und Ihre Notenübersicht bereit.

Bitte beachten Sie: Wer sich nicht fristgerecht zurückmeldet, wird exmatrikuliert (Exmatrikulation). Eine verspätete Prüfungsanmeldung führt dazu, dass Sie zu der Prüfung nicht zugelassen werden.

Mit freundlichen Grüßen
Studierendensekretariat der Universität Musterstadt`,
  },
]

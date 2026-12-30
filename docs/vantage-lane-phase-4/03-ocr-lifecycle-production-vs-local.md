# Faza 4 — ciclul de viață OCR: producție vs local

**Inspecție:** 29/12/2026, SELECT only  
**Recovery / scan / import:** neexecutate pe producție

## Ce există

| Componentă | Producție | Local |
|---|---|---|
| `document_ocr_jobs` | 1608 rânduri | același tabel, citit read-only |
| `document_auto_review_jobs` | 73 rânduri, înghețate după 28/12 | poller în `instrumentation.ts` |
| Trigger `enqueue_document_auto_review` | prezent pe insert/update `file_url` | același SQL, ne-reaplicat |
| Worker OCR Admin | a rulat istoric; 72 processing blocate | `scanDocumentOcr` |
| Driver App upload | nu creează job OCR direct | după `file_url`, refolosește trigger-ul existent; fără al doilea pipeline |
| Identity/address/bank/counterpart/hire | 0 joburi OCR | încă în afara auto-review |
| Duplicate prevention | absent; max 53 joburi/document | adăugat local pentru job `processing` activ |
| Retry mărginit | attempt=1 peste tot | max 3, local |
| Stale recovery | 72 joburi vechi, unele din 25/12 | funcție locală; blocată pe host producție |
| Version-safe write | neverificat live | skip dacă `file_url` se schimbă |

## Evenimente cerute

| Eveniment | Producție observată | Local după Faza 4 |
|---|---|---|
| Upload nou | trigger auto-review; OCR Admin manual/batch | gărzi locale; netestate prin scriere |
| Upload lipsă / cont gol | fără document, fără OCR | onboarding poate începe |
| Înlocuire expired/rejected | trigger pe `file_url` | version-safe skip local |
| Documente vehicul noi | același trigger | același |
| Upload admin | kick auto-review | local: kick doar dacă există fișier OCR-supported; neexecutat pe producție |
| Retry | absent | mărginit local |
| Scheduled jobs | fără dovadă de rulare după 28/12 | poller local, nepornit în teste write |

## Lanț țintă

Upload → version → queue → classification → extraction → evidence → display → driver confirmation → discrepancy → review

În producție, queue/OCR există parțial pentru 6 tipuri. Display Admin există din fazele anterioare. Driver confirmation este implementată local ca declared evidence; RLS producție rămâne staff-only până la migrarea pregătită. Confirmările admin 263 și official 0 sunt neschimbate.

## Concluzie

Ciclul automat nu funcționează complet în producție. Îmbunătățirile sunt locale și neaplicate. Joburile blocate și duplicatele din producție rămân până la o autorizare separată.

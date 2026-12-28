# 08 — OCR și verificare

## Arhitectură de păstrat

`document_field_sets`, `document_field_audit`, `document_ocr_jobs`, `document_auto_review_jobs`, `admin_document_extraction_v1`, preprocessing, classification, templates, extraction, confidence, evidence, pages, correction registries, shadow, exception queues.

Nu se pornește OCR bulk. Nu se resetează shadow. Nu se modifică decizii, corecții sau confirmări.

## Patru straturi

1. declared — șofer / profil / admin
2. ocr_extracted — propunere
3. admin_confirmed — review
4. officially_verified — doar sursă autorizată

Live: declared 806, ocr 663, admin_confirmed 262, officially_verified 0.

OCR nou nu rescrie silențios admin-confirmed. VL-BR-093. Codul local confirmă automat la ≥ 0.98 dacă nu e conflict; asta nu e verificare oficială. VL-BR-094.

## Shadow local, reverificat fără rescan

| Indicator | Valoare |
|---|---|
| Documente / succes | 831 / 831 |
| Counterpart / hire | 110 / 52 |
| Confirmări admin producție | 262 |
| Review exceptions (audit) | 331 |
| missing_page | 16 |
| insurance_coverage_unclear | 22 |
| external_verification_required | 223 |
| decisions.json / corrections.json | goale |
| summary generatedAt | 2026-12-28T05:01:06.315Z |

669 structurate rămâne cifra din audit; summary-ul local nu a fost rescris în această fază.

## Producție OCR, reverificat

| Status job | Audit dimineață | Această fază |
|---|---|---|
| completed | 1384 | 1384 |
| skipped | 109 | 109 |
| failed | 38 | **42** |
| processing | 25 | **39** |

Processing: cel mai vechi 25/12/2026, cel mai nou 28/12/2026. Failed: 23/12–28/12. Auto-review: approved 35, manual 19, skipped 14, failed 4, processing 1. Queued 8 din audit nu mai apare.

Stuck/failed/retry: MISSING ca proces operațional închis. VL-BR-095. Nu s-a repornit nimic.

## Ready vs additional work

Ready = documente required actualmente conforme. Additional work = excepții OCR, autoritate unclear, H&R neverificat, pagini lipsă, official pending. Ținta: adminii revizuiesc excepții reale.

## Verificare oficială

Reverificat: `officially_verified=0`, `dvla_licence_checks=0`, `licence_verifications=0`.

| Verificare | Automat | Necesită șofer | Acces autorizat | Manual | Imposibil acum |
|---|---|---|---|---|---|
| DVLA entitlement | nu | check code | ADD contractual | da | scraping |
| DVSA MOT | posibil cu API key | nu | înregistrare DVSA | da | din poza MOT ca official |
| TfL driver/vehicle | nu ca API public de operator | nu | canale TfL | da | din badge/OCR |
| Consilii | nu | nu | registru propriu | da | un API comun |

OCR match ≠ official. VL-BR-034. Nu se ocolește accesul extern.

Înregistrare viitoare: sursă, dată, rezultat, dovezi, valabilitate, administrator, document/entitate.

Counterpart și DVLA check code: VL-DEC-007, VL-DEC-008. Photocard în slot counterpart nu e verificare oficială.

## Păstrare

VL-BR-021. Această fază a citit shadow și DB; nu a scris.

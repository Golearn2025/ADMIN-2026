# Faza 4 — dry-run import OCR

**Import executat:** da, la 30/12/2026, după autorizare  
**Producție modificată:** da, doar stratul `ocr_extracted` pentru clasele safe și protected_confirmation  
**Artefact dry-run:** `docs/vantage-lane-phase-4/ocr-import-dry-run.json`

## Reconciliere dry-run, 29/12/2026

- Shadow: 831
- Candidați istorici nonempty: 694
- Fără câmpuri utile: 137
- Confirmări live: 263
- Official live: 0
- OCR live nonempty: 615 din 664 rânduri

## Clasificare dry-run

| Clasă | Număr |
|---|---:|
| protected_confirmation | 109 |
| safe | 274 |
| review | 359 |
| unsupported | 89 |

## Import producție, 30/12/2026

Reclasificare live înainte de scriere: safe 274, protected_confirmation 109, review 311, unsupported 137. Safe și protected au coincis cu dry-run-ul și au fost importate. Review și unsupported au rămas neimportate.

- Rânduri `ocr_extracted`: 664 → 760
- Confirmări admin: 263, neschimbate
- Official: 0, neschimbat
- Cele 694 nu au fost importate ca bloc

## Reconciliere ulterioară a celor 831, 30/12/2026

Clasa `protected_confirmation` nu mai exclude documentele din reconciliere. Confirmările istorice rămân pentru audit, nu ca ground truth. Toate cele 831 au acum rând `ocr_extracted` de producție. Detalii: `07-ocr-831-document-reconciliation.md`. OCR nu este declarat finalizat.

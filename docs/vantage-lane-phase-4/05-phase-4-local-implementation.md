# Faza 4 — implementare locală onboarding

**Dată:** 29/12/2026  
**Producție:** neschimbată (SELECT only la final)  
**Faza 5:** neîncepută  
**Commit:** neefectuat  
**Push / deploy / migrări / import OCR / recovery 72 joburi:** neexecutate

Acest raport acoperă cerințele rămase de Driver App / Admin onboarding care se pot implementa fără scrieri în producție. Nu conține PII.

## Implementat local

1. Profil onboarding: legal first name, middle names unde există, surname, DOB, email, telefon, adresă, postcod, fotografie. Licensing din DL/PCO. Review arată assessment / submission / review status.
2. OCR prefill + confirmare șofer. Confirmarea este declared evidence. Valorile admin-confirmed și officially verified rămân protejate.
3. Upload UX: cameră, galerie, fișier, preview, progress, retry, erori, înlocuire, PDF multi-pagină, validare conținut, orientare, quality. HEIC/HEIF pe Driver App rămâne respins; conversia Admin OCR este verificată separat.
4. Admin photograph slots, după corecția VL-DEC-005 din 30/12/2026: Exterior Front / Exterior Rear / Interior Front / Interior Rear. Exterior Side nu este necesară. Fotografiile existente se păstrează.
5. OCR automat pe căile existente: trigger `file_url` + kick Admin. Cont gol sau fotografie nu pornesc OCR. Nu există al doilea pipeline.
6. Teste locale pentru profil, sloturi, confirmare, validare upload și trigger OCR.

## Blocat de lipsa izolării / migrărilor neaplicate

- Teste write-based pe upload, confirmare, OCR enqueue.
- Coloanele `drivers.middle_name` și `driver_profile_extended.middle_names` lipsesc în producție.
- Șoferul nu poate citi/scrie `document_field_sets` până la migrarea RLS pregătită; fallback local: metadata declared pe document.
- Driver App nu poate insera `document_ocr_jobs`; depinde de trigger-ul existent și de worker-ul Admin.
- Enforcement activare = Faza 5.
- Specimen images și build-uri native neverificate.

## Producție la re-count SELECT

drivers 140; vehicles 120; driver_documents 670; vehicle_documents 743; field sets 1733 (declared 806, ocr_extracted 664, admin_confirmed 263, officially_verified 0); OCR jobs 1608 (completed 1385, skipped 109, failed 42, processing 72); auto-review 73. Ultimele actualizări OCR/auto-review/document: 28/12/2026 ~15:20. `middle_name` absent.

## Status

Faza 4 rămâne **IN PROGRESS**. Nu este acceptată. Faza 5 nu a început.

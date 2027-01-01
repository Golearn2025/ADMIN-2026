# Course și lesson builder — Phase 1B.1

**Status:** implementare locală. Production publishing rămâne oprit.

## 1. Course builder

Administratorul poate, local:

- crea un curs nou
- edita detaliile draft
- duplica un curs
- adăuga, redenumi și reordona module
- adăuga, edita, duplica, reordona și șterge lecții draft, cu confirmare
- salva draftul
- previzualiza ca șofer
- crea un snapshot local imuabil
- vedea istoricul de versiuni

Snapshot-ul copiază draftul într-o versiune nouă editabilă. Versiunea anterioară rămâne neschimbată. Publish-ul de producție nu este disponibil.

## 2. Lesson builder

Editarea pipe-delimited a fost înlocuită cu controale structurate:

- instrucțiuni: adăugare, editare, ștergere, reordonare
- exemple corecte și incorrecte
- întrebare, răspunsuri, răspuns corect, explicații
- text de sprijin opțional
- referință media opțională
- preview lecție

Nu se afișează JSON brut, conținut pipe-delimited sau identificatori tehnici în formularele de builder.

## 3. Template-uri

Implementate local, cu editor Admin, preview șofer, media opțională, validare și prezentare responsive:

1. Text Lesson
2. Image Lesson
3. Do & Don't
4. Interactive Scenario
5. Conversation Simulation
6. Interactive Checklist
7. Process Timeline
8. Rules & Policy
9. Knowledge Check

Pregătite, neimplementate ca reguli de business:

10. Final Assessment
11. Certificate Presentation

Cursul demonstrativ include lecții reale pentru template-urile 05–08 în modulul `Service Rituals & Cabin Conduct`.

## 4. Parcurs șofer local

- răspunsul greșit afișează feedback educațional
- continuarea cere răspunsul aprobat
- retry-ul reafișează întrebarea
- completarea aceleiași lecții nu crește progresul a doua oară
- checklist-ul cere bifarea itemilor obligatorii

## 5. Limitări rămase

- datele stau în repository local / `.data/academy-local.json`
- learnerul local este `local-preview-chauffeur`
- nu există enrolment live
- assessment-ul final și certificatul așteaptă reguli de business aprobate
- media folosește fotografia temporară partajată
- după un snapshot local, preview-ul șofer folosește draftul nou, cu identificatori de lecție clonați
- checklist-ul cere bifarea itemilor obligatorii și pe server; starea bifelor nu este persistată separat după completare
- verificarea vizuală autentificată a ecranelor Admin rămâne blocată până când owner-ul se autentifică în browserul local

## 6. Validare locală Phase 1B.1

Parcursul de serviciu local a confirmat: creare curs, modul, lecții multiple, editare scenariu, răspuns corect, snapshot, preview, răspuns greșit, feedback, retry, progres o singură dată, snapshot neschimbat după editarea draftului și reîncărcare din JSON local.

În producție, `NODE_ENV=production` oprește Academy chiar dacă `ACADEMY_LOCAL_DEV=1`. API-urile Academy răspund 404. Navigația Academy dispare. Rutele HTML Academy redirecționează neautentificat către `/login`, apoi layout-ul întoarce not found după autentificare. Fișierul `.data/academy-local.json` nu este creat de runtime-ul de producție.

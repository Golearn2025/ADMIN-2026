# Evaluare open-source — Phase 1A.2

**Status:** evaluare documentară. Nicio bibliotecă nouă nu a fost instalată. Prototipul vizual rămâne livrabilul principal.

| Componentă | Licență verificată | Mentenanță | Uz comercial | TypeScript | React Native | Efort | Risc de duplicare | Recomandare |
|---|---|---|---|---|---|---|---|---|
| Frappe Learning | AGPL-3.0 | Activ, LMS complet | Copyleft de rețea; incompatibil cu un produs proprietar fără obligații AGPL | Parțial, ecosistem Frappe/Python | Nu este client RN | Ridicat: stack separat, auth și bază proprii | Mare față de Admin și Driver App | Nu se instalează |
| SurveyJS Form Library | MIT | Activ | Da, biblioteca de formulare | Da | Nu este pachet RN nativ; există randare web | Mediu | Poate dubla chestionarul V2 deja definit | Nu acum; definițiile interne rămân sursa |
| SurveyJS Creator / PDF / Dashboard | Licență comercială per developer | Activ | Doar cu licență plătită | Da | Nu | Mediu | Mare | Nu |
| Lucide Icons | ISC | Activ | Da, cu atribuire | Da, prin `lucide-react` deja în Admin | Există pachete comunitare; prototipul folosește SVG | Mic | Mic | Refolosit ca SVG locale |
| Dependențe existente | `lucide-react` ISC/MIT wrapper, `pdfkit` MIT | În `package.json` Admin | Da | Da | Nu se aplică Admin web | — | — | Nu se modifică dependențele de producție |
| PDFKit | MIT | Activ; deja dependență Admin `^0.21.0` | Da | Tipuri `@types/pdfkit` | Nu | Mic pentru PDF server | Mic dacă rămâne pe server | Candidat ulterior pentru certificate, nu în 1A.2 |
| Signature Pad | MIT | Activ | Da | Da | Nu direct | Mic pe web | Mic | Candidat ulterior pentru web |
| React Native Signature Canvas | MIT | Activ | Da | Parțial | Da | Mediu, WebView | Mic | Candidat ulterior pentru Driver App, după aprobare |
| Node SignPDF | MIT; pachetul `node-signpdf` este deprecated, succesorul este `@signpdf/signpdf` | Activ pe `@signpdf` | Da | Parțial | Nu | Mediu, cere certificat și placeholder PDF | Mic | Candidat ulterior, nu în prototip |

## Concluzie

Academy nu adoptă un LMS. Nu se introduce autentificare secundară, bază de date sau dependență de producție. Lucide este folosit ca fișiere SVG locale în prototip. PDF, semnătură și assessment rămân de decis după Phase 1A.2.

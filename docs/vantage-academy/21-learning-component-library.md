# Bibliotecă de componente de învățare

**Status:** componente de prototip izolat. Nu sunt componente React de producție.

Conținutul, prezentarea, starea, validarea, navigarea și regulile de assessment sunt separate.

| Strat | Fișier |
|---|---|
| Conținut lecții | `js/academy-content.mjs` |
| Reguli de practică | `js/academy-assessment.mjs` |
| Prezentare | `js/academy-components.mjs` |
| Navigare Academy | `js/academy-ui.mjs` |
| Stare locală | `js/store.mjs` |
| Stil Concept C | `css/concept-c.css` |

## Componente

- `AcademyHeader` — brand pe dashboard; back, monogramă și Save & exit pe lecție
- `AcademyProgress` — bară subțire de progres
- `AcademySegmentedProgress` — progres de lecție, separat de progresul cursului; referința folosește 7 segmente
- `AcademyPrompt` — instrucțiunea de alegere, afișată sub citat
- `AcademyHeroImage` — fotografie opțională, cu WebP și JPEG
- `AcademyLessonRow` — rând Up next
- `AcademyInstruction` — instrucțiune pozitivă sau de evitat
- `AcademyQuote` — panou de scenariu
- `AcademyAnswerOption` — răspuns selectabil, fără preselecție
- `AcademyFeedback` — feedback educațional
- `AcademyPrimaryButton` — acțiune principală
- `AcademyCompletion` — încheiere de lecție, fără acreditare

## Configurare viitoare

O lecție nouă se adaugă în `ACADEMY_LESSONS` cu titlu, iconiță, media opțională, instrucțiuni și, dacă este cazul, o practică. Layout-ul nu se redesenează pentru fiecare lecție.

Assessment-ul Academy poate explica răspunsul aprobat. Diagnosticul inițial de integritate nu folosește aceste componente de feedback și nu afișează răspunsul corect.

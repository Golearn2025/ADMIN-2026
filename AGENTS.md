# AGENTS.md — Vantage Lane Admin

## Workflow Git permanent

Decizie owner, 1 ianuarie 2027. Această regulă înlocuiește crearea unui branch versionat nou pentru fiecare fază, task, feature sau milestone.

Două branch-uri de dezvoltare în curs:

1. `2026-12-31-v1.22` — Vantage Academy, worktree `/Users/kkk/CascadeProjects/ADMIN-2026-v1.22`
2. `2027-01-01-v1.23` — Admin, Compliance și Eligibility, worktree `/Users/kkk/CascadeProjects/ADMIN-2026`

Fiecare sesiune rămâne pe branch-ul asignat și pe worktree-ul izolat asignat. Nu se creează un branch nou pentru fiecare fază, task, feature sau milestone.

Se folosesc commit-uri incrementale descriptive pe branch-ul asignat, de exemplu:

- `feat(academy): implement course persistence`
- `fix(compliance): correct MOT validation`
- `fix(eligibility): resolve driver readiness calculation`

Reguli permanente:

- Păstrează tot istoricul Git.
- Nu dezvolta niciodată direct pe `main`.
- Nu suprascrie munca altei sesiuni de dezvoltare.
- Nu schimba branch-ul altui worktree activ.
- Nu reseta și nu șterge branch-uri existente.
- Nu face force push.
- Verifică `origin/main` înainte de integrare.
- Păstrează modificările făcute de Cristian și de alți agenți.
- Sincronizează cu `main` când este necesar, prin integrare controlată.
- Revizuiește fișierele partajate înainte de merge.
- `main` rămâne rezervat pentru release-uri de producție validate.
- După o integrare aprobată în `main`, continuă pe același branch asignat.
- Creează un branch nou doar cu aprobarea explicită a owner-ului.

Această regulă nu autorizează push, merge, deploy sau modificări ale bazei de date de producție.

Sesiunea din acest worktree lucrează pe `2026-12-31-v1.22`. Detalii: `docs/git-workflow.md`. Continuarea Academy: `docs/vantage-academy/ACADEMY-PROJECT-STATUS.md`. Înainte de reluare, citește documentul de status și verifică starea Git.

## Limite de lucru

- Nu activa enforcement fără autorizare explicită.
- Faza 6 este autorizată; enforcement-ul în producție rămâne oprit până la aprobarea impactului.
- Nu face deploy Render din agent; deploy-ul îl face owner-ul.
- Nu publica Driver App.
- Nu modifica Website sau Customer App fără autorizare.
- Nu relua scanarea OCR și nu porni Docker fără autorizare.
- Nu afișa secrete sau PII în rapoarte ori Git.

# Workflow Git — două branch-uri de dezvoltare

Decizie owner, 1 ianuarie 2027. Această regulă înlocuiește crearea unui branch versionat nou pentru fiecare fază, task, feature sau milestone.

**Regulă permanentă:** dezvoltarea se face pe branch-ul asignat, în worktree-ul izolat asignat. Nu se dezvoltă niciodată direct pe `main`.

`main` este rezervat pentru release-uri de producție validate.

## Branch-uri asignate

| Branch | Rol | Worktree |
|---|---|---|
| `2026-12-31-v1.22` | Vantage Academy | `/Users/kkk/CascadeProjects/ADMIN-2026-v1.22` |
| `2027-01-01-v1.23` | Admin, Compliance și Eligibility | `/Users/kkk/CascadeProjects/ADMIN-2026` |

Fiecare sesiune rămâne pe branch-ul asignat și pe worktree-ul izolat asignat.

Sesiunea din acest worktree lucrează pe `2026-12-31-v1.22`.

Worktree-ul `ADMIN-2026-academy` pe `2026-12-31-v1.19` este istoric. Nu se continuă Academy de acolo.

## Commit-uri

Nu se creează un branch nou pentru fiecare fază. Se folosesc commit-uri incrementale descriptive pe branch-ul asignat.

Exemple:

- `feat(academy): implement course persistence`
- `fix(compliance): correct MOT validation`
- `fix(eligibility): resolve driver readiness calculation`

## Reguli permanente

- Păstrează tot istoricul Git.
- Nu dezvolta niciodată direct pe `main`.
- Nu suprascrie munca altei sesiuni de dezvoltare.
- Nu schimba branch-ul altui worktree activ.
- Nu reseta și nu șterge branch-uri existente.
- Nu face force push.
- Verifică `origin/main` înainte de integrare.
- Păstrează modificările făcute de Cristian și de alți agenți.
- Sincronizează branch-urile cu `main` când este necesar, prin integrare controlată.
- Revizuiește fișierele partajate înainte de merge.
- `main` rămâne rezervat pentru release-uri de producție validate.
- După o integrare aprobată în `main`, continuă pe același branch de dezvoltare asignat.
- Creează un branch nou doar cu aprobarea explicită a owner-ului.

## Flux

1. Verifică `git status`, branch-ul curent, `origin/main` și worktree-urile active.
2. Lucrează, testează și validează pe branch-ul asignat.
3. Fă commit-uri incrementale descriptive pe branch-ul asignat, când commit-ul este autorizat.
4. Înainte de integrare, verifică `origin/main` și revizuiește fișierele partajate.
5. Integrează în `main` numai după validare și aprobare, fără să pierzi modificările noi ale altor colaboratori.
6. După o integrare aprobată, continuă pe același branch asignat.
7. Confirmă că `main` conține exact versiunea validată înainte de deploy.

## Neautorizat de această decizie

Această regulă nu autorizează push, merge, deploy sau modificări ale bazei de date de producție.

Deploy-ul Render rămâne manual, după confirmarea owner-ului.

## Istoric

Branch-urile de versiune anterioare au forma `YYYY-MM-DD-vX.Y`. Istoricul lor rămâne pe GitHub.

| Versiune | Branch | Rol |
|---|---|---|
| 1.15 | `2026-12-28-v1.15` | Ultima versiune identificată înainte de regula de branch versionat |
| 1.16 | `2026-12-30-v1.16` | Faze 1–5, VL-DEC-005 cu cele patru fotografii originale, fără enforcement |
| 1.17 | `2026-12-30-v1.17` | Faza 6 publicată în Admin; motor unic în producție; enforcement oprit până la aprobare |
| 1.19 | `2026-12-31-v1.19` | Istoric Academy Phase 1A. Nu este baza de continuare. |

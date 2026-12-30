# AGENTS.md — Vantage Lane Admin

## Workflow Git permanent

Dezvoltarea se face pe următorul branch versionat. Nu se dezvoltă niciodată direct pe `main`.

- `main` este rezervat integrării versiunilor validate pentru producție.
- Branch-urile versionate au forma `YYYY-MM-DD-vX.Y`.
- Ultima versiune identificată înainte de regula actuală: `2026-12-28-v1.15`.
- Ultima versiune acceptată: `2026-12-30-v1.17` @ `7bd1e09`.
- Versiunea curentă de lucru: `2026-12-30-v1.17`.
- Înainte de o versiune nouă: actualizează `origin/main`, pornește branch-ul nou de la acel `main`, păstrează modificările locale.
- După validare, integrează branch-ul versionat în `main` fără să pierzi modificările noi ale altor colaboratori.
- Păstrează branch-ul versionat pe GitHub pentru istoric.
- Confirmă că `main` conține exact versiunea validată înainte de deploy.

## Limite de lucru

- Nu activa enforcement fără autorizare explicită.
- Faza 6 este autorizată; enforcement-ul în producție rămâne oprit până la aprobarea impactului.
- Nu face deploy Render din agent; deploy-ul îl face owner-ul.
- Nu publica Driver App.
- Nu modifica Website sau Customer App fără autorizare.
- Nu relua scanarea OCR și nu porni Docker fără autorizare.
- Nu afișa secrete sau PII în rapoarte ori Git.

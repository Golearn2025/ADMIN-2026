# Workflow Git — branch-uri versionate

**Regulă permanentă:** dezvoltarea se face pe următorul branch versionat. Nu se dezvoltă niciodată direct pe `main`.

`main` este rezervat integrării versiunilor validate pentru producție.

## Denumire

Branch-urile de versiune au forma `YYYY-MM-DD-vX.Y`.

| Versiune | Branch | Rol |
|---|---|---|
| 1.15 | `2026-12-28-v1.15` | Ultima versiune identificată înainte de regula actuală |
| 1.16 | `2026-12-30-v1.16` | Faze 1–5, VL-DEC-005 cu cele patru fotografii originale, fără enforcement |
| 1.17 | `2026-12-30-v1.17` | Faza 6 publicată în Admin; motor unic în producție; enforcement oprit până la aprobare |

## Flux

1. Verifică `git status`, `origin/main` și branch-urile locale și remote.
2. Actualizează `main` de pe origin.
3. Creează următorul branch versionat de la `main` actualizat și păstrează modificările locale.
4. Lucrează, testează și validează pe branch-ul versionat.
5. Fă commit și push pe branch-ul versionat.
6. După validare, integrează versiunea în `main`, fără să pierzi modificările noi ale altor colaboratori.
7. Păstrează branch-ul versionat pe GitHub pentru istoric.
8. Confirmă că `main` conține exact versiunea validată pentru deploy.

Deploy-ul Render rămâne manual, după confirmarea owner-ului.

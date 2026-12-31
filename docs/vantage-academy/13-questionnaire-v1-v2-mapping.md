# Mapare chestionar v1 → v2

**Status:** propunere Phase 1A.  
`v1` rămâne neschimbat. Submisiile `v1` se păstrează.

Regulă: unde sensul rămâne același, identificatorul stabil `qNN` se păstrează, chiar dacă numărul de afișare V2 se schimbă.

## Tabel de mapare

| v1 id | v1 nr | v2 id | v2 nr | Acțiune | Note de migrare propusă |
|---|---|---|---|---|---|
| `q01` | 1 | `q01` | Q03 | KEEP + EXTEND | Anii de chauffeuring `v1` se mapează pe luxury chauffeuring. `no_experience` nu se deduce. Driving și private hire rămân goale. |
| `q02` | 2 | `q02` | Q04 | KEEP | Copiere directă. |
| `q03` | 3 | `q03` | Q06 | KEEP | Copiere directă. Fără identități de client. |
| `q04` | 4 | `q04` | Q07 | KEEP | Copiere directă. |
| `q05` | 5 | `q05` | Q09 | KEEP | Copiere limbi + proficiency. |
| `q06` | 6 | `q06` | Q08 | KEEP + EXTEND | Calificările se copiază. Câmpurile de dovadă rămân goale. |
| `q07` | 7 | `q07` | Q10 | KEEP | Copiere stil. |
| `q08` | 8 | `q08` + `q24` | Q11 + Q12 | SPLIT | Ratingurile non-aeroport rămân pe `q08`. `commercial_airports` și `private_aviation_fbo` informează, dar **nu** completează automat terminalele din Q12. |
| `q09` | 9 | `q09` | Q13 | KEEP | Copiere servicii. |
| `q10` | 10 | `q10` | Q16 | KEEP | Textul se copiază. |
| `q11` | 11 | `q11` | Q17 | KEEP | Locația se copiază. |
| `q12` | 12 | `q12` | Q22 | KEEP | Sursele se copiază. |
| `q13` | 13 | `q13` | Q23 | KEEP | Motivele se copiază. |
| `q14` | 14 | `q14` | Q20 | KEEP | Notice-ul se copiază. |
| `q15` | 15 | `q15` | Q19 | KEEP | Tipurile de assignment se copiază. |
| `q16` | 16 | `q16` | Q21 | KEEP | Empty mileage se copiază. |
| `q17` | 17 | `q17` | Q24 | KEEP + EXTEND | Cele 14 câmpuri se copiază în pence. Câmpurile noi rămân goale. `industry` se afișează ca operator-provided rates. |
| `q18` | 18 | `q18` | Q25 | KEEP | Copiere directă. |
| `q19` | 19 | `q19` | Q26 | KEEP | Copiere directă. |
| `q20` | 20 | `q20` | Q27 | KEEP | Ranking-ul se copiază. |

## Întrebări noi V2

| v2 id | v2 nr | Subiect | Prefill din v1 |
|---|---|---|---|
| `q21` | Q01 | Professional driving experience | Nu |
| `q22` | Q02 | Private hire experience | Nu |
| `q23` | Q05 | Previous professional industries | Nu |
| `q24` | Q12 | Airport and FBO knowledge | Nu automat din `q08` |
| `q25` | Q14 | Corporate and EA/PA experience | Parțial, doar dacă `q09` conține `pa_coordination`; textul rămâne gol |
| `q26` | Q15 | Multi-vehicle coordination | Parțial, doar dacă `q09` conține `multi_vehicle`; nivelul rămâne de confirmat |
| `q27` | Q18 | Typical weekly availability | Nu |
| `q28` | Q28 | Motivation | Nu |
| `q29` | Q29 | Interests, optional | Nu |
| `q30` | Q30 | Desired specialisations | Nu |

## Integritate

Scenariile `s01`–`s05` nu există în `v1`. Un profil `v1` existent le completează ca informație lipsă.

## Reguli de prefill pentru șofer existent

1. Se citesc răspunsurile `v1` fără a le modifica.
2. Câmpurile KEEP se copiază în draft-ul V2 de prototip.
3. Câmpurile noi rămân goale și apar ca missing information.
4. Submit-ul V2 de prototip nu scrie în `chauffeur_submissions`.
5. Review-ul arată atât valorile precompletate, cât și ce a editat șoferul.

## Ce nu se face

- Nu se șterge istoricul `v1`.
- Nu se recalculează scorurile `v1`.
- Nu se publică `v2` fără aprobare.

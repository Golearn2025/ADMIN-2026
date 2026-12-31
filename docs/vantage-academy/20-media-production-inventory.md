# Inventar media — Vantage Academy

**Status:** fotografii generate pentru prototip, în așteptarea aprobării owner-ului.  
**Țintă inițială:** șase fotografii reutilizabile. Zero videoclipuri obligatorii.

Owner-ul a furnizat mockup-ul aprobat și doi candidați fotografici: șofer lângă BMW i7 și interior crem. Fotografiile generate rămân păstrate ca alternative. Setul implicit al prototipului rămâne cel generat până la selecția owner-ului. Nu s-au generat fotografii noi în această revizuire și nu s-au descărcat fotografii stock.

## Cele șase cadre

| ID | Rol | Candidat selectat pentru review | Alternativă | Dimensiune generată |
|---|---|---|---|---|
| 01 | Welcome / My Academy | `photos/selected/01-welcome.jpg` | `01-welcome-mayfair-bmw-i7-a.jpg`, `01-welcome-mayfair-bmw-i7-a2.jpg` | 1280×720 |
| 02 | Interior lecție | `photos/selected/02-interior.jpg` | `02-luxury-interior-bmw-i7-b.jpg` | 1280×720 |
| 03 | Ținută profesională | `photos/selected/03-appearance.jpg` | `03-professional-appearance-b.jpg` | 1280×720 |
| 04 | Airport Meet & Greet | `photos/selected/04-airport.jpg` | `04-airport-meet-greet-a.jpg` | 1280×720 |
| 05 | Aviație privată | `photos/selected/05-aviation.jpg` | `05-private-aviation-b.jpg` | 1280×720 |
| 06 | Echipă Academy | `photos/selected/06-academy.jpg` | `06-vantage-academy-team-b2.jpg` | 1280×720 |

Originalele sunt în `assets/photos/originals/`. Variantele WebP sunt în `assets/photos/webp/`. Fotografiile pot fi înlocuite fără schimbarea layout-ului.

## Reguli de folosire

- O fotografie nu este obligatorie pentru fiecare întrebare sau lecție.
- Lecțiile fără fotografie folosesc iconițe, text structurat și scenarii.
- Crop-ul mobil păstrează fața, cravata champagne și vehiculul unde acestea există.
- Nu se încarcă nimic în Storage de producție.
- Nu se folosesc date personale reale.

## Limitări observate

- Generatorul disponibil a produs cadre 1280×720, format 16:9, nu fișiere de rezoluție comercială mai mare.
- Unele vehicule generate aproximează BMW i7 sau Mercedes S-Class; proporțiile și configurația UK trebuie confirmate de owner.
- Toate cadrele rămân candidați, nu asset-uri finale de brand.

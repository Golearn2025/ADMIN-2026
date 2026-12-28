# 09 — Conformitate pe autoritate

Nu se aplică automat regulile TfL altor consilii. Badge-ul fără dată de expirare nu dovedește că licența nu expiră. Unknown = review.

Autoritate șofer și vehicul se capturează independent. Live PCO buckets: TfL 45, Hertsmere 16, Castle Point 1, Other 16, unclear 13, missing 20. PHV: TfL 63, Hertsmere 16, Castle Point 3, Other 16, unclear 2, missing 12.

## MOT — date de separat

1. test date  
2. certificate expiry  
3. PHV grant / issue date  
4. operator MOT deadline  
5. effective compliance deadline  
6. first registration  
7. exemption  
8. authority  

Nu presupune că expiry-ul MOT statutar este termenul operațional.

## TfL — verificat în această fază

Sursă: [Taxi and private hire vehicle licence inspection manual V20, martie 2026](https://content.tfl.gov.uk/vehicle-licence-inspection-manual.pdf), CreationDate 20/03/2026.

Fapte extrase din manual:

- Taxiurile și PHV la mai mult de 12 luni de la **data fabricației** trebuie să treacă două MOT ca condiție de licențiere anuală continuă.
- Primul MOT trebuie emis cu cel mult 14 zile înainte de inspecția de licențiere (ziua 1 = data inspecției).
- Pentru vehiculele care cer MOT la inspecție, al doilea MOT se obține la **șase luni de la data acordării licenței**.
- Nota RTA: taxiurile cer MOT la 1 an. Nu s-a extrapolat automat aceeași frază ca regulă PHV de 3 ani.

GOV.UK MOT general: primul MOT la a treia aniversare a înmatriculării, cu excepții pentru unele clase la 1 an. [When a vehicle needs an MOT](https://www.gov.uk/getting-an-mot/when-a-vehicle-needs-an-mot).

Regulamentul PHV 2004 consolidat a fost descărcat; textul extras automat nu a permis recitirea clauzelor MOT în această fază. URL: [PHV licences regulations 2004](https://content.tfl.gov.uk/phv-london-phv-licences-regulations-2004-consolidated-may-2019.pdf). Clauza „MOT emis în ultimele 6 luni pe orice zi din licență” rămâne **parțial neverificată** în acest pas; manualul V20 este sursa verificată pentru cele două MOT și grant + 6 luni.

### Implementare

| Loc | Comportament |
|---|---|
| Live `driver_compliance_v3` | expiry certificat MOT |
| Live `admin_mot_operator_due` | TfL: 6 luni de la **test date**; scutire 12 luni de la first registration |
| Local `lib/compliance/mot-due.ts` | aceeași logică test+6 luni |
| Admin listă | avertizează că Documents folosește operator due, eligibility folosește certificate expiry |

**Concluzie:** logica locală/live operator-due calculează 6 luni de la test, nu de la grant. Nu este implementarea corectă a manualului V20. VL-BR-134 / VL-BR-C09.

Scutire vehicul nou TfL: manualul leagă cele două MOT de vârsta **mai mare de 12 luni de la fabricație**. Implementarea locală folosește first registration + 12 luni. Nu fabrica MOT. Dovada exactă de scutire rămâne de aliniat: fabricație vs first registration. VL-DEC-015 / întrebare reglementară.

Data „grant”: dacă documentul PHV arată issue și expiry diferite, care dată este grant — **întrebare reglementară nerezolvată**.

## Hertsmere

Sursă citată anterior: [Hertsmere Taxi Policy 2025–2030](https://www.hertsmere.gov.uk/asset-library/taxi-policy-2025-to-2030.pdf). PDF redescarcat; textul nu a putut fi extras lizibil în această fază. Pragurile din audit (sub 6 ani un MOT/an; peste 6 ani două MOT) rămân **UNVERIFIED în acest pas**. Implementare locală: < 6 ani anual; ≥ 6 ani test+6 luni. Live compliance nu aplică.

## Castle Point

Sursă citată anterior: [Castle Point Policy 2022–2027](https://www.castlepoint.gov.uk/documents/d/guest/hackney-carriage-and-private-hire-licensing-policy-2022-2027-licensing-committee-10_12_2025). PDF redescarcat; extracția nu a produs paragrafe MOT lizibile. Pragurile din audit (anual până la 7 ani; 6 luni peste 7 până la 10; 4 luni peste 10) rămân **UNVERIFIED în acest pas**.

## Alte autorități

Surrey Heath și Reigate apar în OCR. Nu există matrice live. Other/unclear/missing = review, nu TfL implicit.

## Matrice

| Autoritate | Regulă MOT | Status verificare | Implementare live | Implementare locală |
|---|---|---|---|---|
| TfL | 2 MOT/an dacă > 12 luni de la fabricație; 1st MOT ≤ 14 zile înainte de inspecție; 2nd MOT la 6 luni de la grant | VERIFICAT manual V20 | certificate expiry în compliance; operator-due test+6 | test+6; scutire first registration + 12 luni |
| Hertsmere | praguri vârstă din politica 2025–2030 | UNVERIFIED acest pas | neaplicat în compliance | ramură locală |
| Castle Point | praguri 7/10 ani din politică | UNVERIFIED acest pas | neaplicat | ramură locală |
| Unknown | nicio regulă automată | — | certificate expiry | needs_date_check |

## Separare

- Verificat reglementar: TfL V20 două MOT / grant+6 / 14 zile / 12 luni fabricație; GOV.UK MOT general.
- Standard intern: catalog, culori, 5+4 documente VL, review admin.
- Nerezolvat reglementar: grant vs issue; fabricație vs first registration pentru scutire TfL; Hertsmere/Castle Point recitite; operare non-TfL sub licența VL.

Obligațiile legale nu se pun în `16` ca opțiuni de business. `16` păstrează doar alegerile operaționale reale.

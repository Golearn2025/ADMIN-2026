# 19 — Hartă de dependențe de implementare

Aceste faze **nu** autorizează implementarea. Ordinea urmează dovezile, nu un calendar de lucru.

Rollover-ul 01/01/2027 este **urgent și separat**: 4 zile calendaristice de la această specificație până la 01/01/2027. Dacă nu se schimbă regula de vârstă, CHECK-ul `year-3` va exclude 2023.

## Faze propuse, reordonate

### Faza A — Specificație și decizii (această livrare)
Documentație. Owner aprobă `16`. Fără cod.

### Faza B — Rollover vârstă 2027 (independent, urgent)
`max_age_years`, CHECK, trigger, years view, Admin hardcode, App dropdown, compliance, oferte.  
Poate merge înaintea eligibility unice, dar trigger-ul de UPDATE trebuie reparat ca vehiculele 2023 să poată fi gestionate.  
Coordonare: Supabase + Admin + Driver App.  
Nu așteaptă OCR sau securitate, dar release-ul de producție rămâne blocat de aprobare.

### Faza C — Autoritate curată + MOT oficial
Listă controlată. Termen TfL pe grant, nu test+6. Hertsmere/Castle Point după recitire.  
Depinde parțial de OCR/admin confirm. Fără autoritate, eligibility MOT e greșită.

### Faza D — Document curent, contoare, compliance șofer/vehicul
Selecție document curent. Contor currently compliant. VL-BR-008.  
Depinde de required_documents și de deciziile poze/counterpart dacă se schimbă numitorul.

### Faza E — Eligibility unică
O funcție cu motive. Oferte, acceptare, dispatch, dashboard, notificări job.  
Depinde de C și D. Migrarea locală nu se deploya neschimbată.  
Driver App trebuie să trimită/accepte vehiculul. Notification backend trebuie să aibă RPC sau fallback conștient.  
Contract booking păstrat. Compatibilitate 7/i7 coordonată cu Cristi.

### Faza F — Upload, V5C, standarde, profil
Config standards. V5C trei forme. Ghiduri după asset-uri separate. HEIC. Collect-once după `16`.  
App release probabil. Admin review. OCR template pages.

### Faza G — Expirare, reminder, restaurare, rezervări viitoare
Adaugă 7 zile pe automatizarea existentă. Worker. Restore. Check service_end. Warning Admin. Fără anulare.  
Depinde de E și de termenul efectiv din C. Nu porni trimiteri fără aprobare.

### Faza H — OCR exceptions + verificare oficială
Păstrează 831/262. Oprește auto-confirm pe critice. Înregistrează official autorizat. Remediere existenți după VL-DEC-018.  
Independent parțial de B; depinde de F pentru pagini V5C.

### Faza I — Rapoarte și EV
Aceleași definiții ca eligibility. EV pe model + fuel verificat. Câmpuri lipsă goale.  
Depinde de D/E. Fără categorii EV client.

### Securitate — amânată, dar blocker de producție
Acceptare identitate + anon. Bucket-uri private. Secret cron. RLS.  
Nu e în fazele de business de mai sus ca implementare. Orice automatizare de joburi mărește riscul cât timp acceptarea e nesigură. Release-ul de eligibility în producție **nu** trebuie să ignore acest blocker.

## Independente vs coordonate

| Lucru | Independent? | Coordonare |
|---|---|---|
| Rollover 2027 | aproape, urgent | DB + Admin + App |
| Reminder 7 zile config | da, pe tabele existente | Admin automation |
| Grey/Gray UI | da, Admin | — |
| Eligibility unică | nu | DB + Admin + App + notifications |
| V5C multi-page | nu | App + storage + OCR + Admin |
| MOT grant | nu | DB + Admin + OCR authority |
| Compatibilitate i7 | nu | DB + App + Cristi booking ids |
| Official DVSA/DVLA | nu | Admin + acces autorizat |
| Customer catalogue | exclus | Cristi |

## Blockere de release producție

1. P0 acceptare: identitate client + anon EXECUTE  
2. P0 documente pe bucket public  
3. P0 secret cron în clar  
4. Eligibility absentă / acceptare fără compliance  
5. MOT termen greșit  
6. Autoritate murdară  
7. Rollover 2027 dacă se trece de 31/12/2026 fără schimbare  
8. Admin deployat UNVERIFIED față de `3df063e` / `63fa485`  
9. Driver App dirty / build telefoane UNVERIFIED  
10. Notification backend eligibility RPC absent live  

GitHub `main` `3df063e` nu este dovadă de deploy.

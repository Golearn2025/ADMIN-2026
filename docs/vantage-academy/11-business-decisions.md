# Decizii de business deschise

Nicio decizie de mai jos nu este implementată în producție. Phase 1A actualizează lista după review-ul Phase 0 / 0B.

## Direcție deja confirmată (nu se redeschide aici)

- Produsul de ansamblu: Vantage Lane Chauffeur Programme. Academy este componenta de training și certificare.
- Primul public: șoferi VL.
- Training Academy și reînnoirea anuală sunt obligatorii și gratuite pentru șoferii VL existenți.
- Learnerii externi pot plăti ulterior.
- Certificat ≠ abonament ≠ acreditare operațională.
- Requested rates nu setează payout VL.
- Informația autodeclarată ≠ experiență verificată.
- Academy nu preia eligibility.
- Marketplace-ul actual de payout pe procent rămâne neschimbat în Phase 1A.
- Profilul, assessment-ul Academy și performanța operațională rămân distincte.

## Decizii care blochează implementarea de producție

1. **Acreditare operațională.** Academy emite un status de acreditare? Expiră? Cine o suspendă?
2. **Eligibility.** Acreditarea Academy rămâne informativă sau devine input ulterior? Implicit: nu se leagă.
3. **Onboarding VL.** Trainingul Academy devine obligatoriu înainte de activare? Direcția confirmată spune training obligatoriu pentru șoferii existenți; momentul exact din onboarding rămâne de confirmat pe parcursul 01–16.
4. **Versiune în progress.** Learnerul început pe `v1` rămâne pe `v1` sau poate fi migrat la `v2`?
5. **Reguli assessment Academy.** Prag, attempt-uri, timp, randomizare. Fără prag implicit.
6. **Recertificare.** Re-parcurgere integrală sau doar examen?
7. **Years of service.** Start de la `drivers.created_at`, prima cursă, sau activare?
8. **Passport public.** Ce agregate pot fi publice?
9. **Q6 / Q08 vs certificate.** Calificările autodeclarate rămân doar profil?
10. **Scoring v1 și V2.** Ce rămâne vizibil în Admin? Intră în passport?
11. **Rol Academy staff.** Ajunge `requireAdminAccess`, sau e nevoie de rol dedicat?
12. **Profil questionnaire.** Rămâne pe `profile.vantage-lane.com` separat de Academy player?
13. **Publicare V2.** Se aprobă cele 30 de întrebări și cele 5 scenarii de integritate?
14. **Câmpuri noi de tarife cerute.** Care dintre câmpurile suplimentare propuse se păstrează?
15. **Indicatori de integritate.** Care răspunsuri ridică `requires_review`?
16. **Placeholder comercial.** Ce text se afișează la etapa 10, fără tarife VL hardcoded?

## Decizii care pot aștepta release 1

17. Learner extern: dată și canale.
18. Prețuri cursuri externe și Stripe.
19. Portal web vs doar Driver App.
20. Video: Supabase storage vs CDN.
21. Corporate cohorts și partner admin.
22. Vantage Omni.
23. Excepții comerciale individuale și rate card contractual.
24. Formula verified driving hours / mileage.
25. Maparea „corporate assignment” și „airport transfer”.
26. Dacă certificatul revoked oprește acreditarea curentă.
27. Dacă șoferii existenți sunt auto-enrolați la primul curs obligatoriu.
28. Standardul final de ținută și alternativele profesionale.
29. Textele juridice finale, după review UK.
30. Dacă disponibilitatea săptămânală V2 devine vizibilă în matching.
31. Standardul de apă pentru pasageri: FIJI Water preferată, CanO Water Still Resealable alternativă preferată, Acqua Panna alternativă aprobată. Documentat în Phase 1A.1; enforcement-ul operațional rămâne neactivat.
32. Punctualitatea la aeroport: sosire propusă cu 60 de minute înainte de ETA-ul actualizat. Sosirea, Meet & Greet, așteptarea pasagerului, așteptarea tarifabilă și remunerarea rămân separate. Fără pricing și fără enforcement în această fază.

## Decizii de a nu face

- Nu folosi Q17 / Q24 ca tarif VL.
- Nu crea profil profesional duplicat.
- Nu trata booking duration ca driving time verificat.
- Nu publica destinații sau identități de pasageri în passport.
- Nu respinge, suspenda sau restricționa dispatch-ul doar din răspunsurile de integritate.
- Nu modifica marketplace-ul de payout în Phase 1A.
- Nu produce acorduri juridice finale în această fază.

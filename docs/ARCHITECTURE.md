# Teknisk riktning och öppna val

## Föreslagen grund för första leveransen

Next.js App Router, React, TypeScript strict, npm och CSS-variabler i en enda applikation. Utgå från stabila kompatibla versioner och aktiv Node LTS. Kontrollera stödet på byggdagen och lås det som faktiskt fungerar. Playwright för webbläsarflöden och en lätt testmiljö för domänregler. Ta hänsyn till befintlig v2-konfiguration om sådan finns. Detta är rekommendationer för starten, inga krav på en viss driftleverantör.

Den lokala demon kör Next.js 16.5.3, React 19.3.1 och Node.js 26.15.1. `src/modules/inventory/demo-server.ts` hanterar fiktiva roller och instanser av räkningsmodellen per demosession. App Router läser sessionen via en HttpOnly-cookie och kontrollerar demoläget även i byggd app. Kvitto och progress registreras synkront i en process. Utkast ligger i flikens `sessionStorage` och kontrolleras mot aktuell platsrevision när de öppnas. Den här tekniska grunden ger underlag för att granska arbetsflödet med exempeldata. Beständig identitet, databastransaktioner och företagsisolering hör till senare etapper.

Next.js och React ger ett gemensamt projekt för sidor, interaktion och lokala dataanrop. `server-only` spärrar import av demosessioner och ekonomiexempel i klientkod. TypeScript och ESLint kontrollerar koden, Nodes inbyggda testkörare provar räkningsreglerna och Playwright med axe provar det byggda projektet i webbläsaren. ESLint är kvar på version 9 eftersom tre tillägg i Next.js lintkonfiguration har stöd till och med den versionen.

| Plats | Ansvar | Exempel |
|---|---|---|
| src/app | Rutter, layout, sammansättning och tunna anropsgränser | Ladda arbetsyta, kontrollera åtkomst, visa skärm |
| src/modules | Äg en funktion med regler, kontrakt, serverkod, UI och tester där de behövs | inventory/counting, products, stock, organizations |
| src/components/ui | Delade, tillgängliga gränssnittskomponenter | Beloppsfält, status, dialog |
| src/design-system | Färg, typografi, fokus och avstånd | Semantiska temavärden |
| src/infrastructure | Tekniska adaptrar | Testlagring, därefter databas, filer och mätning |
| tests | Flöden över modulgränser | Integration, e2e och prestanda |

Beroenden går från gränssnitt via modulens publika funktioner till domänregler. Injicera den lagringsfunktion som behövs. Inga databasimporter i klientkomponenter, inga korsvisa beroenden på andra modulers interna implementation. Lägg tester nära logiken när det underlättar. Undvik tomma mappar, stora samlingsfiler, globala tillståndsbibliotek och flera parallella ramverk utan konkret behov.

## Beslut före etapp 2

1. **Databas.** Jämför PostgreSQL och befintlig MongoDB med transaktioner på samma scenarier. Utvärdera samtidighet, unika nycklar, rapporter, befintlig drift, säkerhetskopiering och migreringsrisk. Rekommendationen vid nystart är att först pröva PostgreSQL. Ingen motor är beslutad. Dokumentera val och återgång före beständig implementation.
2. **Identitet.** Välj en etablerad lösning som stödjer sessionsåterkallelse, medlemskap per företag, inbjudningar och kontoåterställning. Planera hur befintliga konton flyttas utan att kopiera användarlösenord. Ange skydd för förfrågningar, cookies och anropsfrekvens.
3. **Drift och integritet.** Dokumentera region, återställningsmål, behörig personal, loggning, lagringstid för foton, signaturer, utkast och kvitton. Välj filförvaring med åtkomstkontroll. Besluta om PWA-lagring på delade telefoner före etapp 5. Säkerställ att äldre QR-domän kan behållas före övergång.

Beslutsmall i docs/decisions/ när ett beslut tas: datum, status, behov, alternativ, mätning eller underlag, beslut, konsekvens, återgång. Håll beslutet öppet om underlag saknas. Etapp 1 behöver inga leverantörskonton.

## Dataflöde efter första leveransen

- Behörighetskedja: verifierad session → aktivt medlemskap → tillåten åtgärd → objekt inom företaget → minimalt svar. Avvisa korsreferenser. Lägg ett skydd både vid rutten och där data hämtas. Klientens roll och företags-id kan inte bevisa åtkomst.
- Håll plats, produktplacering, saldo, saldohändelse, inventering, platsens revision, räkningsrad, avvikelsebeslut och signerat avslut åtskilda. En aktiv placering kan ha noll i saldo. Säkerställ unika företagsbundna nycklar och versionsvillkor i lagringen.
- Läs inventeringshuvud och sidindelad platslista först. Hämta aktuella rader för verifierad plats. Returnera kompakt kvitto med operation, plats, revision och bekräftad progress. Sena svar får inte backa en nyare vy. Verifiera hela underlaget före avslut.
- För varje mutation med saldoeffekt, räkning eller avslut, bind unikt operations-id till aktör, företag, mål och samma innehåll. Dubblett med identiskt innehåll får samma resultat. Annat innehåll med samma nyckel avvisas. Skydda återställningskontroll mot fördröjd begäran. En tidsgräns bevisar aldrig att servern misslyckades.
- Låt stora inventeringar ha delmängder under ett gemensamt underlag. Lagra beslut löpande. Inga delvis publicerade startsaldon, delvis signerade inventeringar eller tysta gränser på sista sidan. Kontrollera mängden nödvändiga beslut mot den faktiska revisionsbundna mängden.
- Utkast är lokala och märkta med användare, företag, inventering, plats och version. Rensa vid utloggning och förlorad åtkomst. Återuppta efter ny kontroll. Vid nekad lagring, varna innan användaren lämnar. Ingen bakgrundskö för oövervakade saldoändringar.
- Prestanda: mät första användbara vy, tangenttryck till bild, tid till kvitto och tid till nästa plats separat. Börja med mål under 100 ms till återkoppling och 500 ms till kvitto vid vanlig belastning, 1 sekund vid 500 artiklar på samma plats. Dokumentera enhet, nät, datamängd, version och p50/p95. Mät minst 50 varma prov per jämförelse och redovisa kallstarter separat. Dessa är föreslagna mål, inga påståenden om dagens drift.

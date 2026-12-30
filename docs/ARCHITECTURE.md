# Teknisk riktning och öppna val

## Föreslagen grund för första leveransen

Next.js App Router, React, TypeScript strict, npm och CSS-variabler i en enda applikation. Utgå från stabila kompatibla versioner och aktiv Node LTS. Kontrollera stödet på byggdagen och lås det som faktiskt fungerar. Playwright provar webbläsarflöden och enhetstesterna provar domänregler. Den första demonstrationen kan köras lokalt utan leverantörskonton.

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

## Teknikbeslut för etapp 2

Produktägaren har valt MongoDB för datalagring, Mongoose för databasåtkomst, Auth.js för autentisering och Vercel för drift. Företagsbundna frågor, samtidiga flyttar och sessionsåterkallelse prövas i ett separat projekt med fiktiva data. [Teknikbeslut och verifiering](decisions/0001-databas-identitet-drift.md)

E-post och lösenord är arbetsantagandet. Applikationen äger användarkonton och medlemskap. Auth.js hanterar inloggningsflödet och en JWT-session i skyddad cookie. Servern kontrollerar sessionens registerpost, användaren, företaget och medlemskapet vid skyddade anrop. Mongoose körs i Vercels Node.js-runtime med en återanvänd anslutning per varm instans.

Databasleverantör, region, nätverksåtkomst och prisplan avgörs inför anslutning av en driftmiljö. MongoDB Atlas är ett förslag. Inloggningsmetod, kontomigrering och e-posttjänst är också öppna. Återställningsmål, filförvaring, lagringstider, PWA-lagring på delade enheter och bevarande av v1:s QR-domän ingår i planeringen inför pilot.

## Dataflöde efter första leveransen

- Behörighetskedja: verifierad session → aktivt medlemskap → tillåten åtgärd → objekt inom företaget → minimalt svar. Avvisa korsreferenser. Lägg ett skydd både vid rutten och där data hämtas. Klientens roll och företags-id kan inte bevisa åtkomst.
- Håll plats, produktplacering, saldo, saldohändelse, inventering, platsens revision, räkningsrad, avvikelsebeslut och signerat avslut åtskilda. En aktiv placering kan ha noll i saldo. Säkerställ unika företagsbundna nycklar och versionsvillkor i lagringen.
- Läs inventeringshuvud och sidindelad platslista först. Hämta aktuella rader för verifierad plats. Returnera kompakt kvitto med operation, plats, revision och bekräftad progress. Sena svar får inte backa en nyare vy. Verifiera hela underlaget före avslut.
- För varje mutation med saldoeffekt, räkning eller avslut, bind unikt operations-id till aktör, företag, mål och samma innehåll. Dubblett med identiskt innehåll får samma resultat. Annat innehåll med samma nyckel avvisas. Skydda återställningskontroll mot fördröjd begäran. En tidsgräns bevisar aldrig att servern misslyckades.
- Låt stora inventeringar ha delmängder under ett gemensamt underlag. Lagra beslut löpande. Inga delvis publicerade startsaldon, delvis signerade inventeringar eller tysta gränser på sista sidan. Kontrollera mängden nödvändiga beslut mot den faktiska revisionsbundna mängden.
- Utkast är lokala och märkta med användare, företag, inventering, plats och version. Rensa vid utloggning och förlorad åtkomst. Återuppta efter ny kontroll. Vid nekad lagring, varna innan användaren lämnar. Ingen bakgrundskö för oövervakade saldoändringar.
- Prestanda: mät första användbara vy, tangenttryck till bild, tid till kvitto och tid till nästa plats separat. Börja med mål under 100 ms till återkoppling och 500 ms till kvitto vid vanlig belastning, 1 sekund vid 500 artiklar på samma plats. Dokumentera enhet, nät, datamängd, version och p50/p95. Mät minst 50 varma prov per jämförelse och redovisa kallstarter separat. Dessa är föreslagna mål, inga påståenden om dagens drift.

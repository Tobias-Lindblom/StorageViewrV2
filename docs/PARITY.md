# Funktions- och testmatris

V2:s krav och reproducerbara acceptansprov finns i [den funktionella specifikationen](FEATURES.md). Den här matrisen är källa för status, testbevis och luckor. V1-sökvägar är referensuppgifter från den tidigare kartläggningen och har inte kontrollerats på nytt i 2C.2. [Låst V1-revision](https://github.com/Tobias-Lindblom/StorageViewr/tree/0ffae80e20ad1ec29fb84f89de44e9c85b5de96a)

Ange testfil, testnamn, version och faktiskt utfall när bevis läggs till. Registrera UI-demo separat från serverbevis. En rad som kräver fysisk telefon är öppen tills den provats på fysisk enhet.

| ID | Etapp | Referensuppgift eller V2-ändring | Bevis som krävs | Status |
|---|---|---|---|---|
| [UX01](FEATURES.md#ux01) | 1 | Nya arbetslägen | Admin byter i båda riktningar. Personal saknar kontroll. Alla tre teman fungerar efter omladdning. Inget värde i personalens datasvar. | Verifierad i demon |
| [ID01](FEATURES.md#id01) | 2 | tests/foundation.test.ts och [pilotbeslut](decisions/0005-pilotgodkannande-och-forsta-inloggningsadress.md) | Första adresstilldelning med verifierat bevis, inloggning, utloggning, återkallad session, företagsbyte, personligt pilotgodkännande och återkallat medlemskap. Personal nekas genom direkt anrop. [Planerat prov för återkallad inbjudan](#planerat-prov-id01--återkallad-medlemsinbjudan-i-2h). | Öppen |
| [ID02](FEATURES.md#id02) | 2–7 | Isolering | Två företag med samma artikelnummer och platskod. Försök korsa data via sökning, foton, QR, räkning, PDF, historik och lokal lagring. Inga läckor eller effekter. | Öppen |
| [WH01](FEATURES.md#wh01) | 3 | tests/warehouse.test.ts | Flera lager. Skapa och redigera, batch om 100 platser, rulla tillbaka vid kollision. Skydda inaktivering av lager med aktiva platser. | Öppen |
| [WH02](FEATURES.md#wh02) | 3, 5, 7 | tests/counting.test.ts | Tryckt V2-etikett fungerar efter byte av visningskod. Verifiera lager och företag, manuell kod, nekad kamera, tvetydig kod, fel plats och flera inventeringar. V1-token, V1-domän och V1-id ingår inte. | Öppen |
| [PR01](FEATURES.md#pr01) | 3 | tests/product.test.ts | Unikt artikelnummer per företag, filtrering, sidindelning, privat foto, CSV-förhandsvisning, radfel samt atomär import. | Öppen |
| [ST01](FEATURES.md#st01) | 4 | tests/inventory.test.ts | Separata placeringar och totalsaldo. Inleverans, nollplacering, del- och helflytt. Flytta 6 från 24 till 40 ger 18 och 46, totalt 64. Återställ båda sidor vid fel. | Öppen |
| [ST02](FEATURES.md#st02) | 4 | tests/inventory.test.ts | Korrigering kräver administratör och kommentar. Registrera före, efter, vem och orsak. Blockera inaktivering vid kvarvarande saldo. | Öppen |
| [IN01](FEATURES.md#in01) | 1, 5 | tests/counting.test.ts | Verifiering, explicit noll, tom plats, befintlig oväntad artikel, omräkning, äldre svar och versionskonflikt. Inga ändrade saldon före avslut. | Öppen |
| [IN02](FEATURES.md#in02) | 5 | src/features/inventory/count-operations.ts | Förlorat svar, dubbeltryck och samtidig kontroll ger högst en räkning. Efter senare omräkning returneras rätt ursprungskvitto. | Öppen |
| [IN03](FEATURES.md#in03) | 5 | Ny förbättring | Återställ 43 av 47 rader efter verkligt processavslut. Skydda delad enhet och varna vid nekad lagring. Avvisa föråldrad bekräftelse. | Öppen |
| [IN04](FEATURES.md#in04) | 5–6 | src/features/inventory/sessions.ts | Första inventering av 201 aktiva platser fungerar som en helhet. Delinventering skapar ingen full baslinje. Ökning från 0 på första fulla räkningsunderlaget blir startsaldo. | Öppen |
| [IN05](FEATURES.md#in05) | 6 | src/validation/inventory-session.ts och sessions.ts | Vid verkliga avvikelser avslås tom, ofullständig, duplicerad och främmande beslutsmängd. 501 giltiga beslut kan granskas och avslutas. Noll avvikelser kräver noll beslut. | Öppen |
| [IN06](FEATURES.md#in06) | 6 | tests/counting.test.ts | Godkänn ändrar saldo vid signerat avslut. Utred behåller saldo och öppet ärende. Följ upp, godkänn eller stäng med historik. Ändrad version kräver ny kontroll. Dubbel signering ger ett avslut. | Öppen |
| [HE01](FEATURES.md#he01) | 6 | src/features/inventory/inventory-health.ts | Ingen procentsats före full baslinje. Jämför per produktplacering, ålder, ändringar och avvikelser mot referensen. Bevara förslag, aktivitet och första lagerstart i flera lager. | Öppen |
| [RP01](FEATURES.md#rp01) | 6 | tests/report.test.ts | Namn, pris och saldo ändras efter signering. PDF behåller signerade uppgifter, tomma och oförändrade rader. Inkommande värde påverkar endast rapport. Fyra decimaler bevaras och äldre rapporter fungerar. | Öppen |
| [RP02](FEATURES.md#rp02) | 6 | tests/report.test.ts | Plats-, avvikelse- och lagerhälsorapporter, ej prissatta produkter, sidbrytning och långa namn. | Öppen |
| [QA01](FEATURES.md#qa01) | 7 | Mobil verifiering | Testa fysisk iPhone och Android, PWA-uppdatering, QR i dåligt ljus, nekad kamera, svagt nät, två samtidiga användare, tangentbord, VoiceOver och båda teman. | Öppen |
| [QA02](FEATURES.md#qa02) | 7 | Utökad prestandakontroll | 2 000 produkter över 200 platser, 500 produkter på en plats och en tom plats. Spara baslinjer och uppmätt skillnad. | Öppen |
| MIG01 | 7 (historisk) | Tidigare provmigrering av data, konton, historik och identifierare | [Beslut 0004](decisions/0004-sjalvstandig-v2.md) | Utgår genom beslut 2C.2 |
| [START01](FEATURES.md#start01) | 7 | Självständig förstagångsstart enligt 0004 och 0005 | Planerat pilotprov i tom V2-databas. Godkänd och verifierad sökande skapar ett företag och blir första Administratör när godkännandet förbrukas atomärt. Prova fel person, vidarebefordrad länk, ansökans tillstånd, förnyat utskick, dubbeltryck och tappat svar. Skapa personal, lager, platser, produkter och V2-etiketter. Signera första fulla inventering per relevant lager. Stäm av 24, 0 och 12 per placering, totalt 36, och verifiera ett avslut med samma kvitto vid omförsök. | Öppen |

## Bevisluckor efter 2C.2

Matrisen har 20 aktiva krav. UX01 har verifierad demo. ID01, ID02, ST01, IN01 och IN02 har avgränsade delbevis i demo, huvudprojektets servergrund eller den isolerade prövningen. Deras fulla acceptansprov återstår.

Egna verifieringsbevis saknas för 14 aktiva krav. Det gäller WH01, WH02, PR01, ST02, IN03, IN04, IN05, IN06, HE01, RP01, RP02, QA01, QA02 och START01. MIG01 är historiskt och ingår inte i aktiva krav.

## Referensuppgifter om gränsfall i V1

Enligt uppdragets underlag begränsar den tidigare startvalideringen antalet platser till 200 medan första inventeringen kräver hela lagret. Beslutslistan anges ha en gräns på 500 och avslutslogiken anges kunna falla tillbaka på godkännande vid tom lista. Dessa uppgifter är testidéer för V2. De konkreta regressionerna är en full baslinje med 201 platser och 501 avvikelser som kräver uttryckliga beslut, inklusive ett direktanrop med tom lista. [IN04](FEATURES.md#in04) · [IN05](FEATURES.md#in05)

## Delbevis från etapp 1

2026-12-30 · v0.1.0, Node.js 26.15.1. `npm test` gav 5 godkända enhetstester. `npm run test:e2e` gav 13 godkända webbläsartester mot det byggda projektet i Chromium.

- **UX01** omfattar roll- och lägesväxling, teman och kontroll av personalens vy, direktlänk och dataanrop i den byggda demon. Se `tests/e2e/demo.spec.ts`.
- **IN01** omfattar fel platskod, explicit noll, tomt antalsfält, återupptaget utkast, äldre svar och versionskonflikt i demon. Se `tests/unit/inventory.test.ts` och `tests/e2e/demo.spec.ts`. Tom fysisk plats, upptäckta artiklar och omräkning hör till etapp 5.
- **IN02** omfattar dubbeltryck, samtidiga anrop och tappat svar med kvittokontroll och omförsök med samma operations-id i en demoprocess. Se `tests/unit/inventory.test.ts` och `tests/e2e/demo.spec.ts`. Databaskvitton och kvittokontroll efter verklig omräkning hör till etapp 5.

Webbläsarproven omfattar tangentbord, ljust och mörkt tema, systemtema, 320 px bredd samt 390 × 844 och 1440 × 1000. Räknevyn provades även vid 720 × 500 CSS-pixlar, vilket motsvarar layoututrymmet vid 200 procents förstoring av datorvyn. Axe hittade inga automatiskt konstaterade avvikelser i de provade översikts- och räknevyerna. Manuella prov på fysisk mobil och med skärmläsare återstår.

## Etapp 1B · verifierade regressionstester

2026-12-30 · v0.1.0 med ändringarna för etapp 1B. Lokalt på Windows med Node.js 26.15.1, npm 11.21.3 och Chromium godkändes `npm.cmd ci`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` (5 av 5), `npm.cmd run build` och `npm.cmd run test:e2e` (21 av 21). De 8 nya testerna i `tests/e2e/demo.spec.ts` föll mot den tidigare implementationen och godkändes efter rättning. Alla 13 tidigare webbläsartester behölls.

| ID | Delbevis i demon | Verifierat i Playwright |
|---|---|---|
| UX01 | Väntande kvitto finns kvar när administratören växlar arbetsläge. Kvittolistan ryms på 320 px och axe passerar på mobil i mörkt tema och dator i ljust tema. | Administratörens väntande kvitto finns kvar efter byte av arbetsläge. Sista platsens kvitto vid 100 procent. Två väntande kvitton. |
| IN01 | Revisionskonflikt vid omförsök bevarar antalen, håller framstegen oförändrade och kräver en ny platskontroll. | Konflikt vid omförsök behåller det gamla utkastet för ny kontroll. |
| IN02 | Ett eller flera kvitton kan öppnas från Mitt arbete efter omladdning, även när alla platser är räknade. Varje kontroll använder rätt operations-id. Visade framsteg backar aldrig när ett äldre kvitto hämtas. I samma arbetsyta fungerar återhämtningen även när lagring nekas. | Sista platsens kvitto vid 100 procent. Två väntande kvitton. Väntande kvitto med nekad lokal lagring. |
| ID01, ID02 | Vid HTTP 401 skiljer arbetsytan en utgången demosession från ett tappat svar. En ny demosession får tomma fält och en gammal flik kan inte upprepa sparningen med den nya sessionen. | 401 vid sparning. 401 vid kvittokontroll. En gammal flik kan inte upprepa sparningen i en ny demosession. |

Sessionstesterna avslutar sessionen i demo-API:t och verifierar riktiga HTTP 401-svar. Bevisen gäller demon och dess processminne. Utkast och väntande kvitton vid nekad lagring kan försvinna när arbetsytan stängs eller laddas om. Fysisk mobil, manuell skärmläsarkontroll och kraven för beständig identitet, företagsisolering och databaskvitton återstår.

### Kompletterande kvittovalidering

2026-12-30 · v0.1.0 med uppföljning av etapp 1B, Node.js 26.15.1 och npm 11.21.3. Ren installation, lint, typkontroll och produktionsbygge godkändes lokalt. `npm.cmd test` gav 5 av 5 godkända enhetstester och `npm.cmd run test:e2e` gav 25 av 25 godkända webbläsartester i Chromium.

- **IN02** De fyra kompletterande fallen `save ska avvisa kvitto med fel …` och `receipt ska avvisa kvitto med fel …` i `tests/e2e/demo.spec.ts` föll före rättningen och passerade efteråt. Vid fel platskod eller operations-id ligger räkningen kvar som väntande, framstegen är oförändrade i vyn och det riktiga kvittot kan hämtas senare med ursprungligt operations-id.
- **ID01** Det befintliga testet för 401 vid kvittokontroll verifierar nu även att meddelandet anger att räkningen inte gick att bekräfta. Knappen till demosessionens start fungerar fortfarande.

## Etapp 2A · isolerad teknisk prövning

2026-12-30 · v0.1.0, kontrollens utgångspunkt `091b241`. Lokal ren installation, lint, typkontroll och produktionsbygge godkändes på Node.js 26.15.1 och npm 11.21.3. `npm.cmd test` gav 5 av 5 och `npm.cmd run test:e2e` gav 25 av 25. `tests/e2e/demo.spec.ts` verifierade särskilt väntande kvitto efter omladdning vid 20 av 20 samt separata 401-flöden vid sparning och kvittokontroll. Dokumenterade demoluckor kvarstår för förlust av data vid omstart, nekad lokal lagring och manuell verifiering på fysisk mobil och med skärmläsare.

GitHub Actions visade **misslyckad** körning för samma commit. GitHub rapporterade inga körda steg för `verify`, och jobbets logg gick inte att hämta. Orsaken kunde inte verifieras genom den aktuella körningen. [GitHub Actions-körning 52816377166](https://github.com/Tobias-Lindblom/StorageViewrV2/actions/runs/52816377166)

Den separata prövningen installerades från sin låsfil och byggdes med Next.js 16.5.3, React 19.3.1, Mongoose 9.14.2 och `next-auth` 4.24.15. `npm.cmd test --prefix experiments/etapp-2a` gav 7 av 7 på en temporär primärnod i MongoDB Community 9.0.9. [Körinstruktioner](../experiments/etapp-2a/README.md), [tester](../experiments/etapp-2a/test/spike.test.mjs).

| ID | Delbevis i prövningen | Test |
|---|---|---|
| ID01 | Riktig Auth.js-cookie, återkallelse av en och alla befintliga sessioner, utloggning och utgången registerpost före TTL-städning. Ändrad roll, borttaget medlemskap samt inaktiverad användare och inaktiverat företag påverkar nästa anrop. | En enskild och alla sessioner kan återkallas. Ändrad roll och borttaget medlemskap. Utgången session och utloggning. |
| ID02 | Samma platskod i två företag och olika roll per företag för samma användare. Ett ärende för A kan varken läsa B:s saldo via dess id eller skriva till det som mål. Ekonomifält saknas i personalens skyddade svar. | Unika företagsindex, korsreferenser och olika roller för samma inloggade användare. |
| ST01 | Flytt av 6 från 24 till 40 ger 18 och 46. Fel efter första skrivningen lämnar 24 och 40 med ursprungliga revisioner samt utebliven historikhändelse och uteblivet framgångskvitto. | Fel efter första skrivningen återställer båda saldona, historiken och kvittot. |
| IN02 | Två samtidiga anrop med samma operations-id ger en effekt och samma kvitto. Ett ändrat omförsök avvisas, en ny klient läser originalkvittot och en separat konkurrerande gammal revision stoppas. Delbeviset gäller prövningens flytt. | Samtidiga omförsök ger samma beständiga kvitto. En separat konkurrerande operation med gammal revision kan inte skriva över flytten. |

Sessionsproven använder riktiga Auth.js-sessioner med fiktiva konton. Flyttesten prövar verkliga MongoDB-transaktioner med ett fiktivt aktörssammanhang direkt i datalagret. Produktionsraderna i matrisen behåller status Öppen. [Teknikbeslut](decisions/0001-databas-identitet-drift.md)

## Etapp 2B · databasgrund i huvudprojektet

2026-12-30 · v0.1.0, utgångspunkt `c9553f7`. Ren körning på Windows med Node.js 26.15.1, npm 11.21.3, Mongoose 9.14.2 och MongoDB Community 9.0.9.

| ID | Delbevis på verklig, lokal MongoDB-replika | Fall i `tests/integration/database.test.ts` |
|---|---|---|
| ID01 | Avstängt eller borttaget medlemskap nekas vid nästa uppslag. Det andra företaget påverkas inte. Efter återanslutning gäller fortfarande nekad åtkomst i A och `staff` i B. Ändrad roll gäller vid nästa uppslag på samma anslutning. Kvarvarande medlemsrad ger ingen åtkomst efter inaktivering eller borttagning av konto eller företag. | Inaktivering och borttagning, ändrad roll, inaktiv eller borttagen användare och organisation. |
| ID02 | Samma aktör får `admin` i A, `staff` i B och nekas i C. Två aktörer i samma företag får sina egna roller. Felaktiga id:n nekas innan databasfråga och ogiltig sparad roll nekas. Samtidiga insättningar för samma par ger exakt en medlemsrad och MongoDB-fel `11000` för den andra. | Företagsbundna roller, uppslag för efterfrågad aktör, validering av id och roll, samtidiga insättningar och unikhet för inaktiv rad. |

| Kontroll | Ny lokal körning |
|---|---|
| `npm.cmd ci` | Godkänd. npm rapporterade 0 kända sårbarheter vid installationen. |
| `npm.cmd run lint` och `npm.cmd run typecheck` | Godkända med de nya TypeScript-filerna medräknade. |
| `npm.cmd test` | 5 av 5 befintliga enhetstester godkända. |
| `npm.cmd run build` och `npm.cmd run test:e2e` | Bygge godkänt och 25 av 25 befintliga Playwright-fall godkända i Chromium utan databasvariabler eller körande MongoDB. |
| `npm.cmd run test:db` | 14 av 14 nya integrationstester godkända. Testerna omfattar indexkommandot i en ny databas, upprepad körning med bevarade poster och index, dubbletter och oförenlig indexdefinition. Anslutningsproven omfattar återanvändning, konfigurationsfel och återhämtning efter anslutningsfel. Körning med saknad `mongod` gav felkod 1 med vägledning och lämnade ingen testinstans eller temporär datakatalog. |

ID01 och ID02 är fortsatt öppna för produktionsappen. Sessions- och lageråtkomst återstår. De 7 fallen i 2A-experimentet hör till den tidigare separata körningen. De tre öppna fallen för flytt och kvitton finns i [arkitekturen](ARCHITECTURE.md#dataflöde-efter-första-leveransen).

CI-konfigurationen i 2B hade ett separat `database`-jobb. Den versionslåsta Ubuntu 24.04-artefakten för MongoDB 9.0.9 hämtades och dess SHA-256 verifierades lokalt. Jobbet hade ingen genomförd GitHub Actions-körning i 2B. Körningen för utgångspunkten `c9553f7` hade status **misslyckad**, utan körda steg redovisade för `verify`. [Tidigare GitHub Actions-körning](https://github.com/Tobias-Lindblom/StorageViewrV2/actions/runs/52821078397)

### Uppföljning av medlemsuppdateringar

2026-12-31 · ID01 och ID02 på lokal MongoDB Community 9.0.9 med Mongoose 9.14.2. Före rättningen på `4ba02ff` passerade de 14 befintliga databastesterna. Fyra nya fall föll med uteblivet `ValidationError`. De två `updateOne`-fallen reproducerade accepterad roll `owner` och borttagning av `active`. Fallen för `findOneAndUpdate` och `updateMany` reproducerade accepterad roll `owner`. [Databastester](../tests/integration/database.test.ts)

Medlemsmodellen aktiverar nu `runValidators` för vanliga frågeuppdateringar med `updateOne`, `updateMany` och `findOneAndUpdate`. Testerna prövar `$set` av roll och `$unset` av obligatorisk status för alla tre metoder. Vid avvisad skrivning ligger rollen `admin` kvar. En giltig ändring från `admin` till `staff` syns vid nästa uppslag och hela medlemsraden i det andra företaget bevaras. Uppslaget nekar fortsatt ogiltigt lagrade medlemsuppgifter och signalerar databasfel separat.

Efter rättningen godkändes `npm.cmd ci`, `npm.cmd run lint`, `npm.cmd run typecheck` och `npm.cmd run build` lokalt på Windows med Node.js 26.15.1 och npm 11.21.3. `npm.cmd test` gav 5 av 5, `npm.cmd run test:e2e` gav 25 av 25 och `npm.cmd run test:db` gav 18 av 18, inklusive alla 14 befintliga och de fyra nya databastesterna. Bygge och webbläsartester kördes utan databasvariabler eller körande MongoDB. Databastesterna använde fiktiva medlemskap, och den tillfälliga replikan städades bort efter körningen.

Mongoose validerar uppdaterade fält för de operatorer den stöder. Testbeviset gäller de tre angivna metoderna och de prövade operatorerna. Direkta MongoDB-skrivningar går förbi modellvalideringen. `bulkWrite`, uppdateringspipelines och avstängd frågemiddleware kräver separat verifiering om de används för medlemskap. [Mongoose om validering vid uppdatering](https://mongoosejs.com/docs/validation#update-validators)

GitHub Actions rapporterade misslyckad körning för `4ba02ff`, med felstatus och utan redovisade steg i både `verify` och `database`. Orsaken kunde inte verifieras från jobbstegen. Den lokala rättningen har ännu ingen egen GitHub Actions-körning. [GitHub Actions-körning 52829807967](https://github.com/Tobias-Lindblom/StorageViewrV2/actions/runs/52829807967)

## Etapp 2C · serverns sessionskedja

2026-12-31 · utgångspunkt `6c2e56c`. Provturen använder Auth.js `next-auth` 4.24.15, Next.js 16.5.3, React 19.3.1, Mongoose 9.14.2 och MongoDB Community 9.0.9. Next.js-testappen körs separat från huvudbygget och använder tillfälliga fiktiva konton. [HTTP- och databastester](../tests/integration/auth.test.ts)

| ID | Delbevis | Verifiering |
|---|---|---|
| ID01 | Två klienter loggar in med samma konto. Utloggning rensar den första cookien och den bevarade kopian ger 401. Andra klienten fungerar vidare tills generationen höjs, då även den ger 401. Ny inloggning fungerar och en annan användares session påverkas inte. | Verkliga HTTP-anrop, separata kakbehållare, Auth.js CSRF och JWT samt beständiga registerposter. |
| ID02 | Båda klienterna får 200 för administration i A, 200 för medlemsläsning i B och 403 för administration i B och åtkomst i C. Efter nedgradering i A ger nästa administrativa läsning där 403 för båda. Åtkomst i B fortsätter. | Verkliga samtidiga företagsanrop och aktuellt medlemsuppslag. Ett annat konto får sin egen roll och klientens fält ger ingen behörighet. |
| ID01, ID02 | Fel testuppgifter, saknad cookie, utgången JWT, utgången eller saknad registerpost och inaktivt konto nekas. Förnyelse och klientuppdatering bevarar identitet och absolut sluttid. Omstart bevarar skillnaden mellan giltig och återkallad session. En demoadministratörscookie ger ensam 401. | Auth.js utfärdar den utgångna JWT:n med en negativ livslängd enbart i en separat testprocess. Ett passerat slutdatum skrivs i en egen registerpost och TTL-städning är avstängd i provreplikan. |
| ID01 | En 2B-användare utan generation får generation 0 tills kontot återkallas. En pausad inloggning efter verifiering kan aldrig få den generation som skapas under pausen. Felaktiga lagrade versioner och motstridiga poster nekas. | Deterministisk paus i testprovidern, atomisk generationsändring i MongoDB, återupptaget Auth.js-anrop och 401 vid skyddat anrop. Indexproven verifierar unik digest, användarindex, TTL och bevarad registerpost vid upprepad körning. |
| ID01 | Felläsning, misslyckad registrering och misslyckad återkallelse ger HTTP 503. Misslyckad utloggning bevarar cookien och ingen återkallelse bekräftas. Efter omförsök nekas den gamla cookien. | MongoDB:s lokala `failCommand` injicerar ett fel åt gången för `find`, `insert` eller `update` från testappen. Samma ordinarie serverkod körs i varje fall. |

Över lokal HTTP kontrollerades HttpOnly, SameSite Lax, `Path=/` och frånvaro av Domain. Över en verklig TLS-anslutning på loopback med ett tillfälligt betrott testcertifikat kontrollerades Secure och att den utfärdade cookien gav 200 från den skyddade rutten. Skyddade svar och sessionssvar kontrollerades för `private, no-store` och minimerade svar. Provturen kontrollerade att appens logg saknade testuppgifter och interna sessionsfält. Produktionscertifikat, proxy, Vercelmiljö, webbläsarprov för delade terminaler och fullständiga kontoflöden återstår. ID01 och ID02 är fortsatt öppna för produktionsappen.

Lokal slutkontroll på Windows med Node.js 26.15.1 och npm 11.21.3. `npm.cmd ci`, `npm.cmd run lint`, `npm.cmd run typecheck` och `npm.cmd run build` godkändes. `npm.cmd test` gav 5 av 5 och `npm.cmd run test:e2e` gav 25 av 25. Huvudbygget och webbläsarproven kördes utan MongoDB-process, databasvariabler eller Auth.js-hemligheter. Playwright verifierade att Auth.js-providern och provrutten gav 404 i huvudbygget. `npm.cmd run test:db` gav 18 av 18 och `npm.cmd run test:auth` gav 13 av 13. Replikorna och den tillfälliga auth-byggkatalogen togs bort efter testen.

I 2C lades `test:auth` till efter databastesterna i jobbet `database`, med samma versionslåsta MongoDB-binär. CI för `6c2e56c` rapporterade felstatus för både `verify` och `database` utan redovisade steg. Ändringarna i 2C hade ingen genomförd GitHub Actions-körning när de verifierades lokalt. [GitHub Actions-körning 52955226323](https://github.com/Tobias-Lindblom/StorageViewrV2/actions/runs/52955226323)

### Slutkontroll av etapp 2C

2026-12-31 · ID01, utgångspunkt `fb32fa3`. Två nya regressionstester i `tests/integration/auth.test.ts` använder samma isolerade Next.js-app och tillfälliga MongoDB Community 9.0.9-replika. Ett tillfälligt `find`-fel injiceras för GET respektive POST på `/api/auth/session`.

Före rättningen gav båda anropen HTTP 200 med tom kropp och cookierensning. Samma klient fick därefter 401, medan den bevarade cookiekopian gav 200 och registerposten fortfarande var aktiv. Efter rättningen gav båda anropen HTTP 503 med endast `SESSION_UNAVAILABLE`, `Cache-Control: private, no-store` och inget `Set-Cookie`. Samma klient fick 200 vid omförsök och den andra klientens sessionsanrop gav 200. Registerposten fortsatte att vara aktiv. Antalet registerposter och den absoluta sluttiden bevarades. [Regressionstester](../tests/integration/auth.test.ts)

Båda integrationstestkommandona använder Nodes strukturerade testhändelser. Godkänt resultat kräver ett kört och godkänt registrerat fall samt en godkänd körning. Filnivåns automatiska resultat, överhoppade fall och TODO-fall räknas inte. [Node.js om händelser från testköraren](https://r2.nodejs.org/download/release/v26.15.1/docs/api/test.html#class-testsstream)

| Provfil i separat tillfällig projektkopia | `npm.cmd run test:db` | `npm.cmd run test:auth` |
|---|---|---|
| Enbart en kommentar | Slutkod 0 före rättningen, därefter 1 med diagnos om uteblivet godkänt fall | Slutkod 0 före rättningen, därefter 1 med samma diagnos |
| Enbart ett överhoppat fall | Slutkod 1 med diagnos om uteblivet godkänt fall | Slutkod 1 med samma diagnos |
| Ett godkänt och ett avsiktligt felande fall | Slutkod 1, det avsiktliga felet rapporterades | Slutkod 1, det avsiktliga felet rapporterades |
| Ett registrerat och godkänt fall mot primärnoden | Slutkod 0 | Slutkod 0 |

De ordinarie testfilerna användes som vanligt i huvudprojektet. Provfilerna skrevs i kopian, och kontrollen verifierade städning av replikan och den tillfälliga Auth.js-byggkatalogen efter varje prov.

Lokal slutkontroll med Node.js 26.15.1, npm 11.21.3 och Auth.js 4.24.15. `npm.cmd ci`, `npm.cmd run lint`, `npm.cmd run typecheck` och `npm.cmd run build` godkändes. `npm.cmd test` gav 5 av 5, `npm.cmd run test:e2e` gav 25 av 25, `npm.cmd run test:db` gav 18 av 18 och `npm.cmd run test:auth` gav 15 av 15. Huvudbygget och webbläsarproven kördes utan Auth.js-hemligheter eller databasinställningar.

GitHub Actions visade felstatus för både `verify` och `database` för `fb32fa3`, utan redovisade jobbsteg. Uppföljningen är verifierad lokalt. Det finns ännu ingen GitHub Actions-körning för ändringarna. [GitHub Actions-körning 52958880808](https://github.com/Tobias-Lindblom/StorageViewrV2/actions/runs/52958880808)

## Etapp 2C.1 · verifiering före push

Kontrollerna körs lokalt enligt produktägarens beslut. `npm run verify` är samma kedja på utvecklardatorn som i pre-push-hooken. Testpushar riktas till ett temporärt lokalt bare-repo. [Teknikbeslut](decisions/0002-lokal-verifiering-och-distribution.md)

Windows verifierades med Git for Windows 2.56.1, Node.js 26.15.1, npm 11.21.3 och MongoDB Community 9.0.9. `npm run check` passerade dessutom på den installerade Node.js 24.24.0 med npm 11.21.3. Linux är oprövat eftersom datorn saknar en installerad WSL-distribution. Den aktuella Windows-klonen aktiverade `.githooks` via lokal Git-konfiguration. Både index och arbetsfil har LF för `pre-push` och Git-indexet visar `100755`.

`npm run test:hooks` gav 4 av 4. Fallen använder riktiga lokala pushar med ett simulerat verifieringskommando. De täcker ny klon, upprepad installation, konflikter med egna och ärvda hooks, nya grenar, två grenreferenser i samma push, tagg, ren borttagning, blandad push, avvikande commit, ändringar i index eller under verifiering samt ogiltiga referenser. [Automatiserade hookprov](../tests/tools/git-hooks.test.mjs)

| Verklig push via hela kontrollkedjan | Utfall på den temporära mottagarens `main` |
|---|---|
| Första godkända push efter separat ren npm-installation | Från tom gren till `9bddca9386e2`. Lint, typkontroll och bygge godkändes. 5 enhetsfall, 25 webbläsarfall, 18 databasfall och 15 sessionsfall passerade. |
| Avsiktligt felande enhetstest | Slutkod 1 före byggsteget. `9bddca9386e2` låg kvar. |
| Upptagen Playwright-port 3100 | Slutkod 1. Den redan körande provservern svarade fortfarande och `9bddca9386e2` låg kvar. |
| Ogiltig `MONGOD_BIN` | Slutkod 1 vid `test:db` efter godkänt bygge och Playwright. `test:auth` startade inte och `9bddca9386e2` låg kvar. |
| Rättat omförsök med Actions-flödet borttaget i testkopian | Från `9bddca9386e2` till `d4c9a2f207ce`. Samtliga 63 apptester passerade igen. |

De lokala replikorna och den tillfälliga Auth.js-byggkatalogen städades efter proven. Efter verifieringen togs `.github/workflows/ci.yml` bort även i huvudprojektets arbetskopia. GitHub Actions visade tidigare felstatus för `verify` och `database` på utgångspunkten `4fdc289`, utan redovisade jobbsteg. Det gick inte att läsa `main`-grenens skyddsregler med tillgänglig åtkomst. Ett eventuellt krav på de gamla statuskontrollerna kan hindra sammanslagning. Vercels Git-integration och distribution har inte provats i drift. [Historisk GitHub Actions-körning](https://github.com/Tobias-Lindblom/StorageViewrV2/actions/runs/52961438571)

## Etapp 2D · inloggning mot befintligt konto

2027-01-01 · utgångspunkt `987f44a`. Den isolerade Next.js-appen monterar `existing-account` vid sidan av den tidigare provprovidern. Testerna använder fiktiva adresser, asynkron Argon2id och en lokal MongoDB-replika. Båda huvudkraven står kvar som öppna. Inbjudningar, verifiering av riktiga adresser och företagsgränserna i lagerfunktionerna återstår. [Teknikbeslut om Credentials](decisions/0003-inloggning-med-e-post-och-losenord.md)

| Krav | Verifierat beteende | Prov |
|---|---|---|
| ID01 | E-postens yttre blanktecken och skiftläge normaliseras. Lösenordets blanktecken är betydelsefulla. En befintlig användare får exakt en Auth.js-registerpost med sitt id och sin generation. En äldre användare med inloggningsuppgifter och utan generationsfält får generation 0. Saknade, inaktiva, felaktiga och skadade underlag ger samma avslag och inga konto-, medlems- eller registerändringar. | Riktig CSRF, HTTP-cookie och MongoDB. Ogiltiga typer och längder avvisas innan databasfråga. Ersättningshashens kontrollflöde provas deterministiskt. Den gamla provproviderns egna uppgifter nekas av `existing-account`. |
| ID01 | Återkallelse efter läst kontounderlag och före lösenordskontroll höjer generationen från 4 till 5. Försöket registreras på 4 och får 401 vid skyddat anrop. | Testappen signalerar den exakta platsen i körningen. Testet höjer generationen med `revokeAllSessions`, släpper pausen och kontrollerar MongoDB-posten samt en separat HTTP-begäran. En färsk verifiering får generation 5 och åtkomst. |
| ID01 | Atomiskt hash- och generationsbyte gör det äldre försöket obrukbart både vid paus före Argon2-kontroll och vid paus efter godkänt lösenord före registrering. Det gamla lösenordet nekas vid nytt försök. | I båda fallen gör testet en MongoDB-skrivning som byter hash och höjer generationen. Den äldre posten finns på 4 och ger 401. Det nya lösenordet ger generation 5 och behörig åtkomst. |
| ID01 | Saknad eller felaktig CSRF ger ingen session. HTTPS ger värdbunden HttpOnly-cookie med Secure. Kopia av cookien nekas efter utloggning. Sessionssvaret innehåller endast sluttiden. Tillfälligt fel vid kontoläsning eller registrering ger 503 med `private, no-store` utan cookieförändring eller ny registerpost. | Lokal TLS, MongoDB-felinjektion, återhämtning vid omförsök samt kontroller av svar, omdirigeringar och loggar. |
| ID01 | Två äldre användare utan adress kan samexistera. Samtidiga försök att spara samma normaliserade adress träffar MongoDB:s unika index, även för inaktiva konton. Standardprojektion och dokumentserialisering utesluter inloggningsunderlaget. | Exakt partiellt indexfilter, upprepat indexsteg, dubbletter och oförenligt filter med bevarade poster och index. |
| ID02 | Samma inloggade konto får admin i A, staff i B och nekas i C. Ändrad roll eller återkallat medlemskap påverkar nästa begäran med samma cookie. Påstått id, roll och arbetsläge ger inga extra rättigheter. En demoadministratörscookie ger ensam 401. | Skyddade HTTP-anrop. Playwright kontrollerar också att den nya providerns callback ger 404 i huvudappen. |

Lokal slutkontroll på Windows x64 med Node.js 26.15.1, npm 11.21.3, MongoDB Community 9.0.9, Next.js 16.5.3, Mongoose 9.14.2, Auth.js 4.24.15 och Argon2 0.45.3. `npm.cmd ci` lyckades. `npm.cmd run hooks:status` visade aktiv och körbar hook. `npm.cmd run test:hooks` gav 4 av 4. `npm.cmd run verify` godkände lint, typkontroll och produktionsbygge. Enhetsproven gav 5 av 5, Playwright med och utan demo gav 25 av 25, databasproven gav 21 av 21 och sessionsproven gav 23 av 23. Det är 74 apptester, varav tre nya databasfall och åtta nya sessionsfall. `test:auth` har även körts på Windows med Node.js 24.24.0 och gav 23 av 23.

Huvudbygget och Playwright kördes med tomma databas- och Auth.js-variabler före testreplikornas start. Efter verifieringen var testprocesserna och de tillfälliga testkatalogerna borta. GitHub Actions, Linux och Vercel omfattas inte av den lokala körningen. [Databastester](../tests/integration/database.test.ts) · [Sessionsprover](../tests/integration/auth.test.ts) · [Körinstruktioner](../README.md#inloggning-mot-befintligt-konto-i-etapp-2d)

## Etapp 2E · lokal tilldelning

2027-01-01 · utgångspunkt `7739a4a`. Windows x64, Node.js 26.15.1, npm 11.21.3 och lokal MongoDB Community 9.0.9. Testfixturen skapar ett fiktivt befintligt konto samt simulerar att kontoinnehavaren identifierats och har verifierat sin inkorg. Konto- och bevisvillkor, Argon2id, transaktion, Auth.js och skyddad HTTP-åtkomst körs på riktigt. [Körinstruktioner](../README.md#första-tilldelning-av-inloggningsadress-i-2e)

| Krav | Delbevis och testfall |
|---|---|
| ID01 | **Första tilldelningen bevarar V2-kontot och medlemskapen**. Kontot saknar `signIn` först. Inloggning nekas före tilldelning. Efter tilldelning finns komplett `signIn` med betrodd verifieringstid, fungerande Argon2id-hash och förbrukat bevis. En riktig Auth.js-inloggning med e-post och lösenord använder samma id och generation 1 på den äldre 2B-posten. Befintliga och pausade sessioner på generation 0 nekas. |
| ID01, ID02 | **Tilldelning kräver rätt serverkontext**. Fel person, vald främmande identitet, ett företags administratörsroll och felaktigt eller utgånget bevis räcker aldrig. Ett konto utan medlemskap nekas även efter lyckad inloggning. I HTTP-provet är samma aktör admin i A och personal i B, utan åtkomst i C. Personalsvaret innehåller endast företag och roll. |
| ID01 | **Samtidig första tilldelning har högst en effekt**. Två försök möts efter förkontrollen med samma bevis, samma konto eller samma normaliserade adress. Endast en tilldelning lyckas. Den förlorande operationen lämnar bevis eller konto oförändrat där de skiljer sig från vinnarens. Nekade försök täcker befintliga uppgifter, ogiltiga generationer och adresser som ägs av aktiva eller inaktiva konton. |
| ID01 | **Ändring efter förkontroll stoppar tilldelningen vid skrivning**. Inaktivering, ny generation, återkallat bevis och ändrad utgångstid provas vid en bestämd paus. Varken inloggningsuppgifter eller förbrukning tillkommer. **Ett skrivfel rullar tillbaka beviset** använder MongoDB-felinjektion. Efter simulerat tappat commitsvar är resultatet okänt, men läsning från MongoDB visar en slutförd tilldelning och återspel stoppar överskrivning. |
| ID01 | **Bevisindex skyddar unik digest och bevarar bevis och index vid omkörning**. Indexproven kontrollerar unik digest och TTL. Auth.js-proven kontrollerar att standardprojektion, serialisering, skyddade svar och loggar bevarar sekretessen. |
| START01 | Pilotbeslutet och framtida acceptansprov är dokumenterade. Företagsstart och första fulla lagerinventering är planerade. |

`npm.cmd run hooks:status` visade aktiv och körbar hook. De riktade körningarna `npm.cmd run check`, `npm.cmd run test:db` och `npm.cmd run test:auth` godkändes med 5 enhetsfall, 22 databasfall och 38 sessionsfall. Ett databasfall och 15 sessionsfall tillkom. ID01, ID02 och START01 är fortsatt öppna. [Databastester](../tests/integration/database.test.ts) · [Sessionsprover](../tests/integration/auth.test.ts) · [Pilotbeslut](decisions/0005-pilotgodkannande-och-forsta-inloggningsadress.md)

Slutkörningen `npm.cmd run verify` godkände lint, typkontroll och produktionsbygge. Alla 90 apptester passerade: 5 enhetsfall, 25 Playwright-fall med och utan demo, 22 databasfall och 38 sessionsfall. Efter körningen fanns inga tillfälliga MongoDB-processer, replikakataloger eller Auth.js-byggen kvar.

## Planerat prov ID01 · återkallad medlemsinbjudan i 2H

En återkallad inbjudan ska omedelbart bli ogiltig. Den tidigare länken får varken skapa ett konto, skapa ett medlemskap eller ändra befintliga behörigheter.

1. Återkalla en väntande inbjudan och öppna gamla länken som ny person respektive befintlig användare. Försök även bekräfta direkt mot servern.
2. Öppna länken före återkallelsen. Bekräfta i den redan öppna fliken efter att återkallelsen sparats. Samma avslag ska gälla.
3. Prova samtidig accept och återkallelse. Om återkallelsen sparas först får accepten ingen effekt. Om accepten redan slutförts ska återkallelsen upplysa om att inbjudan är använd. Befintligt medlemskap hanteras separat.
4. Kontrollera efter nekade försök att inget konto eller medlemskap har tillkommit och att roller och rättigheter är oförändrade även i andra företag. En ny inbjudan får aldrig återaktivera en gammal länk.

Detta är planerade prov för 2H. Återkallad session, återkallat medlemskap och återkallat pilotgodkännande prövar andra tillstånd. [Acceptanskriterium ID01](FEATURES.md#id01)

## Etapp 2F · pilotansökan och godkännande

2027-01-02 · utgångspunkt `b858609`. Windows x64, Node.js 26.15.1, npm 11.21.3 och lokal MongoDB Community 9.0.9. Pilotproven använder fiktiva personer på den befintliga isolerade Auth.js-testappen. Testfixturen utser pilotansvariga genom ett separat lagrat uppdrag och simulerar att sökandens person och kontaktväg har verifierats. Session, behörighetskontroll, skrivning och återläsning körs på riktigt. [Körinstruktioner](../README.md#lokal-provtur-för-pilotansökan-i-2f)

| Krav | Delbevis i 2F |
|---|---|
| ID01, ID02 | **Provtur Sara är Personal i A**. Sara ansöker om B. Företagsadministratören nekas handläggning. Pilotansvarig godkänner och återkallar. Saras nästa kontroll nekar start. Ursprungligt beslut finns kvar med aktör och tid. Jämförelse av konton, inloggningsuppgifter, generationer, sessioner, företag och medlemskap före och efter pilotåtgärderna visar att endast pilotdokument ändrades. |
| ID01, ID02, START01 | **Ny sökande utan konto**. Personen kan läsa väntande status och giltigt godkännande. En annan person med samma adress och kopierat id nekas. Ingen V2-användare eller företagsrätt skapas. Väntande, avslagen, återkallad, saknad och redan använd ansökan ger ingen starträtt. Användning av godkännande är testdata för ett framtida 2G-tillstånd. |
| ID01, ID02 | **Handläggning kräver aktuell session och separat uppdrag**. Fel ursprung, saknad eller felaktig CSRF, democookie, företagsroll, inaktivt konto och återkallad session eller uppdrag nekas. En handläggare med konto-id bundet till egen ansökan nekas beslut i det lokala provet. Fel verifieringsändamål och 2E-bevis ger ingen insyn. |
| ID01, START01 | **Samtidiga pilotbeslut**. Godkänn mot godkänn, godkänn mot avslå och dubbel återkallelse ger var sin enda övergång. Ett pausat beslut vars transaktion redan läst ett aktivt uppdrag misslyckas när återkallelsen sparas före skrivningen. Ett pausat beslut blockeras även när handläggarsessionen återkallas vid skrivkontrollpunkten. |
| ID01 | **Dubbelt inskick och tappat inskickssvar**. Ett operations-id per verifierad sökande ger en beständig ansökan. Ändrat innehåll ger konflikt. En annan person kan använda samma nyckel för sin egen ansökan. MongoDB-felinjektion återställer både ansökan och uppdragsraden vid skrivfel. Tappat commitsvar simuleras efter riktig commit. Kontroll av sparad version följd av omförsök ger ingen extra effekt. |
| ID01, ID02 | **Pilotkön är begränsad** och svarar med högst 50 väntande ansökningar i stabil ordning och enbart beslutsfält. Skyddade HTTP-svar använder `private, no-store`. Standardprojektion, statusmeddelanden och loggar kontrolleras för sekretess. Indexproven visar att omkörning bevarar data och index och att ett oförenligt pilotindex lämnas orört. |

`npm.cmd run hooks:status` visade aktiv hook och `npm.cmd run test:hooks` gav 4 av 4. De riktade körningarna `npm.cmd run check`, `npm.cmd run test:db` och `npm.cmd run test:auth` gav 5 enhetsfall, 24 databasfall, 38 sessionsfall och 13 pilotfall. Två databasfall och 13 pilotfall tillkom. ID01, ID02 och START01 står öppna. Företagsstart i 2G och medlemsinbjudningar i 2H är planerade. [Pilotprover](../tests/integration/pilot.test.ts) · [Databasprov](../tests/integration/database.test.ts)

Slutkörningen `npm.cmd run verify` godkände lint, typkontroll och produktionsbygge. Alla 105 apptester passerade, med 5 enhetsfall, 25 Playwright-fall, 24 databasfall, 38 sessionsfall och 13 pilotfall. Playwright verifierade att huvudappen avvisar både GET och POST på pilotvägen med 404. Efter körningen var portarna 3100 och 3101 lediga, och testreplikor och tillfälliga Auth.js-byggen var städade. Hookproven kördes separat.

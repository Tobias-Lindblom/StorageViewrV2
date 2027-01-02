# Teknisk riktning och öppna val

## Föreslagen grund för första leveransen

Next.js App Router, React, TypeScript strict, npm och CSS-variabler i en enda applikation. Utgå från stabila kompatibla versioner och aktiv Node LTS. Kontrollera stödet på byggdagen och lås det som faktiskt fungerar. Playwright provar webbläsarflöden och enhetstesterna provar domänregler. Den första demonstrationen kan köras lokalt utan leverantörskonton.

Den lokala demon kör Next.js 16.5.3, React 19.3.1 och Node.js 26.15.1. `src/modules/inventory/demo-server.ts` hanterar fiktiva roller och instanser av räkningsmodellen per demosession. App Router läser sessionen via en HttpOnly-cookie och kontrollerar demoläget även i byggd app. Kvitto och progress registreras synkront i en process. Utkast ligger i flikens `sessionStorage` och kontrolleras mot aktuell platsrevision när de öppnas. Demon använder exempeldata och har inget beroende på databasgrunden från etapp 2B.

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

## Lokal verifiering och Git-distribution

`scripts/verify.mjs` håller samman `check`, produktionsbygge, Playwright och `test:integration`. Huvudbygget och webbläsarproven använder tomma värden för databas- och Auth.js-inställningar även om lokala `.env`-filer har värden. Integrationsköraren använder sina egna localhost-replikor och en separat Next.js-testapp. Playwright startar egna servrar på 3100 och 3101 och avbryter om en av portarna redan används.

`.githooks/pre-push` startar `scripts/git-hooks.mjs` via npm. Hooken verifierar de referenser Git skickat in, kräver aktuell `HEAD` för grenändringar och kontrollerar arbetskatalog och index före och efter full verifiering. Aktivering sker uttryckligen per klon. GitHub lagrar Git-historiken. Planerad distribution sker via Vercels vanliga Git-integration när repot är anslutet och `main` vald som produktionsgren. [Teknikbeslut om verifiering och distribution](decisions/0002-lokal-verifiering-och-distribution.md)

## Teknikbeslut för etapp 2

Produktägaren har valt MongoDB för datalagring, Mongoose för databasåtkomst, Auth.js för autentisering och Vercel för drift. Företagsbundna frågor, samtidiga flyttar och sessionsåterkallelse prövas i ett separat projekt med fiktiva data. [Teknikbeslut och verifiering](decisions/0001-databas-identitet-drift.md)

E-post och lösenord via Auth.js Credentials används i den lokala prövningen i 2D. Applikationen äger användarkonton och medlemskap. Auth.js hanterar inloggningsflödet och en JWT-session i skyddad cookie. Servern kontrollerar sessionens registerpost, användaren, företaget och medlemskapet vid skyddade anrop. Mongoose är avsett att köras i Vercels Node.js-runtime med en återanvänd anslutning per varm instans. [Teknikbeslut om Credentials](decisions/0003-inloggning-med-e-post-och-losenord.md)

Databasleverantör, region, nätverksåtkomst och prisplan avgörs inför drift. MongoDB Atlas är ett förslag. Aktivering och verifiering av V2-adresser, kontoåterställning, e-posttjänst, återställningsmål, filförvaring, lagringstider och PWA-lagring på delade enheter ingår i planeringen inför pilot.

## V2:s databasgräns

V2 använder en egen, från början tom verksamhetsdatabas och äger sina modeller, samlingar, index, konton, interna id:n, sessioner och historik. `MONGODB_URI` och `MONGODB_DB` tillhör aktuell V2-miljö. Vid en framtida bedömning av delat kluster gäller separata databasnamn och avgränsade behörigheter. V2:s lokala verktyg och driftvägar använder inga V1-anrop, kontolänkar eller reservläsningar.

Databasmodeller, aktuellt medlemsuppslag och Auth.js:s verifierade sessionskedja finns i servermoduler och provas med fiktiva data. Vid skyddade anrop kontrolleras användare, aktivt företag och aktuellt medlemskap. Planerade lagerrutter ska även avgränsa resurser, relationer, filer, utkast och cache per företag och vid behov per användare. Personal ska bara få tillåtna fält. Testreplikor och provappen är separata från byggd demo och framtida drift. Befintliga V2-poster omfattas av interna kompatibilitetsprov, till exempel för 2B-konton utan `sessionVersion`.

Planerade V2-etiketter får stabila V2-identifierare skilda från platsens visade kod. Samma tryckta länk ska fungera efter kodändring när rätt konto har tillgång till företag, lager och plats. En V1-token, domän eller historiskt id ingår inte i länkkontraktet. [Databasbeslut](decisions/0004-sjalvstandig-v2.md) · [Krav på QR och verifiering](FEATURES.md#wh02)

## Databasgrund i huvudprojektet

| Plats | Ansvar |
|---|---|
| `src/infrastructure/database` | Validerar `MONGODB_URI` och `MONGODB_DB` vid första begäran om anslutning. Återanvänder löfte och öppen Mongoose-anslutning per varm Node.js-instans med en konfigurerad databas. |
| `src/modules/identity/user.ts` | `User` har stabilt MongoDB-`_id`, explicit aktiv status, sessionsgeneration och ett valfritt dokument för inloggningsuppgifter. |
| `src/modules/organizations/models.ts` | `Organization` har `_id`, validerat namn och aktiv status. `Membership` har obligatoriska `organizationId` och `userId`, aktiv status och rollen `staff` eller `admin`. Det unika indexet gäller paret även när medlemskapet är inaktivt. |
| `src/modules/organizations/lookup-membership.ts` | Läser ett aktuellt medlemskap för den verifierade aktörens id och valt företag. Returnerar `{ userId, organizationId, role }` för tre aktiva poster. |
| `scripts/db-indexes.ts` | Skapar och verifierar samlingar samt medlems-, sessions-, inloggnings- och bevisindex vid uttrycklig körning mot en lokal testdatabas med prefixet `storageviewr_2b_`. |
| `scripts/run-db-tests.mjs` och `tests/integration/database.test.ts` | Startar och stänger en egen MongoDB-replika, kör huvudprojektets indexkommando och prövar de beständiga reglerna. |

Uppslaget validerar båda id:n innan anslutning och avgränsar medlemsfrågan till användar- och företagsparet. Det läser aktiv status på nytt varje gång, returnerar `null` vid nekad åtkomst och ger separata fel vid problem med konfiguration eller databas. Sessionskedjan tillhandahåller den betrodda aktören. Roll hämtas ur det aktuella medlemskapet och är frikopplad från presentationens arbetsläge.

Servermodulerna skyddas med `server-only`. CLI och integrationstester använder samma implementation med Nodes `react-server`-villkor i sina egna processer. Anslutningen har en poolgräns på fem och en tidsgräns på tre sekunder vardera för serverval och väntan på en poolanslutning. Ett misslyckat första försök tas ur anslutningscachen så att nästa försök kan öppna en ny anslutning. Mongoose återanvänder modeller per anslutning. Automatisk skapning av samlingar och index är avstängd, liksom buffring av modellkommandon. Indexkommandot skapar saknade strukturer och bevarar befintliga poster och andra index.

## Sessionskedja i huvudprojektet

`src/modules/identity/auth.ts` använder Auth.js v4 (`next-auth` 4.24.15) för inloggning, CSRF, verifierad JWT och cookies i Node.js. Versionen har stöd för projektets Next.js- och React-versioner enligt paketets peer-krav. Åtkomstbeslut sker vid själva begäran och i medlemsuppslaget. `withAuth` används inte. `NEXTAUTH_SECRET` och `NEXTAUTH_URL` valideras när funktionerna används. Auth.js väljer HttpOnly, SameSite Lax, värdbunden cookie och Secure vid HTTPS. [Auth.js v4](https://next-auth.js.org/configuration/initialization#route-handlers-app) · [Säkerhetsrådet för withAuth](https://github.com/advisories/GHSA-6pw8-chrv-7mqx)

En Auth.js-provider lämnar internt användar-id och den generation som hör till det verifierade underlaget, före registrering av sessionen. `readSignInIdentity` läser aktiv status och generation för ett redan verifierat internt id. Provprovidern `local-fixture` använder funktionen från den separat byggda `tests/fixtures/auth-app`. Providern `existing-account` hämtar själv det sammanhängande underlaget för e-post och lösenord.

`User.sessionVersion` börjar på 0. En befintlig 2B-post utan fält behandlas som generation 0. Andra värden måste vara icke-negativa säkra heltal. `SessionGrant` i `session_grants` lagrar användar-id, SHA-256-digest av ett slumpat sessions-id, generation, starttid, absolut sluttid och eventuell återkallelsestid. Auth.js får det råa sessions-id:t endast för den krypterade JWT-cookien. Indexkommandot verifierar unikt digestindex, användarindex och TTL med `expireAfterSeconds: 0`. Servern kontrollerar tiden direkt även när TTL ännu inte har städat posten.

En verifierad inloggning registrerar en post med den generation som fångades vid verifiering. JWT-förnyelse och klientuppdatering lämnar registerpostens 15 minuter och identitet oförändrade. Sessionssvaret innehåller endast registerpostens sluttid. Varje skyddad begäran kontrollerar cookie, aktivt konto, rätt generation och giltig registerpost. `src/modules/organizations/authorize.ts` validerar sedan det valda företaget och åtgärden och hämtar aktuell roll med 2B:s uppslag. Arbetsläge och klientens fält påverkar aldrig rättigheterna. Provsvaret ger `Cache-Control: private, no-store` även vid fel och använder 401, 403, 400 respektive 503 för identitet, behörighet, ogiltigt företags-id och otillgänglig verifiering.

Vid GET och POST på `/api/auth/session` kan Auth.js v4 fånga ett fel från sessionskontrollen och förbereda rensning av cookien. Route Handler-funktionen fångar därför otillgänglighet per begäran innan Auth.js hanterar felet. Den ersätter det förberedda svaret med HTTP 503, felkoden `SESSION_UNAVAILABLE` och `Cache-Control: private, no-store`. Svaret innehåller inget `Set-Cookie`, så klienten kan försöka igen med samma cookie när registret svarar. Vid saknad, utgången eller återkallad session gäller Auth.js ordinarie sessions- och cookiehantering. POST använder fortsatt Auth.js CSRF-kontroll.

Vid utloggning låter servern Auth.js verifiera CSRF och köra sessionsåterkallelsen för rätt konto och digest. Auth.js v4 fortsätter normalt med cookierensning även om signOut-händelsen misslyckas. Det yttre anropet håller därför inne Auth.js-svaret vid skrivfel, svarar 503 och låter klienten försöka igen med samma cookie. Intern återkallelse av alla sessioner ökar användarens generation atomärt. Äldre poster kan ligga kvar men nekas direkt vid nästa kontroll. Den slutliga tids- och inaktivitetspolicyn för delade terminaler fastställs inför pilot. [Auth.js händelser](https://next-auth.js.org/configuration/events#signout)

## E-post och lösenord i etapp 2D

`credentials.ts` innehåller den tunna Auth.js-providern och serveruppslaget. `login-email.ts` delar adressnormaliseringen mellan Mongoose-schemat och uppslaget. `password.ts` validerar lösenordsfält och PHC-parametrar och laddar den plattformsspecifika Argon2-modulen först vid hashning eller verifiering. `User.signIn` är valfritt. Vanliga Mongoose-frågor utesluter fältet som standard, och dokumentets Mongoose-serialisering tar bort det. Uppslaget använder en uttrycklig projektion och returnerar endast `{ id, sessionVersion }`.

Det partiella unika indexet `unique_sign_in_email` har nyckeln `signIn.email: 1` och filtret `{ 'signIn.email': { $type: 'string' } }`. Det omfattar sparade adresser oavsett kontostatus. Indexkommandot kontrollerar nyckelordning, unikhet, filter och övriga avsedda indexalternativ. Vid konflikt ligger konton och befintliga index kvar.

Inloggningsuppslaget läser aktiv status, adress, verifieringstid, hash, id och generation i samma databasläsning. Om återkallelse eller ett atomiskt hash- och generationsbyte sker efter läsningen kan det fördröjda försöket bara registrera den äldre generationen. Den ger 401 vid nästa skyddade anrop. Medlemskap och roll hämtas först när den skyddade begäran görs.

Felaktiga uppgifter ger Auth.js generiska `CredentialsSignin` med HTTP 401 för testsuitens JSON-anrop. Auth.js v4 kan annars lägga ett kastat fel från providern i omdirigeringsadressen. `handleAuthRequest` fångar därför verifieringsfelet per begäran och ersätter Auth.js-svaret vid otillgänglig verifiering eller registrering. Det ger HTTP 503 `SESSION_UNAVAILABLE` utan `Set-Cookie`. Svaren använder `Cache-Control: private, no-store`. Båda provproviderna monteras bara i testappen. [Beslut och avgränsning](decisions/0003-inloggning-med-e-post-och-losenord.md)

## Första tilldelningen av inloggningsadress

`src/modules/identity/first-sign-in.ts` är en serverfunktion för V2:s betrodda identitetstjänst. Testkoden simulerar den tidigare identifieringen av kontoinnehavaren och en genomförd inkorgskontroll. Den skapar en slumpad serverkontext och en separat slumpad engångskod. Databasen får bara SHA-256-digest av de två värdena. Begärans fält är adress, lösenord och adressbevis. Funktionen härleder kontots MongoDB-id från den sparade bindningen. Klienten får aldrig välja konto, roll, generation eller verifieringstid. Funktionen är fristående från pilotgodkännande och företagsmedlemskap.

`first_sign_in_proofs` binder digestvärdena till ändamålet första tilldelning, kontots id, generation, den normaliserade adressen och serverns verifieringstid. Beviset gäller i högst tio minuter. Ett unikt digestindex förhindrar dubbletter och ett TTL-index möjliggör städning. Skrivvillkoret kontrollerar MongoDB:s tid även när ett bevis ligger kvar. Hashning med befintliga Argon2id-parametrar sker före transaktionen. Transaktionen kontrollerar aktuellt aktivt konto, rätt generation och att hela `signIn` saknas. Den förbrukar beviset, sparar komplett `signIn` och höjer generationen tillsammans. `unique_sign_in_email` reserverar adressen även för inaktiva konton. [MongoDB-drivrutinens transaktioner](https://www.mongodb.com/docs/drivers/node/current/crud/transactions/)

En lyckad tilldelning lämnar kontots id, medlemskap och andra kontons sessioner kvar. Förra generationen nekas i nästa skyddade anrop, även om en fördröjd inloggning registrerar en post med den generationen. En ny session kräver ordinarie inloggning via `existing-account`. Funktionen returnerar endast interna utfall. `denied` gäller olämpligt konto, indata eller bevis. `address-taken` gäller konflikten i adressindexet. `unavailable` betyder att ett tekniskt fel stoppade tilldelningen före en commit som kan ha lyckats. `unknown` används när commit inte kan bekräftas. Ett omförsök kan aldrig skriva över en slutförd tilldelning.

Huvudappen exponerar ingen tilldelningsrutt. Publik aktivering behöver egen identifiering, verklig inkorgskontroll och en säker väg att visa utfallet efter ett avbrott. Företagsstartens krav dokumenteras separat. [Beslut 0005](decisions/0005-pilotgodkannande-och-forsta-inloggningsadress.md)

## Pilotansökan och godkännande i 2F

**2027-01-02 · lokal prövning enligt beslut 0005.** Modulen `src/modules/pilot/` använder V2:s egna MongoDB-samlingar. Provet utser en fiktiv, befintlig aktiv användare genom en rad i `pilot_assignments`. Ordinarie kod verifierar varje anrop via Auth.js-session, aktivt konto och aktuellt separat uppdrag. Vem som är Administratör eller Personal i ett företag ger ingen rätt att handlägga. Lokal föreslagen regel för egen ansökan är att avstå när ansökan är bunden till handläggarens verifierade konto-id. Hur motsvarande kontroll kan göras för ny sökande utan konto återstår inför drift.

Testfixturen simulerar identifierad person och verifierad personlig kontaktväg. `pilot_identities` sparar en digest av en separat slumpad serverkontext, ändamålet pilotansökan, normaliserad e-post, verifieringstid och utgångstid. Kontexten gäller i högst 15 minuter i provet. Den stabila identitetsradens id binder ansökan. För en befintlig användare måste Auth.js-sessionen även matcha radens stabila konto-id. Den nya sökandens rad har inget konto-id. Kontinuitet till ett konto ska verifieras i 2G. Ansöknings-id, adress, domän, vidarebefordrat meddelande och 2E:s bevis räcker som enskilda uppgifter aldrig för pilotåtkomst.

`pilot_applications` lagrar namn på högst 100 tecken, företagsnamn på högst 120 tecken och personlig e-post enligt gemensam normalisering. Det sammansatta unika indexet över identitet och operations-id gör omförsök säkra. Samma normaliserade innehåll får samma ansökan och ändrat innehåll ger konflikt. Kön har högst 50 väntande ansökningar och sorteras på tid och därefter id med stöd av indexet över status, tid och id. Unika index på kontextens digest och uppdragets användar-id stöder respektive uppslag. HTTP-provet använder Auth.js CSRF-cookie, matchande token och betrott ursprung för POST i den isolerade testappen. GET läser data med `Cache-Control: private, no-store`. Huvudappen saknar pilotrutter.

Väntande ansökan kan godkännas eller avslås. Ett godkänt, oanvänt underlag kan återkallas. Ansöknings-id är godkännandets beständiga id. Beslut och återkallelse sparas som separata uppgifter om åtgärd, handläggare och tid. Vid beslut gör transaktionen en villkorad skrivning på just den verifierade uppdragsraden. Därefter verifierar servern sessionen igen och skriver ansökans status och version villkorat. Återkallelse av uppdrag måste uppdatera samma rad. En återkallelse som sparats först stoppar beslutet, även om en äldre transaktionsbild innehåller det aktiva uppdraget. Om beslutet låser raden först ordnas återkallelsen efter ett eventuellt lyckat beslut. Nekad övergång och definitivt skrivfel lämnar båda raderna oförändrade. [MongoDB om skrivkonflikter och inaktuella läsningar](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/)

Otillåten åtkomst, ogiltig övergång, tekniskt fel och okänt utfall har separata svar. Efter tappat inskickssvar kan sökanden läsa med sitt operations-id. Handläggaren kan läsa ansökans sparade status och version före omförsök. Kontroll för framtida start läser sparat underlag på nytt och kräver rätt person, godkänd status och oanvänt godkännande. Ett använt underlag ska nekas både för ny start och för återkallelse. 2G måste kontrollera och förbruka godkännandet atomärt med företag och första medlemskap.

Vem som utser pilotansvariga i drift, godkännandets livslängd, återansökan, antal ansökningar per person, personuppgifternas lagringstid, verklig verifiering, utskick och hantering av okänt utfall i ett användargränssnitt återstår att besluta. De lokala begränsningarna gäller provet. [Pilotbeslut](decisions/0005-pilotgodkannande-och-forsta-inloggningsadress.md) · [Testbevis för 2F](PARITY.md#etapp-2f--pilotansökan-och-godkännande)

## Dataflöde efter första leveransen

- Behörighetskedja: verifierad session → aktivt medlemskap → tillåten åtgärd → objekt inom företaget → minimalt svar. Avvisa korsreferenser. Lägg ett skydd både vid rutten och där data hämtas. Klientens roll och företags-id kan inte bevisa åtkomst.
- Håll plats, produktplacering, saldo, saldohändelse, inventering, platsens revision, räkningsrad, avvikelsebeslut och signerat avslut åtskilda. En aktiv placering kan ha noll i saldo. Säkerställ unika företagsbundna nycklar och versionsvillkor i lagringen.
- Läs inventeringshuvud och sidindelad platslista först. Hämta aktuella rader för verifierad plats. Returnera kompakt kvitto med operation, plats, revision och bekräftad progress. Sena svar får inte backa en nyare vy. Verifiera hela underlaget före avslut.
- För varje mutation med saldoeffekt, räkning eller avslut, bind unikt operations-id till aktör, företag, mål och samma innehåll. Dubblett med identiskt innehåll får samma resultat. Annat innehåll med samma nyckel avvisas. Skydda återställningskontroll mot fördröjd begäran. En tidsgräns bevisar aldrig att servern misslyckades.
- Låt stora inventeringar ha delmängder under ett gemensamt underlag. Lagra beslut löpande. Inga delvis publicerade startsaldon, delvis signerade inventeringar eller tysta gränser på sista sidan. Kontrollera mängden nödvändiga beslut mot den faktiska revisionsbundna mängden.
- Utkast är lokala och märkta med användare, företag, inventering, plats och version. Rensa vid utloggning och förlorad åtkomst. Återuppta efter ny kontroll. Vid nekad lagring, varna innan användaren lämnar. Ingen bakgrundskö för oövervakade saldoändringar.
- Prestanda: mät första användbara vy, tangenttryck till bild, tid till kvitto och tid till nästa plats separat. Börja med mål under 100 ms till återkoppling och 500 ms till kvitto vid vanlig belastning, 1 sekund vid 500 artiklar på samma plats. Dokumentera enhet, nät, datamängd, version och p50/p95. Mät minst 50 varma prov per jämförelse och redovisa kallstarter separat. Dessa är föreslagna mål, inga påståenden om dagens drift.

Tre öppna kontrollfall för lagerarbetet efter etapp 2B.

- Avvisa en flytt med källplats i ett annat företag utan sidoeffekt på saldo, historik eller kvitto.
- Neka en annan aktör åtkomst till originalkvittot när aktören skickar samma operations-id.
- Tillåt två företag att använda samma operations-id oberoende av varandra.

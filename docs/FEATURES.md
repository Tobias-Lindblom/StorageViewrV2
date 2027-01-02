# Funktionella krav för StorageViewr V2

De här kraven kan genomföras och provas med fiktiva V2-data. [Funktions- och testmatrisen](PARITY.md) visar aktuell status och testbevis. Beteenden och filsökvägar från V1 är referensuppgifter från uppdraget och tidigare kartläggning. De har inte kontrollerats på nytt i 2C.2. Låst V1-revision är frivillig läsning. [Produktbeslut](PRODUCT.md) · [Låst V1-referens](https://github.com/Tobias-Lindblom/StorageViewr/tree/0ffae80e20ad1ec29fb84f89de44e9c85b5de96a)

## Arbetsyta och åtkomst

### UX01

**Mitt arbete och arbetslägen · etapp 1 samt 3–5.** När en personalanvändare har ett aktivt medlemskap visar Mitt arbete företag, lager och pågående arbete. Användaren kan fortsätta inventera, söka, skanna, ta emot och flytta där respektive funktion är tillgänglig. Administratören kan växla till samma begränsade lagerarbetsvy och tillbaka. Efter ett medlemsbyte visar arbetsytan rätt kontext och bara tillåtna åtgärder. Vid otillgängligt arbete visas orsaken och en väg tillbaka.

**V2 och acceptans.** Dela lagerarbetsvyn mellan rollerna och behåll tillåtet pågående arbete vid ett lägesbyte. Prova alla arbetsingångar med personal, växla som administratör i båda riktningarna och försök begära adminläge som personal. Lägesbytet ska aldrig höja behörigheten. Kontrollera mobil och dator i ljust, mörkt och systemtema samt bevarat tema efter omladdning. [Produktbeslut om roller](PRODUCT.md#vem-får-göra-vad)

### ID01

**Egen identitet och aktuellt medlemskap · etapp 2.** V2:s betrodda identitetstjänst ska kunna knyta en verifierad adress till en identifierad kontoinnehavare. En person med aktivt V2-konto loggar in, väljer ett tillåtet företag, kan byta till ett annat tillåtet företag och loggar ut. En företagsadministratör kan bjuda in kollegor till sitt företag. En inbjuden person behöver ingen egen pilotansökan. Kontoinloggning, pilotgodkännande och medlemskap har var sin kontroll. Åtkomst upphör när session, konto eller berört medlemskap upphör. Visa ett begripligt avslag och den tillåtna vägen tillbaka.

**V2 och acceptans.** Prova inbjudan, företagsbyte och utloggning. En återkallad session ska ge 401 vid nästa skyddade anrop. Med giltig session och återkallad företagsrättighet ska anropet nekas i det företaget. Ett försök med en äldre generation ska bli oanvändbart efter återkallelse, lösenordsbyte eller första adresstilldelning. Prova i 2E att tilldelningen bevarar kontots id och medlemskap och att ett konto utan medlemskap fortfarande nekas företagsåtkomst. Företagsadministratörens roll, pilotgodkännande och innehav av en valfri inkorg ger ingen rätt att tilldela någon annans konto en adress. Planerade prov för första administratören hör till START01. V1-referensuppgift `tests/foundation.test.ts`. [Pilotbeslut](decisions/0005-pilotgodkannande-och-forsta-inloggningsadress.md) · [Kontots inloggningsmetod](decisions/0003-inloggning-med-e-post-och-losenord.md)

**Medlemsinbjudan, acceptanskriterium för 2H.** En återkallad inbjudan ska omedelbart bli ogiltig. Den tidigare länken får varken skapa ett konto, skapa ett medlemskap eller ändra befintliga behörigheter. Prova både gammal länk, redan öppnad flik, direktanrop och samtidiga begäranden. [Planerat prov för ID01](PARITY.md#planerat-prov-id01--återkallad-medlemsinbjudan-i-2h)

**Pilotansökan, delprov i 2F.** En verifierad sökande med eller utan V2-konto kan kontrollera sin egen ansökan. En aktuell separat pilotutnämning ger rätt att handlägga. Kontrollera avslag för obehörigt direktanrop, fel sökande, återkallat pilotuppdrag och återkallat godkännande. Avläs konton, sessioner, företag och medlemskap före och efter pilotåtgärderna. [Testbevis för 2F](PARITY.md#etapp-2f--pilotansökan-och-godkännande)

### ID02

**Företagsgräns och fälturval · etapp 2–7.** Samma person kan arbeta som administratör i A och personal i B. Företagen kan ha samma artikelnummer och platskod. Vid varje läsning och skrivning kontrollerar servern åtkomst till berört företag och relaterade objekt. Vid fel företag eller roll avvisas anropet utan att läsa ut uppgifter eller ändra andra företags tillstånd.

**V2 och acceptans.** Använd samma person i A och B och ett C utan medlemskap. Prova sökning och direkta anrop mot bilder, QR, räkning, historik och PDF med fel företags-id eller objekt-id. Kontrollera data efter nekade skrivningar. Samma SKU och platskod ska ge rätt objekt i respektive företag. Personalen ska få noll ekonomifält i svar, HTML, klientdata, cache och exporter. Utkast och cache ska förbli avgränsade när person eller företag byts. [Produktbeslut om roller](PRODUCT.md#vem-får-göra-vad) · [Databasgräns](ARCHITECTURE.md#v2s-databasgräns)

**Pilotgräns, delprov i 2F.** En person som är Personal i A kan ansöka om B och få ett godkännande. Företagsrollen i A ger ingen insyn i pilotkön. Kontrollera att medlemskapet i A, kontot och sessionen ligger kvar och att B ännu saknas. [Testbevis för 2F](PARITY.md#etapp-2f--pilotansökan-och-godkännande)

## Lager och artiklar

### WH01

**Lager och platsserier · etapp 3.** En administratör i ett aktivt V2-företag skapar eller redigerar lager och förhandsgranskar en serie om upp till 100 platser innan serien sparas. Användaren ser vilka koder som krockar och kan ändra underlaget. Inaktivering av lager med aktiva platser stoppas med en tydlig förklaring.

**V2 och acceptans.** Spara hela serien atomärt. Skapa två lager, lägg in 100 platser i ett och prova en serie med kollision på sista koden. Exakt 100 platser ska sparas vid godkänt försök och noll nya platser vid kollision. Ett lager med aktiva platser ska förbli aktivt efter nekad inaktivering. V1-referensuppgift `tests/warehouse.test.ts`.

### WH02

**V2-etikett och platsverifiering · etapp 3, 5 och 7.** En administratör skapar och skriver ut en V2-etikett när platsen är upprättad. En inloggad lagerarbetare följer länken eller anger platskod manuellt. Servern verifierar aktivt företag, rätt lager och plats. Nekad kamera erbjuder manuell väg. Vid fel plats stoppas räkningen. Vid tvetydig kod eller flera möjliga inventeringar måste användaren välja ett giltigt alternativ.

**V2 och acceptans.** V2-länken använder en egen stabil identifierare. Skriv ut etiketten, byt visad kod och följ samma tryckta länk. Den ska öppna samma plats med den nya koden och nekas i fel företag eller lager. Prova nekad kamera, manuell kod, fel plats, samma visningskod där den blir tvetydig och två pågående inventeringar. V1:s token, domän och id ligger utanför kravet. V1-referensuppgift `tests/counting.test.ts`. [Beslut om nya etiketter](decisions/0004-sjalvstandig-v2.md)

### PR01

**Produktregister med manuell registrering och CSV · etapp 3.** Administratören registrerar en produkt, lägger till ett privat foto och kan ändra produktens status. Personal söker och bläddrar bland tillåtna aktiva produkter. Administratören kan även förhandsgranska en ordinarie CSV-import för produkter i valt företag. Servern visar radfel och stoppar skrivningen om någon rad är ogiltig.

**V2 och acceptans.** Ett artikelnummer ska vara unikt i företaget. Registrera manuellt, prova dubblett i samma företag och samma nummer i ett annat, samt sökning, status, sidindelning och direkt fotolänk från fel företag. Förhandsgranska sedan en CSV där sista raden är felaktig. Noll produkter ska ändras. En rättad fil ska skapa alla avsedda rader. V1:s produktvy kan vara visuell vägledning. V1-referensuppgift `tests/product.test.ts`. [Beslut om produktstart](decisions/0004-sjalvstandig-v2.md)

## Saldo och historik

### ST01

**Placering, inleverans och flytt · etapp 4.** Personal eller administratör arbetar med aktiva produkter och platser i samma företag. En tom placering kan registreras med noll. Vid inleverans registreras faktiskt antal, och en hel- eller delflytt ändrar de berörda placeringarna. Visa resultat per placering och totalsaldo. Föråldrad revision eller fel företag stoppar skrivningen. Vid tappat svar kan kvittot kontrolleras.

**V2 och acceptans.** Flytt, historik och kvitto skrivs atomärt. Skapa en nollplacering, prova inleverans och helflytt. Flytta sedan 6 från 24 till 40. Resultatet ska bli 18 och 46, totalt 64. Injicera avbrott mellan skrivningarna och kontrollera att 24 och 40 ligger kvar utan historikhändelse eller framgångskvitto. Identiskt omförsök med samma operations-id ska ge en enda effekt. V1-referensuppgift `tests/inventory.test.ts`.

### ST02

**Saldokorrigering och inaktivering · etapp 4.** En administratör med aktuell saldoversion kan korrigera med obligatorisk kommentar. Spara före, efter, vem, tid och orsak. När saldo finns kvar blockeras inaktivering. Vid versionskonflikt bevaras det redan sparade tillståndet, och administratören måste granska aktuell version.

**V2 och acceptans.** Försök korrigera som personal och som administratör utan kommentar. Båda anropen ska nekas utan effekt. Två samtidiga korrigeringar mot samma revision ska ge en effekt och en konflikt. Kontrollera historikens fem uppgifter och att objektet förblir aktivt med kvarvarande saldo. V1-referensuppgift `tests/inventory.test.ts`.

## Inventering och avslut

### IN01

**Verifierad fysisk räkning · etapp 1 och 5.** Personal eller administratör öppnar en aktiv inventering och verifierar platsen. Användaren kan lämna antal tomt som utkast, ange faktiskt antal 0, uttryckligen bekräfta en tom plats, lägga till en oväntad befintlig artikel och räkna om. Fel plats eller föråldrad revision stoppar sparningen och leder till ny kontroll med inmatningen bevarad.

**V2 och acceptans.** Prova tomt fält, 0 st och uttryckligen tom plats som tre olika tillstånd. Tomt fält får aldrig sparas som noll. Prova befintlig oväntad artikel, omräkning, sent svar och gammal revision. Summera disponibelt saldo före och efter registrerad räkning. Samtliga saldon ska vara oförändrade före avslut. V1-referensuppgift `tests/counting.test.ts`.

### IN02

**Sparning med verifierbart kvitto · etapp 5.** En lagerarbetare med giltig räkning skickar operations-id och förväntad revision. Bekräftat svar visar rätt plats, revision och aktuell progress. Ett tappat svar visas som okänt tills rätt kvitto har kontrollerats. Vid fel kvitto eller konflikt bevaras underlaget för säker kontroll eller omräkning.

**V2 och acceptans.** Bind kvittot till aktör, företag, räkningens innehåll och operation. Prova dubbeltryck, tappat svar, fördröjt svar och ny klient. En sparning ger en effekt. Efter senare omräkning ska omförsök med ursprungligt id ge ursprungskvittot utan extra effekt eller sänkt progress. Prova även ändrat innehåll och annan aktör med samma id. V1-referensuppgift `src/features/inventory/count-operations.ts`.

### IN03

**Beständigt utkast för rätt användare · etapp 5.** En lagerarbetare kan avbryta och senare återuppta samma räkning på samma enhet. Appen kontrollerar användare, företag, plats och revision innan något återställs. Vid nekad lagring varnas användaren. Vid gammal revision krävs ny kontroll. Gränssnittet skiljer genomgående utkast från serverbekräftelse.

**V2 och acceptans.** Fyll i 43 av 47 rader, avsluta processen och starta om på samma enhet. Rätt användare och giltig revision ska få tillbaka exakt 43 rader. Prova annan användare, annat företag, ändrad revision och blockerad lagring. En främmande session ska få noll gamla rader och får inte skicka någon osäker operation. Detta är ett beslutat V2-krav för avgränsade utkast. [Produktens avgränsningar](PRODUCT.md#förslag-som-behöver-eget-beslut)

### IN04

**Första fulla baslinjen per lager · etapp 5–6.** Administratören startar första fulla inventeringen i ett V2-lager. Lagerarbetare räknar alla aktiva platser och administratören signerar ett komplett underlag. Förväntat noll till faktiskt antal i den första fulla inventeringen hanteras som startsaldo. Delinventering eller saknade platser lämnar full baslinje oetablerad.

**V2 och acceptans.** Referensuppgiften om V1:s gräns på 200 platser blir ett gränsprov på 201 fullständigt räknade aktiva platser. En saknad plats stoppar hel baslinje. En färdig delinventering räknas heller inte som full. Prova två lager och etablera en full baslinje i det ena. Det andra ska behålla sitt tidigare tillstånd. V1-referensuppgift `src/features/inventory/sessions.ts`.

### IN05

**Ett uttryckligt beslut per avvikelse · etapp 6.** Efter fullständig räkning får administratören aktuella verkliga avvikelser och fattar ett giltigt beslut per avvikelse. Servern kontrollerar att besluten avser rätt lager, rätt inventering och aktuell revision. Vid fel visas vad som måste granskas, medan saldo och avslutsstatus bevaras.

**V2 och acceptans.** Referensuppgifterna om gränsen på 500 och implicit godkännande vid tom lista blir två serverprov. 501 riktiga avvikelser ska kunna hanteras med 501 giltiga beslut. Tom, ofullständig, duplicerad eller främmande beslutsmängd ska nekas utan effekt. Noll avvikelser kräver noll beslut. V1-referensuppgifter `src/validation/inventory-session.ts` och `src/features/inventory/sessions.ts`.

### IN06

**Signerat avslut och utredning · etapp 6.** Administratören granskar och signerar aktuellt underlag. Godkända differenser bokförs vid avslut. Utred lämnar saldot kvar och öppnar ett dokumenterat ärende. Uppföljning kan godkännas eller stängas med historik. Vid ändrad version krävs ny granskning före signering.

**V2 och acceptans.** Prova en godkänd differens och en för utredning. Bara den godkända får påverka saldot. Följ upp ärendet och kontrollera spårbar historik. Skicka gammal version samt två samtidiga signerade omförsök. Förvänta konflikt för gammal version, exakt ett avslut och kvitto för samma operation. V1-referensuppgift `tests/counting.test.ts`.

## Lagerhälsa och rapporter

### HE01

**Guidad start och lagerhälsa · etapp 6.** Administratören ser startsteg, aktivitet och förslag för varje relevant lager. När en full baslinje finns kan användaren granska lagerhälsa per produktplacering, tillhörande rörelser, manuella ändringar och öppna avvikelser. Saknas en baslinje visas vilket startsteg som återstår.

**V2 och acceptans.** Prova två lager där bara ett har baslinje. Det andra ska visa guidad start utan påhittad procentsats. Frys referenstid och kontrollera ålder, rörelsekedja, manuell ändring och öppen avvikelse med samma tid i alla beräkningar. Varje förslag ska peka på en konkret placering eller uppgift. V1-referensuppgift `src/features/inventory/inventory-health.ts`.

### RP01

**Historiskt korrekt signerad rapport · etapp 6.** Administratören öppnar en rapport för ett signerat avslut. Rapporten visar namn, antal, priser och värden från signeringstillfället, inklusive tomma platser och oförändrade rader. En produkt utan pris skiljs från en prissatt produkt med värdet noll. Saknad behörighet stoppar hämtning och export.

**V2 och acceptans.** Ändra namn, pris och saldo efter signering och hämta samma V2-PDF på nytt. Verifiera oförändrat dokumentunderlag, tomma och oförändrade rader, skillnaden mellan ej prissatt och nollpris samt exakt fyra decimaler i SEK. Registrera ett inkommande rapportvärde och kontrollera att lagersaldot är oförändrat. V1-referensuppgift `tests/report.test.ts`.

### RP02

**Plats-, avvikelse- och lagerhälsorapporter · etapp 6.** En administratör i rätt företag kan granska hela underlaget och hämta tillåtna rapportfiler. Rapporten hanterar ej prissatta produkter och visar långa namn läsligt över sidbrytningar. Filåtkomst kontrolleras varje gång. Personal och användare från andra företag nekas.

**V2 och acceptans.** Generera alla tre typerna med ett underlag som fyller flera sidor. Jämför varje rapports rader med källunderlaget, även sista sidan. Kontrollera långa namn, sidbrytning och direkt filhämtning som personal eller fel företag. Förvänta avslag utan filinnehåll. V1-referensuppgift `tests/report.test.ts`.

## Pilot och första driftstart

### QA01

**Verkliga användarmiljöer · etapp 7.** En lagerarbetare och en administratör provar på fysisk iPhone och Android med ett isolerat V2-företag. Prova PWA-uppdatering, QR i dåligt ljus, nekad kamera, svagt nät, två samtidiga personer och delad terminal. Vid störning ska användaren förstå om arbetet kan fortsätta, om manuell väg finns eller om kvittot behöver kontrolleras.

**V2 och acceptans.** Dokumentera modell, systemversion och faktiskt resultat per fysisk enhet. Kör båda rollerna, alla teman, tangentbord och skärmläsare, inklusive VoiceOver på iPhone. Kontrollera att två samtidiga försök inte ger dubbel effekt och att en annan person inte får tidigare utkast. Fysisk verifiering avgörs av genomförda enhetsprov. [Design och tillgänglighet](DESIGN.md#navigering)

### QA02

**Mätbar svarstid vid representativ volym · etapp 7.** Utvecklare och lageranvändare kör en jämförbar provtur med definierad mobil, nät, byggversion och data. Mät från skanning till första redigerbara rad och från sparning till verifierat kvitto. Avbrott och tid till bekräftelse redovisas separat. En misslyckad körning registreras som misslyckad.

**V2 och acceptans.** Prova 2 000 produkter över 200 platser, dessutom en plats med 500 produkter och en tom plats. Spara mätmiljö, antal körningar, median och p95 för båda måtten. Föreslagna initiala mål är p95 högst 2 sekunder till redigerbar rad och 3 sekunder till verifierat kvitto vid stabilt pilotnät. Produktägaren fastställer mål efter baslinjemätning. [Projektplan för pilot](ROADMAP.md#5-etapp-7--pilot-övergång-och-återgång)

### START01

**Självständig förstagångsstart · etapp 7.** Börja i en tom, isolerad V2-verksamhetsdatabas. Pilotansvarig godkänner sökanden. Personen verifierar sin identitet, använder ett befintligt eller nyaktiverat V2-konto och skapar själv företaget. V2 skapar företaget och det första administratörsmedlemskapet och förbrukar godkännandet i samma atomiska operation. Administratören bjuder in personal, skapar lager och platser och registrerar produkter manuellt. Skapa och skriv ut V2-etiketter, lägg upp placeringar och verifiera dem från etiketterna. Personal utför första fulla fysiska inventeringen per relevant lager. Administratören granskar, signerar och stämmer av startsaldo, historik och kvitto. Vid saknad plats, behörighet eller konflikt stoppas det berörda avslutet tills underlaget verifierats.

**Planerade pilotprov.** Fel person, den som får en vidarebefordrad länk och en väntande, avslagen, återkallad eller använd ansökan ska nekas utan sidoeffekt. Prova att ett förnyat utskick fortfarande ger samma person högst en företagsstart. Visa att en tom databas, en ansökan, verifierad adress, vanlig inloggning eller personalinbjudan inte räcker. Prova en person som redan är Personal i A och godkänns för att skapa B. Kontrollera att A förblir oförändrat. Vid samtidigt dubbeltryck och tappat svar ska exakt ett företag, ett första administratörsmedlemskap och ett förbrukat godkännande finnas. Omförsök får aldrig skapa en andra effekt. [Pilotbeslut](decisions/0005-pilotgodkannande-och-forsta-inloggningsadress.md)

**Avgränsning mellan 2F och 2G.** 2F prövar giltigt, personbundet godkännande före företagsstart samt avslag efter återkallelse. 2G ska verifiera kontinuitet mellan sökande och det konto som startar företaget. Kontrollera då aktuellt, oanvänt godkännande igen och förbruka det i samma transaktion som företaget och första administratörsmedlemskapet skapas. Tidigare läsbesked kan aldrig ensamt ge rätt att starta. [Testbevis för 2F](PARITY.md#etapp-2f--pilotansökan-och-godkännande)

**V2 och acceptans för lagret.** Räkna 24, 0 och 12 på tre placeringar. Före signering ska disponibla startsaldon vara oförändrade. Kontrollera efter signering exakt 24, 0 och 12 per placering och 36 totalt. Den andra placeringen ska ha en dokumenterad nollräkning. Kontrollera rätt aktör, lager, komplett underlag, signerad historik och läsbart kvitto. Tappa svaret och försök igen med samma operations-id. Det ska finnas exakt ett avslut och oförändrade startsaldon. Bekräfta samma fullständighetsregel per relevant lager. [Beslut om tom verksamhetsdatabas](decisions/0004-sjalvstandig-v2.md) · [Övergång och återgång](ROADMAP.md#5-etapp-7--pilot-övergång-och-återgång)

## Utanför beslutad omfattning

Uttag, blindinventering, produktstreckkodsskanning, uppgiftsfördelning och fullständig offlinekö ligger utanför nuvarande leverans. Ytterligare V1-funktioner bedöms som egna produktbeslut. [Produktens avgränsningar](PRODUCT.md#förslag-som-behöver-eget-beslut)

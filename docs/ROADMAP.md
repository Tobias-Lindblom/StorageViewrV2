# Projektplan · StorageViewr 2.0

## 1. Börja med den vanligaste arbetsuppgiften

Det första beviset på att vi bygger rätt produkt är att en person kan gå från Mitt arbete till nästa lagerplats, med ett tydligt besked om vad som har sparats. Samma version ska visa hur administratören växlar arbetsläge.

**Beslutat i produktdiskussionen.** Två roller, växlingsbart arbetsläge för administratör, svenska, mobil och dator, ljust och mörkt läge samt systemtema. Utgå från de beskrivna kärnuppgifterna för lagret. V1 är en skrivskyddad referens. [Funktionella krav](FEATURES.md)

**Föreslagen arbetsmetod.** Ett nytt separat repo med en modulär app. Bygg först en körbar demonstration med fiktiva uppgifter. Validera gränssnittet innan långsiktiga beslut om databas, identitet och drift. Demonstrationen ska fungera utan leverantörskonton.

**Omfattning.** Utgå från ett litet företag och verkliga arbetsuppgifter. Behåll inleveranser och flyttar. Lägg inte till uttag, fullständig offlinekö eller avancerad schemaläggning utan ett separat beslut.

**Ansvar.** Produktägaren bedömer flöde, design och riskbeslut. Codex tar ansvar för avgränsad implementation, automatiska kontroller, bevis och dokumentation. En lageranvändare och en administratör provar flödena före pilot. Driftansvarig bekräftar säkerhetskopiering och återställning.

**Så följer vi upp.** En avgränsad uppgift per körning. Redovisa ändrade filer, hur man provar resultatet, tester, skärmbilder, kvarvarande risker och nästa steg. Dokumentera avvikelser i funktionsmatrisen. En etapp är färdig först när det finns bevis för dess kriterier.

## 2. Etapp 1 · Första körbara leveransen

**Grund.** Etablera reproducerbar installation, typkontroll, tester, produktionsbygge och verifiering. Använd gemensamma designelement och de bifogade originalen för logotyp och mobil- och datorreferenser.

**Personal.** Öppna Mitt arbete med 12 av 20 platser klara. Verifiera A-01-03 med manuell platskod. Visa tre produktbilder, artikelnummer och tydliga antal. Fel kod ska inte ge åtkomst till räkningen.

**Räkning.** Ange 24, 0 och 12. Ett tomt antal blockerar bekräftelse. Visa att utkastet är lokalt. Vid lyckat demokvitto visas 13 av 20 och A-01-04 som förslag. Nästa plats ska gå att öppna efter ny verifiering. Inget bokfört saldo får ändras.

**Administratör.** Översikten visar samma framsteg. Växla till personalens exakta arbetsyta och tillbaka. Testa också en separat personalidentitet som saknar växlingskontroll och ekonomiska uppgifter.

**Felkänsliga fall.** Prova dubbeltryck och ett svar som tappas efter registrering. Visa okänd status tills kvittot kontrollerats. Räknaren får endast öka en gång. Markera tydligt att både identitet och kvitto är simulerade.

**Godkännande.** Kör från ren installation. Kontrollera båda arbetslägena på mobil och dator, i båda teman. Spara skärmbilder och testresultat. Bedöm om användaren utan stöd kan förklara skillnaden mellan utkast och bekräftad räkning. Kamera och verksamhetsdrift ligger i senare etapper.

## 3. Etapp 2–4 · Säker grund och dagligt arbete

**Etapp 2 · Identitet och företagsgränser.** MongoDB, Mongoose, Auth.js och Vercel är valda. Etapp 2A dokumenterar beslutet och prövar företagsgränser, sessionsåterkallelse, transaktioner och kvitton i en isolerad miljö. Etapp 2B etablerar databasgrunden i huvudprojektet för användare, företag, medlemskap och index. Aktuellt medlemskap har verifierats på en lokal MongoDB-replika. [Teknikbeslut](decisions/0001-databas-identitet-drift.md) · [Testbevis för 2B](PARITY.md#etapp-2b--databasgrund-i-huvudprojektet)

**Etapp 2C · Serverns sessionskedja.** En verifierad Auth.js-cookie kopplas till internt konto, beständig session och aktuellt medlemskap. Den lokala testappen provar sessioners utgång, återkallelse och åtkomst per företag. [Testbevis för 2C](PARITY.md#etapp-2c--serverns-sessionskedja)

**Etapp 2C.1 · Lokalt kontrollflöde.** Använd `npm run verify` och en installerad pre-push-hook för lokal verifiering. GitHub används för versionshantering. Vercels Git-integration planeras för distribution av en verifierad `main` efter anslutning och byggkonfiguration. [Teknikbeslut](decisions/0002-lokal-verifiering-och-distribution.md)

**Etapp 2C.2 · Självständig V2.** V2 börjar med en egen tom verksamhetsdatabas, konton och identifierare. V1 kan vägleda arbetsflöden och testidéer. START01 beskriver en första verifierad lagerstart från tom databas. MIG01 utgår genom beslutet. [Teknikbeslut 0004](decisions/0004-sjalvstandig-v2.md) · [START01](FEATURES.md#start01)

**Etapp 2D · Lokal inloggning mot befintligt V2-konto.** Auth.js Credentials med Argon2id kopplar förhandsverifierad e-post och lösenord för ett fiktivt, i förväg skapat V2-konto till 2C:s sessionskedja. Den isolerade lokala testappen provar aktuell företagsroll, återkallelse och atomiskt lösenordsbyte under pågående inloggning. Huvudappen har fortsatt ingen publikt monterad inloggning. [Teknikbeslut 0003](decisions/0003-inloggning-med-e-post-och-losenord.md) · [Testbevis för 2D](PARITY.md#etapp-2d--inloggning-mot-befintligt-konto)

**Etapp 2E · Pilotbeslut och första adresstilldelning.** Pilotansvarig godkänner sökanden. Den godkända personen verifierar sin identitet och skapar själv ett företag där V2 gör personen till första Administratör och atomärt förbrukar godkännandet. Den lokala prövningen i 2E gäller enbart första adresstilldelning till ett befintligt konto med simulerad identifiering och inkorgskontroll. [Pilotbeslut 0005](decisions/0005-pilotgodkannande-och-forsta-inloggningsadress.md) · [Testbevis för 2E](PARITY.md#etapp-2e--lokal-tilldelning)

**Etapp 2F · Pilotansökan och personligt godkännande.** En verifierad sökande kan ansöka och läsa sin status. En separat pilotansvarig handlägger och kan återkalla ett oanvänt godkännande. Den lokala prövningen använder simulerad personverifiering och riktig MongoDB samt Auth.js för handläggaren. [Testbevis för 2F](PARITY.md#etapp-2f--pilotansökan-och-godkännande)

**Nästa avgränsning · 2G.** Pröva verifierad kontinuitet från godkänd sökande till V2-konto och atomisk företagsstart. [Fortsättning](../FORTSATTNING.md)

**Planerad etapp 2H · Medlemsinbjudningar.** Pröva bland annat återkallelse före accept, redan öppnad länk och samtidig accept och återkallelse. [Planerat prov för ID01](PARITY.md#planerat-prov-id01--återkallad-medlemsinbjudan-i-2h)

**Godkännande 2.** Två företag får ha samma platskod. En användare får aldrig se det andra företagets data. Kontrollera direktanrop, rollbyte, företagsbyte och återkallad session. Bekräfta att känsliga fält aldrig skickas till personal.

**Etapp 3 · Lager och artiklar.** Bygg lager, platsserier, nya V2-etiketter, skyddade foton, manuellt produktregister, sökning och ordinarie CSV-import. Koppla V2-artiklar till räkningsvyn. [Lager och artiklar](FEATURES.md#lager-och-artiklar)

**Godkännande 3.** Skriv ut en V2-etikett, byt visad platskod och följ samma V2-länk. Verifiera lager och företag. Prova dubbletter och en CSV-import med fel på sista raden. Ett misslyckat försök får inga delresultat.

**Etapp 4 · Saldo och historik.** Skapa nollplacering, inleverans, del- och helflytt, kommenterad administrativ korrigering och spårbar historik. Inför exakta styckvärden och summeringar.

**Godkännande 4.** Flytt av 6 från 24 till 40 ger 18 och 46. Totalt 64. Avbruten flytt lämnar båda saldona oförändrade. Samtidiga uppdateringar får aldrig tyst skriva över varandra.

## 4. Etapp 5–6 · Inventering och signerat avslut

**Etapp 5 · Fysisk inventering.** Koppla räkningsflödet till riktiga versioner, transaktioner och kvitton. Lägg till kamera, manuell reservväg, flera samtidiga inventeringar, tom plats, upptäckta produkter, omräkning och tydlig konfliktlösning.

**Återupptagning.** Återskapa ett avbrutet utkast med 43 av 47 rader på samma enhet. Kontrollera åtkomst och version före fortsatt arbete. Visa när enheten inte kan behålla utkast. En annan användare på telefonen ska aldrig få tillgång till dem.

**Godkännande 5.** Förlorat svar, sen begäran och två samtidiga räknare ska ge verifierbara resultat utan dubbla effekter. Varje lyckad sparning ger ett kvitto för rätt plats. Ingen räkning uppdaterar lagersaldot före avslut.

**Etapp 6 · Administrativ granskning.** Inför första fullständiga inventering, avvikelsebeslut, utredning, signatur, rapporter, inkommande värde, lagerhälsa och riktade förslag. Värden och namn i rapporten ska motsvara signeringstillfället.

**Tre obligatoriska gränsfall.** Ett lager med 201 platser ska kunna etablera en fullständig baslinje. En inventering med 501 avvikelser ska kunna avslutas. Vid verkliga avvikelser måste en tom beslutslista stoppas även om den skickas direkt till servern.

**Godkännande 6.** Kör de funktionella acceptansproven med fiktiva V2-data. Utredning bevarar saldot. Korrigering ändrar inte en historisk rapport. Ett tappat svar vid signering får aldrig ge två avslut. [Inventering och avslut](FEATURES.md#inventering-och-avslut)

## 5. Etapp 7 · Pilot, övergång och återgång

**Före pilot.** Slutför kontoåterställning och e-postverifiering inför publik användning. Kör automatiska kontroller och prova på fysisk iPhone och Android. Testa svag anslutning, avbruten kamera, appuppdatering och delad telefon. Jämför prestanda med samma data och samma utrustning.

**Mät arbetstiden.** Mät från en bekräftad räkning tills nästa plats kan räknas. Följ även fel, omräkningar och osäkra sparningar. Jämför med befintligt flöde i likvärdiga förhållanden. Lokal webbläsartid räcker inte för ett påstående om mobil prestanda.

**Öva förstagångsstarten.** Kör START01 mot en tom V2-databas. Prova att den godkända, verifierade personen skapar företaget och blir första Administratör när godkännandet förbrukas. Bjud sedan in personal, skapa lager, platser och produkter, skriv ut V2-etiketter och genomför första fulla fysiska inventering per relevant lager. Stäm av kvitto, historik och startsaldon per placering och totalt efter signerat avslut. [Acceptansprov START01](FEATURES.md#start01)

**Driftsäkerhet före start.** Driftansvarig övar säkerhetskopiering och återläsning i separat miljö och prövar åtkomstkontroll, kvitton och saldon efter återställning. Produktägaren och verksamhetsansvarig beslutar om åtkomst till V1-historik, signaturer, rapporter och retention. Driftansvarig verifierar faktisk åtkomst och återställningsmöjlighet inför arkivbeslut. V1 lämnas orörd under tiden.

**Brytpunkt för verkligt lagerarbete.** Produktägaren och driftansvarig dokumenterar brytdatum, klockslag och vilket system som är styrande före och efter brytet. Säkra eller avsluta oavslutat lagerarbete, pausa skrivningar under skiftet, räkna fysiskt och stäm av innan V2 blir styrande. En lagerhändelse får bokföras i endast ett system.

**Stopp och återgång.** Läcka mellan företag, dubbla saldon, saknade kvitton eller oförklarade differenser stoppar starten. Före första V2-skrivningen kan ansvariga efter kontroll låta tidigare system fortsätta. Efter första V2-skrivningen pausas arbetet. Säkra nya händelser och stäm av dem mot verkligt lager innan ansvariga beslutar om återgång och eventuell manuell korrigering. Återgångsplanen bygger på dokumenterad avstämning och ett styrande system åt gången.

**Leveransbeslut.** Kräv godkänd förstagångsstart, kritiska åtkomst- och lagerprov, dokumenterad återställningsövning och ett gemensamt godkännande från produkt- och driftansvariga. [Teknikbeslut 0004](decisions/0004-sjalvstandig-v2.md#ansvar-före-drift)

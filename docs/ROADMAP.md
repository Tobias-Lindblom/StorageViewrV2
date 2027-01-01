# Projektplan · StorageViewr 2.0

## 1. Börja med den vanligaste arbetsuppgiften

Det första beviset på att vi bygger rätt produkt är att en person kan gå från Mitt arbete till nästa lagerplats, med ett tydligt besked om vad som har sparats. Samma version ska visa hur administratören växlar arbetsläge.

**Beslutat i produktdiskussionen.** Två roller, växlingsbart arbetsläge för administratör, svenska, mobil och dator, ljust och mörkt läge samt systemtema. Behåll nyckelfunktionerna från StorageViewr. Det befintliga repot är en skrivskyddad referens.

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

**Godkännande.** Kör från ren installation. Kontrollera båda arbetslägena på mobil och dator, i båda teman. Spara skärmbilder och testresultat. Bedöm om användaren utan stöd kan förklara skillnaden mellan utkast och bekräftad räkning. Kamera, produktion och migrering ingår först senare.

## 3. Etapp 2–4 · Säker grund och dagligt arbete

**Etapp 2 · Identitet och företagsgränser.** MongoDB, Mongoose, Auth.js och Vercel är valda. Etapp 2A dokumenterar beslutet och prövar företagsgränser, sessionsåterkallelse, transaktioner och kvitton i en isolerad miljö. Etapp 2B etablerar databasgrunden i huvudprojektet för användare, företag, medlemskap och index. Aktuellt medlemskap har verifierats på en lokal MongoDB-replika. [Teknikbeslut](decisions/0001-databas-identitet-drift.md) · [Testbevis för 2B](PARITY.md#etapp-2b--databasgrund-i-huvudprojektet)

**Etapp 2C · Serverns sessionskedja.** En verifierad Auth.js-cookie kopplas till internt konto, beständig session och aktuellt medlemskap. Den lokala testappen provar sessioners utgång, återkallelse och åtkomst per företag. [Testbevis för 2C](PARITY.md#etapp-2c--serverns-sessionskedja)

**Etapp 2C.1 · Lokalt kontrollflöde.** Använd `npm run verify` och en installerad pre-push-hook för lokal verifiering. GitHub används för versionshantering. Vercels Git-integration planeras för distribution av en verifierad `main` efter anslutning och byggkonfiguration. [Teknikbeslut](decisions/0002-lokal-verifiering-och-distribution.md)

**Föreslagen avgränsning för etapp 2D.** Utvärdera inloggningsmetoden för befintligt internt konto och avgränsa en verifierad koppling till 2C:s sessionsgräns. Planera inloggningsgränssnitt, inbjudningar, migrering och driftstart som egna uppdrag. [Nästa uppdrag](../FORTSATTNING.md)

**Godkännande 2.** Två företag får ha samma platskod. En användare får aldrig se det andra företagets data. Kontrollera direktanrop, rollbyte, företagsbyte och återkallad session. Bekräfta att känsliga fält aldrig skickas till personal.

**Etapp 3 · Lager och artiklar.** Bygg lager, lagerplatser i serier, QR-etiketter, skyddade foton, produktregister, sökning och CSV-import. Koppla in riktiga artiklar i räkningsvyn och bevara gamla QR-adresser.

**Godkännande 3.** Skriv ut etikett, byt platskod och följ den gamla länken. Testa dubbletter och en import med fel på sista raden. Inget får sparas delvis vid misslyckad import.

**Etapp 4 · Saldo och historik.** Skapa nollplacering, inleverans, del- och helflytt, kommenterad administrativ korrigering och spårbar historik. Inför exakta styckvärden och summeringar.

**Godkännande 4.** Flytt av 6 från 24 till 40 ger 18 och 46. Totalt 64. Avbruten flytt lämnar båda saldona oförändrade. Samtidiga uppdateringar får aldrig tyst skriva över varandra.

## 4. Etapp 5–6 · Inventering och signerat avslut

**Etapp 5 · Fysisk inventering.** Koppla räkningsflödet till riktiga versioner, transaktioner och kvitton. Lägg till kamera, manuell reservväg, flera samtidiga inventeringar, tom plats, upptäckta produkter, omräkning och tydlig konfliktlösning.

**Återupptagning.** Återskapa ett avbrutet utkast med 43 av 47 rader på samma enhet. Kontrollera åtkomst och version före fortsatt arbete. Visa när enheten inte kan behålla utkast. En annan användare på telefonen ska aldrig få tillgång till dem.

**Godkännande 5.** Förlorat svar, sen begäran och två samtidiga räknare ska ge verifierbara resultat utan dubbla effekter. Varje lyckad sparning ger ett kvitto för rätt plats. Ingen räkning uppdaterar lagersaldot före avslut.

**Etapp 6 · Administrativ granskning.** Inför första fullständiga inventering, avvikelsebeslut, utredning, signatur, rapporter, inkommande värde, lagerhälsa och riktade förslag. Värden och namn i rapporten ska motsvara signeringstillfället.

**Tre obligatoriska gränsfall.** Ett lager med 201 platser ska kunna etablera en fullständig baslinje. En inventering med 501 avvikelser ska kunna avslutas. Vid verkliga avvikelser måste en tom beslutslista stoppas även om den skickas direkt till servern.

**Godkännande 6.** Jämför verkliga regler i referenskoden mot v2 med fiktiva scenarier. Utredning bevarar saldot. Korrigering ändrar inte en historisk rapport. Ett tappat svar vid signering får aldrig ge två avslut.

## 5. Etapp 7 · Pilot, övergång och återgång

**Före pilot.** Slutför kontoåterställning och e-postverifiering inför publik användning. Kör automatiska kontroller och prova på fysisk iPhone och Android. Testa svag anslutning, avbruten kamera, appuppdatering och delad telefon. Jämför prestanda med samma data och samma utrustning.

**Mät arbetstiden.** Mät från en bekräftad räkning tills nästa plats kan räknas. Följ även fel, omräkningar och osäkra sparningar. Jämför med befintligt flöde i likvärdiga förhållanden. Lokal webbläsartid räcker inte för ett påstående om mobil prestanda.

**Öva övergången.** Kartlägg gamla identifierare, länkar, roller och belopp. Kör en repeterbar provmigrering med isolerade data. Kontrollera summor per företag, produkt och plats, QR, signaturer, bilder, öppna avvikelser och rapporter. Dokumentera varje avvikelse.

**Byt först efter godkännande.** Säkerhetskopiera och återläs i testmiljö. Avsluta eller hantera öppna inventeringar enligt en dokumenterad regel. Pausa skrivningar, kör slutlig överföring och stäm av innan v2 öppnas. Endast ett system tar emot ändringar åt gången.

**Stopp och återgång.** Läcka mellan företag, dubbla saldon, saknade kvitton eller oförklarade differenser stoppar utrullningen. Före första v2-skrivningen kan v1 åter öppnas efter kontroll. Efter nya v2-skrivningar måste dessa först säkras, återföras och stämmas av. Byt aldrig bara tillbaka adressen.

**Leveransbeslut.** Kräv verifierade kritiska tester, dokumenterad återställningsövning och godkännande från produkt- och driftansvariga. Projektplanen omfattar ingen faktisk publicering eller migrering.

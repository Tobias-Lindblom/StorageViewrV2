# Självständig V2 med egen verksamhetsdatabas

**2027-01-01 · Beslutat av produktägaren i etapp 2C.2.** V2 startar med en egen, tom MongoDB-verksamhetsdatabas. V2 äger modeller, samlingar, index, interna id:n, sessioner, QR-identifierare och historik. Installation, bygge, test och körning ska fungera från en V2-klon med V2:s egna inställningar. V1 är en skrivskyddad referens för funktioner, arbetsflöden, gränsfall och testidéer.

## Alternativ och motiv

En självständig databas gör det möjligt att ändra scheman, införa egna företagsgränser och pröva transaktioner med små, kontrollerade testdata. Åtkomst, återställning och lagerhistorik kan verifieras inom en tydlig systemgräns. Ett gemensamt MongoDB-kluster kan utvärderas senare med separata databasnamn och avgränsade behörigheter. Val av kluster, abonnemang, region och driftprofil återstår.

En adapter eller fortsatt delning av V1:s datamodell skulle koppla V2:s utveckling och tillgänglighet till V1. En engångsimport skulle minska en del registreringsarbete men kräva verifierad härkomst, mappning av konton och objekt samt avstämning av historik och saldon. Båda alternativen läggs åt sidan genom det här beslutet. Nytt beslut krävs om särskild V1-import blir aktuell.

## Konsekvenser för produkt och teknik

- V2:s första företag skapar egna konton, medlemskap, lager, platser och produkter. Produkter kan registreras manuellt eller via ordinarie CSV-import. V2 utfärdar nya etiketter som fortsätter fungera efter ändrad visningskod. Startarbetet omfattar ny kontotilldelning, etikettutskrift och första fulla fysiska inventering per relevant lager. [START01](../FEATURES.md#start01)
- V2 använder sina egna databas- och Auth.js-inställningar. V1:s repo, databas, API, filer, domän, konton och hemligheter ingår aldrig i V2:s driftkedja. Uppstart, läsningar och skrivningar är fristående. V1-adapter, reservläsning, dubbla skrivningar, V1-lösenord, gamla QR-etiketter, migrationsverktyg och ett särskilt kompatibilitetsprov i 2D.1 utgår.
- MongoDB, Mongoose, Auth.js och Vercel gäller fortsatt. Lokala kontroller och pre-push-hooken ligger kvar. V2:s interna kompatibilitet gäller fortsatt, exempelvis 2B-konton utan `sessionVersion`, och kommande V2-schemaändringar kräver egna verifierade övergångar där det behövs. [Beslut 0001](0001-databas-identitet-drift.md) · [Beslut 0002](0002-lokal-verifiering-och-distribution.md) · [Beslut 0003 om Credentials](0003-inloggning-med-e-post-och-losenord.md)

## Ansvar före drift

För pilotens första administratör är produktbeslutet nu fattat i 0005. Kontroll av att pilotflödet, behörigheterna och driftförutsättningarna fungerar återstår. [Pilotgodkännande och första administratör](0005-pilotgodkannande-och-forsta-inloggningsadress.md#produktbeslut-för-piloten)

Produktägaren och verksamhetsansvarig ska godkänna hur första administratören utses, vem som får åtkomst till tidigare historik, signaturer och rapporter samt V1:s lagringstid. Driftansvarig ska bekräfta att historiken faktiskt går att nå och återställa samt öva V2:s säkerhetskopiering och återläsning med dokumenterade återställningsmål. V1 lämnas orörd i väntan på ett arkivbeslut. Säkrat arkiv, avveckling och radering kräver egna beslut.

Produktägaren och driftansvarig fastställer ett dokumenterat brytdatum och vilket system som ansvarar för verkligt lagerarbete före och efter brytet. Säkra oavslutat arbete, räkna fysiskt och stäm av innan V2 blir styrande. Samma lagerhändelse får bokföras i endast ett system. Vid fel efter första V2-skrivningen ska senare V2-händelser säkras och stämmas av innan en återgång kan godkännas. Återgången planeras med manuell avstämning. [Projektplan för pilot](../ROADMAP.md#5-etapp-7--pilot-övergång-och-återgång)

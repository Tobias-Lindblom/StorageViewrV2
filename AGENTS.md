# StorageViewr 2.0

Gäller hela v2-projektet. Läs aktuell uppgift, berörda moduler och relevanta delar av docs/ innan du ändrar kod. Svara på svenska. Skriv svensk gränssnittstext och använd engelska namn i kod. Arbeta mot ett verifierbart användarflöde i taget.

Bygg och verifiera V2 fristående med egen MongoDB-databas, egna konton och identifierare. V1 är en skrivskyddad referens för funktioner och testidéer. V2 ska kunna installeras, byggas, testas och köras utan åtkomst till V1:s repo, tjänster, data eller hemligheter. Knyt funktioner och acceptansprov till stabila krav-id:n och dokumentera faktiskt testbevis i matrisen. [Beslut 0004](docs/decisions/0004-sjalvstandig-v2.md) · [Funktionskrav](docs/FEATURES.md) · [Testmatris](docs/PARITY.md)

## Före ändring

- Kontrollera arbetskatalog, Git-rot, remotes och status. Skydda andras ändringar. Äldre Tobias-Lindblom/StorageViewr är endast referens. Skriv aldrig i det repot, dess driftmiljö eller databas inom v2-uppdrag.
- Läs docs/ROADMAP.md, docs/PRODUCT.md och berörda ID:n i docs/PARITY.md. Vid gränssnittsarbete, läs docs/DESIGN.md och öppna relevanta bilder. Vid dataarbete, läs docs/ARCHITECTURE.md. Undersök faktiska kommandon, versionskrav och CI. Finns ramverkets dokumentation installerad, följ den versionen.
- Avgränsa vad som ska fungera när uppgiften är klar. Lös rutinval själv. Lyft verkliga beslut som påverkar data, behörighet, kostnad eller bakåtkompatibilitet. Fortsätt med oberoende delar. Skriv aldrig över instruktioner eller befintlig konfiguration med en generator.
- Använd isolerade testdata. Håll hemligheter, kunddata, signaturer och privata produktbilder utanför Git, loggar, skärmdumpar och testdata. Inga externa utskick, produktionsmigreringar, publiceringar eller ändringar av drift utan särskilt uppdrag.

## Produktregler

- Behörighet kommer från verifierat medlemskap i aktivt företag. Personal utför lagerarbete. Administratör får också administrera. Endast administratören kan välja båda arbetslägena. Ett lägesbyte ändrar presentationen och får aldrig ge utökad behörighet.
- Kontrollera åtkomst på servern för varje läsning och skrivning, även sökning, QR, foton, import och rapporter. Avgränsa relaterade objekt, cache och utkast per företag och användare. Personal ska aldrig få ekonomifält i hämtade data, HTML, klienttillstånd eller exporter. Dölj inte bara fälten med CSS.
- Behåll stabila V2-QR-länkar även vid byte av visad platskod. Verifiera lager och plats, även vid manuell kod. Räkna faktiskt antal. Tomt fält, 0 st och uttryckligen bekräftad tom plats är tre skilda tillstånd.
- En registrerad räkning ändrar aldrig disponibelt saldo. Vid signerat avslut krävs uttryckligt beslut för varje verklig avvikelse. Godkänd avvikelse uppdaterar saldo. Utredning bevarar saldo och förblir öppen. Kontrollera versioner och fullständighet igen på servern. Startsaldon har egna regler.
- Spara saldo, revisionshändelse och kvitto atomärt när de hör ihop. Dubbeltryck och omförsök får aldrig skapa en andra effekt. Visa okänt resultat vid tappat svar och erbjud kvittokontroll. Ett utkast får aldrig kallas serverbekräftat. Ingen automatisk överskrivning vid konflikt.
- Räkna SEK exakt med fyra decimaler. Separera inkommande varuvärde från lagersaldo och lagerhälsa. Historiska rapporter ska bevara uppgifter från signeringstillfället.

## Kod och upplevelse

- En modulär applikation med tunna sidor och API-hanterare. Placera affärsregler hos ansvarig modul, återanvänd UI och håll databasåtkomst på servern. Skapa bara mappar och abstraktioner som har en användare. Motivera nya beroenden.
- Dela räkningskomponenter mellan roller. Bygg för en hand på mobilen och tangentbord på datorn. Testa ljust, mörkt och systemtema. Visa laddning, tomt innehåll, fel, återförsök och kvitto där de behövs. Bevara användarens inmatning vid avbrott.
- Gör uppgifter som syns i en vy användbara. Utelämna framtida kontroller eller märk dem tydligt. Visa alltid att en demo använder exempeldata. Testkonton, rollval för test och simulerade svar hör aldrig hemma i produktionsåtkomst.

## Innan du lämnar en uppgift

1. Vid implementation ska Codex köra `npm run verify` före slutrapport och innan arbete rekommenderas för push. Utred och rätta fel inom uppdraget och kör sedan om hela verifieringen. Om miljön hindrar full kontroll ska det redovisas tydligt. Rekommendera aldrig en push som verifierad efter en ofullständig körning. Koppla inte bort hooken eller försvaga tester för att få godkänt resultat. Rena läsgranskningar och planering kräver ingen hel verifiering. Lägg till regressionstest för ändrade regler och fel, även när UI redan blockerar felet. Kör visuella och interaktiva kontroller vid UI-ändringar.
2. Granska diffen, nya filer och beroenden. Uppdatera relevanta dokument och bevis i docs/PARITY.md. Markera endast uppfyllda krav. En demo bevisar ett gränssnitt, inte servergarantier.
3. Rapportera på svenska vad som ändrats, hur det kan provas, exakta kommandon och utfall, kända begränsningar och nästa avgränsade uppgift. Skilj på körda tester och föreslagna tester. Fortsätt inte automatiskt till nästa etapp.

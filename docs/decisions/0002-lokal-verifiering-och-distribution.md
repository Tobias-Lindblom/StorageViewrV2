# Lokal verifiering och Git-baserad distribution

**2027-01-01 · Beslutat av produktägaren i etapp 2C.1.** GitHub används för versionshantering. En explicit installerad pre-push-hook kör `npm run verify` lokalt innan Git skickar en ny eller uppdaterad gren. Beslutet ersätter tidigare planering kring CircleCI, extern CI och obligatoriska GitHub-statuskontroller för detta flöde. Samma npm-kommandon kan återanvändas om central verifiering behövs senare.

## Verifiering på utvecklardatorn

`npm run check` kör lint, typkontroll och enhetstest. `npm run verify` kör `check`, produktionsbygge, Playwright och `npm run test:integration`. Integrationskommandot kör databas- och sessionstesterna i den ordningen. Verktyg och låsta beroenden installeras separat och per dator.

Hooken läser alla referenser för den begärda pushen. För grenändringar måste alla lokala källobjekt vara aktuell `HEAD`, och arbetskatalog och index kontrolleras före och efter körningen. Push av samma commit till flera grenar kräver en verifiering. En push som enbart gäller taggar eller borttagning behöver inga apptester. Git slutför den begärda pushen när hooken lyckas.

Det lokala upplägget inför inga CI-abonnemang eller kostnader för externt testarbete. Det använder tid, lagring och verktyg på varje utvecklardator. Vercels byggen och drift följer de faktiska planvillkoren för projektet.

## Gräns och omprövning

Hookens aktivering är lokal Git-konfiguration. Varje ny klon behöver därför installation. Hookar kan kringgås, och ändringar från GitHubs webbgränssnitt, andra datorer eller molntjänster kan nå `main` utan verifiering på denna dator. Vercel får en Git-händelse vid push. Den händelsen innehåller inget bevis om den lokala körningen. Eventuella kvarvarande obligatoriska Actions-statuskontroller på GitHub kan blockera en sammanslagning och behöver hanteras separat.

Om fler utvecklare behöver en gemensam testmiljö, om ändringar ofta görs utanför utvecklardatorer eller om produktägaren kräver centralt tvingande kontroller, omprövas central CI. Utgå då från samma npm-kommandon och dokumentera kostnad och ansvar för körmiljön.

## Vercel vid senare anslutning

När det här repot är anslutet till Vercels Git-integration och `main` är vald som produktionsgren utlöser en push till `main` Vercels vanliga bygge. En lyckad byggning kan distribueras enligt projektets inställningar. Rätt projektrot, byggkommando och miljövariabler behöver vara konfigurerade. Verifieringskedjan och hookinstallationen hör till utvecklardatorn. [Vercels Git-integration](https://vercel.com/docs/git) · [Vercels bygginställningar](https://vercel.com/docs/builds)

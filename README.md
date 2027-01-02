# StorageViewr 2.0

Lokal inventeringsdemo med svenska vyer för personal och administratör. Demon använder fiktiva produkter i Huvudlagret, Zon A, och körs utan databas eller tjänstekonton.

V2 utvecklas fristående och börjar med en egen, tom MongoDB-verksamhetsdatabas. Installation, bygge, verifiering och körning utgår endast från V2. V1 är en skrivskyddad referens för arbetsflöden. Nya konton, produkter, etiketter och första fulla inventering ingår i det planerade startflödet. [Beslut 0004](docs/decisions/0004-sjalvstandig-v2.md) · [Projektplan](docs/ROADMAP.md) · [Funktionskrav](docs/FEATURES.md)

Demon visar roll- och lägesväxling, manuell platsverifiering, räkning, utkast och simulerade kvitton. Beständigt lagerarbete, publika kontoflöden och förstagångsstart i en tom verksamhetsdatabas återstår. [Testbevis och luckor](docs/PARITY.md)

## Starta på Windows

Använd Node.js 26.15.1 LTS och npm 11.21.3. Projektet stöder även Node.js 24 från 24.24.0. Om versionen redan är installerad med nvm kan du välja den med `nvm use 26.15.1` eller `nvm use 24.24.0`.

```powershell
npm.cmd ci
npm.cmd run dev:demo
```

Öppna [demon](http://127.0.0.1:3000). Välj **Personal** eller **Administratör** på startsidan. Arbetsytan finns på `/demo`. Administratören kan öppna lagerarbete på `/demo?mode=work` med sin befintliga testroll. Båda startkommandona använder en lokal server på `127.0.0.1`. Stoppa servern med Ctrl+C.

```powershell
npm.cmd run build
npm.cmd run start:demo
```

Det andra kommandoparet kör samma demo som produktionsbygge. Kommandona `npm.cmd run dev` och `npm.cmd start` startar appen med demon avstängd om miljövariabeln `STORAGEVIEWR_DEMO` är odefinierad. På macOS och Linux används `npm` i stället för `npm.cmd`.

Om PowerShell visar att `npm.ps1` inte kan köras, använd `npm.cmd run dev:demo`. Det fungerar med PowerShells befintliga skriptpolicy. Kontrollera Node-versionen med `node --version` om terminalen använder en annan version än den du valt med nvm. Om Next.js visar **Another next dev server is already running**, öppna adressen som skrivs ut eller stäng den tidigare servern innan du startar en ny i samma projektkatalog.

## Prova räkning och fel

1. Välj **Personal**. Under **Mitt arbete** visas **12 av 20 platser klara**.
2. Öppna **Verifiera nästa plats**. Prova först `B-01-03`, sedan `A-01-03`.
3. Ange `24` för sexkantsbulten och `0` för muttern. Ladda om fliken. Två antal ska finnas kvar. Ange `12` för brickan.
4. Öppna **Felsimulering för demon** och välj **Tappat svar efter registrering**. Bekräfta platsen. När **Okänt resultat** visas kan du välja **Mitt arbete**, ladda om fliken och öppna `A-01-03` under **Väntande kvitton**. Välj **Kontrollera kvitto**. Kvittot visar **13 av 20 platser klara**.
5. Verifiera `A-01-04`. Den platsen har andra artiklar och tomma antalsfält.
6. För att prova den andra rollen väljer du **Min profil** → **Avsluta demosession** och startar som administratör. Växla arbetsläge i profilen eller via sidomenyn på datorn. Under **Utseende** kan du prova ljust, mörkt och systemtema.

Välj **Ändrad revision** för att prova en versionskonflikt. Bekräfta, kontrollera platsen igen när konflikten visas och granska de bevarade antalen innan du bekräftar på nytt. **Fördröjt svar** låter dig återvända till **Mitt arbete** och verifiera en annan plats medan föregående svar väntar.

Flera väntande kvitton kan öppnas var för sig från **Mitt arbete**, även vid **20 av 20**. Efter omladdning eller byte av arbetsläge läses de från samma flik. Ett kvitto måste matcha räkningens platskod och operations-id. Vid avvikelse visas **Okänt resultat** och räkningen ligger kvar för kvittokontroll. Om kontrollen visar **Inget kvitto hittades** kan du kontrollera igen eller välja **Försök spara igen**. Omförsöket använder samma operations-id. Vid revisionskonflikt bevaras antalen så att du kan verifiera platsen på nytt och granska dem.

Om demosessionen har upphört rensas arbetsytans utkast och väntande kvitton i fliken. Om ett sparresultat fortfarande är osäkert visar arbetsytan att räkningen inte gick att bekräfta. **Till demosessionens start** tar dig vidare till rollvalet. Om en ny demosession redan har öppnats i webbläsaren leder knappen till den sessionen. Servern avvisar omförsök från den gamla arbetsytan när webbläsaren har en ny session.

Avsluta demosessionen i profilen för att rensa utkast och demodata och börja om på 12 av 20. När lokal lagring nekas kan utkast och väntande kvitton användas i den öppna arbetsytan och kan försvinna vid omladdning eller lägesbyte. Demokvitton och framsteg ligger i serverprocessens minne och försvinner vid omstart eller efter sex timmar. Temavalet sparas per testroll i webbläsaren.

## Lokal verifiering före push

Gör engångsinstallationen i varje klon efter att ha valt Node-versionen i `.nvmrc`. Använd Git for Windows i Windows. Se databasavsnittet nedan för `mongod`. OpenSSL behövs för TLS-provet. På Windows kan testköraren också hitta OpenSSL i Git for Windows.

```powershell
npm.cmd ci
npx.cmd playwright install chromium
npm.cmd run hooks:install
npm.cmd run hooks:status
```

På Linux installeras Chromium och dess nödvändiga systempaket vid uppsättningen. OpenSSL och MongoDB Community behöver också vara tillgängliga.

```sh
npm ci
npx playwright install --with-deps chromium
npm run hooks:install
npm run hooks:status
```

Kör `npm.cmd run check` under utveckling eller `npm.cmd run verify` för en full kontroll före commit. På Linux används `npm`. Kör `npm ci` på nytt när låsfilen ändras. `npm run test:integration` kör bara databas- och sessionsproven. För att prova själva hooken mot ett temporärt lokalt Git-repo finns `npm run test:hooks`.

| Kommando | Steg |
|---|---|
| `npm run check` | Lint, typkontroll och enhetstest |
| `npm run test:integration` | Databas- och sessionstester |
| `npm run verify` | `check`, produktionsbygge, Playwright och `test:integration` |

När en commit är klar, kör `git push` från en ren arbetskopia. Hooken kör hela kedjan om pushen skapar eller uppdaterar en gren och släpper igenom pushen efter godkänt resultat. Kontrollera `git status` om hooken hittar ändringar. Om du skickar från en annan commit, checka ut den committen först. Playwright använder port 3100 och 3101 för bygget med respektive utan demo. Om en port är upptagen, identifiera processen och frigör porten innan du försöker igen.

Git-klienten måste köra hooks och ha rätt `node`, `npm`, OpenSSL och `mongod` tillgängliga via `PATH` eller enligt verktygens alternativ nedan. `MONGOD_BIN` måste finnas i den miljö där Git körs. I Windows kan en omstart av VS Code behövas efter en PATH-ändring. Kontrollera verktygsversionerna och kör `npm.cmd run hooks:status` från projektroten vid problem.

Vid konflikt med egna hooks, kontrollera `git config --show-origin --show-scope --get-all core.hooksPath` och `git rev-parse --git-path hooks`. Samordna de befintliga hookarna innan du väljer en gemensam katalog. För att återställa just projektets lokala installation kan du använda `git config --local --fixed-value --unset core.hooksPath .githooks`. Den tar endast bort det matchande lokala värdet. [Lokalt kontrollflöde och Vercel](docs/decisions/0002-lokal-verifiering-och-distribution.md)

Etapp 1B verifierades lokalt med Node.js 26.15.1 och npm 11.21.3. Ren installation, lint, typkontroll och produktionsbygge slutfördes. Alla 5 enhetstester och 21 webbläsartester godkändes. De 8 nya regressionstesterna kördes först mot den tidigare demon och återskapade felen. [Funktions- och testmatris](docs/PARITY.md#etapp-1b--verifierade-regressionstester)

Efter kvittorättningen godkändes 5 enhetstester och 25 webbläsartester med samma versioner. De fyra kompletterande fallen avvisar fel platskod eller operations-id vid sparning och kvittokontroll och bekräftar därefter att rätt kvitto fortfarande går att hämta. [Testbevis för kvittovalidering](docs/PARITY.md#kompletterande-kvittovalidering)

Etapp 2A:s kontroll av MongoDB, Mongoose och Auth.js ligger i ett separat testprojekt. Se [teknikbeslutet](docs/decisions/0001-databas-identitet-drift.md) och [kommandona för den lokala prövningen](experiments/etapp-2a/README.md).

## Databasgrund för etapp 2B

Huvudprojektet har servermodeller för användare, företag och medlemskap. Databasen ansluts först när serverkod begär det. Bygge, demostart och demotester kan köras med `MONGODB_URI`, `MONGODB_DB` och `MONGOD_BIN` borttagna och utan en MongoDB-process.

Installera eller packa upp MongoDB Community Server 9.0.9 för din plattform. Sätt `MONGOD_BIN` till binärens sökväg om `mongod` saknas på `PATH`. Kör från projektroten efter `npm.cmd ci`.

```powershell
$env:MONGOD_BIN = 'C:\sökväg\till\mongod.exe'
npm.cmd run test:db
```

Testköraren startar en tillfällig, skrivbar ennodsreplika på `127.0.0.1` och kör indexkommandot mot isolerade databaser. Följ fallen där samma aktör är `admin` i A, `staff` i B och nekas i C. Efter inaktivering i A kan en ny klient fortfarande läsa `staff` i B. Köraren stänger sin egen process och tar bort sin temporära datakatalog. Den använder egna anslutningsinställningar oavsett vad terminalen har för `MONGODB_URI` och `MONGODB_DB`.

Om binären inte hittas, kontrollera `MONGOD_BIN` eller kör `mongod --version`. Om Windows ger `0xC0000135`, kontrollera att Microsoft Visual C++ Redistributable för x64 finns installerat. [Microsofts nedladdningssida](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist)

Indexkommandot kan också köras separat mot en egen tillfällig lokal replika. Byt port och replikanamn till de värden du startade den med. `--database` måste matcha `MONGODB_DB` och börja med `storageviewr_2b_`. Adressen måste använda `127.0.0.1`, en explicit port och `directConnection=true`. `replicaSet` får också anges.

```powershell
$env:MONGODB_URI = 'mongodb://127.0.0.1:27018/?directConnection=true&replicaSet=storageviewr_2b'
$env:MONGODB_DB = 'storageviewr_2b_example'
npm.cmd run db:indexes -- --database storageviewr_2b_example
```

Kommandot skapar saknade samlingar och verifierar indexen för medlemskap, sessioner, inloggningsadresser, tilldelningsbevis och pilotprocessen. En upprepad körning bevarar poster och andra index. Om dubbletter eller en oförenlig indexdefinition blockerar steget ger kommandot felkod. Granska den valda testdatabasens poster och index innan du försöker igen.

## Serverns sessionskedja i etapp 2C

Kör från projektroten med MongoDB Community 9.0.9. Testköraren bygger en separat Next.js-app, startar sin egen MongoDB-replika och skapar tillfälliga uppgifter och ett TLS-certifikat. Den riktiga Auth.js-konfigurationen och medlemskontrollen importeras från `src/modules`. Testprovidern, testkontona och den skyddade provrutten finns under `tests/fixtures/auth-app` och kopieras till en egen byggkatalog. Huvudappens vanliga bygge saknar dessa rutter och en monterad Auth.js-provider.

```powershell
npm.cmd ci
$env:MONGOD_BIN = 'C:\sökväg\till\mongod.exe'
npm.cmd run test:db
npm.cmd run test:auth
```

Läs diagnostiken under **provtur via HTTP**. Den visar två klienter som får administrativ åtkomst i A, medlemsåtkomst i B och nekas i C. Efter nedgradering i A stoppas administration på båda klienterna. Första klientens gamla cookie nekas efter utloggning. Andra klienten fungerar vidare tills alla användarens sessioner återkallas. En ny inloggning får de aktuella rollerna.

`test:auth` behöver ingen förbyggd huvudapp eller extern hemlighet. OpenSSL skapar ett kortlivat lokalt certifikat för HTTPS-provet. På Windows försöker köraren även med OpenSSL från Git för Windows. Vid startfel, kontrollera `mongod --version` och tillgången till `openssl`. Om flera testprocesser körs samtidigt använder varje körning egna portar och kataloger.

Serverkod som senare monterar riktig autentisering behöver `NEXTAUTH_SECRET` och en betrodd `NEXTAUTH_URL`. `http://127.0.0.1:3000` är ett exempel för lokal utveckling. Övriga värdar kräver HTTPS. Ange hemligheten via miljön. Sessionsproven skapar sina egna värden och är oberoende av terminalens databas- och Auth.js-inställningar.

Om en utloggning svarar med HTTP 503 gick serverns återkallelse inte att bekräfta. Cookien behålls så att samma klient kan försöka igen. Sessionsregistret uppdateras innan Auth.js svar om lyckad utloggning lämnas vidare. [Testbevis och verifieringsgränser](docs/PARITY.md#etapp-2c--serverns-sessionskedja)

## Inloggning mot befintligt konto i etapp 2D

`npm.cmd run test:auth` kör även providern `existing-account` med riktiga Argon2id-jämförelser, CSRF, cookies och den skyddade provrutten. Följ fallen för normaliserad adress, företagsroller, återkallelse och atomiskt lösenordsbyte. Vid en fördröjd inloggning kan försöket registreras på den generation vars hash verifierades. Den generationen ger 401 efter återkallelsen. Ett nytt giltigt försök får den aktuella generationen.

Om provet ger HTTP 401 med `CredentialsSignin` avvisades inloggningsuppgifterna. HTTP 503 med `SESSION_UNAVAILABLE` betyder att kontrollen eller registreringen tillfälligt misslyckades. En befintlig cookie kan användas vid omförsök. Vid modulfel vid start, kontrollera Node enligt `.nvmrc` och kör `npm ci`. `argon2` laddar en plattformsspecifik binär på servern. På Windows använder prövningen paketets förbyggda x64-binär. Testköraren skapar fiktiva adresser och lösenord automatiskt. Providern finns endast i den separat byggda testappen. [Teknikbeslut](docs/decisions/0003-inloggning-med-e-post-och-losenord.md) · [Testbevis för 2D](docs/PARITY.md#etapp-2d--inloggning-mot-befintligt-konto)

## Första tilldelning av inloggningsadress i 2E

Kör `npm.cmd run test:db` följt av `npm.cmd run test:auth` med MongoDB Community tillgängligt enligt ovan. Sök efter **första tilldelningen bevarar V2-kontot** i testutskriften. Testet börjar med ett fiktivt konto utan inloggningsuppgifter, simulerar identifiering och inkorgskontroll, använder serverfunktionen och gör därefter en riktig Auth.js-inloggning med befintligt medlemskap. Pilotprocessen finns som dokumenterat produktbeslut. [Pilotbeslut](docs/decisions/0005-pilotgodkannande-och-forsta-inloggningsadress.md) · [Testbevis för 2E](docs/PARITY.md#etapp-2e--lokal-tilldelning)

## Lokal provtur för pilotansökan i 2F

Kör `npm.cmd run test:db` för indexproven och `npm.cmd run test:auth` för sessions- och pilotproven. Sök efter **provtur Sara är Personal i A** i utskriften. Sara ansöker om B. Företagets administratör nekas att avgöra ansökan. Den utsedda pilotansvariga godkänner och återkallar sedan godkännandet. Saras nästa kontroll nekas och medlemskapet i A finns kvar. B skapas först i en senare etapp.

Provkoden simulerar sökandens identifiering och verifierade kontaktväg. Anropen använder verklig serverkod, Auth.js, lokal MongoDB-replika och 2D:s inloggning. Köraren startar testappen och städar den automatiskt. [Pilotprover](tests/integration/pilot.test.ts) · [Testbevis för 2F](docs/PARITY.md#etapp-2f--pilotansökan-och-godkännande)

## Skärmbilder

| Vy | Ljust | Mörkt |
|---|---|---|
| Administratörens översikt, 1440 × 1000 | [Översikt](docs/screenshots/overview-light.png) | [Översikt](docs/screenshots/overview-dark.png) |
| Räkning på lagerplats, 390 px bred | [Räkning](docs/screenshots/count-light.png) | [Räkning](docs/screenshots/count-dark.png) |

- [Två väntande kvitton i ljust tema på dator](docs/screenshots/pending-two-light.png)
- [Väntande kvitto vid 20 av 20 i mörkt tema på mobil](docs/screenshots/pending-final-dark.png)
- [Utgången demosession på dator](docs/screenshots/session-expired-light.png)

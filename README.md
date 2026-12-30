# StorageViewr 2.0

Lokal inventeringsdemo med svenska vyer för personal och administratör. Demon använder fiktiva produkter i Huvudlagret, Zon A, och körs utan databas eller tjänstekonton.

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
4. Öppna **Felsimulering för demon** och välj **Tappat svar efter registrering**. Bekräfta platsen. När **Okänt resultat** visas väljer du **Kontrollera kvitto**. Kvittot visar **13 av 20 platser klara**.
5. Verifiera `A-01-04`. Den platsen har andra artiklar och tomma antalsfält.
6. För att prova den andra rollen väljer du **Min profil** → **Avsluta demosession** och startar som administratör. Växla arbetsläge i profilen eller via sidomenyn på datorn. Under **Utseende** kan du prova ljust, mörkt och systemtema.

Välj **Ändrad revision** för att prova en versionskonflikt. Bekräfta, kontrollera platsen igen när konflikten visas och granska de bevarade antalen innan du bekräftar på nytt. **Fördröjt svar** låter dig återvända till **Mitt arbete** och verifiera en annan plats medan föregående svar väntar.

Avsluta demosessionen i profilen för att rensa utkast och demodata och börja om på 12 av 20. Utkast sparas i samma flik. Demokvitton och progress ligger i serverprocessens minne och försvinner vid omstart eller efter sex timmar. Temavalet sparas per testroll i webbläsaren.

## Kontroller

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

Playwright provar det byggda projektet med och utan demoläge på port 3100 och 3101. CI installerar även de systembibliotek som Chromium behöver på Ubuntu. Den manuella provturen ovan går att köra i det lokala utvecklingsläget.

## Skärmbilder

| Vy | Ljust | Mörkt |
|---|---|---|
| Administratörens översikt, 1440 × 1000 | [Översikt](docs/screenshots/overview-light.png) | [Översikt](docs/screenshots/overview-dark.png) |
| Räkning på lagerplats, 390 px bred | [Räkning](docs/screenshots/count-light.png) | [Räkning](docs/screenshots/count-dark.png) |

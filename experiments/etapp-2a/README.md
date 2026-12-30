# Lokal prövning · etapp 2A

Testprojektet har egen låsfil och egna Route Handlers. De två lokala processerna och testdatabasen används enbart under testkörningen. Alla konton, saldon och belopp är fiktiva. Startsidan och testläget för StorageViewr finns i projektroten.

Använd Node.js 26.15.1 och npm 11.21.3 samt `mongod` från MongoDB Community 9.0.9. På Windows kan `mongod.exe` användas från det officiella ziparkivet med kompatibla Visual C++-runtimefiler. [MongoDB Community](https://www.mongodb.com/try/download/community) och [Microsofts C++-runtime](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist).

Kör från projektroten i PowerShell.

```powershell
$env:MONGOD_BIN = 'C:\sökväg\till\bin\mongod.exe'
npm.cmd ci --prefix experiments/etapp-2a
npm.cmd run build --prefix experiments/etapp-2a
npm.cmd test --prefix experiments/etapp-2a
```

På macOS och Linux används `npm` och `MONGOD_BIN` kan peka på den lokala `mongod`-binären. Om `mongod` redan ligger på `PATH` kan variabeln utelämnas.

Testköraren väljer portar på loopback och startar en temporär replika med en primärnod. Den skapar en ny testdatabas, kontrollerar transaktionsfallen och tar bort den egna databaskatalogen när testkörningen avslutas. TTL-städning är avstängd under prövningen så att testet kan verifiera utgångna sessioner medan registerposten finns kvar. Inloggningstesten använder en riktig Auth.js-cookie och en slumpad uppgift som gäller den lokala körningen. Flyttesten anropar datalagret med ett fiktivt, företagsbundet sammanhang.

Om Windows saknar Visual C++-filerna kan de medföljande kompatibla DLL-filerna ligga i samma mapp som den temporära `mongod.exe`. På den verifierade installationen löste det startfelet `0xC0000135`. Vid forcerat processavslut kan en överbliven katalog med prefixet `storageviewr-2a-` behöva städas ur systemets temporära mapp. [Microsoft om lokal distribution av runtimefiler](https://learn.microsoft.com/en-us/cpp/windows/redistributing-visual-cpp-files/)

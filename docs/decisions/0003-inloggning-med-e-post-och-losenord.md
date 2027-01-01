# Inloggning med e-post och lösenord

**2027-01-01 · Beslutat av produktägaren i etapp 2D.** E-post och lösenord via Auth.js Credentials används för lokal prövning med fiktiva, i förväg skapade V2-konton. Auth.js och den beständiga sessionskedjan från 2C behålls. Val av e-posttjänst, verifiering av riktiga adresser och produktionsstart beslutas separat. [V2:s egen identitet och databas](0004-sjalvstandig-v2.md)

## Metoder inför pilot

| Metod | På lagret | Support, leverantör och kostnad |
|---|---|---|
| E-post och lösenord | Fungerar på mobil och delad terminal utan att personen behöver öppna sin inkorg vid varje inloggning. På delade enheter behövs en tydlig utloggning och regler för sparade lösenord och inaktivitet. | Applikationen ansvarar för lösenordsskydd och återställning. En e-posttjänst eller annan verifierad kontaktväg behövs för aktivering och återställning. Driftkostnaden påverkas av Argon2 och supportarbetet. |
| Länk till e-post | Enkel på en egen mobil med tillgång till personlig inkorg. På en delad terminal kan det krävas en extra enhet eller en privat inkorg på terminalen. | Inkorgsåtkomst och leverans blir en förutsättning vid varje inloggning. Supporten behöver kunna utreda uteblivna eller förbrukade länkar. Kostnaden beror på e-postleverantör och antal utskick. |
| Företagsinloggning via OIDC | Passar personal med arbetsgivarens identitet på mobil och dator. På en delad terminal behöver både appens och leverantörens session hanteras. | Arbetsgivarens identitetsleverantör sköter återställning. Företag behöver konfigurera anslutning och ge personal konton. Leverantörsberoende och kostnad beror på avtal och förvaltning. |

## Val i den lokala prövningen

Kontots MongoDB-id är stabilt och kan ha flera medlemskap. Ett valfritt `User.signIn` innehåller en normaliserad e-postadress, en förhandsregistrerad verifieringstid och en lösenordshash. Testdata får en fiktiv verifieringstid. Att ange adressen bevisar inget ägarskap. Inloggning läser uppgifterna och registrerar en session vid giltigt underlag. Tilldelning av adress och ändringar av konto eller medlemskap är separata åtgärder. Det unika partiella MongoDB-indexet reserverar adressen även för inaktiva konton och tillåter flera äldre konton utan adress.

Adressen är en sträng på högst 320 UTF-16-kodenheter före trimning. Inledande och avslutande blanktecken tas bort med JavaScripts `trim()`, även Unicode-blanktecken som omfattas av den. Adressen som återstår är högst 254 synliga ASCII-tecken med exakt ett `@`. Lokaldelen är högst 64 tecken i punktseparerade delar med bokstäver, siffror eller tillåtna specialtecken. Domänen behöver minst två etiketter om 1–63 tecken med bokstäver, siffror eller bindestreck. En etikett börjar och slutar med bokstav eller siffra. Båda delarna skrivs med gemener. Inre blanktecken och Unicode i adressen avvisas. Punkter och plustecken bevaras.

Lösenordet är en icke-tom, välformad sträng på högst 512 UTF-16-kodenheter och 512 UTF-8-byte. Skiftläge, Unicode och blanktecken behålls exakt. `argon2@0.45.3` är ett låst direktberoende för asynkron hashning och verifiering i Node.js. Argon2id version 19 använder 19 MiB, två iterationer, parallellitet ett, 16 slumpade saltbyte per hash och en 32-byte digest. Kostnaden följer OWASP:s minimialternativ. Verifieraren accepterar kanoniskt PHC-format med exakt dessa parametrar och längder. Det begränsar den kostnad som lagrade uppgifter kan begära. [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) · [Förbyggda binärer för node-argon2](https://github.com/ranisalt/node-argon2#prebuilt-binaries)

På Windows x64, Ryzen 5 5500U och Node.js 26.15.1 gav 30 sekventiella Argon2id-verifieringar efter fem uppvärmningar median 47,7 ms och p95 50,7 ms. Mätningen avser hashjämförelsen utan MongoDB eller HTTP. Paketet innehåller en förbyggd Windows x64-binär och Linux-binärer. Vercels funktionstid, minnesförbrukning, kapacitet vid samtidig belastning och Linux-körning behöver mätas separat.

Känt konto med fel lösenord och oanvändbart eller okänt konto ger samma avslag. Ett syntaktiskt giltigt försök med oanvändbart underlag använder en förberedd ersättningshash av samma kostnad. Det utjämnar hashsteget. Databas- och driftvariationer kan fortfarande ge mätbara skillnader. Verifieringen för vidare enbart internt id och generation från samma läsning som hashen. Skyddade anrop kontrollerar generationen och aktuellt medlemskap på nytt. [Arkitektur och felhantering](../ARCHITECTURE.md#e-post-och-lösenord-i-etapp-2d)

## Före extern exponering

Besluta vem som får knyta en verifierad adress till ett konto och hur förlorad åtkomst återställs. Inför delad anropsbegränsning per konto och nätkälla med skydd mot överbelastning och missbruk mellan serverinstanser. Besluta tidsgränser, utloggning och hantering av sparade uppgifter på delade terminaler. Verifiera driftsmiljön och dimensionera kostnaden med verklig belastning före pilot. Huvudappen exponerar fortfarande ingen inloggningsväg för medlemskonton.

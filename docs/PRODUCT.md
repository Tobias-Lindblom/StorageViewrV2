# StorageViewr 2.0 · Produktbeslut

Målet är att en ny medarbetare ska kunna verifiera rätt plats, räkna, få ett begripligt kvitto och gå vidare med en hand. Administratören ska kunna förklara ett saldo i efterhand och spåra varje beslut.

## Ett nytt företag börjar från tomt läge

V2 har en egen verksamhetsdatabas. Den planerade pilotstarten börjar med att pilotansvarig godkänner en sökande. Personen verifierar sin identitet och skapar själv ett företag med sitt befintliga eller nyaktiverade V2-konto. V2 gör personen till första Administratör i företaget och förbrukar godkännandet atomärt. Ett godkännande gäller ett företag en gång. Kontoinnehavaren väljer lösenord och administratörsrätten följer av den lyckade företagsstarten. [Pilotbeslut](decisions/0005-pilotgodkannande-och-forsta-inloggningsadress.md)

Den första administratören bjuder in kollegor, skapar lager och platser och registrerar produkter manuellt eller via ordinarie CSV-import. Administratören skriver ut V2-etiketter, upprättar placeringar och leder första fulla fysiska inventeringen per relevant lager. Signering och avstämning etablerar startsaldo och spårbar historik. Visa guidade startsteg tills baslinjen finns.

V1:s arbetsflöden och produktvyer kan användas som skrivskyddade referenser. Produkter, länkar, etiketter, lösenord, sessioner och historik hanteras självständigt i V2. Produktägaren och verksamhetsansvarig fastställer tillsammans med driftansvarig hur tidigare V1-historik, signaturer och rapporter ska vara åtkomliga inför drift. [Beslut om självständig V2](decisions/0004-sjalvstandig-v2.md) · [Funktionell kravspecifikation](FEATURES.md) · [Förstagångsstart](FEATURES.md#start01)

## Vem får göra vad?

| Uppgift | Personal | Administratör |
|---|---|---|
| Sök aktiva produkter och platser, se foton och antal | Ja | Ja |
| Inleverans, flytt av tom placering, del- och helflytt | Ja | Ja |
| Verifiera plats, räkna, omräkna och lägga till befintlig artikel i räkningen | Ja | Ja |
| Skapa eller redigera produkter, priser, lager, platser och etiketter | Nej | Ja |
| Administrera placeringar, importera CSV, korrigera med kommentar | Nej | Ja |
| Se ekonomi, full historik, lagerhälsa och rapporter | Nej | Ja |
| Starta, besluta, signera och avsluta inventering | Nej | Ja |
| Hantera företag, medlemmar och inbjudningar | Nej | Ja |
| Välja ljust, mörkt eller systemtema | Ja | Ja |
| Växla mellan Administration och Lagerarbete | Nej | Ja |

**Roll** gäller per företag. **Arbetsläge** styr gränssnittet. Läget Lagerarbete använder samma begränsade data och komponenter för båda rollerna. Administratören behåller sin roll. Återställ till tillåtet läge vid medlemsbyte. Låt aldrig en gammal flik eller förvald inställning ge rättigheter.

Pilotansvarig är en separat uppgift i pilotprocessen. Personal och Administratör är de två företagsrollerna. En som är Personal i A kan godkännas för att skapa B och bli Administratör där. A påverkas inte. En kollega kan gå med genom företagets inbjudan utan en egen pilotansökan. E-postverifiering, företagsstart och medlemskap prövas var för sig. [ID01](FEATURES.md#id01) · [START01](FEATURES.md#start01)

I den isolerade prövningen kan en verifierad person ansöka med eller utan befintligt konto. Pilotansvarig kan läsa kön, godkänna eller avslå väntande ansökningar och återkalla ett oanvänt godkännande. Vid nästa kontroll efter återkallelse får sökanden avslag. En lyckad ansökan eller ett godkännande ger ingen företagsroll, och företagsstarten är en separat åtgärd i 2G. [Pilotens serverflöde](ARCHITECTURE.md#pilotansökan-och-godkännande-i-2f)

## Huvudflöden

1. Personal öppnar Mitt arbete, väljer en pågående inventering eller följer QR-länken, verifierar plats, räknar och bekräftar. Nästa plats är ett förslag. Vid flera möjliga inventeringar väljer användaren. Kamera ska ha manuell reservväg.
2. Administratören bygger lagerstrukturen, registrerar eller importerar produkter, placerar artiklar, genomför den första fullständiga inventeringen per relevant lager och följer upp lagerhälsa. Visa en guidad start innan underlaget finns.
3. Vid senare inventering kräver ändrad saldoversion omräkning. Administratören väljer Godkänn eller Utred per differens. Omräkning är en ny fysisk kontroll. Visa historiska rader, även oförändrade och tomma, i rapporten.

## Förslag som behöver eget beslut

Blindinventering, produktstreckkoder, ruttoptimering, uppgiftsfördelning, schemaläggning och fullständig offlinekö ligger utanför den första leveransen. Uttag ingår inte i nuvarande produktmodell. Beständiga avgränsade utkast ingår i planen före pilot. En simulerad signering i skissen ersätter aldrig kravet på dokumenterad signatur i den färdiga appen.

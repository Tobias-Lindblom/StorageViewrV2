# Form och interaktion

Öppna bilderna i docs/design/ som visuella referenser. Återskapa flödet med semantisk HTML, riktiga kontroller och responsiv layout. En skärmdump som bakgrund eller en kopia av prototypens dataflöde uppfyller inte kraven. Produktregler och tillgänglighet går före en bilddetalj.

## Referenser

- Mobil 01 visar växlingen i profilen, 02 visar mörk inventering, 03 visar sökning och flytt, 04 visar inloggning, 05 visar produkter, 06 visar platser, 07 visar avslut och 08 visar ljus räkning och kvitto. På 08 ersätts den äldre kubsymbolen med hyllan och bocken.
- Dator 01 och 08 visar samma översikt i båda teman. 02–07 visar administration, 09 visar ett simulerat avslut och 10 visar förenklad arbetsyta. Synliga siffror, företagsnamn och roller är illustrationer. Använd en gemensam datakälla för alla verkliga vyer.
- I design/logotyp/ är storageviewr-light.svg för ljus yta och storageviewr-dark.svg för mörk yta, även i en mörk sidomeny i ljust tema. Använd symbolen när utrymmet är smalt. Behåll proportionerna. produktfoton.png är en 3 × 2-bild för fiktiva produktminiatyrer.
- Publicera enbart de tillgångar appen behöver. Lägg aldrig hela referenspaketet i klienten. Ingen skissad QR-kod ska användas som fysisk etikett.

## Gemensamma värden

| Funktion | Ljust | Mörkt |
|---|---|---|
| Bakgrund | #F4F6FA | #091220 |
| Kort och inmatning | #FFFFFF | #121F32 |
| Brödtext | #0C1A32 | #F3F6FB |
| Sekundär text | #57677D | #AFBDD0 |
| Primär knapp | #006654 | #68EDC2 |
| Text på primär knapp | #FFFFFF | #06251F |
| Avgränsning | #DDE4ED | #304057 |

Använd semantiska CSS-variabler. Kontrollera separat gränser och fokus för interaktiva fält. Fet, tydlig sans serif, jämnbreda siffror, korta svenska verb, status med text och ikon. Prova WCAG 2.2 AA, minst 4,5:1 för vanlig text och minst 3:1 för viktiga kontroller. Sikta på minst 44 × 44 CSS-pixlar för tryckytor.

## Navigering

- På mobil är Hem, Sök, Skanna och Inventera huvudingångar i lagerläget när de finns. Administration har Hem, Lager, Rapporter och Mer. Tillåt fokuserad helskärm under räkning. Nästa oräknade leder till ett faktiskt tomt fält. Visa Bekräfta och spara plats först när alla rader är giltiga.
- På dator finns sidomeny, sökning, profil och tema. Visa produktdetaljer bredvid listan, återställ fokus efter dialog, bevara filtrering. Behåll återgång till administration för administratören.
- Följ systemet om inget val finns. Spara användarens val utan att blanda företag eller användare. Undvik temablixt, horisontell sidskroll och knappar som täcks av tangentbord. Utskrifter har alltid vit bakgrund.
- Vid första leveransen visas endast fungerande delar av navigeringen. Verifiera 390 × 844 och 1440 × 1000 i båda teman samt 320 px bredd, 200 % zoom, reducerad rörelse, tangentbord och skärmläsarvänliga fel.

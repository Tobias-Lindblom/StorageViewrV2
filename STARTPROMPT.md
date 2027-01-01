# Startuppdrag för Codex · StorageViewr 2.0

Detta är den historiska prompten för etapp 1. Använd projektplanen och fortsättningsprompten för aktuellt uppdrag. [Projektplan](docs/ROADMAP.md) · [Fortsättning](FORTSATTNING.md)

Agera som ansvarig utvecklare för första leveransen av StorageViewr 2.0. Bygg, kör, testa och dokumentera en fungerande svensk inventeringsdemo i det nya v2-projektet. Leverera kod och verifierbara resultat. Arbeta självständigt genom etapp 1 och stanna där. Svara på svenska.

## 1. Kontrollera mål och underlag

Kontrollera arbetskatalog, Git-rot, remotes, status och befintliga instruktioner. Arbetsmålet är den separata v2-katalogen med startpaketet. Om målet är Tobias-Lindblom/StorageViewr, en kopia av v1 eller en orelaterad kodbas, gör inga ändringar där. Ange vad som saknas för att hitta rätt v2-mål. Kör inga kommandon som kan nollställa användarens arbete.

Läs AGENTS.md samt docs/PRODUCT.md, docs/DESIGN.md, docs/ARCHITECTURE.md, docs/ROADMAP.md och docs/PARITY.md. Öppna särskilt bilder 01, 02 och 08 i docs/design/mobil/ och 01 och 08 i docs/design/dator/. Använd hylloggan i docs/design/logotyp/ även där en äldre skiss visar en kub. Om en bild saknas, följ designtexten och redovisa skillnaden. Om enbart denna prompt finns i ett tydligt nytt v2-mål, använd specifikationen nedan och dokumentera antagandena.

V1 är läsreferens vid behov, låst till https://github.com/Tobias-Lindblom/StorageViewr/tree/0ffae80e20ad1ec29fb84f89de44e9c85b5de96a. Ingen ändring i v1, inga produktionsdata, inga externa utskick, ingen publicering och ingen verklig migrering. V1-åtkomst krävs inte för denna demo.

Beskriv först kort ditt genomförande och hur du tänker bevisa att flödet fungerar. Fortsätt direkt med implementationen. Fråga bara om ett faktiskt hinder eller ett beslut med stora konsekvenser.

## 2. Bygg den minsta kompletta arbetsgången

Använd befintlig kompatibel v2-grund om den finns. I tomt projekt, välj stabila kompatibla versioner av Next.js App Router, React, TypeScript strict, npm och aktiv Node LTS. Skapa låsfil och versionsangivelse. Kontrollera ramverkets dokumentation för vald version. Skydda startpaketet om en generator kräver tom katalog. Kopiera endast nödvändiga filer från en tillfällig katalog. Sätt upp lint, typkontroll, enhetstester, Playwright, byggkommando och CI för dessa kontroller.

Håll sidor tunna. Lägg räkningsregler i src/modules/inventory, små delade kontroller i src/components/ui och temavärden i src/design-system. Isolera testdata och simulerade svar bakom ett litet utbytbart gränssnitt. Undvik tomma moduler och orelaterade beroenden.

Gör en tydligt märkt demo med fiktiva uppgifter. Den ska fungera lokalt utan externa tjänster, nycklar eller databas. Erbjud ett separat sätt att starta som testpersonalen respektive testadministratören, exempelvis separata demoadresser. En testidentitet är inte inloggning. Håll demovägar avstängda utanför uttryckligt demoläge. Testa detta även i byggd app. Beskriv hur läget aktiveras lokalt.

### A. Administratör på dator och telefon

Översikt med vald lagerkontext, pågående inventering, framsteg och arbetslägena Administration och Lagerarbete. Använd mörkblå sidomeny på dator och profilval på mobil. Visa ekonomiska exempel enbart för administratör i administrationsvyn. Växla till samma arbetsyta som personalen och tillbaka. Behåll företag, lager, tema och bekräftade framsteg. Byt aldrig den faktiska rollen vid lägesbyte.

### B. Personal i lagret

Visa Mitt arbete, Huvudlagret, Zon A, 12 av 20 platser klara och en tydlig huvudknapp för att verifiera nästa plats. Erbjud manuell platskod. En riktig kamera väntar till senare. Vid fel kod visas ett begripligt fel och användaren kan försöka igen. Visa inga produktfält förrän platsen är verifierad. Personal ska sakna växling till administration, och personalens svar, siddata och klientkod ska vara fria från ekonomiska exempeldata. Testa direktlänk och dataanrop i samma personalidentitet.

### C. Räkna och gå vidare

Använd A-01-03 som första verifierbara plats. Visa Sexkantsbult M8-40, Mutter M8-01 och Bricka BR-08 med bilder och tomma antalsfält. Visa aktuell artikelprogress, numerisk inmatning, Nästa oräknade och en aktiv bekräftelse av hela platsen. Tillåt 0. Avvisa tomt fält, negativa tal, decimaler och osäkra heltal. Använd provvärdena 24, 0 och 12.

Bevara demoanknutet utkast vid stängd vy och sidomladdning i samma flik. Bind till testidentitet, företag, inventering, plats och version. Rensa efter kvitto eller avslutad testsession. Förklara begränsningarna. Vid otillgänglig lokal lagring ska inmatning fungera med tydlig varning. Visa utkast, pågående sparning, okänt resultat och demobekräftelse som separata tillstånd.

Spara med ett stabilt operations-id och förväntad revision i testadaptern. Vid bekräftat demokvitto ska 12 av 20 bli 13 av 20, exakt en gång. Visa Plats sparad och föreslå A-01-04. Nästa plats ska faktiskt gå att verifiera och räkna, utan föregående platsens värden. Lagersaldo ska vara oförändrat. Använd en gemensam modell för räknade platser, progress och kvitton. Undvik hårdkodade övergångar mellan statiska skärmar.

### D. Visuell kvalitet

Följ vit eller mörkblå grund, marinblå rubriker, djupgrön primärknapp i ljust tema och mintgrön med mörk text i mörkt tema. Standard är Följ systemet. Stöd manuellt Ljust och Mörkt och spara valet. Återanvänd samma komponenter i båda lägen. Ha tydlig fokusmarkering, fältetiketter, felmeddelanden med tillgänglig återkoppling och minst 44 px stora tryckytor. Bygg endast navigation som leder till fungerande delar. Återge aldrig en hel skärmdump som gränssnitt.

## 3. Bevisa funktionerna

Skriv körbara tester med isolerade fiktiva uppgifter och ett definierat sätt att återställa demon. Följande ska kunna visas utan externa tjänster.

1. Personal kan varken aktivera administration i sin session eller få ekonomiska data från sina vyer. Administratör kan växla två gånger med bevarat arbete.
2. Fel platskod blockerar. Korrekt kod öppnar rätt produkter. Två ifyllda antal inklusive noll ger 2 av 3, aldrig en färdig plats. En omladdning återställer rätt utkast.
3. Dubbeltryck ger ett kvitto och en enda ökning. Simulera tappat svar efter registrering. Visa inte framgång förrän kvittot har verifierats. Kontrollera samma operation utan en ny skrivning.
4. Simulera föråldrad revision. Utkastet finns kvar, användaren får en tydlig väg till ny kontroll, tidigare resultat skrivs inte över. Ett sent svar från förra platsen får inte skriva över nästa plats.
5. Testa systemtema, manuellt temabyte och tangentbord. Kontrollera 390 × 844 och 1440 × 1000 i båda fasta teman, 320 px bredd samt förstoring. Inga dolda obligatoriska knappar eller horisontell sidskroll. Kör automatiserad tillgänglighetskontroll och beskriv vad som behöver manuell verifiering.

## 4. Leverera och stanna

Kör den dokumenterade rena installationen och samtliga relevanta kontroller inklusive produktionsbygge. Lämna README med exakta startkommandon, lokala demoadresser, provdata, återställning och felsimulering. Uppdatera UX01 och relevanta delbevis för IN01 och IN02 i docs/PARITY.md om filen finns. Markera inte serverkrav som färdiga på grund av simulering. Spara representativa skärmbilder i båda teman och ge länkar till dem.

Avsluta med vad som fungerar, kända brister, ändrade filer, testkommandon och resultat samt en kort manuell provtur. Om en kontroll misslyckas, undersök, åtgärda och kör om. Redovisa exakt vad som återstår om miljön stoppar ett test. Säg aldrig att demon är produktionsklar.

Lämna en rekommendation om nästa beslut men implementera inte etapp 2. Inför ingen verklig autentisering, ny databas, kameraintegration, signering, generell offlinekö eller fullständig administration i denna körning.

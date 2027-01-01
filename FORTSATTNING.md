# Startpunkt efter 2C.2 · lokal prövning i etapp 2D

2D gäller lokal serververifiering mot ett fiktivt V2-konto. Om kod och testbevis redan finns i arbetskopian, granska dem mot prompten och behåll det som är verifierat. [Självständig V2](docs/decisions/0004-sjalvstandig-v2.md) · [Credentials](docs/decisions/0003-inloggning-med-e-post-och-losenord.md) · [ID01](docs/FEATURES.md#id01) · [ID02](docs/FEATURES.md#id02) · [Testbevis för 2D](docs/PARITY.md#etapp-2d--inloggning-mot-befintligt-konto)

## Kopierbar prompt för 2D

> Arbeta enbart i StorageViewrV2. Läs AGENTS.md, teknikbeslut 0002–0004 och ID01 och ID02 i docs/FEATURES.md samt deras testbevis i docs/PARITY.md. Kontrollera aktuell kod och bevara andras arbete. Leverera eller verifiera en isolerad lokal prövning av Auth.js Credentials med e-post och ett nytt Argon2id-hashat lösenord för en fiktiv, i förväg skapad intern V2-användare.
>
> Bevara 2C:s sessionskedja. Läs kontots generation i samma underlag som hashen. Prova okänt eller inaktivt konto, återkallelse och lösenordsbyte medan verifieringen är pausad samt olika rättigheter i två företag och nekad åtkomst i ett tredje. Använd V2:s egna testkonton och lokala replika. Avgränsa V1-hashar, kontolänkar och konverteringar samt publik inloggning, registrering, återställning, e-posttjänst och utrullning från prövningen. Kör `npm run hooks:status` och `npm run verify`, redovisa faktiska resultat och stanna efter 2D.

## Senare avgränsning efter granskad 2D

Besluta vem som får tilldela en verifierad inloggningsadress till ett befintligt V2-konto. Efter beslut kan serverflödet prövas lokalt med fiktiva uppgifter, inklusive upptagen adress, otillåten tilldelning och återanvänt verifieringsbevis. Publik aktivering och kontoåterställning är egna uppdrag.

## Mall för senare uppdrag

> Genomför enbart [etapp och arbetsuppgift] i v2. Läs AGENTS.md, gällande beslut, docs/ROADMAP.md och kraven [ID]. Utgå från nuvarande kod och verifiera beroenden. Bygg [synligt flöde] med [kontrollfall] och bevara [tidigare beteende]. Ta inte med [senare funktion]. Kör relevanta kontroller, redovisa bevis och uppdatera matrisen. Avsluta med en provtur och kvarstående risker. Utför inga driftändringar.

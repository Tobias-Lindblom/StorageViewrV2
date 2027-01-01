# Efter 2E · pilotansökan och godkännande i 2F

2E dokumenterar pilotbeslutet och prövar första tilldelning av verifierad e-postadress till ett befintligt V2-konto med simulerad identifiering och inkorgskontroll. 2D:s Auth.js Credentials och 2C:s sessionskedja används vid efterföljande inloggning. Pilotflöde, verklig adressverifiering och publik kontoaktivering ligger före pilotstart. [Pilotbeslut 0005](docs/decisions/0005-pilotgodkannande-och-forsta-inloggningsadress.md) · [ID01](docs/FEATURES.md#id01) · [START01](docs/FEATURES.md#start01) · [Testbevis för 2E](docs/PARITY.md#etapp-2e--lokal-tilldelning)

## Föreslagen avgränsning för 2F

> Utgå från beslut 0005 och avgränsa en lokal prövning av pilotansökan och pilotansvarigs godkännande. Beskriv hur pilotansvarig får sin uppgift, hur godkännandet binds till rätt person och hur väntande, avslagen, godkänd och återkallad ansökan hanteras. Visa med fiktiva data att ansökan och godkännande i sig lämnar kontots inloggningsuppgifter och företagsmedlemskap orörda. Lägg själva företagsstarten, utskick och publik aktivering i senare uppdrag.

## Mall för senare uppdrag

> Genomför enbart [etapp och arbetsuppgift] i v2. Läs AGENTS.md, gällande beslut, docs/ROADMAP.md och kraven [ID]. Utgå från nuvarande kod och verifiera beroenden. Bygg [synligt flöde] med [kontrollfall] och bevara [tidigare beteende]. Ta inte med [senare funktion]. Kör relevanta kontroller, redovisa bevis och uppdatera matrisen. Avsluta med en provtur och kvarstående risker. Utför inga driftändringar.

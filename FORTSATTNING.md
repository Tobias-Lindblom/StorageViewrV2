# Nästa körning i Codex · förslag för etapp 2D

Använd efter granskad etapp 2C.1. Huvudprojektet kan knyta en verifierad Auth.js-session till aktuellt medlemskap via MongoDB. Kör `npm run verify` efter implementation och kontrollera den lokala pre-push-hooken med `npm run hooks:status`. [Teknikbeslut om identitet](docs/decisions/0001-databas-identitet-drift.md) · [Teknikbeslut om verifiering](docs/decisions/0002-lokal-verifiering-och-distribution.md) · [Testbevis för 2C](docs/PARITY.md#etapp-2c--serverns-sessionskedja)

> Läs AGENTS.md, docs/ARCHITECTURE.md, docs/ROADMAP.md, docs/PARITY.md och gällande teknikbeslut. Ta fram ett underlag för ordinarie inloggningsmetod och hur verifierad identitet kopplas till ett befintligt konto. Efter metodbeslut, prova den avgränsade serverkopplingen lokalt med fiktiva konton. Visa att okänt eller inaktivt konto nekas och att sessionsgenerationen fångas vid verifiering. Planera inloggningsgränssnitt, inbjudningar, kontomigrering och driftstart i separata uppdrag.

## Mall för senare uppdrag

> Genomför enbart [etapp och arbetsuppgift] i v2. Läs AGENTS.md, gällande beslut, docs/ROADMAP.md och kraven [ID]. Utgå från nuvarande kod och verifiera beroenden. Bygg [synligt flöde] med [kontrollfall] och bevara [tidigare beteende]. Ta inte med [senare funktion]. Kör relevanta kontroller, redovisa bevis och uppdatera matrisen. Avsluta med en provtur och kvarstående risker. Utför inga driftändringar.

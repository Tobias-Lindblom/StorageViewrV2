# Nästa körning i Codex · förslag för etapp 2C

Använd efter granskad etapp 2B. Huvudprojektets databasgrund kan slå upp aktuellt medlemskap för en betrodd aktör. Auth.js är valt för framtida autentisering. [Teknikbeslut](docs/decisions/0001-databas-identitet-drift.md) · [Testbevis för 2B](docs/PARITY.md#etapp-2b--databasgrund-i-huvudprojektet)

> Läs AGENTS.md, docs/ARCHITECTURE.md, docs/ROADMAP.md, docs/PARITY.md och gällande teknikbeslut. Avgränsa arbetet till serverns sessionsgräns. Använd tester med lokala fiktiva konton för att koppla ett verifierat Auth.js-anrop till användarens interna id och det aktuella företagsmedlemskapet. Prova saknad, utgången och återkallad session samt förlorat medlemskap efter verifierad session. Verifiera att democookie och klientens roll aldrig ger åtkomst. Bevara demon och använd 2B:s lokala databastester. Ta fram separata uppdrag för inloggningsgränssnitt, inbjudan, kontomigrering och driftstart.

## Mall för senare uppdrag

> Genomför enbart [etapp och arbetsuppgift] i v2. Läs AGENTS.md, gällande beslut, docs/ROADMAP.md och kraven [ID]. Utgå från nuvarande kod och verifiera beroenden. Bygg [synligt flöde] med [kontrollfall] och bevara [tidigare beteende]. Ta inte med [senare funktion]. Kör relevanta kontroller, redovisa bevis och uppdatera matrisen. Avsluta med en provtur och kvarstående risker. Utför inga driftändringar.

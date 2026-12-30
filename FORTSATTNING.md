# Nästa körning i Codex

Använd efter granskad etapp 1. Den här prompten avser ett beslutsunderlag och en avgränsad teknisk prövning.

> Läs AGENTS.md, docs/ROADMAP.md, docs/ARCHITECTURE.md, docs/PARITY.md och faktisk kod, diff och teststatus i v2. Kontrollera först att föregående leverans uppfyller sina kriterier. Redovisa avvikelser och rätta blockerande regressionsfel inom v2 innan du bygger vidare. Arbeta bara med besluten inför etapp 2. Jämför PostgreSQL och MongoDB för företagsisolering, samtidiga flyttar, unika operationskvitton, rapportering, driftkostnad och migrering från v1. Beskriv transaktionsgränser och illustrera hur en avbruten flytt återställs. Pröva med syntetiska data där det är möjligt utan externa konton. Värdera även etablerade alternativ för sessionshantering. Skilj på uppmätt resultat och antaganden. Skriv ett kort beslutsförslag med rekommendation, alternativ, risk och återgång i docs/decisions/. Lämna produktionsdata och v1 orörda. Installera ingen beständig databas och gör inga leverantörsåtaganden. Redovisa vilket beslut som behövs innan nästa implementation.

## Mall för senare uppdrag

> Genomför enbart [etapp och arbetsuppgift] i v2. Läs AGENTS.md, gällande beslut, docs/ROADMAP.md och kraven [ID]. Utgå från nuvarande kod och verifiera beroenden. Bygg [synligt flöde] med [kontrollfall] och bevara [tidigare beteende]. Ta inte med [senare funktion]. Kör relevanta kontroller, redovisa bevis och uppdatera matrisen. Avsluta med en provtur och kvarstående risker. Utför inga driftändringar.

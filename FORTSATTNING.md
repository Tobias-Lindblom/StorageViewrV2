# Nästa körning i Codex · etapp 2B

Använd efter granskad etapp 2A. MongoDB, Mongoose, Auth.js och Vercel är valda. Beslut, kvarstående frågor och testbevis finns i [teknikbeslutet](docs/decisions/0001-databas-identitet-drift.md) och [funktionsmatrisen](docs/PARITY.md#etapp-2a--isolerad-teknisk-prövning).

> Läs AGENTS.md, docs/ARCHITECTURE.md, docs/ROADMAP.md, docs/PARITY.md och gällande teknikbeslut. Kontrollera aktuell kod, diff och lokal teststatus. Bygg enbart databasgrunden för User, Organization och Membership i v2. Lägg Mongoose-åtkomst på servern, förbered en repeterbar indexändring och verifiera det unika indexet för företag och användare. Prova aktivt medlemskap och åtkomst över företagsgränser på en isolerad lokal MongoDB-replika. Kontrollera demon från ren installation och testa nytt databasflöde separat. Redovisa uppmätta resultat och övriga förutsättningar i funktionsmatrisen. Inloggningsgränssnitt, verklig migrering och driftstart kommer i egna uppdrag.

## Mall för senare uppdrag

> Genomför enbart [etapp och arbetsuppgift] i v2. Läs AGENTS.md, gällande beslut, docs/ROADMAP.md och kraven [ID]. Utgå från nuvarande kod och verifiera beroenden. Bygg [synligt flöde] med [kontrollfall] och bevara [tidigare beteende]. Ta inte med [senare funktion]. Kör relevanta kontroller, redovisa bevis och uppdatera matrisen. Avsluta med en provtur och kvarstående risker. Utför inga driftändringar.

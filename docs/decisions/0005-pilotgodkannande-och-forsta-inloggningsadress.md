# Pilotgodkännande och första inloggningsadress

**2027-01-01 · Beslutat av produktägaren i etapp 2E.**

## Produktbeslut för piloten

Pilotansvarig godkänner personen som har ansökt om pilot. Den godkända personen verifierar sin identitet och skapar själv ett V2-företag. V2 skapar företaget och personens medlemskap som första Administratör i just det företaget. Samma atomiska operation förbrukar godkännandet. Det ger rätt till ett företag en gång. Personen använder ett befintligt V2-konto eller aktiverar senare ett nytt. Pilotansvarigs uppgift är att godkänna piloten. Kontoinnehavaren väljer själv lösenord och administratörsmedlemskapet följer av den lyckade företagsstarten.

V2 prövar tre rättigheter var för sig. Verifierad adress gäller användning av adressen på rätt konto. Giltigt personbundet pilotgodkännande gäller företagsstart. Aktivt medlemskap gäller arbete i ett företag. En ansökan, vanlig inloggning, personalinbjudan eller tom databas ger ingen rätt att starta företag.

Pilotansvarig är en uppgift i pilotprocessen. De två företagsrollerna är Personal och Administratör, med separat arbetsläge. En person som är Personal i A kan godkännas för att skapa B och bli Administratör där, medan medlemskapet i A ligger kvar. Administratören kan bjuda in kollegor till sitt företag. En giltig inbjudan är tillräcklig för att gå med utan en egen pilotansökan.

Planerade acceptansprov omfattar fel person, vidarebefordrad länk, väntande, avslagen, återkallad och använd ansökan samt förnyat utskick. Samtidigt dubbeltryck och tappat svar ska lämna exakt ett företag, ett första administratörsmedlemskap och ett förbrukat godkännande. [ID01](../FEATURES.md#id01) · [START01](../FEATURES.md#start01)

## Tekniskt val i den lokala prövningen i 2E

Endast V2:s betrodda identitetstjänst utför en första adresstilldelning för ett identifierat, befintligt aktivt konto. Provkoden simulerar att personen har identifierats och har genomfört inkorgskontroll. Den registrerar digestvärdena för en separat serverkontext och ett engångsbevis. Båda värdena binds till rätt konto, normaliserad adress, generation, verifieringstid och ändamål. Företagsroll och pilotgodkännande ger ingen rätt att knyta en adress till ett konto.

Ordinarie serverkod kontrollerar underlaget, hashar lösenordet med Argon2id och förbrukar beviset atomärt med tilldelningen i MongoDB. Tilldelningen höjer kontots generation en gång. Nästa inloggning går genom befintlig Auth.js Credentials och läser aktuellt medlemskap på skyddade anrop. Pilotansökan, godkännande och företagsstart hör till kommande implementation. [Kontots inloggningsmetod](0003-inloggning-med-e-post-och-losenord.md) · [Serverns tilldelningsflöde](../ARCHITECTURE.md#första-tilldelningen-av-inloggningsadress)

## Återstående beslut inför drift

Fastställ hur pilotansvariga utses och får sitt uppdrag, hur godkännandet binds till rätt persons identitet, hur verifiering och utskick sker samt hur utgångna godkännanden hanteras. Kontrollerna för säkerhetskopiering, återläsning, åtkomst till historik, brytpunkt och återgång ligger kvar inför drift. [Ansvar före drift enligt beslut 0004](0004-sjalvstandig-v2.md#ansvar-före-drift)

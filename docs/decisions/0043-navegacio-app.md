# ADR-0043: Navegació de l'app en quatre pestanyes amb una feina cadascuna, unes regles comunes i un sol nom per concepte

**Estat:** Acceptada · **Data:** 2026-11-30, revisada el 2026-12-01 amb el redisseny · TG-313 (troballa 28)

## Context

Les proves d'usabilitat del Sprint 2 van deixar sis troballes repetides sobre com es passa d'un lloc a un altre de l'app (2, 21, 22, 24, 25 i 26), i una de general (28): R3, R4 i R5 no entenien per a què serveix cada pantalla ni com anar d'una funcionalitat a una altra. R3 no va poder acabar la tasca.

L'estudi és a [`docs/navegacio.md`](../navegacio.md). Hi surten aquests problemes:

- El mapa és un mode d'Explora i no un lloc.
- Les coses de l'usuari (plans, favorits) són al Perfil, barrejades amb el compte i els ajustos, i s'obren sense la barra inferior.
- Hi ha quatre botons d'enrere diferents, i la barra apareix i desapareix sense cap criteri.
- La fitxa d'un punt i el pla perden la nit i el fenomen des d'on s'hi arriba.
- Tocar el mapa té dos significats.
- Un mateix concepte té noms diferents segons la pantalla.

A més, el Sprint 3 hi afegeix deu entrades noves.

Ja hi ha tasques per a parts del problema: la TG-278 (Mapa a la barra i Alertes dins del Perfil), la TG-297 (plans des d'Explora), la TG-305 (punts i llocs al mapa) i la TG-296 (favorit a la fitxa). Aquest ADR les ordena en una sola estructura perquè no s'encavalquin.

## Decisió

1. **Quatre pestanyes, cadascuna amb una sola feina**, dita al subtítol de la pantalla:
   - **Explora:** on i quan anar.
   - **Mapa:** els punts, els teus miradors i qualsevol lloc.
   - **Calendari:** què passa al cel.
   - **Perfil:** el que has desat i el teu compte.

   El Perfil es divideix en dos grups. «El que has desat» té Els meus plans, Alertes, Els meus favorits, Els meus miradors i Observacions i trofeus. «Compte i preferències» té Dades del compte, Idioma, Mode nit, Tutorial i Tanca la sessió. Cada fila obre una pantalla amb la barra inferior. A la implementació (TG-314) aquestes pantalles són a la pila arrel amb la barra pròpia (`StackTabBar`), no en una pila del Perfil, perquè també s'hi arriba des d'altres pestanyes (per exemple, les alertes des de la campana d'Explora).
2. **Regles de navegació comunes:**
   - Un sol `BackButton`, que diu on torna («‹ Resultats», «‹ Perfil») i torna a la pestanya si no hi ha historial.
   - La barra inferior hi és a totes les pantalles de consulta, també a la fitxa d'un punt i a la d'un pla, amb la pestanya d'on es ve marcada. Només desapareix a les tasques: formularis, vista AR, primer cop i inici de sessió.
   - Consultar entra per la dreta i es torna amb l'enrere. Una tasca puja des de baix, es tanca amb ✕ i s'acaba amb un botó.
   - Capçalera de segon nivell amb l'enrere i un sol títol, el mateix que el del botó que l'obre.
   - Res només amb un gest: arrossegar un full o tocar el mapa tenen sempre un botó o una pista al costat.
   - Cap atzucac.
   - El context (nit, hora, fenomen) passa a la pantalla següent.
   - Tocar el mapa només consulta el lloc.
   - No surt res que encara no funcioni.
3. **Un nom per concepte**, el del vocabulari de `docs/navegacio.md`:
   - **punt** és el del catàleg, **lloc** és qualsevol altre, **favorit** és un punt que has marcat amb el cor i **mirador** és un lloc que has desat tu amb un nom (HU51). Fins al 08/12 «mirador» també volia dir «favorit»: es van separar perquè els miradors són els que afegeix l'usuari;
   - **fenomen** substitueix «esdeveniment» a la interfície;
   - **Apunta al cel** és la vista AR;
   - **Dades del compte** substitueix «El meu perfil».
4. **Cada funcionalitat nova del Sprint 3 entra pel lloc de la taula de `docs/navegacio.md`.** Si n'hi ha una que no hi cap, es parla abans de decidir-ho.

L'implementen la TG-278 i la TG-314 (estructura i marc), la TG-315 (fluxos i vocabulari) i les tasques de cada funcionalitat, i ho mesura la prova amb usuaris de la TG-283.

S'hi van considerar quatre alternatives:

- **Ajuntar Explora i Mapa en una sola pantalla**, amb el formulari com a full sobre el mapa. És la més simple per a l'usuari, però canvia les pantalles de la HU47, la HU51 i la HU52 mentre s'estan fent, a dues setmanes de la release. Queda per després.
- **Cinc pestanyes (Explora, Mapa, Calendari, Alertes, Perfil).** Les alertes costarien un toc menys, però amb el text gran les etiquetes ja es tallen amb quatre (`docs/testing-ui-inventari.md`), i les alertes es fan servir menys que el mapa.
- **Només el tutorial (HU49).** Les proves ja ho van descartar: el tutorial complementa les millores de la interfície, però no les substitueix (troballa 24).
- **La barra inferior a les fitxes amb rutes compartides** entre pestanyes (`(explora,mapa,…)/punt/[id]`). Obliga a canviar les adreces de totes les pestanyes. No cal: la barra és pròpia (ADR-0037), i les fitxes de la pila arrel la poden pintar amb la pestanya d'origen marcada. Al principi es va descartar la barra a les fitxes, però els tests de guerrilla van tornar a dir que el que més costa és saber on ets (01/12), i el redisseny (`docs/redisseny/`) l'hi posa.

## Conseqüències

- Les alertes deixen de ser una pestanya. Es creen des d'Explora amb «Crea una alerta» (TG-278, 2 tocs) o des de la fitxa d'una pluja d'estels (TG-317), i es gestionen al Perfil → Alertes. A canvi, el mapa, que es fa servir més, té una pestanya.
- El tutorial (TG-299 a TG-301) es fa quan la navegació ja és la definitiva: comença el 10/12.
- Les pantalles noves s'han de revisar contra la taula i el vocabulari. Les PR que afegeixen una entrada ho han de dir.
- Els tests de navegació i de presentació de les pantalles que canvien de pila (plans, miradors, dades del compte) s'han d'actualitzar.
- Es comprova a la TG-283: les mateixes sis accions, comptant tocs i ajudes, amb els objectius de `docs/navegacio.md`.

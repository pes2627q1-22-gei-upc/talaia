# Fonts dels noms de les constel·lacions

## Catasterismes

Els textos de 21 fitxes provenen de l'[Anexo:Catasterismos de Viquipèdia en castellà](https://es.wikipedia.org/wiki/Anexo:Catasterismos), amb autoria dels seus col·laboradors. Són adaptacions en castellà i traduccions al català i a l'anglès, revisades per Víctor. L'article identifica Eratòstenes i Higí com a fonts antigues; la font consultada directament és Viquipèdia. Els textos s'atribueixen amb enllaç a la font, als autors i a la llicència [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), i amb indicació de l'adaptació o traducció. La mateixa atribució acompanya cada text a l'API.

Aquest inventari documenta les dades bàsiques de `constellacions.json` (TG-208), consultades l'1 de desembre de 2026. El catàleg inclou les 88 constel·lacions reconegudes per la UAI; la inclusió no implica que siguin visibles des de Catalunya.

## Identificadors i noms llatins

- [Unió Astronòmica Internacional — The Constellations](https://www.iau.org/IAU/Astronomy-FAQs/Constellations.aspx): llista de noms llatins i abreviatures oficials. La UAI no atribueix un punt central oficial a cada constel·lació.
- [TG-209, centres generats a la PR #203](https://github.com/pes2627q1-22-gei-upc/talaia/blob/a542b400eeff6052f1fbd7bec9bf505a8835c9d0/packages/index/src/centresConstellacions.ts): contrast dels codis i noms llatins amb el fitxer que fa servir el càlcul de visibilitat. Els 88 codis coincideixen exactament amb la UAI, incloses majúscules i minúscules; els noms llatins també coincideixen. La PR és oberta i cal repetir el contrast amb la versió final.

## Noms en català, castellà i anglès

- **Català:** [Viquipèdia, «Constel·lació», revisió 38636974](https://ca.wikipedia.org/w/index.php?title=Constel%C2%B7laci%C3%B3&oldid=38636974), llista «Les 88 constel·lacions modernes». La correspondència amb els codis s'ha contrastat amb la [Gran Enciclopèdia Catalana](https://www.enciclopedia.cat/gran-enciclopedia-catalana/constellacio-2), usada com a referència de comprovació, no com a font amb una llicència oberta atribuïda. En tres casos s'ha mantingut el nom de Viquipèdia: `Aps` Au del Paradís, `Cep` Cefeu i `Tuc` Tucà.
- **Castellà i anglès:** [Wikipedia en alemany, llista multilingüe, revisió 271672806](https://de.wikipedia.org/w/index.php?title=Liste_der_Sternbilder_in_verschiedenen_Sprachen&oldid=271672806), columnes «Spanisch» i «Englisch», associades pel codi UAI. S'ha triat una denominació de les que proporciona cada cel·la, no totes les variants. Per `UMa`, s'ha escollit *Great Bear*, perquè *Big Dipper* designa una figura dins l'Óssa Major; per `UMi`, *Little Bear* i *Osa Menor*.

Els articles de Wikimedia declaren habitualment la llicència [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) i els [termes d'ús de Wikimedia](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use) expliquen l'atribució i la reutilització. La taula conté noms breus seleccionats i associats a codis, no textos editorials. Si se'n distribueix contingut reutilitzat o adaptat, conservar l'atribució i l'enllaç a la llicència i indicar els canvis que corresponguin; verificar les condicions aplicables al material concret. La font de contrast de l'Enciclopèdia té condicions pròpies que no s'han verificat com a llicència oberta.

## Límits

El catàleg no conté posicions. Les denominacions poden tenir variants legítimes; l'elecció és revisable. Els catasterismes han estat adaptats amb assistència d'IA i revisats per Víctor; la resta d'entrades no té text editorial.


## Figures de la llista

Les 88 figures s'han adaptat de les coordenades de [d3-celestial, Olaf Frohn](https://github.com/ofrohn/d3-celestial/blob/master/data/constellations.lines.json), sota llicència BSD-3; s'han projectat, escalat i estilitzat. El text complet de la llicència acompanya l'app. L'autor ha confirmat que les set figures inicialment exceptuades tenen la mateixa font.

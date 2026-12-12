# Sprint 3 — 30/11/2026 → 18/12/2026

**Objectiu:** Completar el volum funcional (registre d'observacions, constel·lacions, vista del cel, aportacions de la comunitat amb moderació, comparar punts, trofeus i l'índex per fenomen al mapa), deixar els RNF complerts, publicar la release final i fer la presentació tècnica del 16/12.

**Compromís:** 203 story points en 23 històries (22 d'usuari + la tècnica [TEC]) · 84 tasques · 216 h estimades (a 12/12, amb la HU53 del 09/12 i el hotfix 0.2.2). La HU47, la HU51 i la [TEC] tenen més hores que punts (19/14, 15/10 i 70/67) per les tasques afegides el 07–08/12 (TG-319–323 i TG-325), a les quals no es van actualitzar els punts. Sprint master: **Martina** (intercanviat amb el Hugo, que porta el Sprint 2).

**Criteri d'estimació:** 1 story point = 1 hora. Els story points d'una història són la suma de les hores estimades de les seves tasques.

Fites: les tasques comencen el 28/11 · planning 30/11 · *no hi ha classe 07/12* · fi del desenvolupament 12/12 · testing 13–15/12 · release 1.0.0 15/12 · retrospectiva i presentació tècnica final 16/12 · lliurament final 18/12. La Martina i el Mohamed no tenen tasques del 3 al 6/12.

**Canvi d'abast (30/11, a la planning):** el professor ens demana que prioritzem avançar el producte per sobre de quadrar les hores. S'hi afegeixen 47 SP sense treure'n a ningú: les correccions de les proves d'usabilitat del Sprint 2 (troballes 16 i 19–23, a la [TEC]), la HU49 (tutorial per a usuaris nous, troballa 24; complementa les millores d'interfície, no les substitueix) la HU50 (xat d'un pla) i, a partir de proves de l'app de la Martina, la HU51 (miradors personals) la HU52 (previsió i explicació de l'índex d'un lloc qualsevol) i la revisió de la navegació de l'app (troballa 28 de les proves d'usabilitat, ADR-0043, TG-313–315). Abans del canvi hi havia 136 SP, 18 històries en total (inclosa la tècnica [TEC]) i 54 tasques.

Font de veritat: [taulell de Taiga](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/taskboard/sprint-3-357). Si aquest fitxer i Taiga no coincideixen, mana Taiga.

## HU03 · Comparar punts d'observació segons l'índex de visibilitat · [TG-32](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/32)
Èpica E01 · Recomanacions d'observació · **4 SP**  
*Com a usuari, vull comparar diversos punts pel seu índex, de manera que triï el millor lloc.*

**Criteris d'acceptació**
- [ ] L'usuari pot triar entre 2 i 4 punts i veure'n l'índex per hores en una mateixa vista.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-196 | Endpoint per comparar punts: l'índex per hores de diversos punts | Hugo | 28/11 | 01/12 | 1 |
| TG-197 | Seleccionar punts i vista comparativa | Vinyet | 02/12 | 04/12 | 3 |

## HU47 · Veure al mapa l'índex del fenomen que vull observar · [TG-270](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/270)
Èpica E01 · Recomanacions d'observació · **14 SP**  
*Com a usuari, vull triar el fenomen que vull observar en obrir el mapa, de manera que l'índex de cada punt correspongui a aquell fenomen.*

**Criteris d'acceptació**
- [ ] A la pestanya Mapa, un selector permet triar el fenomen i l'índex dels punts es calcula per a aquell fenomen (sense fenomen, el mapa mostra les condicions, TG-319).
- [ ] L'índex de cada fenomen segueix la fórmula nova, que es defineix al començament del sprint.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-272 | Càlcul de l'índex per fenomen (es desglossa quan es defineixi la fórmula) | Hugo | 28/11 | 04/12 | 8 |
| TG-273 | GET /punts amb l'índex del fenomen triat | Mohamed | 07/12 | 08/12 | 3 |
| TG-274 | Desplegable per triar el fenomen a «Mostra el mapa» (ara, un xip de la pestanya Mapa) | Mohamed | 09/12 | 11/12 | 3 |
| TG-319 | Marcadors del mapa per núvols sense fenomen triat, sense l'avís de dia | Mohamed | 09/12 | 10/12 | 2 |
| TG-320 | Targeta del punt al mapa amb les condicions en cercles | Victor | 09/12 | 11/12 | 3 |

## HU42 · Gestionar el calendari de fenòmens astronòmics · [TG-55](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/55)
Èpica E11 · Administració i moderació · **5 SP**  
*Com a administrador, vull afegir i corregir fenòmens del calendari, de manera que la informació sigui completa.*

**Criteris d'acceptació**
- [ ] L'administrador pot afegir, corregir i eliminar fenòmens del calendari des de la web d'administració.
- [ ] Els canvis es veuen a l'app i al servei per a Aprop.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-198 | Endpoints d'administració dels fenòmens del calendari | Victor | 28/11 | 01/12 | 2 |
| TG-199 | Pantalla del calendari de fenòmens a la web d'administració | Victor | 02/12 | 04/12 | 3 |

## HU21 · Registrar una observació amb valoració, notes i fotografies privades · [TG-48](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/48)
Èpica E06 · Registre personal d'observacions · **9 SP**  
*Com a usuari, vull guardar una observació amb valoració, notes i fotos, de manera que tingui un diari de les meves sortides.*

**Criteris d'acceptació**
- [ ] L'usuari pot registrar una observació d'un punt amb data, valoració (1–5), notes i fins a 5 fotos.
- [ ] Les fotos es desen en un bucket privat: només les veu qui les ha pujat.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-200 | Model de registres d'observació i endpoints, amb les fotos en un bucket privat de Supabase Storage | Mohamed | 28/11 | 01/12 | 4 |
| TG-202 | Tests dels endpoints de registres i dels permisos de Storage | Mohamed | 02/12 | 02/12 | 1 |
| TG-201 | Pantalla «Valoració privada» (mockup 12): valoració, notes i fotos (càmera o galeria) | Vinyet | 03/12 | 08/12 | 4 |

## HU22 · Consultar l'historial d'observacions · [TG-49](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/49)
Èpica E06 · Registre personal d'observacions · **2 SP**  
*Com a usuari, vull veure el meu historial, de manera que recordi les observacions passades.*

**Criteris d'acceptació**
- [ ] L'historial llista les observacions de l'usuari per data, amb la valoració i una miniatura.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-203 | Historial d'observacions | Vinyet | 09/12 | 11/12 | 2 |

## HU23 · Modificar una observació registrada · [TG-50](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/50)
Èpica E06 · Registre personal d'observacions · **2 SP**  
*Com a usuari, vull editar una observació, de manera que corregeixi o completi la informació.*

**Criteris d'acceptació**
- [ ] Es poden editar la valoració, les notes i les fotos d'una observació.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-204 | Modificar una observació (PATCH i edició) | Mohamed | 09/12 | 10/12 | 2 |

## HU24 · Eliminar una observació registrada · [TG-51](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/51)
Èpica E06 · Registre personal d'observacions · **1 SP**  
*Com a usuari, vull eliminar una observació, de manera que controli les meves dades.*

**Criteris d'acceptació**
- [ ] Es pot eliminar una observació, amb confirmació, i se n'esborren també les fotos.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-205 | Eliminar una observació i les seves fotos | Mohamed | 10/12 | 11/12 | 1 |

## HU44 · Aconseguir trofeus per les observacions registrades · [TG-119](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/119)
Èpica E06 · Registre personal d'observacions · **10 SP**  
*Com a usuari, vull guanyar trofeus pel que observo (primera observació, nits diferents, fenòmens i punts diferents), de manera que em motivi a sortir a observar més sovint.*

**Criteris d'acceptació**
- [ ] En registrar una observació, s'atorguen una sola vegada els trofeus les regles dels quals es compleixen.
- [ ] El perfil mostra els trofeus aconseguits i els que falten, amb la condició de cadascun.
- [ ] En guanyar un trofeu, l'app ho avisa.
- [ ] Els trofeus són privats: no hi ha rànquing entre usuaris.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-206 | Model de trofeus i regles d'atorgament en registrar una observació | Victor | 02/12 | 04/12 | 3 |
| TG-275 | Més trofeus i insígnies (gamificació) | Victor | 07/12 | 09/12 | 4 |
| TG-207 | Trofeus al perfil i avís en guanyar-ne un | Victor | 09/12 | 11/12 | 3 |

## HU32 · Consultar les constel·lacions visibles aquesta nit · [TG-60](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/60)
Èpica E09 · Constel·lacions i mitologia · **10 SP**  
*Com a usuari, vull veure quines constel·lacions són visibles, de manera que sàpiga què puc buscar al cel.*

**Criteris d'acceptació**
- [ ] Es mostren les constel·lacions visibles aquesta nit des de la ubicació de l'usuari, amb l'hora en què són més altes.
- [ ] El contingut és en ca/es/en i surt de fonts obertes citades (sense IA).

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-208 | Catàleg de constel·lacions visibles des de Catalunya, amb mite i curiositats en ca/es/en (fonts obertes, sense IA) | Victor | 28/11 | 02/12 | 4 |
| TG-209 | Constel·lacions visibles aquesta nit (Astronomy Engine) i endpoint | Hugo | 28/11 | 02/12 | 3 |
| TG-210 | Pantalla de constel·lacions (mockup 15) | Vinyet | 07/12 | 10/12 | 3 |

## HU33 · Consultar la fitxa d'una constel·lació amb el mite i les curiositats · [TG-61](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/61)
Èpica E09 · Constel·lacions i mitologia · **2 SP**  
*Com a usuari, vull llegir la fitxa d'una constel·lació, de manera que aprengui el mite i les curiositats.*

**Criteris d'acceptació**
- [ ] La fitxa d'una constel·lació mostra el mite, les curiositats i quan es veu millor.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-211 | Fitxa de la constel·lació (mockup 16) | Martina | 07/12 | 10/12 | 2 |

## HU34 · Cercar els millors punts per observar una constel·lació · [TG-62](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/62)
Èpica E09 · Constel·lacions i mitologia · **3 SP**  
*Com a usuari, vull obtenir els millors punts per a una constel·lació, de manera que la pugui observar en bones condicions.*

**Criteris d'acceptació**
- [ ] Des de la fitxa d'una constel·lació, «On veure-la» obre el rànquing de punts per a aquella constel·lació.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-212 | Recomanacions per a una constel·lació (alçada sobre l'horitzó com a factor) | Hugo | 03/12 | 04/12 | 2 |
| TG-213 | Botó «On veure-la» a la fitxa de la constel·lació | Mohamed | 10/12 | 11/12 | 1 |

## HU46 · Saber on mirar amb la vista del cel en realitat augmentada · [TG-242](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/242)
Èpica E03 · Calendari de fenòmens astronòmics · **14 SP**  
*Com a usuari, vull apuntar el mòbil al cel i veure-hi on és cada fenomen i constel·lació, de manera que sàpiga exactament cap on he de mirar.*

**Criteris d'acceptació**
- [ ] Apuntant el mòbil al cel, la vista mostra sobre la càmera la Lluna, els planetes, el radiant de les pluges d'estels i les constel·lacions visibles, amb el seu nom.
- [ ] Si l'objectiu triat és fora de la pantalla, una fletxa indica cap on girar-se.
- [ ] Després de calibrar, l'error de posició és inferior a 10° (es comprova amb la Lluna o un planeta brillant).
- [ ] Funciona a Expo Go (iOS i Android), sense ARKit ni ARCore, i fa servir el mode nit.
- [ ] Sense permís de càmera, es mostra el mateix cel sobre fons negre.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-243 | ADR de la vista AR a Expo Go: expo-camera, sensors i Skia, sense ARKit ni ARCore | Joan | 28/11 | 30/11 | 1 |
| TG-244 | Orientació del mòbil: azimut i alçada on apunta la càmera (DeviceMotion i rumb), amb filtre i calibratge manual | Hugo | 07/12 | 09/12 | 4 |
| TG-245 | Posició al cel dels objectius (Lluna, planetes, radiants i constel·lacions) amb Astronomy Engine a l'app | Hugo | 07/12 | 09/12 | 3 |
| TG-246 | Vista AR: càmera amb la superposició (Skia) i fletxa cap a l'objectiu quan és fora de la pantalla | Joan | 09/12 | 11/12 | 4 |
| TG-248 | Tests de la conversió de coordenades (alçada i azimut a posició a la pantalla) | Hugo | 10/12 | 11/12 | 1 |
| TG-247 | Botó «On mirar» des de la fitxa de l'esdeveniment i de la constel·lació cap a la vista AR | Mohamed | 11/12 | 12/12 | 1 |

## HU28 · Proposar un nou punt d'observació · [TG-56](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/56)
Èpica E08 · Aportacions de la comunitat · **5 SP**  
*Com a usuari, vull proposar un punt nou perquè el revisin, de manera que la comunitat pugui descobrir-lo.*

**Criteris d'acceptació**
- [ ] L'usuari pot proposar un punt des del mapa amb nom, ubicació i descripció, i ha de ser dins de Catalunya.
- [ ] El punt queda pendent i no surt a l'app fins que un moderador l'aprova.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-214 | Proposar un punt: endpoint amb estat pendent i validació que és dins de Catalunya | Mohamed | 28/11 | 29/11 | 2 |
| TG-215 | Formulari per proposar un punt des del mapa | Mohamed | 01/12 | 02/12 | 3 |

## HU30 · Compartir fotografies associades a un punt d'observació · [TG-58](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/58)
Èpica E08 · Aportacions de la comunitat · **4 SP**  
*Com a usuari, vull pujar fotos d'un punt, de manera que altres vegin què s'hi pot fotografiar.*

**Criteris d'acceptació**
- [ ] Des de la fitxa d'un punt, l'usuari pot pujar fotos, que queden pendents de moderació.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-216 | Pujar fotos a un punt (Storage privat amb URL signades, pendents de moderació) | Martina | 30/11 | 02/12 | 2 |
| TG-217 | Afegir fotos des de la fitxa del punt | Martina | 08/12 | 08/12 | 2 |

## HU31 · Consultar les fotografies d'un punt d'observació · [TG-59](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/59)
Èpica E08 · Aportacions de la comunitat · **3 SP**  
*Com a usuari, vull veure les fotografies aprovades d'un punt, de manera que conegui què s'hi pot fotografiar.*

**Criteris d'acceptació**
- [ ] La fitxa del punt mostra una galeria amb les fotos aprovades.
- [ ] Les valoracions de les observacions (la nit) són privades (decisió de producte): aquí només hi ha fotos. La puntuació del lloc, una mitjana agregada, és de la HU53.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-218 | Endpoint de les fotos aprovades d'un punt | Martina | 07/12 | 07/12 | 1 |
| TG-219 | Galeria de fotos aprovades a la fitxa del punt | Martina | 07/12 | 10/12 | 2 |

## HU40 · Moderar el contingut aportat pels usuaris · [TG-53](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/53)
Èpica E11 · Administració i moderació · **5 SP**  
*Com a moderador, vull revisar els punts proposats i les fotografies aportades pels usuaris, de manera que només es publiqui contingut adequat.*

**Criteris d'acceptació**
- [ ] La web d'administració té una cua amb els punts proposats i les fotos pendents.
- [ ] El moderador els pot aprovar o rebutjar, i només el contingut aprovat surt a l'app.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-220 | Endpoints de moderació: aprovar o rebutjar punts proposats i fotos | Mohamed | 30/11 | 01/12 | 2 |
| TG-221 | Cua de moderació a la web d'administració | Victor | 09/12 | 11/12 | 3 |

## HU48 · Saber, en crear una alerta, si ja es compleix · [TG-271](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/271)
Èpica E05 · Alertes personalitzades · **5 SP**  
*Com a usuari, vull saber en crear una alerta si ja hi ha punts que la compleixen, de manera que no hagi d'esperar l'avís.*

**Criteris d'acceptació**
- [ ] En desar una alerta, l'app diu quants punts compleixen ja les condicions, o que encara no n'hi ha cap.
- [ ] (Opcional) Si ja es compleix, la notificació arriba al moment.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-276 | En crear una alerta, mostrar quants punts ja la compleixen | Martina | 01/12 | 02/12 | 2 |
| TG-277 | (Opcional) Enviar la notificació en crear l'alerta si ja es compleix | Mohamed | 11/12 | 12/12 | 3 |

## HU49 · Fer un tutorial guiat la primera vegada que obro l'app · [TG-293](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/293)
Èpica E10 · Compte i perfil d'usuari · **6 SP**  
*Com a usuari nou, vull un tutorial curt la primera vegada que obro l'app, de manera que sàpiga on és cada cosa i què vol dir l'índex de visibilitat.*

**Criteris d'acceptació**
- [ ] La primera vegada que s'obre l'app (amb sessió) surt un tour guiat pas a pas: mapa, índex de visibilitat, Explora, calendari, plans i alertes.
- [ ] Es pot saltar en qualsevol moment i no torna a sortir.
- [ ] Es pot tornar a veure des de Perfil.
- [ ] Funciona a Expo Go (sense mòduls natius nous) i en ca/es/en.

Origen: proves d'usabilitat del Sprint 2, troballes 21, 22 i 24 (resposta 3).

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-299 | Guió del tutorial: passos, textos (ca/es/en) i on apunta cada pas | Joan | 10/12 | 10/12 | 1 |
| TG-300 | Tour guiat la primera vegada, amb «Salta» i «Torna a veure el tutorial» a Perfil | Joan | 11/12 | 12/12 | 4 |
| TG-301 | Tests del tutorial (ViewModel i que no torna a sortir) | Joan | 14/12 | 14/12 | 1 |

## HU50 · Xatejar amb els participants d'un pla · [TG-294](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/294)
Èpica E04 · Plans personals d'observació · **11 SP**  
*Com a usuari, vull convidar altres persones a un pla i xatejar-hi, de manera que puguem organitzar la sortida junts.*

**Criteris d'acceptació**
- [ ] El creador d'un pla en pot compartir un codi d'invitació; qui el té s'hi uneix i veu el pla i els participants.
- [ ] Els participants d'un pla poden enviar i llegir missatges; es guarda l'historial.
- [ ] La pantalla del xat es refresca sola cada pocs segons (sense temps real ni notificacions).
- [ ] Només els participants veuen el pla i el xat; un compte bloquejat no hi pot escriure.

Versió senzilla: consultes periòdiques a l'API, no temps real (ADR a la TG-302). Cobreix el criteri «Xat amb històric» de la graella d'aspectes transversals.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-302 | ADR, BD i API del xat d'un pla: participants, codi d'invitació i missatges (GET/POST) | Joan | 04/12 | 07/12 | 4 |
| TG-303 | App: compartir el codi d'un pla, unir-s'hi i veure'n els participants | Joan | 08/12 | 09/12 | 3 |
| TG-304 | App: pantalla del xat d'un pla amb l'historial i refresc periòdic | Joan | 10/12 | 12/12 | 4 |

## HU51 · Desar miradors personals al mapa · [TG-306](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/306)
Èpica E07 · Punts favorits · **10 SP**  
*Com a usuari, vull desar com a mirador personal un lloc on he calculat l'índex, de manera que el tingui sempre al mapa.*

**Criteris d'acceptació**
- [ ] Al full de «Calcula l'índex aquí», «Desa com a mirador» demana un nom i el desa; és privat (només el veu qui l'ha creat).
- [ ] Els miradors personals surten sempre al mapa amb una icona pròpia. Els favorits també hi surten amb un cor; quan es mostra un rànquing de recomanacions, només hi surten els favorits que en formen part.
- [ ] A Perfil, «Els meus miradors» llista només els miradors personals; es poden reanomenar, esborrar i obrir al mapa amb retorn a la llista. Els punts favorits tenen una llista separada.
- [ ] Un mirador personal no passa per moderació ni surt a ningú més (proposar-lo a la comunitat és la HU28).

El canvi del criteri dels favorits de la TG-337 s'ha comunicat al grup.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-309 | Taula de miradors personals i endpoints /perfil/miradors (crear, llistar, reanomenar, esborrar) | Hugo | 06/12 | 07/12 | 3 |
| TG-311 | «Desa com a mirador» amb nom, i miradors personals i favorits al mapa | Mohamed | 08/12 | 10/12 | 4 |
| TG-312 | «Els meus miradors» a Perfil: llista de miradors personals, reanomenar, esborrar i obrir al mapa | Vinyet | 11/12 | 12/12 | 3 |
| TG-321 | Registres d'observació en miradors personals: BD i API | Hugo | 08/12 | 09/12 | 3 |
| TG-322 | Selector de lloc de l'observació amb els miradors personals | Vinyet | 10/12 | 11/12 | 2 |

## HU52 · Veure la previsió i l'explicació de l'índex d'un lloc qualsevol · [TG-307](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/307)
Èpica E01 · Recomanacions d'observació · **5 SP**  
*Com a usuari, quan calculo l'índex en un lloc del mapa, vull veure'n la previsió de les pròximes hores i l'explicació, de manera que el pugui valorar igual que un mirador del catàleg.*

**Criteris d'acceptació**
- [ ] El full del lloc mostra l'índex hora a hora de la nit i de les següents (fins a 48 h), com la fitxa d'un punt.
- [ ] En triar una hora es veu el desglossament dels factors (núvols, Sol, foscor, Lluna, humitat) i l'explicació de l'índex.
- [ ] No mostra descripció ni dades del punt, perquè el lloc no en té.
- [ ] Una sola consulta a l'API per a totes les hores, respectant la memòria cau i els límits de `/visibilitat`.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-308 | GET /visibilitat amb ?hores=: previsió de diverses hores en una sola consulta | Hugo | 05/12 | 05/12 | 2 |
| TG-310 | Full del lloc consultat amb la previsió per hores i el desglossament de l'índex | Joan | 07/12 | 08/12 | 3 |

## HU53 · Valorar un punt d'observació i veure'n la puntuació general · [TG-327](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/327)
Èpica E06 · Registre personal d'observacions · **6 SP**  
*Com a usuari, vull veure la puntuació general d'un punt d'observació (accés, aparcament, foscor de l'entorn) i poder-lo valorar quan hi registro una observació, de manera que pugui triar un bon lloc a més d'una bona nit.*

**Criteris d'acceptació**
- [ ] En registrar una observació en un punt del catàleg, a més de la valoració de la nit, puc valorar el lloc d'1 a 5 estrelles (opcional). Amb un mirador personal no surt.
- [ ] La fitxa del punt mostra la mitjana i el nombre de valoracions («★ 4,3 · 12 valoracions») o «Encara sense valoracions».
- [ ] La valoració de la nit (`valoracio`) no canvia i no compta per a la puntuació del lloc.
- [ ] Textos en ca, es i en; la puntuació es llegeix bé amb VoiceOver i TalkBack.

Petició del professor (09/12). La valoració que ja teníem és de la nit, no del lloc, i fer-ne la mitjana barrejaria les dues coses. Per això el lloc es valora a part, dins del mateix registre: no cal cap taula, pantalla ni endpoint nou, i només valora el lloc qui hi ha anat. Es va descartar una valoració independent a la fitxa (taula nova i més feina a 5 dies del final). Fora d'abast: editar la valoració, ressenyes de text, ordenar les recomanacions per puntuació i treure els repetits d'un mateix usuari.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-328 | Valoració del lloc a les observacions i mitjana a la fitxa (API) | Hugo | 10/12 | 11/12 | 3 |
| TG-329 | Valorar el lloc en registrar una observació i puntuació a la fitxa (app) | Martina | 11/12 | 12/12 | 3 |

## [TEC] Release final i qualitat (Sprint 3) · [TG-120](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/120)
Història tècnica (sense èpica de producte) · **67 SP** (53 fins a l'01/12)  
Història tècnica del Sprint 3: release final (app i prod), dades de demo, RNF complerts, informe de proves, test guerrilla, traductor del contingut extern, navegació nova, correccions de les proves d'usabilitat del Sprint 2 (troballes 16, 19–23 i 28, full «Troballes i decisions» del Drive) i testing final de cada membre.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-278 | Navegació: «Mapa» al menú inferior i Alertes dins del Perfil | Martina | 28/11 | 01/12 | 3 |
| TG-295 | Fitxa sense índex per a la data consultada: «No disponible» en lloc de les dades d'ara | Vinyet | 01/12 | 02/12 | 2 |
| TG-298 | Índex llegible: etiqueta, escala /100 i puntuació de l'hora consultada | Martina | 01/12 | 02/12 | 2 |
| TG-296 | Botó de favorit més gran o fix a la capçalera de la fitxa | Vinyet | 02/12 | 03/12 | 1 |
| TG-305 | Selecció manual al mapa més clara: diferenciar els punts existents de consultar un lloc qualsevol | Vinyet | 03/12 | 04/12 | 2 |
| TG-313 | Estudi de navegabilitat i proposta de la nova estructura de l'app (ADR-0043) | Joan | 01/12 | 02/12 | 2 |
| TG-314 | Marc de navegació únic: un sol botó enrere amb retorn segur, capçaleres iguals i la barra inferior a les llistes del Perfil | Joan | 03/12 | 04/12 | 4 |
| TG-315 | Fluxos sense atzucacs i vocabulari únic: el context passa a la fitxa i al pla, sortides després de desar, i punt/lloc/mirador a ca/es/en | Joan | 05/12 | 07/12 | 4 |
| TG-316 | Explora en una sola pregunta: «Què vols veure?», el millor lloc d'aquesta nit i «Ajusta la cerca» (redisseny 05A, 06 i 07B) | Martina | 07/12 | 08/12 | 5 |
| TG-317 | Calendari en llista i fitxa del fenomen amb «On veure-ho» i «Apunta al cel» (redisseny 16 i 17) | Vinyet | 04/12 | 08/12 | 3 |
| TG-318 | Alertes que s'entenen: cada alerta en una frase i la nova alerta com una frase amb buits (redisseny 20 i 21A) | Martina | 07/12 | 09/12 | 3 |
| TG-297 | Accés a «Els meus plans» des d'Explora | Vinyet | 09/12 | 10/12 | 1 |
| TG-279 | ADR del traductor del contingut extern (Mobilicat) | Victor | 30/11 | 01/12 | 1 |
| TG-280 | Traductor del contingut extern amb memòria cau i tests | Victor | 03/12 | 06/12 | 5 |
| TG-323 | Rutes: avisos de Mobilicat amb el codi d'efecte traduït (el backend, dins de la TG-280) | Vinyet | 10/12 | 11/12 | 2 |
| TG-281 | Retornar a Aprop una ubicació recomanada per als esdeveniments propers | Victor | 07/12 | 11/12 | 2 |
| TG-282 | Contrast WCAG AA a la web d'administració | Victor | 10/12 | 12/12 | 2 |
| TG-325 | Hotfix 0.2.2: aplicar la migració de l'índex per fenomen i fer compatible el worker de `stable` (issue de Taiga TG-324) | Martina | 08/12 | 08/12 | 1 |
| TG-224 | Mesurar els RNF i corregir els que no es compleixin | Hugo | 10/12 | 14/12 | 3 |
| TG-223 | Dades de demo precarregades (seed) per a la presentació | Victor | 11/12 | 14/12 | 1 |
| TG-283 | Formulari del test guerrilla del Sprint 3 | Vinyet | 11/12 | 14/12 | 2 |
| TG-284 | Testing final de la seva part i de regressió (Vinyet) | Vinyet | 13/12 | 15/12 | 2 |
| TG-285 | Testing final de la seva part i de regressió (Martina) | Martina | 13/12 | 15/12 | 2 |
| TG-286 | Testing final de la seva part i de regressió (Hugo) | Hugo | 13/12 | 15/12 | 3 |
| TG-287 | Testing final de la seva part i de regressió (Mohamed) | Mohamed | 13/12 | 15/12 | 3 |
| TG-288 | Testing final de la seva part i de regressió (Victor) | Victor | 13/12 | 15/12 | 3 |
| TG-289 | Testing final de la seva part i de regressió (Joan) | Joan | 13/12 | 15/12 | 1 |
| TG-222 | Release final: build de l'app amb EAS i desplegament a prod | Mohamed | 14/12 | 15/12 | 3 |
| TG-225 | Informe final de proves i cobertura | Vinyet | 14/12 | 15/12 | 2 |

### TG-305 · Ajust de l'especificació

Acord amb la sprint master: al mapa, «Llista» queda agrupada amb «Llegenda» a baix a l'esquerra. El control d'informació queda a la dreta i, quan s'obre, el text apareix per damunt dels controls. «Llegenda» es pot plegar.

En tocar un punt del catàleg, s'obre directament la fitxa, tal com permet l'especificació. En tocar un altre lloc, l'agulla amb anell discontinu i la targeta «Lloc triat» el distingeixen del catàleg. La targeta provisional `SpotCard` va passar a ser el full de la TG-310 (#249, fusionada el 09/12). Els tres criteris funcionals de la TG-305 es mantenen.

Vinyet ha verificat el flux a Expo Go en un iPhone 14 amb iOS 27.2.1.

## [GES] Gestió i cerimònies del Sprint 3 · [TG-121](https://tree.taiga.io/project/mohamed-dari-pes_22_c_talaia/us/121)
Fora del sprint backlog (sense story points, no compta al burndown). Les hores es registren a la PRT.

| Ref | Tasca | Responsable | Inici | Límit | h |
|---|---|---|---|---|---|
| TG-228 | Sprint Planning (30/11) i lliurament de planning_3.pdf | Martina | 30/11 | 30/11 | 2 |
| TG-229 | Daily scrums a classe i seguiment del taulell | Martina | 30/11 | 16/12 | 2 |
| TG-236 | Presentació final i demo (16/12): diapositives, guió de la demo i assaig | Martina | 09/12 | 16/12 | 5 |
| TG-290 | Presentació final i demo (16/12): diapositives, guió de la demo i assaig | Hugo | 09/12 | 16/12 | 5 |
| TG-291 | Presentació final i demo (16/12): diapositives, guió de la demo i assaig | Mohamed | 09/12 | 16/12 | 5 |
| TG-232 | Managerial report de l'entrega final | Martina | 14/12 | 18/12 | 2 |
| TG-230 | Release 1.0.0 (stable → prod) | Martina | 15/12 | 15/12 | 1 |
| TG-235 | Informació de la release final: com executar l'app | Mohamed | 15/12 | 18/12 | 2 |
| TG-231 | Retrospective Meeting (16/12) i lliurament de report_3.pdf | Martina | 16/12 | 18/12 | 2 |
| TG-234 | Revisió final de la memòria | Hugo | 16/12 | 18/12 | 2 |

## Repartiment d'hores

Backlog del sprint i gestió [GES], per persona, i la PRT acumulada al 27/11. El repartiment busca que tothom acabi el curs amb una dedicació semblant (115–120 h comptant les reunions): qui en portava més (Joan) en té menys en aquest sprint i qui en portava menys (Victor, Mohamed), més. La presentació final (TG-236, TG-290 i TG-291) la fan la Martina, el Hugo i el Mohamed: el Victor al final no la fa (07/12), s'esborra la TG-292 i les seves 4 h es reparteixen entre els tres (de 4 h a 5 h cadascú). Amb el canvi d'abast del 30/11 no es treuen hores a ningú: qui en tenia menys (Joan, Vinyet) n'afegeix, i les HU51 i HU52 es reparteixen per qui coneix el codi (el Hugo va fer `/visibilitat` i els favorits; el Joan, la pantalla de tocar el mapa; el Mohamed, el formulari per proposar un punt des del mapa).

| Persona | Backlog | [GES] | Sprint 3 | PRT al 27/11 |
|---|---|---|---|---|
| Victor | 39 | — | 39 | 69,35 |
| Mohamed | 38 | 7 | 45 | 74,05 |
| Hugo | 39 | 7 | 46 | 78,6 |
| Martina | 30 | 14 | 44 | 82,3 |
| Vinyet | 34 | — | 34 | 94,6 |
| Joan | 36 | — | 36 | 108,05 |

**Canvis del 07/12** (acordats per WhatsApp): sense fenomen triat, el mapa mostra les condicions en lloc de la puntuació (TG-319 i TG-320, amb la TG-273 i la TG-274); es poden registrar observacions en miradors personals (TG-321 i TG-322); les rutes mostren els avisos de Mobilicat (TG-323); «Registra l'observació» surt de la fitxa del punt i passa a l'historial («Afegeix una observació», TG-201 i TG-203) i a un pla passat; i el Victor no fa la presentació (TG-292 esborrada). Hi entren 12 h noves i se'n treuen 4 de presentació. A la taula, la TG-316 i la TG-318 ja hi compten (5 h i 3 h).

**Canvi del 08/12:** el hotfix 0.2.2 (TG-325, 1 h; issue de Taiga TG-324), perquè la migració de l'índex per fenomen trencava `snapshot` contra la base de dades del núvol. **Release excepcional 0.3.0 (10/12):** el servei d'esdeveniments per a Aprop (TG-281) havia d'arribar a producció abans del final del sprint, i es va publicar fora del calendari (`release/0.3.0`, #266; etiqueta `v0.3.0`). La release final del curs continua sent la 1.0.0 (15/12).

**Canvi del 09/12** (petició del professor): la HU53, valorar el lloc d'un punt d'observació (TG-328, Hugo, i TG-329, Martina; 6 h). La Martina ja tenia gairebé tot el desenvolupament acabat i el Hugo s'hi va oferir.

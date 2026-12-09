# ADR-0040: Vista del cel en realitat augmentada a Expo Go, amb `expo-camera`, sensors i Skia, sense ARKit ni ARCore

**Estat:** Proposada · **Data:** 2026-11-30 · TG-243 (HU46)

## Context

La HU46 demana una vista per saber on mirar. Amb el mòbil apuntant al cel, s'hi han de veure, sobre la càmera i amb el seu nom, la Lluna, els planetes, el radiant de les pluges d'estels i les constel·lacions visibles. Els criteris d'acceptació són aquests:

- si l'objectiu triat és fora de la pantalla, una fletxa indica cap on girar-se;
- després de calibrar, l'error de posició és de menys de 10°;
- funciona a Expo Go, a iOS i a Android, sense ARKit ni ARCore, i fa servir el mode nit (ADR-0032);
- sense permís de càmera, es mostra el mateix cel sobre fons negre.

Tot el que es dibuixa és molt lluny. La vista només ha de saber cap on apunta la càmera (azimut, alçada i inclinació del mòbil) i quin camp de visió té. El que aporten ARKit i ARCore, que és seguir el mòbil per l'espai i detectar plans, aquí no serveix de res. Les llibreries que els fan servir (ViroReact, o `expo-three` amb AR) són codi natiu: Expo Go no les porta, i l'ADR-0014 demana provar tota l'app amb Expo Go.

L'Expo Go de l'SDK 58 porta tot el que cal: `expo-camera` (~58.0.12), `expo-sensors` (~58.0.4, amb `DeviceMotion`), `expo-location` (amb `watchHeadingAsync`), `@shopify/react-native-skia` 2.14 i Reanimated 4. A més, `astronomy-engine` ja és al monorepo (`@talaia/index` i el worker).

## Decisió

La vista té quatre peces, i cadascuna és una tasca de la HU46:

1. **Orientació del mòbil (TG-244).**
   - `DeviceMotion` d'`expo-sensors` dona la rotació del mòbil, d'on surten l'alçada i la inclinació de la càmera del darrere.
   - El rumb de `watchHeadingAsync` d'`expo-location` dona l'azimut respecte del nord real. El nord real necessita el permís de localització. Sense, `trueHeading` és `-1`, i es fa servir el nord magnètic.
   - Les lectures passen per un filtre de suavitzat. Un calibratge manual (centrar la Lluna o un planeta brillant i confirmar-ho) en desa la correcció d'azimut i d'alçada mentre la vista és oberta.
   - Les subscripcions als sensors només viuen mentre la pantalla té el focus i l'app és en primer pla.
2. **Posició al cel dels objectius (TG-245).** `astronomy-engine` calcula a l'app l'azimut i l'alçada de la Lluna, dels planetes, dels radiants i de les constel·lacions per a la ubicació i l'hora de l'usuari, i els recalcula cada pocs segons. La ubicació és la del mòbil o la del punt del pla, i no surt del mòbil.
3. **Projecció a la pantalla (TG-248).** Una funció pura passa d'alçada i azimut d'un objecte, i de l'orientació i el camp de visió de la càmera, a una posició a la pantalla, amb una projecció rectilínia. Si l'objectiu queda fora, en surt l'angle de la fletxa. Viu al model, sense React, i té tests.
4. **Vista (TG-246).**
   - Al fons hi ha `CameraView` d'`expo-camera` amb la càmera del darrere, només per veure-hi. No es fan fotos ni es desa cap imatge.
   - El permís de càmera es demana en obrir la vista, amb una explicació. Sense permís, el fons és negre i la resta funciona igual.
   - Al damunt hi ha un `Canvas` de Skia amb els objectes, els noms i la fletxa, dibuixats amb els tokens del tema.
   - En mode nit, la superposició fa servir la paleta vermella, i la imatge de la càmera queda sota una capa negra semitransparent, perquè no es pot tenyir com el mapa.

S'hi van considerar quatre alternatives:

- **ARKit i ARCore (ViroReact, `expo-three`):** necessiten un *development build* i no funcionen a Expo Go, que és el que demana el criteri d'acceptació. A més, el que fan de més no ens cal.
- **`react-native-vision-camera` amb *frame processors*:** tampoc no és a Expo Go, i no cal analitzar la imatge.
- **Una DOM component amb `DeviceOrientationEvent` i `getUserMedia`, com el mapa (ADR-0015):** dins d'un WebView, l'accés a la càmera i a l'orientació depèn de permisos del navegador que varien entre iOS i Android. Les APIs natives d'Expo són més previsibles i donen el rumb real.
- **Només els sensors, sense càmera:** és el que es fa quan no hi ha permís, però sense la imatge real no es compleix el primer criteri.

## Conseqüències

- La vista funciona a Expo Go a iOS i a Android sense cap mòdul natiu nou que no porti Expo Go. `apps/mobile` hi afegeix `expo-camera` i `expo-sensors` amb `npx expo install`, a les versions de l'SDK 58.
- **Precisió.** La posa el magnetòmetre, que es desvia a prop de metall i dins d'edificis. Per això hi ha el calibratge manual, i el criteri dels 10° es comprova al mòbil amb la Lluna o un planeta. Si el sistema diu que la precisió del rumb és baixa, la vista demana moure el mòbil fent un vuit.
- **Camp de visió.** Expo no el dona. Es fa servir un valor per plataforma, i el calibratge també el pot corregir.
- **Bateria.** La càmera i els sensors només funcionen amb la vista oberta.
- **Privadesa.** La càmera no envia ni desa res, i la ubicació no surt del mòbil.
- **Proves.**
  - La projecció, el filtre i la tria de la fletxa es proven amb Jest.
  - La vista es prova amb els sensors i la càmera simulats.
  - El criteri dels 10° i el comportament real dels sensors es comproven al mòbil: el simulador d'iOS no té càmera ni magnetòmetre.

## Implementació (TG-246, 09/12)

- **Ruta:** `/apunta-al-cel`, una tasca que puja des de baix (ADR-0043), amb `objectiu` = la clau de l'objecte (`moon`, `jupiter`, el codi IAU `Ori`). Per a un radiant, l'id de l'esdeveniment, `ra` i `dec` (J2000, en graus) i `nom`. És el que fa servir la TG-247.
- **La superposició és de vistes de React Native, no de Skia.** Són una vintena d'etiquetes, i amb vistes es llegeixen amb VoiceOver, segueixen el text ampliat i fan servir els tokens i les fonts de l'app sense carregar-les a Skia. Si mai calgués dibuixar molts més objectes, el `Canvas` hi cabria igual.
- **Projecció:** `projectToScreen` (`features/arView/model/skyProjection.ts`), rectilínia, amb el `roll` de la TG-244. El camp de visió vertical és de 66° a iOS i de 62° a Android (`VERTICAL_FOV_DEG`), amb la imatge omplint la pantalla. És una aproximació: el calibratge corregeix l'azimut i l'alçada, però no el camp de visió.
- **Calibratge:** «Calibra» fa servir l'objectiu, si és sobre l'horitzó, i si no, la Lluna.
- **Constel·lacions:** les visibles d'aquesta nit (`GET /constellacions/visibles`, TG-209), amb el nom en l'idioma de l'app.


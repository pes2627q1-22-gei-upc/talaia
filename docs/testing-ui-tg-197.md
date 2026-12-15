# Proves de presentació de la TG-197

## Comprovacions fetes

| Comprovació | Entorn i resultat |
| --- | --- |
| Accés des del mapa, cerca, selecció de 2 a 4 punts, estat buit, edició, error i reintent | Jest i React Native Testing Library. La suite del mapa, la comparació i els idiomes passa 40 proves. |
| Comparació amb dades del catàleg | L'API configurada retorna 200 per a 2 i 4 punts publicats. En totes dues consultes retorna 25 hores i un valor o un buit per punt i hora. El test de la pantalla diferencia explícitament zero de la manca de previsió. |
| Llista i taula en una versió anterior | Pixel 9 emulat, Android 15 (API 35), Expo Go 58.0.6, anglès i text al 100 %. Pantalla aïllada amb dades de l'API. Després s'ha redissenyat la taula. |
| Desplegables i mode nit | La Vinyet indica que els ha provat en un iPhone 14 amb iOS 27.2.1. Les captures s'afegiran a la PR. |

La taula actual reparteix les columnes entre els punts sense desplaçament horitzontal.
Queda pendent documentar les captures i verificar la versió actual amb quatre punts,
noms llargs, text ampliat, teclat obert i els altres idiomes.

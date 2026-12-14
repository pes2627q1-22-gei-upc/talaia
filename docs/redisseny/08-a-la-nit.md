# 08 · A la nit: registrar i Apunta al cel

**Pantalles:**
- 23 Registra l'observació: [captura](pantalles/23-registra-l-observacio.jpg), node `120:2525`
- 24 Apunta al cel: [captura](pantalles/24-apunta-al-cel.jpg), node `120:2594`
- 25 Mode nit: [captura](pantalles/25-mode-nit.jpg), node `128:2864`

Les dues són tasques: pugen des de baix, no tenen la barra inferior i es tanquen amb ✕ (TG-314).

## TG-201

**Qui:** Vinyet · **Quan:** fins al 08/12 · **Història:** HU21 (mockup 12 de la Inception)

Es registra en deu segons. Té:
- el títol «Registra l'observació» i la ✕;
- «Com ha anat?» i el pla o el punt amb la nit;
- les estrelles (de 1 a 5), cadascuna amb una zona de tacte de 44 i amb el valor que llegeix el lector de pantalla;
- «Què has vist?», amb xips de selecció múltiple;
- la nota opcional («Una nota per a tu (opcional)») i les fotos de la HU21;
- «Només ho veus tu.»;
- «Desa l'observació» (principal).

S'hi entra des de la fitxa del punt, des de l'historial d'observacions («Afegeix una observació», canvi del 07/12) i des d'un pla acabat (l'edició en mode lectura). L'entrada des de la fitxa del pla durant la franja (TG-303) no s'ha fet. En desar, si s'ha guanyat un trofeu (TG-207), surt la celebració. Si no, torna on era.

## TG-246 i TG-247

**Qui:** Joan (la vista) i Mohamed (on s'hi entra) · **Quan:** fins al 12/12 · ADR-0040

- La vista es diu **«Apunta al cel»** a tota la interfície; no «On mirar».
- A dalt, la ✕ i una càpsula amb l'objectiu i on mirar: «Mira cap a l'est, a uns 45° d'alçada».
- A baix, una targeta:
  - quan l'objectiu és a la pantalla, «Ja el tens davant» (en `ras`);
  - quan no hi és, la fletxa i «Gira't cap a {{direcció}}»;
  - el botó «Calibra» i la frase «Si les etiquetes no quadren, centra la Lluna i toca «Calibra».».
- El mode nit funciona com diu l'ADR-0040.
- Les entrades són les de la TG-247 ([06-calendari.md](06-calendari.md#tg-247)).

## Mode nit (25)

No és cap tasca. Si la pantalla fa servir el tema, surt sola. Comprova la teva pantalla en mode nit abans de la PR (`docs/design-system.md`, apartat «Mode nit»).

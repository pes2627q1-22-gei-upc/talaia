import { svgIcon } from '../svgIcon';

// L'app no porta els tipus de Node: només el que fa servir aquest test.
declare const __dirname: string;
const { readdirSync, readFileSync, statSync } = jest.requireActual<{
  readdirSync(path: string): string[];
  readFileSync(path: string, encoding: 'utf8'): string;
  statSync(path: string): { isDirectory(): boolean };
}>('fs');
const { join } = jest.requireActual<{ join(...paths: string[]): string }>('path');

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M7 7L17 17"/></svg>';

/** Tots els fitxers de codi de l'app, sense els tests. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('svgIcon', () => {
  it("fa una data: URI en base64, l'única que expo-image llegeix a Android", () => {
    const { uri } = svgIcon(`\n  ${SVG}\n`);
    expect(uri.startsWith('data:image/svg+xml;base64,')).toBe(true);
    expect(atob(uri.slice(uri.indexOf(',') + 1))).toBe(SVG);
  });

  it('accepta text de fora del Latin-1, codificat en UTF-8', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><title>Cel ras · l’hora</title></svg>';
    const { uri } = svgIcon(svg);
    const binary = atob(uri.slice(uri.indexOf(',') + 1));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    expect(new TextDecoder().decode(bytes)).toBe(svg);
  });

  it("cap icona de l'app no fa servir una data: URI d'SVG sense base64", () => {
    // A Android no es pinten (#326): s'han de fer amb `svgIcon` o un fitxer `.svg`.
    const offenders = sourceFiles(join(__dirname, '../../..')).filter((file) =>
      /data:image\/svg\+xml(;utf8|;charset=[\w-]+)?,/.test(readFileSync(file, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });
});

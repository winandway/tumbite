import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-MERCHANT-SIN-DORMIDOS (14 dic 2026, rechazo 5.6 de Apple a Divoox Merchant) — todos los países.
 * La tarjeta regalo del comercio no viaja en la app de iPhone: Inicio y Más la piden SOLO por
 * `RegaloComercio`, y la versión de iPhone (`RegaloComercio.ios.tsx`) no dibuja nada ni importa la
 * tarjeta. Android y la web la siguen mostrando. Nada se decide por cuenta ni por el servidor.
 */
const leer = (f: string) => readFileSync(join(__dirname, f), 'utf8');

const recorrer = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? recorrer(join(dir, e.name))
      : /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name)
        ? [join(dir, e.name)]
        : [],
  );

describe('C-MERCHANT-SIN-DORMIDOS: sin tarjeta regalo del comercio en iPhone', () => {
  it('Inicio y Más no dibujan la tarjeta directo: pasan por RegaloComercio', () => {
    for (const f of ['Inicio.tsx', 'Mas.tsx']) {
      const s = leer(f);
      expect(s, f).not.toMatch(/TarjetaRegalo/);
      expect(s, f).toMatch(/import \{ RegaloComercio \} from '\.\/RegaloComercio';/);
      expect(s, f).toMatch(/<RegaloComercio \/>/);
    }
  });

  it('la versión de iPhone existe, no dibuja nada y no importa la tarjeta', () => {
    expect(existsSync(join(__dirname, 'RegaloComercio.ios.tsx'))).toBe(true);
    const ios = leer('RegaloComercio.ios.tsx');
    expect(ios).not.toMatch(/^import /m);
    expect(ios).not.toMatch(/TarjetaRegalo/);
    expect(ios).toMatch(/return null;/);
  });

  it('Android y la web siguen con la tarjeta del comercio', () => {
    expect(leer('RegaloComercio.tsx')).toMatch(/<TarjetaRegaloCuenta quien="comercio" \/>/);
  });

  it('ninguna otra pantalla de Merchant dibuja la tarjeta regalo', () => {
    const conTarjeta = recorrer(__dirname)
      .filter((f) => /TarjetaRegalo/.test(readFileSync(f, 'utf8')))
      .map((f) => f.slice(__dirname.length + 1));
    expect(conTarjeta).toEqual(['RegaloComercio.tsx']);
  });
});

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  TEXTOS_PERMISO_IA_COMERCIO,
  VERSION_PERMISO_IA_COMERCIO,
  exigePermisoIaComercio,
  hayQuePedirPermisoIaComercio,
  plataformaComercio,
  plataformaDeCabeceraApp,
  textosLineaFotoComercio,
} from './permisoIaComercio';

/**
 * C-PERMISO-IA-COMERCIO (22 dic 2026, Apple 5.1.2(i), orden de Gerencia) — todos los países. Antes de
 * mandar la foto del menú, de una lista de precios o de un producto a la IA, Merchant y el panel de
 * comercios piden permiso. Visto en ROJO: las tres pantallas de Merchant y la del panel llamaban a
 * la lectura sin preguntar.
 */
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

function archivos(carpeta: string): string[] {
  return readdirSync(carpeta).flatMap((n) => {
    const r = join(carpeta, n);
    if (statSync(r).isDirectory()) return n === 'node_modules' ? [] : archivos(r);
    return /\.tsx?$/.test(n) && !/\.test\./.test(n) ? [r] : [];
  });
}

describe('C-PERMISO-IA-COMERCIO: el aviso antes de leer la foto', () => {
  it('solo un «sí» guardado deja pasar sin preguntar', () => {
    expect(hayQuePedirPermisoIaComercio(true)).toBe(false);
    expect(hayQuePedirPermisoIaComercio(false)).toBe(true);
    expect(hayQuePedirPermisoIaComercio(null)).toBe(true);
    expect(hayQuePedirPermisoIaComercio(undefined)).toBe(true);
    expect(VERSION_PERMISO_IA_COMERCIO).toMatch(/^comercio-\d{4}-\d{2}-\d{2}$/);
  });

  it('dice qué se manda, a quién y dónde, sin nombre de marca, y ofrece el «no»', () => {
    const es = TEXTOS_PERMISO_IA_COMERCIO.es;
    const en = TEXTOS_PERMISO_IA_COMERCIO.en;
    expect(es.texto).toContain('proveedor de inteligencia artificial');
    expect(es.texto).toContain('fuera de tu país');
    expect(en.texto).toContain('artificial intelligence provider');
    expect(en.texto).toContain('outside your country');
    expect(es.noAcepto).toMatch(/^No,/);
    expect(en.noAcepto).toMatch(/^No,/);
    for (const texto of Object.values({ ...es, ...en }))
      expect(texto).not.toMatch(/deepseek|gemini|google|openai|anthropic|claude|gpt/i);
  });

  // Desde C-COMERCIO-FOTO-SIN-PERMISO (26 dic 2026) el permiso vive solo en la app (y dentro de ella,
  // solo en el iPhone): el panel web ya no lo pide.
  it('en la app, toda pantalla que lee una foto con la IA pasa por el permiso (que solo pregunta en el iPhone)', () => {
    const pantallas = ['apps/restaurante/src']
      .flatMap((c) => archivos(join(RAIZ, c)))
      .map((f) => ({ f: relative(RAIZ, f), s: readFileSync(f, 'utf8') }))
      .filter(({ s }) => s.includes("'/datos/mi-restaurante/productos/leer-foto'"));
    expect(pantallas.length).toBeGreaterThanOrEqual(2);
    for (const { f, s } of pantallas) {
      const lecturas = s.split("'/datos/mi-restaurante/productos/leer-foto'").length - 1;
      const permisos = s.split('ia.asegurar()').length - 1;
      expect({ f, permisos }).toEqual({ f, permisos: lecturas });
      expect({ f, aviso: s.includes('{ia.aviso}') }).toEqual({ f, aviso: true });
    }
  });

  // C-PERMISO-IA-COMERCIO-QUITAR (22 dic 2026, auditor de tiendas; Apple 5.1.1(ii)): el aviso promete
  // «Puedes cambiar de opinión cuando quieras». Visto en ROJO: tras un «sí» no había dónde quitarlo.
  it('después del «sí» se puede quitar: fila en Más de Merchant (solo iPhone)', () => {
    for (const idioma of ['es', 'en'] as const) {
      const t = TEXTOS_PERMISO_IA_COMERCIO[idioma];
      expect(t.filaTitulo.length).toBeGreaterThan(5);
      expect(t.filaDado.length).toBeGreaterThan(5);
      expect(t.filaSinDar.length).toBeGreaterThan(5);
      expect(t.quitar.length).toBeGreaterThan(5);
      expect(t.quitado.length).toBeGreaterThan(5);
    }
    const mas = readFileSync(join(RAIZ, 'apps/restaurante/src/Mas.tsx'), 'utf8');
    expect(mas.includes('<FilaPermisoIaFoto')).toBe(true);
  });

  it('cada lectura vuelve a preguntar al servidor: un «sí» quitado no queda guardado en la pantalla', () => {
    for (const f of ['apps/restaurante/src/permisoIaFoto.tsx']) {
      const s = readFileSync(join(RAIZ, f), 'utf8');
      expect({ f, cache: /permiso\.current === undefined/.test(s) }).toEqual({ f, cache: false });
      expect({ f, quitar: s.includes('export function FilaPermisoIaFoto') }).toEqual({
        f,
        quitar: true,
      });
    }
  });
});

/**
 * C-COMERCIO-FOTO-SIN-PERMISO (26 dic 2026, orden de Richard) — todos los países. «Queda totalmente
 * prohibido hacerle firmar cosas a la gente… Eso solamente se hace si Google nos obliga». La ventana
 * del permiso queda SOLO en el iPhone (Apple 5.1.2(i)); en Android y en la web, una línea informa.
 * Visto en ROJO: con `exigePermisoIaComercio` devolviendo siempre `true` fallan estas pruebas y las
 * del servidor (`permisoIaComercio.test.ts`).
 */
describe('C-COMERCIO-FOTO-SIN-PERMISO: el permiso de la foto se pide solo en el iPhone', () => {
  it('solo el iPhone exige el «sí»; Android y la web, no', () => {
    expect(exigePermisoIaComercio('ios')).toBe(true);
    expect(exigePermisoIaComercio('android')).toBe(false);
    expect(exigePermisoIaComercio('web')).toBe(false);
    expect(plataformaComercio('ios')).toBe('ios');
    expect(plataformaComercio('android')).toBe('android');
    expect(plataformaComercio('windows')).toBe('web');
    expect(plataformaComercio(undefined)).toBe('web');
  });

  it('la plataforma sale de la cabecera de la app; sin cabecera (el panel), web', () => {
    expect(plataformaDeCabeceraApp('restaurante/0.1.49 ios')).toBe('ios');
    expect(plataformaDeCabeceraApp('restaurante/0.1.49 android')).toBe('android');
    expect(plataformaDeCabeceraApp('restaurante/0.1.49 web')).toBe('web');
    expect(plataformaDeCabeceraApp('restaurante/0.1.49')).toBe('web');
    expect(plataformaDeCabeceraApp(undefined)).toBe('web');
    expect(plataformaDeCabeceraApp('')).toBe('web');
  });

  it('la línea informa sin pedir nada, sin país, sin proveedor y sin promesas sobre el proveedor', () => {
    for (const idioma of ['es', 'en'] as const) {
      const t = textosLineaFotoComercio(idioma);
      expect(t.linea.length).toBeLessThan(230);
      expect(t.linea).not.toMatch(/china|deepseek|gemini|google|openai|anthropic|claude|gpt/i);
      expect(t.linea).not.toMatch(
        /solo en ese momento|only at that moment|permiso|permission|acept|accept/i,
      );
      expect(t.privacidad.length).toBeGreaterThan(3);
    }
    expect(textosLineaFotoComercio('es').linea).toMatch(
      /proveedor externo.*fuera de tu país.*según sus condiciones/,
    );
    expect(textosLineaFotoComercio('en').linea).toMatch(
      /outside provider.*outside your country.*under its terms/,
    );
  });

  it('el panel de comercios ya no trae la ventana ni la fila del permiso', () => {
    const panel = archivos(join(RAIZ, 'apps/panel/src'))
      .map((f) => ({ f: relative(RAIZ, f), s: readFileSync(f, 'utf8') }))
      .filter(({ s }) => s.includes("'/datos/mi-restaurante/productos/leer-foto'"));
    expect(panel.length).toBeGreaterThanOrEqual(1);
    for (const { f, s } of panel) {
      expect({ f, pide: /ia\.asegurar\(\)|FilaPermisoIaFoto|usePermisoIaFoto/.test(s) }).toEqual({
        f,
        pide: false,
      });
      expect({ f, linea: s.includes('<LineaFotoIa') }).toEqual({ f, linea: true });
    }
  });

  it('en la app, la ventana y la fila se apagan fuera del iPhone y la línea acompaña a cada botón de foto', () => {
    const pieza = readFileSync(join(RAIZ, 'apps/restaurante/src/permisoIaFoto.tsx'), 'utf8');
    expect(pieza).toContain('exigePermisoIaComercio(plataformaComercio(Platform.OS))');
    expect(pieza).toMatch(
      /async function asegurar\(\): Promise<boolean> \{[^}]*if \(!PIDE_PERMISO\) return true;/,
    );
    expect(pieza).toMatch(
      /if \(!PIDE_PERMISO \|\| \(permiso === undefined && !error\)\) return null;/,
    );
    for (const f of ['apps/restaurante/src/CargaRapida.tsx', 'apps/restaurante/src/Catalogo.tsx']) {
      const s = readFileSync(join(RAIZ, f), 'utf8');
      const lecturas = s.split("'/datos/mi-restaurante/productos/leer-foto'").length - 1;
      const lineas = s.split('<LineaFotoIa />').length - 1;
      expect({ f, lineas }).toEqual({ f, lineas: lecturas });
    }
  });
});

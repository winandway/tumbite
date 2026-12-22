import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  TEXTOS_PERMISO_IA_COMERCIO,
  VERSION_PERMISO_IA_COMERCIO,
  hayQuePedirPermisoIaComercio,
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

  it('toda pantalla que lee una foto con la IA pide el permiso antes', () => {
    const pantallas = ['apps/restaurante/src', 'apps/panel/src']
      .flatMap((c) => archivos(join(RAIZ, c)))
      .map((f) => ({ f: relative(RAIZ, f), s: readFileSync(f, 'utf8') }))
      .filter(({ s }) => s.includes("'/datos/mi-restaurante/productos/leer-foto'"));
    expect(pantallas.length).toBeGreaterThanOrEqual(3);
    for (const { f, s } of pantallas) {
      const lecturas = s.split("'/datos/mi-restaurante/productos/leer-foto'").length - 1;
      const permisos = s.split('ia.asegurar()').length - 1;
      expect({ f, permisos }).toEqual({ f, permisos: lecturas });
      expect({ f, aviso: s.includes('{ia.aviso}') }).toEqual({ f, aviso: true });
    }
  });

  // C-PERMISO-IA-COMERCIO-QUITAR (22 dic 2026, auditor de tiendas; Apple 5.1.1(ii)): el aviso promete
  // «Puedes cambiar de opinión cuando quieras». Visto en ROJO: tras un «sí» no había dónde quitarlo.
  it('después del «sí» se puede quitar: fila en Más de Merchant y en Productos del panel', () => {
    for (const idioma of ['es', 'en'] as const) {
      const t = TEXTOS_PERMISO_IA_COMERCIO[idioma];
      expect(t.filaTitulo.length).toBeGreaterThan(5);
      expect(t.filaDado.length).toBeGreaterThan(5);
      expect(t.filaSinDar.length).toBeGreaterThan(5);
      expect(t.quitar.length).toBeGreaterThan(5);
      expect(t.quitado.length).toBeGreaterThan(5);
    }
    for (const f of ['apps/restaurante/src/Mas.tsx', 'apps/panel/src/panel/Productos.tsx']) {
      const s = readFileSync(join(RAIZ, f), 'utf8');
      expect({ f, fila: s.includes('<FilaPermisoIaFoto') }).toEqual({ f, fila: true });
    }
    // En el panel la fila y la ventana viven en la misma pantalla: la fila se vuelve a leer con cada
    // respuesta guardada (hallazgo del dueño del módulo web, 22 dic).
    expect(readFileSync(join(RAIZ, 'apps/panel/src/panel/Productos.tsx'), 'utf8')).toContain(
      '<FilaPermisoIaFoto key={ia.version}',
    );
  });

  it('cada lectura vuelve a preguntar al servidor: un «sí» quitado no queda guardado en la pantalla', () => {
    for (const f of [
      'apps/restaurante/src/permisoIaFoto.tsx',
      'apps/panel/src/panel/PermisoIaFoto.tsx',
    ]) {
      const s = readFileSync(join(RAIZ, f), 'utf8');
      expect({ f, cache: /permiso\.current === undefined/.test(s) }).toEqual({ f, cache: false });
      expect({ f, quitar: s.includes('export function FilaPermisoIaFoto') }).toEqual({
        f,
        quitar: true,
      });
    }
  });
});

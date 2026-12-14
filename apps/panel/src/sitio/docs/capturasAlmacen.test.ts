import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error guion de Node sin tipos
import { EN_EL_SITIO } from '../../../../../scripts/docs/lugarCaptura.mjs';
import { CAPTURAS_EN_ALMACEN, capturaExiste } from './capturasAlmacenPruebas';

/**
 * C-CAPTURAS-ALMACEN (14 dic 2026, autorizado por Gerencia) — todos los países. Las capturas de Docs
 * viven en el almacén del sitio (docs/capturas-almacen) y el servidor las entrega en /docs/<nombre>.webp.
 * En la carpeta del sitio (apps/panel/public/docs) quedan SOLO las que muestran las páginas públicas
 * (Divoox Flex, «Cómo funciona» y descargas): esas tienen que verse aunque el almacén no responda.
 */
const SITIO = join(process.cwd(), 'apps', 'panel', 'public', 'docs');
const enSitio = existsSync(SITIO) ? readdirSync(SITIO).filter((f) => f.endsWith('.webp')) : [];

describe('C-CAPTURAS-ALMACEN: dónde vive cada captura de Docs', () => {
  it('en la carpeta del sitio solo quedan las de las páginas públicas', () => {
    expect(enSitio.filter((f) => !EN_EL_SITIO.test(f))).toEqual([]);
  });

  it('las de las páginas públicas no están en el almacén, y ninguna captura está repetida', () => {
    const almacen = [...CAPTURAS_EN_ALMACEN].map((s) => s.replace('/docs/', ''));
    expect(almacen.filter((f) => EN_EL_SITIO.test(f))).toEqual([]);
    expect(almacen.filter((f) => enSitio.includes(f))).toEqual([]);
  });

  it('las páginas públicas encuentran sus capturas en la carpeta del sitio', () => {
    for (const f of [
      'recorrido-cliente-inicio-es.webp',
      'recorrido-restapp-nuevo-en.webp',
      'recorrido-repartidor-oferta-es.webp',
      'iphone-web-abrir-es.webp',
    ]) {
      expect(EN_EL_SITIO.test(f), f).toBe(true);
      expect(enSitio, f).toContain(f);
    }
    expect(enSitio.some((f) => f.startsWith('flex-'))).toBe(true);
  });

  it('una captura cuenta como existente esté en el sitio o en el almacén', () => {
    expect(capturaExiste('/docs/recorrido-cliente-inicio-es.webp')).toBe(true);
    expect(capturaExiste(`/docs/${[...CAPTURAS_EN_ALMACEN][0]?.replace('/docs/', '')}`)).toBe(true);
    expect(capturaExiste('/docs/no-existe-ejemplo01-es.webp')).toBe(false);
  });
});

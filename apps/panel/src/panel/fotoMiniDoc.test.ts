import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { llegoElOriginal, rutaMiniDoc, rutaSubirMiniDoc } from './FotoMiniDoc';

/**
 * C-FICHA-MINIATURAS (25 dic 2026) — todos los países. Las tarjetas de documentos de la ficha piden
 * la copia liviana; la lupa y los enlaces siguen abriendo el original.
 */
const aqui = (f: string) => readFileSync(join(__dirname, f), 'utf8');

describe('C-FICHA-MINIATURAS: la tarjeta pide la copia liviana', () => {
  it('las cuatro rutas de documentos piden «?mini=1» y saben dónde dejar su copia', () => {
    const casos: [string, string][] = [
      ['/datos/admin/kyc/abc/foto/doc_frente', '/datos/admin/kyc/abc/foto/doc_frente/miniatura'],
      ['/datos/admin/verificacion/abc/foto/f1', '/datos/admin/verificacion/abc/foto/f1/miniatura'],
      ['/datos/admin/papeles-conductor/p1/archivo', '/datos/admin/papeles-conductor/p1/miniatura'],
      [
        '/datos/admin/vehiculos/v1/documentos/d1/archivo',
        '/datos/admin/vehiculos/v1/documentos/d1/miniatura',
      ],
      // Por el puente del Gerente de Zona, la misma regla.
      [
        '/datos/agent/admin/papeles-conductor/p1/archivo',
        '/datos/agent/admin/papeles-conductor/p1/miniatura',
      ],
    ];
    for (const [url, subir] of casos) {
      expect(rutaMiniDoc(url)).toBe(`${url}?mini=1`);
      expect(rutaSubirMiniDoc(url)).toBe(subir);
    }
  });

  it('la cara y cualquier otra foto se dejan como están', () => {
    for (const url of [
      '/datos/admin/kyc/abc/foto/selfie',
      '/datos/admin/kyc/abc/control/c1?pose=giro',
      '/media/fotos/r/abc.webp',
    ]) {
      expect(rutaMiniDoc(url)).toBe(url);
      expect(rutaSubirMiniDoc(url)).toBeNull();
    }
  });

  it('distingue el original de la copia por su tamaño', () => {
    expect(llegoElOriginal(2400, 1800)).toBe(true);
    expect(llegoElOriginal(640, 400)).toBe(false);
  });

  it('las tarjetas de la ficha usan la pieza; la lupa y el enlace abren el original', () => {
    const simple = aqui('KycSimple.tsx');
    expect(simple).toMatch(/<FotoMiniDoc\s+url=\{rutaAdmin\(foto\.url\)\}/);
    // La lupa recibe la dirección del original, sin «mini».
    expect(simple).toMatch(/setGrande\(\{ src: rutaAdmin\(foto\.url\), titulo \}\)/);
    const papeles = aqui('SuperPapeles.tsx');
    expect(papeles.match(/<FotoMiniDoc/g)?.length).toBe(2);
    expect(papeles).toMatch(
      /href=\{rutaAdmin\(`\/datos\/admin\/verificacion\/\$\{id\}\/foto\/\$\{foto\.id\}`\)\}/,
    );
    // La pantalla de revisar (Verificaciones) sigue con las fotos originales en grande.
    expect(aqui('FotoDeKyc.tsx')).not.toMatch(/mini/);
  });

  it('en el panel de un Gerente solo se lee: la copia no se sube por el puente', () => {
    expect(aqui('FotoMiniDoc.tsx')).toMatch(/puenteAdminEncendido\(\)\) return false/);
  });
});

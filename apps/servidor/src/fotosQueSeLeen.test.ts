import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CARROCERIAS, DOCUMENTOS_CONDUCTOR, fotoSeLeeSola } from '@tumbite/compartido';
import { TIPOS_DOCUMENTO_VEHICULO } from './esquemaVehiculoDocumentos';
import { esperadoDeFoto } from './verificacionIa';

/**
 * C-LINEA-FOTO-PROVEEDOR (26 dic 2026) — todos los países. La lista que pone la línea en Driver
 * (`fotoSeLeeSola`) tiene que decir lo mismo que hace el servidor: ni una foto leída sin su línea, ni una línea
 * en una foto que no sale.
 */
const leer = (...r: string[]) => readFileSync(join(__dirname, ...r), 'utf8');
/** Los papeles del vehículo que se leen con cualquier vehículo: la placa, el título y el seguro. */
const DE_PAPEL = ['foto_placa', 'registro', 'seguro', 'seguro_pasajeros'];

describe('C-LINEA-FOTO-PROVEEDOR: la lista dice lo mismo que el servidor', () => {
  it('los papeles y fotos del vehículo, con cada tipo y carrocería', () => {
    for (const tipo of ['moto', 'scooter', 'carro', 'bicicleta', 'a_pie'])
      for (const carroceria of [undefined, 'auto', 'motocarga', 'motocarro', ...CARROCERIAS])
        for (const doc of TIPOS_DOCUMENTO_VEHICULO)
          expect(fotoSeLeeSola(doc, { tipo, carroceria }), `${doc} · ${tipo} · ${carroceria}`).toBe(
            DE_PAPEL.includes(doc) || esperadoDeFoto(doc, tipo, carroceria) !== null,
          );
  });

  it('los papeles del conductor: solo las licencias; los antecedentes y el certificado médico, no', () => {
    expect(DOCUMENTOS_CONDUCTOR.filter((d) => fotoSeLeeSola(d))).toEqual([
      'licencia_moto',
      'licencia_conducir',
    ]);
    // Lo que el robot saca a leer, tal cual está en su consulta.
    const robot = leer('lecturaPapeles.ts');
    expect(robot).toContain("d.tipo IN ('licencia_moto', 'licencia_conducir')");
    expect(robot).toContain("vd.tipo IN ('seguro', 'registro')");
    expect(leer('rutas', 'servicios.ts')).toContain(
      "tipoDoc === 'foto_placa' || tipoDoc === 'registro'",
    );
  });

  it('la foto de control, la del casco y los giros de la cara no van al proveedor ni llevan línea', () => {
    for (const f of ['selfie_control', 'selfie_casco', 'giro_1', 'giro_2'])
      expect(fotoSeLeeSola(f), f).toBe(false);
    const kyc = leer('rutas', 'kyc.ts');
    const desde = kyc.indexOf("kyc.post('/kyc/selfie-control'");
    const control = kyc.slice(desde, kyc.indexOf('\n});', desde));
    const ajustes = leer('rutas', 'ajustesViaje.ts');
    const d = ajustes.indexOf("ajustesViaje.post('/conductor/selfie-casco'");
    const casco = ajustes.slice(d, ajustes.indexOf('\n});', d));
    for (const [nombre, ruta] of Object.entries({ control, casco })) {
      expect(ruta.length, nombre).toBeGreaterThan(200);
      expect(ruta, nombre).not.toMatch(/ConIa|comprobarFoto|leerCamisa|preguntar\(|llamarModelo/);
    }
  });
});

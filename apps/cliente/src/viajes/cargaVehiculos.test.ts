import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { textosInicioNuevo } from '../inicio/textosNuevo';
import { VEHICULOS_CARGA, textosCarga } from './cargaVehiculos';

const leer = (...p: string[]) => readFileSync(join(__dirname, ...p), 'utf8');

// C-CARGA-SE-VE (7 dic 2026, orden de Richard) — todos los países. Los camiones llegan después, pero
// el cliente tiene que ver que ese servicio viene: pick-up, van y tres camiones a la vista al pedir
// Moto o Carro; tocarlos abre la hoja «Muy pronto en tu zona» y deja pedir el aviso.
describe('carga y mudanzas a la vista', () => {
  it('son los cinco vehículos de carga, en español y en inglés', () => {
    expect(VEHICULOS_CARGA).toEqual([
      'carga_pickup',
      'carga_van',
      'carga_350',
      'carga_cava',
      'carga_mudanza',
    ]);
    for (const idioma of ['es', 'en'] as const) {
      const t = textosCarga(idioma);
      const nombres = textosInicioNuevo(idioma).aunNoHay.nombres as Record<string, string>;
      expect(t.titulo.length).toBeGreaterThan(5);
      for (const id of VEHICULOS_CARGA) {
        expect(t.vehiculos[id][0]).toBeTruthy();
        expect(t.vehiculos[id][1]).toBeTruthy();
        expect(nombres[id]).toBe(t.vehiculos[id][0]);
      }
    }
  });

  it('el servidor guarda el «Avísame» de cada uno', () => {
    const ruta = leer('..', '..', '..', 'servidor', 'src', 'rutas', 'avisameServicio.ts');
    for (const id of VEHICULOS_CARGA) expect(ruta).toContain(`'${id}'`);
  });

  it('se ve al pedir Moto o Carro (no en Envíos) y abre la hoja de «Muy pronto»', () => {
    expect(leer('PedirMoto.tsx')).toMatch(/servicio !== 'envios' \? <CargaYMudanzas/);
    const c = leer('CargaYMudanzas.tsx');
    expect(c).toContain('<HojaAunNoHay');
    expect(c).toContain("'/datos/servicios/avisame'");
    expect(c).toContain('conCuenta={Boolean(usuario)}');
  });
});

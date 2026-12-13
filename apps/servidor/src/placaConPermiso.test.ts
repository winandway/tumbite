import { afterEach, describe, expect, it, vi } from 'vitest';
import { VERSION_AVISO_IA } from './avisoIaVersion';
import { crearBasePruebas } from './pruebas/d1';
import type { Env } from './env';
import { leerPlacaDeVehiculo } from './verificacionIa';

/**
 * C-LECTURA-SIN-CASILLA (12 dic 2026, decisión de Richard por Gerencia; reemplaza a C-PLACA-CON-PERMISO
 * del 6 dic): la foto de la placa y el título o registro se leen solos, haya o no marcado el conductor
 * la casilla del aviso y con el texto que sea. Solo queda fuera quien eligió en la app revisión solo por
 * una persona: la política dice «If you chose review by a person only… your photos are not sent».
 */
describe('C-LECTURA-SIN-CASILLA: la placa se lee sola, salvo para quien eligió revisión por una persona', () => {
  const db = crearBasePruebas();
  const env = { DEEPSEEK_API_KEY: 'llave-de-prueba' } as unknown as Env;
  const imagen = { bytes: new Uint8Array([1, 2, 3]), mime: 'image/jpeg' };
  afterEach(() => vi.unstubAllGlobals());

  const llamadas = () => {
    const f = vi.fn(() => Promise.reject(new Error('sin red en la prueba')));
    vi.stubGlobal('fetch', f);
    return f;
  };
  const permiso = (id: string, acepto: number, version: string) =>
    db
      .prepare(
        'INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version) VALUES (?, ?, ?)',
      )
      .bind(id, acepto, version)
      .run();

  it('sin casilla marcada (nunca contestó el aviso) la lee igual', async () => {
    const f = llamadas();
    await leerPlacaDeVehiculo(env, db, 'cond-sin', imagen);
    expect(f).toHaveBeenCalled();
  });

  it('a quien eligió revisión solo por una persona no la manda a leer', async () => {
    await permiso('cond-no', 0, `${VERSION_AVISO_IA}/android/registro`);
    const f = llamadas();
    expect(await leerPlacaDeVehiculo(env, db, 'cond-no', imagen)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  it('con la casilla marcada en un aviso anterior la lee igual', async () => {
    await permiso('cond-viejo', 1, 'aviso-viejo/android/registro');
    const f = llamadas();
    await leerPlacaDeVehiculo(env, db, 'cond-viejo', imagen);
    expect(f).toHaveBeenCalled();
  });

  it('con el permiso vigente sí la pregunta', async () => {
    await permiso('cond-si', 1, `${VERSION_AVISO_IA}/android/registro`);
    const f = llamadas();
    await leerPlacaDeVehiculo(env, db, 'cond-si', imagen);
    expect(f).toHaveBeenCalled();
  });
});

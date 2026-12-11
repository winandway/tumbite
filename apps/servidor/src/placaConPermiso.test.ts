import { afterEach, describe, expect, it, vi } from 'vitest';
import { VERSION_AVISO_IA } from './avisoIaVersion';
import { crearBasePruebas } from './pruebas/d1';
import type { Env } from './env';
import { leerPlacaDeVehiculo } from './verificacionIa';

/**
 * C-PLACA-CON-PERMISO (6 dic 2026, auditor de tiendas): la foto de la placa y el título/registro solo
 * pasan por la IA si el conductor dio el permiso con el aviso vigente. Sin permiso, ni una llamada:
 * la política dice «Without that permission, your photos are not sent to that service».
 */
describe('C-PLACA-CON-PERMISO: la placa va a la IA solo con el permiso vigente', () => {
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

  it('sin permiso guardado no llama a la IA', async () => {
    const f = llamadas();
    expect(await leerPlacaDeVehiculo(env, db, 'cond-sin', imagen)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  it('con el permiso retirado no llama a la IA', async () => {
    await permiso('cond-no', 0, `${VERSION_AVISO_IA}/android/registro`);
    const f = llamadas();
    expect(await leerPlacaDeVehiculo(env, db, 'cond-no', imagen)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  it('con un permiso de un aviso viejo no llama a la IA', async () => {
    await permiso('cond-viejo', 1, 'aviso-viejo/android/registro');
    const f = llamadas();
    expect(await leerPlacaDeVehiculo(env, db, 'cond-viejo', imagen)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  it('con el permiso vigente sí la pregunta', async () => {
    await permiso('cond-si', 1, `${VERSION_AVISO_IA}/android/registro`);
    const f = llamadas();
    await leerPlacaDeVehiculo(env, db, 'cond-si', imagen);
    expect(f).toHaveBeenCalled();
  });
});

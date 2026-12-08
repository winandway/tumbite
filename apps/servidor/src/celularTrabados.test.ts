import { afterEach, describe, expect, it, vi } from 'vitest';
import * as correo from './correo';
import { avisarCodigosCercaDelTope } from './alarmaSaldoSms';
import type { Env } from './env';
import { codigoPara } from './programaReferidos';
import { TOPE_CODIGOS_DIA } from './telefonoVuelta';

/** Una base de mentira: todas las lecturas vacías y cada escritura cambia solo la primera vez. */
function base() {
  const vistos = new Set<string>();
  const q = (v: unknown[] = []) => ({
    bind: (...x: unknown[]) => q(x),
    first: async () => null,
    all: async () => ({ results: [] }),
    run: async () => {
      const clave = JSON.stringify(v);
      const nuevo = !vistos.has(clave);
      vistos.add(clave);
      return { meta: { changes: nuevo ? 1 : 0 } };
    },
  });
  return { prepare: () => q() } as unknown as D1Database;
}

describe('C-CELULAR-TRABADOS', () => {
  afterEach(() => vi.restoreAllMocks());

  it('el tope diario de códigos aguanta la apertura de ciudades', () => {
    expect(TOPE_CODIGOS_DIA).toBeGreaterThanOrEqual(600);
  });

  it('avisa al equipo una sola vez al día cuando los códigos van por el 80 % del tope', async () => {
    const enviar = vi.spyOn(correo, 'enviarCorreo').mockResolvedValue(undefined as never);
    const env = { ADMIN_CORREOS: 'equipo@ejemplo.com' } as Env;
    const db = base();
    await avisarCodigosCercaDelTope(env, db, 479, 600);
    expect(enviar).not.toHaveBeenCalled();
    await avisarCodigosCercaDelTope(env, db, 480, 600);
    await avisarCodigosCercaDelTope(env, db, 481, 600);
    expect(enviar).toHaveBeenCalledTimes(1);
  });

  it('un código de invitación que no existe dice cómo seguir sin él al registrarse', async () => {
    await expect(codigoPara(base(), 'cliente', 'NOEXISTE', 'invitacion')).rejects.toThrow(
      'deja esa casilla vacía',
    );
  });
});

import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { GERENTE_DEMO } from './rutas/diagnosticoGerenteDemo';

/**
 * C-GERENTE-DEMO (7 dic 2026) — todos los países. La demostración del panel del Gerente de Zona se arma
 * con las piezas de siempre, solo detrás de la puerta del diagnóstico, y se puede repetir sin duplicar.
 */
const SECRETO = `prueba-${crypto.randomUUID()}`;

async function armar(m: ReturnType<typeof mundo>, cuerpo: Record<string, unknown> = {}) {
  return m.llamar('POST', '/datos/interno/diagnostico/gerente/demo', cuerpo, undefined, {
    'x-reloj-secreto': SECRETO,
  });
}

describe('C-GERENTE-DEMO · el Gerente de demostración', () => {
  it('sin el secreto del reloj no arma nada', async () => {
    const m = mundo({ RELOJ_SECRETO: SECRETO });
    const r = await m.llamar('POST', '/datos/interno/diagnostico/gerente/demo', {});
    expect(r.estado).not.toBe(200);
    const z = await m.DB.prepare('SELECT 1 FROM zonas WHERE id = ?')
      .bind(GERENTE_DEMO.zona)
      .first();
    expect(z).toBeNull();
  });

  it('arma un Gerente nombrado con su caja, su fondo y su equipo; entra con su celular y ve a su gente', async () => {
    const m = mundo({ RELOJ_SECRETO: SECRETO });
    const r = await armar(m);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    // Repetirlo no duplica nada (el fondo se anota una sola vez).
    expect((await armar(m)).estado).toBe(200);
    const libro = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM agente_libro WHERE agente_id = ? AND concepto = 'fondo'",
    )
      .bind(GERENTE_DEMO.agente)
      .first<{ n: number }>();
    expect(Number(libro?.n)).toBe(1);

    const entrada = await m.llamar('POST', '/datos/agent/login/phone', {
      telefono: GERENTE_DEMO.telefono,
    });
    expect(entrada.estado, JSON.stringify(entrada.datos)).toBe(200);
    expect(entrada.datos.pidePin).toBe(false);
    const cookie = (entrada.res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const v = await m.llamar(
      'POST',
      '/datos/agent/verify',
      { codigo: entrada.datos.codigoPrueba, pin: '4826' },
      undefined,
      { cookie },
    );
    expect(v.estado, JSON.stringify(v.datos)).toBe(200);
    const sesion = (v.res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const equipo = await m.llamar('GET', '/datos/agent/team', undefined, undefined, {
      cookie: sesion,
    });
    expect(equipo.estado, JSON.stringify(equipo.datos)).toBe(200);
    expect(equipo.datos.esGerente).toBe(true);
    expect(equipo.datos.equipo.contadores.registrados).toBe(6);
    const yo = await m.llamar('GET', '/datos/agent/me', undefined, undefined, { cookie: sesion });
    expect(yo.datos.agente.fondo).toBe(GERENTE_DEMO.fondo);

    // Con reiniciarPin el PIN se borra y la sesión abierta se cierra.
    expect((await armar(m, { reiniciarPin: true })).datos.tienePin).toBe(false);
    const despues = await m.llamar('GET', '/datos/agent/me', undefined, undefined, {
      cookie: sesion,
    });
    expect(despues.estado).toBe(401);
  });
});

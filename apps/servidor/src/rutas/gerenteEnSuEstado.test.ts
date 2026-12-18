import { describe, expect, it } from 'vitest';
import { COOKIE_GERENTE } from '../celdas';
import { hashClave } from '../cripto';
import { nombrarGerente } from '../gerentesZona';
import { carabobo } from '../pruebas/carabobo';
import { COOKIE_AGENTE } from './agentes';

/**
 * C-COLAS-DE-TODOS-LOS-ESTADOS (18 dic 2026, Gerencia antes de mudar Carabobo) — Venezuela · servidor. El
 * Gerente de Zona de Valencia sigue entrando a su panel y viendo a su equipo después de mudar Carabobo a
 * su propia base: con la sesión que ya tenía abierta y con una entrada nueva por su celular.
 */
const PIN = '2580';
const TELEFONO = '+584125550077';

async function conGerente() {
  const c = await carabobo();
  const { m, admin } = c;
  const llamarAdmin = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, `/datos/admin/${ruta}`, cuerpo, admin.token);
  expect(
    (
      await llamarAdmin('PUT', 'agentes-ciudad/VE-CAR-VALENCIA', {
        activo: true,
        pagaEn: 'USD',
        minimo: 500,
        topeConductorDia: 20_000,
      })
    ).estado,
  ).toBe(200);
  const cuenta = await m.cuenta('cliente', 'Gerente de Valencia');
  await m.DB.prepare('UPDATE usuarios SET telefono = ?, telefono_canonico = ? WHERE id = ?')
    .bind(TELEFONO, TELEFONO.slice(1), cuenta.id)
    .run();
  await nombrarGerente(undefined, m.DB, {
    usuarioId: cuenta.id,
    zonaId: 'VE-CAR-VALENCIA',
    actorId: admin.id,
  });
  const r = await llamarAdmin('POST', 'agentes/desde-cuenta', {
    usuarioId: cuenta.id,
    zonaId: 'VE-CAR-VALENCIA',
    direccion: 'Local 1',
  });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  const id = r.datos.agente.id as string;
  await m.DB.prepare('UPDATE agentes SET pin_hash = ? WHERE id = ?')
    .bind(await hashClave(`pin:${id}:${PIN}`), id)
    .run();
  const galleta = (res: Response) => (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  const entrar = async () => {
    const l = await m.llamar('POST', '/datos/agent/login/phone', { telefono: TELEFONO });
    expect(l.estado, JSON.stringify(l.datos)).toBe(200);
    const v = await m.llamar(
      'POST',
      '/datos/agent/verify',
      { codigo: l.datos.codigoPrueba, pin: PIN },
      undefined,
      { cookie: galleta(l.res) },
    );
    expect(v.estado, JSON.stringify(v.datos)).toBe(200);
    return galleta(v.res);
  };
  return { ...c, gerente: { id, usuarioId: cuenta.id }, entrar };
}

describe('C-COLAS-DE-TODOS-LOS-ESTADOS: el Gerente de Valencia y su panel después de mudar Carabobo', () => {
  it('entra, ve a su equipo y su cola de verificación, con la sesión vieja y con una nueva', async () => {
    const c = await conGerente();
    const { m, valencia } = c;
    const vieja = await c.entrar();
    const mirar = (cookie: string, ruta: string) =>
      m.llamar('GET', `/datos/agent/${ruta}`, undefined, undefined, { cookie });
    const antes = await mirar(vieja, 'team');
    expect(antes.estado, JSON.stringify(antes.datos)).toBe(200);
    expect(JSON.stringify(antes.datos)).toContain(valencia.rep.id);
    const PANTALLAS = ['me', 'team', 'signups', 'zone-tasks', 'cash', 'wallet', 'support', 'panic'];
    const estadoAntes = new Map<string, number>();
    for (const ruta of PANTALLAS) estadoAntes.set(ruta, (await mirar(vieja, ruta)).estado);
    expect(estadoAntes.get('me')).toBe(200);
    await c.mudar();
    // Su cuenta de Gerente vive ahora en Carabobo (con su equipo).
    const d = await m.DB.prepare('SELECT celda FROM directorio_cuentas WHERE usuario_id = ?')
      .bind(c.gerente.usuarioId)
      .first<{ celda: string }>();
    expect(d?.celda).toBe('VE-CAR');
    // La entrada conoce la galleta del panel del Gerente.
    expect(COOKIE_GERENTE).toBe(COOKIE_AGENTE);
    // La sesión que tenía abierta sigue sirviendo, en cada pantalla de su panel.
    // (cada pantalla contesta como antes de mudar: lo que no tenía permiso sigue sin él).
    for (const ruta of PANTALLAS) {
      const r = await mirar(vieja, ruta);
      expect(r.estado, `${ruta}: ${JSON.stringify(r.datos)}`).toBe(estadoAntes.get(ruta));
    }
    expect(JSON.stringify((await mirar(vieja, 'team')).datos)).toContain(valencia.rep.id);
    // Y puede volver a entrar por su celular.
    const nueva = await c.entrar();
    const r = await mirar(nueva, 'team');
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(JSON.stringify(r.datos)).toContain(valencia.rep.id);
    // Lo que el Gerente cambia queda en Carabobo, nunca en la central.
    expect(
      await m.DB.prepare('SELECT COUNT(*) AS n FROM agentes_sesiones WHERE agente_id = ?')
        .bind(c.gerente.id)
        .first<{ n: number }>(),
    ).toEqual({ n: 0 });
  }, 120_000);
});

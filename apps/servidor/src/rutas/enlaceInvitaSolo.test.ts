import { describe, expect, it } from 'vitest';
import { EL_VIGIA, abrirComida, escenarioVe } from '../pruebas/comidaVe';

/**
 * C-ENLACE-INVITA-SOLO (14 dic 2026, orden de Richard por Gerencia: «cuando la persona se registre, ya
 * se va a registrar directamente con el usuario de esa persona, sin necesidad de meterlo manualmente»)
 * — todos los países · clientes, conductores y comercios. Sin código escrito, el registro aplica la
 * invitación que llegó sola: la cookie que deja divoox.com/join/<código> (web) o el Install Referrer de
 * Google Play (Android). Una que no vale nunca frena el registro; un código ESCRITO que no vale sí se
 * corrige en su casilla, como siempre. Comprobado en ROJO: sin leer la cookie ni el referrer, el cliente
 * queda sin quien lo invitó; sin el «comprobar» silencioso, una cookie vieja impide crear la cuenta.
 */
let n = 0;
async function mundo() {
  const e = await escenarioVe();
  expect((await abrirComida(e)).estado).toBe(201);
  const registrar = (
    rol: 'repartidor' | 'cliente' | 'restaurante',
    extra: {
      invitacion?: string;
      invitacionSola?: string;
      installReferrer?: string;
      cookie?: string;
    } = {},
  ) => {
    n++;
    return e.m.llamar(
      'POST',
      '/datos/cuentas/registro',
      {
        nombre: `Persona Ejemplo`,
        correo: `eis${rol}${n}-${Math.random().toString(36).slice(2, 7)}@ejemplo.com`,
        clave: 'clave-segura-1',
        rol,
        telefono: `+58414666${String(1000 + n).slice(-4)}`,
        ...(extra.invitacion ? { invitacion: extra.invitacion } : {}),
        ...(extra.invitacionSola ? { invitacionSola: extra.invitacionSola } : {}),
        ...(extra.installReferrer ? { origen: { installReferrer: extra.installReferrer } } : {}),
      },
      undefined,
      {
        'x-aparato': `aparato-eis-${n}-${Math.random().toString(36).slice(2, 8)}`,
        ...(extra.cookie ? { cookie: extra.cookie } : {}),
      },
    );
  };
  const conductor = async () => {
    const r = await registrar('repartidor');
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const id = r.datos.usuario.id as string;
    await e.m.DB.prepare('UPDATE usuarios SET zona_id = ?, es_prueba = 0 WHERE id = ?')
      .bind(EL_VIGIA.id, id)
      .run();
    const yo = await e.m.llamar('GET', '/datos/repartidor/clientes', undefined, r.datos.token);
    expect(yo.estado, JSON.stringify(yo.datos)).toBe(200);
    return { id, codigo: yo.datos.codigo as string };
  };
  // El cliente queda entre los clientes del conductor; el conductor, como su invitado.
  const quienLoInvito = async (invitadoId: string) => {
    const f = await e.m.DB.prepare(
      `SELECT conductor_id AS quien FROM clientes_de_conductor WHERE cliente_id = ?1
       UNION ALL SELECT invitador_id FROM referidos_conductor WHERE invitado_id = ?1
       UNION ALL SELECT invitador_id FROM referidos WHERE invitado_id = ?1`,
    )
      .bind(invitadoId)
      .first<{ quien: string }>();
    return f?.quien ?? null;
  };
  return { e, registrar, conductor, quienLoInvito };
}

describe('C-ENLACE-INVITA-SOLO · el enlace une solo, sin escribir el código', () => {
  it('web: el cliente que abrió el enlace queda unido a quien lo invitó, y la invitación se borra', async () => {
    const { registrar, conductor, quienLoInvito } = await mundo();
    const c = await conductor();
    const r = await registrar('cliente', { cookie: `otra=1; divoox_invitacion=${c.codigo}` });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(await quienLoInvito(r.datos.usuario.id)).toBe(c.id);
    expect(r.res.headers.get('set-cookie') ?? '').toContain(
      'divoox_invitacion=; Path=/; Max-Age=0',
    );
  });

  it('Android: el cliente que bajó la app desde el enlace queda unido por el Install Referrer', async () => {
    const { registrar, conductor, quienLoInvito } = await mundo();
    const c = await conductor();
    const r = await registrar('cliente', {
      installReferrer: `utm_source=google-play&invitacion=${c.codigo}`,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(await quienLoInvito(r.datos.usuario.id)).toBe(c.id);
  });

  it('Android: el conductor invitado por otro conductor también queda unido', async () => {
    const { registrar, conductor, quienLoInvito } = await mundo();
    const c = await conductor();
    const r = await registrar('repartidor', { installReferrer: `invitacion%3D${c.codigo}` });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(await quienLoInvito(r.datos.usuario.id)).toBe(c.id);
  });

  it('una invitación guardada que no vale NUNCA impide crear la cuenta (cliente, conductor y comercio)', async () => {
    const { registrar, quienLoInvito } = await mundo();
    for (const rol of ['cliente', 'repartidor', 'restaurante'] as const) {
      const r = await registrar(rol, { cookie: 'divoox_invitacion=NOEXISTE99' });
      expect(r.estado, `${rol}: ${JSON.stringify(r.datos)}`).toBe(201);
      expect(await quienLoInvito(r.datos.usuario.id)).toBeNull();
    }
  });

  it('el código escrito a mano manda sobre el guardado, y uno escrito que no existe se dice en su casilla', async () => {
    const { registrar, conductor, quienLoInvito } = await mundo();
    const [a, b] = [await conductor(), await conductor()];
    const r = await registrar('cliente', {
      invitacion: b.codigo,
      cookie: `divoox_invitacion=${a.codigo}`,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(await quienLoInvito(r.datos.usuario.id)).toBe(b.id);
    const mal = await registrar('cliente', { invitacion: 'NOEXISTE99' });
    expect(mal.estado).toBe(404);
    expect(mal.datos.campo).toBe('invitacion');
  });

  it('la app abierta desde el enlace manda el código aparte: une si vale y nunca frena si no', async () => {
    const { registrar, conductor, quienLoInvito } = await mundo();
    const c = await conductor();
    const r = await registrar('cliente', { invitacionSola: c.codigo });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(await quienLoInvito(r.datos.usuario.id)).toBe(c.id);
    const mal = await registrar('repartidor', { invitacionSola: 'NOEXISTE99' });
    expect(mal.estado, JSON.stringify(mal.datos)).toBe(201);
  });
});

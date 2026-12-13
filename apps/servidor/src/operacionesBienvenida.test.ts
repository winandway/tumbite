import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env';
import { anotarEstadosAvisos } from './avisosWhatsapp';
import { bienvenidaOperador, bienvenidasDe, sinEntrarTarde } from './operacionesBienvenida';
import { mundo as mundoBase } from './pruebas/ayuda';
import { PIN_PRUEBA, type Mundo, mundo } from './pruebas/agentesMundo';
import { EL_VIGIA } from './pruebas/comidaVe';

/**
 * C-OPERACIONES-BIENVENIDA (12 dic 2026, fallo real: Fernando, Gerente de Operaciones de Valencia) —
 * todos los países. Su Gerente de Zona lo agregó con el prefijo 412 y el suyo es 422. La entrada lo
 * dejaba en la pantalla del código sin mandar nada (es seguridad: no dice si un número existe) y nadie
 * se enteró en dos días. Ahora: bienvenida por WhatsApp con su entrega a la vista, «Aún no ha entrado»
 * con aviso a las 24 horas, «¿Quisiste decir …?» al escribir el celular, y el superadministrador
 * corrige el celular con motivo y cierra su sesión.
 */
vi.mock('./whatsappFalta', async (original) => ({
  ...(await original<typeof import('./whatsappFalta')>()),
  estadoDePlantilla: async () => ({ estado: 'APPROVED', categoria: 'UTILITY' }),
  plantillaUsable: () => true,
  baseMeta: () => 'https://meta.prueba',
}));
afterEach(() => vi.unstubAllGlobals());

const META = {
  META_WHATSAPP_TOKEN: 't',
  META_WHATSAPP_PHONE_ID: '1',
  WHATSAPP_ENCENDIDO: 'si',
} as unknown as Env;

/** El número que escribió su Gerente (412) y el suyo de verdad (422), los mismos siete dígitos. */
const ESCRITO = '0412-5550142';
const REAL = '+584225550142';

async function alta(m: Mundo, cookie: string, telefono = ESCRITO) {
  const lista = await m.como(cookie, 'GET', 'operations');
  return m.como(cookie, 'POST', 'operations', {
    nombre: 'Fernando Rivas',
    telefono,
    zonaId: lista.datos.ciudades[0].id,
    pin: PIN_PRUEBA,
  });
}

describe('C-OPERACIONES-BIENVENIDA · la bienvenida sale y su entrega se ve', () => {
  it('sale por WhatsApp a su número y la entrega de Meta la marca', async () => {
    const enviados: { to: string; nombre: string }[] = [];
    vi.stubGlobal('fetch', async (_u: string, init?: RequestInit) => {
      const b = JSON.parse(String(init?.body)) as { to: string; template: { name: string } };
      enviados.push({ to: b.to, nombre: b.template.name });
      return Response.json({ messages: [{ id: 'wamid.op1' }] });
    });
    const m = mundoBase();
    const gerente = await m.cuenta('cliente', 'Carla Mendoza');
    const r = await bienvenidaOperador(META, m.DB, {
      operadorId: 'op1',
      nombre: 'Fernando Rivas',
      telefono: '+584125550142',
      idioma: 'es',
      gerente: 'Carla Mendoza',
      ciudad: 'Valencia',
      anotarA: gerente.id,
    });
    expect(r).toBe('enviado');
    expect(enviados).toEqual([{ to: '584125550142', nombre: 'divoox_operaciones_bienvenida' }]);
    await anotarEstadosAvisos(m.DB, [{ id: 'wamid.op1', status: 'delivered' }]);
    const b = (await bienvenidasDe(m.DB, gerente.id, ['op1'])).get('op1');
    expect(b?.estado).toBe('entregado');
  });

  it('sin WhatsApp encendido queda como «no salió», con su motivo', async () => {
    const m = mundoBase();
    const gerente = await m.cuenta('cliente', 'Carla Mendoza');
    const r = await bienvenidaOperador({} as Env, m.DB, {
      operadorId: 'op2',
      nombre: 'Fernando Rivas',
      telefono: '+584125550142',
      idioma: 'es',
      gerente: 'Carla Mendoza',
      ciudad: 'Valencia',
      anotarA: gerente.id,
    });
    expect(r).toBe('sin_meta');
    const b = (await bienvenidasDe(m.DB, gerente.id, ['op2'])).get('op2');
    expect(b).toMatchObject({ estado: 'fallido', motivo: 'sin_meta' });
  });

  it('cada alta o cambio de celular lleva su propia bienvenida (la tabla no la frena)', async () => {
    vi.stubGlobal('fetch', async () =>
      Response.json({ messages: [{ id: `wamid.${Math.random()}` }] }),
    );
    const m = mundoBase();
    const gerente = await m.cuenta('cliente', 'Carla Mendoza');
    const datos = {
      operadorId: 'op3',
      nombre: 'Fernando Rivas',
      telefono: '+584125550142',
      idioma: 'es' as const,
      gerente: 'Carla Mendoza',
      ciudad: 'Valencia',
      anotarA: gerente.id,
    };
    await bienvenidaOperador(META, m.DB, datos);
    await bienvenidaOperador(META, m.DB, { ...datos, telefono: REAL });
    const n = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM rezagados_mensajes WHERE paso = 'operaciones_bienvenida'",
    ).first<{ n: number }>();
    expect(Number(n?.n)).toBe(2);
  });
});

describe('C-OPERACIONES-BIENVENIDA · «Aún no ha entrado» y aviso a las 24 horas', () => {
  it('a las 24 horas sin entrar avisa; antes no', () => {
    const hace = (h: number) =>
      new Date(Date.now() - h * 3_600_000).toISOString().replace('T', ' ').slice(0, 19);
    expect(sinEntrarTarde(true, hace(23))).toBe(false);
    expect(sinEntrarTarde(true, hace(25))).toBe(true);
    expect(sinEntrarTarde(false, hace(48))).toBe(false);
  });

  it('el Gerente ve la bienvenida, «nunca entró» y, pasado el día, el aviso con el número entero', async () => {
    const m = await mundo();
    expect((await m.ciudad()).estado).toBe(200);
    const a = await m.agente('Carla Mendoza');
    const r = await alta(m, a.cookie);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const p = r.datos.personas.find((x: { nombre: string }) => x.nombre === 'Fernando Rivas');
    // La bienvenida quedó anotada aunque no saliera (en las pruebas no hay WhatsApp).
    expect(p.bienvenida).toMatchObject({ estado: 'fallido' });
    expect(p.nuncaEntro).toBe(true);
    expect(p.sinEntrarAviso).toBe(false);
    // Para mandarla desde su propio WhatsApp, con el enlace del panel ya escrito.
    expect(p.whatsapp).toMatch(/^https:\/\/wa\.me\/584125550142\?text=.*divoox\.com/);
    // Pasa un día y nunca entró: el Gerente lo ve, con el número entero para revisarlo.
    await m.DB.prepare(
      "UPDATE rezagados_mensajes SET creado_en = datetime('now', '-25 hours') WHERE paso = 'operaciones_bienvenida'",
    ).run();
    await m.DB.prepare(
      "UPDATE gerentes_operaciones SET creado_en = datetime('now', '-25 hours') WHERE id = ?",
    )
      .bind(r.datos.id)
      .run();
    const l = await m.como(a.cookie, 'GET', 'operations');
    const q = l.datos.personas.find((x: { id: string }) => x.id === r.datos.id);
    expect(q.sinEntrarAviso).toBe(true);
    expect(q.telefonoRevisar).toBe('+584125550142');
    expect(l.datos.sinEntrar).toEqual([
      { id: r.datos.id, nombre: 'Fernando R.', telefonoRevisar: '+584125550142' },
    ]);
  });

  it('en cuanto entra, deja de salir como «nunca entró»', async () => {
    const m = await mundo();
    expect((await m.ciudad()).estado).toBe(200);
    const a = await m.agente('Carla Mendoza');
    const r = await alta(m, a.cookie, '0414-5550177');
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const ent = await m.e.m.llamar('POST', '/datos/agent/login/phone', {
      telefono: '0414-5550177',
    });
    const v = await m.e.m.llamar(
      'POST',
      '/datos/agent/verify',
      { codigo: ent.datos.codigoPrueba },
      undefined,
      { cookie: m.galleta(ent.res) },
    );
    expect(v.estado, JSON.stringify(v.datos)).toBe(200);
    const l = await m.como(a.cookie, 'GET', 'operations');
    const q = l.datos.personas.find((x: { id: string }) => x.id === r.datos.id);
    expect(q.nuncaEntro).toBe(false);
    expect(q.telefonoRevisar ?? null).toBeNull();
  });
});

describe('C-OPERACIONES-BIENVENIDA · «¿Quisiste decir …?» al escribir el celular', () => {
  async function conCuentaReal(m: Mundo) {
    const c = await m.e.m.cuenta('repartidor', 'Fernando Rivas');
    await m.DB.prepare(
      "UPDATE usuarios SET telefono = ?, telefono_canonico = ?, telefono_verificado_en = datetime('now'), zona_id = ? WHERE id = ?",
    )
      .bind(REAL, REAL.slice(1), EL_VIGIA.id, c.id)
      .run();
    return c;
  }

  it('sugiere el número confirmado de la ciudad con otro prefijo y no bloquea el alta', async () => {
    const m = await mundo();
    expect((await m.ciudad()).estado).toBe(200);
    const a = await m.agente('Carla Mendoza');
    await conCuentaReal(m);
    const s = await m.como(a.cookie, 'POST', 'operations/phone-check', { telefono: ESCRITO });
    expect(s.estado, JSON.stringify(s.datos)).toBe(200);
    expect(s.datos.sugerencia).toBe(REAL);
    // El número escrito ya es el confirmado: nada que sugerir.
    const igual = await m.como(a.cookie, 'POST', 'operations/phone-check', { telefono: REAL });
    expect(igual.datos.sugerencia).toBeNull();
    // No bloquea: el alta con lo escrito pasa igual.
    expect((await alta(m, a.cookie)).estado).toBe(201);
  });

  it('nunca sugiere un número de otra ciudad ni uno sin confirmar', async () => {
    const m = await mundo();
    expect((await m.ciudad()).estado).toBe(200);
    const a = await m.agente('Carla Mendoza');
    const c = await conCuentaReal(m);
    await m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?')
      .bind('OTRA-ZONA', c.id)
      .run();
    const otra = await m.como(a.cookie, 'POST', 'operations/phone-check', { telefono: ESCRITO });
    expect(otra.datos.sugerencia).toBeNull();
    await m.DB.prepare(
      'UPDATE usuarios SET zona_id = ?, telefono_verificado_en = NULL WHERE id = ?',
    )
      .bind(EL_VIGIA.id, c.id)
      .run();
    const sin = await m.como(a.cookie, 'POST', 'operations/phone-check', { telefono: ESCRITO });
    expect(sin.datos.sugerencia).toBeNull();
  });

  it('la entrada por celular sigue sin decir si un número existe (es seguridad)', async () => {
    const m = await mundo();
    const a = await m.e.m.llamar('POST', '/datos/agent/login/phone', { telefono: ESCRITO });
    const b = await m.e.m.llamar('POST', '/datos/agent/login/phone', {
      telefono: '0414-5550199',
    });
    expect(a.estado).toBe(200);
    expect(b.estado).toBe(200);
    expect(Object.keys(a.datos).sort()).toEqual(Object.keys(b.datos).sort());
  });
});

describe('C-OPERACIONES-BIENVENIDA · el superadministrador corrige el celular', () => {
  it('pide motivo, lo anota, cierra su sesión y le manda la bienvenida al número nuevo', async () => {
    const m = await mundo();
    expect((await m.ciudad()).estado).toBe(200);
    const a = await m.agente('Carla Mendoza');
    const r = await alta(m, a.cookie, '0414-5550188');
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const op = r.datos.id as string;
    // Entra con el número viejo: tiene sesión abierta.
    const ent = await m.e.m.llamar('POST', '/datos/agent/login/phone', {
      telefono: '0414-5550188',
    });
    const v = await m.e.m.llamar(
      'POST',
      '/datos/agent/verify',
      { codigo: ent.datos.codigoPrueba },
      undefined,
      { cookie: m.galleta(ent.res) },
    );
    expect(v.estado).toBe(200);
    const sesion = m.galleta(v.res);
    const ruta = `agentes/${a.id}/operaciones/${op}/telefono`;
    // Sin motivo, no.
    const sinMotivo = await m.admin('PUT', ruta, { telefono: REAL, motivo: '' });
    expect(sinMotivo.estado).toBe(400);
    const ok = await m.admin('PUT', ruta, {
      telefono: REAL,
      motivo: 'Su Gerente escribió 412 y su número es 422',
    });
    expect(ok.estado, JSON.stringify(ok.datos)).toBe(200);
    const o = ok.datos.operaciones.find((x: { id: string }) => x.id === op);
    expect(o.telefono).toBe(REAL);
    // Su sesión vieja se cerró.
    expect((await m.como(sesion, 'GET', 'me')).estado).toBe(401);
    // Queda en la auditoría con el motivo.
    const aud = await m.DB.prepare(
      "SELECT despues_json AS detalle FROM auditoria_admin WHERE accion = 'agente.operaciones.celular'",
    ).first<{ detalle: string }>();
    expect(aud?.detalle).toContain('412 y su número es 422');
    // Solo los cuatro finales del número, nunca el número entero.
    expect(aud?.detalle).not.toContain('5550142');
    // Y le salió (o quedó anotada) la bienvenida al número nuevo.
    const n = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM rezagados_mensajes WHERE paso = 'operaciones_bienvenida' AND origen LIKE ?",
    )
      .bind(`operador:${op}:%`)
      .first<{ n: number }>();
    expect(Number(n?.n)).toBe(2);
  });

  it('un Gerente de Operaciones de otro Gerente no se corrige por esta ficha', async () => {
    const m = await mundo();
    expect((await m.ciudad()).estado).toBe(200);
    const a = await m.agente('Carla Mendoza');
    const b = await m.agente('Luis Pérez');
    const r = await alta(m, a.cookie, '0414-5550166');
    const x = await m.admin('PUT', `agentes/${b.id}/operaciones/${r.datos.id}/telefono`, {
      telefono: REAL,
      motivo: 'Prueba',
    });
    expect(x.estado).toBe(404);
  });
});

import { describe, expect, it } from 'vitest';
import { FOTO_PRUEBA } from './pruebas/ayuda';
import { PIN_PRUEBA, type Mundo, mundo } from './pruebas/agentesMundo';

/**
 * C-OPERACIONES-PERFIL (8 dic 2026, Richard) — todos los países; el RIF y el pago móvil, solo donde
 * el país usa pago móvil (Venezuela). El alta del Gerente de Operaciones pide SOLO nombre y apellido,
 * su WhatsApp y la ciudad. Lo demás lo llena él en «Mi perfil» con su avance (3 de 7). Nada lo frena,
 * salvo vender saldo sin pago móvil. El Gerente de Zona y el superadmin ven qué le falta.
 */

const PIN_OP = '3691';
const OP_TEL = '0414-9990011';
const PAGO_MOVIL = {
  banco: '0102',
  telefono: '0414-9990011',
  documento: 'V-12345678',
  titular: 'Carlos Ramírez',
};

async function entrarOperador(m: Mundo, telefono = OP_TEL) {
  const r = await m.e.m.llamar('POST', '/datos/agent/login/phone', { telefono });
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  const v = await m.e.m.llamar(
    'POST',
    '/datos/agent/verify',
    { codigo: r.datos.codigoPrueba },
    undefined,
    { cookie: m.galleta(r.res) },
  );
  expect(v.estado, JSON.stringify(v.datos)).toBe(200);
  const op = m.galleta(v.res);
  expect((await m.como(op, 'POST', 'pin', { pin: PIN_OP })).estado).toBe(200);
  return op;
}

async function escenario() {
  const m = await mundo();
  expect((await m.ciudad()).estado).toBe(200);
  const a = await m.agente('José Martínez');
  expect((await m.fondo(a.id, 40_000)).estado).toBe(200);
  const c = await m.conductor('Luis Gómez', 40_000);
  const lista = await m.como(a.cookie, 'GET', 'operations');
  expect(lista.datos.ciudades).toHaveLength(1);
  const zonaId = lista.datos.ciudades[0].id as string;
  // El alta mínima: nombre y apellido, su WhatsApp de siempre y la ciudad. Nada más.
  const alta = await m.como(a.cookie, 'POST', 'operations', {
    nombre: 'carlos ramírez',
    telefono: OP_TEL,
    zonaId,
    pin: PIN_PRUEBA,
  });
  expect(alta.estado, JSON.stringify(alta.datos)).toBe(201);
  const op = await entrarOperador(m);
  return { m, a, c, op, opId: alta.datos.id as string, zonaId };
}

const subir = (m: Mundo, cookie: string, tipo: string) =>
  m.e.m.crudo(`/datos/agent/profile/photo/${tipo}`, {
    method: 'POST',
    body: FOTO_PRUEBA as BodyInit,
    headers: { cookie, 'content-type': 'image/png' },
  });

describe('C-OPERACIONES-PERFIL: alta mínima y «Mi perfil» del Gerente de Operaciones', () => {
  it('el alta pide solo nombre, WhatsApp y ciudad; cada casilla con su tipo', async () => {
    const { m, a, zonaId } = await escenario();
    const lista = await m.como(a.cookie, 'GET', 'operations');
    const p = lista.datos.personas[0];
    // Nombre propio, sin parte (0 %) ni topes propios: eso se pone después en «Cambiar».
    expect(p).toMatchObject({ nombre: 'Carlos Ramírez', parteBp: 0, topeVentaDia: null });
    expect(p.perfil).toEqual({
      hechos: 0,
      total: 7,
      faltan: ['foto', 'cedula', 'rif', 'correo', 'direccion', 'horario', 'pagoMovil'],
    });
    const malos: [Record<string, unknown>, number][] = [
      [{ nombre: 'ana@correo.com', telefono: '0414-9990022', zonaId }, 400],
      [{ nombre: 'Ana Pérez', telefono: '0414-9990022', zonaId: 'otra-zona' }, 422],
      [{ nombre: 'Ana Pérez', telefono: '0414-9990022' }, 400],
      [{ nombre: 'Ana Pérez', telefono: 'abc', zonaId }, 400],
    ];
    for (const [cuerpo, estado] of malos)
      expect(
        (await m.como(a.cookie, 'POST', 'operations', { ...cuerpo, pin: PIN_PRUEBA })).estado,
        JSON.stringify(cuerpo),
      ).toBe(estado);
  });

  it('él llena su perfil (3 de 7, 7 de 7); casillas malas no pasan; nada lo frena salvo vender', async () => {
    const { m, a, c, op } = await escenario();
    // Sin perfil: entra y trabaja (busca conductores, mira su caja), pero no vende saldo.
    expect((await m.como(op, 'POST', 'drivers/find', { telefono: c.telefono })).estado).toBe(200);
    expect((await m.como(op, 'GET', 'cash')).estado).toBe(200);
    const sinPago = await m.como(op, 'POST', 'sales', {
      conductorId: c.id,
      monto: 2_000,
      idem: 'venta-sin-pago-1',
      pin: PIN_OP,
    });
    expect(sinPago.estado).toBe(409);
    expect(sinPago.datos.campo).toBe('pagoMovil');
    // Su inicio trae la tarjeta «Completa tu perfil».
    const yo = await m.como(op, 'GET', 'me');
    expect(yo.datos.agente.operaciones.perfil).toMatchObject({ hechos: 0, total: 7 });
    // Casillas con su tipo.
    const malas: [Record<string, unknown>, string][] = [
      [{ correo: 'carlos@' }, 'correo'],
      [{ direccion: '12' }, 'direccion'],
      [{ horario: '..' }, 'horario'],
      [{ pagoMovil: { ...PAGO_MOVIL, banco: '9999' } }, 'pmBanco'],
      [{ pagoMovil: { ...PAGO_MOVIL, telefono: '12' } }, 'pmTelefono'],
      [{ pagoMovil: { ...PAGO_MOVIL, documento: '12345678' } }, 'pmDocumento'],
      [{ pagoMovil: { ...PAGO_MOVIL, titular: 'carlos@correo.com' } }, 'pmTitular'],
    ];
    for (const [cuerpo, campo] of malas) {
      const r = await m.como(op, 'PUT', 'profile', cuerpo);
      // 400: el formato no pasa la validación; 422: el dato no sirve. Siempre con su casilla.
      expect([400, 422], JSON.stringify(cuerpo)).toContain(r.estado);
      expect(r.datos.campo ?? campo, JSON.stringify(r.datos)).toBe(campo);
    }
    // 3 de 7.
    expect((await subir(m, op, 'foto')).status).toBe(201);
    const tres = await m.como(op, 'PUT', 'profile', {
      correo: 'Carlos@Ejemplo.com',
      horario: 'Lunes a sábado, 8:00 a 18:00',
    });
    expect(tres.estado, JSON.stringify(tres.datos)).toBe(200);
    expect(tres.datos.avance).toMatchObject({ hechos: 3, total: 7 });
    expect(tres.datos.datos.correo).toBe('carlos@ejemplo.com');
    // Lo demás: cédula, RIF, dirección con su punto y pago móvil → 7 de 7.
    expect((await subir(m, op, 'cedula')).status).toBe(201);
    expect((await subir(m, op, 'rif')).status).toBe(201);
    expect((await subir(m, op, 'otra')).status).toBe(404);
    const todo = await m.como(op, 'PUT', 'profile', {
      direccion: 'Avenida Principal, local 3',
      lat: 8.62,
      lng: -71.65,
      pagoMovil: PAGO_MOVIL,
    });
    expect(todo.datos.avance).toEqual({ hechos: 7, total: 7, faltan: [] });
    expect(todo.datos.datos.pagoMovil).toMatchObject({
      banco: '0102',
      bancoNombre: 'Banco de Venezuela',
      documento: 'V-12345678',
      titular: 'Carlos Ramírez',
    });
    // Con pago móvil, vende.
    const venta = await m.como(op, 'POST', 'sales', {
      conductorId: c.id,
      monto: 2_000,
      idem: 'venta-con-pago-1',
      pin: PIN_OP,
    });
    expect(venta.estado, JSON.stringify(venta.datos)).toBe(201);
    // Su foto es suya: la ve él y su Gerente, nunca un enlace público.
    const suya = await m.e.m.crudo('/datos/agent/profile/photo/cedula', {
      headers: { cookie: op },
    });
    expect(suya.status).toBe(200);
    expect(suya.headers.get('cache-control')).toContain('private');
    // El Gerente de Zona no tiene «Mi perfil» (sus datos van en «Datos para mi equipo»).
    expect((await m.como(a.cookie, 'GET', 'profile')).estado).toBe(403);
    expect((await m.como(a.cookie, 'PUT', 'profile', { horario: 'Todo el día' })).estado).toBe(403);
  });

  it('el Gerente de Zona y el superadmin ven qué le falta a cada uno', async () => {
    const { m, a, op, opId } = await escenario();
    expect((await subir(m, op, 'foto')).status).toBe(201);
    expect(
      (await m.como(op, 'PUT', 'profile', { correo: 'carlos@ejemplo.com', horario: 'De 8 a 6' }))
        .estado,
    ).toBe(200);
    const lista = await m.como(a.cookie, 'GET', 'operations');
    expect(lista.datos.personas[0].perfil).toEqual({
      hechos: 3,
      total: 7,
      faltan: ['cedula', 'rif', 'direccion', 'pagoMovil'],
    });
    const ficha = await m.como(a.cookie, 'GET', `operations/${opId}`);
    expect(ficha.datos.perfil).toMatchObject({
      pagoMovilDelPais: true,
      datos: {
        correo: 'carlos@ejemplo.com',
        horario: 'De 8 a 6',
        fotos: { foto: true, cedula: false, rif: false },
      },
      avance: { hechos: 3, total: 7 },
    });
    // Ve su foto; la de otro Gerente, nunca.
    const foto = await m.e.m.crudo(`/datos/agent/operations/${opId}/photo/foto`, {
      headers: { cookie: a.cookie },
    });
    expect(foto.status).toBe(200);
    const otro = await m.agente('Otra Persona');
    const ajena = await m.e.m.crudo(`/datos/agent/operations/${opId}/photo/foto`, {
      headers: { cookie: otro.cookie },
    });
    expect(ajena.status).toBe(404);
    // El superadmin, en la ficha del Gerente.
    const sa = await m.admin('GET', `agentes/${a.id}`);
    expect(sa.estado).toBe(200);
    expect(JSON.stringify(sa.datos)).toContain('"faltan":["cedula","rif","direccion","pagoMovil"]');
  });
});

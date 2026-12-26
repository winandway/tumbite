import { afterEach, describe, expect, it, vi } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';
import { usarTransporteCorreo } from './correo';
import type { Env } from './env';
import {
  AJUSTES_REZAGADOS_DE_FABRICA,
  PLANTILLAS_DE_FABRICA,
  correrRezagados,
  guardarAjustesRezagados,
  leerAjustesRezagados,
} from './rezagados';
import { guardarEstadoPlantilla } from './whatsappFalta';
import { PLANTILLA_FALTA_NOMBRE } from './whatsappPlantillaFalta';
import {
  TOPE_DIARIO_FOTO_VEHICULO,
  ciudadesFotoVehiculo,
  MAXIMO_CIUDADES_FOTO_VEHICULO,
  gastoDelDiaPorCiudades,
  guardarZonasFotoVehiculo,
  leTocaRecordatorio,
  leerZonasFotoVehiculo,
  zonasSoloFotoVehiculo,
} from './recordatorioFotoVehiculo';

/**
 * C-VEHICULO-SIN-FOTOS (26 dic 2026) — todos los países. El recordatorio de la foto del vehículo
 * con su interruptor por ciudad: nace apagado fuera de las ciudades que ya tenían los recordatorios
 * del registro, y encenderlo en una ciudad manda SOLO ese recordatorio.
 */
function correos() {
  const lista: { para: string; asunto: string }[] = [];
  usarTransporteCorreo(async (_e, init) => {
    const c = JSON.parse(String(init.body)) as { to: { address: string }[]; subject: string };
    lista.push({ para: c.to[0]!.address, asunto: c.subject });
    return new Response('{"success":true,"message_id":"m-ejemplo"}', { status: 200 });
  });
  return lista;
}
afterEach(() => {
  usarTransporteCorreo(null);
  vi.unstubAllGlobals();
});
/** Meta va simulado: ninguna prueba le habla a Meta de verdad. */
function simularMeta() {
  const enviados: { para: string; falta: string }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('graph.facebook.com') && init?.method === 'POST') {
      const b = JSON.parse(String(init.body)) as {
        to: string;
        template: { components: { parameters: { text: string }[] }[] };
      };
      enviados.push({ para: b.to, falta: b.template.components[0]!.parameters[1]!.text });
      return new Response(JSON.stringify({ messages: [{ id: `wamid.foto${enviados.length}` }] }), {
        status: 200,
      });
    }
    return new Response('{}', { status: 200 });
  });
  return enviados;
}
const META = {
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
  META_APP_SECRET: 'secreto-de-la-app-de-prueba',
};
const dentroDe = (horas: number) => new Date(Date.now() + horas * 3_600_000);
const POLITICA = {
  dias: 30,
  paraEmpezar: ['cara'],
  exentos: ['antecedentes', 'antecedentes_pasajeros'],
  asistente: true,
  aprobacionAutomatica: false,
  sinReverso: ['doc_reverso', 'licencia_reverso'],
  reversoOpcional: ['licencia_reverso'],
};

async function escenario(extra: Record<string, unknown> = {}) {
  const m = mundo(extra, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  expect((await abrirCaracas({ m, admin, cliente })).estado).toBe(201);
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  // C-FOTO-VEHICULO-PARA-EMPEZAR encendido: la foto del frente frena a las cuentas nuevas.
  expect(
    (
      await equipo('PUT', '/datos/admin/paises/VE', {
        plazoPapeles: { ...POLITICA, fotoVehiculoDesde: '2020-01-01 00:00:00' },
      })
    ).estado,
  ).toBe(200);
  /** Un conductor con la identidad aprobada; con `moto`, su vehículo guardado y sin fotos. */
  async function conductor(nombre: string, moto: boolean, conIdentidad = true) {
    const rep = await m.cuenta('repartidor', nombre);
    const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
      m.llamar(metodo, ruta, cuerpo, rep.token);
    expect((await yo('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id })).estado).toBe(200);
    if (conIdentidad)
      await m.DB.prepare(
        "INSERT INTO kyc (usuario_id, estado, doc_frente, selfie, enviado_en, revisado_en) VALUES (?, 'aprobado', 'kyc/doc', 'kyc/cara', datetime('now', '-2 hours'), datetime('now'))",
      )
        .bind(rep.id)
        .run();
    for (const p of ['foto_cara', 'foto_documento', 'foto_licencia', 'enviado'])
      await m.DB.prepare('INSERT OR IGNORE INTO embudo_cuenta (usuario_id, paso) VALUES (?, ?)')
        .bind(rep.id, p)
        .run();
    await m.DB.prepare(
      "UPDATE usuarios SET idioma = 'es', correo_confirmado_en = '2026-11-01 10:00:00' WHERE id = ?",
    )
      .bind(rep.id)
      .run();
    if (moto) {
      const v = await yo('POST', '/datos/conductor/vehiculos', {
        tipo: 'moto',
        marca: 'Motos Divoox',
        modelo: 'M150',
        anio: 2023,
        color: 'Negro',
        placa: `AB${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`,
        placaEstado: 'FL',
      });
      expect(v.estado).toBeLessThan(300);
      await m.DB.prepare('INSERT OR IGNORE INTO embudo_cuenta (usuario_id, paso) VALUES (?, ?)')
        .bind(rep.id, 'vehiculo')
        .run();
    }
    return rep;
  }
  // Todo apagado, como nace una ciudad nueva: de día a cualquier hora, para no depender del reloj.
  await guardarAjustesRezagados(m.DB, {
    ...AJUSTES_REZAGADOS_DE_FABRICA,
    horaDesde: 0,
    horaHasta: 24,
    zonas: {},
  });
  const env = { DB: m.DB, ...m.extra, YAD_TOKEN: 'token-de-prueba' } as unknown as Env;
  return { m, admin, equipo, conductor, env };
}

describe('C-VEHICULO-SIN-FOTOS: el recordatorio de la foto del vehículo, por ciudad', () => {
  it('nace apagado: sin encender la ciudad, a nadie le llega nada', async () => {
    const s = await escenario();
    const enviados = correos();
    await s.conductor('Marina Ejemplo', true);
    expect(await leerZonasFotoVehiculo(s.m.DB)).toEqual([]);
    const r = await correrRezagados(s.env, s.m.DB, dentroDe(4));
    expect(r.enviados).toBe(0);
    expect(enviados).toEqual([]);
  });

  it('encendida la ciudad, le llega SOLO a quien le falta la foto, y solo ese recordatorio', async () => {
    const s = await escenario();
    const enviados = correos();
    const conMoto = await s.conductor('Marina Ejemplo', true);
    const sinVehiculo = await s.conductor('Pablo Ejemplo', false);
    await guardarZonasFotoVehiculo(s.m.DB, [CCS.id]);
    await correrRezagados(s.env, s.m.DB, dentroDe(4));
    expect(enviados.map((c) => c.asunto)).toEqual([PLANTILLAS_DE_FABRICA.foto_vehiculo.es.asunto]);
    const { results } = await s.m.DB.prepare(
      "SELECT usuario_id, paso FROM rezagados_mensajes WHERE origen = 'auto' AND canal != 'equipo'",
    ).all<{ usuario_id: string; paso: string }>();
    // Una fila por canal (correo, SMS…), todas de ella y todas del paso de la foto.
    expect([...new Set(results.map((x) => x.usuario_id))]).toEqual([conMoto.id]);
    expect([...new Set(results.map((x) => x.paso))]).toEqual(['foto_vehiculo']);
    expect(results.some((x) => x.usuario_id === sinVehiculo.id)).toBe(false);
    // Los demás recordatorios del registro de esa ciudad siguen como estaban: apagados.
    expect((await leerAjustesRezagados(s.m.DB)).zonas).toEqual({});
    // Y en la misma vuelta no se repite (uno al día por persona como mucho).
    await correrRezagados(s.env, s.m.DB, dentroDe(5));
    expect(enviados).toHaveLength(1);
  });

  it('tiene su cupo propio: sale aunque el tope del día de las demás ciudades esté agotado, y con el suyo agotado no sale', async () => {
    const s = await escenario();
    const enviados = correos();
    const marina = await s.conductor('Marina Ejemplo', true);
    await guardarAjustesRezagados(s.m.DB, {
      ...(await leerAjustesRezagados(s.m.DB)),
      topeDiario: 0,
    });
    await guardarZonasFotoVehiculo(s.m.DB, [CCS.id]);
    // Su cupo del día ya gastado (por otra persona de la misma ciudad): no sale nada.
    const otro = await s.conductor('Pablo Ejemplo', false);
    for (let i = 0; i < TOPE_DIARIO_FOTO_VEHICULO; i++)
      await s.m.DB.prepare(
        `INSERT INTO rezagados_mensajes (id, usuario_id, paso, canal, origen, numero, estado, texto, creado_en)
         VALUES (?, ?, 'foto_vehiculo', 'correo', 'auto', 1, 'enviado', 'x', datetime('now', '+3 hours'))`,
      )
        .bind(`rm-${i}`, otro.id)
        .run();
    const hace = (h: number) =>
      new Date(Date.now() + h * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');
    // Lo de la ciudad «solo foto» va a SU cuenta y no a la de las ciudades con todo encendido.
    expect(await gastoDelDiaPorCiudades(s.m.DB, hace(-20), [CCS.id])).toEqual({
      resto: 0,
      aparte: { deCobro: TOPE_DIARIO_FOTO_VEHICULO, whatsapp: 0 },
    });
    // Si esa ciudad no estuviera aparte, sí contaría para el tope de siempre.
    expect((await gastoDelDiaPorCiudades(s.m.DB, hace(-20), ['OTRA-CIUDAD'])).resto).toBe(
      TOPE_DIARIO_FOTO_VEHICULO,
    );
    const lleno = await correrRezagados(s.env, s.m.DB, dentroDe(4));
    expect(lleno.tope).toBe(true);
    expect(enviados).toEqual([]);
    // Con el cupo libre sale, aunque el tope del día de las ciudades con todo encendido sea cero.
    await s.m.DB.prepare("DELETE FROM rezagados_mensajes WHERE id LIKE 'rm-%'").run();
    await correrRezagados(s.env, s.m.DB, dentroDe(4));
    expect(enviados).toHaveLength(1);
    const f = await s.m.DB.prepare(
      "SELECT DISTINCT usuario_id FROM rezagados_mensajes WHERE origen = 'auto' AND canal != 'equipo'",
    ).all<{ usuario_id: string }>();
    expect(f.results.map((x) => x.usuario_id)).toEqual([marina.id]);
  });

  it('lo que sale en una ciudad aparte no le quita cupo a una ciudad con todo encendido', async () => {
    const s = await escenario();
    const enviados = correos();
    await s.conductor('Marina Ejemplo', true);
    // La ciudad de Marina tiene todos los recordatorios encendidos, con un tope del día pequeño.
    await guardarAjustesRezagados(s.m.DB, {
      ...(await leerAjustesRezagados(s.m.DB)),
      zonas: { [CCS.id]: 'encendido' },
      topeDiario: 5,
    });
    // Otra ciudad va aparte y ya gastó su cupo entero hoy.
    const APARTE = 'VE-BOL-EJEMPLO';
    await s.m.DB.prepare(
      "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES (?, 'Ciudad Ejemplo', 'VE', 'VES', 'America/Caracas', 8.3, -62.7, 20, 1)",
    )
      .bind(APARTE)
      .run();
    const otro = await s.m.cuenta('repartidor', 'Pablo Ejemplo');
    await s.m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?')
      .bind(APARTE, otro.id)
      .run();
    await guardarZonasFotoVehiculo(s.m.DB, [APARTE]);
    for (let i = 0; i < TOPE_DIARIO_FOTO_VEHICULO; i++)
      await s.m.DB.prepare(
        `INSERT INTO rezagados_mensajes (id, usuario_id, paso, canal, origen, numero, estado, texto, creado_en)
         VALUES (?, ?, 'foto_vehiculo', 'correo', 'auto', 1, 'enviado', 'x', datetime('now', '+3 hours'))`,
      )
        .bind(`rm-${i}`, otro.id)
        .run();
    await correrRezagados(s.env, s.m.DB, dentroDe(4));
    // A Marina le llega igual: los sesenta de la otra ciudad no cuentan para el tope de la suya.
    expect(enviados).toHaveLength(1);
  });

  it('por WhatsApp también sale SOLO la foto del vehículo, y solo a quien le falta', async () => {
    const s = await escenario(META);
    correos();
    const meta = simularMeta();
    await guardarEstadoPlantilla(s.m.DB, PLANTILLA_FALTA_NOMBRE, 'es', {
      estado: 'APPROVED',
      categoria: 'UTILITY',
      motivo: null,
      fuente: 'meta',
    });
    const conWhatsapp = async (id: string, telefono: string) => {
      await s.m.DB.prepare(
        "UPDATE usuarios SET telefono = ?, telefono_verificado_en = datetime('now', '-1 hour') WHERE id = ?",
      )
        .bind(telefono, id)
        .run();
      await s.m.DB.prepare(
        `INSERT INTO codigos_telefono (usuario_id, telefono, codigo_hash, intentos, enviados_hoy, canal, referencia)
         VALUES (?, ?, '-', 5, 1, 'whatsapp', ?)
         ON CONFLICT(usuario_id) DO UPDATE SET telefono = excluded.telefono, canal = excluded.canal`,
      )
        .bind(id, telefono, `wamid.codigo-${id}`)
        .run();
    };
    const marina = await s.conductor('Marina Ejemplo', true);
    const pablo = await s.conductor('Pablo Ejemplo', false);
    await conWhatsapp(marina.id, '+584121234567');
    await conWhatsapp(pablo.id, '+584121234568');
    // Tiene la moto sin foto, pero por WhatsApp lo primero que le falta es otra cosa (su identidad):
    // en una ciudad «solo foto» no le sale ese otro mensaje.
    const sinIdentidad = await s.conductor('Camila Ejemplo', true, false);
    await conWhatsapp(sinIdentidad.id, '+584121234569');
    // Sin encender la ciudad: nada.
    await correrRezagados(s.env, s.m.DB, dentroDe(4));
    expect(meta).toEqual([]);
    await guardarZonasFotoVehiculo(s.m.DB, [CCS.id]);
    const r = await correrRezagados(s.env, s.m.DB, dentroDe(4));
    expect(r.whatsapp).toBe(1);
    expect(meta).toHaveLength(1);
    expect(meta[0]!.para).toBe('584121234567');
    expect(meta[0]!.falta).toMatch(/foto/);
    const { results } = await s.m.DB.prepare(
      "SELECT usuario_id, paso FROM rezagados_mensajes WHERE canal = 'whatsapp'",
    ).all<{ usuario_id: string; paso: string }>();
    expect(results).toEqual([{ usuario_id: marina.id, paso: 'foto_vehiculo' }]);
    expect(meta.some((x) => x.para === '584121234569')).toBe(false);
  });

  it('la pieza que decide: en una ciudad «solo foto» no sale ningún otro paso', () => {
    const r = {
      encendidas: new Set(['VE-A']),
      autorizados: new Set(['u-autorizado']),
      soloFoto: new Set(['VE-B']),
    };
    expect(leTocaRecordatorio({ id: 'u1', zona: 'VE-A', paso: 'fotos' }, r)).toBe(true);
    expect(leTocaRecordatorio({ id: 'u2', zona: 'VE-B', paso: 'foto_vehiculo' }, r)).toBe(true);
    expect(leTocaRecordatorio({ id: 'u3', zona: 'VE-B', paso: 'fotos' }, r)).toBe(false);
    expect(leTocaRecordatorio({ id: 'u4', zona: 'VE-B', paso: null }, r)).toBe(false);
    expect(leTocaRecordatorio({ id: 'u5', zona: 'VE-C', paso: 'foto_vehiculo' }, r)).toBe(false);
    expect(leTocaRecordatorio({ id: 'u-autorizado', zona: 'VE-C', paso: 'fotos' }, r)).toBe(true);
    // Una ciudad que ya tiene todo encendido no se cuenta dos veces.
    expect(zonasSoloFotoVehiculo({ zonas: { 'VE-A': 'encendido' } }, ['VE-A', 'VE-B'])).toEqual([
      'VE-B',
    ]);
  });

  it('el tablero cuenta a cuántos les llegaría sin mandar nada, y el interruptor queda en la auditoría', async () => {
    const s = await escenario();
    const enviados = correos();
    await s.conductor('Marina Ejemplo', true);
    await s.conductor('Pablo Ejemplo', false);
    const antes = await s.equipo('GET', '/datos/admin/recordatorio-foto-vehiculo');
    expect(antes.estado).toBe(200);
    const fila = antes.datos.ciudades.find((c: { zonaId: string }) => c.zonaId === CCS.id);
    expect(fila).toMatchObject({ sinFotos: 1, conIdentidad: 1, alcanzables: 1, encendido: false });
    expect(await ciudadesFotoVehiculo(s.m.DB)).toEqual(antes.datos.ciudades);
    const r = await s.equipo('PUT', '/datos/admin/recordatorio-foto-vehiculo', {
      zonaId: CCS.id,
      encender: true,
    });
    expect(r.estado).toBe(200);
    expect(r.datos.ciudades.find((c: { zonaId: string }) => c.zonaId === CCS.id)).toMatchObject({
      encendido: true,
      todoEncendido: false,
    });
    expect(await leerZonasFotoVehiculo(s.m.DB)).toEqual([CCS.id]);
    const audit = await s.m.DB.prepare(
      "SELECT objeto FROM auditoria_admin WHERE accion = 'recordatorio_foto_vehiculo'",
    ).first<{ objeto: string }>();
    expect(audit?.objeto).toBe(`zona:${CCS.id}`);
    // Mirar y encender no mandan nada: los mensajes salen en la vuelta del reloj.
    expect(enviados).toEqual([]);
    const apagar = await s.equipo('PUT', '/datos/admin/recordatorio-foto-vehiculo', {
      zonaId: CCS.id,
      encender: false,
    });
    expect(apagar.estado).toBe(200);
    expect(await leerZonasFotoVehiculo(s.m.DB)).toEqual([]);
  });

  it('con el máximo de ciudades aparte no deja encender otra, y la vuelta del reloj nunca pasa de ese máximo', async () => {
    const s = await escenario();
    const muchas = Array.from(
      { length: MAXIMO_CIUDADES_FOTO_VEHICULO },
      (_, i) => `VE-EJEMPLO-${String(i).padStart(3, '0')}`,
    );
    await guardarZonasFotoVehiculo(s.m.DB, muchas);
    const r = await s.equipo('PUT', '/datos/admin/recordatorio-foto-vehiculo', {
      zonaId: CCS.id,
      encender: true,
    });
    expect(r.estado).toBe(409);
    expect(await leerZonasFotoVehiculo(s.m.DB)).toHaveLength(MAXIMO_CIUDADES_FOTO_VEHICULO);
    // Apagar siempre se puede.
    expect(
      (
        await s.equipo('PUT', '/datos/admin/recordatorio-foto-vehiculo', {
          zonaId: muchas[0],
          encender: false,
        })
      ).estado,
    ).toBeLessThan(500);
    expect(zonasSoloFotoVehiculo({ zonas: {} }, [...muchas, 'VE-DE-MAS'])).toHaveLength(
      MAXIMO_CIUDADES_FOTO_VEHICULO,
    );
  });

  it('una ciudad con todos los recordatorios encendidos no se toca desde aquí', async () => {
    const s = await escenario();
    await guardarAjustesRezagados(s.m.DB, {
      ...AJUSTES_REZAGADOS_DE_FABRICA,
      zonas: { [CCS.id]: 'encendido' },
    });
    const r = await s.equipo('PUT', '/datos/admin/recordatorio-foto-vehiculo', {
      zonaId: CCS.id,
      encender: false,
    });
    expect(r.estado).toBe(409);
    const lista = await s.equipo('GET', '/datos/admin/recordatorio-foto-vehiculo');
    expect(lista.datos.ciudades.find((c: { zonaId: string }) => c.zonaId === CCS.id)).toMatchObject(
      { encendido: true, todoEncendido: true },
    );
  });

  it('una ciudad que no existe no se enciende', async () => {
    const s = await escenario();
    const r = await s.equipo('PUT', '/datos/admin/recordatorio-foto-vehiculo', {
      zonaId: 'XX-NO-EXISTE',
      encender: true,
    });
    expect(r.estado).toBe(404);
    expect(await leerZonasFotoVehiculo(s.m.DB)).toEqual([]);
  });
});

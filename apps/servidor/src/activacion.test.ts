import { abrirPedido, cumplirPedidos } from './pedidosReemplazo';
import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas, subirA } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';
import { aptosDeVarios, avisarSiQuedoActivo, barraActivacion } from './activacion';
import { faltanDeBarra } from './kycSimple';
import type { Env } from './env';

/**
 * C-BARRA-ACTIVACION y C-VERIFICACION-UNICA (23 nov 2026, Richard: «al llegar al final, yo de mi lado
 * estaría seguro que su moto ya puede recibir carreras»). La barra dice lo MISMO que el reparto, en
 * los dos sentidos, y Verificaciones es un pendiente por conductor cuyo número baja al decidir.
 */
async function escenario({ conSaldo = true }: { conSaldo?: boolean } = {}) {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  const e = { m, admin, cliente };
  expect((await abrirCaracas(e)).estado).toBe(201);
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  const rep = await m.cuenta('repartidor', 'Conductor de ejemplo');
  const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, rep.token);
  expect((await yo('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id })).estado).toBe(200);
  await yo('GET', '/datos/conductor/verificacion');
  // Su identidad ya aprobada: lo único por decidir es la moto (el caso real de Tucaní).
  await m.DB.prepare(
    "INSERT INTO kyc (usuario_id, estado, doc_frente, selfie, enviado_en, revisado_en) VALUES (?, 'aprobado', 'kyc/doc', 'kyc/cara', datetime('now', '-2 hours'), datetime('now'))",
  )
    .bind(rep.id)
    .run();
  const v = await yo('POST', '/datos/conductor/vehiculos', {
    tipo: 'moto',
    marca: 'Motos Divoox',
    modelo: 'M150',
    anio: 2023,
    color: 'Negro',
    placa: `AB${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`,
    placaEstado: 'FL',
  });
  const id = v.datos.id as string;
  // Un conductor listo de verdad tiene saldo para la comisión (C-SALDO-OFERTAS, C-BARRA-SALDO).
  if (conSaldo)
    await m.DB.prepare(
      "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia) VALUES (?, ?, 'prepago', 'VE', 'USD', 10000, 'recarga', ?)",
    )
      .bind(`rec-${rep.id}`, rep.id, `rec-${rep.id}`)
      .run();
  await subirA(e, `/datos/conductor/vehiculos/${id}/documentos?tipo=registro`, rep.token);
  const aprobarMoto = async () => {
    const cola = await equipo('GET', '/datos/admin/vehiculos?estado=en_revision');
    const fila = cola.datos.vehiculos.find((x: { id: string }) => x.id === id);
    for (const d of fila.documentos)
      await equipo('PUT', `/datos/admin/vehiculos/${id}/documentos/${d.id}`, {
        estado: 'aprobado',
        venceEn: '2030-01-01',
      });
    expect(
      (await equipo('PUT', `/datos/admin/vehiculos/${id}`, { estado: 'aprobado' })).estado,
    ).toBe(200);
  };
  /** Lo que haría el reparto si se conectara ahora mismo (la vista real, conectado). */
  const elegibleConectado = async () => {
    await m.DB.prepare(
      "UPDATE repartidores SET conectado = 1, lat = 10.5, lng = -66.9, ubicacion_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(rep.id)
      .run();
    const f = await m.DB.prepare('SELECT 1 AS si FROM conductores_elegibles WHERE conductor_id = ?')
      .bind(rep.id)
      .first<{ si: number }>();
    await m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
      .bind(rep.id)
      .run();
    return Boolean(f);
  };
  const menu = async () => {
    const r = await equipo('GET', '/datos/panel/avisos');
    return (
      (r.datos.menu as { clave: string; cantidad: number }[]).find(
        (x) => x.clave === 'verifications',
      )?.cantidad ?? 0
    );
  };
  return { m, rep, id, equipo, aprobarMoto, elegibleConectado, menu };
}

describe('C-BARRA-ACTIVACION: la barra dice lo mismo que el reparto', () => {
  it('moto en revisión: «todavía no», falta que el equipo apruebe la moto, y el reparto no lo toma', async () => {
    const s = await escenario();
    const b = await barraActivacion(s.m.DB, s.rep.id);
    expect(b.listo).toBe(false);
    expect(b.recibiendo).toBe(false);
    expect(b.siguiente?.clave).toBe('vehiculo_aprobado');
    expect(b.siguiente?.quien).toBe('equipo');
    expect(b.pasos.find((p) => p.clave === 'identidad')?.estado).toBe('hecho');
    expect(await s.elegibleConectado()).toBe(false);
  });

  it('al aprobar la moto: «ya puede», el reparto lo toma al conectarse, y la lista lo marca listo', async () => {
    const s = await escenario();
    await s.aprobarMoto();
    const b = await barraActivacion(s.m.DB, s.rep.id);
    expect(b.listo).toBe(true);
    expect(b.servicios).toContain('moto');
    expect(b.siguiente?.clave).toBe('conectado');
    expect(b.pasos.filter((p) => p.estado !== 'hecho' && !p.opcional).map((p) => p.clave)).toEqual([
      'conectado',
    ]);
    expect(await s.elegibleConectado()).toBe(true);
    expect((await aptosDeVarios(s.m.DB, [s.rep.id])).has(s.rep.id)).toBe(true);
    const lista = await s.equipo('GET', '/datos/admin/repartidores?cuentas=todas');
    expect(lista.datos.repartidores.find((x: { id: string }) => x.id === s.rep.id)?.listo).toBe(
      true,
    );
    // Conectado de verdad: «recibiendo», nada pendiente.
    await s.m.DB.prepare(
      "UPDATE repartidores SET conectado = 1, lat = 10.5, lng = -66.9, ubicacion_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(s.rep.id)
      .run();
    const ya = await barraActivacion(s.m.DB, s.rep.id);
    expect(ya.recibiendo).toBe(true);
    expect(ya.siguiente).toBeNull();
  });

  // C-BARRA-SALDO (ensayo general, 24 nov 2026): conductor nuevo de El Vigía con todo aprobado y saldo
  // cero. El panel decía «10 de 11 · Ya puede recibir carreras de Envíos, Moto» y «Saldo para la
  // comisión · No lo frena»; Driver decía «así no te llegan»; el pasajero pidió y nadie recibió la
  // oferta (C-SALDO-OFERTAS la salta). La barra dice lo mismo que el reparto: el saldo SÍ frena.
  it('donde rige el prepago y no le alcanza el saldo, no está listo y el saldo es lo que falta', async () => {
    const s = await escenario({ conSaldo: false });
    await s.m.DB.prepare(
      `INSERT OR IGNORE INTO politicas_financieras (id, servicio, tipo_cuenta, pais, modalidad, moneda, regla_json, vigente_desde, revision_legal_aprobada)
       VALUES ('pol-ride-ve', 'ride', 'conductor', 'VE', 'prepago', 'USD', '{"tipo":"porcentaje","pb":1000}', datetime('now', '-1 day'), 1)`,
    ).run();
    await s.aprobarMoto();
    const b = await barraActivacion(s.m.DB, s.rep.id);
    const saldo = b.pasos.find((p) => p.clave === 'saldo');
    expect(saldo?.estado).toBe('pendiente');
    expect(saldo?.opcional).toBe(false);
    expect(b.listo).toBe(false);
    expect(b.servicios).not.toContain('moto');
    expect(b.siguiente?.clave).toBe('saldo');
    // Con saldo para la comisión, vuelve a estar listo.
    await s.m.DB.prepare(
      "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia) VALUES ('rec-ve', ?, 'prepago', 'VE', 'USD', 10000, 'recarga', 'rec-ve')",
    )
      .bind(s.rep.id)
      .run();
    const con = await barraActivacion(s.m.DB, s.rep.id);
    expect(con.listo).toBe(true);
    expect(con.pasos.find((p) => p.clave === 'saldo')?.estado).toBe('hecho');
  });

  it('en cada estado, «listo» es exactamente lo que el reparto haría (y al revés)', async () => {
    const s = await escenario();
    await s.aprobarMoto();
    const estados = [
      'UPDATE repartidores SET vehiculo_activo_id = NULL WHERE usuario_id = ?',
      "UPDATE vehiculos SET estado = 'suspendido', motivo = 'Revisión' WHERE conductor_id = ?",
    ];
    for (const sql of estados) {
      const t = await escenario();
      await t.aprobarMoto();
      await t.m.DB.prepare(sql).bind(t.rep.id).run();
      const b = await barraActivacion(t.m.DB, t.rep.id);
      expect(b.listo, sql).toBe(await t.elegibleConectado());
      expect(b.listo, sql).toBe(false);
      // Nunca «todo en verde» y «todavía no»: algo que no es conectarse está pendiente.
      expect(
        b.pasos.some((p) => p.estado !== 'hecho' && !p.opcional && p.clave !== 'conectado'),
        sql,
      ).toBe(true);
    }
    // Recorre muchos estados seguidos: en la nube lenta pasaba de los 5 s de siempre (1 dic 2026).
  }, 30_000);

  // C-APTO-SIN-CONECTAR (1 dic 2026, conductor real de Guayana): desconectarse de todos sus servicios
  // pone sus preferencias en 0. Eso no es «un requisito del equipo»: con solo conectarse trabaja.
  it('desconectado de todos sus servicios: listo, sin «requisito de su servicio»; solo le falta conectarse', async () => {
    const s = await escenario();
    await s.aprobarMoto();
    await s.m.DB.prepare('UPDATE preferencias_servicio SET activa = 0 WHERE conductor_id = ?')
      .bind(s.rep.id)
      .run();
    const b = await barraActivacion(s.m.DB, s.rep.id);
    expect(b.listo).toBe(true);
    expect(b.pasos.find((p) => p.clave === 'requisitos')).toBeUndefined();
    expect(b.pasos.filter((p) => p.estado !== 'hecho' && !p.opcional).map((p) => p.clave)).toEqual([
      'conectado',
    ]);
    expect(await aptosDeVarios(s.m.DB, [s.rep.id])).toEqual(new Set([s.rep.id]));
  });

  // C-WHATSAPP-FALTA-COHERENTE (4 dic 2026, caso Nefer Dario): a quien espera su ciudad no se le
  // inventa un «requisito del equipo» cuando su registro ya está completo. Su freno es la ciudad, y la
  // ficha dice «En espera de su ciudad»; el WhatsApp tampoco le manda «conéctate».
  it('en espera de su ciudad con el registro completo: sin «requisito del equipo» inventado', async () => {
    const s = await escenario();
    await s.aprobarMoto();
    await s.m.DB.prepare(
      `UPDATE usuarios SET zona_id = NULL, lugar_pais = 'VE', lugar_ciudad = 'Nueva Bolivia',
         lugar_espera = 1, telefono_verificado_en = datetime('now') WHERE id = ?`,
    )
      .bind(s.rep.id)
      .run();
    await s.m.DB.prepare(
      `UPDATE repartidores SET zona_id = 'US-FL-MIAMI', vehiculo_activo_id = ?,
         ciudad_elegida_en = NULL, ubicacion_en = NULL WHERE usuario_id = ?`,
    )
      .bind(s.id, s.rep.id)
      .run();
    // Sin la habilitación de su servicio (recién registrado): el reparto no lo toma, pero eso no es un
    // requisito del equipo; mientras espera su ciudad, el servicio no aplica.
    await s.m.DB.prepare('DELETE FROM habilitaciones WHERE conductor_id = ?').bind(s.rep.id).run();
    await s.m.DB.prepare('DELETE FROM plazo_papeles WHERE conductor_id = ?').bind(s.rep.id).run();
    const b = await barraActivacion(s.m.DB, s.rep.id);
    expect(b.enEspera).toBe(true);
    expect(b.listo).toBe(false);
    expect(b.pasos.find((p) => p.clave === 'requisitos')).toBeUndefined();
    expect(faltanDeBarra(b).filter((f) => f.quien === 'equipo')).toEqual([]);
  }, 30_000);

  it('el aviso «Ya puedes recibir carreras» sale una sola vez, al quedar listo; mirar no escribe', async () => {
    const s = await escenario();
    const marca = () =>
      s.m.DB.prepare('SELECT activacion_avisada_en AS en FROM repartidores WHERE usuario_id = ?')
        .bind(s.rep.id)
        .first<{ en: string | null }>();
    await barraActivacion(s.m.DB, s.rep.id);
    expect((await marca())?.en).toBeNull();
    await s.aprobarMoto();
    expect((await marca())?.en).toBeTruthy();
    expect(await avisarSiQuedoActivo({} as Env, s.m.DB, s.rep.id)).toBe(false);
  });

  it('el panel lee la barra; un conductor no', async () => {
    const s = await escenario();
    const r = await s.equipo('GET', `/datos/admin/conductores/${s.rep.id}/activacion`);
    expect(r.estado).toBe(200);
    const moto = r.datos.pasos.find((p: { clave: string }) => p.clave === 'vehiculo_aprobado');
    expect(moto).toMatchObject({ estado: 'pendiente', quien: 'equipo' });
    expect(r.datos.listo).toBe(false);
    const ajeno = await s.m.llamar(
      'GET',
      `/datos/admin/conductores/${s.rep.id}/activacion`,
      undefined,
      s.rep.token,
    );
    expect(ajeno.estado).toBe(403);
  });
});

describe('C-VERIFICACION-UNICA: un pendiente por conductor en Verificaciones', () => {
  it('la moto por aprobar de una cuenta que aún no se activa lo pone en «Cuentas nuevas» y en el número del menú; al aprobarla, baja', async () => {
    const s = await escenario();
    // C-DOS-BANDEJAS: todavía no tuvo su primera habilitación completa: es una cuenta nueva, no un papel suelto.
    const pend = await s.equipo('GET', '/datos/admin/kyc?estado=cuentas_nuevas&cuentas=todas');
    const fila = pend.datos.solicitudes.find((x: { id: string }) => x.id === s.rep.id);
    expect(fila?.porDecidir).toEqual(['vehiculo']);
    expect(fila?.enVerde).toBe(false);
    expect(pend.datos.totales).toMatchObject({ cuentas_nuevas: 1, por_revisar: 0 });
    // Lo que subió y cuándo (la moto, recién enviada: «Nuevo»).
    expect(fila?.subido).toMatchObject({ que: 'vehiculo:moto', nuevo: true });
    // El número del menú cuenta solo cuentas reales: este conductor lo es.
    expect(await s.menu()).toBe(1);
    await s.aprobarMoto();
    const despues = await s.equipo('GET', '/datos/admin/kyc?estado=cuentas_nuevas&cuentas=todas');
    expect(despues.datos.solicitudes.some((x: { id: string }) => x.id === s.rep.id)).toBe(false);
    expect(await s.menu()).toBe(0);
  });

  it('«más cerca de activarse» pone primero a quien le falta menos; por defecto, lo más nuevo arriba (C-DOS-BANDEJAS)', async () => {
    const s = await escenario();
    const otro = await s.m.cuenta('repartidor', 'Conductor sin moto');
    // Envió su identidad DESPUÉS de que la moto del primero llegara a revisión.
    await s.m.DB.prepare(
      "INSERT INTO kyc (usuario_id, estado, enviado_en) VALUES (?, 'pendiente', datetime('now', '+1 hours'))",
    )
      .bind(otro.id)
      .run();
    // C-BANDEJAS-ORDEN-REGISTRO: «Cuentas nuevas» ordena por el día de registro: el segundo se registró después.
    await s.m.DB.batch([
      s.m.DB.prepare(
        "UPDATE usuarios SET creado_en = datetime('now', '-5 hours') WHERE id = ?",
      ).bind(s.rep.id),
      s.m.DB.prepare(
        "UPDATE usuarios SET creado_en = datetime('now', '-1 hours') WHERE id = ?",
      ).bind(otro.id),
    ]);
    const ids = (r: { datos: { solicitudes: { id: string }[] } }) =>
      r.datos.solicitudes.map((x) => x.id);
    const nuevas = (q: string) =>
      s.equipo('GET', `/datos/admin/kyc?estado=cuentas_nuevas&cuentas=todas${q}`);
    // Los dos son cuentas nuevas (ninguno tuvo su primera habilitación): una bandeja, sin duplicados.
    expect(ids(await nuevas('&orden=cerca'))).toEqual([s.rep.id, otro.id]);
    // Por defecto, lo más nuevo arriba (C-DOS-BANDEJAS); «espera» pone primero al que más lleva.
    expect(ids(await nuevas(''))).toEqual([otro.id, s.rep.id]);
    expect(ids(await nuevas('&orden=nuevo'))).toEqual([otro.id, s.rep.id]);
    expect(ids(await nuevas('&orden=espera'))).toEqual([s.rep.id, otro.id]);
    // Y «Documentos por revisar» no los repite.
    expect(ids(await s.equipo('GET', '/datos/admin/kyc?estado=por_revisar&cuentas=todas'))).toEqual(
      [],
    );
  });
});

/**
 * C-KYC-UN-SOLO-LUGAR (6 dic 2026, Richard: «cuando yo le dé a ese filtro, todo el tiempo voy a andar
 * allí… muy confuso») — todos los países. Cada persona está en UN solo lugar de Verificaciones, según su
 * estado real, y ese lugar lo decide la MISMA función que pinta «Puede trabajar» en la ficha:
 * «Por revisar» (algo suyo subido y sin revisar, venga de donde venga), «Pueden trabajar» y «No pueden
 * trabajar todavía».
 */
describe('C-KYC-UN-SOLO-LUGAR: cada persona en un solo lugar de Verificaciones', () => {
  const ids = (r: { datos: { solicitudes: { id: string }[] } }) =>
    r.datos.solicitudes.map((x) => x.id);
  const POLITICA_VE = `INSERT OR IGNORE INTO politicas_financieras (id, servicio, tipo_cuenta, pais, modalidad, moneda, regla_json, vigente_desde, revision_legal_aprobada)
       VALUES ('pol-ride-ve', 'ride', 'conductor', 'VE', 'prepago', 'USD', '{"tipo":"porcentaje","pb":1000}', datetime('now', '-1 day'), 1)`;

  it('alguien que puede trabajar y sube un documento pasa a «Por revisar» (primero, con «Nuevo» y lo que subió), y sale de «Pueden trabajar»', async () => {
    const s = await escenario();
    await s.aprobarMoto();
    const antes = await s.equipo('GET', '/datos/admin/kyc?estado=pueden_trabajar&cuentas=todas');
    expect(antes.estado, JSON.stringify(antes.datos)).toBe(200);
    expect(ids(antes)).toEqual([s.rep.id]);
    await s.m.DB.prepare(
      "INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, estado) VALUES ('doc-extra', ?, 'licencia_conducir', 'conductores/x.jpg', 'pendiente')",
    )
      .bind(s.rep.id)
      .run();
    const revisar = await s.equipo('GET', '/datos/admin/kyc?estado=por_revisar&cuentas=todas');
    expect(ids(revisar)).toEqual([s.rep.id]);
    expect(revisar.datos.solicitudes[0].subido).toMatchObject({
      que: 'licencia_conducir',
      nuevo: true,
    });
    expect(revisar.datos.totales.por_revisar).toBe(1);
    expect(revisar.datos.totales.pueden_trabajar ?? 0).toBe(0);
    const pueden = await s.equipo('GET', '/datos/admin/kyc?estado=pueden_trabajar&cuentas=todas');
    expect(ids(pueden)).toEqual([]);
    // El número del menú es el de «Por revisar».
    expect(await s.menu()).toBe(1);
  });

  it('al aprobarle ese documento sale de «Por revisar» y vuelve a «Pueden trabajar»', async () => {
    const s = await escenario();
    await s.aprobarMoto();
    await s.m.DB.prepare(
      "INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, estado) VALUES ('doc-extra', ?, 'licencia_conducir', 'conductores/x.jpg', 'pendiente')",
    )
      .bind(s.rep.id)
      .run();
    expect(
      (await s.equipo('PUT', '/datos/admin/papeles-conductor/doc-extra', { estado: 'aprobado' }))
        .estado,
    ).toBe(200);
    const revisar = await s.equipo('GET', '/datos/admin/kyc?estado=por_revisar&cuentas=todas');
    expect(ids(revisar)).toEqual([]);
    const pueden = await s.equipo('GET', '/datos/admin/kyc?estado=pueden_trabajar&cuentas=todas');
    expect(ids(pueden)).toEqual([s.rep.id]);
    expect(pueden.datos.totales.pueden_trabajar).toBe(1);
    expect(await s.menu()).toBe(0);
  });

  it('quien no puede trabajar nunca aparece en «Pueden trabajar»: va a «No pueden trabajar todavía», igual que su ficha', async () => {
    // El caso del saldo: todo aprobado, pero donde rige el prepago no le alcanza para la comisión. La
    // ficha dice «todavía no»; el filtro tiene que decir lo mismo.
    const s = await escenario({ conSaldo: false });
    await s.m.DB.prepare(POLITICA_VE).run();
    await s.aprobarMoto();
    expect((await barraActivacion(s.m.DB, s.rep.id)).listo).toBe(false);
    const pueden = await s.equipo('GET', '/datos/admin/kyc?estado=pueden_trabajar&cuentas=todas');
    expect(ids(pueden)).toEqual([]);
    const no = await s.equipo('GET', '/datos/admin/kyc?estado=no_pueden&cuentas=todas');
    expect(ids(no)).toEqual([s.rep.id]);
    expect(no.datos.totales.no_pueden).toBe(1);
    // El caso de Denis y Daniel: identidad aprobada, la moto guardada sin enviar. Tampoco puede.
    const d = await escenario();
    const nuevo = await d.m.cuenta('repartidor', 'Conductor sin moto enviada');
    await d.m.DB.prepare(
      "INSERT INTO kyc (usuario_id, estado, doc_frente, selfie, enviado_en, revisado_en) VALUES (?, 'aprobado', 'kyc/doc', 'kyc/cara', datetime('now', '-3 hours'), datetime('now'))",
    )
      .bind(nuevo.id)
      .run();
    const p2 = await d.equipo('GET', '/datos/admin/kyc?estado=pueden_trabajar&cuentas=todas');
    expect(ids(p2)).not.toContain(nuevo.id);
    const n2 = await d.equipo('GET', '/datos/admin/kyc?estado=no_pueden&cuentas=todas');
    expect(ids(n2)).toContain(nuevo.id);
  });

  it('cada persona está en una sola pestaña', async () => {
    const s = await escenario();
    const pestanas = ['cuentas_nuevas', 'por_revisar', 'pueden_trabajar', 'no_pueden', 'rechazado'];
    const donde = async () => {
      const r: string[] = [];
      for (const p of pestanas) {
        const x = await s.equipo('GET', `/datos/admin/kyc?estado=${p}&cuentas=todas`);
        if (ids(x).includes(s.rep.id)) r.push(p);
      }
      return r;
    };
    expect(await donde()).toEqual(['cuentas_nuevas']);
    await s.aprobarMoto();
    expect(await donde()).toEqual(['pueden_trabajar']);
  });

  it('el aviso dice quién fue y qué subió, y a qué documento de su ficha lleva', async () => {
    const s = await escenario();
    await s.aprobarMoto();
    await s.m.DB.prepare(
      "INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, estado, creado_en) VALUES ('doc-extra', ?, 'licencia_conducir', 'conductores/x.jpg', 'pendiente', datetime('now', '+1 second'))",
    )
      .bind(s.rep.id)
      .run();
    const marca = await s.equipo('GET', '/datos/admin/kyc/marca');
    expect(marca.datos.ultimo).toMatchObject({
      id: s.rep.id,
      nombre: 'Conductor de ejemplo',
      que: 'licencia_conducir',
      doc: 'licencia_conducir',
    });
  });
});

it('C-FICHA-ZONA nombra la foto que pausa el servicio y recupera el estado al cumplir', async () => {
  const s = await escenario();
  await s.aprobarMoto();
  const actor = await s.m.cuenta('admin', 'Soporte de prueba');
  await abrirPedido(s.m.DB, {
    conductorId: s.rep.id,
    clave: 'foto_frente',
    motivo: 'Repite la foto',
    bloquear: true,
    actorId: actor.id,
  });
  const b = await barraActivacion(s.m.DB, s.rep.id);
  expect(faltanDeBarra(b)).toContainEqual({
    clave: 'requisitos',
    quien: 'conductor',
    reemplazo: 'foto_frente',
  });
  await cumplirPedidos(s.m.DB, s.rep.id, 'foto_frente');
  expect((await barraActivacion(s.m.DB, s.rep.id)).listo).toBe(true);
});

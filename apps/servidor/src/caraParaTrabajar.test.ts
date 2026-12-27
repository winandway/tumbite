import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS, politicaPlazoDeFabrica } from '@tumbite/compartido';
import { abrirCaracas, subirA } from './pruebas/motoVe';
import { darCarta, mundo } from './pruebas/ayuda';
import { aptosDeVarios, avisarSiQuedoActivo, barraActivacion } from './activacion';
import {
  CLAVE_CORTE_DOCUMENTO,
  PREFIJO_DOCUMENTO,
  PREFIJO_FOTO_VEHICULO,
  rehacerElegibilidad,
  reglasDePolitica,
  sembrarCorteDocumento,
} from './esquemaPlazo';
import { aprobadosNoElegibles } from './aprobadosNoElegibles';
import { leerConfigPais } from './internacional/paises';
import { recordarPlazos } from './plazoPapeles';
import { faltanDeBarra } from './kycSimple';
import { quienesPuedenTrabajar, veredictoTrabajo } from './puedeTrabajar';
import { queTeFalta } from './queTeFalta';
import { lecturaDeBarra } from './rezagados';
import { faltaDeBarra } from './whatsappFalta';
import type { Env } from './env';

/**
 * C-CARA-PARA-TRABAJAR (12 dic 2026, Richard con la ficha de un conductor de Ciudad Guayana: carro
 * aprobado, sin foto de la cara ni cédula, saldo cero, y la ficha en verde «Puede trabajar · Con
 * Comida») — todos los países con plazo de papeles.
 *
 * Donde el país pide la cara para empezar, sin foto de la cara NO es «Puede trabajar»: la luz, las
 * pestañas, sus contadores, el aviso de activación y el reparto dicen lo mismo, porque la exige la
 * vista del reparto (`conductores_elegibles`), no solo la puerta de conectarse.
 */
async function escenario({
  cara = true,
  conSaldo = true,
}: { cara?: boolean; conSaldo?: boolean } = {}) {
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
  // El caso real: nunca envió su identidad. Con `cara`, solo se tomó la foto de la cara.
  const ponerCara = () =>
    m.DB.prepare(
      "INSERT INTO kyc (usuario_id, estado, selfie) VALUES (?, 'sin_enviar', 'kyc/cara') ON CONFLICT(usuario_id) DO UPDATE SET selfie = 'kyc/cara'",
    )
      .bind(rep.id)
      .run();
  if (cara) await ponerCara();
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
  if (conSaldo)
    await m.DB.prepare(
      "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia) VALUES (?, ?, 'prepago', 'VE', 'USD', 10000, 'recarga', ?)",
    )
      .bind(`rec-${rep.id}`, rep.id, `rec-${rep.id}`)
      .run();
  await subirA(e, `/datos/conductor/vehiculos/${id}/documentos?tipo=registro`, rep.token);
  const cola = await equipo('GET', '/datos/admin/vehiculos?estado=en_revision');
  const fila = cola.datos.vehiculos.find((x: { id: string }) => x.id === id);
  for (const d of fila.documentos)
    await equipo('PUT', `/datos/admin/vehiculos/${id}/documentos/${d.id}`, {
      estado: 'aprobado',
      venceEn: '2030-01-01',
    });
  expect((await equipo('PUT', `/datos/admin/vehiculos/${id}`, { estado: 'aprobado' })).estado).toBe(
    200,
  );
  /** Lo que haría el reparto si figurara conectado ahora mismo (la vista real), por el camino que sea. */
  const elReparto = async () => {
    await m.DB.prepare(
      "UPDATE repartidores SET conectado = 1, lat = 10.5, lng = -66.9, ubicacion_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(rep.id)
      .run();
    await m.DB.prepare(
      "INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES (?, 'moto', 1) ON CONFLICT(conductor_id, servicio_id) DO UPDATE SET activa = 1",
    )
      .bind(rep.id)
      .run();
    const { results } = await m.DB.prepare(
      'SELECT servicio_id FROM conductores_elegibles WHERE conductor_id = ?',
    )
      .bind(rep.id)
      .all<{ servicio_id: string }>();
    await m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
      .bind(rep.id)
      .run();
    return results.map((r) => r.servicio_id);
  };
  const pedirIdentidad = async () =>
    expect(
      (
        await equipo('PUT', '/datos/admin/paises/VE', {
          plazoPapeles: {
            dias: 30,
            paraEmpezar: ['cara', 'identidad'],
            exentos: ['antecedentes', 'antecedentes_pasajeros'],
            asistente: true,
            aprobacionAutomatica: false,
            sinReverso: ['doc_reverso', 'licencia_reverso'],
            reversoOpcional: ['licencia_reverso'],
          },
        })
      ).estado,
    ).toBe(200);
  /** Comida abierta en su ciudad y aprobada para él: un servicio que no pide saldo. */
  const conComida = async () => {
    await m.DB.prepare(
      "INSERT OR REPLACE INTO servicios_zona (zona_id, servicio_id, estado) VALUES (?, 'comida', 'disponible')",
    )
      .bind(CCS.id)
      .run();
    await m.DB.prepare(
      "INSERT OR REPLACE INTO habilitaciones (conductor_id, servicio_id, estado) VALUES (?, 'comida', 'aprobada')",
    )
      .bind(rep.id)
      .run();
  };
  const prepago = () =>
    m.DB.prepare(
      `INSERT OR IGNORE INTO politicas_financieras (id, servicio, tipo_cuenta, pais, modalidad, moneda, regla_json, vigente_desde, revision_legal_aprobada)
       VALUES ('pol-ride-ve', 'ride', 'conductor', 'VE', 'prepago', 'USD', '{"tipo":"porcentaje","pb":1000}', datetime('now', '-1 day'), 1)`,
    ).run();
  return { m, rep, yo, equipo, elReparto, ponerCara, pedirIdentidad, conComida, prepago };
}

describe('C-CARA-PARA-TRABAJAR: sin la foto de la cara no «puede trabajar»', () => {
  it('con la cara tomada y su vehículo aprobado, dentro del plazo: puede trabajar y el reparto lo toma', async () => {
    const s = await escenario();
    const b = await barraActivacion(s.m.DB, s.rep.id);
    expect(b.listo).toBe(true);
    expect(await s.elReparto()).toContain('moto');
  });

  it('el caso real: vehículo aprobado, en plazo, sin la cara → la luz, la lista, las pestañas y el aviso dicen «todavía no»', async () => {
    const s = await escenario({ cara: false });
    const b = await barraActivacion(s.m.DB, s.rep.id);
    expect(b.listo).toBe(false);
    expect(b.servicios).toEqual([]);
    // La cara es lo que lo frena de verdad: nunca «dentro del plazo, no lo frena».
    const cara = b.pasos.find((p) => p.clave === 'cara');
    expect(cara?.estado).toBe('pendiente');
    expect(cara?.opcional).toBe(false);
    expect(cara?.enPlazo).toBeUndefined();
    expect(b.siguiente?.clave).toBe('cara');
    // Y es lo ÚNICO que se nombra: su cédula va dentro del plazo, hoy no lo frena.
    expect(faltanDeBarra(b).map((f) => f.clave)).toEqual(['cara']);
    // La misma regla en todos lados.
    expect((await veredictoTrabajo(s.m.DB, s.rep.id)).servicios).toEqual([]);
    expect((await aptosDeVarios(s.m.DB, [s.rep.id])).has(s.rep.id)).toBe(false);
    expect(JSON.parse(await quienesPuedenTrabajar(s.m.DB, Date.now() + 60_000))).not.toContain(
      s.rep.id,
    );
    const lista = await s.equipo('GET', '/datos/admin/repartidores?cuentas=todas');
    expect(lista.datos.repartidores.find((x: { id: string }) => x.id === s.rep.id)?.listo).toBe(
      false,
    );
    // El aviso «Tu cuenta fue activada» no sale.
    expect(await avisarSiQuedoActivo({} as Env, s.m.DB, s.rep.id)).toBe(false);
  });

  it('el reparto la exige en la base: aunque figure conectado por otro camino, sin la cara no recibe ofertas', async () => {
    const s = await escenario({ cara: false });
    expect(await s.elReparto()).toEqual([]);
    await s.ponerCara();
    expect(await s.elReparto()).toContain('moto');
  });

  it('conectarse por la ruta también la exige (403, campo «cara»)', async () => {
    const s = await escenario({ cara: false });
    const r = await s.yo('POST', '/datos/repartidor/conectar', {
      conectado: true,
      lat: CCS.lat,
      lng: CCS.lng,
    });
    expect(r.estado).toBe(403);
    expect(r.datos.campo).toBe('cara');
  });

  it('al tomarse la foto: puede trabajar', async () => {
    const s = await escenario({ cara: false });
    await s.ponerCara();
    expect((await barraActivacion(s.m.DB, s.rep.id)).listo).toBe(true);
  });

  it('la política deja su fila «cara» en la base, y una base con la vista vieja se rehace al arrancar', async () => {
    expect(reglasDePolitica('VE', null)).toContainEqual(['cara', 'para_empezar']);
    // C-CASCO-POR-HECHO: sin plazo ni papeles, lo único que viaja es el casco exento.
    expect(reglasDePolitica('US', null)).toEqual([['casco_pasajero', 'exento']]);
    const s = await escenario({ cara: false });
    const vista = await s.m.DB.prepare(
      "SELECT sql FROM sqlite_master WHERE name = 'conductores_elegibles'",
    ).first<{ sql: string }>();
    // La vista de antes: la de hoy sin el bloque de la cara y la identidad (va al final).
    const vieja = String(vista?.sql).replace(/\n\s*-- C-CARA-PARA-TRABAJAR[\s\S]*$/, '');
    expect(vieja).not.toBe(String(vista?.sql));
    expect(vieja).not.toContain('k.selfie');
    await s.m.DB.batch([s.m.DB.prepare('DROP VIEW conductores_elegibles'), s.m.DB.prepare(vieja)]);
    expect(await s.elReparto()).toContain('moto');
    expect(await rehacerElegibilidad(s.m.DB)).toBe(true);
    expect(await s.elReparto()).toEqual([]);
    expect(await rehacerElegibilidad(s.m.DB)).toBe(false);
  });
});

describe('C-CARA-PARA-TRABAJAR: la identidad queda lista para exigirse (apagada de fábrica)', () => {
  it('de fábrica Venezuela no la pide: con la cara y sin cédula puede trabajar', async () => {
    const s = await escenario();
    expect((await barraActivacion(s.m.DB, s.rep.id)).listo).toBe(true);
  });

  it('al agregar «identidad» a lo que se pide para empezar: sin identidad aprobada no puede, ni el reparto lo toma, ni se conecta; aprobada, sí', async () => {
    const s = await escenario();
    await s.pedirIdentidad();
    const b = await barraActivacion(s.m.DB, s.rep.id);
    expect(b.listo).toBe(false);
    const paso = b.pasos.find((p) => p.clave === 'documento');
    expect(paso?.opcional).toBe(false);
    expect(paso?.enPlazo).toBeUndefined();
    expect(await s.elReparto()).toEqual([]);
    // Driver se lo dice (la lista de «qué te falta») y la puerta de conectarse lo frena.
    const q = await queTeFalta(s.m.DB, s.rep.id);
    expect(q.faltas.map((f) => f.clave)).toContain('identidad');
    const r = await s.yo('POST', '/datos/repartidor/conectar', {
      conectado: true,
      lat: CCS.lat,
      lng: CCS.lng,
    });
    expect(r.estado).toBe(403);
    expect(r.datos.campo).toBe('kyc');
    // El equipo aprueba su identidad: ya puede.
    await s.m.DB.prepare(
      "UPDATE kyc SET estado = 'pendiente', doc_frente = 'kyc/doc', enviado_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(s.rep.id)
      .run();
    expect(
      (await s.equipo('PATCH', `/datos/admin/kyc/${s.rep.id}`, { estado: 'aprobado' })).estado,
    ).toBe(200);
    expect((await barraActivacion(s.m.DB, s.rep.id)).listo).toBe(true);
    expect(await s.elReparto()).toContain('moto');
    expect((await queTeFalta(s.m.DB, s.rep.id)).faltas.map((f) => f.clave)).not.toContain(
      'identidad',
    );
  });
});

describe('C-CARA-PARA-TRABAJAR: «Puede trabajar» dice qué recibe hoy de verdad', () => {
  it('solo le quedaría Comida y en su ciudad no hay ningún comercio abierto: no puede trabajar', async () => {
    const s = await escenario({ conSaldo: false });
    await s.prepago();
    await s.conComida();
    const v = await veredictoTrabajo(s.m.DB, s.rep.id);
    expect(v.aptos).toContain('comida');
    expect(v.servicios).toEqual([]);
    const b = await barraActivacion(s.m.DB, s.rep.id);
    expect(b.listo).toBe(false);
    expect(b.siguiente?.clave).toBe('saldo');
  });

  it('con un comercio abierto y sin saldo: puede trabajar, y se dice que solo recibe Comida hasta recargar', async () => {
    const s = await escenario({ conSaldo: false });
    await s.prepago();
    await s.conComida();
    const dueno = await s.m.cuenta('restaurante', 'Comercio de ejemplo');
    await s.m.DB.prepare(
      "INSERT INTO restaurantes (id, dueno_id, nombre, zona_id, estado) VALUES ('r-ejemplo', ?, 'Comercio de ejemplo', ?, 'aprobado')",
    )
      .bind(dueno.id, CCS.id)
      .run();
    // C-COMIDA-CON-CARTA: un comercio abre Comida cuando ya tiene algo que vender.
    await darCarta(s.m.DB);
    expect(
      (
        await s.m.DB.prepare(
          "SELECT COUNT(*) AS n FROM restaurantes WHERE zona_id = ? AND estado = 'aprobado'",
        )
          .bind(CCS.id)
          .first<{ n: number }>()
      )?.n,
    ).toBeGreaterThan(0);
    const v = await veredictoTrabajo(s.m.DB, s.rep.id);
    expect(v.servicios).toEqual(['comida']);
    expect(v.sinSaldo).toBe(true);
    expect(v.noRecibe).toContain('moto');
    const b = await barraActivacion(s.m.DB, s.rep.id);
    expect(b.listo).toBe(true);
    expect(b.noRecibe).toContain('moto');
  });

  it('con saldo y sin comercios: recibe Moto, y Comida no se anuncia', async () => {
    const s = await escenario();
    await s.conComida();
    const v = await veredictoTrabajo(s.m.DB, s.rep.id);
    expect(v.servicios).toEqual(['moto']);
  });
});

/**
 * C-CEDULA-PARA-EMPEZAR (12 dic 2026, Richard: «de aquí para adelante podemos pedirle la cédula a los
 * nuevos… no quiero que se tumbe nada») — Venezuela.
 *
 * Las cuentas cuyo plazo empieza desde la fecha de corte del país suben su documento de identidad para
 * empezar (subido, no aprobado). Las anteriores siguen exactamente como estaban.
 */
describe('C-CEDULA-PARA-EMPEZAR: la cédula subida, solo para las cuentas nuevas', () => {
  const POLITICA = {
    dias: 30,
    paraEmpezar: ['cara'],
    exentos: ['antecedentes', 'antecedentes_pasajeros'],
    asistente: true,
    aprobacionAutomatica: false,
    sinReverso: ['doc_reverso', 'licencia_reverso'],
    reversoOpcional: ['licencia_reverso'],
  };
  type S = Awaited<ReturnType<typeof escenario>>;
  const corte = async (s: S, documentoDesde: string | null) =>
    expect(
      (
        await s.equipo('PUT', '/datos/admin/paises/VE', {
          plazoPapeles: { ...POLITICA, documentoDesde },
        })
      ).estado,
    ).toBe(200);
  const subirDocumento = (s: S) =>
    s.m.DB.prepare("UPDATE kyc SET doc_frente = 'kyc/doc' WHERE usuario_id = ?")
      .bind(s.rep.id)
      .run();
  const conectar = (s: S) =>
    s.yo('POST', '/datos/repartidor/conectar', { conectado: true, lat: CCS.lat, lng: CCS.lng });
  const estadoKyc = async (s: S) =>
    (
      await s.m.DB.prepare('SELECT estado FROM kyc WHERE usuario_id = ?')
        .bind(s.rep.id)
        .first<{ estado: string }>()
    )?.estado;

  it('de fábrica no hay fecha de corte: nadie queda frenado por el documento', async () => {
    expect(politicaPlazoDeFabrica('VE').documentoDesde ?? null).toBeNull();
    expect(reglasDePolitica('VE', null).some(([r]) => r.startsWith(PREFIJO_DOCUMENTO))).toBe(false);
  });

  it('cuenta nueva con cara y sin documento: no puede trabajar, el reparto no la toma y no se conecta', async () => {
    const s = await escenario();
    await corte(s, '2020-01-01 00:00:00');
    const b = await barraActivacion(s.m.DB, s.rep.id);
    expect(b.listo).toBe(false);
    expect(faltanDeBarra(b).map((f) => f.clave)).toContain('documento');
    expect(b.pasos.find((p) => p.clave === 'documento')).toMatchObject({
      estado: 'pendiente',
      opcional: false,
    });
    expect(b.pasos.find((p) => p.clave === 'documento')?.enPlazo).toBeFalsy();
    expect(await s.elReparto()).toEqual([]);
    expect((await veredictoTrabajo(s.m.DB, s.rep.id)).servicios).toEqual([]);
    expect((await queTeFalta(s.m.DB, s.rep.id)).faltas.map((f) => f.clave)).toContain('documento');
    const r = await conectar(s);
    expect(r.estado).toBe(403);
    expect(r.datos.campo).toBe('documento');
    // Le toca a él: no es un «aprobado que el reparto no toma» (el canario no se pone rojo).
    expect(await aprobadosNoElegibles(s.m.DB)).toEqual([]);
  });

  it('basta con subirla: sin esperar la aprobación ya puede trabajar', async () => {
    const s = await escenario();
    await corte(s, '2020-01-01 00:00:00');
    await subirDocumento(s);
    expect(await estadoKyc(s)).not.toBe('aprobado');
    const b = await barraActivacion(s.m.DB, s.rep.id);
    expect(b.listo).toBe(true);
    expect(await s.elReparto()).toContain('moto');
    expect((await queTeFalta(s.m.DB, s.rep.id)).faltas.map((f) => f.clave)).not.toContain(
      'documento',
    );
  });

  it('CERO EN PAUSA: una cuenta anterior al corte, con cara y sin cédula, sigue pudiendo trabajar', async () => {
    const s = await escenario();
    // Su plazo empezó ayer; el corte es ahora mismo (la publicación).
    await s.m.DB.prepare(
      "UPDATE plazo_papeles SET empieza_en = datetime('now', '-1 day') WHERE conductor_id = ?",
    )
      .bind(s.rep.id)
      .run();
    await corte(s, new Date().toISOString().slice(0, 19).replace('T', ' '));
    const b = await barraActivacion(s.m.DB, s.rep.id);
    expect(b.listo).toBe(true);
    expect(faltanDeBarra(b).map((f) => f.clave)).not.toContain('documento');
    expect(await s.elReparto()).toContain('moto');
    expect((await veredictoTrabajo(s.m.DB, s.rep.id)).servicios).toContain('moto');
    expect((await queTeFalta(s.m.DB, s.rep.id)).faltas.map((f) => f.clave)).not.toContain(
      'documento',
    );
    const r = await conectar(s);
    expect(r.datos.campo).not.toBe('documento');
    expect(r.estado).not.toBe(403);
  });

  it('la fecha se pone UNA vez al publicar, en la configuración del país, y no pisa la del equipo', async () => {
    const s = await escenario();
    // Sin configuración guardada del país no hay nada que cortar.
    await s.m.DB.prepare("DELETE FROM config WHERE clave IN ('pais:VE', ?)")
      .bind(CLAVE_CORTE_DOCUMENTO)
      .run();
    expect(await sembrarCorteDocumento(s.m.DB)).toBe(false);
    // Con la configuración del país guardada (como en producción): se pone y se conserva lo demás.
    await s.m.DB.prepare('DELETE FROM config WHERE clave = ?').bind(CLAVE_CORTE_DOCUMENTO).run();
    await corte(s, null);
    const cuando = new Date('2026-12-12T15:00:00Z');
    expect(await sembrarCorteDocumento(s.m.DB, cuando)).toBe(true);
    const cfg = await leerConfigPais(s.m.DB, 'VE');
    expect(cfg.plazoPapeles?.documentoDesde).toBe('2026-12-12 15:00:00');
    expect(cfg.plazoPapeles?.paraEmpezar).toEqual(['cara']);
    expect(
      (
        await s.m.DB.prepare(
          "SELECT requisito FROM politica_requisitos WHERE pais = 'VE' AND requisito LIKE 'documento@%'",
        ).first<{ requisito: string }>()
      )?.requisito,
    ).toBe('documento@2026-12-12 15:00:00');
    // La segunda vez no hace nada, aunque el equipo haya quitado o cambiado la fecha.
    await corte(s, '2027-01-01 00:00:00');
    expect(await sembrarCorteDocumento(s.m.DB, new Date('2028-01-01T00:00:00Z'))).toBe(false);
    expect((await leerConfigPais(s.m.DB, 'VE')).plazoPapeles?.documentoDesde).toBe(
      '2027-01-01 00:00:00',
    );
    // El escenario (plazo de hoy, anterior a 2027) no quedó frenado.
    expect((await barraActivacion(s.m.DB, s.rep.id)).listo).toBe(true);
  });

  it('una vista vieja (sin la fecha de corte) se rehace al arrancar', async () => {
    const s = await escenario();
    const vista = await s.m.DB.prepare(
      "SELECT sql FROM sqlite_master WHERE name = 'conductores_elegibles'",
    ).first<{ sql: string }>();
    const vieja = String(vista?.sql).replace(/\s+-- C-CEDULA-PARA-EMPEZAR[\s\S]*$/, '');
    expect(vieja).not.toContain('documento@');
    await s.m.DB.batch([s.m.DB.prepare('DROP VIEW conductores_elegibles'), s.m.DB.prepare(vieja)]);
    expect(await rehacerElegibilidad(s.m.DB)).toBe(true);
    const nueva = await s.m.DB.prepare(
      "SELECT sql FROM sqlite_master WHERE name = 'conductores_elegibles'",
    ).first<{ sql: string }>();
    expect(String(nueva?.sql)).toContain('documento@');
  });

  it('el recordatorio de siempre invita a subir la cédula a quien no la tiene; sin envíos nuevos', async () => {
    const s = await escenario();
    await s.m.DB.prepare(
      "UPDATE plazo_papeles SET vence_en = datetime('now', '+10 days') WHERE conductor_id = ?",
    )
      .bind(s.rep.id)
      .run();
    const avisos = async () =>
      (
        await s.m.DB.prepare(
          'SELECT cuerpo_es FROM avisos_enviados WHERE usuario_id = ? ORDER BY rowid',
        )
          .bind(s.rep.id)
          .all<{ cuerpo_es: string }>()
      ).results.map((n) => n.cuerpo_es);
    const antes = (await avisos()).length;
    const env = { DB: s.m.DB } as never;
    expect((await recordarPlazos(env, s.m.DB, async () => 'falta')).avisados).toBe(1);
    const despues = await avisos();
    expect(despues.length).toBe(antes + 1);
    expect(despues.at(-1)).toContain('documento de identidad');
    // Con la cédula subida, el recordatorio es el de siempre.
    await subirDocumento(s);
    await s.m.DB.prepare(
      "UPDATE plazo_papeles SET vence_en = datetime('now', '+5 days') WHERE conductor_id = ?",
    )
      .bind(s.rep.id)
      .run();
    expect((await recordarPlazos(env, s.m.DB, async () => 'falta')).avisados).toBe(1);
    expect((await avisos()).at(-1)).not.toContain('documento de identidad');
  });
});

/**
 * C-FOTO-VEHICULO-PARA-EMPEZAR (12 dic 2026, Richard: «son los documentos los que le permiten a una
 * persona poder trabajar con plazo, no la foto de la moto… no me van a dar un mes por no subir la foto
 * de la moto si el cliente tiene que ver las fotos de la moto») — Venezuela.
 */
describe('C-FOTO-VEHICULO-PARA-EMPEZAR: la foto del frente del vehículo no entra en el plazo', () => {
  type S = Awaited<ReturnType<typeof escenario>>;
  const POLITICA = {
    dias: 30,
    paraEmpezar: ['cara'],
    exentos: ['antecedentes', 'antecedentes_pasajeros'],
    asistente: true,
    aprobacionAutomatica: false,
    sinReverso: ['doc_reverso', 'licencia_reverso'],
    reversoOpcional: ['licencia_reverso'],
  };
  const AHORA = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
  const corte = async (s: S, fotoVehiculoDesde: string | null) =>
    expect(
      (
        await s.equipo('PUT', '/datos/admin/paises/VE', {
          plazoPapeles: { ...POLITICA, fotoVehiculoDesde },
        })
      ).estado,
    ).toBe(200);
  const vehiculo = async (s: S) =>
    (
      await s.m.DB.prepare('SELECT vehiculo_activo_id AS id FROM repartidores WHERE usuario_id = ?')
        .bind(s.rep.id)
        .first<{ id: string }>()
    )?.id as string;
  const ponerFoto = async (s: S) =>
    s.m.DB.prepare(
      "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES ('foto-frente-1', ?, 'foto_frente', 'vehiculos/frente', 'pendiente')",
    )
      .bind(await vehiculo(s))
      .run();
  const yaTrabajo = async (s: S) =>
    s.m.DB.prepare(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, vehiculo_id, zona_id, estado_general, creado_en)
       SELECT 'op-vieja', 'moto', 'viaje_pasajero', (SELECT id FROM usuarios WHERE rol = 'cliente' LIMIT 1), ?1, ?2, ?3, 'terminada', datetime('now', '-2 days')`,
    )
      .bind(s.rep.id, await vehiculo(s), CCS.id)
      .run();
  const conectar = (s: S) =>
    s.yo('POST', '/datos/repartidor/conectar', { conectado: true, lat: CCS.lat, lng: CCS.lng });
  const claves = async (s: S) => (await queTeFalta(s.m.DB, s.rep.id)).faltas.map((f) => f.clave);

  it('de fábrica no hay fecha de corte, y el escenario (sin foto del frente) puede trabajar', async () => {
    expect(politicaPlazoDeFabrica('VE').fotoVehiculoDesde ?? null).toBeNull();
    const s = await escenario();
    expect((await barraActivacion(s.m.DB, s.rep.id)).listo).toBe(true);
  });

  it('sin la foto del frente y sin haber trabajado: no puede trabajar, el reparto no lo toma, no se conecta y Driver se lo pide', async () => {
    const s = await escenario();
    await corte(s, AHORA());
    const b = await barraActivacion(s.m.DB, s.rep.id);
    expect(b.listo).toBe(false);
    expect(faltanDeBarra(b).map((f) => f.clave)).toContain('foto_vehiculo');
    expect(await s.elReparto()).toEqual([]);
    expect((await veredictoTrabajo(s.m.DB, s.rep.id)).servicios).toEqual([]);
    const faltas = (await queTeFalta(s.m.DB, s.rep.id)).faltas;
    expect(faltas.find((f) => f.clave === 'foto_vehiculo')).toMatchObject({ quien: 'conductor' });
    expect(faltas.find((f) => f.clave === 'foto_vehiculo')?.noFrena).toBeFalsy();
    const r = await conectar(s);
    expect(r.estado).toBe(403);
    expect(r.datos.campo).toBe('foto_vehiculo');
    // Le toca a él: el canario de «aprobados que el reparto no toma» no se pone rojo.
    expect(await aprobadosNoElegibles(s.m.DB)).toEqual([]);
  });

  it('basta con subirla (sin esperar a que el equipo la apruebe)', async () => {
    const s = await escenario();
    await corte(s, AHORA());
    await ponerFoto(s);
    expect((await barraActivacion(s.m.DB, s.rep.id)).listo).toBe(true);
    expect(await s.elReparto()).toContain('moto');
    expect(await claves(s)).not.toContain('foto_vehiculo');
    expect((await conectar(s)).datos.campo).not.toBe('foto_vehiculo');
  });

  it('CERO EN PAUSA: quien ya terminó una carrera antes del corte sigue trabajando, y Driver se la sigue pidiendo', async () => {
    const s = await escenario();
    await yaTrabajo(s);
    await corte(s, AHORA());
    const b = await barraActivacion(s.m.DB, s.rep.id);
    expect(b.listo).toBe(true);
    expect(await s.elReparto()).toContain('moto');
    expect((await conectar(s)).datos.campo).not.toBe('foto_vehiculo');
    const falta = (await queTeFalta(s.m.DB, s.rep.id)).faltas.find(
      (f) => f.clave === 'foto_vehiculo',
    );
    expect(falta).toMatchObject({ quien: 'conductor', noFrena: true });
    expect(b.pasos.find((p) => p.clave === 'foto_vehiculo')).toMatchObject({
      opcional: true,
      enPlazo: true,
    });
  });

  it('el WhatsApp y el recordatorio a rezagados nombran la foto del vehículo a quien frena, y no a quien ya trabajaba', async () => {
    const s = await escenario();
    await corte(s, AHORA());
    const b = await barraActivacion(s.m.DB, s.rep.id);
    expect(faltaDeBarra(b, { pais: 'VE', appVieja: false })).toEqual({
      clave: 'foto_vehiculo',
      texto: 'subir la foto de tu moto, la que ve tu cliente',
    });
    expect(faltaDeBarra(b, { pais: 'VE', appVieja: false, idioma: 'en' })?.texto).toBe(
      'upload the photo of your motorcycle, the one your customer sees',
    );
    expect(lecturaDeBarra(b)).toEqual({ paso: 'foto_vehiculo', equipo: null });
    // Quien ya trabajaba: se la pide la app; ni WhatsApp ni recordatorio de «no puedes trabajar».
    const t = await escenario();
    await yaTrabajo(t);
    await corte(t, AHORA());
    const bt = await barraActivacion(t.m.DB, t.rep.id);
    expect(faltaDeBarra(bt, { pais: 'VE', appVieja: false })?.clave).not.toBe('foto_vehiculo');
    expect(lecturaDeBarra(bt).paso).not.toBe('foto_vehiculo');
  });

  it('una carrera terminada DESPUÉS del corte no exime (el corte no se puede saltar)', async () => {
    const s = await escenario();
    await corte(s, '2020-01-01 00:00:00');
    await yaTrabajo(s);
    expect((await barraActivacion(s.m.DB, s.rep.id)).listo).toBe(false);
    expect(await s.elReparto()).toEqual([]);
  });

  it('la fecha se siembra con la de la cédula, una sola vez, y la vista vieja se rehace', async () => {
    const s = await escenario();
    await s.m.DB.prepare('DELETE FROM config WHERE clave = ?').bind(CLAVE_CORTE_DOCUMENTO).run();
    await corte(s, null);
    expect(await sembrarCorteDocumento(s.m.DB, new Date('2020-01-01T00:00:00Z'))).toBe(true);
    const cfg = await leerConfigPais(s.m.DB, 'VE');
    expect(cfg.plazoPapeles?.fotoVehiculoDesde).toBe('2020-01-01 00:00:00');
    expect(reglasDePolitica('VE', JSON.stringify(cfg))).toContainEqual([
      `${PREFIJO_FOTO_VEHICULO}2020-01-01 00:00:00`,
      'para_empezar',
    ]);
    const vista = await s.m.DB.prepare(
      "SELECT sql FROM sqlite_master WHERE name = 'conductores_elegibles'",
    ).first<{ sql: string }>();
    const vieja = String(vista?.sql).replace(/\s+-- C-FOTO-VEHICULO-PARA-EMPEZAR[\s\S]*$/, '');
    expect(vieja).not.toContain('foto_vehiculo@');
    await s.m.DB.batch([s.m.DB.prepare('DROP VIEW conductores_elegibles'), s.m.DB.prepare(vieja)]);
    expect(await rehacerElegibilidad(s.m.DB)).toBe(true);
    expect(await s.elReparto()).toEqual([]);
  });
});

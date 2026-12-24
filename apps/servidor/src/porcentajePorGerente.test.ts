import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { liquidarSemana } from './gerentesZona';
import { comisionBpDe } from './agentesCaja';

/**
 * C-PORCENTAJE-POR-GERENTE (9 dic 2026, Richard por Gerencia: «lo firmado manda») — todos los países.
 * Cada Gerente de Zona puede llevar sus propios porcentajes (equipo, saldo vendido y comercios). El que
 * no tiene, sigue con los de fábrica (o los de la clave global): a los demás no les cambia nada. Caso
 * real: el contrato de José da la MITAD de lo que cobra Divoox y nada aparte por el saldo que vende.
 */
const ZONA = 'VE-PRUEBA-PORCENTAJE';
const SEMANA = '2026-11-09';

async function dosGerentes() {
  const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' }, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, lat, lng, activa) VALUES (?, 'Zona Ejemplo', 'VE', 'USD', 8.6, -71.6, 1)",
  )
    .bind(ZONA)
    .run();
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  const nombrar = async (nombre: string, tel: string) => {
    const u = await m.cuenta('repartidor', nombre);
    await m.DB.prepare('UPDATE usuarios SET telefono = ?, telefono_canonico = ? WHERE id = ?')
      .bind(`+${tel}`, tel, u.id)
      .run();
    const r = await equipo('POST', '/datos/admin/gerentes-zona', { usuarioId: u.id, zonaId: ZONA });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const g = r.datos.gerente;
    await m.DB.prepare("UPDATE gerentes_zona SET inicio_en = '2026-11-02 00:00:00' WHERE id = ?")
      .bind(g.id)
      .run();
    const miembro = await m.cuenta('repartidor', `Conductor de ${nombre}`);
    await m.DB.prepare(
      "INSERT INTO miembros_equipo (usuario_id, equipo_id, creado_en) VALUES (?, ?, '2026-11-03 00:00:00')",
    )
      .bind(miembro.id, g.equipo.id)
      .run();
    await m.DB.prepare(
      "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, creado_en) VALUES (?, 'tumbite', 'comisiones', 'VE', 'USD', 1000, 'comision', ?, '2026-11-11 12:00:00')",
    )
      .bind(`l-${g.id}`, `reserva_viaje:op-${g.id}:${miembro.id}:cobrada:divoox`)
      .run();
    const agente = await m.DB.prepare('SELECT id FROM agentes WHERE usuario_id = ?')
      .bind(u.id)
      .first<{ id: string }>();
    return { g, usuarioId: u.id, agenteId: String(agente?.id ?? '') };
  };
  const jose = await nombrar('Jose Ejemplo', '584120000101');
  const otro = await nombrar('Otro Ejemplo', '584120000202');
  return { m, equipo, jose, otro };
}

const liq = (m: ReturnType<typeof mundo>, gerenteId: string) =>
  m.DB.prepare(
    'SELECT pct_saldo, pct_equipo, monto_equipo, total FROM gerente_liquidaciones WHERE gerente_id = ?',
  )
    .bind(gerenteId)
    .first();

describe('C-PORCENTAJE-POR-GERENTE: cada Gerente con sus porcentajes', () => {
  it('el Gerente con 50 % cobra la mitad de la comisión y nada aparte del saldo; el otro sigue igual', async () => {
    const { m, equipo, jose, otro } = await dosGerentes();
    const r = await equipo('PUT', `/datos/admin/gerentes-zona/${jose.g.id}/porcentajes`, {
      equipo: 50,
      saldo: 0,
      restaurantes: 50,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.gerente.porcentajes).toMatchObject({
      equipo: 50,
      saldo: 0,
      restaurantes: 50,
      propios: true,
    });

    await liquidarSemana(m.DB, SEMANA);
    expect(await liq(m, jose.g.id)).toEqual({
      pct_saldo: 0,
      pct_equipo: 50,
      monto_equipo: 500,
      total: 500,
    });
    expect(await liq(m, otro.g.id)).toEqual({
      pct_saldo: 10,
      pct_equipo: 15,
      monto_equipo: 150,
      total: 150,
    });
    // Su parte por viaje también va con su porcentaje.
    const parte = await m.DB.prepare(
      'SELECT pct, parte FROM gerente_partes_viaje WHERE gerente_id = ?',
    )
      .bind(jose.g.id)
      .first();
    expect(parte).toEqual({ pct: 50, parte: 500 });

    // La caja: el saldo que vende José ya no le da el 10 % aparte (no se le paga doble).
    expect(jose.agenteId).not.toBe('');
    expect(await comisionBpDe(m.DB, jose.agenteId)).toBe(0);
    expect(await comisionBpDe(m.DB, otro.agenteId)).toBe(1000);

    // Queda en la auditoría, con lo de antes y lo de ahora.
    const a = await m.DB.prepare(
      "SELECT objeto, antes_json, despues_json FROM auditoria_admin WHERE accion = 'gerente_porcentajes_propios'",
    ).first<{ objeto: string; antes_json: string | null; despues_json: string }>();
    expect(a?.objeto).toBe(jose.g.id);
    expect(JSON.parse(String(a?.despues_json))).toMatchObject({ equipo: 50, saldo: 0 });
  });

  it('lo ve en la ficha del superadmin y en «Mi equipo» de Driver con su porcentaje', async () => {
    const { m, equipo, jose, otro } = await dosGerentes();
    await equipo('PUT', `/datos/admin/gerentes-zona/${jose.g.id}/porcentajes`, {
      equipo: 50,
      saldo: 0,
      restaurantes: null,
    });
    const lista = (await equipo('GET', '/datos/admin/gerentes-zona')).datos;
    const deJose = lista.gerentes.find((x: { id: string }) => x.id === jose.g.id);
    const delOtro = lista.gerentes.find((x: { id: string }) => x.id === otro.g.id);
    expect(deJose.porcentajes).toMatchObject({
      equipo: 50,
      saldo: 0,
      restaurantes: 0,
      propios: true,
    });
    expect(delOtro.porcentajes).toMatchObject({
      equipo: 15,
      saldo: 10,
      restaurantes: 0,
      propios: false,
    });
    const { gerenteParaDriver } = await import('./gerentesZona');
    const d = await gerenteParaDriver(m.DB, jose.usuarioId, true);
    expect(d?.pctEquipo).toBe(50);
    expect(d?.pctSaldo).toBe(0);
    expect(d?.acuerdo.texto?.es).toContain('el 50 %');
  });

  it('borrar sus porcentajes lo devuelve a los de fábrica; un Director con los suyos no suma el extra', async () => {
    const { m, equipo, jose } = await dosGerentes();
    await equipo('PUT', `/datos/admin/gerentes-zona/${jose.g.id}/porcentajes`, {
      equipo: 50,
      saldo: 0,
      restaurantes: null,
    });
    await m.DB.prepare("UPDATE gerentes_zona SET cargo = 'director' WHERE id = ?")
      .bind(jose.g.id)
      .run();
    let v = (await equipo('GET', '/datos/admin/gerentes-zona')).datos.gerentes.find(
      (x: { id: string }) => x.id === jose.g.id,
    );
    expect(v.porcentajes.equipo).toBe(50);
    const r = await equipo('PUT', `/datos/admin/gerentes-zona/${jose.g.id}/porcentajes`, {
      equipo: null,
      saldo: null,
      restaurantes: null,
    });
    expect(r.estado).toBe(200);
    v = (await equipo('GET', '/datos/admin/gerentes-zona')).datos.gerentes.find(
      (x: { id: string }) => x.id === jose.g.id,
    );
    // De fábrica: 15 % + 5 % de Director.
    expect(v.porcentajes).toMatchObject({ equipo: 20, saldo: 10, restaurantes: 0, propios: false });
    expect(await comisionBpDe(m.DB, jose.agenteId)).toBe(1000);
  });

  it('los comercios de su equipo le dan su % de lo que Divoox les cobra; a quien no lo tiene, nada', async () => {
    const { m, equipo, jose, otro } = await dosGerentes();
    // Un comercio en el equipo de cada uno, con un pedido cobrado (comisión de 1000) y otro devuelto.
    const comercio = async (gid: string, equipoId: string, pedido: string, quien: string) => {
      const dueno = await m.cuenta('restaurante', `Comercio ${quien}`);
      const cliente = await m.cuenta('cliente', `Cliente ${quien}`);
      await m.DB.prepare(
        "INSERT INTO restaurantes (id, dueno_id, nombre) VALUES (?, ?, 'Comercio Ejemplo')",
      )
        .bind(`r-${gid}`, dueno.id)
        .run();
      await m.DB.prepare(
        "INSERT INTO comercios_equipo (usuario_id, equipo_id, desde) VALUES (?, ?, '2026-11-03 00:00:00')",
      )
        .bind(dueno.id, equipoId)
        .run();
      await m.DB.prepare(
        `INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno,
           propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion)
         VALUES (?, ?, ?, 'entregado', '[]', 10000, 0, 0, 0, 0, 10000, 1000, 9000, 0, 0, 1000, 'basico', 'Calle Ejemplo')`,
      )
        .bind(pedido, cliente.id, `r-${gid}`)
        .run();
      await m.DB.prepare(
        "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, pedido_id, referencia, creado_en) VALUES (?, 'tumbite', 'comisiones', 'VE', 'USD', 1000, 'comision_restaurante', ?, ?, '2026-11-12 12:00:00')",
      )
        .bind(`lr-${pedido}`, pedido, `comision-restaurante:${pedido}:tumbite`)
        .run();
    };
    await comercio(jose.g.id, jose.g.equipo.id, 'ped-jose', 'Uno');
    await comercio(otro.g.id, otro.g.equipo.id, 'ped-otro', 'Dos');
    await equipo('PUT', `/datos/admin/gerentes-zona/${jose.g.id}/porcentajes`, {
      equipo: 50,
      saldo: 0,
      restaurantes: 50,
    });
    await liquidarSemana(m.DB, SEMANA);
    const fila = (gid: string) =>
      m.DB.prepare(
        'SELECT comision_comercios, pct_comercios, monto_comercios, monto_equipo, total FROM gerente_liquidaciones WHERE gerente_id = ?',
      )
        .bind(gid)
        .first();
    expect(await fila(jose.g.id)).toEqual({
      comision_comercios: 1000,
      pct_comercios: 50,
      monto_comercios: 500,
      monto_equipo: 500,
      total: 1000,
    });
    // El otro, sin % por comercios: igual que siempre (sin parte de comercios).
    expect(await fila(otro.g.id)).toEqual({
      comision_comercios: 0,
      pct_comercios: 0,
      monto_comercios: 0,
      monto_equipo: 150,
      total: 150,
    });
    const parte = await m.DB.prepare(
      "SELECT pct, parte FROM gerente_partes_viaje WHERE pedido_id = 'ped-jose'",
    ).first();
    expect(parte).toEqual({ pct: 50, parte: 500 });
  });

  it('rechaza un porcentaje fuera de 0 a 100 y no deja a un conductor cambiarlo', async () => {
    const { m, equipo, jose } = await dosGerentes();
    expect(
      (
        await equipo('PUT', `/datos/admin/gerentes-zona/${jose.g.id}/porcentajes`, {
          equipo: 150,
          saldo: 0,
          restaurantes: null,
        })
      ).estado,
    ).toBe(400);
    const c = await m.cuenta('repartidor', 'Rita Ruta');
    expect(
      (
        await m.llamar(
          'PUT',
          `/datos/admin/gerentes-zona/${jose.g.id}/porcentajes`,
          { equipo: 50, saldo: 0, restaurantes: null },
          c.token,
        )
      ).estado,
    ).toBe(403);
  });
});

/**
 * C-REPARTO-ZONA (9 dic 2026, Richard por Gerencia) — todos los países; caso real: El Vigía. La comisión
 * es del 15 % de cada viaje: Elensi (Gerente de Zona) se lleva 5 puntos de cada viaje (un tercio de la
 * comisión); Rubén (Gerente de Operaciones) queda como se le prometió: el 10 % del saldo que vende y el
 * 15 % de la comisión de las operaciones de la zona (2,25 puntos); Divoox, el resto (7,75 puntos). Los
 * dos cobran de TODA la zona, no solo de su equipo, y juntos nunca pasan el 100 % de la comisión.
 */
const ZONA_VIGIA = 'VE-PRUEBA-REPARTO';

/** La comisión de Moto y Carro de la zona de prueba (las mismas reglas que cobran). */
const politicaZona = (
  m: ReturnType<typeof mundo>,
  id: string,
  pb: { ride: number; car: number },
  desde = '2026-01-01 00:00:00',
) =>
  m.DB.batch(
    (['ride', 'car'] as const).map((servicio) =>
      m.DB.prepare(
        `INSERT INTO politicas_financieras (id, nombre, servicio, tipo_cuenta, pais, ciudad, modalidad, moneda,
           regla_json, descuento_pb, vigente_desde, prioridad, activa, revision_legal_aprobada, motivo)
         VALUES (?, ?, ?, 'conductor', 'VE', ?, 'prepago', 'USD', ?, 0, ?, 0, 1, 1, 'prueba')`,
      ).bind(
        `pol-${servicio}-${id}`,
        `Prueba ${servicio} ${pb[servicio]}`,
        servicio,
        ZONA_VIGIA,
        JSON.stringify({ tipo: 'porcentaje', pb: pb[servicio] }),
        desde,
      ),
    ),
  );

/** La zona de prueba cobra `pb` por cada viaje (El Vigía, el 15 %; Ciudad Guayana, el 10 %). */
async function vigia(pb = 1500) {
  const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' }, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, lat, lng, activa) VALUES (?, 'Zona Ejemplo', 'VE', 'USD', 8.6, -71.6, 1)",
  )
    .bind(ZONA_VIGIA)
    .run();
  await politicaZona(m, 'zona', { ride: pb, car: pb });
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  let n = 0;
  const nombrar = async (nombre: string, tel: string) => {
    const u = await m.cuenta('repartidor', nombre);
    await m.DB.prepare('UPDATE usuarios SET telefono = ?, telefono_canonico = ? WHERE id = ?')
      .bind(`+${tel}`, tel, u.id)
      .run();
    const r = await equipo('POST', '/datos/admin/gerentes-zona', {
      usuarioId: u.id,
      zonaId: ZONA_VIGIA,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const g = r.datos.gerente;
    await m.DB.prepare("UPDATE gerentes_zona SET inicio_en = '2026-11-02 00:00:00' WHERE id = ?")
      .bind(g.id)
      .run();
    const miembro = await m.cuenta('repartidor', `Conductor de ${nombre}`);
    await m.DB.prepare(
      "INSERT INTO miembros_equipo (usuario_id, equipo_id, creado_en) VALUES (?, ?, '2026-11-03 00:00:00')",
    )
      .bind(miembro.id, g.equipo.id)
      .run();
    const agente = await m.DB.prepare('SELECT id FROM agentes WHERE usuario_id = ?')
      .bind(u.id)
      .first<{ id: string }>();
    /** Un viaje de 10,00 USD de su conductor: Divoox cobra el 15 %, 1,50. */
    const viaje = () =>
      m.DB.prepare(
        "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, creado_en) VALUES (?, 'tumbite', 'comisiones', 'VE', 'USD', 150, 'comision_viaje', ?, '2026-11-11 12:00:00')",
      )
        .bind(`l-viaje-${++n}`, `reserva_viaje:op-${n}:${miembro.id}:cobrada:divoox`)
        .run();
    return { g, usuarioId: u.id, agenteId: String(agente?.id ?? ''), viaje };
  };
  const elensi = await nombrar('Elensi Ejemplo', '584120000301');
  const ruben = await nombrar('Ruben Ejemplo', '584120000302');
  const poner = async (id: string, d: Record<string, unknown>) => {
    const r = await equipo('PUT', `/datos/admin/gerentes-zona/${id}/porcentajes`, d);
    return r;
  };
  return { m, equipo, elensi, ruben, poner };
}

const REPARTO_ELENSI = {
  equipo: null,
  saldo: null,
  restaurantes: null,
  puntosViaje: 500,
  tasaViaje: 1500,
  alcance: 'zona',
};
const REPARTO_RUBEN = { equipo: 15, saldo: 10, restaurantes: null, alcance: 'zona' };

const montoEquipo = async (m: ReturnType<typeof mundo>, gerenteId: string) =>
  Number(
    (
      await m.DB.prepare('SELECT monto_equipo FROM gerente_liquidaciones WHERE gerente_id = ?')
        .bind(gerenteId)
        .first<{ monto_equipo: number }>()
    )?.monto_equipo ?? 0,
  );

describe('C-REPARTO-ZONA: El Vigía, Elensi 5 puntos, Rubén 15 % de la comisión, Divoox el resto', () => {
  it('un viaje de 10 USD: comisión 1,50; Elensi 0,50; Rubén 0,22 (0,225 hacia abajo); Divoox el resto', async () => {
    const { m, elensi, ruben, poner } = await vigia();
    expect((await poner(elensi.g.id, REPARTO_ELENSI)).estado).toBe(200);
    const r = await poner(ruben.g.id, REPARTO_RUBEN);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);

    // Un solo viaje en la zona, de un conductor del equipo de Elensi: cobran los dos.
    await elensi.viaje();
    await liquidarSemana(m.DB, '2026-11-09');
    const deElensi = await montoEquipo(m, elensi.g.id);
    const deRuben = await montoEquipo(m, ruben.g.id);
    expect(deElensi).toBe(50);
    expect(deRuben).toBe(22);
    expect(150 - deElensi - deRuben).toBe(78);

    // Con lo que se guardó para cada uno: puntos de cada viaje y alcance de zona.
    const fila = await m.DB.prepare(
      'SELECT pct_equipo, puntos_viaje, tasa_viaje, alcance FROM gerente_liquidaciones WHERE gerente_id = ?',
    )
      .bind(elensi.g.id)
      .first();
    expect(fila).toEqual({ pct_equipo: 33, puntos_viaje: 500, tasa_viaje: 1500, alcance: 'zona' });

    // La caja: Rubén sigue con el 10 % del saldo que vende, igual que Elensi (el general).
    expect(await comisionBpDe(m.DB, ruben.agenteId)).toBe(1000);
    expect(await comisionBpDe(m.DB, elensi.agenteId)).toBe(1000);
  });

  it('dos viajes de 10 USD (uno de cada equipo): Elensi 1,00; Rubén 0,45; Divoox 1,55, exactos', async () => {
    const { m, elensi, ruben, poner } = await vigia();
    await poner(elensi.g.id, REPARTO_ELENSI);
    await poner(ruben.g.id, REPARTO_RUBEN);
    await elensi.viaje();
    await ruben.viaje();
    await liquidarSemana(m.DB, '2026-11-09');
    expect(await montoEquipo(m, elensi.g.id)).toBe(100);
    expect(await montoEquipo(m, ruben.g.id)).toBe(45);
    // La parte por viaje cuadra al centavo con la liquidación.
    const partes = await m.DB.prepare(
      'SELECT gerente_id, SUM(parte) AS s, COUNT(*) AS n FROM gerente_partes_viaje GROUP BY gerente_id ORDER BY s DESC',
    ).all<{ gerente_id: string; s: number; n: number }>();
    expect(partes.results.map((x) => [x.gerente_id, Number(x.s), Number(x.n)])).toEqual([
      [elensi.g.id, 100, 2],
      [ruben.g.id, 45, 2],
    ]);
  });

  it('sus paneles lo dicen con su parte: Driver y la ficha del superadmin', async () => {
    const { m, equipo, elensi, ruben, poner } = await vigia();
    await poner(elensi.g.id, REPARTO_ELENSI);
    await poner(ruben.g.id, REPARTO_RUBEN);
    await elensi.viaje();
    await liquidarSemana(m.DB, '2026-11-09');
    const { gerenteParaDriver } = await import('./gerentesZona');
    const dE = await gerenteParaDriver(m.DB, elensi.usuarioId, true);
    expect(dE?.parteEquipo?.es).toBe(
      '5 puntos de cada viaje de toda la zona (la comisión es del 15 %)',
    );
    expect(dE?.parteEquipo?.en).toBe(
      '5 points of every trip in the whole zone (the commission is 15%)',
    );
    expect(dE?.acuerdo.texto?.es).toContain('5 puntos de cada viaje de toda la zona');
    expect(dE?.ganancias.liquidaciones[0]).toMatchObject({ montoEquipo: 50, puntosViaje: 500 });
    const dR = await gerenteParaDriver(m.DB, ruben.usuarioId, true);
    expect(dR?.parteEquipo?.es).toBe('el 15 % de la comisión de cada viaje de toda la zona');
    expect(dR?.pctSaldo).toBe(10);
    expect(dR?.ganancias.liquidaciones[0]).toMatchObject({ montoEquipo: 22, alcance: 'zona' });
    // Un Gerente sin reparto propio no recibe texto especial: su app dice lo de siempre.
    const lista = (await equipo('GET', '/datos/admin/gerentes-zona')).datos;
    const fichaE = lista.gerentes.find((x: { id: string }) => x.id === elensi.g.id);
    expect(fichaE.porcentajes).toMatchObject({
      alcance: 'zona',
      puntosViaje: 500,
      tasaViaje: 1500,
      propios: true,
    });
  });

  it('la suma nunca pasa el 100 % de la comisión; puntos sin comisión, no', async () => {
    const { elensi, ruben, poner } = await vigia();
    expect((await poner(elensi.g.id, REPARTO_ELENSI)).estado).toBe(200);
    // 33,3 % de Elensi + 70 % de Rubén, los dos de toda la zona: 103 %.
    const r = await poner(ruben.g.id, { ...REPARTO_RUBEN, equipo: 70 });
    expect(r.estado).toBe(422);
    expect(String(r.datos.error)).toMatch(/100 ?%/);
    const sinTasa = await poner(ruben.g.id, { ...REPARTO_RUBEN, puntosViaje: 225 });
    expect(sinTasa.estado).toBe(422);
    const pasa = await poner(ruben.g.id, { ...REPARTO_RUBEN, puntosViaje: 1600, tasaViaje: 1500 });
    expect(pasa.estado).toBe(422);
  });
});

/**
 * C-PUNTOS-COMISION-REAL (21 dic 2026, Richard: «que nosotros no lo engañemos y que no nos engañen a
 * nosotros») — todos los países; caso real: Ciudad Guayana cobra el 10 % de cada viaje, no el 15 %.
 * «5 puntos de cada viaje» son el 5 % del precio del viaje: la MITAD de una comisión del 10 % y un
 * TERCIO de una del 15 %. La fracción sale de la comisión que la zona cobra de verdad, nunca de una
 * escrita a mano, y el Gerente más Divoox suman siempre la comisión entera, al centavo.
 */
describe('C-PUNTOS-COMISION-REAL: los puntos de cada viaje sobre la comisión que la zona cobra de verdad', () => {
  it('en una zona del 10 % no deja guardar «5 puntos de 15»: diría un tercio y es la mitad', async () => {
    const { elensi, poner } = await vigia(1000);
    const mal = await poner(elensi.g.id, { ...REPARTO_ELENSI, alcance: 'equipo' });
    expect(mal.estado).toBe(422);
    expect(String(mal.datos.error)).toContain('es del 10 %, no del 15 %');
    const bien = await poner(elensi.g.id, {
      ...REPARTO_ELENSI,
      alcance: 'equipo',
      tasaViaje: 1000,
    });
    expect(bien.estado, JSON.stringify(bien.datos)).toBe(200);
  });

  it('viaje de 16,67 USD al 10 %: comisión 1,67; 5 puntos = 0,83 al Gerente y 0,84 a Divoox, suma exacta', async () => {
    const { m, elensi, poner } = await vigia(1000);
    await poner(elensi.g.id, { ...REPARTO_ELENSI, alcance: 'equipo', tasaViaje: 1000 });
    const miembro = await m.DB.prepare('SELECT usuario_id FROM miembros_equipo WHERE equipo_id = ?')
      .bind(elensi.g.equipo.id)
      .first<{ usuario_id: string }>();
    await m.DB.prepare(
      "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, creado_en) VALUES ('l-guayana', 'tumbite', 'comisiones', 'VE', 'USD', 167, 'comision_viaje', ?, '2026-11-11 12:00:00')",
    )
      .bind(`reserva_viaje:op-guayana:${miembro?.usuario_id}:cobrada:divoox`)
      .run();
    await liquidarSemana(m.DB, '2026-11-09');
    const deGerente = await montoEquipo(m, elensi.g.id);
    expect(deGerente).toBe(83);
    expect(167 - deGerente).toBe(84);
  });

  it('si la zona cambia su comisión, el Gerente sigue cobrando sus 5 puntos y no un tercio de otra cosa', async () => {
    const { m, elensi, poner } = await vigia(1000);
    // Se guardó con la zona al 10 % (5 puntos = la mitad)…
    await poner(elensi.g.id, { ...REPARTO_ELENSI, alcance: 'equipo', tasaViaje: 1000 });
    // …y después la zona pasó al 15 %: un viaje de 10 USD deja 1,50.
    await m.DB.prepare(
      "UPDATE politicas_financieras SET activa = 0 WHERE id LIKE 'pol-%-zona'",
    ).run();
    await politicaZona(m, 'quince', { ride: 1500, car: 1500 }, '2026-01-02 00:00:00');
    await elensi.viaje();
    await liquidarSemana(m.DB, '2026-11-09');
    // 5 puntos de 10 USD = 0,50 (un tercio de 1,50). Con la tasa escrita a mano habría cobrado 0,75.
    expect(await montoEquipo(m, elensi.g.id)).toBe(50);
    const fila = await m.DB.prepare(
      'SELECT puntos_viaje, tasa_viaje FROM gerente_liquidaciones WHERE gerente_id = ?',
    )
      .bind(elensi.g.id)
      .first();
    expect(fila).toEqual({ puntos_viaje: 500, tasa_viaje: 1500 });
  });

  it('con Moto y Carro cobrando distinto, los puntos no se pueden guardar', async () => {
    const { m, elensi, poner } = await vigia(1000);
    await m.DB.prepare(
      "UPDATE politicas_financieras SET activa = 0 WHERE id = 'pol-car-zona'",
    ).run();
    await politicaZona(m, 'carro', { ride: 1000, car: 1500 }, '2026-01-02 00:00:00');
    await m.DB.prepare(
      "UPDATE politicas_financieras SET activa = 0 WHERE id = 'pol-ride-carro'",
    ).run();
    const r = await poner(elensi.g.id, { ...REPARTO_ELENSI, alcance: 'equipo', tasaViaje: 1000 });
    expect(r.estado).toBe(422);
    expect(String(r.datos.error)).toContain('Moto cobra 10 % y Carro 15 %');
  });
});

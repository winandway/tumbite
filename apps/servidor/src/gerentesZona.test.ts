import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { sentencias } from './migraciones/sentencias';
import { mundo } from './pruebas/ayuda';
import { TAREAS_RELOJ } from './rutas/operacion';
import { queTeFalta } from './queTeFalta';
import { barraActivacion } from './activacion';
import { fichaKyc } from './kycSimple';
import {
  esGerenteSql,
  liquidarSemana,
  liquidarSemanaPasada,
  promoEnBaseEquipo,
  repartirParte,
} from './gerentesZona';
import { ACUERDO_GERENTE_ANTERIOR, ACUERDO_GERENTE_VERSION } from '@tumbite/compartido';

/**
 * C-GERENTE-ZONA (30 nov 2026, Richard: un Gerente de Zona por zona, con sus ganancias) — todos los
 * países. Pieza 1: las tablas, el relleno desde los equipos de gerente de hoy y el fragmento SQL único
 * que dice si una cuenta tiene cargo activo.
 */
const MIAMI = 'US-FL-MIAMI';

/** Un equipo de gerente como los de hoy: nació por la ruta de líneas (tiene fila en `lineas`). */
async function conEquipoDeHoy() {
  const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' }, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const lider = await m.cuenta('repartidor', 'Gina Gerente');
  await m.DB.prepare(
    'UPDATE usuarios SET telefono = ?, telefono_canonico = ?, zona_id = ? WHERE id = ?',
  )
    .bind('+13055550131', '13055550131', MIAMI, lider.id)
    .run();
  const r = await m.llamar(
    'POST',
    '/datos/admin/lineas',
    {
      nombre: 'Equipo Ejemplo',
      zonaId: MIAMI,
      tipo: 'ambos',
      lider: '+13055550131',
      contacto2Nombre: 'Contacto Dos',
      contacto2Telefono: '+13055550232',
    },
    admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  return { m, admin, lider, equipoId: r.datos.linea.id as string };
}

const bloqueRelleno = () => {
  const esquema = readFileSync(join(__dirname, '..', '..', '..', 'schema.sql'), 'utf8');
  const desde = esquema.indexOf('-- C-GERENTE-ZONA-RELLENO');
  expect(desde).toBeGreaterThan(0);
  const hasta = esquema.indexOf('-- FIN C-GERENTE-ZONA-RELLENO', desde);
  return sentencias(esquema.slice(desde, hasta));
};

describe('C-GERENTE-ZONA pieza 1: tablas, relleno y esGerenteSql', () => {
  it('el relleno nombra Gerente al líder de cada equipo de gerente activo, desde el día del equipo, y repetirlo no cambia nada', async () => {
    const { m, lider, equipoId } = await conEquipoDeHoy();
    await m.DB.prepare("UPDATE equipos SET creado_en = '2026-11-20 10:00:00' WHERE id = ?")
      .bind(equipoId)
      .run();
    for (let vuelta = 0; vuelta < 2; vuelta++)
      for (const s of bloqueRelleno()) await m.DB.prepare(s).run();
    const { results } = await m.DB.prepare(
      'SELECT id, usuario_id, zona_id, equipo_id, cargo, inicio_en, fin_en FROM gerentes_zona',
    ).all();
    expect(results).toEqual([
      {
        id: `gz-${equipoId}`,
        usuario_id: lider.id,
        zona_id: MIAMI,
        equipo_id: equipoId,
        cargo: 'gerente',
        inicio_en: '2026-11-20 10:00:00',
        fin_en: null,
      },
    ]);
  });

  it('un cargo quitado no vuelve con el relleno', async () => {
    const { m, equipoId } = await conEquipoDeHoy();
    for (const s of bloqueRelleno()) await m.DB.prepare(s).run();
    await m.DB.prepare("UPDATE gerentes_zona SET fin_en = datetime('now'), motivo_fin = 'x'").run();
    for (const s of bloqueRelleno()) await m.DB.prepare(s).run();
    const n = await m.DB.prepare(
      'SELECT COUNT(*) AS n, SUM(fin_en IS NULL) AS activos FROM gerentes_zona WHERE equipo_id = ?',
    )
      .bind(equipoId)
      .first<{ n: number; activos: number }>();
    expect(n).toEqual({ n: 1, activos: 0 });
  });

  it('C-VARIOS-GERENTES y C-GERENTE-DOS-ZONAS: dos gerentes en una zona sí; una persona con dos zonas sí; dos cargos de la misma persona en la MISMA zona, nunca', async () => {
    const { m, lider } = await conEquipoDeHoy();
    for (const s of bloqueRelleno()) await m.DB.prepare(s).run();
    const otro = await m.cuenta('repartidor', 'Otro Gerente');
    await expect(
      m.DB.prepare(
        "INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, cargo, inicio_en) VALUES ('x1', ?, ?, 'eq-x', 'gerente', datetime('now'))",
      )
        .bind(otro.id, MIAMI)
        .run(),
    ).resolves.toBeTruthy();
    await expect(
      m.DB.prepare(
        "INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, cargo, inicio_en) VALUES ('x2', ?, 'VE-OTRA', 'eq-y', 'gerente', datetime('now'))",
      )
        .bind(lider.id)
        .run(),
    ).resolves.toBeTruthy();
    await expect(
      m.DB.prepare(
        "INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, cargo, inicio_en) VALUES ('x3', ?, 'VE-OTRA', 'eq-z', 'gerente', datetime('now'))",
      )
        .bind(lider.id)
        .run(),
    ).rejects.toThrow();
  });

  it('esGerenteSql dice 1 solo con cargo activo', async () => {
    const { m, lider } = await conEquipoDeHoy();
    const otro = await m.cuenta('repartidor', 'Rita Ruta');
    const leer = (id: string) =>
      m.DB.prepare(`SELECT ${esGerenteSql('u.id')} AS g FROM usuarios u WHERE u.id = ?`)
        .bind(id)
        .first<{ g: number }>();
    expect((await leer(lider.id))?.g).toBe(0);
    for (const s of bloqueRelleno()) await m.DB.prepare(s).run();
    expect((await leer(lider.id))?.g).toBe(1);
    expect((await leer(otro.id))?.g).toBe(0);
    await m.DB.prepare("UPDATE gerentes_zona SET fin_en = datetime('now')").run();
    expect((await leer(lider.id))?.g).toBe(0);
  });
});

const OTRA = 'VE-PRUEBA-GERENTE';

async function conPanel() {
  const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' }, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, lat, lng, activa) VALUES (?, 'Zona Ejemplo', 'VE', 'USD', 8.6, -71.6, 1)",
  )
    .bind(OTRA)
    .run();
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  return { m, admin, equipo };
}

describe('C-GERENTE-ZONA pieza 2: el equipo de Divoox nombra, asciende, cambia de zona y quita', () => {
  it('nombrar crea su equipo con código, enlace de divoox.com y queda en la lista con su forma', async () => {
    const { m, equipo } = await conPanel();
    const yus = await m.cuenta('repartidor', 'Yusmary Ejemplo');
    const r = await equipo('POST', '/datos/admin/gerentes-zona', {
      usuarioId: yus.id,
      zonaId: MIAMI,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const g = r.datos.gerente;
    expect(g).toMatchObject({
      usuarioId: yus.id,
      nombre: 'Yusmary Ejemplo',
      zona: { id: MIAMI, nombre: 'Miami' },
      cargo: 'gerente',
      finEn: null,
      acuerdoAceptadoEn: null,
      caja: null,
      ganancias: { semanaEnCurso: [], porPagar: [], pagado: [] },
    });
    expect(g.equipo.codigo).toMatch(/^[A-Z0-9]{6,}$/);
    expect(g.equipo.enlace).toBe(`https://divoox.com/join/${g.equipo.codigo}`);
    // C-ACUERDO-FUNDADOR: el acuerdo de fundador no vence.
    expect(g.venceEn).toBeNull();
    // C-GERENTE-POR-CIUDAD: su código ya no hace nada; el enlace viejo dice que manda la ciudad.
    const pub = await m.llamar('GET', `/datos/publico/invitacion/${g.equipo.codigo}`);
    expect(pub.datos).toEqual({ invitacion: null, porCiudad: true });
    const lista = await equipo('GET', '/datos/admin/gerentes-zona');
    expect(lista.estado).toBe(200);
    expect(lista.datos.porcentajes).toEqual({ saldo: 10, equipo: 15, extraDirector: 5, meses: 0 });
    expect(lista.datos.gerentes.map((x: { id: string }) => x.id)).toEqual([g.id]);
    expect(lista.datos.anteriores).toEqual([]);
    const audit = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'gerente_nombrar'",
    ).first<{ n: number }>();
    expect(audit?.n).toBe(1);
  });

  it('una cuenta de cliente también puede ser Gerente de Zona', async () => {
    const { m, equipo } = await conPanel();
    const cli = await m.cuenta('cliente', 'Carla Cliente');
    const r = await equipo('POST', '/datos/admin/gerentes-zona', {
      usuarioId: cli.id,
      zonaId: OTRA,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  });

  it('C-VARIOS-GERENTES: dos Gerentes en la misma zona; 409 ya_es_gerente y 404 sin cuenta', async () => {
    const { m, equipo } = await conPanel();
    const a = await m.cuenta('repartidor', 'Ana Primera');
    const b = await m.cuenta('repartidor', 'Beto Segundo');
    expect(
      (await equipo('POST', '/datos/admin/gerentes-zona', { usuarioId: a.id, zonaId: MIAMI }))
        .estado,
    ).toBe(201);
    // Richard (30 nov 2026): El Vigía tiene dos Gerentes de Zona. La segunda en la misma zona entra.
    const segunda = await equipo('POST', '/datos/admin/gerentes-zona', {
      usuarioId: b.id,
      zonaId: MIAMI,
    });
    expect(segunda.estado, JSON.stringify(segunda.datos)).toBe(201);
    const ya = await equipo('POST', '/datos/admin/gerentes-zona', {
      usuarioId: a.id,
      zonaId: OTRA,
    });
    expect(ya.estado).toBe(409);
    expect(ya.datos.codigo).toBe('ya_es_gerente');
    const nadie = await equipo('POST', '/datos/admin/gerentes-zona', {
      usuarioId: 'no-existe',
      zonaId: OTRA,
    });
    expect(nadie.estado).toBe(404);
  });

  it('ascender a Director, cambiar de zona (aunque ya tenga otro Gerente) y quitar el cargo', async () => {
    const { m, equipo } = await conPanel();
    const a = await m.cuenta('repartidor', 'Ana Primera');
    const b = await m.cuenta('repartidor', 'Beto Segundo');
    const ga = (
      await equipo('POST', '/datos/admin/gerentes-zona', { usuarioId: a.id, zonaId: MIAMI })
    ).datos.gerente;
    const gb = (
      await equipo('POST', '/datos/admin/gerentes-zona', { usuarioId: b.id, zonaId: OTRA })
    ).datos.gerente;
    const asc = await equipo('POST', `/datos/admin/gerentes-zona/${ga.id}/ascender`);
    expect(asc.estado).toBe(200);
    expect(asc.datos.gerente.cargo).toBe('director');
    // C-VARIOS-GERENTES: la zona de destino ya tiene Gerente y se puede mover igual.
    const conOtro = await equipo('POST', `/datos/admin/gerentes-zona/${ga.id}/zona`, {
      zonaId: OTRA,
    });
    expect(conOtro.estado, JSON.stringify(conOtro.datos)).toBe(200);
    const q = await equipo('POST', `/datos/admin/gerentes-zona/${gb.id}/quitar`, {
      motivo: 'Dejó la zona',
    });
    expect(q.estado).toBe(200);
    expect(q.datos.gerente.finEn).toBeTruthy();
    const mover = await equipo('POST', `/datos/admin/gerentes-zona/${ga.id}/zona`, {
      zonaId: OTRA,
    });
    expect(mover.estado).toBe(200);
    expect(mover.datos.gerente.zona.id).toBe(OTRA);
    const eq = await m.DB.prepare('SELECT zona_id FROM equipos WHERE id = ?')
      .bind(ga.equipo.id)
      .first<{ zona_id: string }>();
    expect(eq?.zona_id).toBe(OTRA);
    const lista = await equipo('GET', '/datos/admin/gerentes-zona');
    expect(lista.datos.anteriores.map((x: { id: string }) => x.id)).toEqual([gb.id]);
  });

  it('el próximo Gerente de la zona recibe a los miembros del equipo del que se fue', async () => {
    const { m, equipo } = await conPanel();
    const a = await m.cuenta('repartidor', 'Ana Primera');
    const ga = (
      await equipo('POST', '/datos/admin/gerentes-zona', { usuarioId: a.id, zonaId: OTRA })
    ).datos.gerente;
    const conductor = await m.cuenta('repartidor', 'Nico Nuevo');
    // C-GERENTE-POR-CIUDAD: el equipo lo decide su ciudad.
    await m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?')
      .bind(OTRA, conductor.id)
      .run();
    expect(
      (
        await m.llamar(
          'POST',
          '/datos/repartidor/invitacion',
          { codigo: ga.equipo.codigo },
          conductor.token,
        )
      ).estado,
    ).toBe(201);
    await equipo('POST', `/datos/admin/gerentes-zona/${ga.id}/quitar`, { motivo: 'Dejó la zona' });
    const b = await m.cuenta('cliente', 'Beto Segundo');
    const gb = (
      await equipo('POST', '/datos/admin/gerentes-zona', { usuarioId: b.id, zonaId: OTRA })
    ).datos.gerente;
    const fila = await m.DB.prepare('SELECT equipo_id FROM miembros_equipo WHERE usuario_id = ?')
      .bind(conductor.id)
      .first<{ equipo_id: string }>();
    expect(fila?.equipo_id).toBe(gb.equipo.id);
  });

  it('porcentajes: enteros de 0 a 50, se guardan y quedan en la auditoría', async () => {
    const { m, equipo } = await conPanel();
    expect(
      (
        await equipo('PUT', '/datos/admin/gerentes-zona/porcentajes', {
          saldo: 60,
          equipo: 15,
          extraDirector: 5,
        })
      ).estado,
    ).toBe(400);
    const r = await equipo('PUT', '/datos/admin/gerentes-zona/porcentajes', {
      saldo: 12,
      equipo: 18,
      extraDirector: 4,
    });
    expect(r.estado).toBe(200);
    expect((await equipo('GET', '/datos/admin/gerentes-zona')).datos.porcentajes).toEqual({
      saldo: 12,
      equipo: 18,
      extraDirector: 4,
      meses: 0,
    });
    const a = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'gerentes_porcentajes'",
    ).first<{ n: number }>();
    expect(a?.n).toBe(1);
  });

  it('un conductor no entra a las rutas del equipo de Divoox', async () => {
    const { m } = await conPanel();
    const c = await m.cuenta('repartidor', 'Rita Ruta');
    expect((await m.llamar('GET', '/datos/admin/gerentes-zona', undefined, c.token)).estado).toBe(
      403,
    );
  });
});

const SEMANA = '2026-11-09';

/** Un Gerente en la zona de Venezuela con su Punto Divoox, un conductor de su equipo y otro de fuera. */
async function conGanancias() {
  const { m, admin, equipo } = await conPanel();
  const ger = await m.cuenta('repartidor', 'Yusmary Ejemplo');
  await m.DB.prepare(
    "UPDATE usuarios SET telefono = '+584121817669', telefono_canonico = '584121817669' WHERE id = ?",
  )
    .bind(ger.id)
    .run();
  const g = (
    await equipo('POST', '/datos/admin/gerentes-zona', { usuarioId: ger.id, zonaId: OTRA })
  ).datos.gerente;
  await m.DB.prepare("UPDATE gerentes_zona SET inicio_en = '2026-11-02 00:00:00' WHERE id = ?")
    .bind(g.id)
    .run();
  const mio = await m.cuenta('repartidor', 'Nico Nuevo');
  const ajeno = await m.cuenta('repartidor', 'Otro Conductor');
  await m.DB.prepare(
    "INSERT INTO miembros_equipo (usuario_id, equipo_id, creado_en) VALUES (?, ?, '2026-11-10 00:00:00')",
  )
    .bind(mio.id, g.equipo.id)
    .run();
  // El otro conductor es de OTRO equipo: lo suyo no le toca.
  await m.DB.prepare(
    "INSERT INTO miembros_equipo (usuario_id, equipo_id, creado_en) VALUES (?, 'eq-otro', '2026-11-01 00:00:00')",
  )
    .bind(ajeno.id)
    .run();
  const libro = (ref: string, monto: number, en: string, moneda = 'USD') =>
    m.DB.prepare(
      "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, creado_en) VALUES (?, 'tumbite', 'comisiones', 'VE', ?, ?, 'comision', ?, ?)",
    )
      .bind(`l-${ref}`, moneda, monto, ref, en)
      .run();
  // Antes de entrar al equipo: no cuenta.
  await libro(`reserva_viaje:op0:${mio.id}:cobrada:divoox`, 900, '2026-11-09 12:00:00');
  await libro(`reserva_viaje:op1:${mio.id}:cobrada:divoox`, 1000, '2026-11-11 12:00:00');
  await libro(`comision:p1:${mio.id}:tumbite`, 500, '2026-11-12 12:00:00');
  await libro(`comision:p2:${mio.id}:devuelta:tumbite`, -200, '2026-11-12 13:00:00');
  await libro(`reserva_viaje:op2:${mio.id}:cobrada:divoox`, 20000, '2026-11-13 12:00:00', 'VES');
  // De otro conductor, y de la semana siguiente: no cuentan.
  await libro(`reserva_viaje:op3:${ajeno.id}:cobrada:divoox`, 700, '2026-11-11 12:00:00');
  await libro(`reserva_viaje:op4:${mio.id}:cobrada:divoox`, 800, '2026-11-16 12:00:00');
  // Su Punto Divoox (mismo celular, escrito a la venezolana) y otro agente. Es un punto de antes
  // (sin cuenta unida): el panel que nació al nombrarlo (C-GERENTE-CON-PANEL) se quita para simularlo.
  await m.DB.prepare('DELETE FROM agentes WHERE usuario_id = ?').bind(g.usuarioId).run();
  await m.DB.prepare(
    "INSERT INTO agentes (id, nombre, correo, telefono, zona_id) VALUES ('ag-yus', 'Punto Yusmary', 'punto@ejemplo.com', '0412 1817 669', ?), ('ag-otro', 'Otro Punto', 'otro@ejemplo.com', '0414 0000 001', ?)",
  )
    .bind(OTRA, OTRA)
    .run();
  const venta = (id: string, agente: string, monto: number, en: string) =>
    m.DB.prepare(
      "INSERT INTO ventas_saldo_agente (id, agente_id, conductor_id, zona_id, pais, moneda, monto, paga_en, creado_en) VALUES (?, ?, ?, ?, 'VE', 'USD', ?, 'USD', ?)",
    )
      .bind(id, agente, ajeno.id, OTRA, monto, en)
      .run();
  await venta('v1', 'ag-yus', 3000, '2026-11-11 09:00:00');
  await venta('v2', 'ag-otro', 5000, '2026-11-11 09:00:00');
  return { m, admin, equipo, ger, g, mio };
}

const leerLiq = (m: Awaited<ReturnType<typeof conGanancias>>['m'], gid: string) =>
  m.DB.prepare(
    'SELECT semana, moneda, saldo_vendido, comision_equipo, pct_saldo, pct_equipo, monto_saldo, monto_equipo, total, estado FROM gerente_liquidaciones WHERE gerente_id = ? ORDER BY moneda',
  )
    .bind(gid)
    .all()
    .then((r) => r.results);

describe('C-SEMANA-HORA-LOCAL: la semana del Gerente cierra a la medianoche de su ciudad', () => {
  it('el viaje del domingo a las 10 p. m. en Venezuela cuenta en esa semana; el cambio no deja horas sin contar', async () => {
    const { m, g, mio } = await conGanancias();
    await m.DB.prepare("UPDATE zonas SET zona_horaria = 'America/Caracas' WHERE id = ?")
      .bind(OTRA)
      .run();
    const viaje = (n: string, monto: number, en: string) =>
      m.DB.prepare(
        "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, creado_en) VALUES (?, 'tumbite', 'comisiones', 'VE', 'USD', ?, 'comision', ?, ?)",
      )
        .bind(`l-loc-${n}`, monto, `reserva_viaje:loc${n}:${mio.id}:cobrada:divoox`, en)
        .run();
    // Domingo 13 dic a las 10 p. m. en Venezuela (lunes 02:00 UTC): la semana del cambio empieza
    // donde terminó la anterior (lunes 00:00 UTC), así que va en la del 14 dic, no se pierde.
    await viaje('a', 1000, '2026-12-14 02:00:00');
    // Domingo 20 dic a las 11 p. m. en Venezuela (lunes 21 a las 03:00 UTC): todavía es la semana del 14.
    await viaje('b', 2000, '2026-12-21 03:00:00');
    // Lunes 21 a la 1 a. m. en Venezuela (05:00 UTC): ya es la semana del 21.
    await viaje('c', 4000, '2026-12-21 05:00:00');
    await liquidarSemana(m.DB, '2026-12-14');
    await liquidarSemana(m.DB, '2026-12-21');
    const filas = (await leerLiq(m, g.id)) as { semana: string; comision_equipo: number }[];
    const de = (semana: string) => filas.find((f) => f.semana === semana)?.comision_equipo;
    expect(de('2026-12-14')).toBe(3000);
    expect(de('2026-12-21')).toBe(4000);
  });
});

describe('C-GERENTE-POR-VIAJE: la parte del Gerente en cada viaje cuadra al centavo con la semana', () => {
  it('el reparto suma exacto lo de la semana, aunque cada viaje tenga centavos sueltos', () => {
    expect(repartirParte([1, 1, 1], 50, 1)).toEqual([1, 0, 0]);
    expect(repartirParte([1000, 500, -200], 15, 195)).toEqual([150, 75, -30]);
    for (const [c, pct] of [
      [[333, 333, 334], 15],
      [[7, 11, 13, 17], 33],
      [[999, 1, -500], 20],
    ] as [number[], number][]) {
      const total = Math.floor((c.reduce((a, b) => a + b, 0) * pct) / 100);
      expect(repartirParte(c, pct, total).reduce((a, b) => a + b, 0)).toBe(total);
    }
  });

  it('al liquidar la semana guarda la parte de cada viaje y su suma es la liquidación', async () => {
    const { m, g } = await conGanancias();
    await liquidarSemana(m.DB, SEMANA);
    const liq = (
      await m.DB.prepare(
        'SELECT id, moneda, monto_equipo FROM gerente_liquidaciones WHERE gerente_id = ?',
      )
        .bind(g.id)
        .all<{ id: string; moneda: string; monto_equipo: number }>()
    ).results;
    expect(liq.length).toBeGreaterThan(0);
    for (const l of liq) {
      const suma = await m.DB.prepare(
        'SELECT COALESCE(SUM(parte), 0) AS s, COUNT(*) AS n FROM gerente_partes_viaje WHERE liquidacion_id = ?',
      )
        .bind(l.id)
        .first<{ s: number; n: number }>();
      if (l.monto_equipo > 0) expect(suma?.n).toBeGreaterThan(0);
      expect(Number(suma?.s)).toBe(Number(l.monto_equipo));
    }
    // El viaje op1 (1000 de comisión, 15 %) queda con su parte y su operación.
    const op1 = await m.DB.prepare(
      "SELECT parte, pct FROM gerente_partes_viaje WHERE operacion_id = 'op1'",
    ).first<{ parte: number; pct: number }>();
    expect(op1).toEqual({ parte: 150, pct: 15 });
    // Repetir la liquidación no duplica nada.
    await liquidarSemana(m.DB, SEMANA);
    const n = await m.DB.prepare('SELECT COUNT(*) AS n FROM gerente_partes_viaje').first<{
      n: number;
    }>();
    // Tres comisiones en dólares y una en bolívares.
    expect(n?.n).toBe(4);
  });
});

describe('C-GERENTE-ZONA pieza 3: ganancias y liquidación semanal', () => {
  it('15 % de lo que Divoox gana con su equipo desde que cada uno entró, por moneda; el 10 % del saldo NO se paga aquí otra vez; repetir no duplica', async () => {
    const { m, g } = await conGanancias();
    expect(await liquidarSemana(m.DB, SEMANA)).toBe(2);
    expect(await liquidarSemana(m.DB, SEMANA)).toBe(0);
    expect(await leerLiq(m, g.id)).toEqual([
      {
        semana: SEMANA,
        moneda: 'USD',
        saldo_vendido: 3000,
        comision_equipo: 1300,
        pct_saldo: 10,
        pct_equipo: 15,
        // C-COMISION-UNA-VEZ: el 10 % del saldo va en su caja, no aquí (nunca 20 % sobre la misma venta).
        monto_saldo: 0,
        monto_equipo: 195,
        total: 195,
        estado: 'por_pagar',
      },
      {
        semana: SEMANA,
        moneda: 'VES',
        saldo_vendido: 0,
        comision_equipo: 20000,
        pct_saldo: 10,
        pct_equipo: 15,
        monto_saldo: 0,
        monto_equipo: 3000,
        total: 3000,
        estado: 'por_pagar',
      },
    ]);
  });

  it('C-PROMO-SIN-COMISION: la comisión pagada con saldo promocional no entra en la base del 15 %', async () => {
    const { m, g } = await conGanancias();
    const mio = (await m.DB.prepare(
      "SELECT usuario_id AS id FROM miembros_equipo WHERE equipo_id = ? AND creado_en = '2026-11-10 00:00:00'",
    )
      .bind(g.equipo.id)
      .first<{ id: string }>())!;
    // Un Gerente (cualquiera) le dio 6 dólares de saldo promocional después de entrar al equipo.
    await m.DB.prepare(
      "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, creado_en) VALUES ('l-promo', ?, 'prepago', 'VE', 'USD', 600, 'carga_promocional', 'promo-gerente:x', '2026-11-10 06:00:00')",
    )
      .bind(mio.id)
      .run();
    await liquidarSemana(m.DB, SEMANA);
    const usd = (await leerLiq(m, g.id))[0] as { comision_equipo: number; monto_equipo: number };
    // 1300 de comisiones: la de 1000 se paga primero con los 600 de promoción; la devolución de 200
    // vuelve primero a la promoción. Base: 1300 − 400 = 900 → 15 % = 135 (antes, 195).
    expect(usd).toMatchObject({ comision_equipo: 900, monto_equipo: 135 });
  });

  it('C-PROMO-SIN-COMISION: el reparto del saldo promocional (primero se gasta el regalo)', () => {
    const ev = (
      t: 'p' | 'c',
      monto: number,
      enBase: boolean,
      moneda = 'USD',
    ): Parameters<typeof promoEnBaseEquipo>[0][number] => ({
      tipo: t,
      cuenta: 'c1',
      moneda,
      monto,
      enBase,
    });
    // La promoción de antes de entrar al equipo la gasta una comisión de antes: no descuenta nada.
    expect(
      promoEnBaseEquipo([ev('p', 500, false), ev('c', 500, false), ev('c', 800, true)]),
    ).toEqual(new Map());
    // Cubre solo hasta lo que hay; cada moneda va aparte.
    expect(
      promoEnBaseEquipo([
        ev('p', 300, false),
        ev('c', 1000, true),
        ev('c', 400, true),
        ev('p', 100, false, 'VES'),
        ev('c', 50, true, 'VES'),
      ]),
    ).toEqual(
      new Map([
        ['USD', 300],
        ['VES', 50],
      ]),
    );
  });

  it('el Director de Zona gana el 15 % más el extra (20 %)', async () => {
    const { m, g, equipo } = await conGanancias();
    await equipo('POST', `/datos/admin/gerentes-zona/${g.id}/ascender`);
    await liquidarSemana(m.DB, SEMANA);
    const usd = (await leerLiq(m, g.id))[0] as { pct_equipo: number; monto_equipo: number };
    expect(usd).toMatchObject({ pct_equipo: 20, monto_equipo: 260 });
  });

  it('C-ACUERDO-FUNDADOR: pasados 12 meses del nombramiento SIGUE ganando (no vence), aunque la config guarde meses viejos', async () => {
    const { m, g } = await conGanancias();
    await m.DB.prepare("UPDATE gerentes_zona SET inicio_en = '2025-11-01 00:00:00' WHERE id = ?")
      .bind(g.id)
      .run();
    await m.DB.prepare(
      'INSERT INTO config (clave, valor) VALUES (\'gerentes:porcentajes\', \'{"saldo":10,"equipo":15,"extraDirector":5,"meses":12}\') ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor',
    ).run();
    expect(await liquidarSemana(m.DB, SEMANA)).toBe(2);
  });

  it('si se le quita el cargo a mitad de semana, se le paga lo ganado hasta ese día', async () => {
    const { m, g } = await conGanancias();
    await m.DB.prepare("UPDATE gerentes_zona SET fin_en = '2026-11-12 00:00:00' WHERE id = ?")
      .bind(g.id)
      .run();
    await liquidarSemana(m.DB, SEMANA);
    expect(await leerLiq(m, g.id)).toEqual([
      expect.objectContaining({
        moneda: 'USD',
        saldo_vendido: 3000,
        comision_equipo: 1000,
        total: 150,
      }),
    ]);
  });

  it('el reloj liquida la semana pasada una sola vez', async () => {
    const { m, g } = await conGanancias();
    expect(TAREAS_RELOJ.some((t) => t.nombre === 'gerentes_liquidacion_semanal')).toBe(true);
    const lunes = new Date('2026-11-16T13:00:00Z');
    // Antes de que termine en todas las ciudades, todavía no.
    expect(await liquidarSemanaPasada(m.DB, new Date('2026-11-16T05:00:00Z'))).toBe(0);
    expect(await liquidarSemanaPasada(m.DB, lunes)).toBe(2);
    await m.DB.prepare('DELETE FROM gerente_liquidaciones').run();
    expect(await liquidarSemanaPasada(m.DB, new Date('2026-11-17T13:00:00Z'))).toBe(0);
    expect(await leerLiq(m, g.id)).toEqual([]);
  });

  it('marcar pagada: 409 falta_acuerdo sin el acuerdo; con él, pagada con su referencia; dos veces, 409', async () => {
    const { m, g, ger, equipo } = await conGanancias();
    await liquidarSemana(m.DB, SEMANA);
    const lista = await equipo('GET', `/datos/admin/gerentes-zona/${g.id}/liquidaciones`);
    expect(lista.estado).toBe(200);
    const usd = lista.datos.liquidaciones.find((l: { moneda: string }) => l.moneda === 'USD');
    expect(usd).toMatchObject({
      semana: SEMANA,
      estado: 'por_pagar',
      total: 195,
      pagadaEn: null,
      referenciaPago: null,
    });
    const sin = await equipo('POST', `/datos/admin/gerentes-zona/liquidaciones/${usd.id}/pagada`, {
      referencia: 'PM-001',
    });
    expect(sin.estado).toBe(409);
    expect(sin.datos.codigo).toBe('falta_acuerdo');
    const acepta = await m.llamar(
      'POST',
      '/datos/repartidor/mi-equipo/acuerdo',
      { version: ACUERDO_GERENTE_VERSION },
      ger.token,
    );
    expect(acepta.estado, JSON.stringify(acepta.datos)).toBe(200);
    const ok = await equipo('POST', `/datos/admin/gerentes-zona/liquidaciones/${usd.id}/pagada`, {
      referencia: 'PM-001',
    });
    expect(ok.estado).toBe(200);
    expect(ok.datos.liquidacion).toMatchObject({ estado: 'pagada', referenciaPago: 'PM-001' });
    const otra = await equipo('POST', `/datos/admin/gerentes-zona/liquidaciones/${usd.id}/pagada`, {
      referencia: 'PM-002',
    });
    expect(otra.estado).toBe(409);
    const vista = (await equipo('GET', '/datos/admin/gerentes-zona')).datos.gerentes[0];
    expect(vista.ganancias.pagado).toEqual([{ moneda: 'USD', total: 195 }]);
    expect(vista.ganancias.porPagar).toEqual([{ moneda: 'VES', total: 3000 }]);
    expect(vista.caja).toMatchObject({
      agenteId: 'ag-yus',
      nombre: 'Punto Yusmary',
      moneda: 'USD',
    });
  });
});

describe('C-GERENTE-ZONA pieza 4: «Mi equipo» del gerente en Driver y su acuerdo', () => {
  it('mi-equipo trae gerente con su cargo, porcentajes, acuerdo pendiente y ganancias; un conductor común recibe null', async () => {
    const { m, g, ger } = await conGanancias();
    await liquidarSemana(m.DB, SEMANA);
    const r = await m.llamar('GET', '/datos/repartidor/mi-equipo?acuerdo=2', undefined, ger.token);
    expect(r.estado).toBe(200);
    expect(r.datos.gerente).toMatchObject({
      id: g.id,
      cargo: 'gerente',
      zona: { id: OTRA, nombre: 'Zona Ejemplo' },
      inicioEn: '2026-11-02 00:00:00',
      venceEn: null,
      pctSaldo: 10,
      pctEquipo: 15,
      acuerdo: { version: ACUERDO_GERENTE_VERSION, aceptadoEn: null },
    });
    // C-ACUERDO-FUNDADOR: el texto vigente viene del servidor, amable y sin vencimiento.
    expect(r.datos.gerente.acuerdo.texto.es).toContain('sin fecha de vencimiento');
    expect(r.datos.gerente.acuerdo.texto.es).toContain(
      'acordamos juntos un traspaso ordenado de tu equipo, con un arreglo justo entre las partes',
    );
    expect(r.datos.gerente.acuerdo.texto.en).toContain('with no end date');
    expect(JSON.stringify(r.datos.gerente.acuerdo.texto)).not.toMatch(
      /meses|months|retira|withdrawn|pasa a otro|moves to another/,
    );
    expect(Array.isArray(r.datos.gerente.ganancias.semanaEnCurso)).toBe(true);
    expect(r.datos.gerente.ganancias.liquidaciones).toEqual([
      expect.objectContaining({ semana: SEMANA, moneda: 'USD', total: 195, estado: 'por_pagar' }),
      expect.objectContaining({ semana: SEMANA, moneda: 'VES', total: 3000, estado: 'por_pagar' }),
    ]);
    const otro = await m.cuenta('repartidor', 'Rita Ruta');
    const r2 = await m.llamar('GET', '/datos/repartidor/mi-equipo', undefined, otro.token);
    expect(r2.datos.gerente).toBeNull();
  });

  it('el acuerdo: solo el propio gerente, solo la versión vigente (409), y queda la fecha', async () => {
    const { m, ger } = await conGanancias();
    const otro = await m.cuenta('repartidor', 'Rita Ruta');
    expect(
      (
        await m.llamar(
          'POST',
          '/datos/repartidor/mi-equipo/acuerdo',
          { version: ACUERDO_GERENTE_VERSION },
          otro.token,
        )
      ).estado,
    ).toBe(403);
    const viejo = await m.llamar(
      'POST',
      '/datos/repartidor/mi-equipo/acuerdo',
      { version: '2026-01-01' },
      ger.token,
    );
    expect(viejo.estado).toBe(409);
    const ok = await m.llamar(
      'POST',
      '/datos/repartidor/mi-equipo/acuerdo',
      { version: ACUERDO_GERENTE_VERSION },
      ger.token,
    );
    expect(ok.estado).toBe(200);
    expect(ok.datos.aceptadoEn).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    const r = await m.llamar('GET', '/datos/repartidor/mi-equipo?acuerdo=2', undefined, ger.token);
    expect(r.datos.gerente.acuerdo.aceptadoEn).toBe(ok.datos.aceptadoEn);
  });

  it('C-ACUERDO-FUNDADOR: quien ya aceptó la versión vieja pasa a la nueva sin volver a aceptar y se le puede pagar', async () => {
    const { m, g, ger } = await conGanancias();
    await m.DB.prepare(
      "UPDATE gerentes_zona SET acuerdo_version = ?, acuerdo_aceptado_en = '2026-11-30 12:00:00' WHERE id = ?",
    )
      .bind(ACUERDO_GERENTE_ANTERIOR, g.id)
      .run();
    const r = await m.llamar('GET', '/datos/repartidor/mi-equipo?acuerdo=2', undefined, ger.token);
    expect(r.datos.gerente.acuerdo).toMatchObject({
      version: ACUERDO_GERENTE_VERSION,
      aceptadoEn: '2026-11-30 12:00:00',
    });
  });

  it('C-ACUERDO-FUNDADOR: la app de antes (sin ?acuerdo=2) no recibe la tarjeta del texto viejo y no puede aceptar la versión vieja', async () => {
    const { m, ger } = await conGanancias();
    const r = await m.llamar('GET', '/datos/repartidor/mi-equipo', undefined, ger.token);
    // La app vieja ve su propia versión ya «aceptada»: no dibuja la tarjeta con «12 meses».
    expect(r.datos.gerente.acuerdo.version).toBe(ACUERDO_GERENTE_ANTERIOR);
    expect(r.datos.gerente.acuerdo.aceptadoEn).toBeTruthy();
    expect(r.datos.gerente.acuerdo.texto).toBeUndefined();
    const viejo = await m.llamar(
      'POST',
      '/datos/repartidor/mi-equipo/acuerdo',
      { version: ACUERDO_GERENTE_ANTERIOR },
      ger.token,
    );
    expect(viejo.estado).toBe(409);
    expect(viejo.datos.codigo).toBe('acuerdo_viejo');
  });
});

describe('C-GERENTE-ZONA pieza 5: esGerente en las listas y fichas del panel', () => {
  it('Repartidores (lista y ficha), Clientes, Verificaciones (lista y ficha), Saldo de conductores y el buscador', async () => {
    const { m, equipo } = await conPanel();
    const ger = await m.cuenta('repartidor', 'Gerardo Gerente');
    const otro = await m.cuenta('repartidor', 'Gerardo Comun');
    const cli = await m.cuenta('cliente', 'Gerarda Clienta');
    const cliOtra = await m.cuenta('cliente', 'Gerarda Comun');
    for (const u of [ger, otro])
      await m.llamar('PUT', '/datos/conductor/ciudad', { zonaId: MIAMI }, u.token);
    const g = (
      await equipo('POST', '/datos/admin/gerentes-zona', { usuarioId: ger.id, zonaId: MIAMI })
    ).datos.gerente;
    await equipo('POST', '/datos/admin/gerentes-zona', { usuarioId: cli.id, zonaId: OTRA });
    const marca = (lista: { id: string; esGerente?: boolean }[], id: string) =>
      lista.find((x) => x.id === id)?.esGerente;

    const reps = (await equipo('GET', '/datos/admin/repartidores?cuentas=todas')).datos
      .repartidores;
    expect(marca(reps, ger.id)).toBe(true);
    expect(marca(reps, otro.id)).toBe(false);
    const ficha = (await equipo('GET', `/datos/admin/repartidores/${ger.id}`)).datos.repartidor;
    expect(ficha).toMatchObject({ esGerente: true, gerenteId: g.id });
    const ficha2 = (await equipo('GET', `/datos/admin/repartidores/${otro.id}`)).datos.repartidor;
    expect(ficha2).toMatchObject({ esGerente: false, gerenteId: null });

    const clis = (await equipo('GET', '/datos/admin/clientes?cuentas=todas')).datos.clientes;
    expect(marca(clis, cli.id)).toBe(true);
    expect(marca(clis, cliOtra.id)).toBe(false);

    const kyc = (await equipo('GET', '/datos/admin/kyc?estado=sin_enviar&cuentas=todas')).datos
      .solicitudes;
    expect(marca(kyc, ger.id)).toBe(true);
    expect(marca(kyc, otro.id)).toBe(false);
    const fichaKyc = (await equipo('GET', `/datos/admin/kyc/${ger.id}`)).datos;
    expect(fichaKyc.persona).toMatchObject({ esGerente: true, gerenteId: g.id });

    const ciudad = (await equipo('GET', `/datos/admin/conductores-ciudad?zona=${MIAMI}`)).datos
      .ciudad;
    expect(marca(ciudad.conductores, ger.id)).toBe(true);
    expect(marca(ciudad.conductores, otro.id)).toBe(false);

    const b = (await equipo('GET', '/datos/admin/buscar?q=Gerard')).datos;
    const todos = b.grupos.flatMap((x: { resultados: { id: string }[] }) => x.resultados);
    expect(marca(todos, ger.id)).toBe(true);
    expect(marca(todos, otro.id)).toBe(false);
    expect(marca(todos, cli.id)).toBe(true);
  });
});

describe('C-GERENTE-ZONA pieza 6: al Gerente de Zona solo se le pide identidad', () => {
  it('sin cargo le falta el vehículo; con cargo, «qué te falta», la barra, la luz y la ficha solo piden celular, cara y documento', async () => {
    const { m, equipo } = await conPanel();
    const ger = await m.cuenta('repartidor', 'Gerardo Gerente');
    await m.llamar('PUT', '/datos/conductor/ciudad', { zonaId: MIAMI }, ger.token);
    const IDENTIDAD = ['telefono', 'cara', 'documento', 'identidad'];
    const antes = await queTeFalta(m.DB, ger.id);
    expect(antes.faltas.map((f) => f.clave)).toContain('sin_vehiculo');
    expect((await barraActivacion(m.DB, ger.id)).pasos.map((p) => p.clave)).toContain('vehiculo');

    await equipo('POST', '/datos/admin/gerentes-zona', { usuarioId: ger.id, zonaId: MIAMI });
    const q = await queTeFalta(m.DB, ger.id);
    expect(q.gerente).toBe(true);
    for (const f of q.faltas) expect(['telefono', 'cara']).toContain(f.clave);
    const b = await barraActivacion(m.DB, ger.id);
    expect(b.gerente).toBe(true);
    expect(b.pasos.length).toBeGreaterThan(0);
    for (const p of b.pasos) expect(IDENTIDAD).toContain(p.clave);
    expect(b.total).toBe(b.pasos.filter((p) => !p.opcional || p.estado === 'hecho').length);
    // «Listo» sigue siendo lo que haría el reparto: el gerente no recibe viajes por serlo.
    expect(b.listo).toBe(false);
    const f = await fichaKyc(m.DB, ger.id);
    expect(f.luz.gerente).toBe(true);
    for (const x of f.luz.faltan) expect(IDENTIDAD).toContain(x.clave);
    for (const d of f.documentos) expect(['cedula', 'cara']).toContain(d.clave);
    const lista = (await equipo('GET', '/datos/admin/kyc?estado=sin_enviar&cuentas=todas')).datos
      .solicitudes;
    const fila = lista.find((x: { id: string }) => x.id === ger.id);
    if (fila?.luz) for (const x of fila.luz.faltan) expect(IDENTIDAD).toContain(x.clave);
  });
});

describe('C-BILLETERA-GANANCIAS: lo ganado nunca desaparece entre el corte de la semana y la liquidación', () => {
  /** Lunes 16 nov a las 00:10 UTC: en Venezuela, domingo a las 8:10 de la noche. El reloj todavía no liquidó. */
  const RECIEN_CORTADA = new Date('2026-11-16T00:10:00Z');

  async function conVentaPropia() {
    const x = await conGanancias();
    // Su Punto Divoox unido a su cuenta: de ahí sale el 10 % de lo que vende.
    await x.m.DB.prepare("UPDATE agentes SET usuario_id = ? WHERE id = 'ag-yus'")
      .bind(x.ger.id)
      .run();
    return x;
  }

  it('la semana recién cortada sale «calculando» en la billetera y en el total por cobrar; al liquidarla queda igual, y al pagarla pasa a cobrado', async () => {
    const { billeteraGerente } = await import('./billeteraGerente');
    const { cargoPorId } = await import('./gerentesZona');
    const { m, g } = await conVentaPropia();
    const cargo = (await cargoPorId(m.DB, g.id))!;
    const antes = await billeteraGerente(m.DB, cargo, RECIEN_CORTADA);
    expect(antes.historial.filter((f) => f.semana === SEMANA)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          origen: 'equipo',
          moneda: 'USD',
          total: 195,
          estado: 'calculando',
        }),
        // La caja va en hora de su ciudad: el domingo a las 8 de la noche su semana sigue en curso.
        expect.objectContaining({ origen: 'venta', moneda: 'USD', total: 300, estado: 'en_curso' }),
      ]),
    );
    const usd = (b: typeof antes, k: 'porCobrar' | 'cobrado') =>
      b[k].find((s) => s.moneda === 'USD')?.total ?? 0;
    expect(usd(antes, 'porCobrar')).toBe(495);
    expect(antes.meses.find((x) => x.moneda === 'USD')).toEqual({
      mes: '2026-11',
      moneda: 'USD',
      venta: 300,
      equipo: 195,
      total: 495,
    });
    // El reloj liquida: lo del equipo pasa a «por pagar» con el MISMO monto y no se cuenta dos veces.
    await liquidarSemana(m.DB, SEMANA);
    const liquidada = await billeteraGerente(m.DB, cargo, RECIEN_CORTADA);
    expect(usd(liquidada, 'porCobrar')).toBe(495);
    expect(liquidada.historial.filter((f) => f.semana === SEMANA && f.origen === 'equipo')).toEqual(
      [
        expect.objectContaining({ moneda: 'USD', total: 195, estado: 'por_pagar' }),
        expect.anything(),
      ],
    );
    // Pagada: sale del total por cobrar y entra en lo cobrado.
    await m.DB.prepare(
      "UPDATE gerente_liquidaciones SET estado = 'pagada', pagada_en = '2026-11-17 10:00:00' WHERE gerente_id = ? AND moneda = 'USD'",
    )
      .bind(g.id)
      .run();
    const pagada = await billeteraGerente(m.DB, cargo, RECIEN_CORTADA);
    expect(usd(pagada, 'porCobrar')).toBe(300);
    expect(usd(pagada, 'cobrado')).toBe(195);
  });

  it('la app que ya está en las tiendas ve la semana recién cortada en «Últimas liquidaciones», y la nueva su billetera', async () => {
    const { m, ger } = await conVentaPropia();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(RECIEN_CORTADA);
    try {
      const r = await m.llamar('GET', '/datos/repartidor/mi-equipo', undefined, ger.token);
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      const gan = r.datos.gerente.ganancias;
      expect(gan.semanaEnCurso).toEqual([]);
      expect(gan.liquidaciones).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            semana: SEMANA,
            moneda: 'USD',
            total: 195,
            estado: 'por_pagar',
          }),
        ]),
      );
      expect(gan.billetera.porCobrar).toEqual(
        expect.arrayContaining([{ moneda: 'USD', total: 495 }]),
      );
    } finally {
      vi.useRealTimers();
    }
  });
});

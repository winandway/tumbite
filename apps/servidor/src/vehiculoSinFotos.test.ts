import { describe, expect, it } from 'vitest';
import { MOTIVOS_TRABADA, mensajeVehiculoSinFotos } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import {
  LOTE_SIN_FOTOS_NUEVOS,
  detectarTrabadas,
  loteSinFotosNuevos,
  sinFotosQueNoPueden,
  listarCuentasTrabadas,
  revisarConductor,
  revisarCuentasTrabadas,
} from './cuentasTrabadas';
import type { Env } from './env';
import type { veredictosTrabajo } from './puedeTrabajar';
import {
  conMotivosNuevos,
  cuentasTrabadasViejas,
  rehacerCuentasTrabadas,
} from './esquemaCuentasTrabadas';
import { seguimientoZona } from './seguimientoZona';
import { causaPrincipal, comprobarTrabadas, seguirTrabadas } from './trabadasAuto';
import { trabadosPorVehiculoSinFotos, vehiculosSinFotos } from './vehiculoSinFotos';

/**
 * C-VEHICULO-SIN-FOTOS (26 dic 2026, caso de Gerencia) — todos los países. Driver guarda el vehículo
 * al terminar los datos y pide las fotos después: quien cerraba ahí quedaba con el vehículo guardado
 * sin ninguna foto (103 conductores reales) y el equipo no los veía juntos en ninguna parte.
 */
type M = ReturnType<typeof mundo>;
const ZONA = 'VE-MER-ELVIGIA';
let n = 0;
const id = (p: string) => `${p}-${++n}-${Math.random().toString(36).slice(2, 8)}`;
const q = (m: M, sql: string, ...v: unknown[]) =>
  m.DB.prepare(sql)
    .bind(...v)
    .run();

/** Un conductor con el vehículo guardado hace `horas` y sin fotos. */
async function sinFotos(m: M, o: { horas?: number; tipo?: string; nombre?: string } = {}) {
  const c = await m.cuenta('repartidor', o.nombre ?? 'Conductor Sin Foto');
  await q(
    m,
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES (?, 'El Vigía', 'VE', 'VES', 'America/Caracas', 8.6, -71.65, 20, 1)",
    ZONA,
  );
  await q(
    m,
    `INSERT INTO repartidores (usuario_id, conectado, zona_id) VALUES (?, 0, ?)
     ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`,
    c.id,
    ZONA,
  );
  await q(
    m,
    "UPDATE usuarios SET telefono_canonico = '+584141234567', zona_id = ? WHERE id = ?",
    ZONA,
    c.id,
  );
  const v = id('veh');
  await q(
    m,
    `INSERT INTO vehiculos (id, conductor_id, tipo, placa, placa_estado, estado, creado_en)
     VALUES (?, ?, ?, ?, 'L', 'registrado', datetime('now', ?))`,
    v,
    c.id,
    o.tipo ?? 'moto',
    `AB${n}C${Math.floor(Math.random() * 1e4)}`,
    `-${o.horas ?? 48} hours`,
  );
  return { ...c, vehiculo: v };
}

const foto = (m: M, vehiculo: string, estado = 'pendiente', tipo = 'foto_frente') =>
  q(
    m,
    'INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES (?, ?, ?, ?, ?)',
    id('doc'),
    vehiculo,
    tipo,
    'k',
    estado,
  );

describe('C-VEHICULO-SIN-FOTOS: la lista «Vehículo sin fotos»', () => {
  it('devuelve al conductor con su celular y su ciudad, y deja de devolverlo cuando sube la foto', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const c = await sinFotos(m);
    const lista = await vehiculosSinFotos(m.DB);
    const fila = lista.find((x) => x.conductorId === c.id);
    expect(fila).toMatchObject({
      telefono: '+584141234567',
      zonaId: ZONA,
      tipo: 'moto',
      identidad: 'sin_enviar',
      conApp: false,
      ultimoMensajeEn: null,
    });
    expect(fila?.ciudad).not.toBe('');
    await foto(m, c.vehiculo);
    expect((await vehiculosSinFotos(m.DB)).some((x) => x.conductorId === c.id)).toBe(false);
  });

  it('una foto rechazada no cuenta como subida; otra foto que no es la del frente, tampoco', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const c = await sinFotos(m);
    await foto(m, c.vehiculo, 'rechazado');
    await foto(m, c.vehiculo, 'pendiente', 'foto_placa');
    expect((await vehiculosSinFotos(m.DB)).some((x) => x.conductorId === c.id)).toBe(true);
  });

  it('no sale quien ya tiene otro vehículo en revisión o aprobado, ni una cuenta de prueba o nuestra', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const conOtro = await sinFotos(m);
    await q(
      m,
      "INSERT INTO vehiculos (id, conductor_id, tipo, placa, placa_estado, estado) VALUES (?, ?, 'carro', 'ZZ99ZZ', 'L', 'en_revision')",
      id('veh'),
      conOtro.id,
    );
    const prueba = await sinFotos(m);
    await q(m, 'UPDATE usuarios SET es_prueba = 1 WHERE id = ?', prueba.id);
    const nuestra = await sinFotos(m, { nombre: 'Soporte Divoox' });
    const baja = await sinFotos(m);
    await q(m, 'UPDATE usuarios SET activo = 0 WHERE id = ?', baja.id);
    const real = await sinFotos(m);
    const ids = new Set((await vehiculosSinFotos(m.DB)).map((x) => x.conductorId));
    expect(ids.has(real.id)).toBe(true);
    for (const x of [conOtro, prueba, nuestra, baja]) expect(ids.has(x.id)).toBe(false);
  });

  it('la bicicleta y «a pie» no salen: en Driver no llevan fotos', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const bici = await sinFotos(m, { tipo: 'bicicleta' });
    const pie = await sinFotos(m, { tipo: 'a_pie' });
    const carro = await sinFotos(m, { tipo: 'carro' });
    const ids = new Set((await vehiculosSinFotos(m.DB)).map((x) => x.conductorId));
    expect(ids.has(carro.id)).toBe(true);
    expect(ids.has(bici.id)).toBe(false);
    expect(ids.has(pie.id)).toBe(false);
  });

  it('el Gerente de Zona solo ve su ciudad', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const aqui = await sinFotos(m);
    const alla = await sinFotos(m);
    await q(m, "UPDATE repartidores SET zona_id = 'US-FL-MIAMI' WHERE usuario_id = ?", alla.id);
    await q(m, "UPDATE usuarios SET zona_id = 'US-FL-MIAMI' WHERE id = ?", alla.id);
    const ids = new Set(
      (await vehiculosSinFotos(m.DB, { zonaId: ZONA })).map((x) => x.conductorId),
    );
    expect(ids.has(aqui.id)).toBe(true);
    expect(ids.has(alla.id)).toBe(false);
  });
});

describe('C-VEHICULO-SIN-FOTOS: motivo propio en «Cuentas trabadas»', () => {
  it('entra con su motivo pasado un día, aunque no «pueda trabajar», y sale al subir la foto', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const viejo = await sinFotos(m, { horas: 48 });
    const reciente = await sinFotos(m, { horas: 2 });
    const hoy = await detectarTrabadas(m.DB);
    expect(hoy.some((t) => t.conductorId === viejo.id && t.motivo === 'vehiculo_sin_fotos')).toBe(
      true,
    );
    // Quien lo guardó hace dos horas está a media inscripción: todavía no es una cuenta trabada.
    expect(hoy.some((t) => t.conductorId === reciente.id)).toBe(false);
    expect((await trabadosPorVehiculoSinFotos(m.DB, viejo.id)).length).toBe(1);

    await revisarCuentasTrabadas(undefined, m.DB);
    const lista = await listarCuentasTrabadas(m.DB);
    expect(lista.find((x) => x.conductorId === viejo.id)?.motivos.map((x) => x.motivo)).toEqual([
      'vehiculo_sin_fotos',
    ]);

    await foto(m, viejo.vehiculo);
    expect(await revisarConductor(m.DB, viejo.id)).toEqual([]);
    expect((await listarCuentasTrabadas(m.DB)).some((x) => x.conductorId === viejo.id)).toBe(false);
  });

  it('no dispara la alerta de «conductores nuevos trabados» ni manda ningún aviso solo: pasa a una persona', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const c = await sinFotos(m, { horas: 72 });
    const r = await revisarCuentasTrabadas({ DB: m.DB, ...m.extra } as unknown as Env, m.DB);
    expect(r.nuevas).toBeGreaterThanOrEqual(1);
    expect(r.alertados).toBe(0);
    expect(
      await m.DB.prepare(
        'SELECT COUNT(*) AS n FROM cuentas_trabadas_alertas WHERE conductor_id = ?',
      )
        .bind(c.id)
        .first(),
    ).toEqual({ n: 0 });

    const antes = await m.DB.prepare('SELECT COUNT(*) AS n FROM rezagados_mensajes').first<{
      n: number;
    }>();
    const s = await seguirTrabadas({ DB: m.DB, ...m.extra } as unknown as Env, m.DB);
    expect(s.avisados).toBe(0);
    expect(await m.DB.prepare('SELECT COUNT(*) AS n FROM rezagados_mensajes').first()).toEqual(
      antes,
    );
    expect(
      await m.DB.prepare(
        'SELECT estado, porque, avisos, causa FROM trabadas_seguimiento WHERE conductor_id = ? AND cerrado_en IS NULL',
      )
        .bind(c.id)
        .first(),
    ).toEqual({
      estado: 'necesita_persona',
      porque: null,
      avisos: 0,
      causa: 'vehiculo_sin_fotos',
    });
  });

  it('la causa del caso es el vehículo sin fotos (nunca «sin conectarse»)', () => {
    expect(causaPrincipal(['vehiculo_sin_fotos'], false)).toBe('vehiculo_sin_fotos');
    // Con otro motivo (ya puede trabajar y se trabó por otra cosa), manda el otro: no pierde sus avisos.
    expect(causaPrincipal(['vehiculo_sin_fotos', 'sin_avisos'], false)).toBe('sin_avisos');
    expect(causaPrincipal(['viaje_trabado', 'vehiculo_sin_fotos'], false)).toBe('viaje_trabado');
  });

  it('quien ya terminó un viaje no sale en la lista ni recibe el motivo: la foto no lo frena', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const c = await sinFotos(m, { horas: 72 });
    const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
    await q(
      m,
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, zona_id, estado_general, creado_en)
       VALUES (?, 'carro', 'viaje_pasajero', ?, ?, ?, 'terminada', datetime('now', '-40 days'))`,
      id('op'),
      cliente.id,
      c.id,
      ZONA,
    );
    expect((await vehiculosSinFotos(m.DB)).some((x) => x.conductorId === c.id)).toBe(false);
    expect((await detectarTrabadas(m.DB)).some((t) => t.conductorId === c.id)).toBe(false);
  });

  it('quien sí puede trabajar no recibe el motivo (se le quitarían sus avisos de siempre)', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const c = await sinFotos(m, { horas: 72 });
    // `aptosDados` son los que la regla única dice que pueden trabajar.
    const hoy = await detectarTrabadas(m.DB, [c.id], new Date(), c.id);
    expect(hoy.some((t) => t.motivo === 'vehiculo_sin_fotos')).toBe(false);
    // Y sin estar entre los aptos, sí.
    const otro = await detectarTrabadas(m.DB, [], new Date(), c.id);
    expect(otro.some((t) => t.conductorId === c.id && t.motivo === 'vehiculo_sin_fotos')).toBe(
      true,
    );
  });

  it('por el camino del reloj: quien puede trabajar no entra, y el bloqueado entra aunque haya más de un lote delante', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    // Un lote entero de gente que SÍ puede trabajar, más vieja, y un bloqueado más nuevo detrás.
    const aptos = Array.from({ length: LOTE_SIN_FOTOS_NUEVOS }, (_, i) => ({
      conductorId: `apto-${String(i).padStart(2, '0')}`,
      zonaId: ZONA,
      desde: `2026-12-01 10:${String(i).padStart(2, '0')}:00`,
    }));
    const bloqueado = { conductorId: 'bloqueado', zonaId: ZONA, desde: '2026-12-20 10:00:00' };
    const pueden = new Set(aptos.map((a) => a.conductorId));
    const veredictos = (async (_db: unknown, ids: readonly string[]) =>
      new Map(
        ids.map((x) => [x, { servicios: pueden.has(x) ? ['carro'] : [] }]),
      )) as unknown as typeof veredictosTrabajo;
    const entraron = new Set<string>();
    for (let vuelta = 0; vuelta < 2; vuelta++)
      for (const c of await sinFotosQueNoPueden(m.DB, [...aptos, bloqueado], { veredictos }))
        entraron.add(c.conductorId);
    // En dos vueltas le tocó su turno; los que pueden trabajar no entraron nunca.
    expect([...entraron]).toEqual(['bloqueado']);
  });

  it('el lote sigue donde quedó la vuelta anterior: con cualquier cantidad pasan todos, y sin sobrar nadie no guarda nada', () => {
    const gente = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        conductorId: `c-${String(i).padStart(4, '0')}`,
        desde: `2026-12-${String(1 + (i % 20)).padStart(2, '0')} 10:00:00`,
      }));
    for (const n of [31, 45, 60, 104, 250]) {
      const vistos = new Set<string>();
      let cursor = '';
      const vueltas = Math.ceil(n / LOTE_SIN_FOTOS_NUEVOS);
      for (let v = 0; v < vueltas; v++) {
        const r = loteSinFotosNuevos(gente(n), cursor);
        expect(r.lote).toHaveLength(LOTE_SIN_FOTOS_NUEVOS);
        for (const c of r.lote) vistos.add(c.conductorId);
        cursor = r.cursor ?? '';
      }
      expect(vistos.size, `con ${n}`).toBe(n);
    }
    expect(loteSinFotosNuevos(gente(LOTE_SIN_FOTOS_NUEVOS), '')).toMatchObject({ cursor: null });
  });

  it('el número del menú no cuenta a quien solo tiene el vehículo sin fotos; con otro motivo más, sí', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c = await sinFotos(m, { horas: 72 });
    const env = { DB: m.DB, ...m.extra } as unknown as Env;
    await revisarCuentasTrabadas(env, m.DB);
    await seguirTrabadas(env, m.DB);
    const menu = async () =>
      (
        (await m.llamar('GET', '/datos/panel/avisos', undefined, admin.token)).datos.menu as {
          clave: string;
          cantidad: number;
        }[]
      ).find((x) => x.clave === 'stuck-accounts')?.cantidad ?? 0;
    expect(await menu()).toBe(0);
    await q(
      m,
      "INSERT INTO cuentas_trabadas (id, conductor_id, motivo, desde) VALUES (?, ?, 'sin_avisos', datetime('now'))",
      id('ct'),
      c.id,
    );
    expect(await menu()).toBe(1);
  });

  it('el mensaje dice «solo falta su foto» únicamente a quien ya tiene la identidad aprobada', () => {
    const p = { nombre: 'Daniel Ejemplo', tipo: 'moto' };
    expect(mensajeVehiculoSinFotos({ ...p, identidad: 'aprobado' }, 'es')).toContain(
      'Solo falta su foto',
    );
    for (const identidad of ['sin_enviar', 'rechazado', 'pendiente', undefined]) {
      const texto = mensajeVehiculoSinFotos({ ...p, identidad }, 'es');
      expect(texto).not.toMatch(/solo falta/i);
      expect(texto).toContain('Todavía falta su foto');
    }
    expect(mensajeVehiculoSinFotos({ ...p, identidad: 'sin_enviar' }, 'en')).not.toMatch(/only/i);
  });

  it('la migración se vuelve a hacer sola con cualquier motivo nuevo de la lista, no solo con este', () => {
    const conTodos = `CREATE TABLE cuentas_trabadas (motivo TEXT CHECK (motivo IN (${MOTIVOS_TRABADA.map((x) => `'${x}'`).join(', ')})))`;
    expect(cuentasTrabadasViejas(conTodos)).toBe(false);
    expect(cuentasTrabadasViejas(conTodos.replace("'sin_avisos', ", ''))).toBe(true);
  });

  it('la comprobación de avisos no los cuenta: por este motivo no sale ninguno', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    await sinFotos(m, { horas: 72 });
    await revisarCuentasTrabadas(undefined, m.DB);
    expect((await listarCuentasTrabadas(m.DB)).length).toBeGreaterThanOrEqual(1);
    expect(await comprobarTrabadas(m.DB)).toEqual({
      total: 0,
      porWhatsapp: 0,
      porApp: 0,
      aPersona: 0,
    });
  });

  it('en la lista del Gerente de Zona van después de los demás casos abiertos, aunque sean más viejos', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const sinFoto = await sinFotos(m, { horas: 300, nombre: 'Daniel Ejemplo' });
    await revisarCuentasTrabadas(undefined, m.DB);
    const otro = await m.cuenta('repartidor', 'Laura Ejemplo');
    await q(m, 'UPDATE usuarios SET zona_id = ? WHERE id = ?', ZONA, otro.id);
    await q(
      m,
      "INSERT INTO cuentas_trabadas (id, conductor_id, zona_id, motivo, desde) VALUES (?, ?, ?, 'ofertas_sin_respuesta', datetime('now', '-1 hours'))",
      id('ct'),
      otro.id,
      ZONA,
    );
    const lista = await seguimientoZona(m.DB, { zona_id: ZONA } as Parameters<
      typeof seguimientoZona
    >[1]);
    const orden = (Array.isArray(lista) ? lista : Object.values(lista).find(Array.isArray)) as {
      conductorId: string;
    }[];
    const ids = orden.map((x) => x.conductorId);
    expect(ids.indexOf(otro.id)).toBeGreaterThanOrEqual(0);
    expect(ids.indexOf(otro.id)).toBeLessThan(ids.indexOf(sinFoto.id));
  });
});

describe('C-VEHICULO-SIN-FOTOS: la tabla de cuentas trabadas acepta el motivo nuevo', () => {
  const VIEJA =
    "CHECK (motivo IN ('viaje_trabado', 'ofertas_sin_respuesta', 'sin_avisos',\n    'nunca_conectado', 'sin_conectarse'))";

  async function tablaVieja(db: D1Database) {
    const f = await db
      .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'cuentas_trabadas'")
      .first<{ sql: string }>();
    const { results: anexos } = await db
      .prepare(
        "SELECT sql FROM sqlite_master WHERE tbl_name = 'cuentas_trabadas' AND type IN ('index', 'trigger') AND sql IS NOT NULL",
      )
      .all<{ sql: string }>();
    const sql = String(f?.sql).replace(/CHECK\s*\(\s*motivo\s+IN\s*\([^)]*\)\s*\)/, VIEJA);
    expect(cuentasTrabadasViejas(sql)).toBe(true);
    await db.batch([
      db.prepare('PRAGMA defer_foreign_keys = ON'),
      db.prepare('CREATE TABLE ct_tmp AS SELECT * FROM cuentas_trabadas'),
      db.prepare('DROP TABLE cuentas_trabadas'),
      db.prepare(`CREATE TABLE cuentas_trabadas ${sql.slice(sql.indexOf('('))}`),
      db.prepare('INSERT INTO cuentas_trabadas SELECT * FROM ct_tmp'),
      db.prepare('DROP TABLE ct_tmp'),
      ...anexos.map((a) => db.prepare(a.sql)),
    ]);
  }

  it('se rehace una sola vez sin perder los casos ni los contactos del Gerente de Zona', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const db = m.DB;
    const c = await m.cuenta('repartidor', 'Conductor Trabado');
    await tablaVieja(db);
    await db
      .prepare(
        "INSERT INTO cuentas_trabadas (id, conductor_id, motivo, zona_id, desde) VALUES ('inc-1', ?, 'sin_avisos', ?, datetime('now'))",
      )
      .bind(c.id, ZONA)
      .run();
    await db
      .prepare(
        "INSERT INTO contactos_seguimiento_zona (incidente_id, zona_id, agente_id) VALUES ('inc-1', ?, 'agente-1')",
      )
      .bind(ZONA)
      .run();
    // La vieja no acepta el motivo nuevo.
    await expect(
      db
        .prepare(
          "INSERT INTO cuentas_trabadas (id, conductor_id, motivo, desde) VALUES ('inc-x', ?, 'vehiculo_sin_fotos', datetime('now'))",
        )
        .bind(c.id)
        .run(),
    ).rejects.toThrow();

    expect(await rehacerCuentasTrabadas(db)).toBe(true);
    expect(await rehacerCuentasTrabadas(db)).toBe(false);

    expect(
      await db.prepare("SELECT motivo, zona_id FROM cuentas_trabadas WHERE id = 'inc-1'").first(),
    ).toEqual({ motivo: 'sin_avisos', zona_id: ZONA });
    // El contacto que anotó el Gerente sigue (la tabla lo borraba en cascada al soltarse).
    expect(
      await db
        .prepare("SELECT agente_id FROM contactos_seguimiento_zona WHERE incidente_id = 'inc-1'")
        .first(),
    ).toEqual({ agente_id: 'agente-1' });
    await db
      .prepare(
        "INSERT INTO cuentas_trabadas (id, conductor_id, motivo, desde) VALUES ('inc-2', ?, 'vehiculo_sin_fotos', datetime('now'))",
      )
      .bind(c.id)
      .run();
    // Sus índices volvieron: un solo caso abierto por conductor y motivo.
    await expect(
      db
        .prepare(
          "INSERT INTO cuentas_trabadas (id, conductor_id, motivo, desde) VALUES ('inc-3', ?, 'vehiculo_sin_fotos', datetime('now'))",
        )
        .bind(c.id)
        .run(),
    ).rejects.toThrow();
    expect(
      await db
        .prepare("SELECT 1 AS n FROM sqlite_master WHERE name LIKE '%_copia' OR name = 'ct_tmp'")
        .first(),
    ).toBeNull();
  });

  it('la lista de la tabla sale de la pieza compartida', () => {
    const nueva = conMotivosNuevos(
      `CREATE TABLE cuentas_trabadas (id TEXT, motivo TEXT NOT NULL ${VIEJA})`,
    );
    expect(nueva).toContain("'vehiculo_sin_fotos'");
    expect(cuentasTrabadasViejas(nueva)).toBe(false);
  });
});

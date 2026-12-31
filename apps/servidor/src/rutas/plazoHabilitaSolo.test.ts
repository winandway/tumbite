import { afterEach, describe, expect, it, vi } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { ORIGEN_CCS, abrirCaracas, aprobarConductorMoto, escenarioVe } from '../pruebas/motoVe';
import { saludAprobadosNoElegibles } from '../aprobadosNoElegibles';
import {
  LOTE_HABILITA_SOLO,
  MIRADOS_POR_VUELTA,
  MOTIVO_HABILITA_SOLO,
  habilitarConPapelesCompletos,
  habilitarPendientesDelPlazo,
  ventanaDeLaHora,
} from '../plazoPapelesHabilita';
import { correrPlazoPapeles, situacionDelPlazo } from './verificacionConductor';

/**
 * C-PLAZO-HABILITA-SOLO (24 dic 2026, conductor real de Tucaní): con su moto, registro, seguro, licencia e
 * identidad aprobados salió del reparto en el minuto en que venció su plazo, porque nadie le había creado
 * la habilitación. Todos los países con plazo.
 */
afterEach(() => vi.useRealTimers());

/** Un conductor de Caracas en su plazo con TODO aprobado y, como el caso real, sin ninguna habilitación. */
async function todoAprobadoSinHabilitar() {
  const e = await escenarioVe();
  expect((await abrirCaracas(e)).estado).toBe(201);
  const db = e.m.DB;
  const rep = await e.m.cuenta('repartidor', 'Conductor de ejemplo');
  // Un conductor de verdad (los correos de ejemplo no cuentan en la salud).
  await db
    .prepare(
      "UPDATE usuarios SET correo = 'conductor.real@gmail.com', fecha_nacimiento = '1994-05-10' WHERE id = ?",
    )
    .bind(rep.id)
    .run();
  const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    e.m.llamar(metodo, ruta, cuerpo, rep.token);
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    e.m.llamar(metodo, ruta, cuerpo, e.admin.token);
  expect((await yo('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id })).estado).toBe(200);
  const v = await yo('POST', '/datos/conductor/vehiculos', {
    tipo: 'moto',
    marca: 'Motos Divoox',
    modelo: 'M150',
    anio: 2023,
    color: 'Negro',
    placa: `AB${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`,
  });
  expect(v.estado).toBe(201);
  const vehiculo = v.datos.id as string;
  await yo('GET', '/datos/conductor/verificacion');
  await aprobarConductorMoto(e, rep, vehiculo);
  await yo('PUT', '/datos/conductor/vehiculo-activo', { vehiculoId: vehiculo });
  await yo('PUT', '/datos/conductor/preferencias', { servicioId: 'moto', activa: true });
  await db
    .prepare(
      "UPDATE repartidores SET conectado = 1, lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
    )
    .bind(ORIGEN_CCS.lat, ORIGEN_CCS.lng, rep.id)
    .run();
  const sql = (texto: string, ...valores: unknown[]) =>
    db
      .prepare(texto)
      .bind(...valores)
      .run();
  await sql('DELETE FROM habilitaciones WHERE conductor_id = ?', rep.id);
  await sql('DELETE FROM habilitaciones_historial WHERE conductor_id = ?', rep.id);
  const elegible = async () =>
    Boolean(
      await db
        .prepare(
          "SELECT 1 FROM conductores_elegibles WHERE conductor_id = ? AND servicio_id = 'moto'",
        )
        .bind(rep.id)
        .first(),
    );
  const habilitacion = async (servicio = 'moto') =>
    db
      .prepare(
        'SELECT estado, motivo, aprobado_por FROM habilitaciones WHERE conductor_id = ? AND servicio_id = ?',
      )
      .bind(rep.id, servicio)
      .first<{ estado: string; motivo: string; aprobado_por: string | null }>();
  const vence = (cuando: string) =>
    sql(
      "UPDATE plazo_papeles SET estado = 'en_plazo', ultimo_aviso = NULL, vence_en = datetime('now', ?) WHERE conductor_id = ?",
      cuando,
      rep.id,
    );
  const plazo = () =>
    db
      .prepare('SELECT estado FROM plazo_papeles WHERE conductor_id = ?')
      .bind(rep.id)
      .first<{ estado: string }>();
  await vence('+10 days');
  return { e, db, rep, vehiculo, yo, equipo, sql, elegible, habilitacion, vence, plazo };
}

describe('C-PLAZO-HABILITA-SOLO: con todo aprobado, el plazo vence y sigue en el reparto', () => {
  it('el caso real: ya venció, sin habilitación; la vuelta del reloj lo devuelve al reparto', async () => {
    const c = await todoAprobadoSinHabilitar();
    expect(await c.elegible()).toBe(true);
    await c.vence('-1 minutes');
    // Así quedó en producción: fuera del reparto y el canario en rojo.
    expect(await c.elegible()).toBe(false);
    expect(await saludAprobadosNoElegibles(c.db)).toBe('error');

    expect(await habilitarPendientesDelPlazo(c.db)).toBe(1);
    expect(await c.elegible()).toBe(true);
    expect(await c.habilitacion()).toMatchObject({
      estado: 'aprobada',
      motivo: MOTIVO_HABILITA_SOLO,
    });
    expect(await saludAprobadosNoElegibles(c.db, Date.now() + 3_600_000)).toBe('ok');
    // Una moto normal nunca queda habilitada para lo que su vehículo no hace.
    expect(await c.habilitacion('motocarga')).toBeNull();
    expect(await c.habilitacion('motocarro')).toBeNull();
    expect(await c.habilitacion('ambulancia')).toBeNull();

    // La siguiente vuelta no escribe nada.
    const historial = () =>
      c.db
        .prepare('SELECT COUNT(*) AS n FROM habilitaciones_historial WHERE conductor_id = ?')
        .bind(c.rep.id)
        .first<{ n: number }>();
    const antes = await historial();
    expect(await habilitarPendientesDelPlazo(c.db)).toBe(0);
    expect(await historial()).toEqual(antes);
  });

  it('con todo aprobado y el plazo ya cerrado, al pedir el servicio queda habilitado en ese momento', async () => {
    const c = await todoAprobadoSinHabilitar();
    await c.sql("UPDATE plazo_papeles SET estado = 'completo' WHERE conductor_id = ?", c.rep.id);
    expect(await c.elegible()).toBe(false);
    expect((await c.yo('POST', '/datos/conductor/servicios/moto/solicitar')).estado).toBe(200);
    expect(await c.habilitacion()).toMatchObject({
      estado: 'aprobada',
      motivo: MOTIVO_HABILITA_SOLO,
    });
    expect(await c.elegible()).toBe(true);
  });

  it('si le falta un papel, pedir el servicio lo deja en revisión como siempre', async () => {
    const c = await todoAprobadoSinHabilitar();
    await c.sql("UPDATE plazo_papeles SET estado = 'completo' WHERE conductor_id = ?", c.rep.id);
    await c.sql(
      "UPDATE cumplimientos SET estado = 'pendiente' WHERE conductor_id = ? AND requisito = 'licencia_moto'",
      c.rep.id,
    );
    expect((await c.yo('POST', '/datos/conductor/servicios/moto/solicitar')).estado).toBe(200);
    expect(await c.habilitacion()).toMatchObject({ estado: 'pendiente', aprobado_por: null });
    expect(await c.elegible()).toBe(false);
  });

  it('dentro del plazo, la vuelta lo habilita antes de que venza: no sale ni un minuto', async () => {
    const c = await todoAprobadoSinHabilitar();
    expect(await habilitarPendientesDelPlazo(c.db)).toBe(1);
    await c.vence('-1 minutes');
    expect(await c.elegible()).toBe(true);
  });

  it('al aprobarse el último papel queda habilitado en ese momento, sin que nadie toque «Habilitar»', async () => {
    const c = await todoAprobadoSinHabilitar();
    const licencia = await c.db
      .prepare(
        "SELECT id FROM conductor_documentos WHERE conductor_id = ? AND tipo = 'licencia_moto'",
      )
      .bind(c.rep.id)
      .first<{ id: string }>();
    await c.sql("UPDATE conductor_documentos SET estado = 'pendiente' WHERE id = ?", licencia?.id);
    await c.sql(
      "DELETE FROM cumplimientos WHERE conductor_id = ? AND requisito IN ('licencia_moto', 'historial_manejo')",
      c.rep.id,
    );
    expect(await habilitarConPapelesCompletos(c.db, c.rep.id)).toEqual([]);
    const r = await c.equipo('PUT', `/datos/admin/papeles-conductor/${licencia?.id}`, {
      estado: 'aprobado',
    });
    expect(r.estado).toBe(200);
    expect((await c.habilitacion())?.estado).toBe('aprobada');
    await c.vence('-1 minutes');
    expect(await c.elegible()).toBe(true);
  });

  it('el aviso «Tu cuenta quedó en pausa» no le llega: su plazo se cierra como completo', async () => {
    const c = await todoAprobadoSinHabilitar();
    await c.vence('-1 minutes');
    const hoyALasTrece = new Date();
    hoyALasTrece.setUTCHours(13, 0, 0, 0);
    vi.useFakeTimers({ toFake: ['Date'], now: hoyALasTrece });
    await c.sql(
      'UPDATE plazo_papeles SET vence_en = ? WHERE conductor_id = ?',
      new Date(hoyALasTrece.getTime() - 60_000).toISOString().slice(0, 19).replace('T', ' '),
      c.rep.id,
    );
    expect(await correrPlazoPapeles({ DB: c.db } as never, c.db)).toMatchObject({
      vencidos: 0,
      extendidos: 0,
      completos: 1,
    });
    expect((await c.plazo())?.estado).toBe('completo');
  });

  it('una moto normal cierra su plazo: Motocarga no cuenta como un servicio que perdería', async () => {
    const c = await todoAprobadoSinHabilitar();
    await c.sql("INSERT OR IGNORE INTO servicios_implementados (servicio_id) VALUES ('motocarga')");
    await c.sql("UPDATE servicios SET estado = 'disponible' WHERE id = 'motocarga'");
    await c.sql(
      `INSERT INTO servicios_zona (zona_id, servicio_id, estado) VALUES (?, 'motocarga', 'disponible')
       ON CONFLICT(zona_id, servicio_id) DO UPDATE SET estado = 'disponible'`,
      CCS.id,
    );
    // Dentro del plazo, la vista le da Motocarga a cualquier moto (no mira la carrocería).
    await c.sql(
      "INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES (?, 'motocarga', 1) ON CONFLICT DO UPDATE SET activa = 1",
      c.rep.id,
    );
    expect(
      await c.db
        .prepare(
          "SELECT 1 AS si FROM conductores_elegibles WHERE conductor_id = ? AND servicio_id = 'motocarga'",
        )
        .bind(c.rep.id)
        .first(),
    ).toEqual({ si: 1 });
    await habilitarConPapelesCompletos(c.db, c.rep.id);
    expect(await c.habilitacion('motocarga')).toBeNull();
    expect(await situacionDelPlazo(c.db, c.rep.id)).toBe('completo');
  });
});

describe('C-PLAZO-HABILITA-SOLO: nunca pisa a una persona ni habilita a quien le falta algo', () => {
  type Caso = Awaited<ReturnType<typeof todoAprobadoSinHabilitar>>;
  const conFila = (estado: string, porElEquipo: boolean, venceEn: string | null = null) => {
    return async (c: Caso) => {
      await c.sql(
        "INSERT INTO habilitaciones (conductor_id, servicio_id, estado, motivo, aprobado_por, vence_en) VALUES (?, 'moto', ?, 'Decidido', ?, ?)",
        c.rep.id,
        estado,
        porElEquipo ? c.e.admin.id : null,
        venceEn,
      );
    };
  };
  const casos: [string, (c: Caso) => Promise<unknown>][] = [
    ['rechazada por el equipo', conFila('rechazada', true)],
    ['suspendida por el equipo', conFila('suspendida', true)],
    ['rechazada y vuelta a pedir (pendiente con quien la decidió)', conFila('pendiente', true)],
    ['aprobada con fecha y vencida', conFila('aprobada', true, '2026-01-01 00:00:00')],
    [
      'con un bloqueo vigente',
      (c) =>
        c.sql(
          "INSERT INTO conductor_bloqueos (id, conductor_id, motivo, creado_por) VALUES ('b1', ?, 'Revisión', ?)",
          c.rep.id,
          c.e.admin.id,
        ),
    ],
    ...(['identidad', 'licencia_moto', 'historial_manejo', 'edad_minima_21'] as const).map(
      (r): [string, (c: Caso) => Promise<unknown>] => [
        `sin ${r}`,
        (c) =>
          c.sql('DELETE FROM cumplimientos WHERE conductor_id = ? AND requisito = ?', c.rep.id, r),
      ],
    ),
    [
      'con la licencia vencida',
      (c) =>
        c.sql(
          "UPDATE cumplimientos SET vence_en = datetime('now', '-1 day') WHERE conductor_id = ? AND requisito = 'licencia_moto'",
          c.rep.id,
        ),
    ],
    [
      'con el seguro vencido',
      (c) =>
        c.sql(
          "UPDATE vehiculo_documentos SET vence_en = datetime('now', '-1 day') WHERE vehiculo_id = ? AND tipo = 'seguro'",
          c.vehiculo,
        ),
    ],
    [
      'con el registro todavía por revisar',
      (c) =>
        c.sql(
          "UPDATE vehiculo_documentos SET estado = 'pendiente' WHERE vehiculo_id = ? AND tipo = 'registro'",
          c.vehiculo,
        ),
    ],
    [
      'con la identidad rechazada después',
      (c) => c.sql("UPDATE kyc SET estado = 'rechazado' WHERE usuario_id = ?", c.rep.id),
    ],
    [
      'con el vehículo sin aprobar',
      async (c) => {
        await c.sql('DROP TRIGGER IF EXISTS vehiculos_transicion_valida');
        await c.sql("UPDATE vehiculos SET estado = 'en_revision' WHERE id = ?", c.vehiculo);
      },
    ],
    [
      'sin plazo de papeles (Estados Unidos y cuentas anteriores): lo habilita una persona',
      (c) => c.sql('DELETE FROM plazo_papeles WHERE conductor_id = ?', c.rep.id),
    ],
  ];

  it.each(casos)('%s: no queda habilitado ni entra al reparto', async (_nombre, romper) => {
    const c = await todoAprobadoSinHabilitar();
    await romper(c);
    const antes = await c.habilitacion();
    await habilitarPendientesDelPlazo(c.db);
    await habilitarConPapelesCompletos(c.db, c.rep.id);
    expect(await c.habilitacion()).toEqual(antes);
    await c.vence('-1 minutes');
    expect(await c.elegible()).toBe(false);
  });

  it('una solicitud que nadie ha mirado sí se aprueba, y si el equipo la suspende después, se respeta', async () => {
    const c = await todoAprobadoSinHabilitar();
    await conFila('pendiente', false)(c);
    expect(await habilitarPendientesDelPlazo(c.db)).toBe(1);
    expect((await c.habilitacion())?.estado).toBe('aprobada');
    expect(
      (
        await c.equipo('PUT', `/datos/admin/habilitaciones/${c.rep.id}/moto`, {
          estado: 'suspendida',
          motivo: 'Decisión del equipo',
        })
      ).estado,
    ).toBe(200);
    expect(await habilitarPendientesDelPlazo(c.db)).toBe(0);
    expect((await c.habilitacion())?.estado).toBe('suspendida');
  });

  it('va por lotes pequeños', () => {
    expect(LOTE_HABILITA_SOLO).toBeLessThanOrEqual(25);
  });

  it('un menor de edad con el requisito viejo de edad aprobado: la vista lo deja, la regla entera no', async () => {
    const c = await todoAprobadoSinHabilitar();
    await c.sql(
      "UPDATE usuarios SET fecha_nacimiento = date('now', '-17 years') WHERE id = ?",
      c.rep.id,
    );
    // El requisito suelto sigue aprobado (lo puso una persona antes): es lo único que mira la vista.
    expect(
      await c.db
        .prepare(
          "SELECT estado FROM cumplimientos WHERE conductor_id = ? AND requisito = 'edad_minima_21'",
        )
        .bind(c.rep.id)
        .first(),
    ).toEqual({ estado: 'aprobado' });
    await habilitarPendientesDelPlazo(c.db);
    expect(await habilitarConPapelesCompletos(c.db, c.rep.id)).not.toContain('moto');
    expect(await c.habilitacion()).toBeNull();
    await c.vence('-1 minutes');
    expect(await c.elegible()).toBe(false);
  });
});

describe('C-PLAZO-HABILITA-SOLO: nadie tapa la fila', () => {
  const HORA = 3_600_000;

  it('los más urgentes van siempre y a todos los demás les llega su turno', () => {
    const lista = Array.from({ length: 371 }, (_, i) => i);
    const ahora = Date.UTC(2026, 11, 24, 1);
    const vistos = new Set<number>();
    for (let h = 0; h < 12; h++) {
      const v = ventanaDeLaHora(lista, ahora + h * HORA);
      expect(v.length).toBeLessThanOrEqual(MIRADOS_POR_VUELTA);
      expect(v.slice(0, 30)).toEqual(lista.slice(0, 30));
      expect(new Set(v).size).toBe(v.length);
      v.forEach((x) => vistos.add(x));
    }
    expect(vistos.size).toBe(371);
    // Con pocos, los mira a todos en cada vuelta.
    expect(ventanaDeLaHora(lista.slice(0, 60), ahora)).toHaveLength(60);
    expect(ventanaDeLaHora([], ahora)).toEqual([]);
  });

  it('con más de una vuelta de conductores que la regla entera frena delante, el que cumple todo llega', async () => {
    const c = await todoAprobadoSinHabilitar();
    // Solo Moto abierta: así el que no llega a la edad no pasa por ningún servicio.
    await c.sql("UPDATE servicios_zona SET estado = 'suspendido' WHERE servicio_id <> 'moto'");
    // Copias suyas, menores de edad y con el plazo más urgente: pasan la vista y no la regla entera.
    const copiar = async (tabla: string, columna: string, cambios: (n: number) => object) => {
      const { results } = await c.db
        .prepare(`SELECT * FROM ${tabla} WHERE ${columna} = ?`)
        .bind(columna === 'vehiculo_id' ? c.vehiculo : c.rep.id)
        .all<Record<string, unknown>>();
      const lote = [];
      for (let n = 0; n <= MIRADOS_POR_VUELTA; n++)
        for (const [k, original] of results.entries()) {
          const fila: Record<string, unknown> = { ...original };
          for (const [campo, valor] of Object.entries(fila)) {
            if (valor === c.rep.id) fila[campo] = `menor-${n}`;
            if (valor === c.vehiculo) fila[campo] = `moto-${n}`;
          }
          if ('id' in fila && fila.id === original.id) fila.id = `${tabla}-${n}-${k}`;
          Object.assign(fila, cambios(n));
          const campos = Object.keys(fila);
          lote.push(
            c.db
              .prepare(
                `INSERT INTO ${tabla} (${campos.join(', ')}) VALUES (${campos.map(() => '?').join(', ')})`,
              )
              .bind(...Object.values(fila)),
          );
        }
      await c.db.batch(lote);
    };
    await copiar('usuarios', 'id', (n) => ({
      correo: `menor${n}@ejemplo.test`,
      telefono: null,
      fecha_nacimiento: `${new Date().getUTCFullYear() - 16}-01-01`,
    }));
    await copiar('vehiculos', 'conductor_id', (n) => ({ placa: `ZZ${1000 + n}` }));
    await copiar('vehiculo_documentos', 'vehiculo_id', () => ({}));
    await copiar('repartidores', 'usuario_id', (n) => ({ codigo: `MENOR-${n}` }));
    await copiar('kyc', 'usuario_id', () => ({}));
    await copiar('cumplimientos', 'conductor_id', () => ({}));
    await copiar('plazo_papeles', 'conductor_id', () => ({ vence_en: '2026-01-01 00:00:00' }));

    const ahora = Date.now();
    let vueltas = 0;
    while (!(await c.habilitacion()) && vueltas < 3)
      await habilitarPendientesDelPlazo(c.db, ahora + vueltas++ * HORA);
    expect((await c.habilitacion())?.estado).toBe('aprobada');
    // Ninguno de los que la regla frena quedó habilitado.
    expect(
      await c.db
        .prepare("SELECT COUNT(*) AS n FROM habilitaciones WHERE conductor_id LIKE 'menor-%'")
        .first(),
    ).toEqual({ n: 0 });
  });
});

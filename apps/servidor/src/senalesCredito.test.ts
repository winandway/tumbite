import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MARCA_CARGO_REOFRECIDO,
  SENALES_CONDUCTOR,
  SENALES_GRAVES,
  esSenalGrave,
  senalConductor,
} from '@tumbite/compartido';
import { limiteCredito, sqlLimiteCredito } from './creditoConductor';
import { ORIGEN_CCS, abrirCaracas, conductorListoVe, escenarioVe } from './pruebas/motoVe';
import {
  CLAVE_REPARACION_CREDITO_AVISOS,
  anotarDevolucionCredito,
  creditoApagado,
  devolucionCredito,
} from './senalesCredito';
import { MOTIVOS_REVISION } from './viajeReal';

/**
 * C-CREDITO-SOLO-GRAVES (26 dic 2026, Richard por Gerencia: «Acepto») — todos los países.
 * Solo las señales graves apagan el crédito del conductor. Los avisos normales de un viaje («Llegué»
 * lejos, el pasajero se bajó antes, un paso guardado sin señal…) quedan anotados y no lo tocan.
 * En producción había 116 conductores con el crédito en cero por avisos normales.
 */
type E = Awaited<ReturnType<typeof escenarioVe>>;

const AVISOS = Object.entries(SENALES_CONDUCTOR)
  .filter(([, s]) => s.clase === 'aviso')
  .map(([t]) => t);

async function listo(saldo = 300) {
  const e = await escenarioVe();
  expect((await abrirCaracas(e)).estado).toBe(201);
  const c = await conductorListoVe(e, saldo);
  return { e, c };
}

const anotar = (e: E, conductorId: string, tipo: string, detalle = 'prueba', hace = '-0 days') =>
  e.m.DB.prepare(
    "INSERT INTO alertas_regalo (id, tipo, conductor_id, detalle, creado_en) VALUES (?, ?, ?, ?, datetime('now', ?))",
  )
    .bind(crypto.randomUUID(), tipo, conductorId, detalle, hace)
    .run();

const borrar = (e: E, conductorId: string) =>
  e.m.DB.prepare('DELETE FROM alertas_regalo WHERE conductor_id = ?').bind(conductorId).run();

const filasLibro = async (e: E) =>
  Number((await e.m.DB.prepare('SELECT COUNT(*) AS n FROM libro').first<{ n: number }>())?.n ?? 0);

describe('C-CREDITO-SOLO-GRAVES · solo las señales graves apagan el crédito', () => {
  it('ningún aviso normal de un viaje apaga el crédito: queda anotado y el límite sigue igual', async () => {
    const { e, c } = await listo();
    expect(await limiteCredito(e.m.DB, c.rep.id)).toBe(1_000);
    for (const tipo of AVISOS) {
      await anotar(e, c.rep.id, tipo);
      expect(await limiteCredito(e.m.DB, c.rep.id), tipo).toBe(1_000);
    }
    // Todos a la vez, como los conductores de producción con cuatro y cinco avisos distintos.
    const anotados = await e.m.DB.prepare(
      'SELECT COUNT(*) AS n FROM alertas_regalo WHERE conductor_id = ?',
    )
      .bind(c.rep.id)
      .first<{ n: number }>();
    expect(anotados?.n).toBe(AVISOS.length);
    expect(await creditoApagado(e.m.DB)).toEqual([]);
  });

  it('cada señal grave lo apaga, y deja de apagarlo a los 30 días', async () => {
    const { e, c } = await listo();
    expect(SENALES_GRAVES.length).toBeGreaterThan(10);
    for (const tipo of SENALES_GRAVES) {
      await anotar(e, c.rep.id, tipo);
      expect(await limiteCredito(e.m.DB, c.rep.id), tipo).toBe(0);
      await borrar(e, c.rep.id);
      await anotar(e, c.rep.id, tipo, 'prueba', '-31 days');
      expect(await limiteCredito(e.m.DB, c.rep.id), `${tipo} viejo`).toBe(1_000);
      await borrar(e, c.rep.id);
    }
  });

  it('el cargo de un viaje reofrecido anotado con el tipo viejo sigue siendo grave; los demás cargos en revisión, no', async () => {
    const { e, c } = await listo();
    await anotar(e, c.rep.id, 'cargo_en_revision', '«No se presentó» con «Llegué» marcado lejos');
    await anotar(
      e,
      c.rep.id,
      'cargo_en_revision',
      '«No se presentó» marcado sin prueba de estar en el punto de recogida',
    );
    expect(await limiteCredito(e.m.DB, c.rep.id)).toBe(1_000);
    await anotar(
      e,
      c.rep.id,
      'cargo_en_revision',
      `«No se presentó» en un viaje que ${MARCA_CARGO_REOFRECIDO} (lo soltó y se le ofreció a este)`,
    );
    expect(await limiteCredito(e.m.DB, c.rep.id)).toBe(0);
    const [yo] = await creditoApagado(e.m.DB);
    expect(yo).toMatchObject({
      conductorId: c.rep.id,
      motivos: ['senal_grave'],
      senales: ['cargo_reofrecido'],
      avisos: 2,
    });
  });

  it('un tipo de alerta que no está en la lista no apaga nada', async () => {
    const { e, c } = await listo();
    await anotar(e, c.rep.id, 'aviso_que_nadie_clasifico');
    expect(esSenalGrave('aviso_que_nadie_clasifico')).toBe(false);
    expect(await limiteCredito(e.m.DB, c.rep.id)).toBe(1_000);
  });

  it('con avisos normales encima toma una carrera a crédito; con una señal grave, no', async () => {
    const { e, c } = await listo();
    for (const tipo of ['llegue_fuera_recogida', 'fin_fuera_destino', 'paso_sin_senal'])
      await anotar(e, c.rep.id, tipo);
    const viaje = async () => {
      const cot = await e.m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        {
          servicio: 'moto',
          origen: ORIGEN_CCS,
          destino: { lat: 10.4806, lng: -66.8406, direccion: 'Destino' },
        },
        e.cliente.token,
      );
      const id = cot.datos.cotizacion.id as string;
      await e.m.DB.prepare('UPDATE cotizaciones_viaje SET total = 4000 WHERE id = ?')
        .bind(id)
        .run();
      const v = await e.m.llamar(
        'POST',
        '/datos/viajes',
        { cotizacionId: id, metodoPago: 'efectivo' },
        e.cliente.token,
      );
      expect(v.estado).toBe(201);
      return v.datos.viaje.id as string;
    };
    const v1 = await viaje();
    expect((await c.paso(v1, 'aceptar')).estado).toBe(200);
    const sp = await c.yo('GET', '/datos/repartidor/saldo-prepago');
    expect(sp.datos.credito.limite).toBe(1_000);
    expect(sp.datos.credito.debe).toBeGreaterThan(0);
  });

  it('el equipo y el Gerente ven a quién se le apagó, por qué, hasta cuándo, y cuántos avisos lleva', async () => {
    const { e, c } = await listo();
    const limpio = await conductorListoVe(e, 300, 'Conductor sin señales');
    await anotar(e, c.rep.id, 'llegue_fuera_recogida');
    await anotar(e, c.rep.id, 'pasajero_no_abordo', 'prueba', '-10 days');
    await anotar(e, limpio.rep.id, 'fin_fuera_destino');
    const r = await e.m.llamar('GET', '/datos/admin/credito-conductores', undefined, e.admin.token);
    expect(r.estado).toBe(200);
    expect(r.datos.apagados).toHaveLength(1);
    const yo = r.datos.apagados[0];
    expect(yo).toMatchObject({
      conductorId: c.rep.id,
      motivos: ['senal_grave'],
      senales: ['pasajero_no_abordo'],
      avisos: 1,
    });
    // Hasta cuándo: 30 días después de la señal, o sea dentro de unos 20 días.
    const faltan = (Date.parse(`${String(yo.hasta).replace(' ', 'T')}Z`) - Date.now()) / 86_400_000;
    expect(faltan).toBeGreaterThan(19);
    expect(faltan).toBeLessThan(21);
    // Por ciudad (lo que ve el Gerente de Zona): solo los de la suya.
    expect(await creditoApagado(e.m.DB, yo.zonaId)).toHaveLength(1);
    expect(await creditoApagado(e.m.DB, 'zona-que-no-existe')).toEqual([]);
  });

  it('los otros frenos siguen igual y se dicen por su nombre: retiro pendiente y regalo en revisión', async () => {
    const { e, c } = await listo();
    await e.m.DB.prepare(
      `INSERT INTO regalos_en_revision (uso_id, operacion_id, codigo, cliente_id, telefono, aparato, conductor_id, monto, moneda, motivos, datos, detalle)
       VALUES (?, ?, 'PRUEBA', ?, '+580000000000', 'aparato-de-prueba', ?, 100, 'USD', '[]', '{}', 'prueba')`,
    )
      .bind(crypto.randomUUID(), crypto.randomUUID(), e.cliente.id, c.rep.id)
      .run();
    expect(await limiteCredito(e.m.DB, c.rep.id)).toBe(0);
    expect((await creditoApagado(e.m.DB))[0]).toMatchObject({
      conductorId: c.rep.id,
      motivos: ['regalo_en_revision'],
      senales: [],
      hasta: null,
    });
  });
});

describe('C-CREDITO-SOLO-GRAVES · la reparación deja anotado a quién le volvió el crédito', () => {
  it('una sola vez: devueltos los que solo tenían avisos; quien tiene una señal grave sigue apagado; no toca saldos', async () => {
    const { e, c } = await listo();
    const grave = await conductorListoVe(e, 300, 'Conductor con señal grave');
    const nuevo = await conductorListoVe(e, 0, 'Conductor que nunca tuvo saldo');
    const sinNada = await conductorListoVe(e, 300, 'Conductor sin alertas');
    await anotar(e, c.rep.id, 'fin_fuera_destino');
    await anotar(e, c.rep.id, 'bono_conductor_atascado');
    await anotar(e, grave.rep.id, 'llegue_fuera_recogida');
    await anotar(e, grave.rep.id, 'misma_pareja');
    await anotar(e, nuevo.rep.id, 'inicio_fuera_recogida');
    await e.m.DB.prepare('DELETE FROM config WHERE clave = ?')
      .bind(CLAVE_REPARACION_CREDITO_AVISOS)
      .run();
    const antes = await filasLibro(e);
    const hecho = await anotarDevolucionCredito(e.m.DB, sqlLimiteCredito);
    expect(hecho?.devueltos).toEqual([c.rep.id]);
    expect(hecho?.siguen).toHaveLength(2);
    expect(hecho?.siguen).toContainEqual({ id: grave.rep.id, motivos: ['senal_grave'] });
    expect(hecho?.siguen).toContainEqual({ id: nuevo.rep.id, motivos: ['sin_credito'] });
    expect(JSON.stringify(hecho)).not.toContain(sinNada.rep.id);
    // Ni un asiento nuevo: el crédito se enciende o se apaga, no se mueve dinero.
    expect(await filasLibro(e)).toBe(antes);
    // Queda anotado y no vuelve a correr.
    expect((await devolucionCredito(e.m.DB))?.devueltos).toEqual([c.rep.id]);
    expect(await anotarDevolucionCredito(e.m.DB, sqlLimiteCredito)).toBeNull();
    const r = await e.m.llamar('GET', '/datos/admin/credito-conductores', undefined, e.admin.token);
    expect(r.datos.devolucion).toMatchObject({ devueltos: 1, siguen: 2 });
  });
});

describe('C-CREDITO-SOLO-GRAVES · ninguna alerta nueva entra sin clasificar', () => {
  const RAIZ = join(__dirname);
  const archivos = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
      f.isDirectory()
        ? f.name === 'pruebas'
          ? []
          : archivos(join(dir, f.name))
        : /\.ts$/.test(f.name) && !/\.test\.ts$/.test(f.name)
          ? [join(dir, f.name)]
          : [],
    );

  /** Todos los tipos que el servidor anota en la tabla de alertas, y las llamadas que no son un texto fijo. */
  function tiposDelCodigo() {
    const tipos = new Map<string, string>();
    const dinamicos: string[] = [];
    for (const ruta of archivos(RAIZ)) {
      // Sin los comentarios de línea: una nota entre la llave y el tipo no esconde la alerta.
      const s = readFileSync(ruta, 'utf8').replace(/^\s*\/\/.*$/gm, '');
      const corto = ruta.slice(RAIZ.length + 1);
      for (const m of s.matchAll(/\balerta\(\s*[\w.]+,\s*\{\s*tipo:\s*([^,\n]+),/g)) {
        const v = m[1]!.trim();
        const fijos = [...v.matchAll(/'([a-z_0-9]+)'/g)].map((x) => x[1]!);
        if (fijos.length && !/\bas\b/.test(v)) fijos.forEach((t) => tipos.set(t, corto));
        else dinamicos.push(`${corto}: ${v}`);
      }
      for (const m of s.matchAll(/\balerta(?:Referido|UnaVez)\(\s*\w+,\s*([^,\n]+),/g)) {
        const v = m[1]!.trim();
        const fijo = /^'([a-z_0-9]+)'$/.exec(v);
        if (fijo) tipos.set(fijo[1]!, corto);
        else dinamicos.push(`${corto}: ${v}`);
      }
      for (const m of s.matchAll(/INSERT INTO alertas_regalo[^;`]*?SELECT \?\d*, '([a-z_0-9]+)'/g))
        tipos.set(m[1]!, corto);
    }
    return { tipos, dinamicos };
  }

  it('cada tipo que el servidor anota está en la lista, como grave o como aviso', () => {
    const { tipos, dinamicos } = tiposDelCodigo();
    // El barrido encuentra de verdad las alertas (si el código cambia de forma, esto avisa).
    expect(tipos.size).toBeGreaterThan(25);
    for (const t of ['fin_fuera_destino', 'cargo_reofrecido', 'referido_propio', 'regalo_firma'])
      expect([...tipos.keys()]).toContain(t);
    const sinClasificar = [...tipos].filter(([t]) => !senalConductor(t));
    expect(
      sinClasificar,
      'Alerta nueva sin clasificar: agrégala en packages/compartido/src/senalesCredito.ts como «grave» (apaga el crédito) o «aviso» (no lo toca).',
    ).toEqual([]);
    // La única llamada sin texto fijo es la de los viajes con regalo en revisión: sus motivos son graves.
    expect(dinamicos).toEqual(['regalosDivoox.ts: motivos[0] as MotivoRevision']);
    for (const t of MOTIVOS_REVISION) expect(esSenalGrave(t), t).toBe(true);
  });

  it('los avisos de operación de un viaje no son graves, y el fraude sí', () => {
    for (const t of [
      'fin_fuera_destino',
      'inicio_fuera_recogida',
      'llegue_fuera_recogida',
      'paso_sin_senal',
      'cargo_en_revision',
      'viaje_hecho_sin_iniciar',
      'bono_conductor_atascado',
    ])
      expect(esSenalGrave(t), t).toBe(false);
    for (const t of [
      'propio',
      'misma_pareja',
      'pasajero_no_abordo',
      'cargo_reofrecido',
      'referido_propio',
    ])
      expect(esSenalGrave(t), t).toBe(true);
  });
});

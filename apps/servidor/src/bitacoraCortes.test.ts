import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { correrRelojUnaVez } from './rutas/operacion';
import type { TareaReloj } from './reloj';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { COLUMNAS_DEL_ESQUEMA } from './esquemaColumnas';
import {
  CAUSAS_BITACORA,
  MAX_CORTES_AL_DIA,
  MAX_CORTES_POR_ENVIO,
  MAX_SESIONES_AL_DIA,
  DIAS_BITACORA_CORTES,
  PURGA_BITACORA_CORTES,
  PURGA_FILAS_POR_PASADA,
  sqlPurgaBitacora,
} from './bitacoraCortes';
import { COLUMNAS } from './esquema';

/**
 * C-BITACORA-CORTES (28 dic 2026, Gerencia por orden de Richard) — todos los países · servidor.
 * La historia de cortes de ubicación con su causa y de las sesiones de conexión: una fila por corte y
 * una por conexión, ruta idempotente, con tope por conductor y día, sin ubicación.
 */
type Mundo = ReturnType<typeof mundo>;
const T0 = Date.parse('2026-12-28T12:00:00Z');
const FICHA = { marca: 'marca', modelo: 'modelo', android: '34', version: '0.1.0', motor: 'viejo' };
const EN_CERO = {
  lecturas: 0,
  enviosBuenos: 0,
  sinRed: 0,
  tiempoAgotado: 0,
  error5xx: 0,
  error429: 0,
  descartado4xx: 0,
};
const corte = (n: number, mas: Record<string, unknown> = {}) => ({
  id: `corte-${n}`,
  sesionId: 'sesion-1',
  inicio: T0,
  fin: T0 + 300_000,
  s: 300,
  origen: 'tarea',
  causa: 'internet',
  conViaje: true,
  tramo: { ...EN_CERO, lecturas: 12, sinRed: 3, tiempoAgotado: 1 },
  ultimaLecturaEn: T0 + 240_000,
  alVolver: {
    pantalla: false,
    reposo: true,
    reposoLigero: false,
    cargando: false,
    red: 'datos',
    bateria: 37,
    ahorro: true,
    exenta: false,
    permisoFondo: true,
    grupoUso: 40,
    restringida: true,
    servicio: true,
    primerPlano: false,
  },
  antes: { pantalla: true, primerPlano: true },
  muerte: { razon: 'low_memory', importancia: 400, en: T0 + 60_000, detalle: 'x' },
  ...FICHA,
  ...mas,
});
const sesion = (n: number, mas: Record<string, unknown> = {}) => ({
  id: `sesion-${n}`,
  conectadoEn: T0,
  desconectadoEn: T0 + 3_600_000,
  ultimaActividadEn: T0 + 3_590_000,
  cierre: 'desconectado',
  total: { ...EN_CERO, lecturas: 200, enviosBuenos: 40, sinRed: 3 },
  cortes: 1,
  ...FICHA,
  ...mas,
});

/** Cuenta las escrituras a las dos tablas. */
function contador() {
  const cuenta = { escrituras: 0 };
  const envolver = (db: D1Database): D1Database =>
    new Proxy(db, {
      get(blanco, prop, recibidor) {
        if (prop === 'prepare')
          return (sql: string) => {
            const sentencia = blanco.prepare(sql);
            if (!/INSERT OR IGNORE INTO (ubicacion_cortes|conexion_sesiones)/.test(sql))
              return sentencia;
            return new Proxy(sentencia, {
              get(s, p, r) {
                if (p === 'bind')
                  return (...a: unknown[]) => {
                    cuenta.escrituras++;
                    return s.bind(...a);
                  };
                const v = Reflect.get(s, p, r) as unknown;
                return typeof v === 'function' ? (v as (...x: unknown[]) => unknown).bind(s) : v;
              },
            });
          };
        const v = Reflect.get(blanco, prop, recibidor) as unknown;
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(blanco) : v;
      },
    });
  return { cuenta, envolver };
}

async function conductor() {
  const { cuenta, envolver } = contador();
  const m = mundo({}, { envolver });
  const rep = await m.cuenta('repartidor', 'Repartidor Prueba');
  const mandar = (cuerpo: unknown, token = rep.token) =>
    m.llamar('POST', '/datos/repartidor/bitacora-cortes', cuerpo, token);
  const filas = async (tabla: 'ubicacion_cortes' | 'conexion_sesiones') =>
    (await m.DB.prepare(`SELECT * FROM ${tabla} ORDER BY id`).all<Record<string, unknown>>())
      .results;
  return { m, rep, cuenta, mandar, filas };
}

describe('C-BITACORA-CORTES · una fila por corte, con su causa', () => {
  it('guarda el corte entero: duración, causa, tramo, teléfono al volver y antes, muerte del proceso, aparato y motor', async () => {
    const { rep, mandar, filas } = await conductor();
    const r = await mandar({ cortes: [corte(1)] });
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({ ok: true, recibidos: ['corte-1'], guardados: 1, sinCupo: 0 });
    const [f] = await filas('ubicacion_cortes');
    expect(f).toMatchObject({
      usuario_id: rep.id,
      id: 'corte-1',
      sesion_id: 'sesion-1',
      inicio_en: '2026-12-28 12:00:00',
      fin_en: '2026-12-28 12:05:00',
      duracion_s: 300,
      origen: 'tarea',
      causa: 'internet',
      motor: 'viejo',
      con_viaje: 1,
      lecturas: 12,
      envios_buenos: 0,
      f_sin_red: 3,
      f_tiempo: 1,
      f_5xx: 0,
      f_429: 0,
      f_4xx: 0,
      ultima_lectura_en: '2026-12-28 12:04:00',
      v_pantalla: 0,
      v_reposo: 1,
      v_reposo_ligero: 0,
      v_cargando: 0,
      v_red: 'datos',
      v_bateria: 37,
      v_ahorro: 1,
      v_exenta: 0,
      v_permiso_fondo: 1,
      v_grupo_uso: 40,
      v_restringida: 1,
      v_servicio: 1,
      v_primer_plano: 0,
      a_primer_plano: 1,
      muerte_razon: 'low_memory',
      muerte_importancia: 400,
      muerte_en: '2026-12-28 12:01:00',
      marca: 'marca',
      modelo: 'modelo',
      android: '34',
      version: '0.1.0',
    });
    expect(JSON.parse(String(f!.antes))).toEqual({ pantalla: true, primerPlano: true });
  });

  it('las causas nuevas («primer_plano_quitado», «bateria») se guardan; una que no conocemos no tumba el corte', async () => {
    const { mandar, filas } = await conductor();
    const r = await mandar({
      cortes: [
        corte(1, { causa: 'primer_plano_quitado' }),
        corte(2, { causa: 'bateria' }),
        corte(3, { causa: 'algo_del_futuro' }),
      ],
    });
    expect(r.estado).toBe(200);
    expect((await filas('ubicacion_cortes')).map((f) => f.causa)).toEqual([
      'primer_plano_quitado',
      'bateria',
      null,
    ]);
  });

  it('C-RESCATE-GPS · guarda lo que pasó durante el corte y el estado real de la red; algo raro no tumba el corte', async () => {
    const { mandar, filas } = await conductor();
    const durante = {
      rescates: 2,
      rescatesFallidos: 1,
      contactos: 7,
      avisosRed: 1,
      sinSalida: 3,
      bloqueada: 4,
      // C-ENTREGA-EN-BLOQUE: cuánto calló Driver, cuánto durmió el procesador y cuánto se atrasó un punto.
      silencioS: 240,
      dormidoS: 0,
      atrasoS: 230,
    };
    const antes = { red: 'wifi', redValidada: false, redBloqueada: true, durante };
    const r = await mandar({
      cortes: [
        corte(1, { antes }),
        corte(2, { antes: { red: 'wifi', durante: { rescates: 'muchos', lat: 25.7 } } }),
      ],
    });
    expect(r.estado).toBe(200);
    const guardados = await filas('ubicacion_cortes');
    expect(guardados.map((x) => JSON.parse(String(x.antes)))).toEqual([
      antes,
      { red: 'wifi', durante: {} },
    ]);
  });

  it('anota lo que antes se perdía en silencio: lectura vieja, acuse inválido y sesión ilegible', async () => {
    const { mandar, filas } = await conductor();
    const mudos = { vieja: 7, acuse: 2, sesion: 3 };
    const r = await mandar({
      cortes: [
        corte(1, { tramo: { ...EN_CERO, ...mudos } }),
        corte(2),
        corte(3, { tramo: { ...EN_CERO, vieja: -4 } }),
      ],
      sesiones: [sesion(1, { total: { ...EN_CERO, ...mudos } }), sesion(2)],
    });
    expect(r.datos.descartados ?? []).toEqual([]);
    const guardado = { f_vieja: 7, f_acuse: 2, f_sesion: 3 };
    const cero = { f_vieja: 0, f_acuse: 0, f_sesion: 0 };
    expect(await filas('ubicacion_cortes')).toMatchObject([guardado, cero, cero]);
    expect(await filas('conexion_sesiones')).toMatchObject([guardado, cero]);
  });

  it('las columnas de esos contadores llegan a una base que ya existía', () => {
    const migradas = new Set(COLUMNAS.map(([t, c]) => `${t}.${c}`));
    for (const tabla of ['ubicacion_cortes', 'conexion_sesiones'])
      for (const c of ['f_vieja', 'f_acuse', 'f_sesion'])
        expect(migradas).toContain(`${tabla}.${c}`);
  });

  it('lo que el teléfono no pudo leer queda vacío, no inventado', async () => {
    const { mandar, filas } = await conductor();
    await mandar({
      cortes: [corte(1, { alVolver: null, antes: null, muerte: null, ultimaLecturaEn: null })],
    });
    const [f] = await filas('ubicacion_cortes');
    expect(f).toMatchObject({
      v_pantalla: null,
      v_primer_plano: null,
      a_primer_plano: null,
      antes: null,
      muerte_razon: null,
      ultima_lectura_en: null,
    });
  });

  it('SIN ubicación: aunque el teléfono mande coordenadas, no existe dónde guardarlas', async () => {
    const { m, mandar, filas } = await conductor();
    await mandar({
      cortes: [corte(1, { lat: 8.3, lng: -62.7, alVolver: { pantalla: true, lat: 8.3 } })],
      sesiones: [sesion(1, { lat: 8.3 })],
    });
    for (const tabla of ['ubicacion_cortes', 'conexion_sesiones'] as const) {
      const cols = await m.DB.prepare(`SELECT name FROM pragma_table_info('${tabla}')`).all<{
        name: string;
      }>();
      expect(cols.results.map((c) => c.name).join(' ')).not.toMatch(
        /lat|lng|lon|direccion|nombre|telefono|celular|correo/,
      );
      expect(JSON.stringify(await filas(tabla))).not.toMatch(/8\.3|62\.7/);
    }
  });
});

describe('C-BITACORA-CORTES · una fila por conexión', () => {
  it('guarda las horas de conectarse y desconectarse, los totales y los cortes', async () => {
    const { rep, mandar, filas } = await conductor();
    await mandar({
      sesiones: [
        sesion(1, {
          alConectar: { exenta: true, restringida: false },
          alDesconectar: { exenta: false, restringida: true },
        }),
        sesion(2, { cierre: 'sin_cerrar', desconectadoEn: null }),
      ],
    });
    const [a, b] = await filas('conexion_sesiones');
    expect(a).toMatchObject({
      usuario_id: rep.id,
      id: 'sesion-1',
      conectado_en: '2026-12-28 12:00:00',
      desconectado_en: '2026-12-28 13:00:00',
      ultima_actividad_en: '2026-12-28 12:59:50',
      cierre: 'desconectado',
      motor: 'viejo',
      lecturas: 200,
      envios_buenos: 40,
      f_sin_red: 3,
      cortes: 1,
      marca: 'marca',
      // Se conectó con la exención de batería y se desconectó sin ella y con la batería restringida.
      c_exenta: 1,
      c_restringida: 0,
      d_exenta: 0,
      d_restringida: 1,
    });
    // Un teléfono que no manda su estado (una versión anterior) deja las cuatro vacías.
    expect(b).toMatchObject({
      cierre: 'sin_cerrar',
      desconectado_en: null,
      c_exenta: null,
      c_restringida: null,
      d_exenta: null,
      d_restringida: null,
    });
  });
});

describe('C-MODO-DESPIERTO · cada corte y cada conexión dicen en qué grupo iban', () => {
  it('el corte lo lleva dentro de «antes» y la conexión pegado al motor, sin columna nueva', async () => {
    const { mandar, filas } = await conductor();
    // C-BURBUJA-DRIVER: la clase de cada envío sin respuesta viaja contada.
    const clase = { dns: 4, rechazada: 1, tls: 1, tiempo: 7, otra: 2 };
    const durante = { silencioS: 9, retenidoS: 200, esperaS: 420, esperaPct: 3, clase };
    const r = await mandar({
      cortes: [
        corte(1, {
          antes: { cargando: false, bateria: 80, prueba: 'despierto', burbuja: 'visible', durante },
        }),
        corte(2, {
          antes: {
            bateria: 80,
            prueba: 'otra cosa',
            burbuja: 'otra cosa',
            durante: { clase: 'dns' },
          },
        }),
      ],
      sesiones: [
        sesion(1, { motor: 'nuevo', alDesconectar: { prueba: 'despierto' } }),
        sesion(2, { motor: 'nuevo', alDesconectar: { prueba: 'control' } }),
        sesion(3, { motor: 'nuevo', alDesconectar: { exenta: true } }),
        sesion(4, { motor: 'viejo', alDesconectar: { prueba: 'control' } }),
      ],
    });
    expect(r.datos.descartados ?? []).toEqual([]);
    const [a, b] = await filas('ubicacion_cortes');
    expect(JSON.parse(String(a!.antes))).toEqual({
      cargando: false,
      bateria: 80,
      prueba: 'despierto',
      burbuja: 'visible',
      durante,
    });
    expect(JSON.parse(String(b!.antes))).toEqual({ bateria: 80, durante: {} });
    expect((await filas('conexion_sesiones')).map((f) => f.motor)).toEqual([
      'nuevo_despierto',
      'nuevo_control',
      'nuevo',
      'viejo',
    ]);
  });
});

describe('C-BITACORA-CORTES · las listas cerradas viven en el servidor', () => {
  it('acepta las causas de los dos motores, los dos motores y los tres cierres de conexión', async () => {
    const { mandar, filas } = await conductor();
    expect(CAUSAS_BITACORA).toEqual(
      expect.arrayContaining([
        'bateria',
        'mientras_se_usa',
        'primer_plano_quitado',
        'proceso_muerto',
        'sin_lecturas',
      ]),
    );
    expect(new Set(CAUSAS_BITACORA).size).toBe(CAUSAS_BITACORA.length);
    const r = await mandar({
      cortes: CAUSAS_BITACORA.slice(0, 10).map((causa, i) => corte(i, { causa, motor: 'nuevo' })),
      sesiones: [sesion(9, { cierre: 'sesion_terminada', motor: 'nuevo' })],
    });
    expect(r.estado).toBe(200);
    expect((await filas('ubicacion_cortes')).map((f) => f.causa).sort()).toEqual(
      [...CAUSAS_BITACORA.slice(0, 10)].sort(),
    );
    expect((await filas('conexion_sesiones'))[0]).toMatchObject({
      cierre: 'sesion_terminada',
      motor: 'nuevo',
    });
  });
});

describe('C-BITACORA-CORTES · presupuesto de escrituras', () => {
  it('idempotente: el mismo envío repetido no escribe otra fila y el teléfono igual lo puede soltar', async () => {
    const { mandar, filas } = await conductor();
    const cuerpo = { cortes: [corte(1), corte(2)], sesiones: [sesion(1)] };
    const uno = await mandar(cuerpo);
    expect(uno.datos.guardados).toBe(3);
    const dos = await mandar(cuerpo);
    expect(dos.estado).toBe(200);
    expect(dos.datos).toMatchObject({
      guardados: 0,
      recibidos: ['corte-1', 'corte-2', 'sesion-1'],
    });
    expect(await filas('ubicacion_cortes')).toHaveLength(2);
    expect(await filas('conexion_sesiones')).toHaveLength(1);
  });

  it('una escritura por corte y una por conexión, ninguna más; un envío vacío no toca la base', async () => {
    const { cuenta, mandar } = await conductor();
    await mandar({ cortes: [corte(1), corte(2), corte(3)], sesiones: [sesion(1)] });
    expect(cuenta.escrituras).toBe(4);
    await mandar({});
    expect(cuenta.escrituras).toBe(4);
  });

  it('un envío con más filas que el tope por envío se rechaza entero', async () => {
    const { mandar, filas } = await conductor();
    const muchos = Array.from({ length: MAX_CORTES_POR_ENVIO + 1 }, (_, i) => corte(i));
    expect((await mandar({ cortes: muchos })).estado).toBe(400);
    expect(await filas('ubicacion_cortes')).toHaveLength(0);
  });

  it('el tope del día por conductor: lo que pasa no se guarda, pero se da por recibido para que no vuelva', async () => {
    const { m, rep, cuenta, mandar, filas } = await conductor();
    // Ya lleva hoy el tope menos dos.
    for (let i = 0; i < MAX_CORTES_AL_DIA - 2; i++)
      await m.DB.prepare(
        `INSERT INTO ubicacion_cortes (usuario_id, id, inicio_en, fin_en, duracion_s, origen, motor)
         VALUES (?, ?, datetime('now'), datetime('now'), 200, 'tarea', 'viejo')`,
      )
        .bind(rep.id, `viejo-${i}`)
        .run();
    const antes = cuenta.escrituras;
    const r = await mandar({ cortes: [corte(1), corte(2), corte(3), corte(4)] });
    expect(r.datos).toMatchObject({ guardados: 2, sinCupo: 2 });
    expect(r.datos.recibidos).toHaveLength(4);
    expect(cuenta.escrituras - antes).toBe(2);
    expect(await filas('ubicacion_cortes')).toHaveLength(MAX_CORTES_AL_DIA);
    expect(MAX_SESIONES_AL_DIA).toBeLessThan(MAX_CORTES_AL_DIA);
  });

  it('el tope es de cada conductor y de las últimas 24 horas: lo de ayer y lo de otro no cuentan', async () => {
    const { m, rep, mandar } = await conductor();
    const otro = await m.cuenta('repartidor', 'Otro Repartidor');
    for (let i = 0; i < MAX_CORTES_AL_DIA; i++)
      await m.DB.prepare(
        `INSERT INTO ubicacion_cortes (usuario_id, id, inicio_en, fin_en, duracion_s, origen, motor, recibido_en)
         VALUES (?, ?, datetime('now'), datetime('now'), 200, 'tarea', 'viejo', datetime('now', ?))`,
      )
        .bind(i % 2 ? rep.id : otro.id, `v-${i}`, i % 2 ? '-25 hours' : '-1 minute')
        .run();
    expect((await mandar({ cortes: [corte(1)] })).datos).toMatchObject({
      guardados: 1,
      sinCupo: 0,
    });
  });
});

describe('C-BITACORA-CORTES · quién puede escribir', () => {
  it('sin sesión no entra, y un cliente tampoco', async () => {
    const { m, mandar, filas } = await conductor();
    const sin = await m.llamar('POST', '/datos/repartidor/bitacora-cortes', { cortes: [corte(1)] });
    expect(sin.estado).toBe(401);
    const cliente = await m.cuenta('cliente', 'Cliente Prueba');
    expect((await mandar({ cortes: [corte(1)] }, cliente.token)).estado).toBe(403);
    expect(await filas('ubicacion_cortes')).toHaveLength(0);
  });

  it('dos conductores con el mismo id de corte no se pisan', async () => {
    const { m, mandar, filas } = await conductor();
    const otro = await m.cuenta('repartidor', 'Otro Repartidor');
    await mandar({ cortes: [corte(1)] });
    const r = await mandar({ cortes: [corte(1, { causa: 'gps' })] }, otro.token);
    expect(r.datos.guardados).toBe(1);
    expect((await filas('ubicacion_cortes')).map((f) => f.causa).sort()).toEqual([
      'gps',
      'internet',
    ]);
  });

  it('una fila imposible (duración negativa, hora absurda, motor desconocido) se descarta sola y se dice cuál fue', async () => {
    const { mandar, filas } = await conductor();
    for (const malo of [{ s: -5 }, { inicio: 12 }, { motor: 'otro' }]) {
      const r = await mandar({ cortes: [corte(1, malo)] });
      expect(r.estado, JSON.stringify(malo)).toBe(200);
      expect(r.datos, JSON.stringify(malo)).toMatchObject({
        recibidos: [],
        descartados: ['corte-1'],
        guardados: 0,
      });
    }
    expect(await filas('ubicacion_cortes')).toHaveLength(0);
  });

  it('una sola fila fuera de rango no tumba el envío: las buenas se guardan y la mala se descarta', async () => {
    const { cuenta, mandar, filas } = await conductor();
    const r = await mandar({
      cortes: [
        corte(1),
        // Un corte de más de siete días y uno con el reloj del teléfono atrasado décadas.
        corte(2, { s: 700_000 }),
        corte(3, { inicio: 1_000, fin: 2_000 }),
        corte(4),
      ],
      sesiones: [sesion(1), sesion(2, { conectadoEn: 5 })],
    });
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({
      recibidos: ['corte-1', 'corte-4', 'sesion-1'],
      descartados: ['corte-2', 'corte-3', 'sesion-2'],
      guardados: 3,
      sinCupo: 0,
      sinLeer: 0,
    });
    expect(cuenta.escrituras).toBe(3);
    expect((await filas('ubicacion_cortes')).map((f) => f.id)).toEqual(['corte-1', 'corte-4']);
    expect((await filas('conexion_sesiones')).map((f) => f.id)).toEqual(['sesion-1']);
  });

  it('una fila que ni siquiera trae un id legible se cuenta aparte y no frena a las demás', async () => {
    const { mandar, filas } = await conductor();
    const r = await mandar({ cortes: [corte(1, { id: 'con espacio' }), 'basura', null, corte(2)] });
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({
      recibidos: ['corte-2'],
      descartados: [],
      sinLeer: 3,
      guardados: 1,
    });
    expect(await filas('ubicacion_cortes')).toHaveLength(1);
  });

  it('las descartadas no gastan el cupo del día', async () => {
    const { m, rep, mandar } = await conductor();
    for (let i = 0; i < MAX_CORTES_AL_DIA - 1; i++)
      await m.DB.prepare(
        `INSERT INTO ubicacion_cortes (usuario_id, id, inicio_en, fin_en, duracion_s, origen, motor)
         VALUES (?, ?, datetime('now'), datetime('now'), 200, 'tarea', 'viejo')`,
      )
        .bind(rep.id, `viejo-${i}`)
        .run();
    const r = await mandar({ cortes: [corte(1, { s: -1 }), corte(2)] });
    expect(r.datos).toMatchObject({ recibidos: ['corte-2'], guardados: 1, sinCupo: 0 });
  });

  it('de la muerte del proceso solo se guarda la razón de una lista cerrada, la importancia y la hora: nunca texto libre', async () => {
    const { mandar, filas } = await conductor();
    await mandar({
      cortes: [
        corte(1, {
          muerte: { razon: 'low_memory', importancia: 400, en: T0, detalle: 'otra app cualquiera' },
        }),
        corte(2, { muerte: { razon: 'Texto libre de Android', importancia: 100, en: T0 } }),
      ],
    });
    const [uno, dos] = await filas('ubicacion_cortes');
    expect(uno).toMatchObject({ muerte_razon: 'low_memory', muerte_importancia: 400 });
    expect(dos).toMatchObject({ muerte_razon: 'desconocida', muerte_importancia: 100 });
    expect(Object.keys(uno ?? {})).not.toContain('muerte_detalle');
    expect(JSON.stringify([uno, dos])).not.toMatch(/otra app|Texto libre/);
  });
});

describe('C-BITACORA-CORTES · las tablas se purgan solas a los noventa días', () => {
  const tareas: readonly TareaReloj[] = [];
  const vuelta = (m: Mundo, ventana: string) =>
    correrRelojUnaVez(m.extra as never, m.DB, ventana, 'externo', { tareas, tarea: 'reloj' });
  const sembrar = async (m: Mundo, usuario: string, n: number, hace: string, pre: string) => {
    for (let i = 0; i < n; i++) {
      await m.DB.prepare(
        `INSERT INTO ubicacion_cortes (usuario_id, id, inicio_en, fin_en, duracion_s, origen, motor, recibido_en)
         VALUES (?, ?, datetime('now'), datetime('now'), 200, 'tarea', 'viejo', datetime('now', ?))`,
      )
        .bind(usuario, `${pre}-${i}`, hace)
        .run();
      await m.DB.prepare(
        `INSERT INTO conexion_sesiones (usuario_id, id, conectado_en, cierre, motor, recibido_en)
         VALUES (?, ?, datetime('now'), 'desconectado', 'viejo', datetime('now', ?))`,
      )
        .bind(usuario, `${pre}-${i}`, hace)
        .run();
    }
  };
  const cuantas = async (m: Mundo, tabla: string) =>
    (await m.DB.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).first<{ n: number }>())?.n;

  it('la limpieza diaria del reloj borra lo de más de noventa días y deja lo demás; fuera de esa vuelta no borra', async () => {
    const m = mundo();
    const rep = await m.cuenta('repartidor', 'Repartidor Prueba');
    // La primera vuelta del día ya pasó: la limpieza no vuelve hasta mañana.
    await vuelta(m, '2026-10-16T12:29');
    await sembrar(m, rep.id, 3, '-91 days', 'viejo');
    await sembrar(m, rep.id, 2, '-89 days', 'nuevo');
    await vuelta(m, '2026-10-16T12:30');
    expect(await cuantas(m, 'ubicacion_cortes')).toBe(5);
    await vuelta(m, '2026-10-17T04:00');
    for (const tabla of ['ubicacion_cortes', 'conexion_sesiones']) {
      expect(await cuantas(m, tabla), tabla).toBe(2);
      const quedan = await m.DB.prepare(`SELECT id FROM ${tabla} ORDER BY id`).all<{
        id: string;
      }>();
      expect(quedan.results.map((f) => f.id)).toEqual(['nuevo-0', 'nuevo-1']);
    }
  });

  it('con tope de filas por pasada: una pasada nunca mira ni borra más que el tope', async () => {
    const m = mundo();
    const rep = await m.cuenta('repartidor', 'Repartidor Prueba');
    await sembrar(m, rep.id, 7, '-100 days', 'viejo');
    for (const [sql, tabla] of [
      [sqlPurgaBitacora('ubicacion_cortes', 5), 'ubicacion_cortes'],
      [sqlPurgaBitacora('conexion_sesiones', 5), 'conexion_sesiones'],
    ] as const) {
      const r = await m.DB.prepare(sql).run();
      expect(r.meta.changes, tabla).toBe(5);
      expect(await cuantas(m, tabla), tabla).toBe(2);
    }
    // El tope de verdad está declarado y es el que usa el reloj.
    expect(PURGA_FILAS_POR_PASADA).toBeGreaterThanOrEqual(1_000);
    expect(PURGA_FILAS_POR_PASADA).toBeLessThanOrEqual(10_000);
    expect(DIAS_BITACORA_CORTES).toBe(90);
    for (const sql of PURGA_BITACORA_CORTES) {
      expect(sql).toContain(`LIMIT ${PURGA_FILAS_POR_PASADA}`);
      expect(sql).toContain(`'-${DIAS_BITACORA_CORTES} days'`);
    }
    const reloj = readFileSync(join(__dirname, 'rutas/operacion.ts'), 'utf8');
    expect(reloj).toContain('...PURGA_BITACORA_CORTES.map((sql) => db.prepare(sql))');
  });

  it('el tope mira las filas más viejas primero: lo nuevo que quedó detrás no se toca', async () => {
    const m = mundo();
    const rep = await m.cuenta('repartidor', 'Repartidor Prueba');
    await sembrar(m, rep.id, 2, '-100 days', 'viejo');
    await sembrar(m, rep.id, 4, '-1 days', 'nuevo');
    const r = await m.DB.prepare(sqlPurgaBitacora('ubicacion_cortes', 3)).run();
    expect(r.meta.changes).toBe(2);
    expect(await cuantas(m, 'ubicacion_cortes')).toBe(4);
  });
});

describe('C-BITACORA-CORTES · las tablas llegan con la publicación', () => {
  it('están en schema.sql con «IF NOT EXISTS» (corre en cada publicación) y en las columnas del esquema', () => {
    const esquema = readFileSync(join(__dirname, '../../../schema.sql'), 'utf8');
    for (const tabla of ['ubicacion_cortes', 'conexion_sesiones']) {
      expect(esquema, tabla).toContain(`CREATE TABLE IF NOT EXISTS ${tabla} (`);
      expect(esquema, tabla).toContain(
        `CREATE INDEX IF NOT EXISTS ${tabla}_recibido ON ${tabla}(usuario_id, recibido_en)`,
      );
      expect(COLUMNAS_DEL_ESQUEMA[tabla], tabla).toBeTruthy();
    }
  });
});

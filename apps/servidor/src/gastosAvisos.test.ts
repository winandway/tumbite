import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env';
// Primero: carga la app entera en su orden (hay módulos que se importan entre sí).
import { mundo } from './pruebas/ayuda';
import {
  TARIFAS_DE_FABRICA,
  type ProveedorId,
  type TarifasGastos,
  guardarTarifasGastos,
} from './gastos';
import { type Lectura, olvidarLecturas } from './gastosConectores';
import {
  CLAVE_LECTURAS,
  type FilaGasto,
  type Guardado,
  armarControl,
  atenciones,
  guardarLecturas,
  leerGuardado,
  leerYGuardar,
  proximoCobro,
  sumarLecturas,
} from './gastosControl';
import { avisarGastos, relojGastos } from './gastosAvisos';
import { esConfigGlobal } from './mudanza';
import { contarFilas } from './presupuestoFilas';
import { cuentaGoogle } from './pruebas/cuentaGoogle';
import { crearBasePruebas } from './pruebas/d1';

/**
 * C-GASTOS-CONECTADOS y C-GASTOS-AVISOS (1 ene 2027, Richard: cobros sorpresa; todos los países). Qué
 * necesita atención y un aviso por evento. Todas las cifras son inventadas.
 */
const correos: { para: string; asunto: string; texto: string }[] = [];
let correoSale = true;
vi.mock('./correo', async (original) => ({
  ...(await original<typeof import('./correo')>()),
  enviarCorreo: async (_: unknown, c: (typeof correos)[number]) => {
    correos.push(c);
    return correoSale
      ? { ok: true, id: 'x', rebotado: false }
      : { ok: false, motivo: 'caído', rebotado: false };
  },
}));

const textos: string[] = [];
let smsSale = true;
vi.mock('./avisosEquipo', async (original) => ({
  ...(await original<typeof import('./avisosEquipo')>()),
  smsEquipo: async (_: unknown, _t: string, texto: string) => {
    textos.push(texto);
    return correoSale || smsSale ? 1 : 0;
  },
}));
const alAparato: string[] = [];
vi.mock('./notificaciones', async (original) => ({
  ...(await original<typeof import('./notificaciones')>()),
  notificar: async (_: unknown, _db: unknown, a: { id: string }) => void alAparato.push(a.id),
}));

beforeEach(() => {
  textos.length = 0;
  alAparato.length = 0;
  correos.length = 0;
  correoSale = true;
  smsSale = false;
  olvidarLecturas();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ZONA = 'America/New_York';
const env = { ADMIN_CORREOS: 'equipo@ejemplo.com' } as Env;
const sinFijos: TarifasGastos = { ...TARIFAS_DE_FABRICA, fijos: [] };
const ok = (x: Partial<Lectura>): Lectura => ({
  estado: 'ok',
  fuente: 'oficial',
  mesUsd: null,
  ...x,
});
const en = (dia: string, id: ProveedorId, l: Lectura) =>
  new Map([[id, { lectura: l, leidoEn: `${dia}T15:00:00.000Z` }]]);
const vacio: Guardado = { ultimas: {}, dias: {} };
const fila = (x: Partial<FilaGasto>): FilaGasto => ({
  id: 'fal',
  tipo: 'proveedor',
  estado: 'ok',
  fuente: 'oficial',
  mesUsd: null,
  hoyUsd: null,
  normalUsd: null,
  pagoRechazado: false,
  ...x,
});
const HOY = '2027-03-10';
const control = (...filas: FilaGasto[]) => ({
  mes: '2027-03',
  totalUsd: 0,
  estimadoUsd: 0,
  sinDato: [],
  unaVez: [],
  filas,
  atencion: atenciones(filas, HOY),
});

describe('C-GASTOS-CONECTADOS · lo que se debe', () => {
  it('el total nombra a quien no dio su dato, y nunca lo cuenta como cero', () => {
    const c = armarControl(
      en(HOY, 'whatsapp', ok({ mesUsd: 12 })),
      vacio,
      { ...sinFijos, fijos: [{ id: 'a', nombre: 'Plan', usd: 120, cada: 'anio' }] },
      new Date(`${HOY}T15:00:00Z`),
    );
    expect(c.totalUsd).toBe(22);
    expect(c.sinDato).toEqual(expect.arrayContaining(['fal', 'meta_ads']));
    expect(c.sinDato).not.toContain('whatsapp');
  });

  it('un fijo sin monto falta en el total, y lo de una sola vez va aparte', () => {
    const c = armarControl(
      new Map(),
      vacio,
      {
        ...sinFijos,
        fijos: [
          { id: 'a', nombre: 'Plan', usd: null, cada: 'mes' },
          { id: 'b', nombre: 'Registro', usd: 25, cada: 'unico', proximoCobro: '2027-03-12' },
          { id: 'c', nombre: 'Registro viejo', usd: 9, cada: 'unico', proximoCobro: '2027-02-12' },
        ],
      },
      new Date(`${HOY}T15:00:00Z`),
    );
    expect(c.sinDato).toContain('a');
    expect(c.totalUsd).toBe(0);
    expect(c.unaVez).toEqual([{ nombre: 'Registro', usd: 25 }]);
    expect(c.filas.some((f) => f.id === 'b')).toBe(false);
    expect(c.atencion).toMatchObject([{ tipo: 'cobro', id: 'b', usd: 25 }]);
  });

  it('un plan anotado a mano que ya está conectado se cuenta una sola vez', () => {
    const con = {
      ...sinFijos,
      fijos: [{ id: 'e', nombre: 'Expo (ejemplo)', usd: 7, cada: 'mes' as const, tarjeta: '0000' }],
    };
    const armar = (l: Lectura) =>
      armarControl(en(HOY, 'expo', l), vacio, con, new Date(`${HOY}T15:00:00Z`));
    const conectado = armar(ok({ mesUsd: 8 }));
    expect(conectado.totalUsd).toBe(8);
    expect(conectado.filas.filter((f) => /expo/i.test(f.nombre ?? f.id))).toMatchObject([
      { id: 'expo', mesUsd: 8, tarjeta: '0000' },
    ]);
    const sinLlave = armar({ estado: 'falta_permiso', fuente: 'oficial', mesUsd: null });
    expect(sinLlave.totalUsd).toBe(7);
    expect(sinLlave.sinDato).not.toContain('expo');
  });

  it('el consumo de un prepago es lo que baja el saldo; una recarga no es gasto', () => {
    let g = vacio;
    for (const [dia, saldo] of [
      ['2027-03-07', 10],
      ['2027-03-08', 7],
      ['2027-03-09', 27],
      [HOY, 25],
    ] as const)
      g = sumarLecturas(g, en(dia, 'fal', ok({ saldoUsd: saldo })), ZONA);
    expect(Object.values(g.dias.fal!).reduce((a, b) => a + b, 0)).toBeCloseTo(5);
    const c = armarControl(new Map(), g, sinFijos, new Date(`${HOY}T16:00:00Z`));
    expect(c.filas.find((f) => f.id === 'fal')).toMatchObject({
      mesUsd: 5,
      saldoUsd: 25,
      guardado: true,
    });
  });

  it('pasar de la estimación a lo real no es gasto de hoy; el mes nuevo empieza de cero', () => {
    let g = sumarLecturas(
      vacio,
      en('2027-03-09', 'google_cloud', ok({ mesUsd: 10, fuente: 'estimacion' })),
      ZONA,
    );
    g = sumarLecturas(g, en(HOY, 'google_cloud', ok({ mesUsd: 90 })), ZONA);
    expect(g.dias.google_cloud).toEqual({});
    g = sumarLecturas(g, en('2027-04-01', 'google_cloud', ok({ mesUsd: 2 })), ZONA);
    expect(Object.values(g.dias.google_cloud!).reduce((a, b) => a + b, 0)).toBeCloseTo(2);
    // Una lectura guardada el mes pasado no se muestra como el gasto de este.
    const c = armarControl(new Map(), g, sinFijos, new Date('2027-05-02T15:00:00Z'));
    expect(c.sinDato).toContain('google_cloud');
  });

  it('el próximo cobro se cuenta solo, también el del día 31', () => {
    expect(proximoCobro('2027-01-31', 'mes', '2027-02-01')).toBe('2027-02-28');
    expect(proximoCobro('2027-01-31', 'mes', '2027-03-01')).toBe('2027-03-31');
    expect(proximoCobro('2026-03-09', 'anio', HOY)).toBe('2028-03-09');
    expect(proximoCobro(HOY, 'mes', HOY)).toBe(HOY);
    expect(proximoCobro('2027-01-01', 'unico', HOY)).toBeNull();
  });

  it('lo que necesita atención, lo más urgente primero', () => {
    const lista = atenciones(
      [
        fila({ id: 'a', proximo: { fecha: '2027-03-13', usd: 4 } }),
        fila({ id: 'b', proximo: { fecha: '2027-03-14', usd: 4 } }),
        fila({ id: 'c', hoyUsd: 6, normalUsd: 3 }),
        fila({ id: 'd', hoyUsd: 0.9, normalUsd: 0.1 }),
        fila({ id: 'e', saldoUsd: 2, saldoMinimoUsd: 3 }),
        fila({ id: 'f', mesUsd: 81, topeUsd: 100 }),
        fila({ id: 'g', pagoRechazado: true }),
        fila({ id: 'h', tipo: 'fijo', mesUsd: 20, topeUsd: 20 }),
      ],
      HOY,
    );
    expect(lista.map((a) => `${a.tipo}:${a.id}:${a.nivel ?? ''}`)).toEqual([
      'rechazado:g:',
      'tope:f:80',
      'saldo:e:',
      'doble:c:',
      'cobro:a:',
    ]);
  });
});

describe('C-GASTOS-AVISOS · una vez por evento', () => {
  it('mensaje de texto solo para lo urgente y como mucho tres al día; el correo sale siempre', async () => {
    const DB = crearBasePruebas();
    await avisarGastos(env, DB, control(fila({ mesUsd: 55, topeUsd: 100 })));
    expect(textos).toHaveLength(0);
    for (const id of ['fal', 'whatsapp', 'twilio', 'cloudflare', 'expo'])
      await avisarGastos(env, DB, control(fila({ id, pagoRechazado: true })));
    expect(textos).toHaveLength(3);
    expect(correos).toHaveLength(6);
  });

  it('al aparato, solo a quien lo encendió y además recibe los avisos de dinero', async () => {
    const DB = crearBasePruebas();
    const sumar = async (id: string, correo: string, encendido: boolean) => {
      await DB.prepare(
        "INSERT INTO usuarios (id, correo, clave_hash, nombre, rol) VALUES (?, ?, 'x', 'Equipo', 'admin')",
      )
        .bind(id, correo)
        .run();
      if (encendido)
        await DB.prepare(
          "INSERT INTO preferencias_internas (usuario_id, pantalla, valor_json) VALUES (?, 'avisos', ?)",
        )
          .bind(id, JSON.stringify({ aparato: 'si' }))
          .run();
    };
    await sumar('dinero', 'equipo@ejemplo.com', true);
    await sumar('soporte', 'soporte@ejemplo.com', true);
    await sumar('apagado', 'otro@ejemplo.com', false);
    const dos = { ...env, ADMIN_CORREOS: 'equipo@ejemplo.com,otro@ejemplo.com' } as Env;
    await avisarGastos(dos, DB, control(fila({ pagoRechazado: true })));
    expect(alAparato).toEqual(['dinero']);
  });

  it('el tope avisa una vez por nivel y mes, y sin nada nuevo no escribe', async () => {
    const DB = crearBasePruebas();
    const van = (mesUsd: number) => control(fila({ mesUsd, topeUsd: 100 }));
    expect(await avisarGastos(env, DB, van(55))).toEqual({ avisados: 1 });
    expect(correos[0]!.texto).toMatch(/50 %/);
    const { db, cuenta } = contarFilas(DB);
    await avisarGastos(env, db, van(60));
    expect(correos).toHaveLength(1);
    expect(cuenta.escritas).toBe(0);
    await avisarGastos(env, DB, van(100));
    expect(correos[1]!.texto).toMatch(/100 %/);
    await avisarGastos(env, DB, van(85));
    expect(correos).toHaveLength(2);
    await avisarGastos(env, DB, { ...van(85), mes: '2027-04' });
    expect(correos).toHaveLength(3);
  });

  it('el saldo bajo avisa una vez, y otra si se recargó y volvió a bajar', async () => {
    const DB = crearBasePruebas();
    const saldo = (saldoUsd: number, x: Partial<FilaGasto> = {}) =>
      control(fila({ saldoUsd, ...x }));
    await avisarGastos(env, DB, saldo(2));
    await avisarGastos(env, DB, saldo(1));
    expect(correos).toHaveLength(1);
    // No contestó: no es que se haya arreglado.
    await avisarGastos(env, DB, control(fila({ estado: 'error' })));
    await avisarGastos(env, DB, saldo(1));
    expect(correos).toHaveLength(1);
    await avisarGastos(env, DB, saldo(50));
    await avisarGastos(env, DB, saldo(2));
    expect(correos).toHaveLength(2);
  });

  it('si ningún correo sale y el mensaje de texto sí, solo lo que iba en ese mensaje queda avisado', async () => {
    const DB = crearBasePruebas();
    const c = control(
      fila({ id: 'fal', pagoRechazado: true }),
      fila({ id: 'expo', mesUsd: 55, topeUsd: 100 }),
    );
    correoSale = false;
    smsSale = true;
    expect(await avisarGastos(env, DB, c)).toEqual({ avisados: 1 });
    correos.length = 0;
    correoSale = true;
    expect(await avisarGastos(env, DB, c)).toEqual({ avisados: 1 });
    expect(correos.at(-1)!.texto).toMatch(/Expo/);
    expect(correos.at(-1)!.texto).not.toMatch(/fal:/);
  });

  it('lo urgente que no cabe entero en el mensaje de texto no se da por avisado', async () => {
    const DB = crearBasePruebas();
    const c = control(
      ...Array.from({ length: 6 }, (_, i) =>
        fila({
          id: `f${i}`,
          nombre: `${i} ${'Servicio de nombre largo '.repeat(3)}`,
          pagoRechazado: true,
        }),
      ),
    );
    correoSale = false;
    smsSale = true;
    const { avisados } = await avisarGastos(env, DB, c);
    expect(textos[0]!.length).toBeLessThanOrEqual(300);
    expect(avisados).toBe(textos[0]!.match(/el pago no pasó/g)!.length);
    expect(avisados).toBeLessThan(6);
  });

  it('si no le llega a nadie, lo intenta otra vez en la vuelta siguiente', async () => {
    const DB = crearBasePruebas();
    const c = control(fila({ pagoRechazado: true }));
    correoSale = false;
    expect(await avisarGastos(env, DB, c)).toEqual({ avisados: 0 });
    correoSale = true;
    expect(await avisarGastos(env, DB, c)).toEqual({ avisados: 1 });
    expect(await avisarGastos(env, DB, c)).toEqual({ avisados: 0 });
  });
});

describe('C-GASTOS-CONECTADOS · una estimación nunca tapa la factura', () => {
  const T = { ...sinFijos };
  const google = (c: ReturnType<typeof armarControl>) =>
    c.filas.find((f) => f.id === 'google_cloud')!;
  const oficial = (dia: string, mesUsd: number) =>
    sumarLecturas(vacio, en(dia, 'google_cloud', ok({ mesUsd })), ZONA);
  /** La lectura de un momento: se suma a lo guardado y se arma, como el reloj y la pantalla. */
  const vuelta = (g: Guardado, dia: string, l: Lectura) => {
    const lecturas = en(dia, 'google_cloud', l);
    const nuevo = sumarLecturas(g, lecturas, ZONA);
    return { nuevo, c: armarControl(lecturas, nuevo, T, new Date(`${dia}T16:00:00Z`)) };
  };

  for (const estado of ['error', 'falta_permiso', 'esperando'] as const)
    for (const mesUsd of [0, 9, null])
      it(`«${estado}» con estimación ${mesUsd}: se ve y se guarda la última factura del mes, con su hora`, () => {
        const { nuevo, c } = vuelta(oficial('2027-03-09', 40), HOY, {
          estado,
          fuente: 'estimacion',
          mesUsd,
        });
        expect(google(c)).toMatchObject({
          estado,
          fuente: 'oficial',
          mesUsd: 40,
          guardado: true,
          leidoEn: '2027-03-09T15:00:00.000Z',
        });
        expect(c.totalUsd).toBe(40);
        expect(c.estimadoUsd).toBe(0);
        expect(nuevo.ultimas.google_cloud!.lectura).toMatchObject({
          fuente: 'oficial',
          mesUsd: 40,
        });
        // Al volver, lo gastado es lo que subió la factura.
        const luego = vuelta(nuevo, '2027-03-11', ok({ mesUsd: 46 }));
        const dias = Object.values(luego.nuevo.dias.google_cloud!);
        expect(dias.reduce((a, b) => a + b, 0)).toBeCloseTo(6);
      });

  it('el mes nuevo no muestra la factura del anterior: va la estimación, y Google sale en lo que falta', () => {
    const { nuevo, c } = vuelta(oficial('2027-03-31', 40), '2027-04-02', {
      estado: 'error',
      fuente: 'estimacion',
      mesUsd: 3,
    });
    expect(google(c)).toMatchObject({ fuente: 'estimacion', mesUsd: 3 });
    expect(c.sinDato).toContain('google_cloud');
    expect(nuevo.ultimas.google_cloud!.lectura.mesUsd).toBe(40);
    // La primera factura de abril es gasto de abril: nada se reparte hacia marzo.
    const luego = vuelta(nuevo, '2027-04-03', ok({ mesUsd: 6 }));
    expect(google(luego.c).mesUsd).toBe(6);
    expect(luego.c.sinDato).not.toContain('google_cloud');
    const dias = luego.nuevo.dias.google_cloud!;
    expect(Object.keys(dias).every((d) => d >= '2027-04-01')).toBe(true);
    expect(Object.values(dias).reduce((a, b) => a + b, 0)).toBeCloseTo(6);
  });

  it('recién publicado, sin variables o con la cuenta y sin tabla: Google sale en lo que falta', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('sin red');
    });
    for (const con of [{}, { GOOGLE_FACTURACION_CUENTA: await cuentaGoogle() }]) {
      olvidarLecturas();
      const DB = crearBasePruebas();
      const sinNada = await leerYGuardar({ ...env, ...con } as Env, DB);
      expect(google(sinNada)).toMatchObject({ fuente: 'estimacion', mesUsd: null });
      expect(sinNada.sinDato).toContain('google_cloud');
      olvidarLecturas();
      await DB.prepare(
        "INSERT INTO contadores (clave, n) VALUES ('llegada-trafico:' || date('now'), 6000)",
      ).run();
      const estimada = await leerYGuardar({ ...env, ...con } as Env, DB);
      expect(google(estimada).mesUsd).toBeGreaterThan(0);
      expect(estimada.sinDato).toContain('google_cloud');
    }
  });
});

describe('C-GASTOS-CONECTADOS · Google esperando o a medias', () => {
  it('guardar «esperando» no borra lo guardado de los demás; lo parcial llega a la pantalla', async () => {
    const DB = crearBasePruebas();
    const g = {
      ultimas: {
        fal: { leidoEn: `${HOY}T15:00:00.000Z`, lectura: ok({ saldoUsd: 7 }) },
        google_cloud: {
          leidoEn: `${HOY}T15:00:00.000Z`,
          lectura: ok({ estado: 'esperando', fuente: 'estimacion', mesUsd: 4 }),
        },
      },
      dias: {},
    };
    await guardarLecturas(DB, g);
    expect(await leerGuardado(DB)).toEqual(g);
    const parcial = { desde: '2027-03-02', hasta: '2027-03-09' };
    const real = en(HOY, 'google_cloud', ok({ mesUsd: 12, parcial }));
    const de = (l: typeof real) =>
      armarControl(l, vacio, sinFijos, new Date(`${HOY}T15:00:00Z`)).filas.find(
        (f) => f.id === 'google_cloud',
      );
    expect(de(real)).toMatchObject({ mesUsd: 12, parcial });
  });
});

describe('C-GASTOS-CONECTADOS · el reloj y la pantalla', () => {
  const guardadas = (DB: D1Database) =>
    DB.prepare('SELECT count(*) AS n FROM config WHERE clave = ?')
      .bind(CLAVE_LECTURAS)
      .first<{ n: number }>()
      .then((x) => x!.n);

  it('el reloj guarda una sola fila; el de un estado no hace nada; en pruebas lee y no avisa', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('sin red');
    });
    const DB = crearBasePruebas();
    await guardarTarifasGastos(DB, {
      ...sinFijos,
      fijos: [
        {
          id: 'plan',
          nombre: 'Plan de ejemplo',
          usd: 3,
          cada: 'mes',
          ultimoPago: { estado: 'rechazado', fecha: HOY, usd: 3 },
        },
      ],
    });
    await relojGastos({ ...env, CELDA: 'VE-CAR' } as Env, DB);
    expect(await guardadas(DB)).toBe(0);
    await relojGastos({ ...env, SITIO_DE_PRUEBAS: 'si' } as Env, DB);
    expect(await guardadas(DB)).toBe(1);
    expect(correos).toHaveLength(0);
    const { db, cuenta } = contarFilas(DB);
    await relojGastos(env, db);
    expect(correos).toHaveLength(1);
    expect(correos[0]!.texto).toMatch(/Plan de ejemplo: el pago no pasó/);
    expect(cuenta.escritas).toBeLessThanOrEqual(5);
  });

  it('abrir la pantalla trae a cada proveedor y no escribe en la base', async () => {
    let cuenta = { leidas: 0, escritas: 0 };
    const m = mundo({}, {
      envolver: (d: D1Database) => {
        const c = contarFilas(d);
        cuenta = c.cuenta;
        return c.db;
      },
    } as never);
    const admin = await m.cuenta('admin');
    await m.llamar('GET', '/datos/admin/gastos', undefined, admin.token);
    const antes = cuenta.escritas;
    const r = await m.llamar('GET', '/datos/admin/gastos', undefined, admin.token);
    expect(r.estado).toBe(200);
    expect(r.datos.control.filas.map((f: FilaGasto) => f.id)).toEqual(
      expect.arrayContaining(['meta_ads', 'google_cloud', 'deepseek', 'metricool']),
    );
    expect(cuenta.escritas).toBe(antes);
    expect(await guardadas(m.DB)).toBe(0);
  });

  it('lo leído y las marcas viven solo en la central: no se copian a los estados', () => {
    expect(esConfigGlobal(CLAVE_LECTURAS)).toBe(false);
  });
});

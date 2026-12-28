import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-BITACORA-CORTES (28 dic 2026, correcciones del revisor) — todos los países · Driver Android. La
 * bitácora de verdad con un teléfono de mentira: el disco, la sesión, el puente nativo y la red.
 */
const tel = vi.hoisted(() => ({
  disco: {} as Record<string, string>,
  token: 'llave-de-a' as string | null,
  envios: [] as { token: string; cuerpo: { cortes: unknown[]; sesiones: unknown[] } }[],
  responde: 200,
  /** Lo que contesta el lado nativo. `rompe`: toda llamada lanza, como con un módulo a medias. */
  rompe: false,
  telefono: { exenta: true, restringida: false } as unknown,
  muerte: null as unknown,
  lecturas: 0,
  /** El motor nativo está elegido para este conductor. */
  nativoElegido: false,
}));
const nativo = <T>(dato: () => T): T => {
  if (tel.rompe) throw new Error('el módulo nativo no está');
  return dato();
};
vi.mock('react-native', () => ({ Platform: { OS: 'android', Version: 35 } }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => tel.disco[k] ?? null,
    setItem: async (k: string, v: string) => void (tel.disco[k] = v),
    removeItem: async (k: string) => void delete tel.disco[k],
  },
}));
vi.mock('@tumbite/movil', () => ({
  URL_SERVIDOR: 'https://pruebas.invalid',
  versionApp: () => '0.1.200',
  leerTokenConEstado: async () => ({ token: tel.token, ilegible: false }),
}));
vi.mock('./motorNativo', () => ({
  motorNativoEncendido: () => nativo(() => tel.nativoElegido),
  aparatoNativo: () => nativo(() => ({ marca: 'marca', modelo: 'modelo' })),
  leerTelefonoNativo: () => nativo(() => ((tel.lecturas += 1), tel.telefono)),
  ultimaMuerteNativa: () => nativo(() => tel.muerte),
}));

import {
  LLAVE_LIBRETA,
  TOPE_BITACORA_MS,
  bitacoraConectado,
  bitacoraDesconectado,
  bitacoraDueno,
  bitacoraEnvioBueno,
  bitacoraMotorCaido,
  mandarBitacora,
  olvidarBitacoraEnMemoria,
} from './bitacoraCortes';

type Fila = Record<string, unknown>;
const T0 = Date.UTC(2026, 11, 28, 12);
const MIN = 60_000;
const entra = async (id: string | null, token: string | null) => {
  tel.token = token;
  await bitacoraDueno(id);
};
/** Conectado, un envío bueno y, cinco minutos después, el que cierra un corte. */
async function unCorte() {
  await bitacoraConectado();
  await bitacoraEnvioBueno({ corte: null, conViaje: false });
  vi.setSystemTime(Date.now() + 5 * MIN);
  await bitacoraEnvioBueno({
    corte: { inicio: Date.now() - 5 * MIN, s: 300, origen: 'tarea', causa: null },
    conViaje: false,
  });
}
const enviado = () =>
  tel.envios.flatMap((e) => [...e.cuerpo.cortes, ...e.cuerpo.sesiones]) as Fila[];
const enDisco = () =>
  JSON.parse(tel.disco[LLAVE_LIBRETA] ?? '{}') as {
    pendientes?: { cortes: Fila[]; sesiones: Fila[] };
  };

beforeEach(() => {
  vi.useFakeTimers({ now: T0 });
  tel.disco = {};
  tel.envios = [];
  tel.token = 'llave-de-a';
  tel.responde = 200;
  tel.rompe = false;
  tel.telefono = { exenta: true, restringida: false };
  tel.muerte = null;
  tel.lecturas = 0;
  tel.nativoElegido = false;
  olvidarBitacoraEnMemoria();
  vi.stubGlobal('fetch', async (_url: string, init: { headers: Fila; body: string }) => {
    tel.envios.push({
      token: String(init.headers.authorization),
      cuerpo: JSON.parse(init.body) as (typeof tel.envios)[number]['cuerpo'],
    });
    return { ok: tel.responde === 200, status: tel.responde };
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('C-BITACORA-CORTES · en el mismo teléfono, los cortes de un conductor no salen con otro', () => {
  it('lo pendiente de A no viaja con la sesión de B: se descarta al entrar B', async () => {
    await entra('a', 'llave-de-a');
    await unCorte();
    expect(enDisco().pendientes?.cortes).toHaveLength(1);
    // A cierra sesión sin que la bitácora haya podido salir, y entra B.
    await entra(null, null);
    await entra('b', 'llave-de-b');
    await mandarBitacora();
    expect(tel.envios).toHaveLength(0);
    expect(enDisco().pendientes).toEqual({ cortes: [], sesiones: [] });
  });
  it('aunque nadie haya avisado todavía del cambio de cuenta, con otra sesión no sale nada', async () => {
    await entra('a', 'llave-de-a');
    await unCorte();
    // La sesión del teléfono ya es la de B y la bitácora aún cree que es de A.
    tel.token = 'llave-de-b';
    await mandarBitacora();
    expect(tel.envios).toHaveLength(0);
    // No se perdió: sigue guardado, de A.
    expect(enDisco().pendientes?.cortes).toMatchObject([{ dueno: 'a' }]);
  });
  it('con la sesión de su dueño sí sale, sin el rótulo, y el teléfono lo suelta', async () => {
    await entra('a', 'llave-de-a');
    await unCorte();
    await mandarBitacora();
    expect(tel.envios).toHaveLength(1);
    expect(tel.envios[0]!.token).toBe('Bearer llave-de-a');
    expect(tel.envios[0]!.cuerpo.cortes).toHaveLength(1);
    expect(JSON.stringify(tel.envios[0]!.cuerpo)).not.toContain('dueno');
    expect(enDisco().pendientes?.cortes).toHaveLength(0);
  });
  it('si A cierra sesión y vuelve A, sale lo suyo; sin nadie dentro no sale nada', async () => {
    await entra('a', 'llave-de-a');
    await unCorte();
    await entra(null, null);
    await mandarBitacora();
    expect(tel.envios).toHaveLength(0);
    await entra('a', 'llave-nueva-de-a');
    await mandarBitacora();
    expect(tel.envios.map((e) => e.token)).toEqual(['Bearer llave-nueva-de-a']);
    // El corte y la conexión que quedó abierta al salir.
    expect(tel.envios[0]!.cuerpo).toMatchObject({
      cortes: [{}],
      sesiones: [{ cierre: 'sin_cerrar' }],
    });
  });
  it('lo recuerda aunque Android destruya el motor entre medias', async () => {
    await entra('a', 'llave-de-a');
    await unCorte();
    olvidarBitacoraEnMemoria();
    tel.token = 'llave-de-b';
    await mandarBitacora();
    expect(tel.envios).toHaveLength(0);
  });
  it('la entrada de Driver avisa de quién es cada vez que cambia la cuenta', () => {
    const entrada = readFileSync(join(import.meta.dirname, 'app/index.tsx'), 'utf8');
    expect(entrada).toMatch(
      /const cuenta = usuario\?\.id \?\? null;\s+useEffect\(\(\) => \{\s+if \(!cargando && \(cuenta \|\| !sinConfirmar\)\) void bitacoraDueno\(cuenta\);\s+\}, \[cargando, cuenta, sinConfirmar\]\);/,
    );
  });
});

describe('C-BITACORA-CORTES · de la muerte del proceso no sale texto libre desde JavaScript', () => {
  it('aunque el lado nativo entregue la descripción de Android, viajan solo razón, importancia y hora', async () => {
    tel.muerte = {
      razon: 'low_memory',
      importancia: 125,
      en: T0 - MIN,
      detalle: 'matado por com.otra.app',
      senal: 9,
    };
    await entra('a', 'llave-de-a');
    await unCorte();
    await mandarBitacora();
    const corte = tel.envios[0]!.cuerpo.cortes[0] as Fila;
    expect(corte.muerte).toEqual({ razon: 'low_memory', importancia: 125, en: T0 - MIN });
    expect(JSON.stringify(tel.envios)).not.toContain('com.otra.app');
    expect(tel.disco[LLAVE_LIBRETA]).not.toContain('com.otra.app');
  });
  it('una razón que no es de la lista cerrada sale como «desconocida»', async () => {
    tel.muerte = { razon: 'la cerró com.otra.app', importancia: 100, en: T0 - MIN };
    await entra('a', 'llave-de-a');
    await unCorte();
    await mandarBitacora();
    expect((tel.envios[0]!.cuerpo.cortes[0] as Fila).muerte).toMatchObject({
      razon: 'desconocida',
    });
    expect(JSON.stringify(tel.envios)).not.toContain('com.otra.app');
  });
  it('el único archivo que habla con el módulo también lo descarta', () => {
    const puente = readFileSync(join(import.meta.dirname, 'motorNativo.ts'), 'utf8');
    expect(puente).toContain('return muerteLimpia(RastreoNativo.ultimaMuerte());');
    expect(puente).toContain('return telefonoLimpio(RastreoNativo.telefono());');
    expect(puente).not.toMatch(/detalle:|senal:/);
  });
});

describe('C-BITACORA-CORTES · ¿perdió la exención de batería después de conectarse?', () => {
  it('la exención y la batería restringida quedan al conectarse, en cada corte y al desconectarse', async () => {
    await entra('a', 'llave-de-a');
    await bitacoraConectado();
    await bitacoraEnvioBueno({ corte: null, conViaje: false });
    // Android le quita la exención con Driver ya conectado.
    tel.telefono = { exenta: false, restringida: true };
    vi.setSystemTime(Date.now() + 5 * MIN);
    await bitacoraEnvioBueno({
      corte: { inicio: Date.now() - 5 * MIN, s: 300, origen: 'tarea', causa: null },
      conViaje: false,
    });
    await bitacoraDesconectado();
    await mandarBitacora();
    const [corte, sesion] = enviado();
    expect(sesion!.alConectar).toEqual({ exenta: true, restringida: false });
    expect(corte!.alVolver).toEqual({ exenta: false, restringida: true });
    expect(sesion!.alDesconectar).toEqual({ exenta: false, restringida: true });
  });
  it('volver a decir «conectado» no vuelve a leer el teléfono ni pisa lo del principio', async () => {
    await entra('a', 'llave-de-a');
    await bitacoraConectado();
    expect(tel.lecturas).toBe(1);
    tel.telefono = { exenta: false };
    await bitacoraConectado();
    expect(tel.lecturas).toBe(1);
    await bitacoraDesconectado();
    await mandarBitacora();
    expect(enviado()[0]!.alConectar).toEqual({ exenta: true, restringida: false });
  });
});

describe('C-BITACORA-CORTES · la lectura nativa es opcional', () => {
  it('si el módulo no existe o falla, la bitácora sale con «sin dato» y nunca lanza', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    tel.rompe = true;
    await entra('a', 'llave-de-a');
    await expect(unCorte()).resolves.toBeUndefined();
    await expect(bitacoraDesconectado()).resolves.not.toBeNull();
    await mandarBitacora();
    const [corte, sesion] = enviado();
    expect(corte).toMatchObject({
      alVolver: null,
      antes: null,
      muerte: null,
      marca: '',
      modelo: '',
      motor: 'viejo',
      s: 300,
    });
    expect(sesion).toMatchObject({ alConectar: null, alDesconectar: null, cortes: 1, marca: '' });
  });
  it('lo que el módulo conteste con otra forma no pasa a la fila', async () => {
    tel.telefono = 'no soy un objeto';
    tel.muerte = 'tampoco';
    await entra('a', 'llave-de-a');
    await unCorte();
    await mandarBitacora();
    expect(enviado()[0]).toMatchObject({ alVolver: null, muerte: null });
  });
});

describe('C-BITACORA-CORTES · la bitácora cabe en el trabajo de la tarea de fondo', () => {
  const fondo = readFileSync(join(import.meta.dirname, 'ubicacionFondo.ts'), 'utf8');
  const tope = (nombre: string) => {
    const m = /([0-9_]+);/.exec(fondo.slice(fondo.indexOf(`const ${nombre} = `)));
    expect(fondo, nombre).toContain(`const ${nombre} = `);
    expect(m, nombre).not.toBeNull();
    return Number(m![1]!.replaceAll('_', ''));
  };
  /** Con la app detrás, Android corta cada trabajo de la tarea a los quince segundos. */
  const TRABAJO_DE_ANDROID_MS = 15_000;
  it('el tope para mandarla no sube: el envío lento la deja para el próximo', () => {
    expect(tope('TOPE_PARA_BITACORA_MS')).toBeLessThanOrEqual(6_000);
    expect(tope('TOPE_PARA_BITACORA_MS')).toBeLessThan(tope('TOPE_ENVIO_MS'));
  });
  it('la pregunta previa, el envío que la deja pasar y su propio envío caben juntos, con margen', () => {
    const peor = tope('TOPE_PREGUNTA_MS') + tope('TOPE_PARA_BITACORA_MS') + TOPE_BITACORA_MS;
    expect(peor).toBeLessThan(TRABAJO_DE_ANDROID_MS);
  });
  it('el envío solo la manda si quedó por debajo de ese tope', () => {
    expect(fondo).toContain(
      'if (Date.now() - salioEn < TOPE_PARA_BITACORA_MS) await mandarBitacora();',
    );
  });
});

describe('C-BITACORA-CORTES · el motor anotado es el que de verdad corre', () => {
  /** Un corte de cinco minutos, cerrado ahora. */
  const corte = async () => {
    await bitacoraEnvioBueno({ corte: null, conViaje: false });
    vi.setSystemTime(Date.now() + 5 * MIN);
    await bitacoraEnvioBueno({
      corte: { inicio: Date.now() - 5 * MIN, s: 300, origen: 'tarea', causa: null },
      conViaje: false,
    });
  };
  const motores = () => enviado().map((f) => f.motor);

  it('con el nativo elegido y corriendo, la conexión y sus cortes son del motor nuevo', async () => {
    tel.nativoElegido = true;
    await entra('a', 'llave-de-a');
    await bitacoraConectado();
    await corte();
    await bitacoraDesconectado();
    await mandarBitacora();
    expect(motores()).toEqual(['nuevo', 'nuevo']);
  });

  it('si el nativo no arrancó, lo que sigue se anota con el motor de siempre', async () => {
    tel.nativoElegido = true;
    await entra('a', 'llave-de-a');
    // La conexión se abrió antes de saber que el nativo no arrancaba.
    await bitacoraConectado();
    await bitacoraMotorCaido(true);
    await corte();
    await bitacoraDesconectado();
    await mandarBitacora();
    const filas = enviado();
    const cortes = tel.envios.flatMap((e) => e.cuerpo.cortes) as Fila[];
    const sesiones = tel.envios.flatMap((e) => e.cuerpo.sesiones) as Fila[];
    expect(filas).toHaveLength(3);
    // El corte, y la conexión en la que cayó, son del motor que corría.
    expect(cortes.map((c) => c.motor)).toEqual(['viejo']);
    expect(sesiones.map((x) => [x.motor, x.cierre])).toEqual([
      ['nuevo', 'sin_cerrar'],
      ['viejo', 'desconectado'],
    ]);
  });

  it('si cayó antes de abrirse la conexión, hay una sola y es del motor de siempre', async () => {
    tel.nativoElegido = true;
    await entra('a', 'llave-de-a');
    await bitacoraMotorCaido(true);
    await bitacoraConectado();
    await bitacoraDesconectado();
    await mandarBitacora();
    expect(motores()).toEqual(['viejo']);
  });

  it('en la conexión siguiente se vuelve a intentar: si arranca, vuelve a ser el nuevo', async () => {
    tel.nativoElegido = true;
    await entra('a', 'llave-de-a');
    await bitacoraMotorCaido(true);
    await bitacoraConectado();
    await bitacoraDesconectado();
    await bitacoraMotorCaido(false);
    await bitacoraConectado();
    await bitacoraDesconectado();
    await mandarBitacora();
    expect(motores()).toEqual(['viejo', 'nuevo']);
  });

  it('el motor de siempre avisa a la bitácora cuando cae y cuando hay conexión nueva', () => {
    const fondo = readFileSync(join(__dirname, 'ubicacionFondo.ts'), 'utf8');
    expect(fondo).toMatch(/nativoNoArranco = true;[\s\S]{0,200}?bitacoraMotorCaido\(true\)/);
    expect(fondo).toMatch(/nativoNoArranco = false;\s+void bitacoraMotorCaido\(false\)/);
  });
});

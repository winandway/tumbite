import { describe, expect, it } from 'vitest';
import {
  CAUSAS_BITACORA,
  GUARDAR_LIBRETA_CADA_MS,
  GUARDAR_SIEMPRE_TRAS_MS,
  MAX_CORTES_PENDIENTES,
  SESION_ABANDONADA_MS,
  anotarEnvioBueno,
  anotarFallo,
  anotarLectura,
  asegurarSesion,
  causaConTelefono,
  cerrarSesion,
  claseDeFallo,
  conDueno,
  huellaDeSesion,
  muerteLimpia,
  paraMandar,
  telefonoLimpio,
  hayPendientes,
  libretaDe,
  libretaNueva,
  quitarEnviados,
  tocaGuardarLibreta,
  tocaLeerTelefono,
  type Libreta,
} from './bitacoraCortes';

/**
 * C-BITACORA-CORTES — todos los países · Driver Android. La cuenta de lo que pasó entre dos envíos
 * buenos: lo que permite decir, a distancia, si en un corte «no llegaban lecturas» o «llegaban y no
 * salían», y cuántos cortes hay por cada cien horas de conexión.
 */
const T0 = Date.parse('2026-12-28T12:00:00Z');
const MIN = 60_000;
const FICHA = { marca: 'marca', modelo: 'modelo', android: '34', version: '0.1.0' };
const conectado = (l: Libreta = libretaNueva(), en = T0) =>
  asegurarSesion(l, { ahora: en, id: 's1', motor: 'viejo', ficha: FICHA });
const envio = (
  l: Libreta,
  en: number,
  corte: Parameters<typeof anotarEnvioBueno>[1]['corte'] = null,
) =>
  anotarEnvioBueno(l, {
    ahora: en,
    corte,
    conViaje: false,
    telefono: null,
    muerte: null,
    ficha: FICHA,
  });
const corteDe = (inicio: number, fin: number) => ({
  id: 'c1',
  inicio,
  s: Math.round((fin - inicio) / 1000),
  origen: 'tarea' as const,
  causa: null,
});

describe('C-BITACORA-CORTES · de qué clase fue el fallo de un envío', () => {
  it('separa sin red, tiempo agotado, 5xx, 429 y lo que el servidor descartó', () => {
    expect(claseDeFallo({ error: new TypeError('Network request failed') })).toBe('sinRed');
    expect(claseDeFallo({ error: new Error('sin respuesta a tiempo') })).toBe('tiempoAgotado');
    expect(claseDeFallo({ error: new Error('Aborted') })).toBe('tiempoAgotado');
    expect(claseDeFallo({ estado: 503 })).toBe('error5xx');
    expect(claseDeFallo({ estado: 429 })).toBe('error429');
    expect(claseDeFallo({ estado: 400 })).toBe('descartado4xx');
    expect(claseDeFallo({ estado: 413 })).toBe('descartado4xx');
  });

  it('una respuesta buena, la sesión terminada y el viaje perdido no son fallos de envío', () => {
    expect(claseDeFallo({ estado: 200 })).toBeNull();
    expect(claseDeFallo({ estado: 401 })).toBeNull();
    expect(claseDeFallo({ estado: 409 })).toBeNull();
  });
});

describe('C-BITACORA-CORTES · la fila del corte dice qué pasó en el tramo', () => {
  it('«llegaban lecturas y no salían»: las lecturas y los fallos por clase del tramo, sin la lectura que lo cerró', () => {
    let l = envio(conectado(), T0);
    for (let i = 1; i <= 4; i++) {
      l = anotarLectura(l, T0 + i * MIN);
      l = anotarFallo(l, i === 4 ? 'tiempoAgotado' : 'sinRed');
    }
    l = anotarLectura(l, T0 + 5 * MIN);
    l = envio(l, T0 + 5 * MIN, corteDe(T0, T0 + 5 * MIN));
    const [fila] = l.pendientes.cortes;
    expect(fila).toMatchObject({
      id: 'c1',
      sesionId: 's1',
      inicio: T0,
      fin: T0 + 5 * MIN,
      s: 300,
      motor: 'viejo',
      conViaje: false,
      ultimaLecturaEn: T0 + 4 * MIN,
      marca: 'marca',
    });
    expect(fila!.tramo).toMatchObject({
      lecturas: 4,
      sinRed: 3,
      tiempoAgotado: 1,
      enviosBuenos: 0,
    });
  });

  it('«no llegaban lecturas»: el tramo queda en cero y sin hora de última lectura', () => {
    let l = envio(conectado(), T0);
    l = anotarLectura(l, T0 + 6 * MIN);
    l = envio(l, T0 + 6 * MIN, corteDe(T0, T0 + 6 * MIN));
    const [fila] = l.pendientes.cortes;
    expect(fila!.tramo.lecturas).toBe(0);
    expect(fila!.ultimaLecturaEn).toBeNull();
  });

  it('un lote de varias lecturas juntas cuenta entero, y el lote que cierra el corte no cuenta', () => {
    let l = envio(conectado(), T0);
    l = anotarFallo(anotarLectura(l, T0 + MIN, 3), 'sinRed');
    l = anotarLectura(l, T0 + 4 * MIN, 5);
    l = envio(l, T0 + 4 * MIN, corteDe(T0, T0 + 4 * MIN));
    expect(l.pendientes.cortes[0]!.tramo.lecturas).toBe(3);
    expect(l.sesion!.total.lecturas).toBe(8);
  });

  it('un envío bueno deja el tramo en cero: el corte siguiente no hereda la cuenta', () => {
    let l = envio(conectado(), T0);
    l = anotarFallo(anotarLectura(l, T0 + MIN), 'error5xx');
    l = envio(l, T0 + 2 * MIN);
    expect(l.tramo).toMatchObject({ lecturas: 0, error5xx: 0 });
    expect(l.pendientes.cortes).toHaveLength(0);
    expect(l.sesion!.total).toMatchObject({ lecturas: 1, error5xx: 1, enviosBuenos: 2 });
  });

  it('el estado del teléfono «antes» solo vale si se leyó antes de empezar el corte', () => {
    const tel = { pantalla: false, bateria: 40 };
    let l = anotarEnvioBueno(conectado(), {
      ahora: T0,
      corte: null,
      conViaje: true,
      telefono: tel,
      muerte: null,
      ficha: FICHA,
    });
    l = anotarEnvioBueno(l, {
      ahora: T0 + 5 * MIN,
      corte: corteDe(T0, T0 + 5 * MIN),
      conViaje: true,
      telefono: { pantalla: true, bateria: 35 },
      muerte: { razon: 'low_memory', importancia: 125, en: T0 + MIN },
      ficha: FICHA,
    });
    const [fila] = l.pendientes.cortes;
    expect(fila!.antes).toEqual(tel);
    expect(fila!.alVolver).toEqual({ pantalla: true, bateria: 35 });
    expect(fila!.muerte).toMatchObject({ razon: 'low_memory', importancia: 125 });
    expect(fila!.conViaje).toBe(true);
    // El corte siguiente empieza donde terminó este: lo leído al volver es su «antes».
    l = envio(l, T0 + 10 * MIN, { ...corteDe(T0 + 5 * MIN, T0 + 10 * MIN), id: 'c2' });
    expect(l.pendientes.cortes[1]!.antes).toEqual({ pantalla: true, bateria: 35 });
  });

  it('nunca guarda más cortes sin mandar que el tope: se suelta lo más viejo', () => {
    let l = envio(conectado(), T0);
    for (let i = 1; i <= MAX_CORTES_PENDIENTES + 5; i++)
      l = envio(l, T0 + i * 5 * MIN, {
        ...corteDe(T0 + (i - 1) * 5 * MIN, T0 + i * 5 * MIN),
        id: `c${i}`,
      });
    expect(l.pendientes.cortes).toHaveLength(MAX_CORTES_PENDIENTES);
    expect(l.pendientes.cortes[0]!.id).toBe('c6');
    expect(l.sesion!.cortes).toBe(MAX_CORTES_PENDIENTES + 5);
  });
});

describe('C-BITACORA-CORTES · primer plano quitado por el sistema', () => {
  const vivoSinPrimerPlano = { servicio: true, primerPlano: false, restringida: true };
  const sano = { servicio: true, primerPlano: true };

  it('el servicio seguía vivo pero Android le había quitado el primer plano: esa es la causa', () => {
    expect(causaConTelefono(null, vivoSinPrimerPlano, null)).toBe('primer_plano_quitado');
    expect(causaConTelefono('internet', vivoSinPrimerPlano, null)).toBe('primer_plano_quitado');
    // También si ya estaba sin primer plano en el último envío bueno, antes de cortarse.
    expect(causaConTelefono('conductor', sano, vivoSinPrimerPlano)).toBe('primer_plano_quitado');
  });

  it('con el servicio en primer plano, sin servicio o sin poder leerlo, la causa no cambia', () => {
    expect(causaConTelefono('internet', sano, sano)).toBe('internet');
    expect(causaConTelefono(null, { servicio: false }, null)).toBeNull();
    expect(causaConTelefono('aviso', null, null)).toBe('aviso');
    expect(causaConTelefono(null, { pantalla: true }, null)).toBeNull();
  });

  it('una causa más concreta del propio teléfono (GPS, permiso, aproximada, batería restringida) gana', () => {
    for (const c of ['gps', 'permiso', 'aproximada', 'bateria', 'mientras_se_usa'] as const)
      expect(causaConTelefono(c, vivoSinPrimerPlano, vivoSinPrimerPlano)).toBe(c);
  });

  it('la fila del corte sale con esa causa y con el primer plano real al cortarse y al volver', () => {
    let l = anotarEnvioBueno(conectado(), {
      ahora: T0,
      corte: null,
      conViaje: false,
      telefono: sano,
      muerte: null,
      ficha: FICHA,
    });
    l = anotarEnvioBueno(l, {
      ahora: T0 + 8 * MIN,
      corte: { ...corteDe(T0, T0 + 8 * MIN), causa: 'conductor' },
      conViaje: false,
      telefono: vivoSinPrimerPlano,
      muerte: null,
      ficha: FICHA,
    });
    expect(l.pendientes.cortes[0]).toMatchObject({
      causa: 'primer_plano_quitado',
      antes: { primerPlano: true },
      alVolver: { primerPlano: false, restringida: true },
    });
    expect(CAUSAS_BITACORA).toContain('primer_plano_quitado');
    expect(CAUSAS_BITACORA).toContain('bateria');
    expect(new Set(CAUSAS_BITACORA).size).toBe(CAUSAS_BITACORA.length);
  });
});

describe('C-BITACORA-CORTES · las horas de conectarse y desconectarse', () => {
  it('desconectarse cierra la sesión con sus horas, sus totales y sus cortes, y deja la cuenta en cero', () => {
    let l = envio(conectado(), T0 + MIN);
    l = anotarFallo(anotarLectura(l, T0 + 2 * MIN), 'sinRed');
    l = envio(l, T0 + 6 * MIN, corteDe(T0 + MIN, T0 + 6 * MIN));
    l = cerrarSesion(l, { ahora: T0 + 60 * MIN, cierre: 'desconectado', ficha: FICHA });
    expect(l.sesion).toBeNull();
    expect(l.ultimoEnvioEn).toBeNull();
    expect(l.pendientes.sesiones).toEqual([
      expect.objectContaining({
        id: 's1',
        conectadoEn: T0,
        desconectadoEn: T0 + 60 * MIN,
        ultimaActividadEn: T0 + 6 * MIN,
        cierre: 'desconectado',
        motor: 'viejo',
        cortes: 1,
        total: expect.objectContaining({ lecturas: 1, sinRed: 1, enviosBuenos: 2 }),
      }),
    ]);
  });

  it('reabrir la app o renacer el proceso NO abre otra sesión: es la misma conexión', () => {
    const l = envio(conectado(), T0 + MIN);
    const otraVez = asegurarSesion(l, {
      ahora: T0 + 30 * MIN,
      id: 's2',
      motor: 'viejo',
      ficha: FICHA,
    });
    expect(otraVez).toBe(l);
  });

  it('una sesión sin actividad por más de un día se cierra «sin cerrar», con su última actividad, y empieza otra', () => {
    const l = envio(conectado(), T0 + MIN);
    const despues = T0 + MIN + SESION_ABANDONADA_MS + 1;
    const otra = asegurarSesion(l, { ahora: despues, id: 's2', motor: 'viejo', ficha: FICHA });
    expect(otra.sesion).toMatchObject({ id: 's2', desde: despues });
    expect(otra.pendientes.sesiones[0]).toMatchObject({
      id: 's1',
      cierre: 'sin_cerrar',
      desconectadoEn: null,
      ultimaActividadEn: T0 + MIN,
    });
  });

  it('desconectarse sin sesión abierta no inventa una fila', () => {
    const l = cerrarSesion(libretaNueva(), { ahora: T0, cierre: 'desconectado', ficha: FICHA });
    expect(hayPendientes(l)).toBe(false);
  });
});

describe('C-BITACORA-CORTES · el disco se cuida: no se escribe por cada lectura si todo va bien', () => {
  const base = { ...envio(conectado(), T0), guardadaEn: T0 };

  it('otra lectura sin novedad no se guarda hasta pasados 90 segundos', () => {
    const l = anotarLectura(base, T0 + 15_000);
    expect(tocaGuardarLibreta(base, l, T0 + 15_000)).toBe(false);
    expect(tocaGuardarLibreta(base, l, T0 + GUARDAR_LIBRETA_CADA_MS)).toBe(true);
  });

  it('sin ningún cambio no se guarda nunca', () => {
    expect(tocaGuardarLibreta(base, base, T0 + 10 * GUARDAR_LIBRETA_CADA_MS)).toBe(false);
  });

  it('un fallo, un corte, una sesión o algo pendiente se guardan enseguida', () => {
    expect(tocaGuardarLibreta(base, anotarFallo(base, 'sinRed'), T0 + 1000)).toBe(true);
    const conCorte = envio(base, T0 + 4 * MIN, corteDe(T0, T0 + 4 * MIN));
    expect(tocaGuardarLibreta(base, conCorte, T0 + 4 * MIN)).toBe(true);
    const cerrada = cerrarSesion(base, { ahora: T0 + 1000, cierre: 'desconectado', ficha: FICHA });
    expect(tocaGuardarLibreta(base, cerrada, T0 + 1000)).toBe(true);
  });

  it('pasados dos minutos y medio sin un envío bueno, cada lote de lecturas se guarda: es lo que explica el corte', () => {
    const reciente = { ...base, guardadaEn: T0 + GUARDAR_SIEMPRE_TRAS_MS };
    const l = anotarLectura(reciente, T0 + GUARDAR_SIEMPRE_TRAS_MS + 1000);
    expect(tocaGuardarLibreta(reciente, l, T0 + GUARDAR_SIEMPRE_TRAS_MS + 1000)).toBe(true);
  });

  it('lo que el servidor ya recibió sale de lo pendiente', () => {
    let l = envio(base, T0 + 4 * MIN, corteDe(T0, T0 + 4 * MIN));
    l = cerrarSesion(l, { ahora: T0 + 5 * MIN, cierre: 'desconectado', ficha: FICHA });
    expect(hayPendientes(l)).toBe(true);
    expect(hayPendientes(quitarEnviados(l, ['c1', 's1']))).toBe(false);
  });

  it('una libreta rota o de otra versión en el disco se toma como nueva, sin lanzar', () => {
    expect(libretaDe('{roto')).toEqual(libretaNueva());
    expect(libretaDe(JSON.stringify({ v: 9 }))).toEqual(libretaNueva());
    expect(libretaDe(null)).toEqual(libretaNueva());
    const l = envio(conectado(), T0);
    expect(libretaDe(JSON.stringify(l))).toEqual(l);
  });

  it('el estado del teléfono se lee al cerrar un corte y, si no, como mucho cada dos minutos', () => {
    const conTel = { ...base, telefonoAlEnvio: {}, telefonoAlEnvioEn: T0 };
    expect(tocaLeerTelefono(base, T0, false)).toBe(true);
    expect(tocaLeerTelefono(conTel, T0 + 60_000, false)).toBe(false);
    expect(tocaLeerTelefono(conTel, T0 + 60_000, true)).toBe(true);
    expect(tocaLeerTelefono(conTel, T0 + 120_000, false)).toBe(true);
  });
});

/**
 * Correcciones del revisor (28 dic 2026). En un teléfono que usan dos conductores, lo pendiente de uno
 * salía con la sesión del siguiente: el servidor lo guardaba con el id equivocado.
 */
describe('C-BITACORA-CORTES · lo pendiente tiene dueño y solo sale con su sesión', () => {
  const HUELLA_A = huellaDeSesion('llave-de-a');
  const HUELLA_B = huellaDeSesion('llave-de-b');
  const entra = (l: Libreta, dueno: string | null, huella: string | null, ahora = T0) =>
    conDueno(l, { dueno, huella, ahora, ficha: FICHA });
  /** El conductor A se conecta, tiene un corte y se desconecta: una fila de cada clase, pendientes. */
  const conLoDeA = () => {
    let l = conectado(entra(libretaNueva(), 'a', HUELLA_A));
    l = envio(l, T0 + MIN);
    l = envio(l, T0 + 6 * MIN, corteDe(T0 + MIN, T0 + 6 * MIN));
    return cerrarSesion(l, { ahora: T0 + 7 * MIN, cierre: 'desconectado', ficha: FICHA });
  };
  it('cada fila lleva el id de quien estaba dentro', () => {
    const l = conLoDeA();
    expect(l.pendientes.cortes.map((c) => c.dueno)).toEqual(['a']);
    expect(l.pendientes.sesiones.map((x) => x.dueno)).toEqual(['a']);
  });
  it('con la sesión de su dueño sale, y el rótulo se queda en el teléfono', () => {
    const { cortes, sesiones } = paraMandar(conLoDeA(), HUELLA_A);
    expect(cortes).toHaveLength(1);
    expect(sesiones).toHaveLength(1);
    expect(JSON.stringify({ cortes, sesiones })).not.toContain('dueno');
  });
  it('con otra sesión dentro no sale nada, aunque nadie haya avisado todavía del cambio', () => {
    expect(paraMandar(conLoDeA(), HUELLA_B)).toEqual({ cortes: [], sesiones: [] });
    expect(paraMandar(conLoDeA(), null)).toEqual({ cortes: [], sesiones: [] });
  });
  it('al entrar otra cuenta, lo ajeno se descarta', () => {
    const l = entra(conLoDeA(), 'b', HUELLA_B);
    expect(l.dueno).toBe('b');
    expect(hayPendientes(l)).toBe(false);
    expect(paraMandar(l, HUELLA_B)).toEqual({ cortes: [], sesiones: [] });
  });
  it('al cerrar sesión no sale nada; si vuelve su dueño, sale lo suyo', () => {
    const fuera = entra(conLoDeA(), null, null);
    expect(paraMandar(fuera, HUELLA_A)).toEqual({ cortes: [], sesiones: [] });
    expect(hayPendientes(fuera)).toBe(true);
    const vuelve = entra(fuera, 'a', huellaDeSesion('llave-nueva-de-a'));
    expect(paraMandar(vuelve, huellaDeSesion('llave-nueva-de-a')).cortes).toHaveLength(1);
    // Y si quien entra es otro, no.
    expect(hayPendientes(entra(fuera, 'b', HUELLA_B))).toBe(false);
  });
  it('la conexión que quedó abierta se cierra con el nombre de su dueño, no con el del que entra', () => {
    const abierta = envio(conectado(entra(libretaNueva(), 'a', HUELLA_A)), T0 + MIN);
    const fuera = entra(abierta, null, null, T0 + 2 * MIN);
    expect(fuera.sesion).toBeNull();
    expect(fuera.pendientes.sesiones).toMatchObject([{ dueno: 'a', cierre: 'sin_cerrar' }]);
    expect(hayPendientes(entra(abierta, 'b', HUELLA_B, T0 + 2 * MIN))).toBe(false);
  });
  it('una fila sin rótulo (de antes de saber de quién es) nunca sale', () => {
    const sinDueno = cerrarSesion(conectado(), {
      ahora: T0 + MIN,
      cierre: 'desconectado',
      ficha: FICHA,
    });
    expect(sinDueno.pendientes.sesiones[0]!.dueno).toBeNull();
    expect(paraMandar(sinDueno, HUELLA_A).sesiones).toHaveLength(0);
    expect(hayPendientes(entra(sinDueno, 'a', HUELLA_A))).toBe(false);
  });
  it('la misma cuenta con sesión nueva conserva lo suyo, y el cambio de dueño llega al disco', () => {
    const l = conLoDeA();
    const otraLlave = entra(l, 'a', HUELLA_B);
    expect(paraMandar(otraLlave, HUELLA_B).cortes).toHaveLength(1);
    expect(tocaGuardarLibreta(l, otraLlave, T0)).toBe(true);
    expect(tocaGuardarLibreta(l, entra(l, null, null), T0)).toBe(true);
    // Aunque la llave no se haya podido leer: saber de quién es no puede esperar al próximo guardado.
    const recien = { ...libretaNueva(), guardadaEn: T0 };
    expect(tocaGuardarLibreta(recien, entra(recien, 'a', null), T0)).toBe(true);
    // Si la llave no se pudo leer, no se borra la huella que había.
    expect(entra(l, 'a', null)).toBe(l);
  });
  it('una fila de otro que se haya quedado en la libreta tampoco sale', () => {
    const l = conLoDeA();
    const mezclada: Libreta = {
      ...l,
      pendientes: {
        cortes: [{ ...l.pendientes.cortes[0]!, id: 'ajeno', dueno: 'b' }, ...l.pendientes.cortes],
        sesiones: [{ ...l.pendientes.sesiones[0]!, id: 'sin-rotulo', dueno: null }],
      },
    };
    const sale = paraMandar(mezclada, HUELLA_A);
    expect(sale.cortes.map((c) => c.id)).toEqual(['c1']);
    expect(sale.sesiones).toEqual([]);
  });
  it('la huella no es la llave ni la contiene', () => {
    expect(HUELLA_A).not.toBe(HUELLA_B);
    expect(HUELLA_A.length).toBeLessThan(8);
    expect('llave-de-a').not.toContain(HUELLA_A);
  });
});

describe('C-BITACORA-CORTES · de la muerte del proceso no sale texto libre', () => {
  it('solo razón de lista cerrada, importancia y hora, aunque el lado nativo mande más', () => {
    const limpia = muerteLimpia({
      razon: 'low_memory',
      importancia: 125,
      en: T0 + 0.4,
      detalle: 'matado por com.otra.app',
      senal: 9,
    });
    expect(limpia).toEqual({ razon: 'low_memory', importancia: 125, en: T0 });
  });
  it('una razón que no está en la lista queda «desconocida»: nunca viaja el texto', () => {
    expect(muerteLimpia({ razon: 'desconocida_99', importancia: 1, en: T0 })?.razon).toBe(
      'desconocida',
    );
    expect(muerteLimpia({ razon: 'la app com.otra.app la cerró', importancia: 1, en: T0 })).toEqual(
      { razon: 'desconocida', importancia: 1, en: T0 },
    );
  });
  it('sin razón, sin hora o con algo que no es un objeto, es «sin dato»', () => {
    for (const x of [null, undefined, 'texto', 7, {}, { razon: 'crash' }, { razon: 5, en: T0 }])
      expect(muerteLimpia(x)).toBeNull();
  });
});

describe('C-BITACORA-CORTES · del teléfono solo sale lo que la bitácora conoce', () => {
  it('cada dato con su tipo; lo raro falta y lo que no se conoce no pasa', () => {
    expect(
      telefonoLimpio({
        exenta: true,
        restringida: false,
        pantalla: 'sí',
        red: 'wifi',
        bateria: 81.6,
        grupoUso: 500,
        apps: ['com.otra.app'],
      }),
    ).toEqual({ exenta: true, restringida: false, red: 'wifi', bateria: 82 });
    expect(telefonoLimpio({ red: 'satélite' })).toEqual({});
    // C-MODO-DESPIERTO: el grupo del experimento viaja; una palabra que no es suya, no.
    expect(telefonoLimpio({ prueba: 'control' })).toEqual({ prueba: 'control' });
    expect(telefonoLimpio({ prueba: 'x' })).toEqual({});
    // C-BURBUJA-DRIVER: igual.
    expect(telefonoLimpio({ burbuja: 'sin_permiso' })).toEqual({ burbuja: 'sin_permiso' });
    expect(telefonoLimpio({ burbuja: true })).toEqual({});
  });
  it('sin objeto es «sin dato», y nunca lanza', () => {
    for (const x of [null, undefined, 'x', 3, true]) expect(telefonoLimpio(x)).toBeNull();
  });
});

describe('C-BITACORA-CORTES · ¿perdió la exención de batería después de conectarse?', () => {
  it('la conexión guarda el teléfono al conectarse y al desconectarse, y cada corte el suyo', () => {
    let l = asegurarSesion(libretaNueva(), {
      ahora: T0,
      id: 's1',
      motor: 'viejo',
      ficha: FICHA,
      telefono: { exenta: true, restringida: false },
    });
    l = envio(l, T0 + MIN);
    l = anotarEnvioBueno(l, {
      ahora: T0 + 9 * MIN,
      corte: corteDe(T0 + MIN, T0 + 9 * MIN),
      conViaje: false,
      telefono: { exenta: false, restringida: true },
      muerte: null,
      ficha: FICHA,
    });
    l = cerrarSesion(l, {
      ahora: T0 + 10 * MIN,
      cierre: 'desconectado',
      ficha: FICHA,
      telefono: { exenta: false, restringida: true },
    });
    const sesion = l.pendientes.sesiones[0]!;
    const corte = l.pendientes.cortes[0]!;
    expect(sesion.alConectar).toEqual({ exenta: true, restringida: false });
    expect(corte.alVolver).toEqual({ exenta: false, restringida: true });
    expect(sesion.alDesconectar).toEqual({ exenta: false, restringida: true });
    // La respuesta: la tenía al conectarse y en el corte ya no.
    expect(sesion.alConectar?.exenta === true && corte.alVolver?.exenta === false).toBe(true);
  });
  it('la conexión que sigue no pisa lo que se leyó al conectarse', () => {
    const l = asegurarSesion(libretaNueva(), {
      ahora: T0,
      id: 's1',
      motor: 'viejo',
      ficha: FICHA,
      telefono: { exenta: true },
    });
    const sigue = asegurarSesion(l, {
      ahora: T0 + MIN,
      id: 's2',
      motor: 'viejo',
      ficha: FICHA,
      telefono: { exenta: false },
    });
    expect(sigue.sesion).toMatchObject({ id: 's1', alConectar: { exenta: true } });
  });
  it('sin poder leer el teléfono queda «sin dato», y una conexión que no se cerró no inventa el final', () => {
    const l = cerrarSesion(conectado(), { ahora: T0 + MIN, cierre: 'desconectado', ficha: FICHA });
    expect(l.pendientes.sesiones[0]).toMatchObject({ alConectar: null, alDesconectar: null });
    const abandonada = cerrarSesion(conectado(), {
      ahora: T0 + MIN,
      cierre: 'sin_cerrar',
      ficha: FICHA,
      telefono: { exenta: true },
    });
    expect(abandonada.pendientes.sesiones[0]!.alDesconectar).toBeNull();
  });
});

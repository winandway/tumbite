import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CADA_MS_CALIENTE,
  CLASE_DE_RUTA,
  _probarEscudo,
  anotarSaturacion,
  contarSaturacion,
  esDriverSinPreguntaCorta,
  resumenSaturaciones,
} from './escudoBase';
import { _forzarSesionEnMemoria } from './sesion';
import { mundo } from './pruebas/ayuda';
import { contadorDeLlamadas, type Llamada } from './pruebas/llamadas';
import { ORIGEN_CCS, abrirCaracas, conductorListoEn } from './pruebas/motoVe';

/**
 * C-ESCUDO-BASE (18 dic 2026, plan de arquitectura V4 aprobado por Richard, etapa 0) — todos los países
 * · servidor. Proteger el servicio ANTES de que la carga llegue a D1, también para las versiones de
 * Driver ya instaladas.
 */
let ahora = 1_000_000;
afterEach(() => {
  vi.unstubAllGlobals();
  _probarEscudo({ enfriar: true, encender: false, reloj: () => Date.now() });
  _forzarSesionEnMemoria(null);
});

const escribe = (l: Llamada[]) =>
  l.flatMap((x) => x.sentencias).filter((s) => /^\s*(insert|update|delete|replace)/i.test(s.sql));

async function escenario() {
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
  ahora = 1_000_000;
  _probarEscudo({ enfriar: true, encender: true, reloj: () => ahora });
  _forzarSesionEnMemoria(true);
  let contador!: ReturnType<typeof contadorDeLlamadas>;
  const m = mundo(
    {},
    { host: 'staging.tumbite.com', envolver: (db) => (contador = contadorDeLlamadas(db)).db },
  );
  await m.llamar('GET', '/datos/version');
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.hacerDueno(admin.id);
  const cliente = await m.cuenta('cliente', 'Pasajero Caracas');
  const e = { m, admin, cliente } as never;
  await abrirCaracas(e);
  const { rep } = await conductorListoEn(e, {
    zonaId: CCS.id,
    origen: ORIGEN_CCS,
    saldo: 2000,
    nombre: 'Conductor Escudo',
  });
  const otro = await conductorListoEn(e, {
    zonaId: CCS.id,
    origen: ORIGEN_CCS,
    saldo: 2000,
    nombre: 'Otro Conductor',
  });
  return { m, rep, otro: otro.rep, contador };
}

describe('C-ESCUDO-BASE · lo que Driver lee y no cambia en segundos no toca la base', () => {
  it('la segunda lectura dentro de su tiempo no hace NINGUNA llamada; otra persona nunca recibe la copia', async () => {
    const { m, rep, otro, contador } = await escenario();
    const ruta = '/datos/conductor/fundador';
    const primera = await contador.medir(() => m.llamar('GET', ruta, undefined, rep.token));
    expect(primera.r.estado).toBe(200);
    expect(primera.llamadas.length).toBeGreaterThan(0);
    const segunda = await contador.medir(() => m.llamar('GET', ruta, undefined, rep.token));
    expect(segunda.r.estado).toBe(200);
    expect(segunda.r.res.headers.get('x-memoria')).toBe('si');
    expect(segunda.r.datos).toEqual(primera.r.datos);
    expect(segunda.llamadas).toHaveLength(0);
    // Otro conductor: su propia lectura (la clave lleva la huella de la sesión).
    const ajena = await contador.medir(() => m.llamar('GET', ruta, undefined, otro.token));
    expect(ajena.r.res.headers.get('x-memoria')).toBeNull();
    expect(ajena.llamadas.length).toBeGreaterThan(0);
    // Vencida la copia (perfil: 1 minuto), se vuelve a leer.
    ahora += 60_001;
    const vencida = await contador.medir(() => m.llamar('GET', ruta, undefined, rep.token));
    expect(vencida.r.res.headers.get('x-memoria')).toBeNull();
  }, 120_000);

  it('una escritura de la persona borra su copia: lo que acaba de hacer se ve en el acto', async () => {
    const { m, rep, contador } = await escenario();
    const ruta = '/datos/repartidor/avisos';
    await m.llamar('GET', ruta, undefined, rep.token);
    expect((await m.llamar('GET', ruta, undefined, rep.token)).res.headers.get('x-memoria')).toBe(
      'si',
    );
    await m.llamar('POST', '/datos/campana/visto', {}, rep.token);
    const despues = await contador.medir(() => m.llamar('GET', ruta, undefined, rep.token));
    expect(despues.r.res.headers.get('x-memoria')).toBeNull();
    expect(despues.llamadas.length).toBeGreaterThan(0);
  }, 120_000);

  it('el saldo con la base tranquila sale siempre fresco: la recarga del Gerente se ve en el acto', async () => {
    const { m, rep } = await escenario();
    const ruta = '/datos/repartidor/saldo-prepago';
    expect(CLASE_DE_RUTA.get(ruta)).toBe('resumen');
    await m.llamar('GET', ruta, undefined, rep.token);
    const otra = await m.llamar('GET', ruta, undefined, rep.token);
    expect(otra.res.headers.get('x-memoria')).toBeNull();
  }, 120_000);

  it('el perfil nunca sale de la memoria: el correo confirmado desde el enlace se ve en el acto', async () => {
    const { m, rep } = await escenario();
    const ruta = '/datos/cuentas/perfil';
    expect(CLASE_DE_RUTA.has(ruta)).toBe(false);
    await m.llamar('GET', ruta, undefined, rep.token);
    // La confirmación llega por el enlace del correo, sin la sesión de quien espera en la app.
    await m.DB.prepare("UPDATE usuarios SET nombre = 'Conductor Confirmado' WHERE id = ?")
      .bind(rep.id)
      .run();
    const r = await m.llamar('GET', ruta, undefined, rep.token);
    expect(r.res.headers.get('x-memoria')).toBeNull();
    expect(JSON.stringify(r.datos)).toContain('Conductor Confirmado');
  }, 120_000);

  it('lo que decide viajes, ofertas y dinero nunca sale de la memoria', async () => {
    const { m, rep } = await escenario();
    for (const ruta of [
      '/datos/repartidor/estado',
      '/datos/repartidor/ofertas',
      '/datos/conductor/operaciones/actual',
      '/datos/conductor/operaciones/ofertas',
      '/datos/billetera',
      '/datos/conductor/panel-servicios',
      '/datos/v1/flex/conductor/rutas',
    ]) {
      expect(CLASE_DE_RUTA.has(ruta)).toBe(false);
      await m.llamar('GET', ruta, undefined, rep.token);
      expect((await m.llamar('GET', ruta, undefined, rep.token)).res.headers.get('x-memoria')).toBe(
        null,
      );
    }
  }, 120_000);
});

describe('C-ESCUDO-BASE · con la base saturada', () => {
  it('lo secundario espera sin tocar la base (503 con Retry-After) y el resumen sirve su última copia', async () => {
    const { m, rep, contador } = await escenario();
    await m.llamar('GET', '/datos/repartidor/saldo-prepago', undefined, rep.token);
    ahora += 16_000; // la copia del resumen (15 s) ya venció
    anotarSaturacion();
    const secundaria = await contador.medir(() =>
      m.llamar('GET', '/datos/repartidor/clientes', undefined, rep.token),
    );
    expect(secundaria.r.estado).toBe(503);
    expect(secundaria.r.datos.codigo).toBe('base_ocupada');
    expect(Number(secundaria.r.res.headers.get('retry-after'))).toBeGreaterThanOrEqual(10);
    expect(secundaria.llamadas).toHaveLength(0);
    const saldo = await contador.medir(() =>
      m.llamar('GET', '/datos/repartidor/saldo-prepago', undefined, rep.token),
    );
    expect(saldo.r.estado).toBe(200);
    expect(saldo.r.res.headers.get('x-memoria')).toBe('vieja');
    expect(saldo.llamadas).toHaveLength(0);
    // Enfriada (20 s sin saturaciones), todo vuelve a leer como siempre.
    ahora += 21_000;
    expect((await m.llamar('GET', '/datos/repartidor/clientes', undefined, rep.token)).estado).toBe(
      200,
    );
  }, 120_000);

  it('la pregunta corta pide calma: cada 15 s y la carga completa cada 5 min (también a las versiones instaladas)', async () => {
    const { m, rep } = await escenario();
    const fria = await m.llamar('GET', '/datos/pregunta-corta?app=driver', undefined, rep.token);
    expect(fria.datos.cadaMs).toBe(5000);
    anotarSaturacion();
    const caliente = await m.llamar(
      'GET',
      '/datos/pregunta-corta?app=driver',
      undefined,
      rep.token,
    );
    expect(caliente.datos.cadaMs).toBe(CADA_MS_CALIENTE);
    expect(caliente.datos.completoCadaMs).toBe(300_000);
    // La calma se suelta de a poco: pasado el calor (20 s) sigue en 15 s hasta los 90 s…
    ahora += 60_000;
    const r1 = await m.llamar('GET', '/datos/pregunta-corta?app=driver', undefined, rep.token);
    expect(r1.datos.cadaMs).toBe(15_000);
    // …después cada 10 s hasta los 10 minutos…
    ahora += 60_000;
    const r2 = await m.llamar('GET', '/datos/pregunta-corta?app=driver', undefined, rep.token);
    expect(r2.datos).toMatchObject({ cadaMs: 10_000, completoCadaMs: 120_000 });
    ahora += 400_000;
    const r2b = await m.llamar('GET', '/datos/pregunta-corta?app=driver', undefined, rep.token);
    expect(r2b.datos.cadaMs).toBe(10_000);
    // …y después, el ritmo de siempre.
    ahora += 81_000;
    const r3 = await m.llamar('GET', '/datos/pregunta-corta?app=driver', undefined, rep.token);
    expect(r3.datos.cadaMs).toBe(5000);
    // Recaída: con 5 s se vuelve a saturar al minuto. La calma media dura ahora 20 min, no 10.
    ahora += 60_000;
    anotarSaturacion();
    ahora += 900_000;
    const r4 = await m.llamar('GET', '/datos/pregunta-corta?app=driver', undefined, rep.token);
    expect(r4.datos.cadaMs).toBe(10_000);
    ahora += 301_000;
    const r5 = await m.llamar('GET', '/datos/pregunta-corta?app=driver', undefined, rep.token);
    expect(r5.datos.cadaMs).toBe(5000);
  }, 120_000);

  it('una saturación no se escribe en la base saturada: sale una fila de resumen por minuto, ya fría', () => {
    _probarEscudo({ enfriar: true, encender: true, reloj: () => ahora });
    contarSaturacion('GET', '/datos/billetera');
    contarSaturacion('GET', '/datos/billetera');
    contarSaturacion('POST', '/datos/repartidor/ubicacion');
    expect(resumenSaturaciones()).toBeNull(); // caliente: nada todavía
    ahora += 21_000;
    const r = resumenSaturaciones();
    expect(r?.total).toBe(3);
    expect(r?.mensaje).toMatch(/D1 DB is overloaded/);
    expect(r?.pila).toContain('2 · GET /datos/billetera');
    contarSaturacion('GET', '/datos/billetera');
    ahora += 21_000;
    expect(resumenSaturaciones()).toBeNull(); // menos de un minuto desde el último
    ahora += 40_000;
    expect(resumenSaturaciones()?.total).toBe(1);
  });
});

describe('C-ESCUDO-BASE · mirar no escribe', () => {
  it('mirar el saldo y el regalo no escribe nada en la base (sin regalo por vencer ni cupo)', async () => {
    const { m, rep, contador } = await escenario();
    _probarEscudo({ encender: false });
    for (const ruta of ['/datos/repartidor/saldo-prepago', '/datos/cuentas/yo/regalo']) {
      await m.llamar('GET', ruta, undefined, rep.token);
      const x = await contador.medir(() => m.llamar('GET', ruta, undefined, rep.token));
      expect(x.r.estado).toBe(200);
      expect(escribe(x.llamadas).map((s) => s.sql.slice(0, 60))).toEqual([]);
    }
  }, 120_000);

  it('con un regalo vencido, el saldo lo retira UNA vez y después ya no escribe', async () => {
    const { m, rep, contador } = await escenario();
    _probarEscudo({ encender: false });
    await m.DB.prepare(
      `INSERT INTO cargas_saldo_conductor (id, conductor_id, zona_id, pais, moneda, monto, tipo, motivo, vence_en, creado_en)
       VALUES ('regalo-vencido', ?, ?, 'VE', 'USD', 500, 'regalo_nuevo', 'prueba', datetime('now', '-1 day'), datetime('now', '-31 days'))`,
    )
      .bind(rep.id, CCS.id)
      .run();
    const primera = await contador.medir(() =>
      m.llamar('GET', '/datos/repartidor/saldo-prepago', undefined, rep.token),
    );
    expect(escribe(primera.llamadas).length).toBe(1);
    const asiento = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM libro WHERE referencia = 'vence-regalo:regalo-vencido'",
    ).first<{ n: number }>();
    expect(Number(asiento?.n)).toBe(1);
    const segunda = await contador.medir(() =>
      m.llamar('GET', '/datos/repartidor/saldo-prepago', undefined, rep.token),
    );
    expect(escribe(segunda.llamadas)).toEqual([]);
  }, 120_000);
});

describe('C-ESCUDO-BASE · la sesión en memoria', () => {
  it('una lectura no vuelve a leer la sesión en la base; una escritura sí', async () => {
    const { m, rep, contador } = await escenario();
    _probarEscudo({ encender: false });
    const deSesion = (l: Llamada[]) =>
      l.flatMap((x) => x.sentencias).filter((s) => /FROM sesiones s/i.test(s.sql));
    await m.llamar('GET', '/datos/repartidor/estado', undefined, rep.token);
    const lectura = await contador.medir(() =>
      m.llamar('GET', '/datos/repartidor/estado', undefined, rep.token),
    );
    expect(lectura.r.estado).toBe(200);
    expect(deSesion(lectura.llamadas)).toEqual([]);
    const escritura = await contador.medir(() =>
      m.llamar('POST', '/datos/campana/visto', {}, rep.token),
    );
    expect(deSesion(escritura.llamadas).length).toBeGreaterThan(0);
  }, 120_000);
});

describe('C-ESCUDO-BASE · el arranque con el nombre del plan V4', () => {
  it('GET /datos/driver/arranque contesta lo mismo que /datos/conductor/arranque', async () => {
    const { m, rep } = await escenario();
    _probarEscudo({ encender: false });
    const q = `r=${encodeURIComponent('/datos/repartidor/estado')}`;
    const a = await m.llamar('GET', `/datos/conductor/arranque?${q}`, undefined, rep.token);
    const b = await m.llamar('GET', `/datos/driver/arranque?${q}`, undefined, rep.token);
    expect(a.estado).toBe(200);
    expect(b.estado).toBe(200);
    expect(Object.keys(b.datos.rutas)).toEqual(['/datos/repartidor/estado']);
    expect(b.datos.rutas['/datos/repartidor/estado'].estado).toBe(200);
  }, 120_000);
});

describe('C-ESCUDO-BASE · las versiones de Driver sin pregunta corta', () => {
  it('a la Android vieja lo vivo le sale de una copia de 10 s; a la nueva y al iPhone, nunca', async () => {
    const { m, rep, contador } = await escenario();
    const ruta = '/datos/repartidor/estado';
    const con = (app: string) => () =>
      m.llamar('GET', ruta, undefined, rep.token, { 'x-tumbite-app': app });
    expect(esDriverSinPreguntaCorta('repartidor/0.1.115 android')).toBe(true);
    expect(esDriverSinPreguntaCorta('repartidor/0.1.116 android')).toBe(false);
    expect(esDriverSinPreguntaCorta('repartidor/0.1.0 ios')).toBe(false);
    await contador.medir(con('repartidor/0.1.115 android'));
    const vieja = await contador.medir(con('repartidor/0.1.115 android'));
    expect(vieja.r.res.headers.get('x-memoria')).toBe('si');
    expect(vieja.llamadas).toHaveLength(0);
    for (const app of ['repartidor/0.1.122 android', 'repartidor/0.1.0 ios']) {
      await contador.medir(con(app));
      const x = await contador.medir(con(app));
      expect(x.r.res.headers.get('x-memoria')).toBeNull();
      expect(x.llamadas.length).toBeGreaterThan(0);
    }
    // Una escritura suya la borra; y a los 10 s vence.
    await m.llamar('POST', '/datos/campana/visto', {}, rep.token, {
      'x-tumbite-app': 'repartidor/0.1.115 android',
    });
    expect((await con('repartidor/0.1.115 android')()).res.headers.get('x-memoria')).toBeNull();
    ahora += 10_001;
    expect((await con('repartidor/0.1.115 android')()).res.headers.get('x-memoria')).toBeNull();
  }, 120_000);
});

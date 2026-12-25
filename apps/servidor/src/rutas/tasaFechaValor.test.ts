import { describe, expect, it } from 'vitest';
import { textoTasaUsada } from '@tumbite/compartido';
import { crearBasePruebas } from '../pruebas/d1';
import {
  TAREA_TASA_BCV,
  diasHabilesEntre,
  leerRespuestaRespaldo,
  esFeriadoBancarioVE,
  saludTasaBcv,
  tasaVigente,
  tomarTasaBcv,
  vigilarTasaBcv,
} from './tasasReferencia';

/**
 * C-TASA-FECHA-VALOR (14 dic 2026, Venezuela). Lo que pasó: el lunes 14 los conductores veían «Tasa
 * del 11 dic: Bs. 939,3233». La portada del Banco Central no respondió desde la nube y el respaldo (el
 * dólar oficial republicado, con su fecha valor) se atrasó un día. Una lectura reciente con una fecha
 * vieja tapaba todo el día y el canario seguía en verde cinco días. El 15 dic se corrigió un error del
 * primer arreglo: la fecha del respaldo se corría un día hábil y la tasa del 15 quedó como del 16.
 */
const pagina = (tasa: string, fecha: string) =>
  `<html><div id="dolar" class="col-sm-12"><div class="field-content"><span> USD</span>
   <div class="col-sm-6"> <strong class="strong-tb">${tasa}</strong> </div></div></div>
   <div class="pull-right dinpro center">Fecha Valor: <span property="dc:date" content="${fecha}T00:00:00-04:00">x</span></div></html>`;

/** Lunes 14 dic 2026, 11:09 de Caracas (15:09 UTC), como en producción. */
const LUNES = Date.UTC(2026, 11, 14, 15, 9);
const RESPALDO_VIERNES = { promedio: 939.3233, fechaActualizacion: '2026-12-11T00:00:00-04:00' };
/** Martes 15 dic 2026, 10:00 UTC, y lo que el respaldo traía ese día (comprobado). */
const MARTES = Date.UTC(2026, 11, 15, 10, 0);
const RESPALDO_MARTES = { promedio: 939.5581, fechaActualizacion: '2026-12-15T00:00:00-04:00' };
const caida = async (): Promise<string> => {
  throw new Error('sin red');
};

async function fila(db: D1Database, fecha: string, tasa: number, fuente = 'bcv', creado = 'now') {
  await db
    .prepare(
      `INSERT INTO tasas_cambio (pais, fecha, fuente, tasa, creado_en) VALUES ('VE', ?, ?, ?, datetime(?))`,
    )
    .bind(fecha, fuente, tasa, creado)
    .run();
}

describe('C-TASA-FECHA-VALOR', () => {
  it('días hábiles: el fin de semana no cuenta', () => {
    expect(diasHabilesEntre('2026-12-11', '2026-12-14')).toBe(1);
    expect(diasHabilesEntre('2026-12-11', '2026-12-13')).toBe(0);
    expect(diasHabilesEntre('2026-12-10', '2026-12-14')).toBe(2);
  });

  it('el respaldo trae la fecha valor: se guarda tal cual, sin correrla, y la pantalla dice la de hoy', async () => {
    // Martes 15: el respaldo trae la misma tasa y fecha valor que la portada del Banco Central.
    expect(leerRespuestaRespaldo(RESPALDO_MARTES)).toEqual({ tasa: 939.5581, fecha: '2026-12-15' });
    const db = crearBasePruebas();
    const r = await tomarTasaBcv(db, {
      leer: caida,
      leerRespaldo: async () => RESPALDO_MARTES,
      ahora: MARTES,
    });
    expect(r).toMatchObject({ estado: 'guardada', tasa: 939.5581, fecha: '2026-12-15' });
    const t = await tasaVigente(db, 'VE', MARTES);
    expect(t).toMatchObject({ tasa: 939.5581, fecha: '2026-12-15' });
    expect(textoTasaUsada({ moneda: 'VES', tasa: t!.tasa, fecha: t!.fecha }, 'es')).toBe(
      'Tasa vigente del 15 dic: Bs. 939,5581 por dólar',
    );
    // Lunes 14: el respaldo se atrasó (seguía con la del viernes). Se guarda con SU fecha real y el
    // canario lo marca en amarillo; nunca se inventa que es la del lunes.
    const atrasada = crearBasePruebas();
    await tomarTasaBcv(atrasada, {
      leer: caida,
      leerRespaldo: async () => RESPALDO_VIERNES,
      ahora: LUNES,
    });
    expect(await tasaVigente(atrasada, 'VE', LUNES)).toMatchObject({ fecha: '2026-12-11' });
    expect(await saludTasaBcv(atrasada, LUNES)).toBe('atrasado');
  });

  it('una lectura reciente con la tasa vieja o con una futura no tapa el día: la tarea vuelve a leer hasta tener la de hoy', async () => {
    const db = crearBasePruebas();
    // Lo que había en producción el 15: la del viernes y la de hoy guardada por error como del 16.
    await fila(db, '2026-12-11', 939.3233, 'bcv', '2026-12-14 15:09:00');
    await fila(db, '2026-12-16', 939.5581, 'bcv', '2026-12-15 09:00:00');
    let lecturas = 0;
    const env = {
      __ahora: Date.UTC(2026, 11, 15, 10, 0),
      __lectorTasaBcv: async () => {
        lecturas++;
        return pagina('939,55810000', '2026-12-15');
      },
    };
    await TAREA_TASA_BCV.correr(env as never, db);
    expect(lecturas).toBe(1);
    expect(await tasaVigente(db, 'VE', env.__ahora)).toMatchObject({ fecha: '2026-12-15' });
    expect(await saludTasaBcv(db, env.__ahora, true)).toBe('ok');
    // Ya con la de hoy, la hora siguiente no vuelve a leer.
    await TAREA_TASA_BCV.correr({ ...env, __ahora: Date.UTC(2026, 11, 15, 11, 0) } as never, db);
    expect(lecturas).toBe(1);
  });

  it('reintenta al Banco Central si no responde, sin ir al respaldo', async () => {
    const db = crearBasePruebas();
    let intentos = 0;
    let respaldo = 0;
    const r = await tomarTasaBcv(db, {
      leer: async () => {
        intentos++;
        if (intentos < 3) throw new Error('el Banco Central respondió 503');
        return pagina('939,32330000', '2026-12-14');
      },
      leerRespaldo: async () => {
        respaldo++;
        return RESPALDO_VIERNES;
      },
      ahora: LUNES,
    });
    expect(r).toMatchObject({ estado: 'guardada', fecha: '2026-12-14' });
    expect(intentos).toBe(3);
    expect(respaldo).toBe(0);
  });

  it('en feriado bancario no hay tasa nueva: ni rojo, ni aviso, ni lecturas cada hora (24 y 25 dic 2026)', async () => {
    // El 24 dic 2026 el Banco Central pasó de la fecha valor 23 a la 28: 24 y 25 no tuvieron tasa.
    const db = crearBasePruebas();
    await fila(db, '2026-12-23', 948.9664, 'bcv', '2026-12-24 02:03:11');
    for (const dia of [24, 25, 26, 27]) {
      // La tarea la relee una vez al día y deja la marca de que hoy se leyó.
      await db
        .prepare('UPDATE tasas_cambio SET creado_en = ?')
        .bind(`2026-12-${dia} 02:03:11`)
        .run();
      expect(await saludTasaBcv(db, Date.UTC(2026, 11, dia, 15, 0), true), `${dia}`).toBe('ok');
    }
    let lecturas = 0;
    const env = {
      __ahora: Date.UTC(2026, 11, 24, 15, 0),
      __lectorTasaBcv: async () => {
        lecturas++;
        return pagina('948,96640000', '2026-12-23');
      },
    };
    await TAREA_TASA_BCV.correr(env as never, db);
    expect(lecturas).toBe(0);
    // El lunes 28 ya es día hábil: vuelve a exigir la tasa; el martes 29 sin ella, rojo.
    expect(await saludTasaBcv(db, Date.UTC(2026, 11, 28, 15, 0), true)).toBe('atrasado');
    expect(await saludTasaBcv(db, Date.UTC(2026, 11, 29, 15, 0), true)).toBe('error');
  });

  it('los feriados que se mueven salen de la Pascua: carnaval y jueves y viernes santos', () => {
    for (const f of [
      '2026-02-16',
      '2026-02-17',
      '2026-04-02',
      '2026-04-03',
      '2027-02-08',
      '2027-03-26',
    ])
      expect(esFeriadoBancarioVE(f), f).toBe(true);
    for (const f of ['2026-02-18', '2026-04-06', '2026-12-28', '2027-01-04'])
      expect(esFeriadoBancarioVE(f), f).toBe(false);
  });

  it('el canario «tasa_bcv»: al día en verde, un día hábil en amarillo, más en rojo solo en producción', async () => {
    const alDia = crearBasePruebas();
    await fila(alDia, '2026-12-14', 939.3233);
    expect(await saludTasaBcv(alDia, LUNES)).toBe('ok');
    // El sábado, la del viernes sigue al día.
    const sabado = crearBasePruebas();
    await fila(sabado, '2026-12-11', 939.3233);
    expect(await saludTasaBcv(sabado, Date.UTC(2026, 11, 12, 15, 0))).toBe('ok');
    const unDia = crearBasePruebas();
    await fila(unDia, '2026-12-11', 939.3233);
    expect(await saludTasaBcv(unDia, LUNES)).toBe('atrasado');
    const dosDias = crearBasePruebas();
    await fila(dosDias, '2026-12-11', 939.3233);
    const martes = Date.UTC(2026, 11, 15, 15, 0);
    expect(await saludTasaBcv(dosDias, martes, true)).toBe('error');
    // Fuera de producción (el sitio de pruebas no lee la tasa) el atraso nunca frena: amarillo.
    expect(await saludTasaBcv(dosDias, martes, false)).toBe('atrasado');
    expect(await saludTasaBcv(dosDias, martes)).toBe('atrasado');
  });

  it('Camila vigila mañana y tarde y avisa a Gerencia una sola vez por turno', async () => {
    const db = crearBasePruebas();
    await fila(db, '2026-12-11', 939.3233);
    const martes = (h: number, m = 0) => Date.UTC(2026, 11, 15, h, m);
    expect(await vigilarTasaBcv({} as never, db, martes(14))).toEqual({ estado: 'fuera-de-hora' });
    expect(await vigilarTasaBcv({} as never, db, martes(12))).toEqual({
      estado: 'avisado',
      atraso: 2,
    });
    expect((await vigilarTasaBcv({} as never, db, martes(12, 30))).estado).toBe('ya-avisado');
    expect((await vigilarTasaBcv({} as never, db, martes(21))).estado).toBe('avisado');
    // Con la tasa al día no avisa ni escribe nada.
    const bien = crearBasePruebas();
    await fila(bien, '2026-12-15', 939.5581);
    expect(await vigilarTasaBcv({} as never, bien, martes(12))).toEqual({ estado: 'ok' });
    const marcas = await bien
      .prepare("SELECT count(*) AS n FROM config WHERE clave LIKE 'vigila_tasa_bcv:%'")
      .first<{ n: number }>();
    expect(marcas?.n).toBe(0);
    // En el sitio de pruebas no vigila (su reloj no lee la tasa): nunca avisa a Gerencia desde ahí.
    const pruebas = crearBasePruebas();
    await fila(pruebas, '2026-12-11', 939.3233);
    const staging = { SITIO_URL: 'https://staging.tumbite.com' } as never;
    expect((await vigilarTasaBcv(staging, pruebas, martes(12))).estado).toBe('fuera-de-hora');
  });
});

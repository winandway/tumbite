import { describe, expect, it } from 'vitest';
import { textoTasaUsada } from '@tumbite/compartido';
import { crearBasePruebas } from '../pruebas/d1';
import {
  TAREA_TASA_BCV,
  diaHabilSiguiente,
  diasHabilesEntre,
  leerRespuestaRespaldo,
  saludTasaBcv,
  tasaVigente,
  tomarTasaBcv,
  vigilarTasaBcv,
} from './tasasReferencia';

/**
 * C-TASA-FECHA-VALOR (14 dic 2026, Venezuela). Lo que pasó: el lunes 14 los conductores veían «Tasa
 * del 11 dic: Bs. 939,3233». El respaldo (el dólar oficial republicado) trae en `fechaActualizacion`
 * el día en que el Banco Central PUBLICÓ la tasa (el viernes 11), no su fecha valor (el lunes 14), y se
 * guardaba tal cual. Además, una lectura reciente con una fecha vieja tapaba todo el día, y el canario
 * seguía en verde cinco días.
 */
const pagina = (tasa: string, fecha: string) =>
  `<html><div id="dolar" class="col-sm-12"><div class="field-content"><span> USD</span>
   <div class="col-sm-6"> <strong class="strong-tb">${tasa}</strong> </div></div></div>
   <div class="pull-right dinpro center">Fecha Valor: <span property="dc:date" content="${fecha}T00:00:00-04:00">x</span></div></html>`;

/** Lunes 14 dic 2026, 11:09 de Caracas (15:09 UTC), como en producción. */
const LUNES = Date.UTC(2026, 11, 14, 15, 9);
const RESPALDO_VIERNES = { promedio: 939.3233, fechaActualizacion: '2026-12-11T00:00:00-04:00' };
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
  it('días hábiles: el viernes publica para el lunes; el fin de semana no cuenta', () => {
    expect(diaHabilSiguiente('2026-12-11')).toBe('2026-12-14');
    expect(diaHabilSiguiente('2026-12-14')).toBe('2026-12-15');
    expect(diasHabilesEntre('2026-12-11', '2026-12-14')).toBe(1);
    expect(diasHabilesEntre('2026-12-11', '2026-12-13')).toBe(0);
    expect(diasHabilesEntre('2026-12-10', '2026-12-14')).toBe(2);
  });

  it('el respaldo trae la fecha de publicación: se guarda con su fecha valor y la pantalla dice la de hoy', async () => {
    expect(leerRespuestaRespaldo(RESPALDO_VIERNES)).toEqual({
      tasa: 939.3233,
      fecha: '2026-12-14',
    });
    const db = crearBasePruebas();
    const r = await tomarTasaBcv(db, {
      leer: caida,
      leerRespaldo: async () => RESPALDO_VIERNES,
      ahora: LUNES,
    });
    expect(r).toMatchObject({ estado: 'guardada', tasa: 939.3233, fecha: '2026-12-14' });
    const t = await tasaVigente(db, 'VE', LUNES);
    expect(t).toMatchObject({ tasa: 939.3233, fecha: '2026-12-14' });
    expect(textoTasaUsada({ moneda: 'VES', tasa: t!.tasa, fecha: t!.fecha }, 'es')).toBe(
      'Tasa vigente del 14 dic: Bs. 939,3233 por dólar',
    );
  });

  it('una lectura reciente con la tasa vieja no tapa el día: la tarea vuelve a leer hasta tener la de hoy', async () => {
    const db = crearBasePruebas();
    // Lo que había en producción: la del viernes guardada con la fecha de publicación, leída hace un rato.
    await fila(db, '2026-12-10', 938.4037, 'bcv', '2026-12-11 15:00:00');
    await fila(db, '2026-12-11', 939.3233, 'bcv', '2026-12-14 15:09:00');
    let lecturas = 0;
    const env = {
      __ahora: Date.UTC(2026, 11, 14, 16, 0),
      __lectorTasaBcv: async () => {
        lecturas++;
        return pagina('939,32330000', '2026-12-14');
      },
    };
    await TAREA_TASA_BCV.correr(env as never, db);
    expect(lecturas).toBe(1);
    expect(await tasaVigente(db, 'VE', env.__ahora)).toMatchObject({ fecha: '2026-12-14' });
    // Ya con la de hoy, la hora siguiente no vuelve a leer.
    await TAREA_TASA_BCV.correr({ ...env, __ahora: Date.UTC(2026, 11, 14, 17, 0) } as never, db);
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

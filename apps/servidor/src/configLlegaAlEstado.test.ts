import { describe, expect, it } from 'vitest';
import { asegurarEsquema } from './esquema';
import { copiarEsquemaDeLaCentral } from './esquemaCelda';
import { NO_SE_MUDAN, TABLAS_GLOBALES, leerTablas } from './mudanza';
import {
  type AjusteDespertar,
  CLAVE_DESPERTAR_RASTREO,
  leerDespertarRastreo,
  valorDespertar,
} from './despertarSinSenal';
import { crearBasePruebas } from './pruebas/d1';
import { replicarGlobales } from './replicaGlobal';

/**
 * C-CONFIG-LLEGA-AL-ESTADO (24 dic 2026) — Venezuela. La configuración que el equipo escribe en la
 * central y que una ruta atendida en un estado lee de SU base tiene que llegar por la réplica.
 * Comprobado en ROJO: sin estas tablas en TABLAS_GLOBALES, la base del estado tenía cero filas de
 * tarifa de madrugada y de política de cancelación (se cobraba de día y se liberaba todo sin cargo).
 */
const CONFIG_DEL_EQUIPO = [
  'rutas_precio_madrugada',
  'politicas_cancelacion',
  'puntos_premios',
  'espera_puntos_promo',
  'programa_clientes_conductor',
  'ajustes_regreso_pais',
  'camila_preguntas',
  'revisores',
];

describe('C-CONFIG-LLEGA-AL-ESTADO', { timeout: 120_000 }, () => {
  it('la tarifa de madrugada, la política de cancelación y los premios llegan a la base del estado', async () => {
    const central = crearBasePruebas();
    const celda = crearBasePruebas();
    await asegurarEsquema(central, null, 'DB');
    await copiarEsquemaDeLaCentral(central, celda, ['table']);
    await asegurarEsquema(celda, null, 'VE-CAR');
    for (const sql of [
      "INSERT OR IGNORE INTO zonas(id,nombre,pais,lat,lng,moneda,zona_horaria) VALUES('VE-CAR-VALENCIA','Ensayo','VE',10,-68,'USD','America/Caracas')",
      "INSERT INTO rutas_precio_zona(id,zona_id,servicio_id,moneda,hasta_lat,hasta_lng,hasta_radio_km,hasta_nombre,precio) VALUES('sim-ruta','VE-CAR-VALENCIA','moto','USD',10,-68,1,'Ensayo',300)",
      "INSERT INTO rutas_precio_madrugada(ruta_id,precio) VALUES('sim-ruta',500)",
      "INSERT INTO politicas_cancelacion(id,servicio,pais,moneda,regla_json,revision_legal_aprobada) VALUES('sim-pol','ride','VE','USD','{}',1)",
      "INSERT OR REPLACE INTO puntos_premios(hito_puntos,premio_centavos,nivel_minimo) VALUES(987654,123,'oro')",
    ])
      await central.prepare(sql).run();
    await central
      .prepare("INSERT INTO config (clave, valor) VALUES ('modo_destino_usos:VE', '7')")
      .run();
    await replicarGlobales(central, celda);
    // Los usos diarios del modo destino que fija el equipo valen igual en el estado.
    expect(
      await celda
        .prepare("SELECT valor FROM config WHERE clave = 'modo_destino_usos:VE'")
        .first('valor'),
    ).toBe('7');
    const uno = (sql: string) => celda.prepare(sql).first<Record<string, unknown>>();
    expect(await uno("SELECT precio FROM rutas_precio_madrugada WHERE ruta_id='sim-ruta'")).toEqual(
      {
        precio: 500,
      },
    );
    expect(await uno("SELECT servicio FROM politicas_cancelacion WHERE id='sim-pol'")).toEqual({
      servicio: 'ride',
    });
    expect(
      await uno('SELECT premio_centavos FROM puntos_premios WHERE hito_puntos=987654'),
    ).toEqual({ premio_centavos: 123 });
  });

  it('cada tabla de configuración del equipo es global y existe en el esquema', async () => {
    const db = crearBasePruebas();
    await asegurarEsquema(db, null, 'DB');
    const tablas = await leerTablas(db);
    for (const t of CONFIG_DEL_EQUIPO) {
      expect(tablas.has(t), t).toBe(true);
      expect(TABLAS_GLOBALES.includes(t), t).toBe(true);
      expect(NO_SE_MUDAN.has(t), t).toBe(false);
    }
  });

  // C-DESPERTAR-NO-APAGA: se guarda en la central y el reloj de cada estado lee su propia base.
  it('el aviso que revive el rastreo se enciende y se apaga también en el estado', async () => {
    const central = crearBasePruebas();
    const celda = crearBasePruebas();
    await asegurarEsquema(central, null, 'DB');
    await copiarEsquemaDeLaCentral(central, celda, ['table']);
    await asegurarEsquema(celda, null, 'VE-CAR');
    const ciudad: AjusteDespertar = { modo: 'zonas', zonas: ['valencia'] };
    const poner = async (ajuste: AjusteDespertar) => {
      await central
        .prepare('INSERT OR REPLACE INTO config (clave, valor) VALUES (?, ?)')
        .bind(CLAVE_DESPERTAR_RASTREO, valorDespertar(ajuste))
        .run();
      await replicarGlobales(central, celda);
    };
    expect(await leerDespertarRastreo(celda)).toEqual({ modo: 'apagado' });
    await poner(ciudad);
    expect(await leerDespertarRastreo(celda)).toEqual(ciudad);
    await poner({ modo: 'apagado' });
    expect(await leerDespertarRastreo(celda)).toEqual({ modo: 'apagado' });
  });

  // Hay varios servidores y cada uno recuerda solo lo que copió ÉL. Este ve apagado → apagado, mientras
  // otro encendió y copió en medio. Sin la hora en el valor, este cree que no cambió nada, no copia, y
  // el estado se queda ENCENDIDO aunque el panel diga apagado.
  it('apagado → zonas → apagado: el estado no se queda encendido aunque otro servidor copiara el encendido', async () => {
    const central = crearBasePruebas();
    const celda = crearBasePruebas();
    await asegurarEsquema(central, null, 'DB');
    await copiarEsquemaDeLaCentral(central, celda, ['table']);
    await asegurarEsquema(celda, null, 'VE-CAR');
    const ciudad: AjusteDespertar = { modo: 'zonas', zonas: ['valencia'] };
    const guardar = (db: D1Database, ajuste: AjusteDespertar, minuto: number) =>
      db
        .prepare('INSERT OR REPLACE INTO config (clave, valor) VALUES (?, ?)')
        .bind(
          CLAVE_DESPERTAR_RASTREO,
          valorDespertar(ajuste, new Date(Date.UTC(2026, 11, 28, 12, minuto))),
        )
        .run();
    await guardar(central, { modo: 'apagado' }, 0);
    await replicarGlobales(central, celda);
    expect(await leerDespertarRastreo(celda)).toEqual({ modo: 'apagado' });
    // Otro servidor lo enciende y lo copia: este no se entera.
    await guardar(central, ciudad, 1);
    await guardar(celda, ciudad, 1);
    expect(await leerDespertarRastreo(celda)).toEqual(ciudad);
    // Este lo apaga.
    await guardar(central, { modo: 'apagado' }, 2);
    await replicarGlobales(central, celda);
    expect(await leerDespertarRastreo(celda)).toEqual({ modo: 'apagado' });
  });
});

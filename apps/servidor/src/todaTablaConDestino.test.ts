import { describe, expect, it } from 'vitest';
import { asegurarEsquema } from './esquema';
import {
  NO_SE_MUDAN,
  QUEDAN_EN_LA_CENTRAL,
  TABLAS_GLOBALES,
  VIAJAN_ENTERAS,
  leerTablas,
  pasoDeMudanza,
  type Paso,
  type Sentido,
} from './mudanza';
import { crearBasePruebas } from './pruebas/d1';
import { crearAlmacenPruebas } from './pruebas/r2';

/**
 * C-TODA-TABLA-CON-DESTINO (24 dic 2026) — Venezuela. Al mudar un estado, cada tabla tiene que saber
 * a dónde va: catálogo global, propia de cada base, del estado (por zona o por su dueño), viaja entera
 * o se queda a propósito en la central con su motivo. Comprobado en ROJO: sin esto, una reseña oculta
 * por moderación volvía a verse en el estado, el freno de un correo rebotado se perdía, y los reportes
 * y las hijas de casos, encuestas y postulaciones se quedaban en la central sin su madre.
 */
describe('C-TODA-TABLA-CON-DESTINO', { timeout: 180_000 }, () => {
  it('ninguna tabla del esquema queda sin destino decidido', async () => {
    const db = crearBasePruebas();
    await asegurarEsquema(db, null, 'DB');
    const tablas = await leerTablas(db);
    const conDueno = new Set<string>(['usuarios', 'zonas']);
    for (const [n, t] of tablas) if (t.columnas.includes('zona_id')) conDueno.add(n);
    for (let pasada = 0; pasada < 12; pasada++)
      for (const [n, t] of tablas)
        if (!conDueno.has(n) && t.referencias.some((r) => r.dueno && conDueno.has(r.tabla)))
          conDueno.add(n);
    const sinDestino = [...tablas.keys()].filter(
      (n) =>
        !conDueno.has(n) &&
        !NO_SE_MUDAN.has(n) &&
        !TABLAS_GLOBALES.includes(n) &&
        !VIAJAN_ENTERAS.has(n) &&
        !Object.hasOwn(QUEDAN_EN_LA_CENTRAL, n),
    );
    expect(sinDestino).toEqual([]);
    // Las listas no nombran tablas que ya no existen ni se pisan entre sí.
    for (const n of [...VIAJAN_ENTERAS, ...Object.keys(QUEDAN_EN_LA_CENTRAL)]) {
      expect(tablas.has(n), n).toBe(true);
      expect(NO_SE_MUDAN.has(n) || TABLAS_GLOBALES.includes(n), n).toBe(false);
    }
    for (const n of VIAJAN_ENTERAS) expect(Object.hasOwn(QUEDAN_EN_LA_CENTRAL, n), n).toBe(false);
    // C-CASOS-DESDE-EL-ESTADO (1 ene 2027): «se queda en la central» tiene que ser verdad. Una tabla de
    // esa lista con ciudad o con dueño se iría al estado igual: entonces va en NO_SE_MUDAN.
    for (const n of Object.keys(QUEDAN_EN_LA_CENTRAL)) expect(conDueno.has(n), n).toBe(false);
    for (const hija of [
      'camila_casos_cierre',
      'camila_casos_retomados',
      'mediciones_tarea_lugares',
      'tabulador_encuesta_filas',
      'tabulador_encuesta_votos',
      'postulaciones_gerente_correos',
      'postulaciones_gerente_mensajes',
      'uniones_cuenta',
      'reportes_contenido',
    ])
      expect(conDueno.has(hija), hija).toBe(true);
  });

  it('lo oculto, el correo frenado y el reporte llegan al estado, y lo nuevo vuelve con la vuelta', async () => {
    const central = crearBasePruebas();
    const celda = crearBasePruebas();
    const { bucket } = crearAlmacenPruebas();
    await asegurarEsquema(central, null, 'DB');
    for (const sql of [
      "INSERT OR IGNORE INTO zonas(id,nombre,pais,lat,lng,moneda,zona_horaria) VALUES('VE-CAR-VALENCIA','Ensayo','VE',10,-68,'USD','America/Caracas')",
      "INSERT INTO usuarios(id,correo,nombre,rol,clave_hash,zona_id) VALUES('sim-cliente','cliente@example.invalid','Ejemplo','cliente','!ensayo','VE-CAR-VALENCIA')",
      "INSERT INTO contenido_oculto(tipo,ref,motivo) VALUES('resena','sim-pedido','filtro')",
      "INSERT INTO correos_rebotados(correo,motivo) VALUES('rebota@example.invalid','no existe')",
      "INSERT INTO fotos_gps(clave,lat,lng) VALUES('sim/foto',10,-68)",
      "INSERT INTO reportes_contenido(id,tipo,ref,objeto,objeto_id,autor_id,motivo) VALUES('sim-rep','resena','sim-pedido','pedido','sim-pedido','sim-cliente','filtro')",
    ])
      await central.prepare(sql).run();
    const completar = async (sentido: Sentido, p: Paso) => {
      for (let i = 0; i < 30; i++) {
        const r = await pasoDeMudanza({ central, celda }, bucket, 'VE-CAR', sentido, p);
        if (!r.hecho) continue;
        if (p === 'verificar') expect(r.diferencias).toEqual({});
        return;
      }
      throw new Error('No concluyó ' + p);
    };
    const cuenta = (db: D1Database, sql: string) => db.prepare(sql).first<number>('n');
    for (const p of ['plan', 'copiar', 'verificar', 'directorio', 'sesiones', 'quitar'] as const)
      await completar('ida', p);
    for (const t of ['contenido_oculto', 'correos_rebotados', 'fotos_gps']) {
      expect(await cuenta(celda, `SELECT count(*) AS n FROM ${t}`), `${t} en el estado`).toBe(1);
      expect(await cuenta(central, `SELECT count(*) AS n FROM ${t}`), `${t} en la central`).toBe(1);
    }
    expect(await cuenta(celda, 'SELECT count(*) AS n FROM reportes_contenido')).toBe(1);
    expect(await cuenta(central, 'SELECT count(*) AS n FROM reportes_contenido')).toBe(0);
    // El estado oculta algo más mientras trabaja: es suyo y vuelve.
    await celda
      .prepare("INSERT INTO contenido_oculto(tipo,ref,motivo) VALUES('resena','sim-otro','filtro')")
      .run();
    for (const p of ['plan', 'copiar', 'verificar', 'directorio', 'sesiones', 'quitar'] as const)
      await completar('vuelta', p);
    expect(await cuenta(central, 'SELECT count(*) AS n FROM contenido_oculto')).toBe(2);
    expect(await cuenta(central, 'SELECT count(*) AS n FROM correos_rebotados')).toBe(1);
    expect(await cuenta(central, 'SELECT count(*) AS n FROM reportes_contenido')).toBe(1);
  });
});

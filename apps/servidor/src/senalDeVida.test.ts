import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { REFRESCO_LIBRE_S } from './rutas/operacion';
import { MINUTOS_VIVO_Y_QUIETO, tocaAnotarSenal } from './senalDeVida';
import { MINUTOS_UBICACION_VIGENTE } from './operaciones';

/**
 * C-SENAL-DE-VIDA (28 dic 2026, Gerencia por orden de Richard) — todos los países.
 *
 * El servicio nativo de Driver (C-RASTREO-NATIVO) manda un latido «sigo vivo» cuando el GPS no le da una
 * lectura fresca: la última posición, con su edad verdadera y la marca `latido`. El servidor guarda dos
 * horas separadas: la de la última posición real y la de la última señal de vida.
 */

/** Cuenta las escrituras en la ficha del conductor: las de la señal y las de la posición. */
function contador() {
  const cuenta = { senal: 0, posicion: 0 };
  const envolver = (db: D1Database): D1Database =>
    new Proxy(db, {
      get(blanco, prop, recibidor) {
        if (prop === 'prepare')
          return (sql: string) => {
            if (/UPDATE repartidores SET senal_en/i.test(sql)) cuenta.senal++;
            if (/UPDATE repartidores SET lat = \?, lng = \?/i.test(sql)) cuenta.posicion++;
            return blanco.prepare(sql);
          };
        const v = Reflect.get(blanco, prop, recibidor) as unknown;
        return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(blanco) : v;
      },
    });
  return { cuenta, envolver };
}

const BASE = { lat: 25.77, lng: -80.19 };

async function conductorConectado() {
  const { cuenta, envolver } = contador();
  const m = mundo({}, { envolver });
  const rep = await m.cuenta('repartidor', 'Repartidor Prueba');
  await m.llamar('POST', '/datos/repartidor/conectar', { conectado: true, ...BASE }, rep.token);
  const ficha = () =>
    m.DB.prepare(
      `SELECT lat, lng, ubicacion_en, senal_en,
              CAST((julianday('now') - julianday(ubicacion_en)) * 86400 AS INTEGER) AS edad_posicion,
              CAST((julianday('now') - julianday(senal_en)) * 86400 AS INTEGER) AS edad_senal
         FROM repartidores WHERE usuario_id = ?`,
    )
      .bind(rep.id)
      .first<{
        lat: number;
        lng: number;
        ubicacion_en: string;
        senal_en: string | null;
        edad_posicion: number;
        edad_senal: number | null;
      }>();
  /** Pasa el tiempo: las dos horas de la ficha quedan `seg` segundos más atrás. */
  const pasan = (seg: number) =>
    m.DB.prepare(
      `UPDATE repartidores SET ubicacion_en = datetime(ubicacion_en, ?1),
              senal_en = CASE WHEN senal_en IS NULL THEN NULL ELSE datetime(senal_en, ?1) END
        WHERE usuario_id = ?2`,
    )
      .bind(`-${seg} seconds`, rep.id)
      .run();
  const mandar = (cuerpo: Record<string, unknown>) =>
    m.llamar(
      'POST',
      '/datos/repartidor/ubicacion',
      { ...BASE, precision: 10, ...cuerpo },
      rep.token,
    );
  return { m, rep, cuenta, ficha, pasan, mandar };
}

describe('C-SENAL-DE-VIDA · una posición vieja nunca refresca la hora de posición', () => {
  it('el latido con la posición de hace 4 minutos deja la señal de vida y NO toca la posición ni su hora', async () => {
    const { ficha, pasan, mandar } = await conductorConectado();
    await pasan(240);
    const antes = (await ficha())!;
    expect(antes.senal_en).toBeNull();
    // Aunque el latido trajera otras coordenadas, no se guardan: son viejas.
    const r = await mandar({ lat: BASE.lat + 0.01, edadMs: 240_000, latido: true });
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({ ok: true, lecturaVieja: true });
    const despues = (await ficha())!;
    expect(despues.ubicacion_en).toBe(antes.ubicacion_en);
    expect(despues.lat).toBe(antes.lat);
    expect(despues.lng).toBe(antes.lng);
    expect(despues.edad_posicion).toBeGreaterThanOrEqual(240);
    // La señal de vida sí: es de ahora.
    expect(despues.edad_senal).toBeLessThanOrEqual(2);
  });

  it('la misma lectura vieja SIN la marca (lo que reenvía una app anterior) no deja señal de vida', async () => {
    const { ficha, pasan, mandar } = await conductorConectado();
    await pasan(240);
    const antes = (await ficha())!;
    await mandar({ edadMs: 240_000 });
    const despues = (await ficha())!;
    expect(despues.senal_en).toBeNull();
    expect(despues.ubicacion_en).toBe(antes.ubicacion_en);
  });

  it('el latido de alguien desconectado no lo da por vivo', async () => {
    const { m, rep, ficha, pasan, mandar, cuenta } = await conductorConectado();
    await m.llamar('POST', '/datos/repartidor/conectar', { conectado: false }, rep.token);
    await pasan(240);
    const antes = cuenta.senal;
    await mandar({ edadMs: 240_000, latido: true });
    expect((await ficha())!.senal_en).toBeNull();
    expect(cuenta.senal).toBe(antes);
  });
});

describe('C-SENAL-DE-VIDA · el latido no suma escrituras', () => {
  it('una hora vivo, quieto y sin GPS (un latido por minuto): como mucho una escritura cada 90 segundos y ninguna de posición', async () => {
    const { cuenta, ficha, pasan, mandar } = await conductorConectado();
    const posicionAntes = cuenta.posicion;
    let edad = 0;
    for (let i = 1; i <= 60; i++) {
      await pasan(60);
      edad += 60_000;
      await mandar({ edadMs: edad, latido: true });
    }
    // Hoy un conductor libre y quieto escribe su ficha una vez cada 90 segundos como mucho: 40 por hora.
    expect(cuenta.senal).toBeLessThanOrEqual(3600 / REFRESCO_LIBRE_S);
    // Con un latido por minuto y el piso de 90 segundos: uno sí y uno no.
    expect(cuenta.senal).toBe(30);
    expect(cuenta.posicion).toBe(posicionAntes);
    // Y sigue «vivo»: su señal es reciente aunque su posición tenga una hora.
    const f = (await ficha())!;
    expect(f.edad_senal).toBeLessThanOrEqual(60);
    expect(f.edad_posicion).toBeGreaterThanOrEqual(3600);
  });

  it('un latido que llega cuando el servidor ya supo de él hace menos de 90 segundos no escribe nada', async () => {
    const { cuenta, pasan, mandar } = await conductorConectado();
    await pasan(60);
    // La posición guardada tiene 60 s; el latido trae una lectura más vieja todavía.
    await mandar({ edadMs: 95_000, latido: true });
    expect(cuenta.senal).toBe(0);
  });

  it('la regla: cuenta lo último que se supo de él, por posición o por señal; un desconectado, nunca', () => {
    const ahora = Date.parse('2026-12-28T12:00:00Z');
    const hace = (s: number) =>
      new Date(ahora - s * 1000).toISOString().slice(0, 19).replace('T', ' ');
    const f = (ubicacion: number | null, senal: number | null, conectado = 1) => ({
      conectado,
      ubicacion_en: ubicacion == null ? null : hace(ubicacion),
      senal_en: senal == null ? null : hace(senal),
    });
    expect(tocaAnotarSenal(f(600, null), ahora)).toBe(true);
    expect(tocaAnotarSenal(f(600, 89), ahora)).toBe(false);
    expect(tocaAnotarSenal(f(600, 90), ahora)).toBe(true);
    expect(tocaAnotarSenal(f(30, null), ahora)).toBe(false);
    expect(tocaAnotarSenal(f(null, null), ahora)).toBe(true);
    expect(tocaAnotarSenal(f(600, null, 0), ahora)).toBe(false);
  });

  it('los minutos del vivo y quieto son más que la ventana de la ubicación fresca', () => {
    expect(MINUTOS_VIVO_Y_QUIETO).toBe(5);
    expect(MINUTOS_VIVO_Y_QUIETO).toBeGreaterThan(MINUTOS_UBICACION_VIGENTE);
  });
});

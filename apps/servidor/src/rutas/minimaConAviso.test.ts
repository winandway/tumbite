import { describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import {
  HORAS_AVISO_ANTES_DE_MINIMA,
  PARTE_ACTUALIZADA_PARA_MINIMA,
  avisarVersionNueva,
  subirVersionPorUso,
} from './versionesApp';
import { usarTransporteAvisos } from '../notificaciones';

/**
 * C-MINIMA-CON-AVISO (25 dic 2026, Richard por Gerencia) — todos los países. La noche del 25 de
 * diciembre el reloj subió la mínima de Driver a 0.1.197 con nueve teléfonos: 21 de 22 conductores
 * conectados quedaron fuera del reparto sin haber recibido el aviso. Ahora la última sube al instante y
 * la mínima espera ocho horas de aviso y a que la mitad de quienes usan la app ya haya actualizado.
 */
type Mundo = ReturnType<typeof mundo>;

/** `cuantos` conductores que actualizaron desde la tienda a `version` (su teléfono tenía otra antes). */
async function conductores(m: Mundo, cuantos: number, version: string, idioma = 'es') {
  const tokens: string[] = [];
  for (let i = 0; i < cuantos; i++) {
    const c = await m.cuenta('repartidor');
    const token = `ExponentPushToken[${version.replaceAll('.', 'x')}n${i}${c.id.slice(0, 6)}]`;
    for (const v of ['0.1.1', version]) {
      const r = await m.llamar(
        'POST',
        '/datos/cuentas/dispositivo',
        { token, plataforma: 'android', idioma },
        c.token,
        { 'x-tumbite-app': `repartidor/${v} android` },
      );
      expect(r.estado).toBe(200);
    }
    tokens.push(token);
  }
  return tokens;
}

const leer = async (m: Mundo) =>
  (await m.llamar('GET', '/datos/version-app/repartidor?plataforma=android')).datos as {
    ultima: string | null;
    minima: string | null;
    pendiente: { version: string; desde: string } | null;
  };

const pasaElPlazo = (m: Mundo) =>
  m.DB.prepare(
    "UPDATE versiones_app SET pendiente_desde = datetime('now', '-1 minute') WHERE pendiente IS NOT NULL",
  ).run();

const alerta = async (m: Mundo) =>
  (
    await m.DB.prepare(
      "SELECT estado FROM alertas_canario WHERE pieza = 'version_minima_repartidor'",
    ).first<{ estado: string }>()
  )?.estado;

async function conMinimaVieja(m: Mundo) {
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.llamar(
    'PUT',
    '/datos/admin/versiones-app',
    { app: 'repartidor', ultima: '0.1.188', minima: '0.1.188' },
    admin.token,
  );
  return admin;
}

describe('C-MINIMA-CON-AVISO · la versión obligatoria sube con aviso', () => {
  it('la última sube al instante; la mínima queda pendiente con ocho horas de plazo', async () => {
    expect(HORAS_AVISO_ANTES_DE_MINIMA).toBe(8);
    const m = mundo();
    await conMinimaVieja(m);
    // Casi todos ya actualizaron: lo único que frena la mínima aquí es el plazo.
    await conductores(m, 3, '0.1.192');
    await conductores(m, 9, '0.1.197');
    await subirVersionPorUso(m.DB);
    const v = await leer(m);
    expect(v).toMatchObject({ ultima: '0.1.197', minima: '0.1.188' });
    expect(v.pendiente?.version).toBe('0.1.197');
    const horas = await m.DB.prepare(
      "SELECT ROUND((julianday(pendiente_desde) - julianday('now')) * 24) AS h FROM versiones_app WHERE app = 'repartidor'",
    ).first<{ h: number }>();
    expect(horas?.h).toBe(8);
    // Otra pasada dentro del plazo no la sube ni reinicia el plazo, y no escribe.
    const antes = v.pendiente?.desde;
    expect(await subirVersionPorUso(m.DB)).toEqual([]);
    expect((await leer(m)).pendiente?.desde).toBe(antes);
    expect((await leer(m)).minima).toBe('0.1.188');
  });

  it('cumplido el plazo, no sube si menos de la mitad de quienes la usan ya actualizó; el canario avisa', async () => {
    expect(PARTE_ACTUALIZADA_PARA_MINIMA).toBe(0.5);
    const m = mundo();
    await conMinimaVieja(m);
    await conductores(m, 21, '0.1.192');
    await conductores(m, 9, '0.1.197');
    await subirVersionPorUso(m.DB, {} as never);
    await pasaElPlazo(m);
    await subirVersionPorUso(m.DB, {} as never);
    expect((await leer(m)).minima).toBe('0.1.188');
    expect(await alerta(m)).toBe('error');
    // Actualizan 12 más: 21 de 30 al día. Sube y la alarma se apaga.
    await m.DB.prepare(
      `UPDATE dispositivos SET version = '0.1.197' WHERE token IN (
         SELECT token FROM dispositivos WHERE app = 'repartidor' AND version = '0.1.192' LIMIT 12)`,
    ).run();
    await subirVersionPorUso(m.DB, {} as never);
    const v = await leer(m);
    expect(v).toMatchObject({ ultima: '0.1.197', minima: '0.1.197', pendiente: null });
    expect(await alerta(m)).toBe('ok');
  });

  it('justo la mitad basta, y quien no abrió la app en la última hora no cuenta', async () => {
    const m = mundo();
    await conMinimaVieja(m);
    await conductores(m, 5, '0.1.192');
    await conductores(m, 5, '0.1.197');
    const dormidos = await conductores(m, 40, '0.1.174');
    await m.DB.prepare(
      `UPDATE dispositivos SET visto_en = datetime('now', '-3 hours') WHERE token IN (${dormidos.map(() => '?').join(',')})`,
    )
      .bind(...dormidos)
      .run();
    await subirVersionPorUso(m.DB);
    await pasaElPlazo(m);
    await subirVersionPorUso(m.DB);
    expect((await leer(m)).minima).toBe('0.1.197');
  });

  // Revisor de calidad, 25 dic: un conductor conectado trabaja con la app en segundo plano y su
  // teléfono no se «ve» en horas. Sin contarlo, la mínima subía y lo sacaba del reparto: el mismo
  // incidente de esa noche.
  it('en Driver cuentan los conductores conectados aunque no hayan abierto la app en la última hora', async () => {
    const m = mundo();
    await conMinimaVieja(m);
    const atrasados = await conductores(m, 21, '0.1.192');
    await conductores(m, 9, '0.1.197');
    await m.DB.batch([
      m.DB.prepare(
        `UPDATE dispositivos SET visto_en = datetime('now', '-2 hours') WHERE token IN (${atrasados.map(() => '?').join(',')})`,
      ).bind(...atrasados),
      m.DB.prepare(
        `INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en)
           SELECT usuario_id, 1, 8.6, -71.65, datetime('now', '-1 minute') FROM dispositivos
            WHERE version = '0.1.192'
         ON CONFLICT(usuario_id) DO UPDATE SET conectado = 1, ubicacion_en = excluded.ubicacion_en`,
      ),
    ]);
    await subirVersionPorUso(m.DB, {} as never);
    await pasaElPlazo(m);
    await subirVersionPorUso(m.DB, {} as never);
    expect((await leer(m)).minima).toBe('0.1.188');
    expect(await alerta(m)).toBe('error');
  });

  it('con menos de tres personas en la última hora (de madrugada) se mira el último día', async () => {
    const m = mundo();
    await conMinimaVieja(m);
    await conductores(m, 30, '0.1.192');
    await conductores(m, 3, '0.1.197');
    await m.DB.prepare("UPDATE dispositivos SET visto_en = datetime('now', '-61 minutes')").run();
    await subirVersionPorUso(m.DB);
    await pasaElPlazo(m);
    await subirVersionPorUso(m.DB);
    expect((await leer(m)).minima).toBe('0.1.188');
  });

  it('una persona con dos teléfonos cuenta una vez, con su versión más nueva', async () => {
    const m = mundo();
    await conMinimaVieja(m);
    const viejos = await conductores(m, 4, '0.1.192');
    await conductores(m, 3, '0.1.197');
    // Tres de los cuatro atrasados tienen además un teléfono ya actualizado: 6 de 7 al día.
    for (const t of viejos.slice(0, 3))
      await m.DB.prepare(
        `INSERT INTO dispositivos (token, usuario_id, plataforma, activo, app, version, visto_en)
           SELECT token || '-b', usuario_id, 'android', 1, 'repartidor', '0.1.197', datetime('now')
             FROM dispositivos WHERE token = ?`,
      )
        .bind(t)
        .run();
    const { yaActualizaron } = await import('./versionesApp');
    expect(await yaActualizaron(m.DB, 'repartidor', '0.1.197')).toMatchObject({
      activos: 7,
      alDia: 6,
      basta: true,
    });
  });

  it('una versión todavía más nueva no apaga la alarma mientras la mínima sigue atrás', async () => {
    const m = mundo();
    await conMinimaVieja(m);
    await conductores(m, 21, '0.1.192');
    await conductores(m, 4, '0.1.197');
    await subirVersionPorUso(m.DB, {} as never);
    await pasaElPlazo(m);
    await subirVersionPorUso(m.DB, {} as never);
    expect(await alerta(m)).toBe('error');
    await conductores(m, 3, '0.1.198');
    await subirVersionPorUso(m.DB, {} as never);
    expect((await leer(m)).pendiente?.version).toBe('0.1.198');
    expect(await alerta(m)).toBe('error');
  });

  it('si llega otra versión antes de cumplirse el plazo, el plazo empieza de nuevo para ella', async () => {
    const m = mundo();
    await conMinimaVieja(m);
    await conductores(m, 4, '0.1.196');
    await subirVersionPorUso(m.DB);
    await m.DB.prepare(
      "UPDATE versiones_app SET pendiente_desde = datetime('now', '+1 hour')",
    ).run();
    await conductores(m, 4, '0.1.197');
    await subirVersionPorUso(m.DB);
    const v = await leer(m);
    expect(v).toMatchObject({ ultima: '0.1.197', minima: '0.1.188' });
    expect(v.pendiente?.version).toBe('0.1.197');
    const horas = await m.DB.prepare(
      "SELECT ROUND((julianday(pendiente_desde) - julianday('now')) * 24) AS h FROM versiones_app",
    ).first<{ h: number }>();
    expect(horas?.h).toBe(8);
  });

  it('la salida de emergencia: la mínima puesta a mano se respeta y borra lo pendiente', async () => {
    const m = mundo();
    const admin = await conMinimaVieja(m);
    await conductores(m, 9, '0.1.197');
    await subirVersionPorUso(m.DB);
    expect((await leer(m)).pendiente?.version).toBe('0.1.197');
    const r = await m.llamar(
      'PUT',
      '/datos/admin/versiones-app',
      { app: 'repartidor', ultima: '0.1.197', minima: '0.1.188' },
      admin.token,
    );
    expect(r.estado).toBe(200);
    expect(await leer(m)).toMatchObject({ ultima: '0.1.197', minima: '0.1.188', pendiente: null });
    await pasaElPlazo(m);
    expect(await subirVersionPorUso(m.DB)).toEqual([]);
    expect((await leer(m)).minima).toBe('0.1.188');
  });

  it('el aviso al celular va primero a los teléfonos en uso y dice desde cuándo será obligatoria', async () => {
    const enviados: { to: string; body: string }[] = [];
    usarTransporteAvisos(async (_u, init) => {
      const lote = JSON.parse(String(init.body)) as { to: string; body: string }[];
      enviados.push(...lote);
      return Response.json({ data: lote.map(() => ({ status: 'ok' })) });
    });
    try {
      const m = mundo();
      await conMinimaVieja(m);
      // 120 teléfonos sin uso desde hace un mes, registrados ANTES que los que trabajan hoy.
      const dormidos = await conductores(m, 120, '0.1.128');
      await m.DB.prepare(
        "UPDATE dispositivos SET visto_en = datetime('now', '-30 days') WHERE version = '0.1.128'",
      ).run();
      const activos = await conductores(m, 21, '0.1.192', 'en');
      await conductores(m, 9, '0.1.197');
      await subirVersionPorUso(m.DB);
      await avisarVersionNueva({} as never, m.DB);
      const avisados = new Set(enviados.map((e) => e.to));
      for (const t of activos) expect(avisados.has(t), t).toBe(true);
      expect(dormidos.filter((t) => avisados.has(t)).length).toBeLessThan(dormidos.length);
      const deActivo = enviados.find((e) => e.to === activos[0]);
      expect(deActivo?.body).toContain('from early morning you’ll need it to go online');
      const es = enviados.find((e) => dormidos.includes(e.to));
      expect(es?.body).toContain('desde la madrugada será necesaria para conectarte');
    } finally {
      usarTransporteAvisos(null);
    }
  });
  // Revisor, 26 dic 2026: la 0.1.197 era la última desde el 25 y casi todos los teléfonos ya tenían
  // la marca del aviso (sin plazo). Sin quitarla, el plazo corría en la base y nadie recibía nada.
  it('«Volver al automático» vuelve a avisar, ahora con el plazo, a los teléfonos atrasados ya avisados', async () => {
    const enviados: { to: string; body: string }[] = [];
    usarTransporteAvisos(async (_u, init) => {
      const lote = JSON.parse(String(init.body)) as { to: string; body: string }[];
      enviados.push(...lote);
      return Response.json({ data: lote.map(() => ({ status: 'ok' })) });
    });
    try {
      const m = mundo();
      const admin = await m.cuenta('admin', 'Soporte Divoox');
      await m.llamar(
        'PUT',
        '/datos/admin/versiones-app',
        { app: 'repartidor', ultima: '0.1.197', minima: '0.1.188' },
        admin.token,
      );
      const atrasados = await conductores(m, 3, '0.1.192');
      await conductores(m, 3, '0.1.197');
      // El aviso de siempre, sin plazo: los seis teléfonos quedan marcados.
      await avisarVersionNueva({} as never, m.DB);
      expect(enviados.map((e) => e.to).sort()).toEqual([...atrasados].sort());
      expect(enviados.every((e) => !e.body.includes('madrugada'))).toBe(true);
      enviados.length = 0;
      // Puesta a mano: el reloj no anuncia y nadie recibe nada más.
      await subirVersionPorUso(m.DB);
      await avisarVersionNueva({} as never, m.DB);
      expect(enviados).toEqual([]);
      const r = await m.llamar(
        'POST',
        '/datos/admin/versiones-app/automatico',
        { app: 'repartidor' },
        admin.token,
      );
      expect(r.estado).toBe(200);
      await subirVersionPorUso(m.DB);
      await avisarVersionNueva({} as never, m.DB);
      // Solo los atrasados, y con desde cuándo (C-LO-NUEVO-EN-TU-APP: Driver, de madrugada). Los que ya están al día no reciben nada.
      expect(enviados.map((e) => e.to).sort()).toEqual([...atrasados].sort());
      for (const e of enviados)
        expect(e.body).toContain('desde la madrugada será necesaria para conectarte');
      // Apretarlo otra vez no reenvía nada (ya no está puesta a mano).
      enviados.length = 0;
      await m.llamar(
        'POST',
        '/datos/admin/versiones-app/automatico',
        { app: 'repartidor' },
        admin.token,
      );
      await avisarVersionNueva({} as never, m.DB);
      expect(enviados).toEqual([]);
    } finally {
      usarTransporteAvisos(null);
    }
  });
});

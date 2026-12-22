import { beforeEach, describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { usarTransporteCorreo } from '../correo';
import { fechaEtapa } from './etapas';
import { reiniciarLimiteClaves } from './autorizacion';

/**
 * C-FLEX-ETAPAS-INTERNACIONALES (21 dic 2026): la empresa marca las etapas internacionales y sube la
 * foto del producto; todo queda en paquete_eventos (lo lee la app Divoox del comprador).
 */

type M = ReturnType<typeof mundo>;
const BASE = '/datos/v1/flex';
const ENV = {
  YAD_TOKEN: 'token-de-prueba-'.padEnd(40, 'x'),
  RELOJ_SECRETO: 'secreto-del-reloj-de-prueba-'.padEnd(40, 'y'),
};
let n = 0;

async function llamar(m: M, metodo: string, ruta: string, cuerpo?: unknown, token?: string) {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'cf-connecting-ip': `10.8.${n % 250}.${(n * 7) % 250}`,
    'idempotency-key': `k-${Date.now()}-${n++}`,
  };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await m.crudo(ruta, {
    method: metodo,
    headers,
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  return { estado: res.status, datos: (await res.json().catch(() => ({}))) as any };
}

async function escenario(m: M) {
  const dueno = await m.cuenta('cliente', 'Dueña importadora de China');
  await m.confirmarCorreo(dueno.id);
  const e = await llamar(
    m,
    'POST',
    `${BASE}/empresas`,
    { nombre: 'importadora de China', pais: 'US', moneda: 'USD' },
    dueno.token,
  );
  const id = e.datos.empresa.id as string;
  const centro = async (nombre: string) =>
    (
      await llamar(
        m,
        'POST',
        `${BASE}/empresas/${id}/centros`,
        { nombre, direccion: `${nombre} 1`, pais: 'US', ciudad: nombre, lat: 25.7, lng: -80.1 },
        dueno.token,
      )
    ).datos.centro.id as string;
  const caracas = await centro('Caracas');
  const bolivar = await centro('Bolivar');
  const hoja = [
    'reference,recipient,address,lat,lng,paquetes',
    'SC-1,Ana,Calle 1,25.7,-80.1,2',
    'SC-2,Beto,Calle 2,25.7,-80.1,1',
    'SC-3,Carla,Calle 3,25.7,-80.1,1',
  ].join('\n');
  const p = await llamar(
    m,
    'POST',
    `${BASE}/empresas/${id}/importaciones/previsualizar`,
    { csv: hoja },
    dueno.token,
  );
  const imp = p.datos.importacion.id as string;
  await llamar(m, 'POST', `${BASE}/empresas/${id}/importaciones/${imp}/confirmar`, {}, dueno.token);
  const codigos = (
    await m.DB.prepare(
      'SELECT p.codigo_etiqueta AS c FROM importacion_filas f JOIN paquetes p ON p.envio_id = f.envio_id WHERE f.importacion_id = ? ORDER BY p.rowid',
    )
      .bind(imp)
      .all<{ c: string }>()
  ).results.map((r) => r.c);
  // Sin el punto exacto (lo normal en una hoja que llega de China): la ubicación queda por confirmar.
  await m.DB.prepare(
    "UPDATE envios SET ubicacion_estado = 'pendiente' WHERE id IN (SELECT envio_id FROM importacion_filas WHERE importacion_id = ?)",
  )
    .bind(imp)
    .run();
  correos.length = 0;
  return { dueno, id, caracas, bolivar, imp, codigos };
}

beforeEach(() => {
  reiniciarLimiteClaves();
  usarTransporteCorreo(
    async () => new Response(JSON.stringify({ ok: true, id: 'c1' }), { status: 200 }),
  );
});
const correos: string[] = [];

const eventos = (m: M, tipo: string) =>
  m.DB.prepare(
    'SELECT paquete_id, metadatos_json, creado_en FROM paquete_eventos WHERE tipo = ? ORDER BY id',
  )
    .bind(tipo)
    .all<{ paquete_id: string; metadatos_json: string; creado_en: string }>()
    .then((r) => r.results);

const PNG = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  ),
  (ch) => ch.charCodeAt(0),
);

describe('Flex · etapas internacionales y foto del producto (C-FLEX-ETAPAS-INTERNACIONALES)', () => {
  it('marca una etapa a toda la importación una sola vez, sin cambiar el estado, y por códigos', async () => {
    const m = mundo(ENV);
    const { dueno, id, imp, codigos } = await escenario(m);
    const estados = async () =>
      (
        await m.DB.prepare('SELECT estado FROM paquetes WHERE empresa_id = ? ORDER BY rowid')
          .bind(id)
          .all<{ estado: string }>()
      ).results.map((x) => x.estado);
    const antes = await estados();
    const r = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/etapas`,
      { etapa: 'origen_recibido', importacionId: imp, ciudad: 'Yiwu', fecha: '2026-12-20' },
      dueno.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({ paquetes: 4, marcados: 4, yaEstaban: 0 });
    // Otra vez la misma etapa: no duplica.
    const otra = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/etapas`,
      { etapa: 'origen_recibido', importacionId: imp },
      dueno.token,
    );
    expect(otra.datos).toMatchObject({ paquetes: 4, marcados: 0, yaEstaban: 4 });
    const ev = await eventos(m, 'origen_recibido');
    expect(ev).toHaveLength(4);
    expect(JSON.parse(ev[0]!.metadatos_json)).toEqual({ ciudad: 'Yiwu' });
    expect(ev[0]!.creado_en).toBe('2026-12-20 12:00:00');
    expect(await estados()).toEqual(antes);
    // Por códigos (también la referencia del sistema de la empresa); lo que no existe se dice.
    const c = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/etapas`,
      { etapa: 'aduana_entrada', codigos: [codigos[0], 'sc-3', 'NO-EXISTE'] },
      dueno.token,
    );
    expect(c.estado).toBe(200);
    expect(c.datos).toMatchObject({ paquetes: 2, marcados: 2, noEncontrados: ['NO-EXISTE'] });
    // Una etapa que no existe o una fecha futura no pasan.
    expect(
      (
        await llamar(
          m,
          'POST',
          `${BASE}/empresas/${id}/etapas`,
          { etapa: 'en_la_luna', importacionId: imp },
          dueno.token,
        )
      ).estado,
    ).toBe(400);
    expect(
      (
        await llamar(
          m,
          'POST',
          `${BASE}/empresas/${id}/etapas`,
          { etapa: 'aduana_liberado', importacionId: imp, fecha: '2099-01-01' },
          dueno.token,
        )
      ).estado,
    ).toBe(400);
    // Otra empresa no marca paquetes ajenos.
    const otro = await m.cuenta('cliente', 'Otra empresa');
    await m.confirmarCorreo(otro.id);
    const e2 = await llamar(
      m,
      'POST',
      `${BASE}/empresas`,
      { nombre: 'Otra', pais: 'US', moneda: 'USD' },
      otro.token,
    );
    const ajeno = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${e2.datos.empresa.id}/etapas`,
      { etapa: 'aduana_liberado', codigos: [codigos[0]] },
      otro.token,
    );
    expect(ajeno.estado).toBe(404);
  }, 60_000);

  it('la foto del producto va al almacén privado y queda como evento foto_producto', async () => {
    const m = mundo(ENV);
    const { dueno, id, codigos } = await escenario(m);
    const res = await m.crudo(`${BASE}/empresas/${id}/paquetes/${codigos[0]}/foto-producto`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${dueno.token}`,
        'content-type': 'image/png',
        'idempotency-key': 'foto-1',
      },
      body: PNG,
    });
    expect(res.status, await res.clone().text()).toBe(201);
    const ev = await eventos(m, 'foto_producto');
    expect(ev).toHaveLength(1);
    expect(String(JSON.parse(ev[0]!.metadatos_json).clave).startsWith(`flex/producto/${id}/`)).toBe(
      true,
    );
    const malo = await m.crudo(`${BASE}/empresas/${id}/paquetes/${codigos[0]}/foto-producto`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${dueno.token}`,
        'content-type': 'image/png',
        'idempotency-key': 'foto-2',
      },
      body: new TextEncoder().encode('no es una foto'),
    });
    expect(malo.status).toBe(415);
  }, 60_000);

  it('la fecha de la etapa: hoy si no se dice, nunca futura ni de hace más de seis meses', () => {
    const ahora = new Date('2026-12-21T15:00:00Z');
    expect(fechaEtapa(undefined, ahora)).toBe('2026-12-21 15:00:00');
    expect(fechaEtapa('2026-12-19 08:30', ahora)).toBe('2026-12-19 08:30:00');
    expect(fechaEtapa('2027-01-01', ahora)).toBeNull();
    expect(fechaEtapa('2025-01-01', ahora)).toBeNull();
    expect(fechaEtapa('19/12/2026', ahora)).toBeNull();
  });
});

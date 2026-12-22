import { beforeEach, describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { usarTransporteCorreo } from '../correo';
import { reiniciarLimiteClaves } from './autorizacion';

/**
 * C-FLEX-UBICACION-LOTE (21 dic 2026): «confirma dónde recibes» para todo un lote de una vez, una sola
 * vez por envío, y solo al llegar al centro del país si la empresa lo tiene encendido.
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

const correos: string[] = [];
beforeEach(() => {
  reiniciarLimiteClaves();
  correos.length = 0;
  usarTransporteCorreo(async (_url, init) => {
    const b = JSON.parse(String(init?.body ?? '{}'));
    correos.push(String(b.to?.[0]?.address ?? ''));
    return new Response(JSON.stringify({ ok: true, id: 'c1' }), { status: 200 });
  });
});

const ponerCorreo = (m: M, imp: string, nombre: string, correo: string) =>
  m.DB.prepare(
    `UPDATE envios SET destinatario_correo = ? WHERE destinatario_nombre = ?
       AND id IN (SELECT envio_id FROM importacion_filas WHERE importacion_id = ?)`,
  )
    .bind(correo, nombre, imp)
    .run();

describe('Flex · ubicación por lote (C-FLEX-UBICACION-LOTE)', () => {
  it('pide la ubicación a todo el lote, sin repetir el aviso ni tocar lo ya confirmado', async () => {
    const m = mundo(ENV);
    const { dueno, id, imp } = await escenario(m);
    await ponerCorreo(m, imp, 'Ana', 'ana@ejemplo.com');
    await m.DB.prepare(
      `UPDATE envios SET ubicacion_estado = 'confirmada' WHERE destinatario_nombre = 'Carla'`,
    ).run();
    const ajuste = await llamar(
      m,
      'GET',
      `${BASE}/empresas/${id}/ubicacion-lote/ajuste`,
      undefined,
      dueno.token,
    );
    // En EE. UU. basta la dirección escrita: de fábrica, apagado.
    expect(ajuste.datos).toEqual({ automatico: false, deFabrica: false });
    const r = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/ubicacion-lote`,
      { importacionId: imp },
      dueno.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos.procesados).toBe(2);
    expect(r.datos.siguiente).toBeNull();
    expect(r.datos.enlaces.map((e: { destinatario: string }) => e.destinatario).sort()).toEqual([
      'Ana',
      'Beto',
    ]);
    expect(r.datos.enlaces[0].url).toMatch(/\/deliver\/[A-Za-z0-9_-]{20,}$/);
    expect(correos).toEqual(['ana@ejemplo.com']);
    // Otra vez: el MISMO enlace (el que ya se mandó sigue sirviendo) y ningún aviso repetido.
    const otra = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/ubicacion-lote`,
      { importacionId: imp },
      dueno.token,
    );
    expect(otra.datos.enlaces.map((e: { url: string }) => e.url).sort()).toEqual(
      r.datos.enlaces.map((e: { url: string }) => e.url).sort(),
    );
    expect(correos).toEqual(['ana@ejemplo.com']);
    // Otra empresa no pide nada sobre este lote.
    const ajena = await m.cuenta('cliente');
    await m.confirmarCorreo(ajena.id);
    const fuera = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/ubicacion-lote`,
      { importacionId: imp },
      ajena.token,
    );
    expect([403, 404]).toContain(fuera.estado);
  });

  it('encendido, se pide solo al recibir el paquete en el centro del país, no antes', async () => {
    const m = mundo(ENV);
    const { dueno, id, caracas, imp, codigos } = await escenario(m);
    await ponerCorreo(m, imp, 'Beto', 'beto@ejemplo.com');
    const put = await llamar(
      m,
      'PUT',
      `${BASE}/empresas/${id}/ubicacion-lote/ajuste`,
      { automatico: true },
      dueno.token,
    );
    expect(put.datos).toEqual({ automatico: true });
    const man = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos`,
      { nombre: 'Guía 1', centroDestinoId: caracas },
      dueno.token,
    );
    const mid = man.datos.manifiesto.id as string;
    await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos/${mid}/paquetes`,
      { importacionId: imp },
      dueno.token,
    );
    await llamar(m, 'POST', `${BASE}/empresas/${id}/manifiestos/${mid}/enviar`, {}, dueno.token);
    expect(correos).toEqual([]);
    // codigos[2] es el paquete de Beto (Ana lleva dos).
    const r = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos/${mid}/recibir`,
      { codigo: codigos[2] },
      dueno.token,
    );
    expect(r.datos.resultado).toBe('recibido');
    expect(correos).toEqual(['beto@ejemplo.com']);
    // Apagado, recibir otro no avisa.
    await llamar(
      m,
      'PUT',
      `${BASE}/empresas/${id}/ubicacion-lote/ajuste`,
      { automatico: false },
      dueno.token,
    );
    await ponerCorreo(m, imp, 'Carla', 'carla@ejemplo.com');
    await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos/${mid}/recibir`,
      { codigo: codigos[3] },
      dueno.token,
    );
    expect(correos).toEqual(['beto@ejemplo.com']);
  });
});

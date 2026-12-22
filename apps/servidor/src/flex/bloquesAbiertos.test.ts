import { beforeEach, describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { usarTransporteCorreo } from '../correo';
import { reiniciarLimiteClaves } from './autorizacion';

/**
 * C-FLEX-BLOQUES-ABIERTOS (21 dic 2026): la empresa publica una ruta como bloque abierto, los
 * conductores de moto cerca del centro la ven en Driver y el primero que la toma se la queda.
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

const manana = () => {
  const d = new Date(Date.now() + 24 * 3600_000);
  const f = d.toISOString().slice(0, 10);
  return { desde: `${f}T09:00`, hasta: `${f}T12:00` };
};

async function conductorConMoto(m: M, nombre: string, lat: number, lng: number, moto = true) {
  const rep = await m.cuenta('repartidor', nombre);
  const con = await m.llamar(
    'POST',
    '/datos/repartidor/conectar',
    { conectado: true, lat, lng },
    rep.token,
  );
  expect(con.estado).toBe(200);
  if (moto)
    await m.DB.prepare(
      "INSERT INTO vehiculos (id, conductor_id, tipo, placa, estado, aprobado_en) VALUES (?, ?, 'moto', ?, 'aprobado', datetime('now'))",
    )
      .bind(crypto.randomUUID(), rep.id, `M${Math.floor(Math.random() * 1e6)}`)
      .run();
  return rep;
}

async function rutaPublicable(m: M) {
  const esc = await escenario(m);
  const { results } = await m.DB.prepare(
    'SELECT envio_id FROM importacion_filas WHERE importacion_id = ? AND envio_id IS NOT NULL',
  )
    .bind(esc.imp)
    .all<{ envio_id: string }>();
  const ruta = await llamar(
    m,
    'POST',
    `${BASE}/empresas/${esc.id}/rutas`,
    {
      nombre: 'Bloque Caracas mañana',
      envioIds: results.map((x) => x.envio_id),
      centroId: esc.caracas,
    },
    esc.dueno.token,
  );
  expect(ruta.estado).toBe(201);
  return { ...esc, rutaId: (ruta.datos.ruta?.id ?? ruta.datos.id) as string };
}

describe('Flex · bloques abiertos (C-FLEX-BLOQUES-ABIERTOS)', () => {
  it('apagado no se publica; encendido, el conductor de moto cerca lo ve y el lejano o sin moto no', async () => {
    const m = mundo(ENV);
    const { dueno, id, rutaId } = await rutaPublicable(m);
    const h = manana();
    const cuerpo = { bloqueDesde: h.desde, bloqueHasta: h.hasta, pagoBloque: 4500 };
    const apagado = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/rutas/${rutaId}/bloque-abierto`,
      cuerpo,
      dueno.token,
    );
    expect(apagado.estado).toBe(409);
    const aj = await llamar(
      m,
      'PUT',
      `${BASE}/empresas/${id}/bloques-abiertos/ajuste`,
      { encendido: true },
      dueno.token,
    );
    expect(aj.datos).toEqual({ encendido: true });
    const pub = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/rutas/${rutaId}/bloque-abierto`,
      cuerpo,
      dueno.token,
    );
    expect(pub.estado).toBe(201);

    const cerca = await conductorConMoto(m, 'Moto Cerca', 25.72, -80.12);
    const lista = await m.llamar('GET', `${BASE}/conductor/bloques`, undefined, cerca.token);
    expect(lista.datos.bloques).toHaveLength(1);
    expect(lista.datos.bloques[0]).toMatchObject({
      rutaId,
      pagoBloque: 4500,
      moneda: 'USD',
      // C-OFERTA-EN-MILLAS: Driver dice la distancia en la unidad del país de la empresa.
      pais: 'US',
      paquetes: 4,
    });

    const lejos = await conductorConMoto(m, 'Moto Lejos', 28.5, -81.4);
    expect(
      (await m.llamar('GET', `${BASE}/conductor/bloques`, undefined, lejos.token)).datos.bloques,
    ).toEqual([]);
    const sinMoto = await conductorConMoto(m, 'Sin Moto', 25.72, -80.12, false);
    const vacia = await m.llamar('GET', `${BASE}/conductor/bloques`, undefined, sinMoto.token);
    expect(vacia.datos).toEqual({ bloques: [], motivo: 'sin_moto' });
    const tomaSinMoto = await m.llamar(
      'POST',
      `${BASE}/conductor/bloques/${rutaId}/tomar`,
      {},
      sinMoto.token,
      {
        'idempotency-key': crypto.randomUUID(),
      },
    );
    expect(tomaSinMoto.estado).toBe(403);

    // Retirado, ya no se ve.
    await llamar(
      m,
      'DELETE',
      `${BASE}/empresas/${id}/rutas/${rutaId}/bloque-abierto`,
      undefined,
      dueno.token,
    );
    expect(
      (await m.llamar('GET', `${BASE}/conductor/bloques`, undefined, cerca.token)).datos.bloques,
    ).toEqual([]);
  });

  it('dos conductores lo toman a la vez: uno se lo queda, la ruta queda aceptada y él ocupado', async () => {
    const m = mundo(ENV);
    const { dueno, id, rutaId } = await rutaPublicable(m);
    const h = manana();
    await llamar(
      m,
      'PUT',
      `${BASE}/empresas/${id}/bloques-abiertos/ajuste`,
      { encendido: true },
      dueno.token,
    );
    await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/rutas/${rutaId}/bloque-abierto`,
      { bloqueDesde: h.desde, bloqueHasta: h.hasta, pagoBloque: 4500 },
      dueno.token,
    );
    const a = await conductorConMoto(m, 'Ana Moto', 25.71, -80.11);
    const b = await conductorConMoto(m, 'Beto Moto', 25.69, -80.09);
    const tomar = (t: string) =>
      m.llamar('POST', `${BASE}/conductor/bloques/${rutaId}/tomar`, {}, t, {
        'idempotency-key': crypto.randomUUID(),
      });
    const [ra, rb] = await Promise.all([tomar(a.token), tomar(b.token)]);
    expect([ra.estado, rb.estado].sort()).toEqual([200, 409]);
    const ganador = ra.estado === 200 ? a : b;
    const ruta = await m.DB.prepare('SELECT estado, conductor_id FROM rutas_flex WHERE id = ?')
      .bind(rutaId)
      .first<{ estado: string; conductor_id: string }>();
    expect(ruta).toEqual({ estado: 'aceptada', conductor_id: ganador.id });
    const ocupado = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM conductor_ocupacion WHERE conductor_id = ? AND tipo = 'ruta_flex'",
    )
      .bind(ganador.id)
      .first<{ n: number }>();
    expect(ocupado?.n).toBe(1);
    const asignados = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM ruta_paquetes rq JOIN paquetes p ON p.id = rq.paquete_id WHERE rq.ruta_id = ? AND p.estado = 'asignado'",
    )
      .bind(rutaId)
      .first<{ n: number }>();
    expect(asignados?.n).toBe(4);
    // Ya tomado, desaparece de la lista de los demás.
    const otro = ra.estado === 200 ? b : a;
    expect(
      (await m.llamar('GET', `${BASE}/conductor/bloques`, undefined, otro.token)).datos.bloques,
    ).toEqual([]);
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { usarTransporteCorreo } from '../correo';
import { reiniciarLimiteClaves } from './autorizacion';

/**
 * C-FLEX-MANIFIESTO y C-FLEX-TRONCAL (21 dic 2026, importadora de China): la lista de carga de un embarque, su
 * recepción por escaneo en el centro de destino (llegó, falta, sobra) y el traslado entre centros.
 */

type M = ReturnType<typeof mundo>;
const BASE = '/datos/v1/flex';
const ENV = { YAD_TOKEN: 'token-de-prueba-'.padEnd(40, 'x') };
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
  return { dueno, id, caracas, bolivar, imp, codigos };
}

beforeEach(() => {
  reiniciarLimiteClaves();
  usarTransporteCorreo(
    async () => new Response(JSON.stringify({ ok: true, id: 'c1' }), { status: 200 }),
  );
});

describe('Flex · manifiesto de carga y recepción (C-FLEX-MANIFIESTO)', () => {
  it('se arma desde la importación, sale, y al recibir se sabe qué llegó, qué falta y qué sobra', async () => {
    const m = mundo(ENV);
    const { dueno, id, caracas, imp, codigos } = await escenario(m);
    expect(codigos).toHaveLength(4);
    const man = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos`,
      {
        nombre: 'Guía aérea 999-123',
        centroDestinoId: caracas,
        referenciaCarga: '999-12345678',
        bultos: 2,
      },
      dueno.token,
    );
    expect(man.estado).toBe(201);
    const mid = man.datos.manifiesto.id as string;
    const ag = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos/${mid}/paquetes`,
      { importacionId: imp, bulto: 'CAJA-1' },
      dueno.token,
    );
    expect(ag.datos).toMatchObject({ agregados: 4, total: 4, faltan: 4 });
    // Un paquete no va en dos manifiestos abiertos a la vez.
    const otro = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos`,
      { nombre: 'Otro', centroDestinoId: caracas },
      dueno.token,
    );
    const dup = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos/${otro.datos.manifiesto.id}/paquetes`,
      { importacionId: imp },
      dueno.token,
    );
    expect(dup.datos.agregados).toBe(0);
    // El PDF y el CSV salen de esta lista.
    const lista = await llamar(
      m,
      'GET',
      `${BASE}/empresas/${id}/manifiestos/${mid}/paquetes`,
      undefined,
      dueno.token,
    );
    expect(lista.datos.paquetes).toHaveLength(4);
    expect(lista.datos.paquetes[0]).toMatchObject({
      bulto: 'CAJA-1',
      referenciaExterna: 'SC-1',
      destinatario: 'Ana',
    });
    const sale = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos/${mid}/enviar`,
      {},
      dueno.token,
    );
    expect(sale.datos.manifiesto.estado).toBe('en_camino');
    // En el centro: escanea el QR «dvx:» de cuatro paquetes (uno dos veces) y uno ajeno.
    const r1 = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos/${mid}/recibir`,
      { codigo: `dvx:${codigos[0]}` },
      dueno.token,
    );
    expect(r1.datos).toMatchObject({ resultado: 'recibido', recibidos: 1, faltan: 3 });
    const r1b = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos/${mid}/recibir`,
      { codigo: codigos[0] },
      dueno.token,
    );
    expect(r1b.datos.resultado).toBe('ya_recibido');
    for (const c of codigos.slice(1, 3))
      await llamar(
        m,
        'POST',
        `${BASE}/empresas/${id}/manifiestos/${mid}/recibir`,
        { codigo: c },
        dueno.token,
      );
    const ajeno = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos/${mid}/recibir`,
      { codigo: 'NOEXISTE123' },
      dueno.token,
    );
    expect(ajeno.datos).toMatchObject({ resultado: 'desconocido', sobrantes: 1 });
    const estado = await m.DB.prepare('SELECT estado FROM paquetes WHERE codigo_etiqueta = ?')
      .bind(codigos[0])
      .first<{ estado: string }>();
    expect(estado?.estado).toBe('registrado_centro');
    const ficha = await llamar(
      m,
      'GET',
      `${BASE}/empresas/${id}/manifiestos/${mid}`,
      undefined,
      dueno.token,
    );
    expect(ficha.datos.manifiesto).toMatchObject({
      total: 4,
      recibidos: 3,
      faltan: 1,
      sobrantes: 1,
    });
    expect(ficha.datos.faltan).toEqual([expect.objectContaining({ codigoEtiqueta: codigos[3] })]);
    const cierre = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos/${mid}/cerrar`,
      {},
      dueno.token,
    );
    expect(cierre.datos.manifiesto).toMatchObject({ estado: 'recibido', faltan: 1 });
    // Las etiquetas del lote completo salen de a 500, con sus piezas («1 de 2», «2 de 2»).
    const et = await llamar(
      m,
      'GET',
      `${BASE}/empresas/${id}/etiquetas-lote?importacion=${imp}`,
      undefined,
      dueno.token,
    );
    expect(
      et.datos.etiquetas.map((e: { pieza: number; total: number }) => `${e.pieza}/${e.total}`),
    ).toEqual(['1/2', '2/2', '1/1', '1/1']);
    expect(et.datos.siguiente).toBeNull();
  });

  it('otra empresa no ve ni toca el manifiesto', async () => {
    const m = mundo(ENV);
    const { dueno, id, caracas } = await escenario(m);
    const man = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos`,
      { nombre: 'X', centroDestinoId: caracas },
      dueno.token,
    );
    const ajena = await m.cuenta('cliente');
    await m.confirmarCorreo(ajena.id);
    expect(
      (
        await llamar(
          m,
          'GET',
          `${BASE}/empresas/${id}/manifiestos/${man.datos.manifiesto.id}`,
          undefined,
          ajena.token,
        )
      ).estado,
    ).toBe(404);
  });
});

describe('Flex · traslado entre centros (C-FLEX-TRONCAL)', () => {
  it('solo lleva lo que está en el centro de salida y, al recibirlo, el envío queda en el de llegada', async () => {
    const m = mundo(ENV);
    const { dueno, id, caracas, bolivar, imp, codigos } = await escenario(m);
    // Primero llega a Caracas (manifiesto de origen).
    const o = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos`,
      { nombre: 'China→Caracas', centroDestinoId: caracas },
      dueno.token,
    );
    const oid = o.datos.manifiesto.id as string;
    await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos/${oid}/paquetes`,
      { importacionId: imp },
      dueno.token,
    );
    for (const c of codigos.slice(0, 3))
      await llamar(
        m,
        'POST',
        `${BASE}/empresas/${id}/manifiestos/${oid}/recibir`,
        { codigo: c },
        dueno.token,
      );
    await llamar(m, 'POST', `${BASE}/empresas/${id}/manifiestos/${oid}/cerrar`, {}, dueno.token);
    // Traslado de Caracas a Bolívar: entran solo los que están en Caracas.
    const t = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos`,
      {
        nombre: 'Caracas→Bolívar',
        tipo: 'troncal',
        centroOrigenId: caracas,
        centroDestinoId: bolivar,
        transportista: 'Camión 3',
      },
      dueno.token,
    );
    expect(t.estado).toBe(201);
    const tid = t.datos.manifiesto.id as string;
    const ag = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos/${tid}/paquetes`,
      { codigos },
      dueno.token,
    );
    expect(ag.datos.agregados).toBe(3);
    await llamar(m, 'POST', `${BASE}/empresas/${id}/manifiestos/${tid}/enviar`, {}, dueno.token);
    const ev = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM paquete_eventos WHERE tipo = 'traslado_salida'",
    ).first<{ n: number }>();
    expect(ev?.n).toBe(3);
    const r = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos/${tid}/recibir`,
      { codigo: codigos[2] },
      dueno.token,
    );
    expect(r.datos.resultado).toBe('recibido');
    const envio = await m.DB.prepare(
      'SELECT e.centro_id FROM envios e JOIN paquetes p ON p.envio_id = e.id WHERE p.codigo_etiqueta = ?',
    )
      .bind(codigos[2])
      .first<{ centro_id: string }>();
    expect(envio?.centro_id).toBe(bolivar);
    // Lo que va en el camión no sale a ruta; lo que ya llegó, sí (C-FLEX-TRONCAL).
    const envioDe = async (codigo: string) =>
      (
        await m.DB.prepare('SELECT envio_id FROM paquetes WHERE codigo_etiqueta = ?')
          .bind(codigo)
          .first<{ envio_id: string }>()
      )?.envio_id;
    const enCamino = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/rutas`,
      { nombre: 'Ruta Bolívar', envioIds: [await envioDe(codigos[0]!)] },
      dueno.token,
    );
    expect(enCamino.estado).toBe(409);
    const llego = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/rutas`,
      { nombre: 'Ruta Bolívar', envioIds: [await envioDe(codigos[2]!)] },
      dueno.token,
    );
    expect(llego.estado).toBe(201);
    // Sin centro de salida, un traslado no se crea.
    const mal = await llamar(
      m,
      'POST',
      `${BASE}/empresas/${id}/manifiestos`,
      { nombre: 'Y', tipo: 'troncal', centroDestinoId: bolivar },
      dueno.token,
    );
    expect(mal.estado).toBe(400);
  });
});

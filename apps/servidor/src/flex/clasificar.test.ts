import { describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { codigoEscaneado } from './clasificar';

/**
 * C-FLEX-CLASIFICAR: lote → grupos → bolsas (subgrupos) → «Recibir» escaneando → «Cerrar bolsa»
 * crea la ruta en orden. SQLite en memoria, sin dinero.
 */
type M = ReturnType<typeof mundo>;
const B = '/datos/v1/flex';
let n = 0;
async function llamar(m: M, metodo: string, ruta: string, cuerpo?: unknown, token?: string) {
  n++;
  const res = await m.crudo(ruta, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.9.${n % 250}.${(n * 11) % 250}`,
      'idempotency-key': `c-${Date.now()}-${n}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  return { estado: res.status, datos: (await res.json().catch(() => ({}))) as any };
}

/** Empresa con centro en Miami y un lote con dos corredores (norte y sur) de 15 envíos cada uno. */
async function escenario(m: M) {
  const dueno = await m.cuenta('cliente', 'Dueña Paquetes Sur');
  await m.DB.prepare("UPDATE usuarios SET correo_confirmado_en = datetime('now') WHERE id = ?")
    .bind(dueno.id)
    .run();
  const e = await llamar(
    m,
    'POST',
    `${B}/empresas`,
    { nombre: 'Paquetes Sur', pais: 'US', moneda: 'USD' },
    dueno.token,
  );
  const id = e.datos.empresa.id as string;
  const centro = await llamar(
    m,
    'POST',
    `${B}/empresas/${id}/centros`,
    {
      nombre: 'Bodega',
      direccion: '1 NW 1st',
      pais: 'US',
      ciudad: 'Miami',
      lat: 25.77,
      lng: -80.19,
    },
    dueno.token,
  );
  const centroId = centro.datos.centro.id as string;
  const envios = [
    ...Array.from({ length: 15 }, (_, i) => ({
      nombre: `Norte ${i + 1}`,
      lat: 25.77 + (i + 1) / 200,
    })),
    ...Array.from({ length: 15 }, (_, i) => ({
      nombre: `Sur ${i + 1}`,
      lat: 25.77 - (i + 1) / 200,
    })),
  ].map((x) => ({
    centroId,
    destinatarioNombre: x.nombre,
    destinatarioTelefono: '3050000000',
    direccion: `${x.nombre} Main St, Miami`,
    lat: x.lat,
    lng: -80.19,
    paquetes: [{ descripcion: 'Caja' }],
  }));
  const r = await llamar(
    m,
    'POST',
    `${B}/empresas/${id}/envios/lote`,
    { envios: [...envios.slice(0, 25)] },
    dueno.token,
  );
  const r2 = await llamar(
    m,
    'POST',
    `${B}/empresas/${id}/envios/lote`,
    { envios: [...envios.slice(25)] },
    dueno.token,
  );
  expect([r.estado, r2.estado]).toEqual([201, 201]);
  const lote = await llamar(
    m,
    'POST',
    `${B}/empresas/${id}/lotes`,
    { nombre: 'Lote 01', centroId },
    dueno.token,
  );
  const loteId = lote.datos.lote.id as string;
  const { results } = await m.DB.prepare(
    'SELECT p.id, p.codigo_etiqueta, e.destinatario_nombre AS nombre FROM paquetes p JOIN envios e ON e.id = p.envio_id WHERE p.empresa_id = ?',
  )
    .bind(id)
    .all<{ id: string; codigo_etiqueta: string; nombre: string }>();
  const agregar = await llamar(
    m,
    'POST',
    `${B}/empresas/${id}/lotes/${loteId}/paquetes`,
    { paqueteIds: results.map((p) => p.id) },
    dueno.token,
  );
  expect(agregar.estado).toBeLessThan(300);
  const etiqueta = (nombre: string) => results.find((p) => p.nombre === nombre)!.codigo_etiqueta;
  return { m, token: dueno.token, id, centroId, loteId, etiqueta, paquetes: results };
}

describe('C-FLEX-CLASIFICAR: clasificar el lote en el almacén', () => {
  it('arma un grupo por corredor y bolsas seguidas de 10', async () => {
    const s = await escenario(mundo());
    const r = await llamar(
      s.m,
      'POST',
      `${B}/empresas/${s.id}/lotes/${s.loteId}/clasificar`,
      { porSubgrupo: 10 },
      s.token,
    );
    expect(r.estado).toBe(201);
    expect(r.datos.grupos).toHaveLength(2);
    for (const g of r.datos.grupos) {
      expect(g.subgrupos.map((x: any) => [x.letra, x.total])).toEqual([
        ['A', 10],
        ['B', 5],
      ]);
      const nombres = g.subgrupos.flatMap((x: any) => x.paquetes.map((p: any) => p.destinatario));
      expect(new Set(nombres.map((x: string) => x.split(' ')[0])).size).toBe(1);
      // La bolsa A son las 10 paradas más cercanas al centro, en orden.
      expect(g.subgrupos[0].paquetes.map((p: any) => Number(p.destinatario.split(' ')[1]))).toEqual(
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      );
      expect(g.subgrupos[0].paquetes[6].codigoGrande).toBe(`G${g.numero}-A·07`);
    }
  });

  it('«Recibir» dice el grupo, la bolsa y la posición; lo ajeno se rechaza claro', async () => {
    const s = await escenario(mundo());
    await llamar(
      s.m,
      'POST',
      `${B}/empresas/${s.id}/lotes/${s.loteId}/clasificar`,
      { porSubgrupo: 10 },
      s.token,
    );
    const r = await llamar(
      s.m,
      'POST',
      `${B}/empresas/${s.id}/lotes/${s.loteId}/recibir`,
      { codigo: `https://divoox.com/track/${s.etiqueta('Norte 3')}` },
      s.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos.destino).toMatchObject({ letra: 'A', posicion: 3 });
    expect(r.datos.frase.es).toMatch(/^Grupo \d, [a-z]+\. Bolsa A\. Número 3\.$/);
    expect(r.datos.yaRecibido).toBe(false);
    const otra = await llamar(
      s.m,
      'POST',
      `${B}/empresas/${s.id}/lotes/${s.loteId}/recibir`,
      { codigo: s.etiqueta('Norte 3') },
      s.token,
    );
    expect(otra.datos.yaRecibido).toBe(true);
    const nada = await llamar(
      s.m,
      'POST',
      `${B}/empresas/${s.id}/lotes/${s.loteId}/recibir`,
      { codigo: 'NOEXISTE123' },
      s.token,
    );
    expect(nada.estado).toBe(404);
  });

  it('una bolsa no se cierra con faltantes; completa, nace su ruta EN ORDEN y ya no se reclasifica', async () => {
    const s = await escenario(mundo());
    const c = await llamar(
      s.m,
      'POST',
      `${B}/empresas/${s.id}/lotes/${s.loteId}/clasificar`,
      { porSubgrupo: 10 },
      s.token,
    );
    const norte = c.datos.grupos.find((g: any) =>
      g.subgrupos[0].paquetes[0].destinatario.startsWith('Norte'),
    );
    const bolsa = norte.subgrupos[0];
    const cerrar = () =>
      llamar(s.m, 'POST', `${B}/empresas/${s.id}/subgrupos/${bolsa.id}/cerrar`, {}, s.token);
    expect((await cerrar()).estado).toBe(409);
    // Se escanean en desorden: el orden de la ruta sale de la bolsa, no del escaneo.
    for (const p of [...bolsa.paquetes].reverse())
      await llamar(
        s.m,
        'POST',
        `${B}/empresas/${s.id}/lotes/${s.loteId}/recibir`,
        { codigo: p.codigoEtiqueta },
        s.token,
      );
    const r = await cerrar();
    expect(r.estado).toBe(201);
    expect(r.datos.paradas.map((p: any) => p.destinatario)).toEqual(
      Array.from({ length: 10 }, (_, i) => `Norte ${i + 1}`),
    );
    expect((await cerrar()).estado).toBe(409);
    const otra = await llamar(
      s.m,
      'POST',
      `${B}/empresas/${s.id}/lotes/${s.loteId}/clasificar`,
      {},
      s.token,
    );
    expect(otra.estado).toBe(409);
    const ruta = await s.m.DB.prepare('SELECT nombre, lote_id, estado FROM rutas_flex WHERE id = ?')
      .bind(r.datos.rutaId)
      .first<{ nombre: string; lote_id: string; estado: string }>();
    expect(ruta).toMatchObject({ lote_id: s.loteId, estado: 'borrador' });
    expect(ruta!.nombre).toMatch(/^Lote 01 · G\d-A$/);
  });

  it('cerrar sin los faltantes los deja aparte y la ruta lleva solo lo recibido', async () => {
    const s = await escenario(mundo());
    const c = await llamar(
      s.m,
      'POST',
      `${B}/empresas/${s.id}/lotes/${s.loteId}/clasificar`,
      { porSubgrupo: 10 },
      s.token,
    );
    const bolsa = c.datos.grupos[0].subgrupos[1];
    for (const p of bolsa.paquetes.slice(0, 3))
      await llamar(
        s.m,
        'POST',
        `${B}/empresas/${s.id}/lotes/${s.loteId}/recibir`,
        { codigo: p.codigoEtiqueta },
        s.token,
      );
    const r = await llamar(
      s.m,
      'POST',
      `${B}/empresas/${s.id}/subgrupos/${bolsa.id}/cerrar`,
      { sinLosFaltantes: true },
      s.token,
    );
    expect(r.estado).toBe(201);
    expect(r.datos.paradas).toHaveLength(3);
    expect(r.datos.apartados).toHaveLength(2);
    const v = await llamar(
      s.m,
      'GET',
      `${B}/empresas/${s.id}/lotes/${s.loteId}/clasificacion`,
      undefined,
      s.token,
    );
    expect(v.datos.aparte).toHaveLength(2);
  });

  it('otra empresa no ve ni toca el lote', async () => {
    const s = await escenario(mundo());
    const otro = await s.m.cuenta('cliente', 'Otra Persona');
    const r = await llamar(
      s.m,
      'POST',
      `${B}/empresas/${s.id}/lotes/${s.loteId}/clasificar`,
      {},
      otro.token,
    );
    expect(r.estado).toBeGreaterThanOrEqual(403);
  });

  it('el código escaneado sale limpio del QR o de la pistola', () => {
    expect(codigoEscaneado('https://divoox.com/track/ABC123XYZ')).toBe('ABC123XYZ');
    expect(codigoEscaneado('  ABC123XYZ\n')).toBe('ABC123XYZ');
  });

  it('lo apartado se mueve a mano al final de una bolsa abierta; a una cerrada, no', async () => {
    const s = await escenario(mundo());
    await s.m.DB.prepare(
      "UPDATE envios SET lat = 10.5, lng = -66.9 WHERE destinatario_nombre = 'Sur 15'",
    ).run();
    const c = await llamar(
      s.m,
      'POST',
      `${B}/empresas/${s.id}/lotes/${s.loteId}/clasificar`,
      { porSubgrupo: 10 },
      s.token,
    );
    expect(c.datos.fueraDeZona.map((p: any) => p.destinatario)).toEqual(['Sur 15']);
    const bolsa = c.datos.grupos[0].subgrupos[1];
    const lejos = c.datos.fueraDeZona[0].paqueteId;
    const r = await llamar(
      s.m,
      'POST',
      `${B}/empresas/${s.id}/lotes/${s.loteId}/paquetes/${lejos}/mover`,
      { subgrupoId: bolsa.id },
      s.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos.fueraDeZona).toHaveLength(0);
    const movida = r.datos.grupos[0].subgrupos[1];
    expect(movida.paquetes.at(-1)).toMatchObject({
      destinatario: 'Sur 15',
      posicion: bolsa.total + 1,
    });
    // A una bolsa cerrada no entra nada.
    const a = c.datos.grupos[1].subgrupos[0];
    for (const p of a.paquetes)
      await llamar(
        s.m,
        'POST',
        `${B}/empresas/${s.id}/lotes/${s.loteId}/recibir`,
        { codigo: p.codigoEtiqueta },
        s.token,
      );
    await llamar(s.m, 'POST', `${B}/empresas/${s.id}/subgrupos/${a.id}/cerrar`, {}, s.token);
    const otra = await llamar(
      s.m,
      'POST',
      `${B}/empresas/${s.id}/lotes/${s.loteId}/paquetes/${lejos}/mover`,
      { subgrupoId: a.id },
      s.token,
    );
    expect(otra.estado).toBe(409);
  });
});

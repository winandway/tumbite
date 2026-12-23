import { describe, expect, it } from 'vitest';
import { equivalenteLocal } from '@tumbite/compartido';
import { FOTO_PRUEBA } from './pruebas/ayuda';
import { mundo } from './pruebas/agentesMundo';
import { reintentarArchivosPorBorrar } from './archivosPorBorrar';
import { avisosDeRecargas, contadorRecargas, vigilarRecargas } from './recargasPagoMovil';

/**
 * C-RECARGA-PAGO-MOVIL (13 dic 2026, Richard) — Venezuela. De punta a punta: el conductor paga al pago
 * móvil de su Gerente, toca «Ya pagué» con la captura; la solicitud llega a la bandeja del Gerente;
 * «Sí llegó» acredita una sola vez (aunque se toque dos veces), «No llegó» lleva su motivo; la
 * referencia no se repite; sin saldo para vender no aparece «Ya pagué»; a los 30 minutos se recuerda
 * y a la hora sube a Gerencia.
 */
const TASA = 400;
let red = 0;
const otraRed = () => `10.31.${Math.floor(++red / 200)}.${(red % 200) + 1}`;

async function listo(o: { pagaEn?: 'USD' | 'VES'; fondo?: number; sinPagoMovil?: boolean } = {}) {
  const m = await mundo();
  await m.DB.prepare(
    `INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours'), 'bcv', ${TASA})`,
  ).run();
  expect((await m.ciudad({ pagaEn: o.pagaEn ?? 'USD' })).estado).toBe(200);
  const a = await m.agente('Gerente De Ejemplo');
  if (o.fondo) expect((await m.fondo(a.id, o.fondo, 'ZELLE-0009')).estado).toBe(200);
  if (!o.sinPagoMovil)
    await m.DB.prepare(
      "INSERT INTO gerente_contacto (usuario_id, pm_banco, pm_telefono, pm_documento) VALUES (?, '0102', '04140000000', 'V-00000000')",
    )
      .bind(a.usuarioId)
      .run();
  const c = await m.conductor('Conductor De Ejemplo');
  const token = (c as { token: string }).token;
  const estado = () =>
    m.e.m.llamar('GET', '/datos/repartidor/recargas-pago-movil', undefined, token);
  const captura = async () => {
    const res = await m.e.m.crudo('/datos/repartidor/recargas-pago-movil/captura', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'image/webp',
        // Cada subida desde su propia red: el límite de 10 por minuto no cruza entre pruebas.
        'cf-connecting-ip': otraRed(),
      },
      body: FOTO_PRUEBA as BodyInit,
    });
    expect(res.status).toBe(201);
    return ((await res.json()) as { captura: string }).captura;
  };
  const yaPague = async (cuerpo: Record<string, unknown> = {}) =>
    m.e.m.llamar(
      'POST',
      '/datos/repartidor/recargas-pago-movil',
      {
        monto: 500,
        pagadoEn: 'VES',
        tasaVista: TASA,
        referencia: `REF${Math.floor(Math.random() * 1e8)}`,
        bancoOrigen: '0105',
        captura: await captura(),
        ...cuerpo,
      },
      token,
    );
  const bandeja = () => m.como(a.cookie, 'GET', 'recharges');
  const aprobar = (id: string) =>
    m.como(a.cookie, 'POST', `recharges/${id}/approve`, { pin: '2580' });
  const rechazar = (id: string, motivo = 'No aparece en mi banco') =>
    m.como(a.cookie, 'POST', `recharges/${id}/reject`, { motivo });
  const saldo = async () =>
    Number(
      (
        await m.DB.prepare(
          "SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE cuenta_id = ? AND bolsillo = 'prepago'",
        )
          .bind(c.id)
          .first<{ s: number }>()
      )?.s ?? 0,
    );
  return { m, a, c, token, estado, yaPague, bandeja, aprobar, rechazar, saldo };
}

const envDe = (p: { m: { DB: D1Database } }) => ({ DB: p.m.DB }) as never;

describe('C-RECARGA-PAGO-MOVIL: de punta a punta', () => {
  it('pedir, verla en la bandeja con su captura, aprobar: el saldo llega UNA vez aunque toque dos', async () => {
    const p = await listo({ fondo: 20_000 });
    const e = await p.estado();
    expect(e.datos).toMatchObject({ disponible: true, minimo: 200 });
    expect(e.datos.receptor.pagoMovil).toMatchObject({ banco: '0102' });
    const r = await p.yaPague();
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.recarga).toMatchObject({
      estado: 'pendiente',
      bs: equivalenteLocal(500, TASA),
      tasa: TASA,
    });
    const b = await p.bandeja();
    expect(b.datos.pendientes).toHaveLength(1);
    expect(b.datos.pendientes[0]).toMatchObject({
      monto: 500,
      pagadoEn: 'VES',
      bancoOrigen: '0105',
    });
    const foto = await p.m.e.m.crudo(`/datos/agent/recharges/${r.datos.recarga.id}/photo`, {
      headers: { cookie: p.a.cookie },
    });
    expect(foto.status).toBe(200);
    const [uno, dos] = await Promise.all([
      p.aprobar(r.datos.recarga.id),
      p.aprobar(r.datos.recarga.id),
    ]);
    expect(uno.estado, JSON.stringify(uno.datos)).toBe(200);
    expect(dos.estado, JSON.stringify(dos.datos)).toBe(200);
    expect(await p.saldo()).toBe(500);
    expect((await p.aprobar(r.datos.recarga.id)).estado).toBe(200);
    expect(await p.saldo()).toBe(500);
    const venta = await p.m.DB.prepare(
      'SELECT paga_en, ref_tasa, ref_monto, medio FROM ventas_saldo_agente',
    ).all();
    expect(venta.results).toEqual([
      {
        paga_en: 'VES',
        ref_tasa: TASA,
        ref_monto: equivalenteLocal(500, TASA),
        medio: 'pago_movil',
      },
    ]);
    expect((await p.estado()).datos.recargas[0].estado).toBe('aprobada');
    expect((await p.bandeja()).datos.pendientes).toHaveLength(0);
  });

  it('«No llegó» con su motivo: el conductor lo ve, no recibe saldo y puede enviarla de nuevo con la misma referencia', async () => {
    const p = await listo({ fondo: 20_000 });
    const r = await p.yaPague({ referencia: 'ABC12345' });
    expect((await p.rechazar(r.datos.recarga.id)).estado).toBe(200);
    expect(await p.saldo()).toBe(0);
    const yo = await p.estado();
    expect(yo.datos.recargas[0]).toMatchObject({
      estado: 'rechazada',
      motivo: 'No aparece en mi banco',
    });
    expect((await p.yaPague({ referencia: 'ABC12345' })).estado).toBe(201);
    // Ya no se puede aprobar la rechazada.
    expect((await p.aprobar(r.datos.recarga.id)).estado).toBe(409);
  });

  it('C-MOTIVO-SIN-DOBLE-PUNTO: el aviso de «No llegó» lleva un solo punto después del motivo, en los dos idiomas', async () => {
    const p = await listo({ fondo: 20_000 });
    const uno = await p.yaPague({ referencia: 'ABC12346' });
    expect((await p.rechazar(uno.datos.recarga.id, 'Revisa la referencia.')).estado).toBe(200);
    const dos = await p.yaPague({ referencia: 'ABC12347' });
    expect((await p.rechazar(dos.datos.recarga.id, '¿Seguro que es de Banesco?')).estado).toBe(200);
    // C-AVISOS-GUARDADOS: el aviso queda en la campana con su texto en los dos idiomas.
    const { results } = await p.m.DB.prepare(
      "SELECT cuerpo_es, cuerpo_en FROM avisos_enviados WHERE usuario_id = ? AND titulo_es = 'No se encontró tu pago'",
    )
      .bind(p.c.id)
      .all<{ cuerpo_es: string; cuerpo_en: string }>();
    expect(results).toHaveLength(2);
    const cuerpos = results.flatMap((r) => [r.cuerpo_es, r.cuerpo_en]);
    for (const cuerpo of cuerpos) expect(cuerpo).not.toMatch(/\.\.|\?\./);
    expect(cuerpos.some((c) => c.includes(': Revisa la referencia. Corrígelo'))).toBe(true);
    expect(cuerpos.some((c) => c.includes(': ¿Seguro que es de Banesco? Corrígelo'))).toBe(true);
    expect(cuerpos.some((c) => c.includes(': Revisa la referencia. Fix it'))).toBe(true);
    // El motivo guardado no se toca: el conductor lo ve tal como lo escribió su Gerente.
    expect((await p.estado()).datos.recargas[0].motivo).toBe('¿Seguro que es de Banesco?');
  });

  it('la misma referencia no se usa dos veces con el mismo Gerente', async () => {
    const p = await listo({ fondo: 20_000 });
    expect((await p.yaPague({ referencia: 'ref-0001-x' })).estado).toBe(201);
    const otra = await p.yaPague({ referencia: 'REF0001X' });
    expect(otra.estado).toBe(409);
    expect(otra.datos.error).toBe(
      'That reference was already used with your Manager. Check the number in your bank.',
    );
  });

  it('sin saldo para vender (prepago) no aparece «Ya pagué», no deja pedir y avisa una vez al día', async () => {
    const p = await listo({ pagaEn: 'VES' });
    const e = await p.estado();
    expect(e.datos).toMatchObject({ disponible: false, motivo: 'sin_saldo' });
    expect((await p.yaPague()).estado).toBe(409);
    expect((await avisosDeRecargas(envDe(p), p.m.DB)).avisos).toBe(1);
    expect((await avisosDeRecargas(envDe(p), p.m.DB)).avisos).toBe(0);
  });

  it('sin pago móvil cargado no aparece y al Gerente le llega «Carga tu pago móvil»', async () => {
    const p = await listo({ fondo: 20_000, sinPagoMovil: true });
    expect((await p.estado()).datos).toMatchObject({ disponible: false, motivo: 'sin_pago_movil' });
    expect((await avisosDeRecargas(envDe(p), p.m.DB)).avisos).toBe(1);
  });

  it('fuera de los montos dice por qué; la tasa que cambió se avisa', async () => {
    const p = await listo({ fondo: 20_000 });
    expect((await p.yaPague({ monto: 199 })).datos.error).toBe(
      'The minimum top-up in your city is 2 dollars.',
    );
    expect((await p.yaPague({ tasaVista: 399 })).estado).toBe(409);
  });

  it('a los 30 minutos se recuerda, a la hora sube a Gerencia, una sola vez; la salud las cuenta', async () => {
    const p = await listo({ fondo: 20_000 });
    const r = await p.yaPague();
    await p.m.DB.prepare(
      "UPDATE recargas_pago_movil SET creado_en = datetime('now', '-31 minutes') WHERE id = ?",
    )
      .bind(r.datos.recarga.id)
      .run();
    const ahora = new Date(Date.now());
    const hora = (h: number) => {
      const d = new Date(ahora);
      d.setUTCHours(h, 0, 0, 0);
      return d;
    };
    expect(await vigilarRecargas(envDe(p), p.m.DB, hora(15))).toMatchObject({ recordadas: 1 });
    expect(await vigilarRecargas(envDe(p), p.m.DB, hora(15))).toMatchObject({
      recordadas: 0,
      escaladas: 0,
    });
    await p.m.DB.prepare(
      "UPDATE recargas_pago_movil SET creado_en = datetime('now', '-61 minutes') WHERE id = ?",
    )
      .bind(r.datos.recarga.id)
      .run();
    // De noche (03:00 UTC = 23:00 en Venezuela) espera.
    expect(await vigilarRecargas(envDe(p), p.m.DB, hora(3))).toMatchObject({ escaladas: 0 });
    expect(await vigilarRecargas(envDe(p), p.m.DB, hora(15))).toMatchObject({ escaladas: 1 });
    expect(await vigilarRecargas(envDe(p), p.m.DB, hora(15))).toMatchObject({ escaladas: 0 });
    const g = await p.m.admin('GET', 'recargas-pago-movil');
    expect(g.datos.recargas).toHaveLength(1);
    const c = await contadorRecargas(p.m.DB);
    expect(c.pendientes).toBe(1);
    expect(c.masViejaMin).toBeGreaterThanOrEqual(60);
    // Gerencia confirma en nombre del Gerente: con su saldo y una sola vez.
    expect(
      (await p.m.admin('POST', `recargas-pago-movil/${r.datos.recarga.id}/aprobar`)).estado,
    ).toBe(200);
    expect(await p.saldo()).toBe(500);
  });

  it('nadie confirma recargas de otro Gerente', async () => {
    const p = await listo({ fondo: 20_000 });
    const r = await p.yaPague();
    const cols = (
      await p.m.DB.prepare('PRAGMA table_info(zonas)').all<{ name: string }>()
    ).results.map((x) => x.name);
    const resto = cols.filter((x) => x !== 'id' && x !== 'nombre').join(', ');
    await p.m.DB.prepare(
      `INSERT INTO zonas (id, nombre, ${resto}) SELECT 'VE-PRU-ZONADOS', 'Zona Dos', ${resto} FROM zonas WHERE id = 'VE-MER-ELVIGIA'`,
    ).run();
    const otro = await p.m.agente('Otro Gerente De Ejemplo', 'VE-PRU-ZONADOS');
    expect(
      (
        await p.m.como(otro.cookie, 'POST', `recharges/${r.datos.recarga.id}/approve`, {
          pin: '2580',
        })
      ).estado,
    ).toBe(404);
    expect(await p.saldo()).toBe(0);
  });
});

/**
 * C-BORRADO-RECARGAS (23 dic 2026, dictamen del auditor de tiendas para Driver 0.1.174) — todos los
 * países con compra de saldo por pago móvil. Al borrar la cuenta se van las capturas de sus compras de
 * saldo (también las subidas que nunca se enviaron) y el banco desde el que pagó; de cada compra
 * quedan, sin nombre, el monto, la fecha y la referencia (contabilidad). Las fotos de otro conductor
 * cuyo id empieza igual no se tocan.
 */
describe('C-BORRADO-RECARGAS al borrar la cuenta', () => {
  it('se van las capturas (enviadas y sin enviar) y el banco; quedan monto, fecha y referencia', async () => {
    const p = await listo({ fondo: 20_000 });
    const bucket = p.m.e.m.extra.BUCKET as R2Bucket;
    const r = await p.yaPague({ referencia: 'REF77665544' });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const id = r.datos.recarga.id as string;
    expect((await p.aprobar(id)).estado).toBe(200);
    // Una captura que subió y nunca mandó.
    const res = await p.m.e.m.crudo('/datos/repartidor/recargas-pago-movil/captura', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${p.token}`,
        'content-type': 'image/webp',
        'cf-connecting-ip': otraRed(),
      },
      body: FOTO_PRUEBA as BodyInit,
    });
    expect(res.status).toBe(201);
    // Otro conductor cuyo id empieza igual: lo suyo no se toca.
    const ajena = `recarga-pm/${p.c.id}0/captura-ajena`;
    await bucket.put(ajena, new Uint8Array([1, 2, 3]));
    const mias = async () =>
      (await bucket.list({ prefix: `recarga-pm/${p.c.id}/` })).objects.map((o) => o.key);
    expect(await mias()).toHaveLength(2);
    const fechaAntes = (
      await p.m.DB.prepare('SELECT creado_en FROM recargas_pago_movil WHERE id = ?')
        .bind(id)
        .first<{ creado_en: string }>()
    )?.creado_en;

    const b = await p.m.e.m.llamar('DELETE', '/datos/cuentas/yo', undefined, p.token);
    expect(b.estado, JSON.stringify(b.datos)).toBe(200);

    expect(await mias()).toEqual([]);
    expect(await bucket.head(ajena)).not.toBeNull();
    const fila = await p.m.DB.prepare(
      'SELECT captura, banco_origen, monto, referencia, creado_en, estado FROM recargas_pago_movil WHERE id = ?',
    )
      .bind(id)
      .first();
    expect(fila).toMatchObject({
      captura: '',
      banco_origen: '',
      monto: 500,
      referencia: 'REF77665544',
      creado_en: fechaAntes,
      estado: 'aprobada',
    });
  });

  const borrar = (p: Awaited<ReturnType<typeof listo>>) =>
    p.m.e.m.llamar('DELETE', '/datos/cuentas/yo', undefined, p.token);
  const subirSinEnviar = async (p: Awaited<ReturnType<typeof listo>>) => {
    const res = await p.m.e.m.crudo('/datos/repartidor/recargas-pago-movil/captura', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${p.token}`,
        'content-type': 'image/webp',
        'cf-connecting-ip': otraRed(),
      },
      body: FOTO_PRUEBA as BodyInit,
    });
    expect(res.status).toBe(201);
  };

  it('con una compra pendiente no se borra (409) y no se toca nada; rechazada, sí', async () => {
    const p = await listo({ fondo: 20_000 });
    const bucket = p.m.e.m.extra.BUCKET as R2Bucket;
    const r = await p.yaPague();
    expect(r.estado).toBe(201);
    const id = r.datos.recarga.id as string;
    const b = await borrar(p);
    expect(b.estado).toBe(409);
    expect(JSON.stringify(b.datos)).toMatch(/compra de saldo esperando|balance top-up waiting/);
    expect((await bucket.list({ prefix: `recarga-pm/${p.c.id}/` })).objects).toHaveLength(1);
    expect((await p.rechazar(id)).estado).toBe(200);
    expect((await borrar(p)).estado).toBe(200);
    expect((await bucket.list({ prefix: `recarga-pm/${p.c.id}/` })).objects).toEqual([]);
    const fila = await p.m.DB.prepare(
      'SELECT captura, banco_origen, motivo, estado FROM recargas_pago_movil WHERE id = ?',
    )
      .bind(id)
      .first();
    expect(fila).toMatchObject({
      captura: '',
      banco_origen: '',
      motivo: null,
      estado: 'rechazada',
    });
  });

  it('el Gerente no puede acreditar saldo a una cuenta que ya no existe', async () => {
    const p = await listo({ fondo: 20_000 });
    const r = await p.yaPague();
    const id = r.datos.recarga.id as string;
    // La cuenta se borró por otro camino (con la pendiente, el borrado normal se niega).
    await p.m.DB.prepare(
      "UPDATE usuarios SET clave_hash = 'borrada', activo = 0, nombre = 'Cuenta borrada' WHERE id = ?",
    )
      .bind(p.c.id)
      .run();
    const a = await p.aprobar(id);
    expect(a.estado).toBe(409);
    expect(JSON.stringify(a.datos)).toMatch(/ya no existe|no longer exists/);
    expect(await p.saldo()).toBe(0);
    const fila = await p.m.DB.prepare('SELECT estado FROM recargas_pago_movil WHERE id = ?')
      .bind(id)
      .first();
    expect(fila).toMatchObject({ estado: 'pendiente' });
  });

  it('borra todas las páginas de la carpeta', async () => {
    const p = await listo({ fondo: 20_000 });
    const bucket = p.m.e.m.extra.BUCKET as R2Bucket;
    for (let i = 0; i < 5; i++)
      await bucket.put(`recarga-pm/${p.c.id}/vieja-${i}`, new Uint8Array([i]));
    // El almacén de verdad entrega por páginas: aquí, de dos en dos.
    const listar = bucket.list.bind(bucket);
    let paginas = 0;
    bucket.list = ((op?: R2ListOptions) => {
      if (op?.prefix === `recarga-pm/${p.c.id}/`) paginas++;
      return listar({ ...op, limit: 2 });
    }) as R2Bucket['list'];
    expect((await borrar(p)).estado).toBe(200);
    bucket.list = listar;
    expect(paginas).toBeGreaterThanOrEqual(3);
    expect((await bucket.list({ prefix: `recarga-pm/${p.c.id}/` })).objects).toEqual([]);
  });

  it('si el almacén falla, la cuenta se borra, el fallo queda anotado y el reloj lo reintenta', async () => {
    const p = await listo({ fondo: 20_000 });
    const bucket = p.m.e.m.extra.BUCKET as R2Bucket;
    await subirSinEnviar(p);
    const carpeta = `recarga-pm/${p.c.id}/`;
    const borrarArchivos = bucket.delete.bind(bucket);
    bucket.delete = (async (k: string | string[]) => {
      if ([k].flat().some((x) => x.startsWith(carpeta))) throw new Error('R2 no respondió');
      return borrarArchivos(k);
    }) as R2Bucket['delete'];
    expect((await borrar(p)).estado).toBe(200);
    expect((await bucket.list({ prefix: carpeta })).objects).toHaveLength(1);
    const anotada = await p.m.DB.prepare(
      'SELECT intentos, ultimo_error FROM archivos_por_borrar WHERE carpeta = ?',
    )
      .bind(carpeta)
      .first();
    expect(anotada).toMatchObject({ intentos: 1 });
    expect(String(anotada?.ultimo_error)).toMatch(/R2 no respondió/);
    const error = await p.m.DB.prepare(
      "SELECT mensaje FROM errores_servidor WHERE ruta = 'borrar-cuenta/archivos'",
    ).first();
    expect(String(error?.mensaje)).toMatch(/R2 no respondió/);
    // Sigue fallando: suma un intento y no se borra la nota.
    expect(await reintentarArchivosPorBorrar(p.m.DB, bucket)).toEqual({
      revisadas: 1,
      borradas: 0,
    });
    expect(
      await p.m.DB.prepare('SELECT intentos FROM archivos_por_borrar WHERE carpeta = ?')
        .bind(carpeta)
        .first(),
    ).toMatchObject({ intentos: 2 });
    // El almacén vuelve: el reintento lo borra y quita la nota.
    bucket.delete = borrarArchivos;
    expect(await reintentarArchivosPorBorrar(p.m.DB, bucket)).toEqual({
      revisadas: 1,
      borradas: 1,
    });
    expect((await bucket.list({ prefix: carpeta })).objects).toEqual([]);
    expect(
      await p.m.DB.prepare('SELECT 1 FROM archivos_por_borrar WHERE carpeta = ?')
        .bind(carpeta)
        .first(),
    ).toBeNull();
  });

  it('la referencia de una compra de una cuenta borrada no se puede volver a usar con ese Gerente', async () => {
    const p = await listo({ fondo: 20_000 });
    const r = await p.yaPague({ referencia: 'REF55443322' });
    expect((await p.aprobar(r.datos.recarga.id as string)).estado).toBe(200);
    expect((await borrar(p)).estado).toBe(200);
    const otro = await p.m.conductor('Otro Conductor');
    const tokenOtro = (otro as { token: string }).token;
    const res = await p.m.e.m.crudo('/datos/repartidor/recargas-pago-movil/captura', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${tokenOtro}`,
        'content-type': 'image/webp',
        'cf-connecting-ip': otraRed(),
      },
      body: FOTO_PRUEBA as BodyInit,
    });
    const captura = ((await res.json()) as { captura: string }).captura;
    const repetida = await p.m.e.m.llamar(
      'POST',
      '/datos/repartidor/recargas-pago-movil',
      {
        monto: 500,
        pagadoEn: 'VES',
        tasaVista: TASA,
        referencia: 'REF55443322',
        bancoOrigen: '0105',
        captura,
      },
      tokenOtro,
    );
    expect(repetida.estado).toBe(409);
  });
});

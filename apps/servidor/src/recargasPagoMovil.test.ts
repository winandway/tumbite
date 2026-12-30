import { describe, expect, it } from 'vitest';
import { equivalenteLocal } from '@tumbite/compartido';
import { FOTO_PRUEBA } from './pruebas/ayuda';
import { mundo } from './pruebas/agentesMundo';
import { billeteraVentas } from './billeteraVentas';
import { reintentarArchivosPorBorrar } from './archivosPorBorrar';
import { type Agente, COLUMNAS_AGENTE, saldoAgente, venderSaldo } from './agentes';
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

async function listo(
  o: { pagaEn?: 'USD' | 'VES'; fondo?: number; sinPagoMovil?: boolean; tasa?: number } = {},
) {
  const tasa = o.tasa ?? TASA;
  const m = await mundo();
  await m.DB.prepare(
    `INSERT INTO tasas_cambio (pais, fecha, fuente, tasa) VALUES ('VE', date('now', '-4 hours'), 'bcv', ${tasa})`,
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
        tasaVista: tasa,
        referencia: `REF${Math.floor(Math.random() * 1e8)}`,
        bancoOrigen: '0105',
        captura: await captura(),
        ...cuerpo,
      },
      token,
    );
  const bandeja = () => m.como(a.cookie, 'GET', 'recharges');
  const aprobar = (id: string, recibido?: number, confirmaMenos?: boolean) =>
    m.como(a.cookie, 'POST', `recharges/${id}/approve`, {
      pin: '2580',
      ...(recibido === undefined ? {} : { recibido }),
      ...(confirmaMenos === undefined ? {} : { confirmaMenos }),
    });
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
 * C-RECARGA-VARIAS-CIUDADES (30 dic 2026, caso real de Guacara): un Gerente dirige varias ciudades con
 * UN panel y UNA caja. Antes el responsable se buscaba con el panel EN esa ciudad: en las otras nadie
 * podía recargar aunque el servicio estuviera encendido.
 */
describe('C-RECARGA-VARIAS-CIUDADES: la caja del Gerente sirve en todas sus ciudades', () => {
  const OTRA = 'VE-PRU-ZONADOS';
  async function dosCiudades(o: Parameters<typeof listo>[0] = {}) {
    const p = await listo({ fondo: 20_000, ...o });
    const cols = (
      await p.m.DB.prepare('PRAGMA table_info(zonas)').all<{ name: string }>()
    ).results.map((x) => x.name);
    const resto = cols.filter((x) => x !== 'id' && x !== 'nombre').join(', ');
    await p.m.DB.prepare(
      `INSERT INTO zonas (id, nombre, ${resto}) SELECT ?, 'Zona Dos', ${resto} FROM zonas WHERE id = 'VE-MER-ELVIGIA'`,
    )
      .bind(OTRA)
      .run();
    await p.m.DB.prepare('UPDATE repartidores SET zona_id = ? WHERE usuario_id = ?')
      .bind(OTRA, p.c.id)
      .run();
    const cargo = await p.m.DB.prepare('SELECT id FROM gerentes_zona WHERE usuario_id = ?')
      .bind(p.a.usuarioId)
      .first<{ id: string }>();
    const dirigir = () => p.m.admin('POST', `gerentes-zona/${cargo?.id}/zonas`, { zonaId: OTRA });
    return { ...p, dirigir };
  }

  it('paga al mismo pago móvil, se confirma desde su panel de siempre y llega UNA vez', async () => {
    const p = await dosCiudades();
    const d = await p.dirigir();
    expect(d.estado, JSON.stringify(d.datos)).toBeLessThan(300);
    // Encendida solo cuando Gerencia la enciende.
    expect((await p.estado()).datos).toMatchObject({
      disponible: false,
      motivo: 'servicio_apagado',
    });
    expect((await p.m.ciudad({}, OTRA)).estado).toBe(200);
    const e = await p.estado();
    expect(e.datos).toMatchObject({ disponible: true, minimo: 200 });
    expect(e.datos.receptor.pagoMovil).toMatchObject({ banco: '0102' });
    const r = await p.yaPague();
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const id = r.datos.recarga.id;
    // La bandeja dice la ciudad del conductor, no la del panel.
    expect((await p.bandeja()).datos.pendientes).toMatchObject([{ id, ciudad: 'Zona Dos' }]);
    const antes = await saldoAgente(p.m.DB, p.a.id, 'deuda');
    const toques = await Promise.all([p.aprobar(id), p.aprobar(id)]);
    for (const t of toques) expect(t.estado, JSON.stringify(t.datos)).toBe(200);
    expect(await p.saldo()).toBe(500);
    expect((await saldoAgente(p.m.DB, p.a.id, 'deuda')) - antes).toBe(500);
    const ventas = await p.m.DB.prepare('SELECT agente_id, zona_id FROM ventas_saldo_agente').all();
    expect(ventas.results).toEqual([{ agente_id: p.a.id, zona_id: OTRA }]);
  });

  it('Gerencia también la confirma en su nombre', async () => {
    const p = await dosCiudades();
    await p.dirigir();
    await p.m.ciudad({}, OTRA);
    const r = await p.yaPague();
    const h = await p.m.admin('POST', `recargas-pago-movil/${r.datos.recarga.id}/aprobar`, {});
    expect(h.estado, JSON.stringify(h.datos)).toBe(200);
    expect(await p.saldo()).toBe(500);
  });

  // La liquidación semanal mira la ciudad del panel: la venta tiene que usar la MISMA regla, o sale saldo
  // sin respaldo (o se cobra dos veces) cuando las dos ciudades no tienen el mismo ajuste.
  it.each([
    { panel: 'VES', otra: 'USD', fondo: -500, deuda: 0 },
    { panel: 'VES', otra: 'VES', fondo: -500, deuda: 0 },
    { panel: 'USD', otra: 'VES', fondo: 0, deuda: 500 },
    { panel: 'USD', otra: 'USD', fondo: 0, deuda: 500 },
  ] as const)(
    'la caja manda: panel en $panel y la otra ciudad en $otra cuadran igual',
    async ({ panel, otra, fondo, deuda }) => {
      const p = await dosCiudades({ pagaEn: panel });
      await p.dirigir();
      expect((await p.m.ciudad({ pagaEn: otra }, OTRA)).estado).toBe(200);
      const caja = async () => [
        await saldoAgente(p.m.DB, p.a.id, 'fondo'),
        await saldoAgente(p.m.DB, p.a.id, 'deuda'),
      ];
      const [f0 = 0, d0 = 0] = await caja();
      const r = await p.yaPague();
      const h = await p.aprobar(r.datos.recarga.id);
      expect(h.estado, JSON.stringify(h.datos)).toBe(200);
      const [f1 = 0, d1 = 0] = await caja();
      expect([f1 - f0, d1 - d0]).toEqual([fondo, deuda]);
      expect(await p.saldo()).toBe(500);
    },
  );

  it('con la caja prepago en cero, la otra ciudad tampoco puede recargar', async () => {
    const p = await dosCiudades({ pagaEn: 'VES', fondo: 0 });
    await p.dirigir();
    await p.m.ciudad({ pagaEn: 'USD' }, OTRA);
    expect((await p.estado()).datos.motivo).toBe('sin_saldo');
  });

  it('una ciudad que no dirige, o que ya dejó, no usa su caja', async () => {
    const p = await dosCiudades();
    await p.m.ciudad({}, OTRA);
    expect((await p.estado()).datos.motivo).toBe('sin_responsable');
    await p.dirigir();
    expect((await p.estado()).datos.disponible).toBe(true);
    await p.m.DB.prepare(
      "UPDATE gerentes_zona SET fin_en = datetime('now') WHERE usuario_id = ? AND zona_id = ?",
    )
      .bind(p.a.usuarioId, OTRA)
      .run();
    expect((await p.estado()).datos.motivo).toBe('sin_responsable');
    expect((await p.yaPague()).estado).toBe(409);
  });
});

/**
 * C-RECARGA-MONTO-RECIBIDO (24 dic 2026, caso real de Valencia): pidió 2,00 dólares (Bs 1.897,93 a
 * 948,9664) y transfirió Bs 2.000,00 redondos. «Sí llegó» lleva el monto que llegó de verdad: se
 * acredita eso, a la tasa que quedó fijada al pedir, y queda guardado lo pedido y lo recibido.
 */
describe('C-RECARGA-MONTO-RECIBIDO: se acredita lo que llegó de verdad', () => {
  const T = 948.9664;
  const caso = async (fondo = 20_000) => {
    const p = await listo({ fondo, tasa: T, pagaEn: 'VES' });
    const r = await p.yaPague({ monto: 200 });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.recarga.bs).toBe(189_793);
    return { ...p, id: r.datos.recarga.id as string };
  };
  const venta = (p: { m: { DB: D1Database } }) =>
    p.m.DB.prepare('SELECT monto, ref_tasa, ref_monto FROM ventas_saldo_agente').all();

  it('pidió 2,00 y llegaron Bs 2.000,00: se acreditan 2,10 y todo cuadra con el banco', async () => {
    const p = await caso();
    // La tasa del día cambia antes de confirmar: rige la que quedó fijada al pedir.
    await p.m.DB.prepare('UPDATE tasas_cambio SET tasa = 500').run();
    const a = await p.aprobar(p.id, 200_000);
    expect(a.estado, JSON.stringify(a.datos)).toBe(200);
    expect(a.datos.recarga).toMatchObject({
      monto: 200,
      bs: 189_793,
      recibido: 200_000,
      acreditado: 210,
    });
    expect(await p.saldo()).toBe(210);
    expect((await venta(p)).results).toEqual([{ monto: 210, ref_tasa: T, ref_monto: 200_000 }]);
    // El conductor ve lo acreditado de verdad (también en la app que ya tiene instalada).
    expect((await p.estado()).datos.recargas[0]).toMatchObject({
      estado: 'aprobada',
      monto: 210,
      bs: 200_000,
    });
    const aviso = await p.m.DB.prepare(
      "SELECT cuerpo_es, cuerpo_en FROM avisos_enviados WHERE usuario_id = ? AND titulo_es = 'Recargaste tu saldo'",
    )
      .bind(p.c.id)
      .first<{ cuerpo_es: string; cuerpo_en: string }>();
    expect(aviso?.cuerpo_es).toContain('$2.10');
    expect(aviso?.cuerpo_es).toContain('Pediste $2.00 y llegaron Bs 2.000,00');
    expect(aviso?.cuerpo_en).toContain('You asked for $2.00 and Bs 2,000.00 arrived');
    // Las dos bandejas dicen lo pedido y lo recibido.
    expect((await p.bandeja()).datos.atendidas[0]).toMatchObject({
      monto: 200,
      recibido: 200_000,
      acreditado: 210,
    });
    expect((await p.m.admin('GET', 'recargas-pago-movil')).datos.atendidas[0]).toMatchObject({
      monto: 200,
      recibido: 200_000,
      acreditado: 210,
    });
    // La billetera del Gerente suma los bolívares que de verdad entraron y sigue cuadrando.
    const b = await billeteraVentas(p.m.DB, p.a.id);
    expect(b.cobrado).toMatchObject({ bs: 200_000, usdDeBs: 210 });
    expect(b.cuadre).toMatchObject({ cuadra: true, descuadradas: [] });
    // Un monto en bolívares que no es el que se anotó sigue saliendo descuadrado.
    await p.m.DB.prepare('UPDATE recargas_pago_movil SET recibido = 199500').run();
    expect((await billeteraVentas(p.m.DB, p.a.id)).cuadre.cuadra).toBe(false);
  });

  it('sin corregir nada, o confirmando lo mismo, se acredita lo pedido exacto', async () => {
    const p = await caso();
    expect((await p.aprobar(p.id, 189_793)).estado).toBe(200);
    expect(await p.saldo()).toBe(200);
    const q = await caso();
    expect((await q.aprobar(q.id)).datos.recarga).toMatchObject({
      recibido: 189_793,
      acreditado: 200,
    });
    expect(await q.saldo()).toBe(200);
    const aviso = await q.m.DB.prepare(
      "SELECT cuerpo_es FROM avisos_enviados WHERE usuario_id = ? AND titulo_es = 'Recargaste tu saldo'",
    )
      .bind(q.c.id)
      .first<{ cuerpo_es: string }>();
    expect(aviso?.cuerpo_es).not.toContain('Pediste');
  });

  it('llegó menos: se acredita menos; bajo el mínimo no acredita y dice qué hacer', async () => {
    const p = await listo({ fondo: 20_000, tasa: T, pagaEn: 'VES' });
    const r = await p.yaPague({ monto: 500 });
    const id = r.datos.recarga.id as string;
    const poco = await p.aprobar(id, 100_000, true);
    expect(poco.estado).toBe(409);
    expect(poco.datos.error).toBe(
      'What arrived covers 1.05 dollars of balance and the minimum top-up in your city is 2 dollars. Nothing was credited: ask the driver to send the rest and confirm with the total that arrived.',
    );
    expect(await p.saldo()).toBe(0);
    expect((await p.bandeja()).datos.pendientes).toHaveLength(1);
    // Un cero que falta no pasa solo: sin la confirmación aparte no se acredita, ni en Gerencia.
    const aviso =
      'Less than requested arrived: 4.21 dollars will be credited instead of 5 dollars. Check the zeros. If that is what arrived, tick the box to confirm it.';
    for (const sin of [
      await p.aprobar(id, 400_000),
      await p.aprobar(id, 400_000, false),
      await p.m.admin('POST', `recargas-pago-movil/${id}/aprobar`, { recibido: 400_000 }),
    ]) {
      expect(sin.estado).toBe(409);
      expect(sin.datos).toMatchObject({ error: aviso, campo: 'confirmaMenos' });
    }
    expect(await p.saldo()).toBe(0);
    expect((await p.aprobar(id, 400_000, true)).estado).toBe(200);
    expect(await p.saldo()).toBe(421);
    const q = await listo({ fondo: 20_000, tasa: T, pagaEn: 'VES' });
    const otra = (await q.yaPague({ monto: 500 })).datos.recarga.id as string;
    expect(
      (
        await q.m.admin('POST', `recargas-pago-movil/${otra}/aprobar`, {
          recibido: 400_000,
          confirmaMenos: true,
        })
      ).estado,
    ).toBe(200);
    expect(await q.saldo()).toBe(421);
  });

  it('dos toques con montos distintos (o el Gerente y Gerencia a la vez) acreditan una sola vez', async () => {
    const p = await caso();
    const [x, y] = await Promise.all([
      p.aprobar(p.id, 200_000),
      p.m.admin('POST', `recargas-pago-movil/${p.id}/aprobar`, { recibido: 210_000 }),
    ]);
    expect(x.estado, JSON.stringify(x.datos)).toBe(200);
    expect(y.estado, JSON.stringify(y.datos)).toBe(200);
    const fila = (await venta(p)).results as { monto: number; ref_monto: number }[];
    expect(fila).toHaveLength(1);
    expect(await p.saldo()).toBe(fila[0]?.monto);
    // Lo guardado en la recarga es lo de la venta que de verdad se hizo.
    expect((await p.bandeja()).datos.atendidas[0]).toMatchObject({
      acreditado: fila[0]?.monto,
      recibido: fila[0]?.ref_monto,
    });
    const antes = await p.saldo();
    expect((await p.aprobar(p.id, 250_000)).datos.recarga.acreditado).toBe(antes);
    expect(await p.saldo()).toBe(antes);
  });

  const gerente = async (p: { m: { DB: D1Database }; a: { id: string } }) =>
    (await p.m.DB.prepare(`SELECT ${COLUMNAS_AGENTE} FROM agentes a WHERE a.id = ?`)
      .bind(p.a.id)
      .first<Agente>())!;
  /** La venta de esa recarga hecha por otro toque que todavía no la guardó en la recarga. */
  const ventaDeOtroToque = async (p: Awaited<ReturnType<typeof caso>>, bs = 210_000, monto = 221) =>
    venderSaldo(envDe(p), p.m.DB, await gerente(p), {
      conductorId: p.c.id,
      monto,
      idem: p.id,
      medio: 'pago_movil',
      cobradoEn: 'VES',
      deRecarga: { id: p.id, tasa: T, fecha: null, bs },
    });
  /** Corre `antes` justo antes de la primera sentencia que cumpla `patron`: una carrera siempre igual. */
  const justoAntes = (DB: D1Database, patron: RegExp, antes: () => Promise<unknown>) => {
    const preparar = DB.prepare.bind(DB);
    const tanda = DB.batch.bind(DB);
    let armada = true;
    let vista = false;
    const correr = async () => {
      if (!armada || !vista) return;
      armada = false;
      await antes();
    };
    DB.prepare = (sql: string) => {
      const s = preparar(sql);
      if (!armada || !patron.test(sql)) return s;
      vista = true;
      const atar = s.bind.bind(s);
      s.bind = (...v: unknown[]) => {
        const atada = atar(...v);
        const run = atada.run.bind(atada);
        atada.run = (async () => {
          await correr();
          return run();
        }) as typeof atada.run;
        return atada;
      };
      return s;
    };
    DB.batch = (async (s: D1PreparedStatement[]) => {
      await correr();
      return tanda(s);
    }) as typeof DB.batch;
    return () => {
      DB.prepare = preparar;
      DB.batch = tanda;
      return !armada;
    };
  };
  const INSERTA_VENTA = /INSERT OR IGNORE INTO ventas_saldo_agente \(/;

  it('carrera: otra persona acreditó otro monto un instante antes; se guarda el de la venta que ganó', async () => {
    const p = await caso();
    const quitar = justoAntes(p.m.DB, INSERTA_VENTA, () => ventaDeOtroToque(p));
    const mio = await p.aprobar(p.id, 200_000);
    expect(quitar()).toBe(true);
    expect(mio.estado, JSON.stringify(mio.datos)).toBe(200);
    expect(mio.datos.recarga).toMatchObject({
      estado: 'aprobada',
      recibido: 210_000,
      acreditado: 221,
    });
    expect((await venta(p)).results).toEqual([{ monto: 221, ref_tasa: T, ref_monto: 210_000 }]);
    expect(await p.saldo()).toBe(221);
    expect((await billeteraVentas(p.m.DB, p.a.id)).cuadre.cuadra).toBe(true);
  });

  it('la venta quedó hecha y falló el guardado: el segundo toque termina de aprobarla con lo de la venta', async () => {
    const p = await caso();
    await ventaDeOtroToque(p);
    expect((await p.bandeja()).datos.pendientes).toHaveLength(1);
    // Con otro monto, aun uno que solo no pasaría (muy poco y sin confirmar).
    const otra = await p.aprobar(p.id, 50_000);
    expect(otra.estado, JSON.stringify(otra.datos)).toBe(200);
    expect(otra.datos.recarga).toMatchObject({
      estado: 'aprobada',
      recibido: 210_000,
      acreditado: 221,
    });
    expect(await p.saldo()).toBe(221);
    // La misma llave con otro monto devuelve la venta que ya se hizo.
    expect(await ventaDeOtroToque(p, 200_000, 210)).toMatchObject({ monto: 221 });
    expect(await p.saldo()).toBe(221);
  });

  it('«No llegó» con la venta ya hecha no la cierra: termina de aprobarla y lo dice', async () => {
    const YA = 'That top-up was already approved and the balance credited.';
    const p = await caso();
    await ventaDeOtroToque(p);
    const no = await p.rechazar(p.id);
    expect(no.estado).toBe(409);
    expect(no.datos.error).toBe(YA);
    expect((await p.bandeja()).datos.atendidas[0]).toMatchObject({
      estado: 'aprobada',
      acreditado: 221,
      motivo: null,
    });
    // La venta entra entre la comprobación y el rechazo.
    const q = await caso();
    const quitar = justoAntes(q.m.DB, /SET estado = 'rechazada'/, () => ventaDeOtroToque(q));
    const tarde = await q.rechazar(q.id);
    expect(quitar()).toBe(true);
    expect(tarde.estado).toBe(409);
    expect(tarde.datos.error).toBe(YA);
    expect((await q.bandeja()).datos.atendidas[0]).toMatchObject({
      estado: 'aprobada',
      acreditado: 221,
    });
  });

  it('«Sí llegó» que llega después de un «No llegó» no acredita', async () => {
    const p = await caso();
    const quitar = justoAntes(p.m.DB, INSERTA_VENTA, () => p.rechazar(p.id));
    const si = await p.aprobar(p.id, 200_000);
    expect(quitar()).toBe(true);
    expect(si.estado).toBe(409);
    expect(si.datos.error).toBe('That top-up changed. Refresh the list and check it again.');
    expect(await p.saldo()).toBe(0);
    expect((await venta(p)).results).toEqual([]);
    expect((await p.bandeja()).datos.atendidas[0].estado).toBe('rechazada');
  });

  it('anular la venta devuelve la recarga a la bandeja y se confirma con el monto correcto, a la misma tasa', async () => {
    const p = await caso();
    const anular = (id: string) =>
      p.m.como(p.a.cookie, 'POST', `sales/${id}/undo`, { pin: '2580' });
    const fondo = async () => saldoAgente(p.m.DB, p.a.id, 'fondo');
    const antes = await fondo();
    const mal = await p.aprobar(p.id, 300_000);
    expect(mal.datos.recarga.acreditado).toBe(316);
    const primera = mal.datos.recibo.ventaId as string;
    const a = await anular(primera);
    expect(a.estado, JSON.stringify(a.datos)).toBe(200);
    expect(a.datos.anulada.recargaPorConfirmar).toBe(true);
    expect(await p.saldo()).toBe(0);
    expect(await fondo()).toBe(antes);
    expect((await p.bandeja()).datos.pendientes[0]).toMatchObject({
      id: p.id,
      estado: 'pendiente',
      recibido: null,
      acreditado: null,
    });
    // Sin confirmar todavía, la anulada no descuadra la billetera.
    expect((await billeteraVentas(p.m.DB, p.a.id)).cuadre.descuadradas).toEqual([]);
    await p.m.DB.prepare('UPDATE tasas_cambio SET tasa = 500').run();
    const [x, y] = await Promise.all([p.aprobar(p.id, 200_000), p.aprobar(p.id, 200_000)]);
    expect([x.estado, y.estado], JSON.stringify([x.datos, y.datos])).toEqual([200, 200]);
    expect(x.datos.recibo.ventaId).not.toBe(primera);
    // El recibo nuevo no repite el de la anulada: mismo número con «-2», también en el historial.
    const numero = mal.datos.recibo.numero as string;
    expect(numero).toMatch(/^[0-9A-Z]{8}$/);
    expect(x.datos.recibo.numero).toBe(`${numero}-2`);
    expect(JSON.stringify((await p.m.como(p.a.cookie, 'GET', 'history')).datos)).toContain(
      `"${numero}-2"`,
    );
    expect(y.datos.recibo.ventaId).toBe(x.datos.recibo.ventaId);
    expect(await p.saldo()).toBe(210);
    expect(await fondo()).toBe(antes - 210);
    const b = await billeteraVentas(p.m.DB, p.a.id);
    expect(b.cobrado).toMatchObject({ bs: 200_000, usdDeBs: 210 });
    expect(b.cuadre).toMatchObject({ cuadra: true, descuadradas: [] });
    // La anulada no se vuelve a anular ni toca la recarga ya confirmada; otra vuelta también funciona.
    expect((await anular(primera)).estado).toBe(409);
    expect((await p.bandeja()).datos.atendidas[0].acreditado).toBe(210);
    expect((await anular(x.datos.recibo.ventaId)).estado).toBe(200);
    expect((await p.aprobar(p.id)).datos.recarga.acreditado).toBe(200);
    expect(await p.saldo()).toBe(200);
  });

  it('la llave de una recarga no sirve para una venta normal: el que pagó no se queda sin su saldo', async () => {
    const p = await caso();
    const otro = await p.m.conductor('Otro Conductor');
    expect(
      (await p.m.como(p.a.cookie, 'POST', 'drivers/find', { telefono: otro.telefono })).estado,
    ).toBe(200);
    const vender = (idem: string) =>
      p.m.como(p.a.cookie, 'POST', 'sales', {
        conductorId: otro.id,
        monto: 200,
        idem,
        medio: 'pago_movil',
        pin: '2580',
      });
    const mala = await vender(p.id);
    expect(mala.estado, JSON.stringify(mala.datos)).toBe(422);
    expect(mala.datos.error).toBe('That key is only for mobile payment top-ups. Start a new sale.');
    expect((await venta(p)).results).toEqual([]);
    expect((await vender('venta-normal-1')).estado).toBe(201);
    expect((await p.aprobar(p.id)).estado).toBe(200);
    expect(await p.saldo()).toBe(200);
  });

  /** Una venta con la llave de la recarga que no es la suya (otro conductor, o en efectivo). */
  const ventaAjena = async (
    p: Awaited<ReturnType<typeof caso>>,
    conductorId: string,
    medio: string,
  ) =>
    p.m.DB.prepare(
      `INSERT INTO ventas_saldo_agente (id, agente_id, conductor_id, zona_id, pais, moneda, monto, paga_en, medio)
       SELECT ?, id, ?, zona_id, 'VE', 'USD', 200, 'USD', ? FROM agentes WHERE id = ?`,
    )
      .bind(`va-${p.a.id.slice(0, 8)}-${p.id}`, conductorId, medio, p.a.id)
      .run();

  it('una venta con esa llave que no es de ese conductor, o no fue por pago móvil, no cierra la recarga', async () => {
    for (const [ajeno, medio] of [
      [true, 'pago_movil'],
      [false, 'efectivo'],
    ] as const) {
      const p = await caso();
      const otro = await p.m.conductor('Otro Conductor');
      await ventaAjena(p, ajeno ? otro.id : p.c.id, medio);
      for (const r of [await p.aprobar(p.id), await p.rechazar(p.id)]) {
        expect(r.estado, JSON.stringify(r.datos)).toBe(409);
        expect(r.datos.error).toMatch(/has a sale on record that is not for that driver/);
      }
      expect((await p.bandeja()).datos.pendientes).toHaveLength(1);
    }
    // Si esa venta entra justo antes de la suya, tampoco la cierra.
    const q = await caso();
    const otro = await q.m.conductor('Otro Conductor');
    const quitar = justoAntes(q.m.DB, INSERTA_VENTA, () => ventaAjena(q, otro.id, 'pago_movil'));
    expect((await q.aprobar(q.id)).estado).toBe(409);
    expect(quitar()).toBe(true);
    expect((await q.bandeja()).datos.pendientes).toHaveLength(1);
  });

  it('si el conductor ya gastó el saldo, la venta no se anula y la recarga sigue aprobada', async () => {
    const p = await caso();
    const v = (await p.aprobar(p.id)).datos.recibo.ventaId as string;
    await p.m.DB.prepare(
      "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia) SELECT 'gasto-1', cuenta_id, bolsillo, pais, moneda, -50, 'comision', 'gasto-1' FROM libro WHERE cuenta_id = ? AND bolsillo = 'prepago' LIMIT 1",
    )
      .bind(p.c.id)
      .run();
    expect((await p.m.como(p.a.cookie, 'POST', `sales/${v}/undo`, { pin: '2580' })).estado).toBe(
      409,
    );
    expect((await p.bandeja()).datos.atendidas[0].estado).toBe('aprobada');
  });

  it('un dedo mal puesto (más del doble) no acredita; el límite sale de la configuración del país', async () => {
    const p = await caso();
    const mal = await p.aprobar(p.id, 2_000_000);
    expect(mal.estado).toBe(409);
    expect(mal.datos.error).toBe(
      'That amount is much higher than what the driver reported: the most you can confirm here is Bs 3,795.86. Check the zeros. If that much really arrived, write to Divoox.',
    );
    for (const x of [0, -5, 10.5]) expect((await p.aprobar(p.id, x)).estado).toBe(422);
    expect(await p.saldo()).toBe(0);
    expect((await p.bandeja()).datos.pendientes[0]).toMatchObject({ recibidoMax: 379_586 });
    expect((await p.m.admin('PUT', 'paises/VE', { recargaRecibidaMaxPb: 10_500 })).estado).toBe(
      200,
    );
    expect((await p.aprobar(p.id, 200_000)).estado).toBe(409);
    expect(await p.saldo()).toBe(0);
  });

  it('respeta el saldo para vender y el máximo por venta con lo que llegó, no con lo pedido', async () => {
    const p = await caso(205);
    const sin = await p.aprobar(p.id, 200_000);
    expect(sin.estado).toBe(409);
    expect(await p.saldo()).toBe(0);
    expect((await p.aprobar(p.id)).estado).toBe(200);
    const q = await caso();
    await q.m.DB.prepare('UPDATE agentes SET tope_venta = 205').run();
    const tope = await q.aprobar(q.id, 200_000);
    expect(tope.estado).toBe(409);
    expect(tope.datos.error).toBe(
      'What arrived equals 2.10 dollars of balance and the maximum per sale is 2.05 dollars. Nothing was credited: write to Divoox to raise your limit.',
    );
    expect(await q.saldo()).toBe(0);
  });

  it('pagada en dólares, lo que llegó se acredita tal cual', async () => {
    const p = await listo({ fondo: 20_000 });
    const r = await p.yaPague({ pagadoEn: 'USD', monto: 500 });
    const a = await p.aprobar(r.datos.recarga.id, 550);
    expect(a.datos.recarga).toMatchObject({ monto: 500, recibido: 550, acreditado: 550, bs: null });
    expect(await p.saldo()).toBe(550);
    expect((await billeteraVentas(p.m.DB, p.a.id)).cuadre.cuadra).toBe(true);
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

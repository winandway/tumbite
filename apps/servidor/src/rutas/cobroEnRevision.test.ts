import { anularDeudaPasajero, refCobroDeuda } from '../cancelacionCredito';
import { leerHistorial } from '../historialDinero';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../env';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { olvidarPaisesDePuntos } from '../destinoEnElPais';
import { cobrarViajesTerminados } from '../viajesCobro';
import { conciliarViajes } from '../conciliacionViajes';
import { limiteCredito } from '../creditoConductor';
import { candidatasColgadas, saludReservasColgadas } from '../reservasColgadas';
import { MINUTOS_NO_ABORDO_DESPUES } from './viajeSinPin';
import { saludViajes } from './viajesPasajero';

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026, devolución del revisor) — todos los países, viajes de
 * pasajeros. Iniciar a más de 1 km de la recogida mantiene el precio acordado, pero el pasajero
 * contesta en su app si va en el viaje. Si dice que no, o el viaje casi no existió, el cobro queda EN
 * REVISIÓN (si no contesta y el viaje fue normal, se cobra; puede reclamar después): no se captura la tarjeta, no se le acredita al conductor y la comisión sigue
 * apartada hasta que el equipo lo resuelva.
 */
const SECRETO = 'whsec_prueba';
const ENTORNO = {
  GOOGLE_PLACES_KEY: 'llave-de-prueba-de-google-places-0001',
  STRIPE_SECRET_KEY: 'sk_test_x',
  STRIPE_WEBHOOK_SECRET: SECRETO,
};
const ZONA = 'US-FL-MIAMI';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Calle 8, frente al parque' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Playa' };
const TARIFA = {
  base: 300,
  porKm: 120,
  porMinuto: 25,
  minimo: 800,
  porMinutoEspera: 50,
  cargoNoSePresento: 200,
};
const aMetros = (m: number) => ({ lat: ORIGEN.lat + m / 111_195, lng: ORIGEN.lng });
type Metodo = 'tarjeta' | 'efectivo';

let stripe: { url: string; cuerpo: string }[] = [];
/** La autorización ya venció en el banco. */
let vencida = false;
/** Lo que Stripe cobró sin que alcanzáramos a anotarlo. */
let cobradaEnStripe = 0;
/** Devoluciones que Stripe ya hizo, para cuando se le pregunta. */
let devueltas: { id: string; status: string; metadata: Record<string, string> }[] = [];
beforeEach(() => {
  vencida = false;
  devueltas = [];
  cobradaEnStripe = 0;
  olvidarPaisesDePuntos();
  stripe = [];
  vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url instanceof Request ? url.url : url);
    if (u.includes('places:searchNearby'))
      return Response.json({
        places: [{ addressComponents: [{ shortText: 'US', types: ['country'] }] }],
      });
    const cuerpo = String(init?.body ?? '');
    if (u.includes('api.stripe.com')) stripe.push({ url: u, cuerpo });
    if (vencida && u.includes('/payment_intents/pi_viaje')) {
      if (init?.method === 'POST')
        return Response.json({ error: { message: 'canceled' } }, { status: 400 });
      return Response.json({ id: 'pi_viaje', status: 'canceled' });
    }
    if (cobradaEnStripe && u.includes('/payment_intents/pi_viaje')) {
      if (init?.method === 'POST')
        return Response.json({ error: { message: 'already captured' } }, { status: 400 });
      return Response.json({
        id: 'pi_viaje',
        status: 'succeeded',
        amount_received: cobradaEnStripe,
      });
    }
    if (u.endsWith('/capture'))
      return Response.json({
        id: 'pi_viaje',
        status: 'succeeded',
        amount_received: Number(new URLSearchParams(cuerpo).get('amount_to_capture')),
      });
    if (u.endsWith('/cancel')) return Response.json({ id: 'pi_viaje', status: 'canceled' });
    if (u.endsWith('/refunds')) return Response.json({ id: 're_viaje' });
    if (u.includes('/refunds?')) return Response.json({ data: devueltas });
    if (u.includes('/payment_intents'))
      return Response.json({
        id: 'pi_viaje',
        client_secret: 'pi_viaje_secret',
        status: 'requires_capture',
      });
    return Response.json({ id: 'x', client_secret: 'cs' });
  });
});
afterEach(() => vi.unstubAllGlobals());

async function firmar(cuerpo: string) {
  const t = Math.floor(Date.now() / 1000);
  const llave = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(SECRETO),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', llave, new TextEncoder().encode(`${t}.${cuerpo}`));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `t=${t},v1=${hex}`;
}

async function viajeAceptado(metodo: Metodo = 'tarjeta') {
  const m = mundo(ENTORNO, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Ana Pasajera');
  for (const ruta of ['/datos/admin/servicios/moto', `/datos/admin/servicios/moto/zonas/${ZONA}`])
    await m.llamar('PUT', ruta, { estado: 'disponible' }, admin.token);
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    { servicio: 'moto', zona: ZONA, tarifa: TARIFA, motivo: 'Tarifa de prueba' },
    admin.token,
  );
  const c = await conductorDeMoto(m, ORIGEN, ZONA, 'moto');
  const cot = (
    await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
      cliente.token,
    )
  ).datos.cotizacion as { id: string; total: number };
  const r = await m.llamar(
    'POST',
    '/datos/viajes',
    { cotizacionId: cot.id, metodoPago: metodo },
    cliente.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const id = r.datos.viaje.id as string;
  if (metodo === 'tarjeta') {
    const cuerpo = JSON.stringify({
      id: `evt_${crypto.randomUUID()}`,
      type: 'payment_intent.amount_capturable_updated',
      data: {
        object: { id: 'pi_viaje', amount_capturable: cot.total, metadata: { viaje_id: id } },
      },
    });
    await m.crudo('/datos/stripe/aviso', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'stripe-signature': await firmar(cuerpo) },
      body: cuerpo,
    });
  }
  expect(await c.paso(id, 'aceptar')).toBe(200);
  // La comisión de Divoox, apartada como la deja «Aceptar» en un mercado con prepago.
  const apartar = async (monto: number) => {
    const fila = (bolsillo: string, n: number, sufijo: string) =>
      m.DB.prepare(
        "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, creado_en) VALUES (?, ?, ?, 'US', 'USD', ?, 'reserva_viaje:moto', ?, datetime('now', '-5 hours'))",
      ).bind(crypto.randomUUID(), c.id, bolsillo, n, `reserva_viaje:${id}:${c.id}:${sufijo}`);
    await m.DB.batch([fila('prepago', -monto, 'prepago'), fila('reservado', monto, 'reservado')]);
  };
  let n = 0;
  const paso = async (nombre: string, cuerpo: unknown = {}) => {
    n++;
    const res = await m.crudo(`/datos/conductor/operaciones/${id}/${nombre}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${c.token}`,
        'content-type': 'application/json',
        'idempotency-key': `cobro-revision-${nombre}-${n}`,
      },
      body: JSON.stringify(cuerpo),
    });
    return {
      estado: res.status,
      datos: (await res.json().catch(() => ({}))) as Record<string, unknown>,
    };
  };
  const ir = (p: { lat: number; lng: number }) =>
    m.DB.batch([
      m.DB.prepare(
        "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
      ).bind(p.lat, p.lng, c.id),
      m.DB.prepare('DELETE FROM ubicaciones_recientes WHERE usuario_id = ?').bind(c.id),
    ]);
  /** Como si el viaje en curso hubiera durado y recorrido esto (lo miden los puntos del GPS). */
  const recorrer = (metros: number, segundos: number) =>
    m.DB.prepare(
      `UPDATE viajes SET distancia_m_real = ?, iniciado_en = datetime('now', ?) WHERE operacion_id = ?`,
    )
      .bind(metros, `-${segundos} seconds`, id)
      .run();
  const viaje = async () =>
    (await m.llamar('GET', `/datos/viajes/${id}`, undefined, cliente.token)).datos.viaje as {
      estado: string;
      confirmarViaje: { distanciaM: number } | null;
      recogidaReal: unknown;
      noAbordo: { puede: boolean; reportado: boolean } | null;
      pais: string | null;
    };
  const contestar = (aceptar: boolean) =>
    m.llamar('POST', `/datos/viajes/${id}/recogida-real`, { aceptar }, cliente.token);
  const noEstoy = () =>
    m.llamar('POST', `/datos/viajes/${id}/no-estoy-en-el-vehiculo`, {}, cliente.token);
  const cobro = async () =>
    (
      await m.DB.prepare('SELECT estado FROM cobros_viaje WHERE operacion_id = ?')
        .bind(id)
        .first<{ estado: string }>()
    )?.estado;
  const alConductor = async () =>
    (
      await m.DB.prepare(
        'SELECT COALESCE(SUM(monto), 0) AS s FROM movimientos WHERE usuario_id = ? AND instr(referencia, ?) > 0',
      )
        .bind(c.id, id)
        .first<{ s: number }>()
    )?.s;
  const revision = () =>
    m.DB.prepare('SELECT estado, monto, motivos FROM cobros_viaje_revision WHERE operacion_id = ?')
      .bind(id)
      .first<{ estado: string; monto: number; motivos: string }>();
  const bolsillo = async (cual: string, cuenta = c.id) =>
    (
      await m.DB.prepare(
        'SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE cuenta_id = ? AND bolsillo = ? AND instr(referencia, ?) > 0',
      )
        .bind(cuenta, cual, `reserva_viaje:${id}`)
        .first<{ s: number }>()
    )?.s;
  const resolver = (aprobar: boolean, nota = 'Hablamos con los dos y se revisó el recorrido') =>
    m.llamar(
      'POST',
      `/datos/admin/regalos-divoox/cobros-viaje/${id}`,
      { aprobar, nota },
      admin.token,
    );
  const capturas = () => stripe.filter((x) => x.url.endsWith('/payment_intents/pi_viaje/capture'));
  /** «Llegué» en la recogida, sin tocar nada más; aparece a `m` metros (o en el destino) e inicia. */
  const iniciarLejos = async (donde: { lat: number; lng: number }) => {
    await ir(ORIGEN);
    expect((await paso('llegue')).estado).toBe(200);
    // Tardó: ese tiempo iba rodando, no esperando.
    await m.DB.prepare(
      "UPDATE viajes SET llego_en = datetime('now', '-20 minutes') WHERE operacion_id = ?",
    )
      .bind(id)
      .run();
    await ir(donde);
    const r2 = await paso('iniciar', { conPasajero: true });
    expect(r2.estado, JSON.stringify(r2.datos)).toBe(200);
  };
  return {
    m,
    admin,
    cliente,
    c,
    id,
    cot,
    paso,
    ir,
    recorrer,
    viaje,
    contestar,
    noEstoy,
    cobro,
    alConductor,
    revision,
    bolsillo,
    apartar,
    resolver,
    capturas,
    iniciarLejos,
  };
}

describe('Iniciar lejos: qué cobros esperan al equipo', { timeout: 60_000 }, () => {
  it('el caso del revisor: «Llegué», iniciar en el destino y terminar enseguida queda en revisión', async () => {
    const e = await viajeAceptado('tarjeta');
    await e.apartar(150);
    await e.iniciarLejos(DESTINO);
    const fin = await e.paso('terminar');
    expect(fin.estado).toBe(200);
    expect(fin.datos.cobroEnRevision).toBe(true);
    expect(e.capturas()).toHaveLength(0);
    expect(await e.cobro()).toBe('autorizado');
    expect(await e.alConductor()).toBe(0);
    const r = await e.revision();
    expect(r?.estado).toBe('pendiente');
    expect(r?.monto).toBe(e.cot.total);
    expect(JSON.parse(r?.motivos ?? '[]')).toEqual(['muy_corto']);
    // La comisión tampoco se cobra: sigue apartada.
    expect(await e.bolsillo('reservado')).toBe(150);
    // Repetir «terminar» y el reloj no se saltan la revisión.
    expect((await e.paso('terminar')).estado).toBe(200);
    await e.m.DB.prepare(
      "UPDATE viajes SET terminado_en = datetime('now', '-3 hours') WHERE operacion_id = ?",
    )
      .bind(e.id)
      .run();
    await cobrarViajesTerminados(ENTORNO as unknown as Env, e.m.DB);
    expect(e.capturas()).toHaveLength(0);
    expect(await e.bolsillo('reservado')).toBe(150);
    // C-RECIBO-VIAJE: sin cobro no hay recibo que diga «pagado».
    const recibo = await e.m.llamar(
      'POST',
      `/datos/viajes/${e.id}/recibo/enviar`,
      {},
      e.cliente.token,
    );
    expect(recibo.estado).toBe(409);
    // El equipo lo tiene en su lista.
    const lista = (await e.m.llamar('GET', '/datos/admin/regalos-divoox', undefined, e.admin.token))
      .datos.cobrosViaje as { id: string; estado: string; conductor: string }[];
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ id: e.id, estado: 'pendiente' });
  });

  it('el olvidadizo honesto: el pasajero confirma y se cobra el precio acordado, sin espera de más', async () => {
    const e = await viajeAceptado('tarjeta');
    await e.apartar(150);
    await e.iniciarLejos(aMetros(3000));
    const v = await e.viaje();
    expect(v.confirmarViaje?.distanciaM).toBeGreaterThan(2900);
    const aviso = await e.m.DB.prepare(
      "SELECT titulo_es, titulo_en FROM avisos_enviados WHERE usuario_id = ? AND json_extract(datos_json, '$.paso') = 'confirmar_viaje'",
    )
      .bind(e.cliente.id)
      .all<{ titulo_es: string; titulo_en: string }>();
    expect(aviso.results).toEqual([
      { titulo_es: '¿Ya vas en el viaje?', titulo_en: 'Are you on the ride?' },
    ]);
    // La distancia sale en la unidad del país del viaje: la app lo necesita (C-DISTANCIA-POR-PAIS).
    expect(v.pais).toBe('US');
    expect((await e.contestar(true)).estado).toBe(200);
    expect((await e.viaje()).confirmarViaje).toBeNull();
    // Ya dijo que va: «¿Tu viaje empezó sin ti?» no vuelve a salir, ni en curso ni al terminar.
    expect((await e.viaje()).noAbordo).toBeNull();
    await e.recorrer(4000, 600);
    const fin = await e.paso('terminar');
    expect((await e.viaje()).noAbordo).toBeNull();
    expect(fin.datos.totalFinal).toBe(e.cot.total);
    expect(fin.datos.cobroEnRevision).toBe(false);
    expect(await e.revision()).toBeNull();
    expect(e.capturas()).toHaveLength(1);
    expect(await e.alConductor()).toBe(e.cot.total);
    expect(await e.bolsillo('reservado')).toBe(0);
  });

  it('el olvidadizo honesto cuyo pasajero no contesta (o tiene la app vieja) cobra lo acordado, sin espera', async () => {
    const e = await viajeAceptado('tarjeta');
    await e.apartar(150);
    await e.iniciarLejos(aMetros(3000));
    expect((await e.viaje()).confirmarViaje).not.toBeNull();
    await e.recorrer(4000, 600);
    const fin = await e.paso('terminar');
    expect(fin.datos.totalFinal).toBe(e.cot.total);
    expect(fin.datos.cobroEnRevision).toBe(false);
    expect(await e.revision()).toBeNull();
    expect(e.capturas()).toHaveLength(1);
    expect(await e.alConductor()).toBe(e.cot.total);
    expect(await e.bolsillo('reservado')).toBe(0);
    // Y todavía puede reclamar unos minutos: a quien no contestó, la franja le sigue saliendo.
    expect((await e.viaje()).noAbordo).toEqual({ puede: true, reportado: false });
    expect((await e.contestar(false)).estado).toBe(200);
    expect((await e.revision())?.estado).toBe('pendiente');
  });

  it('quien dijo «Sí» sin querer todavía puede avisar: el servidor no cierra el reclamo', async () => {
    const e = await viajeAceptado('tarjeta');
    await e.iniciarLejos(aMetros(3000));
    expect((await e.contestar(true)).estado).toBe(200);
    expect((await e.noEstoy()).estado).toBe(200);
    // Con el aviso guardado, la app vuelve a decirle que lo recibimos.
    expect((await e.viaje()).noAbordo).toEqual({ puede: true, reportado: true });
  });

  it('el pasajero dice que no está: queda el reporte y el cobro en revisión', async () => {
    const e = await viajeAceptado('tarjeta');
    await e.iniciarLejos(aMetros(3000));
    expect((await e.contestar(false)).estado).toBe(200);
    expect((await e.viaje()).noAbordo).toEqual({ puede: true, reportado: true });
    await e.recorrer(4000, 600);
    expect((await e.paso('terminar')).datos.cobroEnRevision).toBe(true);
    expect(JSON.parse((await e.revision())?.motivos ?? '[]')).toContain('pasajero_no_abordo');
    expect(e.capturas()).toHaveLength(0);
  });

  it('iniciar en la recogida no pregunta nada y se cobra como siempre', async () => {
    const e = await viajeAceptado('tarjeta');
    await e.ir(ORIGEN);
    await e.paso('llegue');
    expect((await e.paso('iniciar', { conPasajero: false })).estado).toBe(200);
    expect((await e.viaje()).confirmarViaje).toBeNull();
    expect((await e.paso('terminar')).datos.cobroEnRevision).toBe(false);
    expect(e.capturas()).toHaveLength(1);
  });

  it('empezó a 700 m y terminó enseguida: a revisión aunque el pasajero no diga nada', async () => {
    const e = await viajeAceptado('tarjeta');
    await e.iniciarLejos(aMetros(700));
    expect((await e.viaje()).confirmarViaje).toBeNull();
    await e.recorrer(100, 20);
    expect((await e.paso('terminar')).datos.cobroEnRevision).toBe(true);
    expect(JSON.parse((await e.revision())?.motivos ?? '[]')).toEqual(['muy_corto']);
    expect(e.capturas()).toHaveLength(0);
  });

  it('empezó a 700 m e hizo el viaje: se cobra solo', async () => {
    const e = await viajeAceptado('tarjeta');
    await e.iniciarLejos(aMetros(700));
    await e.recorrer(5500, 700);
    expect((await e.paso('terminar')).datos.cobroEnRevision).toBe(false);
    expect(e.capturas()).toHaveLength(1);
  });

  it('en efectivo: el viaje termina, queda la alerta y la comisión en revisión', async () => {
    const e = await viajeAceptado('efectivo');
    await e.apartar(150);
    await e.iniciarLejos(DESTINO);
    const fin = await e.paso('terminar');
    expect(fin.estado).toBe(200);
    expect(fin.datos.cobrarEnMano).toBe(e.cot.total);
    expect((await e.revision())?.estado).toBe('pendiente');
    expect(await e.bolsillo('reservado')).toBe(150);
    const al = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM alertas_regalo WHERE operacion_id = ? AND tipo = 'cobro_viaje_en_revision'",
    )
      .bind(e.id)
      .first<{ n: number }>();
    expect(al?.n).toBe(1);
  });
});

describe('El equipo resuelve el cobro en revisión, una sola vez', { timeout: 60_000 }, () => {
  it('aprobado: se captura, se acredita al conductor y se cobra la comisión', async () => {
    const e = await viajeAceptado('tarjeta');
    await e.apartar(150);
    await e.iniciarLejos(DESTINO);
    await e.paso('terminar');
    expect((await e.resolver(true)).estado).toBe(200);
    expect(e.capturas()).toHaveLength(1);
    expect(await e.alConductor()).toBe(e.cot.total);
    expect(await e.bolsillo('reservado')).toBe(0);
    expect(await e.bolsillo('prepago')).toBe(-150);
    expect((await e.resolver(false)).estado).toBe(409);
    const recibo = await e.m.llamar(
      'POST',
      `/datos/viajes/${e.id}/recibo/enviar`,
      {},
      e.cliente.token,
    );
    expect(recibo.estado, JSON.stringify(recibo.datos)).toBe(200);
  });

  it('rechazado: la tarjeta se suelta, el conductor no recibe nada y su comisión vuelve', async () => {
    const e = await viajeAceptado('tarjeta');
    await e.apartar(150);
    await e.iniciarLejos(DESTINO);
    await e.paso('terminar');
    expect((await e.resolver(false)).estado).toBe(200);
    expect(await e.cobro()).toBe('anulado');
    expect(e.capturas()).toHaveLength(0);
    expect(await e.alConductor()).toBe(0);
    expect(await e.bolsillo('reservado')).toBe(0);
    expect(await e.bolsillo('prepago')).toBe(0);
    // Ni el reintento de «terminar» ni el reloj lo cobran después.
    await e.paso('terminar');
    await cobrarViajesTerminados(ENTORNO as unknown as Env, e.m.DB);
    expect(e.capturas()).toHaveLength(0);
  });

  it('la autorización vencida: aprobar dice qué pasó y qué hacer, y sigue por revisar', async () => {
    const e = await viajeAceptado('tarjeta');
    await e.iniciarLejos(DESTINO);
    await e.paso('terminar');
    await e.m.DB.prepare(
      "UPDATE cobros_viaje SET creado_en = datetime('now', '-5 days', '-1 hour') WHERE operacion_id = ?",
    )
      .bind(e.id)
      .run();
    const lista = async () =>
      (await e.m.llamar('GET', '/datos/admin/regalos-divoox', undefined, e.admin.token)).datos
        .cobrosViaje as { diasAutorizacion: number | null; partes: unknown }[];
    expect((await lista())[0]).toMatchObject({
      diasAutorizacion: 1,
      partes: { tarjeta: e.cot.total, saldo: 0, regalo: 0, enMano: 0 },
    });
    const menu = (await e.m.llamar('GET', '/datos/panel/avisos', undefined, e.admin.token)).datos;
    expect(menu.menu).toContainEqual({
      clave: 'gift-codes',
      cantidad: 1,
      tono: 'urgente',
      urgentes: 1,
    });
    expect(menu.campana.avisos).toContainEqual(
      expect.objectContaining({ tipo: 'cobro_viaje', id: e.id, resuelto: false }),
    );
    vencida = true;
    const r = await e.resolver(true);
    expect(r.estado).toBe(409);
    // Dice qué pasó y qué hacer, traducido (esta sesión de prueba va en inglés).
    expect(JSON.stringify(r.datos)).toContain('Reject it to close the trip');
    expect((await e.revision())?.estado).toBe('pendiente');
    expect(await e.alConductor()).toBe(0);
    expect((await e.resolver(false)).estado).toBe(200);
    expect(await e.cobro()).toBe('anulado');
    expect(
      (await e.m.llamar('GET', '/datos/panel/avisos', undefined, e.admin.token)).datos.menu.some(
        (x: { clave: string }) => x.clave === 'gift-codes',
      ),
    ).toBe(false);
  });

  it('mientras espera, ni el reloj de reservas ni la salud ni la conciliación lo toman por colgado', async () => {
    const e = await viajeAceptado('tarjeta');
    await e.apartar(150);
    await e.iniciarLejos(DESTINO);
    await e.paso('terminar');
    await e.m.DB.batch([
      e.m.DB.prepare(
        "UPDATE operaciones SET actualizado_en = datetime('now', '-5 hours') WHERE id = ?",
      ).bind(e.id),
      e.m.DB.prepare(
        "INSERT OR REPLACE INTO config (clave, valor) VALUES ('corte_reservas_colgadas', '2026-12-16 00:00:01')",
      ),
    ]);
    expect(await candidatasColgadas(e.m.DB, '2026-12-16 00:00:01')).toEqual([]);
    expect(await saludReservasColgadas(e.m.DB)).toBe('ok');
    const hoy = new Date().toISOString().slice(0, 10);
    expect((await conciliarViajes(e.m.DB, hoy)).cuadra).toBe(true);
  });

  // C-SALUD-VIAJES-EN-REVISION (26 dic 2026): un viaje de prueba en efectivo con el cobro en revisión
  // dejó la pieza «viajes» de la salud en error, el sitio de pruebas en 503 y la publicación a
  // producción frenada. La prueba de arriba miraba la otra pieza (reservasColgadas), no esta.
  for (const metodo of ['efectivo', 'tarjeta'] as const)
    it(`mientras espera al equipo, la pieza «viajes» de la salud sigue en verde (${metodo})`, async () => {
      const e = await viajeAceptado(metodo);
      await e.apartar(150);
      await e.iniciarLejos(DESTINO);
      expect((await e.paso('terminar')).estado).toBe(200);
      expect((await e.revision())?.estado).toBe('pendiente');
      expect(await e.bolsillo('reservado')).toBe(150);
      const hace = (cuanto: string) =>
        e.m.DB.prepare("UPDATE operaciones SET actualizado_en = datetime('now', ?) WHERE id = ?")
          .bind(cuanto, e.id)
          .run();
      for (const cuanto of ['-15 minutes', '-5 hours', '-3 days']) {
        await hace(cuanto);
        expect(await saludViajes(e.m.DB)).toBe('ok');
      }
    });

  // Hallazgo del revisor: al RECHAZAR, la comisión vuelve al conductor (suma cero, sin marca de
  // cobrada) y la rama de C-RESERVA-POR-VUELTA lo tomaba por una devolución indebida durante un día.
  for (const metodo of ['efectivo', 'tarjeta'] as const)
    for (const aprobar of [true, false])
      it(`resuelto por el equipo (${aprobar ? 'aprobado' : 'rechazado'}, ${metodo}), la pieza «viajes» queda en verde`, async () => {
        const e = await viajeAceptado(metodo);
        await e.apartar(150);
        await e.iniciarLejos(DESTINO);
        expect((await e.paso('terminar')).estado).toBe(200);
        expect((await e.resolver(aprobar)).estado).toBe(200);
        expect(await e.bolsillo('reservado')).toBe(0);
        await e.m.DB.prepare(
          "UPDATE operaciones SET actualizado_en = datetime('now', '-15 minutes') WHERE id = ?",
        )
          .bind(e.id)
          .run();
        expect(await saludViajes(e.m.DB)).toBe('ok');
      });

  it('resuelto el cobro, lo apartado que nadie cobró ni devolvió sí pone la pieza «viajes» en rojo', async () => {
    const e = await viajeAceptado('efectivo');
    await e.apartar(150);
    await e.iniciarLejos(DESTINO);
    expect((await e.paso('terminar')).estado).toBe(200);
    await e.m.DB.batch([
      e.m.DB.prepare(
        "UPDATE operaciones SET actualizado_en = datetime('now', '-15 minutes') WHERE id = ?",
      ).bind(e.id),
      // Una decisión que quedó anotada sin tocar lo apartado: eso ya no es «a propósito».
      e.m.DB.prepare(
        "UPDATE cobros_viaje_revision SET estado = 'rechazado' WHERE operacion_id = ?",
      ).bind(e.id),
    ]);
    expect(await e.bolsillo('reservado')).toBe(150);
    expect(await saludViajes(e.m.DB)).toBe('error');
  });
});

describe('«No estoy en el vehículo» también después de terminar', { timeout: 60_000 }, () => {
  it('unos minutos después: se acepta, va a revisión y, si el equipo lo rechaza, se devuelve', async () => {
    const e = await viajeAceptado('tarjeta');
    await e.apartar(150);
    await e.ir(ORIGEN);
    await e.paso('llegue');
    await e.paso('iniciar', { conPasajero: false });
    await e.recorrer(6000, 700);
    await e.paso('terminar');
    expect(e.capturas()).toHaveLength(1);
    expect((await e.viaje()).noAbordo).toEqual({ puede: true, reportado: false });
    expect((await e.noEstoy()).estado).toBe(200);
    expect((await e.revision())?.estado).toBe('pendiente');
    expect((await e.resolver(false)).estado).toBe(200);
    const devoluciones = stripe.filter((x) => x.url.endsWith('/refunds'));
    expect(devoluciones).toHaveLength(1);
    expect(devoluciones[0]?.cuerpo).toContain(`amount=${e.cot.total}`);
    expect(await e.alConductor()).toBe(0);
    expect(await e.bolsillo('prepago')).toBe(0);
  });

  it('C-RECHAZO-CIERRE: una decisión incompleta no promete devolución ni pierde su resolución', async () => {
    const e = await viajeAceptado('efectivo');
    await e.ir(ORIGEN);
    await e.paso('llegue');
    await e.paso('iniciar', { conPasajero: false });
    await e.recorrer(6000, 700);
    expect((await e.paso('terminar')).estado).toBe(200);
    expect((await e.noEstoy()).estado).toBe(200);
    expect((await e.paso('terminar')).estado).toBe(200);
    await e.m.DB.prepare(
      "UPDATE cobros_viaje_revision SET decision='rechazar' WHERE operacion_id=?",
    )
      .bind(e.id)
      .run();
    const pendiente = await e.paso('terminar');
    expect.soft(pendiente.estado).toBe(409);
    expect.soft(pendiente.datos.codigo).toBe('COBRO_VIAJE_EN_REVISION');
    expect((await e.resolver(false)).estado).toBe(200);
    expect((await e.paso('terminar')).datos.codigo).toBe('COBRO_VIAJE_RECHAZADO');
  });

  it('C-RECHAZO-CIERRE: repetir terminar después de rechazar no vuelve a pedir dinero ni cambia la referencia', async () => {
    const e = await viajeAceptado('efectivo');
    await e.ir(ORIGEN);
    await e.paso('llegue');
    await e.paso('iniciar', { conPasajero: false });
    await e.recorrer(6000, 700);
    const clave = crypto.randomUUID();
    const terminar = (llave: string) =>
      e.m.llamar('POST', '/datos/conductor/operaciones/' + e.id + '/terminar', {}, e.c.token, {
        'idempotency-key': llave,
        'x-idioma': 'en',
      });
    const normal = await terminar(clave);
    expect(normal.datos.cobrarEnMano).toBeGreaterThan(0);
    expect((await e.paso('terminar')).datos).toMatchObject({
      cobrarEnMano: normal.datos.cobrarEnMano,
      enMano: normal.datos.enMano,
    });
    expect((await e.noEstoy()).estado).toBe(200);
    expect((await e.resolver(false)).estado).toBe(200);
    const referencia = () =>
      e.m.DB.prepare('SELECT ref_monto,ref_tasa,ref_fecha FROM viajes WHERE operacion_id=?')
        .bind(e.id)
        .first();
    const anterior = await referencia();
    for (const llave of [clave, crypto.randomUUID()]) {
      const rechazo = await terminar(llave);
      expect(rechazo.estado).toBe(409);
      expect(rechazo.datos).toEqual({
        codigo: 'COBRO_VIAJE_RECHAZADO',
        error:
          'The trip has ended. The charge was rejected. Do not charge the rider. Contact Support if you have questions.',
      });
      expect(await referencia()).toEqual(anterior);
    }
  });

  it('pasado el plazo ya no se ofrece ni se acepta', async () => {
    const e = await viajeAceptado('efectivo');
    await e.ir(ORIGEN);
    await e.paso('llegue');
    await e.paso('iniciar', { conPasajero: false });
    await e.paso('terminar');
    await e.m.DB.prepare(
      'UPDATE viajes SET terminado_en = datetime(?1, ?2) WHERE operacion_id = ?3',
    )
      .bind('now', `-${MINUTOS_NO_ABORDO_DESPUES + 1} minutes`, e.id)
      .run();
    expect((await e.viaje()).noAbordo).toBeNull();
    expect((await e.noEstoy()).estado).toBe(409);
  });
});

describe('Olvidar iniciar no es fraude: no toca el crédito del conductor', () => {
  it.each(['rodando_sin_iniciar', 'inicio_tarde', 'cobro_viaje_en_revision'])(
    'con la alerta «%s» sigue con su crédito; con una de fraude, no',
    async (tipo) => {
      const e = await viajeAceptado('efectivo');
      await e.m.DB.prepare(
        "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia) VALUES ('l1', ?, 'prepago', 'US', 'USD', 500, 'recarga', 'recarga-credito')",
      )
        .bind(e.c.id)
        .run();
      const antes = await limiteCredito(e.m.DB, e.c.id);
      expect(antes).toBeGreaterThan(0);
      const alertar = (t: string) =>
        e.m.DB.prepare(
          'INSERT INTO alertas_regalo (id, tipo, operacion_id, conductor_id) VALUES (?, ?, ?, ?)',
        )
          .bind(crypto.randomUUID(), t, e.id, e.c.id)
          .run();
      await alertar(tipo);
      expect(await limiteCredito(e.m.DB, e.c.id)).toBe(antes);
      await alertar('misma_pareja');
      expect(await limiteCredito(e.m.DB, e.c.id)).toBe(0);
    },
  );
});

/**
 * Devolución del tesorero (26 dic 2026): una decisión cortada a la mitad nunca deja el dinero partido, y
 * una deuda anterior del pasajero no la paga el conductor de un viaje rechazado.
 */
describe('Una decisión cortada, y las deudas anteriores', { timeout: 60_000 }, () => {
  /** Terminó y se cobró con tarjeta; después el pasajero avisó que no iba. */
  async function cobradoYAvisado(metodo: Metodo = 'tarjeta', deuda = 0) {
    const e = await viajeAceptado(metodo);
    await e.apartar(150);
    if (deuda)
      await e.m.DB.batch([
        e.m.DB.prepare(
          `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general)
           VALUES ('op-vieja', 'moto', 'viaje_pasajero', ?, ?, 'cancelada')`,
        ).bind(e.cliente.id, ZONA),
        e.m.DB.prepare(
          `INSERT INTO deudas_pasajero (id, cliente_id, operacion_id, motivo, monto, moneda)
           VALUES ('deuda-vieja', ?, 'op-vieja', 'cancelacion', ?, 'USD')`,
        ).bind(e.cliente.id, deuda),
      ]);
    await e.ir(ORIGEN);
    await e.paso('llegue');
    await e.paso('iniciar', { conPasajero: false });
    await e.recorrer(6000, 700);
    expect((await e.paso('terminar')).estado).toBe(200);
    expect((await e.noEstoy()).estado).toBe(200);
    const ganancias = async () =>
      Number(
        (
          await e.m.DB.prepare(
            'SELECT COALESCE(SUM(monto), 0) AS s FROM movimientos WHERE usuario_id = ?',
          )
            .bind(e.c.id)
            .first<{ s: number }>()
        )?.s,
      );
    const comisiones = async () =>
      Number(
        (
          await e.m.DB.prepare(
            "SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE cuenta_id = 'tumbite' AND bolsillo = 'comisiones'",
          ).first<{ s: number }>()
        )?.s,
      );
    /** Lo próximo que escriba en esta tabla falla, como un corte en ese paso. */
    const cortarEn = (tabla: string, cuando: string) =>
      e.m.DB.prepare(
        `CREATE TRIGGER corte BEFORE INSERT ON ${tabla} WHEN ${cuando} BEGIN SELECT RAISE(ABORT, 'corte de prueba'); END`,
      ).run();
    const arreglar = () => e.m.DB.prepare('DROP TRIGGER corte').run();
    const devoluciones = () => stripe.filter((x) => x.url.endsWith('/refunds'));
    return { ...e, ganancias, comisiones, cortarEn, arreglar, devoluciones };
  }
  const RECHAZO_COMISION = "NEW.concepto LIKE 'devolucion_viaje:%'";

  it('un rechazo cortado después de devolver la tarjeta no se puede aprobar; se termina sin repetir nada', async () => {
    const e = await cobradoYAvisado();
    await e.cortarEn('libro', RECHAZO_COMISION);
    expect((await e.resolver(false)).estado).toBeGreaterThanOrEqual(500);
    expect((await e.revision())?.estado).toBe('pendiente');
    expect(e.devoluciones()).toHaveLength(1);
    await e.arreglar();
    const aprobar = await e.resolver(true);
    expect(aprobar.estado).toBe(409);
    expect(JSON.stringify(aprobar.datos)).toContain('already started going back to the rider');
    expect((await e.revision())?.estado).toBe('pendiente');
    // Terminar el rechazo: una sola devolución, un solo descuento, la comisión de vuelta.
    expect((await e.resolver(false)).estado).toBe(200);
    expect((await e.revision())?.estado).toBe('rechazado');
    expect(e.devoluciones()).toHaveLength(1);
    expect(await e.ganancias()).toBe(0);
    expect(await e.bolsillo('prepago')).toBe(0);
    expect(await e.comisiones()).toBe(0);
    expect((await e.resolver(false)).estado).toBe(409);
    expect(await e.ganancias()).toBe(0);
  });

  it('Stripe devolvió pero el proceso se cayó antes de anotarlo: al retomar no se devuelve otra vez', async () => {
    const e = await cobradoYAvisado();
    await e.cortarEn('movimientos', "NEW.referencia LIKE 'cobro-rechazado:%'");
    expect((await e.resolver(false)).estado).toBeGreaterThanOrEqual(500);
    await e.arreglar();
    devueltas = [{ id: 're_viaje', status: 'succeeded', metadata: { viaje_id: e.id } }];
    expect((await e.resolver(true)).estado).toBe(409);
    expect((await e.resolver(false)).estado).toBe(200);
    expect(e.devoluciones()).toHaveLength(1);
    expect(await e.ganancias()).toBe(0);
  });

  it('una caída a mitad nunca deja el viaje como resuelto: bloquea unos minutos y se retoma', async () => {
    const e = await cobradoYAvisado();
    // Así queda la fila si el proceso muere sin error que capturar.
    const caida = (hace: string) =>
      e.m.DB.prepare(
        "UPDATE cobros_viaje_revision SET decision = 'rechazar', decidiendo_en = datetime('now', ?) WHERE operacion_id = ?",
      )
        .bind(hace, e.id)
        .run();
    await caida('-1 minutes');
    expect((await e.resolver(false)).estado).toBe(409);
    expect(e.devoluciones()).toHaveLength(0);
    await caida('-10 minutes');
    const lista = await e.m.llamar('GET', '/datos/admin/regalos-divoox', undefined, e.admin.token);
    expect(lista.datos.cobrosViaje[0]).toMatchObject({
      estado: 'pendiente',
      rechazoSinTerminar: true,
    });
    expect((await e.resolver(false)).estado).toBe(200);
    expect(await e.ganancias()).toBe(0);
  });

  it('mientras se decide, el viaje sigue pendiente (se marca resuelto al final)', async () => {
    const e = await cobradoYAvisado();
    await e.m.DB.prepare('CREATE TABLE vio (estado TEXT)').run();
    await e.m.DB.prepare(
      `CREATE TRIGGER mira AFTER INSERT ON libro WHEN ${RECHAZO_COMISION}
       BEGIN INSERT INTO vio SELECT estado FROM cobros_viaje_revision; END`,
    ).run();
    expect((await e.resolver(false)).estado).toBe(200);
    const { results } = await e.m.DB.prepare('SELECT DISTINCT estado FROM vio').all();
    expect(results).toEqual([{ estado: 'pendiente' }]);
  });

  it('una aprobación cortada que sí cobró en Stripe se puede rechazar y se devuelve', async () => {
    const e = await viajeAceptado('tarjeta');
    await e.iniciarLejos(DESTINO);
    await e.paso('terminar');
    await e.m.DB.prepare(
      "CREATE TRIGGER corte BEFORE INSERT ON movimientos BEGIN SELECT RAISE(ABORT, 'corte de prueba'); END",
    ).run();
    expect((await e.resolver(true)).estado).toBeGreaterThanOrEqual(500);
    await e.m.DB.prepare('DROP TRIGGER corte').run();
    expect(await e.cobro()).toBe('autorizado');
    cobradaEnStripe = e.cot.total;
    expect((await e.resolver(false)).estado).toBe(200);
    expect(stripe.filter((x) => x.url.endsWith('/refunds'))).toHaveLength(1);
    const suma = await e.m.DB.prepare(
      'SELECT COALESCE(SUM(monto), 0) AS s FROM movimientos WHERE usuario_id = ?',
    )
      .bind(e.c.id)
      .first<{ s: number }>();
    expect(suma?.s).toBe(0);
  });

  it.each(['tarjeta', 'efectivo'] as Metodo[])(
    'con %s y una deuda anterior: rechazar la deja pendiente y no se la cobra al conductor',
    async (metodo) => {
      const e = await cobradoYAvisado(metodo, 200);
      const deuda = () =>
        e.m.DB.prepare(
          "SELECT estado, cobrada_en FROM deudas_pasajero WHERE id = 'deuda-vieja'",
        ).first();
      // C-DEUDA-TARJETA-NO-DESCUENTA: con tarjeta la deuda ni siquiera llega a sumarse (se captura solo
      // el precio cotizado); en efectivo sí se suma y el rechazo la deshace.
      const enMano = metodo !== 'tarjeta';
      expect(await deuda()).toEqual(
        enMano
          ? { estado: 'cobrada', cobrada_en: e.id }
          : { estado: 'pendiente', cobrada_en: null },
      );
      expect((await e.resolver(false)).estado).toBe(200);
      expect(await deuda()).toEqual({ estado: 'pendiente', cobrada_en: null });
      expect(await e.ganancias()).toBe(0);
      expect(await e.comisiones()).toBe(0);
      const total = await e.m.DB.prepare(
        'SELECT total_final_centavos AS t FROM viajes WHERE operacion_id = ?',
      )
        .bind(e.id)
        .first<{ t: number }>();
      expect(total?.t).toBe(e.cot.total);
      // La próxima vez que se cobre, se le descuenta a quien de verdad la cobró; y anularla después
      // devuelve solo ese descuento, no el que ya se deshizo.
      const ref = await refCobroDeuda(e.m.DB, 'deuda-vieja', 'op-nueva');
      // Con tarjeta nunca se cobró ni se deshizo: su primer cobro lleva la referencia de siempre.
      expect(ref).toBe(
        enMano ? 'deuda-viaje:deuda-vieja:op-nueva:cobrador' : 'deuda-viaje:deuda-vieja:cobrador',
      );
      const anular = await anularDeudaPasajero(undefined, e.m.DB, {
        deudaId: 'deuda-vieja',
        motivo: 'Fue un error de la aplicación',
        devolverAlPasajero: false,
        autorId: e.admin.id,
      });
      expect(anular.devueltoAlConductor).toBe(0);
      expect(await e.ganancias()).toBe(0);
    },
  );

  it('anular una deuda cobrada en un segundo viaje devuelve ese descuento, una vez', async () => {
    const e = await cobradoYAvisado('efectivo', 200);
    await e.resolver(false);
    const otro = await e.m.cuenta('repartidor', 'Otro Conductor');
    await e.m.DB.batch([
      e.m.DB.prepare(
        "UPDATE deudas_pasajero SET estado = 'cobrada', cobrada_en = 'op-nueva' WHERE id = 'deuda-vieja'",
      ),
      e.m.DB.prepare(
        "INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia) VALUES ('mov-2', ?, -200, 'ajuste', 'deuda-viaje:deuda-vieja:op-nueva:cobrador')",
      ).bind(otro.id),
    ]);
    const anular = await anularDeudaPasajero(undefined, e.m.DB, {
      deudaId: 'deuda-vieja',
      motivo: 'Fue un error de la aplicación',
      devolverAlPasajero: false,
      autorId: e.admin.id,
    });
    expect(anular.devueltoAlConductor).toBe(200);
    const de = async (id: string) =>
      (
        await e.m.DB.prepare(
          'SELECT COALESCE(SUM(monto), 0) AS s FROM movimientos WHERE usuario_id = ?',
        )
          .bind(id)
          .first<{ s: number }>()
      )?.s;
    expect(await de(otro.id)).toBe(0);
    expect(await de(e.c.id)).toBe(0);
  });

  it('la comisión devuelta sale del informe de dinero y deja de dar puntos', async () => {
    const e = await cobradoYAvisado('efectivo');
    const puntos = async () =>
      Number(
        (
          await e.m.DB.prepare('SELECT puntos FROM repartidores WHERE usuario_id = ?')
            .bind(e.c.id)
            .first<{ puntos: number }>()
        )?.puntos,
      );
    const informe = async () =>
      (
        await leerHistorial(e.m.DB, {
          personaId: e.c.id,
          desde: '2020-01-01',
          hasta: '2999-01-01',
          limite: 50,
        })
      ).filas.find((x) => x.id === e.id);
    expect(await puntos()).toBeGreaterThan(0);
    expect(await informe()).toMatchObject({ total: e.cot.total, comisionDivoox: 150 });
    expect((await e.resolver(false)).estado).toBe(200);
    expect(await puntos()).toBe(0);
    // La parte del Gerente sale de la suma de estas filas (gerentesZona.ts): la devolución la deja en cero.
    const base = await e.m.DB.prepare(
      `SELECT COUNT(*) AS filas, SUM(monto) AS s FROM libro
        WHERE cuenta_id = 'tumbite' AND bolsillo = 'comisiones' AND instr(referencia, ':' || ? || ':') > 0`,
    )
      .bind(e.c.id)
      .first();
    expect(base).toEqual({ filas: 2, s: 0 });
    expect(await informe()).toMatchObject({ total: 0, comisionDivoox: 0, conductorRecibe: 0 });
  });
});

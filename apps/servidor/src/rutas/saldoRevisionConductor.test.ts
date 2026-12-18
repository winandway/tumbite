import { describe, expect, it } from 'vitest';
import { ORIGEN_CCS, abrirCaracas, conductorListoVe, escenarioVe } from '../pruebas/motoVe';
import { detalleParaConductor } from '../viajeReal';

/**
 * C-REGALO-EN-REVISION-VISIBLE (9 dic 2026, Richard) — Venezuela y todos los países con Saldo Divoox.
 * Cuando el pasajero paga con su Saldo Divoox y el viaje parece raro, esa parte queda en revisión. El
 * conductor la ve en el detalle de la carrera y en Ganancias, con el motivo en sus palabras, y recibe
 * un aviso en los dos idiomas cuando el equipo la aprueba o la rechaza.
 */
const DESTINO = { lat: 10.4806, lng: -66.8406, direccion: 'Destino' };

async function preparar() {
  const e = await escenarioVe();
  await abrirCaracas(e);
  expect(
    (await e.m.llamar('PUT', '/datos/admin/tasas-referencia/VE', { tasa: 236.4567 }, e.admin.token))
      .estado,
  ).toBe(200);
  let n = 0;
  const pasajero = (metodo: string, ruta: string, cuerpo?: unknown) =>
    e.m.llamar(metodo, ruta, cuerpo, e.cliente.token, {
      'idempotency-key': `pedir-revision-${++n}-abcdef`,
      'x-aparato': 'aparato-revision-pasajero-1',
    });
  const carga = await e.m.llamar(
    'POST',
    `/datos/admin/saldo-clientes/${e.cliente.id}/cargas`,
    {
      monto: 2000,
      motivo: 'carrera_regalo',
      idempotencia: `carga-${Math.random().toString(36).slice(2, 12)}`,
    },
    e.admin.token,
  );
  expect(carga.estado, JSON.stringify(carga.datos)).toBeLessThan(300);
  const c = await conductorListoVe(e, 2000);
  const q = await pasajero('POST', '/datos/viajes/cotizar', {
    servicio: 'moto',
    origen: ORIGEN_CCS,
    destino: DESTINO,
  });
  expect(q.estado).toBe(201);
  const v = await pasajero('POST', '/datos/viajes', {
    cotizacionId: q.datos.cotizacion.id,
    metodoPago: 'saldo',
    usarSaldo: true,
  });
  expect(v.estado).toBe(201);
  const id = v.datos.viaje.id as string;
  expect((await c.paso(id, 'aceptar')).estado).toBe(200);
  expect((await c.paso(id, 'llegue')).estado).toBe(200);
  const pin = (await pasajero('GET', `/datos/viajes/${id}`)).datos.viaje.pin;
  expect((await c.paso(id, 'iniciar', { pin })).estado).toBe(200);
  // Termina sin recorrer nada: queda en revisión.
  const fin = await c.paso(id, 'terminar');
  expect(fin.datos).toMatchObject({ regaloEnRevision: true });
  const uso = await e.m.DB.prepare(
    'SELECT monto, detalle FROM usos_saldo_divoox WHERE operacion_id = ?',
  )
    .bind(id)
    .first<{ monto: number; detalle: string }>();
  if (!uso) throw new Error('sin uso');
  const resolver = (aprobar: boolean) =>
    e.m.llamar(
      'POST',
      `/datos/admin/saldo-clientes/revisiones/${id}`,
      { aprobar, nota: 'Revisado por el equipo' },
      e.admin.token,
    );
  const avisos = () =>
    e.m.DB.prepare(
      "SELECT titulo_es, cuerpo_es, titulo_en, cuerpo_en FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'saldo_divoox_revision'",
    )
      .bind(c.rep.id)
      .all<{ titulo_es: string; cuerpo_es: string; titulo_en: string; cuerpo_en: string }>();
  return { e, c, id, uso, resolver, avisos };
}

describe('C-REGALO-EN-REVISION-VISIBLE: el motivo en palabras del conductor', () => {
  it('«Terminó a 676 m del destino.» se lee «terminó a 676 m del destino» y en inglés en millas', () => {
    expect(detalleParaConductor('Terminó a 676 m del destino.', 'es')).toBe(
      'terminó a 676 m del destino',
    );
    expect(detalleParaConductor('Terminó a 676 m del destino.', 'en')).toBe(
      'it ended 0.4 mi from the destination',
    );
    expect(detalleParaConductor('Terminó a 50 m del destino.', 'en')).toBe(
      'it ended 164 ft from the destination',
    );
  });

  it('varios motivos, con «2.0 km» sin partir la frase; lo desconocido no se inventa', () => {
    const d =
      'Terminó sin moverse: recorrió 0 m de 2.0 km cotizados. Terminó sin una ubicación reciente del conductor.';
    expect(detalleParaConductor(d, 'es')).toBe(
      'terminó sin moverse: recorrió 0 m de 2.0 km cotizados; terminó sin una ubicación reciente de tu celular',
    );
    expect(detalleParaConductor(d, 'en')).toBe(
      'it ended without moving: 0 ft driven of 1.2 mi quoted; it ended without a recent location from your phone',
    );
    expect(
      detalleParaConductor(
        'El teléfono del pasajero estuvo lejos del conductor (3 de 4 lecturas).',
        'es',
      ),
    ).toBe('el teléfono del pasajero estuvo lejos de ti (3 de 4 lecturas)');
    expect(detalleParaConductor('Otra cosa rara.', 'en')).toBe('the trip did not look complete');
    expect(detalleParaConductor('', 'es')).toBe('el viaje no parece completo');
  });
});

describe('C-REGALO-EN-REVISION-VISIBLE: el conductor lo ve y recibe el aviso', () => {
  it('lo ve en el detalle de la carrera y en Ganancias, con el monto y el motivo', async () => {
    const p = await preparar();
    const recibo = await p.c.yo('GET', `/datos/conductor/viajes/${p.id}/recibo`);
    expect(recibo.estado).toBe(200);
    expect(recibo.datos.recibo.saldoEnRevision).toEqual({
      monto: p.uso.monto,
      moneda: 'USD',
      detalle: {
        es: detalleParaConductor(p.uso.detalle, 'es'),
        en: detalleParaConductor(p.uso.detalle, 'en'),
      },
    });
    const saldo = await p.c.yo('GET', '/datos/repartidor/saldo-prepago');
    expect(saldo.datos.saldoDivooxEnRevision).toEqual([
      expect.objectContaining({ operacionId: p.id, monto: p.uso.monto, moneda: 'USD' }),
    ]);
    // Al resolverlo deja de estar en revisión.
    expect((await p.resolver(true)).estado).toBe(200);
    expect(
      (await p.c.yo('GET', `/datos/conductor/viajes/${p.id}/recibo`)).datos.recibo.saldoEnRevision,
    ).toBeNull();
    expect(
      (await p.c.yo('GET', '/datos/repartidor/saldo-prepago')).datos.saldoDivooxEnRevision,
    ).toEqual([]);
  });

  it('aprobado: le avisa que ya está en sus ganancias, en los dos idiomas', async () => {
    const p = await preparar();
    expect((await p.resolver(true)).estado).toBe(200);
    const { results } = await p.avisos();
    const dinero = `$${(p.uso.monto / 100).toFixed(2)}`;
    expect(results).toEqual([
      {
        titulo_es: 'Saldo Divoox aprobado',
        cuerpo_es: `Aprobamos ${dinero} del Saldo Divoox de tu carrera: ya está en tus ganancias.`,
        titulo_en: 'Divoox Balance approved',
        cuerpo_en: `We approved ${dinero} of Divoox Balance from your trip. It’s now in your earnings.`,
      },
    ]);
  });

  it('rechazado: le avisa con el motivo, amable y claro, en los dos idiomas', async () => {
    const p = await preparar();
    expect((await p.resolver(false)).estado).toBe(200);
    const { results } = await p.avisos();
    const dinero = `$${(p.uso.monto / 100).toFixed(2)}`;
    expect(results).toHaveLength(1);
    expect(results[0]?.cuerpo_es).toBe(
      `No pudimos aprobar ${dinero} del Saldo Divoox de tu carrera: ${detalleParaConductor(p.uso.detalle, 'es')}. Si crees que es un error, escríbenos desde Ayuda en la app y lo revisamos contigo.`,
    );
    expect(results[0]?.cuerpo_en).toContain(
      `We couldn’t approve ${dinero} of Divoox Balance from your trip: ${detalleParaConductor(p.uso.detalle, 'en')}.`,
    );
  });
});

describe('C-TARJETA-POR-CASO: la tarjeta del superadmin dice la ciudad y de dónde salió el saldo', () => {
  it('trae la ciudad del viaje y el origen del saldo (un regalo del equipo, sin inventar)', async () => {
    const p = await preparar();
    const lista = await p.e.m.llamar(
      'GET',
      '/datos/admin/saldo-clientes',
      undefined,
      p.e.admin.token,
    );
    expect(lista.estado).toBe(200);
    const r = lista.datos.revisiones.find((x: { operacionId: string }) => x.operacionId === p.id);
    expect(r).toBeTruthy();
    const zona = await p.e.m.DB.prepare(
      'SELECT z.id, z.nombre FROM operaciones o JOIN zonas z ON z.id = o.zona_id WHERE o.id = ?',
    )
      .bind(p.id)
      .first<{ id: string; nombre: string }>();
    expect(r.zonaId).toBe(zona?.id);
    expect(r.ciudad).toBe(zona?.nombre);
    expect(r.ciudad).toBeTruthy();
    // Carga a mano del equipo = regalo; el monto del origen es lo que pagó del viaje.
    expect(r.origenes.length).toBeGreaterThan(0);
    expect(r.origenes[0]).toMatchObject({ tipo: 'regalo', nombre: null });
  });
});

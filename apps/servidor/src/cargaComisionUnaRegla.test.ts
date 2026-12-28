import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SERVICIOS_VIAJE } from '@tumbite/compartido';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AJUSTES_AGENTE_DE_FABRICA, candidatosAgente } from './agenteOferta';
import { servicioFinancieroViaje } from './finanzas/conductor';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { SQL_TARIFAS_SIN_COMISION } from './saludViajesSql';

/**
 * C-CARGA-COMISION-UNA-REGLA (27 dic 2026, permiso de Gerencia; dinero de Divoox y de los
 * conductores) — todos los países. Carga cobra como Carro en TODOS lados: la oferta decía la comisión
 * de Carro y al aceptar se apartaba (y se cobraba) la de Moto. Moto y Carro llevan aquí comisiones
 * distintas a propósito: con la misma, el fallo no se ve.
 */
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de carga' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Punto de descarga' };
const MIAMI = 'US-FL-MIAMI';
const MOTO_PB = 500;
const CARRO_PB = 1500;
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42,
  0x60, 0x82,
]);

beforeEach(() => {
  vi.stubGlobal('fetch', async () => Response.json({ data: [{ status: 'ok', id: 't' }] }));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

type M = ReturnType<typeof mundo>;

const politica = (m: M, servicio: 'ride' | 'car', pb: number, moneda = 'USD') =>
  m.DB.prepare(
    `INSERT INTO politicas_financieras (id, nombre, servicio, tipo_cuenta, pais, modalidad, moneda, regla_json,
       vigente_desde, prioridad, activa, revision_legal_aprobada, motivo)
     VALUES (?, 'De prueba', ?, 'conductor', 'US', 'prepago', ?, ?, '2020-01-01 00:00:00', 90, 1, 1, 'Prueba')`,
  )
    .bind(
      `prueba-${servicio}-${moneda}`,
      servicio,
      moneda,
      JSON.stringify({ tipo: 'porcentaje', pb }),
    )
    .run();

const cargaSinComision = async (m: M) =>
  (
    await m.DB.prepare(SQL_TARIFAS_SIN_COMISION).all<{ zona: string; servicio: string }>()
  ).results.filter((r) => r.servicio === 'carga');

const conSaldo = (m: M, conductor: string, monto: number) =>
  m.DB.prepare(
    `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia)
     VALUES (?1, ?2, 'prepago', 'US', 'USD', ?3, 'recarga', ?1)`,
  )
    .bind(`saldo:${conductor}`, conductor, monto)
    .run();

async function escena() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Paula Mudanza');
  const encender = { estado: 'disponible' };
  await m.llamar('PUT', '/datos/admin/servicios/carga', encender, admin.token);
  await m.llamar('PUT', `/datos/admin/servicios/carga/zonas/${MIAMI}`, encender, admin.token);
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'carga',
      zona: MIAMI,
      tarifa: { base: 400, porKm: 70, porMinuto: 8, minimo: 800, valorMaximo: 200_000 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  const pedir = async () => {
    const cot = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'carga', origen: ORIGEN, destino: DESTINO },
      cliente.token,
    );
    const r = await m.llamar(
      'POST',
      '/datos/viajes',
      {
        cotizacionId: cot.datos.cotizacion.id,
        metodoPago: 'efectivo',
        paquete: {
          descripcion: 'Una nevera y un sofá',
          tamano: 'grande',
          valorDeclarado: 50_000,
          destinatario: { nombre: 'Lucía Destino', telefono: '3055550177' },
          sinProhibidos: true,
        },
      },
      cliente.token,
    );
    expect(r.estado).toBe(201);
    return { id: r.datos.viaje.id as string, total: cot.datos.cotizacion.total as number };
  };
  const conPickup = async () => {
    const c = await conductorDeMoto(m, ORIGEN, MIAMI, 'carga');
    await m.DB.prepare("UPDATE vehiculos SET carroceria = 'pickup', plazas = 2 WHERE id = ?")
      .bind(c.vehiculo)
      .run();
    return c;
  };
  return { m, cliente, pedir, conPickup };
}

describe('Carga cobra la comisión de Carro en todos lados (C-CARGA-COMISION-UNA-REGLA)', () => {
  it('lo ofrecido, lo apartado y lo cobrado es lo mismo', async () => {
    const { m, cliente, pedir, conPickup } = await escena();
    await politica(m, 'ride', MOTO_PB);
    await politica(m, 'car', CARRO_PB);
    const c = await conPickup();
    await conSaldo(m, c.id, 5000);
    const suma = async (cuenta: string, bolsillo: string) =>
      Number(
        (
          await m.DB.prepare(
            'SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE cuenta_id = ? AND bolsillo = ?',
          )
            .bind(cuenta, bolsillo)
            .first<{ s: number }>()
        )?.s,
      );
    const { id, total } = await pedir();
    const oferta = (
      (await m.llamar('GET', '/datos/conductor/operaciones/ofertas', undefined, c.token)).datos
        .ofertas as { operacionId: string; comisionDivoox: number }[]
    ).find((o) => o.operacionId === id);
    const ofrecida = oferta!.comisionDivoox;
    expect(ofrecida).toBe(Math.round((total * CARRO_PB) / 10_000));

    expect(await c.paso(id, 'aceptar')).toBe(200);
    expect(await suma(c.id, 'reservado')).toBe(ofrecida);
    expect(await suma(c.id, 'prepago')).toBe(5000 - ofrecida);

    const { paquete } = (
      await m.llamar('GET', '/datos/viajes/actual?servicio=carga', undefined, cliente.token)
    ).datos;
    expect(await c.paso(id, 'llegue')).toBe(200);
    const foto = await m.crudo(`/datos/conductor/operaciones/${id}/foto-paquete`, {
      method: 'POST',
      headers: { authorization: `Bearer ${c.token}`, 'content-type': 'image/png' },
      body: PNG as BodyInit,
    });
    expect(foto.status).toBe(201);
    expect(await c.paso(id, 'iniciar', {})).toBe(200);
    expect(await c.paso(id, 'terminar', { pinEntrega: paquete.pinEntrega })).toBe(200);
    const cobrada = await m.DB.prepare(
      "SELECT COALESCE(SUM(monto), 0) AS s FROM libro WHERE bolsillo = 'comisiones' AND referencia >= ?1 AND referencia < ?2",
    )
      .bind(`reserva_viaje:${id}:`, `reserva_viaje:${id};`)
      .first<{ s: number }>();
    expect(cobrada?.s).toBe(ofrecida);
    expect(await suma(c.id, 'reservado')).toBe(0);
    expect(await suma(c.id, 'prepago')).toBe(5000 - ofrecida);
  });

  // Hoy el agente no atiende Carga (`SERVICIOS_AGENTE`): se prueba la pieza que elige a quién llamar, para
  // que el día que la atienda no llame a quien no podría aceptar.
  it('el agente de avisos no elige a quien no le alcanza para la comisión de Carga', async () => {
    const { m, conPickup } = await escena();
    await politica(m, 'ride', MOTO_PB);
    await politica(m, 'car', CARRO_PB);
    const desconectado = async (saldo: number) => {
      const c = await conPickup();
      await m.DB.batch([
        m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?').bind(c.id),
        m.DB.prepare('UPDATE usuarios SET correo = ? WHERE id = ?').bind(
          `conductor-${c.id.slice(0, 8)}@correo-real.net`,
          c.id,
        ),
      ]);
      await conSaldo(m, c.id, saldo);
      return c;
    };
    // Un flete de 200 dólares: la comisión de Moto es 10 y la de Carro, que es la suya, 30. En medio queda
    // quien solo podría con la de Moto, aun con el crédito de su ciudad.
    await desconectado(1500);
    const alcanza = await desconectado(3000);
    const elegidos = await candidatosAgente(
      m.DB,
      { ...AJUSTES_AGENTE_DE_FABRICA, silencioDesde: 0, silencioHasta: 0 },
      {
        id: 'flete-de-prueba',
        cliente_id: null,
        servicio_id: 'carga',
        zona_id: MIAMI,
        zona: 'Miami',
        zona_horaria: 'America/New_York',
        pais: 'US',
        moneda: 'USD',
        origen_lat: ORIGEN.lat,
        origen_lng: ORIGEN.lng,
        total: 20_000,
        tarifa_servicio: 0,
        puntos_monto: 0,
        segundos: 60,
        ofertas: 0,
        viva: 0,
        avisados: 0,
        ultimo_aviso: null,
      },
      new Date(),
    );
    expect(elegidos.map((c) => c.id)).toEqual([alcanza.id]);
  });

  it('la salud mira la comisión de Carro para una tarifa de Carga', async () => {
    const { m } = await escena();
    // Moto cobra en dólares y Carro solo en otra moneda: un flete en dólares no cobraría nada.
    await politica(m, 'ride', MOTO_PB);
    await politica(m, 'car', CARRO_PB, 'EUR');
    expect(await cargaSinComision(m)).toEqual([expect.objectContaining({ zona: MIAMI })]);
  });

  it('la salud no acusa a Carga si Carro cobra en su moneda, aunque Moto no', async () => {
    const { m } = await escena();
    await politica(m, 'ride', MOTO_PB, 'EUR');
    await politica(m, 'car', CARRO_PB);
    expect(await cargaSinComision(m)).toEqual([]);
  });

  it('la salud no acusa a Carga donde Carro no cobra comisión, aunque Moto sí', async () => {
    const { m } = await escena();
    await politica(m, 'ride', MOTO_PB);
    expect(await cargaSinComision(m)).toEqual([]);
  });

  // El despacho (`operaciones.ts`) conserva su propia tabla: es la que dice la oferta.
  it('la tabla del despacho dice lo mismo que la regla, en cada servicio', () => {
    const texto = readFileSync(resolve(import.meta.dirname, 'operaciones.ts'), 'utf8');
    const tabla = /const SERVICIO_FINANCIERO = new Map[^[]*\[([\s\S]*?)\]\);/.exec(texto)?.[1];
    expect(tabla).toBeTruthy();
    const dice = new Map(
      [...tabla!.matchAll(/\['(\w+)', '(ride|car)'\]/g)].map((x) => [x[1]!, x[2]!] as const),
    );
    for (const s of SERVICIOS_VIAJE)
      expect(dice.get(s) ?? 'ride', s).toBe(servicioFinancieroViaje(s));
  });
});

import { describe, expect, it } from 'vitest';
import { olvidarSesionesMudadas } from '../celdas';
import { dineroAjeno, pasoDeMudanza } from '../mudanza';
import { olvidarFormaDeTablas } from '../mudanzaCuenta';
import { mundo } from '../pruebas/ayuda';
import { crearBasePruebas } from '../pruebas/d1';
import { conductorListoEn } from '../pruebas/motoVe';

/**
 * C-MODO-VISITANTE (18 dic 2026, orden de Richard: «una persona se baja del avión en cualquier lugar del
 * mundo, prende la aplicación y ya pidió un carro») — Venezuela y todos · servidor.
 *
 * Carabobo vive en su propia base; Bolívar y Aragua, en la central. Nadie recibe «fuera de su estado»:
 * 1. una clienta de Bolívar pide en Valencia: su cuenta viaja a Carabobo, el viaje nace allí, lo ve el
 *    conductor de Valencia y la comisión se cobra una sola vez, en una sola base;
 * 2. una clienta de Carabobo pide en Maracay: su cuenta viaja a la central y el viaje nace allí;
 * 3. un conductor de Aragua se conecta en Valencia: su cuenta (y su saldo) viaja a Carabobo y recibe la
 *    oferta de Valencia.
 */
const VALENCIA = { lat: 10.162, lng: -68.0077, direccion: 'Plaza Bolívar de Valencia' };
const VALENCIA_DESTINO = { lat: 10.19, lng: -68.0, direccion: 'Destino Valencia' };
const MARACAY = { lat: 10.2469, lng: -67.5958, direccion: 'Plaza Bolívar de Maracay' };
const MARACAY_DESTINO = { lat: 10.27, lng: -67.58, direccion: 'Destino Maracay' };
const GUAYANA = { lat: 8.35, lng: -62.641, direccion: 'Plaza Bolívar de Ciudad Guayana' };

async function escenario() {
  // Vacía, como nace la base de un estado en producción: la mudanza le copia el esquema de la central.
  const CAR = crearBasePruebas(':memory:');
  const m = mundo(
    { DB_VE_CARABOBO: CAR, CELDAS_ENCENDIDAS: '' },
    { host: 'staging.tumbite.com', entrada: true },
  );
  olvidarSesionesMudadas();
  olvidarFormaDeTablas();
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.hacerDueno(admin.id);
  for (const [id, nombre, p] of [
    ['VE-CAR-VALENCIA', 'Valencia', VALENCIA],
    ['VE-ARA-MARACAY', 'Maracay', MARACAY],
    ['VE-BOL-CIUDADGUAYANA', 'Ciudad Guayana', GUAYANA],
  ] as const) {
    const r = await m.llamar(
      'POST',
      '/datos/admin/viajes/ciudades',
      {
        servicio: 'moto',
        zona: { id, nombre, lat: p.lat, lng: p.lng, radioKm: 20, zonaHoraria: 'America/Caracas' },
        motivo: 'Ciudades de pruebas del modo visitante',
      },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBeLessThan(300);
  }
  const rosa = await m.cuenta('cliente', 'Rosa de Bolívar');
  const ana = await m.cuenta('cliente', 'Ana de Carabobo');
  await m.DB.prepare("UPDATE usuarios SET zona_id = 'VE-BOL-CIUDADGUAYANA' WHERE id = ?")
    .bind(rosa.id)
    .run();
  await m.DB.prepare("UPDATE usuarios SET zona_id = 'VE-CAR-VALENCIA' WHERE id = ?")
    .bind(ana.id)
    .run();
  const e = { m, admin, cliente: rosa };
  const valencia = await conductorListoEn(e, {
    zonaId: 'VE-CAR-VALENCIA',
    origen: VALENCIA,
    saldo: 300,
    nombre: 'Conductor Valencia',
  });
  const aragua = await conductorListoEn(e, {
    zonaId: 'VE-ARA-MARACAY',
    origen: MARACAY,
    saldo: 300,
    nombre: 'Conductor Aragua',
  });
  // Carabobo se muda a su base (la mudanza ensayada) y se enciende.
  for (const paso of ['plan', 'copiar', 'verificar', 'directorio', 'sesiones', 'quitar'] as const)
    for (let i = 0; i < 50; i++) {
      const a = await pasoDeMudanza(
        { central: m.DB, celda: CAR },
        m.extra.BUCKET as R2Bucket,
        'VE-CAR',
        'ida',
        paso,
      );
      if (paso === 'verificar' && a.hecho) {
        expect(a.diferencias).toEqual({});
        expect(a.dineroAjeno).toEqual({});
      }
      if (a.hecho) break;
    }
  (m.extra as Record<string, unknown>).CELDAS_ENCENDIDAS = 'VE-CAR';
  olvidarSesionesMudadas();
  const contar = async (db: D1Database, sql: string, ...v: unknown[]) =>
    Number(
      (
        await db
          .prepare(sql)
          .bind(...v)
          .first<{ n: number | null }>()
      )?.n ?? 0,
    );
  // Un paso del conductor, con su posición puesta en la base donde vive.
  let n = 0;
  const paso = async (
    c: { rep: { id: string; token: string } },
    db: D1Database,
    op: string,
    nombre: string,
    cuerpo: unknown = {},
  ) => {
    if (nombre === 'llegue' || nombre === 'iniciar' || nombre === 'terminar') {
      const v = await db
        .prepare(
          nombre === 'terminar'
            ? 'SELECT destino_lat AS lat, destino_lng AS lng FROM viajes WHERE operacion_id = ?'
            : 'SELECT origen_lat AS lat, origen_lng AS lng FROM viajes WHERE operacion_id = ?',
        )
        .bind(op)
        .first<{ lat: number; lng: number }>();
      if (v)
        await db
          .prepare(
            "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
          )
          .bind(v.lat, v.lng, c.rep.id)
          .run();
    }
    n++;
    const r = await m.crudo(`/datos/conductor/operaciones/${op}/${nombre}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${c.rep.token}`,
        'content-type': 'application/json',
        'idempotency-key': `visitante-${nombre}-${n}`,
      },
      body: JSON.stringify(cuerpo),
    });
    return { estado: r.status, datos: (await r.json()) as Record<string, unknown> };
  };
  const pedir = async (
    quien: { token: string },
    origen: typeof VALENCIA,
    destino: typeof VALENCIA,
  ) => {
    const cot = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen, destino },
      quien.token,
    );
    expect(cot.estado, JSON.stringify(cot.datos)).toBe(201);
    const v = await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo' },
      quien.token,
    );
    expect(v.estado, JSON.stringify(v.datos)).toBe(201);
    return { id: v.datos.viaje.id as string, total: cot.datos.cotizacion.total as number };
  };
  return { m, CAR, admin, rosa, ana, valencia, aragua, contar, paso, pedir };
}

describe(
  'C-MODO-VISITANTE: nadie queda fuera por pedir en otro estado',
  { timeout: 120_000 },
  () => {
    it('una clienta de Bolívar pide en Valencia: el viaje nace en Carabobo, lo hace su conductor y se cobra una vez', async () => {
      const s = await escenario();
      const v = await s.pedir(s.rosa, VALENCIA, VALENCIA_DESTINO);
      // El viaje vive en la base de Carabobo, no en la central; la cuenta de Rosa viajó con él.
      expect(
        await s.contar(s.CAR, 'SELECT COUNT(*) AS n FROM operaciones WHERE id = ?', v.id),
      ).toBe(1);
      expect(
        await s.contar(s.m.DB, 'SELECT COUNT(*) AS n FROM operaciones WHERE id = ?', v.id),
      ).toBe(0);
      expect(
        await s.contar(
          s.CAR,
          "SELECT COUNT(*) AS n FROM usuarios WHERE id = ? AND clave_hash <> '!reflejo'",
          s.rosa.id,
        ),
      ).toBe(1);
      // El conductor de Valencia lo ve, lo hace y la comisión sale una sola vez de su saldo.
      const ofertas = await s.valencia.yo('GET', '/datos/conductor/operaciones/ofertas');
      expect(
        ofertas.datos.ofertas.some((o: { operacionId: string }) => o.operacionId === v.id),
        JSON.stringify(ofertas.datos),
      ).toBe(true);
      expect((await s.paso(s.valencia, s.CAR, v.id, 'aceptar')).estado).toBe(200);
      expect((await s.paso(s.valencia, s.CAR, v.id, 'llegue')).estado).toBe(200);
      const pin = (await s.m.llamar('GET', `/datos/viajes/${v.id}`, undefined, s.rosa.token)).datos
        .viaje.pin;
      expect((await s.paso(s.valencia, s.CAR, v.id, 'iniciar', { pin })).estado).toBe(200);
      expect((await s.paso(s.valencia, s.CAR, v.id, 'terminar')).estado).toBe(200);
      const comision = Math.round(v.total / 10);
      expect(
        await s.contar(
          s.CAR,
          "SELECT COALESCE(SUM(monto), 0) AS n FROM libro WHERE bolsillo = 'comisiones' AND pais = 'VE'",
        ),
      ).toBe(comision);
      expect(
        await s.contar(
          s.m.DB,
          "SELECT COALESCE(SUM(monto), 0) AS n FROM libro WHERE bolsillo = 'comisiones' AND pais = 'VE'",
        ),
      ).toBe(0);
      const saldo = (await s.valencia.yo('GET', '/datos/repartidor/saldo-prepago')).datos;
      expect(saldo.disponible).toBe(300 - comision);
      // Ningún dinero partido en ninguna base.
      expect(await dineroAjeno(s.m.DB)).toEqual({});
      expect(await dineroAjeno(s.CAR)).toEqual({});
      // Y Rosa sigue entrando con su sesión de siempre, y ve su viaje.
      const yo = await s.m.llamar('GET', `/datos/viajes/${v.id}`, undefined, s.rosa.token);
      expect(yo.estado).toBe(200);
    });

    it('una clienta de Carabobo pide en Maracay (Aragua, en la central): su cuenta viaja y el viaje nace allí', async () => {
      const s = await escenario();
      // Ana vive en Carabobo después de la mudanza.
      expect(
        await s.contar(
          s.CAR,
          "SELECT COUNT(*) AS n FROM usuarios WHERE id = ? AND clave_hash <> '!reflejo'",
          s.ana.id,
        ),
      ).toBe(1);
      const v = await s.pedir(s.ana, MARACAY, MARACAY_DESTINO);
      expect(
        await s.contar(s.m.DB, 'SELECT COUNT(*) AS n FROM operaciones WHERE id = ?', v.id),
      ).toBe(1);
      expect(
        await s.contar(s.CAR, 'SELECT COUNT(*) AS n FROM operaciones WHERE id = ?', v.id),
      ).toBe(0);
      expect(
        await s.contar(
          s.m.DB,
          "SELECT COUNT(*) AS n FROM usuarios WHERE id = ? AND clave_hash <> '!reflejo'",
          s.ana.id,
        ),
      ).toBe(1);
      expect(
        (await s.m.llamar('GET', `/datos/viajes/${v.id}`, undefined, s.ana.token)).estado,
      ).toBe(200);
    });

    it('un conductor de Aragua se conecta en Valencia: su cuenta y su saldo viajan y recibe la oferta de Valencia', async () => {
      const s = await escenario();
      // Solo él en Valencia, para que la oferta sea suya.
      expect(
        (
          await s.valencia.yo('POST', '/datos/repartidor/conectar', {
            conectado: false,
            ...VALENCIA,
          })
        ).estado,
      ).toBe(200);
      const antes = (await s.aragua.yo('GET', '/datos/repartidor/saldo-prepago')).datos.disponible;
      const con = await s.aragua.yo('POST', '/datos/repartidor/conectar', {
        conectado: true,
        ...VALENCIA,
      });
      expect(con.estado, JSON.stringify(con.datos)).toBe(200);
      await s.aragua.yo('POST', '/datos/repartidor/ubicacion', {
        lat: VALENCIA.lat,
        lng: VALENCIA.lng,
      });
      expect(
        await s.contar(
          s.CAR,
          "SELECT COUNT(*) AS n FROM usuarios WHERE id = ? AND clave_hash <> '!reflejo'",
          s.aragua.rep.id,
        ),
      ).toBe(1);
      // Con él viajaron su identidad y su vehículo (sin ellos no podría conectarse donde llega).
      expect(
        await s.contar(
          s.CAR,
          'SELECT COUNT(*) AS n FROM kyc WHERE usuario_id = ? AND selfie IS NOT NULL',
          s.aragua.rep.id,
        ),
      ).toBe(1);
      expect(
        await s.contar(
          s.CAR,
          'SELECT COUNT(*) AS n FROM vehiculos WHERE conductor_id = ?',
          s.aragua.rep.id,
        ),
      ).toBe(1);
      // Su saldo es el mismo y vive en una sola base.
      expect((await s.aragua.yo('GET', '/datos/repartidor/saldo-prepago')).datos.disponible).toBe(
        antes,
      );
      expect(await dineroAjeno(s.m.DB)).toEqual({});
      expect(await dineroAjeno(s.CAR)).toEqual({});
      const v = await s.pedir(s.rosa, VALENCIA, VALENCIA_DESTINO);
      const ofertas = await s.aragua.yo('GET', '/datos/conductor/operaciones/ofertas');
      expect(
        ofertas.datos.ofertas.some((o: { operacionId: string }) => o.operacionId === v.id),
        JSON.stringify(ofertas.datos),
      ).toBe(true);
    });
  },
);

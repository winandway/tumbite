import { describe, expect, it } from 'vitest';
import { olvidarSesionesMudadas } from '../celdas';
import { dineroAjeno, pasoDeMudanza } from '../mudanza';
import { olvidarFormaDeTablas } from '../mudanzaCuenta';
import { RESTAURANTE_BASE, mundo } from '../pruebas/ayuda';
import { abrirComida } from '../pruebas/comidaVe';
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
 * 3. un conductor de Aragua se conecta en Valencia: recibe la oferta de Valencia SIN mudarse; su cuenta
 *    (y su saldo) viaja a Carabobo al ACEPTAR, y por la regla de calma no vuelve a mudarse el mismo día;
 * 4. la comida: quien vive en Bolívar (o mira sin sesión) ve los restaurantes de Valencia y pide; nunca un
 *    menú vacío ni un error (Gerencia, 18 dic 2026).
 */
const VALENCIA = { lat: 10.162, lng: -68.0077, direccion: 'Plaza Bolívar de Valencia' };
const VALENCIA_DESTINO = { lat: 10.19, lng: -68.0, direccion: 'Destino Valencia' };
const MARACAY = { lat: 10.2469, lng: -67.5958, direccion: 'Plaza Bolívar de Maracay' };
const MARACAY_DESTINO = { lat: 10.27, lng: -67.58, direccion: 'Destino Maracay' };
const GUAYANA = { lat: 8.35, lng: -62.641, direccion: 'Plaza Bolívar de Ciudad Guayana' };

async function escenario(op: { comida?: boolean } = {}) {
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
  // Comida en Valencia: un restaurante aprobado, abierto y con su plato (antes de la mudanza).
  let comida: { rid: string; platoId: string; dueno: string } | null = null;
  if (op.comida) {
    const abierta = await abrirComida(e, {
      zona: {
        id: 'VE-CAR-VALENCIA',
        nombre: 'Valencia',
        lat: VALENCIA.lat,
        lng: VALENCIA.lng,
        radioKm: 20,
        zonaHoraria: 'America/Caracas',
      },
    });
    expect(abierta.estado, JSON.stringify(abierta.datos)).toBe(201);
    const dueno = await m.cuenta('restaurante', 'Dueño Arepera Valencia');
    const r = await m.llamar(
      'PUT',
      '/datos/mi-restaurante',
      {
        ...RESTAURANTE_BASE,
        nombre: 'Arepera Valencia',
        direccion: 'Avenida Bolívar Norte, Valencia, Carabobo',
        lat: VALENCIA.lat + 0.001,
        lng: VALENCIA.lng,
        categoria: 'Venezolana',
        telefono: '+584141234568',
      },
      dueno.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const rid = r.datos.restaurante.id as string;
    await m.llamar(
      'PATCH',
      `/datos/admin/restaurantes/${rid}`,
      { estado: 'aprobado' },
      admin.token,
    );
    const plato = await m.llamar(
      'POST',
      '/datos/mi-restaurante/platos',
      { nombreEs: 'Arepa de pabellón', nombreEn: 'Pabellón arepa', precioCentavos: 600 },
      dueno.token,
    );
    expect(plato.estado).toBe(201);
    await m.abrir(dueno.token);
    comida = { rid, platoId: plato.datos.plato.id as string, dueno: dueno.token };
  }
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
  return { m, CAR, admin, rosa, ana, valencia, aragua, contar, paso, pedir, comida };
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

    it('un conductor de Aragua trabaja el mismo día en Maracay, Valencia y Maracay: acepta en los tres, su cuenta viaja cada vez y el dinero cuadra en cada base', async () => {
      const s = await escenario();
      const real = (db: D1Database) =>
        s.contar(
          db,
          "SELECT COUNT(*) AS n FROM usuarios WHERE id = ? AND clave_hash <> '!reflejo'",
          s.aragua.rep.id,
        );
      // Solo él en Valencia, para que la oferta sea suya.
      expect(
        (
          await s.valencia.yo('POST', '/datos/repartidor/conectar', {
            conectado: false,
            ...VALENCIA,
          })
        ).estado,
      ).toBe(200);
      const saldoDe = async () =>
        (await s.aragua.yo('GET', '/datos/repartidor/saldo-prepago')).datos.disponible as number;
      const libroDe = (db: D1Database) =>
        s.contar(
          db,
          "SELECT COALESCE(SUM(monto), 0) AS n FROM libro WHERE cuenta_id = ? AND bolsillo IN ('prepago', 'reservado')",
          s.aragua.rep.id,
        );
      /** Llega, inicia con el PIN del pasajero y termina, en la base donde vive el viaje. */
      const hacerViaje = async (
        db: D1Database,
        id: string,
        pasajero: { token: string },
      ): Promise<void> => {
        expect((await s.paso(s.aragua, db, id, 'llegue')).estado).toBe(200);
        const pin = (await s.m.llamar('GET', `/datos/viajes/${id}`, undefined, pasajero.token))
          .datos.viaje.pin;
        expect((await s.paso(s.aragua, db, id, 'iniciar', { pin })).estado).toBe(200);
        expect((await s.paso(s.aragua, db, id, 'terminar')).estado).toBe(200);
      };
      // 1) La mañana en su estado: un viaje en Maracay, sin mudanza.
      const inicial = await saldoDe();
      expect(
        (await s.aragua.yo('POST', '/datos/repartidor/conectar', { conectado: true, ...MARACAY }))
          .estado,
      ).toBe(200);
      await s.aragua.yo('POST', '/datos/repartidor/ubicacion', {
        lat: MARACAY.lat,
        lng: MARACAY.lng,
      });
      const manana = await s.pedir(s.ana, MARACAY, MARACAY_DESTINO);
      const tomaManana = await s.paso(s.aragua, s.m.DB, manana.id, 'aceptar');
      expect(tomaManana.estado, JSON.stringify(tomaManana.datos)).toBe(200);
      await hacerViaje(s.m.DB, manana.id, s.ana);
      expect(await real(s.m.DB)).toBe(1);
      expect(
        await s.contar(
          s.m.DB,
          'SELECT COUNT(*) AS n FROM mudanzas_cuenta WHERE usuario_id = ?',
          s.aragua.rep.id,
        ),
      ).toBe(0);
      const antes = inicial - Math.round(manana.total / 10);
      expect(await saldoDe()).toBe(antes);
      expect(await libroDe(s.m.DB)).toBe(antes);
      // 2) Al mediodía maneja a Valencia (otro estado, otra base).
      await s.m.DB.prepare(
        "UPDATE repartidores SET ubicacion_en = datetime('now', '-90 minutes') WHERE usuario_id = ?",
      )
        .bind(s.aragua.rep.id)
        .run();
      const con = await s.aragua.yo('POST', '/datos/repartidor/conectar', {
        conectado: true,
        ...VALENCIA,
      });
      expect(con.estado, JSON.stringify(con.datos)).toBe(200);
      await s.aragua.yo('POST', '/datos/repartidor/ubicacion', {
        lat: VALENCIA.lat,
        lng: VALENCIA.lng,
      });
      // Conectarse no lo muda: su cuenta y su saldo siguen en la central.
      expect(await real(s.m.DB)).toBe(1);
      expect(await real(s.CAR)).toBe(0);
      // La oferta de Valencia le llega antes de mudarse.
      const v = await s.pedir(s.rosa, VALENCIA, VALENCIA_DESTINO);
      const ofertas = await s.aragua.yo('GET', '/datos/conductor/operaciones/ofertas');
      expect(
        ofertas.datos.ofertas.some((o: { operacionId: string }) => o.operacionId === v.id),
        JSON.stringify(ofertas.datos),
      ).toBe(true);
      expect(await real(s.CAR)).toBe(0);
      // Al aceptar, su cuenta viaja a Carabobo con su identidad, su vehículo y su saldo.
      const acepta = await s.paso(s.aragua, s.CAR, v.id, 'aceptar');
      expect(acepta.estado, JSON.stringify(acepta.datos)).toBe(200);
      expect(await real(s.CAR)).toBe(1);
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
      // Su saldo viajó entero: lo que tiene disponible más la comisión apartada al aceptar.
      const recien = (await s.aragua.yo('GET', '/datos/repartidor/saldo-prepago')).datos;
      expect(recien.disponible).toBeLessThan(antes);
      expect(
        await s.contar(
          s.CAR,
          "SELECT COALESCE(SUM(monto), 0) AS n FROM libro WHERE cuenta_id = ? AND bolsillo IN ('prepago', 'reservado')",
          s.aragua.rep.id,
        ),
      ).toBe(antes);
      expect(
        await s.contar(
          s.m.DB,
          'SELECT COUNT(*) AS n FROM libro WHERE cuenta_id = ?',
          s.aragua.rep.id,
        ),
      ).toBe(0);
      expect(await dineroAjeno(s.m.DB)).toEqual({});
      expect(await dineroAjeno(s.CAR)).toEqual({});
      // Termina el viaje: la comisión sale una vez, en Carabobo, donde ahora vive su saldo.
      await hacerViaje(s.CAR, v.id, s.rosa);
      const tarde = antes - Math.round(v.total / 10);
      expect(await saldoDe()).toBe(tarde);
      expect(await libroDe(s.CAR)).toBe(tarde);
      expect(await libroDe(s.m.DB)).toBe(0);
      expect(await dineroAjeno(s.CAR)).toEqual({});

      // 3) Esa noche, de vuelta en Maracay: maneja de vuelta a Maracay con la app encendida: su última ubicación (en Carabobo, donde ahora
      // vive) es de hace hora y media y llega la nueva, ya en Aragua.
      await s.CAR.prepare(
        "UPDATE repartidores SET ubicacion_en = datetime('now', '-90 minutes') WHERE usuario_id = ?",
      )
        .bind(s.aragua.rep.id)
        .run();
      await s.aragua.yo('POST', '/datos/repartidor/ubicacion', {
        lat: MARACAY.lat,
        lng: MARACAY.lng,
      });
      const noche = await s.pedir(s.ana, MARACAY, MARACAY_DESTINO);
      // De vuelta en Aragua, la oferta de Maracay le llega (es visitante de la central).
      const deNoche = await s.aragua.yo('GET', '/datos/conductor/operaciones/ofertas');
      expect(
        deNoche.datos.ofertas.some((o: { operacionId: string }) => o.operacionId === noche.id),
        JSON.stringify(deNoche.datos),
      ).toBe(true);
      // Sin regla de calma (Gerencia): el siguiente pasajero en Maracay no se pierde; acepta y su cuenta
      // vuelve a la central en el acto.
      const luego = await s.paso(s.aragua, s.m.DB, noche.id, 'aceptar');
      expect(luego.estado, JSON.stringify(luego.datos)).toBe(200);
      expect(await real(s.CAR)).toBe(0);
      expect(
        await s.m.DB.prepare('SELECT desde, hacia, veces FROM mudanzas_cuenta WHERE usuario_id = ?')
          .bind(s.aragua.rep.id)
          .first(),
      ).toEqual({ desde: 'VE-CAR', hacia: 'CENTRAL', veces: 2 });
      expect(await real(s.m.DB)).toBe(1);
      await hacerViaje(s.m.DB, noche.id, s.ana);
      // El dinero del día cuadra: tres comisiones, una vez cada una, y todo su saldo en la central.
      const final = tarde - Math.round(noche.total / 10);
      expect(final).toBe(
        inicial -
          Math.round(manana.total / 10) -
          Math.round(v.total / 10) -
          Math.round(noche.total / 10),
      );
      expect(await saldoDe()).toBe(final);
      expect(await libroDe(s.m.DB)).toBe(final);
      expect(await libroDe(s.CAR)).toBe(0);
      expect(await dineroAjeno(s.m.DB)).toEqual({});
      expect(await dineroAjeno(s.CAR)).toEqual({});
    });

    it('con algo abierto en su base, la oferta del otro estado pasa al siguiente sin castigo y con un aviso claro', async () => {
      const s = await escenario();
      await s.aragua.yo('POST', '/datos/repartidor/conectar', { conectado: true, ...VALENCIA });
      // El conductor de Valencia queda fuera de la primera ronda: el de Aragua es el único avisado.
      await s.valencia.yo('POST', '/datos/repartidor/conectar', { conectado: false, ...VALENCIA });
      const v = await s.pedir(s.rosa, VALENCIA, VALENCIA_DESTINO);
      const ofertas = await s.aragua.yo('GET', '/datos/conductor/operaciones/ofertas');
      expect(
        ofertas.datos.ofertas.some((o: { operacionId: string }) => o.operacionId === v.id),
        JSON.stringify(ofertas.datos),
      ).toBe(true);
      // Tiene un retiro por confirmar en su base: no se puede mudar ahora.
      await s.m.DB.prepare(
        `INSERT INTO retiros_pago_movil (id, conductor_id, zona_id, pais, moneda, monto, banco, cedula, telefono)
         VALUES ('rp-abierto', ?, 'VE-ARA-MARACAY', 'VE', 'USD', 500, '0102', 'V1', '0414')`,
      )
        .bind(s.aragua.rep.id)
        .run();
      // Vuelve el de Valencia: es el siguiente.
      await s.valencia.yo('POST', '/datos/repartidor/conectar', { conectado: true, ...VALENCIA });
      const r = await s.paso(s.aragua, s.CAR, v.id, 'aceptar');
      expect(r.estado, JSON.stringify(r.datos)).toBe(409);
      expect(r.datos.codigo).toBe('oferta_paso_a_otro');
      expect(String(r.datos.error)).toMatch(/does not count against you|no cuenta en tu contra/);
      const suya = await s.CAR.prepare(
        'SELECT estado FROM ofertas_operacion WHERE operacion_id = ? AND conductor_id = ?',
      )
        .bind(v.id, s.aragua.rep.id)
        .first<{ estado: string }>();
      // 'retirada' no cuenta como rechazo ni como vencida.
      expect(suya?.estado).toBe('retirada');
      // El viaje ya le llegó al siguiente, sin esperar a que venza.
      expect(
        await s.contar(
          s.CAR,
          "SELECT COUNT(*) AS n FROM ofertas_operacion WHERE operacion_id = ? AND conductor_id = ? AND estado = 'ofrecida'",
          v.id,
          s.valencia.rep.id,
        ),
      ).toBe(1);
      // Sigue entero donde vivía.
      expect(
        await s.contar(
          s.m.DB,
          "SELECT COUNT(*) AS n FROM usuarios WHERE id = ? AND clave_hash <> '!reflejo'",
          s.aragua.rep.id,
        ),
      ).toBe(1);
      expect(await dineroAjeno(s.CAR)).toEqual({});
    });

    it('el conductor visitante rechaza la oferta del otro estado: se marca allí y no se muda', async () => {
      const s = await escenario();
      await s.valencia.yo('POST', '/datos/repartidor/conectar', { conectado: false, ...VALENCIA });
      await s.aragua.yo('POST', '/datos/repartidor/conectar', { conectado: true, ...VALENCIA });
      const v = await s.pedir(s.rosa, VALENCIA, VALENCIA_DESTINO);
      const ofertas = await s.aragua.yo('GET', '/datos/conductor/operaciones/ofertas');
      expect(
        ofertas.datos.ofertas.some((o: { operacionId: string }) => o.operacionId === v.id),
        JSON.stringify(ofertas.datos),
      ).toBe(true);
      expect((await s.paso(s.aragua, s.CAR, v.id, 'rechazar')).estado).toBe(200);
      const fila = await s.CAR.prepare(
        'SELECT estado FROM ofertas_operacion WHERE operacion_id = ? AND conductor_id = ?',
      )
        .bind(v.id, s.aragua.rep.id)
        .first<{ estado: string }>();
      expect(fila?.estado).toBe('rechazada');
      // Rechazar no lo muda: sigue viviendo en la central.
      expect(
        await s.contar(
          s.m.DB,
          "SELECT COUNT(*) AS n FROM usuarios WHERE id = ? AND clave_hash <> '!reflejo'",
          s.aragua.rep.id,
        ),
      ).toBe(1);
      expect(await dineroAjeno(s.CAR)).toEqual({});
    });

    it('C-REPLICA-AL-INSTANTE: lo que el equipo cambia en la central se cobra en Valencia en el acto', async () => {
      const s = await escenario();
      const cotizar = async () =>
        (
          await s.m.llamar(
            'POST',
            '/datos/viajes/cotizar',
            { servicio: 'moto', origen: VALENCIA, destino: VALENCIA_DESTINO, tarifaServicio: true },
            s.rosa.token,
          )
        ).datos.cotizacion as { quienPaga: string; tarifaServicio: number };
      const antes = await cotizar();
      const nuevo = antes.quienPaga === 'cliente' ? 'conductor' : 'cliente';
      const palanca = await s.m.llamar(
        'PUT',
        '/datos/admin/finanzas/quien-paga',
        { pais: 'VE', ciudad: 'VE-CAR-VALENCIA', servicio: 'moto', valor: nuevo },
        s.admin.token,
      );
      expect(palanca.estado, JSON.stringify(palanca.datos)).toBe(200);
      // Sin esperar la vuelta del reloj: la siguiente cotización en Valencia ya usa la regla nueva.
      expect((await cotizar()).quienPaga).toBe(nuevo);
      expect(
        await s.contar(
          s.CAR,
          "SELECT COUNT(*) AS n FROM quien_paga_viajes WHERE ciudad = 'VE-CAR-VALENCIA' AND valor = ?",
          nuevo,
        ),
      ).toBe(1);
    });

    it('la entrega de comida de otro estado no le llega al conductor visitante y nada falla', async () => {
      const s = await escenario({ comida: true });
      const { rid, platoId, dueno } = s.comida!;
      // El conductor de Aragua (vive en la central) se conecta en Valencia.
      await s.aragua.yo('POST', '/datos/repartidor/conectar', { conectado: true, ...VALENCIA });
      const pedido = await s.m.llamar(
        'POST',
        '/datos/pedidos',
        {
          restauranteId: rid,
          lineas: [{ platoId, cantidad: 1 }],
          propinaCentavos: 0,
          direccion: 'Calle Colombia, Valencia',
          lat: VALENCIA.lat + 0.002,
          lng: VALENCIA.lng,
          metodoPago: 'efectivo',
        },
        s.rosa.token,
      );
      expect(pedido.estado, JSON.stringify(pedido.datos)).toBe(201);
      const pid = pedido.datos.pedidoId as string;
      // El restaurante lo acepta: el reparto de la comida corre en Carabobo, con los de Carabobo.
      const acepta = await s.m.llamar(
        'POST',
        `/datos/restaurante/pedidos/${pid}/aceptar`,
        { minutos: 5 },
        dueno,
      );
      expect(acepta.estado, JSON.stringify(acepta.datos)).toBe(200);
      const suyas = await s.aragua.yo('GET', '/datos/repartidor/ofertas');
      expect(suyas.estado).toBe(200);
      expect(JSON.stringify(suyas.datos)).not.toContain(pid);
      expect(
        await s.contar(
          s.CAR,
          'SELECT COUNT(*) AS n FROM ofertas WHERE pedido_id = ? AND repartidor_id = ?',
          pid,
          s.aragua.rep.id,
        ),
      ).toBe(0);
      // Aunque toque «aceptar» con el id, no es un error del servidor ni lo muda.
      const intento = await s.aragua.yo('POST', `/datos/repartidor/ofertas/${pid}/aceptar`, {});
      expect(intento.estado).toBeGreaterThanOrEqual(400);
      expect(intento.estado).toBeLessThan(500);
      expect(
        await s.contar(
          s.m.DB,
          "SELECT COUNT(*) AS n FROM usuarios WHERE id = ? AND clave_hash <> '!reflejo'",
          s.aragua.rep.id,
        ),
      ).toBe(1);
      expect(await dineroAjeno(s.m.DB)).toEqual({});
      expect(await dineroAjeno(s.CAR)).toEqual({});
    });

    it('la comida del visitante: con Carabobo encendido, quien vive en Bolívar (o mira sin sesión) ve los restaurantes de Valencia y pide', async () => {
      const s = await escenario({ comida: true });
      const { rid, platoId } = s.comida!;
      // El restaurante vive en la base de Carabobo.
      expect(
        await s.contar(s.CAR, 'SELECT COUNT(*) AS n FROM restaurantes WHERE id = ?', rid),
      ).toBe(1);
      const lista = `/datos/restaurantes?lat=${VALENCIA.lat}&lng=${VALENCIA.lng}`;
      const tiene = (d: { restaurantes?: { id: string }[] }) =>
        (d.restaurantes ?? []).some((r) => r.id === rid);
      // Sin sesión.
      const anonimo = await s.m.llamar('GET', lista);
      expect(anonimo.estado).toBe(200);
      expect(tiene(anonimo.datos), JSON.stringify(anonimo.datos)).toBe(true);
      // Con la sesión de Rosa, que vive en Bolívar (la central): la lista, el menú y lo del carrito.
      const deRosa = await s.m.llamar('GET', lista, undefined, s.rosa.token);
      expect(deRosa.estado).toBe(200);
      expect(tiene(deRosa.datos), JSON.stringify(deRosa.datos)).toBe(true);
      const menu = await s.m.llamar('GET', `/datos/restaurantes/${rid}`, undefined, s.rosa.token);
      expect(menu.estado, JSON.stringify(menu.datos)).toBe(200);
      expect(JSON.stringify(menu.datos)).toContain(platoId);
      for (const ruta of [
        `/datos/restaurantes/${rid}/franjas`,
        `/datos/restaurantes/${rid}/resenas`,
        `/datos/config-dinero?restauranteId=${rid}`,
        `/datos/pais?restauranteId=${rid}`,
      ]) {
        const r = await s.m.llamar('GET', ruta, undefined, s.rosa.token);
        expect(r.estado, `${ruta}: ${JSON.stringify(r.datos)}`).toBe(200);
      }
      const dinero = await s.m.llamar(
        'GET',
        `/datos/config-dinero?restauranteId=${rid}`,
        undefined,
        s.rosa.token,
      );
      expect(dinero.datos.pais).toBe('VE');
      const regalos = await s.m.llamar(
        'POST',
        `/datos/restaurantes/${rid}/mis-regalos`,
        { lineas: [{ platoId, cantidad: 2 }] },
        s.rosa.token,
      );
      expect(regalos.estado, JSON.stringify(regalos.datos)).toBe(200);
      // Mirar no la muda.
      expect(
        await s.contar(
          s.m.DB,
          "SELECT COUNT(*) AS n FROM usuarios WHERE id = ? AND clave_hash <> '!reflejo'",
          s.rosa.id,
        ),
      ).toBe(1);
      // Pide: el pedido nace en Carabobo, donde está el restaurante, y su cuenta viaja con él.
      const pedido = await s.m.llamar(
        'POST',
        '/datos/pedidos',
        {
          restauranteId: rid,
          lineas: [{ platoId, cantidad: 2 }],
          propinaCentavos: 0,
          direccion: 'Calle Colombia, Valencia',
          lat: VALENCIA.lat + 0.002,
          lng: VALENCIA.lng,
          metodoPago: 'efectivo',
        },
        s.rosa.token,
      );
      expect(pedido.estado, JSON.stringify(pedido.datos)).toBe(201);
      const pid = pedido.datos.pedidoId as string;
      expect(await s.contar(s.CAR, 'SELECT COUNT(*) AS n FROM pedidos WHERE id = ?', pid)).toBe(1);
      expect(await s.contar(s.m.DB, 'SELECT COUNT(*) AS n FROM pedidos WHERE id = ?', pid)).toBe(0);
      expect(
        (await s.m.llamar('GET', `/datos/pedidos/${pid}`, undefined, s.rosa.token)).estado,
      ).toBe(200);
      expect(await dineroAjeno(s.m.DB)).toEqual({});
      expect(await dineroAjeno(s.CAR)).toEqual({});
    });
  },
);

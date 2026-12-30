import { describe, expect, it } from 'vitest';
import { app } from '../app';
import { envDeCelda, olvidarSesionesMudadas } from '../celdas';
import type { Env } from '../env';
import { dineroAjeno, pasoDeMudanza } from '../mudanza';
import { olvidarFormaDeTablas } from '../mudanzaCuenta';
import { candidatosParaOperacion, repartirOperaciones } from '../operaciones';
import { mundo } from '../pruebas/ayuda';
import { crearBasePruebas } from '../pruebas/d1';
import { conductorListoEn } from '../pruebas/motoVe';
import { celdaDeLaVisita, olvidarVisitasAnotadas } from '../visitasConductor';

/**
 * C-DESPACHO-VISITANTE (18 dic 2026, orden de Gerencia) — Venezuela · servidor.
 *
 * Carabobo vive en su propia base; Aragua, en la central. Un conductor de Aragua que se conecta en
 * Valencia entra al despacho de Valencia y recibe la oferta de una clienta de Valencia SIN que su cuenta
 * se mude: su usuario de verdad sigue en la central, en Carabobo solo queda un reflejo (sin clave) y
 * ningún dinero a su nombre. La mudanza, si toca, va después, al aceptar (la hace la entrada).
 *
 * Su conexión llega a la base donde vive (la central), como la deja la entrada cuando no muda la cuenta
 * al conectarse: aquí se llama a la app directo con el env de la central.
 */
const VALENCIA = { lat: 10.162, lng: -68.0077, direccion: 'Plaza Bolívar de Valencia' };
const VALENCIA_DESTINO = { lat: 10.19, lng: -68.0, direccion: 'Destino Valencia' };
const MARACAY = { lat: 10.2469, lng: -67.5958, direccion: 'Plaza Bolívar de Maracay' };

async function escenario() {
  const CAR = crearBasePruebas(':memory:');
  const m = mundo(
    { DB_VE_CARABOBO: CAR, CELDAS_ENCENDIDAS: '' },
    { host: 'staging.tumbite.com', entrada: true },
  );
  olvidarSesionesMudadas();
  olvidarFormaDeTablas();
  olvidarVisitasAnotadas();
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.hacerDueno(admin.id);
  for (const [id, nombre, p] of [
    ['VE-CAR-VALENCIA', 'Valencia', VALENCIA],
    ['VE-ARA-MARACAY', 'Maracay', MARACAY],
  ] as const) {
    const r = await m.llamar(
      'POST',
      '/datos/admin/viajes/ciudades',
      {
        servicio: 'moto',
        zona: { id, nombre, lat: p.lat, lng: p.lng, radioKm: 20, zonaHoraria: 'America/Caracas' },
        motivo: 'Ciudades de pruebas del despacho de visita',
      },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBeLessThan(300);
  }
  const ana = await m.cuenta('cliente', 'Ana de Carabobo');
  await m.DB.prepare("UPDATE usuarios SET zona_id = 'VE-CAR-VALENCIA' WHERE id = ?")
    .bind(ana.id)
    .run();
  const e = { m, admin, cliente: ana };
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
      if (a.hecho) break;
    }
  const extra = m.extra as Record<string, unknown>;
  extra.CELDAS_ENCENDIDAS = 'VE-CAR';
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
  /** El env de la central, como el que la entrada le pasa a una cuenta que vive en ella. */
  const envCentral = () => ({ DB: m.DB, ...extra }) as unknown as Env;
  /** Una llamada del conductor que llega a la base donde vive (la central), sin mudarlo. */
  const enSuBase = async (token: string, metodo: string, ruta: string, cuerpo?: unknown) => {
    const r = await app.request(
      `https://staging.tumbite.com${ruta}`,
      {
        method: metodo,
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      },
      envCentral(),
    );
    return { estado: r.status, datos: (await r.json().catch(() => ({}))) as any };
  };
  const pedir = async (quien: { token: string }) => {
    const cot = await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen: VALENCIA, destino: VALENCIA_DESTINO },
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
    return { id: v.datos.viaje.id as string };
  };
  // Solo el de Aragua en Valencia: el conductor de Valencia se desconecta (vive en Carabobo).
  expect(
    (await valencia.yo('POST', '/datos/repartidor/conectar', { conectado: false, ...VALENCIA }))
      .estado,
  ).toBe(200);
  return { m, CAR, ana, aragua, contar, envCentral, enSuBase, pedir };
}

type Escenario = Awaited<ReturnType<typeof escenario>>;
const ofertasDe = async (s: Escenario) =>
  (await s.aragua.yo('GET', '/datos/conductor/operaciones/ofertas')).datos.ofertas as {
    operacionId: string;
    celda?: string | null;
  }[];

describe(
  'C-DESPACHO-VISITANTE: el conductor de otro estado recibe la oferta sin mudarse',
  { timeout: 120_000 },
  () => {
    it('un conductor de Aragua conectado en Valencia recibe el viaje de Valencia y su cuenta sigue en la central', async () => {
      const s = await escenario();
      const con = await s.enSuBase(s.aragua.rep.token, 'POST', '/datos/repartidor/conectar', {
        conectado: true,
        ...VALENCIA,
      });
      expect(con.estado, JSON.stringify(con.datos)).toBe(200);
      // Su visita queda anotada en la central: vive en la central, está en Valencia.
      const visita = await s.m.DB.prepare(
        'SELECT celda_casa, celda_lugar, zona_id FROM visitas_conductor WHERE usuario_id = ?',
      )
        .bind(s.aragua.rep.id)
        .first();
      expect(visita).toEqual({
        celda_casa: 'CENTRAL',
        celda_lugar: 'VE-CAR',
        zona_id: 'VE-CAR-VALENCIA',
      });
      expect(await celdaDeLaVisita(s.envCentral(), s.aragua.rep.id)).toBe('VE-CAR');

      const v = await s.pedir(s.ana);
      // El viaje nace en Carabobo y la oferta es para él, allí.
      expect(
        await s.contar(
          s.CAR,
          "SELECT COUNT(*) AS n FROM ofertas_operacion WHERE operacion_id = ? AND conductor_id = ? AND estado = 'ofrecida'",
          v.id,
          s.aragua.rep.id,
        ),
      ).toBe(1);
      // Su app la ve, con la celda donde vive la oferta.
      const ofertas = await ofertasDe(s);
      const suya = ofertas.find((o) => o.operacionId === v.id);
      expect(suya, JSON.stringify(ofertas)).toBeDefined();
      expect(suya?.celda).toBe('VE-CAR');
      // Y el toque del aviso la encuentra disponible.
      const estado = await s.aragua.yo('GET', `/datos/conductor/ofertas/${v.id}/estado`);
      expect(estado.datos).toMatchObject({ disponible: true, celda: 'VE-CAR' });

      // Su cuenta NO se mudó: el usuario de verdad sigue en la central y en Carabobo hay un reflejo.
      expect(
        await s.contar(
          s.m.DB,
          "SELECT COUNT(*) AS n FROM usuarios WHERE id = ? AND clave_hash <> '!reflejo'",
          s.aragua.rep.id,
        ),
      ).toBe(1);
      expect(
        await s.contar(
          s.CAR,
          "SELECT COUNT(*) AS n FROM usuarios WHERE id = ? AND clave_hash = '!reflejo'",
          s.aragua.rep.id,
        ),
      ).toBe(1);
      expect(
        await s.contar(
          s.CAR,
          "SELECT COUNT(*) AS n FROM filas_reflejo WHERE tabla = 'usuarios' AND llave = ?",
          s.aragua.rep.id,
        ),
      ).toBe(1);
      expect(
        await s.contar(
          s.CAR,
          'SELECT COUNT(*) AS n FROM repartidores WHERE usuario_id = ?',
          s.aragua.rep.id,
        ),
      ).toBe(0);
      // Ningún dinero a su nombre en Carabobo, ni partido en ninguna base.
      expect(await dineroAjeno(s.CAR)).toEqual({});
      expect(await dineroAjeno(s.m.DB)).toEqual({});
      // Su saldo sigue entero en la central.
      expect(
        (await s.enSuBase(s.aragua.rep.token, 'GET', '/datos/repartidor/saldo-prepago')).datos
          .disponible,
      ).toBe(300);

      // Al desconectarse, la visita se borra.
      expect(
        (
          await s.enSuBase(s.aragua.rep.token, 'POST', '/datos/repartidor/conectar', {
            conectado: false,
            ...VALENCIA,
          })
        ).estado,
      ).toBe(200);
      expect(await celdaDeLaVisita(s.envCentral(), s.aragua.rep.id)).toBeUndefined();
    });

    // C-REPARTO-SIN-QUIEN-PIDE: el que está de visita tampoco es candidato de su propio viaje.
    it('si el viaje lo pide el mismo conductor de visita, no sale entre los candidatos; si lo pide otra persona, sí', async () => {
      const s = await escenario();
      const con = await s.enSuBase(s.aragua.rep.token, 'POST', '/datos/repartidor/conectar', {
        conectado: true,
        ...VALENCIA,
      });
      expect(con.estado, JSON.stringify(con.datos)).toBe(200);
      const enCarabobo = envDeCelda(s.envCentral(), 'VE-CAR');
      if ('error' in enCarabobo) throw new Error(enCarabobo.error);
      const candidatos = async (clienteId: string) =>
        (
          await candidatosParaOperacion(enCarabobo.env, s.CAR, {
            id: 'viaje-de-prueba',
            servicioId: 'moto',
            zonaId: 'VE-CAR-VALENCIA',
            lat: VALENCIA.lat,
            lng: VALENCIA.lng,
            clienteId,
          })
        ).candidatos.map((c) => c.conductorId);
      expect(await candidatos(s.ana.id)).toEqual([s.aragua.rep.id]);
      expect(await candidatos(s.aragua.rep.id)).toEqual([]);
    });

    it('si cruza a Valencia con su ubicación ya conectado, entra; y al volver a Maracay sale', async () => {
      const s = await escenario();
      // Conectado en su estado: no hay visita.
      expect(
        (
          await s.enSuBase(s.aragua.rep.token, 'POST', '/datos/repartidor/conectar', {
            conectado: true,
            ...MARACAY,
          })
        ).estado,
      ).toBe(200);
      expect(await celdaDeLaVisita(s.envCentral(), s.aragua.rep.id)).toBeUndefined();
      const ubicacion = (p: { lat: number; lng: number }) =>
        s.enSuBase(s.aragua.rep.token, 'POST', '/datos/repartidor/ubicacion', {
          lat: p.lat,
          lng: p.lng,
        });
      // Una hora de camino (si no, el salto de 45 km en un segundo se descarta como GPS imposible).
      const unaHoraAntes = () =>
        s.m.DB.prepare(
          "UPDATE repartidores SET ubicacion_en = datetime('now', '-60 minutes') WHERE usuario_id = ?",
        )
          .bind(s.aragua.rep.id)
          .run();
      await unaHoraAntes();
      expect((await ubicacion(VALENCIA)).estado).toBe(200);
      expect(await celdaDeLaVisita(s.envCentral(), s.aragua.rep.id)).toBe('VE-CAR');
      const v = await s.pedir(s.ana);
      expect((await ofertasDe(s)).some((o) => o.operacionId === v.id)).toBe(true);
      // De vuelta en Maracay, la visita se borra.
      await unaHoraAntes();
      expect((await ubicacion(MARACAY)).estado).toBe(200);
      expect(await celdaDeLaVisita(s.envCentral(), s.aragua.rep.id)).toBeUndefined();
    });

    it('si Android entrega tarde la ubicación, el cruce a Valencia también se anota (C-UBICACION-TARDIA)', async () => {
      const s = await escenario();
      await s.enSuBase(s.aragua.rep.token, 'POST', '/datos/repartidor/conectar', {
        conectado: true,
        ...MARACAY,
      });
      await s.m.DB.prepare(
        "UPDATE repartidores SET ubicacion_en = datetime('now', '-70 minutes') WHERE usuario_id = ?",
      )
        .bind(s.aragua.rep.id)
        .run();
      const r = await s.enSuBase(s.aragua.rep.token, 'POST', '/datos/repartidor/ubicacion', {
        lat: VALENCIA.lat,
        lng: VALENCIA.lng,
        edadMs: 4 * 60_000,
      });
      expect(r.datos).toMatchObject({ lecturaVieja: true, guardado: true });
      expect(await celdaDeLaVisita(s.envCentral(), s.aragua.rep.id)).toBe('VE-CAR');
    });

    it('un conductor de visita ocupado o sin ubicación fresca no recibe nada', async () => {
      const s = await escenario();
      expect(
        (
          await s.enSuBase(s.aragua.rep.token, 'POST', '/datos/repartidor/conectar', {
            conectado: true,
            ...VALENCIA,
          })
        ).estado,
      ).toBe(200);
      // Ocupado en su base (un pedido de comida en curso).
      await s.m.DB.prepare(
        "INSERT INTO conductor_ocupacion (conductor_id, tipo, pedidos) VALUES (?, 'comida', 1)",
      )
        .bind(s.aragua.rep.id)
        .run();
      const v1 = await s.pedir(s.ana);
      expect(
        await s.contar(
          s.CAR,
          'SELECT COUNT(*) AS n FROM ofertas_operacion WHERE operacion_id = ?',
          v1.id,
        ),
      ).toBe(0);
      expect((await ofertasDe(s)).length).toBe(0);
      // Libre, pero con la ubicación de hace media hora: tampoco (otra vuelta del despacho de Carabobo).
      await s.m.DB.prepare('DELETE FROM conductor_ocupacion WHERE conductor_id = ?')
        .bind(s.aragua.rep.id)
        .run();
      await s.m.DB.prepare(
        "UPDATE repartidores SET ubicacion_en = datetime('now', '-30 minutes') WHERE usuario_id = ?",
      )
        .bind(s.aragua.rep.id)
        .run();
      const elegido = envDeCelda(s.envCentral(), 'VE-CAR');
      if ('error' in elegido) throw new Error(elegido.error);
      const vuelta = () => repartirOperaciones(elegido.env, s.CAR, undefined, { primero: [v1.id] });
      await vuelta();
      expect(
        await s.contar(
          s.CAR,
          'SELECT COUNT(*) AS n FROM ofertas_operacion WHERE operacion_id = ?',
          v1.id,
        ),
      ).toBe(0);
      // Nada suyo se copió a Carabobo mientras no recibió nada.
      expect(
        await s.contar(s.CAR, 'SELECT COUNT(*) AS n FROM usuarios WHERE id = ?', s.aragua.rep.id),
      ).toBe(0);
      // Con su ubicación al día y libre, la misma vuelta sí se la ofrece (el camino funciona).
      await s.m.DB.prepare(
        "UPDATE repartidores SET ubicacion_en = datetime('now') WHERE usuario_id = ?",
      )
        .bind(s.aragua.rep.id)
        .run();
      await vuelta();
      expect(
        await s.contar(
          s.CAR,
          'SELECT COUNT(*) AS n FROM ofertas_operacion WHERE operacion_id = ? AND conductor_id = ?',
          v1.id,
          s.aragua.rep.id,
        ),
      ).toBe(1);
    });

    it('con las celdas apagadas no cambia nada: ni visita, ni lecturas, ni campo de celda', async () => {
      const m = mundo({}, { host: 'staging.tumbite.com' });
      olvidarVisitasAnotadas();
      const admin = await m.cuenta('admin', 'Soporte Divoox');
      await m.hacerDueno(admin.id);
      await m.llamar(
        'POST',
        '/datos/admin/viajes/ciudades',
        {
          servicio: 'moto',
          zona: {
            id: 'VE-CAR-VALENCIA',
            nombre: 'Valencia',
            lat: VALENCIA.lat,
            lng: VALENCIA.lng,
            radioKm: 20,
            zonaHoraria: 'America/Caracas',
          },
          motivo: 'Ciudad de pruebas',
        },
        admin.token,
      );
      const cliente = await m.cuenta('cliente', 'Pasajera Valencia');
      const c = await conductorListoEn(
        { m, admin, cliente },
        { zonaId: 'VE-CAR-VALENCIA', origen: VALENCIA, saldo: 300, nombre: 'Conductor Valencia' },
      );
      await c.yo('POST', '/datos/repartidor/ubicacion', { lat: VALENCIA.lat, lng: VALENCIA.lng });
      expect(
        Number(
          (await m.DB.prepare('SELECT COUNT(*) AS n FROM visitas_conductor').first<{ n: number }>())
            ?.n,
        ),
      ).toBe(0);
      const cot = await m.llamar(
        'POST',
        '/datos/viajes/cotizar',
        { servicio: 'moto', origen: VALENCIA, destino: VALENCIA_DESTINO },
        cliente.token,
      );
      const v = await m.llamar(
        'POST',
        '/datos/viajes',
        { cotizacionId: cot.datos.cotizacion.id, metodoPago: 'efectivo' },
        cliente.token,
      );
      expect(v.estado, JSON.stringify(v.datos)).toBe(201);
      const ofertas = (await c.yo('GET', '/datos/conductor/operaciones/ofertas')).datos.ofertas;
      expect(ofertas.length).toBe(1);
      expect(ofertas[0]).not.toHaveProperty('celda');
      // Sin celdas, preguntar por la visita no toca ninguna base.
      const sinBase = {
        DB: {
          prepare: () => {
            throw new Error('no debía leer');
          },
        },
      } as unknown as Env;
      expect(await celdaDeLaVisita(sinBase, c.rep.id)).toBeUndefined();
    });
  },
);

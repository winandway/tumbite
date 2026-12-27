import { borrarRewardsDe } from '../rewards/sombra';
import { esHostDePruebasInternas } from '../vistaPrevia';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { nuevoId, nuevoToken, sha256 } from '../cripto';
import { type Variables, base } from '../sesion';
import { crearStripe, type Stripe } from '../stripe';
import { ErrorDatos, leerCuerpo } from '../validar';
import { conciliarRetiros, pedirRetiro, procesarRetiro, retirosActivos } from '../retiros';
import { conciliarPedidos, pedidosCreadosDesde } from '../conciliacion';
import { cancelarConReembolso } from '../manager';
import { entornoDeHost } from '@tumbite/compartido';
import { entornoDe } from '../entorno';
import { serviciosImplementados } from '../esquema';
import {
  esEntregaRepetida,
  estadoInicial,
  liquidar,
  liquidarPendientes,
  sentenciaLiquidacion,
} from '../liquidaciones';
import { cobrarViajesTerminados } from '../viajesCobro';
import { saldoRetirable } from '../retiros';
import { MIGRACIONES_FASE1 } from '../migraciones/fase1';
import { sentencias } from '../migraciones/sentencias';
import { aplicarLote } from './interno';
import { TAREAS_RELOJ, correrRelojUnaVez, tomarPedidoComida } from './operacion';
import { aceptarOperacion, liberarViaje } from '../operaciones';
import { type TareaReloj, claveMarca, relojEnPausa, vueltasMarcadas } from '../reloj';
import { vigilarPedidos } from '../manager';
import { DISPARADORES_SERVICIOS, saludServicios } from './servicios';
import { cuentaVuelta } from '../vueltaPruebas';
import { rutasMotoVenezuela } from './diagnosticoMotoVe';
import { rutasCarroGuion } from './diagnosticoCarro';
import { rutasAgenteGuion } from './diagnosticoAgente';
import { rutasGerenteDemo } from './diagnosticoGerenteDemo';

/**
 * Diagnóstico del SITIO DE PRUEBAS (Fase 0, 15 oct 2026): las pruebas S2–S5, S7 y S11 de
 * ARQUITECTURA-MULTISERVICIO-V1.2 corren DENTRO del worker, contra la base D1 real de pruebas.
 * Doble cerrojo: (1) solo responde en el dominio de pruebas (o localhost en las pruebas
 * automáticas); en divoox.com siempre es «No encontrado»; (2) exige el secreto del reloj, que
 * GitHub ya guarda como secreto (nadie lo ve ni lo comparte). S11 además exige llaves de Stripe
 * de MODO PRUEBA (sk_test_…): con llaves reales se niega.
 */
export const diagnostico = new Hono<{ Bindings: Env; Variables: Variables }>();

const HOSTS_PRUEBAS = new Set([
  'staging.tumbite.com',
  'tumbite-pruebas.sitios.dev',
  'localhost',
  '127.0.0.1',
]);
const TABLA_S5 = /^zz_s5_[a-z0-9]{8,24}$/;

/**
 * C-RELOJ-DIAG-RAPIDO (6 dic 2026, Gerencia: «no se tapan pruebas lentas subiendo tiempos»). Las esperas
 * del diagnóstico del reloj (la vuelta lenta de 3 s que se cruza con la siguiente) son reales contra la
 * base de la nube; en las pruebas automáticas se inyecta una espera de 0 ms y el caso dura milisegundos.
 */
export const esperasDiagnostico = {
  espera: (ms: number) => new Promise<void>((r) => setTimeout(r, ms)),
  /**
   * C-F2-ZONA-PROPIA: lo que pasa en el sitio de pruebas justo antes del lote de F2. En la nube no
   * hace nada; la prueba automática mete aquí lo que hacen a la vez las pruebas de Carro y Moto
   * (desconectar a todos los conductores de Miami) para comprobar que F2 no depende de ellas.
   */
  antesDelLote: (db: D1Database): Promise<void> => Promise.resolve(void db),
};

async function iguales(a: string, b: string): Promise<boolean> {
  const h = async (x: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x)));
  const [ha, hb] = await Promise.all([h(a), h(b)]);
  return a.length === b.length && ha.every((v, i) => v === hb.at(i));
}

diagnostico.use('/interno/diagnostico/*', async (c, next) => {
  const host = new URL(c.req.url).hostname;
  const secreto = c.env.RELOJ_SECRETO;
  if (
    !esHostDePruebasInternas(HOSTS_PRUEBAS, host) ||
    !secreto ||
    !(await iguales(c.req.header('x-reloj-secreto') ?? '', secreto))
  )
    throw new ErrorDatos('No encontrado.', undefined, 404);
  await next();
});

/**
 * C-VIAJE-DESTINO en los guiones (6 dic 2026): la carrera se empieza en la recogida y se termina a
 * 100 m del destino. Los guiones de la vista previa y del sitio de pruebas no se mueven por la calle:
 * antes de «llegué», «iniciar» y «terminar» ponen al conductor de ESE viaje en el punto que toca, como
 * la prueba del servidor (`pruebas/conductorMoto.ts`). Solo en los sitios de pruebas (la vista previa
 * y staging, nunca producción) y con el secreto del reloj, como toda ruta de diagnóstico.
 */
diagnostico.post('/interno/diagnostico/ubicar', async (c) => {
  const d = (await c.req.json().catch(() => ({}))) as { operacionId?: string; paso?: string };
  const db = base(c);
  const v = await db
    .prepare(
      `SELECT o.conductor_id AS conductor, v.origen_lat, v.origen_lng, v.destino_lat, v.destino_lng
         FROM viajes v JOIN operaciones o ON o.id = v.operacion_id
        WHERE v.operacion_id = ? AND o.conductor_id IS NOT NULL`,
    )
    .bind(String(d.operacionId ?? ''))
    .first<{
      conductor: string;
      origen_lat: number;
      origen_lng: number;
      destino_lat: number;
      destino_lng: number;
    }>();
  if (!v) return c.json({ ok: false });
  const [lat, lng] =
    d.paso === 'terminar' ? [v.destino_lat, v.destino_lng] : [v.origen_lat, v.origen_lng];
  await db
    .prepare(
      "UPDATE repartidores SET lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?",
    )
    .bind(lat, lng, v.conductor)
    .run();
  return c.json({ ok: true });
});

type Caso = { nombre: string; ok: boolean; detalle?: string };
const sufijo = () =>
  nuevoId()
    .replace(/[^a-z0-9]/gi, '')
    .slice(0, 12)
    .toLowerCase();
async function falla(p: Promise<unknown>): Promise<boolean> {
  try {
    await p;
    return false;
  } catch {
    return true;
  }
}

/** S2 (Fase 0): los disparadores y las llaves foráneas de los retiros en el motor real. */
diagnostico.post('/interno/diagnostico/s2', async (c) => {
  const db = base(c);
  const u = `zz-s2-${sufijo()}`;
  const casos: Caso[] = [];
  const saldo = async () =>
    Number(
      (
        await db
          .prepare('SELECT COALESCE(SUM(monto), 0) AS s FROM movimientos WHERE usuario_id = ?')
          .bind(u)
          .first<{ s: number }>()
      )?.s ?? 0,
    );
  await db
    .prepare(
      "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Prueba S2', 'repartidor', 'x')",
    )
    .bind(u, `${u}@prueba.invalid`)
    .run();
  try {
    await db
      .prepare(
        "INSERT INTO movimientos (id, usuario_id, monto, concepto) VALUES (?, ?, 1000, 'ajuste')",
      )
      .bind(`m-${u}`, u)
      .run();
    await db
      .prepare(
        "INSERT INTO retiros (id, usuario_id, stripe_cuenta, monto_centavos) VALUES (?, ?, 'acct_prueba', 1000)",
      )
      .bind(`r-${u}`, u)
      .run();
    casos.push({
      nombre: 'pedir el retiro descuenta el saldo en la misma sentencia',
      ok: (await saldo()) === 0,
    });
    casos.push({
      nombre: 'RAISE(ABORT) bloquea una transición no permitida (pendiente → confirmado)',
      ok: await falla(
        db
          .prepare(
            "UPDATE retiros SET estado = 'confirmado', stripe_transferencia = 'tr_x' WHERE id = ?",
          )
          .bind(`r-${u}`)
          .run(),
      ),
    });
    await db.prepare("UPDATE retiros SET estado = 'enviando' WHERE id = ?").bind(`r-${u}`).run();
    await db.prepare("UPDATE retiros SET estado = 'fallido' WHERE id = ?").bind(`r-${u}`).run();
    casos.push({ nombre: 'un rechazo devuelve el saldo', ok: (await saldo()) === 1000 });
    casos.push({
      nombre: 'la devolución no se puede repetir (índice único)',
      ok: await falla(
        db
          .prepare(
            "INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia) VALUES (?, ?, 1000, 'ajuste', ?)",
          )
          .bind(`m2-${u}`, u, `retiro-revertido:r-${u}`)
          .run(),
      ),
    });
    casos.push({
      nombre: 'las llaves foráneas están activas',
      ok: await falla(
        db
          .prepare(
            "INSERT INTO retiros (id, usuario_id, stripe_cuenta, monto_centavos) VALUES (?, 'no-existe', 'acct', 100)",
          )
          .bind(`r2-${u}`)
          .run(),
      ),
    });
    const ca = await db
      .prepare('SELECT COUNT(*) AS n FROM retiros r1 JOIN retiros r2 ON r1.id = r2.id')
      .first<{ n: number }>();
    casos.push({
      nombre: 'UPDATE … RETURNING disponible',
      ok:
        Boolean(
          await db
            .prepare("UPDATE retiros SET ultimo_error = 'x' WHERE id = ? RETURNING id")
            .bind(`r-${u}`)
            .first(),
        ) && ca !== null,
    });
  } finally {
    await db.batch([
      db.prepare('DELETE FROM retiros WHERE usuario_id = ?').bind(u),
      db.prepare('DELETE FROM movimientos WHERE usuario_id = ?').bind(u),
      ...borrarRewardsDe(db, [u]),
      db.prepare('DELETE FROM usuarios WHERE id = ?').bind(u),
    ]);
  }
  return c.json({ prueba: 'S2', ok: casos.every((x) => x.ok), casos });
});

/** S3: UPDATE … FROM json_each con 10.000 muestras (lote de ubicaciones del diseño V1.2). */
diagnostico.post('/interno/diagnostico/s3', async (c) => {
  // C-SIN-CARGA-NUBE (7 nov 2026): esta prueba de carga escribe 10.000 filas y las actualiza
  // todas. En la base de pruebas de la nube eran unos 5 millones de filas escritas por semana.
  // Solo corre en la computadora (localhost); en la nube responde sin tocar la base.
  if (new URL(c.req.url).hostname !== 'localhost')
    return c.json({
      prueba: 'S3',
      ok: true,
      omitida: 'prueba de carga: solo en local, nunca contra la base de la nube',
    });
  const db = base(c);
  const t = `zz_s3_${sufijo()}`;
  await db.prepare(`CREATE TABLE ${t} (id TEXT PRIMARY KEY, lat REAL, t TEXT)`).run();
  try {
    await db
      .prepare(
        `INSERT INTO ${t} WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 9999) SELECT 'c' || i, 0, '2026-01-01' FROM n`,
      )
      .run();
    const muestras = JSON.stringify(
      Array.from({ length: 10000 }, (_, i) => ({
        c: `c${i}`,
        lat: 25.7,
        t: '2026-10-15 10:00:00',
      })),
    );
    const t0 = Date.now();
    const res = await db
      .prepare(
        `UPDATE ${t} SET lat = m.lat, t = m.t FROM (SELECT json_extract(value, '$.c') AS c, json_extract(value, '$.lat') AS lat, json_extract(value, '$.t') AS t FROM json_each(?)) AS m WHERE ${t}.id = m.c AND m.t > ${t}.t`,
      )
      .bind(muestras)
      .run();
    const viajeMs = Date.now() - t0;
    const baseMs =
      Math.round(Number((res.meta as { duration?: number } | undefined)?.duration ?? 0) * 10) / 10;
    const n = await db
      .prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE lat = 25.7`)
      .first<{ n: number }>();
    return c.json({
      prueba: 'S3',
      ok: n?.n === 10000 && baseMs < 100,
      filas: n?.n ?? 0,
      baseMs,
      viajeMs,
      criterio:
        'las 10.000 filas actualizadas y menos de 100 ms de ejecución en la base (el viaje se informa aparte)',
    });
  } finally {
    await db.prepare(`DROP TABLE ${t}`).run();
  }
});

/**
 * S4: tiempo de consultas típicas. Se separan DOS números: lo que tarda la base en ejecutar la
 * consulta (meta.duration que devuelve D1; el criterio de la V1.2, ≤ 2 ms) y el viaje completo
 * desde el worker (incluye la red hasta la base; se informa para la capacidad, no es criterio).
 */
diagnostico.post('/interno/diagnostico/s4', async (c) => {
  const db = base(c);
  const consultas: [string, string][] = [
    [
      'despacho',
      "SELECT id FROM pedidos WHERE estado IN ('aceptado','listo') AND repartidor_id IS NULL LIMIT 20",
    ],
    ['saldo', "SELECT COALESCE(SUM(monto), 0) AS s FROM movimientos WHERE usuario_id = 'nadie'"],
    ['restaurantes', "SELECT id FROM restaurantes WHERE estado = 'aprobado' LIMIT 50"],
    ['retiros', "SELECT id FROM retiros WHERE estado IN ('pendiente','reintentar') LIMIT 20"],
  ];
  const mediana = (t: number[]) =>
    Math.round(([...t].sort((a, b) => a - b)[Math.floor(t.length / 2)] ?? 0) * 100) / 100;
  const maximo = (t: number[]) => Math.round(Math.max(...t) * 100) / 100;
  const r = new Map<
    string,
    { baseMediana: number; baseMax: number; viajeMediana: number; viajeMax: number }
  >();
  for (const [nombre, q] of consultas) {
    const enBase: number[] = [];
    const viaje: number[] = [];
    for (let i = 0; i < 20; i++) {
      const t0 = performance.now();
      const res = await db.prepare(q).all();
      viaje.push(performance.now() - t0);
      enBase.push(Number((res.meta as { duration?: number } | undefined)?.duration ?? 0));
    }
    r.set(nombre, {
      baseMediana: mediana(enBase),
      baseMax: maximo(enBase),
      viajeMediana: mediana(viaje),
      viajeMax: maximo(viaje),
    });
  }
  const peor = Math.max(...[...r.values()].map((x) => x.baseMediana));
  return c.json({
    prueba: 'S4',
    ok: peor <= 2,
    criterio:
      'ejecución en la base: mediana de 2 ms o menos (el viaje desde el worker se informa aparte)',
    tiempos: Object.fromEntries(r),
  });
});

/** S5: preparar → 50 aceptaciones simultáneas (desde afuera) → cerrar. Gana una sola. */
diagnostico.post('/interno/diagnostico/s5/preparar', async (c) => {
  const db = base(c);
  const tabla = `zz_s5_${sufijo()}`;
  await db.prepare(`CREATE TABLE ${tabla} (id INTEGER PRIMARY KEY, conductor TEXT)`).run();
  await db.prepare(`INSERT INTO ${tabla} (id) VALUES (1)`).run();
  return c.json({ tabla });
});
diagnostico.post('/interno/diagnostico/s5/aceptar', async (c) => {
  const { tabla, conductor } = await leerCuerpo(
    c,
    z.object({ tabla: z.string().regex(TABLA_S5), conductor: z.string().max(40) }),
  );
  const r = await base(c)
    .prepare(
      `UPDATE ${tabla} SET conductor = ? WHERE id = 1 AND conductor IS NULL RETURNING conductor`,
    )
    .bind(conductor)
    .first<{ conductor: string }>();
  return c.json({ gano: Boolean(r) });
});
diagnostico.post('/interno/diagnostico/s5/cerrar', async (c) => {
  const { tabla } = await leerCuerpo(c, z.object({ tabla: z.string().regex(TABLA_S5) }));
  const db = base(c);
  const f = await db
    .prepare(`SELECT conductor FROM ${tabla} WHERE id = 1`)
    .first<{ conductor: string | null }>();
  await db.prepare(`DROP TABLE ${tabla}`).run();
  return c.json({ prueba: 'S5', ganador: f?.conductor ?? null });
});

/** S7: un batch que falla a la mitad se deshace entero. */
diagnostico.post('/interno/diagnostico/s7', async (c) => {
  const db = base(c);
  const t = `zz_s7_${sufijo()}`;
  await db.prepare(`CREATE TABLE ${t} (id INTEGER PRIMARY KEY, v TEXT NOT NULL)`).run();
  let loteFallo = false;
  try {
    await db.batch([
      db.prepare(`INSERT INTO ${t} (id, v) VALUES (1, 'primera')`),
      db.prepare(`INSERT INTO ${t} (id, v) VALUES (1, 'repetida')`),
    ]);
  } catch {
    loteFallo = true;
  }
  const n = await db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first<{ n: number }>();
  await db.prepare(`DROP TABLE ${t}`).run();
  return c.json({
    prueba: 'S7',
    ok: loteFallo && n?.n === 0,
    loteFallo,
    filasQuedaron: n?.n ?? -1,
  });
});

/**
 * S11: retiro REAL en MODO PRUEBA de Stripe (sk_test_…). Con llaves reales se niega.
 * Fondea el saldo de prueba (pm_card_bypassPending), crea una cuenta conectada de prueba con los
 * datos de prueba oficiales de Stripe, y prueba: retiro normal; respuesta perdida a propósito
 * (Stripe transfiere y el servidor no recibe la respuesta); repetición con la misma clave; y bandera.
 */
diagnostico.post('/interno/diagnostico/s11', async (c) => {
  const llave = c.env.STRIPE_SECRET_KEY ?? '';
  if (!llave.startsWith('sk_test_'))
    return c.json({
      prueba: 'S11',
      ok: false,
      omitido: 'el sitio de pruebas no tiene llaves de Stripe de modo prueba',
    });
  const stripe = crearStripe(llave)!;
  const db = base(c);
  const corrida = sufijo();
  const u = `zz-s11-${corrida}`;
  const casos: Caso[] = [];
  try {
    await stripe.post(
      '/payment_intents',
      {
        amount: 5000,
        currency: 'usd',
        payment_method: 'pm_card_bypassPending',
        confirm: true,
        automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
      },
      `s11-fondos-${corrida}`,
    );
    const a = await stripe.post<{ id: string }>(
      '/accounts',
      {
        country: 'US',
        email: `s11-${corrida}@prueba.invalid`,
        business_type: 'individual',
        controller: {
          stripe_dashboard: { type: 'none' },
          requirement_collection: 'application',
          fees: { payer: 'application' },
          losses: { payments: 'application' },
        },
        capabilities: { transfers: { requested: true } },
        business_profile: { mcc: '4215', url: 'https://divoox.com' },
        individual: {
          first_name: 'Prueba',
          last_name: 'Divoox',
          dob: { day: 1, month: 1, year: 1901 },
          id_number: '000000000',
          ssn_last_4: '0000',
          address: {
            line1: 'address_full_match',
            city: 'Miami',
            state: 'FL',
            postal_code: '33131',
          },
          phone: '0000000000',
          email: `s11-${corrida}@prueba.invalid`,
        },
        tos_acceptance: {
          date: Math.floor(Date.now() / 1000),
          ip: c.req.header('cf-connecting-ip') ?? '8.8.8.8',
        },
        external_account: {
          object: 'bank_account',
          country: 'US',
          currency: 'usd',
          routing_number: '110000000',
          account_number: '000123456789',
        },
      },
      `s11-cuenta-${corrida}`,
    );
    const cuenta = a.id;
    // C-S11-CUENTA-RECIEN-CREADA (11 nov 2026): Stripe a veces tarda unos segundos en dejar leer una
    // cuenta conectada recién creada («does not have access to account…»). No es un fallo nuestro:
    // se espera y se vuelve a leer, hasta cuatro veces, antes de darlo por error.
    type EstadoCuenta = {
      capabilities?: { transfers?: string };
      requirements?: { currently_due?: string[] };
    };
    let estado: EstadoCuenta | null = null;
    for (let intento = 1; !estado; intento++) {
      try {
        estado = await stripe.get<EstadoCuenta>(`/accounts/${cuenta}`);
      } catch (e) {
        if (intento >= 4 || !/does not have access to account/i.test(String(e))) throw e;
        await new Promise((r) => setTimeout(r, 2000 * intento));
      }
    }
    casos.push({
      nombre: 'cuenta conectada de prueba con transferencias activas',
      ok: estado.capabilities?.transfers === 'active',
      detalle: JSON.stringify(estado.requirements?.currently_due ?? []),
    });
    if (estado.capabilities?.transfers !== 'active')
      return c.json({ prueba: 'S11', ok: false, casos, cuenta });

    await db
      .prepare(
        "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Prueba S11', 'repartidor', 'x')",
      )
      .bind(u, `${u}@prueba.invalid`)
      .run();
    await db
      .prepare(
        'INSERT INTO cuentas_stripe (usuario_id, stripe_cuenta, pagos_activos) VALUES (?, ?, 1)',
      )
      .bind(u, cuenta)
      .run();
    await db
      .prepare(
        "INSERT INTO movimientos (id, usuario_id, monto, concepto) VALUES (?, ?, 1500, 'ajuste')",
      )
      .bind(`m-${u}`, u)
      .run();
    const contar = async (id: string) =>
      (
        await stripe.get<{ data?: { id: string }[] }>('/transfers', {
          transfer_group: `retiro:${id}`,
          limit: 10,
        })
      ).data?.length ?? 0;

    // 1) normal
    const r1 = (await pedirRetiro(db, u, cuenta, 500))!;
    casos.push({
      nombre: 'retiro normal confirmado con una transferencia',
      ok: (await procesarRetiro(db, stripe, r1)) === 'confirmado' && (await contar(r1)) === 1,
    });
    // 2) respuesta perdida a propósito
    let perder = true;
    const conCorte: Stripe = {
      get: stripe.get,
      post: async <T>(ruta: string, datos: Parameters<Stripe['post']>[1], clave?: string) => {
        const r = await stripe.post<T>(ruta, datos, clave);
        if (ruta === '/transfers' && perder) {
          perder = false;
          throw new TypeError('fetch failed (respuesta perdida a propósito)');
        }
        return r;
      },
    };
    const r2 = (await pedirRetiro(db, u, cuenta, 500))!;
    const res2 = await procesarRetiro(db, conCorte, r2);
    const s2 = await db
      .prepare('SELECT COALESCE(SUM(monto), 0) AS s FROM movimientos WHERE usuario_id = ?')
      .bind(u)
      .first<{ s: number }>();
    casos.push({
      nombre:
        'respuesta perdida: se verifica en Stripe, se confirma, una sola transferencia, el saldo NO vuelve',
      ok: res2 === 'confirmado' && (await contar(r2)) === 1 && Number(s2?.s) === 500,
    });
    // 3) repetir con la misma clave: Stripe devuelve la misma transferencia
    const t1 = await db
      .prepare('SELECT stripe_transferencia AS t FROM retiros WHERE id = ?')
      .bind(r1)
      .first<{ t: string }>();
    const rep = await stripe.post<{ id: string }>(
      '/transfers',
      {
        amount: 500,
        currency: 'usd',
        destination: cuenta,
        transfer_group: `retiro:${r1}`,
        metadata: { retiro_id: r1, usuario_id: u },
      },
      `retiro:${r1}`,
    );
    casos.push({
      nombre: 'repetir con la misma clave devuelve la misma transferencia (idempotencia real)',
      ok: rep.id === t1?.t && (await contar(r1)) === 1,
    });
    // 3b) dos procesos a la vez sobre el mismo retiro: una sola transferencia
    const r3 = (await pedirRetiro(db, u, cuenta, 300))!;
    const [p1, p2] = await Promise.all([
      procesarRetiro(db, stripe, r3),
      procesarRetiro(db, stripe, r3),
    ]);
    casos.push({
      nombre: 'dos procesos a la vez sobre el mismo retiro: una sola transferencia',
      ok: [p1, p2].includes('confirmado') && (await contar(r3)) === 1,
      detalle: `${p1}/${p2}`,
    });
    // 4) bandera
    const antes = await db
      .prepare("SELECT valor FROM config WHERE clave = 'retiros_activos'")
      .first<{ valor: string }>();
    await db
      .prepare(
        "INSERT INTO config (clave, valor) VALUES ('retiros_activos', '0') ON CONFLICT(clave) DO UPDATE SET valor = '0'",
      )
      .run();
    casos.push({
      nombre: 'con la bandera apagada no se puede retirar',
      ok: !(await retirosActivos(c.env, db)),
    });
    if (antes)
      await db
        .prepare("UPDATE config SET valor = ? WHERE clave = 'retiros_activos'")
        .bind(antes.valor)
        .run();
    else await db.prepare("DELETE FROM config WHERE clave = 'retiros_activos'").run();
    return c.json({
      prueba: 'S11',
      ok: casos.length > 0 && casos.every((x) => x.ok),
      casos,
      cuenta,
    });
  } catch (e) {
    // Lo que diga Stripe, tal cual (sin llaves), para saber qué falta en la cuenta de prueba.
    casos.push({
      nombre: 'Stripe respondió con un error',
      ok: false,
      detalle: String(e instanceof Error ? e.message : e).slice(0, 400),
    });
    return c.json({ prueba: 'S11', ok: false, casos });
  } finally {
    await db.batch([
      db.prepare('DELETE FROM retiros WHERE usuario_id = ?').bind(u),
      db.prepare('DELETE FROM movimientos WHERE usuario_id = ?').bind(u),
      db.prepare('DELETE FROM cuentas_stripe WHERE usuario_id = ?').bind(u),
      ...borrarRewardsDe(db, [u]),
      db.prepare('DELETE FROM usuarios WHERE id = ?').bind(u),
    ]);
  }
});

// =====================================================================================
// Validación en staging de las fases 1 y 2 (15 oct 2026). Mismo doble cerrojo de arriba.
// Todo lo que crean estas pruebas lleva «zz» y se borra al terminar.
// =====================================================================================

/** F1: disparadores del catálogo, vehículos, habilitaciones e identidad, en la base real. */
diagnostico.post('/interno/diagnostico/f1', async (c) => {
  const db = base(c);
  const z1 = `zz-f1a-${sufijo()}`;
  const z2 = `zz-f1b-${sufijo()}`;
  const zona = `ZZ-DIAG-${sufijo().toUpperCase().slice(0, 8)}`;
  const casos: Caso[] = [];
  const fallaCon = async (p: Promise<unknown>, motivo: string) => {
    try {
      await p;
      return false;
    } catch (e) {
      return String(e instanceof Error ? e.message : e).includes(motivo);
    }
  };
  const disparadores = await db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'trigger' AND name IN (${[...DISPARADORES_SERVICIOS, 'cumplimientos_identidad_exige_kyc', 'cumplimientos_identidad_exige_kyc_cambio', 'zonas_catalogo_alta', 'zonas_catalogo_activa', 'vehiculos_historial', 'vehiculo_documentos_reemplaza', 'habilitaciones_historial_alta', 'habilitaciones_historial_cambio'].map(() => '?').join(',')})`,
    )
    .bind(
      ...DISPARADORES_SERVICIOS,
      'cumplimientos_identidad_exige_kyc',
      'cumplimientos_identidad_exige_kyc_cambio',
      'zonas_catalogo_alta',
      'zonas_catalogo_activa',
      'vehiculos_historial',
      'vehiculo_documentos_reemplaza',
      'habilitaciones_historial_alta',
      'habilitaciones_historial_cambio',
    )
    .all<{ name: string }>();
  const presentes = new Set(disparadores.results.map((d) => d.name));
  casos.push({
    nombre: 'los 17 disparadores de las fases 1 y 2 existen en la base real',
    ok: presentes.size === DISPARADORES_SERVICIOS.length + 8,
    detalle: String(presentes.size),
  });
  const impl = await db
    .prepare('SELECT servicio_id FROM servicios_implementados ORDER BY servicio_id')
    .all<{ servicio_id: string }>();
  // C-MOTO-SOLO-PRUEBAS: en el sitio de pruebas también está lo que se construye (Moto).
  const entorno = entornoDe(c.req.url);
  const esperados = [...serviciosImplementados(entorno).keys()].sort();
  casos.push({
    nombre: `solo está implementado: ${esperados.join(', ')}`,
    ok: impl.results.map((r) => r.servicio_id).join(',') === esperados.join(','),
  });
  casos.push({
    nombre: 'la salud del catálogo dice ok',
    ok: (await saludServicios(db, entorno, presentes)) === 'ok',
  });
  for (const id of ['moto', 'carro'].filter((x) => !esperados.includes(x)))
    casos.push({
      nombre: `la base no deja encender ${id} (ni en una ciudad)`,
      ok:
        (await fallaCon(
          db.prepare("UPDATE servicios SET estado = 'disponible' WHERE id = ?").bind(id).run(),
          'servicio_no_implementado',
        )) &&
        (await fallaCon(
          db
            .prepare("UPDATE servicios_zona SET estado = 'disponible' WHERE servicio_id = ?")
            .bind(id)
            .run(),
          'servicio_no_implementado',
        )),
    });
  const estadoMoto = await db
    .prepare("SELECT estado FROM servicios WHERE id = 'moto'")
    .first<{ estado: string }>();
  if (!esperados.includes('moto'))
    casos.push({ nombre: 'Moto sigue «próximamente»', ok: estadoMoto?.estado === 'proximamente' });
  await db.batch([
    db
      .prepare(
        "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Prueba F1', 'repartidor', 'x')",
      )
      .bind(z1, `${z1}@prueba.invalid`),
    db
      .prepare(
        "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Prueba F1', 'repartidor', 'x')",
      )
      .bind(z2, `${z2}@prueba.invalid`),
  ]);
  try {
    casos.push({
      nombre: 'habilitar Moto sin requisitos: la base lo rechaza',
      ok: await fallaCon(
        db
          .prepare(
            "INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por) VALUES (?, 'moto', 'aprobada', ?)",
          )
          .bind(z1, z1)
          .run(),
        'habilitacion_con_requisitos_faltantes',
      ),
    });
    casos.push({
      nombre: 'identidad sin verificación real: la base lo rechaza',
      ok:
        (await fallaCon(
          db
            .prepare(
              "INSERT INTO cumplimientos (conductor_id, requisito, estado, fuente) VALUES (?, 'identidad', 'aprobado', 'kyc')",
            )
            .bind(z1)
            .run(),
          'identidad_sin_verificacion',
        )) &&
        (await fallaCon(
          db
            .prepare(
              "INSERT INTO cumplimientos (conductor_id, requisito, estado, fuente) VALUES (?, 'identidad', 'aprobado', 'sistema')",
            )
            .bind(z1)
            .run(),
          'identidad_sin_verificacion',
        )),
    });
    await db
      .prepare(
        "INSERT INTO habilitaciones (conductor_id, servicio_id, estado, motivo) VALUES (?, 'comida', 'aprobada', 'diagnóstico')",
      )
      .bind(z1)
      .run();
    const hist = await db
      .prepare('SELECT COUNT(*) AS n FROM habilitaciones_historial WHERE conductor_id = ?')
      .bind(z1)
      .first<{ n: number }>();
    casos.push({ nombre: 'habilitar Comida funciona y deja historial', ok: Number(hist?.n) === 1 });
    await db
      .prepare(
        "INSERT INTO vehiculos (id, conductor_id, tipo, placa, placa_estado) VALUES (?, ?, 'carro', 'ZZ1234', 'FL')",
      )
      .bind(`${z1}-v`, z1)
      .run();
    casos.push({
      nombre: 'una placa no vive en dos cuentas',
      ok: await fallaCon(
        db
          .prepare(
            "INSERT INTO vehiculos (id, conductor_id, tipo, placa, placa_estado) VALUES (?, ?, 'carro', 'zz1234', 'FL')",
          )
          .bind(`${z2}-v`, z2)
          .run(),
        'UNIQUE',
      ),
    });
    casos.push({
      nombre: 'un vehículo no salta de registrado a aprobado',
      ok: await fallaCon(
        db.prepare("UPDATE vehiculos SET estado = 'aprobado' WHERE id = ?").bind(`${z1}-v`).run(),
        'vehiculo_transicion_invalida',
      ),
    });
    await db
      .prepare("UPDATE vehiculos SET estado = 'en_revision' WHERE id = ?")
      .bind(`${z1}-v`)
      .run();
    casos.push({
      nombre: 'un carro no se aprueba sin registro y seguro aprobados',
      ok: await fallaCon(
        db.prepare("UPDATE vehiculos SET estado = 'aprobado' WHERE id = ?").bind(`${z1}-v`).run(),
        'vehiculo_sin_documentos_aprobados',
      ),
    });
    await db
      .prepare(
        "INSERT INTO zonas (id, nombre, pais, lat, lng, activa) VALUES (?, 'Diagnóstico', 'US', 0, 0, 0)",
      )
      .bind(zona)
      .run();
    const antes = await db
      .prepare("SELECT estado FROM servicios_zona WHERE servicio_id = 'comida' AND zona_id = ?")
      .bind(zona)
      .first<{ estado: string }>();
    await db.prepare('UPDATE zonas SET activa = 1 WHERE id = ?').bind(zona).run();
    const despues = await db
      .prepare(
        'SELECT servicio_id, estado FROM servicios_zona WHERE zona_id = ? ORDER BY servicio_id',
      )
      .bind(zona)
      .all<{ servicio_id: string; estado: string }>();
    casos.push({
      nombre: 'una ciudad nueva nace con el catálogo y al prenderla abre solo Comida',
      ok:
        antes?.estado === 'proximamente' &&
        despues.results.length >= 6 &&
        despues.results.every(
          (r) => r.estado === (r.servicio_id === 'comida' ? 'disponible' : 'proximamente'),
        ),
    });
  } finally {
    await db.batch([
      db.prepare('DELETE FROM servicios_zona WHERE zona_id = ?').bind(zona),
      db.prepare('DELETE FROM zonas WHERE id = ?').bind(zona),
      db
        .prepare('DELETE FROM vehiculo_revisiones WHERE vehiculo_id IN (?, ?)')
        .bind(`${z1}-v`, `${z2}-v`),
      db.prepare('DELETE FROM vehiculos WHERE conductor_id IN (?, ?)').bind(z1, z2),
      db.prepare('DELETE FROM habilitaciones_historial WHERE conductor_id IN (?, ?)').bind(z1, z2),
      db.prepare('DELETE FROM habilitaciones WHERE conductor_id IN (?, ?)').bind(z1, z2),
      db.prepare('DELETE FROM cumplimientos WHERE conductor_id IN (?, ?)').bind(z1, z2),
      ...borrarRewardsDe(db, [z1, z2]),
      db.prepare('DELETE FROM usuarios WHERE id IN (?, ?)').bind(z1, z2),
    ]);
  }
  return c.json({ prueba: 'F1', ok: casos.every((x) => x.ok), casos });
});

/** Migraciones preparadas de la Fase 1, SOLO sobre la base del sitio de pruebas. */
diagnostico.post('/interno/diagnostico/migraciones', async (c) => {
  const { paso } = await leerCuerpo(c, z.object({ paso: z.enum(['verificar', 'm4', 'm5']) }));
  const db = base(c);
  const archivos = new Map<string, string>([
    ['verificar', MIGRACIONES_FASE1.verificar],
    ['m4', MIGRACIONES_FASE1.m4],
    ['m5', MIGRACIONES_FASE1.m5],
  ]);
  const lista = sentencias(archivos.get(paso) ?? '');
  if (paso === 'verificar') {
    const resultados = [];
    for (const s of lista) resultados.push((await db.prepare(s).all()).results);
    return c.json({ paso, resultados });
  }
  const cambios = [];
  for (const s of lista) cambios.push(Number((await db.prepare(s).run()).meta.changes ?? 0));
  return c.json({ paso, cambios });
});

/** F2: lote de ubicaciones y candado del reloj por minuto, contra la base real. */
diagnostico.post('/interno/diagnostico/f2', async (c) => {
  const db = base(c);
  const libre = `zz-f2a-${sufijo()}`;
  const ocupado = `zz-f2b-${sufijo()}`;
  // C-F2-ZONA-PROPIA (6 dic 2026): los repartidores de F2 viven en una zona solo suya. En Miami,
  // las pruebas de Carro y Moto del sitio de pruebas desconectan a TODOS los conductores de la zona;
  // cuando coincidían con F2, su repartidor quedaba desconectado y el lote no lo movía (F2 falló a
  // ratos del 30 nov al 6 dic sin ningún fallo real en el lote).
  const zonaF2 = `zz-f2z-${sufijo()}`;
  const casos: Caso[] = [];
  const ahora = Date.now();
  // El reloj se prueba ANTES de crear los repartidores temporales: así sus tareas reales (ofertas,
  // Manager) nunca los ven y la limpieza no choca con nada (falló así el 15 oct).
  // Candado del reloj: dos llamadas a la vez con la misma ventana corren las tareas UNA vez.
  // LECT-3: con las tareas REALES pero con su propia marca («reloj-f2»): una ventana de
  // diagnóstico en la marca del reloj de verdad lo dejaría sin correr.
  // C-LECTURAS-RELOJ-FIJO (25 dic 2026): la ventana es al azar, y con ella el minuto de la hora. Las
  // tareas pesadas van cada una en su minuto (C-RELOJ-ESCALONADO), así que el azar decidía cuáles
  // corrían: la misma vuelta leía entre 74.000 y 81.500 filas. Quien mide puede pedir el minuto
  // (`?minuto=`, de 0 a 59) y la hora sigue al azar; sin pedirlo, todo sigue como antes.
  const azar = Math.floor(Math.random() * 1e6);
  const minutoPedido = Number(c.req.query('minuto') ?? Number.NaN);
  const minutos =
    Number.isInteger(minutoPedido) && minutoPedido >= 0 && minutoPedido < 60
      ? Math.floor(azar / 60) * 60 + minutoPedido
      : azar;
  const ventana = new Date(Date.UTC(2020, 0, 1) + minutos * 60_000).toISOString().slice(0, 16);
  const comoReloj = { tareas: TAREAS_RELOJ, tarea: 'reloj-f2' };
  await db.prepare('DELETE FROM config WHERE clave = ?').bind(claveMarca('reloj-f2')).run();
  const [a, b] = await Promise.all([
    correrRelojUnaVez(c.env, db, ventana, 'github', comoReloj),
    correrRelojUnaVez(c.env, db, ventana, 'externo', comoReloj),
  ]);
  const yaHecho = [a, b].filter((x) => 'yaHecho' in x).length;
  const marcadas = await vueltasMarcadas(db, 'reloj-f2');
  casos.push({
    nombre: 'el reloj actual y el nuevo en el mismo minuto corren las tareas una sola vez',
    ok: yaHecho === 1 && marcadas.length === 1 && marcadas[0]?.ventana === ventana,
  });
  await db.batch([
    db.prepare('DELETE FROM tareas_programadas WHERE clave = ?').bind(`reloj-f2:${ventana}`),
    db.prepare('DELETE FROM config WHERE clave = ?').bind(claveMarca('reloj-f2')),
  ]);
  await db.batch([
    db
      .prepare(
        "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Prueba F2', 'repartidor', 'x')",
      )
      .bind(libre, `${libre}@prueba.invalid`),
    db
      .prepare(
        "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Prueba F2', 'repartidor', 'x')",
      )
      .bind(ocupado, `${ocupado}@prueba.invalid`),
    db
      .prepare(
        "INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id) VALUES (?, 1, 25.7, -80.2, datetime('now', '-1 minute'), ?)",
      )
      .bind(libre, zonaF2),
    db
      .prepare(
        "INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id) VALUES (?, 1, 25.7, -80.2, datetime('now', '-1 minute'), ?)",
      )
      .bind(ocupado, zonaF2),
  ]);
  // «Ocupado» con un pedido en curso sintético (sin dinero: no hay cobro ni movimientos).
  // Restaurante y dueño temporales (el sitio de pruebas puede no tener ninguno).
  const dueno = `zz-f2d-${sufijo()}`;
  const rest = { id: `zz-f2r-${sufijo()}` };
  await db.batch([
    db
      .prepare(
        "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Prueba F2', 'restaurante', 'x')",
      )
      .bind(dueno, `${dueno}@prueba.invalid`),
    db
      .prepare(
        "INSERT INTO restaurantes (id, dueno_id, nombre, estado) VALUES (?, ?, 'Prueba F2', 'pendiente')",
      )
      .bind(rest.id, dueno),
  ]);
  const pedido = `zz-f2p-${sufijo()}`;
  const loteId = `zz-lote-${sufijo()}`;
  try {
    await db
      .prepare(
        `INSERT INTO pedidos (id, cliente_id, restaurante_id, repartidor_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno,
             propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion)
           VALUES (?, ?, ?, ?, 'en_camino', '[]', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 'basico', 'Diagnóstico')`,
      )
      .bind(pedido, libre, rest.id, ocupado)
      .run();
    // C-LECTURAS-VUELTA-RUTAS: el dinero de las cuentas de la prueba, por su índice (antes, la
    // tabla entera de movimientos dos veces).
    const dineroDe = () =>
      db
        .prepare(
          'SELECT COUNT(*) AS n, COALESCE(SUM(monto), 0) AS s FROM movimientos WHERE usuario_id IN (?, ?, ?)',
        )
        .bind(libre, ocupado, dueno)
        .first<{ n: number; s: number }>();
    const dineroAntes = await dineroDe();
    const muestras = [libre, ocupado].map((id) => ({ c: id, lat: 25.81, lng: -80.13, t: ahora }));
    await esperasDiagnostico.antesDelLote(db);
    const r1 = await aplicarLote(db, { loteId, zona: zonaF2, muestras });
    const r2 = await aplicarLote(db, { loteId, zona: zonaF2, muestras });
    const vieja = await aplicarLote(db, {
      loteId: `${loteId}-v`,
      zona: zonaF2,
      muestras: [{ c: libre, lat: 10, lng: -80, t: ahora - 30_000 }],
    });
    const pos = await db
      .prepare('SELECT usuario_id, lat, geohash FROM repartidores WHERE usuario_id IN (?, ?)')
      .bind(libre, ocupado)
      .all<{ usuario_id: string; lat: number; geohash: string | null }>();
    const p = new Map(pos.results.map((x) => [x.usuario_id, x]));
    casos.push({
      nombre: 'el lote mueve al repartidor libre (con su celda del mapa)',
      ok: r1.loteNuevo && p.get(libre)?.lat === 25.81 && Boolean(p.get(libre)?.geohash),
    });
    casos.push({
      nombre: 'no mueve al repartidor con un pedido en curso',
      ok: !rest || p.get(ocupado)?.lat === 25.7,
      detalle: rest ? '' : 'sin restaurantes en pruebas: no se pudo armar el pedido',
    });
    casos.push({
      nombre: 'el mismo lote otra vez no cambia nada',
      ok: !r2.loteNuevo && r2.aplicadas === 0,
    });
    casos.push({ nombre: 'una muestra más vieja no hace retroceder', ok: vieja.aplicadas === 0 });
    const dineroDespues = await dineroDe();
    casos.push({
      nombre: 'el dinero no se movió',
      ok: dineroAntes?.n === dineroDespues?.n && dineroAntes?.s === dineroDespues?.s,
    });
  } finally {
    await db.batch([
      db.prepare('DELETE FROM pedidos WHERE id = ?').bind(pedido),
      db.prepare('DELETE FROM restaurantes WHERE id = ?').bind(rest.id),
      db.prepare('DELETE FROM lotes_ubicacion WHERE lote_id IN (?, ?)').bind(loteId, `${loteId}-v`),
      db.prepare('DELETE FROM ofertas WHERE repartidor_id IN (?, ?)').bind(libre, ocupado),
      db.prepare('DELETE FROM repartidores WHERE usuario_id IN (?, ?)').bind(libre, ocupado),
      ...borrarRewardsDe(db, [libre, ocupado, dueno]),
      db.prepare('DELETE FROM usuarios WHERE id IN (?, ?, ?)').bind(libre, ocupado, dueno),
    ]);
  }
  return c.json({ prueba: 'F2', ok: casos.every((x) => x.ok), casos });
});

/**
 * M4 y M5 sobre repartidores TEMPORALES del sitio de pruebas (que no tiene repartidores reales):
 * carro con placa, bicicleta, moto sin placa, dos con la misma placa, uno con identidad verificada
 * de verdad y otro «aprobado» sin evidencia. Corre las migraciones dos veces y borra todo al final.
 */
/**
 * LECT-4: acota una sentencia de las migraciones M4/M5 a las cuentas temporales de la prueba
 * («zz-mig-…», por el rango de la clave). Devuelve si la pudo acotar: una sentencia nueva que no
 * reconoce queda sin acotar y la prueba lo dice en rojo.
 */
export function acotarAPrueba(sql: string): { sql: string; acotada: boolean } {
  const rango = (col: string) => `${col} >= 'zz-mig-' AND ${col} < 'zz-mig.'`;
  const reglas: [RegExp, string][] = [
    [/u\.rol = 'repartidor'/g, `+u.rol = 'repartidor' AND ${rango('u.id')}`],
    [
      /WHERE v\.origen = 'migracion' AND v\.estado = 'aprobado'/g,
      `WHERE v.origen = 'migracion' AND v.estado = 'aprobado' AND ${rango('v.conductor_id')}`,
    ],
    [
      /WHERE vehiculo_activo_id IS NULL/g,
      `WHERE vehiculo_activo_id IS NULL AND ${rango('usuario_id')}`,
    ],
  ];
  let nueva = sql;
  for (const [re, por] of reglas) nueva = nueva.replace(re, por);
  return { sql: nueva, acotada: nueva !== sql };
}

diagnostico.post('/interno/diagnostico/migraciones-prueba', async (c) => {
  const db = base(c);
  const k = sufijo();
  const ids = ['carro', 'bici', 'moto', 'dupa', 'dupb', 'nada'].map((x) => `zz-mig-${x}-${k}`);
  const [carro, bici, moto, dupa, dupb] = ids as [string, string, string, string, string];
  const revisor = `zz-mig-admin-${k}`;
  const placaDup = `ZZD${k.slice(0, 5).toUpperCase()}`;
  const casos: Caso[] = [];
  await db.batch([
    ...ids.map((id) =>
      db
        .prepare(
          "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Prueba M', 'repartidor', 'x')",
        )
        .bind(id, `${id}@prueba.invalid`),
    ),
    db
      .prepare(
        "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Soporte Prueba', 'admin', 'x')",
      )
      .bind(revisor, `${revisor}@prueba.invalid`),
    db
      .prepare(
        "INSERT INTO repartidor_datos (usuario_id, vehiculo_tipo, placa) VALUES (?, 'carro', ?)",
      )
      .bind(carro, `ZZC${k.slice(0, 5).toUpperCase()}`),
    db
      .prepare(
        "INSERT INTO repartidor_datos (usuario_id, vehiculo_tipo, placa) VALUES (?, 'bicicleta', '')",
      )
      .bind(bici),
    db
      .prepare(
        "INSERT INTO repartidor_datos (usuario_id, vehiculo_tipo, placa) VALUES (?, 'moto', '')",
      )
      .bind(moto),
    db
      .prepare(
        "INSERT INTO repartidor_datos (usuario_id, vehiculo_tipo, placa) VALUES (?, 'carro', ?)",
      )
      .bind(dupa, placaDup),
    db
      .prepare(
        "INSERT INTO repartidor_datos (usuario_id, vehiculo_tipo, placa) VALUES (?, 'moto', ?)",
      )
      .bind(dupb, placaDup.toLowerCase()),
    db
      .prepare(
        "INSERT INTO kyc (usuario_id, estado, doc_frente, selfie, revisado_en, revisado_por) VALUES (?, 'aprobado', 'kyc/d.jpg', 'kyc/s.jpg', datetime('now'), ?)",
      )
      .bind(carro, revisor),
    db.prepare("INSERT INTO kyc (usuario_id, estado) VALUES (?, 'aprobado')").bind(bici),
  ]);
  try {
    // LECT-4 (14 nov 2026): las migraciones de verdad, acotadas a las cuentas de esta prueba. Sin
    // acotar recorrían TODOS los repartidores del sitio de pruebas dos veces, con sus disparadores
    // por cada habilitación (74.607 filas medidas en una vuelta). La lógica es la misma.
    const acotadas = [...sentencias(MIGRACIONES_FASE1.m4), ...sentencias(MIGRACIONES_FASE1.m5)].map(
      acotarAPrueba,
    );
    casos.push({
      nombre: 'las migraciones se acotaron a las cuentas de la prueba',
      ok: acotadas.every((x) => x.acotada),
      detalle: acotadas
        .filter((x) => !x.acotada)
        .map((x) => x.sql.slice(0, 80))
        .join(' | '),
    });
    for (let vez = 0; vez < 2; vez++) for (const { sql } of acotadas) await db.prepare(sql).run();
    const marcas = ids.map(() => '?').join(',');
    const veh = await db
      .prepare(
        `SELECT conductor_id, estado FROM vehiculos WHERE origen = 'migracion' AND conductor_id IN (${marcas})`,
      )
      .bind(...ids)
      .all<{ conductor_id: string; estado: string }>();
    const v = new Map(veh.results.map((x) => [x.conductor_id, x.estado]));
    casos.push({
      nombre: 'M4 copia 3 vehículos y no copia las placas repetidas',
      ok: veh.results.length === 3 && !v.has(dupa) && !v.has(dupb),
    });
    casos.push({
      nombre: 'carro con placa y bicicleta quedan aprobados; moto sin placa, registrada',
      ok: v.get(carro) === 'aprobado' && v.get(bici) === 'aprobado' && v.get(moto) === 'registrado',
    });
    const hab = await db
      .prepare(
        `SELECT COUNT(*) AS n FROM habilitaciones WHERE servicio_id = 'comida' AND estado = 'aprobada' AND conductor_id IN (${marcas})`,
      )
      .bind(...ids)
      .first<{ n: number }>();
    casos.push({
      nombre: 'M5 habilita Comida a los 6, sin duplicar al repetir',
      ok: Number(hab?.n) === 6,
    });
    const idt = await db
      .prepare(
        `SELECT conductor_id FROM cumplimientos WHERE requisito = 'identidad' AND conductor_id IN (${marcas})`,
      )
      .bind(...ids)
      .all<{ conductor_id: string }>();
    casos.push({
      nombre:
        'identidad solo para quien tiene verificación real (no para el «aprobado» sin evidencia)',
      ok: idt.results.length === 1 && idt.results[0]?.conductor_id === carro,
    });
    const act = await db
      .prepare('SELECT vehiculo_activo_id AS v FROM repartidores WHERE usuario_id = ?')
      .bind(carro)
      .first<{ v: string }>();
    casos.push({ nombre: 'el vehículo copiado queda como activo', ok: act?.v === `mig-${carro}` });
  } finally {
    const marcas = ids.map(() => '?').join(',');
    await db.batch([
      db
        .prepare(
          `UPDATE repartidores SET vehiculo_activo_id = NULL WHERE usuario_id IN (${marcas})`,
        )
        .bind(...ids),
      db
        .prepare(
          `DELETE FROM vehiculo_revisiones WHERE vehiculo_id IN (SELECT id FROM vehiculos WHERE conductor_id IN (${marcas}))`,
        )
        .bind(...ids),
      db.prepare(`DELETE FROM vehiculos WHERE conductor_id IN (${marcas})`).bind(...ids),
      db
        .prepare(`DELETE FROM habilitaciones_historial WHERE conductor_id IN (${marcas})`)
        .bind(...ids),
      db.prepare(`DELETE FROM habilitaciones WHERE conductor_id IN (${marcas})`).bind(...ids),
      db
        .prepare(`DELETE FROM preferencias_servicio WHERE conductor_id IN (${marcas})`)
        .bind(...ids),
      db.prepare(`DELETE FROM cumplimientos WHERE conductor_id IN (${marcas})`).bind(...ids),
      db.prepare(`DELETE FROM kyc WHERE usuario_id IN (${marcas})`).bind(...ids),
      db.prepare(`DELETE FROM repartidor_datos WHERE usuario_id IN (${marcas})`).bind(...ids),
      db.prepare(`DELETE FROM repartidores WHERE usuario_id IN (${marcas})`).bind(...ids),
      ...borrarRewardsDe(db, [...ids, revisor]),
      db.prepare(`DELETE FROM usuarios WHERE id IN (${marcas}, ?)`).bind(...ids, revisor),
    ]);
  }
  return c.json({
    prueba: 'M4/M5 con repartidores temporales',
    ok: casos.every((x) => x.ok),
    casos,
  });
});

/**
 * Prueba EN VIVO del tiempo real (con los Workers desplegados para pruebas). Arma, solo en el
 * sitio de pruebas, dos repartidores y un cliente temporales con sesión de 30 minutos y un pedido
 * en curso sintético; «leer» devuelve posiciones y vueltas del reloj; «borrar» limpia todo.
 */
diagnostico.post('/interno/diagnostico/vivo', async (c) => {
  const { accion, k } = await leerCuerpo(
    c,
    z.object({
      accion: z.enum(['armar', 'leer', 'borrar']),
      k: z.string().regex(/^[a-z0-9]{6,24}$/),
    }),
  );
  const db = base(c);
  const ids = {
    repLibre: `zz-vivo-a-${k}`,
    repPedido: `zz-vivo-b-${k}`,
    cliente: `zz-vivo-c-${k}`,
    dueno: `zz-vivo-d-${k}`,
  };
  const rest = `zz-vivo-r-${k}`;
  const pedido = `zz-vivo-p-${k}`;
  if (accion === 'armar') {
    const tokens = new Map<string, string>();
    const sentenciasArmar = [];
    for (const [rol, id] of Object.entries(ids)) {
      const tipo = rol === 'cliente' ? 'cliente' : rol === 'dueno' ? 'restaurante' : 'repartidor';
      sentenciasArmar.push(
        db
          .prepare(
            "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Prueba en vivo', ?, 'x')",
          )
          .bind(id, `${id}@prueba.invalid`, tipo),
      );
      if (tipo !== 'restaurante') {
        const token = nuevoToken();
        tokens.set(rol, token);
        sentenciasArmar.push(
          db
            .prepare(
              "INSERT INTO sesiones (id, usuario_id, expira_en) VALUES (?, ?, datetime('now', '+30 minutes'))",
            )
            .bind(await sha256(token), id),
        );
      }
    }
    sentenciasArmar.push(
      db
        .prepare(
          "INSERT INTO repartidores (usuario_id, conectado, zona_id) VALUES (?, 1, 'US-FL-MIAMI'), (?, 1, 'US-FL-MIAMI')",
        )
        .bind(ids.repLibre, ids.repPedido),
      db
        .prepare(
          "INSERT INTO restaurantes (id, dueno_id, nombre, estado) VALUES (?, ?, 'Prueba en vivo', 'pendiente')",
        )
        .bind(rest, ids.dueno),
      db
        .prepare(
          `INSERT INTO pedidos (id, cliente_id, restaurante_id, repartidor_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno,
             propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion)
           VALUES (?, ?, ?, ?, 'en_camino', '[]', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 'basico', 'Prueba en vivo')`,
        )
        .bind(pedido, ids.cliente, rest, ids.repPedido),
    );
    await db.batch(sentenciasArmar);
    return c.json({ ids, pedido, tokens: Object.fromEntries(tokens) });
  }
  if (accion === 'leer') {
    const pos = await db
      .prepare(
        'SELECT usuario_id, lat, lng, ubicacion_en FROM repartidores WHERE usuario_id IN (?, ?)',
      )
      .bind(ids.repLibre, ids.repPedido)
      .all();
    // LECT-3: las últimas vueltas del reloj salen de su marca fija (las ociosas no dejan fila).
    const reloj = await vueltasMarcadas(db);
    return c.json({
      posiciones: pos.results,
      reloj: reloj.map((r) => ({ clave: `reloj:${r.ventana}`, origen: `origen:${r.origen}` })),
      // C-RELOJ-PRUEBAS-PAUSA: con el reloj de pruebas en pausa no hay vueltas que comprobar.
      relojEnPausa: relojEnPausa(c.req.url),
    });
  }
  const todos = Object.values(ids);
  const marcas = todos.map(() => '?').join(',');
  await db.batch([
    db.prepare('DELETE FROM pedidos WHERE id = ?').bind(pedido),
    db.prepare('DELETE FROM restaurantes WHERE id = ?').bind(rest),
    db.prepare(`DELETE FROM sesiones WHERE usuario_id IN (${marcas})`).bind(...todos),
    db.prepare(`DELETE FROM repartidores WHERE usuario_id IN (${marcas})`).bind(...todos),
    ...borrarRewardsDe(db, todos),
    db.prepare(`DELETE FROM usuarios WHERE id IN (${marcas})`).bind(...todos),
  ]);
  return c.json({ borrado: true });
});

// =====================================================================================
// Recorrido de Comida y conciliación EN EL SITIO DE PRUEBAS con Stripe en MODO PRUEBA.
// =====================================================================================

/** Consulta a la base del sitio de pruebas (el recorrido la usa como en local). */
diagnostico.post('/interno/diagnostico/sql', async (c) => {
  const { sql } = await leerCuerpo(c, z.object({ sql: z.string().min(1).max(4000) }));
  const r = await base(c).prepare(sql).all();
  return c.json({ results: r.results });
});

/** Paga un pedido con la tarjeta de prueba de Stripe (solo con llaves sk_test_). El aviso real
 * de Stripe llega después al sitio de pruebas y deja el pedido «pagado». */
diagnostico.post('/interno/diagnostico/confirmar-pago', async (c) => {
  const llave = c.env.STRIPE_SECRET_KEY ?? '';
  if (!llave.startsWith('sk_test_'))
    throw new ErrorDatos('Solo con Stripe en modo prueba.', undefined, 409);
  const { pedidoId } = await leerCuerpo(c, z.object({ pedidoId: z.string().min(1).max(64) }));
  const p = await base(c)
    .prepare('SELECT stripe_sesion FROM pedidos WHERE id = ?')
    .bind(pedidoId)
    .first<{ stripe_sesion: string | null }>();
  if (!p?.stripe_sesion?.startsWith('pi_')) throw new ErrorDatos('No encontrado.', undefined, 404);
  const stripe = crearStripe(llave)!;
  const r = await stripe.post<{ status: string; amount_capturable?: number }>(
    `/payment_intents/${p.stripe_sesion}/confirm`,
    {
      payment_method: 'pm_card_visa',
      return_url: c.env.SITIO_URL ?? new URL(c.req.url).origin,
    },
    `diag-confirmar-${pedidoId}`,
  );
  return c.json({ estado: r.status, autorizado: r.amount_capturable ?? 0 });
});

/**
 * C-AUTORIZACION-VENCIDA (16 nov 2026): simula que la autorización de la tarjeta de un pedido venció
 * en Stripe, ANULANDO de verdad su PaymentIntent en Stripe modo prueba (solo sk_test_, solo en el
 * sitio de pruebas, solo si todavía está autorizado sin capturar). Stripe no deja adelantar el reloj
 * de un PaymentIntent suelto, y una retención vencida queda igual: `canceled` y sin nada capturado.
 * Después la entrega intenta capturar, falla y queda «en revisión» como el pedido 407F.
 */
diagnostico.post('/interno/diagnostico/vencer-autorizacion', async (c) => {
  if (entornoDeHost(new URL(c.req.url).host) !== 'pruebas')
    throw new ErrorDatos('No encontrado.', undefined, 404);
  const llave = c.env.STRIPE_SECRET_KEY ?? '';
  if (!llave.startsWith('sk_test_'))
    throw new ErrorDatos('Solo con Stripe en modo prueba.', undefined, 409);
  const { pedidoId } = await leerCuerpo(c, z.object({ pedidoId: z.string().min(1).max(64) }));
  const p = await base(c)
    .prepare(
      'SELECT p.stripe_sesion, c.capturado_en FROM pedidos p LEFT JOIN cobros c ON c.pedido_id = p.id WHERE p.id = ?',
    )
    .bind(pedidoId)
    .first<{ stripe_sesion: string | null; capturado_en: string | null }>();
  if (!p?.stripe_sesion?.startsWith('pi_')) throw new ErrorDatos('No encontrado.', undefined, 404);
  if (p.capturado_en) throw new ErrorDatos('Ese pago ya se capturó.', undefined, 409);
  const stripe = crearStripe(llave)!;
  const antes = await stripe.get<{ status: string }>(`/payment_intents/${p.stripe_sesion}`);
  if (antes.status !== 'requires_capture')
    throw new ErrorDatos(`El pago no está autorizado (${antes.status}).`, undefined, 409);
  const r = await stripe.post<{ id: string; status: string; cancellation_reason?: string | null }>(
    `/payment_intents/${p.stripe_sesion}/cancel`,
    { cancellation_reason: 'abandoned' },
    `diag-vencer-${pedidoId}`,
  );
  return c.json({ pago: r.id, estado: r.status, motivo: r.cancellation_reason ?? null });
});

/** C-PLUS: paga la primera factura de la suscripción con la tarjeta de prueba (solo sk_test_). El
 * aviso real «invoice.paid» llega después y la activa. */
diagnostico.post('/interno/diagnostico/pagar-plus', async (c) => {
  const llave = c.env.STRIPE_SECRET_KEY ?? '';
  if (!llave.startsWith('sk_test_'))
    throw new ErrorDatos('Solo con Stripe en modo prueba.', undefined, 409);
  const { usuarioId } = await leerCuerpo(c, z.object({ usuarioId: z.string().min(1).max(64) }));
  const s = await base(c)
    .prepare('SELECT stripe_suscripcion FROM suscripciones_plus WHERE usuario_id = ?')
    .bind(usuarioId)
    .first<{ stripe_suscripcion: string | null }>();
  if (!s?.stripe_suscripcion?.startsWith('sub_'))
    throw new ErrorDatos('No encontrado.', undefined, 404);
  const stripe = crearStripe(llave)!;
  const sub = await stripe.get<{ latest_invoice: string; customer: string }>(
    `/subscriptions/${s.stripe_suscripcion}`,
  );
  // Stripe exige que la tarjeta sea del cliente de la factura: se asocia la de prueba y se paga.
  const pm = await stripe.post<{ id: string }>(
    '/payment_methods/pm_card_visa/attach',
    { customer: sub.customer },
    `diag-plus-pm-${sub.latest_invoice}`,
  );
  const r = await stripe.post<{ status: string }>(
    `/invoices/${sub.latest_invoice}/pay`,
    { payment_method: pm.id },
    `diag-plus-${sub.latest_invoice}`,
  );
  return c.json({ estado: r.status });
});

/** C-TARJETAS-REGALO: paga una tarjeta de regalo con la tarjeta de prueba (solo sk_test_). */
diagnostico.post('/interno/diagnostico/pagar-tarjeta-regalo', async (c) => {
  const llave = c.env.STRIPE_SECRET_KEY ?? '';
  if (!llave.startsWith('sk_test_'))
    throw new ErrorDatos('Solo con Stripe en modo prueba.', undefined, 409);
  const { tarjetaId } = await leerCuerpo(c, z.object({ tarjetaId: z.string().min(1).max(64) }));
  const t = await base(c)
    .prepare('SELECT stripe_pago FROM tarjetas_regalo WHERE id = ?')
    .bind(tarjetaId)
    .first<{ stripe_pago: string | null }>();
  if (!t?.stripe_pago?.startsWith('pi_')) throw new ErrorDatos('No encontrado.', undefined, 404);
  const r = await crearStripe(llave)!.post<{ status: string }>(
    `/payment_intents/${t.stripe_pago}/confirm`,
    { payment_method: 'pm_card_visa', return_url: c.env.SITIO_URL ?? new URL(c.req.url).origin },
    `diag-regalo-${tarjetaId}`,
  );
  return c.json({ estado: r.status });
});

/** Conciliación de saldos en pruebas: el libro del día cuadra por dentro, y cada cobro, captura y
 * devolución coincide con lo que Stripe (modo prueba) tiene registrado. También los retiros. */
// C-PRESUPUESTO-VUELTA-PRUEBAS: cuántas filas lleva una vuelta de pruebas y cuántas van hoy.
diagnostico.post('/interno/diagnostico/vuelta', async (c) => {
  const { id } = (await c.req.json().catch(() => ({}))) as { id?: string };
  if (!c.env.DB) throw new ErrorDatos('Sin base.', undefined, 503);
  return c.json(await cuentaVuelta(c.env.DB, String(id ?? '')));
});

/**
 * C-COBRO-SEGUNDO-PLANO: en el sitio de pruebas el reloj está en pausa (RELOJ_PRUEBAS_EN_PAUSA), así
 * que un cobro cortado a medias no lo retoma nadie. La pasada lo llama antes de conciliar: corre las
 * MISMAS tareas de dinero del reloj (liquidaciones y cobros de viajes), con Stripe en modo prueba.
 */
diagnostico.post('/interno/diagnostico/rescatar-cobros', async (c) => {
  if (!(c.env.STRIPE_SECRET_KEY ?? '').startsWith('sk_test_'))
    throw new ErrorDatos('Solo con Stripe en modo prueba.', undefined, 409);
  const db = base(c);
  return c.json({
    ok: true,
    liquidaciones: await liquidarPendientes(c.env, db),
    viajes: await cobrarViajesTerminados(c.env, db),
  });
});

diagnostico.post('/interno/diagnostico/conciliacion', async (c) => {
  const llave = c.env.STRIPE_SECRET_KEY ?? '';
  if (!llave.startsWith('sk_test_'))
    throw new ErrorDatos('Solo con Stripe en modo prueba.', undefined, 409);
  const db = base(c);
  const stripe = crearStripe(llave)!;
  const casos: Caso[] = [];
  // NXT-2/NXT-3: con «pedidos» se revisan ESOS (el día del sitio de pruebas pasa de 40 pedidos y
  // los de la corrida podían quedar fuera de la muestra sin que nadie lo notara).
  const { pedidos: elegidos } = await leerCuerpo(
    c,
    z.object({ pedidos: z.array(z.string().min(1).max(64)).max(20).optional() }),
  );
  const hoy = new Date().toISOString().slice(0, 10);
  // C-LECTURAS-CONCILIACION: se concilian los pedidos dados (o, sin ellos, los creados hoy, hasta
  // 100, por el índice de zona y estado), pedido por pedido. Antes se sumaba el día entero en cada
  // llamada (unas 20.000 filas con el volumen del sitio de pruebas) y se escribía y borraba la fila
  // del día en `conciliaciones`. La del día entero la sigue haciendo el reloj, una vez al día.
  const revisados = elegidos?.length
    ? elegidos
    : await pedidosCreadosDesde(db, `${hoy} 00:00:00`, 100);
  const libro = await conciliarPedidos(db, revisados);
  casos.push({
    nombre: `el libro del día cuadra por dentro (restaurantes, repartidores y plataforma; ${libro.pedidos} pedidos)`,
    ok: libro.cuadra,
    detalle: JSON.stringify(libro.detalle),
  });
  const sel = `SELECT p.id, p.stripe_sesion AS pi, p.estado, c.capturado, c.capturado_en, c.cancelado_en,
       (SELECT l.estado FROM liquidaciones l WHERE l.pedido_id = p.id) AS liquidacion,
       (SELECT COALESCE(SUM(dv.monto), 0) FROM devoluciones dv WHERE dv.pedido_id = p.id) AS devuelto,
       (SELECT COUNT(*) FROM devoluciones dv WHERE dv.pedido_id = p.id) AS ndev
         FROM pedidos p JOIN cobros c ON c.pedido_id = p.id`;
  const { results } = await (
    elegidos?.length
      ? db
          .prepare(
            `${sel} WHERE p.stripe_sesion LIKE 'pi_%' AND p.id IN (${elegidos.map(() => '?').join(', ')})`,
          )
          .bind(...elegidos)
      : db
          .prepare(
            `${sel} WHERE p.stripe_sesion LIKE 'pi_%' AND p.id IN (SELECT value FROM json_each(?)) ORDER BY p.creado_en DESC LIMIT 40`,
          )
          .bind(JSON.stringify(revisados))
  ).all<{
    devuelto: number;
    ndev: number;
    id: string;
    pi: string;
    estado: string;
    capturado: number | null;
    capturado_en: string | null;
    cancelado_en: string | null;
    liquidacion: string | null;
  }>();
  const difs: string[] = [];
  for (const f of results) {
    const pi = await stripe.get<{
      status: string;
      amount_received: number;
      latest_charge?: string;
    }>(`/payment_intents/${f.pi}`);
    if (f.capturado_en && (pi.status !== 'succeeded' || pi.amount_received !== Number(f.capturado)))
      difs.push(`${f.id}: base capturó ${f.capturado}, Stripe ${pi.status} ${pi.amount_received}`);
    if (f.cancelado_en && pi.status !== 'canceled')
      difs.push(`${f.id}: base anuló, Stripe ${pi.status}`);
    if (f.estado === 'cancelado' && !f.cancelado_en && f.capturado_en) {
      const rf = await stripe.get<{ data?: { amount: number; status: string }[] }>('/refunds', {
        payment_intent: f.pi,
        limit: 10,
      });
      if (!(rf.data ?? []).some((x) => x.status === 'succeeded' || x.status === 'pending'))
        difs.push(`${f.id}: cancelado y capturado sin reembolso en Stripe`);
    }
    // C-AUTORIZACION-VENCIDA: la entrega que soporte cerró sin cobro (con nota) no espera captura.
    if (f.estado === 'entregado' && !f.capturado_en && f.liquidacion !== 'no_aplica')
      difs.push(`${f.id}: entregado sin captura`);
    // LAN-2x · si se cambió la dirección con la tarjeta retenida, la autorización vieja tiene que
    // estar ANULADA en Stripe (si no, el cliente tiene dos retenciones).
    const { results: reaut } = await db
      .prepare(
        // LAN-2z: «cobro_reautorizado:<vieja>» (uno por autorización reemplazada) y el nombre
        // anterior sin id, de los pedidos de antes del arreglo.
        "SELECT detalle FROM bitacora_pedidos WHERE pedido_id = ? AND (evento = 'cobro_reautorizado' OR evento LIKE 'cobro_reautorizado:%')",
      )
      .bind(f.id)
      .all<{ detalle: string }>();
    for (const r of reaut) {
      const viejo = String(r.detalle).split('>')[0] ?? '';
      if (!viejo.startsWith('pi_')) continue;
      const v = await stripe.get<{ status?: string }>(`/payment_intents/${viejo}`);
      if (v.status !== 'canceled')
        difs.push(`${f.id}: autorización vieja ${viejo} sin anular en Stripe (${v.status ?? '?'})`);
    }
    // LAN-2 · la propina después de entregar es un cobro APARTE: su intento tiene que estar cobrado
    // en Stripe por el monto exacto, y el repartidor tiene que tener abonado ese mismo monto.
    const extra = await db
      .prepare(
        `SELECT px.centavos, px.stripe_pago,
           (SELECT COALESCE(SUM(m.monto), 0) FROM movimientos m WHERE m.referencia = 'propina-extra-' || px.pedido_id) AS abonado
         FROM propinas_extra px WHERE px.pedido_id = ?`,
      )
      .bind(f.id)
      .first<{ centavos: number; stripe_pago: string; abonado: number }>();
    if (extra) {
      const px = await stripe.get<{ status: string; amount_received: number }>(
        `/payment_intents/${extra.stripe_pago}`,
      );
      if (px.status !== 'succeeded' || px.amount_received !== Number(extra.centavos))
        difs.push(
          `${f.id}: propina después de entregar de ${extra.centavos}; Stripe ${px.status} ${px.amount_received}`,
        );
      if (Number(extra.abonado) !== Number(extra.centavos))
        difs.push(
          `${f.id}: propina después de entregar de ${extra.centavos}, abonado al repartidor ${extra.abonado}`,
        );
    }
    // NXT-2x · todo reembolso de un pedido COBRADO tiene que estar explicado, aunque la base no
    // tenga ninguna devolución (una escritura que falló después de reembolsar, uno hecho a mano en
    // Stripe): por su id en `devoluciones.stripe_reembolso` (C-CONTROL-DUAL), por un plato agotado
    // después de cobrar (metadata `motivo: plato_agotado` de este pedido) o por la cancelación de un
    // pedido cancelado. Solo cuentan los que mueven dinero (succeeded o pending).
    if (f.capturado_en) {
      const rf = await stripe.get<{
        data?: { id: string; amount: number; status: string; metadata?: Record<string, string> }[];
      }>('/refunds', { payment_intent: f.pi, limit: 100 });
      const buenos = (rf.data ?? []).filter(
        (x) => x.status === 'succeeded' || x.status === 'pending',
      );
      const { results: devs } = await db
        .prepare('SELECT monto, stripe_reembolso FROM devoluciones WHERE pedido_id = ?')
        .bind(f.id)
        .all<{ monto: number; stripe_reembolso: string | null }>();
      const ids = new Set(devs.map((d) => d.stripe_reembolso).filter(Boolean));
      const porDevolucion = buenos.filter((x) => ids.has(x.id));
      const deEstePedido = (x: (typeof buenos)[number]) => x.metadata?.pedido_id === f.id;
      // C-DEVOLUCIONES-AJUSTE (ETP-2): cada reembolso por plato agotado tiene SU fila en
      // `devoluciones_ajuste`, con el mismo id y el monto exacto; y cada fila, su reembolso.
      const { results: ajustes } = await db
        .prepare('SELECT monto, stripe_reembolso FROM devoluciones_ajuste WHERE pedido_id = ?')
        .bind(f.id)
        .all<{ monto: number; stripe_reembolso: string }>();
      const montoAjuste = new Map(ajustes.map((a) => [a.stripe_reembolso, Number(a.monto)]));
      const agotados = buenos.filter(
        (x) => !ids.has(x.id) && deEstePedido(x) && x.metadata?.motivo === 'plato_agotado',
      );
      for (const x of agotados)
        if (montoAjuste.get(x.id) !== x.amount)
          difs.push(
            `${f.id}: reembolso ${x.id} de ${x.amount} por plato agotado; la base tiene ${montoAjuste.get(x.id) ?? 'ninguna fila'}`,
          );
      for (const a of ajustes)
        if (!agotados.some((x) => x.id === a.stripe_reembolso))
          difs.push(
            `${f.id}: devolución por plato agotado ${a.stripe_reembolso} de ${a.monto} sin su reembolso en Stripe`,
          );
      const sinExplicar = buenos.filter(
        (x) =>
          !ids.has(x.id) &&
          !(deEstePedido(x) && x.metadata?.motivo === 'plato_agotado') &&
          !(
            f.estado === 'cancelado' &&
            deEstePedido(x) &&
            !x.metadata?.motivo &&
            !x.metadata?.devolucion
          ),
      );
      for (const x of sinExplicar)
        difs.push(`${f.id}: reembolso ${x.id} de ${x.amount} en Stripe sin explicar en la base`);
      // Cada fila de `devoluciones` es UN reembolso por el monto exacto; ni uno de más ni de menos.
      const suma = porDevolucion.reduce((a, x) => a + x.amount, 0);
      if (porDevolucion.length !== devs.length || suma !== Number(f.devuelto))
        difs.push(
          `${f.id}: base devolvió ${f.devuelto} en ${devs.length}, Stripe ${suma} en ${porDevolucion.length} reembolsos`,
        );
    }
  }
  if (elegidos?.length && results.length !== elegidos.length)
    difs.push(`de ${elegidos.length} pedidos pedidos se encontraron ${results.length} con cobro`);
  casos.push({
    nombre: `cada cobro de hoy coincide con Stripe (${results.length} pedidos)`,
    ok: difs.length === 0,
    detalle: difs.join(' | '),
  });
  const retiros = await conciliarRetiros(db, stripe);
  casos.push({
    nombre: 'los retiros cuadran con las transferencias de Stripe',
    ok: retiros.cuadra,
    detalle: JSON.stringify(retiros).slice(0, 300),
  });
  return c.json({ prueba: 'CONCILIACION', ok: casos.every((x) => x.ok), casos });
});

// ---------------------------------------------------------------- Fase 3 (exclusividad)
// Concurrencia REAL contra la base D1 del sitio de pruebas: el script de GitHub manda las
// aceptaciones en paralelo (peticiones distintas al worker). Las operaciones de prueba usan el
// servicio Comida (el único implementado): Moto y Carro NO se encienden ni en pruebas.

const ID_F3 = /^zz-f3[a-z]-[a-z0-9]{6,24}$/;

diagnostico.post('/interno/diagnostico/f3/preparar', async (c) => {
  const db = base(c);
  const { conductores } = await leerCuerpo(
    c,
    z.object({ conductores: z.number().int().min(2).max(30) }),
  );
  const s = sufijo();
  const cliente = `zz-f3c-${s}`;
  const dueno = `zz-f3d-${s}`;
  const rest = `zz-f3r-${s}`;
  const usuario = (id: string, rol: string) =>
    db
      .prepare(
        "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Prueba F3', ?, 'x')",
      )
      .bind(id, `${id}@prueba.invalid`, rol);
  await db.batch([
    usuario(cliente, 'cliente'),
    usuario(dueno, 'restaurante'),
    db
      .prepare(
        "INSERT INTO restaurantes (id, dueno_id, nombre, lat, lng, zona_id) VALUES (?, ?, 'Prueba F3', 25.7, -80.2, 'US-FL-MIAMI')",
      )
      .bind(rest, dueno),
  ]);
  const lista: { id: string; vehiculo: string }[] = [];
  for (let i = 0; i < conductores; i++) {
    const id = `zz-f3k-${s}${i}`;
    const veh = `zz-f3v-${s}${i}`;
    await db.batch([
      usuario(id, 'repartidor'),
      db
        .prepare(
          "INSERT INTO vehiculos (id, conductor_id, tipo, placa, placa_estado, anio, estado) VALUES (?, ?, 'moto', ?, 'ZZ', 2022, 'aprobado')",
        )
        .bind(veh, id, `ZZ${s}${i}`.slice(0, 20)),
      ...['registro', 'seguro'].map((t) =>
        db
          .prepare(
            "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, vence_en) VALUES (?, ?, ?, 'zz', 'aprobado', datetime('now', '+1 day'))",
          )
          .bind(`zz-f3o-${s}${i}${t}`, veh, t),
      ),
      // Sin ubicación reciente: el reparto real de Comida no los ve (no les ofrece nada).
      db
        .prepare(
          "INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id, vehiculo_activo_id) VALUES (?, 1, 25.7, -80.2, datetime('now', '-1 hour'), 'US-FL-MIAMI', ?)",
        )
        .bind(id, veh),
      db
        .prepare(
          "INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_en) VALUES (?, 'comida', 'aprobada', datetime('now'))",
        )
        .bind(id),
      db
        .prepare(
          "INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES (?, 'comida', 1)",
        )
        .bind(id),
    ]);
    lista.push({ id, vehiculo: veh });
  }
  let nOp = 0;
  const operacion = async () => {
    const op = `zz-f3p-${s}${nOp++}`;
    await db.batch([
      db
        .prepare(
          "INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general) VALUES (?, 'comida', 'pedido_comercio', ?, 'US-FL-MIAMI', 'buscando')",
        )
        .bind(op, cliente),
      db
        .prepare(
          "INSERT INTO viajes (operacion_id, estado, ultimo_actor, ultima_clave, origen_lat, origen_lng, origen_direccion, destino_lat, destino_lng, destino_direccion, pin_recogida) VALUES (?, 'buscando', 'sistema', ?, 25.7, -80.2, 'Origen F3', 25.71, -80.21, 'Destino F3', '1234')",
        )
        .bind(op, `alta:${op}`),
    ]);
    return op;
  };
  const carrera = await operacion();
  const dobleA = await operacion();
  const dobleB = await operacion();
  const pedido = `zz-f3q-${s}`;
  await db
    .prepare(
      `INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion, lat, lng, aceptado_en, pagado_en)
       VALUES (?, ?, ?, 'aceptado', '[]', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 'basico', 'Prueba F3', 25.7, -80.2, datetime('now'), datetime('now'))`,
    )
    .bind(pedido, cliente, rest)
    .run();
  // Ofertas: la carrera a TODOS; las dos operaciones del «doble» solo al primero.
  const ofertas = [
    ...lista.map((k) => [carrera, k] as const),
    [dobleA, lista[0]!] as const,
    [dobleB, lista[0]!] as const,
  ];
  await db.batch(
    ofertas.map(([op, k]) =>
      db
        .prepare(
          "INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, expira_en) VALUES (?, ?, ?, 'ofrecida', datetime('now', '+5 minutes'))",
        )
        .bind(op, k.id, k.vehiculo),
    ),
  );
  return c.json({ sufijo: s, conductores: lista, carrera, dobleA, dobleB, pedido });
});

diagnostico.post('/interno/diagnostico/f3/aceptar', async (c) => {
  const a = await leerCuerpo(
    c,
    z.object({
      operacion: z.string().regex(ID_F3),
      conductor: z.string().regex(ID_F3),
      vehiculo: z.string().regex(ID_F3),
      clave: z.string().min(1).max(80),
    }),
  );
  // C-AVISOS-VIAJE: sin aviso — operaciones temporales del diagnóstico (zz-f3), sin pasajero real.
  const r = await aceptarOperacion(base(c), {
    operacionId: a.operacion,
    conductorId: a.conductor,
    vehiculoId: a.vehiculo,
    clave: `f3:${a.clave}`,
  });
  return c.json(r);
});

diagnostico.post('/interno/diagnostico/f3/comida', async (c) => {
  const a = await leerCuerpo(
    c,
    z.object({ pedido: z.string().regex(ID_F3), conductor: z.string().regex(ID_F3) }),
  );
  try {
    const r = await tomarPedidoComida(base(c), a.pedido, a.conductor, 0);
    return c.json({ tomado: Boolean(r.meta.changes) });
  } catch (e) {
    return c.json({ tomado: false, rechazo: String(e).slice(0, 120) });
  }
});

/** Revisa el resultado, prueba soltar y reintentos, y BORRA todo lo temporal. */
diagnostico.post('/interno/diagnostico/f3/cerrar', async (c) => {
  const db = base(c);
  const { sufijo: s } = await leerCuerpo(
    c,
    z.object({ sufijo: z.string().regex(/^[a-z0-9]{6,24}$/) }),
  );
  const casos: Caso[] = [];
  const like = `zz-f3_-${s}%`;
  const asign = await db
    .prepare(
      `SELECT operacion_id, conductor_id FROM asignaciones_operacion WHERE operacion_id >= 'zz-f3' AND operacion_id < 'zz-f4' AND operacion_id LIKE ? AND fin IS NULL`,
    )
    .bind(like)
    .all<{ operacion_id: string; conductor_id: string }>();
  const porConductor = new Map<string, number>();
  for (const a of asign.results)
    porConductor.set(a.conductor_id, (porConductor.get(a.conductor_id) ?? 0) + 1);
  const comida = await db
    .prepare('SELECT repartidor_id FROM pedidos WHERE id = ?')
    .bind(`zz-f3q-${s}`)
    .first<{ repartidor_id: string | null }>();
  if (comida?.repartidor_id)
    porConductor.set(comida.repartidor_id, (porConductor.get(comida.repartidor_id) ?? 0) + 1);
  casos.push({
    nombre: 'ningún conductor terminó con dos cosas a la vez (viajes y comida)',
    ok: [...porConductor.values()].every((n) => n === 1),
    detalle: JSON.stringify([...porConductor]),
  });
  const inc = await db
    .prepare('SELECT problema, referencia FROM inconsistencias_operaciones')
    .all<{ problema: string; referencia: string }>();
  casos.push({
    nombre: 'la vista de inconsistencias está en cero en toda la base de pruebas',
    ok: inc.results.length === 0,
    detalle: JSON.stringify(inc.results.slice(0, 5)),
  });
  // Soltar y volver a buscar, en el motor real.
  const una = asign.results[0];
  if (una) {
    // C-AVISOS-VIAJE: sin aviso — operación temporal del diagnóstico, sin pasajero real.
    const libre = await liberarViaje(db, {
      operacionId: una.operacion_id,
      conductorId: una.conductor_id,
      motivo: 'diagnóstico',
      clave: `f3-libera-${s}`,
    });
    const op = await db
      .prepare('SELECT estado_general, conductor_id FROM operaciones WHERE id = ?')
      .bind(una.operacion_id)
      .first<{ estado_general: string; conductor_id: string | null }>();
    const ocup = await db
      .prepare('SELECT 1 FROM conductor_ocupacion WHERE conductor_id = ?')
      .bind(una.conductor_id)
      .first();
    casos.push({
      nombre: 'soltar el viaje lo devuelve a «buscando» y libera al conductor (motor real)',
      ok: libre && op?.estado_general === 'buscando' && !op.conductor_id && !ocup,
    });
  }
  // Limpieza completa de lo temporal (en orden, por las llaves foráneas).
  const ids = await db
    .prepare(
      "SELECT id FROM usuarios WHERE id >= 'zz-f3' AND id < 'zz-f4' AND id LIKE ? AND id LIKE 'zz-f3%'",
    )
    .bind(like)
    .all<{ id: string }>();
  const usuarios = ids.results.map((r) => r.id);
  const marcas = usuarios.map(() => '?').join(',') || "''";
  await db.batch([
    db
      .prepare(
        `DELETE FROM ofertas_operacion WHERE operacion_id >= 'zz-f3' AND operacion_id < 'zz-f4' AND operacion_id LIKE ?`,
      )
      .bind(like),
    db
      .prepare(
        `DELETE FROM eventos_operacion WHERE operacion_id >= 'zz-f3' AND operacion_id < 'zz-f4' AND operacion_id LIKE ?`,
      )
      .bind(like),
    db
      .prepare(
        `DELETE FROM asignaciones_operacion WHERE operacion_id >= 'zz-f3' AND operacion_id < 'zz-f4' AND operacion_id LIKE ?`,
      )
      .bind(like),
    db
      .prepare(`DELETE FROM conductor_ocupacion WHERE conductor_id IN (${marcas})`)
      .bind(...usuarios),
    // C-PIN-MATA-MAPA: el inicio real del viaje cuelga de la operación.
    db
      .prepare(
        `DELETE FROM inicios_viaje WHERE operacion_id >= 'zz-f3' AND operacion_id < 'zz-f4' AND operacion_id LIKE ?`,
      )
      .bind(like),
    // C-LLEGUE-LEJOS: dónde tocó «Llegué» también cuelga de la operación.
    db
      .prepare(
        `DELETE FROM llegadas_viaje WHERE operacion_id >= 'zz-f3' AND operacion_id < 'zz-f4' AND operacion_id LIKE ?`,
      )
      .bind(like),
    db
      .prepare(
        `DELETE FROM viajes WHERE operacion_id >= 'zz-f3' AND operacion_id < 'zz-f4' AND operacion_id LIKE ?`,
      )
      .bind(like),
    db
      .prepare(`DELETE FROM operaciones WHERE id >= 'zz-f3' AND id < 'zz-f4' AND id LIKE ?`)
      .bind(like),
    db
      .prepare(
        `DELETE FROM ofertas WHERE pedido_id >= 'zz-f3' AND pedido_id < 'zz-f4' AND pedido_id LIKE ?`,
      )
      .bind(like),
    db
      .prepare(
        `DELETE FROM historial_estados WHERE pedido_id >= 'zz-f3' AND pedido_id < 'zz-f4' AND pedido_id LIKE ?`,
      )
      .bind(like),
    db
      .prepare(
        `DELETE FROM bitacora_pedidos WHERE pedido_id >= 'zz-f3' AND pedido_id < 'zz-f4' AND pedido_id LIKE ?`,
      )
      .bind(like),
    db.prepare(`DELETE FROM pedidos WHERE id >= 'zz-f3' AND id < 'zz-f4' AND id LIKE ?`).bind(like),
    db.prepare(`DELETE FROM ofertas WHERE repartidor_id IN (${marcas})`).bind(...usuarios),
    db
      .prepare(`UPDATE repartidores SET vehiculo_activo_id = NULL WHERE usuario_id IN (${marcas})`)
      .bind(...usuarios),
    db
      .prepare(
        `DELETE FROM vehiculo_documentos WHERE vehiculo_id >= 'zz-f3' AND vehiculo_id < 'zz-f4' AND vehiculo_id LIKE ?`,
      )
      .bind(like),
    db
      .prepare(
        `DELETE FROM vehiculo_revisiones WHERE vehiculo_id >= 'zz-f3' AND vehiculo_id < 'zz-f4' AND vehiculo_id LIKE ?`,
      )
      .bind(like),
    db
      .prepare(`DELETE FROM vehiculos WHERE id >= 'zz-f3' AND id < 'zz-f4' AND id LIKE ?`)
      .bind(like),
    db
      .prepare(`DELETE FROM habilitaciones_historial WHERE conductor_id IN (${marcas})`)
      .bind(...usuarios),
    db.prepare(`DELETE FROM habilitaciones WHERE conductor_id IN (${marcas})`).bind(...usuarios),
    db
      .prepare(`DELETE FROM preferencias_servicio WHERE conductor_id IN (${marcas})`)
      .bind(...usuarios),
    db.prepare(`DELETE FROM repartidores WHERE usuario_id IN (${marcas})`).bind(...usuarios),
    db
      .prepare(`DELETE FROM restaurantes WHERE id >= 'zz-f3' AND id < 'zz-f4' AND id LIKE ?`)
      .bind(like),
    ...borrarRewardsDe(db, usuarios),
    db.prepare(`DELETE FROM usuarios WHERE id IN (${marcas})`).bind(...usuarios),
  ]);
  const resto = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM usuarios WHERE id >= 'zz-f3' AND id < 'zz-f4' AND id LIKE ?1) + (SELECT COUNT(*) FROM operaciones WHERE id >= 'zz-f3' AND id < 'zz-f4' AND id LIKE ?1) + (SELECT COUNT(*) FROM pedidos WHERE id >= 'zz-f3' AND id < 'zz-f4' AND id LIKE ?1) AS n`,
    )
    .bind(like)
    .first<{ n: number }>();
  casos.push({ nombre: 'la limpieza no dejó nada temporal', ok: Number(resto?.n) === 0 });
  return c.json({ prueba: 'F3', ok: casos.every((x) => x.ok), casos });
});

// ---------------------------------------------------------------- reloj seguro (C-RELOJ-AISLADO)
// Contra la base D1 REAL del sitio de pruebas y Stripe en MODO PRUEBA. Las vueltas de prueba usan
// el nombre «reloj-diag» (la salud solo mira «reloj») y todo lo temporal lleva «zz-» y se borra.

diagnostico.post('/interno/diagnostico/reloj', async (c) => {
  const db = base(c);
  const llave = c.env.STRIPE_SECRET_KEY ?? '';
  if (!llave.startsWith('sk_test_'))
    throw new ErrorDatos('Solo con Stripe en modo prueba.', undefined, 409);
  const stripe = crearStripe(llave)!;
  const s = sufijo();
  const casos: Caso[] = [];
  const tabla = `zz_reloj_${s}`;
  const cliente = `zz-rel-c-${s}`;
  const dueno = `zz-rel-d-${s}`;
  const rest = `zz-rel-r-${s}`;
  const pedido = `zz-rel-p-${s}`;
  const base0 = Date.UTC(2020, 0, 1) + Math.floor(Math.random() * 1e6) * 60_000;
  const ventana = (n: number) => new Date(base0 + n * 60_000).toISOString().slice(0, 16);
  const vuelta = (n: number, tareas: TareaReloj[], origen: 'github' | 'externo' = 'externo') =>
    correrRelojUnaVez(c.env, db, ventana(n), origen, { tareas, tarea: 'reloj-diag' });
  const espera = (ms: number) => esperasDiagnostico.espera(ms);
  // LECT-3: la marca de las vueltas de diagnóstico empieza vacía (sus ventanas son de 2020).
  await db.prepare('DELETE FROM config WHERE clave = ?').bind(claveMarca('reloj-diag')).run();
  await db.exec(`CREATE TABLE ${tabla} (nombre TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0)`);
  const cuenta = (nombre: string, ms = 0): TareaReloj => ({
    nombre,
    critica: false,
    correr: async (_e, d) => {
      if (ms) await espera(ms);
      await d
        .prepare(
          `INSERT INTO ${tabla} (nombre, n) VALUES (?, 1) ON CONFLICT(nombre) DO UPDATE SET n = n + 1`,
        )
        .bind(nombre)
        .run();
    },
  });
  const leer = async (nombre: string) =>
    Number(
      (
        await db
          .prepare(`SELECT n FROM ${tabla} WHERE nombre = ?`)
          .bind(nombre)
          .first<{ n: number }>()
      )?.n ?? 0,
    );
  let pi: string | undefined;
  try {
    // 1. GitHub y Cloudflare en el mismo minuto.
    const [a, b] = await Promise.all([
      vuelta(1, [cuenta('mismo', 300)], 'github'),
      vuelta(1, [cuenta('mismo', 300)], 'externo'),
    ]);
    casos.push({
      nombre: 'GitHub y Cloudflare en el mismo minuto: una sola vuelta',
      ok: [a, b].filter((x) => 'yaHecho' in x).length === 1 && (await leer('mismo')) === 1,
    });
    // 2. Una vuelta lenta (más de lo normal) se cruza con la del minuto siguiente; el «dinero» se
    //    decide con una sentencia condicionada, como en las tareas reales.
    await db.prepare(`INSERT INTO ${tabla} (nombre, n) VALUES ('cobro', 0)`).run();
    let movidos = 0;
    const dinero = (ms: number): TareaReloj => ({
      nombre: 'dinero',
      critica: true,
      correr: async (_e, d) => {
        if (ms) await espera(ms);
        const r = await d
          .prepare(`UPDATE ${tabla} SET n = 1 WHERE nombre = 'cobro' AND n = 0`)
          .run();
        if (r.meta.changes) movidos++;
      },
    });
    const [lenta, siguiente] = await Promise.all([
      vuelta(2, [dinero(3000)]),
      vuelta(3, [dinero(0)]),
    ]);
    casos.push({
      nombre:
        'vueltas cruzadas (una lenta y la siguiente): las dos corren y el dinero se mueve una vez',
      ok: !('yaHecho' in lenta) && !('yaHecho' in siguiente) && movidos === 1,
      detalle: `movidos=${movidos}`,
    });
    // 3. Una tarea que falla a mitad: las demás corren y todo queda registrado.
    const fallona: TareaReloj = {
      nombre: 'falla',
      critica: true,
      correr: async () => {
        throw new Error('falla de prueba');
      },
    };
    const r3 = await vuelta(4, [cuenta('antes'), fallona, cuenta('despues')]);
    const filas = await db
      .prepare('SELECT tarea, ok FROM reloj_tareas WHERE clave = ? ORDER BY tarea')
      .bind(`reloj-diag:${ventana(4)}`)
      .all<{ tarea: string; ok: number }>();
    casos.push({
      nombre: 'una tarea que falla no frena a las demás y cada resultado queda guardado',
      ok:
        (await leer('antes')) === 1 &&
        (await leer('despues')) === 1 &&
        'fallidas' in r3 &&
        JSON.stringify(r3.fallidas) === '["falla"]' &&
        filas.results.length === 1 && // C-RELOJ-SOLO-FALLAS: solo se guarda la que falló
        filas.results.some((f) => f.tarea === 'falla' && f.ok === 0),
    });
    // 4. Respuesta perdida: el reloj reintenta la MISMA ventana y no se repite nada.
    const repetida = await vuelta(4, [cuenta('antes'), fallona, cuenta('despues')]);
    casos.push({
      nombre: 'reintento tras una respuesta perdida: «ya hecho», nada se repite',
      ok: 'yaHecho' in repetida && (await leer('antes')) === 1,
    });
    // 5. El Manager REAL sobre un pedido con un pago REAL de modo prueba, con dos vueltas cruzadas
    //    y un reintento: un solo pedido cancelado, una sola anulación, ninguna devolución.
    const intento = await stripe.post<{ id: string; status: string }>(
      '/payment_intents',
      {
        amount: 500,
        currency: 'usd',
        capture_method: 'manual',
        payment_method: 'pm_card_visa',
        confirm: 'true',
        'automatic_payment_methods[enabled]': 'true',
        'automatic_payment_methods[allow_redirects]': 'never',
        'metadata[pedido_id]': pedido,
      },
      `diag-reloj-${s}`,
    );
    pi = intento.id;
    const usuario = (id: string, rol: string) =>
      db
        .prepare(
          "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Prueba reloj', ?, 'x')",
        )
        .bind(id, `${id}@prueba.invalid`, rol);
    await db.batch([
      usuario(cliente, 'cliente'),
      usuario(dueno, 'restaurante'),
      db
        .prepare(
          "INSERT INTO restaurantes (id, dueno_id, nombre, estado) VALUES (?, ?, 'Prueba reloj', 'pendiente')",
        )
        .bind(rest, dueno),
      db
        .prepare(
          `INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion, stripe_pago, pagado_en)
           VALUES (?, ?, ?, 'pagado', '[]', 500, 0, 0, 0, 0, 500, 0, 0, 0, 0, 0, 'basico', 'Prueba reloj', ?, datetime('now', '-30 minutes'))`,
        )
        .bind(pedido, cliente, rest, pi),
      db.prepare('INSERT INTO cobros (pedido_id) VALUES (?)').bind(pedido),
    ]);
    const manager: TareaReloj = {
      nombre: 'manager',
      critica: true,
      correr: (env, d) => vigilarPedidos(env, d, pedido),
    };
    await Promise.all([vuelta(5, [manager]), vuelta(6, [manager])]);
    await vuelta(7, [manager]);
    const ped = await db
      .prepare(
        "SELECT p.estado, c.cancelado_en, (SELECT COUNT(*) FROM historial_estados h WHERE h.pedido_id = p.id AND h.estado = 'cancelado') AS cancelados FROM pedidos p JOIN cobros c ON c.pedido_id = p.id WHERE p.id = ?",
      )
      .bind(pedido)
      .first<{ estado: string; cancelado_en: string | null; cancelados: number }>();
    const enStripe = await stripe.get<{ status: string }>(`/payment_intents/${pi}`);
    const devoluciones = await stripe.get<{ data: unknown[] }>('/refunds', { payment_intent: pi });
    casos.push({
      nombre:
        'Manager real con dos vueltas cruzadas y un reintento: un pedido cancelado, anulado en Stripe, sin devoluciones',
      ok:
        ped?.estado === 'cancelado' &&
        Boolean(ped.cancelado_en) &&
        Number(ped.cancelados) === 1 &&
        enStripe.status === 'canceled' &&
        devoluciones.data.length === 0,
      detalle: JSON.stringify({
        ped,
        stripe: enStripe.status,
        devoluciones: devoluciones.data.length,
      }),
    });
  } finally {
    const like = `%${s}%`;
    await db
      .batch([
        db.prepare('DELETE FROM historial_estados WHERE pedido_id = ?').bind(pedido),
        db.prepare('DELETE FROM bitacora_pedidos WHERE pedido_id = ?').bind(pedido),
        db.prepare('DELETE FROM avisos_pedido WHERE pedido_id = ?').bind(pedido),
        db.prepare('DELETE FROM cobros WHERE pedido_id = ?').bind(pedido),
        db.prepare('DELETE FROM pedidos WHERE id = ?').bind(pedido),
        db.prepare('DELETE FROM restaurantes WHERE id = ?').bind(rest),
        ...borrarRewardsDe(db, [cliente, dueno]),
        ...borrarRewardsDe(db, [cliente, dueno]),
        db.prepare('DELETE FROM usuarios WHERE id IN (?, ?)').bind(cliente, dueno),
        db.prepare(
          "DELETE FROM reloj_tareas WHERE clave LIKE 'reloj-diag:%' AND clave IN (SELECT clave FROM tareas_programadas WHERE tarea = 'reloj-diag' AND empezada_en > datetime('now', '-1 hour'))",
        ),
        db.prepare("DELETE FROM tareas_programadas WHERE tarea = 'reloj-diag'"),
        db.prepare('DELETE FROM config WHERE clave = ?').bind(claveMarca('reloj-diag')),
      ])
      .catch((e: unknown) => console.error('diagnóstico reloj: limpieza', e, like));
    await db.exec(`DROP TABLE IF EXISTS ${tabla}`).catch(() => undefined);
  }
  const resto = await db
    .prepare(
      'SELECT (SELECT COUNT(*) FROM pedidos WHERE id = ?) + (SELECT COUNT(*) FROM usuarios WHERE id IN (?, ?)) AS n',
    )
    .bind(pedido, cliente, dueno)
    .first<{ n: number }>();
  casos.push({ nombre: 'la limpieza no dejó nada temporal', ok: Number(resto?.n) === 0 });
  return c.json({ prueba: 'RELOJ', ok: casos.every((x) => x.ok), casos, pi: pi ?? null });
});

/**
 * S12 (16 oct 2026, C-FALLOS-CRITICOS 2): cancelar con el pago AUTORIZADO, contra Stripe en MODO
 * PRUEBA de verdad. Comprueba lo que el código da por sentado: que lo guardado en stripe_sesion es
 * el PaymentIntent (pi_…) con captura manual; que cancelarlo lo deja «canceled» en Stripe; que una
 * segunda cancelación la rechaza Stripe y la verificación la reconoce; y que la misma clave de
 * idempotencia no cancela dos veces. Con llaves reales se niega. Limpia todo lo que crea.
 */
diagnostico.post('/interno/diagnostico/s12', async (c) => {
  const llave = c.env.STRIPE_SECRET_KEY ?? '';
  if (!llave.startsWith('sk_test_'))
    return c.json({
      prueba: 'S12',
      ok: false,
      omitido: 'el sitio de pruebas no tiene llaves de Stripe de modo prueba',
    });
  const stripe = crearStripe(llave)!;
  const db = base(c);
  const corrida = sufijo();
  const cliente = `zz-s12c-${corrida}`;
  const dueno = `zz-s12d-${corrida}`;
  const rest = `zz-s12r-${corrida}`;
  const pedido = `zz-s12p-${corrida}`;
  const casos: Caso[] = [];
  let pi = '';
  try {
    // 1. Un PaymentIntent como el que crea /datos/pedidos: captura manual, tarjeta de prueba.
    const intento = await stripe.post<{ id: string; status: string }>(
      '/payment_intents',
      {
        amount: 1234,
        currency: 'usd',
        capture_method: 'manual',
        payment_method: 'pm_card_visa',
        confirm: true,
        automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
        metadata: { pedido_id: pedido, prueba: 's12' },
      },
      `s12-pi-${corrida}`,
    );
    pi = intento.id;
    casos.push({
      nombre: 'el PaymentIntent queda autorizado (requires_capture) con id pi_…',
      ok: intento.status === 'requires_capture' && pi.startsWith('pi_'),
      detalle: `${pi} ${intento.status}`,
    });
    // 2. El pedido como queda antes del aviso: pago_pendiente y SOLO stripe_sesion con ese id.
    await db.batch([
      db
        .prepare(
          "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Prueba S12', 'cliente', 'x')",
        )
        .bind(cliente, `${cliente}@prueba.invalid`),
      db
        .prepare(
          "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Prueba S12', 'restaurante', 'x')",
        )
        .bind(dueno, `${dueno}@prueba.invalid`),
      db
        .prepare(
          "INSERT INTO restaurantes (id, dueno_id, nombre, estado) VALUES (?, ?, 'Prueba S12', 'pendiente')",
        )
        .bind(rest, dueno),
      db
        .prepare(
          `INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion, lat, lng, stripe_sesion)
           VALUES (?, ?, ?, 'pago_pendiente', '[]', 1234, 0, 0, 0, 0, 1234, 0, 0, 0, 0, 0, 'basico', 'Prueba S12', 25.7, -80.2, ?)`,
        )
        .bind(pedido, cliente, rest, pi),
    ]);
    // 3. Cancelar ANTES del aviso: el código real, contra Stripe real.
    // C-AVISOS-COMIDA: sin aviso — es la prueba de diagnóstico de Stripe, sin personas reales.
    const cancelado = await cancelarConReembolso(c.env, db, pedido, {
      desde: ['pago_pendiente', 'pagado'],
      actorId: cliente,
      clienteId: cliente,
    });
    const fila = await db
      .prepare('SELECT estado FROM pedidos WHERE id = ?')
      .bind(pedido)
      .first<{ estado: string }>();
    const enStripe = await stripe.get<{ status: string }>(`/payment_intents/${pi}`);
    casos.push({
      nombre:
        'cancelar en pago_pendiente deja el pedido cancelado y el PaymentIntent «canceled» en Stripe',
      ok: cancelado && fila?.estado === 'cancelado' && enStripe.status === 'canceled',
      detalle: `${String(cancelado)} ${fila?.estado} ${enStripe.status}`,
    });
    // 4. Misma clave de idempotencia: Stripe devuelve la misma respuesta, no una segunda acción.
    let mismaClave = false;
    try {
      const r = await stripe.post<{ id: string; status: string }>(
        `/payment_intents/${pi}/cancel`,
        {},
        `anular-${pedido}`,
      );
      mismaClave = r.id === pi && r.status === 'canceled';
    } catch (e) {
      casos.push({ nombre: 'misma clave: Stripe respondió error', ok: false, detalle: String(e) });
    }
    casos.push({
      nombre: 'la misma clave de idempotencia no es una segunda cancelación',
      ok: mismaClave,
    });
    // 5. Cancelar otra vez SIN clave: Stripe lo rechaza; la verificación (GET) lo reconoce.
    let rechazo = '';
    try {
      await stripe.post(`/payment_intents/${pi}/cancel`, {});
    } catch (e) {
      rechazo = String((e as Error).message ?? e);
    }
    const verificado = await stripe.get<{ status: string }>(`/payment_intents/${pi}`);
    casos.push({
      nombre: 'una segunda cancelación la rechaza Stripe y la verificación la confirma como hecha',
      ok: rechazo.length > 0 && verificado.status === 'canceled',
      detalle: rechazo.slice(0, 80),
    });
    // 6. El pedido ya cancelado no se vuelve a tocar.
    // C-AVISOS-COMIDA: sin aviso — misma prueba de diagnóstico.
    const otraVez = await cancelarConReembolso(c.env, db, pedido, {
      desde: ['pago_pendiente', 'pagado'],
      actorId: cliente,
      clienteId: cliente,
    });
    casos.push({ nombre: 'cancelar un pedido ya cancelado no hace nada', ok: otraVez === false });
    return c.json({ prueba: 'S12', ok: casos.every((x) => x.ok), casos, pi });
  } catch (e) {
    casos.push({ nombre: 'error inesperado', ok: false, detalle: String(e) });
    return c.json({ prueba: 'S12', ok: false, casos, pi });
  } finally {
    await db.batch([
      db.prepare('DELETE FROM bitacora_pedidos WHERE pedido_id = ?').bind(pedido),
      db.prepare('DELETE FROM historial_estados WHERE pedido_id = ?').bind(pedido),
      db.prepare('DELETE FROM cobros WHERE pedido_id = ?').bind(pedido),
      db.prepare('DELETE FROM pedidos WHERE id = ?').bind(pedido),
      db.prepare('DELETE FROM restaurantes WHERE id = ?').bind(rest),
      ...borrarRewardsDe(db, [cliente, dueno]),
      db.prepare('DELETE FROM usuarios WHERE id IN (?, ?)').bind(cliente, dueno),
    ]);
  }
});

/**
 * L1 (16 oct 2026, C-COBRO-AL-ENTREGAR): el cobro al entregar contra Stripe en MODO PRUEBA de
 * verdad. Dos barreras: llaves sk_test_ y el dominio del sitio de pruebas; si no, se niega.
 * Usa el código real (sentenciaLiquidacion, liquidar, liquidarPendientes, saldoRetirable) sobre
 * pedidos propios zz-l1-…, y lo borra todo al terminar. Ningún correo al equipo (ADMIN_CORREOS vacío).
 */
diagnostico.post('/interno/diagnostico/l1', async (c) => {
  const llave = c.env.STRIPE_SECRET_KEY ?? '';
  if (!llave.startsWith('sk_test_'))
    return c.json({
      prueba: 'L1',
      ok: false,
      omitido: 'el sitio no tiene llaves de Stripe de modo prueba',
    });
  if (entornoDeHost(new URL(c.req.url).host) !== 'pruebas')
    return c.json({ prueba: 'L1', ok: false, omitido: 'L1 solo corre en el sitio de pruebas' });
  const stripe = crearStripe(llave)!;
  const db = base(c);
  const env = { ...c.env, ADMIN_CORREOS: '' };
  const k = sufijo();
  const cliente = `zz-l1c-${k}`;
  const dueno = `zz-l1d-${k}`;
  const rep = `zz-l1r-${k}`;
  const rest = `zz-l1t-${k}`;
  const pedidos: string[] = [];
  const intentos: string[] = [];
  const casos: Caso[] = [];
  const caso = (nombre: string, ok: boolean, detalle?: string) =>
    casos.push({ nombre, ok, detalle });
  type PI = { id: string; status: string; amount_received?: number };
  const leerPI = (id: string) => stripe.get<PI>(`/payment_intents/${id}`);
  const autorizado = async (letra: string, monto: number) => {
    const pi = await stripe.post<PI>(
      '/payment_intents',
      {
        amount: monto,
        currency: 'usd',
        capture_method: 'manual',
        payment_method: 'pm_card_visa',
        confirm: true,
        automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
        metadata: { prueba: 'l1', caso: letra },
      },
      `l1-pi-${letra}-${k}`,
    );
    intentos.push(pi.id);
    return pi;
  };
  /** Un pedido «en camino» con su cobro autorizado, y la entrega registrada como lo hace la ruta. */
  const registrar = async (letra: string, pi: string, monto: number, abono: number) => {
    const id = `zz-l1p-${letra}-${k}`;
    pedidos.push(id);
    await db.batch([
      db
        .prepare(
          `INSERT INTO pedidos (id, cliente_id, restaurante_id, repartidor_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion, lat, lng, stripe_sesion, stripe_pago, pagado_en, aceptado_en)
           VALUES (?, ?, ?, ?, 'en_camino', '[]', ?, 0, 0, 0, 0, ?, 0, 0, ?, 0, 0, 'basico', 'Prueba L1', 25.7, -80.2, ?, ?, datetime('now'), datetime('now'))`,
        )
        .bind(id, cliente, rest, rep, monto, monto, abono, pi, pi),
      db.prepare('INSERT INTO cobros (pedido_id) VALUES (?)').bind(id),
    ]);
    const inicial = await estadoInicial(db, id, pi);
    await db.batch([
      sentenciaLiquidacion(db, id, pi, monto, inicial),
      db
        .prepare(
          "UPDATE pedidos SET estado = 'entregado', entregado_en = datetime('now') WHERE id = ? AND estado = 'en_camino'",
        )
        .bind(id),
      db
        .prepare(
          "INSERT OR IGNORE INTO movimientos (id, usuario_id, pedido_id, monto, concepto) VALUES (?, ?, ?, ?, 'entrega')",
        )
        .bind(`zz-l1m-${letra}-${k}`, rep, id, abono),
    ]);
    return { id, inicial };
  };
  const estadoLiq = async (id: string) =>
    (await db
      .prepare('SELECT estado, intentos, alertado_en FROM liquidaciones WHERE pedido_id = ?')
      .bind(id)
      .first<{ estado: string; intentos: number; alertado_en: string | null }>()) ?? null;
  try {
    await db.batch([
      db
        .prepare(
          "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Prueba L1', 'cliente', 'x')",
        )
        .bind(cliente, `${cliente}@prueba.invalid`),
      db
        .prepare(
          "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Prueba L1', 'restaurante', 'x')",
        )
        .bind(dueno, `${dueno}@prueba.invalid`),
      db
        .prepare(
          "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Prueba L1', 'repartidor', 'x')",
        )
        .bind(rep, `${rep}@prueba.invalid`),
      db
        .prepare(
          "INSERT INTO restaurantes (id, dueno_id, nombre, estado) VALUES (?, ?, 'Prueba L1', 'pendiente')",
        )
        .bind(rest, dueno),
    ]);

    // 1. Captura manual correcta.
    const a = await autorizado('a', 1234);
    caso(
      'A · el pago queda autorizado sin cobrar (requires_capture)',
      a.status === 'requires_capture',
      a.status,
    );
    const A = await registrar('a', a.id, 1234, 500);
    caso(
      'A · la liquidación nace «pendiente» en el mismo lote que la entrega',
      A.inicial === 'pendiente',
    );
    const rA = await liquidar(env, db, A.id);
    const piA = await leerPI(a.id);
    caso(
      'A · liquidar captura en Stripe y la liquidación queda «capturada»',
      rA === 'capturada' &&
        piA.status === 'succeeded' &&
        piA.amount_received === 1234 &&
        (await estadoLiq(A.id))?.estado === 'capturada',
      `${rA} ${piA.status} ${piA.amount_received}`,
    );
    const cobroA = await db
      .prepare('SELECT capturado FROM cobros WHERE pedido_id = ?')
      .bind(A.id)
      .first<{ capturado: number }>();
    caso('A · el cobro queda anotado con el monto capturado', Number(cobroA?.capturado) === 1234);

    // 2. Intento duplicado de captura.
    caso(
      'B · liquidar otra vez no hace nada (ya está capturada)',
      (await liquidar(env, db, A.id)) === null,
    );
    let rechazo = '';
    try {
      await stripe.post(
        `/payment_intents/${a.id}/capture`,
        { amount_to_capture: 1234 },
        `l1-dup-${k}`,
      );
    } catch (e) {
      rechazo = String((e as Error).message ?? e);
    }
    const piA2 = await leerPI(a.id);
    caso(
      'B · Stripe rechaza una segunda captura con otra clave y el monto cobrado no cambia',
      rechazo.length > 0 && piA2.amount_received === 1234,
      rechazo.slice(0, 80),
    );

    // 3. Idempotencia.
    const mismo = await stripe.post<PI>(
      `/payment_intents/${a.id}/capture`,
      { amount_to_capture: 1234 },
      `captura-${A.id}`,
    );
    const piA3 = await leerPI(a.id);
    caso(
      'C · la misma clave devuelve la respuesta guardada, sin cobrar de nuevo',
      mismo.id === a.id && piA3.amount_received === 1234,
    );
    let repetida = false;
    try {
      await db.batch([sentenciaLiquidacion(db, A.id, a.id, 1234, 'pendiente')]);
    } catch (e) {
      repetida = esEntregaRepetida(e);
    }
    caso('C · registrar la misma entrega otra vez se rechaza en la base (clave única)', repetida);

    // 4. Recuperación: Stripe cobró, pero el servidor «murió» antes de anotarlo.
    const b = await autorizado('b', 2345);
    const B = await registrar('b', b.id, 2345, 600);
    await stripe.post(
      `/payment_intents/${b.id}/capture`,
      { amount_to_capture: 2345 },
      `captura-${B.id}`,
    );
    await db
      .prepare(
        "UPDATE liquidaciones SET estado = 'capturando', intentos = 1, actualizado_en = datetime('now', '-10 minutes') WHERE pedido_id = ?",
      )
      .bind(B.id)
      .run();
    await liquidarPendientes(env, db);
    const piB = await leerPI(b.id);
    caso(
      'D · una captura a medias se cierra preguntando a Stripe, sin cobrar dos veces',
      (await estadoLiq(B.id))?.estado === 'capturada' && piB.amount_received === 2345,
      `${(await estadoLiq(B.id))?.estado} ${piB.amount_received}`,
    );

    // 5. Recuperación tras un error de Stripe: reintento con clave nueva.
    const cc = await autorizado('c', 3456);
    const C = await registrar('c', cc.id, 3456, 700);
    // Un error REAL de Stripe guardado bajo la clave del primer intento: capturar más de lo
    // autorizado. Reusar esa clave devolvería ese error para siempre (24 h); el reintento tiene
    // que usar una clave nueva.
    let errorGuardado = '';
    try {
      await stripe.post(
        `/payment_intents/${cc.id}/capture`,
        { amount_to_capture: 999_999 },
        `captura-${C.id}`,
      );
    } catch (e) {
      errorGuardado = String((e as Error).message ?? e);
    }
    caso(
      'E · Stripe rechaza capturar más de lo autorizado (error guardado bajo la clave)',
      errorGuardado.length > 0,
      errorGuardado.slice(0, 80),
    );
    await db
      .prepare(
        "UPDATE liquidaciones SET estado = 'reintentar', intentos = 1, proximo_en = datetime('now', '-1 minute') WHERE pedido_id = ?",
      )
      .bind(C.id)
      .run();
    const rC = await liquidar(env, db, C.id);
    const piC = await leerPI(cc.id);
    caso(
      'E · tras un error, el reintento verifica y captura con una clave nueva',
      rC === 'capturada' &&
        piC.amount_received === 3456 &&
        Number((await estadoLiq(C.id))?.intentos) === 2,
      `${rC} ${piC.amount_received}`,
    );

    // 6. Autorización anulada: revisión, sin cobrar, con la marca de aviso.
    const d = await autorizado('d', 4567);
    await stripe.post(`/payment_intents/${d.id}/cancel`, {}, `l1-cancel-${k}`);
    const D = await registrar('d', d.id, 4567, 800);
    const rD = await liquidar(env, db, D.id);
    const liqD = await estadoLiq(D.id);
    caso(
      'F · una autorización anulada pasa a «revision», marcada como avisada, sin cobrar',
      rD === 'revision' && liqD?.alertado_en != null && (await leerPI(d.id)).status === 'canceled',
      `${rD}`,
    );

    // 7. Retiro: solo lo cobrado (A, B y C capturados; D en revisión).
    const retirable = await saldoRetirable(db, rep);
    caso(
      'G · el saldo retirable excluye lo de la entrega en revisión',
      retirable === 500 + 600 + 700,
      `retirable ${retirable}, sin contar 800 de D`,
    );
    return c.json({ prueba: 'L1', ok: casos.every((x) => x.ok), casos });
  } catch (e) {
    caso('error inesperado', false, String((e as Error)?.message ?? e).slice(0, 200));
    return c.json({ prueba: 'L1', ok: false, casos });
  } finally {
    // Ninguna autorización de prueba queda abierta.
    for (const id of intentos) {
      const pi = await leerPI(id).catch(() => null);
      if (pi?.status === 'requires_capture')
        await stripe.post(`/payment_intents/${id}/cancel`, {}, `l1-limpia-${id}`).catch(() => null);
    }
    const lote = [];
    // C-LECTURAS-VUELTA-RUTAS: los movimientos de las cuentas temporales por su índice de cuenta
    // (por pedido_id no hay índice: cada borrado recorría la tabla entera).
    lote.push(
      db.prepare('DELETE FROM movimientos WHERE usuario_id IN (?, ?, ?)').bind(cliente, dueno, rep),
    );
    for (const id of pedidos)
      for (const t of ['liquidaciones', 'cobros', 'historial_estados', 'bitacora_pedidos'])
        lote.push(db.prepare(`DELETE FROM ${t} WHERE pedido_id = ?`).bind(id));
    for (const id of pedidos) lote.push(db.prepare('DELETE FROM pedidos WHERE id = ?').bind(id));
    lote.push(db.prepare('DELETE FROM restaurantes WHERE id = ?').bind(rest));
    lote.push(...borrarRewardsDe(db, [cliente, dueno, rep]));
    lote.push(db.prepare('DELETE FROM usuarios WHERE id IN (?, ?, ?)').bind(cliente, dueno, rep));
    await db.batch(lote).catch((e: unknown) => console.error('L1: limpieza', e));
  }
});

// ---------------------------------------------------------------- Divoox Moto · M10
// Viaje de Moto de punta a punta en el sitio de pruebas. «armar» crea un pasajero y un conductor
// TEMPORALES («zz-mt-…») con todo en regla —en el sitio de pruebas no hay proveedor de antecedentes,
// por eso sus requisitos se dan por cumplidos aquí— y devuelve sus pases de 30 minutos. El viaje en
// sí se prueba por la API, como la app (scripts/staging/probar-moto.mjs). «limpiar» lo borra todo.

const SUFIJO_MOTO = /^[a-z0-9]{6,24}$/;

diagnostico.post('/interno/diagnostico/moto/armar', async (c) => {
  const db = base(c);
  const s = sufijo();
  const ids = { cliente: `zz-mt-c-${s}`, conductor: `zz-mt-k-${s}`, admin: `zz-mt-a-${s}` };
  const veh = `zz-mt-v-${s}`;
  const punto = { lat: 25.7617, lng: -80.1918 };
  const tokens = { cliente: nuevoToken(), conductor: nuevoToken() };
  // Moto encendida en Miami con una tarifa DE PRUEBA si todavía no tiene (solo en este sitio).
  await db.batch([
    db.prepare("UPDATE servicios SET estado = 'disponible' WHERE id = 'moto'"),
    db.prepare(
      "INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES ('moto', 'US-FL-MIAMI', 'disponible') ON CONFLICT DO UPDATE SET estado = 'disponible'",
    ),
    db
      .prepare(
        `INSERT INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo,
           espera_gratis_s, por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento,
           tope_dinamico_pb, redondeo, de_prueba, motivo)
         SELECT ?, 'moto', 'US-FL-MIAMI', 'USD', 150, 60, 12, 400, 300, 20, 120, 150, 200, 10000, 1, 1,
                'Tarifa de prueba del diagnóstico (M10)'
          WHERE NOT EXISTS (SELECT 1 FROM tarifas_viaje WHERE servicio_id = 'moto' AND zona_id = 'US-FL-MIAMI' AND activa = 1)`,
      )
      .bind(`zz-mt-t-${s}`),
  ]);
  const usuario = (id: string, rol: string, nombre: string) =>
    db
      .prepare('INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, ?, ?, ?)')
      .bind(id, `${id}@prueba.invalid`, nombre, rol, 'x');
  const sesion = async (id: string, token: string) =>
    db
      .prepare(
        "INSERT INTO sesiones (id, usuario_id, expira_en) VALUES (?, ?, datetime('now', '+30 minutes'))",
      )
      .bind(await sha256(token), id);
  await db.batch([
    usuario(ids.cliente, 'cliente', 'Pasajero Prueba'),
    usuario(ids.conductor, 'repartidor', 'Conductor Prueba'),
    usuario(ids.admin, 'admin', 'Soporte Prueba'),
    await sesion(ids.cliente, tokens.cliente),
    await sesion(ids.conductor, tokens.conductor),
    db
      .prepare(
        "INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, color, placa, placa_estado, anio, estado) VALUES (?, ?, 'moto', 'Prueba', 'Moto', 'Negro', ?, 'ZZ', 2023, 'aprobado')",
      )
      .bind(veh, ids.conductor, `ZZM${s}`.slice(0, 20)),
    ...['registro', 'seguro', 'seguro_pasajeros'].map((t) =>
      db
        .prepare(
          "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, vence_en) VALUES (?, ?, ?, 'zz', 'aprobado', datetime('now', '+1 day'))",
        )
        .bind(`zz-mt-o-${s}-${t}`, veh, t),
    ),
    db
      .prepare(
        "INSERT INTO kyc (usuario_id, estado, doc_tipo, doc_frente, selfie, enviado_en, revisado_en, revisado_por) VALUES (?, 'aprobado', 'licencia', 'zz', 'zz', datetime('now'), datetime('now'), ?)",
      )
      .bind(ids.conductor, ids.admin),
    ...[
      ['identidad', '', 'kyc'],
      ['antecedentes_pasajeros', '', 'checkr'],
      ['historial_manejo', '', 'checkr'],
      ['licencia_moto', '', 'sistema'],
      ['edad_minima_21', '', 'sistema'],
      ['seguro_pasajeros', veh, 'sistema'],
    ].map(([req, v, fuente]) =>
      db
        .prepare(
          "INSERT INTO cumplimientos (conductor_id, vehiculo_id, requisito, estado, fuente, vence_en) VALUES (?, ?, ?, 'aprobado', ?, datetime('now', '+1 day'))",
        )
        .bind(ids.conductor, v, req, fuente),
    ),
    db
      .prepare(
        "INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id, vehiculo_activo_id) VALUES (?, 1, ?, ?, datetime('now'), 'US-FL-MIAMI', ?)",
      )
      .bind(ids.conductor, punto.lat, punto.lng, veh),
    db
      .prepare(
        "INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por, aprobado_en) VALUES (?, 'moto', 'aprobada', ?, datetime('now'))",
      )
      .bind(ids.conductor, ids.admin),
    db
      .prepare(
        "INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES (?, 'moto', 1)",
      )
      .bind(ids.conductor),
  ]);
  return c.json({ sufijo: s, ids, tokens, punto });
});

/**
 * Lo que cuelga de un viaje, además de lo que «moto/limpiar» ya borra por su nombre. El 26 dic faltaban
 * `sms_respaldo_viaje` y `equipo_cuentas`: la base se negaba y las cuentas temporales se quedaban. Una
 * tabla nueva que apunte a `operaciones` va aquí (lo vigila guionRegaloLimpia.test.ts).
 */
export const CUELGAN_DEL_VIAJE = [
  'paradas_viaje',
  'cambios_viaje',
  'llamadas_viaje',
  'sms_respaldo_viaje',
  'intentos_codigo_viaje',
  'abordajes_confirmados',
  'reportes_no_abordo',
  'cobros_viaje_revision',
  'pasos_sin_senal',
  'viajes_pago_movil',
  'viajes_efectivo',
  'cobros_viaje',
  'envios_persona',
  'mensajes_viaje',
  'alertas_viaje',
  'ayuda_viajes',
];

/**
 * Las filas que apuntan a las cuentas o a los viajes temporales («tabla.columna: cuántas»). Solo lee, y
 * solo cuando la limpieza falló: el esquema crece y así se sabe qué tabla nueva le falta.
 */
async function filasQueFrenan(db: D1Database, cuentas: string, ops: string): Promise<string[]> {
  const { results } = await db
    .prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND sql LIKE '%REFERENCES%'")
    .all<{ name: string; sql: string }>();
  const quedan: string[] = [];
  for (const t of results)
    for (const m of t.sql.matchAll(/(\w+)[^,\n]*REFERENCES (usuarios|operaciones)\b/g)) {
      const de = m[2] === 'usuarios' ? cuentas : ops;
      const n = await db
        .prepare(`SELECT COUNT(*) AS n FROM "${t.name}" WHERE "${m[1]}" IN (${de})`)
        .first<number>('n');
      if (n) quedan.push(`${t.name}.${m[1]}: ${n}`);
    }
  return quedan;
}

diagnostico.post('/interno/diagnostico/moto/limpiar', async (c) => {
  const db = base(c);
  const { sufijo: s } = await leerCuerpo(c, z.object({ sufijo: z.string().regex(SUFIJO_MOTO) }));
  const cliente = `zz-mt-c-${s}`;
  const conductor = `zz-mt-k-${s}`;
  const admin = `zz-mt-a-${s}`;
  const ops = `SELECT id FROM operaciones WHERE cliente_id = '${cliente}'`;
  const borrar = [
    ...CUELGAN_DEL_VIAJE.map((t) => db.prepare(`DELETE FROM ${t} WHERE operacion_id IN (${ops})`)),
    db.prepare('DELETE FROM equipo_cuentas WHERE usuario_id = ?').bind(admin),
    db.prepare(`DELETE FROM calificaciones_viaje WHERE operacion_id IN (${ops})`),
    db.prepare(`DELETE FROM viajes_compartidos WHERE operacion_id IN (${ops})`),
    db.prepare(`DELETE FROM emergencias_viaje WHERE operacion_id IN (${ops})`),
    db.prepare(`DELETE FROM deudas_pasajero WHERE cliente_id = ?`).bind(cliente),
    db.prepare(`DELETE FROM ofertas_operacion WHERE operacion_id IN (${ops})`),
    db.prepare(`DELETE FROM eventos_operacion WHERE operacion_id IN (${ops})`),
    db.prepare(`DELETE FROM asignaciones_operacion WHERE operacion_id IN (${ops})`),
    db.prepare('DELETE FROM conductor_ocupacion WHERE conductor_id = ?').bind(conductor),
    db.prepare(`DELETE FROM inicios_viaje WHERE operacion_id IN (${ops})`),
    db.prepare(`DELETE FROM llegadas_viaje WHERE operacion_id IN (${ops})`),
    db.prepare(`DELETE FROM viajes WHERE operacion_id IN (${ops})`),
    db.prepare('DELETE FROM cotizaciones_viaje WHERE cliente_id = ?').bind(cliente),
    db.prepare(`DELETE FROM operaciones WHERE cliente_id = ?`).bind(cliente),
    db
      .prepare('UPDATE repartidores SET vehiculo_activo_id = NULL WHERE usuario_id = ?')
      .bind(conductor),
    db.prepare('DELETE FROM vehiculo_documentos WHERE vehiculo_id LIKE ?').bind(`zz-mt-v-${s}%`),
    db.prepare('DELETE FROM vehiculo_revisiones WHERE vehiculo_id LIKE ?').bind(`zz-mt-v-${s}%`),
    db.prepare('DELETE FROM vehiculos WHERE id LIKE ?').bind(`zz-mt-v-${s}%`),
    db.prepare('DELETE FROM cumplimientos WHERE conductor_id = ?').bind(conductor),
    db.prepare('DELETE FROM habilitaciones_historial WHERE conductor_id = ?').bind(conductor),
    db.prepare('DELETE FROM habilitaciones WHERE conductor_id = ?').bind(conductor),
    db.prepare('DELETE FROM preferencias_servicio WHERE conductor_id = ?').bind(conductor),
    db.prepare('DELETE FROM kyc WHERE usuario_id = ?').bind(conductor),
    db.prepare('DELETE FROM repartidores WHERE usuario_id = ?').bind(conductor),
    db.prepare('DELETE FROM ubicaciones_recientes WHERE usuario_id = ?').bind(conductor),
    db
      .prepare('DELETE FROM sesiones WHERE usuario_id IN (?, ?, ?)')
      .bind(cliente, conductor, admin),
    db.prepare('DELETE FROM usuarios WHERE id IN (?, ?, ?)').bind(cliente, conductor, admin),
  ];
  try {
    await db.batch(borrar);
  } catch (e) {
    // C-GUIONES-LIMPIEZA-DICE: la limpieza dice qué tabla la frena, no un 500 mudo.
    const quedan = await filasQueFrenan(db, `'${cliente}', '${conductor}', '${admin}'`, ops);
    console.error('moto/limpiar', String(e), quedan.join(', '));
    return c.json({ ok: false, fallo: String(e), quedan }, 500);
  }
  const resto = await db
    .prepare(
      'SELECT (SELECT COUNT(*) FROM usuarios WHERE id LIKE ?1) + (SELECT COUNT(*) FROM operaciones WHERE cliente_id LIKE ?1) AS n',
    )
    .bind(`zz-mt-_-${s}`)
    .first<{ n: number }>();
  return c.json({ ok: Number(resto?.n) === 0 });
});

// Divoox Moto · Venezuela (C-MOTO-VE-PUNTA-A-PUNTA): cuentas fijas y conductor sin saldo.
rutasMotoVenezuela(diagnostico);
rutasCarroGuion(diagnostico);
// C-AGENTE-DIVOOX: el guion del Agente Divoox (scripts/staging/probar-agente.mjs).
rutasAgenteGuion(diagnostico);
rutasGerenteDemo(diagnostico);

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from './app';
import { conciliarPedidos } from './conciliacion';
import { CLAVE_HUELLA_ESQUEMA, SQL_ARRANQUE, reiniciarEsquema } from './esquema';
import { contarFilas } from './presupuestoFilas';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';
import { crearBasePruebas } from './pruebas/d1';
import { type Lectura, medidorDeLecturas, sembrarVolumen } from './pruebas/lecturas';
import { LECTURAS_PESADAS, cuentaVuelta } from './vueltaPruebas';

/**
 * C-LECTURAS-POR-PETICION (13 nov 2026, regla global «la nube no se come el dinero»). Todos los
 * países. Una vuelta de la máquina de pruebas de dinero leía unas 590.000 filas del sitio de
 * pruebas. Las culpables, medidas por ruta: la revisión de la base en cada arranque de un servidor
 * (unas 3.200 filas que pagaba la primera petición), el registro (recorría todas las cuentas), el
 * panel del restaurante (todos los restaurantes), las ofertas del repartidor (todas las ofertas de
 * la historia en cada consulta) y la conciliación (que el simulador llamaba una vez por pedido).
 *
 * Esta prueba arma una base con el volumen del sitio de pruebas y pone un tope de filas leídas por
 * petición (estimadas con el plan de cada consulta: pruebas/lecturas.ts). Si una consulta vuelve a
 * recorrer una tabla grande, se pone en rojo y dice cuál.
 */
afterEach(() => vi.unstubAllGlobals());

const RAIZ = join(__dirname, '..', '..', '..');
const leer = (...r: string[]) => readFileSync(join(RAIZ, ...r), 'utf8');
/** El secreto del reloj de esta prueba: uno nuevo en cada corrida. */
const SEC = `reloj-${crypto.randomUUID()}`;

async function escenario() {
  vi.stubGlobal(
    'fetch',
    async () => new Response(JSON.stringify({ id: 'x', client_secret: 'y' }), { status: 200 }),
  );
  let medidor!: ReturnType<typeof medidorDeLecturas>;
  const m = mundo(
    { STRIPE_SECRET_KEY: 'sk_test_x', RELOJ_SECRETO: SEC },
    {
      host: 'staging.tumbite.com',
      envolver: (db) => (medidor = medidorDeLecturas(db)).db,
    },
  );
  await sembrarVolumen(m.DB);
  return { m, medidor };
}

/** El mensaje de rojo dice qué consulta leyó de más. */
const culpables = (l: Lectura[]) =>
  l
    .filter((x) => x.filas > 20)
    .map((x) => `${x.filas} filas (${x.escaneos.join(', ')}): ${x.sql}`)
    .join('\n');

describe('C-LECTURAS-POR-PETICION · ninguna ruta recorre una tabla grande', () => {
  it('un servidor que arranca otra vez con el mismo código no vuelve a revisar la base entera', async () => {
    const { m, medidor } = await escenario();
    const primera = await medidor.medir(() => m.llamar('GET', '/datos/version'));
    // La primera vez revisa todo (decenas de consultas) y deja su huella.
    expect(primera.lecturas.length).toBeGreaterThan(50);
    const huella = await m.DB.prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_HUELLA_ESQUEMA)
      .first<{ valor: string }>();
    expect(huella?.valor).toMatch(/:pruebas$/);
    // Otro servidor (otro aislado) con el mismo código: UNA consulta (la huella, y con ella la marca
    // de la semilla de El Vigía y si esa zona existe: C-TABULADOR-VIGIA; y la marca de los lugares
    // propios de El Vigía: C-LUGARES-PROPIOS; y la nota de la devolución del crédito:
    // C-CREDITO-SOLO-GRAVES). Cinco filas, todas por su clave, y sigue.
    reiniciarEsquema();
    const otra = await medidor.medir(() => m.llamar('GET', '/datos/version'));
    expect(otra.lecturas.map((l) => l.sql)).toEqual([
      SQL_ARRANQUE.replace(/\s+/g, ' ').slice(0, 160),
    ]);
    expect(otra.total).toBeLessThanOrEqual(5);
    // Código nuevo (otra huella): la revisión completa vuelve a correr una vez.
    await m.DB.prepare('UPDATE config SET valor = ? WHERE clave = ?')
      .bind('de-otro-codigo', CLAVE_HUELLA_ESQUEMA)
      .run();
    reiniciarEsquema();
    const nueva = await medidor.medir(() => m.llamar('GET', '/datos/version'));
    expect(nueva.lecturas.length).toBeGreaterThan(50);
  });

  it('una base sin todas sus columnas no deja huella: el arranque siguiente vuelve a mirar', async () => {
    const DB = crearBasePruebas();
    await DB.prepare('DROP TABLE avisos_pedido').run();
    await DB.prepare(
      'CREATE TABLE avisos_pedido (pedido_id TEXT NOT NULL, aviso TEXT NOT NULL)',
    ).run();
    reiniciarEsquema();
    const salud = await app.request('/datos/salud', {}, { DB });
    expect(((await salud.json()) as { piezas: { esquema: string } }).piezas.esquema).toBe('error');
    const huella = await DB.prepare('SELECT valor FROM config WHERE clave = ?')
      .bind(CLAVE_HUELLA_ESQUEMA)
      .first();
    expect(huella).toBeNull();
    reiniciarEsquema();
  });

  it('registro, menú, ubicación, ofertas, panel y la limpieza del recorrido leen pocas filas con volumen', async () => {
    const { m, medidor } = await escenario();
    await m.llamar('GET', '/datos/version'); // la migración, fuera de la cuenta
    const dueno = await m.cuenta('restaurante');
    const admin = await m.cuenta('admin', 'Soporte Lecturas');
    const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
    await m.llamar(
      'PATCH',
      `/datos/admin/restaurantes/${r.datos.restaurante.id}`,
      { estado: 'aprobado' },
      admin.token,
    );
    const rep = await m.cuenta('repartidor', 'Repartidor Lecturas');
    await m.DB.prepare(
      "INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id) VALUES (?, 1, 25.77, -80.19, datetime('now'), 'US-FL-MIAMI')",
    )
      .bind(rep.id)
      .run();
    // La limpieza del recorrido, tal como la manda la prueba (se lee de su archivo).
    const limpieza = /"(UPDATE pedidos SET estado = 'cancelado'[^"]+@recorrido\.test[^"]+)"/.exec(
      leer('e2e', 'recorrido', 'recorrido.spec.ts'),
    )?.[1];
    expect(limpieza, 'la limpieza del recorrido.spec.ts').toBeTruthy();

    const casos: [string, number, () => Promise<{ estado: number }>][] = [
      [
        'registro (correo y teléfono únicos)',
        50,
        () =>
          m.llamar('POST', '/datos/cuentas/registro', {
            nombre: 'Cliente Nuevo',
            correo: 'nuevo.lecturas@ejemplo.com',
            telefono: '+17865550199',
            clave: 'clave-segura-1',
            rol: 'cliente',
          }),
      ],
      [
        'crear un plato (el restaurante de la persona)',
        50,
        () =>
          m.llamar(
            'POST',
            '/datos/mi-restaurante/platos',
            { nombreEs: 'Cubano', precioCentavos: 1500 },
            dueno.token,
          ),
      ],
      [
        'la ubicación del repartidor',
        200,
        () => m.ubicar(rep.token, { lat: 25.771, lng: -80.191 }),
      ],
      [
        'las ofertas del repartidor',
        200,
        () => m.llamar('GET', '/datos/repartidor/ofertas', undefined, rep.token),
      ],
      // C-BASE-OCUPADA (15 dic 2026): las rutas que el teléfono del conductor pregunta seguido y que
      // caían juntas en cada ráfaga de saturación. Ninguna recorre una tabla entera.
      [
        'el estado del repartidor',
        200,
        () => m.llamar('GET', '/datos/repartidor/estado', undefined, rep.token),
      ],
      [
        'los servicios del conductor',
        // ~600 son la medida pesimista de «¿hay un restaurante aprobado en su zona?» (por índice y con
        // LIMIT 1: lee una fila; la medida cuenta todo el tramo del índice del volumen sembrado).
        1000,
        () => m.llamar('GET', '/datos/conductor/panel-servicios', undefined, rep.token),
      ],
      [
        'lo que le falta al conductor',
        1000,
        () => m.llamar('GET', '/datos/conductor/que-te-falta', undefined, rep.token),
      ],
      ['la billetera', 200, () => m.llamar('GET', '/datos/billetera', undefined, rep.token)],
      [
        'la limpieza del recorrido',
        200,
        () =>
          m.llamar('POST', '/datos/interno/diagnostico/sql', { sql: limpieza }, undefined, {
            'x-reloj-secreto': SEC,
          }),
      ],
    ];
    for (const [nombre, tope, fn] of casos) {
      const r = await medidor.medir(fn);
      expect(r.resultado.estado, nombre).toBeLessThan(300);
      expect(
        r.total,
        `${nombre} leyó ${r.total} filas (tope ${tope}):\n${culpables(r.lecturas)}`,
      ).toBeLessThanOrEqual(tope);
    }
    // Lo mismo de antes: el teléfono escrito a mano de una cuenta vieja (sin teléfono único) sigue
    // sin abrir otra cuenta del mismo tipo, y lo encuentra por su índice.
    const vieja = await medidor.medir(() =>
      m.llamar('POST', '/datos/cuentas/registro', {
        nombre: 'Otra Cuenta',
        correo: 'otra.lecturas@ejemplo.com',
        telefono: '+1 (305) 555-0199',
        clave: 'clave-segura-1',
        rol: 'cliente',
      }),
    );
    expect(vieja.resultado.estado).toBe(409);
    expect(vieja.total).toBeLessThanOrEqual(50);
  });
});

describe('C-LECTURAS-POR-PETICION · la conciliación de diagnóstico va una vez al final', () => {
  it('el simulador junta los pedidos y concilia al final, no en cada escenario', () => {
    const dinero = leer('simulador', 'divoox', 'dinero.ts');
    const cuerpo = dinero.slice(
      dinero.indexOf('export async function comprobarDinero'),
      dinero.indexOf('export const pedidosDelLibro'),
    );
    expect(cuerpo).not.toMatch(/libroCuadra\(/);
    expect(cuerpo).toMatch(/pedidosDelLibro\.add\(id\)/);
    const correr = leer('simulador', 'divoox', 'correr.ts');
    expect(correr).toMatch(/escenarios\.push\(libroFinal\)/);
    expect(correr).toMatch(/libroCuadra\(ctx, \[\.\.\.pedidosDelLibro\]\)/);
  });
});

describe('C-LECTURAS-CONCILIACION · la conciliación de diagnóstico no suma el día entero', () => {
  const llamar = (m: Awaited<ReturnType<typeof escenario>>['m'], cuerpo: unknown) =>
    m.llamar('POST', '/datos/interno/diagnostico/conciliacion', cuerpo, undefined, {
      'x-reloj-secreto': SEC,
    });

  it('con volumen: con los pedidos de la corrida lee unas pocas filas; sin ellos, los de hoy por índice', async () => {
    const { m, medidor } = await escenario();
    await m.llamar('GET', '/datos/version');
    // Antes (medido el 13 nov con esta misma base): 20.610 filas con pedidos y 26.609 sin ellos.
    const con = await medidor.medir(() => llamar(m, { pedidos: ['vol-p-30', 'vol-p-60'] }));
    expect(con.resultado.estado).toBe(200);
    expect(
      con.total,
      `con pedidos leyó ${con.total}:\n${culpables(con.lecturas)}`,
    ).toBeLessThanOrEqual(50);
    const sin = await medidor.medir(() => llamar(m, {}));
    expect(sin.resultado.estado).toBe(200);
    expect(
      sin.total,
      `sin pedidos leyó ${sin.total}:\n${culpables(sin.lecturas)}`,
    ).toBeLessThanOrEqual(800);
    // Ya no escribe ni borra la fila del día (la del día entero la hace el reloj).
    expect(sin.lecturas.some((l) => /conciliaciones/.test(l.sql))).toBe(false);
  });

  it('pedido por pedido aplica las tres reglas del día: restaurante, repartidor y Stripe', async () => {
    const db = crearBasePruebas();
    const ins = (sql: string, ...v: unknown[]) =>
      db
        .prepare(sql)
        .bind(...v)
        .run();
    await ins(
      "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES ('c1','c1@ejemplo.com','C','cliente','x'), ('d1','d1@ejemplo.com','D','restaurante','x'), ('r1','r1@ejemplo.com','R','repartidor','x')",
    );
    await ins("INSERT INTO restaurantes (id, dueno_id, nombre) VALUES ('rest1', 'd1', 'Local')");
    const pedido = (id: string, estado: string) =>
      ins(
        `INSERT INTO pedidos (id, cliente_id, restaurante_id, repartidor_id, estado, lineas_json, subtotal, envio, servicio,
           cargo_pequeno, propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion, lat, lng)
         VALUES (?, 'c1', 'rest1', 'r1', ?, '[]', 2000, 300, 200, 0, 300, 2800, 400, 1600, 900, 0, 200, 'basico', 'Calle 1', 25.7, -80.2)`,
        id,
        estado,
      );
    const mov = (pid: string, usuario: string, concepto: string, monto: number) =>
      ins(
        'INSERT INTO movimientos (id, usuario_id, pedido_id, monto, concepto) VALUES (?, ?, ?, ?, ?)',
        `m-${pid}-${concepto}`,
        usuario,
        pid,
        monto,
        concepto,
      );
    await pedido('bien', 'entregado');
    await ins(
      "INSERT INTO cobros (pedido_id, capturado_en, capturado) VALUES ('bien', datetime('now'), 2800)",
    );
    await mov('bien', 'd1', 'venta', 1600);
    await mov('bien', 'r1', 'entrega', 600);
    await mov('bien', 'r1', 'propina', 300);
    expect((await conciliarPedidos(db, ['bien'])).cuadra).toBe(true);
    // Al restaurante se le abonó de menos.
    await pedido('corto', 'entregado');
    await mov('corto', 'd1', 'venta', 1500);
    await mov('corto', 'r1', 'entrega', 900);
    const corto = await conciliarPedidos(db, ['bien', 'corto']);
    expect(corto.cuadra).toBe(false);
    expect(String(corto.detalle.diferencias)).toMatch(/corto: restaurante 1600/);
    // Un pedido cancelado con un abono al repartidor (en el día tampoco cuadraría).
    await pedido('cancelado', 'cancelado');
    await mov('cancelado', 'r1', 'entrega', 900);
    expect((await conciliarPedidos(db, ['cancelado'])).cuadra).toBe(false);
    // Capturado distinto del total.
    await pedido('captura', 'entregado');
    await ins(
      "INSERT INTO cobros (pedido_id, capturado_en, capturado) VALUES ('captura', datetime('now'), 2000)",
    );
    await mov('captura', 'd1', 'venta', 1600);
    await mov('captura', 'r1', 'entrega', 900);
    expect((await conciliarPedidos(db, ['captura'])).detalle.diferencias).toMatch(
      /Stripe esperado 2800/,
    );
  });
});

describe('C-LECTURAS-CIUDAD · la pantalla en vivo de la ciudad de pruebas lee solo la sesión', () => {
  it('cada refresco busca los pedidos por zona, estado y fecha de la sesión, no toda la historia de los robots', async () => {
    const consultas: { sql: string; v: unknown[] }[] = [];
    const anotar = (db: D1Database): D1Database => {
      const env = (sql: string, st: D1PreparedStatement, v: unknown[] = []): D1PreparedStatement =>
        new Proxy(st, {
          get(t, p) {
            if (p === 'bind') return (...a: unknown[]) => env(sql, t.bind(...a), a);
            if (p === 'all' || p === 'first' || p === 'run') consultas.push({ sql, v });
            const x = Reflect.get(t, p, t) as unknown;
            return typeof x === 'function' ? (x as (...y: unknown[]) => unknown).bind(t) : x;
          },
        });
      return new Proxy(db, {
        get(t, p) {
          if (p === 'prepare') return (sql: string) => env(sql, t.prepare(sql));
          const x = Reflect.get(t, p, t) as unknown;
          return typeof x === 'function' ? (x as (...y: unknown[]) => unknown).bind(t) : x;
        },
      });
    };
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    const m = mundo({ RELOJ_SECRETO: SEC }, { host: 'staging.tumbite.com', envolver: anotar });
    await sembrarVolumen(m.DB);
    await m.llamar('GET', '/datos/version');
    const admin = await m.cuenta('admin', 'Soporte Ciudad');
    // Los restaurantes robot se reutilizan: 300 pedidos de sesiones anteriores.
    await m.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 300)
       INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno,
         propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion, lat, lng, creado_en)
       SELECT 'viejo-' || i, 'vol-u-1', 'vol-r-' || (1 + i % 3), 'entregado', '[]', 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0,
         'basico', 'x', 0, 0, datetime('now', '-3 days') FROM n`,
    ).run();
    await m.DB.prepare(
      `INSERT INTO simulador_sesiones (id, destino, restaurantes, repartidores, inicio)
       VALUES ('s1', 'juego', '["vol-r-1","vol-r-2","vol-r-3"]', '["vol-u-4001"]', datetime('now', '-1 hours'))`,
    ).run();
    consultas.length = 0;
    const r = await m.llamar('GET', '/datos/admin/ciudad-pruebas', undefined, admin.token);
    expect(r.estado).toBe(200);
    const dePedidos = consultas.filter((q) => /FROM pedidos p/.test(q.sql));
    expect(dePedidos.length).toBe(3); // la lista, los jugadores y los pedidos en curso
    for (const q of dePedidos) {
      const plan = await m.DB.prepare(`EXPLAIN QUERY PLAN ${q.sql}`)
        .bind(...q.v)
        .all<{ detail: string }>();
      expect(
        plan.results.map((x) => x.detail).join(' | '),
        'los pedidos de la sesión van por zona, estado y el rango de la fecha',
      ).toMatch(
        /SEARCH p USING INDEX pedidos_zona_estado \(zona_id=\? AND estado=\? AND creado_en>\?\)/,
      );
    }
    // Lo que eso lee de verdad: los pedidos de la zona desde el inicio (aquí ninguno) frente a la
    // historia entera de los tres robots (330) que leía cada consulta antes, cada 4 a 5 segundos.
    const historia = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM pedidos WHERE restaurante_id IN ('vol-r-1','vol-r-2','vol-r-3')",
    ).first<{ n: number }>();
    const ventana = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM pedidos WHERE zona_id = 'US-FL-MIAMI' AND creado_en >= datetime('now', '-1 hours')",
    ).first<{ n: number }>();
    expect(Number(historia?.n)).toBe(330);
    expect(Number(ventana?.n)).toBeLessThan(10);
  });
});

/**
 * Tope de F2 (ver el detalle de cada suma en la lista de topes). C-AVISOS-EQUIPO-LECTURAS (15 dic
 * 2026): NO se subió por el vigilante de la tasa; lo que leía de más era la consulta de a quién avisar.
 */
// C-LECTURAS-RELOJ-FIJO (25 dic 2026): F2 se mide en el minuto 56, el más pesado de los sesenta (medidos
// uno por uno: 74.901 en los livianos, 80.5xx en la mayoría y 81.559 del 56 al 59). Con la hora y el
// minuto fijos la medida se repite en cada corrida (81.559 ese día; la de hoy, junto al tope).
// Para volver a medir los sesenta: MINUTO_F2=<n> MEDIR_LECTURAS=1 con esta prueba.
// +1.250 (25 dic 2026, C-COMERCIO-SIN-CARTA): de 13 a 20 UTC la vuelta del reloj busca los comercios
// aprobados sin nada que vender: su fila por el índice del estado y la de su dueño. En este escenario
// los 600 comercios aprobados están sin carta (el peor caso): 1.208 filas medidas en la nube. Fuera de
// ese horario no lee nada, y por eso la primera medida, hecha de noche, daba menos.
// +400 (26 dic 2026, C-CAMIONES-RESERVA-COMISION, Venezuela): la pasada de Camiones, una vez por hora, busca las
// comisiones de fletes que quedaron apartadas de más. Va por el índice de la referencia, solo en el tramo
// «reserva_camion:», que en esta base está VACÍO: el medidor no lo sabe y a un tramo cerrado le estima una
// dieciseisava parte del libro (375 de 6.000). El resto son 2 o 3 filas por consulta. Medido: 394 de más.
/** Una hora con todas las tareas de horario de oficina activas (C-LECTURAS-RELOJ-FIJO). */
const HORA_DE_OFICINA = '2026-12-15T15:30:00Z';
const MINUTO_F2 = process.env.MINUTO_F2 ?? '56';
// C-RELOJ-CON-HOLGURA (27 dic 2026, Gerencia): de 82.200 a 78.500. MEDIDO ese día EN LA NUBE: 76.225 en el
// minuto 56, el peor de los que se volvieron a medir. Quedan 2.275 filas libres para lo que viene en la fila.
// Cuando se ahorre más, se vuelve a medir y el tope BAJA otra vez; nunca sube. De esas filas, 12.644 son de la
// prueba F2 al borrar su propio pedido. OJO: la Mac lee 16 menos con el mismo código (76.209), porque la
// consulta del regalo a conductores (activacion.ts) toma allá otro camino. El margen se cuenta desde la NUBE.
const TOPE_F2 = 78_500;
// +150 (21 dic 2026, C-COMERCIO-CONTACTOS): la vuelta REAL del reloj de F2 corre, de 13 a 20 UTC, el
// recordatorio a los comercios que no confirmaron su celular o su correo. Lee por índice y, por cada
// comercio sin confirmar, su fila, su baja y sus recordatorios: 82 filas con los comercios de este
// volumen (medido el 21 dic). Baja sola a medida que los comercios confirman; fuera de ese horario no lee.
// +100 (25 dic 2026, C-CAMBIAR-CELULAR): confirmar un código lee además el celular de la cuenta (el
// código vale solo para el número al que salió) y borrar una cuenta limpia sus cambios de celular.
// Medido el 25 dic a la misma hora: main llegó a 80.404 y esta rama a 80.459 (55 de más en la corrida
// más alta; la cuenta baila sola varios miles hacia abajo entre corridas, nunca hacia arriba).

describe('C-LECTURAS-VUELTA-RUTAS · las rutas de probar-staging.mjs con tope de filas', () => {
  // C-LECTURAS-RELOJ-FIJO (25 dic 2026): la vuelta del reloj de F2 corre tareas que dependen de la hora
  // (los recordatorios a comercios, de 13 a 20 UTC; el vigilante de la tasa, a las 12 y a las 21). Con
  // la hora de verdad, la misma prueba leía varios miles de filas más o menos según cuándo corría, y
  // con el margen justo tumbaba trenes a unas horas y a otras no. La hora se fija en una en que TODAS
  // las tareas de horario de oficina están activas: el número es el mismo a cualquier hora del día.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(HORA_DE_OFICINA));
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  it('S2, S4, S11, S12, L1, F1, F2, F3, migraciones y reloj leen por debajo de su tope con volumen', async () => {
    const { m, medidor } = await escenario();
    // Stripe de mentira con las formas que piden L1 y el reloj (intentos, reembolsos, listas).
    vi.stubGlobal(
      'fetch',
      async () =>
        new Response(
          JSON.stringify({
            id: 'pi_x',
            status: 'succeeded',
            amount_received: 0,
            client_secret: 's',
            data: [],
          }),
          { status: 200 },
        ),
    );
    await m.llamar('GET', '/datos/version');
    const pedir = (ruta: string, cuerpo: unknown = {}) =>
      medidor.medir(() =>
        m.llamar('POST', `/datos/interno/diagnostico/${ruta}`, cuerpo, undefined, {
          'x-reloj-secreto': SEC,
        }),
      );
    // Topes con la base de volumen. LECT-4 (14 nov 2026): el medidor ahora cuenta lo que D1 cobra
    // y antes no veía (claves foráneas al borrar, disparadores por fila, listas IN, bucles
    // anidados y LIMIT; ver pruebas/lecturas.ts). Con el medidor nuevo, antes → después del arreglo:
    // migraciones-prueba 39.209 → 2.810 (acotada a sus cuentas), F1 2.942 → 1.945 y F3 cerrar
    // 20.140 → 17.143 (índice parcial del vehículo activo). S12, L1, F2, reloj y F3 siguen pagando
    // la clave foránea de `movimientos.pedido_id` al borrar su pedido temporal (12.640 filas por
    // pedido con este volumen): ver CANDADOS.md, C-LECTURAS-VUELTA-RUTAS, por qué no lleva índice.
    // F2 incluye una vuelta REAL del reloj (con las limpiezas de la hora).
    // S2 borra su usuario temporal y D1 busca una fila por cada clave foránea hacia `usuarios`
    // (145 al integrar cinco ramas el 14 nov 2026). Esa parte crece con cada tabla nueva que la
    // tenga, así que el tope la suma aparte: 56 filas propias de la ruta + una por clave.
    const clavesAUsuarios = (leer('schema.sql').match(/REFERENCES usuarios\b/g) ?? []).length;
    // F1 cuenta dos veces los disparadores en `sqlite_master` (una fila por tabla, índice y
    // disparador): esa parte crece con cada tabla nueva del esquema (C-MODERACION sumó 10 el 16 nov
    // 2026). El tope la suma aparte: 488 filas propias de la ruta + 2 por objeto del esquema.
    const objetosEsquema = Number(
      (await m.DB.prepare('SELECT COUNT(*) AS n FROM sqlite_master').first<{ n: number }>())?.n ??
        0,
    );
    const topes: [string, number, unknown?][] = [
      // +1 (17 dic 2026, C-AMBULANCIA): las dos tablas nuevas (`ambulancias` y
      // `ambulancia_solicitudes`) apuntan a usuarios y el borrado de una cuenta comprueba cada una.
      // +5 (18 dic 2026, C-DINERO-SIN-REFLEJOS): cada movimiento de dinero nuevo de S2 (retiro y
      // movimientos) pasa por el disparador que mira en `usuarios` que la cuenta no sea un reflejo de
      // otra base. Visto: sin esos disparadores, S2 vuelve a 246.
      ['s2', 62 + clavesAUsuarios],
      ['s4', 1_600], // 20 × «LIMIT 50» (el medidor nuevo respeta el LIMIT)
      ['s11', 200],
      ['s12', 13_700],
      ['l1', 54_000],
      // C-PERFIL-PERU (19 nov 2026): +9 por las tres políticas de prepago de Perú sembradas (tres
      // recorridos de `politicas_financieras`, una tabla de pocas filas).
      // +8 (19 nov 2026, C-PLAZO-PAPELES): cuatro tablas nuevas apuntan a usuarios y el borrado
      // de una cuenta comprueba cada una (dos lecturas por tabla).
      // +3 (19 nov 2026, C-PLAZO-PAPELES en la base): al aprobar una habilitación, el disparador mira
      // si el país del conductor declara exento algún requisito (su ciudad y la tabla de la política,
      // que tiene un puñado de filas).
      // +2 (21 nov 2026, C-ID-DEL-PAIS): borrar la cuenta borra también sus ID viejos.
      // +2 (22 nov 2026, C-RASTRO): cada una de las dos cuentas que crea deja su paso «cuenta» (una lectura).
      // +1 (22 nov 2026, C-RASTRO-FUENTES): la marca del relleno hacia atrás, al migrar (una fila).
      // +2 (23 nov 2026, C-SEGURO-EN-PLAZO): al migrar se mira una vez si el disparador de aprobar
      // vehículos ya conoce el plazo (una fila de `sqlite_master`).
      // +2 (23 nov 2026, C-LLEGA-SOLO-A-REVISION): dos filas más en `config` (la marca de la reparación
      // y a quién envió), que la ruta recorre.
      // +1 (23 nov 2026, C-VEHICULO-ACTIVO-SOLO): la fila de su reparación en `config`.
      // +1 (23 nov 2026, C-SERVICIOS-DEL-VEHICULO): la fila de su reparación en `config`.
      // +1 (26 nov 2026, C-SALDO-LOTES): la marca de la pasada de los saldos a lotes en `config`.
      // +2 (27 nov 2026, C-HABILITAR-IGUAL-LETRERO): al aprobar una habilitación, el disparador mira
      // también si el conductor está dentro de su plazo (su fila de `plazo_papeles`).
      // +1 (27 nov 2026, C-TRES-FOTOS): borrar la cuenta borra también sus fotos de medición.
      // +4 (29 nov 2026, C-CIUDAD-PILOTO): la gracia de cada conductor y el disparador de aprobar
      // vehículos miran si su ciudad está en modo piloto (`ciudades_piloto`, una fila por ciudad).
      // +2 (30 nov 2026, C-PEDIR-NO-QUITA-VERDE, 2922b943e8): dos tablas nuevas apuntan a usuarios y el
      // borrado de las dos cuentas de la ruta comprueba la clave de cada una (una lectura por cuenta).
      // +2 (30 nov 2026, C-GERENTE-ZONA): borrar la cuenta mira también su cargo de Gerente de Zona
      // (`gerentes_zona`, historial; dos lecturas por su índice de persona).
      // +2 (6 dic 2026, C-AVISOS-PARA-TODOS): la tabla nueva `avisos_permiso` apunta a usuarios; el
      // borrado de las dos cuentas de la ruta comprueba la clave de cada una (una lectura por cuenta).
      // +4 (6 dic 2026, C-PUNTOS-POR-COMISION): borrar las dos cuentas de la ruta limpia también sus
      // puntos (`puntos_movimientos` y `puntos_auditoria`, una lectura por tabla y cuenta, por su índice).
      // +15 (8 dic 2026, C-CARGA): un servicio más en el catálogo (Carga) suma su fila en cada zona
      // y en el resumen de servicios que la ruta lee.
      // +2 (8 dic 2026, C-CIUDADES-MUNICIPIOS): las marcas de las semillas de Aragua y Carabobo en
      // `config`, que la ruta recorre (una fila cada una).
      // +15 (9 dic 2026, C-AGUA-RECARGA): un servicio más en el catálogo (Agua en botellón) suma su
      // fila en cada zona y en el resumen de servicios que la ruta lee (igual que Carga).
      // +1 (11 dic 2026, C-PALANCA-KYC): la marca de los valores iniciales de la palanca de KYC en
      // `config`, que la ruta recorre (una fila).
      // +1 (12 dic 2026, C-CEDULA-PARA-EMPEZAR): la marca de la fecha de corte del documento en
      // `config`, que la ruta recorre (una fila).
      // +2 (12 dic 2026, C-SEGURO-UNICO): la marca de la reparación que une los dos seguros y su
      // resultado en `config`, que la ruta recorre (una fila cada una).
      // +4 (13 dic 2026, C-DIVOOX-ONE): borrar las dos cuentas de la ruta limpia también lo que dijeron
      // a Divoox One (`one_frases` y `one_propuestas`, una lectura por tabla y cuenta, por su índice).
      // +15 (13 dic 2026, C-MOTOCARGA): un servicio más en el catálogo (Motocarga) suma su fila en cada
      // zona y en el resumen de servicios que la ruta lee (igual que Carga y Agua).
      // +16 (13 dic 2026, C-MOTOCARRO): un servicio más en el catálogo (Motocarro, +15 como la
      // Motocarga) y la marca de su semilla en `config` (+1).
      // +2 (16 dic 2026, C-SMS-RESPALDO-VIAJE): la tabla nueva `sms_respaldo_viaje` apunta a usuarios; el
      // borrado de las dos cuentas de la ruta comprueba la clave de cada una (una lectura por cuenta).
      // +1 (16 dic 2026, C-FLOTA-REGIMEN): la fecha de inicio del cobro de las flotas
      // (`flota_cobro_desde`) en `config`, que la ruta recorre (una fila).
      // +24 (17 dic 2026, C-AMBULANCIA): un servicio más en el catálogo (la ruta lo recorre en seis
      // consultas, ya lo sumaba cada servicio nuevo) y tres claves nuevas hacia `usuarios` que el
      // borrado de las dos cuentas comprueba (dos lecturas por clave y por cuenta).
      // +1 (20 dic 2026, C-VEHICULO-QUE-DA-TRABAJO): la fila de su reparación en `config`.
      // +2 (21 dic 2026, C-VIAJE-SIN-PIN): las tablas nuevas `codigo_viaje_cliente` y
      // `reportes_no_abordo` suman tres claves hacia `usuarios` que el borrado de las dos cuentas
      // comprueba; lo que no cubren los objetos nuevos del esquema.
      // +2 (22 dic 2026, C-VERSION-SOLA): la tabla nueva `version_usuario` apunta a usuarios; el
      // borrado de las dos cuentas de la ruta comprueba la clave de cada una (una lectura por cuenta).
      ['f1', 640 + 2 * objetosEsquema],
      ['migraciones', 6_000, { paso: 'verificar' }],
      // +20 (19 nov 2026, C-PLAZO-PAPELES): el disparador de las habilitaciones lee la política del país.
      // +11 (22 nov 2026, C-RASTRO): cada vehículo nuevo deja el paso «vehículo» del registro (una lectura).
      // +20 (22 nov 2026, C-RASTRO-FUENTES): la verificación aprobada deja además los pasos de la cara,
      // el documento y el envío de cada cuenta (una vez por cuenta; dos lecturas por paso).
      // +12 (27 nov 2026, C-HABILITAR-IGUAL-LETRERO): cada una de las seis habilitaciones que siembra
      // mira si el conductor está dentro de su plazo (dos lecturas por fila).
      // +7 (30 nov 2026, C-PEDIR-NO-QUITA-VERDE, 2922b943e8): las tablas nuevas que apuntan a usuarios;
      // el borrado de las siete cuentas de la prueba comprueba cada clave (una lectura por cuenta).
      // +7 (6 dic 2026, C-AVISOS-PARA-TODOS): la tabla nueva `avisos_permiso` apunta a usuarios; el
      // borrado de las siete cuentas de la prueba comprueba su clave (una lectura por cuenta).
      // +14 (6 dic 2026, C-PUNTOS-POR-COMISION): el borrado de las siete cuentas limpia también sus
      // puntos (dos tablas, una lectura por cuenta y tabla, por su índice).
      // +14 (8 dic 2026, C-CARGA): un servicio más en el catálogo; la prueba recorre sus filas por
      // cuenta al borrar las siete cuentas (dos lecturas por cuenta).
      // +14 (9 dic 2026, C-AGUA-RECARGA): un servicio más (Agua en botellón), lo mismo que Carga.
      // +14 (9 dic 2026, C-AGUA-RECARGA): un servicio más (Agua en botellón), lo mismo que Carga.
      // +6 (11 dic 2026, C-NUNCA-MIAMI-POR-DEFECTO): los dos disparadores nuevos (ficha del conductor y
      // su cuenta) cuentan en la estimación por cada fila escrita en esas tablas.
      // +14 (13 dic 2026, C-DIVOOX-ONE): el borrado de las siete cuentas limpia también lo que dijeron a
      // Divoox One (dos tablas, una lectura por cuenta y tabla, por su índice).
      // +14 (13 dic 2026, C-MOTOCARGA): un servicio más (Motocarga), lo mismo que Carga.
      // +14 (13 dic 2026, C-MOTOCARRO): un servicio más (Motocarro), lo mismo que la Motocarga.
      // +7 (16 dic 2026, C-SMS-RESPALDO-VIAJE): la tabla nueva `sms_respaldo_viaje` apunta a usuarios; el
      // borrado de las siete cuentas de la prueba comprueba su clave (una lectura por cuenta).
      // +38 (17 dic 2026, C-AMBULANCIA): un servicio más (Ambulancia, 14, como Carga) y sus dos tablas
      // nuevas que apuntan a usuarios (tres claves: el borrado de las siete cuentas comprueba cada una).
      // +7 (21 dic 2026, C-VIAJE-SIN-PIN): el borrado de las siete cuentas limpia también su ajuste
      // de «Código de viaje» (`codigo_viaje_cliente`, una lectura por cuenta, por su clave).
      // +7 (22 dic 2026, C-VERSION-SOLA): la tabla nueva `version_usuario` apunta a usuarios; el
      // borrado de las siete cuentas comprueba su clave (una lectura por cuenta).
      // +7 (24 dic 2026, C-CAMILA-PROBLEMAS): el índice nuevo de los tickets por cuenta
      // (`tickets_usuario_creado`); el borrado de las siete cuentas lo consulta (una lectura por cuenta).
      // +7 (25 dic 2026, C-ENLACE-CORREO-LIGADO): el índice nuevo de los enlaces de confirmación por
      // cuenta (`confirmaciones_usuario`); el borrado de las siete cuentas lo consulta (una lectura por
      // cuenta). Sin él, el tope diario del reenvío recorrería toda la tabla en cada toque.
      // +90 (26 dic 2026, C-CAMIONES-CLASIFICADOS): un servicio más (Camiones, 14, como Carga) y sus
      // siete tablas nuevas, con once claves hacia usuarios (el borrado de las siete cuentas comprueba
      // cada una, por su índice). Medido: 3.330.
      // +10 (26 dic 2026, C-CAMIONES-ROTC): una tabla más con sus claves hacia usuarios y vehículos. Medido: 3.340.
      // +7 (27 dic 2026, C-EMERGENCIA-CONDUCTOR-SE-ATIENDE): el índice nuevo de las emergencias de
      // conductor sin cerrar (`incidentes_emergencia_abierta`); la clave de `incidentes_repartidor` hacia
      // usuarios lo consulta al borrar las siete cuentas (una lectura por cuenta). Medido con Camiones: 3.347.
      ['migraciones-prueba', 3_347],
      // +600 (9 dic 2026, C-AVISO-ANTES-DE-DESCONECTAR): la vuelta real del reloj da el aviso
      // «¿Sigues conectado?» a los conductores de volumen sin señal (cada uno mira si tiene trabajo y
      // anota su aviso con la versión de su app). En producción es una vez por conductor sin señal.
      // +1.400 (10 dic 2026, C-REGALO-AL-APROBAR): la vuelta del regalo de arranque revisa las cuentas
      // NUEVAS de las ciudades con regalo (tres filas por cuenta, por índice; 467 en este volumen) antes
      // de cortar el lote. Cortándolo antes, las 25 más viejas a medio registro la tapaban para siempre.
      // +200 (11 dic 2026, C-NUNCA-MIAMI-POR-DEFECTO): la reparación revisa 40 fichas de conductor por
      // vuelta, con su cuenta, hasta pasarlas todas; después lee una sola fila.
      // +2.100 (12 dic 2026, C-AVISOS-ZONA-LOCALES): la vuelta del reloj anota desde cuándo está abierto
      // cada aviso de zona (una vez por hora). Con esta base, la zona sin contacto de pánico recorre
      // sus 1.000 conductores de prueba buscando uno real (la misma búsqueda que la salud hace cada
      // minuto); en producción solo la pagan las zonas con algo pendiente.
      [`f2?minuto=${MINUTO_F2}`, TOPE_F2],
      ['reloj', 25_500],
    ];
    const informe: string[] = [];
    for (const [ruta, tope, cuerpo] of topes) {
      const r = await pedir(ruta, cuerpo);
      informe.push(`${ruta}: ${r.total}`);
      if (process.env.MEDIR_LECTURAS) process.stdout.write(`MEDIDA ${ruta}: ${r.total}\n`);
      expect(r.resultado.estado, ruta).toBe(200);
      expect(
        r.total,
        `${ruta} leyó ${r.total} (tope ${tope}):\n${culpables(r.lecturas)}`,
      ).toBeLessThanOrEqual(tope);
    }
    const f3 = await pedir('f3/preparar', { conductores: 3 });
    const sufijo = (f3.resultado as { datos: { sufijo?: string } }).datos.sufijo;
    expect(sufijo).toBeTruthy();
    const cerrar = await pedir('f3/cerrar', { sufijo });
    expect(
      cerrar.total,
      `f3/cerrar leyó ${cerrar.total}:\n${culpables(cerrar.lecturas)}`,
    ).toBeLessThanOrEqual(18_000);
  }, 120_000);
});

/** Una base que informa filas leídas como D1 (la de pruebas no lo hace). */
function baseQueInforma(db: D1Database, porConsulta: number): D1Database {
  const envolver = (s: D1PreparedStatement): D1PreparedStatement =>
    new Proxy(s, {
      get(t, p) {
        if (p === 'bind') return (...a: unknown[]) => envolver(t.bind(...a));
        if (p === 'all')
          return async () => {
            const r = await t.all();
            return { ...r, meta: { ...r.meta, rows_read: porConsulta } };
          };
        const v = Reflect.get(t, p, t) as unknown;
        return typeof v === 'function' ? (v as (...x: unknown[]) => unknown).bind(t) : v;
      },
    });
  return new Proxy(db, {
    get(t, p) {
      if (p === 'prepare') return (sql: string) => envolver(t.prepare(sql));
      const v = Reflect.get(t, p, t) as unknown;
      return typeof v === 'function' ? (v as (...x: unknown[]) => unknown).bind(t) : v;
    },
  });
}

describe('C-AVISOS-EQUIPO-LECTURAS · F2 a las horas del vigilante de la tasa', () => {
  it('a las 12 y a las 21 UTC, con aviso real al equipo, F2 sigue bajo el mismo tope', async () => {
    // El 15 dic 2026 el candado de arriba salía rojo SOLO de 12 a 13 y de 21 a 22 UTC: a esas horas
    // el vigilante de la tasa avisa al equipo y saber a quién recorría a todos los administradores.
    // Aquí el reloj se fija a esas horas para que la prueba no dependa de cuándo corre.
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-12-15T12:30:00Z'));
      const { m, medidor } = await escenario();
      vi.stubGlobal(
        'fetch',
        async () =>
          new Response(
            JSON.stringify({
              id: 'pi_x',
              status: 'succeeded',
              amount_received: 0,
              client_secret: 's',
              data: [],
            }),
            { status: 200 },
          ),
      );
      await m.llamar('GET', '/datos/version');
      for (const hora of ['2026-12-15T12:30:00Z', '2026-12-15T21:30:00Z']) {
        vi.setSystemTime(new Date(hora));
        const r = await medidor.medir(() =>
          m.llamar('POST', `/datos/interno/diagnostico/f2?minuto=${MINUTO_F2}`, {}, undefined, {
            'x-reloj-secreto': SEC,
          }),
        );
        expect(r.resultado.estado, hora).toBe(200);
        expect(
          r.total,
          `f2 a las ${hora} leyó ${r.total} (tope ${TOPE_F2}):\n${culpables(r.lecturas)}`,
        ).toBeLessThanOrEqual(TOPE_F2);
      }
      // El vigilante de verdad avisó en los dos turnos (si no, esta prueba no probaría nada).
      const marcas = await m.DB.prepare(
        "SELECT clave FROM config WHERE clave LIKE 'vigila_tasa_bcv:%' ORDER BY clave",
      ).all<{ clave: string }>();
      expect(marcas.results.map((f) => f.clave.split(':').pop())).toEqual(['manana', 'tarde']);
    } finally {
      vi.useRealTimers();
    }
  }, 180_000);
});

describe('C-LECTURAS-POR-PETICION · el contador de la vuelta ve también lo que solo lee', () => {
  it('con conFirst, las lecturas con first cuentan; sin él (el reloj), no', async () => {
    const db = baseQueInforma(crearBasePruebas(), 700);
    const con = contarFilas(db, { conFirst: true });
    expect(await con.db.prepare("SELECT 'a' AS x").first('x')).toBe('a');
    expect(await con.db.prepare('SELECT 1 AS x WHERE 0').first()).toBeNull();
    await expect(con.db.prepare('SELECT 1 AS x').first('y')).rejects.toThrow(/COLUMN_NOTFOUND/);
    expect(con.cuenta.leidas).toBe(2100);
    const sin = contarFilas(db);
    await sin.db.prepare('SELECT 1').first();
    expect(sin.cuenta.leidas).toBe(0);
  });

  it('una petición que solo lee y lee mucho queda anotada con su ruta; una liviana, no', async () => {
    reiniciarEsquema();
    const cruda = crearBasePruebas();
    const pedir = (DB: D1Database, vuelta: string) =>
      app.request(
        'https://staging.tumbite.com/datos/salud',
        { headers: { 'x-vuelta-pruebas': vuelta } },
        { DB },
      );
    await pedir(cruda, 'continuas-sin-cuenta'); // la migración, aparte
    await pedir(baseQueInforma(cruda, 0), 'continuas-liviana-1');
    expect(await cuentaVuelta(cruda, 'continuas-liviana-1')).toMatchObject({
      vuelta: null,
      pesadas: [],
    });
    await pedir(baseQueInforma(cruda, LECTURAS_PESADAS), 'continuas-pesada-1');
    const c = await cuentaVuelta(cruda, 'continuas-pesada-1');
    expect(c.vuelta).toMatchObject({ escritas: 0, peticiones: 1 });
    expect(Number((c.vuelta as { leidas: number }).leidas)).toBeGreaterThanOrEqual(
      LECTURAS_PESADAS,
    );
    expect(c.pesadas).toEqual([expect.objectContaining({ ruta: 'GET /datos/salud', escritas: 0 })]);
  });
});

describe('LECT-4 · el medidor cuenta lo que D1 cobra y el plan no muestra', () => {
  async function base() {
    const db = crearBasePruebas();
    await db.exec(
      [
        'CREATE TABLE zz_madre (id TEXT PRIMARY KEY)',
        'CREATE TABLE zz_hija (id INTEGER PRIMARY KEY, madre_id TEXT REFERENCES zz_madre(id), dato INTEGER)',
        'CREATE TABLE zz_otra (id INTEGER PRIMARY KEY, madre_id TEXT REFERENCES zz_madre(id))',
        'CREATE INDEX zz_otra_madre ON zz_otra(madre_id)',
        'CREATE TABLE zz_log (n INTEGER)',
        `CREATE TRIGGER zz_disparo AFTER UPDATE OF dato ON zz_hija BEGIN
           INSERT INTO zz_log (n) SELECT COUNT(*) FROM zz_hija WHERE dato = NEW.dato; END`,
      ].join(';'),
    );
    await db
      .prepare(
        `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 2000)
         INSERT INTO zz_madre (id) SELECT 'm' || i FROM n`,
      )
      .run();
    await db
      .prepare(
        `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 3000)
         INSERT INTO zz_hija (madre_id, dato) SELECT 'm' || (1 + i % 1500), i % 7 FROM n`,
      )
      .run();
    return { db, medidor: medidorDeLecturas(db) };
  }

  it('borrar en la madre recorre cada hija sin índice por cada fila borrada', async () => {
    const { medidor } = await base();
    const r = await medidor.medir(() =>
      medidor.db.prepare("DELETE FROM zz_madre WHERE id IN ('m1900', 'm1901')").run(),
    );
    // 2 filas × (zz_hija entera, 3.000, sin índice + zz_otra por su índice) + las 2 por su clave.
    expect(r.total).toBeGreaterThanOrEqual(6_000);
    expect(r.lecturas[0]?.escaneos.join(' ')).toMatch(/clave foránea zz_hija\(madre_id\)/);
  });

  it('cada fila cambiada paga el cuerpo de sus disparadores', async () => {
    const { medidor } = await base();
    const r = await medidor.medir(() =>
      medidor.db.prepare('UPDATE zz_hija SET dato = 9 WHERE id <= 3').run(),
    );
    // 3 filas × el disparador (recorre zz_hija: 3.000) = 9.000 más.
    expect(r.total).toBeGreaterThanOrEqual(9_000);
  });

  it('una lista IN y un JOIN cuentan una búsqueda por valor y por fila de afuera', async () => {
    const { medidor } = await base();
    const lista = await medidor.medir(() =>
      medidor.db
        .prepare('SELECT id FROM zz_otra WHERE madre_id IN (?, ?, ?, ?, ?)')
        .bind('m1', 'm2', 'm3', 'm4', 'm5')
        .all(),
    );
    expect(lista.total).toBeGreaterThanOrEqual(5);
    const join = await medidor.medir(() =>
      medidor.db.prepare('SELECT h.id FROM zz_madre m JOIN zz_hija h ON h.madre_id = m.id').all(),
    );
    // 2.000 madres × la hija entera (sin índice SQLite arma uno automático: lo cuenta una vez).
    expect(join.total).toBeGreaterThan(2_000);
    const limite = await medidor.medir(() =>
      medidor.db.prepare("SELECT id FROM zz_madre WHERE id >= 'm' LIMIT 10").all(),
    );
    expect(limite.total).toBeLessThanOrEqual(10);
  });
});

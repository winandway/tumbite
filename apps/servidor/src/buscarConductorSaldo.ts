import { Hono } from 'hono';
import { type BusquedaInterna, rangoPrefijo, textoPlano } from '@tumbite/compartido';
import { NOMBRE_DESDE_PALABRA, NOMBRE_PLANO } from './buscadorSql';
import { ZONA_REAL_SQL } from './cuentaPais';
import type { Env } from './env';
import { gerentesDeVarios } from './gerentesZona';
import { SIN_BORRADAS, idsDeCuentas } from './rutas/buscadorInterno';
import { topesSaldoDe } from './saldoConductores';
import { sqlDeudaFiado } from './saldoFiadoSql';
import { type Variables, base, exigir } from './sesion';

/**
 * C-SALDO-BUSCAR-TODAS (1 ene 2027, Richard) — todos los países. El buscador de «Saldo de conductores»
 * encuentra al conductor en CUALQUIER ciudad, con su saldo, su moneda y su tope: los de SU ciudad, nunca
 * los de la ciudad que está abierta en la pantalla.
 *
 * - Mirar no escribe y nada recorre la tabla: nombre por los índices sin acentos del buscador de arriba
 *   (C-BUSCADOR-SERIO, C-BUSCADOR-APELLIDO), celular y placa por `idsDeCuentas`; el saldo se suma solo
 *   para las pocas filas que se muestran.
 * - La ciudad abierta viaja como `abierta`, NUNCA como `zona`: con `zona` la entrada manda la lectura solo
 *   a la base de esa ciudad (`baseDeLaZonaNombrada`) y los demás estados quedarían sin mirar.
 * - `sobran` es un número (0 o 1) y no un sí/no: al juntar las bases, los números se suman y un sí/no se
 *   queda con el de la central.
 */
export const buscarConductorSaldo = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Cuántas filas se muestran como mucho, y cuántas candidatas se toman de cada índice. */
export const MAX_ENCONTRADOS = 20;
const POR_INDICE = 40;
/** D1 acepta 100 valores por consulta: aquí van los ids y la ciudad abierta. */
const MAX_IDS = 90;
/** Con menos letras casi todo coincide: no se pregunta a la base. */
const MINIMO_LETRAS = 2;

/** Ids de conductores cuyo nombre tiene TODAS las palabras, en cualquier orden, cada una por su comienzo. */
async function idsPorNombre(db: D1Database, escrito: string): Promise<string[][]> {
  // El mismo «plano» que guardan los índices. Un celular no es un nombre: sin letras no se busca aquí.
  const palabras = [
    ...new Set(
      textoPlano(escrito.normalize('NFC'))
        .split(/[\s,]+/)
        .filter(Boolean),
    ),
  ].slice(0, 5);
  if (!/\p{L}/u.test(escrito)) return [];
  // Entran por el índice las dos palabras más largas (las que menos gente comparte); las demás filtran.
  const porLargo = [...palabras].sort((a, b) => b.length - a.length);
  return Promise.all(
    porLargo.slice(0, 2).flatMap((entrada) => {
      const resto = palabras.filter((p) => p !== entrada);
      const filtro = resto.map(() => ` AND instr(' ' || ${NOMBRE_PLANO}, ?) > 0`).join('');
      const [desde, hasta] = rangoPrefijo(entrada);
      return [NOMBRE_PLANO, ...NOMBRE_DESDE_PALABRA].map((expresion) =>
        db
          .prepare(
            `SELECT id FROM usuarios WHERE rol = 'repartidor' AND ${expresion} >= ? AND ${expresion} < ?${filtro}
                AND ${SIN_BORRADAS} AND +activo = 1 LIMIT ${POR_INDICE}`,
          )
          .bind(desde, hasta, ...resto.map((p) => ` ${p}`))
          .all<{ id: string }>()
          .then((r) => r.results.map((f) => f.id)),
      );
    }),
  );
}

/** Ids por celular (como se marca en su país o con su código) y por placa. */
async function idsPorCelularOPlaca(db: D1Database, escrito: string): Promise<string[][]> {
  const cifras = escrito.replace(/\D/g, '');
  const soloNumero = /^[\d\s()+.-]+$/.test(escrito);
  const placa = escrito.replace(/[\s-]/g, '').toUpperCase();
  const buscar = (b: Omit<BusquedaInterna, 'texto' | 'vacia'>) =>
    idsDeCuentas(db, 'repartidor', { texto: escrito, vacia: false, ...b }, POR_INDICE);
  const consultas: Promise<string[]>[] = [];
  if (soloNumero && cifras.length >= 4 && cifras.length <= 15) {
    consultas.push(buscar({ telefono: cifras }));
    // «424…» sin el cero es el mismo celular que «0424…».
    if (!cifras.startsWith('0') && cifras.length <= 10)
      consultas.push(buscar({ telefono: `0${cifras}` }));
  }
  if (/^[A-Z0-9]{3,10}$/.test(placa) && /\d/.test(placa)) consultas.push(buscar({ placa }));
  return Promise.all(consultas);
}

type Fila = Record<string, unknown>;

export async function buscarConductoresConSaldo(db: D1Database, escrito: string, abierta: string) {
  const q = escrito.replace(/\s+/g, ' ').trim().slice(0, 80);
  if (q.length < MINIMO_LETRAS) return { q, conductores: [], sobran: 0 };
  const listas = (await Promise.all([idsPorNombre(db, q), idsPorCelularOPlaca(db, q)])).flat();
  const todos = [...new Set(listas.flat())];
  if (!todos.length) return { q, conductores: [], sobran: 0 };
  const ids = todos.slice(0, MAX_IDS);
  // Primero se eligen las pocas filas (las de otras ciudades antes: las de la abierta ya están en su
  // lista) y solo a esas se les suma el saldo. Las columnas son las de `conductoresDeCiudad`.
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, u.telefono, r.conectado, e.zona_id, z.nombre AS ciudad, z.pais, z.moneda,
         (SELECT COALESCE(SUM(l.monto), 0) FROM libro l WHERE l.cuenta_id = u.id AND l.bolsillo = 'prepago' AND l.pais = z.pais AND l.moneda = z.moneda) AS saldo,
         (SELECT COALESCE(SUM(l.monto), 0) FROM libro l WHERE l.cuenta_id = u.id AND l.bolsillo = 'reservado' AND l.pais = z.pais AND l.moneda = z.moneda) AS reservado,
         (SELECT COALESCE(SUM(m.monto), 0) FROM movimientos m WHERE m.usuario_id = u.id) AS ganancias,
         (SELECT COUNT(*) FROM operaciones o WHERE o.conductor_id = u.id AND o.estado_general = 'terminada') AS carreras,
         (SELECT COUNT(*) FROM operaciones o WHERE o.conductor_id = u.id AND o.estado_general = 'terminada' AND o.actualizado_en > datetime('now', '-7 days')) AS carreras_7d,
         EXISTS (SELECT 1 FROM cargas_saldo_conductor c WHERE c.conductor_id = u.id AND c.tipo = 'regalo_nuevo') AS con_regalo,
         (SELECT group_concat(v.placa, ' ') FROM vehiculos v WHERE v.conductor_id = u.id AND v.placa != '') AS placas,
         ${sqlDeudaFiado('u.id', 'z.moneda')} AS debe
         FROM (SELECT u.id, ${ZONA_REAL_SQL} AS zona_id
                 FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id
                WHERE u.id IN (${ids.map(() => '?').join(', ')}) AND u.rol = 'repartidor' AND u.activo = 1
                ORDER BY (${ZONA_REAL_SQL} IS ?), u.nombre, u.id LIMIT ${MAX_ENCONTRADOS + 1}) e
         JOIN usuarios u ON u.id = e.id
         LEFT JOIN repartidores r ON r.usuario_id = u.id
         LEFT JOIN zonas z ON z.id = e.zona_id
        ORDER BY (e.zona_id IS ?), u.nombre, u.id`,
    )
    .bind(...ids, abierta, abierta)
    .all<Fila>();
  const filas = results.slice(0, MAX_ENCONTRADOS);
  const gerentes = await gerentesDeVarios(
    db,
    filas.map((f) => String(f.id)),
  );
  const conductores = filas.map((f) => {
    const carreras7d = Number(f.carreras_7d);
    const conectado = Number(f.conectado) === 1;
    const moneda = f.moneda == null ? null : String(f.moneda);
    return {
      id: String(f.id),
      nombre: String(f.nombre),
      // Sin ciudad todavía: no tiene moneda ni se le puede cargar (la carga responde lo mismo).
      zonaId: moneda === null ? null : String(f.zona_id),
      ciudad: f.ciudad == null ? null : String(f.ciudad),
      moneda,
      cargaMaxima: topesSaldoDe(moneda).cargaMaxima,
      conectado,
      activo: conectado || carreras7d > 0,
      saldo: Number(f.saldo),
      reservado: Number(f.reservado),
      ganancias: Number(f.ganancias),
      carreras: Number(f.carreras),
      carreras7d,
      regaloArranque: Number(f.con_regalo) === 1,
      celular: f.telefono == null ? '' : String(f.telefono),
      placas: f.placas == null ? '' : String(f.placas),
      debe: Number(f.debe),
      esGerente: gerentes.has(String(f.id)),
    };
  });
  const cortada =
    results.length > MAX_ENCONTRADOS ||
    todos.length > MAX_IDS ||
    listas.some((l) => l.length >= POR_INDICE);
  return { q, conductores, sobran: cortada ? 1 : 0 };
}

buscarConductorSaldo.get('/admin/conductores-ciudad/buscar', async (c) => {
  exigir(c, 'admin');
  c.header('cache-control', 'private, no-store');
  return c.json(
    await buscarConductoresConSaldo(
      base(c),
      c.req.query('q') ?? '',
      (c.req.query('abierta') ?? '').slice(0, 120),
    ),
  );
});

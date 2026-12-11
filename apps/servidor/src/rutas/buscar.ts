import { conPrioridad, idsConPublicidad } from '../prioridadComercio';
import { Hono } from 'hono';
import { z } from 'zod';
import { ETIQUETAS_DIETA, leerEtiquetasDieta, normalizar } from '@tumbite/compartido';
import type { Env } from '../env';
import { type Variables, base } from '../sesion';
import { ErrorDatos } from '../validar';
import { minutosPausa } from '../pausa';
import { aRestaurante, conCalificaciones, conHorarios } from './catalogo';
import { ZONA_INICIAL, zonaPara } from './zonas';
import { admiteCiudadInicial } from '../cuentaPais';
import { enTrozos } from '../trozos';
import { esDeRevision, veRestauranteDeRevision } from '../revisionAislada';

/**
 * Buscador real del inicio del cliente (18 oct 2026, «como los grandes»): restaurantes por nombre
 * o tipo de comida y platos por su nombre, en los dos idiomas, dentro de la ciudad de la persona.
 * Abiertos primero. La comparación se hace sin acentos ni mayúsculas, en memoria, sobre lo visible
 * de la ciudad (lo mismo que ve /datos/restaurantes): nada que no esté aprobado ni agotado sale.
 */
export const buscar = new Hono<{ Bindings: Env; Variables: Variables }>();

// C-FILTROS-DIETA: el texto es opcional si viene una marca de dieta; sin ninguno de los dos, 400.
const consulta = z.object({
  q: z.string().trim().max(60).optional(),
  dieta: z.enum(ETIQUETAS_DIETA).optional(),
  lat: z.coerce.number().finite().optional(),
  lng: z.coerce.number().finite().optional(),
});
const TOPE = 10;

type FilaPlato = {
  id: string;
  restaurante_id: string;
  nombre_es: string;
  nombre_en: string;
  categoria: string;
  categoria_en: string;
  precio_centavos: number;
  imagen: string | null;
  etiquetas: string | null;
};

buscar.get('/buscar', async (c) => {
  const q = consulta.safeParse(c.req.query());
  const qTexto = q.success && (q.data.q ?? '').length >= 2 ? (q.data.q ?? '') : '';
  if (!q.success || (!qTexto && !q.data.dieta))
    throw new ErrorDatos('Escribe al menos dos letras.', 'q', 400);
  const dieta = q.data.dieta;
  const db = base(c);
  const ingles = (c.req.header('x-idioma') ?? '').startsWith('en');
  const u = c.get('usuario');
  let zona: { id: string; nombre: string } | null = await zonaPara(db, q.data.lat, q.data.lng);
  if (!zona && q.data.lat == null && u) {
    const f = await db
      .prepare(
        'SELECT z.id, z.nombre FROM usuarios u JOIN zonas z ON z.id = u.zona_id WHERE u.id = ?',
      )
      .bind(u.id)
      .first<{ id: string; nombre: string }>();
    if (f) zona = f;
  }
  // Sin ubicación (la web sin permiso de GPS), la ciudad inicial, igual que /datos/restaurantes.
  // C-NUNCA-MIAMI-POR-DEFECTO: nunca a un pasajero de otro país.
  if (!zona && q.data.lat == null && (await admiteCiudadInicial(db, u?.id))) {
    const f = await db
      .prepare('SELECT id, nombre FROM zonas WHERE id = ?')
      .bind(ZONA_INICIAL)
      .first<{ id: string; nombre: string }>();
    if (f) zona = f;
  }
  if (!zona) return c.json({ zona: null, restaurantes: [], platos: [] });
  const texto = normalizar(qTexto);
  const { results } = await db
    .prepare(
      `SELECT * FROM restaurantes WHERE zona_id = ? AND estado = 'aprobado' AND tipo_comercio = 'restaurante'
       AND (NOT EXISTS (SELECT 1 FROM areas WHERE zona_id = ?1 AND estado <> 'borrador')
            OR area_id IN (SELECT id FROM areas WHERE zona_id = ?1 AND estado = 'activa'))
       ORDER BY abierto DESC, nombre`,
    )
    .bind(zona.id)
    .all<Record<string, unknown>>();
  // C-REVISION-AISLADA: el comercio de revisión no sale en la búsqueda (ni sus platos) para una cuenta normal.
  const veRevision = results.some(esDeRevision) ? await veRestauranteDeRevision(c) : true;
  const filas = veRevision ? results : results.filter((f) => !esDeRevision(f));
  const minutos = await minutosPausa(db);
  const todos = (await conHorarios(db, filas)).map((f) => aRestaurante(f, minutos));
  const porId = new Map(todos.map((r) => [r.id, r]));
  const abiertoPrimero = (a: { abiertoAhora?: boolean }, b: { abiertoAhora?: boolean }) =>
    Number(Boolean(b.abiertoAhora)) - Number(Boolean(a.abiertoAhora));
  // C-COMISION-10-13: dentro de los abiertos, primero los comercios en su etapa del 13 %.
  let restaurantes = conPrioridad(
    todos
      .filter((r) => dieta || normalizar(`${r.nombre} ${r.categoria}`).includes(texto))
      .sort(abiertoPrimero),
    idsConPublicidad(filas),
  );

  let platos: {
    id: string;
    nombre: string;
    precioCentavos: number;
    imagen: string | null;
    restauranteId: string;
    restauranteNombre: string;
    abiertoAhora: boolean;
    etiquetas: string[];
    /** C-MONEDA-RECORRIDO: la moneda del restaurante (el precio va en su unidad menor). */
    moneda: string;
  }[] = [];
  if (todos.length) {
    // C-LIMITE-PARAMETROS: en trozos (D1 acepta 100 parámetros por consulta).
    const filas = (
      await enTrozos(
        todos.map((r) => r.id),
        async (trozo, marcas) =>
          (
            await db
              .prepare(
                `SELECT id, restaurante_id, nombre_es, nombre_en, categoria, categoria_en, precio_centavos, imagen, etiquetas, orden
                   FROM platos WHERE restaurante_id IN (${marcas}) AND disponible = 1 AND eliminado = 0
                  ORDER BY orden, nombre_es LIMIT 2000`,
              )
              .bind(...trozo)
              .all<FilaPlato & { orden: number | null }>()
          ).results,
      )
    )
      .sort(
        (a, b) =>
          Number(a.orden ?? 0) - Number(b.orden ?? 0) || a.nombre_es.localeCompare(b.nombre_es),
      )
      .slice(0, 2000);
    const conMarca = dieta
      ? filas.filter((p) => leerEtiquetasDieta(p.etiquetas).includes(dieta))
      : filas;
    // Con marca, el restaurante sale solo si tiene al menos un plato con ella (y su texto, si lo hay).
    if (dieta) {
      const conPlato = new Set(conMarca.map((p) => p.restaurante_id));
      restaurantes = restaurantes.filter(
        (r) =>
          conPlato.has(r.id) &&
          (!texto ||
            normalizar(`${r.nombre} ${r.categoria}`).includes(texto) ||
            conMarca.some(
              (p) =>
                p.restaurante_id === r.id &&
                normalizar(
                  `${p.nombre_es} ${p.nombre_en} ${p.categoria} ${p.categoria_en}`,
                ).includes(texto),
            )),
      );
    }
    platos = conMarca
      .filter((p) =>
        normalizar(`${p.nombre_es} ${p.nombre_en} ${p.categoria} ${p.categoria_en}`).includes(
          texto,
        ),
      )
      .map((p) => {
        const r = porId.get(p.restaurante_id);
        return {
          id: p.id,
          nombre: (ingles ? p.nombre_en : p.nombre_es) || p.nombre_es,
          precioCentavos: p.precio_centavos,
          imagen: p.imagen,
          restauranteId: p.restaurante_id,
          restauranteNombre: r?.nombre ?? '',
          abiertoAhora: Boolean(r?.abiertoAhora),
          moneda: r?.moneda ?? 'USD',
          etiquetas: leerEtiquetasDieta(p.etiquetas),
        };
      })
      .sort(abiertoPrimero)
      .slice(0, TOPE);
  }
  c.header('cache-control', 'private, max-age=30');
  return c.json({
    zona: { id: zona.id, nombre: zona.nombre },
    restaurantes: await conCalificaciones(db, restaurantes.slice(0, TOPE)),
    platos,
  });
});

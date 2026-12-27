import { conPrioridad, idsConPublicidad } from '../prioridadComercio';
import { comisionesFijasPorZona, fijaDeZona } from '../comisionComercio';
import { anotarComercioDeGerente } from '../ciudadDeSuGerente';
import { avisarComidaAbierta, avisarSiAbreComida, sqlTieneQueVender } from '../servicioSinOferta';
import { SQL_COMERCIO_PARA_PERSONA, revisarComercio } from '../revisorComercios';
import { darRegaloComercioNuevo } from '../regaloComercio';
import { repetidosDeComercios } from '../comercioRepetido';
import { conPatrocinados } from '../anuncios';
import { promocionesVigentes } from '../promociones';
import { Hono } from 'hono';
import { exigirTipoComercioAbierto } from '../tiendasEncendidas';
import { areaPara } from '../territorio';
import { z } from 'zod';
import {
  ESTADOS_RESTAURANTE,
  MONEDA_REFERENCIA,
  PLANES,
  type Plato,
  type Restaurante,
  distanciaKm,
  abiertoPorHorario,
  listaActivacion,
  pendientesActivacion,
  textoActivacion,
  esquemaGrupos,
  esquemaHorarios,
  type Turno,
  type GrupoOpciones,
  geohash,
  esquemaMiRestaurante,
  esquemaPlato,
  conSenal,
  PAUSA_SIN_SENAL_MINUTOS,
  fechaLocal,
  franjasProgramables,
  textoFranja,
  leerEtiquetasDieta,
  type CalificacionPublica,
  type VentanaCategoria,
  categoriaEnHorario,
  MAX_FILAS_MENU,
  leerPlanillaMenu,
  calificacionPublica,
  paisDelCodigoZona,
  contarMasPedidos,
  resumenGusto,
  comisionRestaurante,
  inicioComisionRestaurante,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { nuevoId } from '../cripto';
import { type Ctx, type Variables, base, exigir } from '../sesion';
import { ZONA_INICIAL, zonaPara, zonaParaCuenta } from './zonas';
import { kycAprobado } from './kyc';
import { limitesDelDia } from './operacion';
import { exigirFotoPropia } from '../fotoPropia';
import { ErrorDatos, leerCuerpo } from '../validar';
import { avisoRestauranteNuevoAlAdmin, correoEstadoRestaurante } from '../avisos';
import { minutosPausa } from '../pausa';
import { restauranteDe } from './restauranteMas';
import { enTrozos } from '../trozos';
import { topesDeZona } from '../internacional/tarifas';
import { cuentaRestauranteVigente, usaPagoRestaurante } from '../internacional/pagoComida';
import { paisDeZona } from '../internacional/paises';
import { idiomaDeLaPeticion } from '../mensajesEn';
import { propinasDePais, tarifasDeZona } from '../internacional/tarifas';
import { tasaVigente } from './tasasReferencia';
import { leerConfigDinero } from './dinero';
import { accesoDe, alcanceObjetoSql } from '../accesoInterno';
import { sqlFiltroCuentas } from './cuentaPrueba';
import { esDeRevision } from '../revisionAislada';
import { traducirDespues } from '../traduccionMenu';
import { patronLike } from '../limitesD1';

export const catalogo = new Hono<{ Bindings: Env; Variables: Variables }>();

type FilaRest = Record<string, unknown>;

export function aRestaurante(f: FilaRest, minutosPausa = PAUSA_SIN_SENAL_MINUTOS): Restaurante {
  const horarios = (f.horarios as Turno[] | undefined) ?? [];
  const zonaHoraria = String(f.zona_horaria ?? 'America/New_York');
  return {
    id: String(f.id),
    nombre: String(f.nombre),
    tipoComercio: String(f.tipo_comercio ?? 'restaurante'),
    creadoEn: (f.creado_en as string | null) ?? null,
    horarios,
    zonaHoraria,
    // C-PAUSA-SIN-SENAL: abierto, en horario y con su app o panel escuchando pedidos.
    // Festivos y cierres (auditoría final, punto 20): ese día no se recibe aunque esté en horario.
    abiertoAhora:
      Number(f.abierto) === 1 &&
      !((f.cierres as string[] | undefined) ?? []).includes(fechaLocal(zonaHoraria)) &&
      abiertoPorHorario(horarios, zonaHoraria) &&
      // C-REVISOR-SIN-TRATO-ESPECIAL: sin excepción de señal para ningún comercio.
      conSenal(f.senal_en as string | null, new Date(), minutosPausa),
    descripcionEs: String(f.descripcion_es ?? ''),
    descripcionEn: String(f.descripcion_en ?? ''),
    categoria: String(f.categoria ?? ''),
    telefono: String(f.telefono ?? ''),
    direccion: String(f.direccion ?? ''),
    lat: f.lat == null ? null : Number(f.lat),
    lng: f.lng == null ? null : Number(f.lng),
    imagen: (f.imagen as string | null) ?? null,
    plan: f.plan as Restaurante['plan'],
    estado: f.estado as Restaurante['estado'],
    abierto: Number(f.abierto) === 1,
    tiempoPrepMin: Number(f.tiempo_prep_min),
    aceptarSolo: Number(f.aceptar_solo ?? 0) === 1,
    regalosPb: Number(f.regalos_pb),
    // C-MONEDA-RECORRIDO: la moneda de su zona (precios del menú y del carrito en esa unidad menor).
    moneda: String(f.zona_moneda ?? 'USD'),
    // C-DISTANCIA-POR-PAIS: el país del servicio decide millas o kilómetros en las apps.
    pais: (f.zona_pais as string | null) ?? paisDelCodigoZona(f.zona_id as string | null),
  };
}

export function aPlato(f: FilaRest): Plato {
  return {
    id: String(f.id),
    restauranteId: String(f.restaurante_id),
    nombreEs: String(f.nombre_es),
    nombreEn: String(f.nombre_en ?? ''),
    descripcionEs: String(f.descripcion_es ?? ''),
    descripcionEn: String(f.descripcion_en ?? ''),
    categoria: String(f.categoria ?? ''),
    categoriaEn: String(f.categoria_en ?? ''),
    precioCentavos: Number(f.precio_centavos),
    imagen: (f.imagen as string | null) ?? null,
    disponible: Number(f.disponible) === 1,
    agotadoHasta: (f.agotado_hasta as string | null) ?? null,
    requiereEdad: Number(f.requiere_edad ?? 0) === 1,
    etiquetas: leerEtiquetasDieta(f.etiquetas),
    calorias: f.calorias == null ? null : Number(f.calorias),
  };
}

/** Los turnos de uno o varios restaurantes, y la zona horaria de su zona. */
/** El orden del menú: las categorías como las ordenó el restaurante (las demás al final) y dentro, por «orden». */
export function ordenarPlatos(rest: FilaRest, platos: FilaRest[]): FilaRest[] {
  const orden = ((): string[] => {
    try {
      return JSON.parse(String(rest.categorias_orden ?? '[]')) as string[];
    } catch {
      return [];
    }
  })();
  const pos = new Map(orden.map((c, i) => [c, i]));
  const indice = (p: FilaRest) => pos.get(String(p.categoria ?? '')) ?? 1_000_000;
  return [...platos].sort(
    (a, b) =>
      indice(a) - indice(b) ||
      String(a.categoria ?? '').localeCompare(String(b.categoria ?? '')) ||
      Number(a.orden ?? 0) - Number(b.orden ?? 0) ||
      String(a.nombre_es).localeCompare(String(b.nombre_es)),
  );
}

/**
 * C-CALIFICACION-PUBLICA: el promedio y la cuenta de opiniones de pedidos verificados de cada
 * restaurante; con menos de 10, null (la app dice «Nuevo»), como DoorDash y Uber Eats.
 */
export async function conCalificaciones<R extends { id: string }>(
  db: D1Database,
  lista: R[],
): Promise<(R & { calificacion: CalificacionPublica | null })[]> {
  if (!lista.length) return [];
  const filas = await enTrozos(
    lista.map((r) => r.id),
    async (trozo, marcas) =>
      (
        await db
          .prepare(
            `SELECT p.restaurante_id AS id, AVG(c.estrellas_restaurante) AS promedio, COUNT(*) AS n
               FROM calificaciones c JOIN pedidos p ON p.id = c.pedido_id
              WHERE p.restaurante_id IN (${marcas}) AND c.estrellas_restaurante IS NOT NULL
              GROUP BY p.restaurante_id`,
          )
          .bind(...trozo)
          .all<{ id: string; promedio: number; n: number }>()
      ).results,
  );
  const por = new Map(filas.map((f) => [f.id, calificacionPublica(f.promedio, f.n)]));
  return lista.map((r) => ({ ...r, calificacion: por.get(r.id) ?? null }));
}

export async function conHorarios(db: D1Database, filas: FilaRest[]): Promise<FilaRest[]> {
  if (!filas.length) return filas;
  const ids = filas.map((f) => String(f.id));
  // C-LIMITE-PARAMETROS: en trozos (D1 acepta 100 parámetros por consulta).
  const cierres = await enTrozos(
    ids,
    async (trozo, marcas) =>
      (
        await db
          .prepare(
            `SELECT restaurante_id, fecha FROM cierres_restaurante WHERE restaurante_id IN (${marcas}) AND fecha >= date('now', '-1 day')`,
          )
          .bind(...trozo)
          .all<{ restaurante_id: string; fecha: string }>()
      ).results,
  );
  const turnos = (
    await enTrozos(
      ids,
      async (trozo, marcas) =>
        (
          await db
            .prepare(
              `SELECT restaurante_id, dia, abre, cierra FROM horarios_restaurante WHERE restaurante_id IN (${marcas})`,
            )
            .bind(...trozo)
            .all<{ restaurante_id: string; dia: number; abre: string; cierra: string }>()
        ).results,
    )
  ).sort((a, b) => Number(a.dia) - Number(b.dia) || a.abre.localeCompare(b.abre));
  const { results: zonas } = await db
    .prepare('SELECT id, zona_horaria, moneda, pais FROM zonas')
    .all<{ id: string; zona_horaria: string; moneda: string | null; pais: string | null }>();
  const tz = new Map(zonas.map((z) => [z.id, z.zona_horaria]));
  const monedas = new Map(zonas.map((z) => [z.id, z.moneda || 'USD']));
  const paises = new Map(zonas.map((z) => [z.id, z.pais]));
  return filas.map((f) => ({
    ...f,
    horarios: turnos
      .filter((t) => t.restaurante_id === String(f.id))
      .map((t) => ({ dia: Number(t.dia), abre: t.abre, cierra: t.cierra })),
    zona_horaria: tz.get(String(f.zona_id)) ?? 'America/New_York',
    zona_moneda: monedas.get(String(f.zona_id)) ?? 'USD',
    zona_pais: paises.get(String(f.zona_id)) ?? null,
    cierres: cierres.filter((x) => x.restaurante_id === String(f.id)).map((x) => x.fecha),
  }));
}

/** Los grupos de opciones de varios platos, listos para pegar en cada plato. */
export async function gruposDe(
  db: D1Database,
  platoIds: string[],
): Promise<Map<string, GrupoOpciones[]>> {
  const mapa = new Map<string, GrupoOpciones[]>();
  if (!platoIds.length) return mapa;
  const porOrden = (a: FilaRest, b: FilaRest) => Number(a.orden) - Number(b.orden);
  const grupos = (
    await enTrozos(
      platoIds,
      async (trozo, marcas) =>
        (
          await db
            .prepare(`SELECT * FROM grupos_opciones WHERE plato_id IN (${marcas})`)
            .bind(...trozo)
            .all<FilaRest>()
        ).results,
    )
  ).sort(porOrden);
  if (!grupos.length) return mapa;
  const gids = grupos.map((g) => String(g.id));
  const opciones = (
    await enTrozos(
      gids,
      async (trozo, marcas) =>
        (
          await db
            .prepare(`SELECT * FROM opciones WHERE grupo_id IN (${marcas})`)
            .bind(...trozo)
            .all<FilaRest>()
        ).results,
    )
  ).sort(porOrden);
  // C-OPCIONES-ANIDADAS: un grupo que alguna opción abre es anidado (no se muestra suelto).
  const abiertos = new Set(
    opciones
      .map((o) => o.abre_grupo_id)
      .filter(Boolean)
      .map(String),
  );
  for (const g of grupos) {
    const lista = mapa.get(String(g.plato_id)) ?? [];
    lista.push({
      id: String(g.id),
      nombreEs: String(g.nombre_es),
      nombreEn: String(g.nombre_en ?? ''),
      minimo: Number(g.minimo),
      maximo: Number(g.maximo),
      ...(abiertos.has(String(g.id)) ? { anidado: true } : {}),
      opciones: opciones
        .filter((o) => String(o.grupo_id) === String(g.id))
        .map((o) => ({
          id: String(o.id),
          nombreEs: String(o.nombre_es),
          nombreEn: String(o.nombre_en ?? ''),
          precioCentavos: Number(o.precio_centavos),
          disponible: Number(o.disponible) === 1,
          ...(o.abre_grupo_id ? { abreGrupoId: String(o.abre_grupo_id) } : {}),
        })),
    });
    mapa.set(String(g.plato_id), lista);
  }
  return mapa;
}

async function platosConGrupos(db: D1Database, filas: FilaRest[]): Promise<Plato[]> {
  const grupos = await gruposDe(
    db,
    filas.map((f) => String(f.id)),
  );
  return filas.map((f) => ({ ...aPlato(f), grupos: grupos.get(String(f.id)) ?? [] }));
}

// ---------- Público ----------

/**
 * Las tarifas con que la app calcula el carrito. Sin restaurante, la configuración global (EE. UU.,
 * como siempre). Con ?restauranteId=, las del país de SU zona y su moneda (C-MONEDA-RECORRIDO):
 * las mismas que usará el servidor al crear el pedido. Un país sin tarifas responde 409.
 */
catalogo.get('/config-dinero', async (c) => {
  const db = base(c);
  const rid = c.req.query('restauranteId');
  if (!rid) return c.json({ config: await leerConfigDinero(db), planes: PLANES });
  const f = await db
    .prepare("SELECT zona_id FROM restaurantes WHERE id = ? AND estado = 'aprobado'")
    .bind(rid)
    .first<{ zona_id: string | null }>();
  if (!f) throw new ErrorDatos('Este restaurante no está disponible.', undefined, 404);
  const t = await tarifasDeZona(db, String(f.zona_id ?? ZONA_INICIAL));
  // C-COMIDA-VENEZUELA: las propinas sugeridas del país y la tasa del día para el equivalente en
  // bolívares (solo informativo; la app lo calcula sobre su total con `referenciaConTasa`).
  const tasa = t.moneda === 'USD' && t.pais !== 'US' ? await tasaVigente(db, t.pais) : null;
  return c.json({
    config: t.config,
    moneda: t.moneda,
    pais: t.pais,
    planes: PLANES,
    propinasPb: await propinasDePais(db, t.pais),
    tasaReferencia: tasa
      ? { moneda: MONEDA_REFERENCIA.get(t.pais) ?? 'VES', tasa: tasa.tasa, fecha: tasa.fecha }
      : null,
  });
});

/**
 * C-LECTURAS-CATALOGO (14 nov 2026): los turnos, los cierres y la zona de los restaurantes del
 * listado sin leer una fila más por restaurante. Los turnos salen del resumen de cada fila
 * (`horarios_json`, al día por disparadores: resumenCatalogo.ts); los cierres que vienen, por su
 * índice de fecha (pocos, de todos los restaurantes); la zona, solo la que aparece. Deja cada fila
 * EXACTAMENTE como `conHorarios` (mismos turnos en el mismo orden, misma zona horaria y moneda).
 */
async function turnosDelListado(db: D1Database, filas: FilaRest[]): Promise<FilaRest[]> {
  if (!filas.length) return filas;
  const ids = new Set(filas.map((f) => String(f.id)));
  const zonasIds = [...new Set(filas.map((f) => String(f.zona_id)))];
  const zonas = await enTrozos(
    zonasIds,
    async (trozo, marcas) =>
      (
        await db
          .prepare(`SELECT id, zona_horaria, moneda, pais FROM zonas WHERE id IN (${marcas})`)
          .bind(...trozo)
          .all<{ id: string; zona_horaria: string; moneda: string | null; pais: string | null }>()
      ).results,
  );
  const { results: cierres } = await db
    .prepare(
      // Sin ORDER BY: así SQLite va por el índice de fecha (el orden se pone aquí abajo).
      "SELECT restaurante_id, fecha FROM cierres_restaurante WHERE fecha >= date('now', '-1 day')",
    )
    .all<{ restaurante_id: string; fecha: string }>();
  const cierresDe = new Map<string, string[]>();
  cierres.sort((x, y) => x.fecha.localeCompare(y.fecha));
  for (const x of cierres) {
    if (!ids.has(x.restaurante_id)) continue;
    cierresDe.set(x.restaurante_id, [...(cierresDe.get(x.restaurante_id) ?? []), x.fecha]);
  }
  const tz = new Map(zonas.map((z) => [z.id, z.zona_horaria]));
  const monedas = new Map(zonas.map((z) => [z.id, z.moneda || 'USD']));
  const paises = new Map(zonas.map((z) => [z.id, z.pais]));
  const turnosDe = (f: FilaRest) => {
    let lista: { dia: number; abre: string; cierra: string }[] = [];
    try {
      lista = JSON.parse(String(f.horarios_json ?? '[]')) as typeof lista;
    } catch {
      lista = [];
    }
    return lista
      .map((t) => ({ dia: Number(t.dia), abre: String(t.abre), cierra: String(t.cierra) }))
      .sort((a, b) => a.dia - b.dia || a.abre.localeCompare(b.abre));
  };
  return filas.map((f) => ({
    ...f,
    horarios: turnosDe(f),
    zona_horaria: tz.get(String(f.zona_id)) ?? 'America/New_York',
    zona_moneda: monedas.get(String(f.zona_id)) ?? 'USD',
    zona_pais: paises.get(String(f.zona_id)) ?? null,
    cierres: cierresDe.get(String(f.id)) ?? [],
  }));
}

/** La calificación pública de una fila de restaurante, desde su resumen (C-CALIFICACION-PUBLICA). */
const calificacionDeFila = (f: FilaRest): CalificacionPublica | null => {
  const n = Number(f.calif_n ?? 0);
  return calificacionPublica(n > 0 ? Number(f.calif_suma ?? 0) / n : null, n);
};

/** Página del listado (opcional, para las apps nuevas): `?limite=30&desde=0`. Sin `limite`, todo. */
const esquemaPagina = z.object({
  limite: z.coerce.number().int().min(1).max(100).optional(),
  desde: z.coerce.number().int().min(0).max(100_000).default(0),
});

catalogo.get('/restaurantes', async (c) => {
  const lat = Number(c.req.query('lat'));
  const lng = Number(c.req.query('lng'));
  const db = base(c);
  const tieneCoords = Number.isFinite(lat) && Number.isFinite(lng);
  // La zona sale de las coordenadas (o se pide por código). Sin coordenadas, la zona inicial.
  const zonaPedida = c.req.query('zona');
  const zona = zonaPedida
    ? { id: zonaPedida }
    : tieneCoords
      ? await zonaParaCuenta(db, c.get('usuario')?.id, lat, lng)
      : { id: ZONA_INICIAL };
  if (!zona) return c.json({ restaurantes: [], zona: null, fueraDeZona: true });
  const pagina = esquemaPagina.safeParse({
    limite: c.req.query('limite') || undefined,
    desde: c.req.query('desde') || undefined,
  });
  const { limite, desde } = pagina.success ? pagina.data : { limite: undefined, desde: 0 };
  // C-LECTURAS-CATALOGO: una fila por restaurante de la zona (por el índice zona + estado), con su
  // resumen de turnos y calificaciones. Nada recorre los pedidos.
  const { results } = await db
    .prepare(
      `SELECT * FROM restaurantes WHERE zona_id = ? AND estado = 'aprobado'
       -- C-TIENDAS-CATALOGO: las tiendas (mercado, farmacia…) no salen entre los restaurantes.
       AND tipo_comercio = 'restaurante'
       -- C-COMIDA-CON-CARTA: sin un plato cargado no se le muestra al cliente (nada que pedir).
       AND ${sqlTieneQueVender('restaurantes')}
       AND (NOT EXISTS (SELECT 1 FROM areas WHERE zona_id = ?1 AND estado <> 'borrador')
            OR area_id IN (SELECT id FROM areas WHERE zona_id = ?1 AND estado = 'activa'))
       ORDER BY abierto DESC, nombre`,
    )
    .bind(zona.id)
    .all<FilaRest>();
  // C-REVISOR-SIN-TRATO-ESPECIAL: el comercio de revisión no sale para NADIE (ni sin sesión ni para la
  // cuenta de revisión): todos ven el mismo listado.
  const filas = results.filter((f) => !esDeRevision(f));
  const minutos = await minutosPausa(db);
  let lista = (await turnosDelListado(db, filas)).map((f) => ({
    ...aRestaurante(f, minutos),
    calificacion: calificacionDeFila(f),
  }));
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    lista = lista
      .map((r) =>
        r.lat != null && r.lng != null
          ? {
              ...r,
              distanciaKm:
                Math.round(distanciaKm({ lat, lng }, { lat: r.lat, lng: r.lng }) * 10) / 10,
            }
          : r,
      )
      .sort(
        (a, b) =>
          Number(b.abiertoAhora) - Number(a.abiertoAhora) ||
          (a.distanciaKm ?? 999) - (b.distanciaKm ?? 999),
      );
  }
  // C-COMISION-10-13: los comercios en su etapa del 13 % suben solos (prioridad pagada con ese 3 %).
  lista = conPrioridad(lista, idsConPublicidad(filas));
  // C-ANUNCIOS: hasta dos patrocinados primero, con su etiqueta (apagado con precio en cero).
  const conAnuncios = await conPatrocinados(db, lista);
  const vista = limite ? conAnuncios.slice(desde, desde + limite) : conAnuncios;
  // C-PROMO-RESTAURANTE: la insignia de su promoción (la más nueva; apagadas, ninguna).
  const promos = await promocionesVigentes(
    db,
    vista.map((r) => r.id),
  );
  return c.json({
    restaurantes: vista.map((r) => {
      const suyas = promos.get(r.id);
      return suyas ? { ...r, promocion: suyas[0], promociones: suyas } : r;
    }),
    zona: { id: zona.id },
    fueraDeZona: false,
    ...(limite
      ? {
          pagina: {
            desde,
            limite,
            total: conAnuncios.length,
            siguiente: desde + limite < conAnuncios.length ? desde + limite : null,
          },
        }
      : {}),
  });
});

catalogo.get('/restaurantes/:id', async (c) => {
  const db = base(c);
  const f = await db
    .prepare("SELECT * FROM restaurantes WHERE id = ? AND estado = 'aprobado'")
    .bind(c.req.param('id'))
    .first<FilaRest>();
  if (!f) throw new ErrorDatos('Este restaurante no está disponible.', undefined, 404);
  // C-MENU-RAPIDO (4 nov 2026): lo que no depende entre sí va a la base a la vez (antes, ~12 viajes
  // seguidos: 3 a 5 segundos en el celular). Tres tandas: el restaurante, todo lo suyo, y lo que
  // necesita la zona horaria y la pausa.
  const [platosFila, conHs, pausa, ventanas, entregadosR, votosR, promosMapa] = await Promise.all([
    db
      .prepare(
        'SELECT * FROM platos WHERE restaurante_id = ? AND eliminado = 0 AND disponible = 1 ORDER BY categoria, orden, nombre_es',
      )
      .bind(f.id)
      .all<FilaRest>(),
    conHorarios(db, [f]),
    minutosPausa(db),
    // C-MENU-HORARIO: lo que está fuera de su franja no se muestra; la app dice cuándo vuelve.
    ventanasDe(db, String(f.id)),
    // C-MAS-PEDIDOS: los platos más pedidos de los últimos 30 días (solo los que hoy se pueden pedir).
    db
      .prepare(
        "SELECT lineas_json FROM pedidos WHERE restaurante_id = ? AND estado = 'entregado' AND pagado_en >= datetime('now','-30 days')",
      )
      .bind(f.id)
      .all<{ lineas_json: string }>(),
    // C-GUSTO-PLATOS: «Le gustó al N %» por plato, con cinco votos o más.
    db
      .prepare(
        'SELECT plato_id AS platoId, gusta FROM calificaciones_platos WHERE restaurante_id = ?',
      )
      .bind(f.id)
      .all<{ platoId: string; gusta: number }>(),
    // C-PROMO-RESTAURANTE: sus promociones vigentes (la app muestra la insignia y las aplica igual
    // que el servidor al cobrar).
    promocionesVigentes(db, [String(f.id)]),
  ]);
  const results = platosFila.results;
  const entregados = entregadosR.results;
  const votos = votosR.results;
  const base_ = aRestaurante(conHs[0]!, pausa);
  const zona = base_.zonaHoraria ?? 'America/New_York';
  const fueraDeHorario = ventanas.filter((v) => !categoriaEnHorario(v, zona));
  const fuera = new Set(fueraDeHorario.map((v) => v.categoria));
  const visibles = ordenarPlatos(f, results).filter((p) => !fuera.has(String(p.categoria ?? '')));
  const visiblesIds = new Set(visibles.map((p) => String(p.id)));
  const promociones = promosMapa.get(String(f.id)) ?? [];
  const [[restaurante], platos] = await Promise.all([
    conCalificaciones(db, [base_]),
    platosConGrupos(db, visibles),
  ]);
  // C-MENU-RAPIDO: la ficha es igual para todos (sin datos de la cuenta): el borde de la red la
  // guarda 30 s y la sirve vieja hasta 2 min mientras la renueva. Lo que se cobra, el servidor lo
  // vuelve a comprobar al pagar.
  c.header('Cache-Control', 'public, max-age=0, s-maxage=30, stale-while-revalidate=120');
  return c.json({
    restaurante,
    promociones,
    fueraDeHorario,
    gustoPlatos: resumenGusto(votos.filter((v) => visiblesIds.has(v.platoId))),
    masPedidos: contarMasPedidos(
      entregados.map((x) => String(x.lineas_json ?? '[]')),
      new Set(visibles.map((p) => String(p.id))),
    ),
    platos,
  });
});

/**
 * C-CALIFICACION-PUBLICA: las reseñas que ve el cliente en la ficha (las 20 más nuevas con
 * comentario, con la respuesta del restaurante). Solo el nombre de pila; nada del pedido.
 */
catalogo.get('/restaurantes/:id/resenas', async (c) => {
  const db = base(c);
  const f = await db
    .prepare("SELECT id FROM restaurantes WHERE id = ? AND estado = 'aprobado'")
    .bind(c.req.param('id'))
    .first<{ id: string }>();
  if (!f) throw new ErrorDatos('Este restaurante no está disponible.', undefined, 404);
  const calificacion = (await conCalificaciones(db, [f]))[0]?.calificacion ?? null;
  if (!calificacion) return c.json({ calificacion: null, resenas: [] });
  const { results } = await db
    .prepare(
      // C-MODERACION: cada reseña lleva su número (para «Reportar») y no salen las que el equipo o el
      // filtro ocultaron; una respuesta oculta del restaurante tampoco.
      `SELECT c.rowid AS id, c.estrellas_restaurante AS estrellas, c.comentario, c.creado_en, u.nombre,
              CASE WHEN EXISTS (SELECT 1 FROM contenido_oculto o WHERE o.tipo = 'respuesta_resena' AND o.ref = c.pedido_id)
                   THEN NULL ELSE c.respuesta END AS respuesta
         FROM calificaciones c JOIN pedidos p ON p.id = c.pedido_id JOIN usuarios u ON u.id = p.cliente_id
        WHERE p.restaurante_id = ? AND c.estrellas_restaurante IS NOT NULL AND TRIM(c.comentario) <> ''
          AND NOT EXISTS (SELECT 1 FROM contenido_oculto o WHERE o.tipo = 'resena' AND o.ref = c.pedido_id)
        ORDER BY c.creado_en DESC LIMIT 20`,
    )
    .bind(f.id)
    .all<{
      id: number;
      estrellas: number;
      comentario: string;
      respuesta: string | null;
      creado_en: string;
      nombre: string;
    }>();
  // C-MODERACION: una reseña ocultada deja de verse en un minuto como mucho.
  c.header('cache-control', 'public, max-age=60');
  return c.json({
    calificacion,
    resenas: results.map((x) => ({
      id: Number(x.id),
      cliente: String(x.nombre ?? '').split(' ')[0],
      estrellas: Number(x.estrellas),
      comentario: x.comentario,
      respuesta: x.respuesta ?? null,
      fecha: x.creado_en,
    })),
  });
});

/**
 * C-PEDIDO-PROGRAMADO: las franjas de 30 minutos que se pueden elegir en el carrito (restaurante o
 * tienda), con el texto ya escrito en la hora del comercio. Respeta horarios y festivos.
 */
catalogo.get('/restaurantes/:id/franjas', async (c) => {
  const db = base(c);
  const f = await db
    .prepare("SELECT * FROM restaurantes WHERE id = ? AND estado = 'aprobado'")
    .bind(c.req.param('id'))
    .first<FilaRest>();
  if (!f) throw new ErrorDatos('Este restaurante no está disponible.', undefined, 404);
  const [conH] = await conHorarios(db, [f]);
  const zona = String(conH!.zona_horaria ?? 'America/New_York');
  const franjas = franjasProgramables(
    (conH!.horarios as Turno[] | undefined) ?? [],
    zona,
    new Date(),
    (conH!.cierres as string[] | undefined) ?? [],
  );
  return c.json({
    zonaHoraria: zona,
    franjas: franjas.map((d) => ({
      inicio: d.toISOString(),
      es: textoFranja(d, zona, 'es'),
      en: textoFranja(d, zona, 'en'),
    })),
  });
});

// ---------- Dueño del restaurante ----------

async function miRestaurante(db: D1Database, duenoId: string) {
  return db
    .prepare(
      'SELECT * FROM restaurantes WHERE (dueno_id = ?1 OR id IN (SELECT restaurante_id FROM miembros_restaurante WHERE usuario_id = ?1))',
    )
    .bind(duenoId)
    .first<FilaRest>();
}

/** La lista de activación: qué le falta al restaurante antes de poder abrir. */
async function activacionDe(db: D1Database, f: FilaRest) {
  const n = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM horarios_restaurante h WHERE h.restaurante_id = ?1) AS turnos,
        (SELECT COUNT(*) FROM platos p WHERE p.restaurante_id = ?1 AND p.eliminado = 0 AND p.disponible = 1 AND p.precio_centavos > 0)
          -- C-TIENDAS-VITRINA: en una tienda, lo vendible son los productos de su catálogo.
          + (SELECT COUNT(*) FROM catalogo_ofertas o WHERE o.comercio_id = ?1 AND o.disponible = 1 AND o.precio > 0) AS vendibles,
        (SELECT COUNT(*) FROM platos p WHERE p.restaurante_id = ?1 AND p.eliminado = 0 AND p.disponible = 1 AND p.precio_centavos > 0 AND p.imagen IS NOT NULL AND p.imagen != '')
          + (SELECT COUNT(*) FROM catalogo_ofertas o JOIN catalogo_productos cp ON cp.id = o.producto_id
              WHERE o.comercio_id = ?1 AND o.disponible = 1 AND o.precio > 0 AND cp.imagen IS NOT NULL AND cp.imagen != '') AS con_foto,
        (SELECT COUNT(*) FROM cuentas_stripe s WHERE s.usuario_id = ?2 AND s.pagos_activos = 1) AS cobro`,
    )
    .bind(String(f.id), String(f.dueno_id))
    .first<{ turnos: number; vendibles: number; con_foto: number; cobro: number }>();
  // C-COMERCIO-LISTA-UNICA: donde el cliente le paga directo al comercio, la cuenta que vale es la
  // suya de ese país y sin ella no se abre (el pedido se rechaza en `exigirCuentaRestaurante`).
  // Se lee el país con `paisDeZona`, que nunca rechaza: `tarifasDeZona` da 409 en un país sin tarifas
  // y tumbaría el alta de ese comercio.
  const { pais } = await paisDeZona(db, String(f.zona_id ?? ZONA_INICIAL));
  const cobroExigido = await usaPagoRestaurante(db, pais);
  const cobroConectado = cobroExigido
    ? (await cuentaRestauranteVigente(db, String(f.id), pais)) != null
    : Number(n?.cobro ?? 0) > 0;
  return listaActivacion({
    telefono: String(f.telefono ?? ''),
    lat: f.lat == null ? null : Number(f.lat),
    lng: f.lng == null ? null : Number(f.lng),
    turnos: Number(n?.turnos ?? 0),
    platosVendibles: Number(n?.vendibles ?? 0),
    platosConFoto: Number(n?.con_foto ?? 0),
    cobroConectado,
    portada: String(f.imagen ?? '').trim().length > 0,
    portadaExigida: String(f.estado) !== 'aprobado',
    cobroExigido,
  });
}

/** C-DISPONIBLE-MUNDO: ¿el local cae en una ciudad encendida? Solo informa; nunca bloquea. */
async function coberturaDelLocal(
  db: D1Database,
  lat: number | null,
  lng: number | null,
): Promise<'dentro' | 'fuera' | 'sin_punto'> {
  if (lat == null || lng == null) return 'sin_punto';
  return (await zonaPara(db, lat, lng, true)) ? 'dentro' : 'fuera';
}

catalogo.get('/mi-restaurante', async (c) => {
  const u = exigir(c, 'restaurante');
  const db = base(c);
  const f = await miRestaurante(db, u.id);
  if (!f) return c.json({ restaurante: null, platos: [] });
  const { results } = await db
    .prepare(
      'SELECT * FROM platos WHERE restaurante_id = ? AND eliminado = 0 ORDER BY categoria, orden, nombre_es',
    )
    .bind(f.id)
    .all<FilaRest>();
  const [conH] = await conHorarios(db, [f]);
  return c.json({
    restaurante: { ...aRestaurante(conH!), activacion: await activacionDe(db, f) },
    platos: await platosConGrupos(db, ordenarPlatos(f, results)),
    horariosCategoria: await ventanasDe(db, String(f.id)),
    cobertura: await coberturaDelLocal(db, f.lat as number | null, f.lng as number | null),
  });
});

/** C-MENU-HORARIO: las franjas de las categorías de un restaurante. */
export async function ventanasDe(db: D1Database, rid: string): Promise<VentanaCategoria[]> {
  const { results } = await db
    .prepare(
      'SELECT categoria, abre, cierra FROM horarios_categoria WHERE restaurante_id = ? ORDER BY abre, categoria',
    )
    .bind(rid)
    .all<VentanaCategoria>();
  return results;
}

/** C-MENU-HORARIO: las franjas se reemplazan todas de una vez (dueño o manager). */
catalogo.put('/mi-restaurante/horarios-categoria', async (c) => {
  const rid = await exigirMiRestaurante(c, 'manager');
  const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: 'Hora como 07:30.' });
  const { ventanas } = await leerCuerpo(
    c,
    z.object({
      ventanas: z
        .array(z.object({ categoria: z.string().trim().min(1).max(40), abre: hora, cierra: hora }))
        .max(30),
    }),
  );
  for (const v of ventanas)
    if (v.abre === v.cierra)
      throw new ErrorDatos(
        'Una franja no puede empezar y terminar a la misma hora.',
        'ventanas',
        422,
      );
  const db = base(c);
  await db.batch([
    db.prepare('DELETE FROM horarios_categoria WHERE restaurante_id = ?').bind(rid),
    ...ventanas.map((v) =>
      db
        .prepare(
          'INSERT OR REPLACE INTO horarios_categoria (restaurante_id, categoria, abre, cierra) VALUES (?, ?, ?, ?)',
        )
        .bind(rid, v.categoria, v.abre, v.cierra),
    ),
  ]);
  return c.json({ horariosCategoria: await ventanasDe(db, rid) });
});

/** Horarios por día: se reemplazan todos de una vez. */
catalogo.put('/mi-restaurante/horarios', async (c) => {
  const u = exigir(c, 'restaurante');
  const db = base(c);
  const f = await miRestaurante(db, u.id);
  if (!f) throw new ErrorDatos('Primero completa los datos de tu comercio.', undefined, 404);
  await exigirRolRestaurante(db, u.id, 'manager');
  const { turnos } = await leerCuerpo(c, esquemaHorarios);
  for (const t of turnos)
    if (t.abre === t.cierra)
      throw new ErrorDatos('Un turno no puede abrir y cerrar a la misma hora.', 'turnos', 422);
  await db.batch([
    db.prepare('DELETE FROM horarios_restaurante WHERE restaurante_id = ?').bind(f.id),
    ...turnos.map((t) =>
      db
        .prepare(
          'INSERT OR REPLACE INTO horarios_restaurante (restaurante_id, dia, abre, cierra) VALUES (?, ?, ?, ?)',
        )
        .bind(f.id, t.dia, t.abre, t.cierra),
    ),
  ]);
  // C-COMERCIOS-REVISOR: el horario era lo que faltaba muchas veces; se revisa al guardarlo.
  if (
    f.estado === 'pendiente' &&
    (await revisarComercio(c.env, db, String(f.id)))?.resultado === 'aprobado'
  )
    f.estado = 'aprobado';
  const [conH] = await conHorarios(db, [f]);
  return c.json({ restaurante: { ...aRestaurante(conH!), activacion: await activacionDe(db, f) } });
});

/** Los grupos de opciones de un plato: se reemplazan todos de una vez. */
catalogo.put('/mi-restaurante/platos/:id/opciones', async (c) => {
  const rid = await exigirMiRestaurante(c, 'manager');
  const db = base(c);
  const plato = await db
    .prepare('SELECT id FROM platos WHERE id = ? AND restaurante_id = ? AND eliminado = 0')
    .bind(c.req.param('id'), rid)
    .first<{ id: string }>();
  if (!plato) throw new ErrorDatos('Ese plato no existe.', undefined, 404);
  const { grupos } = await leerCuerpo(c, esquemaGrupos);
  for (const g of grupos)
    if (g.minimo > g.maximo)
      throw new ErrorDatos('El mínimo no puede ser mayor que el máximo.', 'grupos', 422);
  // C-OPCIONES-ANIDADAS: una opción abre OTRO grupo que existe, y un grupo anidado no abre otros
  // (un nivel, como el combo → bebida → tamaño).
  const anidados = new Set(
    grupos.flatMap((g) => g.opciones.map((o) => o.abreGrupo)).filter((x) => x != null),
  );
  grupos.forEach((g, gi) => {
    for (const o of g.opciones) {
      if (o.abreGrupo == null) continue;
      if (o.abreGrupo === gi || o.abreGrupo >= grupos.length || anidados.has(gi))
        throw new ErrorDatos(
          'Una opción solo puede abrir otro grupo del plato, de un solo nivel.',
          'grupos',
          422,
        );
    }
  });
  // C-TOPES-PAIS: precio máximo de una opción, el del país del restaurante.
  const zonaRest = await db
    .prepare('SELECT zona_id FROM restaurantes WHERE id = ?')
    .bind(rid)
    .first<{ zona_id: string | null }>();
  const { topes } = await topesDeZona(db, String(zonaRest?.zona_id ?? ZONA_INICIAL));
  const topeOpcion = topes?.opcionPrecioMax ?? 0;
  if (grupos.some((g) => g.opciones.some((o) => o.precioCentavos > topeOpcion)))
    throw new ErrorDatos('El precio de una opción pasa del máximo permitido.', 'grupos', 422);
  const viejos = await db
    .prepare('SELECT id FROM grupos_opciones WHERE plato_id = ?')
    .bind(plato.id)
    .all<{ id: string }>();
  const borrar = viejos.results.flatMap((g) => [
    db.prepare('DELETE FROM opciones WHERE grupo_id = ?').bind(g.id),
  ]);
  const inserts: D1PreparedStatement[] = [];
  const idsGrupos = grupos.map(() => nuevoId());
  grupos.forEach((g, gi) => {
    const gid = idsGrupos.at(gi)!;
    inserts.push(
      db
        .prepare(
          'INSERT INTO grupos_opciones (id, plato_id, nombre_es, nombre_en, minimo, maximo, orden) VALUES (?,?,?,?,?,?,?)',
        )
        .bind(gid, plato.id, g.nombreEs, g.nombreEn, g.minimo, g.maximo, gi),
    );
    g.opciones.forEach((o, oi) =>
      inserts.push(
        db
          .prepare(
            'INSERT INTO opciones (id, grupo_id, nombre_es, nombre_en, precio_centavos, disponible, orden, abre_grupo_id) VALUES (?,?,?,?,?,?,?,?)',
          )
          .bind(
            nuevoId(),
            gid,
            o.nombreEs,
            o.nombreEn,
            o.precioCentavos,
            o.disponible ? 1 : 0,
            oi,
            o.abreGrupo == null ? null : (idsGrupos.at(o.abreGrupo) ?? null),
          ),
      ),
    );
  });
  await db.batch([
    ...borrar,
    db.prepare('DELETE FROM grupos_opciones WHERE plato_id = ?').bind(plato.id),
    ...inserts,
  ]);
  const f = await db.prepare('SELECT * FROM platos WHERE id = ?').bind(plato.id).first<FilaRest>();
  const [p] = await platosConGrupos(db, [f as FilaRest]);
  return c.json({ plato: p });
});

catalogo.put('/mi-restaurante', async (c) => {
  const u = exigir(c, 'restaurante');
  const d = await leerCuerpo(c, esquemaMiRestaurante);
  const db = base(c);
  const actual = await miRestaurante(db, u.id);
  if (actual) await exigirRolRestaurante(db, u.id, 'dueno');
  // C-MERCHANT-SIN-DORMIDOS: un negocio de tienda no nace (ni cambia de tipo) con su servicio apagado
  // en todas partes; uno que ya es de ese tipo sigue editando sus datos.
  await exigirTipoComercioAbierto(
    c,
    db,
    d.tipoComercio,
    actual ? String(actual.tipo_comercio ?? 'restaurante') : null,
  );
  // NXT-8x: la portada tiene que ser una foto que subió ESTE restaurante.
  exigirFotoPropia(d.imagen, actual ? String(actual.id) : null);
  // Zona y celda del mapa salen de la ubicación del restaurante.
  // C-ZONA-REAL-Y-PRUEBAS: el comercio de una cuenta de prueba queda en la zona de pruebas.
  const zona =
    d.lat != null && d.lng != null ? await zonaParaCuenta(db, u.id, d.lat, d.lng, false) : null;
  // C-NEGOCIO-CON-CIUDAD: fuera de cobertura, la zona de la cuenta del negocio (la de su ciudad),
  // nunca Miami por defecto; Miami queda solo para una cuenta vieja sin ninguna.
  const zonaCuenta = actual
    ? null
    : await db
        .prepare('SELECT zona_id FROM usuarios WHERE id = ?')
        .bind(u.id)
        .first<{ zona_id: string | null }>();
  const zonaId =
    zona?.id ?? (actual?.zona_id as string | undefined) ?? zonaCuenta?.zona_id ?? ZONA_INICIAL;
  const celda = d.lat != null && d.lng != null ? geohash(d.lat, d.lng) : null;
  // Área de cobertura en la que cae el local (C-TERRITORIO): define qué franquicia lo ve.
  const areaId = d.lat != null && d.lng != null ? await areaPara(db, d.lat, d.lng) : null;
  // C-ASISTENTE-COMERCIO: sin teléfono del negocio, el celular confirmado de la cuenta del dueño
  // (la lista de activación lo pide y el dueño ya lo escribió al registrarse).
  const telefono =
    d.telefono ||
    (
      await db
        .prepare('SELECT telefono FROM usuarios WHERE id = ?')
        .bind(u.id)
        .first<{ telefono: string | null }>()
    )?.telefono ||
    '';
  const valores = [
    d.nombre,
    d.descripcionEs,
    d.descripcionEn,
    d.categoria,
    telefono,
    d.direccion,
    d.lat,
    d.lng,
    d.tiempoPrepMin,
    d.imagen,
    zonaId,
    celda,
    areaId,
  ];
  // C-MERCHANT-TIPO: el tipo lo elige quien crea el comercio (el alta del panel no deja seguir sin
  // elegirlo). Al editar, sin tipo se queda el que tenía: nunca se vuelve «restaurante» solo. Sin tipo
  // al crear (guiones y pruebas de siempre, que crean restaurantes) queda restaurante.
  if (actual) {
    await db
      .prepare(
        'UPDATE restaurantes SET nombre=?, descripcion_es=?, descripcion_en=?, categoria=?, telefono=?, direccion=?, lat=?, lng=?, tiempo_prep_min=?, imagen=?, zona_id=?, geohash=?, area_id=?, tipo_comercio=COALESCE(?, tipo_comercio) WHERE id=?',
      )
      .bind(...valores, d.tipoComercio ?? null, actual.id)
      .run();
  } else {
    await db
      .prepare(
        'INSERT INTO restaurantes (id, dueno_id, nombre, descripcion_es, descripcion_en, categoria, telefono, direccion, lat, lng, tiempo_prep_min, imagen, zona_id, geohash, area_id, tipo_comercio) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      )
      .bind(nuevoId(), u.id, ...valores, d.tipoComercio ?? 'restaurante')
      .run();
    await avisoRestauranteNuevoAlAdmin(c.env, {
      restaurante: d.nombre,
      // C-CUENTA-UNICA-RESTAURANTE: el dueño de verdad, si es un negocio de una persona.
      dueno: u.persona?.nombre ?? u.nombre,
      correoDueno: u.persona?.correo ?? u.correo,
      direccion: d.direccion,
      categoria: d.categoria,
    });
  }
  // C-COMERCIOS-REVISOR: con cada registro o cambio, el revisor lo aprueba solo o le pide lo que falta.
  const guardado = (await miRestaurante(db, u.id)) as FilaRest;
  await revisarComercio(c.env, db, String(guardado.id));
  // C-GERENTE-POR-CIUDAD: el comercio queda con el Gerente de la ciudad de su tienda.
  await anotarComercioDeGerente(db, u.id, guardado.zona_id as string | null).catch((e: unknown) =>
    console.error('tienda: comercio del Gerente', e),
  );
  const f = (await miRestaurante(db, u.id)) as FilaRest;
  const [conH] = await conHorarios(db, [f]);
  // C-DISPONIBLE-MUNDO: el registro nunca se limita por país; solo se le dice si su ciudad ya
  // tiene cobertura, para ofrecerle «Quiero traer Divoox a mi ciudad».
  return c.json(
    {
      restaurante: { ...aRestaurante(conH!), activacion: await activacionDe(db, f) },
      cobertura: await coberturaDelLocal(db, d.lat, d.lng),
    },
    actual ? 200 : 201,
  );
});

/** C-ACEPTAR-SOLO: el dueño o el manager enciende o apaga la aceptación automática. */
catalogo.patch('/mi-restaurante/aceptar-solo', async (c) => {
  const rid = await exigirMiRestaurante(c, 'manager');
  const { activo } = await leerCuerpo(c, z.object({ activo: z.boolean() }));
  await base(c)
    .prepare('UPDATE restaurantes SET aceptar_solo = ? WHERE id = ?')
    .bind(activo ? 1 : 0, rid)
    .run();
  return c.json({ ok: true, aceptarSolo: activo });
});

/**
 * C-ASISTENTE-COMERCIO (14 dic 2026, Richard por Gerencia): el último paso del asistente de Merchant,
 * «Encender mi negocio». Pasa el revisor de comercios (aprueba solo si no falta nada ni hay dudas) y,
 * si queda aprobado y la lista de activación está completa, lo abre. Nunca enciende un servicio en
 * una zona: si el servicio no está abierto en su ciudad, el negocio queda listo y abre ese día.
 */
catalogo.post('/mi-restaurante/encender', async (c) => {
  const rid = await exigirMiRestaurante(c, 'dueno');
  const db = base(c);
  await revisarComercio(c.env, db, rid);
  const f = (await db
    .prepare('SELECT * FROM restaurantes WHERE id = ?')
    .bind(rid)
    .first<FilaRest>())!;
  const activacion = await activacionDe(db, f);
  const rev = await db
    .prepare(
      'SELECT resultado, faltan_json, dudas_json FROM revision_comercios WHERE restaurante_id = ?',
    )
    .bind(rid)
    .first<{ resultado: string; faltan_json: string | null; dudas_json: string | null }>();
  const delRevisor = JSON.parse(String(rev?.faltan_json ?? '[]')) as string[];
  const sinHacer = pendientesActivacion(activacion).map((i) => i.clave);
  // C-COMERCIO-LISTA-UNICA: lo que frena, una sola vez. La portada y el punto del mapa salen con la
  // clave del revisor. De un comercio ya aprobado no se arrastra la fila vieja del revisor, que no
  // se actualiza después de aprobar.
  const pendientes = [
    ...new Set([
      ...(f.estado === 'aprobado' ? [] : delRevisor),
      ...sinHacer.map((k) => (k === 'portada' ? 'foto' : k === 'direccion' ? 'punto' : k)),
    ]),
  ];
  // `faltan` es lo que leen las apps Merchant ya instaladas: las claves de siempre. No conocen
  // «cobro», así que les va la frase entera en su idioma (la muestran tal cual).
  const idioma = idiomaDeLaPeticion((n) => c.req.header(n));
  const faltan = [
    ...new Set([
      ...delRevisor,
      ...sinHacer.filter((k) => k !== 'portada' && k !== 'cobro'),
      ...(sinHacer.includes('cobro') ? [textoActivacion('cobro', idioma)] : []),
    ]),
  ];
  const enRevision =
    f.estado !== 'aprobado' && (JSON.parse(String(rev?.dudas_json ?? '[]')) as string[]).length > 0;
  const encendido = f.estado === 'aprobado' && activacion.lista;
  if (encendido)
    await db.prepare('UPDATE restaurantes SET abierto = 1 WHERE id = ?').bind(rid).run();
  return c.json({ encendido, estado: f.estado, enRevision, faltan, pendientes, activacion });
});

catalogo.patch('/mi-restaurante/abierto', async (c) => {
  const u = exigir(c, 'restaurante');
  const { abierto } = await leerCuerpo(c, z.object({ abierto: z.boolean() }));
  const db = base(c);
  const f = await miRestaurante(db, u.id);
  if (!f) throw new ErrorDatos('Primero completa los datos de tu comercio.', undefined, 404);
  if (abierto && f.estado !== 'aprobado')
    throw new ErrorDatos(
      'Tu restaurante todavía está en revisión. Te avisamos al aprobarlo.',
      undefined,
      409,
    );
  // Lista de activación bloqueante: sin teléfono, pin, horario y un plato vendible no se abre.
  if (abierto && !(await activacionDe(db, f)).lista)
    throw new ErrorDatos(
      'Antes de abrir, completa la lista de activación: te falta algo (mírala en «Mi comercio»).',
      'activacion',
      409,
    );
  await db
    .prepare('UPDATE restaurantes SET abierto = ? WHERE id = ?')
    .bind(abierto ? 1 : 0, f.id)
    .run();
  // F13: la app y el panel pintan «Recibiendo pedidos» solo si de verdad recibe (horario y señal).
  const [conH] = await conHorarios(db, [{ ...f, abierto: abierto ? 1 : 0 }]);
  return c.json({ abierto, abiertoAhora: aRestaurante(conH!).abiertoAhora });
});

export async function exigirMiRestaurante(c: Ctx, minimo: 'staff' | 'manager' | 'dueno' = 'staff') {
  const u = exigir(c, 'restaurante');
  const f = await miRestaurante(base(c), u.id);
  if (!f) throw new ErrorDatos('Primero completa los datos de tu comercio.', undefined, 404);
  await exigirRolRestaurante(base(c), u.id, minimo);
  return String(f.id);
}

/**
 * Roles del equipo como en DoorDash Merchant: el staff opera pedidos, agota platos y abre o cierra;
 * el manager además edita el menú y los horarios; solo el dueño cambia los datos del negocio.
 */
async function exigirRolRestaurante(
  db: D1Database,
  usuarioId: string,
  minimo: 'staff' | 'manager' | 'dueno',
) {
  if (minimo === 'staff') return;
  const r = await restauranteDe(db, usuarioId);
  const nivel = new Map([
    ['staff', 0],
    ['manager', 1],
    ['dueno', 2],
  ]);
  if (r && (nivel.get(r.rol) ?? 0) < (nivel.get(minimo) ?? 0))
    throw new ErrorDatos(
      minimo === 'dueno'
        ? 'Solo el dueño puede cambiar los datos del restaurante.'
        : 'Solo el dueño o un manager puede hacer esto.',
      undefined,
      403,
    );
}

catalogo.post('/mi-restaurante/platos', async (c) => {
  const rid = await exigirMiRestaurante(c, 'manager');
  const d = await leerCuerpo(c, esquemaPlato);
  exigirFotoPropia(d.imagen, rid);
  const id = nuevoId();
  await base(c)
    .prepare(
      'INSERT INTO platos (id, restaurante_id, nombre_es, nombre_en, descripcion_es, descripcion_en, categoria, categoria_en, precio_centavos, disponible, imagen, requiere_edad, etiquetas, calorias) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    )
    .bind(
      id,
      rid,
      d.nombreEs,
      d.nombreEn,
      d.descripcionEs,
      d.descripcionEn,
      d.categoria,
      d.categoriaEn,
      d.precioCentavos,
      d.disponible ? 1 : 0,
      d.imagen,
      d.requiereEdad ? 1 : 0,
      d.etiquetas.join(','),
      d.calorias,
    )
    .run();
  const f = await base(c).prepare('SELECT * FROM platos WHERE id = ?').bind(id).first<FilaRest>();
  // C-INGLES-SOLO: el inglés lo pone el servidor después de responder.
  await traducirDespues(c.env, base(c), rid);
  // C-COMIDA-CON-CARTA: con su primer plato, un comercio aprobado abre la Comida de su zona.
  await avisarSiAbreComida(c.env, base(c), rid);
  return c.json({ plato: aPlato(f as FilaRest) }, 201);
});

/**
 * C-MENU-PLANILLA: el menú desde una hoja de cálculo (plantilla de menú de DoorDash y Uber Eats).
 * Sin «confirmar» devuelve la vista previa; con él guarda. Un plato con el mismo nombre (sin borrar)
 * se actualiza; los nuevos se crean. Las filas malas vuelven con su número y su motivo.
 */
async function importarMenu(
  db: D1Database,
  rid: string,
  csv: string,
  confirmar: boolean,
  mensajes: 'es' | 'en',
) {
  const z0 = await db
    .prepare(
      'SELECT z.moneda FROM restaurantes r LEFT JOIN zonas z ON z.id = r.zona_id WHERE r.id = ?',
    )
    .bind(rid)
    .first<{ moneda: string | null }>();
  const moneda = z0?.moneda ?? 'USD';
  const r = leerPlanillaMenu(csv, mensajes, moneda);
  if (r.faltanColumnas.length)
    throw new ErrorDatos(
      mensajes === 'en'
        ? 'The sheet needs at least a name column and a price column. Download the template to see the format.'
        : 'La planilla necesita al menos una columna de nombre y una de precio. Descarga la plantilla para ver el formato.',
      'csv',
    );
  if (r.validos.length + r.errores.length > MAX_FILAS_MENU)
    throw new ErrorDatos(`La planilla pasa de ${MAX_FILAS_MENU} filas. Divídela.`, 'csv', 413);
  const { results } = await db
    .prepare(
      'SELECT id, lower(nombre_es) AS clave FROM platos WHERE restaurante_id = ? AND eliminado = 0',
    )
    .bind(rid)
    .all<{ id: string; clave: string }>();
  const existentes = new Map(results.map((x) => [x.clave, x.id]));
  const resumen = {
    nuevos: r.validos.filter((v) => !existentes.has(v.plato.nombreEs.toLowerCase())).length,
    actualizados: r.validos.filter((v) => existentes.has(v.plato.nombreEs.toLowerCase())).length,
    errores: r.errores.slice(0, 200),
    totalErrores: r.errores.length,
    moneda,
  };
  if (!confirmar) return { ...resumen, guardado: false };
  const sentencias = r.validos.map(({ plato: p }) => {
    const id = existentes.get(p.nombreEs.toLowerCase());
    return id
      ? db
          .prepare(
            'UPDATE platos SET nombre_en=?, descripcion_es=?, descripcion_en=?, categoria=?, categoria_en=?, precio_centavos=?, disponible=? WHERE id=? AND restaurante_id=?',
          )
          .bind(
            p.nombreEn,
            p.descripcionEs,
            p.descripcionEn,
            p.categoria,
            p.categoriaEn,
            p.precioCentavos,
            p.disponible ? 1 : 0,
            id,
            rid,
          )
      : db
          .prepare(
            'INSERT INTO platos (id, restaurante_id, nombre_es, nombre_en, descripcion_es, descripcion_en, categoria, categoria_en, precio_centavos, disponible) VALUES (?,?,?,?,?,?,?,?,?,?)',
          )
          .bind(
            nuevoId(),
            rid,
            p.nombreEs,
            p.nombreEn,
            p.descripcionEs,
            p.descripcionEn,
            p.categoria,
            p.categoriaEn,
            p.precioCentavos,
            p.disponible ? 1 : 0,
          );
  });
  for (let i = 0; i < sentencias.length; i += 80) await db.batch(sentencias.slice(i, i + 80));
  return { ...resumen, guardado: true };
}

const esquemaImportarMenu = z.object({
  csv: z.string().min(1).max(2_000_000),
  confirmar: z.boolean().default(false),
});
const idiomaMensajes = (c: Ctx): 'es' | 'en' =>
  (c.req.header('x-idioma') ?? 'es').startsWith('en') ? 'en' : 'es';

catalogo.post('/mi-restaurante/platos/importar', async (c) => {
  const rid = await exigirMiRestaurante(c, 'manager');
  const d = await leerCuerpo(c, esquemaImportarMenu);
  const r = await importarMenu(base(c), rid, d.csv, d.confirmar, idiomaMensajes(c));
  if (r.guardado) {
    await traducirDespues(c.env, base(c), rid);
    await avisarSiAbreComida(c.env, base(c), rid);
  }
  return c.json(r);
});

/** Alta asistida: nuestro equipo carga el menú por el restaurante (queda en la auditoría). */
catalogo.post('/admin/restaurantes/:id/platos/importar', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(c, esquemaImportarMenu);
  const db = base(c);
  const rid = c.req.param('id');
  if (!(await db.prepare('SELECT 1 FROM restaurantes WHERE id = ?').bind(rid).first()))
    throw new ErrorDatos('Ese restaurante no existe.', undefined, 404);
  const r = await importarMenu(db, rid, d.csv, d.confirmar, idiomaMensajes(c));
  if (r.guardado)
    await db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        admin.id,
        'menu_importado',
        rid,
        null,
        JSON.stringify({ nuevos: r.nuevos, actualizados: r.actualizados }),
      )
      .run();
  if (r.guardado) await avisarSiAbreComida(c.env, db, rid);
  return c.json(r);
});

catalogo.put('/mi-restaurante/platos/:id', async (c) => {
  const rid = await exigirMiRestaurante(c, 'manager');
  const d = await leerCuerpo(c, esquemaPlato);
  exigirFotoPropia(d.imagen, rid);
  const r = await base(c)
    .prepare(
      'UPDATE platos SET nombre_es=?, nombre_en=?, descripcion_es=?, descripcion_en=?, categoria=?, categoria_en=?, precio_centavos=?, disponible=?, imagen=?, requiere_edad=?, etiquetas=?, calorias=? WHERE id=? AND restaurante_id=? AND eliminado=0',
    )
    .bind(
      d.nombreEs,
      d.nombreEn,
      d.descripcionEs,
      d.descripcionEn,
      d.categoria,
      d.categoriaEn,
      d.precioCentavos,
      d.disponible ? 1 : 0,
      d.imagen,
      d.requiereEdad ? 1 : 0,
      d.etiquetas.join(','),
      d.calorias,
      c.req.param('id'),
      rid,
    )
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Ese plato no existe en tu menú.', undefined, 404);
  await traducirDespues(c.env, base(c), rid);
  const f = await base(c)
    .prepare('SELECT * FROM platos WHERE id = ?')
    .bind(c.req.param('id'))
    .first<FilaRest>();
  return c.json({ plato: aPlato(f as FilaRest) });
});

/**
 * Agotar o reactivar un plato. C-AGOTADO-HOY (como DoorDash Merchant): «hoy» vuelve solo a la
 * medianoche del restaurante (lo hace el reloj); sin «hasta», queda agotado hasta reactivarlo.
 */
catalogo.patch('/mi-restaurante/platos/:id/disponible', async (c) => {
  const rid = await exigirMiRestaurante(c);
  const { disponible, hasta } = await leerCuerpo(
    c,
    z.object({ disponible: z.boolean(), hasta: z.enum(['hoy', 'reactivar']).default('reactivar') }),
  );
  const db = base(c);
  let agotadoHasta: string | null = null;
  if (!disponible && hasta === 'hoy') {
    const z0 = await db
      .prepare(
        'SELECT z.zona_horaria FROM restaurantes r LEFT JOIN zonas z ON z.id = r.zona_id WHERE r.id = ?',
      )
      .bind(rid)
      .first<{ zona_horaria: string | null }>();
    agotadoHasta = limitesDelDia(z0?.zona_horaria ?? 'America/New_York')[1];
  }
  const r = await db
    .prepare(
      'UPDATE platos SET disponible=?, agotado_hasta=? WHERE id=? AND restaurante_id=? AND eliminado=0',
    )
    .bind(disponible ? 1 : 0, agotadoHasta, c.req.param('id'), rid)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Ese plato no existe en tu menú.', undefined, 404);
  return c.json({ disponible, agotadoHasta });
});

/** C-AGOTADO-HOY: el reloj devuelve los platos agotados «por hoy» cuya hora ya pasó. */
export async function volverPlatosAgotados(db: D1Database): Promise<number> {
  const r = await db
    .prepare(
      "UPDATE platos SET disponible = 1, agotado_hasta = NULL WHERE disponible = 0 AND agotado_hasta IS NOT NULL AND agotado_hasta <= datetime('now')",
    )
    .run();
  return r.meta.changes ?? 0;
}

/** Borrar = esconder. Los pedidos viejos guardan su copia del plato; nada se pierde. */
catalogo.delete('/mi-restaurante/platos/:id', async (c) => {
  const rid = await exigirMiRestaurante(c, 'manager');
  const r = await base(c)
    .prepare('UPDATE platos SET eliminado=1 WHERE id=? AND restaurante_id=?')
    .bind(c.req.param('id'), rid)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Ese plato no existe en tu menú.', undefined, 404);
  return c.json({ ok: true });
});

// ---------- Administración ----------

catalogo.get('/admin/restaurantes', async (c) => {
  exigir(c, 'admin');
  // Por ciudad y con tope: con miles de restaurantes la lista entera no sirve (se entra por ciudad).
  const zona = c.req.query('zona') ?? '';
  const q = (c.req.query('q') ?? '').trim();
  const filtros: string[] = [];
  const valores: string[] = [];
  // C-CUENTA-PRUEBA: el restaurante es de prueba si su dueño es cuenta de prueba («reales» por defecto).
  const cuentas = sqlFiltroCuentas(c.req.query('cuentas'));
  if (cuentas) filtros.push(cuentas);
  if (zona) {
    filtros.push('r.zona_id = ?');
    valores.push(zona);
  }
  if (q) {
    filtros.push('r.nombre LIKE ?');
    valores.push(patronLike(q, 'empieza', { escapar: false }));
  }
  // C-PERMISOS-FINOS: solo los comercios de la zona y los servicios de quien mira, en la consulta.
  const alc = alcanceObjetoSql(accesoDe(c), 'restaurante', 'r.id');
  if (alc.sql) {
    filtros.push(alc.sql.replace(/^ AND /, ''));
    valores.push(...(alc.valores as string[]));
  }
  const { results } = await base(c)
    .prepare(
      `SELECT r.*, u.correo AS dueno_correo, u.nombre AS dueno_nombre, u.es_prueba AS dueno_prueba, u.id AS dueno_usuario, (SELECT moneda FROM zonas WHERE id = r.zona_id) AS zona_moneda,
         (SELECT nombre FROM zonas WHERE id = r.zona_id) AS zona_nombre,
         rc.resultado AS rev_resultado, rc.faltan_json AS rev_faltan, rc.dudas_json AS rev_dudas, rc.avisado_en AS rev_avisado, rc.canal AS rev_canal,
         CASE WHEN ${SQL_COMERCIO_PARA_PERSONA} THEN 1 ELSE 0 END AS rev_persona
       FROM restaurantes r JOIN usuarios u ON u.id = r.dueno_id LEFT JOIN revision_comercios rc ON rc.restaurante_id = r.id
       ${filtros.length ? `WHERE ${filtros.join(' AND ')}` : ''}
       ORDER BY CASE WHEN r.estado = 'pendiente' THEN 0 ELSE 1 END,
                -- C-PENDIENTE-UNA-FUENTE: los por aprobar, el que más espera primero; los demás, el más nuevo.
                CASE WHEN r.estado = 'pendiente' THEN r.creado_en END,
                r.creado_en DESC LIMIT 300`,
    )
    .bind(...valores)
    .all<FilaRest>();
  // C-COMISION-ZONA-FIJA: las zonas con comisión fija (15 % en El Vigía, Aragua y Carabobo).
  const fijas = await comisionesFijasPorZona(base(c));
  // C-COMERCIO-PARECE-REPETIDO: los por aprobar que comparten celular o nombre en su ciudad con otro.
  const repetidos = await repetidosDeComercios(
    base(c),
    results.filter((f) => f.estado === 'pendiente').map((f) => String(f.id)),
  );
  return c.json({
    restaurantes: results.map((f) => ({
      ...aRestaurante(f),
      duenoCorreo: String(f.dueno_correo),
      duenoNombre: String(f.dueno_nombre),
      duenoId: String((f as FilaRest & { dueno_usuario?: string }).dueno_usuario ?? ''),
      // C-TARJETA-POR-CASO: la ciudad del comercio va en su tarjeta y alimenta el filtro por ciudad.
      ciudad:
        ((f as FilaRest & { zona_nombre?: string | null }).zona_nombre as string | null) ?? null,
      esPrueba: Number((f as FilaRest & { dueno_prueba?: number }).dueno_prueba) === 1,
      // C-COMISION-10-13: la comisión que el sistema le aplica hoy (10 % o 13 %) y cuándo cambia.
      comision: comisionRestaurante(
        inicioComisionRestaurante(
          (f.aprobado_en as string | null) ?? null,
          (f.creado_en as string | null) ?? null,
        ),
        undefined,
        fijaDeZona(fijas, f.zona_id),
      ),
      // C-COMERCIOS-REVISOR: lo que dijo el revisor automático (solo de los que están en revisión).
      revision:
        f.estado === 'pendiente'
          ? {
              resultado: (f.rev_resultado as string | null) ?? null,
              faltan: JSON.parse(String(f.rev_faltan ?? '[]')) as string[],
              dudas: JSON.parse(String(f.rev_dudas ?? '[]')) as string[],
              avisadoEn: (f.rev_avisado as string | null) ?? null,
              canal: String(f.rev_canal ?? ''),
              paraPersona: Number(f.rev_persona) === 1,
            }
          : null,
      repetido: repetidos.get(String(f.id)) ?? [],
    })),
  });
});

catalogo.patch('/admin/restaurantes/:id', async (c) => {
  exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      estado: z.enum(ESTADOS_RESTAURANTE).optional(),
      plan: z.enum(PLANES).optional(),
      /** Por qué se pausa o se rechaza: va en el correo al dueño (F14). */
      motivo: z.string().trim().max(500).optional(),
    }),
  );
  const db = base(c);
  const f = await db
    .prepare('SELECT * FROM restaurantes WHERE id = ?')
    .bind(c.req.param('id'))
    .first<FilaRest>();
  if (!f) throw new ErrorDatos('Ese restaurante no existe.', undefined, 404);
  // Con el KYC obligatorio encendido, no se aprueba un restaurante sin dueño verificado y local comprobado.
  if (
    d.estado === 'aprobado' &&
    c.env.KYC_OBLIGATORIO === '1' &&
    !(await kycAprobado(db, String(f.dueno_id)))
  )
    throw new ErrorDatos(
      'El dueño todavía no tiene la verificación (KYC) aprobada.',
      'estado',
      409,
    );
  const estado = d.estado ?? f.estado;
  const abierto = estado === 'aprobado' ? Number(f.abierto) : 0;
  await db
    .prepare(
      `UPDATE restaurantes SET estado=?1, plan=?2, abierto=?3,
         aprobado_en = CASE WHEN ?1 = 'aprobado' THEN COALESCE(aprobado_en, datetime('now')) ELSE aprobado_en END
       WHERE id=?4`,
    )
    .bind(estado, d.plan ?? f.plan, abierto, f.id)
    .run();
  // C-SERVICIO-SIN-OFERTA: el primer restaurante aprobado de la zona trae Comida a Driver (aparece
  // sola) y les avisa a los conductores de esa zona, una sola vez.
  if (estado === 'aprobado' && String(f.estado) !== 'aprobado') {
    await avisarComidaAbierta(c.env, db, String(f.zona_id));
    // C-REGALO-COMERCIO-NUEVO: el negocio nuevo aprobado recibe el regalo de su ciudad (si está encendido).
    await darRegaloComercioNuevo(c.env, db, String(f.id));
  }
  const n = await db
    .prepare(
      'SELECT r.*, (SELECT moneda FROM zonas WHERE id = r.zona_id) AS zona_moneda FROM restaurantes r WHERE r.id = ?',
    )
    .bind(f.id)
    .first<FilaRest>();
  // F14: el dueño se entera por correo de cada cambio de estado (antes no recibía nada).
  if (d.estado && d.estado !== String(f.estado)) {
    const dueno = await db
      .prepare('SELECT nombre, correo, idioma FROM usuarios WHERE id = ?')
      .bind(String(f.dueno_id))
      .first<{ nombre: string; correo: string; idioma: string }>();
    if (dueno)
      await correoEstadoRestaurante(c.env, {
        correo: dueno.correo,
        nombre: dueno.nombre,
        idioma: dueno.idioma === 'en' ? 'en' : 'es',
        restaurante: String(f.nombre),
        estado: d.estado,
        motivo: d.motivo,
      }).catch((e: unknown) => console.error('correo de estado al restaurante', e));
  }
  return c.json({ restaurante: aRestaurante(n as FilaRest) });
});

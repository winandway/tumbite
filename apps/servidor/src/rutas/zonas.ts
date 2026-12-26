import { exigirCodigoDeNueva, zCodigoCiudad } from '../codigoCiudad';
import { leerConfigPais, paisIncompleto } from '../internacional/paises';
import { asignarMunicipio, municipioParaMostrar } from '../municipioDeZona';
import { claveMunicipio, resolverMunicipio } from '@tumbite/compartido/src/pais/territorio';
import { Hono } from 'hono';
import { usuarioPorCuentas } from '../cuentasPruebaSql';
import { z } from 'zod';
import {
  ESTADOS_AREA,
  ESTADOS_PUBLICADOS,
  caja,
  poligonosSeSolapan,
  validarPoligono,
} from '@tumbite/compartido';
import {
  type Disponibilidad,
  type ZonaDelCatalogo,
  aE164,
  nombrePais,
  planEstadosOficiales,
  idiomaDeFabrica,
  zonaDeFabrica,
} from '@tumbite/compartido';
import { nuevoId } from '../cripto';
import { abrirZonasDeConductores } from '../zonasAutomaticas';
import { cobertura, coberturaParaCuenta, leerPoligono, recalcularAreasCiudad } from '../territorio';
import { baseCentral, olvidarCatalogoZonas } from '../celdas';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { pasarEsperaAlAbrir } from '../lugarEspera';
import { entornoDeHost } from '@tumbite/compartido';
import { encenderRegalosDeFabrica } from '../regalosCiudadNueva';

/** C-REGISTRO-TODO-EL-PAIS: al abrir una zona o cambiar sus áreas, los que esperan en ella pasan solos. */
const pasarLosQueEsperan = (
  c: { env: Env; req: { url: string } },
  db: D1Database,
  zonaId: string,
) => pasarEsperaAlAbrir(c.env, db, zonaId, entornoDeHost(new URL(c.req.url).host) === 'produccion');

/** «Pueblo en pueblo»: cada ciudad es una zona. Todo lo operativo se filtra por zona. */
export const ZONA_INICIAL = 'US-FL-MIAMI';

export type Zona = {
  id: string;
  nombre: string;
  pais: string;
  moneda: string;
  zonaHoraria: string;
  lat: number;
  lng: number;
  radioKm: number;
  activa: boolean;
};

function aZona(f: Record<string, unknown>): Zona {
  return {
    id: String(f.id),
    nombre: String(f.nombre),
    pais: String(f.pais),
    moneda: String(f.moneda),
    zonaHoraria: String(f.zona_horaria),
    lat: Number(f.lat),
    lng: Number(f.lng),
    radioKm: Number(f.radio_km),
    activa: Number(f.activa) === 1,
  };
}

/**
 * La ciudad que atiende ese punto, o null si todavía no llegamos ahí. Desde el 17 oct 2026 sale de
 * la cobertura territorial (áreas dibujadas, o el círculo de la ciudad si no tiene áreas).
 * Con soloActivas = false devuelve también la ciudad de una próxima apertura (lista de espera,
 * restaurantes que se registran antes de abrir).
 */
export async function zonaPara(
  db: D1Database,
  lat: number | null | undefined,
  lng: number | null | undefined,
  soloActivas = true,
): Promise<Zona | null> {
  const c = await cobertura(db, lat, lng);
  if (!c.zona) return null;
  if (soloActivas && c.estado !== 'dentro') return null;
  return aZona(c.zona as unknown as Record<string, unknown>);
}

/**
 * C-ZONA-REAL-Y-PRUEBAS (26 dic 2026, Richard por Gerencia, para abrir Novi de verdad sin romper las
 * pruebas) — todos los países. La ciudad de un punto PARA UNA CUENTA: igual que `zonaPara`, salvo que
 * una cuenta marcada como de prueba (`usuarios.es_prueba = 1`) cae en la zona interna de pruebas que
 * cubre ese punto. Así una ciudad real y su zona de pruebas conviven en la misma área: el público va
 * a la real; las cuentas de prueba siguen con sus conductores y comercios de prueba. Sin zona de
 * pruebas en ese punto no hace ninguna lectura extra.
 */
export async function zonaParaCuenta(
  db: D1Database,
  usuarioId: string | null | undefined,
  lat: number | null | undefined,
  lng: number | null | undefined,
  soloActivas = true,
): Promise<Zona | null> {
  const c = await coberturaParaCuenta(db, usuarioId, lat, lng);
  if (!c.zona) return null;
  if (soloActivas && c.estado !== 'dentro') return null;
  return aZona(c.zona as unknown as Record<string, unknown>);
}

export const zonas = new Hono<{ Bindings: Env; Variables: Variables }>();

zonas.get('/zonas', async (c) => {
  const { results } = await base(c)
    .prepare('SELECT * FROM zonas WHERE activa = 1 ORDER BY nombre')
    .all<Record<string, unknown>>();
  return c.json({ zonas: results.map(aZona) });
});

const esquemaZona = z.object({
  id: zCodigoCiudad,
  // C-ZONA-GUARDAR-SIN-PISAR: en una ciudad que ya existe, lo que no llega escrito se queda como estaba.
  // Una nueva sí necesita su nombre y su punto (se exigen en la ruta).
  nombre: z
    .string()
    .trim()
    .max(60)
    .refine((x) => x === '' || x.length >= 2)
    .default(''),
  pais: z.string().trim().length(2),
  // C-ZONA-POR-PAIS: sin escribir, salen del país de la ciudad (Perú: soles y hora de Lima).
  moneda: z.string().trim().length(3).optional(),
  zonaHoraria: z.string().trim().min(3).max(60).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  radioKm: z.number().min(1).max(200).optional(),
  // Una nueva nace apagada; una que ya existe sigue como estaba si no se dice.
  activa: z.boolean().optional(),
  // Estado o provincia (FL, ON, JAL…) e idioma principal de la ciudad. Opcionales.
  region: z.string().trim().max(40).default(''),
  // C-ZONA-IDIOMA: sin escribirlo, una ciudad nueva nace en el idioma de su país.
  idioma: z.enum(['en', 'es']).optional(),
  // C-ZONA-MUNICIPIO: el municipio elegido de la lista o escrito a mano. Vacío al editar = se queda el que tenía.
  municipio: z.string().trim().max(80).default(''),
});

/** C-ZONA-MUNICIPIO: el municipio que se ve en la lista (el elegido, o el oficial) y su clave de filtro. */
function nombreMunicipio(f: Record<string, unknown>) {
  const elegido = typeof f.municipio === 'string' ? f.municipio : '';
  const nombre = elegido || municipioParaMostrar(f.municipio_pcode)?.nombre || '';
  return { municipioNombre: nombre, municipioClave: claveMunicipio(nombre) };
}

zonas.get('/admin/zonas', async (c) => {
  exigir(c, 'admin');
  // C-ZONA-SE-ABRE-SOLA: antes de listar, crea y enciende la ciudad de cada repartidor que esté en un
  // lugar sin zona (Caja Seca, Nueva Bolivia…). Nunca queda una ciudad apagada con gente adentro.
  await abrirZonasDeConductores(base(c), baseCentral(c.env) ?? base(c)).catch((e: unknown) =>
    console.error('zonas automáticas:', e instanceof Error ? e.message : e),
  );
  // C-CUENTA-PRUEBA: los conteos por ciudad dejan fuera las cuentas de prueba (?cuentas=prueba|todas).
  const cuentas = c.req.query('cuentas');
  const { results } = await base(c)
    .prepare(
      `SELECT z.*, (SELECT COUNT(*) FROM restaurantes r WHERE r.zona_id = z.id${usuarioPorCuentas(cuentas, 'r.dueno_id')}) AS restaurantes,
      (SELECT COUNT(*) FROM repartidores d WHERE d.zona_id = z.id${usuarioPorCuentas(cuentas, 'd.usuario_id')}) AS repartidores,
      (SELECT COUNT(*) FROM lista_espera l WHERE l.zona_id = z.id) AS en_espera FROM zonas z ORDER BY z.activa DESC, z.nombre`,
    )
    .all<Record<string, unknown>>();
  return c.json({
    zonas: results.map((f) => ({
      ...aZona(f),
      restaurantes: Number(f.restaurantes),
      repartidores: Number(f.repartidores),
      enEspera: Number(f.en_espera),
      // C-FOTO-PUERTA: si en esta zona la primera foto de la puerta es obligatoria para pedir.
      fotoPuertaObligatoria: Number(f.foto_puerta_obligatoria ?? 0) === 1,
      // C-ZONA-IDIOMA: el idioma principal de la ciudad (en el que le hablamos a su gente).
      idioma: f.idioma === 'en' ? 'en' : 'es',
      region: String(f.region ?? ''),
      // C-PANICO-ZONA: solo el superadmin los ve; la lista pública de zonas no los lleva.
      responsableNombre: String(f.responsable_nombre ?? ''),
      responsableTelefono: String(f.responsable_telefono ?? ''),
      // C-PANICO-ANTES-DE-ACTIVAR: si el responsable se copió de otra zona (falta confirmarlo).
      responsableHeredadoDe: String(f.responsable_heredado_de ?? ''),
      // C-TERRITORIO-OFICIAL: su municipio oficial (P-code y nombre), o null si su país no tiene
      // todavía su territorio cargado.
      municipio: municipioParaMostrar(f.municipio_pcode),
      // C-ZONA-MUNICIPIO: el que eligió el equipo (o, si no eligió, el oficial) y su clave de filtro.
      ...nombreMunicipio(f),
    })),
  });
});

zonas.put('/admin/zonas', async (c) => {
  const yo = exigir(c, 'admin');
  const d = await leerCuerpo(c, esquemaZona);
  // C-CIUDAD-NACE-CON-REGALOS: si es nueva, nace con los tres regalos de bienvenida.
  const existia = await base(c)
    .prepare('SELECT moneda, lat, lng FROM zonas WHERE id = ?')
    .bind(d.id)
    .first<{ moneda: string; lat: number; lng: number }>();
  exigirCodigoDeNueva(d.id, existia);
  // C-ZONA-GUARDAR-SIN-PISAR (26 dic 2026) — todos los países. El formulario mandaba siempre la moneda y
  // la hora de fábrica del país, 30 km y un punto (0, 0) si se dejaba vacío, y todo eso se guardaba encima.
  const conPunto = d.lat !== undefined && d.lng !== undefined && !(d.lat === 0 && d.lng === 0);
  if (!conPunto && (d.lat !== undefined || d.lng !== undefined))
    throw new ErrorDatos(
      'Escribe la latitud y la longitud del centro, las dos, o deja las dos vacías.',
      d.lat === undefined ? 'lat' : 'lng',
      422,
    );
  if (!existia && (!d.nombre || !conPunto))
    throw new ErrorDatos(
      'Una ciudad nueva necesita su nombre, su latitud y su longitud.',
      d.nombre ? 'lat' : 'nombre',
      422,
    );
  // La moneda es dinero: sus tarifas, topes y saldos están en ella. Guardar la ciudad nunca se la cambia.
  if (existia && d.moneda && d.moneda.toUpperCase() !== existia.moneda.toUpperCase())
    throw new ErrorDatos(
      'Esta ciudad ya cobra en otra moneda, y volver a guardarla no se la cambia. No se guardó nada.',
      'moneda',
      409,
    );
  // C-TOPES-PAIS: una ciudad de un país incompleto (sin tarifas o sin topes) no se activa.
  if (d.activa) {
    const pais = d.pais.toUpperCase();
    const falta = paisIncompleto(pais, await leerConfigPais(base(c), pais));
    if (falta)
      throw new ErrorDatos(
        'Este país todavía no tiene sus tarifas y topes escritos: la ciudad no se puede activar.',
        'activa',
        409,
      );
  }
  // C-PANICO-ANTES-DE-ACTIVAR retirado (15 dic 2026, orden de Richard): encender una zona sin
  // responsable de pánico ya no se frena ni se pide su celular. El pánico de esa zona va al equipo
  // central (C-PANICO-CENTRAL). Candado C-SIN-AVISO-PANICO-SIN-RESPONSABLE.
  // C-REABRIR-CIUDAD (7 dic 2026): primero se crea si no existe y DESPUÉS se actualiza aparte. Con un
  // «insertar o actualizar» en una sola orden, el «ignorar duplicados» del disparador zonas_catalogo_activa
  // queda anulado y volver a activar una ciudad apagada reventaba (choque en servicios_zona).
  const valores = [
    d.id,
    d.nombre,
    d.pais.toUpperCase(),
    (d.moneda ?? zonaDeFabrica(d.pais).moneda).toUpperCase(),
    d.zonaHoraria ?? zonaDeFabrica(d.pais).zonaHoraria,
    d.lat ?? 0,
    d.lng ?? 0,
    d.radioKm ?? 40,
    d.activa ? 1 : 0,
    d.region.toUpperCase(),
    d.idioma ?? idiomaDeFabrica(d.pais),
    d.zonaHoraria ? 1 : 0,
    d.idioma ? 1 : 0,
    d.activa === undefined ? 0 : 1,
    conPunto ? 1 : 0,
    d.radioKm === undefined ? 0 : 1,
  ];
  const escrita = await base(c).batch([
    base(c)
      .prepare(
        `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa, region, idioma) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)`,
      )
      .bind(...valores.slice(0, 11)),
    base(c)
      .prepare(
        `UPDATE zonas SET nombre = CASE WHEN ?2 <> '' THEN ?2 ELSE nombre END, pais = ?3,
           -- C-ZONA-POR-PAIS: la moneda no está aquí a propósito; la hora, solo si llega escrita.
           zona_horaria = CASE WHEN ?12 = 1 THEN ?5 ELSE zona_horaria END,
           lat = CASE WHEN ?15 = 1 THEN ?6 ELSE lat END,
           lng = CASE WHEN ?15 = 1 THEN ?7 ELSE lng END,
           radio_km = CASE WHEN ?16 = 1 THEN ?8 ELSE radio_km END,
           -- C-CARRO-EEUU: guardarla de nuevo no la apaga ni le borra su estado (la edad de reparto sale
           -- de ahí en una ciudad de código corto). Solo cambian si llegan escritos.
           activa = CASE WHEN ?14 = 1 THEN ?9 ELSE activa END,
           region = CASE WHEN ?10 <> '' THEN ?10 ELSE region END,
           -- C-ZONA-IDIOMA: editarla sin mandar idioma tampoco se lo cambia.
           idioma = CASE WHEN ?13 = 1 THEN ?11 ELSE idioma END
         WHERE id = ?1`,
      )
      .bind(...valores),
  ]);
  if (!escrita.at(1)?.meta.changes)
    throw new ErrorDatos('No pudimos guardar la ciudad. Revisa sus datos.', undefined, 422);
  // C-ZONA-MUNICIPIO: el municipio elegido manda; si es oficial, también su código.
  const elegido = resolverMunicipio(d.pais, d.municipio);
  // C-TERRITORIO-OFICIAL: con el centro (nuevo o movido), su municipio oficial (si no se eligió uno).
  // Si el punto no se movió, no se recalcula: pisaría el municipio que corrigió el equipo.
  const movida = !existia || (conPunto && (d.lat !== existia.lat || d.lng !== existia.lng));
  if (!elegido.pcode && movida) await asignarMunicipio(c.env, base(c), d.id);
  if (elegido.nombre)
    await base(c)
      .prepare(
        'UPDATE zonas SET municipio = ?, municipio_pcode = COALESCE(?, municipio_pcode) WHERE id = ?',
      )
      .bind(elegido.nombre, elegido.pcode, d.id)
      .run();
  if (!existia) await encenderRegalosDeFabrica(c.env, base(c), d.id, yo.id);
  const espera = d.activa ? await pasarLosQueEsperan(c, base(c), d.id) : null;
  return c.json({ ok: true, espera });
});

/**
 * C-TERRITORIOS-VE (16 dic 2026, plan territorial V4.1) — Venezuela. El estado OFICIAL de cada zona
 * (`zonas.region` con la letra ISO), que decide la base de sus cuentas. GET: el plan (qué cambia y qué
 * solo puede resolver una persona). POST: lo escribe, zona por zona, solo si su `region` sigue igual a
 * lo leído, y deja la foto de antes y después en la auditoría. Nunca adivina: sale del `region` que ya
 * tiene o del estado del id. Siempre en la central (el catálogo es de todo el país).
 */
async function catalogoVenezuela(db: D1Database) {
  const { results } = await db
    .prepare("SELECT id, nombre, region, activa FROM zonas WHERE id LIKE 'VE-%' ORDER BY id")
    .all<ZonaDelCatalogo>();
  return results;
}

zonas.get('/admin/zonas/estados-oficiales', async (c) => {
  exigir(c, 'admin');
  const db = baseCentral(c.env) ?? base(c);
  const zonasVe = await catalogoVenezuela(db);
  return c.json({ zonas: zonasVe.length, ...planEstadosOficiales(zonasVe) });
});

zonas.post('/admin/zonas/estados-oficiales', async (c) => {
  const yo = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({ ids: z.array(z.string().trim().max(60)).min(1).max(200) }),
  );
  const db = baseCentral(c.env) ?? base(c);
  const { cambios } = planEstadosOficiales(await catalogoVenezuela(db));
  const pedidos = new Set(d.ids);
  const aplicar = cambios.filter((x) => pedidos.has(x.id));
  if (!aplicar.length) throw new ErrorDatos('Esas zonas ya tienen su estado oficial.', 'ids', 409);
  const r = await db.batch(
    aplicar.flatMap((x) => [
      db
        .prepare("UPDATE zonas SET region = ? WHERE id = ? AND coalesce(region, '') = ?")
        .bind(x.despues, x.id, x.antes),
      db
        .prepare(
          `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json)
           SELECT ?, 'zonas.estado_oficial', ?, ?, ? WHERE changes() > 0`,
        )
        .bind(
          yo.id,
          `zona:${x.id}`,
          JSON.stringify({ region: x.antes }),
          JSON.stringify({ region: x.despues, fuente: x.fuente }),
        ),
    ]),
  );
  const aplicados = aplicar.filter((_, i) => Number(r[i * 2]?.meta?.changes ?? 0) > 0);
  olvidarCatalogoZonas();
  return c.json({
    aplicados: aplicados.map((x) => ({ id: x.id, antes: x.antes, despues: x.despues })),
    sinCambio: aplicar.length - aplicados.length,
  });
});

zonas.patch('/admin/zonas/:id', async (c) => {
  const yo = exigir(c, 'admin');
  // C-FOTO-PUERTA: el mismo interruptor de la zona enciende o apaga que la primera foto de la
  // puerta sea obligatoria (de fábrica apagado en todas las zonas).
  const d = await leerCuerpo(
    c,
    z
      .object({
        activa: z.boolean().optional(),
        fotoPuertaObligatoria: z.boolean().optional(),
        // C-PANICO-ZONA: la persona responsable de la zona (recibe el SMS de pánico).
        responsableNombre: z.string().trim().max(60).optional(),
        responsableTelefono: z.string().trim().max(30).optional(),
        // C-TERRITORIO-OFICIAL: el equipo corrige el municipio si el centro cae en el de al lado.
        municipioPcode: z.string().trim().toUpperCase().max(12).optional(),
        // C-ZONA-MUNICIPIO: el municipio elegido o escrito a mano («» = vuelve al oficial).
        municipio: z.string().trim().max(80).optional(),
        // C-ZONA-IDIOMA: el idioma principal de la ciudad, sin tener que volver a escribirla entera.
        idioma: z.enum(['en', 'es']).optional(),
        // C-ZONA-GUARDAR-SIN-PISAR: quitar un estado mal puesto es una acción aparte; una casilla vacía
        // nunca lo borra.
        quitarRegion: z.literal(true).optional(),
      })
      .refine(
        (x) =>
          x.activa !== undefined ||
          x.fotoPuertaObligatoria !== undefined ||
          x.responsableNombre !== undefined ||
          x.responsableTelefono !== undefined ||
          x.municipioPcode !== undefined ||
          x.municipio !== undefined ||
          x.idioma !== undefined ||
          x.quitarRegion !== undefined,
        { error: 'No llegó ningún cambio.' },
      ),
  );
  const zonaPais = await base(c)
    .prepare('SELECT pais, region, activa, responsable_telefono FROM zonas WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{
      pais: string;
      region: string | null;
      activa: number;
      responsable_telefono: string | null;
    }>();
  // C-TERRITORIOS-VE: allá el estado decide en qué base viven las cuentas de la ciudad.
  if (d.quitarRegion && zonaPais?.pais.toUpperCase() === 'VE')
    throw new ErrorDatos(
      'En Venezuela el estado no se puede quitar: de ahí sale dónde viven las cuentas de la ciudad. Guarda la ciudad con el estado correcto.',
      'quitarRegion',
      409,
    );
  let telefono: string | null = null;
  if (d.responsableTelefono !== undefined && d.responsableTelefono !== '') {
    // C-TELEFONO-E164: se lee con el país de la zona («0412…» en Venezuela ya vale).
    telefono = aE164(d.responsableTelefono, zonaPais?.pais ?? null);
    if (!telefono)
      throw new ErrorDatos(
        'Ese celular no existe en el país de la zona. Revisa los dígitos o escribe el código del país, por ejemplo +58 412 0000000.',
        'responsableTelefono',
      );
  } else if (d.responsableTelefono === '') telefono = '';
  if (d.municipioPcode !== undefined) {
    const m = municipioParaMostrar(d.municipioPcode);
    if (!m || d.municipioPcode.slice(0, 2) !== zonaPais?.pais.toUpperCase())
      throw new ErrorDatos('Ese municipio no existe en el país de la zona.', 'municipioPcode', 422);
  }
  const elegido = d.municipio === undefined ? null : resolverMunicipio(zonaPais?.pais, d.municipio);
  // C-PANICO-ANTES-DE-ACTIVAR retirado (15 dic 2026, orden de Richard): encenderla o borrarle el
  // teléfono ya no se frena (C-SIN-AVISO-PANICO-SIN-RESPONSABLE).
  const r = await base(c)
    .prepare(
      `UPDATE zonas SET activa = COALESCE(?, activa), foto_puerta_obligatoria = COALESCE(?, foto_puerta_obligatoria),
        responsable_nombre = COALESCE(?, responsable_nombre), responsable_telefono = COALESCE(?, responsable_telefono),
        municipio_pcode = COALESCE(?, municipio_pcode), municipio = COALESCE(?, municipio),
        idioma = COALESCE(?, idioma), region = CASE WHEN ? = 1 THEN '' ELSE region END,
        -- C-PANICO-ANTES-DE-ACTIVAR: el teléfono que pone el equipo deja de ser heredado.
        responsable_heredado_de = CASE WHEN ? IS NOT NULL THEN '' ELSE responsable_heredado_de END WHERE id = ?`,
    )
    .bind(
      d.activa === undefined ? null : d.activa ? 1 : 0,
      d.fotoPuertaObligatoria === undefined ? null : d.fotoPuertaObligatoria ? 1 : 0,
      d.responsableNombre ?? null,
      telefono,
      d.municipioPcode ?? elegido?.pcode ?? null,
      elegido ? elegido.nombre : null,
      d.idioma ?? null,
      d.quitarRegion ? 1 : 0,
      telefono,
      c.req.param('id'),
    )
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Esa zona no existe.', undefined, 404);
  if (d.quitarRegion && zonaPais?.region) {
    await base(c)
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        yo.id,
        'zonas.quitar_estado',
        `zona:${c.req.param('id')}`,
        JSON.stringify({ region: zonaPais.region }),
        JSON.stringify({ region: '' }),
      )
      .run();
    olvidarCatalogoZonas();
  }
  const espera = d.activa ? await pasarLosQueEsperan(c, base(c), c.req.param('id')) : null;
  return c.json({ ok: true, espera });
});

// ───────────────────────── Cobertura pública (C-TERRITORIO) ─────────────────────────

/**
 * C-DISPONIBLE-MUNDO: una zona interna de pruebas (su nombre lleva «(pruebas)», como la de Novi
 * donde prueba el equipo) sigue funcionando, pero no se le anuncia al público como ciudad abierta.
 */
export const sinZonasDePrueba = (columna = 'nombre') =>
  `lower(${columna}) NOT LIKE '%(pruebas)%' AND lower(${columna}) NOT LIKE '%(test)%'`;
const SIN_ZONAS_DE_PRUEBA = sinZonasDePrueba();

/**
 * ¿Llega Divoox a este punto? Si no, en qué ciudades sí estamos y qué áreas abren pronto.
 * La app y la web la piden con la dirección del cliente; la decisión siempre es del servidor.
 */
zonas.get('/cobertura', async (c) => {
  const db = base(c);
  const q = z
    .object({
      lat: z.coerce.number().finite().optional(),
      lng: z.coerce.number().finite().optional(),
    })
    .safeParse(c.req.query());
  const r = await cobertura(
    db,
    q.success ? q.data.lat : undefined,
    q.success ? q.data.lng : undefined,
  );
  const { results: activas } = await db
    .prepare(
      `SELECT id, nombre, pais FROM zonas WHERE activa = 1 AND ${SIN_ZONAS_DE_PRUEBA} ORDER BY nombre`,
    )
    .all<{ id: string; nombre: string; pais: string }>();
  const { results: proximas } = await db
    .prepare(
      `SELECT a.nombre AS area, z.nombre AS ciudad, z.pais, a.apertura_prevista AS apertura
       FROM areas a JOIN zonas z ON z.id = a.zona_id WHERE a.estado = 'proximamente'
       ORDER BY a.apertura_prevista IS NULL, a.apertura_prevista, z.nombre, a.nombre LIMIT 50`,
    )
    .all();
  c.header('cache-control', 'public, max-age=60');
  return c.json({
    estado: r.estado,
    zona: r.zona ? { id: r.zona.id, nombre: r.zona.nombre, pais: r.zona.pais } : null,
    area: r.area
      ? { id: r.area.id, nombre: r.area.nombre, apertura: r.area.aperturaPrevista }
      : null,
    ciudadesActivas: activas,
    proximas,
  });
});

/**
 * C-DISPONIBLE-MUNDO (todos los países): dónde ya funciona Divoox, por país, y qué abre pronto.
 * La piden el registro y la pantalla de la dirección de las apps y la web. Solo lee.
 */
zonas.get('/disponibilidad', async (c) => {
  const db = base(c);
  const { results: activas } = await db
    .prepare(
      `SELECT nombre, pais FROM zonas WHERE activa = 1 AND ${SIN_ZONAS_DE_PRUEBA} ORDER BY pais, nombre`,
    )
    .all<{ nombre: string; pais: string }>();
  const { results: proximas } = await db
    .prepare(
      `SELECT DISTINCT z.nombre AS ciudad, z.pais, MIN(a.apertura_prevista) AS apertura
       FROM areas a JOIN zonas z ON z.id = a.zona_id
       WHERE a.estado = 'proximamente' AND z.activa = 0
       GROUP BY z.id ORDER BY apertura IS NULL, apertura, z.nombre LIMIT 30`,
    )
    .all<{ ciudad: string; pais: string; apertura: string | null }>();
  const porPais = new Map<string, string[]>();
  for (const z of activas) porPais.set(z.pais, [...(porPais.get(z.pais) ?? []), z.nombre]);
  const respuesta: Disponibilidad = {
    paises: [...porPais].map(([codigo, ciudades]) => ({
      codigo,
      nombre: { es: nombrePais(codigo, 'es'), en: nombrePais(codigo, 'en') },
      ciudades,
    })),
    proximas,
  };
  c.header('cache-control', 'public, max-age=300');
  return c.json(respuesta);
});

// ───────────────────────── Áreas de cada ciudad (superadmin) ─────────────────────────

type FilaAreaAdmin = {
  id: string;
  zona_id: string;
  nombre: string;
  estado: string;
  poligono: string;
  prioridad: number;
  apertura_prevista: string | null;
  creado_en: string;
  actualizado_en: string;
  franquicia_id: string | null;
  franquicia_nombre: string | null;
};

const aAreaAdmin = (a: FilaAreaAdmin) => ({
  id: a.id,
  zonaId: a.zona_id,
  nombre: a.nombre,
  estado: a.estado,
  poligono: leerPoligono(a.poligono),
  prioridad: Number(a.prioridad),
  aperturaPrevista: a.apertura_prevista,
  creada: a.creado_en,
  actualizada: a.actualizado_en,
  franquicia: a.franquicia_id ? { id: a.franquicia_id, nombre: a.franquicia_nombre ?? '' } : null,
});

const SELECT_AREA = `SELECT a.*, fa.franquicia_id, COALESCE(NULLIF(f.nombre, ''), f.dueno_correo) AS franquicia_nombre
  FROM areas a LEFT JOIN franquicia_areas fa ON fa.area_id = a.id LEFT JOIN franquicias f ON f.id = fa.franquicia_id`;

const poligonoValido = z.custom<[number, number][]>((v) => validarPoligono(v) === null, {
  error: 'El área no es válida: revisa que tenga al menos 3 puntos y que su borde no se cruce.',
});
const esquemaArea = z.object({
  nombre: z.string().trim().min(2).max(80),
  poligono: poligonoValido,
  estado: z.enum(ESTADOS_AREA).default('borrador'),
  prioridad: z.coerce.number().int().min(-100).max(100).default(0),
  aperturaPrevista: z.iso.date().nullable().default(null),
});

/** Regla de superposición: dos áreas publicadas de la misma ciudad no pueden pisarse. */
async function exigirSinSolape(
  db: D1Database,
  zonaId: string,
  poligono: [number, number][],
  estado: string,
  ignorar: string | null,
) {
  if (!(ESTADOS_PUBLICADOS as readonly string[]).includes(estado)) return;
  const { results } = await db
    .prepare(
      `SELECT id, nombre, poligono FROM areas WHERE zona_id = ? AND estado IN (${ESTADOS_PUBLICADOS.map(() => '?').join(',')}) AND id <> ?`,
    )
    .bind(zonaId, ...ESTADOS_PUBLICADOS, ignorar ?? '')
    .all<{ id: string; nombre: string; poligono: string }>();
  const choca = results.some((o) => poligonosSeSolapan(poligono, leerPoligono(o.poligono)));
  if (choca)
    throw new ErrorDatos(
      'Esta área se pisa con otra área publicada de la ciudad. Ajusta el borde (pueden compartirlo) o deja una de las dos en borrador.',
      'poligono',
      409,
    );
}

zonas.get('/admin/zonas/:id/areas', async (c) => {
  exigir(c, 'admin');
  const { results } = await base(c)
    .prepare(`${SELECT_AREA} WHERE a.zona_id = ? ORDER BY a.estado = 'cerrada', a.nombre`)
    .bind(c.req.param('id'))
    .all<FilaAreaAdmin>();
  return c.json({ areas: results.map(aAreaAdmin) });
});

zonas.post('/admin/zonas/:id/areas', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, esquemaArea);
  const db = base(c);
  const zonaId = c.req.param('id');
  if (!(await db.prepare('SELECT 1 FROM zonas WHERE id = ?').bind(zonaId).first()))
    throw new ErrorDatos('Esa ciudad no existe.', undefined, 404);
  await exigirSinSolape(db, zonaId, d.poligono, d.estado, null);
  const id = nuevoId();
  const k = caja(d.poligono);
  await db
    .prepare(
      `INSERT INTO areas (id, zona_id, nombre, estado, poligono, min_lat, max_lat, min_lng, max_lng, prioridad, apertura_prevista, actualizado_por)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .bind(
      id,
      zonaId,
      d.nombre,
      d.estado,
      JSON.stringify(d.poligono),
      k.minLat,
      k.maxLat,
      k.minLng,
      k.maxLng,
      d.prioridad,
      d.aperturaPrevista,
      u.id,
    )
    .run();
  await recalcularAreasCiudad(db, zonaId);
  const espera = d.estado === 'activa' ? await pasarLosQueEsperan(c, db, zonaId) : null;
  const f = await db.prepare(`${SELECT_AREA} WHERE a.id = ?`).bind(id).first<FilaAreaAdmin>();
  return c.json({ area: f ? aAreaAdmin(f) : null, espera }, 201);
});

zonas.patch('/admin/areas/:id', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, esquemaArea.partial());
  const db = base(c);
  const a = await db
    .prepare('SELECT * FROM areas WHERE id = ?')
    .bind(c.req.param('id'))
    .first<FilaAreaAdmin>();
  if (!a) throw new ErrorDatos('Esa área no existe.', undefined, 404);
  const poligono = d.poligono ?? leerPoligono(a.poligono);
  const estado = d.estado ?? a.estado;
  await exigirSinSolape(db, a.zona_id, poligono, estado, a.id);
  const k = caja(poligono);
  await db
    .prepare(
      `UPDATE areas SET nombre = ?, estado = ?, poligono = ?, min_lat = ?, max_lat = ?, min_lng = ?, max_lng = ?,
       prioridad = ?, apertura_prevista = ?, actualizado_en = datetime('now'), actualizado_por = ? WHERE id = ?`,
    )
    .bind(
      d.nombre ?? a.nombre,
      estado,
      JSON.stringify(poligono),
      k.minLat,
      k.maxLat,
      k.minLng,
      k.maxLng,
      d.prioridad ?? Number(a.prioridad),
      d.aperturaPrevista === undefined ? a.apertura_prevista : d.aperturaPrevista,
      u.id,
      a.id,
    )
    .run();
  await recalcularAreasCiudad(db, a.zona_id);
  const espera = estado === 'activa' ? await pasarLosQueEsperan(c, db, a.zona_id) : null;
  const f = await db.prepare(`${SELECT_AREA} WHERE a.id = ?`).bind(a.id).first<FilaAreaAdmin>();
  return c.json({ area: f ? aAreaAdmin(f) : null, espera });
});

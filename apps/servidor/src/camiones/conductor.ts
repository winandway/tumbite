import { Hono } from 'hono';
import { z } from 'zod';
import {
  CARROCERIAS_CAMION,
  type CargaPerdida,
  type ConfigCamiones,
  FOTOS_POR_CAMION,
  VOLUMEN_MAXIMO_M3,
  FRASE_PAGO,
  FRASE_PAGO_DESDE_FUERA,
  MOMENTOS_PAGO,
  partesDePago,
  LARGO_LUGAR,
  LARGO_QUE_LLEVA,
  type PasoCamion,
  TIPOS_DE_CAMION,
  carroceriasDeTipo,
  camionConReferencia,
  capacidadDeCamion,
  cargaVigente,
  motivoDeFoto,
  formatearMonto,
  nombreDeCamion,
  precioDeReferencia,
  primerNombre,
  referenciaDelConductor,
  repartoDeAcuerdo,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { nuevoId } from '../cripto';
import { guardarFoto } from '../fotoLimpia';
import { SQL_FOTOS_DE_CARGA } from './fotosCarga';
import { bloqueo, bloqueoEntre } from '../rutas/moderacion';
import { limiteIntentos } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { avisarA } from './avisos';
import { comisionDeReferencia, comisionSuya } from './referencia';
import {
  agregarFoto,
  clavesDe,
  fotosDe,
  idDeFoto,
  leerImagen,
  ordenarFotos,
  quitarFoto,
  servirFoto,
  revisionDeFotos,
} from './fotos';
import {
  CuerpoCalificar,
  CuerpoMensaje,
  calificar,
  cancelarAcuerdo,
  leerMotivo,
  trasCancelar,
} from './cliente';
import {
  type FilaAcuerdo,
  SQL_ACUERDO,
  SQL_ACUERDO_A_LA_VISTA,
  SQL_CAPACIDAD_KG,
  SQL_FLETE_VIVO,
  aMs,
  venceCarga,
  abiertoEn,
  acuerdoDelHilo,
  acuerdoPorId,
  acuerdoPublico,
  camionDelConductor,
  camionPropio,
  enSuLado,
  exigirAbierto,
  exigirRutaDelAcuerdo,
  exigirRutaPermitida,
  idiomaDe,
  leerConfig,
  relojDe,
  sqlMensajeALaVista,
  sqlSinBloqueo,
  zonaDe,
  exigirDiaDeFlete,
} from './comun';
import { llamadasDe } from './llamada';
import { permisosDelConductor } from './papelesCamion';
import {
  type FilaCarga,
  alcanzaParaComision,
  bloquearEnHilo,
  cargaPorId,
  cobrarSinTumbar,
  comisionDe,
  estadoDeComision,
  exigirComision,
  escribirEnHilo,
  exigirSinCelular,
  rutaDe,
  hayHilo,
  leerHilo,
  mudanzaDe,
} from './trato';
import { kilometrosDe, otraCiudad, rutaALaVista } from './lugarALaVista';
import { CuerpoProblema, contarProblema } from './problemas';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, orden de Richard por Gerencia) — Venezuela. Lo que hace el
 * conductor desde Driver: su aviso (foto, capacidad, nota), las cargas de su ciudad, contestar con su
 * precio, el chat, la tarjeta de acuerdo y los pasos de la franja. La comisión de Divoox sale de su
 * saldo prepago al entregar; el flete se lo paga el cliente a él, directo.
 */
export const camionesConductor = new Hono<{ Bindings: Env; Variables: Variables }>();

const LISTA = CARROCERIAS_CAMION.map((c) => `'${c}'`).join(', ');
const sinCache = (c: { header: (n: string, v: string) => void }) =>
  c.header('cache-control', 'private, no-store');

async function zonaDelConductor(db: D1Database, conductorId: string) {
  const f = await db
    .prepare('SELECT zona_id FROM repartidores WHERE usuario_id = ?')
    .bind(conductorId)
    .first<{ zona_id: string }>();
  return f ? zonaDe(db, f.zona_id) : null;
}

// ---------------------------------------------------------------- su aviso

camionesConductor.get('/conductor/camiones/ficha', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const idioma = idiomaDe(c);
  const zona = await zonaDelConductor(db, u.id);
  const { results } = await db
    .prepare(
      `SELECT v.id AS vehiculoId, v.estado, v.carroceria, v.marca, v.modelo, v.placa,
              COALESCE(f.capacidad_kg, 0) AS capacidadKg, COALESCE(f.volumen_m3, 0) AS volumenM3, COALESCE(f.nota, '') AS nota,
              COALESCE(f.visible, 1) AS visible, f.fotos
         FROM vehiculos v LEFT JOIN camiones_fichas f ON f.vehiculo_id = v.id
        WHERE v.conductor_id = ? AND v.tipo = 'carro' AND v.estado != 'retirado' AND v.carroceria IN (${LISTA})
        ORDER BY v.creado_en LIMIT 10`,
    )
    .bind(u.id)
    .all<{
      vehiculoId: string;
      estado: string;
      carroceria: string;
      marca: string;
      modelo: string;
      placa: string;
      capacidadKg: number;
      volumenM3: number;
      nota: string;
      visible: number;
      fotos: string | null;
    }>();
  const vivo = await db
    .prepare(
      `SELECT 1 FROM camiones_acuerdos a WHERE a.conductor_id = ? AND ${SQL_FLETE_VIVO} LIMIT 1`,
    )
    .bind(u.id)
    .first();
  const cuenta = await db
    .prepare('SELECT correo_confirmado_en AS en FROM usuarios WHERE id = ?')
    .bind(u.id)
    .first<{ en: string | null }>();
  // Con su ciudad apagada, también entra si tiene una carga abierta de otra ciudad que le avisaron.
  const permisos = await permisosDelConductor(db, u.id);
  const revision = await revisionDeFotos(db, u.id);
  const abierto =
    (zona ? await abiertoEn(db, zona.id, u.id) : false) || (await leAvisaronUna(db, u.id));
  sinCache(c);
  return c.json({
    zona: zona ? { id: zona.id, nombre: zona.nombre } : null,
    abierto,
    // El correo de una carga nueva solo sale a un correo confirmado: con esto Driver lo invita.
    correoConfirmado: Boolean(cuenta?.en),
    // Un flete contratado se termina aunque la ciudad se apague: con esto Driver no le esconde la entrada.
    fletesVivos: Boolean(vivo),
    // El ROTC es un registro de Venezuela: en otro país no se ofrece.
    conRotc: zona?.pais === 'VE',
    camiones: results.map((r) => ({
      permisos: permisos.flatMap(({ vehiculoId, ...p }) =>
        vehiculoId === r.vehiculoId ? [p] : [],
      ),
      vehiculoId: r.vehiculoId,
      estado: r.estado,
      carroceria: r.carroceria,
      nombre: nombreDeCamion(r.carroceria, idioma),
      vehiculo: [r.marca, r.modelo].filter(Boolean).join(' '),
      placa: r.placa,
      capacidadKg: Number(r.capacidadKg),
      volumenM3: Number(r.volumenM3),
      capacidad: capacidadDeCamion(r.carroceria, r.capacidadKg, idioma),
      nota: r.nota,
      visible: r.visible === 1,
      fotos: clavesDe(r.fotos).map((k) => ({
        id: idDeFoto(k),
        url: `/datos/conductor/camiones/ficha/fotos/${idDeFoto(k)}?vehiculo=${encodeURIComponent(r.vehiculoId)}`,
        estado: revision.get(k)?.estado ?? 'pendiente',
        motivo: motivoDeFoto(revision.get(k)?.motivo ?? '', idioma),
      })),
    })),
  });
});

async function leAvisaronUna(db: D1Database, conductorId: string) {
  const cfg = await leerConfig(db);
  const { results } = await db
    .prepare(
      `SELECT DISTINCT g.zona_id AS zonaId FROM camiones_avisos s JOIN camiones_cargas g ON g.id = s.carga_id
        WHERE s.conductor_id = ? AND s.canal = 'aviso' AND s.creado_en > datetime('now', ?)
          AND g.estado = 'abierta' AND g.dia >= date('now', '-14 hours') LIMIT 5`,
    )
    .bind(conductorId, `-${cfg.diasAbierta} days`)
    .all<{ zonaId: string }>();
  for (const { zonaId } of results) if (await abiertoEn(db, zonaId, conductorId)) return true;
  return false;
}

const CuerpoFicha = z
  .object({
    vehiculoId: z.string().trim().min(1).max(64),
    capacidadKg: z.number().int().min(0).max(60_000).default(0),
    volumenM3: z.number().int().min(0).max(VOLUMEN_MAXIMO_M3).default(0),
    nota: z.string().trim().max(160).default(''),
    visible: z.boolean().default(true),
  })
  .strict();

camionesConductor.put('/conductor/camiones/ficha', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const d = await leerCuerpo(c, CuerpoFicha);
  const id = await camionPropio(db, d.vehiculoId, u.id);
  exigirSinCelular({ nota: d.nota });
  await db
    .prepare(
      `INSERT INTO camiones_fichas (vehiculo_id, conductor_id, capacidad_kg, volumen_m3, nota, visible)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(vehiculo_id) DO UPDATE SET capacidad_kg = excluded.capacidad_kg, volumen_m3 = excluded.volumen_m3, nota = excluded.nota,
         visible = excluded.visible, actualizado_en = datetime('now')`,
    )
    .bind(id, u.id, d.capacidadKg, d.volumenM3, d.nota, d.visible ? 1 : 0)
    .run();
  return c.json({ ok: true });
});

/**
 * Una foto más para su aviso. La app manda cada una por su lado y con su marca (`subida`). Con `reemplaza`
 * cambia esa foto, en su mismo lugar.
 */
camionesConductor.post('/conductor/camiones/ficha/fotos', limiteIntentos(60, 60_000), async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const vehiculoId = await camionPropio(db, String(c.req.query('vehiculo') ?? ''), u.id);
  const r = await agregarFoto(
    db,
    {
      vehiculoId,
      conductorId: u.id,
      subida: c.req.query('subida'),
      reemplaza: c.req.query('reemplaza'),
    },
    await leerImagen(c),
  );
  return c.json({ ok: true, id: r.id }, r.nueva ? 201 : 200);
});

camionesConductor.put('/conductor/camiones/ficha/fotos', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const d = await leerCuerpo(
    c,
    z
      .object({
        vehiculoId: z.string().trim().min(1).max(64),
        orden: z.array(z.string().max(160)).max(FOTOS_POR_CAMION),
      })
      .strict(),
  );
  await ordenarFotos(db, await camionPropio(db, d.vehiculoId, u.id), d.orden);
  return c.json({ ok: true });
});

camionesConductor.delete('/conductor/camiones/ficha/fotos/:foto', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const id = await camionPropio(db, String(c.req.query('vehiculo') ?? ''), u.id);
  await quitarFoto(c.env, db, id, c.req.param('foto'));
  return c.json({ ok: true });
});

/** Su propia foto, también con el aviso oculto: así la puede ordenar y borrar. */
camionesConductor.get('/conductor/camiones/ficha/fotos/:foto', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const id = await camionPropio(db, String(c.req.query('vehiculo') ?? ''), u.id);
  return servirFoto(c.env, await fotosDe(db, id), c.req.param('foto'), false);
});

// ---------------------------------------------------------------- las cargas de su ciudad

type FilaLista = FilaCarga & {
  ciudad: string;
  ciudadEntregar: string;
  zonaHoraria: string;
  pais: string;
  moneda: string;
  cliente: string;
  miPrecio: number | null;
  miEstado: string | null;
  miCamion: string | null;
  sinLeer: number;
};

/** Sus camiones aprobados y a la vista, con los kilos que lleva cada uno, en el orden en que los registró. */
/** SQL: ese conductor (`?1`) tiene un camión del tipo que pide la carga `g`. */
const SQL_ES_DE_ESE_TIPO = `SELECT 1 FROM vehiculos v LEFT JOIN camiones_fichas f ON f.vehiculo_id = v.id
             WHERE v.conductor_id = ?1 AND v.tipo = 'carro' AND v.estado = 'aprobado' AND COALESCE(f.visible, 1) = 1
               AND (${TIPOS_DE_CAMION.map(
                 (t) =>
                   `(g.tipo_camion = '${t}' AND v.carroceria IN (${(carroceriasDeTipo(t) ?? []).map((c) => `'${c}'`).join(', ')}))`,
               ).join(' OR ')})`;

async function camionesPropios(db: D1Database, conductorId: string) {
  const { results } = await db
    .prepare(
      `SELECT v.id, v.carroceria, ${SQL_CAPACIDAD_KG} AS kg
         FROM vehiculos v LEFT JOIN camiones_fichas f ON f.vehiculo_id = v.id
        WHERE v.conductor_id = ? AND v.tipo = 'carro' AND v.estado = 'aprobado'
          AND v.carroceria IN (${LISTA}) AND COALESCE(f.visible, 1) = 1
        ORDER BY v.creado_en LIMIT 10`,
    )
    .bind(conductorId)
    .all<{ id: string; carroceria: string; kg: number }>();
  return results;
}

const DIAS_PERDIDAS = 7;
const TOPE_PERDIDAS = 3;

/**
 * Lo que ya no está, de los últimos siete días y tres como mucho: cargas que se le avisaron y no
 * contestó, y los precios que mandó y nadie tomó, que ya vencieron (la carga venció, se cerró o la tomó
 * otro). Se calcula al leer: mirar no escribe. No salen la de «no me interesa», la que le retiró el
 * precio ni la que contrató él.
 */
async function cargasPerdidas(
  db: D1Database,
  conductorId: string,
  cfg: ConfigCamiones,
  idioma: 'es' | 'en',
) {
  const { results } = await db
    .prepare(
      `SELECT g.id, z.nombre AS recoger, COALESCE(ze.nombre, g.entregar_sector, '') AS entregar, g.estado, g.dia,
              COALESCE(ze.nombre, '') AS ciudadEntregar, s.conectado,
              r.precio AS miPrecio, r.moneda,
              g.creado_en, g.actualizado_en, z.zona_horaria AS zonaHoraria,
              (SELECT a.aceptado_en FROM camiones_acuerdos a WHERE a.carga_id = g.id AND a.estado = 'aceptado') AS tomadaEn
         FROM camiones_cargas g
         JOIN zonas z ON z.id = g.zona_id
         LEFT JOIN zonas ze ON ze.id = g.zona_entrega_id
         LEFT JOIN camiones_avisos s ON s.carga_id = g.id AND s.conductor_id = ?1 AND s.canal = 'aviso'
         LEFT JOIN camiones_respuestas r ON r.carga_id = g.id AND r.conductor_id = ?1
        WHERE g.id IN (SELECT carga_id FROM camiones_avisos WHERE conductor_id = ?1 AND canal = 'aviso'
                       UNION SELECT carga_id FROM camiones_respuestas WHERE conductor_id = ?1 AND estado = 'enviada')
          AND g.creado_en > datetime('now', ?2) AND g.que_lleva != ''
          AND ${sqlSinBloqueo('g.cliente_id', '?1')}
          AND COALESCE(r.estado, 'enviada') = 'enviada'
          AND NOT EXISTS (SELECT 1 FROM camiones_acuerdos a WHERE a.carga_id = g.id AND a.conductor_id = ?1 AND a.paso IS NOT NULL)
        ORDER BY g.creado_en DESC LIMIT 60`,
    )
    // Lo más viejo que pudo cerrarse esta semana: publicada hace los días que vive una carga, y esos siete.
    .bind(conductorId, `-${cfg.diasAbierta + DIAS_PERDIDAS} days`)
    .all<{
      id: string;
      recoger: string;
      entregar: string;
      ciudadEntregar: string;
      conectado: number | null;
      miPrecio: number | null;
      moneda: string | null;
      estado: string;
      dia: string;
      creado_en: string;
      actualizado_en: string;
      zonaHoraria: string;
      tomadaEn: string | null;
    }>();
  const ahora = Date.now();
  const perdidas: CargaPerdida[] = [];
  for (const g of results) {
    const vence = venceCarga(g, g.zonaHoraria, cfg);
    if (g.estado === 'abierta' && vence > ahora) continue;
    const ms = g.tomadaEn
      ? aMs(g.tomadaEn)
      : g.estado === 'abierta'
        ? vence
        : aMs(g.actualizado_en);
    if (ahora - ms > DIAS_PERDIDAS * 86_400_000) continue;
    perdidas.push({
      id: g.id,
      recoger: g.recoger,
      entregar: g.entregar || otraCiudad(idioma),
      motivo: g.tomadaEn ? 'tomada' : 'vencida',
      cuando: new Date(ms).toISOString().slice(0, 19).replace('T', ' '),
      ciudadRecoger: g.recoger,
      ciudadEntregar: g.ciudadEntregar,
      // Contestó: estuvo ahí. No se le dice que la perdió por estar desconectado.
      estabaConectado: g.miPrecio !== null || g.conectado === null ? null : g.conectado === 1,
      ...(g.miPrecio !== null ? { miPrecio: g.miPrecio, moneda: g.moneda ?? '' } : {}),
    });
  }
  return perdidas.sort((a, b) => (a.cuando < b.cuando ? 1 : -1)).slice(0, TOPE_PERDIDAS);
}

camionesConductor.get('/conductor/camiones/cargas', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const idioma = idiomaDe(c);
  const cfg = await leerConfig(db);
  const [zona, camion, camiones] = await Promise.all([
    zonaDelConductor(db, u.id),
    camionDelConductor(db, u.id, cfg, idioma),
    camionesPropios(db, u.id),
  ]);
  sinCache(c);
  if (!zona || !camion) return c.json({ abierto: false, camion, cargas: [], perdidas: [] });
  const { results } = await db
    .prepare(
      `SELECT g.*, ${SQL_FOTOS_DE_CARGA('g')} AS fotos, z.nombre AS ciudad, COALESCE(ze.nombre, '') AS ciudadEntregar, z.zona_horaria AS zonaHoraria, z.pais, z.moneda, cl.nombre AS cliente,
              r.precio AS miPrecio, r.estado AS miEstado, r.vehiculo_id AS miCamion,
              (SELECT COUNT(*) FROM camiones_mensajes m WHERE m.carga_id = g.id AND m.conductor_id = ?1
                  AND m.de = 'cliente' AND m.leido_en IS NULL
                  AND ${sqlMensajeALaVista('m')}) AS sinLeer
         FROM camiones_cargas g
         JOIN zonas z ON z.id = g.zona_id
         LEFT JOIN zonas ze ON ze.id = g.zona_entrega_id
         JOIN usuarios cl ON cl.id = g.cliente_id
         LEFT JOIN camiones_respuestas r ON r.carga_id = g.id AND r.conductor_id = ?1
        WHERE g.estado = 'abierta' AND g.cliente_id != ?1
          -- Las de su ciudad, y las de otras que le avisaron (por cercanía o por destino) o ya contestó.
          AND (g.zona_id = ?2 OR r.estado = 'enviada' OR EXISTS (SELECT 1 FROM camiones_avisos s
                 WHERE s.carga_id = g.id AND s.conductor_id = ?1 AND s.canal = 'aviso'))
          AND ${sqlSinBloqueo('g.cliente_id', '?1')}
          AND (g.camion_id IS NULL OR g.camion_id IN (SELECT id FROM vehiculos WHERE conductor_id = ?1))
          AND COALESCE(r.estado, '') != 'no_interesa'
          -- Solo las que alguno de sus camiones puede llevar (la que ya contestó no se le esconde).
          AND (g.peso_kg IS NULL OR r.estado = 'enviada' OR EXISTS (
            SELECT 1 FROM vehiculos v LEFT JOIN camiones_fichas f ON f.vehiculo_id = v.id
             WHERE v.conductor_id = ?1 AND v.tipo = 'carro' AND v.estado = 'aprobado'
               AND COALESCE(f.visible, 1) = 1 AND ${SQL_CAPACIDAD_KG} >= g.peso_kg))
          AND (g.tipo_camion IS NULL OR g.camion_id IS NOT NULL OR r.estado = 'enviada' OR EXISTS (${SQL_ES_DE_ESE_TIPO}))
          AND g.creado_en > datetime('now', ?3)
        ORDER BY g.creado_en DESC, g.rowid DESC LIMIT 60`,
    )
    .bind(u.id, zona.id, `-${cfg.diasAbierta} days`)
    .all<FilaLista>();
  // Manda la ciudad de la carga: si ahí Camiones está apagado, no sale.
  const abiertas = new Map([[zona.id, await abiertoEn(db, zona.id, u.id)]]);
  for (const g of results)
    if (!abiertas.has(g.zona_id)) abiertas.set(g.zona_id, await abiertoEn(db, g.zona_id, u.id));
  const ahora = Date.now();
  const cargas = [];
  const comisiones = new Map<string, { ciudad: number | null; suya: number | null }>();
  for (const g of results) {
    if (!abiertas.get(g.zona_id)) continue;
    const { hoy } = relojDe(g.zonaHoraria);
    if (!cargaVigente({ dia: g.dia, creadaMs: aMs(g.creado_en) }, ahora, hoy, cfg)) continue;
    const enviado = g.miEstado === 'enviada' && g.miPrecio ? g.miPrecio : null;
    // Para cuál de sus camiones es: con el que contestó, el que escogió el cliente o el primero que puede.
    const tipos = carroceriasDeTipo(g.tipo_camion);
    const suyo =
      (enviado && camiones.find((v) => v.id === g.miCamion)) ||
      camiones.find((v) => v.id === g.camion_id) ||
      camiones.find((v) => v.kg >= (g.peso_kg ?? 0) && (!tipos || tipos.includes(v.carroceria))) ||
      camiones.find((v) => v.kg >= (g.peso_kg ?? 0)) ||
      camiones[0];
    // C-CAMIONES-REFERENCIA: el mismo rango que ve el cliente, y lo que le queda a él. Al de la pickup
    // o la van no: no tenemos dato.
    if (g.ruta_m && !comisiones.has(g.zona_id)) {
      const deLaCarga = { id: g.zona_id, pais: g.pais, moneda: g.moneda };
      const ciudad = await comisionDeReferencia(db, cfg, deLaCarga);
      const suya = ciudad === null ? null : await comisionSuya(db, u.id, deLaCarga);
      comisiones.set(g.zona_id, { ciudad, suya });
    }
    const { ciudad: comisionPb = null, suya = null } = comisiones.get(g.zona_id) ?? {};
    const rango =
      comisionPb === null || !camionConReferencia(suyo?.carroceria)
        ? null
        : precioDeReferencia(
            {
              metros: g.ruta_m,
              pesoKg: g.peso_kg,
              carroceria: g.camion_id ? suyo?.carroceria : null,
              comisionPb,
              moneda: g.moneda,
            },
            cfg,
          );
    cargas.push({
      id: g.id,
      queLleva: g.que_lleva,
      ...rutaALaVista(
        { ...g, ciudad_recoger: g.ciudad, ciudad_entregar: g.ciudadEntregar },
        idioma,
      ),
      km: kilometrosDe(g),
      dia: g.dia,
      zonaHoraria: g.zonaHoraria,
      pesoKg: g.peso_kg,
      ...mudanzaDe(g),
      ciudad: g.ciudad,
      ciudadRecoger: g.ciudad,
      ciudadEntregar: g.ciudadEntregar,
      cliente: primerNombre(g.cliente),
      paraMi: g.camion_id !== null,
      camion: suyo ? { id: suyo.id, nombre: nombreDeCamion(suyo.carroceria, idioma) } : null,
      moneda: g.moneda,
      referencia: rango && suya !== null ? referenciaDelConductor(rango, suya) : rango,
      creadaEn: g.creado_en,
      venceEn: new Date(venceCarga(g, g.zonaHoraria, cfg)).toISOString(),
      sinLeer: Number(g.sinLeer),
      // Lo que ya contestó, con su ganancia y la comisión de Divoox aparte.
      miRespuesta: enviado
        ? await repartoDe(db, {
            conductorId: u.id,
            pais: g.pais,
            zonaId: g.zona_id,
            moneda: g.moneda,
            precio: enviado,
          })
        : null,
    });
  }
  return c.json({
    abierto: cargas.length > 0 || abiertas.get(zona.id) === true,
    camion,
    cargas,
    perdidas: await cargasPerdidas(db, u.id, cfg, idioma),
  });
});

/**
 * Lo que le queda de ese precio. Sin política de comisión no se inventa un cero: `comisionPorConfirmar`
 * dice que esa ganancia todavía no lleva la comisión (y el acuerdo no se podrá firmar hasta que exista).
 */
async function repartoDe(db: D1Database, a: Parameters<typeof comisionDe>[1]) {
  const comision = await comisionDe(db, a);
  return {
    ...repartoDeAcuerdo(a.precio, comision ?? 0),
    comisionPorConfirmar: comision === null,
  };
}

/**
 * Con cuál de sus camiones atiende esa carga: el que él indica; si no, el de la respuesta que ya mandó,
 * el que el cliente escogió, o el primero que registró.
 */
async function camionParaLaCarga(
  db: D1Database,
  g: FilaCarga,
  conductorId: string,
  cfg: ConfigCamiones,
  vehiculoId: string | undefined,
) {
  const suyo = (id: string | null, pesoKg = g.peso_kg) =>
    camionDelConductor(db, conductorId, cfg, 'es', id, pesoKg);
  // Tiene camión, pero ninguno (o no el que pidió) puede con esa carga.
  const noPuede = async (id: string | null) => {
    if (g.peso_kg && (await suyo(id, null)))
      throw new ErrorDatos('Ese camión no puede con el peso de esta carga.', 'vehiculoId', 422);
  };
  if (vehiculoId) {
    const pedido = await suyo(vehiculoId);
    if (!pedido) await noPuede(vehiculoId);
    if (!pedido)
      throw new ErrorDatos('No encontramos ese camión entre tus vehículos.', 'vehiculoId', 404);
    return pedido;
  }
  const antes = await db
    .prepare(
      "SELECT vehiculo_id FROM camiones_respuestas WHERE carga_id = ? AND conductor_id = ? AND estado = 'enviada'",
    )
    .bind(g.id, conductorId)
    .first<{ vehiculo_id: string }>();
  // Si ese camión ya no está a la vista (lo escondió o perdió su aprobación), el siguiente. El cliente
  // ve siempre en la respuesta y en el acuerdo cuál es.
  for (const id of [antes?.vehiculo_id, g.camion_id])
    if (id) {
      const camion = await suyo(id);
      if (camion) return camion;
    }
  // Si pidió un tipo de camión, primero el suyo que lo es.
  const cualquiera =
    (g.tipo_camion &&
      (await camionDelConductor(db, conductorId, cfg, 'es', null, g.peso_kg, g.tipo_camion))) ||
    (await suyo(null));
  if (!cualquiera) await noPuede(null);
  return cualquiera;
}

/** La carga, si ese conductor la puede atender: abierta, vigente, de su ciudad y con su camión aprobado. */
async function cargaParaContestar(
  db: D1Database,
  cargaId: string,
  conductorId: string,
  vehiculoId?: string,
) {
  const g = await cargaPorId(db, cargaId);
  if (!g || g.cliente_id === conductorId)
    throw new ErrorDatos('No encontramos esa carga.', undefined, 404);
  const cfg = await leerConfig(db);
  const [zona, camion] = await Promise.all([
    zonaDe(db, g.zona_id),
    camionParaLaCarga(db, g, conductorId, cfg, vehiculoId),
  ]);
  if (!zona) throw new ErrorDatos('No encontramos esa carga.', undefined, 404);
  await exigirAbierto(db, zona.id, conductorId);
  exigirRutaPermitida(rutaDe(g));
  if (!camion)
    throw new ErrorDatos(
      'Para contestar cargas necesitas un camión aprobado en tu cuenta.',
      undefined,
      403,
    );
  const vigente = cargaVigente(
    { dia: g.dia, creadaMs: aMs(g.creado_en) },
    Date.now(),
    relojDe(zona.zonaHoraria).hoy,
    cfg,
  );
  if (g.estado !== 'abierta' || !vigente)
    throw new ErrorDatos('Esa carga ya no está abierta.', undefined, 409);
  if (g.camion_id && g.camion_id !== camion.id) {
    const suyo = await db
      .prepare('SELECT 1 FROM vehiculos WHERE id = ? AND conductor_id = ?')
      .bind(g.camion_id, conductorId)
      .first();
    if (!suyo) throw new ErrorDatos('No encontramos esa carga.', undefined, 404);
  }
  return { g, zona, camion, cfg };
}

/** Con cuál de sus camiones (opcional): tiene que ser suyo y estar aprobado. */
const vehiculoId = z.string().trim().min(1).max(64).optional();
const precio = z.number().int().positive('Escribe tu precio.').max(100_000_000);

/** Cuánto le queda al conductor con ese precio (mientras lo escribe). No guarda nada. */
camionesConductor.get('/conductor/camiones/cargas/:id/reparto', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const g = await cargaPorId(db, c.req.param('id'));
  const zona = g ? await zonaDe(db, g.zona_id) : null;
  const valor = Math.round(Number(c.req.query('precio')));
  if (!g || !zona || g.cliente_id === u.id || !(valor > 0) || !(await enSuLado(db, zona.id, u.id)))
    throw new ErrorDatos('No encontramos esa carga.', undefined, 404);
  sinCache(c);
  return c.json({
    moneda: zona.moneda,
    ...(await repartoDe(db, {
      conductorId: u.id,
      pais: zona.pais,
      zonaId: zona.id,
      moneda: zona.moneda,
      precio: valor,
    })),
  });
});

camionesConductor.put('/conductor/camiones/cargas/:id/respuesta', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const d = await leerCuerpo(c, z.object({ precio, vehiculoId }).strict());
  const { g, zona, camion, cfg } = await cargaParaContestar(
    db,
    c.req.param('id'),
    u.id,
    d.vehiculoId,
  );
  // Con un bloqueo entre los dos no llega; el mensaje no dice por qué (nadie sabe que lo bloquearon).
  if (await bloqueoEntre(db, g.cliente_id, u.id))
    throw new ErrorDatos('No pudimos enviar tu respuesta a esta carga.', undefined, 409);
  const antes = await db
    .prepare(
      'SELECT estado, precio, cambios FROM camiones_respuestas WHERE carga_id = ? AND conductor_id = ?',
    )
    .bind(g.id, u.id)
    .first<{ estado: string; precio: number; cambios: number }>();
  // Retirarla y volver a mandarla con otro precio también cuenta como un cambio.
  const cambia = Boolean(antes && antes.precio > 0 && antes.precio !== d.precio);
  if (cambia && Number(antes?.cambios) >= cfg.cambiosDePrecio)
    throw new ErrorDatos(
      'Ya cambiaste tu precio varias veces en esta carga. Escríbele al cliente para acordarlo.',
      'precio',
      409,
    );
  await db
    .prepare(
      `INSERT INTO camiones_respuestas (carga_id, conductor_id, vehiculo_id, precio, moneda, estado)
       VALUES (?, ?, ?, ?, ?, 'enviada')
       ON CONFLICT(carga_id, conductor_id) DO UPDATE SET vehiculo_id = excluded.vehiculo_id,
         precio = excluded.precio, moneda = excluded.moneda, estado = 'enviada',
         cambios = cambios + (precio > 0 AND precio != excluded.precio), actualizado_en = datetime('now')`,
    )
    .bind(g.id, u.id, camion.id, d.precio, zona.moneda)
    .run();
  // Un aviso por camión y carga: cambiar el precio no le suena otra vez al cliente.
  if (antes?.estado !== 'enviada')
    await avisarA(
      c.env,
      db,
      { id: g.cliente_id, app: 'cliente' },
      {
        titulo: `${primerNombre(u.nombre)} te contestó con su precio`,
        cuerpo: `${camion.nombre} para tu carga: ${g.que_lleva}. Ábrelo para ver el precio y escribirle.`,
      },
      {
        titulo: `${primerNombre(u.nombre)} sent you a price`,
        cuerpo: `${camion.nombre} for your load: ${g.que_lleva}. Open it to see the price and message them.`,
      },
      { tipo: 'camiones_respuesta', cargaId: g.id },
    );
  return c.json({
    moneda: zona.moneda,
    ...(await repartoDe(db, {
      conductorId: u.id,
      pais: zona.pais,
      zonaId: zona.id,
      moneda: zona.moneda,
      precio: d.precio,
    })),
  });
});

camionesConductor.delete('/conductor/camiones/cargas/:id/respuesta', async (c) => {
  const u = exigir(c, 'repartidor');
  await base(c)
    .prepare(
      `UPDATE camiones_respuestas SET estado = 'retirada', actualizado_en = datetime('now')
        WHERE carga_id = ? AND conductor_id = ? AND estado = 'enviada'`,
    )
    .bind(c.req.param('id'), u.id)
    .run();
  return c.json({ ok: true });
});

/** «No me interesa»: esa carga no le vuelve a salir. */
camionesConductor.post('/conductor/camiones/cargas/:id/no-interesa', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const { g, zona, camion } = await cargaParaContestar(db, c.req.param('id'), u.id);
  await db
    .prepare(
      `INSERT INTO camiones_respuestas (carga_id, conductor_id, vehiculo_id, precio, moneda, estado)
       VALUES (?, ?, ?, 0, ?, 'no_interesa')
       ON CONFLICT(carga_id, conductor_id) DO UPDATE SET estado = 'no_interesa', actualizado_en = datetime('now')`,
    )
    .bind(g.id, u.id, camion.id, zona.moneda)
    .run();
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- chat

async function hiloDelConductor(db: D1Database, cargaId: string, conductorId: string) {
  const g = await cargaPorId(db, cargaId);
  if (!g || g.cliente_id === conductorId || !(await hayHilo(db, g, conductorId)))
    throw new ErrorDatos(
      'Contesta la carga con tu precio y podrás escribirle al cliente.',
      undefined,
      403,
    );
  return g;
}

camionesConductor.get('/conductor/camiones/cargas/:id/chat', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const g = await hiloDelConductor(db, c.req.param('id'), u.id);
  const [cfg, mensajes, acuerdo, bloqueaste, cliente] = await Promise.all([
    leerConfig(db),
    leerHilo(db, g, u.id, 'conductor'),
    acuerdoDelHilo(db, g.id, u.id),
    // Quien bloqueó lo ve en su chat; el bloqueado nunca se entera.
    bloqueo(db, u.id, g.cliente_id),
    db.prepare('SELECT nombre FROM usuarios WHERE id = ?').bind(g.cliente_id).first<{
      nombre: string;
    }>(),
  ]);
  sinCache(c);
  return c.json({
    carga: {
      id: g.id,
      queLleva: g.que_lleva,
      ...(acuerdo?.estado === 'aceptado'
        ? { recoger: g.recoger, entregar: g.entregar }
        : { ...rutaALaVista(g, idiomaDe(c)), km: kilometrosDe(g) }),
      dia: g.dia,
      pesoKg: g.peso_kg,
      ...mudanzaDe(g),
      estado: g.estado,
    },
    cliente: primerNombre(cliente?.nombre),
    bloqueaste,
    mensajes,
    acuerdo: acuerdo ? paraConductor(acuerdo, idiomaDe(c), cfg) : null,
  });
});

camionesConductor.post('/conductor/camiones/cargas/:id/chat', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const { texto } = await leerCuerpo(c, CuerpoMensaje);
  const g = await hiloDelConductor(db, c.req.param('id'), u.id);
  const mensaje = await escribirEnHilo(db, await leerConfig(db), g, u.id, 'conductor', texto);
  // Si el cliente lo bloqueó, no recibe el aviso (y quien escribe no se entera).
  if (!(await bloqueo(db, g.cliente_id, u.id)))
    await avisarA(
      c.env,
      db,
      { id: g.cliente_id, app: 'cliente' },
      { titulo: `${primerNombre(u.nombre)} te escribió`, cuerpo: mensaje.texto },
      { titulo: `${primerNombre(u.nombre)} sent you a message`, cuerpo: mensaje.texto },
      { tipo: 'camiones_mensaje', cargaId: g.id, conductorId: u.id },
    );
  return c.json({ mensaje }, 201);
});

/** Bloquear al cliente de este hilo: el mismo bloqueo de la cuenta («Personas bloqueadas»). */
camionesConductor.post(
  '/conductor/camiones/cargas/:id/chat/bloquear',
  limiteIntentos(30, 60_000),
  async (c) => {
    const u = exigir(c, 'repartidor');
    const db = base(c);
    const g = await hiloDelConductor(db, c.req.param('id'), u.id);
    await bloquearEnHilo(db, u.id, g.cliente_id);
    return c.json({ ok: true }, 201);
  },
);

// ---------------------------------------------------------------- acuerdo

/** El acuerdo como lo ve el conductor: con su ganancia y la comisión de Divoox aparte. */
function paraConductor(a: FilaAcuerdo, idioma: 'es' | 'en', cfg: ConfigCamiones) {
  const comision =
    a.comision_cobrada > 0 ? a.comision_cobrada : a.comision_anulada_en ? 0 : a.comision_prevista;
  return {
    ...acuerdoPublico(a, idioma, 'conductor', cfg),
    ...repartoDeAcuerdo(a.precio, comision),
    comisionEstado: estadoDeComision(a),
    cambio: a.estado === 'cambio_pedido' ? { precio: a.cambio_precio, nota: a.cambio_nota } : null,
  };
}

const CuerpoAcuerdo = z
  .object({
    queLleva: z.string().trim().min(3, 'Cuéntanos qué vas a llevar.').max(LARGO_QUE_LLEVA),
    recoger: z.string().trim().min(3, 'Escribe dónde se recoge la carga.').max(LARGO_LUGAR),
    entregar: z.string().trim().min(3, 'Escribe dónde se entrega la carga.').max(LARGO_LUGAR),
    dia: z.string().trim().max(10),
    precio,
    cuandoPaga: z.enum(MOMENTOS_PAGO).default('al_entregar'),
    vehiculoId,
  })
  .strict();

/**
 * El conductor llena la tarjeta de acuerdo. Antes de mandarla se comprueba que pueda pagar la
 * comisión: si no le alcanza, la tarjeta no sale y el cliente sigue con sus demás respuestas.
 */
camionesConductor.post('/conductor/camiones/cargas/:id/acuerdo', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const d = await leerCuerpo(c, CuerpoAcuerdo);
  const { g, zona, camion, cfg } = await cargaParaContestar(
    db,
    c.req.param('id'),
    u.id,
    d.vehiculoId,
  );
  if (!(await hayHilo(db, g, u.id)))
    throw new ErrorDatos(
      'Contesta la carga con tu precio y podrás escribirle al cliente.',
      undefined,
      403,
    );
  if (await bloqueoEntre(db, g.cliente_id, u.id))
    throw new ErrorDatos('No pudimos enviar tu acuerdo para esta carga.', undefined, 409);
  exigirDiaDeFlete(d.dia, relojDe(zona.zonaHoraria).hoy);
  exigirSinCelular({ queLleva: d.queLleva, recoger: d.recoger, entregar: d.entregar });
  // C-CAMIONES-SOLO-SECTOR: el conductor no conoce la dirección, así que en el acuerdo va la del cliente.
  // Lo que mande su app se revisa igual, pero no se guarda; si es lo que le mostramos, vale la carga.
  exigirRutaPermitida(rutaDe(g));
  const vistas = [rutaALaVista(g, 'es'), rutaALaVista(g, 'en')];
  exigirRutaDelAcuerdo(
    {
      recoger: vistas.some((v) => v.recoger === d.recoger) ? g.recoger : d.recoger,
      entregar: vistas.some((v) => v.entregar === d.entregar) ? g.entregar : d.entregar,
    },
    rutaDe(g),
  );
  const quien = { conductorId: u.id, pais: zona.pais, moneda: zona.moneda };
  const comision = await exigirComision(c.env, db, { ...quien, zonaId: zona.id, precio: d.precio });
  // Solo se comprueba (nada se aparta todavía): lo de sus otros fletes ya salió de su saldo al firmarlos.
  const saldo = await alcanzaParaComision(db, { ...quien, monto: comision });
  if (comision > 0 && !saldo.alcanza)
    throw new ErrorDatos(
      `Tu saldo no alcanza para la comisión de este flete. Te faltan ${formatearMonto(saldo.falta, zona.moneda, 'es')}: recarga y vuelve a enviar el acuerdo.`,
      'saldo',
      409,
    );
  const id = nuevoId();
  await db.batch([
    db
      .prepare(
        `UPDATE camiones_acuerdos SET estado = 'retirado', actualizado_en = datetime('now')
          WHERE carga_id = ? AND conductor_id = ? AND estado IN ('propuesto', 'cambio_pedido')`,
      )
      .bind(g.id, u.id),
    db
      .prepare(
        `INSERT INTO camiones_acuerdos (id, carga_id, cliente_id, conductor_id, vehiculo_id, zona_id, zona_entrega_id,
           carroceria, que_lleva, recoger, entregar, dia, precio, moneda, pais,
           cuando_paga, comision_prevista)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9,
           -- La dirección se copia en este momento: si el cliente la cambió mientras tanto, va la nueva.
           (SELECT recoger FROM camiones_cargas WHERE id = ?2),
           (SELECT entregar FROM camiones_cargas WHERE id = ?2),
           ?10, ?11, ?12, ?13, ?14, ?15)`,
      )
      .bind(
        id,
        g.id,
        g.cliente_id,
        u.id,
        camion.id,
        zona.id,
        g.zona_entrega_id,
        camion.carroceria,
        d.queLleva,
        d.dia,
        d.precio,
        zona.moneda,
        zona.pais,
        d.cuandoPaga,
        comision,
      ),
  ]);
  await avisarA(
    c.env,
    db,
    { id: g.cliente_id, app: 'cliente' },
    {
      titulo: `${primerNombre(u.nombre)} te mandó el acuerdo`,
      cuerpo: 'Revisa la carga, la ruta, el día y el precio. Si está bien, acéptalo.',
    },
    {
      titulo: `${primerNombre(u.nombre)} sent you the deal`,
      cuerpo: 'Check the load, route, day and price. If it looks right, accept it.',
    },
    { tipo: 'camiones_acuerdo', cargaId: g.id, acuerdoId: id, conductorId: u.id },
  );
  const nuevo = await acuerdoPorId(db, id);
  return c.json({ acuerdo: nuevo ? paraConductor(nuevo, idiomaDe(c), cfg) : null }, 201);
});

async function acuerdoDelConductor(db: D1Database, id: string, conductorId: string) {
  const a = await acuerdoPorId(db, id);
  if (!a || a.conductor_id !== conductorId)
    throw new ErrorDatos('No encontramos ese acuerdo.', undefined, 404);
  return a;
}

const COLUMNA_DE_PASO: Record<Exclude<PasoCamion, 'contratado'>, string> = {
  recogida: 'recogida_en',
  en_viaje: 'en_viaje_en',
  entregado: 'entregado_en',
  pagado: 'pagado_en',
};

const AVISO_DE_PASO: Record<
  Exclude<PasoCamion, 'contratado'>,
  { es: [string, string]; en: [string, string] }
> = {
  recogida: {
    es: ['Tu carga ya fue recogida', 'El camión ya la tiene. Te avisamos cuando salga.'],
    en: ['Your load was picked up', 'The truck has it. We will let you know when it leaves.'],
  },
  en_viaje: {
    es: ['Tu carga va en camino', 'El camión ya salió hacia la entrega.'],
    en: ['Your load is on the way', 'The truck is heading to the drop-off.'],
  },
  entregado: {
    es: ['Tu carga fue entregada', FRASE_PAGO.es],
    en: ['Your load was delivered', FRASE_PAGO.en],
  },
  pagado: {
    es: ['Pago confirmado', 'El conductor confirmó tu pago. Cuéntanos cómo te fue.'],
    en: ['Payment confirmed', 'The driver confirmed your payment. Tell us how it went.'],
  },
};

/**
 * Lo que se le dice al cliente cuando en ese paso le toca pagar: el monto de esa parte y cómo se paga. Quien
 * aceptó desde fuera de Venezuela sabe que puede hacerlo un familiar. `null` = ese paso no habla de pagos.
 */
function avisoDePago(a: FilaAcuerdo, paso: PasoCamion): { es: string; en: string } | null {
  const { carga, entrega } = partesDePago(a.cuando_paga, a.precio);
  const frase = a.cliente_fuera === 1 ? FRASE_PAGO_DESDE_FUERA : FRASE_PAGO;
  if (paso === 'recogida' && carga > 0)
    return {
      es: `Ya puedes pagarle ${formatearMonto(carga, a.moneda, 'es')} al conductor. ${frase.es}`,
      en: `You can now pay the driver ${formatearMonto(carga, a.moneda, 'en')}. ${frase.en}`,
    };
  if (paso !== 'entregado') return null;
  if (!entrega && a.pago_carga_en)
    return {
      es: 'La pagaste al cargar: no queda nada pendiente. Cuéntanos cómo te fue.',
      en: 'You paid at pickup: nothing is pending. Tell us how it went.',
    };
  // Con dos pagos, el aviso dice cuánto falta; con uno solo, la frase de siempre.
  return carga && entrega
    ? {
        es: `Faltan ${formatearMonto(entrega, a.moneda, 'es')} por pagar. ${frase.es}`,
        en: `${formatearMonto(entrega, a.moneda, 'en')} left to pay. ${frase.en}`,
      }
    : { es: frase.es, en: frase.en };
}

/** Entregado y con todo lo suyo ya confirmado: el flete queda pagado, sin otro toque ni otro aviso. */
async function cerrarSiYaEstaPagado(db: D1Database, a: FilaAcuerdo): Promise<FilaAcuerdo> {
  if (a.paso !== 'entregado' || !a.pago_carga_en) return a;
  if (partesDePago(a.cuando_paga, a.precio).entrega > 0) return a;
  await db
    .prepare(
      `UPDATE camiones_acuerdos SET paso = 'pagado', pagado_en = datetime('now'), actualizado_en = datetime('now')
        WHERE id = ? AND estado = 'aceptado' AND paso = 'entregado' AND pago_carga_en IS NOT NULL`,
    )
    .bind(a.id)
    .run();
  return (await acuerdoPorId(db, a.id)) ?? a;
}

/** Avanza la franja un paso, en orden. Tocar dos veces el mismo botón no hace nada raro. */
async function avanzar(
  c: { env: Env },
  db: D1Database,
  a: FilaAcuerdo,
  de: PasoCamion,
  a_: Exclude<PasoCamion, 'contratado'>,
) {
  if (a.estado !== 'aceptado') throw new ErrorDatos('Ese flete ya no está activo.', undefined, 409);
  if (a.paso === a_) return a;
  if (a.paso !== de)
    throw new ErrorDatos('Ese paso todavía no toca. Sigue el orden del flete.', undefined, 409);
  // eslint-disable-next-line security/detect-object-injection -- `a_` es uno de cuatro pasos fijos.
  const columna = COLUMNA_DE_PASO[a_];
  const r = await db
    .prepare(
      `UPDATE camiones_acuerdos SET paso = ?, ${columna} = datetime('now'), actualizado_en = datetime('now')
        WHERE id = ? AND estado = 'aceptado' AND paso = ?`,
    )
    .bind(a_, a.id, de)
    .run();
  if (Number(r.meta.changes) > 0) {
    // eslint-disable-next-line security/detect-object-injection -- `a_` es uno de cuatro pasos fijos.
    const t = AVISO_DE_PASO[a_];
    const paga = avisoDePago(a, a_);
    await avisarA(
      c.env,
      db,
      { id: a.cliente_id, app: 'cliente' },
      { titulo: t.es[0], cuerpo: paga?.es ?? t.es[1] },
      { titulo: t.en[0], cuerpo: paga?.en ?? t.en[1] },
      { tipo: 'camiones_paso', cargaId: a.carga_id, acuerdoId: a.id, paso: a_ },
    );
  }
  const nuevo = (await acuerdoPorId(db, a.id)) ?? a;
  // Lo cancelaron mientras tocaba el botón: no avanza (y al entregar, no se cobra comisión).
  if (nuevo.estado !== 'aceptado')
    throw new ErrorDatos('Ese flete ya no está activo.', undefined, 409);
  return nuevo;
}

camionesConductor.post('/conductor/camiones/acuerdos/:id/recogida', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const a = await avanzar(
    c,
    db,
    await acuerdoDelConductor(db, c.req.param('id'), u.id),
    'contratado',
    'recogida',
  );
  return c.json({ acuerdo: paraConductor(a, idiomaDe(c), await leerConfig(db)) });
});

/** La foto de la carga al recogerla (opcional): queda en el flete para los dos. */
camionesConductor.post('/conductor/camiones/acuerdos/:id/foto-recogida', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const a = await acuerdoDelConductor(db, c.req.param('id'), u.id);
  if (a.estado !== 'aceptado') throw new ErrorDatos('Ese flete ya no está activo.', undefined, 409);
  const foto = await leerImagen(c);
  const clave = `camiones/${u.id}/recogida-${a.id}`;
  await guardarFoto(foto.bucket, clave, foto.bytes, foto.tipo);
  await db
    .prepare(
      "UPDATE camiones_acuerdos SET foto_recogida = ?, actualizado_en = datetime('now') WHERE id = ?",
    )
    .bind(clave, a.id)
    .run();
  return c.json({ ok: true }, 201);
});

/** La foto de la recogida, solo para los dos del flete. */
camionesConductor.get('/camiones/acuerdos/:id/foto-recogida', async (c) => {
  const u = exigir(c);
  const a = await acuerdoPorId(base(c), c.req.param('id'));
  const archivo =
    a && (a.cliente_id === u.id || a.conductor_id === u.id) && a.foto_recogida && c.env.BUCKET
      ? await c.env.BUCKET.get(a.foto_recogida)
      : null;
  if (!archivo) throw new ErrorDatos('Esa foto ya no está disponible.', undefined, 404);
  return new Response(archivo.body, {
    headers: {
      'content-type': archivo.httpMetadata?.contentType ?? 'image/jpeg',
      'cache-control': 'private, no-store',
    },
  });
});

camionesConductor.post('/conductor/camiones/acuerdos/:id/en-viaje', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const a = await avanzar(
    c,
    db,
    await acuerdoDelConductor(db, c.req.param('id'), u.id),
    'recogida',
    'en_viaje',
  );
  return c.json({ acuerdo: paraConductor(a, idiomaDe(c), await leerConfig(db)) });
});

/**
 * Entregado: aquí se cobra la comisión que se apartó al aceptar, una sola vez. En disputa o con un problema
 * abierto sigue apartada hasta que el equipo resuelva.
 */
camionesConductor.post('/conductor/camiones/acuerdos/:id/entregado', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const a = await avanzar(
    c,
    db,
    await acuerdoDelConductor(db, c.req.param('id'), u.id),
    'en_viaje',
    'entregado',
  );
  await cobrarSinTumbar(db, a.id);
  const nuevo = await cerrarSiYaEstaPagado(db, (await acuerdoPorId(db, a.id)) ?? a);
  return c.json({ acuerdo: paraConductor(nuevo, idiomaDe(c), await leerConfig(db)) });
});

/**
 * «Recibí el pago» que se hacía al cargar (todo o la mitad). Vale desde que recogió la carga, aunque el
 * cliente no haya avisado, y no cambia el paso: solo si ya entregó y no falta nada, el flete queda pagado.
 */
camionesConductor.post('/conductor/camiones/acuerdos/:id/pago-carga-recibido', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const a = await acuerdoDelConductor(db, c.req.param('id'), u.id);
  if (a.estado !== 'aceptado') throw new ErrorDatos('Ese flete ya no está activo.', undefined, 409);
  const { carga, entrega } = partesDePago(a.cuando_paga, a.precio);
  if (!carga || a.paso === 'contratado')
    throw new ErrorDatos('Ese pago todavía no toca. Sigue el orden del flete.', undefined, 409);
  const r = await db
    .prepare(
      `UPDATE camiones_acuerdos SET pago_carga_en = datetime('now'), actualizado_en = datetime('now')
        WHERE id = ? AND estado = 'aceptado' AND paso IN ('recogida', 'en_viaje', 'entregado')
          AND cuando_paga != 'al_entregar' AND pago_carga_en IS NULL`,
    )
    .bind(a.id)
    .run();
  if (Number(r.meta.changes) > 0) {
    const monto = (idioma: 'es' | 'en') => formatearMonto(carga, a.moneda, idioma);
    await avisarA(
      c.env,
      db,
      { id: a.cliente_id, app: 'cliente' },
      {
        titulo: 'Pago confirmado',
        cuerpo: entrega
          ? `El conductor recibió tus ${monto('es')}. El resto se paga al entregar.`
          : `El conductor recibió tus ${monto('es')}.`,
      },
      {
        titulo: 'Payment confirmed',
        cuerpo: entrega
          ? `The driver got your ${monto('en')}. The rest is paid on delivery.`
          : `The driver got your ${monto('en')}.`,
      },
      { tipo: 'camiones_acuerdo', cargaId: a.carga_id, acuerdoId: a.id },
    );
  }
  const nuevo = await cerrarSiYaEstaPagado(db, (await acuerdoPorId(db, a.id)) ?? a);
  return c.json({ acuerdo: paraConductor(nuevo, idiomaDe(c), await leerConfig(db)) });
});

camionesConductor.post('/conductor/camiones/acuerdos/:id/pago-recibido', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const antes = await acuerdoDelConductor(db, c.req.param('id'), u.id);
  // Con dos pagos son dos confirmaciones: el flete no queda pagado con la de la carga sin marcar.
  if (
    antes.paso === 'entregado' &&
    !antes.pago_carga_en &&
    partesDePago(antes.cuando_paga, antes.precio).carga > 0
  )
    throw new ErrorDatos('Confirma primero el pago que te hacían al cargar.', undefined, 409);
  const a = await avanzar(c, db, antes, 'entregado', 'pagado');
  return c.json({ acuerdo: paraConductor(a, idiomaDe(c), await leerConfig(db)) });
});

camionesConductor.post('/conductor/camiones/acuerdos/:id/cancelar', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const motivo = await leerMotivo(c);
  const a = await acuerdoDelConductor(db, c.req.param('id'), u.id);
  const eraContrato = a.estado === 'aceptado';
  const cancelado = await cancelarAcuerdo(db, a, 'conductor', motivo);
  const sigue = cancelado && eraContrato && (await trasCancelar(c.env, db, a));
  if (cancelado && eraContrato)
    await avisarA(
      c.env,
      db,
      { id: a.cliente_id, app: 'cliente' },
      {
        titulo: 'El conductor canceló el flete',
        cuerpo: sigue
          ? 'Tu carga sigue publicada con las demás respuestas. Escoge otro camión cuando quieras.'
          : 'El día de tu carga ya pasó. Publícala otra vez con un día nuevo.',
      },
      {
        titulo: 'The driver canceled the haul',
        cuerpo: sigue
          ? 'Your load is still posted with the other replies. Pick another truck any time.'
          : 'The day of your load already passed. Post it again with a new day.',
      },
      { tipo: 'camiones_acuerdo', cargaId: a.carga_id, acuerdoId: a.id },
    );
  return c.json({ ok: true });
});

/** «Tengo un problema con este flete»: le llega al equipo y lo ven los dos. No cambia el paso. */
camionesConductor.post(
  '/conductor/camiones/acuerdos/:id/problema',
  limiteIntentos(10, 60_000),
  async (c) => {
    const u = exigir(c, 'repartidor');
    const db = base(c);
    const idioma = idiomaDe(c);
    const { texto } = await leerCuerpo(c, CuerpoProblema);
    const a = await acuerdoDelConductor(db, c.req.param('id'), u.id);
    const abierto = await contarProblema(c.env, db, u, a, 'conductor', texto, idioma);
    const nuevo = (await acuerdoPorId(db, a.id)) ?? a;
    return c.json(
      { acuerdo: paraConductor(nuevo, idioma, await leerConfig(db)) },
      abierto ? 201 : 200,
    );
  },
);

camionesConductor.post('/conductor/camiones/acuerdos/:id/calificar', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const d = await leerCuerpo(c, CuerpoCalificar);
  await calificar(db, await acuerdoDelConductor(db, c.req.param('id'), u.id), 'conductor', d);
  return c.json({ ok: true }, 201);
});

/** Sus fletes: los que están en curso y los últimos terminados. */
camionesConductor.get('/conductor/camiones/contratos', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const idioma = idiomaDe(c);
  const { results } = await db
    .prepare(
      `${SQL_ACUERDO} WHERE a.conductor_id = ? AND a.estado IN ('propuesto', 'cambio_pedido', 'aceptado')
         AND ${SQL_ACUERDO_A_LA_VISTA}
       ORDER BY (a.paso IS NULL OR ${SQL_FLETE_VIVO}) DESC, a.actualizado_en DESC LIMIT 30`,
    )
    .bind(u.id)
    .all<FilaAcuerdo>();
  const cfg = await leerConfig(db);
  const llamada = await llamadasDe(c.env, db, results, u.id);
  sinCache(c);
  return c.json({
    contratos: results.map((a) => ({
      ...paraConductor(a, idioma, cfg),
      calificado: a.estrellas_conductor != null,
      llamada: llamada(a),
    })),
  });
});

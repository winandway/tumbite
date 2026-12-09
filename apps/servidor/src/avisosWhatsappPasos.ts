import { formatearMonto, telefonoCanonico } from '@tumbite/compartido';
import { esServicioDeEnvio } from '@tumbite/compartido';
import { avisarPorWhatsapp, primerNombre } from './avisosWhatsapp';
import type { Env } from './env';
import { AVISO } from './whatsappPlantillasAvisos';

/**
 * C-WHATSAPP-PEDIDOS (30 nov 2026) — todos los países. Qué aviso de WhatsApp sale en cada paso de
 * cada servicio (el plan de Gerencia del 29 nov, «Gestión de pedidos por WhatsApp»): solo los
 * momentos que cambian la vida del cliente; los pasos chicos siguen solo en la app.
 *
 * - Viaje (Moto y Carro): conductor asignado, llegó, terminado (el recibo), sin conductor.
 * - Envío: recogido (al que envía, con la foto del paquete), «va para ti» y el número de entrega al
 *   que recibe (si tiene cuenta y dio su permiso), y entregado (al que envía).
 * - Comida y Merchant: aceptado, en camino (con la foto de la bolsa), entregado, cancelado.
 *
 * Se llama justo después del aviso de la app de cada paso, en la rama donde el cambio de verdad
 * ocurrió. Nunca lanza ni frena el pedido; la pieza `avisarPorWhatsapp` decide si sale.
 */

const RAPIDEZ_KMH = 20;

/** Minutos aproximados en llegar (línea recta a 20 km/h; como mínimo uno). */
export function minutosAproximados(
  a: { lat: number | null; lng: number | null },
  b: { lat: number; lng: number },
) {
  if (a.lat == null || a.lng == null) return null;
  const r = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  const km = 2 * r * Math.asin(Math.sqrt(h));
  return Math.max(1, Math.round((km / RAPIDEZ_KMH) * 60));
}

/** La hora local de la ciudad («3:15 p. m.» / «3:15 PM»). */
export function horaLocal(iso: string | null, zonaHoraria: string, idioma: 'es' | 'en') {
  const d = iso ? new Date(`${iso.replace(' ', 'T')}${iso.endsWith('Z') ? '' : 'Z'}`) : new Date();
  try {
    return d.toLocaleTimeString(idioma === 'en' ? 'en-US' : 'es-VE', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: zonaHoraria,
    });
  } catch {
    return d.toISOString().slice(11, 16);
  }
}

type FilaViaje = {
  cliente_id: string;
  cliente: string | null;
  conductor: string | null;
  servicio_id: string;
  zona_id: string;
  moneda: string;
  zona_horaria: string;
  zona: string | null;
  marca: string | null;
  modelo: string | null;
  color: string | null;
  placa: string | null;
  tipo_vehiculo: string | null;
  origen_lat: number;
  origen_lng: number;
  rep_lat: number | null;
  rep_lng: number | null;
  total: number | null;
  menor: string | null;
  tercero: string | null;
  foto_recogida: string | null;
  dest_nombre: string | null;
  dest_tel: string | null;
  pin: string | null;
  entregado_en: string | null;
};

function vehiculoEnPalabras(f: FilaViaje, i: 'es' | 'en') {
  const cosa =
    f.tipo_vehiculo === 'moto'
      ? i === 'en'
        ? 'a motorcycle'
        : 'una moto'
      : i === 'en'
        ? 'a car'
        : 'un carro';
  const nombre = [f.marca, f.modelo].filter(Boolean).join(' ');
  const color = f.color ? (i === 'en' ? ` (${f.color})` : ` ${f.color}`) : '';
  return nombre ? `${nombre}${color}` : `${cosa}${color}`;
}

/** El paso de un viaje o envío, por WhatsApp. */
export async function whatsappPasoViaje(
  env: Env | undefined,
  db: D1Database,
  operacionId: string,
  paso: string,
  sitio?: string,
): Promise<void> {
  if (!env?.META_WHATSAPP_TOKEN) return;
  if (!['aceptado', 'llego', 'en_curso', 'terminado', 'sin_conductor'].includes(paso)) return;
  try {
    const f = await db
      .prepare(
        `SELECT o.cliente_id, uc.nombre AS cliente, ud.nombre AS conductor, o.servicio_id, o.zona_id,
                z.moneda, z.zona_horaria, z.nombre AS zona, h.marca, h.modelo, h.color, h.placa, h.tipo AS tipo_vehiculo,
                v.origen_lat, v.origen_lng, r.lat AS rep_lat, r.lng AS rep_lng, v.total_final_centavos AS total,
                v.menor_nombre AS menor, v.pasajero_nombre AS tercero, e.foto_recogida, e.destinatario_nombre AS dest_nombre,
                e.destinatario_telefono AS dest_tel, e.pin_entrega AS pin, e.entregado_en
           FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
           JOIN usuarios uc ON uc.id = o.cliente_id
           LEFT JOIN usuarios ud ON ud.id = o.conductor_id
           LEFT JOIN vehiculos h ON h.id = o.vehiculo_id
           LEFT JOIN repartidores r ON r.usuario_id = o.conductor_id
           LEFT JOIN zonas z ON z.id = o.zona_id
           LEFT JOIN envios_persona e ON e.operacion_id = o.id
          WHERE o.id = ?`,
      )
      .bind(operacionId)
      .first<FilaViaje>();
    // C-VIAJE-TERCERO: las plantillas de WhatsApp le hablan a quien viaja («tu conductor llegó»); en
    // un viaje para otra persona, quien pidió recibe los pasos con su nombre por la app y la campana.
    if (!f || f.menor || f.tercero) return;
    const envio = esServicioDeEnvio(f.servicio_id);
    const evento = `viaje:${operacionId}`;
    const cliente = primerNombre(f.cliente);
    const conductor = primerNombre(f.conductor);
    const base = { usuarioId: f.cliente_id, evento, zonaId: f.zona_id };
    if (!envio) {
      if (paso === 'aceptado') {
        const min = minutosAproximados(
          { lat: f.rep_lat, lng: f.rep_lng },
          { lat: f.origen_lat, lng: f.origen_lng },
        );
        await avisarPorWhatsapp(
          env,
          db,
          {
            ...base,
            aviso: AVISO.viajeAsignado,
            valores: (i) => [
              cliente,
              conductor,
              vehiculoEnPalabras(f, i),
              f.placa || (i === 'en' ? 'no plate' : 'sin placa'),
              String(min ?? 5),
            ],
          },
          sitio,
        );
      } else if (paso === 'llego')
        await avisarPorWhatsapp(
          env,
          db,
          { ...base, aviso: AVISO.viajeLlego, valores: () => [cliente, conductor] },
          sitio,
        );
      else if (paso === 'terminado' && f.total != null)
        await avisarPorWhatsapp(
          env,
          db,
          {
            ...base,
            aviso: AVISO.viajeTerminado,
            valores: (i) => [cliente, formatearMonto(f.total ?? 0, f.moneda || 'USD', i)],
          },
          sitio,
        );
      else if (paso === 'sin_conductor')
        await avisarPorWhatsapp(
          env,
          db,
          {
            ...base,
            aviso: AVISO.viajeSinConductor,
            valores: () => [cliente, f.zona ?? ''],
          },
          sitio,
        );
      return;
    }
    // Envío de persona a persona.
    if (paso === 'en_curso') {
      await avisarPorWhatsapp(
        env,
        db,
        {
          ...base,
          aviso: AVISO.envioRecogido,
          valores: () => [cliente, cliente, conductor],
          imagenClave: f.foto_recogida,
        },
        sitio,
      );
      await avisarAlQueRecibe(env, db, f, evento, conductor, sitio);
    } else if (paso === 'terminado')
      await avisarPorWhatsapp(
        env,
        db,
        {
          ...base,
          aviso: AVISO.envioEntregado,
          valores: (i) => [
            cliente,
            primerNombre(f.dest_nombre) || (i === 'en' ? 'the recipient' : 'quien recibe'),
            horaLocal(f.entregado_en, f.zona_horaria || 'America/Caracas', i),
          ],
        },
        sitio,
      );
  } catch (e) {
    console.error('avisos whatsapp: paso de viaje', paso, operacionId, String(e));
  }
}

/**
 * Quien recibe un envío: SOLO si tiene cuenta de Divoox con ese celular y dio su permiso de WhatsApp
 * (`avisarPorWhatsapp` lo comprueba). Le llega «va para ti» y, aparte, el número de entrega por la
 * plantilla de verificación ya aprobada (Meta no deja mandar ese número en una de utilidad).
 */
async function avisarAlQueRecibe(
  env: Env,
  db: D1Database,
  f: FilaViaje,
  evento: string,
  conductor: string,
  sitio?: string,
) {
  const tel = telefonoCanonico(f.dest_tel ?? '');
  if (!tel) return;
  const u = await db
    .prepare('SELECT id, nombre, idioma FROM usuarios WHERE telefono_canonico = ? LIMIT 1')
    .bind(tel.replace(/\D/g, ''))
    .first<{ id: string; nombre: string; idioma: string | null }>();
  if (!u || u.id === f.cliente_id) return;
  const r = await avisarPorWhatsapp(
    env,
    db,
    {
      usuarioId: u.id,
      evento,
      zonaId: f.zona_id,
      aviso: AVISO.envioVaParaTi,
      valores: () => [primerNombre(u.nombre), primerNombre(f.cliente), conductor],
    },
    sitio,
  );
  if (r !== 'enviado' || !f.pin) return;
  const { consentimientos } = await import('./whatsappFalta');
  const permiso = (await consentimientos(db, [u.id])).get(u.id);
  if (!permiso?.para) return;
  const { enviarCodigoWhatsapp } = await import('./whatsapp');
  await enviarCodigoWhatsapp(env, db, {
    usuarioId: u.id,
    para: permiso.para,
    codigo: f.pin,
    idioma: u.idioma === 'en' ? 'en' : 'es',
  });
}

export type PasoComidaWhatsapp = 'aceptado' | 'en_camino' | 'entregado' | 'cancelado';

/** El paso de un pedido de comida o de un comercio, por WhatsApp. */
export async function whatsappPasoComida(
  env: Env | undefined,
  db: D1Database,
  pedidoId: string,
  paso: PasoComidaWhatsapp,
  sitio?: string,
): Promise<void> {
  if (!env?.META_WHATSAPP_TOKEN) return;
  try {
    const f = await db
      .prepare(
        `SELECT p.cliente_id, uc.nombre AS cliente, r.nombre AS negocio, r.zona_id, ud.nombre AS conductor,
                (SELECT clave FROM evidencias e WHERE e.pedido_id = p.id AND e.tipo = 'recogida') AS foto,
                COALESCE(p.tiempo_prep_min, r.tiempo_prep_min, 20) AS minutos
           FROM pedidos p JOIN usuarios uc ON uc.id = p.cliente_id
           JOIN restaurantes r ON r.id = p.restaurante_id
           LEFT JOIN usuarios ud ON ud.id = p.repartidor_id
          WHERE p.id = ?`,
      )
      .bind(pedidoId)
      .first<{
        cliente_id: string;
        cliente: string;
        negocio: string;
        zona_id: string | null;
        conductor: string | null;
        foto: string | null;
        minutos: number;
      }>();
    if (!f) return;
    const base = {
      usuarioId: f.cliente_id,
      evento: `pedido:${pedidoId}`,
      zonaId: f.zona_id,
    };
    const cliente = primerNombre(f.cliente);
    const aviso =
      paso === 'aceptado'
        ? {
            aviso: AVISO.pedidoAceptado,
            valores: () => [cliente, f.negocio, String(Math.max(5, Number(f.minutos) || 20))],
          }
        : paso === 'en_camino'
          ? {
              aviso: AVISO.pedidoEnCamino,
              valores: (i: 'es' | 'en') => [
                cliente,
                f.negocio,
                primerNombre(f.conductor) || (i === 'en' ? 'your driver' : 'tu repartidor'),
              ],
              imagenClave: f.foto,
            }
          : paso === 'entregado'
            ? { aviso: AVISO.pedidoEntregado, valores: () => [cliente, f.negocio] }
            : { aviso: AVISO.pedidoCancelado, valores: () => [cliente, f.negocio] };
    await avisarPorWhatsapp(env, db, { ...base, ...aviso }, sitio);
  } catch (e) {
    console.error('avisos whatsapp: paso de comida', paso, pedidoId, String(e));
  }
}

/**
 * 0.46 «saldo cargado» (30 nov 2026) — todos los países. Cada carga de saldo (código, tarjeta, Punto
 * Divoox, carga del equipo o regalo) también por WhatsApp, con el saldo que queda. `referencia`: la
 * de la carga (una sola vez por carga).
 */
export async function whatsappSaldoCargado(
  env: Env | undefined,
  db: D1Database,
  p: {
    usuarioId: string;
    monto: number;
    moneda: string;
    /** Por qué: 'recarga' | 'punto' | 'regalo' | 'equipo'. */
    por: 'recarga' | 'punto' | 'regalo' | 'equipo';
    referencia: string;
    /** El saldo después de la carga (si no viene, se lee del libro). */
    saldo?: number;
    zonaId?: string | null;
  },
): Promise<void> {
  if (!env?.META_WHATSAPP_TOKEN || !(p.monto > 0)) return;
  try {
    const u = await db
      .prepare(
        `SELECT u.nombre, COALESCE(r.zona_id, u.zona_id) AS zona,
           (SELECT COALESCE(SUM(l.monto), 0) FROM libro l WHERE l.cuenta_id = u.id AND l.bolsillo = 'prepago' AND l.moneda = ?2) AS saldo
           FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?1`,
      )
      .bind(p.usuarioId, p.moneda)
      .first<{ nombre: string; zona: string | null; saldo: number }>();
    if (!u) return;
    const POR = {
      recarga: { es: 'una recarga', en: 'a top-up' },
      punto: { es: 'una recarga en un Punto Divoox', en: 'a top-up at a Divoox Point' },
      regalo: { es: 'un regalo de Divoox', en: 'a gift from Divoox' },
      equipo: { es: 'una carga del equipo de Divoox', en: 'a credit from the Divoox team' },
    } as const;
    const POR_ES = new Map(Object.entries(POR).map(([k, v]) => [k, v.es]));
    const POR_EN = new Map(Object.entries(POR).map(([k, v]) => [k, v.en]));
    const saldo = p.saldo ?? Number(u.saldo);
    await avisarPorWhatsapp(env, db, {
      usuarioId: p.usuarioId,
      aviso: AVISO.saldoCargado,
      evento: `saldo:${p.referencia}`.slice(0, 120),
      zonaId: p.zonaId ?? u.zona,
      valores: (i) => [
        primerNombre(u.nombre),
        formatearMonto(p.monto, p.moneda, i),
        (i === 'en' ? POR_EN : POR_ES).get(p.por) ?? (i === 'en' ? 'a top-up' : 'una recarga'),
        formatearMonto(saldo, p.moneda, i),
      ],
    });
  } catch (e) {
    console.error('avisos whatsapp: saldo cargado', String(e));
  }
}

/**
 * Logística (paquetes de empresa): sale a ruta (con su horario, si la empresa lo dio), está cerca (es
 * la próxima parada) y entregado (con la foto de la entrega). Solo a quien recibe con cuenta de Divoox
 * y su permiso de WhatsApp (el mismo destinatario que recibe el aviso en la app).
 */
export async function whatsappPaquete(
  env: Env | undefined,
  db: D1Database,
  p: {
    usuarioId: string;
    envioId: string;
    tipo: 'en_camino' | 'eres_el_siguiente' | 'entregado' | 'listo_retiro';
    empresa: string;
  },
): Promise<void> {
  if (!env?.META_WHATSAPP_TOKEN || p.tipo === 'listo_retiro') return;
  try {
    const f = await db
      .prepare(
        `SELECT u.nombre, e.ventana_desde, e.ventana_hasta, u.zona_id, c.zona_horaria,
           (SELECT fp.clave FROM flex_pruebas fp JOIN ruta_paradas pa ON pa.id = fp.parada_id
             WHERE pa.envio_id = e.id AND fp.tipo = 'foto' AND fp.purgada_en IS NULL
             ORDER BY fp.creado_en DESC LIMIT 1) AS foto
           FROM envios e JOIN usuarios u ON u.id = ?2 LEFT JOIN empresa_centros c ON c.id = e.centro_id
          WHERE e.id = ?1`,
      )
      .bind(p.envioId, p.usuarioId)
      .first<{
        nombre: string;
        ventana_desde: string | null;
        ventana_hasta: string | null;
        zona_id: string | null;
        zona_horaria: string | null;
        foto: string | null;
      }>();
    if (!f) return;
    const tz = f.zona_horaria || 'America/Caracas';
    const base = {
      usuarioId: p.usuarioId,
      evento: `paquete:${p.envioId}`,
      zonaId: f.zona_id,
    };
    const nombre = primerNombre(f.nombre);
    if (p.tipo === 'en_camino') {
      // Sin horario de la empresa no se promete una franja: el aviso de la app basta.
      if (!f.ventana_desde || !f.ventana_hasta) return;
      await avisarPorWhatsapp(env, db, {
        ...base,
        aviso: AVISO.paqueteSaleHoy,
        valores: (i) => [
          nombre,
          p.empresa,
          i === 'en'
            ? `${horaLocal(f.ventana_desde, tz, i)} and ${horaLocal(f.ventana_hasta, tz, i)}`
            : `${horaLocal(f.ventana_desde, tz, i)} y las ${horaLocal(f.ventana_hasta, tz, i)}`,
        ],
      });
    } else if (p.tipo === 'eres_el_siguiente')
      await avisarPorWhatsapp(env, db, {
        ...base,
        aviso: AVISO.paqueteCerca,
        valores: () => [nombre, p.empresa, '1'],
      });
    else
      await avisarPorWhatsapp(env, db, {
        ...base,
        aviso: AVISO.paqueteEntregado,
        valores: (i) => [nombre, p.empresa, horaLocal(null, tz, i)],
        imagenClave: f.foto,
      });
  } catch (e) {
    console.error('avisos whatsapp: paquete', p.tipo, p.envioId, String(e));
  }
}

import {
  type ConfigCamiones,
  type TipoDeCamion,
  conHora,
  diaLegible,
  enSilencio,
  formatearMonto,
  partesDePago,
  pesoConUnidad,
  primerNombre,
} from '@tumbite/compartido';
import { correosEquipo } from '../avisosEquipo';
import { enviarCorreo } from '../correo';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { notificar } from '../notificaciones';
import { enviarSms } from '../sms';
import { type Destino, type DondeVa, destinos } from './anillos';
import { type FilaAcuerdo, type Zona, relojDe, zonaDe } from './comun';
import { WEB_DE_CARGAS, conSitio, sinCamionesEnSuApp } from './dondeContestar';

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. A quién le llega una carga nueva (orden de Richard, 26 dic 2026:
 * «mandar SMS masivo, no… que le llegue un correo al dueño del camión y que le llegue por la aplicación»):
 *
 * - Publicada para todos: el aviso de Driver y un correo (si lo confirmó) a cada camión de sus anillos
 *   (`anillos.ts`) que puede con ese peso. NUNCA un mensaje de texto, tampoco con el interruptor encendido.
 * - «Avisarle que lo necesito» a un camión concreto: el aviso de Driver y, si está desconectado, UN
 *   mensaje de texto, con sus frenos: el interruptor, las horas de silencio y los topes del día por
 *   cliente, por camión y por ciudad.
 *
 * A un conductor con un bloqueo entre él y el cliente (en cualquier sentido) no le llega nada.
 * Cada aviso se anota ANTES de salir, así dos toques seguidos no mandan dos.
 */
export type CargaParaAvisar = {
  id: string;
  clienteId: string;
  queLleva: string;
  /** C-CAMIONES-SOLO-SECTOR: solo el sector o la ciudad de cada punta, nunca la dirección. */
  aLaVista: Record<'es' | 'en', { recoger: string; entregar: string }>;
  /** En línea recta entre los dos puntos reales; `null` = no se sabe. */
  km: number | null;
  dia: string;
  hora: string | null;
  pesoKg: number | null;
  tipoCamion: TipoDeCamion | null;
  /** Si el cliente le avisó a un solo camión. */
  camionId: string | null;
  /** Nombre de pila del cliente: lo único suyo que ve el conductor antes del acuerdo. */
  cliente: string;
  va: DondeVa;
};

/** Aparta el aviso (una fila por carga, conductor y canal). Falso si ya había salido. */
async function apartar(
  db: D1Database,
  carga: CargaParaAvisar,
  conductorId: string,
  zonaId: string,
  canal: 'aviso' | 'sms' | 'correo',
  conectado: number | null = null,
) {
  const r = await db
    .prepare(
      `INSERT OR IGNORE INTO camiones_avisos (id, carga_id, cliente_id, conductor_id, zona_id, canal, conectado)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(nuevoId(), carga.id, carga.clienteId, conductorId, zonaId, canal, conectado)
    .run();
  return Number(r.meta.changes) > 0;
}

const contar = async (db: D1Database, columna: 'cliente_id' | 'zona_id', valor: string) =>
  Number(
    (
      await db
        .prepare(
          `SELECT COUNT(*) AS n FROM camiones_avisos WHERE ${columna} = ? AND canal = 'sms'
             AND creado_en > datetime('now', '-1 day')`,
        )
        .bind(valor)
        .first<{ n: number }>()
    )?.n ?? 0,
  );

/**
 * El mensaje de texto de «Avisarle que lo necesito»: uno, al camión que el cliente escogió, y solo si
 * está desconectado (al conectado ya le sonó Driver). Devuelve 1 si salió.
 */
async function mensajeAlCamion(
  env: Env,
  db: D1Database,
  cfg: ConfigCamiones,
  zona: Zona,
  carga: CargaParaAvisar,
  d: Destino,
  sinApp: boolean,
): Promise<number> {
  if (!cfg.smsActivo || enSilencio(relojDe(zona.zonaHoraria).hora, cfg)) return 0;
  if (d.conectado === 1 || !d.telefono || d.smsHoy >= cfg.smsPorCamionDia) return 0;
  if ((await contar(db, 'cliente_id', carga.clienteId)) >= cfg.smsPorClienteDia) return 0;
  if ((await contar(db, 'zona_id', zona.id)) >= cfg.smsPorCiudadDia) return 0;
  if (!(await apartar(db, carga, d.id, zona.id, 'sms'))) return 0;
  // Sin precio ni datos de la carga: lo que escribió el cliente no viaja por mensaje de texto.
  const salio = await enviarSms(env, db, {
    usuarioId: d.id,
    pedidoId: null,
    tipo: 'camiones_carga',
    telefono: d.telefono,
    texto: `Divoox Driver: un cliente necesita tu camion en ${zona.nombre}. ${
      sinApp ? `Entra a ${WEB_DE_CARGAS}` : 'Abre la app'
    } y ponle tu precio.`,
  }).catch((e: unknown) => {
    console.error('camiones: mensaje de texto de carga', String(e));
    return false;
  });
  if (salio) return 1;
  // No salió (sin permiso de mensajes, sin proveedor): no le gasta el tope a nadie.
  await db
    .prepare(
      "DELETE FROM camiones_avisos WHERE carga_id = ? AND conductor_id = ? AND canal = 'sms'",
    )
    .bind(carga.id, d.id)
    .run();
  return 0;
}

/** Lo que escribió el cliente, en una línea y sin enlaces ni correos: va dentro de un correo de Divoox. */
const enUnaLinea = (texto: string) =>
  texto
    .replace(/(https?:\/\/|www\.)\S+/gi, ' ')
    .replace(/\S+@\S+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * El correo de una carga nueva a cada camión. Sale por la pieza de siempre, con su freno del cupo del
 * día: solo sirve en el momento, así que con el cupo alto se omite en vez de guardarse para mañana.
 * Nunca lanza: lo que falle queda en el registro.
 */
async function avisarPorCorreo(
  env: Env,
  db: D1Database,
  zona: Zona,
  carga: CargaParaAvisar,
  lista: Destino[],
  sinApp: Set<string>,
) {
  // C-CAMIONES-AVISO-DICE-DONDE: abre ESTA carga en la web, aunque Driver esté instalada y sea vieja.
  const enlace = `${(env.SITIO_URL ?? 'https://divoox.com').replace(/\/$/, '')}/carga/${carga.id}`;
  const queLleva = enUnaLinea(carga.queLleva);
  const uno = async (d: Destino) => {
    // Orden de Gerencia (26 dic 2026): a un correo sin confirmar no se le escribe.
    if (!d.correo || !d.correoConfirmado || !(await apartar(db, carga, d.id, zona.id, 'correo')))
      return;
    const en = d.idioma === 'en';
    const { recoger, entregar } = carga.aLaVista[en ? 'en' : 'es'];
    const peso = carga.pesoKg ? pesoConUnidad(carga.pesoKg, en ? 'en' : 'es') : '';
    const texto = en
      ? [
          `There is a new load in ${zona.nombre}.`,
          '',
          `What: ${queLleva}`,
          ...(peso ? [`Weight: ${peso}`] : []),
          `From: ${recoger}`,
          `To: ${entregar}`,
          ...(carga.km ? [`Distance: about ${carga.km} km in a straight line`] : []),
          `Day: ${conHora(diaLegible(carga.dia, 'en'), carga.hora, 'en')}`,
          '',
          sinApp.has(d.id)
            ? 'Sign in with your Divoox Driver account and send your price:'
            : 'Open Divoox Driver and send your price, or do it here:',
          enlace,
        ]
      : [
          `Hay una carga nueva en ${zona.nombre}.`,
          '',
          `Qué lleva: ${queLleva}`,
          ...(peso ? [`Peso: ${peso}`] : []),
          `Se recoge en: ${recoger}`,
          `Se entrega en: ${entregar}`,
          ...(carga.km ? [`Distancia: unos ${carga.km} km en línea recta`] : []),
          `Día: ${conHora(diaLegible(carga.dia, 'es'), carga.hora, 'es')}`,
          '',
          sinApp.has(d.id)
            ? 'Entra con tu misma cuenta de Divoox Driver y pon tu precio:'
            : 'Abre Divoox Driver y pon tu precio, o hazlo aquí:',
          enlace,
        ];
    const r = await enviarCorreo(env, {
      de: 'avisos',
      para: d.correo,
      asunto: en ? `New load in ${zona.nombre}` : `Carga nueva en ${zona.nombre}`,
      texto: texto.join('\n'),
      idioma: en ? 'en' : 'es',
      tipo: 'camiones: carga nueva',
      prioridad: 'momento',
    });
    if (!r.ok) console.error('camiones: correo de carga', r.motivo);
  };
  for (let i = 0; i < lista.length; i += 10)
    await Promise.all(
      lista
        .slice(i, i + 10)
        .map((d) =>
          uno(d).catch((e: unknown) => console.error('camiones: correo de carga', String(e))),
        ),
    );
}

/** Los que todavía no abrieron la campana después de que les llegó el aviso de esa carga. */
async function sinLeerLaCarga(db: D1Database, cargaId: string, ids: string[]) {
  const { results } = await db
    .prepare(
      `SELECT DISTINCT e.usuario_id AS id FROM avisos_enviados e
         LEFT JOIN campana_vista v ON v.usuario_id = e.usuario_id AND v.campana = 'repartidor'
        WHERE e.usuario_id IN (SELECT value FROM json_each(?1)) AND e.tipo = 'camiones_carga'
          AND json_extract(e.datos_json, '$.cargaId') = ?2 AND e.creado_en > COALESCE(v.visto_hasta, '')`,
    )
    .bind(JSON.stringify(ids), cargaId)
    .all<{ id: string }>();
  return new Set(results.map((r) => r.id));
}

/** El aviso de Driver: quién necesita el camión, de dónde a dónde y qué día. */
function textoDeCarga(idioma: 'es' | 'en', zona: Zona, carga: CargaParaAvisar) {
  const dia = conHora(diaLegible(carga.dia, idioma), carga.hora, idioma).replace(/\.$/, '');
  const directo = carga.camionId !== null;
  const { recoger, entregar } = idioma === 'en' ? carga.aLaVista.en : carga.aLaVista.es;
  return idioma === 'en'
    ? {
        titulo: directo ? 'A customer needs your truck' : `New load in ${zona.nombre}`,
        cuerpo: `${carga.cliente} needs ${directo ? 'your' : 'a'} truck: from ${recoger} to ${entregar}, ${dia}.`,
      }
    : {
        titulo: directo ? 'Un cliente necesita tu camión' : `Carga nueva en ${zona.nombre}`,
        cuerpo: `${carga.cliente} necesita ${directo ? 'tu' : 'un'} camión: de ${recoger} a ${entregar}, ${dia}.`,
      };
}

/**
 * Avisa una carga a los camiones de sus anillos. Devuelve cuántos recibieron por primera vez el aviso
 * de Driver, cuántos de esos no son de la ciudad de recogida y cuántos mensajes de texto salieron. Nunca frena la publicación: lo que falle queda en el
 * registro.
 *
 * `otraVez`: el flete se canceló y la carga volvió a quedar libre. Suena de nuevo a quien ya había visto
 * el aviso; a quien no lo ha leído no se le repite, y al conductor `menos` (el del flete cancelado) no.
 */
export async function avisarCarga(
  env: Env,
  db: D1Database,
  cfg: ConfigCamiones,
  zona: Zona,
  carga: CargaParaAvisar,
  otraVez?: { menos: string },
): Promise<{ avisados: number; avisadosFuera: number; sms: number }> {
  const lista = (await destinos(db, cfg, zona, carga)).filter((d) => d.id !== otraVez?.menos);
  const sinLeer = otraVez
    ? await sinLeerLaCarga(
        db,
        carga.id,
        lista.map((d) => d.id),
      )
    : new Set<string>();
  const sinApp = await sinCamionesEnSuApp(
    db,
    lista.map((d) => d.id),
  );
  const nuevos: Destino[] = [];
  for (let i = 0; i < lista.length; i += 10)
    await Promise.all(
      lista.slice(i, i + 10).map(async (d) => {
        const primero = await apartar(db, carga, d.id, zona.id, 'aviso', d.conectado);
        if (primero) nuevos.push(d);
        else if (!otraVez || sinLeer.has(d.id)) return;
        // Le suena otra vez y ahora sí está conectado: ya no se puede decir que no estaba.
        else if (d.conectado)
          await db
            .prepare(
              `UPDATE camiones_avisos SET conectado = 1
                WHERE carga_id = ? AND conductor_id = ? AND canal = 'aviso' AND conectado = 0`,
            )
            .bind(carga.id, d.id)
            .run();
        // C-AVISOS-SONIDO: el canal de más importancia, que suena UNA vez (nunca el bucle de ofertas).
        await notificar(env, db, { id: d.id, app: 'repartidor' }, (idioma) => {
          const t = textoDeCarga(idioma, zona, carga);
          return {
            titulo: t.titulo,
            cuerpo: sinApp.has(d.id) ? conSitio(t.cuerpo, 'camiones_carga', idioma) : t.cuerpo,
            canal: 'pedido_nuevo',
            datos: { tipo: 'camiones_carga', cargaId: carga.id },
          };
        }).catch((e: unknown) => console.error('camiones: aviso de carga', String(e)));
      }),
    );
  const avisadosFuera = nuevos.filter((d) => !d.deLaCiudad).length;
  if (nuevos.length)
    await db
      .prepare(
        `UPDATE camiones_cargas SET avisados = avisados + ?, avisados_fuera = avisados_fuera + ?,
                actualizado_en = datetime('now') WHERE id = ?`,
      )
      .bind(nuevos.length, avisadosFuera, carga.id)
      .run();
  const directo = carga.camionId !== null;
  // Para todos: además, un correo a cada uno, después de responderle al cliente (sin esperar al correo).
  if (!directo) {
    const correos = avisarPorCorreo(env, db, zona, carga, nuevos, sinApp);
    if (env.ESPERAR_DESPUES) env.ESPERAR_DESPUES(correos);
    else await correos;
  }
  const sms =
    directo && nuevos[0]
      ? await mensajeAlCamion(env, db, cfg, zona, carga, nuevos[0], sinApp.has(nuevos[0].id))
      : 0;
  return { avisados: nuevos.length, avisadosFuera, sms };
}

/**
 * Una ciudad con Camiones y sin política de comisión: nadie puede firmar un acuerdo ahí. El equipo se
 * entera por correo, una vez al día por ciudad (la marca se aparta antes de enviar).
 */
export async function avisarSinComision(env: Env, db: D1Database, zonaId: string) {
  const dia = new Date().toISOString().slice(0, 10);
  const r = await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?1, ?2)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')
        WHERE config.valor != excluded.valor`,
    )
    .bind(`camiones_sin_comision:${zonaId}`, dia)
    .run();
  if (Number(r.meta.changes) === 0) return;
  const zona = await zonaDe(db, zonaId);
  console.error('camiones: ciudad sin política de comisión', zonaId);
  for (const para of await correosEquipo(env, 'dinero')) {
    const salio = await enviarCorreo(env, {
      de: 'avisos',
      para,
      asunto: `Camiones sin comisión en ${zona?.nombre ?? zonaId}`,
      texto: [
        `Un conductor de Camiones quiso cerrar un acuerdo en ${zona?.nombre ?? zonaId} y no hay ninguna política de comisión que valga ahí, ni de la ciudad ni del país.`,
        '',
        'El acuerdo no se firmó. Carga la política en Finanzas y podrán cerrarlo.',
      ].join('\n'),
      idioma: 'es',
      tipo: 'camiones: sin comisión',
      prioridad: 'indispensable',
    });
    if (!salio.ok) console.error('camiones: correo al equipo', salio.motivo);
  }
}

/**
 * Al equipo: el cliente dice que pagó al cargar y el flete no se ha entregado (C-CAMIONES-CUANDO-PAGA). Va a
 * quien atiende los pedidos, con lo pagado. Divoox no tiene ese dinero: fue directo entre ellos.
 */
export async function avisarPagadoSinEntregar(env: Env, db: D1Database, a: FilaAcuerdo) {
  const zona = await zonaDe(db, a.zona_id);
  const { carga } = partesDePago(a.cuando_paga, a.precio);
  for (const para of await correosEquipo(env, 'pedidos')) {
    const salio = await enviarCorreo(env, {
      de: 'avisos',
      para,
      asunto: `Flete pagado y sin entregar en ${zona?.nombre ?? a.zona_id}`,
      texto: [
        `El flete de ${primerNombre(a.cliente)} con ${primerNombre(a.conductor)} era para el ${a.dia} y sigue sin marcarse como entregado.`,
        `Pago al cargar: ${formatearMonto(carga, a.moneda, 'es')}, ${a.pago_carga_en ? 'confirmado por el conductor' : 'el cliente dice que lo hizo y el conductor no lo ha confirmado'}.`,
        '',
        'Ese dinero fue directo entre ellos: Divoox no lo tiene. Ninguno de los dos puede cancelar el flete. Ábrelo en Países y servicios, en Camiones.',
      ].join('\n'),
      idioma: 'es',
      tipo: 'camiones: pagado sin entregar',
      prioridad: 'indispensable',
    });
    if (!salio.ok) console.error('camiones: correo al equipo', salio.motivo);
  }
}

/**
 * Un aviso suelto a una persona (respuesta nueva, mensaje, acuerdo, paso). Nunca frena la acción. Al
 * conductor cuya Driver no trae Camiones le dice dónde contestar (C-CAMIONES-AVISO-DICE-DONDE).
 */
export async function avisarA(
  env: Env,
  db: D1Database,
  destino: { id: string; app: 'cliente' | 'repartidor' },
  es: { titulo: string; cuerpo: string },
  en: { titulo: string; cuerpo: string },
  datos: Record<string, string>,
  /** El flete ya se cerró: no sale en «Mis fletes» y no hay nada que contestar. */
  { cerrado = false } = {},
) {
  const sinApp =
    !cerrado &&
    destino.app === 'repartidor' &&
    (await sinCamionesEnSuApp(db, [destino.id])).has(destino.id);
  await notificar(env, db, destino, (idioma) => {
    const t = idioma === 'en' ? en : es;
    return { ...t, cuerpo: sinApp ? conSitio(t.cuerpo, datos.tipo, idioma) : t.cuerpo, datos };
  }).catch((e: unknown) => console.error('camiones: aviso', String(e)));
}

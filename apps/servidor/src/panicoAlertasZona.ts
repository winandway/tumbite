/**
 * C-PANICO-ALERTAS-ZONA (16 dic 2026, Richard por Gerencia) — todos los países. Quien atiende los
 * pánicos de una ciudad tiene que enterarse de cada uno: le llegan a la vez WhatsApp (plantilla de
 * utilidad `divoox_panico_zona`, cuando Meta la apruebe), SMS, correo y la campana de su panel.
 *
 * - Va a quien tiene el permiso `panico.zona` de esa ciudad Y lo aceptó él mismo desde su panel
 *   (interruptor «Recibir alertas de pánico de mi zona»). Nunca un número sin permiso de su dueño
 *   (C-PANICO-ZONA). En Valencia: los Gerentes de Operaciones que operan; el Gerente de Zona solo si
 *   él mismo lo activa. El Gerente de Zona elige a quién de su equipo le pasa el permiso.
 * - El pánico sigue llegando SIEMPRE al equipo central (C-PANICO-CENTRAL): esto se suma, no reemplaza.
 * - Un caso = un aviso: los toques repetidos del mismo caso no avisan de nuevo (C-PANICO-PREGUNTA).
 * - El SMS respeta el tope por persona (C-PANICO-SMS-POR-PERSONA) y el tope diario del SMS de pánico.
 * - Cada aviso queda anotado en `panico_avisos`: a quién, por qué canal y si salió (el WhatsApp sube a
 *   «entregado» y «leído» con el aviso de entrega de Meta). La tarjeta del caso lo muestra.
 * - Nada sensible en el mensaje: nombre de pila, pasajero o conductor, la hora y el enlace al caso.
 */
import { type Idioma, PANEL_GERENTE } from '@tumbite/compartido';
import { OMITIDO_EN_PRUEBAS, puedeSalir, todosOmitidos } from './destinosDePruebas';
import { enviarCorreo } from './correo';
import { vivasConductorDeZona } from './emergenciaConductor';
import type { Env } from './env';
import { desdeSql, tipoDeSms } from './panicoZona';
import { enviarSms, telefonoE164 } from './sms';
import { cortoAlertaZona } from './smsVenezuelaTextos';
import { AVISO, envioAvisoEnMeta, plantillaAviso } from './whatsappPlantillasAvisos';

export type SujetoAlerta = { tipo: 'gerente' | 'operaciones'; id: string };

type Destino = {
  tipo: 'gerente' | 'operaciones';
  id: string;
  nombre: string;
  telefono: string | null;
  idioma: string;
  correo: string | null;
};

/** Quién recibe las alertas de una ciudad: permiso encendido + consentimiento propio activo. */
export async function destinosAlertaZona(db: D1Database, zonaId: string): Promise<Destino[]> {
  const { results } = await db
    .prepare(
      `SELECT 'gerente' AS tipo, a.id, a.nombre, a.telefono, a.idioma, COALESCE(c.correo, a.correo) AS correo
         FROM agentes a
         JOIN panico_alertas_zona c ON c.sujeto_tipo = 'gerente' AND c.sujeto_id = a.id AND c.activo = 1
         JOIN permisos_gerente p ON p.sujeto_tipo = 'gerente' AND p.sujeto_id = a.id
              AND p.permiso = 'panico.zona' AND p.activo = 1
        WHERE a.zona_id = ?1 AND a.estado = 'activo'
       UNION ALL
       SELECT 'operaciones', o.id, o.nombre, o.telefono, o.idioma, c.correo
         FROM gerentes_operaciones o JOIN agentes a ON a.id = o.agente_id
         JOIN panico_alertas_zona c ON c.sujeto_tipo = 'operaciones' AND c.sujeto_id = o.id AND c.activo = 1
         JOIN permisos_gerente p ON p.sujeto_tipo = 'operaciones' AND p.sujeto_id = o.id
              AND p.permiso = 'panico.zona' AND p.activo = 1
        WHERE a.zona_id = ?1 AND a.estado = 'activo' AND o.estado = 'activo'
        LIMIT 20`,
    )
    .bind(zonaId)
    .all<Destino>();
  return results;
}

const primero = (n: string) => n.trim().split(/\s+/)[0] ?? n;
const idiomaDe = (i: string): Idioma => (i === 'en' ? 'en' : 'es');

/** La hora del pánico en la hora de la ciudad (es: «3:25 p. m.», en: «3:25 PM»). */
export function horaLocal(fecha: Date, zonaHoraria: string | null, idioma: Idioma) {
  try {
    return new Intl.DateTimeFormat(idioma === 'en' ? 'en-US' : 'es-VE', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: zonaHoraria ?? 'America/Caracas',
    }).format(fecha);
  } catch {
    return fecha.toISOString().slice(11, 16);
  }
}

export type PanicoParaAlerta = {
  /** null = el caso no se pudo guardar: el aviso sale igual, sin número. */
  emergenciaId: string | null;
  zonaId: string | null;
  actorId: string;
  nombre: string;
  rol: 'pasajero' | 'conductor';
  pideAyuda?: boolean;
};

type Anotacion = {
  d: Destino;
  canal: 'whatsapp' | 'sms' | 'correo' | 'panel';
  estado: 'enviado' | 'fallido' | 'omitido';
  motivo?: string | null;
  referencia?: string | null;
};

const ROL: Record<Idioma, Record<PanicoParaAlerta['rol'], string>> = {
  es: { pasajero: 'pasajero', conductor: 'conductor' },
  en: { pasajero: 'rider', conductor: 'driver' },
};

async function porWhatsapp(
  env: Env,
  db: D1Database,
  d: Destino,
  valores: string[],
  caso: string,
): Promise<Omit<Anotacion, 'd' | 'canal'>> {
  if (!d.telefono) return { estado: 'omitido', motivo: 'sin_celular' };
  if (!env.META_WHATSAPP_TOKEN || !env.META_WHATSAPP_PHONE_ID)
    return { estado: 'omitido', motivo: 'sin_meta' };
  if (env.WHATSAPP_PROVEEDOR === 'twilio' || env.WHATSAPP_ENCENDIDO !== 'si')
    return { estado: 'omitido', motivo: 'apagado' };
  const def = plantillaAviso(AVISO.panicoZona, idiomaDe(d.idioma));
  const wf = await import('./whatsappFalta');
  if (!wf.plantillaUsable(await wf.estadoDePlantilla(db, def)))
    return { estado: 'omitido', motivo: 'plantilla_no_aprobada' };
  if (!(await puedeSalir(env, 'numero', d.telefono)))
    return { estado: 'omitido', motivo: OMITIDO_EN_PRUEBAS };
  const version = /^v\d+\.\d+$/.test(env.META_WHATSAPP_VERSION ?? '')
    ? env.META_WHATSAPP_VERSION!
    : 'v25.0';
  const res = await fetch(
    `${wf.baseMeta(env)}/${version}/${encodeURIComponent(env.META_WHATSAPP_PHONE_ID)}/messages`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.META_WHATSAPP_TOKEN}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(envioAvisoEnMeta(def, d.telefono, valores, null, caso)),
      signal: AbortSignal.timeout(8_000),
    },
  );
  const j = (await res.json().catch(() => null)) as { messages?: { id?: string }[] } | null;
  const wamid = j?.messages?.[0]?.id ?? null;
  return wamid
    ? { estado: 'enviado', referencia: wamid }
    : { estado: 'fallido', motivo: `meta_${res.status}` };
}

/**
 * Avisa a quienes atienden los pánicos de la ciudad del caso. Nunca lanza: si un canal falla, queda
 * anotado y los demás salen igual. Devuelve cuántos avisos SALIERON (la campana de su panel no cuenta);
 * null = nadie a quien avisar en esa ciudad, o todo apagado: nada que reintentar.
 */
export async function avisarAlertasZona(
  env: Env,
  db: D1Database,
  p: PanicoParaAlerta,
): Promise<number | null> {
  if (!p.zonaId) return null;
  const destinos = await destinosAlertaZona(db, p.zonaId);
  if (!destinos.length) return null;
  const zona = await db
    .prepare('SELECT nombre, zona_horaria FROM zonas WHERE id = ?')
    .bind(p.zonaId)
    .first<{ nombre: string; zona_horaria: string | null }>()
    .catch((e: unknown) => {
      console.error('pánico: la ciudad del aviso', String(e));
      return null;
    });
  const ciudad = zona?.nombre ?? p.zonaId;
  const ahora = new Date();
  const tipoSms = await tipoDeSms(db, {
    usuarioId: p.actorId,
    panicoId: p.emergenciaId,
    pideAyuda: p.pideAyuda,
  });
  const sitio = (env.SITIO_URL ?? 'https://divoox.com').replace(/\/$/, '');
  // C-EMERGENCIA-SIN-FRENO: cada persona y cada canal por su cuenta; ninguno espera a otro.
  const avisar = async (d: Destino): Promise<Anotacion[]> => {
    const i = idiomaDe(d.idioma);
    const hora = horaLocal(ahora, zona?.zona_horaria ?? null, i);
    const roles = i === 'en' ? ROL.en : ROL.es;
    const rol = p.rol === 'conductor' ? roles.conductor : roles.pasajero;
    const nombre = primero(p.nombre || (i === 'en' ? 'Someone' : 'Alguien'));
    const enlace = `${sitio}${i === 'en' ? PANEL_GERENTE.en : PANEL_GERENTE.es}?vista=panico${p.emergenciaId ? `&panico=${p.emergenciaId}` : ''}`;
    const whatsapp = async (): Promise<Anotacion> => ({
      d,
      canal: 'whatsapp',
      ...(await porWhatsapp(
        env,
        db,
        d,
        [ciudad, nombre, rol, hora],
        p.emergenciaId ?? 'sin-numero',
      ).catch((e: unknown) => {
        console.error('pánico: WhatsApp de la zona', String(e));
        return { estado: 'fallido' as const, motivo: 'error' };
      })),
    });
    const texto =
      i === 'en'
        ? `Divoox PANIC in ${ciudad}: ${nombre} (${rol}) pressed the panic button at ${hora}. Open the case: ${enlace}`
        : `Divoox PÁNICO en ${ciudad}: ${nombre} (${rol}) tocó el botón de pánico a las ${hora}. Abre el caso: ${enlace}`;
    const sms = async (): Promise<Anotacion> => {
      if (!d.telefono) return { d, canal: 'sms', estado: 'omitido', motivo: 'sin_celular' };
      if (!tipoSms) return { d, canal: 'sms', estado: 'omitido', motivo: 'tope_persona' };
      const ok = await enviarSms(env, db, {
        usuarioId: p.actorId,
        pedidoId: null,
        tipo: tipoSms,
        telefono: d.telefono,
        texto,
        // Un solo SMS con el enlace entero (antes se cortaba a 155 y el enlace no abría).
        textoCorto: cortoAlertaZona(i, { ciudad, nombre, rol, hora, enlace }),
      }).catch((e: unknown) => {
        console.error('pánico: SMS de la zona', String(e));
        return false;
      });
      if (!ok && (await todosOmitidos(env, [telefonoE164(d.telefono)])))
        return { d, canal: 'sms', estado: 'omitido', motivo: OMITIDO_EN_PRUEBAS };
      return { d, canal: 'sms', estado: ok ? 'enviado' : 'fallido' };
    };
    const porCorreo = async (): Promise<Anotacion> => {
      if (!d.correo) return { d, canal: 'correo', estado: 'omitido', motivo: 'sin_correo' };
      const r = await enviarCorreo(env, {
        de: 'avisos',
        para: d.correo,
        asunto:
          i === 'en'
            ? `Panic alert in ${ciudad}: ${nombre} (${rol})`
            : `Alerta de pánico en ${ciudad}: ${nombre} (${rol})`,
        texto:
          i === 'en'
            ? `${nombre}, the ${rol} on a ride in ${ciudad}, pressed the panic button at ${hora}.\n\nOpen the case in your panel to see their answer, call them and message them through the Divoox channel:\n\n${enlace}\n\nThe Divoox team also has this alert.`
            : `${nombre}, ${rol} de un viaje en ${ciudad}, tocó el botón de pánico a las ${hora}.\n\nAbre el caso en tu panel para ver su respuesta, llamar y escribirle por el canal de Divoox:\n\n${enlace}\n\nEl equipo de Divoox también tiene esta alerta.`,
        // C-CORREO-CUPO: una emergencia nunca espera al cupo.
        prioridad: 'indispensable',
      }).catch((e: unknown) => {
        console.error('pánico: correo de la zona', String(e));
        return { ok: false as const };
      });
      return { d, canal: 'correo', estado: r.ok ? 'enviado' : 'fallido' };
    };
    // La campana de su panel: el caso ya está en su pestaña «Pánico» (no escribe nada aparte).
    return [
      { d, canal: 'panel', estado: 'enviado' },
      ...(await Promise.all([whatsapp(), sms(), porCorreo()])),
    ];
  };
  const anotar = (await Promise.all(destinos.map(avisar))).flat();
  const deVerdad = anotar.filter((a) => a.canal !== 'panel');
  const salieron = deVerdad.filter((a) => a.estado === 'enviado').length;
  const resultado = salieron || (deVerdad.some((a) => a.estado === 'fallido') ? 0 : null);
  if (!p.emergenciaId) return resultado;
  // Una escritura por pánico (todas las filas juntas).
  await db
    .batch(
      anotar.map((a) =>
        db
          .prepare(
            `INSERT INTO panico_avisos (id, emergencia_id, sujeto_tipo, sujeto_id, nombre, canal, estado, motivo, referencia)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET estado = excluded.estado, motivo = excluded.motivo,
               referencia = excluded.referencia, creado_en = datetime('now')`,
          )
          .bind(
            // Una fila por persona y canal: el reintento la pone al día, no agrega otra. «Pide ayuda» es
            // otro aviso, con su fila.
            [p.emergenciaId, ...(p.pideAyuda ? ['ayuda'] : []), a.d.tipo, a.d.id, a.canal].join(
              ':',
            ),
            p.emergenciaId,
            a.d.tipo,
            a.d.id,
            a.d.nombre,
            a.canal,
            a.estado,
            a.motivo ?? null,
            a.referencia ?? null,
          ),
      ),
    )
    .catch((e: unknown) => console.error('pánico: no quedaron anotados los avisos', String(e)));
  return resultado;
}

/** El aviso de entrega de Meta sube el WhatsApp de la alerta (nunca hacia atrás). */
export async function anotarEntregaAlertas(db: D1Database, wamid: string, estado: string) {
  await db
    .prepare(
      `UPDATE panico_avisos SET estado = ?1 WHERE canal = 'whatsapp' AND referencia = ?2
         AND estado NOT IN (?1, 'fallido') AND NOT (estado = 'leido' AND ?1 = 'entregado')
         AND NOT (?1 = 'fallido' AND estado IN ('entregado', 'leido'))`,
    )
    .bind(estado, wamid)
    .run();
}

// ───────────────────────── El interruptor de cada persona ─────────────────────────

export async function alertaDe(db: D1Database, s: SujetoAlerta) {
  return db
    .prepare(
      'SELECT activo, correo, aceptado_en FROM panico_alertas_zona WHERE sujeto_tipo = ? AND sujeto_id = ?',
    )
    .bind(s.tipo, s.id)
    .first<{ activo: number; correo: string | null; aceptado_en: string | null }>();
}

/** Lo enciende o lo apaga ESA persona (su consentimiento). Una escritura por cambio. */
export async function ponerAlerta(
  db: D1Database,
  s: SujetoAlerta,
  activo: boolean,
  correo: string | null,
) {
  await db
    .prepare(
      `INSERT INTO panico_alertas_zona (sujeto_tipo, sujeto_id, activo, correo, aceptado_en, cambiado_en)
       VALUES (?1, ?2, ?3, ?4, CASE WHEN ?3 = 1 THEN datetime('now') END, datetime('now'))
       ON CONFLICT (sujeto_tipo, sujeto_id) DO UPDATE SET activo = ?3, correo = ?4,
         aceptado_en = CASE WHEN ?3 = 1 THEN datetime('now') ELSE aceptado_en END,
         cambiado_en = datetime('now')`,
    )
    .bind(s.tipo, s.id, activo ? 1 : 0, correo)
    .run();
}

/** Quién de la ciudad tiene el permiso y si lo aceptó (lo ve el Gerente de Zona). */
export async function equipoAlertasZona(db: D1Database, zonaId: string) {
  const { results } = await db
    .prepare(
      `SELECT 'gerente' AS tipo, a.id, a.nombre, COALESCE(c.activo, 0) AS activo
         FROM agentes a JOIN permisos_gerente p ON p.sujeto_tipo = 'gerente' AND p.sujeto_id = a.id
              AND p.permiso = 'panico.zona' AND p.activo = 1
         LEFT JOIN panico_alertas_zona c ON c.sujeto_tipo = 'gerente' AND c.sujeto_id = a.id
        WHERE a.zona_id = ?1 AND a.estado = 'activo'
       UNION ALL
       SELECT 'operaciones', o.id, o.nombre, COALESCE(c.activo, 0)
         FROM gerentes_operaciones o JOIN agentes a ON a.id = o.agente_id
         JOIN permisos_gerente p ON p.sujeto_tipo = 'operaciones' AND p.sujeto_id = o.id
              AND p.permiso = 'panico.zona' AND p.activo = 1
         LEFT JOIN panico_alertas_zona c ON c.sujeto_tipo = 'operaciones' AND c.sujeto_id = o.id
        WHERE a.zona_id = ?1 AND a.estado = 'activo' AND o.estado = 'activo'`,
    )
    .bind(zonaId)
    .all<{ tipo: string; id: string; nombre: string; activo: number }>();
  return results.map((r) => ({ ...r, activo: Number(r.activo) === 1 }));
}

/** Pánicos abiertos de la ciudad (la campana de su panel). Una lectura por el índice de abiertas. */
export async function contarPanicosZona(db: D1Database, zonaId: string) {
  const [f, conductores] = await Promise.all([
    db
      .prepare(
        `SELECT COUNT(*) AS n,
              SUM(CASE WHEN e.respuesta = 'ayuda' OR (e.escalada_en IS NOT NULL AND COALESCE(e.respuesta, '') <> 'bien') THEN 1 ELSE 0 END) AS rojo,
              MAX(${desdeSql('e')}) AS ultimo
         FROM emergencias_viaje e JOIN operaciones o ON o.id = e.operacion_id
        WHERE e.atendida_en IS NULL AND ${desdeSql('e')} >= datetime('now', '-7 days') AND o.zona_id = ?`,
      )
      .bind(zonaId)
      .first<{ n: number; rojo: number | null; ultimo: string | null }>(),
    // C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: las de sus conductores que siguen vivas (nunca las de antes).
    vivasConductorDeZona(db, zonaId),
  ]);
  const ultimos = [f?.ultimo, ...conductores.map((x) => x.creadoEn)]
    .filter((x): x is string => Boolean(x))
    .sort();
  return {
    abiertos: Number(f?.n ?? 0) + conductores.length,
    // Un conductor con algo en curso es rojo desde el primer toque: a él nadie le pregunta antes.
    enRojo: Number(f?.rojo ?? 0) + conductores.filter((x) => x.enCurso).length,
    ultimo: ultimos.at(-1) ?? null,
  };
}

import { conSeguimiento } from './inteligencia';
import { enviarCorreo } from '../correo';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { notificar } from '../notificaciones';
import { AVISO } from '../whatsappPlantillasAvisos';
import { avisarPorWhatsapp } from '../avisosWhatsapp';
import { soloPersonasSql } from './atencionPersonas';
import { enviarPorCanal } from './canales';
import { firmaDelEquipo } from './identidad';
import { type Persona, leerAjustes, sentenciaMensaje } from './memoria';

/**
 * C-RESPUESTA-FUERA-DE-VENTANA (13 dic 2026, Richard por Gerencia: «¿por qué no lo envió?») — todos los
 * países. Lo que el equipo le contesta a una persona llega SIEMPRE, aunque haya escrito por WhatsApp
 * hace más de 24 horas. Fuera de esa ventana Meta no deja mandar texto libre, y antes el mensaje se
 * quedaba guardado sin salir, sin que nadie lo supiera. Ahora:
 * 1. por su mismo canal, si se puede;
 * 2. si no, por WhatsApp con la plantilla de utilidad `divoox_respuesta_soporte` (lleva la respuesta);
 * 3. y además, si tiene cuenta, el aviso al celular y el correo de su cuenta.
 * Devuelve por dónde salió. `enviado: false` solo si de verdad no hay cómo llegarle, y lo dice.
 */
export type Entrega = {
  enviado: boolean;
  por: Array<'canal' | 'plantilla' | 'aviso' | 'correo'>;
  motivo: string | null;
  /**
   * C-RESPUESTA-MOTIVO-PLANTILLA (14 dic 2026): por qué NO salió la plantilla de WhatsApp a quien
   * escribió por WhatsApp (sin_meta, apagado, plantilla_no_aprobada, sin_permiso, tope, sin_cuenta…).
   * Antes se perdía: la respuesta salía por aviso y correo y nadie veía que WhatsApp no había salido.
   */
  plantilla?: string;
};

/** `camila_mensajes.salio_por` de una respuesta que no salió por ningún lado. */
export const NO_SALIO = 'no_salio';

/** Meta no acepta saltos de línea ni tabulaciones en una variable, ni más de 1024 caracteres. */
export const textoParaPlantilla = (t: string) =>
  t
    .replace(/[\n\t]+/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim()
    .slice(0, 900);

const primerNombre = (n: string) => n.trim().split(/\s+/).at(0) ?? '';

export async function responderComoEquipo(
  env: Env,
  db: D1Database,
  p: Persona,
  texto: string,
  autorId: string | null,
  /** Quién del equipo contestó, para el hilo (p. ej. `gerencia:gerente:<id>` de C-SOPORTE-GERENTE). */
  extra: { herramienta?: string | null } = {},
): Promise<Entrega> {
  const mensajeId = nuevoId();
  const r = await entregar(env, db, p, texto, autorId, extra, mensajeId);
  // C-CAMILA-NADIE-SIN-RESPUESTA: por dónde salió queda junto al mensaje, para verlo en el hilo. Si esto
  // falla, la respuesta ya salió: no se cuenta como fallida (alguien la mandaría dos veces).
  await db
    .prepare('UPDATE camila_mensajes SET salio_por = ? WHERE id = ?')
    .bind(r.por.join(',') || NO_SALIO, mensajeId)
    .run()
    .catch((e: unknown) => console.error('respuesta del equipo: no se anotó por dónde salió', e));
  return r;
}

async function entregar(
  env: Env,
  db: D1Database,
  p: Persona,
  texto: string,
  autorId: string | null,
  extra: { herramienta?: string | null },
  mensajeId: string,
): Promise<Entrega> {
  if (p.usuario_id) texto = await conSeguimiento(db, texto, p.idioma === 'en');
  await db.batch([
    sentenciaMensaje(db, {
      id: mensajeId,
      personaId: p.id,
      canal: p.canal_ultimo,
      autor: 'equipo',
      texto,
      autorId,
      herramienta: extra.herramienta ?? null,
    }),
    db
      .prepare(
        // A quien pidió que solo la atiendan personas no se le acorta: eso lo quita el equipo aparte. Ahí
        // `humano_id` guarda a qué cuenta pasó su pedido, no quién contestó.
        `UPDATE camila_personas SET humano_hasta = CASE WHEN ${soloPersonasSql('camila_personas')} THEN humano_hasta
           ELSE datetime('now', '+12 hours') END, humano_id = CASE WHEN ${soloPersonasSql('camila_personas')} THEN humano_id ELSE ? END, actualizado_en = datetime('now') WHERE id = ?`,
      )
      .bind(autorId, p.id),
  ]);
  const en = p.idioma === 'en';
  // C-FIRMA-EQUIPO: lo que escribe el equipo firma con el nombre de atención de los ajustes.
  const firma = firmaDelEquipo((await leerAjustes(db)).nombreFirmaEquipo, en ? 'en' : 'es');
  const porCorreo = p.canal_ultimo === 'correo';
  const salida = await enviarPorCanal(
    env,
    db,
    p,
    p.canal_ultimo,
    porCorreo ? texto : `${texto}\n\n${firma}`,
    { aviso: true, ...(porCorreo ? { firma } : {}) },
  ).catch((e: unknown) => ({ enviado: false, motivo: String(e) }));
  if (salida.enviado) return { enviado: true, por: ['canal'], motivo: null };

  // Fuera de la ventana de WhatsApp (o el canal no salió): los respaldos.
  const por: Entrega['por'] = [];
  const u = p.usuario_id
    ? await db
        .prepare('SELECT nombre, correo, zona_id FROM usuarios WHERE id = ?')
        .bind(p.usuario_id)
        .first<{ nombre: string; correo: string | null; zona_id: string | null }>()
    : null;
  const nombre = primerNombre(u?.nombre ?? p.nombre);
  let plantilla: string | undefined;
  if (p.canal_ultimo === 'whatsapp' && !p.usuario_id) plantilla = 'sin_cuenta';
  if (p.usuario_id && p.canal_ultimo === 'whatsapp') {
    const r = await avisarPorWhatsapp(env, db, {
      usuarioId: p.usuario_id,
      aviso: AVISO.respuestaSoporte,
      evento: `soporte:${mensajeId}`,
      zonaId: u?.zona_id ?? p.zona_id,
      valores: () => [nombre || '👋', textoParaPlantilla(texto)],
    });
    if (r === 'enviado') por.push('plantilla');
    else {
      plantilla = r;
      console.error('respuesta del equipo: la plantilla de WhatsApp no salió', p.id, r);
    }
  }
  // El chat de la app ya muestra el mensaje y su aviso salió arriba; por los demás canales, el aviso.
  if (p.usuario_id && p.canal_ultimo !== 'app' && p.canal_ultimo !== 'web') {
    const r = await notificar(env, db, p.usuario_id, (i) => ({
      titulo: i === 'en' ? 'Divoox Support' : 'Soporte de Divoox',
      cuerpo: texto.slice(0, 140),
      datos: { tipo: 'camila' },
    })).catch(() => ({ enviados: 0 }));
    if (r.enviados > 0) por.push('aviso');
  }
  const correo = porCorreo ? null : (u?.correo ?? p.correo);
  if (correo) {
    const r = await enviarCorreo(env, {
      de: 'soporte',
      para: correo,
      asunto: en ? 'Divoox Support replied to you' : 'Soporte de Divoox te respondió',
      texto: [en ? `Hi ${nombre},` : `Hola, ${nombre}.`, '', texto, '', firma].join('\n'),
      // C-CORREO-CUPO: la respuesta del equipo a la persona es indispensable.
      prioridad: 'indispensable',
      tipo: 'respuesta de camila',
    }).catch(() => ({ ok: false }));
    if (r.ok) por.push('correo');
  }
  return {
    enviado: por.length > 0,
    por,
    motivo: por.length ? null : (salida.motivo ?? 'sin_canal'),
    ...(plantilla ? { plantilla } : {}),
  };
}

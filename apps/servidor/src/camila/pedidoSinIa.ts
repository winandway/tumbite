import type { Env } from '../env';
import {
  MOTIVO_SOLO_PERSONAS,
  marcarSoloPersonas,
  pideSinIa,
  soloPersonas,
} from './atencionPersonas';
import { type Contexto, abrirCaso } from './herramientas';
import { fichaDeCorreoDicho, leerAjustes, personaDeUsuario, type Persona } from './memoria';

export const lineaDelPedido = (texto: string) => `Pidió que no se usen sus datos con IA · ${texto}`;

/** Lo que ve el equipo cuando lo pidió con el botón del chat, sin decir nada de la IA. */
export const LINEA_DEL_BOTON =
  'Pidió que lo atienda una persona (botón del chat): Camila ya no le contesta';

/**
 * El caso de «solo personas», uno por persona. El que ya tenía abierto se queda con su tema y el equipo ve
 * arriba lo que pidió; si era de los que Camila cierra sola, deja de serlo.
 */
export async function casoSoloPersonas(c: Contexto, linea: string) {
  await c.db
    .prepare(
      "UPDATE camila_casos SET resumen = substr(?1 || ' · ' || resumen, 1, 600), motivo = CASE WHEN motivo IN ('sin_permiso_ia', 'no_supo') THEN ?2 ELSE motivo END WHERE id = (SELECT id FROM camila_casos WHERE persona_id = ?3 AND estado = 'abierto' ORDER BY creado_en DESC LIMIT 1)",
    )
    .bind(linea.replace(/\s+/g, ' ').slice(0, 160), MOTIVO_SOLO_PERSONAS, c.persona.id)
    .run();
  await abrirCaso(c, linea, MOTIVO_SOLO_PERSONAS);
}

/**
 * C-CAMILA-ANDROID-SIN-PERMISO: tocó «Prefiero que me atienda una persona» (web o Driver). Abre SIEMPRE su propio
 * caso, aunque tenga otro abierto de otro tema: así sale nuevo en la bandeja, suena en la campana del equipo y
 * entra en el resumen diario. Si ya tiene uno por esto, no abre otro ni lo cambia.
 */
export const casoDelBoton = (c: Contexto) =>
  abrirCaso(c, LINEA_DEL_BOTON, MOTIVO_SOLO_PERSONAS, true);

/**
 * C-CAMILA-SOPORTE-SIN-PERMISO (26 dic 2026) — todos los países. Los mensajes a soporte que NO pasan por la
 * conversación de Camila: abrir un ticket, responder en él (aunque el equipo ya haya contestado) y la foto o
 * la respuesta que va directo a una ficha. Si ahí pide que no se usen sus datos con IA, vale igual: marca y caso.
 */
export async function atenderPedidoSinIa(
  env: Env,
  db: D1Database,
  de:
    | { persona: Persona }
    | { usuarioId: string | null; correo: string; nombre: string; idioma: string },
  texto: string,
): Promise<boolean> {
  if (!pideSinIa(texto)) return false;
  const persona =
    'persona' in de
      ? de.persona
      : de.usuarioId
        ? await personaDeUsuario(db, de.usuarioId)
        : await fichaDeCorreoDicho(db, de.correo, de.nombre, de.idioma);
  await marcarSoloPersonas(db, persona);
  await casoSoloPersonas(
    {
      env,
      db,
      persona,
      idioma: persona.idioma === 'en' ? 'en' : 'es',
      ajustes: await leerAjustes(db),
      pregunta: texto,
    },
    lineaDelPedido(texto),
  );
  return true;
}

/**
 * El pedido vale aunque el mensaje no se atienda por el tope del día (decisión de control): es solo texto, no
 * gasta IA. A quien ya tiene la marca no se le repite nada, así que insistir no escribe más.
 */
export async function pedidoPasadoElTope(
  env: Env,
  db: D1Database,
  texto: string,
  ficha: () => Promise<Persona>,
) {
  if (!pideSinIa(texto)) return;
  const persona = await ficha();
  if (!soloPersonas(persona)) await atenderPedidoSinIa(env, db, { persona }, texto);
}

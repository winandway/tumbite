/**
 * C-ESPERA-APERTURA (2 dic 2026, Richard por Gerencia) — todos los países. Lo que pasa cuando se abre
 * una zona que cubre a quienes esperaban:
 * - Quedan POR AVISAR (cuentas en espera y anotados de la lista de espera) y el equipo los ve en
 *   «Ciudades por abrir». El aviso de apertura sale SOLO cuando el equipo confirma la apertura (botón
 *   con confirmación): nunca al abrir la zona, nunca al mirar.
 * - Los negocios y los conductores quedan además PENDIENTES PARA CONTACTAR, con sus datos, hasta que
 *   alguien del equipo los marca como contactados.
 *
 * El aviso: a las cuentas, el de Camila de siempre (chat de la app, aviso al celular y correo; a los
 * conductores, el WhatsApp de lo que les falta). A los anotados sin cuenta, un correo. Por WhatsApp,
 * a los clientes con cuenta que dieron su permiso, con la plantilla aprobada por Meta.
 */
import type { Env } from './env';
import { enviarCorreo } from './correo';
import {
  type Candidato,
  asuntoConductor,
  avisarCiudadAbierta,
  estadoCiudadConductor,
} from './lugarEspera';
import { avisarPorWhatsapp, primerNombre } from './avisosWhatsapp';
import { AVISO } from './whatsappPlantillasAvisos';
import { nombreRubro } from '@tumbite/compartido';

/** Cuántos avisos salen por toque del botón (el resto queda para «Seguir avisando»). */
export const AVISOS_POR_VUELTA = 40;

export type ResumenApertura = {
  zonaId: string;
  zona: string;
  porAvisar: number;
  avisados: number;
  fallidos: number;
  porContactar: number;
};

/** Las zonas con alguien por avisar o por contactar (para «Ciudades por abrir»). Solo lee. */
export async function resumenAperturas(
  db: D1Database,
  alcance: { sql: string; valores: unknown[] } = { sql: '', valores: [] },
): Promise<ResumenApertura[]> {
  const { results } = await db
    .prepare(
      `SELECT a.zona_id AS zonaId, z.nombre AS zona,
              SUM(a.aviso = 'por_avisar') AS porAvisar, SUM(a.aviso = 'avisado') AS avisados,
              SUM(a.aviso = 'fallido') AS fallidos, SUM(a.contacto = 'pendiente') AS porContactar
         FROM apertura_pendientes a JOIN zonas z ON z.id = a.zona_id
        WHERE 1 = 1${alcance.sql}
        GROUP BY a.zona_id
       HAVING SUM(a.aviso = 'por_avisar') > 0 OR SUM(a.contacto = 'pendiente') > 0
        ORDER BY SUM(a.aviso = 'por_avisar') + SUM(a.contacto = 'pendiente') DESC LIMIT 100`,
    )
    .bind(...alcance.valores)
    .all<ResumenApertura>();
  return results.map((r) => ({
    ...r,
    porAvisar: Number(r.porAvisar ?? 0),
    avisados: Number(r.avisados ?? 0),
    fallidos: Number(r.fallidos ?? 0),
    porContactar: Number(r.porContactar ?? 0),
  }));
}

export type PendienteContacto = {
  id: string;
  origen: 'cuenta' | 'espera';
  destinoId: string;
  tipo: 'conductor' | 'negocio';
  nombre: string;
  telefono: string;
  correo: string;
  negocio: string;
  rubro: string;
  direccion: string;
  telefonoNegocio: string;
  vehiculo: string;
  ciudad: string;
  contacto: 'pendiente' | 'contactado';
  contactadoEn: string | null;
  aviso: string;
};

/** Los negocios y conductores de una zona para contactar, con sus datos. Solo lee. */
export async function pendientesDeContacto(
  db: D1Database,
  zonaId: string,
  idioma: 'es' | 'en',
): Promise<PendienteContacto[]> {
  const { results } = await db
    .prepare(
      `SELECT a.id, a.origen, a.destino_id AS destinoId, a.tipo, a.nombre, a.contacto,
              a.contactado_en AS contactadoEn, a.aviso,
              COALESCE(l.telefono, u.telefono, '') AS telefono, COALESCE(l.correo, u.correo, '') AS correo,
              COALESCE(l.negocio, '') AS negocio, COALESCE(l.rubro, '') AS rubro,
              COALESCE(l.direccion_negocio, '') AS direccion, COALESCE(l.telefono_negocio, '') AS telefonoNegocio,
              COALESCE(l.vehiculo, '') AS vehiculo,
              COALESCE(l.lugar_ciudad, l.ciudad, u.lugar_ciudad, '') AS ciudad
         FROM apertura_pendientes a
         LEFT JOIN lista_espera l ON a.origen = 'espera' AND l.id = a.destino_id
         LEFT JOIN usuarios u ON a.origen = 'cuenta' AND u.id = a.destino_id
        WHERE a.zona_id = ? AND a.contacto <> ''
        ORDER BY a.contacto = 'contactado', a.tipo = 'conductor', a.creado_en LIMIT 300`,
    )
    .bind(zonaId)
    .all<PendienteContacto>();
  return results.map((r) => ({
    ...r,
    rubro: r.rubro ? nombreRubro(r.rubro, idioma) : '',
  }));
}

export async function marcarContactado(
  db: D1Database,
  id: string,
  actorId: string,
  contactado: boolean,
) {
  const r = await db
    .prepare(
      `UPDATE apertura_pendientes SET contacto = ?, contactado_en = CASE WHEN ? = 1 THEN datetime('now') END,
         contactado_por = CASE WHEN ? = 1 THEN ? END WHERE id = ? AND contacto <> ''`,
    )
    .bind(
      contactado ? 'contactado' : 'pendiente',
      contactado ? 1 : 0,
      contactado ? 1 : 0,
      actorId,
      id,
    )
    .run();
  return Boolean(r.meta.changes);
}

/** El correo de apertura para quien se anotó en la lista de espera sin cuenta (o con ella). */
export function correoApertura(
  tipo: string,
  nombre: string,
  z: { id: string; nombre: string },
  idioma: 'es' | 'en',
) {
  const ciudad = z.nombre;
  const primer = primerNombre(nombre);
  const en = idioma === 'en';
  // C-CIUDAD-EN-PRUEBA-PILOTO: al conductor no se le promete trabajo.
  const asunto =
    tipo === 'repartidor'
      ? asuntoConductor(z, idioma)
      : en
        ? `Divoox is now open in ${ciudad}`
        : `Divoox ya llegó a ${ciudad}`;
  const cuerpo =
    tipo === 'restaurante'
      ? en
        ? `Good news, ${primer}: Divoox is now open in ${ciudad}, where you asked us to let you know. Our team will contact you to bring your business on board.`
        : `Buenas noticias, ${primer}: Divoox ya llegó a ${ciudad}, donde nos pediste que te avisáramos. Nuestro equipo te va a contactar para sumar tu negocio.`
      : tipo === 'repartidor'
        ? en
          ? `Hi, ${primer}. You asked us to let you know. ${estadoCiudadConductor(z, idioma)}\n\nTo take part, download Divoox Driver and sign up with this email.`
          : `Hola, ${primer}. Nos pediste que te avisáramos. ${estadoCiudadConductor(z, idioma)}\n\nPara participar, descarga Divoox Driver y regístrate con este correo.`
        : en
          ? `Good news, ${primer}: Divoox is now open in ${ciudad}, where you asked us to let you know. Open the Divoox app and place your first order.`
          : `Buenas noticias, ${primer}: Divoox ya llegó a ${ciudad}, donde nos pediste que te avisáramos. Abre la app de Divoox y haz tu primer pedido.`;
  return { asunto, texto: cuerpo };
}

export type ResultadoAvisos = { avisados: number; fallidos: number; quedan: number };

/**
 * Manda el aviso de apertura de una zona a quienes esperan por avisar (de a AVISOS_POR_VUELTA). Lo
 * llama SOLO el botón del equipo, con su confirmación. Cada persona se marca avisada una sola vez (la
 * marca lleva la condición «por avisar»), así un doble toque no manda dos.
 */
export async function avisarApertura(
  env: Env,
  db: D1Database,
  zonaId: string,
  actorId: string,
): Promise<ResultadoAvisos> {
  const z = await db
    .prepare('SELECT id, nombre, pais FROM zonas WHERE id = ? AND activa = 1')
    .bind(zonaId)
    .first<{ id: string; nombre: string; pais: string }>();
  if (!z) return { avisados: 0, fallidos: 0, quedan: 0 };
  const { results } = await db
    .prepare(
      `SELECT a.id, a.origen, a.destino_id AS destinoId FROM apertura_pendientes a
        WHERE a.zona_id = ? AND a.aviso = 'por_avisar' ORDER BY a.origen, a.creado_en LIMIT ?`,
    )
    .bind(z.id, AVISOS_POR_VUELTA)
    .all<{ id: string; origen: 'cuenta' | 'espera'; destinoId: string }>();
  let avisados = 0;
  let fallidos = 0;
  const marcar = async (id: string, ok: boolean, detalle: Record<string, unknown>) => {
    const r = await db
      .prepare(
        `UPDATE apertura_pendientes SET aviso = ?, avisado_en = datetime('now'), aviso_detalle = ?,
           confirmado_por = ? WHERE id = ? AND aviso = 'por_avisar'`,
      )
      .bind(ok ? 'avisado' : 'fallido', JSON.stringify(detalle).slice(0, 500), actorId, id)
      .run();
    return Boolean(r.meta.changes);
  };
  for (const p of results) {
    try {
      if (p.origen === 'cuenta') {
        const u = await db
          .prepare(
            `SELECT id, rol, nombre, idioma, correo, lugar_pais, lugar_lat, lugar_lng FROM usuarios WHERE id = ?`,
          )
          .bind(p.destinoId)
          .first<Candidato>();
        if (!u) {
          await marcar(p.id, false, { motivo: 'la cuenta ya no existe' });
          fallidos++;
          continue;
        }
        // Se marca ANTES de mandar: un segundo toque no lo vuelve a avisar.
        if (!(await marcar(p.id, true, { canales: ['app', 'correo'] }))) continue;
        await avisarCiudadAbierta(env, db, z, [u]);
        const whatsapp =
          u.rol === 'repartidor'
            ? 'lo_que_falta'
            : await avisarPorWhatsapp(env, db, {
                usuarioId: u.id,
                aviso: AVISO.ciudadAbierta,
                evento: `apertura:${z.id}`,
                zonaId: z.id,
                valores: () => [primerNombre(u.nombre), z.nombre],
              });
        await db
          .prepare('UPDATE apertura_pendientes SET aviso_detalle = ? WHERE id = ?')
          .bind(JSON.stringify({ canales: ['app', 'correo'], whatsapp }), p.id)
          .run();
        avisados++;
        continue;
      }
      const l = await db
        .prepare(
          `SELECT tipo, nombre, correo, idioma, COALESCE(lugar_ciudad, ciudad) AS ciudad FROM lista_espera WHERE id = ?`,
        )
        .bind(p.destinoId)
        .first<{ tipo: string; nombre: string; correo: string; idioma: string; ciudad: string }>();
      if (!l) {
        await marcar(p.id, false, { motivo: 'ya no está en la lista' });
        fallidos++;
        continue;
      }
      // Quien ya tiene cuenta en esta zona recibe el aviso de su cuenta: no se le escribe dos veces.
      const yaPorCuenta = await db
        .prepare(
          `SELECT 1 FROM apertura_pendientes a JOIN usuarios u ON u.id = a.destino_id
            WHERE a.zona_id = ? AND a.origen = 'cuenta' AND u.correo = ? COLLATE NOCASE`,
        )
        .bind(z.id, l.correo)
        .first();
      if (yaPorCuenta) {
        if (await marcar(p.id, true, { motivo: 'avisado por su cuenta' })) avisados++;
        continue;
      }
      if (!(await marcar(p.id, true, { canales: ['correo'] }))) continue;
      const idioma = l.idioma === 'en' ? 'en' : 'es';
      const c = correoApertura(
        l.tipo,
        l.nombre,
        { id: z.id, nombre: l.ciudad || z.nombre },
        idioma,
      );
      const r = await enviarCorreo(env, {
        de: 'hola',
        para: l.correo,
        asunto: c.asunto,
        texto: c.texto,
        idioma,
      });
      if (!r.ok) {
        await db
          .prepare(
            "UPDATE apertura_pendientes SET aviso = 'fallido', aviso_detalle = ? WHERE id = ?",
          )
          .bind(JSON.stringify({ motivo: String(r.motivo ?? 'correo').slice(0, 200) }), p.id)
          .run();
        fallidos++;
        continue;
      }
      avisados++;
    } catch (e) {
      console.error('apertura: no salió un aviso', z.id, p.id, e);
      await db
        .prepare(
          "UPDATE apertura_pendientes SET aviso = 'fallido', aviso_detalle = ? WHERE id = ? AND aviso <> 'avisado'",
        )
        .bind(JSON.stringify({ motivo: String(e).slice(0, 200) }), p.id)
        .run()
        .catch(() => undefined);
      fallidos++;
    }
  }
  const quedan = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM apertura_pendientes WHERE zona_id = ? AND aviso = 'por_avisar'",
    )
    .bind(z.id)
    .first<{ n: number }>();
  return { avisados, fallidos, quedan: Number(quedan?.n ?? 0) };
}

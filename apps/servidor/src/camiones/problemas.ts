import { z } from 'zod';
import { LARGO_PROBLEMA, primerNombre } from '@tumbite/compartido';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { taparOfensivas } from '../filtroPalabras';
import { crearTicket } from '../rutas/tickets';
import type { UsuarioSesion } from '../sesion';
import { ErrorDatos } from '../validar';
import { type FilaAcuerdo, type Idioma, zonaDe } from './comun';

/**
 * C-CAMIONES-CLASIFICADOS — Venezuela. «Tengo un problema con este flete»: lo cuenta el cliente o el
 * conductor, no cambia el paso y abre un ticket de soporte normal, con prioridad (la misma bandeja de
 * la ayuda de un viaje). La marca y el ticket nacen en el mismo lote: o están los dos o ninguno.
 *
 * Los casos `C-214` (docs/CASOS-DE-SOPORTE-GERENCIAS.md) son de los Gerentes y los Fleet Partners: piden
 * una persona de `soporte_personas`, y un cliente o un conductor no lo es.
 */
export const CuerpoProblema = z
  .object({
    texto: z.string().trim().min(3, 'Cuéntanos qué pasó con tu flete.').max(LARGO_PROBLEMA),
  })
  .strict();

const abierto = (db: D1Database, acuerdoId: string, de: 'cliente' | 'conductor') =>
  db
    .prepare(
      'SELECT id FROM camiones_problemas WHERE acuerdo_id = ? AND de = ? AND resuelto_en IS NULL',
    )
    .bind(acuerdoId, de)
    .first();

/** Devuelve `true` si se abrió ahora, `false` si esa persona ya tenía uno abierto en ese flete. */
export async function contarProblema(
  env: Env,
  db: D1Database,
  u: UsuarioSesion,
  a: FilaAcuerdo,
  de: 'cliente' | 'conductor',
  texto: string,
  idioma: Idioma,
): Promise<boolean> {
  if (a.estado !== 'aceptado') throw new ErrorDatos('Ese flete ya no está activo.', undefined, 409);
  if (await abierto(db, a.id, de)) return false;
  const en = idioma === 'en';
  const zona = await zonaDe(db, a.zona_id);
  try {
    await crearTicket(
      env,
      db,
      {
        tipo: 'soporte',
        nombre: u.nombre,
        correo: u.correo,
        pais: a.pais,
        ciudad: zona?.nombre ?? '',
        idioma,
        asunto: en ? 'Problem with a truck haul' : 'Problema con un flete de camión',
        mensaje: texto,
        datos: {
          // Un reclamo de un trabajo en curso lo atiende el equipo: es lo que decide la propia Camila
          // con un pedido, y así no contesta algo que no puede resolver.
          camila: { accion: 'equipo', motivo: 'reclamo' },
          papel: de === 'cliente' ? 'cliente' : 'repartidor',
          servicio: 'camiones',
          flete: a.id,
          paso: a.paso,
          cliente: primerNombre(a.cliente),
          conductor: primerNombre(a.conductor),
          ruta: `${a.recoger} a ${a.entregar}`,
          dia: a.dia,
        },
        usuarioId: u.id,
        zonaId: a.zona_id,
      },
      (ticketId) => [
        db
          .prepare(
            'INSERT INTO camiones_problemas (id, acuerdo_id, de, texto, ticket_id) VALUES (?, ?, ?, ?, ?)',
          )
          // Lo lee también la otra parte: sale con el filtro de palabras, como el chat.
          .bind(nuevoId(), a.id, de, taparOfensivas(texto).texto, ticketId),
        db.prepare("UPDATE tickets SET prioridad = 'alta' WHERE id = ?").bind(ticketId),
      ],
    );
  } catch (e) {
    // Dos toques a la vez: el segundo choca con la llave única y vale el primero.
    if (await abierto(db, a.id, de)) return false;
    throw e;
  }
  return true;
}

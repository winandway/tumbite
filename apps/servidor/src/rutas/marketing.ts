import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { limiteIntentos } from '../seguridad';
import { nuevoId } from '../cripto';
import {
  PUBLICOS,
  type Publico,
  alcanceDe,
  ciudadDe,
  enviarCampana,
  listarPlantillas,
  plantillaPorId,
  revisarPlantilla,
  textoDePlantilla,
} from '../marketing';
import { enviarALosTelefonos } from '../notificaciones';
import { guardarTickets } from '../recibosAvisos';

/**
 * C-MARKETING-AVISOS (5 dic 2026): la sección Marketing del panel del equipo. Elige un grupo
 * (clientes, repartidores, moto o carro), una ciudad y una plantilla ya escrita; ve cuántos
 * teléfonos la reciben, mándala primero de prueba a su propio teléfono y después al grupo.
 * No se puede mandar texto suelto: solo plantillas guardadas y verificadas.
 */
export const marketing = new Hono<{ Bindings: Env; Variables: Variables }>();

const publico = z.enum(['clientes', 'repartidores', 'moto', 'carro']);

const esquemaPlantilla = z.object({
  nombre: z.string().trim().min(3).max(60),
  publico,
  tituloEs: z.string().trim().min(3).max(60),
  cuerpoEs: z.string().trim().min(10).max(180),
  tituloEn: z.string().trim().min(3).max(60),
  cuerpoEn: z.string().trim().min(10).max(180),
});

const esquemaEnvio = z.object({
  plantillaId: z.string().min(1).max(64),
  publico,
  zona: z.string().max(64).default(''),
});

function zonaDe(d: { zona: string }): string {
  return d.zona.trim();
}

marketing.get('/admin/marketing', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const [plantillas, zonas, historial] = await Promise.all([
    listarPlantillas(db),
    db
      .prepare('SELECT id, nombre, activa, pais FROM zonas ORDER BY activa DESC, nombre')
      .all<{ id: string; nombre: string; activa: number; pais: string }>(),
    db
      .prepare(
        `SELECT a.id, a.plantilla_id AS plantillaId, a.plantilla_nombre AS plantillaNombre,
                a.publico, a.zona_id AS zonaId, a.personas, a.telefonos, a.enviados, a.fallos,
                a.creado_en AS creadoEn, COALESCE(u.nombre, '') AS enviadoPor
           FROM avisos_masivos a LEFT JOIN usuarios u ON u.id = a.enviado_por
          ORDER BY a.creado_en DESC LIMIT 20`,
      )
      .all(),
  ]);
  return c.json({
    plantillas,
    zonas: zonas.results,
    publicos: PUBLICOS,
    historial: historial.results,
  });
});

marketing.get('/admin/marketing/alcance', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const q = z.object({ publico, zona: z.string().max(64).default('') }).safeParse(c.req.query());
  if (!q.success) throw new ErrorDatos('Elige un grupo para contar.', undefined, 400);
  return c.json(await alcanceDe(db, q.data.publico as Publico, zonaDe(q.data)));
});

marketing.post('/admin/marketing/revisar', async (c) => {
  exigir(c, 'admin');
  const d = await leerCuerpo(c, esquemaPlantilla);
  return c.json({ problemas: revisarPlantilla(d) });
});

marketing.post('/admin/marketing/plantillas', async (c) => {
  const yo = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(c, esquemaPlantilla);
  const problemas = revisarPlantilla(d);
  if (problemas.length)
    throw new ErrorDatos(problemas[0] ?? 'Revisa la plantilla.', undefined, 422);
  const repetida =
    (await db
      .prepare('SELECT 1 AS si FROM plantillas_aviso WHERE lower(nombre) = lower(?)')
      .bind(d.nombre)
      .first()) ??
    (await listarPlantillas(db)).find(
      (p) => !p.propio && p.nombre.toLowerCase() === d.nombre.toLowerCase(),
    );
  if (repetida)
    throw new ErrorDatos(
      'Ya hay una plantilla con ese nombre. Ponle otro para no confundirlas.',
      'nombre',
      409,
    );
  const id = nuevoId();
  await db
    .prepare(
      `INSERT INTO plantillas_aviso
         (id, nombre, publico, titulo_es, cuerpo_es, titulo_en, cuerpo_en, creado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(id, d.nombre, d.publico, d.tituloEs, d.cuerpoEs, d.tituloEn, d.cuerpoEn, yo.id)
    .run();
  return c.json({ plantilla: (await listarPlantillas(db)).find((p) => p.id === id) ?? null }, 201);
});

marketing.delete('/admin/marketing/plantillas/:id', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const r = await db
    .prepare('DELETE FROM plantillas_aviso WHERE id = ?')
    .bind(c.req.param('id'))
    .run();
  if (!r.meta.changes)
    throw new ErrorDatos('Esa plantilla es de fábrica o ya no existe.', undefined, 404);
  return c.json({ ok: true });
});

/** Un aviso de prueba: solo al teléfono de quien lo manda, para verlo antes del envío real. */
marketing.post('/admin/marketing/prueba', limiteIntentos(6, 60_000), async (c) => {
  const yo = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(c, z.object({ plantillaId: z.string().min(1).max(64) }));
  const plantilla = await plantillaPorId(db, d.plantillaId);
  if (!plantilla)
    throw new ErrorDatos('Esa plantilla no existe. Elige una de la lista.', 'plantillaId', 404);
  const { results } = await db
    .prepare('SELECT token FROM dispositivos WHERE usuario_id = ? AND activo = 1')
    .bind(yo.id)
    .all<{ token: string }>();
  if (!results.length)
    throw new ErrorDatos(
      'Tu teléfono no tiene las notificaciones activas. Entra a la app con tu cuenta y vuelve a intentarlo.',
      undefined,
      409,
    );
  const texto = textoDePlantilla(
    plantilla,
    yo.idioma === 'en' ? 'en' : 'es',
    await ciudadDe(db, yo.id),
  );
  const r = await enviarALosTelefonos(
    c.env,
    results.map((x) => ({
      to: x.token,
      title: texto.titulo,
      body: texto.cuerpo,
      data: { tipo: 'marketing' },
    })),
  );
  return c.json({ enviados: r.ok, fallos: r.fallos, motivo: r.motivo });
});

/**
 * El envío real. C-MARKETING-AVISOS: solo plantillas guardadas, con confirmación en la pantalla y
 * un freno de un minuto contra el doble toque (dos avisos iguales seguidos confunden a la gente).
 */
marketing.post('/admin/marketing/enviar', limiteIntentos(6, 60_000), async (c) => {
  const yo = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(c, esquemaEnvio);
  const zona = zonaDe(d);
  const plantilla = await plantillaPorId(db, d.plantillaId);
  if (!plantilla)
    throw new ErrorDatos('Esa plantilla no existe. Elige una de la lista.', 'plantillaId', 404);
  if (plantilla.publico !== d.publico)
    throw new ErrorDatos(
      'Esa plantilla es para otro grupo. Elige una del grupo que quieres avisar.',
      'publico',
      409,
    );
  if (zona) {
    const existe = await db.prepare('SELECT 1 AS si FROM zonas WHERE id = ?').bind(zona).first();
    if (!existe) throw new ErrorDatos('Esa ciudad no existe.', 'zona', 404);
  }
  const reciente = await db
    .prepare(
      `SELECT 1 AS si FROM avisos_masivos
        WHERE plantilla_id = ? AND publico = ? AND zona_id = ?
          AND creado_en > datetime('now', '-60 seconds') LIMIT 1`,
    )
    .bind(d.plantillaId, d.publico, zona)
    .first();
  if (reciente)
    throw new ErrorDatos(
      'Ese mismo aviso ya salió hace un momento. Espera un minuto antes de repetirlo.',
      undefined,
      409,
    );
  const alcance = await alcanceDe(db, d.publico as Publico, zona);
  if (alcance.telefonos === 0)
    throw new ErrorDatos(
      'Nadie de ese grupo tiene las notificaciones activas. Revisa el grupo o la ciudad.',
      undefined,
      409,
    );
  const r = await enviarCampana(c.env, db, plantilla, d.publico as Publico, zona);
  const avisoId = nuevoId();
  // El historial no puede convertir un envío que ya salió en un error en pantalla.
  await db
    .prepare(
      `INSERT INTO avisos_masivos
         (id, plantilla_id, plantilla_nombre, publico, zona_id, titulo_es, cuerpo_es, titulo_en,
          cuerpo_en, personas, telefonos, enviados, fallos, enviado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      avisoId,
      plantilla.id,
      plantilla.nombre,
      d.publico,
      zona,
      plantilla.tituloEs,
      plantilla.cuerpoEs,
      plantilla.tituloEn,
      plantilla.cuerpoEn,
      r.personas,
      r.telefonos,
      r.enviados,
      r.fallos,
      yo.id,
    )
    .run()
    .catch((e: unknown) => console.error('marketing: no se pudo anotar el envío', e));
  // C-RECIBOS-AVISOS: el ticket de cada aviso, para que el reloj pida su recibo de entrega.
  await guardarTickets(db, avisoId, r.tickets).catch((e: unknown) =>
    console.error('marketing: no se pudieron guardar los tickets', e),
  );
  return c.json({
    personas: r.personas,
    conTelefono: r.conTelefono,
    telefonos: r.telefonos,
    enviados: r.enviados,
    fallos: r.fallos,
  });
});

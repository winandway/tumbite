import { idsConductoresEnZonaSql, zonaDeLaFichaSql } from '../cuentaPais';
import { Hono } from 'hono';
import { enlaceInvitacionLider, mandarInvitacionLider } from '../correoInvitacionLider';
import { z } from 'zod';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { accesoDe, alcanceObjetoSql } from '../accesoInterno';
import { limiteIntentos, limiteIntentosPersistente } from '../seguridad';
import { pasaTurnstile } from '../turnstile';
import { resolverCodigo } from '../programaReferidos';
import { LINEAS_CON_JEFE_ACTIVAS, MENSAJE_EQUIPO_DE_ZONA } from '@tumbite/compartido';
import {
  TIPOS_LINEA,
  anularInvitacionLider,
  aprobarSolicitud,
  crearLinea,
  esLiderSinCuenta,
  invitacionesDeLider,
  invitacionPorToken,
  editarContacto2,
  editarInvitacionLider,
  editarLinea,
  invitarLider,
  lineaPorId,
  lineasDeCiudad,
  listarLineas,
  listarSolicitudes,
  miLinea,
  miembrosDeLinea,
  moverConductor,
  pedidosDeLinea,
  pedirEntrada,
  rechazarSolicitud,
  registrarSolicitud,
  resolverPedido,
  sacarDeLinea,
  usarCodigoDeConductor,
  asignarEquipoDeGerente,
  asignarEquipoEnLote,
  quitarDeEquipo,
  TOPE_LOTE_EQUIPO,
  equiposParaConductor,
} from '../lineas';
import { sitioPublico } from './programaReferidos';

/**
 * C-LINEAS-TAXI: las rutas de las líneas de taxi y mototaxi (superadmin, formulario público «Registra tu
 * línea» y «Mi línea» del conductor). La lógica vive en `lineas.ts`.
 */
export const lineas = new Hono<{ Bindings: Env; Variables: Variables }>();

/** Donde el líder invitado crea su cuenta de conductor (la misma app, en la web o instalada). */
const enlaceDriver = (c: Parameters<typeof sitioPublico>[0]) => `${sitioPublico(c)}/driver`;

const tipo = z.enum(TIPOS_LINEA, { error: 'Elige taxi, mototaxi o los dos.' });
const celular = z.string().trim().min(7, { error: 'Escribe el celular completo.' }).max(24);

/**
 * C-MODELO-GERENTE-ZONA: lo que era del modelo viejo de líneas con jefe (elegir una línea de la lista,
 * sacar a un conductor, el formulario «Registra tu línea») responde 410 con el camino nuevo: unirse al
 * equipo del Gerente de Zona con su código. Las apps viejas que aún lo muestran reciben ese mensaje.
 */
const modeloViejoApagado = () => new ErrorDatos(MENSAJE_EQUIPO_DE_ZONA.es, undefined, 410);

// ───────────── Superadmin ─────────────

lineas.get('/admin/lineas', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const zona = c.req.query('zona') ?? '';
  const { results: zonas } = await db
    .prepare(
      'SELECT id, nombre, pais FROM zonas WHERE activa = 1 ORDER BY pais DESC, nombre LIMIT 200',
    )
    .all<{ id: string; nombre: string; pais: string }>();
  const { results: sinLinea } = zona
    ? await db
        .prepare(
          `SELECT u.id, u.nombre, u.telefono FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id
            WHERE u.rol = 'repartidor' AND u.activo = 1 AND u.id IN (${idsConductoresEnZonaSql('?1')})
              AND NOT EXISTS (SELECT 1 FROM miembros_equipo m WHERE m.usuario_id = u.id)
              AND NOT EXISTS (SELECT 1 FROM equipos e JOIN lineas l ON l.equipo_id = e.id WHERE e.lider_id = u.id)
            ORDER BY u.nombre LIMIT 100`,
        )
        .bind(zona)
        .all<{ id: string; nombre: string; telefono: string | null }>()
    : { results: [] };
  const pend = await db
    .prepare("SELECT COUNT(*) AS n FROM solicitudes_linea WHERE estado = 'pendiente'")
    .first<{ n: number }>();
  return c.json({
    lineas: await listarLineas(db, {
      zonaId: zona,
      q: c.req.query('q') ?? '',
      cuentas: c.req.query('cuentas') ?? 'reales',
    }),
    zonas,
    sinLinea,
    solicitudesPendientes: Number(pend?.n ?? 0),
    sitio: sitioPublico(c),
  });
});

lineas.post('/admin/lineas', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      nombre: z.string().trim().min(3).max(80),
      zonaId: z.string().min(1).max(64),
      tipo,
      lider: z.string().trim().min(5).max(120),
      contacto2Nombre: z.string().trim().min(2).max(80),
      contacto2Telefono: celular,
      conductores: z.number().int().min(0).max(5000).optional(),
      // C-LIDER-INVITADO: si el líder todavía no tiene cuenta, la línea queda esperándolo.
      invitar: z.boolean().optional(),
    }),
  );
  const db = base(c);
  const { invitar, ...datos } = d;
  try {
    const r = await crearLinea(db, { ...datos, autorId: u.id });
    return c.json({ linea: await lineaPorId(db, r.id), adoptados: r.adoptados }, 201);
  } catch (e) {
    if (!esLiderSinCuenta(e)) throw e;
    // C-INVITAR-LIDER-UN-PASO (21 nov 2026): sin cuenta, el líder queda invitado en el mismo paso
    // (ya no hace falta un segundo botón) y, si se escribió su correo, le llega con su enlace.
    void invitar;
    const inv = await invitarLider(db, { ...datos, autorId: u.id });
    return c.json({ linea: null, invitacion: await respuestaInvitacion(c, inv) }, 201);
  }
});

/** La invitación recién creada: su enlace personal y si el correo salió. */
async function respuestaInvitacion(
  c: Parameters<typeof sitioPublico>[0] & { env: Env },
  inv: { id: string; token: string; correo: string | null },
) {
  const sitio = sitioPublico(c);
  const correo = inv.correo
    ? await mandarInvitacionLider(c.env, base(c), inv.id, sitio)
    : { ok: false, motivo: 'sin_correo' };
  return {
    id: inv.id,
    enlace: enlaceInvitacionLider(sitio, inv.token),
    correoEnviado: correo.ok,
  };
}

/** Las líneas que esperan a que su líder se registre, y anular una. */
lineas.get('/admin/lineas-invitaciones', async (c) => {
  exigir(c, 'admin');
  const sitio = sitioPublico(c);
  const lista = await invitacionesDeLider(base(c));
  return c.json({
    invitaciones: lista.map(({ token, ...i }) => ({
      ...i,
      enlace: token ? enlaceInvitacionLider(sitio, token) : enlaceDriver(c),
    })),
    enlace: enlaceDriver(c),
  });
});

// C-INVITAR-LIDER-UN-PASO: volver a mandarle el correo con su enlace.
lineas.post('/admin/lineas-invitaciones/:id/reenviar', async (c) => {
  exigir(c, 'admin');
  const r = await mandarInvitacionLider(c.env, base(c), c.req.param('id'), sitioPublico(c));
  if (!r.ok)
    throw new ErrorDatos(
      r.motivo === 'sin_correo'
        ? 'Esta invitación no tiene correo: mándale el enlace por WhatsApp.'
        : 'El correo no salió. Revisa la dirección o mándale el enlace por WhatsApp.',
      undefined,
      r.motivo === 'sin_correo' ? 409 : 503,
    );
  return c.json({ ok: true });
});

// C-INVITAR-LIDER-UN-PASO: la página del enlace personal (sin sesión): la línea, la ciudad y el correo
// con que tiene que crear su cuenta. Solo lee; un enlace usado, anulado o inventado da 404.
lineas.get('/lineas/invitacion/:token', async (c) => {
  const inv = await invitacionPorToken(base(c), c.req.param('token'));
  if (!inv) throw new ErrorDatos('Esta invitación ya no está vigente.', undefined, 404);
  return c.json({ invitacion: inv, enlaceDriver: enlaceDriver(c) });
});

lineas.post('/admin/lineas-invitaciones/:id/anular', async (c) => {
  exigir(c, 'admin');
  await anularInvitacionLider(base(c), c.req.param('id'));
  return c.json({ ok: true });
});

lineas.get('/admin/lineas-solicitudes', async (c) => {
  exigir(c, 'admin');
  const estado = c.req.query('estado') ?? 'pendiente';
  return c.json({
    solicitudes: await listarSolicitudes(
      base(c),
      ['pendiente', 'aprobada', 'rechazada', 'todas'].includes(estado) ? estado : 'pendiente',
    ),
  });
});

lineas.post('/admin/lineas-solicitudes/:id/aprobar', async (c) => {
  const u = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(c, z.object({ invitar: z.boolean().optional() }));
  void d;
  // C-INVITAR-LIDER-UN-PASO: aprobar a un líder sin cuenta lo invita en el mismo paso.
  const r = await aprobarSolicitud(db, c.req.param('id'), u.id, true).catch((e: unknown) => {
    if (!esLiderSinCuenta(e)) throw e;
    throw new ErrorDatos(
      'Nadie en Divoox Driver tiene ese celular. Puedes invitar al líder: la línea se crea sola cuando se registre.',
      'lider',
      404,
    );
  });
  if ('invitacion' in r)
    return c.json({ linea: null, invitacion: await respuestaInvitacion(c, r.invitacion) }, 201);
  return c.json({ linea: await lineaPorId(db, r.id), adoptados: r.adoptados }, 201);
});

lineas.post('/admin/lineas-solicitudes/:id/rechazar', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ motivo: z.string().trim().max(300).default('') }));
  await rechazarSolicitud(base(c), c.req.param('id'), u.id, d.motivo);
  return c.json({ ok: true });
});

/** Mover un conductor de línea (arrastrando en el superadmin); `lineaId: null` lo deja sin línea. */
lineas.post('/admin/lineas/mover', async (c) => {
  exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      conductorId: z.string().min(1).max(80),
      lineaId: z.string().min(1).max(80).nullable(),
    }),
  );
  await moverConductor(base(c), d.conductorId, d.lineaId);
  return c.json({ ok: true });
});

/** C-ASIGNAR-EQUIPO-FICHA: en la ficha del conductor, su equipo y los de Gerente de Zona de su ciudad. */
lineas.get('/admin/repartidores/:id/equipo', async (c) => {
  exigir(c, 'admin');
  return c.json(await equiposParaConductor(base(c), c.req.param('id')));
});

lineas.post('/admin/repartidores/:id/equipo', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ equipoId: z.string().min(1).max(80) }));
  const r = await asignarEquipoDeGerente(c.env, base(c), admin.id, c.req.param('id'), d.equipoId);
  return c.json({ ok: true, ...r });
});

/** C-ASIGNAR-EQUIPO: sacar al conductor del equipo de su Gerente (queda «Sin equipo»). */
lineas.delete('/admin/repartidores/:id/equipo', async (c) => {
  const admin = exigir(c, 'admin');
  return c.json({ ok: true, ...(await quitarDeEquipo(base(c), admin.id, c.req.param('id'))) });
});

/**
 * C-ASIGNAR-EQUIPO: varios conductores marcados al equipo de un Gerente de Zona. Solo cuentan los que
 * quien mira puede ver (su alcance de ciudad); los demás ni se tocan.
 */
lineas.post('/admin/repartidores/equipo/lote', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      ids: z.array(z.string().min(1).max(80)).min(1).max(TOPE_LOTE_EQUIPO),
      equipoId: z.string().min(1).max(80),
    }),
  );
  const db = base(c);
  const alc = alcanceObjetoSql(accesoDe(c), 'repartidor', 'u.id');
  const marcas = d.ids.map(() => '?').join(', ');
  const { results } = await db
    .prepare(`SELECT u.id FROM usuarios u WHERE u.id IN (${marcas})${alc.sql}`)
    .bind(...d.ids, ...alc.valores)
    .all<{ id: string }>();
  const visibles = new Set(results.map((r) => r.id));
  const r = await asignarEquipoEnLote(
    c.env,
    db,
    admin.id,
    d.ids.filter((id) => visibles.has(id)),
    d.equipoId,
  );
  return c.json({ ok: true, ...r });
});

lineas.get('/admin/lineas/:id', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const l = await lineaPorId(db, c.req.param('id'));
  if (!l) throw new ErrorDatos('Eso ya no está disponible.', undefined, 404);
  return c.json({
    linea: { ...l, enlace: `${sitioPublico(c)}/join/${l.codigo}` },
    miembros: await miembrosDeLinea(db, l.id),
    solicitudes: await pedidosDeLinea(db, l.id),
  });
});

lineas.patch('/admin/lineas/:id', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      activa: z.boolean().optional(),
      contacto2Nombre: z.string().trim().min(2).max(80).optional(),
      contacto2Telefono: celular.optional(),
      // C-EDITAR-LINEA: el nombre y los datos de la línea.
      nombre: z.string().trim().min(3).max(80).optional(),
      tipo: tipo.optional(),
      conductores: z.number().int().min(0).max(5000).nullable().optional(),
    }),
  );
  const db = base(c);
  const id = c.req.param('id');
  if (!(await lineaPorId(db, id)))
    throw new ErrorDatos('Eso ya no está disponible.', undefined, 404);
  if (d.activa != null)
    await db
      .prepare('UPDATE equipos SET activo = ? WHERE id = ?')
      .bind(d.activa ? 1 : 0, id)
      .run();
  if (d.contacto2Nombre != null && d.contacto2Telefono != null)
    await editarContacto2(db, {
      donde: 'linea',
      id,
      nombre: d.contacto2Nombre,
      telefono: d.contacto2Telefono,
      actorId: u.id,
    });
  if (d.nombre != null || d.tipo != null || d.conductores !== undefined)
    await editarLinea(db, {
      id,
      nombre: d.nombre,
      tipo: d.tipo,
      conductores: d.conductores,
      actorId: u.id,
    });
  return c.json({ linea: await lineaPorId(db, id) });
});

// C-EDITAR-LINEA: «Editar» una invitación pendiente. Si cambia el correo, el enlace le llega al nuevo.
lineas.patch('/admin/lineas-invitaciones/:id', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      nombre: z.string().trim().min(3).max(80).optional(),
      tipo: tipo.optional(),
      conductores: z.number().int().min(0).max(5000).nullable().optional(),
      lider: z.string().trim().min(5).max(120).optional(),
    }),
  );
  const db = base(c);
  const id = c.req.param('id');
  const r = await editarInvitacionLider(db, { id, ...d, actorId: u.id });
  const correo = r.correoNuevo ? await mandarInvitacionLider(c.env, db, id, sitioPublico(c)) : null;
  return c.json({ ok: true, correoEnviado: correo ? correo.ok : null });
});

// C-CONTACTO2-EDITABLE: «Editar contactos de emergencia» (tres puntos) de una línea o de un líder invitado.
const contacto2Cuerpo = z.object({
  contacto2Nombre: z.string().trim().min(2).max(80),
  contacto2Telefono: celular,
});
for (const [ruta, donde] of [
  ['/admin/lineas/:id/contacto2', 'linea'],
  ['/admin/lineas-invitaciones/:id/contacto2', 'invitacion'],
] as const)
  lineas.patch(ruta, async (c) => {
    const u = exigir(c, 'admin');
    const d = await leerCuerpo(c, contacto2Cuerpo);
    const r = await editarContacto2(base(c), {
      donde,
      id: c.req.param('id'),
      nombre: d.contacto2Nombre,
      telefono: d.contacto2Telefono,
      actorId: u.id,
    });
    return c.json({ ok: true, contacto2: r });
  });

// ───────────── Formulario público «Registra tu línea» ─────────────

lineas.get('/publico/lineas/ciudades', limiteIntentos(60, 60_000), async (c) => {
  const { results } = await base(c)
    .prepare(
      'SELECT id, nombre, pais FROM zonas WHERE activa = 1 ORDER BY pais DESC, nombre LIMIT 200',
    )
    .all<{ id: string; nombre: string; pais: string }>();
  return c.json({ ciudades: results.filter((z) => !/pruebas/i.test(z.nombre)) });
});

lineas.post('/publico/lineas/solicitud', limiteIntentosPersistente(5, 3_600_000), async (c) => {
  if (!LINEAS_CON_JEFE_ACTIVAS) throw modeloViejoApagado();
  const ok = await pasaTurnstile(
    c.env.TURNSTILE_SECRET_KEY,
    c.req.header('cf-turnstile-response'),
    c.req.header('cf-connecting-ip'),
  );
  if (!ok)
    throw new ErrorDatos(
      'No pudimos confirmar que eres una persona. Recarga la página e intenta de nuevo.',
      undefined,
      403,
    );
  const d = await leerCuerpo(
    c,
    z.object({
      nombre: z.string().trim().min(3, { error: 'Escribe el nombre de la línea.' }).max(80),
      zonaId: z.string().min(1, { error: 'Elige tu ciudad.' }).max(64),
      tipo,
      conductores: z
        .number()
        .int()
        .min(1, { error: 'Cuéntanos cuántos conductores tienes.' })
        .max(5000),
      liderNombre: z.string().trim().min(3, { error: 'Escribe el nombre del líder.' }).max(80),
      liderTelefono: celular,
      contacto2Nombre: z
        .string()
        .trim()
        .min(2, { error: 'Escribe el nombre del segundo contacto.' })
        .max(80),
      contacto2Telefono: celular,
    }),
  );
  const r = await registrarSolicitud(base(c), d);
  return c.json({ ok: true, repetida: r.repetida }, 201);
});

// ───────────── Conductor: «Mi línea» ─────────────

lineas.get('/repartidor/mi-linea', async (c) => {
  const u = exigir(c, 'repartidor');
  return c.json(await miLinea(base(c), u, sitioPublico(c)));
});

/** Las líneas de la ciudad del conductor para elegir (buscador; nunca texto libre). */
lineas.get('/repartidor/lineas', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const f = await db
    .prepare(
      `SELECT ${zonaDeLaFichaSql('r', 'u')} AS zona FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?`,
    )
    .bind(u.id)
    .first<{ zona: string | null }>();
  if (!f?.zona || !LINEAS_CON_JEFE_ACTIVAS) return c.json({ lineas: [], ciudad: f?.zona ?? null });
  return c.json({
    lineas: await lineasDeCiudad(db, f.zona, c.req.query('q') ?? ''),
    ciudad: f.zona,
  });
});

/** Pedir entrada eligiendo la línea de la lista, o con su código (también cuenta el código de otra ciudad). */
lineas.post('/repartidor/linea/pedir', limiteIntentos(10, 60_000), async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(
    c,
    z.object({
      lineaId: z.string().min(1).max(80).optional(),
      codigo: z.string().trim().min(4).max(20).optional(),
    }),
  );
  const db = base(c);
  if (d.codigo) {
    const r = await usarCodigoDeConductor(c.env, db, u.id, d.codigo);
    // C-EQUIPO-GERENTE-DIRECTO: al equipo del Gerente de Zona se entra directo, sin quedar pendiente.
    return c.json({ ok: true, pendiente: Boolean(r.linea) && !r.directo, linea: r.linea }, 201);
  }
  if (!LINEAS_CON_JEFE_ACTIVAS) throw modeloViejoApagado();
  if (!d.lineaId) throw new ErrorDatos('Elige tu línea de la lista.', 'lineaId', 422);
  const r = await pedirEntrada(c.env, db, u.id, d.lineaId);
  return c.json({ ok: true, pendiente: true, linea: r.linea.nombre }, 201);
});

lineas.post('/repartidor/linea/solicitudes/:id', async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(c, z.object({ aceptar: z.boolean() }));
  await resolverPedido(c.env, base(c), u.id, c.req.param('id'), d.aceptar);
  return c.json({ ok: true });
});

lineas.post('/repartidor/linea/miembros/:id/sacar', async (c) => {
  const u = exigir(c, 'repartidor');
  if (!LINEAS_CON_JEFE_ACTIVAS) throw modeloViejoApagado();
  await sacarDeLinea(base(c), u.id, c.req.param('id'));
  return c.json({ ok: true });
});

/** El enlace /join/CODIGO de una línea dice a qué línea y ciudad lleva (sin datos de personas). */
lineas.get('/publico/linea/:codigo', limiteIntentos(30, 60_000), async (c) => {
  const r = await resolverCodigo(base(c), c.req.param('codigo'));
  if (!r?.equipoId) return c.json({ linea: null }, 404);
  const l = await lineaPorId(base(c), r.equipoId);
  if (!l) return c.json({ linea: null }, 404);
  return c.json({ linea: { nombre: l.nombre, tipo: l.tipo, ciudad: l.ciudad } });
});

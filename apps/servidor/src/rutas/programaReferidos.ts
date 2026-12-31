import {
  guardarProgramaClientes,
  listarProgramasClientes,
  misClientesInvitados,
} from '../clientesConductor';
import { esCodigoDeGerente } from '../ciudadDeSuGerente';
import { cargoPorId, gerenteParaDriver } from '../gerentesZona';
import { billeteraGerente } from '../billeteraGerente';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../env';
import { alCrearEquipo, alUnirseAlEquipo } from '../camila/bienvenida';
import { type Ctx, type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { limiteIntentos } from '../seguridad';
import {
  TOPES_REFERIDOS,
  crearEquipo,
  listarEquipos,
  listarProgramas,
  guardarPrograma,
  miembrosDeEquipo,
  misInvitaciones,
  resolverCodigo,
} from '../programaReferidos';
import { esEquipoDeGerente, esLinea, usarCodigoDeConductor } from '../lineas';
import { socioDeCodigo } from '../socioFlota';
import { buscarEnEquipo, equipoDelLider, pedirQueSeConecte, zBusquedaEquipo } from '../equipoLider';

/**
 * C-REFERIDOS-EQUIPOS: las rutas del superadmin (programas y equipos), la página pública de una
 * invitación, «Mi equipo» del conductor y su código de invitación. La lógica vive en
 * `programaReferidos.ts`.
 */
export const programaReferidos = new Hono<{ Bindings: Env; Variables: Variables }>();

/** La dirección pública del sitio (para el enlace de invitación). */
export const sitioPublico = (c: Ctx) => {
  const u = new URL(c.req.url);
  return u.hostname === 'localhost' || u.hostname.endsWith('.localhost')
    ? u.origin
    : `https://${u.hostname}`;
};

const reglasConductor = z.object({
  premio: z.number().int().min(1).max(TOPES_REFERIDOS.premioMaximo),
  carreras: z.number().int().min(1).max(500),
  dias: z.number().int().min(1).max(365),
  topeMes: z.number().int().min(1).max(TOPES_REFERIDOS.topeMesMaximo),
});
const reglasCliente = z.object({
  regaloInvitado: z.number().int().min(0).max(TOPES_REFERIDOS.premioMaximo),
  premioInvitador: z.number().int().min(0).max(TOPES_REFERIDOS.premioMaximo),
  operaciones: z.number().int().min(1).max(100),
  gastoMinimo: z.number().int().min(1).max(1_000_000),
  topeMes: z.number().int().min(1).max(TOPES_REFERIDOS.topeMesMaximo),
});

programaReferidos.get('/admin/referidos-programas', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const { results: zonas } = await db
    .prepare(
      'SELECT id, nombre, pais, moneda FROM zonas WHERE activa = 1 ORDER BY pais DESC, nombre LIMIT 200',
    )
    .all<{ id: string; nombre: string; pais: string; moneda: string }>();
  const { results: alertas } = await db
    .prepare(
      `SELECT a.id, a.tipo, a.detalle, a.creado_en, cli.nombre AS cliente, con.nombre AS conductor FROM alertas_regalo a
         LEFT JOIN usuarios cli ON cli.id = a.cliente_id LEFT JOIN usuarios con ON con.id = a.conductor_id
        WHERE a.tipo LIKE 'referido_%' AND a.creado_en > datetime('now', '-30 days') ORDER BY a.creado_en DESC LIMIT 100`,
    )
    .all<Record<string, unknown>>();
  return c.json({
    programas: await listarProgramas(db),
    topes: TOPES_REFERIDOS,
    zonas,
    alertas: alertas.map((a) => ({
      id: String(a.id),
      tipo: String(a.tipo),
      detalle: String(a.detalle),
      cliente: a.cliente == null ? null : String(a.cliente),
      conductor: a.conductor == null ? null : String(a.conductor),
      creadoEn: String(a.creado_en),
    })),
  });
});

programaReferidos.put('/admin/referidos-programas/:tipo/:ambito', async (c) => {
  const u = exigir(c, 'admin');
  const tipo = c.req.param('tipo');
  if (tipo !== 'conductor' && tipo !== 'cliente')
    throw new ErrorDatos('No encontramos esa persona o ese servicio.', undefined, 404);
  const d = await leerCuerpo(
    c,
    z.object({
      activo: z.boolean(),
      presupuesto: z.number().int().min(100).max(TOPES_REFERIDOS.presupuestoMaximo),
      reglas: tipo === 'conductor' ? reglasConductor : reglasCliente,
    }),
  );
  return c.json({
    programa: await guardarPrograma(base(c), {
      tipo,
      ambito: c.req.param('ambito'),
      activo: d.activo,
      presupuesto: d.presupuesto,
      reglas: d.reglas,
      autorId: u.id,
    }),
  });
});

programaReferidos.get('/admin/equipos', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const { results: zonas } = await db
    .prepare(
      'SELECT id, nombre, pais FROM zonas WHERE activa = 1 ORDER BY pais DESC, nombre LIMIT 200',
    )
    .all<{ id: string; nombre: string; pais: string }>();
  return c.json({
    equipos: await listarEquipos(db, { zonaId: c.req.query('zona') ?? null }),
    zonas,
    sitio: sitioPublico(c),
  });
});

programaReferidos.post('/admin/equipos', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      nombre: z.string().trim().min(3).max(80),
      zonaId: z.string().min(1).max(64),
      lider: z.string().trim().min(5).max(120),
    }),
  );
  const db = base(c);
  const r = await crearEquipo(db, { ...d, autorId: u.id });
  // C-CAMILA-LIDER: Camila le manda al líder su plan para registrar a su gente (correo y chat).
  await alCrearEquipo(c.env, db, r.liderId, r.codigo);
  return c.json({ equipo: (await listarEquipos(db, { equipoId: r.id }))[0] }, 201);
});

programaReferidos.get('/admin/equipos/:id', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const equipo = (await listarEquipos(db, { equipoId: c.req.param('id') }))[0];
  if (!equipo) throw new ErrorDatos('Eso ya no está disponible.', undefined, 404);
  return c.json({
    equipo: { ...equipo, enlace: `${sitioPublico(c)}/join/${equipo.codigo}` },
    miembros: await miembrosDeEquipo(db, equipo.id),
  });
});

/** La página pública de una invitación: quién invita (solo el nombre) y a qué equipo. */
programaReferidos.get('/publico/invitacion/:codigo', limiteIntentos(30, 60_000), async (c) => {
  // C-SOCIO-FLOTA: el enlace de un Socio de Flota (solo su primer nombre y su ciudad).
  const socio = await socioDeCodigo(base(c), c.req.param('codigo'));
  if (socio)
    return c.json({
      invitacion: {
        codigo: socio.codigo,
        nombre: socio.nombre.split(' ')[0] ?? '',
        deConductor: false,
        equipo: null,
        ciudad: socio.ciudad,
        gerente: false,
        linea: false,
        flota: true,
      },
    });
  const r = await resolverCodigo(base(c), c.req.param('codigo'));
  if (!r) return c.json({ invitacion: null }, 404);
  // C-GERENTE-POR-CIUDAD: el enlace viejo de un Gerente solo dice que manda la ciudad (sin su nombre).
  if (await esCodigoDeGerente(base(c), r.codigo))
    return c.json({ invitacion: null, porCiudad: true });
  const linea = r.equipoId ? await esLinea(base(c), r.equipoId) : false;
  // C-EQUIPO-GERENTE-DIRECTO: el equipo de un Gerente de Zona se une directo (nunca «línea»).
  const gerente = linea && r.equipoId ? await esEquipoDeGerente(base(c), r.equipoId) : false;
  return c.json({
    invitacion: {
      codigo: r.codigo,
      nombre: r.nombre,
      // C-REFERIDOS-CLIENTES-CONDUCTOR: la página sabe si es el código personal de un conductor.
      deConductor: r.rol === 'repartidor' && !r.equipoId,
      equipo: r.equipo,
      ciudad: r.ciudad,
      gerente,
      // C-LINEAS-TAXI: el código de una línea pide entrar; el líder acepta (solo con el modelo viejo).
      linea: linea && !gerente,
    },
  });
});

/**
 * C-REFERIDOS-CLIENTES-CONDUCTOR: «Invita a tus clientes» de Driver: su enlace, cuántos clientes trajo y
 * cuánto lleva ganado (centavos de su moneda).
 */
programaReferidos.get('/repartidor/clientes', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const z = await db
    .prepare(
      'SELECT COALESCE((SELECT zona_id FROM repartidores WHERE usuario_id = ?1), (SELECT zona_id FROM usuarios WHERE id = ?1)) AS zona',
    )
    .bind(u.id)
    .first<{ zona: string | null }>();
  return c.json(
    await misClientesInvitados(
      db,
      { id: u.id, nombre: u.nombre, zonaId: z?.zona ?? null },
      sitioPublico(c),
    ),
  );
});

programaReferidos.get('/admin/clientes-conductor', async (c) => {
  exigir(c, 'admin');
  return c.json(await listarProgramasClientes(base(c)));
});

programaReferidos.put('/admin/clientes-conductor/:ambito', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      activo: z.boolean(),
      porcentaje: z.number().int(),
      meses: z.number().int(),
      // Vacío (null) = sin tope por conductor al mes.
      topeMes: z.number().int().nullable(),
      minimo: z.number().int(),
      presupuesto: z.number().int(),
    }),
  );
  return c.json({
    programa: await guardarProgramaClientes(base(c), u.id, { ...d, ambito: c.req.param('ambito') }),
  });
});

/** «Mi equipo» del conductor: su código y enlace, sus invitados y, si es líder, su equipo. */
programaReferidos.get('/repartidor/invitaciones', async (c) => {
  const u = exigir(c, 'repartidor');
  return c.json(await misInvitaciones(base(c), u, sitioPublico(c), c.env));
});

/**
 * C-EQUIPO-LIDER-REYES: la vista del líder (su gente, su luz y qué le falta a cada uno). Solo SU
 * equipo: si la pantalla pide otro (`?equipo=`), 403. Sin equipo propio, `{ equipo: null }`.
 */
programaReferidos.get('/repartidor/mi-equipo', async (c) => {
  const u = exigir(c, 'repartidor');
  const vista = await equipoDelLider(base(c), u.id, c.env, c.req.query('equipo') ?? null);
  // C-GERENTE-POR-CIUDAD: al equipo del Gerente de Zona se llega por la ciudad, sin código.
  const porCiudad = vista ? await esCodigoDeGerente(base(c), vista.codigo) : false;
  return c.json({
    equipo: vista
      ? {
          ...vista,
          porCiudad,
          enlace: porCiudad
            ? `${sitioPublico(c)}/download`
            : `${sitioPublico(c)}/join/${vista.codigo}`,
        }
      : null,
    // C-GERENTE-ZONA: su cargo, sus porcentajes, su acuerdo y sus ganancias (null si no es gerente).
    // C-ACUERDO-FUNDADOR: la app nueva pide el texto del acuerdo al servidor (`?acuerdo=2`).
    gerente: await conBilletera(
      base(c),
      await gerenteParaDriver(base(c), u.id, c.req.query('acuerdo') === '2'),
    ),
  });
});

/**
 * C-EQUIPO-GRANDE-SE-BUSCA: «Mi equipo» trae hasta 200 personas; esto busca en todo SU equipo (pedir
 * otro es 403). Solo lee.
 */
programaReferidos.post('/repartidor/mi-equipo/buscar', limiteIntentos(40, 60_000), async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(c, zBusquedaEquipo);
  return c.json(await buscarEnEquipo(base(c), u.id, d.texto, c.env, { pedido: d.equipo }));
});

/**
 * C-BILLETERA-GANANCIAS: la billetera del Gerente (todo lo ganado y no pagado, sin cortes de semana)
 * y, para la app que ya está en las tiendas, la semana cerrada que el reloj todavía no liquidó dentro
 * de sus «últimas liquidaciones» (antes, en ese rato, no salía en ninguna parte).
 */
async function conBilletera(db: D1Database, g: Awaited<ReturnType<typeof gerenteParaDriver>>) {
  if (!g) return g;
  const cargo = await cargoPorId(db, g.id);
  if (!cargo) return g;
  const billetera = await billeteraGerente(db, cargo);
  const calculando = billetera.historial
    .filter((f) => f.origen === 'equipo' && f.estado === 'calculando')
    .map((f) => ({
      id: `calculando-${f.semana}-${f.moneda}`,
      semana: f.semana,
      moneda: f.moneda,
      total: f.total,
      estado: 'por_pagar' as const,
    }));
  return {
    ...g,
    ganancias: {
      ...g.ganancias,
      liquidaciones: [...calculando, ...g.ganancias.liquidaciones].slice(0, 8),
      billetera,
    },
  };
}

/**
 * C-EQUIPO-CONTACTAR: el Gerente le pide a un miembro desconectado de su equipo que se conecte (aviso
 * «Hay una carrera esperando cerca de ti»). Solo su equipo; una vez cada 30 minutos por persona.
 */
programaReferidos.post(
  '/repartidor/mi-equipo/:id/pedir-conexion',
  limiteIntentos(30, 60_000),
  async (c) => {
    const u = exigir(c, 'repartidor');
    return c.json(await pedirQueSeConecte(c.env, base(c), u.id, c.req.param('id')));
  },
);

/** Un conductor nuevo escribe el código con el que lo invitaron (si no lo puso al registrarse). */
programaReferidos.post('/repartidor/invitacion', limiteIntentos(10, 60_000), async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(c, z.object({ codigo: z.string().trim().min(4).max(20) }));
  const r = await usarCodigoDeConductor(c.env, base(c), u.id, d.codigo);
  // C-CAMILA-LIDER: el líder recibe el contador de su equipo (a una línea solo le llega la solicitud).
  if (r.equipo && !r.linea) await alUnirseAlEquipo(c.env, base(c), u.id);
  return c.json(
    {
      ok: true,
      nombre: r.nombre,
      equipo: r.linea ?? r.equipo,
      pendiente: Boolean(r.linea) && !r.directo,
    },
    201,
  );
});

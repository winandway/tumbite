import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { alcanceEsTotal } from '@tumbite/compartido';
import type { Env } from '../env';
import { sha256 } from '../cripto';
import { limiteIntentos, limiteIntentosPersistente } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { baseDeLaCuenta, baseDeLosCasos } from '../basesDelPais';
import { accesoDe, dentroDelAlcance } from '../accesoInterno';
import { desdeLaApp, paginaDentroDeLaApp } from '../desdeLaApp';
import { exigirAgente } from './agentes';
import { exigirEnvio, mandarConfirmacion } from './cuentas';
import {
  corregirSolucion,
  listaDeSoluciones,
  marcarSolucion,
  solucionPorId,
} from '../casosSoporte/aprendizaje';
import { adjuntosDeCaso, archivoDeCaptura } from '../casosSoporte/adjuntos';
import { buscarCasos } from '../casosSoporte/buscador';
import {
  abrirCaso,
  anotarInterno,
  anotarPaso,
  faltaLaCiudad,
  ponerCiudad,
  marcarEscritoEnLaApp,
  bitacoraInterna,
  casoPorReferencia,
  casoDeEquipo,
  cuentaPorCiudad,
  listaDelEquipo,
  personaPorReferencia,
  quienValido,
} from '../casosSoporte/casos';
import {
  borradorVivo,
  cerrarBorrador,
  decidirBorrador,
  descartarBorrador,
  enTexto,
  encenderBorradores,
  medidaDeBorradores,
} from '../casosSoporte/borrador';
import { corregirSola, ponerEnvioSolo, solaPorCorregir } from '../casosSoporte/envioSolo';
import { cerrarConTodo } from '../casosSoporte/cierre';
import {
  type PersonaSoporte,
  asegurarPersona,
  asignarCodigosPendientes,
  cargosPorCiudad,
  contactoDe,
  personaPorId,
  guardarCorreoDePersona,
  operacionesVigente,
} from '../casosSoporte/codigos';
import { buscarAfectados } from '../casosSoporte/consultas';
import { conSuCiudad, quienPregunta } from '../casosSoporte/entrada';
import {
  type CasoPublico,
  AFECTADOS_CASO,
  casoPublico,
  ESTADOS_CASO,
  TIPOS_CASO,
  casoPublicoPorNumero,
  casosDeAfectado,
  casosDeLaCiudad,
  gerenciaDeCuenta,
  historialDePersona,
  notaPublica,
  notasPublicas,
} from '../casosSoporte/publico';
import {
  casosSinMarcados,
  cuentasSinMarcadas,
  marcasDeCasos,
  noContestarLoDeLaApp,
  noEscribirle,
  notasSinMarcados,
  pedidoEnSusCasos,
  personasSinMarcadas,
} from '../casosSoporte/soloPersonas';
import { alcanceDe, contestarEnCaso, contestarPregunta } from '../casosSoporte/respuestas';

/**
 * C-CASOS-SOPORTE (25 dic 2026, Richard) — todos los países. Las rutas de los casos de soporte para
 * gerencias. Tres entradas:
 * - la PUERTA de las sesiones de trabajo (`/casos-soporte/puerta/*`): con su token, nunca abierta,
 *   con tope de intentos y con quién escribe en la cabecera «x-quien»;
 * - el SUPERADMIN (`/admin/casos-soporte/*`): la pantalla «Casos» y la sección de cada ficha;
 * - la GERENCIA (`/agent/cases/*` y `/socio-flota/casos/*`): «Mis casos». Solo recibe la capa pública:
 *   estas rutas leen por `casosSoporte/publico.ts` y nunca tocan la nota interna.
 */
type Ctx = Context<{ Bindings: Env; Variables: Variables }>;
export const casosSoporte = new Hono<{ Bindings: Env; Variables: Variables }>();

/**
 * C-CASOS-DESDE-EL-ESTADO: los casos y los códigos están SIEMPRE en la central, aunque la petición la
 * atienda la base de un estado. Aquí `base(c)` solo se usa para el cargo de quien tiene la sesión.
 */
const central = (c: Ctx) => baseDeLosCasos(base(c));

const texto = (max: number) => z.string().trim().max(max);
const pasoZ = {
  entendimos: texto(1500).optional(),
  hicimos: texto(1500).optional(),
  falta: texto(1500).optional(),
  teToca: texto(1500).optional(),
  interna: texto(4000).optional(),
  lleva: texto(60).optional(),
};
const nuevoZ = z.object({
  persona: texto(40).min(3),
  resumen: texto(140).min(8),
  tipo: z.enum(TIPOS_CASO).default('otro'),
  urgencia: z.enum(['normal', 'alta']).default('normal'),
  afectado: z
    .object({
      tipo: z.enum(AFECTADOS_CASO),
      id: texto(60).optional(),
      nombre: texto(80).optional(),
      /** Nombre, celular o últimos números de la cédula: se busca en la ciudad de quien pide. */
      buscar: texto(80).optional(),
    })
    .optional(),
  ...pasoZ,
});
const pasoCuerpoZ = z.object({
  estado: z.enum(ESTADOS_CASO).optional(),
  /** Solo en un caso que nació sin ciudad: el código que tiene quien lo pidió en la ciudad correcta. */
  ciudadDe: texto(40).optional(),
  /** Corrige la última respuesta, que salió sola: lo que se manda ahora es lo que la IA aprende. */
  corrige: z.boolean().optional(),
  ...pasoZ,
});
const cierreZ = z.object({
  hicimos: texto(1500).min(8),
  falta: texto(1500).optional(),
  teToca: texto(1500).optional(),
  problema: texto(400).min(8),
  causa: texto(600).min(8),
  solucion: texto(900).min(8),
  tema: texto(60).min(4),
  frases: texto(400).optional(),
  interna: texto(4000).optional(),
  avisoAlAfectado: texto(300).optional(),
});
const solucionZ = z.object({
  accion: z.enum(['corregir', 'apagar', 'encender', 'arreglado']),
  solucion: texto(900).optional(),
  causa: texto(600).optional(),
  frases: texto(400).optional(),
});

const paso = (d: z.infer<typeof pasoCuerpoZ> | z.infer<typeof nuevoZ>) => ({
  ...(d.entendimos ? { entendimos: d.entendimos } : {}),
  ...(d.hicimos ? { hicimos: d.hicimos } : {}),
  ...(d.falta ? { falta: d.falta } : {}),
  ...(d.teToca ? { teToca: d.teToca } : {}),
});

/**
 * El alcance por ciudad del equipo (C-PERMISOS-FINOS): quien trabaja unas ciudades solo ve y toca los
 * casos de esas ciudades; fuera de su alcance un caso responde como si no existiera. La puerta de las
 * sesiones no trae cuenta del equipo: ve todo.
 */
const enAlcance = (c: Ctx, f: { zona_id: string; pais: string }) =>
  dentroDelAlcance(accesoDe(c), { zona: f.zona_id, pais: f.pais, servicio: null });

/** Lo aprendido es de toda la empresa: lo corrige alguien con alcance total. */
function exigirAlcanceTotal(c: Ctx) {
  const a = accesoDe(c);
  if (a && !alcanceEsTotal(a.alcance))
    throw new ErrorDatos(
      'Esto es de toda la empresa: lo cambia alguien con alcance total.',
      'permiso',
      403,
    );
}

async function paisDe(db: D1Database, zonaId: string) {
  const z = await db
    .prepare('SELECT pais FROM zonas WHERE id = ?')
    .bind(zonaId)
    .first<{ pais: string }>();
  return z?.pais ?? '';
}

/**
 * ¿Llega por la puerta de las sesiones? Ahí lee una IA: lo de quien pidió que no se usen sus datos con IA no sale
 * y no se le escribe (C-CAMILA-SOPORTE-SIN-PERMISO). El superadmin, con la sesión de una persona, ve y hace todo.
 */
const porLaPuerta = (c: Ctx) => c.req.path.includes('/casos-soporte/puerta/');

/** Un caso para LEERLO. Por la puerta, el de alguien que pidió personas responde como si no existiera. */
async function casoParaLeer(c: Ctx) {
  const caso = await casoDe(c);
  if (porLaPuerta(c) && !(await casosSinMarcados(await central(c), [caso])).length)
    throw new ErrorDatos('Ese caso no existe.', undefined, 404);
  return caso;
}

/** Lo que vuelve después de escribir en un caso: por la puerta, del de alguien marcado solo número y estado. */
async function resultado<T extends { caso: CasoPublico }>(c: Ctx, r: T) {
  if (!porLaPuerta(c) || (await casosSinMarcados(await central(c), [r.caso])).length) return r;
  return { ...r, caso: { numero: r.caso.numero, estado: r.caso.estado } };
}

async function casoDe(c: Ctx) {
  const caso = await casoPorReferencia(await central(c), c.req.param('ref') ?? '');
  if (!caso || !enAlcance(c, caso)) throw new ErrorDatos('Ese caso no existe.', undefined, 404);
  return caso;
}

// ───────────────────────── lo que comparten la puerta y el superadmin

async function abrir(c: Ctx, quien: string) {
  const d = await leerCuerpo(c, nuevoZ);
  const db = await central(c);
  const persona = await personaPorReferencia(db, d.persona);
  if (
    !persona ||
    !enAlcance(c, { zona_id: persona.zona_id, pais: await paisDe(db, persona.zona_id) })
  )
    throw new ErrorDatos('No hay nadie con ese código. Mira la lista de personas.', 'persona', 404);
  // Abrir un caso le manda un correo a quien lo pide.
  if (porLaPuerta(c)) noEscribirle(!(await personasSinMarcadas(db, [persona])).length);
  let afectado:
    { tipo: (typeof AFECTADOS_CASO)[number]; id?: string | null; nombre?: string } | undefined;
  if (d.afectado) {
    afectado = {
      tipo: d.afectado.tipo,
      id: d.afectado.id ?? null,
      nombre: d.afectado.nombre ?? '',
    };
    if (!afectado.id && d.afectado.buscar) {
      const hallados = await buscarAfectados(
        db,
        d.afectado.buscar,
        alcanceDe(quienPregunta(persona), '').cuentas,
      );
      if (hallados.length > 1) {
        const nombrables = porLaPuerta(c) ? await cuentasSinMarcadas(db, hallados) : hallados;
        throw new ErrorDatos(
          `Hay ${hallados.length} cuentas con ese dato en su ciudad: ${nombrables.map((h) => h.nombre).join(', ')}. Da uno más exacto.`,
          'afectado',
          409,
        );
      }
      const unico = hallados[0];
      if (unico) afectado = { tipo: unico.tipo, id: unico.id, nombre: unico.nombre };
      else if (!afectado.nombre) afectado.nombre = d.afectado.buscar;
    }
  }
  const r = await abrirCaso(c.env, db, {
    persona,
    resumen: d.resumen,
    tipo: d.tipo,
    urgencia: d.urgencia,
    ...(afectado ? { afectado } : {}),
    ...(d.lleva ? { lleva: d.lleva } : {}),
    quien,
    paso: paso(d),
    ...(d.interna ? { interna: d.interna } : {}),
  });
  return c.json(
    { ok: true, ...(await resultado(c, r)), cuentaEncontrada: Boolean(afectado?.id) },
    201,
  );
}

/** Las ciudades de quien pidió un caso que todavía no se sabe de cuál es. Si ya se sabe, ninguna. */
async function ciudadesPosibles(db: D1Database, caso: CasoPublico) {
  if (!(await faltaLaCiudad(db, caso.id))) return [];
  const persona = await personaPorId(db, caso.persona_id);
  return persona ? cargosPorCiudad(db, [persona]) : [];
}

async function verCaso(c: Ctx) {
  const caso = await casoParaLeer(c);
  const db = await central(c);
  const [notas, interno, archivos, borrador, sola] = await Promise.all([
    notasPublicas(db, caso.id),
    bitacoraInterna(db, caso.id),
    adjuntosDeCaso(db, caso.id),
    borradorVivo(db, caso.id),
    solaPorCorregir(db, caso.id),
  ]);
  const ciudades = (await ciudadesPosibles(db, caso)).map((o) => ({
    codigo: o.persona.codigo,
    ciudad: o.ciudad,
    zonaId: o.persona.zona_id,
  }));
  const publico = porLaPuerta(c) ? await notasSinMarcados(db, notas) : notas;
  const quitadas = new Set(notas.filter((n) => !publico.includes(n)).map((n) => n.id));
  const adjuntos = archivos.filter((a) => !quitadas.has(a.nota_id));
  return c.json({
    caso: (await casoDeEquipo(db, caso.id)) ?? caso,
    publico,
    interno,
    adjuntos,
    borrador,
    /** La última respuesta salió sola: el equipo la puede corregir. */
    salioSola: Boolean(sola),
    ciudades,
  });
}

/** Una captura: nunca pública ni en caché; solo con la sesión de quien puede ver ese caso. */
const imagenPrivada = (cuerpo: ReadableStream, tipo: string) =>
  new Response(cuerpo, {
    headers: {
      'content-type': tipo,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });

async function verCaptura(c: Ctx, casoId: string) {
  const archivo = await archivoDeCaptura(
    c.env,
    await central(c),
    casoId,
    c.req.param('adjunto') ?? '',
  );
  if (!archivo) throw new ErrorDatos('Esa imagen ya no está disponible.', undefined, 404);
  return imagenPrivada(archivo.cuerpo, archivo.tipo);
}

async function anotar(c: Ctx, quien: string) {
  const caso = await casoDe(c);
  const d = await leerCuerpo(c, pasoCuerpoZ);
  if (d.ciudadDe) {
    const opciones = await ciudadesPosibles(await central(c), caso);
    const elegida = opciones.find((o) => o.persona.codigo === d.ciudadDe);
    if (!elegida) throw new ErrorDatos('Ese caso no puede pasar a esa ciudad.', 'ciudadDe', 409);
    await ponerCiudad(await central(c), caso.id, elegida.persona);
    // Con la ciudad ya sabida nos toca a nosotros: deja de esperar a la gerencia.
    await (
      await central(c)
    )
      .prepare(
        "UPDATE casos_soporte SET estado = 'en_proceso', movido_en = datetime('now') WHERE id = ? AND estado = 'esperando_gerente'",
      )
      .bind(caso.id)
      .run();
    await anotarInterno(await central(c), caso.id, quien, `El caso es de ${elegida.ciudad}.`);
    return c.json({ ok: true, caso: await casoPublico(await central(c), caso.id), correo: '' });
  }
  // Una nota solo interna no le llega a nadie: se permite siempre.
  if (porLaPuerta(c) && Object.keys(paso(d)).length) {
    const [marca] = await marcasDeCasos(await central(c), [caso]);
    noEscribirle(marca?.pidio);
    noContestarLoDeLaApp(marca?.enLaApp);
  }
  const preparada = Object.keys(paso(d)).length
    ? await borradorVivo(await central(c), caso.id)
    : null;
  const mala = d.corrige ? await solaPorCorregir(await central(c), caso.id) : null;
  if (d.corrige && (!mala || !Object.keys(paso(d)).length))
    throw new ErrorDatos(
      'En ese caso no hay una respuesta que haya salido sola y falte corregir.',
      'corrige',
      409,
    );
  const r = await anotarPaso(c.env, await central(c), caso.id, {
    quien,
    ...(d.estado ? { estado: d.estado } : {}),
    paso: paso(d),
    ...(d.interna ? { interna: d.interna } : {}),
    ...(d.lleva ? { lleva: d.lleva } : {}),
  });
  // Lo que se escribe corrige la que salió sola: la que esté lista para otro mensaje no aprende de esto.
  if (mala && preparada) await descartarBorrador(await central(c), preparada.id, quien);
  if (!mala) await cerrarBorrador(await central(c), preparada, paso(d), quien);
  if (mala) await corregirSola(await central(c), caso.id, mala.id, enTexto(paso(d)), quien);
  return c.json({ ok: true, ...(await resultado(c, r)) });
}

/** La respuesta que preparó la IA: se manda tal cual o se descarta (C-CASOS-SOPORTE-BORRADOR). */
async function borrador(c: Ctx, quien: string) {
  const caso = await casoDe(c);
  const d = await leerCuerpo(
    c,
    z.object({ id: texto(60).min(1), accion: z.enum(['enviar', 'descartar']) }),
  );
  const r = await decidirBorrador(c.env, await central(c), caso, { ...d, quien });
  return c.json({ ok: true, ...(r ? await resultado(c, r) : {}) });
}

async function cerrar(c: Ctx, quien: string) {
  const caso = await casoDe(c);
  const d = await leerCuerpo(c, cierreZ);
  if (porLaPuerta(c)) {
    // Cerrar le manda un correo a quien lo pidió y, si se escribe, un aviso a la cuenta afectada.
    const [marca] = await marcasDeCasos(await central(c), [caso]);
    noEscribirle(marca?.pidio || (marca?.afectado && Boolean(d.avisoAlAfectado)));
    noContestarLoDeLaApp(marca?.enLaApp);
  }
  const preparada = await borradorVivo(await central(c), caso.id);
  const final = {
    hicimos: d.hicimos,
    ...(d.falta ? { falta: d.falta } : {}),
    ...(d.teToca ? { teToca: d.teToca } : {}),
  };
  const r = await cerrarConTodo(c.env, await central(c), caso.id, {
    quien,
    paso: final,
    aprendido: { problema: d.problema, causa: d.causa, solucion: d.solucion },
    tema: d.tema,
    ...(d.frases ? { frases: d.frases } : {}),
    ...(d.interna ? { interna: d.interna } : {}),
    ...(d.avisoAlAfectado ? { avisoAlAfectado: d.avisoAlAfectado } : {}),
  });
  await cerrarBorrador(await central(c), preparada, final, quien);
  return c.json({ ok: true, ...(await resultado(c, r)) });
}

async function lista(c: Ctx) {
  const estado = c.req.query('estado') ?? 'abiertos';
  const valido =
    estado === 'abiertos' ||
    estado === 'todos' ||
    estado === 'sin_origen' ||
    (ESTADOS_CASO as readonly string[]).includes(estado);
  const zona = c.req.query('zona');
  const [casos, cuenta] = await Promise.all([
    listaDelEquipo(await central(c), {
      ...(zona ? { zonaId: zona } : {}),
      estado: (valido ? estado : 'abiertos') as 'abiertos',
      max: 500,
    }),
    cuentaPorCiudad(await central(c)),
  ]);
  // El contador del menú sale de aquí: todos los abiertos del alcance de quien mira, no solo la página.
  // Por la puerta cuenta también los apartados: así la sesión sabe que hay casos que ve el equipo en el panel.
  const suyas = cuenta.filter((x) => enAlcance(c, x));
  const visibles = casos.filter((x) => enAlcance(c, x));
  return c.json({
    casos: porLaPuerta(c) ? await casosSinMarcados(await central(c), visibles) : visibles,
    resumen: {
      abiertos: suyas.reduce((n, x) => n + Number(x.abiertos), 0),
      alarma: suyas.reduce((n, x) => n + Number(x.alarma), 0),
      sin_responder: suyas.reduce((n, x) => n + Number(x.sin_responder), 0),
    },
  });
}

async function buscar(c: Ctx) {
  const q = (c.req.query('q') ?? '').slice(0, 300);
  const zonas = await zonasConGerencia(c);
  const total = accesoDe(c) === null || zonas.todas;
  const r = await buscarCasos(await central(c), q, {
    zonas: total ? 'todas' : zonas.ids,
    pais: (c.req.query('pais') ?? 'VE').toUpperCase().slice(0, 2),
    afectados: { zonas: zonas.ids },
  });
  if (!porLaPuerta(c) || !r.casos.length) return c.json(r);
  const casos = await casosSinMarcados(await central(c), r.casos);
  return c.json({ ...r, casos, puerta: casos.length ? r.puerta : 'nada' });
}

/** Las ciudades que tienen gerencia y que quien pide puede ver. */
async function zonasConGerencia(c: Ctx) {
  const { results } = await (
    await central(c)
  )
    .prepare(
      `SELECT DISTINCT p.zona_id, COALESCE(z.pais, '') AS pais
         FROM soporte_personas p LEFT JOIN zonas z ON z.id = p.zona_id LIMIT 200`,
    )
    .all<{ zona_id: string; pais: string }>();
  const visibles = results.filter((r) => enAlcance(c, r));
  return { ids: visibles.map((r) => r.zona_id), todas: visibles.length === results.length };
}

async function personas(c: Ctx) {
  const db = await central(c);
  // Quien acaba de ser nombrado no espera al reloj para tener su código.
  await asignarCodigosPendientes(db);
  const { results } = await db
    .prepare(
      `SELECT p.id, p.cargo, p.ref_id, p.zona_id, p.codigo, p.correo, p.idioma, COALESCE(z.nombre, '') AS ciudad,
              COALESCE(z.pais, '') AS pais,
              (SELECT COUNT(*) FROM casos_soporte c WHERE c.persona_id = p.id AND c.estado <> 'resuelto') AS abiertos
         FROM soporte_personas p LEFT JOIN zonas z ON z.id = p.zona_id
        ORDER BY z.nombre, CAST(substr(p.codigo, 5) AS INTEGER) LIMIT 500`,
    )
    .all<PersonaSoporte & { ciudad: string; pais: string; abiertos: number }>();
  const lista = [];
  for (const p of porLaPuerta(c) ? await personasSinMarcadas(db, results) : results) {
    if (!enAlcance(c, p)) continue;
    const contacto = await contactoDe(db, p);
    lista.push({
      codigo: p.codigo,
      cargo: p.cargo,
      ciudad: p.ciudad,
      zonaId: p.zona_id,
      nombre: contacto.nombre,
      tieneCorreo: Boolean(contacto.correo),
      idioma: p.idioma,
      abiertos: p.abiertos,
    });
  }
  return c.json({ personas: lista });
}

async function ponerCorreo(c: Ctx) {
  const d = await leerCuerpo(c, z.object({ correo: z.email().max(160) }));
  const persona = await personaPorReferencia(await central(c), c.req.param('codigo') ?? '');
  if (
    !persona ||
    !enAlcance(c, {
      zona_id: persona.zona_id,
      pais: await paisDe(await central(c), persona.zona_id),
    })
  )
    throw new ErrorDatos('No hay nadie con ese código.', undefined, 404);
  // A dónde le escribimos a quien pidió personas lo cambia una persona, en el panel.
  if (porLaPuerta(c))
    noEscribirle(!(await personasSinMarcadas(await central(c), [persona])).length);
  await guardarCorreoDePersona(await central(c), persona.id, d.correo);
  return c.json({ ok: true, codigo: persona.codigo });
}

async function soluciones(c: Ctx) {
  const [lista, ia] = await Promise.all([
    listaDeSoluciones(await central(c)),
    medidaDeBorradores(await central(c)),
  ]);
  return c.json({ soluciones: lista, ia });
}

async function tocarSolucion(c: Ctx, quien: string) {
  const d = await leerCuerpo(c, solucionZ);
  const db = await central(c);
  const s = await solucionPorId(db, c.req.param('id') ?? '');
  if (!s) throw new ErrorDatos('No encontramos esa solución.', undefined, 404);
  if (d.accion === 'corregir')
    await corregirSolucion(db, s.id, {
      ...(d.solucion ? { solucion: d.solucion } : {}),
      ...(d.causa ? { causa: d.causa } : {}),
      ...(d.frases ? { frases: d.frases } : {}),
      quien,
    });
  else await marcarSolucion(db, s.id, d.accion, quien);
  return c.json({ ok: true, solucion: await solucionPorId(db, s.id) });
}

// ───────────────────────── la puerta de las sesiones de trabajo

async function tokenValido(env: Env, cabecera: string | undefined) {
  const esperado = env.CASOS_SOPORTE_TOKEN;
  if (!esperado || !cabecera?.startsWith('Bearer ')) return false;
  const [a, b] = await Promise.all([sha256(cabecera.slice(7)), sha256(esperado)]);
  let diferencia = a.length ^ b.length;
  for (let i = 0; i < Math.min(a.length, b.length); i++)
    diferencia |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferencia === 0;
}

/** Quién escribe por la puerta: «sesion:<nombre>» (cabecera «x-quien»). Queda en cada nota. */
function quienDeLaPuerta(c: Ctx) {
  const q = (c.req.header('x-quien') ?? '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(q))
    throw new ErrorDatos(
      'Falta la cabecera x-quien con el nombre de la sesión que escribe.',
      undefined,
      400,
    );
  return `sesion:${q}`;
}

casosSoporte.use(
  '/casos-soporte/puerta/*',
  limiteIntentosPersistente(120, 60_000),
  async (c, next) => {
    if (!(await tokenValido(c.env, c.req.header('authorization'))))
      return c.json({ error: 'No autorizado.' }, 401);
    c.header('cache-control', 'private, no-store');
    return next();
  },
);
casosSoporte.get('/casos-soporte/puerta/personas', personas);
casosSoporte.put('/casos-soporte/puerta/personas/:codigo/correo', ponerCorreo);
casosSoporte.get('/casos-soporte/puerta/casos', lista);
casosSoporte.post('/casos-soporte/puerta/casos', (c) => abrir(c, quienDeLaPuerta(c)));
casosSoporte.get('/casos-soporte/puerta/buscar', buscar);
casosSoporte.get('/casos-soporte/puerta/soluciones', soluciones);
casosSoporte.post('/casos-soporte/puerta/soluciones/:id', (c) =>
  tocarSolucion(c, quienDeLaPuerta(c)),
);
casosSoporte.get('/casos-soporte/puerta/casos/:ref', verCaso);
casosSoporte.get('/casos-soporte/puerta/casos/:ref/capturas/:adjunto', async (c) => {
  const caso = await casoParaLeer(c);
  // La captura de una nota apartada tampoco sale.
  const una = (await adjuntosDeCaso(await central(c), caso.id)).find(
    (a) => a.id === c.req.param('adjunto'),
  );
  const nota = una ? await notaPublica(await central(c), una.nota_id) : null;
  if (nota && !(await notasSinMarcados(await central(c), [nota])).length)
    throw new ErrorDatos('Esa imagen ya no está disponible.', undefined, 404);
  return verCaptura(c, caso.id);
});
casosSoporte.post('/casos-soporte/puerta/casos/:ref/paso', (c) => anotar(c, quienDeLaPuerta(c)));
casosSoporte.post('/casos-soporte/puerta/casos/:ref/cerrar', (c) => cerrar(c, quienDeLaPuerta(c)));

// ───────────────────────── el superadmin

const delEquipo = (c: Ctx) => {
  const u = exigir(c, 'admin');
  const quien = `equipo:${u.id}`;
  if (!quienValido(quien))
    throw new ErrorDatos('Tu sesión terminó. Vuelve a entrar.', undefined, 401);
  return quien;
};
casosSoporte.get('/admin/casos-soporte', (c) => {
  exigir(c, 'admin');
  return lista(c);
});
casosSoporte.get('/admin/casos-soporte/personas', (c) => {
  exigir(c, 'admin');
  return personas(c);
});
casosSoporte.put('/admin/casos-soporte/personas/:codigo/correo', (c) => {
  exigir(c, 'admin');
  return ponerCorreo(c);
});
casosSoporte.get('/admin/casos-soporte/buscar', (c) => {
  exigir(c, 'admin');
  return buscar(c);
});
casosSoporte.get('/admin/casos-soporte/soluciones', (c) => {
  exigir(c, 'admin');
  return soluciones(c);
});
// Lo aprendido vale para todas las ciudades de un país: corregirlo o apagarlo exige alcance total.
casosSoporte.post('/admin/casos-soporte/soluciones/:id', (c) => {
  const quien = delEquipo(c);
  exigirAlcanceTotal(c);
  return tocarSolucion(c, quien);
});
/** Los dos interruptores, preparar respuestas y que salgan solas: son de toda la empresa. */
casosSoporte.put('/admin/casos-soporte/borradores', async (c) => {
  delEquipo(c);
  exigirAlcanceTotal(c);
  const d = await leerCuerpo(
    c,
    z
      .object({ encendida: z.boolean().optional(), sola: z.boolean().optional() })
      .refine((x) => x.encendida !== undefined || x.sola !== undefined),
  );
  if (d.encendida !== undefined) await encenderBorradores(await central(c), d.encendida);
  if (d.sola !== undefined) await ponerEnvioSolo(await central(c), d.sola);
  return c.json({ ok: true, ia: await medidaDeBorradores(await central(c)) });
});
casosSoporte.post('/admin/casos-soporte', (c) => abrir(c, delEquipo(c)));
/** Los casos que ha tenido una cuenta, para su ficha. */
casosSoporte.get('/admin/casos-soporte/de/:usuario', async (c) => {
  exigir(c, 'admin');
  const usuario = c.req.param('usuario');
  const [casos, gerencia] = await Promise.all([
    casosDeAfectado(await central(c), usuario),
    gerenciaDeCuenta(await central(c), usuario),
  ]);
  // Si la cuenta es de una gerencia: su código de soporte y los casos que ella pidió.
  return c.json({
    casos: casos.filter((x) => enAlcance(c, x)),
    codigos: gerencia.codigos
      .filter((x) => enAlcance(c, x))
      .map(({ codigo, cargo, ciudad }) => ({ codigo, cargo, ciudad })),
    pedidos: gerencia.pedidos.filter((x) => enAlcance(c, x)),
  });
});
casosSoporte.get('/admin/casos-soporte/:ref', (c) => {
  exigir(c, 'admin');
  return verCaso(c);
});
casosSoporte.get('/admin/casos-soporte/:ref/capturas/:adjunto', async (c) => {
  exigir(c, 'admin');
  return verCaptura(c, (await casoDe(c)).id);
});
casosSoporte.post('/admin/casos-soporte/:ref/paso', (c) => anotar(c, delEquipo(c)));
casosSoporte.post('/admin/casos-soporte/:ref/borrador', (c) => borrador(c, delEquipo(c)));
casosSoporte.post('/admin/casos-soporte/:ref/cerrar', (c) => cerrar(c, delEquipo(c)));
/** «Escrito en la app», puesto o quitado a mano: con la marca, el caso no sale por la puerta de las sesiones. */
casosSoporte.post('/admin/casos-soporte/:ref/escrito-en-la-app', async (c) => {
  const quien = delEquipo(c);
  const caso = await casoDe(c);
  const { marcar } = await leerCuerpo(c, z.object({ marcar: z.boolean() }));
  await marcarEscritoEnLaApp(await central(c), caso.id, quien, marcar);
  return c.json({ ok: true, caso: await casoDeEquipo(await central(c), caso.id) });
});

// ───────────────────────── la gerencia: «Mis casos» (solo capa pública)

/** La persona de soporte detrás de la sesión del panel de la gerencia. */
async function personaDelPanel(c: Ctx): Promise<PersonaSoporte> {
  const a = await exigirAgente(c);
  const db = base(c);
  let persona: PersonaSoporte | null = null;
  if (a.operador) {
    // Un Gerente de Operaciones solo tiene «Mis casos» mientras su Gerente de Zona siga vigente.
    if (!(await operacionesVigente(db, a.operador.id)))
      throw new ErrorDatos('Tu cuenta todavía no tiene casos de soporte.', undefined, 404);
    persona = await asegurarPersona(await central(c), {
      cargo: 'gerente_operaciones',
      refId: a.operador.id,
      zonaId: a.zona_id,
      idioma: a.operador.idioma,
    });
  } else {
    const cargo = await db
      .prepare(
        'SELECT id FROM gerentes_zona WHERE usuario_id = ? AND zona_id = ? AND fin_en IS NULL',
      )
      .bind(a.usuario_id ?? '', a.zona_id)
      .first<{ id: string }>();
    if (cargo)
      persona = await asegurarPersona(await central(c), {
        cargo: 'gerente_zona',
        refId: cargo.id,
        zonaId: a.zona_id,
        idioma: a.idioma,
      });
  }
  if (!persona)
    throw new ErrorDatos('Tu cuenta todavía no tiene casos de soporte.', undefined, 404);
  return persona;
}

/** La persona de soporte detrás de la cuenta de un Fleet Partner. */
async function personaDeFlota(c: Ctx): Promise<PersonaSoporte> {
  const u = exigir(c);
  const db = base(c);
  const socio = await db
    .prepare(
      'SELECT id, zona_id FROM socios_flota WHERE usuario_id = ? AND activo = 1 ORDER BY creado_en LIMIT 1',
    )
    .bind(u.id)
    .first<{ id: string; zona_id: string }>();
  const persona = socio
    ? await asegurarPersona(await central(c), {
        cargo: 'fleet_partner',
        refId: socio.id,
        zonaId: socio.zona_id,
        idioma: u.idioma,
      })
    : null;
  if (!persona) throw new ErrorDatos('Esta cuenta no tiene una flota.', undefined, 404);
  return persona;
}

async function suCaso(c: Ctx, persona: PersonaSoporte) {
  const numero = Number(c.req.param('numero'));
  const caso =
    Number.isInteger(numero) && numero > 0
      ? await casoPublicoPorNumero(await central(c), numero)
      : null;
  // El Gerente de Zona ve los casos de su ciudad; los demás, solo los que pidieron ellos. Un caso de
  // otra zona responde igual que uno que no existe.
  const suyo =
    caso &&
    (caso.persona_id === persona.id ||
      (persona.cargo === 'gerente_zona' && caso.zona_id === persona.zona_id));
  if (!caso || !suyo) throw new ErrorDatos('Ese caso no existe.', undefined, 404);
  return caso;
}

/** La cuenta de la gerencia, si tiene un correo de verdad y todavía no lo confirmó. */
async function cuentaSinConfirmar(db: D1Database, usuarioId: string | null) {
  if (!usuarioId) return null;
  const u = await (
    await baseDeLaCuenta(db, usuarioId)
  )
    .prepare(
      `SELECT id, nombre, correo, idioma FROM usuarios
        WHERE id = ? AND activo = 1 AND correo_confirmado_en IS NULL AND correo NOT LIKE '%.invalid'`,
    )
    .bind(usuarioId)
    .first<{ id: string; nombre: string; correo: string; idioma: string }>();
  return u ? { ...u, idioma: u.idioma === 'en' ? ('en' as const) : ('es' as const) } : null;
}

/** «Mis casos» también se abre por dentro de una app (el panel, desde Driver). */
const escribeEnLaApp = (c: Ctx) => desdeLaApp(c.req) || paginaDentroDeLaApp(c.req);

const loPideAhi = async (c: Ctx, p: PersonaSoporte, escrito: string) => {
  const db = await central(c);
  await pedidoEnSusCasos(c.env, db, { ...(await contactoDe(db, p)), idioma: p.idioma }, escrito);
};

function misCasos(ruta: string, quien: (c: Ctx) => Promise<PersonaSoporte>) {
  casosSoporte.get(ruta, limiteIntentos(120, 60_000), async (c) => {
    const persona = await quien(c);
    const db = await central(c);
    const contacto = await contactoDe(db, persona);
    c.header('cache-control', 'private, no-store');
    return c.json({
      codigo: persona.codigo,
      ciudad: contacto.ciudad,
      correo: contacto.correo,
      // El correo de su cuenta está sin confirmar: así no puede abrir casos escribiendo a soporte.
      correoSinConfirmar: Boolean(await cuentaSinConfirmar(db, contacto.usuarioId)),
      casos: await historialDePersona(db, persona.id),
      // El Gerente de Zona ve además lo que pidieron las otras gerencias de su ciudad.
      deLaCiudad:
        persona.cargo === 'gerente_zona'
          ? await casosDeLaCiudad(db, persona.zona_id, persona.id)
          : [],
    });
  });
  /** Le manda a su correo el enlace para confirmarlo (el mismo de cualquier cuenta de Divoox). */
  casosSoporte.post(`${ruta}/confirm-email`, limiteIntentos(3, 60_000), async (c) => {
    const persona = await quien(c);
    const db = await central(c);
    const cuenta = await cuentaSinConfirmar(db, (await contactoDe(db, persona)).usuarioId);
    if (!cuenta) return c.json({ ok: true, yaConfirmado: true });
    exigirEnvio(await mandarConfirmacion(c.env, await baseDeLaCuenta(db, cuenta.id), cuenta));
    return c.json({ ok: true, yaConfirmado: false });
  });
  casosSoporte.put(`${ruta}/email`, limiteIntentos(10, 60_000), async (c) => {
    const persona = await quien(c);
    const d = await leerCuerpo(c, z.object({ correo: z.email().max(160) }));
    await guardarCorreoDePersona(await central(c), persona.id, d.correo);
    return c.json({ ok: true });
  });
  /** Preguntarle a Camila («¿cómo va lo de…?») o pedirle que abra un caso. */
  casosSoporte.post(`${ruta}/ask`, limiteIntentos(20, 60_000), async (c) => {
    const persona = await quien(c);
    const d = await leerCuerpo(
      c,
      z.object({ texto: texto(600).min(3), abrir: z.boolean().default(false) }),
    );
    const r = await contestarPregunta(
      c.env,
      await central(c),
      quienPregunta(persona),
      d.abrir ? `abre un caso: ${d.texto}` : d.texto,
      { abrirSiNoResuelve: d.abrir, enLaApp: escribeEnLaApp(c) },
    );
    await loPideAhi(c, persona, d.texto);
    return c.json({ respuesta: r.texto, via: r.via, caso: r.caso?.numero ?? null });
  });
  casosSoporte.get(`${ruta}/:numero`, limiteIntentos(120, 60_000), async (c) => {
    const persona = await quien(c);
    const caso = await suCaso(c, persona);
    c.header('cache-control', 'private, no-store');
    const [notas, adjuntos] = await Promise.all([
      notasPublicas(await central(c), caso.id),
      adjuntosDeCaso(await central(c), caso.id),
    ]);
    return c.json({ caso, notas, adjuntos });
  });
  casosSoporte.get(
    `${ruta}/:numero/attachments/:adjunto`,
    limiteIntentos(120, 60_000),
    async (c) => {
      const persona = await quien(c);
      return verCaptura(c, (await suCaso(c, persona)).id);
    },
  );
  casosSoporte.post(`${ruta}/:numero/message`, limiteIntentos(20, 60_000), async (c) => {
    const persona = await quien(c);
    const caso = await suCaso(c, persona);
    // El Gerente de Zona VE los casos de su ciudad, pero en un caso solo escribe quien lo pidió: así
    // cada nota de la gerencia es de su dueño y el caso no se mueve por lo que escribió otra persona.
    if (caso.persona_id !== persona.id)
      throw new ErrorDatos('En un caso solo escribe quien lo pidió.', undefined, 403);
    const d = await leerCuerpo(c, z.object({ texto: texto(3000).min(2) }));
    const { quien: suya, suCaso: suCasoHoy } = await conSuCiudad(
      await central(c),
      caso,
      persona,
      d.texto,
    );
    const r = await contestarEnCaso(c.env, await central(c), quienPregunta(suya), suCasoHoy, {
      texto: d.texto,
      porCorreo: false,
      enLaApp: escribeEnLaApp(c),
    });
    await loPideAhi(c, persona, d.texto);
    return c.json({ respuesta: r.texto, caso: r.caso?.numero ?? caso.numero });
  });
}
misCasos('/agent/cases', personaDelPanel);
misCasos('/socio-flota/casos', personaDeFlota);

import { Hono, type Context } from 'hono';
import { z } from 'zod';
import {
  ESTADOS_EDITABLES,
  PLANTILLAS_CONTRATO,
  type DatosContratoZona,
  type EstadoContrato,
  type PlantillaContrato,
  errorCelularServidor,
  prohibidasEnContrato,
  textoContrato,
  zDocumento,
  zNombreCompleto,
} from '@tumbite/compartido';
import type { Env } from '../env';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import { limiteIntentos } from '../seguridad';
import { nuevoId, nuevoToken, sha256 } from '../cripto';
import { enviarCorreo } from '../correo';
import { pdfContrato, type DatosPdfContrato } from '../contratoPdf';

/**
 * C-CONTRATO-FIRMA (6 dic 2026, orden de Richard por Gerencia) — todos los países. Contratos de zona que
 * el Gerente de Zona firma en línea:
 *
 * - El equipo (panel, permisos de Configuración) crea el contrato desde una plantilla con sus datos y
 *   montos, lo edita mientras nadie lo haya firmado, copia su enlace, sube el escaneo firmado a mano,
 *   contrafirma y descarga los PDF. Nada firmado se edita ni se borra (también lo frena la base).
 * - El enlace es único y privado: 32 bytes al azar; en la base solo queda su huella sha256.
 * - Al firmar se guardan fecha y hora, dirección de internet, aparato y la huella sha256 del texto exacto
 *   que se mostró. Si después el texto no da esa huella, el contrato queda «alterado» y no se
 *   contrafirma.
 * - Al contrafirmar, las dos partes reciben por correo el enlace privado del PDF final.
 */
export const contratos = new Hono<{ Bindings: Env; Variables: Variables }>();

type Ctx = Context<{ Bindings: Env; Variables: Variables }>;

type FilaContrato = {
  id: string;
  zona_id: string;
  plantilla: PlantillaContrato;
  datos: string;
  texto_final: string;
  huella: string;
  estado: EstadoContrato;
  visto_en: string | null;
  firmado_en: string | null;
  firma_nombre: string | null;
  firma_cedula: string | null;
  firma_correo: string | null;
  firma_celular: string | null;
  firma_ip: string | null;
  firma_aparato: string | null;
  firma_empresa: string | null;
  firma_rif: string | null;
  firma_imagen: string | null;
  contrafirmado_en: string | null;
  contrafirma_por: string | null;
  contrafirma_nombre: string | null;
  pdf_firmado: string | null;
  escaneo_papel: string | null;
  creado_por: string | null;
  creado_en: string;
  actualizado_en: string;
};

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const MAX_FIRMA = 300 * 1024;
const MAX_ESCANEO = 10 * 1024 * 1024;
const FIRMADOS: readonly EstadoContrato[] = ['firmado', 'contrafirmado', 'alterado'];

const NO_EXISTE = 'Este enlace de contrato no existe o ya no está activo.';
const YA_FIRMADO = 'Este contrato ya está firmado. No se puede firmar otra vez.';
const FIRMADO_NO_SE_EDITA = 'Este contrato ya está firmado: no se puede editar ni borrar.';

// ---------------------------------------------------------------------------------------- datos

const entero = (max: number) => z.number().int().min(0).max(max);
const texto = (max: number) => z.string().trim().min(1).max(max);

/** Los datos editables de la plantilla de Gerente de Zona (los montos van en centavos). */
const esquemaDatos = z.object({
  idioma: z.enum(['es', 'en']),
  gerenteNombre: zNombreCompleto(),
  ciudad: texto(80),
  estado: texto(80),
  pais: texto(60),
  paisIso: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/, 'El país va con su código de dos letras, por ejemplo VE.')
    .transform((v) => v.toUpperCase()),
  moneda: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/, 'La moneda va con su código de tres letras, por ejemplo USD.')
    .transform((v) => v.toUpperCase()),
  aporteSemanal: entero(100_000_000).refine((n) => n > 0, 'Escribe el aporte semanal.'),
  aporteTotal: entero(1_000_000_000).refine((n) => n > 0, 'Escribe el total estimado del aporte.'),
  regalo: entero(1_000_000),
  regaloClientes: entero(1_000_000),
  regaloMotos: entero(1_000_000),
  regaloAutos: entero(1_000_000),
  pctSaldo: z.number().min(0).max(100),
  pctEquipo: z.number().min(0).max(100),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha va como AAAA-MM-DD.'),
  // Ganancias (orden de Richard, 6 dic): comisión por carrera y ejemplos ilustrativos en tabla.
  pctComision: z.number().min(0).max(100).optional().default(0),
  ciudadGrande: z.boolean().optional().default(false),
  ejemplos: z
    .array(
      z.object({
        nombre: z
          .string()
          .trim()
          .min(1, 'Ponle nombre al ejemplo.')
          .max(60)
          .refine((v) => !v.includes('|'), 'El nombre del ejemplo no lleva «|».'),
        motos: entero(1_000_000),
        recargaMoto: entero(100_000_000),
        autos: entero(1_000_000),
        recargaAuto: entero(100_000_000),
        carreras: entero(1_000),
      }),
    )
    .max(2, 'Van hasta dos ejemplos.')
    .optional()
    .default([]),
  // C-CONTRATO-TRASPASO: segunda ciudad (opcional) y derechos de operación traspasables.
  ciudad2: z.string().trim().max(80).optional().default(''),
  estado2: z.string().trim().max(80).optional().default(''),
  derechosTraspasables: z.boolean().optional().default(false),
});

const esquemaCrear = z.object({
  plantilla: z.enum(PLANTILLAS_CONTRATO),
  zonaId: z.string().trim().max(64).default(''),
  datos: esquemaDatos,
});

const esquemaEditar = z.object({
  zonaId: z.string().trim().max(64).default(''),
  datos: esquemaDatos,
});

/** Arma el texto final y revisa que no lleve palabras prohibidas (lo escrito en los datos incluido). */
async function armarTexto(plantilla: PlantillaContrato, datos: DatosContratoZona) {
  const textoFinal = textoContrato(plantilla, datos);
  const prohibidas = prohibidasEnContrato(textoFinal);
  if (prohibidas.length)
    throw new ErrorDatos(
      'El contrato lleva una palabra que no se usa en Divoox. Revisa el nombre, la ciudad y el país.',
      'datos',
      422,
    );
  if (datos.aporteTotal < datos.aporteSemanal)
    throw new ErrorDatos(
      'El total estimado no puede ser menor que el aporte de una semana.',
      'datos.aporteTotal',
      422,
    );
  return { textoFinal, huella: await sha256(textoFinal) };
}

async function zonaValida(db: D1Database, zonaId: string) {
  if (!zonaId) return;
  const z = await db.prepare('SELECT 1 AS si FROM zonas WHERE id = ?').bind(zonaId).first();
  if (!z) throw new ErrorDatos('Esa zona no existe.', 'zonaId', 422);
}

const sitio = (c: Ctx) => (c.env.SITIO_URL ?? new URL(c.req.url).origin).replace(/\/$/, '');

export const enlaceContrato = (origen: string, token: string, idioma: 'es' | 'en') =>
  `${origen}${idioma === 'es' ? '/es' : ''}/contract/${token}`;

const datosDe = (f: FilaContrato) => JSON.parse(f.datos) as DatosContratoZona;

/** ¿El texto guardado sigue dando la huella con la que se creó (y se firmó)? */
const integro = async (f: Pick<FilaContrato, 'texto_final' | 'huella'>) =>
  (await sha256(f.texto_final)) === f.huella;

async function porToken(db: D1Database, token: string): Promise<FilaContrato> {
  if (!TOKEN.test(token)) throw new ErrorDatos(NO_EXISTE, undefined, 404);
  const f = await db
    .prepare('SELECT * FROM contratos WHERE token_hash = ?')
    .bind(await sha256(token))
    .first<FilaContrato>();
  if (!f) throw new ErrorDatos(NO_EXISTE, undefined, 404);
  return f;
}

async function porId(db: D1Database, id: string): Promise<FilaContrato> {
  const f = await db.prepare('SELECT * FROM contratos WHERE id = ?').bind(id).first<FilaContrato>();
  if (!f) throw new ErrorDatos('Ese contrato no existe.', undefined, 404);
  return f;
}

// -------------------------------------------------------------------------------------------- PDF

async function bytesDe(env: Env, clave: string | null): Promise<Uint8Array | null> {
  if (!clave || !env.BUCKET) return null;
  const obj = await env.BUCKET.get(clave);
  return obj ? new Uint8Array(await obj.arrayBuffer()) : null;
}

async function datosPdf(env: Env, f: FilaContrato): Promise<DatosPdfContrato> {
  const d = datosDe(f);
  return {
    idioma: d.idioma,
    texto: f.texto_final,
    huella: f.huella,
    gerenteNombre: d.gerenteNombre,
    firma: f.firmado_en
      ? {
          nombre: f.firma_nombre ?? '',
          cedula: f.firma_cedula ?? '',
          correo: f.firma_correo ?? '',
          celular: f.firma_celular ?? '',
          fecha: f.firmado_en,
          ip: f.firma_ip ?? '',
          aparato: f.firma_aparato ?? '',
          empresa: f.firma_empresa ?? '',
          rif: f.firma_rif ?? '',
          imagen: await bytesDe(env, f.firma_imagen),
        }
      : null,
    contrafirma: f.contrafirmado_en
      ? { nombre: f.contrafirma_nombre ?? '', fecha: f.contrafirmado_en }
      : null,
  };
}

/** Hace el PDF firmado, lo guarda en el almacén y deja su clave en la fila. */
async function guardarPdfFirmado(env: Env, db: D1Database, f: FilaContrato): Promise<Uint8Array> {
  const pdf = await pdfContrato(await datosPdf(env, f), 'firmado');
  if (env.BUCKET) {
    const clave = `contratos/${f.id}/firmado-${nuevoId()}.pdf`;
    await env.BUCKET.put(clave, pdf, { httpMetadata: { contentType: 'application/pdf' } });
    await db
      .prepare(
        "UPDATE contratos SET pdf_firmado = ?, actualizado_en = datetime('now') WHERE id = ?",
      )
      .bind(clave, f.id)
      .run();
    if (f.pdf_firmado) await env.BUCKET.delete(f.pdf_firmado).catch(() => undefined);
  }
  return pdf;
}

const nombreArchivo = (f: FilaContrato, tipo: 'firmado' | 'a-mano') => {
  const d = datosDe(f);
  const base =
    `${d.idioma === 'en' ? 'zone-manager-agreement' : 'contrato-gerente-de-zona'}-${d.ciudad}`
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  return `${base}${tipo === 'a-mano' ? (d.idioma === 'en' ? '-print-and-sign' : '-para-firmar-a-mano') : d.idioma === 'en' ? '-signed' : '-firmado'}.pdf`;
};

function responderPdf(c: Ctx, pdf: Uint8Array, nombre: string) {
  return c.body(pdf as unknown as ArrayBuffer, 200, {
    'content-type': 'application/pdf',
    'content-disposition': `attachment; filename="${nombre}"`,
    'cache-control': 'private, no-store',
    'x-robots-tag': 'noindex, nofollow',
  });
}

async function pdfFirmadoDe(c: Ctx, f: FilaContrato) {
  if (!FIRMADOS.includes(f.estado))
    throw new ErrorDatos('Este contrato todavía no está firmado.', undefined, 409);
  if (!(await integro(f)))
    throw new ErrorDatos(
      'El texto guardado de este contrato no coincide con su huella: no se entrega el PDF.',
      undefined,
      409,
    );
  const guardado = await bytesDe(c.env, f.pdf_firmado);
  const pdf = guardado ?? (await guardarPdfFirmado(c.env, base(c), f));
  return responderPdf(c, pdf, nombreArchivo(f, 'firmado'));
}

async function pdfAManoDe(c: Ctx, f: FilaContrato) {
  const pdf = await pdfContrato(await datosPdf(c.env, { ...f, firmado_en: null }), 'a-mano');
  return responderPdf(c, pdf, nombreArchivo(f, 'a-mano'));
}

// --------------------------------------------------------------------------------- página pública

const vistaPublica = (f: FilaContrato) => {
  const d = datosDe(f);
  return {
    estado: f.estado === 'alterado' ? 'firmado' : f.estado,
    plantilla: f.plantilla,
    idioma: d.idioma,
    gerenteNombre: d.gerenteNombre,
    paisIso: d.paisIso,
    texto: f.texto_final,
    huella: f.huella,
    firmadoEn: f.firmado_en,
    firmaNombre: f.firma_nombre,
    contrafirmadoEn: f.contrafirmado_en,
  };
};

const sinCache = (c: Ctx) => {
  c.header('cache-control', 'private, no-store');
  c.header('x-robots-tag', 'noindex, nofollow');
};

const limiteLeer = limiteIntentos(40, 60_000);
const limiteFirmar = limiteIntentos(8, 60_000);

contratos.get('/contratos/descarga/:token', limiteLeer, async (c) => {
  const token = c.req.param('token');
  if (!TOKEN.test(token)) throw new ErrorDatos(NO_EXISTE, undefined, 404);
  const db = base(c);
  const f = await db
    .prepare('SELECT * FROM contratos WHERE descarga_hash = ?')
    .bind(await sha256(token))
    .first<FilaContrato>();
  if (!f) throw new ErrorDatos(NO_EXISTE, undefined, 404);
  return pdfFirmadoDe(c, f);
});

contratos.get('/contratos/:token', limiteLeer, async (c) => {
  const db = base(c);
  const f = await porToken(db, c.req.param('token'));
  sinCache(c);
  // La primera vez que se abre queda «visto» (una sola escritura: las siguientes no cambian nada).
  if (f.estado === 'enviado') {
    await db
      .prepare(
        "UPDATE contratos SET estado = 'visto', visto_en = datetime('now') WHERE id = ? AND estado = 'enviado'",
      )
      .bind(f.id)
      .run();
    f.estado = 'visto';
  }
  return c.json({ contrato: vistaPublica(f) });
});

contratos.get('/contratos/:token/pdf', limiteLeer, async (c) =>
  pdfFirmadoDe(c, await porToken(base(c), c.req.param('token'))),
);

contratos.get('/contratos/:token/pdf-a-mano', limiteLeer, async (c) =>
  pdfAManoDe(c, await porToken(base(c), c.req.param('token'))),
);

/** La firma dibujada llega como imagen PNG (data URL o base64). */
function leerFirma(dato: string): Uint8Array {
  const b64 = dato.replace(/^data:image\/png;base64,/, '');
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
  } catch {
    throw new ErrorDatos('Dibuja tu firma en el recuadro antes de firmar.', 'firma');
  }
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 200 || !png.every((b, i) => bytes.at(i) === b))
    throw new ErrorDatos('Dibuja tu firma en el recuadro antes de firmar.', 'firma');
  if (bytes.length > MAX_FIRMA)
    throw new ErrorDatos(
      'La imagen de la firma es demasiado grande. Bórrala y dibújala de nuevo.',
      'firma',
      413,
    );
  return bytes;
}

contratos.post('/contratos/:token/firmar', limiteFirmar, async (c) => {
  const db = base(c);
  const f = await porToken(db, c.req.param('token'));
  if (!ESTADOS_EDITABLES.includes(f.estado))
    throw new ErrorDatos(YA_FIRMADO, undefined, 409, 'ya_firmado');
  const d = datosDe(f);
  const idioma = c.req.header('x-idioma') === 'en' ? 'en' : 'es';
  const cuerpo = await leerCuerpo(
    c,
    z.object({
      nombre: zNombreCompleto(idioma),
      cedula: zDocumento(d.paisIso, idioma),
      correo: z
        .string()
        .trim()
        .toLowerCase()
        .pipe(z.email({ error: 'Escribe un correo válido.' })),
      celular: z.string().trim().min(1, 'Escribe tu número de celular.').max(30),
      // Opcionales: la empresa que el Gerente designa para firmar con él (cláusula de las partes).
      empresa: z.string().trim().max(160).optional().default(''),
      rif: z.string().trim().max(40).optional().default(''),
      acepta: z.literal(true, { error: 'Marca «Leí y acepto» para firmar.' }),
      huella: z.string().regex(/^[0-9a-f]{64}$/, 'Recarga la página y vuelve a firmar.'),
      firma: z.string().min(1, 'Dibuja tu firma en el recuadro antes de firmar.').max(500_000),
    }),
  );
  const malCelular = errorCelularServidor(cuerpo.celular, d.paisIso, idioma);
  if (cuerpo.empresa && !cuerpo.rif) throw new ErrorDatos('Escribe el RIF de la empresa.', 'rif');
  if (malCelular) throw new ErrorDatos(malCelular, 'celular');
  // Lo que se firma es exactamente lo que se mostró: la huella que vio la persona tiene que ser la
  // guardada, y el texto guardado tiene que seguir dando esa huella.
  if (cuerpo.huella !== f.huella || !(await integro(f)))
    throw new ErrorDatos(
      'El texto del contrato cambió. Recarga la página para leer la versión vigente antes de firmar.',
      undefined,
      409,
      'texto_cambio',
    );
  const imagen = leerFirma(cuerpo.firma);
  if (!c.env.BUCKET)
    throw new ErrorDatos(
      'No pudimos guardar la firma. Intenta de nuevo en unos minutos.',
      undefined,
      503,
    );
  const clave = `contratos/${f.id}/firma-${nuevoId()}.png`;
  await c.env.BUCKET.put(clave, imagen, { httpMetadata: { contentType: 'image/png' } });
  const ip = c.req.header('cf-connecting-ip') ?? '';
  const aparato = (c.req.header('user-agent') ?? '').slice(0, 300);
  const r = await db
    .prepare(
      `UPDATE contratos SET estado = 'firmado', firmado_en = datetime('now'), firma_nombre = ?,
         firma_cedula = ?, firma_correo = ?, firma_celular = ?, firma_ip = ?, firma_aparato = ?,
         firma_imagen = ?, firma_empresa = ?, firma_rif = ?, visto_en = COALESCE(visto_en, datetime('now')), actualizado_en = datetime('now')
       WHERE id = ? AND estado IN ('enviado', 'visto') AND huella = ?`,
    )
    .bind(
      cuerpo.nombre,
      cuerpo.cedula,
      cuerpo.correo,
      cuerpo.celular.replace(/[^\d+]/g, ''),
      ip,
      aparato,
      clave,
      cuerpo.empresa || null,
      cuerpo.rif.toUpperCase() || null,
      f.id,
      cuerpo.huella,
    )
    .run();
  if (!r.meta.changes) {
    // Otra pestaña firmó primero (o el contrato cambió): nada de esta firma queda guardado.
    await c.env.BUCKET.delete(clave).catch(() => undefined);
    throw new ErrorDatos(YA_FIRMADO, undefined, 409, 'ya_firmado');
  }
  const firmado = await porId(db, f.id);
  // El PDF firmado se guarda ya; si fallara, la descarga lo vuelve a hacer (nada se pierde).
  await guardarPdfFirmado(c.env, db, firmado).catch((e: unknown) =>
    console.error(
      'contratos: el PDF firmado no se guardó al firmar; se hará al descargar',
      String(e),
    ),
  );
  sinCache(c);
  return c.json({ contrato: vistaPublica(firmado) });
});

// ------------------------------------------------------------------------------- panel del equipo

const resumenAdmin = async (f: FilaContrato & { zona_nombre?: string | null }) => {
  const d = datosDe(f);
  return {
    id: f.id,
    plantilla: f.plantilla,
    zonaId: f.zona_id,
    zonaNombre: f.zona_nombre ?? null,
    estado: f.estado,
    idioma: d.idioma,
    gerenteNombre: d.gerenteNombre,
    ciudad: d.ciudad,
    vistoEn: f.visto_en,
    firmadoEn: f.firmado_en,
    contrafirmadoEn: f.contrafirmado_en,
    escaneo: Boolean(f.escaneo_papel),
    integro: await integro(f),
    creadoEn: f.creado_en,
  };
};

const detalleAdmin = async (f: FilaContrato) => ({
  ...(await resumenAdmin(f)),
  datos: datosDe(f),
  texto: f.texto_final,
  huella: f.huella,
  firma: f.firmado_en
    ? {
        nombre: f.firma_nombre,
        cedula: f.firma_cedula,
        correo: f.firma_correo,
        celular: f.firma_celular,
        ip: f.firma_ip,
        aparato: f.firma_aparato,
        empresa: f.firma_empresa,
        rif: f.firma_rif,
        en: f.firmado_en,
      }
    : null,
  contrafirma: f.contrafirmado_en ? { nombre: f.contrafirma_nombre, en: f.contrafirmado_en } : null,
});

contratos.get('/admin/contratos', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const [lista, zonas] = await Promise.all([
    db
      .prepare(
        `SELECT c.*, z.nombre AS zona_nombre FROM contratos c LEFT JOIN zonas z ON z.id = c.zona_id
          ORDER BY c.creado_en DESC LIMIT 200`,
      )
      .all<FilaContrato & { zona_nombre: string | null }>(),
    db
      .prepare('SELECT id, nombre, pais FROM zonas ORDER BY activa DESC, nombre')
      .all<{ id: string; nombre: string; pais: string }>(),
  ]);
  return c.json({
    contratos: await Promise.all(lista.results.map(resumenAdmin)),
    zonas: zonas.results,
    plantillas: PLANTILLAS_CONTRATO,
  });
});

contratos.post('/admin/contratos', async (c) => {
  const yo = exigir(c, 'admin');
  const db = base(c);
  const d = await leerCuerpo(c, esquemaCrear);
  await zonaValida(db, d.zonaId);
  const { textoFinal, huella } = await armarTexto(d.plantilla, d.datos);
  const id = nuevoId();
  const token = nuevoToken();
  await db
    .prepare(
      `INSERT INTO contratos (id, zona_id, plantilla, datos, texto_final, huella, token_hash, creado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      d.zonaId,
      d.plantilla,
      JSON.stringify(d.datos),
      textoFinal,
      huella,
      await sha256(token),
      yo.id,
    )
    .run();
  return c.json(
    {
      contrato: await detalleAdmin(await porId(db, id)),
      enlace: enlaceContrato(sitio(c), token, d.datos.idioma),
    },
    201,
  );
});

contratos.get('/admin/contratos/:id', async (c) => {
  exigir(c, 'admin');
  return c.json({ contrato: await detalleAdmin(await porId(base(c), c.req.param('id'))) });
});

contratos.put('/admin/contratos/:id', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const f = await porId(db, c.req.param('id'));
  if (!ESTADOS_EDITABLES.includes(f.estado) || f.escaneo_papel)
    throw new ErrorDatos(FIRMADO_NO_SE_EDITA, undefined, 409);
  const d = await leerCuerpo(c, esquemaEditar);
  await zonaValida(db, d.zonaId);
  const { textoFinal, huella } = await armarTexto(f.plantilla, d.datos);
  const r = await db
    .prepare(
      `UPDATE contratos SET zona_id = ?, datos = ?, texto_final = ?, huella = ?, actualizado_en = datetime('now')
        WHERE id = ? AND estado IN ('enviado', 'visto') AND escaneo_papel IS NULL`,
    )
    .bind(d.zonaId, JSON.stringify(d.datos), textoFinal, huella, f.id)
    .run();
  if (!r.meta.changes) throw new ErrorDatos(FIRMADO_NO_SE_EDITA, undefined, 409);
  return c.json({ contrato: await detalleAdmin(await porId(db, f.id)) });
});

contratos.delete('/admin/contratos/:id', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const f = await porId(db, c.req.param('id'));
  if (!ESTADOS_EDITABLES.includes(f.estado) || f.escaneo_papel)
    throw new ErrorDatos(FIRMADO_NO_SE_EDITA, undefined, 409);
  const r = await db
    .prepare(
      "DELETE FROM contratos WHERE id = ? AND estado IN ('enviado', 'visto') AND escaneo_papel IS NULL",
    )
    .bind(f.id)
    .run();
  if (!r.meta.changes) throw new ErrorDatos(FIRMADO_NO_SE_EDITA, undefined, 409);
  return c.json({ ok: true });
});

/** Un enlace nuevo (el anterior deja de servir). El equipo lo usa para volver a copiarlo. */
contratos.post('/admin/contratos/:id/enlace', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const f = await porId(db, c.req.param('id'));
  const token = nuevoToken();
  await db
    .prepare("UPDATE contratos SET token_hash = ?, actualizado_en = datetime('now') WHERE id = ?")
    .bind(await sha256(token), f.id)
    .run();
  return c.json({ enlace: enlaceContrato(sitio(c), token, datosDe(f).idioma) });
});

const TIPOS_ESCANEO = new Map([
  ['application/pdf', 'pdf'],
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
]);

contratos.post('/admin/contratos/:id/escaneo', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const f = await porId(db, c.req.param('id'));
  const tipo = (c.req.header('content-type') ?? '').split(';')[0]?.trim() ?? '';
  const ext = TIPOS_ESCANEO.get(tipo);
  if (!ext) throw new ErrorDatos('Sube el escaneo en PDF, JPG o PNG.', undefined, 415);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.length < 100)
    throw new ErrorDatos('El archivo del escaneo está vacío.', undefined, 422);
  if (bytes.length > MAX_ESCANEO)
    throw new ErrorDatos(
      'El escaneo pesa más de 10 MB. Súbelo con menos resolución.',
      undefined,
      413,
    );
  if (!c.env.BUCKET)
    throw new ErrorDatos(
      'No pudimos guardar el escaneo. Intenta de nuevo en unos minutos.',
      undefined,
      503,
    );
  const clave = `contratos/${f.id}/escaneo-${nuevoId()}.${ext}`;
  await c.env.BUCKET.put(clave, bytes, { httpMetadata: { contentType: tipo } });
  await db
    .prepare(
      "UPDATE contratos SET escaneo_papel = ?, actualizado_en = datetime('now') WHERE id = ?",
    )
    .bind(clave, f.id)
    .run();
  if (f.escaneo_papel) await c.env.BUCKET.delete(f.escaneo_papel).catch(() => undefined);
  return c.json({ contrato: await detalleAdmin(await porId(db, f.id)) });
});

contratos.get('/admin/contratos/:id/escaneo', async (c) => {
  exigir(c, 'admin');
  const f = await porId(base(c), c.req.param('id'));
  const obj = f.escaneo_papel && c.env.BUCKET ? await c.env.BUCKET.get(f.escaneo_papel) : null;
  if (!obj) throw new ErrorDatos('Este contrato no tiene escaneo.', undefined, 404);
  return c.body(await obj.arrayBuffer(), 200, {
    'content-type': obj.httpMetadata?.contentType ?? 'application/octet-stream',
    'content-disposition': `attachment; filename="${f.escaneo_papel?.split('/').pop() ?? 'escaneo'}"`,
    'cache-control': 'private, no-store',
  });
});

const CORREO_FINAL = {
  es: {
    asunto: 'Tu contrato de Gerente de Zona de Divoox, firmado por las dos partes',
    texto: (nombre: string, enlace: string) =>
      `Hola, ${nombre}.

El contrato de Gerente de Zona de Divoox ya está firmado por las dos partes. Aquí tienes el PDF final, con las dos firmas y la huella que comprueba que el texto no cambió:

${enlace}

Guarda este correo: el enlace es privado y es solo para las partes del contrato.`,
  },
  en: {
    asunto: 'Your Divoox Zone Manager agreement, signed by both parties',
    texto: (nombre: string, enlace: string) =>
      `Hello, ${nombre}.

The Divoox Zone Manager agreement is now signed by both parties. Here is the final PDF, with both signatures and the fingerprint that proves the text did not change:

${enlace}

Keep this email: the link is private and only for the parties to the agreement.`,
  },
} as const;

contratos.post('/admin/contratos/:id/contrafirmar', async (c) => {
  const yo = exigir(c, 'admin');
  const db = base(c);
  const f = await porId(db, c.req.param('id'));
  if (f.estado === 'contrafirmado')
    throw new ErrorDatos('Este contrato ya está contrafirmado.', undefined, 409);
  if (f.estado === 'alterado')
    throw new ErrorDatos(
      'Este contrato está marcado como alterado: no se puede contrafirmar.',
      undefined,
      409,
      'alterado',
    );
  if (f.estado !== 'firmado')
    throw new ErrorDatos('El Gerente de Zona todavía no firmó este contrato.', undefined, 409);
  if (!(await integro(f))) {
    // El texto guardado ya no da la huella firmada: queda a la vista como «alterado» y no sigue.
    await db
      .prepare(
        "UPDATE contratos SET estado = 'alterado', actualizado_en = datetime('now') WHERE id = ? AND estado = 'firmado'",
      )
      .bind(f.id)
      .run();
    throw new ErrorDatos(
      'El texto guardado de este contrato no coincide con la huella firmada. Quedó marcado como alterado y no se puede contrafirmar.',
      undefined,
      409,
      'alterado',
    );
  }
  const descarga = nuevoToken();
  const r = await db
    .prepare(
      `UPDATE contratos SET estado = 'contrafirmado', contrafirmado_en = datetime('now'), contrafirma_por = ?,
         contrafirma_nombre = ?, descarga_hash = ?, actualizado_en = datetime('now')
       WHERE id = ? AND estado = 'firmado'`,
    )
    .bind(yo.id, yo.nombre, await sha256(descarga), f.id)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('Este contrato ya está contrafirmado.', undefined, 409);
  const final = await porId(db, f.id);
  await guardarPdfFirmado(c.env, db, final);
  const d = datosDe(final);
  const enlace = `${sitio(c)}/datos/contratos/descarga/${descarga}`;
  const t = CORREO_FINAL[d.idioma];
  const destinos = [
    { para: final.firma_correo ?? '', nombre: final.firma_nombre ?? d.gerenteNombre },
    { para: yo.correo, nombre: yo.nombre },
  ].filter((x) => x.para);
  const correos = await Promise.all(
    destinos.map(async (x) => {
      const res = await enviarCorreo(c.env, {
        de: 'soporte',
        para: x.para,
        asunto: t.asunto,
        texto: t.texto(x.nombre, enlace),
        idioma: d.idioma,
      });
      if (!res.ok) console.error('contratos: el correo del PDF final no salió', x.para, res.motivo);
      return { para: x.para, ok: res.ok, motivo: res.ok ? null : res.motivo };
    }),
  );
  return c.json({ contrato: await detalleAdmin(await porId(db, f.id)), correos });
});

contratos.get('/admin/contratos/:id/pdf', async (c) => {
  exigir(c, 'admin');
  return pdfFirmadoDe(c, await porId(base(c), c.req.param('id')));
});

contratos.get('/admin/contratos/:id/pdf-a-mano', async (c) => {
  exigir(c, 'admin');
  return pdfAManoDe(c, await porId(base(c), c.req.param('id')));
});

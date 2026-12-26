import { cumpleSeguro } from '../seguroUnico';
import { correoSinErrata, ERRATA_CORREO } from '@tumbite/compartido';
import { Hono } from 'hono';
import type { Context } from 'hono';
import { z } from 'zod';
import {
  VERSION_TERMINOS,
  edadEnAnios,
  mensajeTelefono,
  idiomaDeCiudad,
  perfilPasajeros,
  zAnioVehiculo,
  zNombreCompleto,
} from '@tumbite/compartido';
import { accesoDe, dentroDelAlcance } from '../accesoInterno';
import { barraActivacion } from '../activacion';
import { asignarCiudadElegida } from '../ciudadConductor';
import { zonaRecibeConductores } from '../zonaRecibeConductores';
import { hashClave, nuevoId, nuevoToken } from '../cripto';
import { TelefonoInvalido, telefonoParaGuardar } from '../cuentaPais';
import { sentenciaTerminosPapel } from '../cuentaUnica';
import { edadMinimaDe, edadesConfiguradas } from '../edadYDocumento';
import type { Env } from '../env';
import { TELEFONO_DIEZ } from '../esquema';
import { guardarFoto } from '../fotoLimpia';
import { luzDeBarra } from '../kycSimple';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos } from '../validar';
import { celularEnPalabras } from '../whatsappFalta';
import { ALTA_REPARTIDOR } from '../zonaConductor';
import { politicaPlazo } from '../plazoPapeles';
import { topesSaldoDe } from '../saldoConductores';
import { DOMINIO_CORREO_ALTA } from '../recuperarCodigo';
import { MAX_FOTO_BYTES, tipoReal } from './fotos';
import { decidirKyc } from './kyc';
import { conPlacaDelPais, decidirVehiculo, exigirPlaca } from './servicios';

/**
 * C-ALTA-EQUIPO (29 nov 2026, prioridad uno de Richard: la prueba piloto) — todos los países.
 *
 * «Registrar conductor» desde el panel: el equipo (Richard o un Gerente de Zona, solo en las ciudades
 * de su alcance) crea la cuenta del conductor con lo que la persona le mandó por WhatsApp (cédula,
 * cara, la moto y sus fotos) y la deja aprobada en una sola operación. Al conductor no le toca ningún
 * formulario: le llega un WhatsApp y entra con su celular y un código.
 *
 * Qué hace, en orden, y por qué así:
 *  1. TODO se comprueba ANTES de escribir (alcance, celular repetido, consentimiento, edad del país,
 *     placa, fotos y su tipo): un alta rechazada no deja cuentas a medias.
 *  2. La cuenta nace con la marca `alta_equipo_por` (quién la registró). Esa marca es la que deja que
 *     el código para entrar llegue a su celular aunque nunca lo haya confirmado.
 *  3. Las fotos van a las MISMAS claves y tablas que usa Driver (`verificacion_fotos`, `kyc`,
 *     `vehiculo_documentos`): el equipo las ve en la ficha de siempre.
 *  4. La identidad y el vehículo se aprueban con las MISMAS piezas que los botones de Verificaciones
 *     (`decidirKyc`, `decidirVehiculo`): mismas reglas, mismo disparador de la base, mismo regalo y
 *     mismo aviso «Tu cuenta fue activada».
 *
 * Qué NO tocar: la comprobación previa (sin ella quedan cuentas a medias), el 409 del celular repetido
 * (dos cuentas de la misma persona rompen el saldo y el reparto) y el consentimiento obligatorio.
 */
export const altaEquipo = new Hono<{ Bindings: Env; Variables: Variables }>();

/** El correo de una cuenta sin correo: nunca recibe nada (`.invalid`) y se puede escribir. */
export { DOMINIO_CORREO_ALTA };
export const correoDeCelular = (canonico: string) =>
  `${canonico.replace(/\D/g, '')}@${DOMINIO_CORREO_ALTA}`;

/**
 * El texto que manda el equipo desde SU WhatsApp (botón del panel) mientras la plantilla espera a Meta
 * o si no llegó. Dice con qué entrar hoy, con la app de la tienda tal como está.
 */
export function textoAvisoAltaEquipo(nombre: string, celular: string, idioma: 'es' | 'en') {
  const primero = nombre.trim().split(/\s+/)[0] ?? nombre;
  return idioma === 'en'
    ? `Hi ${primero} 👋 You are now on Divoox Driver and your account is active.\n\n1. Install Divoox Driver from Google Play.\n2. Tap «Sign in with my phone» (or «Forgot your password?») and enter ${celular}.\n3. Type the code we send you on WhatsApp. If you went through «Forgot your password?», create your password and the screen shows you what to type to sign in.\n\nThen swipe to go online.`
    : `Hola ${primero} 👋 Ya estás en Divoox Driver y tu cuenta está activa.\n\n1. Instala Divoox Driver desde Google Play.\n2. Toca «Entrar con mi celular» (o «¿Olvidaste tu contraseña?») y escribe ${celular}.\n3. Escribe el código que te llega por WhatsApp. Si entraste por «¿Olvidaste tu contraseña?», crea tu contraseña y la pantalla te dice qué escribir para entrar.\n\nDespués desliza para conectarte.`;
}

/**
 * C-REGISTRO-GERENTE: lo que el Gerente le manda a quien acaba de registrar. Su cuenta queda en
 * revisión del equipo de Divoox: nunca se le dice «activa» antes de tiempo.
 */
export function textoAvisoRegistroGerente(nombre: string, celular: string, idioma: 'es' | 'en') {
  const primero = nombre.trim().split(/\s+/)[0] ?? nombre;
  return idioma === 'en'
    ? `Hi ${primero} 👋 You are now registered on Divoox Driver and you are on my team.\n\n1. Install Divoox Driver from Google Play.\n2. Tap «Sign in with my phone» and enter ${celular}.\n3. Type the code we send you on WhatsApp.\n\nThe Divoox team reviews your details and lets you know on WhatsApp as soon as your account is active. Then swipe to go online.`
    : `Hola ${primero} 👋 Ya quedaste registrado en Divoox Driver y estás en mi equipo.\n\n1. Instala Divoox Driver desde Google Play.\n2. Toca «Entrar con mi celular» y escribe ${celular}.\n3. Escribe el código que te llega por WhatsApp.\n\nEl equipo de Divoox revisa tus datos y te avisa por WhatsApp apenas tu cuenta quede activa. Después desliza para conectarte.`;
}

const FOTOS_OBLIGATORIAS = ['doc_frente', 'cara', 'moto_frente', 'moto_placa', 'registro'] as const;
const FOTOS_OPCIONALES = ['doc_reverso', 'seguro'] as const;
type CampoFoto = (typeof FOTOS_OBLIGATORIAS)[number] | (typeof FOTOS_OPCIONALES)[number];

/**
 * C-CIUDAD-PILOTO: en una ciudad en modo piloto de un país con plazo de papeles, el título es un papel
 * más del plazo (la moto se aprueba con la cédula, la cara, sus fotos y su placa). La misma condición
 * del disparador `vehiculos_aprobar_exige_documentos` y de `papelesParaAprobar`.
 */
export async function tituloOpcionalEn(db: D1Database, zonaId: string, pais: string) {
  const piloto = await db
    .prepare('SELECT 1 FROM ciudades_piloto WHERE zona_id = ?')
    .bind(zonaId)
    .first();
  return Boolean(piloto) && (await politicaPlazo(db, pais)).dias > 0;
}
const NOMBRE_FOTO: Record<CampoFoto, string> = {
  doc_frente: 'la cédula (frente)',
  doc_reverso: 'la cédula (reverso)',
  cara: 'la cara',
  moto_frente: 'la moto de frente',
  moto_placa: 'la placa de la moto',
  registro: 'el título o carnet de circulación',
  seguro: 'el seguro',
};

const esquemaAlta = z.object({
  nombre: zNombreCompleto('es'),
  telefono: z.string().trim().min(7, { error: 'Escribe el celular.' }).max(20),
  zonaId: z.string().trim().min(2, { error: 'Elige la ciudad.' }).max(40),
  fechaNacimiento: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Escribe la fecha de nacimiento.' }),
  cedula: z
    .string()
    .trim()
    .transform((v) => v.replace(/[^0-9A-Za-z]/g, '').toUpperCase())
    .pipe(z.string().min(5, { error: 'Escribe el número de cédula.' }).max(20)),
  correo: z
    .string()
    .trim()
    .toLowerCase()
    .max(120)
    .optional()
    .transform((v) => v || undefined)
    .pipe(z.email({ error: 'Ese correo no es válido.' }).optional())
    .refine(correoSinErrata, ERRATA_CORREO),
  marca: z.string().trim().min(2, { error: 'Escribe la marca de la moto.' }).max(40),
  modelo: z.string().trim().max(40).default(''),
  color: z.string().trim().min(3, { error: 'Escribe el color de la moto.' }).max(30),
  anio: z.coerce.number().pipe(zAnioVehiculo('es')),
  placa: z
    .string()
    .trim()
    .transform((v) => v.replace(/[^0-9A-Za-z]/g, '').toUpperCase())
    .pipe(z.string().min(5, { error: 'Escribe la placa de la moto.' }).max(10)),
  placaEstado: z.string().trim().toUpperCase().max(3).default(''),
  idioma: z.enum(['es', 'en']).default('es'),
  consentimiento: z.literal('si', {
    error:
      'Marca la casilla: la persona tiene que haber aceptado que la registremos y recibir mensajes de Divoox por WhatsApp.',
  }),
});

type FotoLista = { bytes: Uint8Array; tipo: string; ext: string };

async function leerFoto(v: unknown, campo: CampoFoto): Promise<FotoLista | null> {
  if (!v || typeof v === 'string' || typeof (v as Blob).arrayBuffer !== 'function') return null;
  const bytes = new Uint8Array(await (v as Blob).arrayBuffer());
  if (!bytes.byteLength) return null;
  if (bytes.byteLength > MAX_FOTO_BYTES)
    // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
    throw new ErrorDatos(`La foto de ${NOMBRE_FOTO[campo]} pesa más de 3 MB.`, campo, 413);
  const tipo = tipoReal(bytes);
  if (!tipo)
    // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
    throw new ErrorDatos(`La foto de ${NOMBRE_FOTO[campo]} no es JPG, PNG ni WebP.`, campo, 415);
  const ext = tipo === 'image/png' ? 'png' : tipo === 'image/webp' ? 'webp' : 'jpg';
  return { bytes, tipo, ext };
}

/** La cuenta de cliente o de conductor que ya tiene ese celular (la persona no se repite). */
export async function cuentaConCelular(db: D1Database, canonico: string) {
  return db
    .prepare(
      `SELECT id, nombre, rol FROM usuarios WHERE telefono_canonico = ?1 AND rol IN ('cliente', 'repartidor')
       UNION ALL
       SELECT id, nombre, rol FROM usuarios WHERE ${TELEFONO_DIEZ} = substr(?1, -10)
         AND telefono_canonico IS NULL AND telefono IS NOT NULL AND telefono != ''
         AND rol IN ('cliente', 'repartidor')
       LIMIT 1`,
    )
    .bind(canonico)
    .first<{ id: string; nombre: string; rol: string }>();
}

type CtxAlta = Context<{ Bindings: Env; Variables: Variables }>;

/**
 * C-REGISTRO-GERENTE (7 dic 2026, Richard: «el panel que le vamos a entregar al Gerente de Zona… la
 * opción de hacer el KYC») — todos los países. La MISMA alta sirve a dos puertas: el equipo interno
 * (`/admin/kyc/alta-conductor`, con su alcance) y el Gerente de Zona desde su panel
 * (`/agent/drivers/register`, solo en SU zona). Quién registra queda en `alta_equipo_por` y en la
 * auditoría; las reglas (celular repetido, edad, placa, fotos, consentimiento) son las mismas.
 */
export async function altaConductor(
  c: CtxAlta,
  admin: { id: string },
  enAlcance: (zona: { id: string; pais: string }) => boolean,
  /**
   * `true`: el equipo interno registra Y aprueba (identidad y moto) en la misma operación.
   * `false` (el Gerente de Zona): todo queda enviado y EN REVISIÓN para el equipo de Divoox, porque la
   * base solo deja aprobar una identidad a una persona del equipo (disparador
   * `cumplimientos_identidad_exige_kyc`, Fase 2). El Gerente verifica en persona; Divoox aprueba.
   */
  aprobar = true,
) {
  if (!c.env.BUCKET)
    throw new ErrorDatos(
      'El almacén de fotos no está disponible en este momento. Intenta en un rato.',
      undefined,
      503,
    );
  const db = base(c);
  let forma: Record<string, unknown>;
  try {
    forma = (await c.req.parseBody()) as Record<string, unknown>;
  } catch {
    throw new ErrorDatos('No llegaron los datos del conductor.', undefined, 400);
  }
  const textos = Object.fromEntries(Object.entries(forma).filter(([, v]) => typeof v === 'string'));
  const p = esquemaAlta.safeParse(textos);
  if (!p.success) {
    const e = p.error.issues[0];
    throw new ErrorDatos(e?.message ?? 'Revisa los datos.', String(e?.path[0] ?? ''), 422);
  }
  const d = p.data;
  // 1. La ciudad, y que sea del alcance de quien registra (un Gerente de Zona, solo las suyas).
  const zona = await db
    .prepare('SELECT id, pais, nombre, idioma FROM zonas WHERE id = ?')
    .bind(d.zonaId)
    .first<{ id: string; pais: string; nombre: string; idioma: string | null }>();
  if (!zona || !enAlcance(zona)) throw new ErrorDatos('No encontramos esa ciudad.', 'zonaId', 404);
  // C-ZONA-SIN-PANICO-SIN-CONDUCTORES: tampoco desde el panel entra un conductor a una zona que todavía
  // no recibe conductores. Se dice antes de escribir nada, sin hablar del contacto de pánico
  // (C-SIN-AVISO-PANICO-SIN-RESPONSABLE, 15 dic 2026).
  if (!(await zonaRecibeConductores(db, zona.id)))
    throw new ErrorDatos(
      'Esta ciudad todavía no recibe conductores. Escribe al equipo de Divoox para abrirla.',
      'zonaId',
      409,
      'zona_sin_conductores',
    );
  const pais = zona.pais.toUpperCase();
  // 2. El celular, con el país de la ciudad, y que nadie lo tenga ya.
  let tel: { telefono: string | null; canonico: string | null };
  try {
    tel = telefonoParaGuardar(d.telefono, pais);
  } catch (e) {
    if (e instanceof TelefonoInvalido)
      throw new ErrorDatos(mensajeTelefono(e.motivo, d.idioma), 'telefono', 422);
    throw e;
  }
  if (!tel.canonico) throw new ErrorDatos('Escribe el celular.', 'telefono', 422);
  const bloqueado = await db
    .prepare("SELECT 1 FROM bloqueos_identidad WHERE tipo = 'telefono' AND valor = ?")
    .bind(tel.canonico)
    .first();
  if (bloqueado)
    throw new ErrorDatos('Ese celular no puede abrir una cuenta en Divoox.', 'telefono', 403);
  const ya = await cuentaConCelular(db, tel.canonico);
  if (ya)
    return c.json(
      {
        error: `Ese celular ya tiene una cuenta (${ya.nombre}). Ábrela desde aquí en vez de crear otra.`,
        campo: 'telefono',
        codigo: 'telefono_con_cuenta',
        cuenta: { id: ya.id, nombre: ya.nombre, rol: ya.rol },
      },
      409,
    );
  const correo = d.correo ?? correoDeCelular(tel.canonico);
  if (d.correo) {
    const conCorreo = await db
      .prepare('SELECT id FROM usuarios WHERE correo = ? OR correo_canonico = ?')
      .bind(correo, correo)
      .first<{ id: string }>();
    if (conCorreo)
      throw new ErrorDatos(
        'Ese correo ya tiene una cuenta. Déjalo vacío o usa otro.',
        'correo',
        409,
      );
  }
  // 3. La edad del país para la moto (la misma tabla que usa la revisión de identidad).
  const edad = edadEnAnios(d.fechaNacimiento);
  const minima = edadMinimaDe(await edadesConfiguradas(db), {
    pais,
    servicio: 'moto',
    zonaId: zona.id,
    vehiculo: 'moto',
  });
  if (edad == null || edad > 99)
    throw new ErrorDatos('Revisa la fecha de nacimiento.', 'fechaNacimiento', 422);
  if (edad < minima)
    throw new ErrorDatos(
      `Esta persona tiene ${edad} años; para trabajar en moto en ${zona.nombre} hacen falta ${minima}.`,
      'fechaNacimiento',
      422,
    );
  // 4. La placa, con la regla de su país (en Venezuela la placa es nacional).
  const moto = conPlacaDelPais(
    { tipo: 'moto', placa: d.placa, placaEstado: d.placaEstado },
    { pais },
  );
  exigirPlaca(moto, pais, d.idioma);
  if (!perfilPasajeros(pais).placaNacional && !moto.placaEstado)
    throw new ErrorDatos('Elige el estado que emitió la placa.', 'placaEstado', 422);
  // 5. Las fotos: todas las obligatorias, cada una de su tipo (el título no, en una ciudad piloto).
  const sinTitulo = await tituloOpcionalEn(db, zona.id, pais);
  const fotos = new Map<CampoFoto, FotoLista>();
  for (const campo of [...FOTOS_OBLIGATORIAS, ...FOTOS_OPCIONALES]) {
    // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
    const f = await leerFoto(forma[campo], campo);
    if (f) fotos.set(campo, f);
    else if (
      (FOTOS_OBLIGATORIAS as readonly string[]).includes(campo) &&
      !(campo === 'registro' && sinTitulo)
    )
      // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
      throw new ErrorDatos(`Falta la foto de ${NOMBRE_FOTO[campo]}.`, campo, 422);
  }

  // C-ZONA-IDIOMA: la persona todavía no ha elegido idioma. `d.idioma` es el del panel de quien la
  // registra (sirve para los errores del formulario); a ella se le escribe en el de su ciudad.
  const suIdioma = idiomaDeCiudad(zona);

  // ───── Todo comprobado: se escribe ─────
  const id = nuevoId();
  await db.batch([
    db
      .prepare(
        `INSERT INTO usuarios (id, correo, nombre, telefono, fecha_nacimiento, rol, idioma, clave_hash,
           correo_canonico, telefono_canonico, zona_id, alta_equipo_por)
         VALUES (?, ?, ?, ?, ?, 'repartidor', ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        correo,
        d.nombre,
        tel.telefono,
        d.fechaNacimiento,
        suIdioma,
        await hashClave(nuevoToken()),
        correo,
        tel.canonico,
        zona.id,
        admin.id,
      ),
    // La persona aceptó (lo marca quien la registra): términos vigentes y los de conductor.
    db
      .prepare('INSERT OR IGNORE INTO terminos_aceptados (usuario_id, version) VALUES (?, ?)')
      .bind(id, VERSION_TERMINOS),
    sentenciaTerminosPapel(db, id, 'repartidor'),
    db.prepare(ALTA_REPARTIDOR).bind(id),
  ]);
  try {
    await asignarCiudadElegida(c.env, db, id, zona.id);
    // El plazo de papeles que nació con su ciudad queda como dado por el equipo (C-PLAZO-PAPELES).
    await db
      .prepare("UPDATE plazo_papeles SET origen = 'equipo' WHERE conductor_id = ?")
      .bind(id)
      .run();
    // Las fotos, en las mismas claves y tablas que Driver.
    const claves = new Map<CampoFoto, string>();
    for (const [campo, f] of fotos) {
      const fid = nuevoId();
      const clave =
        campo === 'doc_frente' || campo === 'doc_reverso' || campo === 'cara'
          ? `verificacion/${id}/${campo}-${fid}`
          : `vehiculos/${id}/VEH/${fid}.${f.ext}`;
      claves.set(campo, clave);
    }
    const vehiculoId = nuevoId();
    for (const [campo, clave] of claves) {
      const final = clave.replace('/VEH/', `/${vehiculoId}/`);
      claves.set(campo, final);
      const f = fotos.get(campo)!;
      await guardarFoto(c.env.BUCKET, final, f.bytes, f.tipo, {
        cacheControl: 'private, no-store',
        conservarOriginal: 'evidencia',
      });
    }
    const pasoKyc = (['doc_frente', 'doc_reverso', 'cara'] as const).filter((k) => claves.has(k));
    await db.batch([
      ...pasoKyc.map((paso) =>
        db
          .prepare(
            `INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, ia_color, ia_motivo, decision, decidido_por, decidido_en)
             VALUES (?, ?, ?, ?, ?, 'sin_ia', 'a_mano', ?, ?, CASE WHEN ? THEN datetime('now') END)`,
          )
          .bind(
            nuevoId(),
            id,
            paso,
            claves.get(paso),
            pais,
            aprobar ? 'aprobado' : '',
            aprobar ? admin.id : null,
            aprobar ? 1 : 0,
          ),
      ),
      db
        .prepare(
          `INSERT INTO kyc (usuario_id, estado, doc_tipo, doc_frente, doc_reverso, selfie, enviado_en, consentimiento_en)
           VALUES (?, 'pendiente', 'identificacion', ?, ?, ?, datetime('now'), datetime('now'))
           ON CONFLICT(usuario_id) DO UPDATE SET estado = 'pendiente', doc_tipo = 'identificacion',
             doc_frente = excluded.doc_frente, doc_reverso = excluded.doc_reverso, selfie = excluded.selfie,
             enviado_en = excluded.enviado_en, consentimiento_en = excluded.consentimiento_en`,
        )
        .bind(id, claves.get('doc_frente'), claves.get('doc_reverso') ?? null, claves.get('cara')),
      db
        .prepare(
          `INSERT INTO datos_documento (usuario_id, nombre, numero, nacimiento, estado, confirmado_por, confirmado_en)
           VALUES (?, ?, ?, ?, ?, ?, CASE WHEN ? THEN datetime('now') END)
           ON CONFLICT(usuario_id) DO UPDATE SET nombre = excluded.nombre, numero = excluded.numero,
             nacimiento = excluded.nacimiento, estado = excluded.estado, confirmado_por = excluded.confirmado_por,
             confirmado_en = excluded.confirmado_en, actualizado_en = datetime('now')`,
        )
        .bind(
          id,
          d.nombre,
          d.cedula,
          d.fechaNacimiento,
          aprobar ? 'confirmado' : 'propuesta',
          aprobar ? admin.id : null,
          aprobar ? 1 : 0,
        ),
      db
        .prepare(
          `INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, anio, color, placa, placa_estado, estado)
           VALUES (?, ?, 'moto', ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          vehiculoId,
          id,
          d.marca,
          d.modelo,
          d.anio,
          d.color,
          moto.placa,
          moto.placaEstado,
          // C-REGISTRO-GERENTE: lo del Gerente llega directo a la fila de revisión de Divoox.
          aprobar ? 'registrado' : 'en_revision',
        ),
      ...(
        [
          ['moto_frente', 'foto_frente'],
          ['moto_placa', 'foto_placa'],
          ['registro', 'registro'],
          ['seguro', 'seguro'],
        ] as const
      )
        .filter(([campo]) => claves.has(campo))
        .flatMap(([campo, tipo]) => {
          const documentoId = nuevoId();
          return [
            db
              .prepare(
                `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, revisado_por, revisado_en)
                 VALUES (?, ?, ?, ?, ?, ?, CASE WHEN ? THEN datetime('now') END)`,
              )
              .bind(
                documentoId,
                vehiculoId,
                tipo,
                claves.get(campo),
                aprobar ? 'aprobado' : 'pendiente',
                aprobar ? admin.id : null,
                aprobar ? 1 : 0,
              ),
            // C-SEGURO-UNICO: el seguro que el equipo deja aprobado cumple los dos requisitos.
            ...(aprobar && tipo === 'seguro'
              ? cumpleSeguro(db, {
                  conductorId: id,
                  vehiculoId,
                  estado: 'aprobado',
                  documentoId,
                  venceEn: null,
                  por: admin.id,
                })
              : []),
          ];
        }),
      db
        .prepare(
          'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
        )
        .bind(
          admin.id,
          'conductor.alta_equipo',
          `usuario:${id}`,
          'null',
          JSON.stringify({
            zona: zona.id,
            vehiculo: vehiculoId,
            fotos: [...claves.keys()],
            ...(sinTitulo && !claves.has('registro') ? { ciudadPiloto: true } : {}),
            consentimiento: 'whatsapp_y_registro',
            ...(aprobar ? {} : { porGerente: true, enRevision: true }),
            correoPropio: Boolean(d.correo),
          }),
        ),
    ]);
    // 6. Las mismas piezas que los botones de Verificaciones (identidad, luego la moto).
    let v: Awaited<ReturnType<typeof decidirVehiculo>> | { estado: 'pendiente' } = {
      estado: 'pendiente',
    };
    if (aprobar) {
      await decidirKyc(c.env, db, admin.id, id, { estado: 'aprobado', motivo: '' });
      v = await decidirVehiculo(c.env, db, admin.id, vehiculoId, {
        estado: 'aprobado',
        motivo: '',
      });
    }
    const luz = luzDeBarra(await barraActivacion(db, id, c.env));
    // El WhatsApp de bienvenida sale solo al quedar activa (avisarSiQuedoActivo). Aquí solo se lee si salió.
    const salio = await db
      .prepare(
        `SELECT estado FROM rezagados_mensajes WHERE usuario_id = ? AND paso = 'activado' AND canal = 'whatsapp'
          ORDER BY creado_en DESC LIMIT 1`,
      )
      .bind(id)
      .first<{ estado: string }>();
    // C-FICHA-CARGAR-SALDO: con qué moneda y hasta cuánto se le carga saldo desde «Cuenta creada».
    const moneda = await db
      .prepare('SELECT moneda FROM zonas WHERE id = ?')
      .bind(zona.id)
      .first<{ moneda: string | null }>();
    const codigo = await db
      .prepare('SELECT codigo FROM repartidores WHERE usuario_id = ?')
      .bind(id)
      .first<{ codigo: string | null }>()
      .catch(() => null);
    return c.json(
      {
        id,
        codigo: codigo?.codigo ?? null,
        luz,
        saldo: {
          moneda: moneda?.moneda ?? 'USD',
          cargaMaxima: topesSaldoDe(moneda?.moneda).cargaMaxima,
        },
        vehiculo: 'faltaParaAprobar' in v ? { falta: v.faltaParaAprobar } : { estado: v.estado },
        aviso: {
          whatsappEnviado: salio?.estado === 'enviado',
          texto: aprobar
            ? textoAvisoAltaEquipo(d.nombre, celularEnPalabras(tel.canonico), suIdioma)
            : textoAvisoRegistroGerente(d.nombre, celularEnPalabras(tel.canonico), suIdioma),
          telefono: tel.canonico,
        },
      },
      201,
    );
  } catch (e) {
    // La cuenta ya existe: el equipo la termina desde su ficha (nunca queda escondida).
    console.error('alta del equipo: la cuenta quedó a medias', id, String(e));
    if (e instanceof ErrorDatos)
      return c.json(
        {
          error: `La cuenta se creó, pero falta un paso: ${e.message} Termínala desde su ficha.`,
          cuenta: { id },
        },
        409,
      );
    throw e;
  }
}

altaEquipo.post('/admin/kyc/alta-conductor', async (c) => {
  const admin = exigir(c, 'admin');
  return altaConductor(c, admin, (zona) =>
    dentroDelAlcance(accesoDe(c), { zona: zona.id, pais: zona.pais, servicio: 'moto' }),
  );
});

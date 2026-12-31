import { personaDeUsuario } from '../camila/memoria';
import { fotoPedida, guardarMiniDoc, pideMini } from '../miniDocumento';
import { agrupador } from '../agrupador';
import { anotarCamisa } from '../fotoCamisa';
import {
  VERSION_AVISO_IA,
  VERSION_AVISO_IA_ANTERIOR,
  VERSION_AVISO_IA_FOTOS,
} from '../avisoIaVersion';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  PAPEL_SEGURO,
  PASOS_VERIFICACION,
  type PapelDelConductor,
  type PasoVerificacion,
  type PoliticaPlazoPapeles,
  diasRestantes,
  esPasoVerificacion,
  papelDePaso,
  pideReversoDocumento,
  pasosOpcionales,
  quitarReversos,
  soloEnVivo,
} from '@tumbite/compartido';
import { avisarVerificacionLista } from '../avisoVerificacion';
import { enviarCorreo } from '../correo';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { guardarFoto } from '../fotoLimpia';
import { type Idioma, notificar } from '../notificaciones';
import {
  HORA_RECORDATORIOS_UTC,
  empezarPlazo,
  graciaDe,
  type SituacionPlazo,
  politicaPlazo,
  recordarPlazos,
  vehiculoNecesitaPlazoSql,
} from '../plazoPapeles';
import { papelesPaisQueFaltan } from '../papelesPais';
import { type Ctx, type UsuarioSesion, type Variables, base, exigir } from '../sesion';
import { anotarHito, asegurarMarcaIphone, origenDePeticion } from '../rastro';
import { type CedulaPorLeer, guardarDatosLeidos } from '../edadYDocumento';
import { ErrorDatos, leerCuerpo } from '../validar';
import {
  aciertoDeLaIa,
  estadoPermisoIa,
  fotoSinIa,
  compararCaras,
  avisoSinCamisa,
  comprobarFoto,
  sinCamisaDe,
  gastoVerificacionHoy,
  topeVerificacionMicro,
  permisoIaVigente,
} from '../verificacionIa';
import { ALTA_REPARTIDOR } from '../zonaConductor';
import { MAX_FOTO_BYTES, tipoReal } from './fotos';
import { faltaSubirPapelDelReparto, sqlAptos } from '../aprobadosNoElegibles';
import { habilitarConPapelesCompletos } from '../plazoPapelesHabilita';
import { esServicioAlMomento, estadoDelConductor, vehiculosSoloARevision } from './servicios';
import {
  PASOS_DE_PEDIDO,
  abrirPedido,
  cumplirPedidos,
  pedidosAbiertos,
  pedidosPorCumplir,
  pedidosQueCumple,
} from '../pedidosReemplazo';

/**
 * C-VERIFICACION-ASISTENTE (19 nov 2026, Richard: «un asistente que valga la pena») — todos los
 * países. El conductor sube sus papeles de a una foto por paso (documento por delante y por detrás,
 * licencia por delante y por detrás, seguro y cara). Cada foto se guarda al tomarla (se puede dejar
 * a medias y retomar), se le enseña a la IA (C-VERIFICACION-IA) y se puede cambiar mientras el papel
 * no esté aprobado. NADA se manda a revisión solo: hace falta `POST /conductor/verificacion/enviar`,
 * que la app llama desde «Revisa tus papeles».
 *
 * Las fotos viven en `verificacion_fotos` y se reflejan en lo que el equipo ya revisa: la identidad
 * y la cara en `kyc`, la licencia en `conductor_documentos` y el seguro en `vehiculo_documentos`.
 */
export const verificacionConductor = new Hono<{ Bindings: Env; Variables: Variables }>();

export type EstadoPapel = 'pendiente' | 'por_enviar' | 'en_revision' | 'aprobado' | 'repetir';

type FilaFoto = {
  id: string;
  paso: PasoVerificacion;
  clave: string;
  estado: 'vigente' | 'repetir';
  motivo: string;
  insistio: number;
  ia_color: string;
  ia_clase: string;
  ia_confianza: number | null;
  ia_json: string;
  /** C-SIN-LECTURA-CON-MOTIVO: por qué no pasó por la lectura automática ('' = sí pasó). */
  ia_motivo: string;
  decision: string;
  creado_en: string;
};

const MOTOR = new Set(['moto', 'carro']);

/**
 * Las fotos que le tocan: sin moto ni carro no hay licencia ni seguro que pedir. Y sin los reversos
 * que su país no pide (C-DOCUMENTO-SIN-REVERSO: en Venezuela, el de la cédula y el de la licencia).
 */
export function pasosDe(
  vehiculoTipo: string | null | undefined,
  politica?: Pick<PoliticaPlazoPapeles, 'sinReverso'> | null,
): PasoVerificacion[] {
  return quitarReversos(todosLosPasos(vehiculoTipo), politica);
}

const todosLosPasos = (vehiculoTipo: string | null | undefined): readonly PasoVerificacion[] =>
  vehiculoTipo && MOTOR.has(vehiculoTipo)
    ? PASOS_VERIFICACION
    : ['doc_frente', 'doc_reverso', 'cara'];

/**
 * C-LICENCIA-REVERSO-OPCIONAL (26 nov 2026): las fotos que se le OFRECEN sin exigirse (en Venezuela,
 * el reverso de la licencia). Nunca cuentan para el papel, el total ni «lo que te falta».
 */
export function opcionalesDe(
  vehiculoTipo: string | null | undefined,
  politica?: Pick<PoliticaPlazoPapeles, 'sinReverso' | 'reversoOpcional'> | null,
): PasoVerificacion[] {
  return pasosOpcionales(todosLosPasos(vehiculoTipo), politica);
}

const deRevision = (estado: string | null | undefined): EstadoPapel | null =>
  estado === 'aprobado'
    ? 'aprobado'
    : estado === 'pendiente'
      ? 'en_revision'
      : estado === 'rechazado'
        ? 'repetir'
        : null;

/** Todo lo del asistente de un conductor, en cinco lecturas. */
export async function estadoVerificacion(db: D1Database, conductorId: string) {
  // El país sale de su zona (sin zona = Estados Unidos, que pide los reversos como siempre).
  const [g, veh, kycF, fotosR, licencia] = await Promise.all([
    graciaDe(db, conductorId),
    db
      .prepare(
        `SELECT v.id, v.tipo, v.estado FROM vehiculos v
           LEFT JOIN repartidores r ON r.usuario_id = v.conductor_id
          WHERE v.conductor_id = ? AND v.estado != 'retirado'
          ORDER BY (v.id = r.vehiculo_activo_id) DESC, v.creado_en DESC LIMIT 1`,
      )
      .bind(conductorId)
      .first<{ id: string; tipo: string; estado: string }>(),
    db
      .prepare(
        `SELECT estado, motivo, enviado_en, revisado_en, consentimiento_en, selfie, doc_frente, doc_reverso
           FROM kyc WHERE usuario_id = ?`,
      )
      .bind(conductorId)
      .first<{
        estado: string;
        motivo: string;
        enviado_en: string | null;
        revisado_en: string | null;
        consentimiento_en: string | null;
        selfie: string | null;
        doc_frente: string | null;
        doc_reverso: string | null;
      }>(),
    db
      .prepare(
        `SELECT id, paso, clave, estado, motivo, insistio, ia_color, ia_clase, ia_confianza, ia_json,
                ia_motivo, decision, creado_en
           FROM verificacion_fotos WHERE conductor_id = ? AND estado IN ('vigente', 'repetir')
          ORDER BY creado_en`,
      )
      .bind(conductorId)
      .all<FilaFoto>(),
    db
      .prepare(
        `SELECT tipo, estado, motivo FROM conductor_documentos
          WHERE conductor_id = ? AND tipo IN ('licencia_moto', 'licencia_conducir')
            AND estado != 'reemplazado' ORDER BY creado_en DESC LIMIT 4`,
      )
      .bind(conductorId)
      .all<{ tipo: string; estado: string; motivo: string }>(),
  ]);
  const seguro = veh
    ? await db
        .prepare(
          `SELECT estado, motivo FROM vehiculo_documentos
            WHERE vehiculo_id = ? AND tipo = 'seguro' AND estado != 'reemplazado'
            ORDER BY creado_en DESC LIMIT 1`,
        )
        .bind(veh.id)
        .first<{ estado: string; motivo: string }>()
    : null;
  // C-DOCUMENTO-SIN-REVERSO: un reverso que su país no pide no se cuenta aunque se haya subido o
  // esté en «repetir»: la foto sobrante se queda guardada y se ignora.
  const pasos = pasosDe(veh?.tipo, g.politica);
  const opcionales = opcionalesDe(veh?.tipo, g.politica);
  const fotos = new Map(fotosR.results.map((f) => [f.paso, f]));
  const tipoLicencia = veh?.tipo === 'carro' ? 'licencia_conducir' : 'licencia_moto';
  const lic = licencia.results.find((l) => l.tipo === tipoLicencia) ?? null;
  const revision = new Map<PapelDelConductor, { estado: string; motivo: string } | null>([
    ['identidad', kycF?.enviado_en || kycF?.estado === 'aprobado' ? kycF : null],
    ['cara', kycF?.enviado_en || kycF?.estado === 'aprobado' ? kycF : null],
    ['licencia', lic],
    ['seguro', seguro],
  ]);
  const papeles = [...new Set(pasos.map(papelDePaso))].map((papel) => {
    const suyos = pasos.filter((p) => papelDePaso(p) === papel);
    const pedida = suyos.map((p) => fotos.get(p)).find((f) => f?.estado === 'repetir');
    const rev = revision.get(papel) ?? null;
    const todas = suyos.every((p) => fotos.get(p)?.estado === 'vigente');
    const estado: EstadoPapel = pedida
      ? 'repetir'
      : (deRevision(rev?.estado) ?? (todas ? 'por_enviar' : 'pendiente'));
    // Rechazado por el equipo y ya volvió a tomar todas las fotos: le toca enviar otra vez.
    const estadoFinal: EstadoPapel =
      estado === 'repetir' && !pedida && todas && rev?.estado === 'rechazado' && hayNueva(suyos)
        ? 'por_enviar'
        : estado;
    return {
      papel,
      pasos: suyos,
      estado: estadoFinal,
      motivo: pedida?.motivo || rev?.motivo || '',
    };
  });
  function hayNueva(suyos: PasoVerificacion[]) {
    const enviado = kycF?.enviado_en ?? '';
    return suyos.some((p) => (fotos.get(p)?.creado_en ?? '') > enviado);
  }
  return {
    pais: g.pais,
    vehiculo: veh,
    tipoLicencia,
    pasos,
    opcionales,
    fotos,
    papeles,
    kyc: kycF,
    consentimiento: Boolean(kycF?.consentimiento_en),
    tieneCara: Boolean(fotos.get('cara')?.estado === 'vigente' || kycF?.selfie),
    listos: papeles.filter((p) => p.estado !== 'pendiente' && p.estado !== 'repetir').length,
    aprobados: papeles.filter((p) => p.estado === 'aprobado').length,
    subioTodo: papeles.every((p) => p.estado === 'en_revision' || p.estado === 'aprobado'),
  };
}

/** Qué papel del asistente toca cada pedido de reemplazo del equipo. */
const PAPEL_DE_PEDIDO = new Map<string, PapelDelConductor>([
  ['cedula', 'identidad'],
  ['cara', 'cara'],
  ['licencia', 'licencia'],
  ['seguro', 'seguro'],
]);

/**
 * C-PEDIDO-CON-BOTON (25 dic 2026, Gerencia) — todos los países. Lo que el equipo pidió de nuevo se
 * ve «por repetir» en Driver aunque el papel siguiera aprobado. Antes solo pasaba si la foto estaba en
 * el asistente (se marcaba esa foto); con la identidad aprobada por otro camino el papel seguía en
 * verde, la tarjeta de «Tus papeles» no salía y el paso decía «ya está aprobado», sin botón para
 * tomar la foto. Es la misma regla de C-PEDIDO-A-LA-VISTA, aquí para el asistente. Solo cambia lo que
 * ve la app: la aprobación y lo que decide el servidor con ella no se tocan (C-PEDIR-NO-QUITA-VERDE).
 */
export function papelesConPedidos<P extends { papel: PapelDelConductor; estado: EstadoPapel }>(
  papeles: readonly (P & { motivo: string })[],
  pedidos: readonly { clave: string; motivo: string }[],
): (P & { motivo: string })[] {
  return papeles.map((p) => {
    // C-PEDIDO-SE-SUBE: esté como esté el papel (también en revisión, por enviar o sin haber llegado
    // nunca), con el pedido abierto se dice «repetir» y el motivo de ese pedido.
    const pedido = pedidos.find((x) => PAPEL_DE_PEDIDO.get(x.clave) === p.papel);
    return pedido ? { ...p, estado: 'repetir', motivo: pedido.motivo || p.motivo } : p;
  });
}

/**
 * C-PEDIDO-SE-SUBE (27 dic 2026) — todos los países. Donde el país no usa el asistente (Estados Unidos),
 * Driver no saca la tarjeta «Hay que repetir una foto»: sin ella, a quien se le pedía la licencia (o la
 * cédula y la cara sin pausa) no le salía ningún botón. Mientras algo suyo esté pedido, se le enciende;
 * al llegar la foto, el país vuelve a lo suyo. Lo del vehículo y el seguro tienen su propia tarjeta.
 */
const pideDelAsistente = (
  pedidos: readonly { clave: string }[],
  papeles: readonly { papel: PapelDelConductor }[],
): boolean =>
  pedidos.some((x) => {
    const papel = PAPEL_DE_PEDIDO.get(x.clave);
    return papel !== undefined && papel !== 'seguro' && papeles.some((p) => p.papel === papel);
  });

/**
 * C-PEDIDO-SE-SUBE (27 dic 2026) — todos los países. La foto que ve la app en cada paso. Al subir la
 * nueva el pedido se cierra, así que con el pedido ABIERTO la que hay siempre es la de antes:
 * - se dice «repetir» aunque su fila diga «vigente» (el sistema relee la foto vieja y le crea una fila
 *   nueva). Diciendo «lista», Driver abría en «ya están en revisión», sin botón para tomarla;
 * - si es la cara y falta su permiso, va sin foto: Driver solo muestra «Acepto y sigo» cuando no hay
 *   ninguna, y sin él la subida se rechazaba una y otra vez.
 * Solo cambia lo que ve la app; no escribe nada.
 */
export function fotoDelPaso<F extends { estado: string; motivo: string }>(
  paso: PasoVerificacion,
  foto: F | undefined,
  pedidos: readonly { clave: string; motivo: string }[],
  consentimiento: boolean,
): F | null {
  if (!foto) return null;
  const pasos = new Map(Object.entries(PASOS_DE_PEDIDO));
  const pedido = pedidos.find((x) => pasos.get(x.clave)?.includes(paso));
  if (paso === 'cara' && !consentimiento && (pedido || foto.estado === 'repetir')) return null;
  return pedido ? { ...foto, estado: 'repetir', motivo: pedido.motivo } : foto;
}

const ingles = (c: { req: { header: (n: string) => string | undefined } }, idioma: string) =>
  (c.req.header('x-idioma') ?? idioma) === 'en';

/** El rechazo de una foto que no salió de la cámara de la app, en el idioma de la cuenta. */
export function fotoSoloEnVivo(paso: PasoVerificacion, en: boolean): string {
  if (paso === 'cara')
    return en
      ? 'Your face photo is taken live, with the camera. It can’t be picked from your files.'
      : 'La foto de tu cara se toma en vivo, con la cámara. No se puede elegir de tus archivos.';
  return en
    ? 'Verification photos are taken live, with the app’s camera. They can’t be uploaded from your files.'
    : 'Las fotos de verificación se toman en vivo, con la cámara de la app. No se pueden subir desde tus archivos.';
}

// ───────────────────────── El conductor ─────────────────────────

/**
 * C-PERMISO-IA (20 nov 2026, auditor de tiendas; Apple 5.1.2(i)): las fotos de verificación solo se
 * analizan con la inteligencia artificial de un tercero si el conductor dio su permiso explícito.
 * `null` = todavía no contestó. Sin un «sí», la foto se guarda y la revisa una persona.
 */
export const VERSION_PERMISO_IA = '2026-11-20';
export async function permisoIa(db: D1Database, conductorId: string): Promise<boolean | null> {
  const f = await db
    .prepare('SELECT acepto FROM verificacion_permiso_ia WHERE conductor_id = ?')
    .bind(conductorId)
    .first<{ acepto: number }>();
  return f ? Number(f.acepto) === 1 : null;
}

verificacionConductor.post('/conductor/verificacion/permiso-ia', async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(c, z.object({ acepto: z.boolean() }));
  await base(c)
    .prepare(
      `INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version) VALUES (?, ?, ?)
       ON CONFLICT(conductor_id) DO UPDATE SET acepto = excluded.acepto,
         texto_version = excluded.texto_version, decidido_en = datetime('now')`,
    )
    .bind(u.id, d.acepto ? 1 : 0, VERSION_PERMISO_IA)
    .run();
  return c.json({ ok: true, permisoIa: d.acepto });
});

/**
 * C-AVISO-IA-UNICO (21 nov 2026, dictamen duodécimo del auditor de tiendas). Un solo aviso de IA
 * para el conductor, en su propia pantalla antes de la primera foto: vale para las fotos de
 * verificación y, en el iPhone, también para el chat de ayuda. Reemplaza los dos «Sí / No».
 *  - C-CAMILA-ANDROID-SIN-PERMISO (26 dic 2026): en Android vale solo para las fotos (`VERSION_AVISO_IA_FOTOS`).
 *  - C-AVISO-IA-AMIGABLE (12 dic 2026, orden de Richard por Gerencia): en las tres plataformas se
 *    puede contestar «Prefiero que lo revise una persona», sin castigo: sus fotos las revisa una persona.
 * La versión guarda la plataforma donde se contestó (prueba ante las tiendas). C-AVISO-IA-ROBOT
 * (1 dic 2026): quien contestó una versión anterior del texto (o el «Sí / No» viejo) lo vuelve a ver
 * UNA vez, también si dijo «Sí»: su permiso se dio con un texto que ya no es el de hoy.
 */
export { VERSION_AVISO_IA };
export const PLATAFORMAS_AVISO_IA = ['ios', 'android', 'web'] as const;
export type PlataformaAvisoIa = (typeof PLATAFORMAS_AVISO_IA)[number];

export async function avisoIaPendiente(
  db: D1Database,
  conductorId: string,
  versionDeLaApp = '',
): Promise<boolean> {
  const f = await db
    .prepare('SELECT acepto, texto_version FROM verificacion_permiso_ia WHERE conductor_id = ?')
    .bind(conductorId)
    .first<{ acepto: number; texto_version: string | null }>();
  if (!f) return true;
  const vio = String(f.texto_version ?? '');
  if (vio.startsWith(`${VERSION_AVISO_IA}/`)) return false;
  // C-CAMILA-ANDROID-SIN-PERMISO: aceptó en Android, donde el aviso solo habla de las fotos, y ahora usa un
  // iPhone: ahí el mismo aviso vale también para el chat: se le pregunta. Al que dijo que no, no.
  if (vio.startsWith(`${VERSION_AVISO_IA_FOTOS}/`))
    return versionDeLaApp === VERSION_AVISO_IA && Number(f.acepto) === 1;
  // C-AVISO-QUE-SE-VIO: solo se le vuelve a preguntar a la app que ya trae el texto de hoy. La vieja
  // mostraría el texto anterior una y otra vez; sus fotos, mientras tanto, las revisa una persona.
  return versionDeLaApp === VERSION_AVISO_IA || versionDeLaApp === VERSION_AVISO_IA_FOTOS;
}

/**
 * Lo que ya había subido y nadie analizó pasa por la IA una vez: las fotos del asistente guardadas
 * «sin IA» y las de la verificación vieja que no tienen su fila. La ficha del equipo muestra lo que
 * vio. Con todo en verde puede aprobarlo el robot de identidad; nunca rechaza. Lo llaman el aviso de
 * Driver al aceptarse y la relectura de las atrasadas (C-LECTURA-SIN-CASILLA).
 */
export async function revisarPendientesConIa(
  env: Env,
  db: D1Database,
  u: { id: string; idioma?: string | null },
): Promise<number> {
  if (!(await permisoIaVigente(db, u.id))) return 0;
  const g = await graciaDe(db, u.id);
  const fuera = new Set<string>(g.politica.sinReverso ?? []);
  const { results: sinIa } = await db
    .prepare(
      `SELECT id, paso, clave FROM verificacion_fotos
       WHERE conductor_id = ? AND ia_color = 'sin_ia' AND estado IN ('vigente', 'repetir')
       LIMIT 8`,
    )
    .bind(u.id)
    .all<{ id: string; paso: PasoVerificacion; clave: string }>();
  let revisadas = 0;
  for (const f of sinIa) {
    if (fuera.has(f.paso)) {
      // El país no pide esa foto: queda dicho, para que la relectura no la vuelva a mirar.
      await db
        .prepare(
          "UPDATE verificacion_fotos SET ia_motivo = 'no_se_pide' WHERE id = ? AND ia_motivo != 'no_se_pide'",
        )
        .bind(f.id)
        .run();
      continue;
    }
    const img = await leerImagen(env, f.clave);
    const ia = img
      ? await comprobarFoto(env, db, {
          paso: f.paso,
          pais: g.pais,
          ingles: u.idioma === 'en',
          imagen: img,
          intentos: 0,
        })
      : fotoSinIa('sin_foto');
    // C-SIN-LECTURA-CON-MOTIVO: si tampoco esta vez hubo lectura, queda escrito por qué.
    await db
      .prepare(
        'UPDATE verificacion_fotos SET ia_color = ?, ia_clase = ?, ia_confianza = ?, ia_json = ?, ia_motivo = ? WHERE id = ?',
      )
      .bind(
        ia.color,
        ia.clase,
        ia.confianza,
        ia.lectura ? JSON.stringify(ia.lectura) : '',
        ia.motivo,
        f.id,
      )
      .run();
    if (!img) continue;
    revisadas++;
  }
  // La verificación vieja (`kyc`): la foto que no tiene fila propia en la ficha.
  const k = await db
    .prepare(
      "SELECT selfie, doc_frente, doc_reverso FROM kyc WHERE usuario_id = ? AND estado != 'aprobado'",
    )
    .bind(u.id)
    .first<{ selfie: string | null; doc_frente: string | null; doc_reverso: string | null }>();
  for (const [pieza, clave] of [
    ['selfie', k?.selfie],
    ['doc_frente', k?.doc_frente],
    ['doc_reverso', k?.doc_reverso],
  ] as const) {
    if (!clave || fuera.has(pieza)) continue;
    const ya = await db
      .prepare('SELECT 1 FROM verificacion_fotos WHERE conductor_id = ? AND clave = ? LIMIT 1')
      .bind(u.id, clave)
      .first();
    if (ya) continue;
    const img = await leerImagen(env, clave);
    if (!img) continue;
    await revisarFotoKycConIa(env, db, u, pieza, img, clave);
    revisadas++;
  }
  // C-FECHA-GUARDADA: lo leído del documento pasa a la cuenta (propuesta) en ese momento.
  if (revisadas) await guardarDatosLeidos(db, u.id);
  // C-CARA-PENDIENTE: con fotos recién leídas, la cara se compara si había quedado sin hacer y la
  // aprobación automática mira a esta persona en el momento (antes esperaba a que alguien la abriera).
  if (revisadas)
    await ponerAlDiaIdentidad(env, db, u.id).catch((e: unknown) =>
      console.error('verificación: poner al día la identidad', u.id, e),
    );
  return revisadas;
}

/**
 * C-CAMILA-ANDROID-SIN-PERMISO (26 dic 2026): quien dijo «no» con el aviso de antes, que valía para las fotos Y
 * para el chat, y ahora cambia lo de las fotos: esa fila se va a reescribir, así que su «no» del chat pasa a su
 * ficha del chat, con la fecha en que lo dijo. Sigue valiendo en el iPhone.
 */
async function guardarNoDelChat(db: D1Database, conductorId: string) {
  const f = await db
    .prepare(
      'SELECT acepto, texto_version, decidido_en FROM verificacion_permiso_ia WHERE conductor_id = ?',
    )
    .bind(conductorId)
    .first<{ acepto: number; texto_version: string | null; decidido_en: string | null }>();
  if (!f || Number(f.acepto) === 1) return;
  if (String(f.texto_version ?? '').startsWith(`${VERSION_AVISO_IA_FOTOS}/`)) return;
  const p = await personaDeUsuario(db, conductorId);
  await db
    .prepare(
      "UPDATE camila_personas SET permiso_ia = 0, permiso_ia_en = COALESCE(?, datetime('now')) WHERE id = ? AND permiso_ia IS NOT 0",
    )
    .bind(f.decidido_en, p.id)
    .run();
}

verificacionConductor.post('/conductor/aviso-ia', async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(
    c,
    z.object({
      acepto: z.boolean(),
      plataforma: z.enum(PLATAFORMAS_AVISO_IA),
      // «aviso» = la pantalla del registro; «perfil» = el interruptor para retirarlo o volver a darlo.
      desde: z.enum(['aviso', 'perfil']).default('aviso'),
      // La versión del texto que la app mostró (las publicadas antes no la mandan).
      aviso: z.string().max(30).optional(),
    }),
  );
  const db = base(c);
  // C-CAMILA-ANDROID-SIN-PERMISO: el aviso de Android habla solo de las fotos; no da ni quita nada en el chat.
  const soloFotos = d.aviso === VERSION_AVISO_IA_FOTOS && d.plataforma !== 'ios';
  const version = soloFotos
    ? VERSION_AVISO_IA_FOTOS
    : d.aviso === VERSION_AVISO_IA
      ? VERSION_AVISO_IA
      : VERSION_AVISO_IA_ANTERIOR;
  if (soloFotos) await guardarNoDelChat(db, u.id);
  await db.batch([
    db
      .prepare(
        `INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version) VALUES (?, ?, ?)
         ON CONFLICT(conductor_id) DO UPDATE SET acepto = excluded.acepto,
           texto_version = excluded.texto_version, decidido_en = datetime('now')`,
      )
      .bind(u.id, d.acepto ? 1 : 0, `${version}/${d.plataforma}/${d.desde}`),
    // En el iPhone (y en las versiones de Android de antes) el mismo permiso vale para su chat de ayuda
    // (una escritura, solo si cambia).
    ...(soloFotos
      ? []
      : [
          db
            .prepare(
              `UPDATE camila_personas SET permiso_ia = ?, permiso_ia_en = datetime('now')
         WHERE usuario_id = ? AND (permiso_ia IS NULL OR permiso_ia != ?)`,
            )
            .bind(d.acepto ? 1 : 0, u.id, d.acepto ? 1 : 0),
        ]),
  ]);
  if (d.acepto) {
    const trabajo = revisarPendientesConIa(c.env, db, u).catch((e: unknown) =>
      console.error('aviso-ia: la revisión de las fotos pendientes falló', e),
    );
    if (c.env.ESPERAR_DESPUES) c.env.ESPERAR_DESPUES(trabajo);
    else await trabajo;
  }
  return c.json({ ok: true, permisoIa: d.acepto, avisoPendiente: false });
});

verificacionConductor.get('/conductor/verificacion', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  // La cuenta nueva de un país con plazo nace con él (una sola escritura, la primera vez).
  await empezarPlazo(c.env, db, u.id, 'registro');
  // C-BASE-CARGA: las cuatro lecturas a la vez, en un lote (eran dos tandas y dos lecturas sueltas).
  const lote = agrupador(db);
  const [g, e, permiso, avisoPendiente, pedidos] = await Promise.all([
    graciaDe(lote, u.id),
    estadoVerificacion(lote, u.id),
    permisoIa(lote, u.id),
    avisoIaPendiente(lote, u.id, c.req.query('aviso')),
    // C-PEDIDO-CON-BOTON: lo que el equipo pidió de nuevo (una lectura por índice, en el mismo lote).
    pedidosAbiertos(lote, u.id),
  ]);
  const papeles = papelesConPedidos(e.papeles, pedidos);
  // C-FOTO-CARA-A-LA-VISTA: Driver le pide la cara para empezar (la tarjeta del inicio le toca). Una
  // fila la primera vez; solo mientras falte (después ya no se intenta escribir).
  if (
    g.politica.asistente &&
    g.estado === 'en_plazo' &&
    !e.tieneCara &&
    g.politica.paraEmpezar.includes('cara')
  )
    await anotarHito(db, u.id, 'cara_pedida', '', origenDePeticion(c.req));
  return c.json({
    pais: g.pais,
    asistente: g.politica.asistente || pideDelAsistente(pedidos, papeles),
    plazo: {
      estado: g.estado,
      venceEn: g.venceEn,
      dias: g.venceEn && g.estado === 'en_plazo' ? diasRestantes(g.venceEn) : 0,
      diasPolitica: g.politica.dias,
      paraEmpezar: g.politica.paraEmpezar,
    },
    perfil: { nombre: u.nombre, tieneCara: e.tieneCara },
    consentimiento: e.consentimiento,
    permisoIa: permiso,
    // C-AVISO-IA-UNICO: la app muestra la pantalla del aviso (una vez) mientras esto sea verdadero.
    avisoIaPendiente: avisoPendiente,
    // C-LICENCIA-REVERSO-OPCIONAL: los pasos opcionales solo van a la app que sabe saltarlos (la pide
    // con `?opcionales=1`); la ya publicada sigue viendo solo lo que se exige.
    pasos: [...e.pasos, ...(c.req.query('opcionales') === '1' ? e.opcionales : [])].map((paso) => {
      const f = fotoDelPaso(paso, e.fotos.get(paso), pedidos, e.consentimiento);
      return {
        paso,
        papel: papelDePaso(paso),
        opcional: e.opcionales.includes(paso),
        soloEnVivo: soloEnVivo(paso, g.politica.asistente),
        foto: f
          ? {
              id: f.id,
              estado: f.estado,
              motivo: f.motivo,
              color: f.ia_color,
              creadoEn: f.creado_en,
            }
          : null,
      };
    }),
    papeles,
    listos: papeles.filter((p) => p.estado !== 'pendiente' && p.estado !== 'repetir').length,
    total: papeles.length,
    puedeEnviar: papeles.some((p) => p.estado === 'por_enviar'),
  });
});

/**
 * C-FOTO-CARA-A-LA-VISTA (23 nov 2026): por qué el servidor rechazó una foto, en una clave corta para
 * el hito (el panel la dice en palabras).
 */
export function motivoRechazoFoto(e: ErrorDatos): string {
  if (e.estado === 413) return 'tamano';
  if (e.estado === 415) return 'tipo';
  if (e.estado === 503) return 'almacen';
  if (e.estado === 422) return 'en_vivo';
  if (e.campo === 'consentimiento') return 'consentimiento';
  if (e.estado === 409) return 'aprobado';
  return e.message.startsWith('No llegó') ? 'vacia' : 'otro';
}

verificacionConductor.post('/conductor/verificacion/foto/:paso', async (c) => {
  const u = exigir(c, 'repartidor');
  // C-FOTO-CARA-A-LA-VISTA: un rechazo deja su hito (una vez por motivo y cuenta), también con la app
  // ya publicada. La foto que sí entra ya queda en `verificacion_fotos` (y en el paso del embudo).
  return subirFotoDePaso(c, u).catch(async (e: unknown) => {
    if (e instanceof ErrorDatos)
      await anotarHito(
        base(c),
        u.id,
        'subida_rechazada',
        motivoRechazoFoto(e),
        origenDePeticion(c.req),
      );
    throw e;
  });
});

async function subirFotoDePaso(c: Ctx, u: UsuarioSesion) {
  const paso = c.req.param('paso') ?? '';
  if (!esPasoVerificacion(paso)) throw new ErrorDatos('Esa foto no corresponde.', 'foto', 400);
  // C-IPHONE-ESPERA-EL-SI: desde iPhone, la cuenta queda marcada antes de mirar el permiso.
  if ((await asegurarMarcaIphone(base(c), u.id, c.req)) === 'fallo')
    throw new ErrorDatos('No pudimos guardar tu foto. Inténtalo otra vez.', undefined, 503);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.byteLength === 0) throw new ErrorDatos('No llegó ninguna foto.', 'foto', 400);
  if (bytes.byteLength > MAX_FOTO_BYTES)
    throw new ErrorDatos('La foto pesa demasiado. El máximo es 3 MB.', 'foto', 413);
  const tipo = tipoReal(bytes);
  if (!tipo) throw new ErrorDatos('Sube una foto en JPG, PNG o WebP.', 'foto', 415);
  if (!c.env.BUCKET)
    throw new ErrorDatos(
      'El almacén de fotos no está disponible en este momento. Intenta más tarde.',
      undefined,
      503,
    );
  const db = base(c);
  const [g, e, usados] = await Promise.all([
    graciaDe(db, u.id),
    estadoVerificacion(db, u.id),
    db
      .prepare(
        "SELECT count(*) AS n FROM verificacion_fotos WHERE conductor_id = ? AND paso = ? AND ia_color != 'sin_ia'",
      )
      .bind(u.id, paso)
      .first<{ n: number }>(),
  ]);
  // C-DOCUMENTO-SIN-REVERSO (cinturón): si una app con la lista vieja en memoria manda igual el
  // reverso que su país no pide, no se le rechaza con «No se lee bien»: se guarda tal cual (sin IA,
  // sin tocar lo que revisa el equipo) y se da por buena, sin exigirla nunca.
  if (!e.opcionales.includes(paso) && (g.politica.sinReverso ?? []).some((p) => p === paso)) {
    const id = nuevoId();
    const clave = `verificacion/${u.id}/${paso}-${id}`;
    await guardarFoto(c.env.BUCKET, clave, bytes, tipo, {
      cacheControl: 'private, no-store',
      conservarOriginal: 'evidencia',
    });
    await db.batch([
      db
        .prepare(
          "UPDATE verificacion_fotos SET estado = 'reemplazada' WHERE conductor_id = ? AND paso = ? AND estado IN ('vigente', 'repetir')",
        )
        .bind(u.id, paso),
      db
        .prepare(
          `INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, ia_color, ia_clase, ia_confianza, ia_json, ia_motivo)
           VALUES (?, ?, ?, ?, ?, 'sin_ia', '', NULL, '', 'no_se_pide')`,
        )
        .bind(id, u.id, paso, clave, g.pais),
    ]);
    // C-PEDIR-NO-QUITA-VERDE: lo que se le había pedido de nuevo queda cumplido (y su pausa levantada).
    await cumplirPedidos(db, u.id, paso);
    return c.json({ id, paso, ia: { color: 'verde', aviso: '' } }, 201);
  }
  // C-GUARDAR-TODO-LO-QUE-LLEGUE: una foto de un paso que ya no está en su lista (la app con una lista
  // vieja, o un cambio de reglas del país) tampoco se rechaza con un error sin salida: se guarda como
  // evidencia, sin contarla, y se responde bien. El asistente sigue con lo que sí falta.
  if (!e.pasos.includes(paso) && !e.opcionales.includes(paso)) {
    const id = nuevoId();
    const clave = `verificacion/${u.id}/${paso}-${id}`;
    await guardarFoto(c.env.BUCKET, clave, bytes, tipo, {
      cacheControl: 'private, no-store',
      conservarOriginal: 'evidencia',
    });
    await db
      .prepare(
        `INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, estado, ia_color, ia_clase, ia_confianza, ia_json, ia_motivo)
         VALUES (?, ?, ?, ?, ?, 'reemplazada', 'sin_ia', '', NULL, '', 'no_se_pide')`,
      )
      .bind(id, u.id, paso, clave, g.pais)
      .run();
    return c.json({ id, paso, ia: { color: 'verde', aviso: '' } }, 201);
  }
  // C-PAPELES-SOLO-CAMARA: con asistente, toda foto de verificación se toma en vivo; sin él, solo la
  // cara. `origen` lo declara la app (barrera razonable, no infalsificable); la IA, que avisa si es la
  // foto de una pantalla o de otra foto, y la revisión del equipo son las barreras siguientes.
  if (soloEnVivo(paso, g.politica.asistente) && c.req.query('origen') !== 'camara')
    throw new ErrorDatos(
      fotoSoloEnVivo(paso, ingles(c, u.idioma)),
      paso === 'cara' ? 'cara' : 'foto',
      422,
    );
  const papel = e.papeles.find((p) => p.papel === papelDePaso(paso));
  // C-GUARDAR-TODO-LO-QUE-LLEGUE (14 dic 2026, Richard: «debe guardar todo lo que le manden, y aquí lo
  // verificamos. ¿Para qué le dice que no?»): la foto de un papel ya aprobado NO se rechaza. Se guarda
  // como evidencia, SIN quitar la aprobación ni tocar lo que revisó el equipo, y la app la toma como
  // cumplida: ese paso queda hecho y el asistente avanza. Antes respondía 409 y la app, que seguía
  // pidiendo el paso, dejaba al conductor en «Reintentar» para siempre.
  // C-PEDIDO-CON-BOTON: la foto que el equipo pidió de nuevo NO toma este atajo aunque el papel siga
  // aprobado: entra como foto vigente (con su lectura), que es la que ve el equipo en la ficha.
  const pedida =
    papel?.estado === 'aprobado' &&
    (await pedidosAbiertos(db, u.id)).some((x) => pedidosQueCumple(paso).includes(x.clave));
  if (papel?.estado === 'aprobado' && !pedida) {
    const id = nuevoId();
    const clave = `verificacion/${u.id}/${paso}-${id}`;
    await guardarFoto(c.env.BUCKET, clave, bytes, tipo, {
      cacheControl: 'private, no-store',
      conservarOriginal: 'evidencia',
    });
    await db.batch([
      db
        .prepare(
          "UPDATE verificacion_fotos SET estado = 'reemplazada' WHERE conductor_id = ? AND paso = ? AND estado IN ('vigente', 'repetir')",
        )
        .bind(u.id, paso),
      db
        .prepare(
          `INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, ia_color, ia_clase, ia_confianza, ia_json, ia_motivo)
           VALUES (?, ?, ?, ?, ?, 'verde', '', NULL, '', 'ya_aprobado')`,
        )
        .bind(id, u.id, paso, clave, g.pais),
    ]);
    await cumplirPedidos(db, u.id, paso);
    return c.json({ id, paso, ia: { color: 'verde', aviso: '' } }, 201);
  }
  if (paso === 'cara' && !e.consentimiento)
    throw new ErrorDatos(
      'Antes de la foto de tu cara, acepta que la usemos para comprobar que el documento es tuyo.',
      'consentimiento',
      409,
    );
  const id = nuevoId();
  const clave = `verificacion/${u.id}/${paso}-${id}`;
  await guardarFoto(c.env.BUCKET, clave, bytes, tipo, {
    cacheControl: 'private, no-store',
    conservarOriginal: 'evidencia',
  });
  // C-LECTURA-SIN-CASILLA: toda foto de verificación se lee, tenga o no la casilla del aviso. Solo
  // queda sin leer la de quien eligió revisión solo por una persona (y queda escrito: `sin_permiso`).
  const permiso = await estadoPermisoIa(db, u.id);
  const ia =
    permiso === 'vigente'
      ? await comprobarFoto(c.env, db, {
          paso,
          pais: g.pais,
          ingles: ingles(c, u.idioma),
          imagen: { bytes, mime: tipo },
          intentos: Number(usados?.n ?? 0),
        })
      : fotoSinIa(permiso);
  const columnaKyc =
    paso === 'doc_frente' || paso === 'doc_reverso' ? paso : paso === 'cara' ? 'selfie' : null;
  await db.batch([
    db
      .prepare(
        "UPDATE verificacion_fotos SET estado = 'reemplazada' WHERE conductor_id = ? AND paso = ? AND estado IN ('vigente', 'repetir')",
      )
      .bind(u.id, paso),
    db
      .prepare(
        `INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, ia_color, ia_clase, ia_confianza, ia_json, ia_motivo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        u.id,
        paso,
        clave,
        g.pais,
        ia.color,
        ia.clase,
        ia.confianza,
        ia.lectura ? JSON.stringify(ia.lectura) : '',
        ia.motivo,
      ),
    db.prepare('INSERT OR IGNORE INTO kyc (usuario_id) VALUES (?)').bind(u.id),
    db.prepare(ALTA_REPARTIDOR).bind(u.id),
    // La identidad y la cara son las mismas que revisa el equipo en Verificaciones.
    ...(columnaKyc
      ? [
          db
            .prepare(
              `UPDATE kyc SET ${columnaKyc} = ? WHERE usuario_id = ? AND estado != 'aprobado'`,
            )
            .bind(clave, u.id),
        ]
      : []),
  ]);
  // C-FECHA-GUARDADA: lo leído del documento pasa a la cuenta (propuesta) en ese momento.
  if (ia.lectura) await guardarDatosLeidos(db, u.id);
  // C-FOTO-CON-CAMISA: la cara leída queda anotada (la vuelta de las aprobadas no la vuelve a leer).
  if (paso === 'cara' && ia.lectura)
    await anotarCamisa(db, u.id, clave, ia.sinCamisa ?? 'no', ia.lectura.confianzaTorso);
  // C-PEDIDO-SE-SUBE: la licencia o el seguro que ya esperaban al equipo y se pidieron de nuevo: lo que se
  // revisa es la foto nueva, no el archivo que se mandó repetir (la cédula y la cara ya lo hacían, arriba).
  if (papel?.estado === 'repetir' && (papel.papel === 'licencia' || papel.papel === 'seguro')) {
    const ahora = await estadoVerificacion(db, u.id);
    if (ahora.papeles.find((p) => p.papel === papel.papel)?.estado === 'en_revision') {
      const foto = ahora.fotos.get(papel.papel === 'licencia' ? 'licencia_frente' : 'seguro');
      const cambio = sentenciasDeEnvio(db, u.id, ahora, {
        identidad: false,
        licencia: papel.papel === 'licencia' ? foto : undefined,
        seguro: papel.papel === 'seguro' ? foto : undefined,
      });
      if (cambio.length) await db.batch(cambio);
    }
  }
  // C-REPETIR-CON-PEDIDO: esta foto cierra lo que YA estaba pedido, no lo que se pida al mirarla.
  const atendidos = await pedidosPorCumplir(db, u.id, paso);
  // C-LLEGA-SOLO-A-REVISION: con esta foto, ¿algún papel quedó completo? Entonces va a revisión solo.
  await enviarSoloTrasSubir(c.env, db, u);
  // C-PEDIR-NO-QUITA-VERDE: lo que se le había pedido de nuevo queda cumplido (y su pausa levantada).
  await cumplirPedidos(db, u.id, paso, undefined, atendidos);
  // C-FOTO-CON-CAMISA: sin camisa no se acepta; Driver muestra solo «Repetir».
  return c.json(
    { id, paso, ia: { color: ia.color, aviso: ia.aviso, repetir: ia.sinCamisa === 'si' } },
    201,
  );
}

/** «Usar de todos modos»: la persona deja la foto pese al aviso. Se marca para quien revisa. */
verificacionConductor.post('/conductor/verificacion/foto/:paso/insistir', async (c) => {
  const u = exigir(c, 'repartidor');
  // C-FOTO-CON-CAMISA: la foto sin camisa no se deja «de todos modos» (también desde un Driver viejo).
  const vigente = await base(c)
    .prepare(
      "SELECT ia_json FROM verificacion_fotos WHERE conductor_id = ? AND paso = ? AND estado = 'vigente' ORDER BY creado_en DESC LIMIT 1",
    )
    .bind(u.id, c.req.param('paso'))
    .first<{ ia_json: string | null }>();
  if (c.req.param('paso') === 'cara' && sinCamisaDe(leerJsonSeguro(vigente?.ia_json)) === 'si')
    throw new ErrorDatos(avisoSinCamisa(ingles(c, u.idioma)), 'foto', 409);
  const r = await base(c)
    .prepare(
      "UPDATE verificacion_fotos SET insistio = 1 WHERE conductor_id = ? AND paso = ? AND estado = 'vigente'",
    )
    .bind(u.id, c.req.param('paso'))
    .run();
  if (!r.meta.changes) throw new ErrorDatos('No encontramos esa foto.', 'foto', 404);
  return c.json({ ok: true });
});

async function servir(c: { env: Env }, clave: string | null | undefined, mini = false) {
  const obj = await fotoPedida(c.env.BUCKET, clave, mini);
  if (!obj) throw new ErrorDatos('No encontramos esa foto.', 'foto', 404);
  return new Response(obj.body, {
    headers: {
      'content-type': obj.httpMetadata?.contentType ?? 'image/jpeg',
      'cache-control': 'private, no-store',
    },
  });
}

/** La miniatura de su propia foto (privada: solo él y el equipo). */
verificacionConductor.get('/conductor/verificacion/foto/:paso', async (c) => {
  const u = exigir(c, 'repartidor');
  const f = await base(c)
    .prepare(
      "SELECT clave FROM verificacion_fotos WHERE conductor_id = ? AND paso = ? AND estado IN ('vigente', 'repetir') ORDER BY creado_en DESC LIMIT 1",
    )
    .bind(u.id, c.req.param('paso'))
    .first<{ clave: string }>();
  return servir(c, f?.clave);
});

const fechaValida = (s: unknown): string | null =>
  typeof s === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  s > new Date().toISOString().slice(0, 10)
    ? s
    : null;

export function venceLeido(f: FilaFoto | undefined): string | null {
  if (!f?.ia_json) return null;
  try {
    return fechaValida((JSON.parse(f.ia_json) as { vence?: unknown }).vence);
  } catch {
    return null;
  }
}

function leerJson(texto: string | undefined): unknown {
  if (!texto) return null;
  try {
    return JSON.parse(texto) as unknown;
  } catch {
    return null;
  }
}

/**
 * C-FECHA-GUARDADA, relleno con IA: vuelve a leer la cédula ya subida de un conductor (salvo que
 * haya elegido revisión solo por una persona). La misma llamada de siempre, con el modelo barato aprobado y su
 * presupuesto diario. Devuelve si hubo lectura.
 */
export async function releerCedula(env: Env, db: D1Database, c: CedulaPorLeer): Promise<boolean> {
  if (!(await permisoIaVigente(db, c.conductorId))) return false;
  const img = await leerImagen(env, c.clave);
  if (!img) return false;
  const g = await graciaDe(db, c.conductorId);
  const ia = await comprobarFoto(env, db, {
    paso: 'doc_frente',
    pais: g.pais,
    ingles: false,
    imagen: img,
    intentos: 0,
  });
  if (!ia.lectura) return false;
  // La fecha queda pedida aunque no se viera, para no volver a leer la misma foto.
  const json = JSON.stringify({ ...ia.lectura, nacimiento: ia.lectura.nacimiento ?? '' });
  if (c.fotoId)
    await db
      .prepare(
        "UPDATE verificacion_fotos SET ia_color = ?, ia_clase = ?, ia_confianza = ?, ia_json = ?, ia_motivo = '' WHERE id = ?",
      )
      .bind(ia.color, ia.clase, ia.confianza, json, c.fotoId)
      .run();
  else
    await db
      .prepare(
        `INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, ia_color, ia_clase, ia_confianza, ia_json)
         VALUES (?, ?, 'doc_frente', ?, ?, ?, ?, ?, ?)`,
      )
      .bind(nuevoId(), c.conductorId, c.clave, g.pais, ia.color, ia.clase, ia.confianza, json)
      .run();
  return true;
}

async function leerImagen(env: Env, clave: string) {
  const obj = await env.BUCKET?.get(clave);
  if (!obj) return null;
  return {
    bytes: new Uint8Array(await obj.arrayBuffer()),
    mime: obj.httpMetadata?.contentType ?? 'image/jpeg',
  };
}

/**
 * C-LLEGA-SOLO-A-REVISION (23 nov 2026, Richard: «si ya todo está en el servidor, no es necesario que
 * vuelva a entrar y le dé enviar… estamos trabajando con una persona que no tiene contacto con
 * nosotros»). Reemplaza «nada se manda a revisión solo» (C-VERIFICACION-ASISTENTE). En cuanto un papel
 * tiene TODAS sus fotos vigentes, va a revisión: el mismo efecto que tocar «Enviar a revisión». Papel
 * por papel; la identidad (documento + cara) va junta y solo con el consentimiento ya aceptado. Nada
 * de esto aprueba nada: siempre decide una persona.
 */
type Estado = Awaited<ReturnType<typeof estadoVerificacion>>;
const LISTO = new Set<EstadoPapel>(['por_enviar', 'en_revision', 'aprobado']);

/** Lo que se manda (o no) de un conductor, a partir de su estado. Sin escribir nada. */
function queSeEnvia(e: Estado) {
  const estado = (papel: PapelDelConductor) => e.papeles.find((p) => p.papel === papel)?.estado;
  const listo = (papel: PapelDelConductor) => {
    const x = estado(papel);
    return x === undefined || LISTO.has(x);
  };
  const porEnviar = (papel: PapelDelConductor) => estado(papel) === 'por_enviar';
  return {
    // La identidad va completa (documento y cara) y con el consentimiento de la cara ya aceptado.
    identidad:
      e.consentimiento &&
      listo('identidad') &&
      listo('cara') &&
      (porEnviar('identidad') || porEnviar('cara')),
    licencia: porEnviar('licencia') ? e.fotos.get('licencia_frente') : undefined,
    seguro: porEnviar('seguro') && e.vehiculo ? e.fotos.get('seguro') : undefined,
  };
}

/** Los pedidos de la cédula y la cara que cuentan para una identidad rechazada (`k` es su verificación). */
const PEDIDO_TRAS_RECHAZO = `p.clave IN ('cedula', 'cara') AND (p.resuelto_en IS NULL
  OR p.creado_en >= COALESCE(k.revisado_en, '') OR p.resuelto_en >= COALESCE(k.revisado_en, ''))`;

/**
 * C-PEDIDO-SE-SUBE (27 dic 2026) — todos los países. Identidad rechazada a la que se le pidió SOLO la
 * cédula o SOLO la cara: al llegar lo pedido va a revisión sola. Antes esperaba también una foto nueva de lo
 * que nadie pidió, y se quedaba sin enviar hasta que la persona tocara un botón que no sabía que existía.
 * Todo lo pedido tiene que haber llegado, y lo no pedido tiene que estar. Rechazada sin decir qué foto, no:
 * ahí la mala puede ser la otra. El permiso ya lo dio al mandarla la primera vez.
 */
async function identidadPedidaCompleta(
  db: D1Database,
  conductorId: string,
  e: Estado,
): Promise<boolean> {
  const k = e.kyc;
  if (k?.estado !== 'rechazado') return false;
  const { results } = await db
    .prepare(
      `SELECT DISTINCT p.clave FROM kyc k JOIN pedidos_reemplazo p ON p.conductor_id = k.usuario_id
        WHERE k.usuario_id = ? AND ${PEDIDO_TRAS_RECHAZO}`,
    )
    .bind(conductorId)
    .all<{ clave: string }>();
  const pedidos = new Set(results.map((x) => PAPEL_DE_PEDIDO.get(x.clave)));
  if (!pedidos.size) return false;
  const guardada = new Map([
    ['doc_frente', k.doc_frente],
    ['doc_reverso', k.doc_reverso],
    ['cara', k.selfie],
  ]);
  return e.papeles
    .filter((p) => p.papel === 'identidad' || p.papel === 'cara')
    .every((p) =>
      pedidos.has(p.papel)
        ? p.estado === 'por_enviar'
        : p.pasos.every((x) => {
            const f = e.fotos.get(x);
            return f ? f.estado === 'vigente' : Boolean(guardada.get(x));
          }),
    );
}

/** Las escrituras de enviar a revisión: las mismas para el botón y para el envío solo. */
function sentenciasDeEnvio(
  db: D1Database,
  conductorId: string,
  e: Estado,
  q: ReturnType<typeof queSeEnvia>,
): D1PreparedStatement[] {
  const sentencias: D1PreparedStatement[] = [];
  if (q.identidad)
    sentencias.push(
      db
        .prepare(
          "UPDATE kyc SET estado = 'pendiente', motivo = '', doc_tipo = 'identificacion', enviado_en = datetime('now') WHERE usuario_id = ? AND estado != 'aprobado'",
        )
        .bind(conductorId),
    );
  if (q.licencia)
    sentencias.push(
      db
        .prepare(
          "UPDATE conductor_documentos SET estado = 'reemplazado' WHERE conductor_id = ? AND tipo = ? AND estado IN ('pendiente', 'rechazado')",
        )
        .bind(conductorId, e.tipoLicencia),
      db
        .prepare(
          'INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, vence_en) VALUES (?, ?, ?, ?, ?)',
        )
        .bind(nuevoId(), conductorId, e.tipoLicencia, q.licencia.clave, venceLeido(q.licencia)),
    );
  if (q.seguro && e.vehiculo)
    // C-SEGURO-UNICO (12 dic 2026): un solo papel, el seguro.
    for (const tipo of [PAPEL_SEGURO])
      sentencias.push(
        db
          .prepare(
            "UPDATE vehiculo_documentos SET estado = 'reemplazado' WHERE vehiculo_id = ? AND tipo = ? AND estado IN ('pendiente', 'rechazado')",
          )
          .bind(e.vehiculo.id, tipo),
        db
          .prepare(
            'INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, vence_en) VALUES (?, ?, ?, ?, ?)',
          )
          .bind(nuevoId(), e.vehiculo.id, tipo, q.seguro.clave, venceLeido(q.seguro)),
      );
  return sentencias;
}

/**
 * El flujo viejo de «Mis datos» (kyc sin las fotos del asistente): con el documento (y su reverso
 * donde se pide), la cara y el consentimiento, la identidad va a revisión. Solo la primera vez.
 */
async function sentenciaKycViejo(db: D1Database, conductorId: string) {
  const [k, g] = await Promise.all([
    db
      .prepare(
        `SELECT doc_frente, doc_reverso, selfie, consentimiento_en FROM kyc
          WHERE usuario_id = ? AND estado = 'sin_enviar' AND enviado_en IS NULL`,
      )
      .bind(conductorId)
      .first<{
        doc_frente: string | null;
        doc_reverso: string | null;
        selfie: string | null;
        consentimiento_en: string | null;
      }>(),
    graciaDe(db, conductorId),
  ]);
  if (!k?.doc_frente || !k.selfie || !k.consentimiento_en) return null;
  if (pideReversoDocumento(g.politica) && !k.doc_reverso) return null;
  return db
    .prepare(
      "UPDATE kyc SET estado = 'pendiente', motivo = '', doc_tipo = CASE WHEN doc_tipo = '' THEN 'identificacion' ELSE doc_tipo END, enviado_en = datetime('now') WHERE usuario_id = ? AND estado = 'sin_enviar' AND enviado_en IS NULL",
    )
    .bind(conductorId);
}

export type EnvioSolo = {
  identidad: boolean;
  licencia: boolean;
  seguro: boolean;
  vehiculos: number;
};

/**
 * Manda a revisión, solo, todo lo que el conductor ya tiene completo y sin enviar (identidad,
 * licencia, seguro y sus vehículos). Solo escribe lo que cambia; si no hay nada, no escribe. Lo usan
 * la subida de cada foto, la del documento del vehículo y la reparación de las cuentas que ya estaban
 * así. `kycViejo: false` deja quieto el flujo viejo (cuando el motor automático espera sus tomas).
 */
export async function llegaSoloARevision(
  db: D1Database,
  conductorId: string,
  op: { kycViejo?: boolean } = {},
): Promise<EnvioSolo> {
  const e = await estadoVerificacion(db, conductorId);
  const q = queSeEnvia(e);
  if (!q.identidad) q.identidad = await identidadPedidaCompleta(db, conductorId, e);
  const sentencias = sentenciasDeEnvio(db, conductorId, e, q);
  const viejo =
    !q.identidad && op.kycViejo !== false ? await sentenciaKycViejo(db, conductorId) : null;
  if (viejo) sentencias.push(viejo);
  if (sentencias.length) await db.batch(sentencias);
  const vehiculos = await vehiculosSoloARevision(db, conductorId);
  return {
    identidad: Boolean(q.identidad || viejo),
    licencia: Boolean(q.licencia),
    seguro: Boolean(q.seguro),
    vehiculos,
  };
}

/**
 * La comparación de la cara con la del documento, guardada (con permiso; sin él queda `sin_ia`).
 * Devuelve false si le falta una de las dos fotos: no hay qué comparar.
 */
async function compararYGuardarCara(
  env: Env,
  db: D1Database,
  conductorId: string,
  e: Estado,
): Promise<boolean> {
  const cara = e.fotos.get('cara');
  const frente = e.fotos.get('doc_frente');
  if (!cara || !frente) return false;
  // C-LECTURA-SIN-CASILLA: la comparación de la cara también se hace sola, salvo para quien eligió
  // revisión solo por una persona.
  const conPermiso = await permisoIaVigente(db, conductorId);
  const [a, b] = conPermiso
    ? await Promise.all([leerImagen(env, cara.clave), leerImagen(env, frente.clave)])
    : [null, null];
  const r =
    a && b
      ? await compararCaras(env, db, { cara: a, documento: b })
      : { resultado: 'sin_ia' as const, confianza: null, color: 'sin_ia' as const };
  await db
    .prepare(
      `INSERT INTO verificacion_caras (conductor_id, resultado, confianza, color) VALUES (?, ?, ?, ?)
       ON CONFLICT(conductor_id) DO UPDATE SET resultado = excluded.resultado,
         confianza = excluded.confianza, color = excluded.color, comparado_en = datetime('now')`,
    )
    .bind(conductorId, r.resultado, r.confianza, r.color)
    .run();
  return true;
}

/**
 * C-CARA-PENDIENTE (13 dic 2026, fallo real: 75 identidades con la cédula ya leída en verde esperaron a
 * una persona porque la comparación de la cara nunca se rehízo) — todos los países.
 *
 * Deja al día la identidad de UN conductor con lo que ya subió: si su identidad sigue por decidir y la
 * comparación de la cara falta o quedó sin hacer (`sin_ia`: no había permiso, tope del día o fallo del
 * lector), la hace ahora; y después corre la aprobación automática para esa persona. La llaman la
 * relectura de fotos (cada vez que lee algo) y la tarea del reloj que recoge las que quedaron atrás.
 * Con todo al día no llama a la IA: son dos lecturas chicas.
 */
export async function ponerAlDiaIdentidad(
  env: Env,
  db: D1Database,
  conductorId: string,
): Promise<{ comparada: boolean; aprobada: boolean }> {
  const f = await db
    .prepare(
      `SELECT k.estado, (SELECT vc.resultado FROM verificacion_caras vc WHERE vc.conductor_id = k.usuario_id) AS cara
         FROM kyc k WHERE k.usuario_id = ?`,
    )
    .bind(conductorId)
    .first<{ estado: string; cara: string | null }>();
  let comparada = false;
  if (f?.estado === 'pendiente' && (!f.cara || f.cara === 'sin_ia'))
    comparada = await compararYGuardarCara(
      env,
      db,
      conductorId,
      await estadoVerificacion(db, conductorId),
    );
  const robot = await (
    await import('../robotIdentidad')
  )
    .correrRobotIdentidad(env, db, { soloId: conductorId })
    .catch((err: unknown) => {
      console.error('verificación: robot de identidad (al día)', err);
      return null;
    });
  return { comparada, aprobada: Boolean(robot?.aprobadas.includes(conductorId)) };
}

/** Lo que sigue a una identidad enviada: la comparación de la cara (con permiso) y el aviso al equipo. */
async function despuesDeEnviarIdentidad(
  env: Env,
  db: D1Database,
  u: { id: string; nombre: string },
  e: Estado,
) {
  await compararYGuardarCara(env, db, u.id, e);
  // C-ROBOT-IDENTIDAD: con la cara ya comparada, si todo está en verde el robot la aprueba al instante
  // (con lo guardado, sin volver a llamar a la IA). Apagado, solo lee su interruptor.
  const robot = await (
    await import('../robotIdentidad')
  )
    // C-SEGUNDA-MIRADA: aquí el conductor está esperando; la segunda mirada la hace la vuelta de la hora.
    .correrRobotIdentidad(env, db, { soloId: u.id, sinSegunda: true })
    .catch((err: unknown) => {
      console.error('verificación: robot de identidad', err);
      return null;
    });
  if (robot?.aprobadas.includes(u.id)) return;
  // C-VERIFICACIONES-EN-VIVO: UN correo por persona cuando queda lista (no uno por foto).
  await avisarVerificacionLista(env, u.id).catch((err: unknown) =>
    console.error('verificación: aviso al equipo', err),
  );
}

/** El envío solo de una subida, con lo que le sigue (aviso y comparación de la cara). */
export async function enviarSoloTrasSubir(
  env: Env,
  db: D1Database,
  u: { id: string; nombre: string },
  op: { kycViejo?: boolean } = {},
) {
  const r = await llegaSoloARevision(db, u.id, op);
  if (r.identidad)
    await despuesDeEnviarIdentidad(env, db, u, await estadoVerificacion(db, u.id)).catch(
      (err: unknown) => console.error('verificación: después del envío solo', err),
    );
  // C-KYC-AUTO: la licencia, el seguro o el vehículo que acaban de llegar a revisión se deciden al
  // instante con lo guardado (lo claro se aprueba; la foto mala se le pide otra vez en el momento).
  // Apagado, solo lee su interruptor. La identidad ya pasó por su propio camino, arriba.
  else if (r.licencia || r.seguro || r.vehiculos)
    await (
      await import('../robotIdentidad')
    )
      .correrRobotIdentidad(env, db, { soloId: u.id, sinSegunda: true })
      .catch((err: unknown) => console.error('verificación: revisión automática', err));
  return r;
}

export const CLAVE_PEDIDAS_EXPEDIENTE = 'verificacion:pedidas_expediente_anotadas';

/**
 * C-PEDIDO-SE-SUBE: lo que se pidió desde el expediente antes de este arreglo solo quedó en la auditoría.
 * Una sola vez, se anota como pedido ya cerrado lo que tiene una foto posterior sin mirar, para que salga
 * en la cola. No abre plazo ni pausa, no avisa a nadie y no toca ninguna foto.
 */
async function anotarPedidasDelExpediente(db: D1Database): Promise<void> {
  const ya = await db
    .prepare('SELECT 1 FROM config WHERE clave = ?')
    .bind(CLAVE_PEDIDAS_EXPEDIENTE)
    .first();
  if (ya) return;
  const paso = "json_extract(a.despues_json, '$.paso')";
  await db.batch([
    db.prepare(
      `INSERT OR IGNORE INTO pedidos_reemplazo (id, conductor_id, clave, motivo, vence_en, creado_por, creado_en, resuelto_en)
       SELECT 'exp-' || a.id, u.id,
              CASE ${paso} WHEN 'cara' THEN 'cara' WHEN 'seguro' THEN 'seguro'
                WHEN 'doc_frente' THEN 'cedula' WHEN 'doc_reverso' THEN 'cedula' ELSE 'licencia' END,
              COALESCE(json_extract(a.despues_json, '$.motivo'), ''), a.creado_en, a.actor_id, a.creado_en, a.creado_en
         FROM auditoria_admin a JOIN usuarios u ON u.id = substr(a.objeto, 11)
        WHERE a.accion = 'verificacion.pedir_foto' AND a.objeto LIKE 'conductor:%'
          AND ${paso} IN ('doc_frente', 'doc_reverso', 'cara', 'licencia_frente', 'licencia_reverso', 'seguro')
          AND EXISTS (SELECT 1 FROM verificacion_fotos f WHERE f.conductor_id = u.id AND f.paso = ${paso}
                AND f.estado = 'vigente' AND f.decision = '' AND f.creado_en >= a.creado_en)`,
    ),
    db
      .prepare("INSERT OR IGNORE INTO config (clave, valor) VALUES (?, datetime('now'))")
      .bind(CLAVE_PEDIDAS_EXPEDIENTE),
  ]);
}

/** Cuántas recoge el reloj por vuelta, y lo que escribe cada una (envío, comparación, aviso y decisión). */
export const LOTE_IDENTIDADES_PEDIDAS = 10;
export const PRESUPUESTO_IDENTIDADES_PEDIDAS = LOTE_IDENTIDADES_PEDIDAS * 10;

/**
 * C-PEDIDO-SE-SUBE: las identidades rechazadas cuya foto pedida ya había llegado antes de este arreglo. Las
 * manda el reloj con el mismo envío de siempre. Devuelve cuántas envió; sin ninguna, no escribe.
 */
export async function enviarIdentidadesPedidas(env: Env, db: D1Database): Promise<number> {
  await anotarPedidasDelExpediente(db);
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre FROM kyc k JOIN usuarios u ON u.id = k.usuario_id
        WHERE k.estado = 'rechazado' AND u.rol = 'repartidor' AND u.activo = 1
          AND EXISTS (SELECT 1 FROM verificacion_fotos f WHERE f.conductor_id = k.usuario_id
                       AND f.paso IN ('doc_frente', 'cara') AND f.estado = 'vigente'
                       AND f.creado_en > COALESCE(k.enviado_en, ''))
          AND NOT EXISTS (SELECT 1 FROM verificacion_fotos f WHERE f.conductor_id = k.usuario_id
                       AND f.paso IN ('doc_frente', 'cara') AND f.estado = 'repetir')
          AND EXISTS (SELECT 1 FROM pedidos_reemplazo p WHERE p.conductor_id = k.usuario_id AND ${PEDIDO_TRAS_RECHAZO})
        ORDER BY k.revisado_en DESC LIMIT 100`,
    )
    .all<{ id: string; nombre: string }>();
  let enviadas = 0;
  for (const u of results) {
    if (enviadas >= LOTE_IDENTIDADES_PEDIDAS) break;
    try {
      if ((await enviarSoloTrasSubir(env, db, u, { kycViejo: false })).identidad) enviadas += 1;
    } catch (e) {
      console.error('identidad pedida: no se pudo enviar', u.id, String(e));
    }
  }
  return enviadas;
}

/**
 * «Enviar a revisión» (el botón de la app). Con C-LLEGA-SOLO-A-REVISION casi siempre ya está todo
 * enviado: responde bien sin escribir nada. Sigue diciendo qué falta si falta algo.
 */
verificacionConductor.post('/conductor/verificacion/enviar', async (c) => {
  const u = exigir(c, 'repartidor');
  if ((await asegurarMarcaIphone(base(c), u.id, c.req)) === 'fallo')
    throw new ErrorDatos('No pudimos enviar tu verificación. Inténtalo otra vez.', undefined, 503);
  const db = base(c);
  const e = await estadoVerificacion(db, u.id);
  const falta = e.pasos.find((p) => e.fotos.get(p)?.estado !== 'vigente');
  const aprobado = (papel: PapelDelConductor) =>
    e.papeles.find((p) => p.papel === papel)?.estado === 'aprobado';
  if (falta && !aprobado(papelDePaso(falta)))
    throw new ErrorDatos('Faltan fotos por tomar antes de enviar.', falta, 422);
  const q = queSeEnvia(e);
  // El botón manda la identidad aunque falte el consentimiento, como antes (la cara ya lo exige).
  const conBoton = {
    ...q,
    identidad:
      q.identidad ||
      e.papeles.some(
        (p) => (p.papel === 'identidad' || p.papel === 'cara') && p.estado === 'por_enviar',
      ),
  };
  const sentencias = sentenciasDeEnvio(db, u.id, e, conBoton);
  if (!sentencias.length) return c.json({ ok: true, enviados: 0 });
  await db.batch(sentencias);
  await vehiculosSoloARevision(db, u.id);
  if (conBoton.identidad) await despuesDeEnviarIdentidad(c.env, db, u, e);
  return c.json({ ok: true, enviados: sentencias.length });
});

// ───────────────────────── Lo que anota la decisión de una persona ─────────────────────────

const T_VERIFICADO = (i: Idioma) =>
  i === 'en'
    ? {
        titulo: 'We verified your documents',
        cuerpo: 'Everything is approved. Thank you for completing your profile on Divoox Driver.',
      }
    : {
        titulo: 'Verificamos tus documentos',
        cuerpo: 'Todo quedó aprobado. Gracias por completar tu perfil en Divoox Driver.',
      };

/**
 * Una persona aprobó o rechazó un papel: queda al lado de lo que había dicho la IA (de ahí sale el
 * acierto). Y si con eso ya tiene TODO aprobado, se le avisa una sola vez («Verificamos tus
 * documentos») y su plazo se cierra.
 */
export async function anotarDecisionHumana(
  env: Env,
  db: D1Database,
  d: {
    conductorId: string;
    papel: PapelDelConductor[];
    decision: 'aprobado' | 'rechazado';
    por: string;
  },
) {
  const pasos = PASOS_VERIFICACION.filter((p) => d.papel.includes(papelDePaso(p)));
  if (!pasos.length) return;
  await db
    .prepare(
      `UPDATE verificacion_fotos SET decision = ?, decidido_por = ?, decidido_en = datetime('now')
        WHERE conductor_id = ? AND estado = 'vigente' AND paso IN (${pasos.map(() => '?').join(',')})`,
    )
    .bind(d.decision, d.por, d.conductorId, ...pasos)
    .run();
  if (d.decision !== 'aprobado') return;
  const e = await estadoVerificacion(db, d.conductorId);
  if (e.aprobados !== e.papeles.length) return;
  const r = await db
    .prepare('INSERT OR IGNORE INTO verificacion_avisos (conductor_id) VALUES (?)')
    .bind(d.conductorId)
    .run();
  if (!r.meta.changes) return;
  await notificar(env, db, { id: d.conductorId, app: 'repartidor' }, (i) => ({
    ...T_VERIFICADO(i),
    datos: { tipo: 'papeles' },
  })).catch((err: unknown) => console.error('verificación: aviso', err));
  const u = await db
    .prepare('SELECT correo, idioma FROM usuarios WHERE id = ?')
    .bind(d.conductorId)
    .first<{ correo: string; idioma: string }>();
  if (u?.correo) {
    const i: Idioma = u.idioma === 'en' ? 'en' : 'es';
    const t = T_VERIFICADO(i);
    await enviarCorreo(env, {
      de: 'avisos',
      para: u.correo,
      asunto: t.titulo,
      texto: t.cuerpo,
      idioma: i,
    }).catch((err: unknown) => console.error('verificación: correo', err));
  }
}

// ───────────────────────── La tarea diaria del plazo ─────────────────────────

/** ¿Ya puede trabajar con la regla completa, sin plazo? Entonces el plazo se cierra. */
export async function plazoCumplido(db: D1Database, conductorId: string) {
  // C-SEGURO-NO-FRENA-MOTO: con su moto o su carro sin sus dos papeles aprobados, el plazo le hace falta.
  if (
    await db
      .prepare(`SELECT 1 FROM (SELECT ? AS id) yo WHERE ${vehiculoNecesitaPlazoSql('yo.id')}`)
      .bind(conductorId)
      .first()
  )
    return false;
  // El plazo ya no le hace falta cuando todo lo que puede activar gracias a él también lo puede
  // activar con la regla entera. (No basta «algún servicio»: Comida no exige casi nada y cerraría
  // el plazo de quien todavía depende de él para Moto o Carro.)
  const [con, sin] = await Promise.all([
    estadoDelConductor(db, conductorId, false, Number.MAX_SAFE_INTEGER),
    estadoDelConductor(db, conductorId, false, Number.MAX_SAFE_INTEGER, { sinPlazo: true }),
  ]);
  const entera = new Set(sin.servicios.filter((s) => s.puedeActivar).map((s) => s.servicioId));
  // C-PLAZO-HABILITA-SOLO: solo los servicios que se reparten. Una ambulancia es un directorio (nadie la
  // «habilita»): contarla dejaba sin cerrar el plazo de todo el que maneja un carro.
  const conPlazo = con.servicios.filter((s) => s.puedeActivar && esServicioAlMomento(s.servicioId));
  if (!conPlazo.length || !conPlazo.every((s) => entera.has(s.servicioId))) return false;

  // La app puede mostrar un servicio activable aunque el reparto exija otro documento.
  // Simular el cierre solo en esta lectura, sin modificar el plazo ni exigir conexión.
  const aptos = sqlAptos(undefined, 'persona');
  const perdida = await db
    .prepare(
      `WITH persona AS (SELECT ? AS id),
      actuales AS (${aptos}),
      definitivos AS (
        WITH plazo_papeles AS (SELECT * FROM main.plazo_papeles WHERE 0)
        ${aptos}
      )
      SELECT servicio_id FROM (SELECT servicio_id FROM actuales
                               EXCEPT SELECT servicio_id FROM definitivos)
       -- Solo lo que su vehículo hace de verdad: la vista no mira la carrocería y daba Motocarga por
       -- «perdida» a cualquier moto (C-PLAZO-HABILITA-SOLO).
       WHERE servicio_id IN (SELECT value FROM json_each(?)) LIMIT 1`,
    )
    .bind(conductorId, JSON.stringify(conPlazo.map((s) => s.servicioId)))
    .first();
  return !perdida;
}

/** La vuelta diaria del plazo (la llama el reloj en su vuelta de cada hora; corre una vez al día). */
export async function correrPlazoPapeles(env: Env, db: D1Database) {
  if (new Date().getUTCHours() !== HORA_RECORDATORIOS_UTC) return 0;
  return recordarPlazos(env, db, async (id) => {
    // C-PLAZO-HABILITA-SOLO: antes de decidir si se le recuerda o se le pausa, quien ya lo tiene todo
    // aprobado queda habilitado (y su plazo se cierra como completo, sin ningún aviso).
    await habilitarConPapelesCompletos(db, id);
    return situacionDelPlazo(db, id);
  });
}

/**
 * Cómo va el plazo de un conductor. C-PAPELES-POR-PAIS: con la lista de su país encendida, cumplir la
 * regla entera no cierra el plazo mientras le falte SUBIR un papel que «solo se pide» (los que ya subió
 * y revisa el equipo no cuentan: la demora es nuestra).
 */
export async function situacionDelPlazo(db: D1Database, id: string): Promise<SituacionPlazo> {
  if (await plazoCumplido(db, id)) {
    const delPais = await papelesPaisQueFaltan(db, id);
    return delPais?.some((p) => p.estado === 'falta') ? 'faltan_pedidos' : 'completo';
  }
  // C-PLAZO-AVISA-LO-QUE-FALTA: «subió todo» habla de las fotos del asistente; el reparto además exige el
  // registro y el seguro del vehículo. Si falta subirlos, le toca a él: se le avisa y el plazo no se alarga.
  if (!(await estadoVerificacion(db, id)).subioTodo) return 'falta';
  return (await faltaSubirPapelDelReparto(db, id)) ? 'falta' : 'subio_todo';
}

// ───────────────────────── El equipo (superadmin) ─────────────────────────

verificacionConductor.get('/admin/verificacion/:id', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  const persona = await db
    .prepare("SELECT nombre FROM usuarios WHERE id = ? AND rol = 'repartidor'")
    .bind(id)
    .first<{ nombre: string }>();
  if (!persona) throw new ErrorDatos('No encontramos a esa persona.', undefined, 404);
  const [g, e, caras, otras] = await Promise.all([
    graciaDe(db, id),
    estadoVerificacion(db, id),
    db
      .prepare(
        'SELECT resultado, confianza, color, comparado_en AS comparadoEn FROM verificacion_caras WHERE conductor_id = ?',
      )
      .bind(id)
      .first(),
    fotosDeOtrosCaminos(db, id),
  ]);
  const papelDe = new Map(e.papeles.map((p) => [p.papel, p.estado]));
  return c.json({
    nombre: persona.nombre,
    pais: g.pais,
    plazo: {
      estado: g.estado,
      venceEn: g.venceEn,
      dias: g.venceEn && g.estado === 'en_plazo' ? diasRestantes(g.venceEn) : 0,
    },
    papeles: e.papeles,
    caras: caras ?? null,
    // C-LICENCIA-REVERSO-OPCIONAL: el reverso opcional se ve solo si lo subió (nunca como hueco).
    fotos: [...e.pasos, ...e.opcionales.filter((p) => e.fotos.has(p))].map((paso) => {
      const f = e.fotos.get(paso);
      const otra = f ? {} : otraFotoDe(paso, e.tipoLicencia, otras, e.vehiculo?.id ?? null, id);
      const lectura = leerJson(f?.ia_json);
      return {
        paso,
        papel: papelDePaso(paso),
        opcional: e.opcionales.includes(paso),
        foto: f
          ? {
              id: f.id,
              estado: f.estado,
              motivo: f.motivo,
              insistio: f.insistio === 1,
              color: f.ia_color,
              clase: f.ia_clase,
              confianza: f.ia_confianza,
              lectura,
              decision: f.decision,
              creadoEn: f.creado_en,
            }
          : null,
        // C-FOTO-DICE-LA-VERDAD: sin foto del asistente, la que llegó por otro camino (la verificación
        // de identidad o «Tus papeles»). Y si su papel está aprobado sin ninguna foto, se dice.
        ...otra,
        aprobadoSinFoto:
          !f && !otra.otraFoto && !otra.enUnaFoto && papelDe.get(papelDePaso(paso)) === 'aprobado',
      };
    }),
  });
});

/**
 * C-FOTO-DICE-LA-VERDAD (25 nov 2026, Richard: «Licencia: Aprobado» con las fotos «Todavía no la
 * tomó» y el registro «Foto de la licencia: hecho») — todos los países. La licencia, el documento y
 * el seguro pueden haber llegado por otro camino que el asistente de fotos: la verificación de
 * identidad (`kyc`), «Tus papeles» (`conductor_documentos`) o los papeles del vehículo. Solo lee.
 */
export async function fotosDeOtrosCaminos(db: D1Database, id: string) {
  const [k, papeles, seguro] = await db.batch([
    db
      .prepare(
        `SELECT doc_tipo, doc_frente IS NOT NULL AS frente, doc_reverso IS NOT NULL AS reverso,
                selfie IS NOT NULL AS cara FROM kyc WHERE usuario_id = ?`,
      )
      .bind(id),
    db
      .prepare(
        `SELECT id, tipo FROM conductor_documentos WHERE conductor_id = ?
            AND tipo IN ('licencia_moto', 'licencia_conducir') AND estado != 'reemplazado'
          ORDER BY creado_en DESC LIMIT 4`,
      )
      .bind(id),
    db
      .prepare(
        `SELECT d.id, d.vehiculo_id AS vehiculo FROM vehiculo_documentos d JOIN vehiculos v ON v.id = d.vehiculo_id
          WHERE v.conductor_id = ? AND d.tipo = 'seguro' AND d.estado != 'reemplazado'
          ORDER BY d.creado_en DESC LIMIT 4`,
      )
      .bind(id),
  ]);
  const kyc = k?.results.at(0) as
    { doc_tipo: string; frente: number; reverso: number; cara: number } | undefined;
  return {
    kyc: kyc ?? null,
    papeles: (papeles?.results ?? []) as { id: string; tipo: string }[],
    seguros: (seguro?.results ?? []) as { id: string; vehiculo: string }[],
  };
}

type OtraFoto = { url: string; origen: 'identidad' | 'papeles' | 'vehiculo' };

export function otraFotoDe(
  paso: PasoVerificacion,
  tipoLicencia: string,
  o: Awaited<ReturnType<typeof fotosDeOtrosCaminos>>,
  vehiculoId: string | null,
  id: string,
): { otraFoto?: OtraFoto; enUnaFoto?: boolean } {
  const kyc = (pieza: string): OtraFoto => ({
    url: `/datos/admin/kyc/${encodeURIComponent(id)}/foto/${pieza}`,
    origen: 'identidad',
  });
  const lic = o.papeles.find((p) => p.tipo === tipoLicencia) ?? null;
  const esLicencia = o.kyc?.doc_tipo === 'licencia';
  switch (paso) {
    case 'cara':
      return Number(o.kyc?.cara) ? { otraFoto: kyc('selfie') } : {};
    case 'doc_frente':
      return Number(o.kyc?.frente) ? { otraFoto: kyc('doc_frente') } : {};
    case 'doc_reverso':
      return Number(o.kyc?.reverso) ? { otraFoto: kyc('doc_reverso') } : {};
    case 'licencia_frente':
      if (lic)
        return {
          otraFoto: {
            url: `/datos/admin/papeles-conductor/${encodeURIComponent(lic.id)}/archivo`,
            origen: 'papeles',
          },
        };
      return esLicencia && Number(o.kyc?.frente) ? { otraFoto: kyc('doc_frente') } : {};
    case 'licencia_reverso':
      // «Tus papeles» recibe la licencia en UNA foto: el reverso no falta, va en esa misma.
      if (lic) return { enUnaFoto: true };
      return esLicencia && Number(o.kyc?.reverso) ? { otraFoto: kyc('doc_reverso') } : {};
    case 'seguro': {
      const s = o.seguros.find((x) => !vehiculoId || x.vehiculo === vehiculoId) ?? null;
      return s
        ? {
            otraFoto: {
              url: `/datos/admin/vehiculos/${encodeURIComponent(s.vehiculo)}/documentos/${encodeURIComponent(s.id)}/archivo`,
              origen: 'vehiculo',
            },
          }
        : {};
    }
    default:
      return {};
  }
}

verificacionConductor.get('/admin/verificacion/:id/foto/:foto', async (c) => {
  exigir(c, 'admin');
  const f = await base(c)
    .prepare('SELECT clave FROM verificacion_fotos WHERE id = ? AND conductor_id = ?')
    .bind(c.req.param('foto'), c.req.param('id'))
    .first<{ clave: string }>();
  // C-FICHA-MINIATURAS: «?mini=1» entrega la copia de tarjeta, si ya existe.
  return servir(c, f?.clave, pideMini(c));
});

/** C-FICHA-MINIATURAS: el navegador del equipo deja la copia de tarjeta de esa foto (una vez). */
verificacionConductor.post('/admin/verificacion/:id/foto/:foto/miniatura', async (c) => {
  exigir(c, 'admin');
  const f = await base(c)
    .prepare('SELECT clave FROM verificacion_fotos WHERE id = ? AND conductor_id = ?')
    .bind(c.req.param('foto'), c.req.param('id'))
    .first<{ clave: string }>();
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  return c.json(await guardarMiniDoc(c.env.BUCKET, f?.clave, bytes), 201);
});

/** Pedir de nuevo UNA sola foto, con motivo. Al conductor le llega qué repetir. */
verificacionConductor.post('/admin/verificacion/:id/pedir-foto', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      paso: z.enum(PASOS_VERIFICACION),
      motivo: z.string().trim().min(3).max(200),
    }),
  );
  const db = base(c);
  const id = c.req.param('id');
  if (!(await estadoVerificacion(db, id)).pasos.includes(d.paso))
    throw new ErrorDatos('Esa foto no se pide en el país de esta persona.', 'paso', 409);
  const r = await db
    .prepare(
      "UPDATE verificacion_fotos SET estado = 'repetir', motivo = ? WHERE conductor_id = ? AND paso = ? AND estado = 'vigente'",
    )
    .bind(d.motivo, id, d.paso)
    .run();
  if (!r.meta.changes) throw new ErrorDatos('No encontramos esa foto.', 'foto', 404);
  // C-PEDIDO-SE-SUBE: queda anotado que se pidió, ya cerrado (sin plazo ni pausa, como siempre por aquí):
  // así, al llegar, la foto entra en la cola aunque lo de antes siga aprobado.
  const clave = [...PAPEL_DE_PEDIDO].find(([, papel]) => papel === papelDePaso(d.paso))?.[0];
  if (clave)
    await db
      .prepare(
        `INSERT INTO pedidos_reemplazo (id, conductor_id, clave, motivo, vence_en, creado_por, resuelto_en)
         VALUES (?, ?, ?, ?, datetime('now'), ?, datetime('now'))`,
      )
      .bind(nuevoId(), id, clave, d.motivo, admin.id)
      .run();
  // C-REPETIR-CON-PEDIDO: y su pedido abierto, a nombre del robot: así no pausa a nadie al vencer (como
  // siempre por aquí; quién lo pidió queda en la fila de arriba y en la auditoría). Si ya había uno abierto
  // manda ese: puede llevar una pausa del equipo.
  // El reverso solo no lleva pedido: el pedido es del papel entero y le pediría también el frente.
  if (
    clave &&
    !d.paso.endsWith('_reverso') &&
    !(await pedidosAbiertos(db, id)).some((x) => x.clave === clave)
  ) {
    const { ROBOT_ID, asegurarCuentaRobot } = await import('../robotIdentidad');
    await asegurarCuentaRobot(db);
    await abrirPedido(db, {
      conductorId: id,
      clave,
      motivo: d.motivo,
      bloquear: false,
      actorId: ROBOT_ID,
    });
  }
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(admin.id, 'verificacion.pedir_foto', `conductor:${id}`, '{}', JSON.stringify(d))
    .run();
  await notificar(c.env, db, { id: id, app: 'repartidor' }, (i) =>
    i === 'en'
      ? {
          titulo: 'We need one photo again',
          cuerpo: `Open “Your documents” in Driver and retake it. Reason: ${d.motivo}`,
          datos: { tipo: 'papeles', paso: d.paso },
        }
      : {
          titulo: 'Necesitamos una foto otra vez',
          cuerpo: `Abre «Tus papeles» en Driver y tómala de nuevo. Motivo: ${d.motivo}`,
          datos: { tipo: 'papeles', paso: d.paso },
        },
  ).catch((err: unknown) => console.error('verificación: aviso de repetir', err));
  return c.json({ ok: true });
});

/** El equipo le da (o le vuelve a contar) el plazo a un conductor que ya existía. */
verificacionConductor.post('/admin/verificacion/:id/plazo', async (c) => {
  const admin = exigir(c, 'admin');
  const d = await leerCuerpo(c, z.object({ dias: z.number().int().min(1).max(90).optional() }));
  const db = base(c);
  const id = c.req.param('id');
  const dias = d.dias ?? (await politicaPlazo(db, (await graciaDe(db, id)).pais)).dias;
  if (dias <= 0)
    throw new ErrorDatos('El país de esta persona no tiene plazo de papeles.', 'dias', 409);
  if (!(await empezarPlazo(c.env, db, id, 'equipo', dias)))
    throw new ErrorDatos('No encontramos a esa persona.', undefined, 404);
  await db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(admin.id, 'verificacion.plazo', `conductor:${id}`, '{}', JSON.stringify({ dias }))
    .run();
  return c.json({ ok: true, dias });
});

/** Tablero de la IA: acierto por país y por foto, lo gastado hoy y el tope. */
verificacionConductor.get('/admin/verificacion-ia/tablero', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const [acierto, gasto] = await Promise.all([aciertoDeLaIa(db), gastoVerificacionHoy(db)]);
  return c.json({
    acierto,
    hoy: { ...gasto, topeMicrodolares: topeVerificacionMicro(c.env) },
  });
});

/**
 * C-IA-TODA-FOTO (21 nov 2026, caso del primer líder de El Vigía: sus fotos entraron por la
 * verificación vieja y la IA no las miró). Con el «sí» del conductor, TODA foto de documento o de cara
 * pasa por la comprobación automática, venga de la pantalla que venga, y queda en `verificacion_fotos`
 * (lo que la ficha muestra de cada foto). Sin el «sí», no sale hacia la IA; la revisa una persona.
 */
export async function revisarFotoKycConIa(
  env: Env,
  db: D1Database,
  u: { id: string; idioma?: string | null },
  pieza: string,
  imagen: { bytes: Uint8Array; mime: string },
  clave: string,
): Promise<void> {
  const paso =
    pieza === 'selfie' ? 'cara' : pieza === 'doc_frente' || pieza === 'doc_reverso' ? pieza : null;
  if (!paso || !(await permisoIaVigente(db, u.id))) return;
  const g = await graciaDe(db, u.id);
  const noSePide: readonly string[] = g.politica.sinReverso ?? [];
  if (noSePide.includes(paso)) return;
  const usados = await db
    .prepare(
      "SELECT count(*) AS n FROM verificacion_fotos WHERE conductor_id = ? AND paso = ? AND ia_color != 'sin_ia'",
    )
    .bind(u.id, paso)
    .first<{ n: number }>();
  const ia = await comprobarFoto(env, db, {
    paso,
    pais: g.pais,
    ingles: u.idioma === 'en',
    imagen: { bytes: imagen.bytes, mime: imagen.mime },
    intentos: Number(usados?.n ?? 0),
  });
  await db.batch([
    db
      .prepare(
        "UPDATE verificacion_fotos SET estado = 'reemplazada' WHERE conductor_id = ? AND paso = ? AND estado IN ('vigente', 'repetir')",
      )
      .bind(u.id, paso),
    db
      .prepare(
        `INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, ia_color, ia_clase, ia_confianza, ia_json, ia_motivo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        nuevoId(),
        u.id,
        paso,
        clave,
        g.pais,
        ia.color,
        ia.clase,
        ia.confianza,
        ia.lectura ? JSON.stringify(ia.lectura) : '',
        ia.motivo,
      ),
  ]);
  if (ia.lectura) await guardarDatosLeidos(db, u.id);
}

function leerJsonSeguro(texto: string | null | undefined): Record<string, unknown> | null {
  if (!texto) return null;
  try {
    const v = JSON.parse(texto) as unknown;
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

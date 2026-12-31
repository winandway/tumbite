import { idiomaDeZona } from '../idiomaCiudad';
import { flotaZona } from '../flotaZona';
import {
  type PersonaEquipo,
  buscarEnEquipo,
  contadoresDeTodos,
  contarEquipo,
  zBusquedaEquipo,
} from '../equipoLider';
import { delVehiculo, registrarContacto, seguimientoZona } from '../seguimientoZona';
import { buscarZona, casoZona, personaZona } from '../fichaZona';
import { pedirDeNuevo } from './activacion';
import { asegurarCuentaSistemaGerente } from '../cuentaSistemaGerente';
import { pedidosAbiertos } from '../pedidosReemplazo';
import { billeteraGerente } from '../billeteraGerente';
import { cargoDeUsuario } from '../gerentesZona';
import { TIPOS_OPERADOR, conductorDelTipo } from '../tipoOperador';
import { dineroDeConductores } from '../dineroConductor';
import { comerciosDelAgente, venderSaldoComercio } from '../ventaComercio';
import { Hono } from 'hono';
import type { Context } from 'hono';
import { z } from 'zod';
import {
  aE164,
  rutaPanelGerente,
  telefonoCanonico,
  zCelular,
  zNombreCompleto,
} from '@tumbite/compartido';
import {
  type Agente,
  COLUMNAS_AGENTE,
  CONCEPTOS_EQUIPO,
  type ExtraFondo,
  TOPES_AGENTE,
  VENTA_MINIMA,
  accionesDeAgente,
  anotarAccion,
  anotarEnAgente,
  buscarCobro,
  buscarConductor,
  cancelarCobroEfectivo,
  ciudadAgentes,
  ciudadesAgentes,
  estadoCobroEfectivo,
  historialAgente,
  listarAgentes,
  loTieneDelante,
  pagarCobro,
  pedirCobroEfectivo,
  resumenAgente,
  zonasDelAgente,
  vencerCobros,
  venderSaldo,
} from '../agentes';
import {
  agentesCerca,
  alertasAbiertas,
  asegurarLiquidacion,
  cajaAgente,
  cerrarDia,
  cierresDe,
  comisionBpDe,
  deshacerVenta,
  dobleFirmaDesde,
  exigirPin,
  firmarFondo,
  fondosPorFirmar,
  liquidacionesDe,
  marcarAlertaVista,
  pagarLiquidacion,
  pedirFondoGrande,
  ponerPin,
  tienePin,
} from '../agentesCaja';
import { MODOS_COMISION_SALDO, MODO_COMISION_FABRICA, bonoDeCarga } from '../saldoPrepagoGerente';
import { bienvenidaManual, esCorreoInterno } from '../agentesEntrada';
import { agentePorCelular as agentePorCelularComun, asegurarPanelGerente } from '../gerentePanel';
import {
  PREFIJO_RECARGA,
  alertasDeCaja,
  avisarRetirosSinFondo,
  cajaDelGerente,
  cajaEnCsv,
} from '../cajaGerente';
import { correosRevisorExtra } from '../retirosPagoMovil';
import {
  ANOTACION_BS_MAXIMA,
  anotarFondoBs,
  comprobanteRepetido,
  esClaveFondoPropio,
  avisarFondoBsBajo,
  comprobanteBsUsado,
  fondoBsDelGerente,
  ZONAS_FONDO_PROPIO,
} from '../fondoBsGerente';
import {
  type Operador,
  type QuienOpera,
  MAX_OPERADORES_POR_GERENTE,
  actividadOperaciones,
  agregarOperador,
  anotarEntradaOperador,
  anotarUsoOperador,
  cajaOperador,
  anotarADe,
  cambiarOperador,
  exigirPinOperador,
  exigirTopeOperador,
  fichaOperador,
  firmar,
  historialGerenteFirmado,
  historialOperador,
  moverEfectivo,
  operacionesDelGerente,
  operacionesParaElEquipo,
  operadorDeSesion,
  operadorPorCelular,
  ponerPinOperador,
  resumenOperador,
  salidaOperador,
  tienePinOperador,
} from '../gerentesOperaciones';
import { enviarCorreo } from '../correo';
import { guardarFoto } from '../fotoLimpia';
import { tasaVigente } from './tasasReferencia';
import { billeteraVentas } from '../billeteraVentas';
import {
  PREFIJO_CAPTURA,
  agenteDeRecarga,
  aprobarRecarga,
  avisoPagoMovilDelPanel,
  bandejaRecargas,
  capturaDeRecarga,
  pedirRecarga,
  recargaDelConductor,
  recargasAtendidas,
  recargasParaGerencia,
  rechazarRecarga,
} from '../recargasPagoMovil';
import {
  PROMO_CARGA_MAXIMA,
  buscarPersonaPromo,
  darPromo,
  guardarTopesPromo,
  moverPromoEquipo,
  promoDelGerente,
  reportePromo,
} from '../promoGerente';
import { MAX_FOTO_BYTES, tipoReal } from './fotos';
import {
  FOTOS_PERFIL,
  esquemaPerfil,
  exigirOperador,
  exigirPagoMovilParaVender,
  guardarPerfil,
  servirFotoPerfil,
  subirFotoPerfil,
  vistaPerfil,
} from '../perfilOperador';
import { altaConductor, tituloOpcionalEn } from './altaEquipo';
import { equipoDelLider } from '../equipoLider';
import { completarVerificacion, estadoVerificacion } from '../verificacionGerente';
import {
  esquemaPrecioOperaciones,
  propuestaPublica,
  proponer,
  tabuladorDeZona,
} from '../tabuladorZona';
import { permisosDe } from '../permisosGerente';
import { exigirPalancaKyc, ponerKycGerente, ponerKycOperador, puedeKyc } from '../palancaKyc';
import { zonaRecibeConductores } from '../zonaRecibeConductores';
import { bienvenidaOperador, sugerenciaCelular } from '../operacionesBienvenida';
import { canalesPara } from '../telefonoVuelta';
import { enviarCodigoWhatsapp } from '../whatsapp';
import { hashClave, nuevoId, nuevoToken, sha256, verificarClave } from '../cripto';
import { prefijoDeSesion } from '../celdas';
import { entornoDe } from '../entorno';
import {
  acreditarSinComprobante,
  exigirCapturaSinComprobante,
  opcionSinComprobante,
  prefijoCapturaGerente,
} from '../recargaSinComprobante';
import type { Env } from '../env';
import { contarIntento, limiteIntentos, limiteIntentosPersistente } from '../seguridad';
import { type Variables, base, exigir } from '../sesion';
import { pasaTurnstile } from '../turnstile';
import { ErrorDatos, leerCuerpo } from '../validar';
import { textoParaLike } from '../limitesD1';

/**
 * C-AGENTE-DIVOOX (18 nov 2026): las rutas del Agente Divoox.
 * - `/agent/*`: el panel del agente. Su sesión es PROPIA (cookie `divoox_agente`, tabla
 *   `agentes_sesiones`): no existe para el resto del sistema, así que un agente no puede abrir
 *   ninguna otra ruta. Entra con correo y contraseña, y SIEMPRE confirma con un código por correo.
 *   Sesión corta: 12 horas como mucho y 30 minutos sin usar.
 * - `/repartidor/cobro-efectivo`: el conductor pide, mira y cancela su código.
 * - `/admin/agentes*`: el equipo crea y suspende agentes, anota el fondo y concilia.
 */
export const agentes = new Hono<{ Bindings: Env; Variables: Variables }>();
type C = Context<{ Bindings: Env; Variables: Variables }>;

export const COOKIE_AGENTE = 'divoox_agente';
export const HORAS_SESION_AGENTE = 12;
export const MINUTOS_INACTIVO_AGENTE = 30;
const MINUTOS_CODIGO = 10;
/** C-TOPE-POR-CUENTA: códigos de entrada que un Gerente puede pedir en una hora. */
export const CODIGOS_GERENTE_POR_HORA = 8;
const VENTANA_CODIGOS_GERENTE_S = 3600;
const HORAS_ENLACE = 48;

const cookie = (token: string, segundos: number) =>
  `${COOKIE_AGENTE}=${token}; Path=/datos/agent; HttpOnly; Secure; SameSite=Strict; Max-Age=${segundos}`;

function tokenAgente(c: C): string | null {
  const m = (c.req.header('cookie') ?? '').match(new RegExp(`(?:^|; )${COOKIE_AGENTE}=([^;]+)`));
  return m?.[1] ?? null;
}

const ipDe = (c: C) => c.req.header('cf-connecting-ip') ?? '';
const enLocalOPruebas = (c: C) => {
  const e = entornoDe(c.req.url);
  return e === 'local' || e === 'pruebas';
};
const sitio = (c: C) => {
  const u = new URL(c.req.url);
  return u.hostname === 'localhost' || u.hostname.endsWith('.localhost')
    ? u.origin
    : `https://${u.hostname}`;
};

/** C-GERENTE-DOS-ZONAS: la cabecera con la que el panel dice qué zona está mirando. */
export const CABECERA_ZONA_AGENTE = 'x-divoox-zona';

/** La sesión del agente: verificada, sin vencer, usada hace poco y con la cuenta activa. */
export async function exigirAgente(c: C): Promise<QuienOpera & { sesionId: string }> {
  const token = tokenAgente(c);
  const db = base(c);
  if (!token) throw new ErrorDatos('Tu sesión terminó. Vuelve a entrar.', undefined, 401);
  c.header('Cache-Control', 'private, no-store');
  const sesionId = await sha256(token);
  const f = await db
    .prepare(
      `SELECT ${COLUMNAS_AGENTE}, s.vista_en < datetime('now', '-5 minutes') AS tocar, s.operador_id
         FROM agentes_sesiones s JOIN agentes a ON a.id = s.agente_id
        WHERE s.id = ? AND s.verificada = 1 AND s.expira_en > datetime('now')
          AND s.vista_en > datetime('now', ?) AND a.estado = 'activo'`,
    )
    .bind(sesionId, `-${MINUTOS_INACTIVO_AGENTE} minutes`)
    .first<Agente & { tocar: number; operador_id: string | null }>();
  // C-GERENTE-OPERACIONES: la sesión de un Gerente de Operaciones solo vale mientras siga activo.
  const operador = f?.operador_id ? await operadorDeSesion(db, f.id, f.operador_id) : null;
  if (!f || (f.operador_id && !operador)) {
    c.header('Set-Cookie', cookie('', 0));
    throw new ErrorDatos('Tu sesión terminó. Vuelve a entrar.', undefined, 401);
  }
  // Una escritura cada cinco minutos como mucho (mirar el panel no escribe en cada petición).
  if (f.tocar) {
    await db
      .prepare("UPDATE agentes_sesiones SET vista_en = datetime('now') WHERE id = ?")
      .bind(sesionId)
      .run();
    // C-GERENTE-OPERACIONES: su Gerente ve si está conectado y hasta cuándo usó el panel.
    if (operador) await anotarUsoOperador(db, sesionId);
  }
  const agente: Omit<typeof f, 'tocar' | 'operador_id'> & Partial<typeof f> = { ...f };
  delete agente.tocar;
  delete agente.operador_id;
  const limpio = agente as Omit<typeof f, 'tocar' | 'operador_id'>;
  // C-GERENTE-DOS-ZONAS: el panel dice qué zona está mirando (`x-divoox-zona`). Solo vale una de SUS
  // zonas; con ella, todo lo que filtra por la zona del panel trabaja en esa. Otra zona: 403, siempre.
  const pedida = (c.req.header(CABECERA_ZONA_AGENTE) ?? '').trim();
  if (pedida && pedida !== f.zona_id) {
    if (operador) throw new ErrorDatos('Esa zona no es tuya.', undefined, 403, 'zona_ajena');
    const suyas = await zonasDelAgente(db, f);
    if (!suyas.some((z) => z.id === pedida))
      throw new ErrorDatos('Esa zona no es tuya.', undefined, 403, 'zona_ajena');
    return { ...limpio, zona_id: pedida, operador, sesionId };
  }
  return { ...limpio, operador, sesionId };
}

/** C-GERENTE-OPERACIONES: lo que solo el Gerente de Zona hace (su equipo de operaciones). */
function soloGerente(a: QuienOpera) {
  if (a.operador)
    throw new ErrorDatos(
      'Solo el Gerente de Zona maneja su equipo de operaciones.',
      undefined,
      403,
    );
}

const esOperador = (a: QuienOpera): a is QuienOpera & { operador: Operador } => Boolean(a.operador);

/** El PIN de quien está en el panel: el del Gerente o el del Gerente de Operaciones. */
export async function exigirPinDeSesion(db: D1Database, a: QuienOpera, pin: string | undefined) {
  if (esOperador(a)) return exigirPinOperador(db, a, pin);
  return exigirPin(db, a, pin);
}

/** Un recibo para el Gerente de Operaciones: sin el fondo ni la deuda del Gerente. */
function reciboPara<T extends Record<string, unknown> | null>(a: QuienOpera, r: T): T {
  if (!r || !a.operador) return r;
  const copia: Record<string, unknown> = { ...r };
  delete copia.fondo;
  delete copia.fondoBs;
  delete copia.deuda;
  return copia as T;
}

// C-SIN-PROMESA-COMPARTIDA: se guarda el hash ya hecho, nunca la promesa de hacerlo.
let hashFalsoGuardado: string | null = null;
const hashFalso = async () => (hashFalsoGuardado ??= await hashClave(crypto.randomUUID()));

const esquemaClave = z
  .string()
  .min(10, { error: 'La contraseña debe tener al menos 10 caracteres.' })
  .max(200);

// ───────────────────────────── Entrar (dos pasos) y salir ─────────────────────────────

agentes.use('/agent/login', limiteIntentosPersistente(8, 60_000));
agentes.use('/agent/verify', limiteIntentosPersistente(10, 60_000));
agentes.use('/agent/password', limiteIntentosPersistente(8, 60_000));
agentes.use('/agent/password/forgot', limiteIntentosPersistente(4, 60_000));

/**
 * Escudo anti-robots (C-TURNSTILE-LISTO): antes de mirar la contraseña o el correo. Sin
 * TURNSTILE_SECRET_KEY no pide nada (apagado); con ella, sin pase bueno no se sigue.
 */
async function escudoAgente(c: Context<{ Bindings: Env; Variables: Variables }>) {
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
}

type AgenteEntrada = {
  id: string;
  nombre: string;
  correo: string;
  idioma: string;
  estado: string;
  telefono: string | null;
  usuario_id: string | null;
  creado_por: string | null;
  pin_hash: string | null;
};
const COLUMNAS_ENTRADA =
  'id, nombre, correo, idioma, estado, telefono, usuario_id, creado_por, pin_hash';

/**
 * Abre la sesión a medias y manda el código de 6 números. C-AGENTE-SOLO-CELULAR (30 nov 2026,
 * Richard por Gerencia: «los agentes solo tienen celular»): primero por WhatsApp a su celular; el
 * envío queda anotado a su cuenta o, si no nació de una, a quien lo nombró (sms_enviados exige una
 * cuenta del sistema). Si WhatsApp no sale y tiene un correo de verdad, por correo.
 */
async function abrirConCodigo(
  c: C,
  db: D1Database,
  a: AgenteEntrada,
  porCelular = false,
  operadorId: string | null = null,
) {
  // C-TOPE-POR-CUENTA (24 dic 2026, auditoría): cada código trae cinco intentos; sin un tope de códigos
  // por Gerente, pedir códigos sin parar desde muchas redes daba intentos sin fin (y le llenaba el
  // WhatsApp). El tope va por Gerente (o por su Gerente de Operaciones), no por la red de quien llama.
  const pedidos = await contarIntento(
    db,
    `codigo-gerente:${a.id}:${operadorId ?? ''}`,
    VENTANA_CODIGOS_GERENTE_S,
  );
  if (pedidos > CODIGOS_GERENTE_POR_HORA) {
    await anotarAccion(db, a.id, 'entrada_fallida', operadorId ?? '', 'tope_codigos', ipDe(c));
    if (porCelular) {
      // Igual que un número que no es de nadie: no se manda nada y nadie averigua quién es Gerente.
      c.header('Set-Cookie', cookie(nuevoToken(), MINUTOS_CODIGO * 60));
      return c.json({ paso: 'codigo', canal: 'whatsapp', pidePin: true });
    }
    throw new ErrorDatos(
      'Pediste muchos códigos seguidos. Espera una hora y vuelve a intentar, o escríbele a Divoox.',
      undefined,
      429,
    );
  }
  // C-COLAS-DE-TODOS-LOS-ESTADOS: abierta en la base de un estado, la sesión lleva su prefijo (la entrada
  // la manda allí sin preguntarle a la central).
  const token = `${prefijoDeSesion(c.env)}${nuevoToken()}`;
  const codigo = String(100_000 + ((crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) % 900_000));
  await db
    .prepare(
      `INSERT INTO agentes_sesiones (id, agente_id, verificada, codigo_hash, codigo_expira_en, expira_en, operador_id)
       VALUES (?, ?, 0, ?, datetime('now', ?), datetime('now', ?), ?)`,
    )
    .bind(
      await sha256(token),
      a.id,
      await sha256(codigo),
      `+${MINUTOS_CODIGO} minutes`,
      `+${MINUTOS_CODIGO} minutes`,
      operadorId,
    )
    .run();
  const en = a.idioma !== 'es';
  const pidePin = Boolean(a.pin_hash);
  const listo = (canal: 'whatsapp' | 'correo') => {
    c.header('Set-Cookie', cookie(token, MINUTOS_CODIGO * 60));
    // En local y en el sitio de pruebas el código vuelve en la respuesta (no sale ningún mensaje).
    return c.json({
      paso: 'codigo',
      canal,
      pidePin,
      ...(enLocalOPruebas(c) ? { codigoPrueba: codigo } : {}),
    });
  };
  const anotarA = a.usuario_id ?? a.creado_por;
  // C-GERENTE-CELULAR-EXTRANJERO: el Gerente es del equipo; su código sale a cualquier país.
  const para = a.telefono ? (aE164(a.telefono) ?? a.telefono) : null;
  if (
    para &&
    anotarA &&
    (await canalesPara(c.env, db, para, undefined, { equipo: true })).includes('whatsapp')
  ) {
    const ref = await enviarCodigoWhatsapp(c.env, db, {
      usuarioId: anotarA,
      para,
      codigo,
      idioma: en ? 'en' : 'es',
    });
    if (ref) return listo('whatsapp');
  }
  // Entró con su celular: el código va SOLO por WhatsApp, nunca al correo (C-AGENTE-SOLO-CELULAR).
  if (porCelular || esCorreoInterno(a.correo)) {
    if (enLocalOPruebas(c)) return listo('whatsapp');
    throw new ErrorDatos(
      'No pudimos mandarte el código por WhatsApp. Intenta de nuevo en un minuto.',
      undefined,
      503,
    );
  }
  const envio = await enviarCorreo(c.env, {
    de: 'avisos',
    para: a.correo,
    idioma: en ? 'en' : 'es',
    asunto: en
      ? `Your Divoox Zone Manager code: ${codigo}`
      : `Tu código de Gerente de Zona Divoox: ${codigo}`,
    texto: en
      ? `Hi ${a.nombre.split(' ')[0] ?? ''},\n\nYour code to sign in to your Divoox Zone Manager panel is ${codigo}. It works once and expires in ${MINUTOS_CODIGO} minutes.\n\nIf you didn’t try to sign in, tell Divoox right away.`
      : `Hola, ${a.nombre.split(' ')[0] ?? ''}.\n\nTu código para entrar a tu panel de Gerente de Zona Divoox es ${codigo}. Sirve una vez y vence en ${MINUTOS_CODIGO} minutos.\n\nSi no intentaste entrar, avísale a Divoox enseguida.`,
  });
  if (!envio.ok && !enLocalOPruebas(c))
    throw new ErrorDatos(
      'No pudimos mandar el código. Intenta de nuevo en un minuto.',
      undefined,
      503,
    );
  return listo('correo');
}

/**
 * C-AGENTE-SOLO-CELULAR: el agente entra con su número de celular. Responde igual exista o no el
 * número (nadie averigua quién es agente); sin agente no se manda nada y el código nunca sirve.
 */
agentes.post('/agent/login/phone', limiteIntentos(10, 60_000), async (c) => {
  await escudoAgente(c);
  const d = await leerCuerpo(c, z.object({ telefono: z.string().trim().min(7).max(30) }));
  const db = base(c);
  let a = await agentePorCelular(db, d.telefono);
  // C-GERENTE-OPERACIONES: si el celular es de un Gerente de Operaciones, entra a su panel (el del
  // Gerente para el que trabaja) con su propio código y su propio PIN.
  if (!a) {
    const op = await operadorPorCelular(db, d.telefono);
    if (op && op.estado === 'activo' && op.agente_estado === 'activo') {
      const g = await db
        .prepare(`SELECT ${COLUMNAS_ENTRADA} FROM agentes WHERE id = ?`)
        .bind(op.agente_id)
        .first<AgenteEntrada>();
      if (g)
        return abrirConCodigo(
          c,
          db,
          {
            ...g,
            nombre: op.nombre,
            idioma: op.idioma,
            telefono: op.telefono,
            usuario_id: op.anotar_a,
            pin_hash: op.pin_hash,
          },
          true,
          op.id,
        );
    }
    if (op) await anotarAccion(db, op.agente_id, 'entrada_fallida', op.id, 'operaciones', ipDe(c));
  }
  a = a ?? (await gerenteSinPanel(c, db, d.telefono));
  if (!a || a.estado !== 'activo') {
    if (a) await anotarAccion(db, a.id, 'entrada_fallida', '', 'suspendido', ipDe(c));
    c.header('Set-Cookie', cookie(nuevoToken(), MINUTOS_CODIGO * 60));
    return c.json({ paso: 'codigo', canal: 'whatsapp', pidePin: true });
  }
  return abrirConCodigo(c, db, a, true);
});

const idiomaDe = (i: string | null): 'es' | 'en' => (i === 'en' ? 'en' : 'es');
const agentePorCelular = (db: D1Database, escrito: string) =>
  agentePorCelularComun<AgenteEntrada>(db, escrito, COLUMNAS_ENTRADA);

/**
 * C-GERENTE-CON-PANEL (red de seguridad): si el celular es de un Gerente de Zona activo que quedó sin
 * cuenta del panel, se la crea en el acto. Un número ajeno sigue sin crear ni mandar nada.
 */
async function gerenteSinPanel(c: C, db: D1Database, escrito: string) {
  const digitos = escrito.replace(/\D/g, '');
  if (digitos.length < 7) return null;
  const { results } = await db
    .prepare(
      `SELECT g.usuario_id, g.zona_id, g.nombrado_por, u.telefono, z.pais FROM gerentes_zona g
         JOIN usuarios u ON u.id = g.usuario_id AND u.activo = 1
         JOIN zonas z ON z.id = g.zona_id
        WHERE g.fin_en IS NULL AND u.telefono_canonico LIKE '%' || ? LIMIT 20`,
    )
    .bind(digitos.slice(-7))
    .all<{
      usuario_id: string;
      zona_id: string;
      nombrado_por: string | null;
      telefono: string | null;
      pais: string;
    }>();
  const g = results.find((x) => {
    const suyo = telefonoCanonico(x.telefono, x.pais);
    return suyo !== null && suyo === telefonoCanonico(escrito, x.pais);
  });
  if (!g) return null;
  const panel = await asegurarPanelGerente(c.env, db, {
    usuarioId: g.usuario_id,
    zonaId: g.zona_id,
    actorId: g.nombrado_por,
  });
  if (panel.estado !== 'listo') return null;
  console.warn('C-GERENTE-CON-PANEL: panel creado al entrar', g.usuario_id);
  return agentePorCelular(db, escrito);
}

agentes.post('/agent/login', async (c) => {
  await escudoAgente(c);
  const d = await leerCuerpo(
    c,
    z.object({ correo: z.string().trim().toLowerCase().max(200), clave: z.string().max(200) }),
  );
  const db = base(c);
  const a = await db
    .prepare(`SELECT ${COLUMNAS_ENTRADA}, clave_hash FROM agentes WHERE correo = ?`)
    .bind(d.correo)
    .first<AgenteEntrada & { clave_hash: string | null }>();
  // Mismo mensaje y mismo tiempo si el correo no existe, la clave está mal o la cuenta no tiene clave.
  const claveOk = await verificarClave(d.clave, a?.clave_hash ?? (await hashFalso()));
  if (!a || !a.clave_hash || !claveOk) {
    if (a) await anotarAccion(db, a.id, 'entrada_fallida', '', '', ipDe(c));
    throw new ErrorDatos('El correo o la contraseña no coinciden.', undefined, 401);
  }
  if (a.estado !== 'activo')
    throw new ErrorDatos('Tu venta de saldo está suspendida. Habla con Divoox.', undefined, 403);
  return abrirConCodigo(c, db, a);
});

agentes.post('/agent/verify', async (c) => {
  const { codigo, pin } = await leerCuerpo(
    c,
    z.object({
      codigo: z
        .string()
        .trim()
        .regex(/^\d{6}$/, { error: 'Escribe los 6 números del código.' }),
      // C-AGENTE-SOLO-CELULAR: con el código, su PIN (si ya lo creó).
      pin: z.string().max(4).optional(),
    }),
  );
  const db = base(c);
  const token = tokenAgente(c);
  const sesionId = token ? await sha256(token) : '';
  // El intento se cuenta en la MISMA sentencia que lo lee (dos peticiones a la vez no pasan de 5).
  const s = await db
    .prepare(
      `UPDATE agentes_sesiones SET codigo_intentos = codigo_intentos + 1
        WHERE id = ? AND verificada = 0 AND codigo_hash IS NOT NULL AND codigo_intentos < 5
          AND codigo_expira_en > datetime('now')
          AND EXISTS (SELECT 1 FROM agentes a WHERE a.id = agentes_sesiones.agente_id AND a.estado = 'activo')
        RETURNING agente_id, codigo_hash, operador_id`,
    )
    .bind(sesionId)
    .first<{ agente_id: string; codigo_hash: string; operador_id: string | null }>();
  if (!s) {
    // Vencido, gastado (5 intentos) o inexistente: la sesión a medias se borra.
    await db
      .prepare('DELETE FROM agentes_sesiones WHERE id = ? AND verificada = 0')
      .bind(sesionId)
      .run();
    throw new ErrorDatos(
      'Ese código ya no sirve. Vuelve a entrar para recibir uno nuevo.',
      'codigo',
      410,
    );
  }
  if (s.codigo_hash !== (await sha256(codigo))) {
    await anotarAccion(db, s.agente_id, 'codigo_entrada_fallido', '', '', ipDe(c));
    throw new ErrorDatos('El código no coincide.', 'codigo', 403);
  }
  // C-AGENTE-SOLO-CELULAR: si ya creó su PIN, entrar lo pide (cinco equivocados bloquean el panel).
  const ag = await db
    .prepare(`SELECT ${COLUMNAS_AGENTE} FROM agentes a WHERE a.id = ?`)
    .bind(s.agente_id)
    .first<Agente>();
  // C-GERENTE-OPERACIONES: el Gerente de Operaciones confirma con SU PIN.
  const op = ag && s.operador_id ? await operadorDeSesion(db, ag.id, s.operador_id) : null;
  if (s.operador_id && !op) {
    await db.prepare('DELETE FROM agentes_sesiones WHERE id = ?').bind(sesionId).run();
    throw new ErrorDatos(
      'Ese código ya no sirve. Vuelve a entrar para recibir uno nuevo.',
      'codigo',
      410,
    );
  }
  if (ag && op) {
    if (await tienePinOperador(db, op.id))
      await exigirPinOperador(db, { ...ag, operador: op }, pin);
  } else if (ag && (await tienePin(db, ag.id))) await exigirPin(db, ag, pin);
  await db.batch([
    // Una sola sesión a la vez POR PERSONA: entrar en otro aparato cierra la anterior (la del Gerente
    // no cierra la de sus Gerentes de Operaciones, ni al revés).
    db
      .prepare('DELETE FROM agentes_sesiones WHERE agente_id = ? AND id <> ? AND operador_id IS ?')
      .bind(s.agente_id, sesionId, s.operador_id),
    db
      .prepare(
        `UPDATE agentes_sesiones SET verificada = 1, codigo_hash = NULL, codigo_expira_en = NULL,
                vista_en = datetime('now'), expira_en = datetime('now', ?) WHERE id = ?`,
      )
      .bind(`+${HORAS_SESION_AGENTE} hours`, sesionId),
  ]);
  await anotarAccion(db, s.agente_id, 'entrada', s.operador_id ?? '', '', ipDe(c));
  if (op) await anotarEntradaOperador(db, s.agente_id, op.id, sesionId);
  c.header('Set-Cookie', cookie(token ?? '', HORAS_SESION_AGENTE * 3600));
  return c.json({ ok: true });
});

agentes.post('/agent/logout', async (c) => {
  const token = tokenAgente(c);
  if (token && c.env.DB) {
    const id = await sha256(token);
    const s = await c.env.DB.prepare(
      'DELETE FROM agentes_sesiones WHERE id = ? RETURNING agente_id, operador_id',
    )
      .bind(id)
      .first<{ agente_id: string; operador_id: string | null }>();
    if (s) await anotarAccion(c.env.DB, s.agente_id, 'salida', s.operador_id ?? '', '', ipDe(c));
    if (s?.operador_id) await salidaOperador(c.env.DB, { sesionId: id }, 'salio').run();
  }
  c.header('Set-Cookie', cookie('', 0));
  return c.json({ ok: true });
});

/** Crea el enlace de un solo uso para poner la contraseña y lo manda por correo. */
async function mandarEnlaceClave(
  c: C,
  a: { id: string; nombre: string; correo: string; idioma: string },
) {
  const token = nuevoToken();
  await base(c)
    .prepare(
      "INSERT INTO agentes_enlaces (id, agente_id, expira_en) VALUES (?, ?, datetime('now', ?))",
    )
    .bind(await sha256(token), a.id, `+${HORAS_ENLACE} hours`)
    .run();
  const en = a.idioma !== 'es';
  const enlace = `${sitio(c)}${rutaPanelGerente(en ? 'en' : 'es', true)}?token=${token}`;
  const envio = await enviarCorreo(c.env, {
    de: 'avisos',
    para: a.correo,
    idioma: en ? 'en' : 'es',
    asunto: en
      ? 'Set your Divoox Zone Manager password'
      : 'Crea tu contraseña de Gerente de Zona Divoox',
    texto: en
      ? `Hi ${a.nombre.split(' ')[0] ?? ''},\n\nTap this link to set the password for your Divoox Zone Manager panel (it works once and expires in ${HORAS_ENLACE} hours):\n\n${enlace}\n\nIf you weren’t expecting this, do nothing.`
      : `Hola, ${a.nombre.split(' ')[0] ?? ''}.\n\nToca este enlace para crear la contraseña de tu panel de Gerente de Zona Divoox (sirve una vez y vence en ${HORAS_ENLACE} horas):\n\n${enlace}\n\nSi no esperabas este correo, no hagas nada.`,
  });
  return { enviado: envio.ok, ...(enLocalOPruebas(c) ? { enlacePrueba: enlace } : {}) };
}

agentes.post('/agent/password/forgot', async (c) => {
  // C-TURNSTILE-LISTO: recuperar la clave también pasa por el escudo (antes no lo pedía).
  await escudoAgente(c);
  const { correo } = await leerCuerpo(
    c,
    z.object({ correo: z.string().trim().toLowerCase().max(200) }),
  );
  const a = await base(c)
    .prepare(
      "SELECT id, nombre, correo, idioma FROM agentes WHERE correo = ? AND estado = 'activo'",
    )
    .bind(correo)
    .first<{ id: string; nombre: string; correo: string; idioma: string }>();
  // Siempre la misma respuesta: no se dice si el correo es de un agente.
  const r = a ? await mandarEnlaceClave(c, a) : null;
  return c.json({
    ok: true,
    ...(r && 'enlacePrueba' in r ? { enlacePrueba: r.enlacePrueba } : {}),
  });
});

agentes.post('/agent/password', async (c) => {
  const d = await leerCuerpo(
    c,
    z.object({ token: z.string().min(20).max(200), clave: esquemaClave }),
  );
  const db = base(c);
  const id = await sha256(d.token);
  const e = await db
    .prepare(
      "UPDATE agentes_enlaces SET usado_en = datetime('now') WHERE id = ? AND usado_en IS NULL AND expira_en > datetime('now') RETURNING agente_id",
    )
    .bind(id)
    .first<{ agente_id: string }>();
  if (!e) throw new ErrorDatos('Ese enlace ya se usó o se venció. Pide uno nuevo.', 'token', 410);
  await db.batch([
    db
      .prepare('UPDATE agentes SET clave_hash = ? WHERE id = ?')
      .bind(await hashClave(d.clave), e.agente_id),
    // Cambiar la contraseña cierra todas las sesiones abiertas del Gerente.
    db
      .prepare('DELETE FROM agentes_sesiones WHERE agente_id = ? AND operador_id IS NULL')
      .bind(e.agente_id),
  ]);
  await anotarAccion(db, e.agente_id, 'clave_creada', '', '', ipDe(c));
  return c.json({ ok: true });
});

// ───────────────────────────── El panel del agente ─────────────────────────────

// C-TABULADOR-OPERACIONES. La sesión no hereda los derechos del titular.
// Se vuelve a resolver la concesión individual contra la zona original en cada petición.
async function accesoTabuladorOperaciones(db: D1Database, a: QuienOpera) {
  if (!a.operador || !a.zona_id || !a.usuario_id) return null;
  const fila = await db
    .prepare(
      `SELECT z.id AS zona, u.id AS titular, o.id AS operador
    FROM gerentes_operaciones o
    JOIN agentes a ON a.id=o.agente_id AND a.estado='activo'
    JOIN operaciones_perfil p ON p.operador_id=o.id AND p.agente_id=a.id AND p.zona_id=a.zona_id
    JOIN zonas z ON z.id=a.zona_id AND z.activa=1
    JOIN usuarios u ON u.id=a.usuario_id AND u.activo=1
    JOIN gerentes_zona g ON g.usuario_id=u.id AND g.zona_id=z.id AND g.fin_en IS NULL
    JOIN config c ON c.clave='tabulador_operaciones:'||o.id AND c.valor=a.id||':'||z.id
    WHERE o.estado='activo' AND o.bloqueado_en IS NULL AND o.id=? AND a.id=? AND z.id=? AND u.id=?`,
    )
    .bind(a.operador.id, a.id, a.zona_id, a.usuario_id)
    .first<{ zona: string; titular: string; operador: string }>();
  return fila;
}

async function exigirTabuladorOperaciones(c: C) {
  const a = await exigirAgente(c);
  const acceso = await accesoTabuladorOperaciones(base(c), a);
  if (!acceso)
    throw new ErrorDatos(
      'Sin permiso para actualizar precios en esta zona.',
      undefined,
      403,
      'sin_permiso_gerente',
    );
  return acceso;
}

agentes.get('/agent/tabulador', async (c) => {
  const { zona } = await exigirTabuladorOperaciones(c);
  const datos = await tabuladorDeZona(base(c), zona);
  return c.json({ zonas: [{ zona: datos.zona, sectores: datos.sectores }] });
});

agentes.post('/agent/tabulador/propuestas', async (c) => {
  const { zona, operador, titular } = await exigirTabuladorOperaciones(c);
  const d = await leerCuerpo(c, esquemaPrecioOperaciones);
  if (d.zona.toUpperCase() !== zona)
    throw new ErrorDatos('Solo puedes proponer precios de tu propia zona.', 'zona', 403);
  const p = await proponer(
    base(c),
    'operaciones:' + operador,
    { ...d, zona },
    { delegacion: { operadorId: operador, titularId: titular } },
  );
  return c.json({ propuesta: propuestaPublica(p) }, 201);
});

agentes.get('/agent/me', async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  const r = await resumenAgente(db, a);
  // C-PALANCAS-GERENTE: lo que esta persona tiene encendido (el panel esconde lo que no ve).
  const permisos = await permisosDe(db, a);
  if (await accesoTabuladorOperaciones(db, a)) permisos['tabulador.zona'] = true;
  const alcanceEquipo = await sha256(
    JSON.stringify([
      'equipo',
      a.sesionId,
      a.zona_id,
      a.operador?.vehiculo,
      puedeKyc(a),
      await gerenteActivo(db, a),
    ]),
  );
  // C-PAGO-MOVIL-QUIEN-ATIENDE: si sus conductores no tienen a quién pagarle, el panel se lo dice.
  const avisoPagoMovil = await avisoPagoMovilDelPanel(db, a, r.pais);
  if (!esOperador(a)) return c.json({ agente: { ...r, permisos, alcanceEquipo, avisoPagoMovil } });
  // C-GERENTE-OPERACIONES: lo del Gerente de Operaciones, sin nada del dinero del Gerente.
  return c.json({
    agente: {
      permisos,
      alcanceEquipo,
      avisoPagoMovil,
      ...(await resumenOperador(
        db,
        a,
        {
          ciudad: r.ciudad,
          pais: r.pais,
          servicioActivo: r.servicioActivo,
          moneda: r.moneda,
          pagaEn: r.pagaEn,
          tasa: r.tasa,
          topePago: r.topePago,
          topeVenta: r.topeVenta,
          ventaMinima: r.ventaMinima,
          pagosBloqueados: r.pagosBloqueados,
        },
        r.hayFondo,
      )),
    },
  });
});

agentes.put('/agent/language', async (c) => {
  const a = await exigirAgente(c);
  const { idioma } = await leerCuerpo(c, z.object({ idioma: z.enum(['es', 'en']) }));
  if (a.operador)
    await base(c)
      .prepare('UPDATE gerentes_operaciones SET idioma = ? WHERE id = ?')
      .bind(idioma, a.operador.id)
      .run();
  else await base(c).prepare('UPDATE agentes SET idioma = ? WHERE id = ?').bind(idioma, a.id).run();
  return c.json({ ok: true });
});

/**
 * C-PANEL-GERENTE (7 dic 2026, Richard: «tiene que tener cuántas personas están en vivo, la opción de
 * hacer el KYC, vender saldo, pagarle a las motos») — todos los países. El panel del Gerente de Zona
 * mira SU equipo con la misma vista que «Mi equipo» de Driver (`equipoDelLider`): conectados ahora, en
 * carrera, listos y lo que le falta a cada uno, sin documentos ni saldo. Solo LEE.
 */
export async function gerenteActivo(db: D1Database, a: Agente) {
  if (!a.usuario_id) return false;
  return Boolean(
    await db
      .prepare(
        'SELECT 1 FROM gerentes_zona WHERE usuario_id = ? AND zona_id = ? AND fin_en IS NULL',
      )
      .bind(a.usuario_id, a.zona_id)
      .first(),
  );
}

async function accesoFicha(c: C) {
  const a = await exigirAgente(c);
  const db = base(c);
  const p = await permisosDe(db, a);
  if (a.operador || !p['ficha.estado'] || !(await gerenteActivo(db, a)))
    throw new ErrorDatos('Sin permiso para consultar fichas.', undefined, 403);
  c.header('Cache-Control', 'private, no-store');
  return { a, db, p };
}
agentes.post('/agent/drivers/search', limiteIntentos(40, 60000), async (c) => {
  const { a, db } = await accesoFicha(c);
  const d = await leerCuerpo(
    c,
    z.object({
      texto: z
        .string()
        .trim()
        .min(2)
        .max(80)
        .regex(/[a-zA-Z0-9À-ž]/),
      cuentas: z.boolean().default(false),
      desde: z.number().int().nonnegative().default(0),
    }),
  );
  return c.json(await buscarZona(db, a.zona_id, d.texto, d.desde, d.cuentas));
});
agentes.get('/agent/drivers/:id/case', limiteIntentos(30, 60000), async (c) => {
  const { a, db, p } = await accesoFicha(c);
  const persona = await personaZona(db, a.zona_id, c.req.param('id'));
  await anotarAccion(db, a.id, 'consulta_ficha', persona.id, a.zona_id, ipDe(c));
  return c.json(await casoZona(db, c.env, persona, p, a.idioma === 'en'));
});
agentes.post('/agent/drivers/:id/correction', limiteIntentos(6, 60000), async (c) => {
  const { a, db, p } = await accesoFicha(c);
  if (!p['ficha.corregir'])
    throw new ErrorDatos('Sin permiso para pedir correcciones.', undefined, 403);
  const persona = await personaZona(db, a.zona_id, c.req.param('id'));
  const { id } = persona;
  const d = await leerCuerpo(
    c,
    z
      .object({
        clave: z.enum([
          'cedula',
          'cara',
          'licencia',
          'seguro',
          'vehiculo',
          'foto_frente',
          'foto_placa',
          'foto_interior',
          'foto_equipo_frio',
          'permiso_sanitario',
          'registro',
        ]),
        motivo: z.string().trim().min(3).max(200),
      })
      .strict(),
  );
  if ((await pedidosAbiertos(db, id)).some((x) => x.clave === d.clave))
    throw new ErrorDatos('Ya se pidió esa corrección.', undefined, 409);
  const ficha = await casoZona(db, c.env, persona, { ...p, 'ficha.pago': false });
  if (!ficha.documentos.some((x) => x.clave === d.clave && x.estado === 'revision'))
    throw new ErrorDatos('Solo se puede pedir corregir un documento en revisión.', undefined, 409);
  return c.json(
    await pedirDeNuevo(c.env, db, await asegurarCuentaSistemaGerente(db, a), id, {
      ...d,
      bloquear: false,
    }),
  );
});
/** Lo que el panel ve de cada persona: sin documentos, sin ubicación. */
function paraElPanel(
  p: PersonaEquipo,
  dinero: Awaited<ReturnType<typeof dineroDeConductores>> | null,
) {
  return {
    id: p.id,
    nombre: p.nombre,
    telefono: p.telefono,
    conectado: p.conectado,
    trabajando: p.trabajando,
    puede: p.puede,
    enEspera: p.enEspera,
    faltan: p.faltan,
    vehiculo: p.vehiculo,
    carreras: p.carreras,
    activo: p.activo,
    ...(dinero ? { dinero: dinero.get(p.id) ?? null } : {}),
  };
}

// C-EQUIPO-GRANDE-SE-BUSCA: la vista trae hasta 200 personas; esto busca en todo el equipo. Solo lee.
agentes.post('/agent/team/search', limiteIntentos(40, 60000), async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  const d = await leerCuerpo(c, zBusquedaEquipo);
  if (!(await gerenteActivo(db, a)) || !a.usuario_id)
    return c.json({ personas: [], hayMas: false });
  // C-GERENTE-POR-CIUDAD: el Gerente de Operaciones encuentra solo a los de su tipo de vehículo.
  const { personas, hayMas } = await buscarEnEquipo(db, a.usuario_id, d.texto, c.env, {
    zonaId: a.zona_id,
    permitidas: (ids) => delVehiculo(db, a.operador?.vehiculo, ids, (id) => id),
  });
  const dinero =
    a.operador || !personas.length
      ? null
      : await dineroDeConductores(
          db,
          personas.map((p) => p.id),
        );
  return c.json({ personas: personas.map((p) => paraElPanel(p, dinero)), hayMas });
});

agentes.get('/agent/team', async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  const zona = await db
    .prepare('SELECT id, nombre, pais FROM zonas WHERE id = ?')
    .bind(a.zona_id)
    .first<{ id: string; nombre: string; pais: string }>();
  const esGerente = await gerenteActivo(db, a);
  const liderId = esGerente ? a.usuario_id : null;
  let equipo = liderId ? await equipoDelLider(db, liderId, c.env, null, a.zona_id) : null;
  // C-GERENTE-POR-CIUDAD: el Gerente de Operaciones ve a los de su tipo de vehículo.
  if (equipo && liderId && a.operador?.vehiculo) {
    const { vehiculo } = a.operador;
    const personas = await delVehiculo(db, vehiculo, equipo.personas, (p) => p.id);
    // Una copia: la vista guardada es la misma que ve el Gerente de Zona y no se toca.
    equipo = {
      ...equipo,
      personas,
      contadores: {
        ...contarEquipo(personas),
        ...(equipo.parcial
          ? await contadoresDeTodos(db, equipo.id, liderId, (ids) =>
              delVehiculo(db, vehiculo, ids, (id) => id),
            )
          : {}),
      },
    };
  }
  // C-PROMO-PASADA-A-SALDO: de cada persona, cuánto se le debe en efectivo y cuánto pasó a su saldo.
  const dinero =
    equipo && !a.operador
      ? await dineroDeConductores(
          db,
          equipo.personas.map((p) => p.id),
        )
      : null;
  return c.json({
    esGerente,
    // C-GERENTE-OPERACIONES: quién está en el panel (el Gerente de Operaciones ve «Equipo de …»).
    esOperaciones: Boolean(a.operador),
    // C-PALANCA-KYC: sin el permiso no hay «Registrar conductor» ni «Verificación».
    puedeKyc: puedeKyc(a),
    zona: zona
      ? {
          id: zona.id,
          nombre: zona.nombre,
          pais: zona.pais.toUpperCase(),
          tituloOpcional: await tituloOpcionalEn(db, zona.id, zona.pais.toUpperCase()),
          recibeConductores: await zonaRecibeConductores(db, zona.id),
        }
      : null,
    equipo: equipo
      ? {
          codigo: equipo.codigo,
          flota: await flotaZona(db, a.zona_id, a.operador?.vehiculo),
          contadores: equipo.contadores,
          parcial: equipo.parcial,
          personas: equipo.personas.map((p) => paraElPanel(p, dinero)),
        }
      : null,
  });
});

// Solo las señales y acciones de su zona. El diagnóstico sigue en administración.
agentes.get('/agent/team/stuck', async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  if (!(await gerenteActivo(db, a)) || !a.zona_id) return c.json({ cuentas: [] });
  return c.json({ cuentas: await seguimientoZona(db, a) });
});

// C-VEHICULO-SIN-FOTOS: los de SU ciudad que guardaron el vehículo sin la foto del frente, con su
// celular para escribirles. Solo lee; el Gerente de Operaciones ve solo los de su tipo de vehículo.
agentes.get('/agent/team/no-photos', async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  if (!(await gerenteActivo(db, a)) || !a.zona_id) return c.json({ conductores: [] });
  const { vehiculosSinFotos } = await import('../vehiculoSinFotos');
  const lista = await vehiculosSinFotos(db, { zonaId: a.zona_id });
  c.header('Cache-Control', 'private, no-store');
  return c.json({
    conductores: await delVehiculo(db, a.operador?.vehiculo, lista, (x) => x.conductorId),
  });
});

agentes.post('/agent/team/stuck/:id/contact', limiteIntentos(90, 60000), async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  const id = c.req.param('id');
  if (!id || id.length > 128) throw new ErrorDatos('Conductor no válido.', undefined, 400);
  if (
    !a.zona_id ||
    !(await gerenteActivo(db, a)) ||
    !(await conductorDelTipo(db, id, a.operador?.vehiculo ?? ''))
  )
    throw new ErrorDatos('No tienes acceso a este seguimiento.', undefined, 403);
  const { incidentes } = await leerCuerpo(
    c,
    z.object({ incidentes: z.array(z.string().min(1).max(128)).min(1).max(10) }),
  );
  await registrarContacto(db, a, id, incidentes);
  return c.json({ ok: true });
});

/**
 * C-ESPERA-CON-TOPE (12 dic 2026, orden de Richard): el Gerente de Zona cierra el viaje trabado de
 * un conductor de SU ciudad (lo mismo que «Cerrar el viaje trabado» del superadmin): sin cargo ni
 * marca para nadie, y el conductor queda libre. Queda en la auditoría a su nombre.
 */
agentes.post('/agent/team/stuck/:id/close-trip', limiteIntentos(20, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  if (!(await gerenteActivo(db, a)) || !a.zona_id || !a.usuario_id)
    throw new ErrorDatos('Solo el Gerente de Zona cierra un viaje trabado.', undefined, 403);
  if (!(await conductorDelTipo(db, c.req.param('id'), a.operador?.vehiculo ?? '')))
    throw new ErrorDatos('Este conductor no pertenece a tu equipo.', undefined, 403);
  const { cerrarViajeTrabado, leerViajeHecho } = await import('./cuentasTrabadas');
  return c.json(
    await cerrarViajeTrabado(c.env, db, {
      conductorId: c.req.param('id'),
      actorId: a.usuario_id,
      zonaId: a.zona_id,
      hecho: await leerViajeHecho(c),
    }),
  );
});

/**
 * C-HISTORIAL-DESCONEXIONES: el Gerente de Zona ve quién de SU ciudad se desconectó, por qué, desde
 * dónde y con qué versión de la app (últimas 72 horas). Solo lee.
 */
/**
 * C-AVISOS-ZONA-LOCALES: lo que la zona necesita y le toca resolver a quien está en el panel (tarea al
 * Gerente de Operaciones; reporte al Gerente de Zona). Solo SU zona, solo lee.
 */
agentes.post('/agent/zone-tasks/follow-up', limiteIntentos(60, 60000), async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  const d = await leerCuerpo(
    c,
    z.object({
      id: z.string().min(1).max(80),
      dias: z.union([z.literal(0), z.literal(1), z.literal(3), z.literal(7)]),
      motivo: z.enum(['sin_respuesta', 'contactado', 'desiste', 'otro']),
    }),
  );
  const { tareasDeZona } = await import('../avisosZona');
  const estado = await tareasDeZona(db, a);
  const pendiente = estado.tareas
    .find((x) => x.tipo === 'verificacion_por_completar')
    ?.conductores?.find((x) => x.id === d.id);
  if (!pendiente) throw new ErrorDatos('La tarea ya no está disponible.', undefined, 403);
  const detalle = JSON.stringify({
    autor: a.operador?.id ?? a.id,
    dias: d.dias,
    motivo: d.motivo,
    que: pendiente.que,
  });
  await anotarAccion(db, a.id, 'registro:' + a.zona_id, d.id, detalle, ipDe(c));
  return c.json(await tareasDeZona(db, a));
});

agentes.get('/agent/zone-tasks', async (c) => {
  const a = await exigirAgente(c);
  const { tareasDeZona } = await import('../avisosZona');
  return c.json(await tareasDeZona(base(c), a));
});

/**
 * C-AGENTE-OFERTA: los viajes que esperan conductor ahora en la ciudad del Gerente, cuántos avisos
 * mandó el agente y el último resumen de las horas en que falta oferta. Solo SU ciudad, solo lee.
 */
agentes.get('/agent/oferta', async (c) => {
  const a = await exigirAgente(c);
  const { ofertaDeZona } = await import('../agenteOferta');
  return c.json(await ofertaDeZona(base(c), a.zona_id));
});

/** C-AVISOS-ZONA-LOCALES: «Ser yo el contacto de pánico de mi zona», con su casilla y su número. */
agentes.post('/agent/zone-tasks/panic-contact', limiteIntentos(10, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  const { acepto } = await leerCuerpo(c, z.object({ acepto: z.boolean() }));
  const { ponermeComoContacto, tareasDeZona } = await import('../avisosZona');
  await ponermeComoContacto(db, a, acepto);
  await anotarAccion(
    db,
    a.id,
    'contacto_panico_aceptado',
    a.zona_id,
    a.operador ? `operaciones:${a.operador.id}` : 'gerente',
    ipDe(c),
  ).catch(() => undefined);
  return c.json(await tareasDeZona(db, a));
});

/** C-AVISOS-ZONA-LOCALES: el Gerente de Zona pega el enlace del grupo de WhatsApp de SU zona. */
agentes.post('/agent/zone-tasks/group', limiteIntentos(10, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  const { url, publico } = await leerCuerpo(
    c,
    z.object({
      url: z.string().max(300),
      // C-GRUPOS-POR-PUBLICO: sin dar, el de conductores (como siempre).
      publico: z.enum(['conductores', 'clientes', 'comercios']).optional(),
    }),
  );
  if (!a.operador && !(await gerenteActivo(db, a)))
    throw new ErrorDatos('Solo el Gerente de Zona carga el grupo de su zona.', undefined, 403);
  const { cargarGrupoDesdeTarea, tareasDeZona } = await import('../avisosZona');
  await cargarGrupoDesdeTarea(db, a, url, publico);
  await anotarAccion(db, a.id, 'grupo_zona_cargado', a.zona_id, 'tarea', ipDe(c)).catch(
    () => undefined,
  );
  return c.json(await tareasDeZona(db, a));
});

/** C-AVISOS-ZONA-LOCALES: dejar de ser el contacto (solo quien se puso a sí mismo). */
agentes.delete('/agent/zone-tasks/panic-contact', limiteIntentos(10, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  const { dejarDeSerContacto, tareasDeZona } = await import('../avisosZona');
  await dejarDeSerContacto(db, a);
  await anotarAccion(
    db,
    a.id,
    'contacto_panico_quitado',
    a.zona_id,
    a.operador ? `operaciones:${a.operador.id}` : 'gerente',
    ipDe(c),
  ).catch(() => undefined);
  return c.json(await tareasDeZona(db, a));
});

/**
 * C-AVISOS-ZONA-LOCALES: lo que SÍ le sube al superadmin, resumido (zona sin gerente local, nadie lo
 * resolvió en el plazo, o algo que solo el equipo central puede hacer). Solo lee.
 */
agentes.get('/admin/avisos-zona', async (c) => {
  exigir(c, 'admin');
  const { avisosParaCentral, PLAZO_LOCAL_HORAS, PLAZO_HORAS } = await import('../avisosZona');
  return c.json({
    ...(await avisosParaCentral(base(c))),
    plazoHoras: PLAZO_LOCAL_HORAS,
    plazos: PLAZO_HORAS,
  });
});

agentes.get('/agent/team/disconnections', async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  if (!(await gerenteActivo(db, a)) || !a.zona_id) return c.json({ eventos: [] });
  const { leerHistorialConexion } = await import('../historialConexion');
  const propios = await leerHistorialConexion(db, {
    zonas: [a.zona_id],
    filtro: {
      sql: ' AND COALESCE((SELECT zona_id FROM repartidores WHERE usuario_id=h.conductor_id),u.zona_id)=h.zona_id',
      valores: [],
    },
  });
  const eventos = await delVehiculo(db, a.operador?.vehiculo, propios, (e) => e.conductor_id);
  return c.json({
    eventos: eventos.map(({ id, nombre, evento, motivo, en }) => ({
      id,
      nombre,
      evento,
      motivo,
      en,
    })),
  });
});

/** C-REGISTRO-GERENTE: el Gerente registra y verifica a un conductor de SU zona con la misma alta. */
agentes.post('/agent/drivers/register', limiteIntentos(10, 60_000), async (c) => {
  const a = await exigirAgente(c);
  if (!(await gerenteActivo(base(c), a)) || !a.usuario_id)
    throw new ErrorDatos(
      'Solo el Gerente de Zona registra conductores desde aquí.',
      undefined,
      403,
    );
  exigirPalancaKyc(a);
  const res = await altaConductor(c, { id: a.usuario_id }, (zona) => zona.id === a.zona_id, false);
  if (res.status === 201) {
    const r = (await res.clone().json()) as { id?: string };
    const nombre = r.id
      ? await base(c)
          .prepare('SELECT nombre FROM usuarios WHERE id = ?')
          .bind(r.id)
          .first<{ nombre: string }>()
      : null;
    await firmar(base(c), a, { tipo: 'registro', objeto: r.id ?? '', persona: nombre?.nombre });
  }
  return res;
});

/** C-GERENTE-COMPLETA-VERIFICACION: en qué va la verificación de un conductor de su ciudad. */
agentes.get('/agent/drivers/:id/verification', async (c) => {
  const a = await exigirAgente(c);
  if (!(await gerenteActivo(base(c), a)))
    throw new ErrorDatos('Solo el Gerente de Zona ve las verificaciones.', undefined, 403);
  exigirPalancaKyc(a);
  if (!(await conductorDelTipo(base(c), c.req.param('id'), a.operador?.vehiculo ?? '')))
    throw new ErrorDatos('Este conductor no pertenece a tu equipo.', undefined, 403);
  return c.json(await estadoVerificacion(base(c), a, c.req.param('id')));
});

/** C-GERENTE-COMPLETA-VERIFICACION: completar, en persona, lo que le falta (queda en revisión). */
agentes.post('/agent/drivers/:id/verification', limiteIntentos(20, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  if (!(await gerenteActivo(db, a)))
    throw new ErrorDatos('Solo el Gerente de Zona completa verificaciones.', undefined, 403);
  exigirPalancaKyc(a);
  if (!(await conductorDelTipo(base(c), c.req.param('id'), a.operador?.vehiculo ?? '')))
    throw new ErrorDatos('Este conductor no pertenece a tu equipo.', undefined, 403);
  let forma: Record<string, unknown>;
  try {
    forma = (await c.req.parseBody()) as Record<string, unknown>;
  } catch {
    throw new ErrorDatos('No llegaron las fotos.', undefined, 400);
  }
  const r = await completarVerificacion(c.env, db, a, c.req.param('id'), forma);
  const nombre = await db
    .prepare('SELECT nombre FROM usuarios WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{ nombre: string }>();
  await firmar(db, a, { tipo: 'verificacion', persona: nombre?.nombre });
  return c.json(r);
});

agentes.post('/agent/payouts/lookup', limiteIntentos(20, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const { codigo } = await leerCuerpo(c, z.object({ codigo: z.string().trim().min(1).max(40) }));
  return c.json({ cobro: await buscarCobro(base(c), a, codigo, ipDe(c)) });
});

/** C-AGENTE-PIN: el PIN de 4 números (crearlo, o cambiarlo con el actual). */
agentes.post('/agent/pin', limiteIntentos(10, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const d = await leerCuerpo(
    c,
    z.object({ pin: z.string().regex(/^\d{4}$/), actual: z.string().max(4).optional() }),
  );
  if (esOperador(a)) await ponerPinOperador(base(c), a, d.pin, d.actual);
  else await ponerPin(base(c), a, d.pin, d.actual);
  return c.json({ ok: true });
});

export const zPin = z.string().max(4).optional();

agentes.post('/agent/payouts/:id/pay', limiteIntentos(20, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const { codigo, pin } = await leerCuerpo(
    c,
    z.object({ codigo: z.string().trim().min(1).max(40), pin: zPin }),
  );
  const db = base(c);
  await exigirPinDeSesion(db, a, pin);
  const cobroId = c.req.param('id');
  if (a.operador) {
    const cobro = await db
      .prepare('SELECT monto FROM cobros_efectivo WHERE id = ? AND zona_id = ?')
      .bind(cobroId, a.zona_id)
      .first<{ monto: number }>();
    if (cobro) await exigirTopeOperador(db, a, 'pago', Number(cobro.monto));
  }
  const recibo = await pagarCobro(c.env, db, a, { cobroId, codigo, ip: ipDe(c) });
  if (recibo)
    await firmar(db, a, {
      tipo: 'pago',
      objeto: cobroId,
      persona: recibo.conductor,
      monto: recibo.monto,
      efectivo: -recibo.monto,
    });
  return c.json({ recibo: reciboPara(a, recibo) });
});

agentes.post('/agent/drivers/find', limiteIntentos(12, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const d = await leerCuerpo(
    c,
    z
      .object({
        telefono: zCelular().pipe(z.string().trim().max(30)).optional(),
        codigo: z.string().trim().max(20).optional(),
      })
      .refine((x) => Boolean(x.telefono || x.codigo), {
        error: 'Escribe el teléfono o el código del conductor.',
      }),
  );
  return c.json({ conductor: await buscarConductor(base(c), a, { ...d, ip: ipDe(c) }) });
});

agentes.post('/agent/sales', limiteIntentos(20, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const d = await leerCuerpo(
    c,
    z.object({
      conductorId: z.string().min(1).max(64),
      monto: z.number().int().min(1).max(TOPES_AGENTE.ventaMaxima),
      idem: z.string().regex(/^[a-zA-Z0-9-]{8,40}$/),
      medio: z.enum(['efectivo', 'pago_movil']).default('efectivo'),
      // C-VENTA-DOS-MONEDAS: dólares o bolívares (sin el campo, la moneda de su ciudad).
      cobradoEn: z.enum(['USD', 'VES']).optional(),
      pin: zPin,
    }),
  );
  const db = base(c);
  await exigirPinDeSesion(db, a, d.pin);
  await exigirPagoMovilParaVender(db, a);
  await exigirTopeOperador(db, a, 'venta', d.monto);
  const recibo = await venderSaldo(c.env, db, a, {
    conductorId: d.conductorId,
    monto: d.monto,
    idem: d.idem,
    medio: d.medio,
    cobradoEn: d.cobradoEn,
    ip: ipDe(c),
  });
  await firmar(db, a, {
    tipo: 'venta',
    objeto: recibo.ventaId,
    persona: recibo.conductor,
    monto: recibo.monto,
    efectivo: d.medio === 'pago_movil' ? 0 : recibo.monto,
  });
  return c.json({ recibo: reciboPara(a, recibo) }, 201);
});

/** C-VENTA-COMERCIO: los comercios de su equipo a los que puede venderles saldo. */
agentes.get('/agent/businesses', async (c) => {
  const a = await exigirAgente(c);
  return c.json({ comercios: await comerciosDelAgente(base(c), a) });
});

/** C-VENTA-COMERCIO: vender saldo a un comercio de su equipo, con su PIN (como a un conductor). */
agentes.post('/agent/business-sales', limiteIntentos(20, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const d = await leerCuerpo(
    c,
    z.object({
      usuarioId: z.string().min(1).max(64),
      monto: z.number().int().min(1).max(TOPES_AGENTE.ventaMaxima),
      idem: z.string().regex(/^[a-zA-Z0-9-]{8,40}$/),
      medio: z.enum(['efectivo', 'pago_movil']).default('efectivo'),
      pin: zPin,
    }),
  );
  const db = base(c);
  await exigirPinDeSesion(db, a, d.pin);
  await exigirPagoMovilParaVender(db, a);
  await exigirTopeOperador(db, a, 'venta', d.monto);
  const recibo = await venderSaldoComercio(db, a, {
    usuarioId: d.usuarioId,
    monto: d.monto,
    idem: d.idem,
    medio: d.medio,
    ip: ipDe(c),
  });
  await firmar(db, a, {
    tipo: 'venta_comercio',
    objeto: recibo.ventaId,
    persona: recibo.conductor,
    monto: recibo.monto,
    efectivo: d.medio === 'pago_movil' ? 0 : recibo.monto,
  });
  return c.json({ recibo: reciboPara(a, recibo) }, 201);
});

/** C-AGENTE-DESHACER: anular una venta suya en sus primeros 10 minutos. */
agentes.post('/agent/sales/:id/undo', limiteIntentos(10, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const d = await leerCuerpo(
    c,
    z.object({ pin: zPin, motivo: z.string().trim().max(120).default('') }),
  );
  const db = base(c);
  await exigirPinDeSesion(db, a, d.pin);
  const ventaId = c.req.param('id');
  // C-GERENTE-OPERACIONES: la firma de la venta (quién la hizo y cuánto entró en efectivo).
  const venta = await db
    .prepare(
      'SELECT operador_id, monto, efectivo, persona FROM operaciones_firmas WHERE id = ? AND agente_id = ?',
    )
    .bind(`venta:${ventaId}`, a.id)
    .first<{ operador_id: string | null; monto: number; efectivo: number; persona: string }>();
  // El Gerente de Operaciones solo anula SUS ventas.
  if (a.operador && venta?.operador_id !== a.operador.id)
    throw new ErrorDatos('Solo puedes anular las ventas que hiciste tú.', undefined, 403);
  const r = await deshacerVenta(c.env, db, a, { ventaId, motivo: d.motivo, ip: ipDe(c) });
  if (venta)
    await firmar(db, a, {
      tipo: 'anulacion',
      objeto: ventaId,
      persona: venta.persona,
      monto: Number(venta.monto),
      efectivo: -Number(venta.efectivo),
      operadorId: venta.operador_id,
    });
  return c.json({ anulada: r, historial: await historialDeSesion(db, a) });
});

/** C-PROMO-GERENTE: su saldo promocional (aparte de lo que vende) y lo que dio. */
agentes.get('/agent/promo', async (c) => {
  const a = await exigirAgente(c);
  return c.json(await promoDeSesion(base(c), a));
});

/**
 * C-GERENTE-OPERACIONES: el Gerente de Operaciones ve lo que hay para dar y SOLO lo que dio él (ni lo
 * que Divoox le cargó al Gerente ni lo que dieron otros).
 */
async function promoDeSesion(db: D1Database, a: QuienOpera) {
  const p = await promoDelGerente(db, a);
  if (!a.operador) return p;
  const suyas = await db
    .prepare("SELECT objeto FROM operaciones_firmas WHERE operador_id = ? AND tipo = 'promo'")
    .bind(a.operador.id)
    .all<{ objeto: string }>();
  const ids = new Set(suyas.results.map((x) => x.objeto));
  return { ...p, movimientos: p.movimientos.filter((m) => ids.has(m.id)) };
}

/** El historial de quien está en el panel: el Gerente lo ve todo firmado; el otro, solo lo suyo. */
async function historialDeSesion(db: D1Database, a: QuienOpera) {
  if (esOperador(a)) return historialOperador(db, a);
  return historialGerenteFirmado(db, a, await historialAgente(db, a.id));
}

agentes.post('/agent/promo/find', limiteIntentos(12, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const d = await leerCuerpo(
    c,
    z
      .object({
        tipo: z.enum(['conductor', 'cliente']),
        telefono: zCelular().pipe(z.string().trim().max(30)).optional(),
        codigo: z.string().trim().max(20).optional(),
      })
      .refine((x) => Boolean(x.telefono || x.codigo), {
        error: 'Escribe el teléfono o el código de la persona.',
      }),
  );
  return c.json({ persona: await buscarPersonaPromo(base(c), a, { ...d, ip: ipDe(c) }) });
});

/** La foto de prueba (opcional): se guarda privada y la entrega la nombra. */
agentes.post('/agent/promo/proof', limiteIntentos(10, 60_000), async (c) => {
  const a = await exigirAgente(c);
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
  const clave = `promo-prueba/${a.id}/${nuevoId()}`;
  await guardarFoto(c.env.BUCKET, clave, bytes, tipo, { cacheControl: 'private, no-store' });
  return c.json({ prueba: `foto:${clave}` }, 201);
});

agentes.post('/agent/promo/grants', limiteIntentos(20, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const d = await leerCuerpo(
    c,
    z.object({
      personaId: z.string().min(1).max(64),
      tipo: z.enum(['conductor', 'cliente']),
      monto: z.number().int().min(1).max(PROMO_CARGA_MAXIMA),
      motivo: z.string().trim().max(200),
      prueba: z.string().trim().max(300).default(''),
      idem: z.string().regex(/^[a-zA-Z0-9-]{8,40}$/),
      pin: zPin,
    }),
  );
  const db = base(c);
  await exigirPinDeSesion(db, a, d.pin);
  const recibo = await darPromo(c.env, db, a, {
    personaId: d.personaId,
    tipo: d.tipo,
    monto: d.monto,
    motivo: d.motivo,
    prueba: d.prueba,
    idem: d.idem,
    ip: ipDe(c),
  });
  await firmar(db, a, {
    tipo: 'promo',
    objeto: recibo.id,
    persona: recibo.nombre,
    monto: recibo.monto,
  });
  return c.json({ recibo, promo: await promoDeSesion(db, a) }, 201);
});

/** C-AGENTE-CAJA: su caja, sus liquidaciones y sus últimos cierres. */
agentes.get('/agent/cash', async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  // C-GERENTE-OPERACIONES: «Mi caja» del Gerente de Operaciones (su efectivo, nunca el del Gerente).
  if (esOperador(a)) return c.json({ caja: await cajaOperador(db, a) });
  await asegurarLiquidacion(db, a.id, a.zona_id);
  return c.json({
    caja: await cajaAgente(db, a),
    liquidaciones: await liquidacionesDe(db, a.id),
    cierres: await cierresDe(db, a.id),
    // C-BILLETERA-GERENTE: lo cobrado en dólares y en bolívares, lo entregado y venta por venta.
    billetera: await billeteraVentas(db, a.id),
  });
});

/**
 * C-BILLETERA-GANANCIAS: «Mi billetera» del Gerente de Zona en su panel web: todo lo ganado y no
 * pagado, por mes y semana, con el dinero de sus ventas. El Gerente de Operaciones nunca la ve
 * (C-GERENTE-OPERACIONES: ninguna ruta le muestra el dinero del Gerente). Sin cargo, `null`.
 */
agentes.get('/agent/wallet', async (c) => {
  const a = await exigirAgente(c);
  c.header('Cache-Control', 'no-store');
  if (esOperador(a))
    throw new ErrorDatos('La billetera es solo del Gerente de Zona.', undefined, 403);
  const db = base(c);
  const g = a.usuario_id ? await cargoDeUsuario(db, a.usuario_id, a.zona_id) : null;
  return c.json({ billetera: g ? await billeteraGerente(db, g) : null });
});

/** C-AGENTE-CIERRE: el cierre del día en un toque (con su PIN). */
agentes.post('/agent/close-day', limiteIntentos(10, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const { pin } = await leerCuerpo(c, z.object({ pin: zPin }));
  const db = base(c);
  // C-GERENTE-OPERACIONES: el cierre es una foto de la caja del Gerente (fondo y deuda): solo él.
  if (a.operador)
    throw new ErrorDatos('El cierre del día lo hace tu Gerente de Zona.', undefined, 403);
  await exigirPin(db, a, pin);
  const cierre = await cerrarDia(db, a);
  await anotarAccion(db, a.id, 'cierre_dia', cierre?.dia ?? '', '', ipDe(c)).catch(() => undefined);
  return c.json({ cierre });
});

agentes.get('/agent/history', async (c) => {
  const a = await exigirAgente(c);
  return c.json({ historial: await historialDeSesion(base(c), a) });
});

// ───────────────── C-GERENTE-OPERACIONES: la pestaña «Operaciones» del Gerente ─────────────────

// ── C-OPERACIONES-PERFIL: «Mi perfil» del Gerente de Operaciones ──────────────────────────────

// La lista va escrita aquí: importarla de perfilOperador al cargar el módulo choca con un ciclo de
// importaciones (llega sin definir). FOTOS_PERFIL la sigue validando por tipo.
const zFotoPerfil = z.enum(['foto', 'cedula', 'rif'] as const satisfies typeof FOTOS_PERFIL);

agentes.get('/agent/profile', async (c) => {
  const a = await exigirAgente(c);
  exigirOperador(a);
  return c.json(await vistaPerfil(base(c), a.operador.id, a.zona_id));
});

agentes.put('/agent/profile', limiteIntentos(30, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const d = await leerCuerpo(c, esquemaPerfil);
  const db = base(c);
  await guardarPerfil(db, a, d);
  exigirOperador(a);
  return c.json(await vistaPerfil(db, a.operador.id, a.zona_id));
});

agentes.post('/agent/profile/photo/:tipo', limiteIntentos(20, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const tipo = zFotoPerfil.safeParse(c.req.param('tipo'));
  if (!tipo.success) throw new ErrorDatos('Esa foto no existe.', undefined, 404);
  const db = base(c);
  await subirFotoPerfil(c.env, db, a, tipo.data, new Uint8Array(await c.req.arrayBuffer()));
  exigirOperador(a);
  return c.json(await vistaPerfil(db, a.operador.id, a.zona_id), 201);
});

agentes.get('/agent/profile/photo/:tipo', limiteIntentos(40, 60_000), async (c) => {
  const a = await exigirAgente(c);
  exigirOperador(a);
  const tipo = zFotoPerfil.safeParse(c.req.param('tipo'));
  if (!tipo.success) throw new ErrorDatos('Esa foto no existe.', undefined, 404);
  return servirFotoPerfil(c.env, base(c), a.operador.id, tipo.data);
});

/** El Gerente de Zona ve las fotos del perfil de uno de los suyos (nunca las de otro Gerente). */
agentes.get('/agent/operations/:id/photo/:tipo', limiteIntentos(40, 60_000), async (c) => {
  const a = await exigirAgente(c);
  soloGerente(a);
  const tipo = zFotoPerfil.safeParse(c.req.param('tipo'));
  if (!tipo.success) throw new ErrorDatos('Esa foto no existe.', undefined, 404);
  const db = base(c);
  const suyo = await db
    .prepare('SELECT id FROM gerentes_operaciones WHERE id = ? AND agente_id = ?')
    .bind(c.req.param('id'), a.id)
    .first<{ id: string }>();
  if (!suyo) throw new ErrorDatos('Esa persona no es de tu equipo.', undefined, 404);
  return servirFotoPerfil(c.env, db, suyo.id, tipo.data);
});

agentes.get('/agent/operations', async (c) => {
  const a = await exigirAgente(c);
  soloGerente(a);
  return c.json(await operacionesDelGerente(base(c), a));
});

/** Todo lo que hizo su equipo de operaciones, con fecha y hora; se filtra por persona. */
agentes.get('/agent/operations/activity', async (c) => {
  const a = await exigirAgente(c);
  soloGerente(a);
  const operador = c.req.query('operador') || null;
  return c.json(await actividadOperaciones(base(c), a, operador));
});

/** La ficha de una persona: conexión, dinero por día y por semana, y su actividad. */
agentes.get('/agent/operations/:id', async (c) => {
  const a = await exigirAgente(c);
  soloGerente(a);
  return c.json(await fichaOperador(base(c), a, c.req.param('id')));
});

const zTopeDia = z.number().int().min(100).max(TOPES_AGENTE.diaMaximo).nullable();

/**
 * C-OPERACIONES-BIENVENIDA (12 dic 2026, fallo real: Fernando en Valencia) — todos los países. Al
 * agregar un Gerente de Operaciones o cambiarle el celular, le sale la bienvenida por WhatsApp con el
 * enlace de su panel, y queda su entrega a la vista de su Gerente. Nunca frena el alta.
 */
async function bienvenidaAlOperador(
  c: Context<{ Bindings: Env; Variables: Variables }>,
  db: D1Database,
  g: Pick<Agente, 'id' | 'nombre' | 'zona_id' | 'usuario_id'>,
  operadorId: string,
) {
  const o = await db
    .prepare('SELECT nombre, telefono, idioma FROM gerentes_operaciones WHERE id = ?')
    .bind(operadorId)
    .first<{ nombre: string; telefono: string; idioma: string | null }>();
  if (!o) return;
  const ciudad = await ciudadAgentes(db, g.zona_id);
  await bienvenidaOperador(c.env, db, {
    operadorId,
    nombre: o.nombre,
    telefono: o.telefono,
    idioma: o.idioma === 'en' ? 'en' : 'es',
    gerente: g.nombre,
    ciudad: ciudad.nombre,
    anotarA: g.usuario_id ?? (await anotarADe(db, g.id)),
  });
}

/** «¿Quisiste decir …?» mientras el Gerente escribe el celular (no bloquea nada; solo lee). */
agentes.post('/agent/operations/phone-check', limiteIntentos(40, 60_000), async (c) => {
  const a = await exigirAgente(c);
  soloGerente(a);
  const { telefono } = await leerCuerpo(c, z.object({ telefono: z.string().trim().max(30) }));
  const db = base(c);
  const ciudad = await ciudadAgentes(db, a.zona_id);
  return c.json({ sugerencia: await sugerenciaCelular(db, a.zona_id, ciudad.pais, telefono) });
});

agentes.post('/agent/operations', limiteIntentos(10, 60_000), async (c) => {
  const a = await exigirAgente(c);
  soloGerente(a);
  const d = await leerCuerpo(
    c,
    z.object({
      // C-OPERACIONES-PERFIL: el alta pide SOLO nombre y apellido, su WhatsApp y la ciudad; la parte
      // y los topes se ponen después en «Cambiar» (sin parte = 0 %, sin topes = los del Gerente).
      nombre: zNombreCompleto(),
      telefono: zCelular().pipe(z.string().trim().min(7).max(30)),
      zonaId: z.string().trim().min(1).max(64),
      parteBp: z.number().int().min(0).max(5_000).default(0),
      topeVentaDia: zTopeDia.default(null),
      topePagoDia: zTopeDia.default(null),
      idioma: z.enum(['es', 'en']).default('es'),
      vehiculo: z.enum(['', ...TIPOS_OPERADOR]).default(''),
      pin: zPin,
    }),
  );
  const db = base(c);
  await exigirPin(db, a, d.pin);
  const id = await agregarOperador(db, a, d);
  await bienvenidaAlOperador(c, db, a, id);
  return c.json({ id, ...(await operacionesDelGerente(db, a)) }, 201);
});

agentes.patch('/agent/operations/:id', limiteIntentos(20, 60_000), async (c) => {
  const a = await exigirAgente(c);
  soloGerente(a);
  const d = await leerCuerpo(
    c,
    z.object({
      estado: z.enum(['activo', 'pausado', 'quitado']).optional(),
      nombre: z.string().trim().min(3).max(80).optional(),
      telefono: z.string().trim().min(7).max(20).optional(),
      parteBp: z.number().int().min(0).max(5_000).optional(),
      topeVentaDia: zTopeDia.optional(),
      topePagoDia: zTopeDia.optional(),
      nuevoPin: z.boolean().optional(),
      vehiculo: z.enum(['', ...TIPOS_OPERADOR]).optional(),
      pin: zPin,
    }),
  );
  const db = base(c);
  await exigirPin(db, a, d.pin);
  const cambios: Partial<typeof d> = { ...d };
  delete cambios.pin;
  const hecho = await cambiarOperador(db, a, c.req.param('id'), cambios);
  if (hecho.celularNuevo) await bienvenidaAlOperador(c, db, a, c.req.param('id'));
  return c.json(await operacionesDelGerente(db, a));
});

/** «Recibí su efectivo» o «Le di efectivo para pagar», con el PIN del Gerente. */
agentes.post('/agent/operations/:id/cash', limiteIntentos(20, 60_000), async (c) => {
  const a = await exigirAgente(c);
  soloGerente(a);
  const d = await leerCuerpo(
    c,
    z.object({
      tipo: z.enum(['entrega', 'adelanto']),
      monto: z.number().int().min(1).max(TOPES_AGENTE.anotacionMaxima),
      pin: zPin,
    }),
  );
  const db = base(c);
  await exigirPin(db, a, d.pin);
  await moverEfectivo(db, a, c.req.param('id'), d.tipo, d.monto);
  return c.json(await operacionesDelGerente(db, a));
});

/**
 * La foto del conductor que el agente tiene delante (la de su verificación). Solo si acaba de ver su
 * código o de buscarlo; nunca se guarda en el navegador.
 */
agentes.get('/agent/photo/:objeto', limiteIntentos(40, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const db = base(c);
  const objeto = c.req.param('objeto');
  if (!(await loTieneDelante(db, a.id, objeto)))
    throw new ErrorDatos('Eso ya no está disponible.', undefined, 404);
  const f = await db
    .prepare(
      `SELECT k.selfie FROM kyc k
        WHERE k.usuario_id = COALESCE((SELECT conductor_id FROM cobros_efectivo WHERE id = ?1 AND zona_id = ?2), ?1)
          AND EXISTS (SELECT 1 FROM repartidores r WHERE r.usuario_id = k.usuario_id AND r.zona_id = ?2)`,
    )
    .bind(objeto, a.zona_id)
    .first<{ selfie: string | null }>();
  const archivo = f?.selfie && c.env.BUCKET ? await c.env.BUCKET.get(f.selfie) : null;
  if (!archivo) throw new ErrorDatos('Eso ya no está disponible.', undefined, 404);
  return new Response(archivo.body, {
    headers: {
      'content-type': archivo.httpMetadata?.contentType ?? 'image/jpeg',
      'cache-control': 'private, no-store',
    },
  });
});

// ───────────────────────────── El conductor ─────────────────────────────

agentes.get('/repartidor/cobro-efectivo', async (c) => {
  const u = exigir(c, 'repartidor');
  return c.json(await estadoCobroEfectivo(base(c), u.id));
});

// Muchos conductores pueden compartir la misma red (la del operador): el límite es holgado; lo
// que protege el dinero son las condiciones de la sentencia, no este freno.
agentes.post('/repartidor/cobro-efectivo', limiteIntentos(30, 60_000), async (c) => {
  const u = exigir(c, 'repartidor');
  const { monto } = await leerCuerpo(
    c,
    z.object({ monto: z.number().int().min(1).max(TOPES_AGENTE.pagoMaximo) }),
  );
  return c.json({ cobro: await pedirCobroEfectivo(base(c), u.id, monto) }, 201);
});

/** C-AGENTES-CERCA: «Agentes cerca de ti» en Driver, con su WhatsApp. Solo lee. */
agentes.get('/repartidor/agentes-cerca', async (c) => {
  const u = exigir(c, 'repartidor');
  return c.json(await agentesCerca(base(c), u.id));
});

agentes.delete('/repartidor/cobro-efectivo', async (c) => {
  const u = exigir(c, 'repartidor');
  await cancelarCobroEfectivo(base(c), u.id);
  return c.json({ ok: true });
});

// ───────────────────────────── El equipo: Dinero → Agentes ─────────────────────────────

const auditar = (
  db: D1Database,
  actorId: string,
  accion: string,
  objeto: string,
  despues: unknown,
) =>
  db
    .prepare(
      'INSERT INTO auditoria_admin (actor_id, accion, objeto, despues_json) VALUES (?, ?, ?, ?)',
    )
    .bind(actorId, accion, objeto, JSON.stringify(despues));

const topes = {
  topePago: z.number().int().min(100).max(TOPES_AGENTE.pagoMaximo),
  topeDia: z.number().int().min(100).max(TOPES_AGENTE.diaMaximo),
  topeVenta: z.number().int().min(100).max(TOPES_AGENTE.ventaMaxima),
  topeDeuda: z.number().int().min(100).max(TOPES_AGENTE.deudaMaxima),
  avisoFondo: z.number().int().min(0).max(TOPES_AGENTE.anotacionMaxima),
};
const datosAgente = {
  nombre: z.string().trim().min(3).max(80),
  telefono: zCelular().pipe(z.string().trim().max(30)).default(''),
  idioma: z.enum(['es', 'en']).default('es'),
  zonaId: z.string().min(1).max(64),
  direccion: z.string().trim().max(160).default(''),
  horario: z.string().trim().max(120).default(''),
};

agentes.get('/admin/agentes', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  await vencerCobros(db);
  return c.json({
    agentes: await listarAgentes(db),
    ciudades: await ciudadesAgentes(db),
    topes: TOPES_AGENTE,
    alertas: await alertasAbiertas(db),
    porFirmar: await fondosPorFirmar(db),
  });
});

/** C-PROMO-GERENTE: el reporte del saldo promocional (cargado, dado y lo que queda por Gerente). */
agentes.get('/admin/agentes-promo', async (c) => {
  exigir(c, 'admin');
  return c.json(await reportePromo(base(c)));
});

agentes.put('/admin/agentes-promo/topes', async (c) => {
  const u = exigir(c, 'admin');
  const { topePersonaDia } = await leerCuerpo(
    c,
    z.object({ topePersonaDia: z.number().int().min(1) }),
  );
  const db = base(c);
  await guardarTopesPromo(db, topePersonaDia, u.id);
  return c.json(await reportePromo(db));
});

/** La foto de prueba de una entrega, solo para el equipo. */
agentes.get('/admin/agentes-promo/prueba', async (c) => {
  exigir(c, 'admin');
  const clave = c.req.query('clave') ?? '';
  if (!/^promo-prueba\/[\w-]+\/[\w-]+$/.test(clave) || !c.env.BUCKET)
    throw new ErrorDatos('No encontramos esa foto.', undefined, 404);
  const o = await c.env.BUCKET.get(clave);
  if (!o) throw new ErrorDatos('No encontramos esa foto.', undefined, 404);
  return new Response(o.body, {
    headers: {
      'content-type': o.httpMetadata?.contentType ?? 'image/jpeg',
      'cache-control': 'private, no-store',
    },
  });
});

/** Cargar saldo promocional a un Gerente, o retirarle el que no usó (monto y motivo). */
agentes.post('/admin/agentes/:id/promo', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      accion: z.enum(['cargar', 'retirar']),
      monto: z.number().int().min(1).max(PROMO_CARGA_MAXIMA),
      motivo: z.string().trim().max(200),
      idem: z.string().regex(/^[a-zA-Z0-9-]{8,40}$/),
    }),
  );
  const db = base(c);
  const disponible = await moverPromoEquipo(db, {
    agenteId: c.req.param('id'),
    ...d,
    autorId: u.id,
  });
  return c.json({ disponible, reporte: await reportePromo(db) });
});

/** C-AGENTE-ALERTAS: la bandeja (ventas raras, mismo conductor, fondo bajo, PIN bloqueado). */
agentes.get('/admin/agentes/alertas', async (c) => {
  exigir(c, 'admin');
  return c.json({ alertas: await alertasAbiertas(base(c)) });
});

agentes.post('/admin/agentes/alertas/:id/vista', async (c) => {
  const u = exigir(c, 'admin');
  const db = base(c);
  await marcarAlertaVista(db, c.req.param('id'), u.id);
  await auditar(db, u.id, 'agente.alerta.vista', `alerta:${c.req.param('id')}`, {}).run();
  return c.json({ alertas: await alertasAbiertas(db) });
});

/** C-AGENTE-DOBLE-FIRMA: la segunda persona firma (o rechaza) un fondo grande. */
agentes.post('/admin/agentes/fondos/:id/firmar', async (c) => {
  const u = exigir(c, 'admin');
  const { aprobar } = await leerCuerpo(c, z.object({ aprobar: z.boolean() }));
  const db = base(c);
  const saldos = await firmarFondo(db, { id: c.req.param('id'), autorId: u.id, aprobar });
  if (!saldos || !('auditado' in saldos))
    await auditar(
      db,
      u.id,
      aprobar ? 'agente.fondo.firmar' : 'agente.fondo.rechazar',
      `fondo:${c.req.param('id')}`,
      {
        ...(saldos ?? {}),
      },
    ).run();
  // C-FALTA-FONDO-CIUDAD: un fondo en bolívares firmado también despeja el aviso de su ciudad.
  if (aprobar)
    await avisarRetirosSinFondo(db, correosRevisorExtra(c.env)).catch((e: unknown) =>
      console.error('caja: revisar la falta de fondo por ciudad', e),
    );
  return c.json({ porFirmar: await fondosPorFirmar(db), agentes: await listarAgentes(db) });
});

/** C-AGENTE-ROL: buscar la cuenta de Divoox que se va a nombrar agente (correo o teléfono). */
agentes.get('/admin/agentes/cuentas', async (c) => {
  exigir(c, 'admin');
  const q = (c.req.query('q') ?? '').trim().toLowerCase();
  if (q.length < 4) return c.json({ cuentas: [] });
  const digitos = q.replace(/\D/g, '');
  const { results } = await base(c)
    .prepare(
      `SELECT u.id, u.nombre, u.correo, u.rol, u.telefono, u.zona_id,
              (SELECT a.id FROM agentes a WHERE a.usuario_id = u.id) AS agente_id
         FROM usuarios u
        WHERE u.activo = 1 AND (lower(u.correo) = ?1 ${digitos.length >= 7 ? "OR u.telefono_canonico LIKE '%' || ?2" : ''})
        LIMIT 8`,
    )
    // C-LIMITES-D1: el final buscado, a la medida de los 50 bytes de D1 (un número largo respondía 500).
    .bind(
      ...(digitos.length >= 7 ? [q, textoParaLike(digitos, 'termina', { escapar: false })] : [q]),
    )
    .all<Record<string, string | null>>();
  return c.json({
    cuentas: results.map((r) => ({
      id: r.id,
      nombre: r.nombre,
      correo: r.correo,
      rol: r.rol,
      telefonoFinal: String(r.telefono ?? '')
        .replace(/\D/g, '')
        .slice(-4),
      zonaId: r.zona_id,
      yaEsAgente: Boolean(r.agente_id),
    })),
  });
});

/**
 * C-AGENTE-ROL: nombrar «Agente Divoox» a cualquier cuenta, en una ciudad. Su cuenta de agente sigue
 * aparte (privilegio mínimo, C-AGENTE-DIVOOX): se crea con su nombre, correo y teléfono, queda unida
 * a la cuenta y recibe su enlace para crear la contraseña del panel de agente.
 */
agentes.post('/admin/agentes/desde-cuenta', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      usuarioId: z.string().min(1).max(64),
      zonaId: z.string().min(1).max(64),
      direccion: z.string().trim().max(160).default(''),
      horario: z.string().trim().max(120).default(''),
      lat: z.number().min(-90).max(90).nullable().default(null),
      lng: z.number().min(-180).max(180).nullable().default(null),
    }),
  );
  const db = base(c);
  await ciudadAgentes(db, d.zonaId);
  const cuenta = await db
    .prepare(
      'SELECT id, nombre, correo, telefono, idioma FROM usuarios WHERE id = ? AND activo = 1',
    )
    .bind(d.usuarioId)
    .first<{
      id: string;
      nombre: string;
      correo: string;
      telefono: string | null;
      idioma: string | null;
    }>();
  if (!cuenta) throw new ErrorDatos('Esa cuenta no existe o está apagada.', 'usuarioId', 404);
  await exigirGerenteDeLaZona(db, d.zonaId, cuenta.id);
  // C-GERENTE-CON-PANEL: la misma pieza que usa nombrar. Al nombrar ya nace su panel; aquí se completa
  // dónde atiende (y se crea si le faltaba). Nunca hay dos cuentas del panel para la misma persona.
  const panel = await asegurarPanelGerente(c.env, db, {
    usuarioId: cuenta.id,
    zonaId: d.zonaId,
    actorId: u.id,
    bienvenida: true,
    lugar: d,
  });
  // C-AGENTE-SOLO-CELULAR: el agente entra con su celular; sin celular en la cuenta no se puede.
  if (panel.estado === 'sin_celular')
    throw new ErrorDatos(
      'Esa cuenta no tiene celular. El Gerente de Zona entra con su celular: agrégalo primero.',
      'usuarioId',
      409,
    );
  if (panel.estado === 'celular_de_otro' || !panel.agenteId)
    throw new ErrorDatos('Ya hay un Gerente de Zona con ese celular.', 'usuarioId', 409);
  if (!panel.creado)
    await db
      .prepare(
        `UPDATE agentes SET direccion = CASE WHEN ?1 <> '' THEN ?1 ELSE direccion END,
                horario = CASE WHEN ?2 <> '' THEN ?2 ELSE horario END,
                lat = COALESCE(?3, lat), lng = COALESCE(?4, lng) WHERE id = ?5`,
      )
      .bind(d.direccion, d.horario, d.lat, d.lng, panel.agenteId)
      .run();
  else if (d.direccion || d.horario || d.lat !== null)
    await db
      .prepare('UPDATE agentes SET direccion = ?, horario = ?, lat = ?, lng = ? WHERE id = ?')
      .bind(d.direccion, d.horario, d.lat, d.lng, panel.agenteId)
      .run();
  await auditar(db, u.id, 'agente.crear_desde_cuenta', `agente:${panel.agenteId}`, {
    ...d,
  }).run();
  const agente = (await listarAgentes(db, panel.agenteId))[0];
  const bienvenida =
    panel.bienvenida ??
    bienvenidaManual(
      cuenta.nombre,
      cuenta.telefono,
      idiomaDe(cuenta.idioma),
      String(agente?.ciudad ?? ''),
    );
  return c.json({ agente, bienvenida }, panel.creado ? 201 : 200);
});

/**
 * C-UN-GERENTE-VENDE (Richard, 30 nov 2026: «ellos se llaman Gerente de Zona»): quien vende saldo es
 * el Gerente de Zona, UNO por zona, y su panel se ata a SU cuenta. Solo se nombra desde su cuenta
 * (`/admin/agentes/desde-cuenta`). Una zona puede tener varios Gerentes (C-VARIOS-GERENTES).
 */
async function exigirGerenteDeLaZona(db: D1Database, zonaId: string, usuarioId: string) {
  // C-VARIOS-GERENTES: una zona puede tener varios Gerentes; vende saldo cada uno desde SU cuenta.
  const suyo = await db
    .prepare('SELECT 1 FROM gerentes_zona WHERE zona_id = ? AND usuario_id = ? AND fin_en IS NULL')
    .bind(zonaId, usuarioId)
    .first();
  if (suyo) return;
  const alguno = await db
    .prepare('SELECT 1 FROM gerentes_zona WHERE zona_id = ? AND fin_en IS NULL')
    .bind(zonaId)
    .first();
  if (!alguno)
    throw new ErrorDatos(
      'Primero nombra al Gerente de Zona de esa zona: quien vende saldo es él.',
      'zonaId',
      409,
    );
  throw new ErrorDatos(
    'Esa cuenta no es la del Gerente de Zona de esa zona. Vende saldo solo el Gerente.',
    'usuarioId',
    409,
  );
}

agentes.post('/admin/agentes', async (c) => {
  exigir(c, 'admin');
  throw new ErrorDatos(
    'Quien vende saldo es el Gerente de Zona: nómbralo desde su cuenta.',
    undefined,
    410,
  );
});

agentes.get('/admin/agentes/:id', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const agente = (await listarAgentes(db, c.req.param('id')))[0];
  if (!agente) throw new ErrorDatos('Ese Gerente de Zona no vende saldo.', undefined, 404);
  await asegurarLiquidacion(db, agente.id, agente.zonaId);
  const fila = await db
    .prepare(`SELECT ${COLUMNAS_AGENTE} FROM agentes a WHERE a.id = ?`)
    .bind(agente.id)
    .first<Agente>();
  const historial = await historialAgente(db, agente.id, false);
  return c.json({
    agente,
    // C-GERENTE-OPERACIONES: el historial con quién hizo cada cosa, y su equipo de operaciones.
    historial: fila ? await historialGerenteFirmado(db, fila, historial) : historial,
    operaciones: await operacionesParaElEquipo(db, agente.id),
    acciones: await accionesDeAgente(db, agente.id),
    caja: fila ? await cajaAgente(db, fila) : null,
    billetera: await billeteraVentas(db, agente.id),
    liquidaciones: await liquidacionesDe(db, agente.id),
    cierres: await cierresDe(db, agente.id),
    alertas: await alertasAbiertas(db, agente.id),
    // C-CARGAR-SALDO-GERENTE: con esta tasa el panel muestra «Bs X = $ Y» antes de anotar.
    tasa: await tasaDeAgente(db, agente.id),
    // C-FONDO-PROPIO-GERENTE: null donde la ciudad no lo tiene autorizado (el panel no lo muestra).
    fondoPropio: await topeFondoPropio(db, agente.zonaId),
  });
});

/** C-AGENTE-LIQUIDACION: el equipo marca pagada la liquidación de la semana con su referencia. */
agentes.post('/admin/agentes/:id/liquidaciones/:lid/pagar', async (c) => {
  const u = exigir(c, 'admin');
  const { referencia } = await leerCuerpo(
    c,
    z.object({ referencia: z.string().trim().min(3).max(60) }),
  );
  const db = base(c);
  const id = c.req.param('id');
  const r = await pagarLiquidacion(db, {
    agenteId: id,
    liquidacionId: c.req.param('lid'),
    referencia,
    autorId: u.id,
  });
  await auditar(db, u.id, 'agente.liquidacion.pagar', `agente:${id}`, {
    liquidacion: c.req.param('lid'),
    referencia,
    ...r,
  }).run();
  return c.json({
    liquidaciones: await liquidacionesDe(db, id),
    agente: (await listarAgentes(db, id))[0],
  });
});

agentes.patch('/admin/agentes/:id', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z
      .object({
        ...datosAgente,
        // C-AGENTE-SOLO-CELULAR: sin valor por defecto al editar. Con el «'' por defecto» del alta,
        // cambiar solo la ubicación borraba el celular y el agente ya no podía entrar.
        telefono: zCelular().pipe(z.string().trim().min(7).max(30)),
        ...topes,
        topeVentaDia: z.number().int().min(100).max(TOPES_AGENTE.diaMaximo),
        // C-AGENTE-COMISION-10: comisión propia en puntos básicos (null = la de su ciudad).
        comisionBp: z.number().int().min(0).max(5_000).nullable(),
        lat: z.number().min(-90).max(90).nullable(),
        lng: z.number().min(-180).max(180).nullable(),
        estado: z.enum(['activo', 'suspendido']),
        desbloquearPagos: z.boolean(),
        // C-PIN-OLVIDADO (7 dic 2026): el Gerente olvidó su PIN. El equipo confirma que es él (por
        // llamada o WhatsApp al celular de su ficha) y lo reinicia: al entrar crea uno nuevo.
        reiniciarPin: z.literal(true),
      })
      .partial(),
  );
  const db = base(c);
  const id = c.req.param('id');
  const antes = (await listarAgentes(db, id))[0];
  if (!antes) throw new ErrorDatos('Ese Gerente de Zona no vende saldo.', undefined, 404);
  if (d.zonaId) await ciudadAgentes(db, d.zonaId);
  const cambios: [string, unknown][] = [];
  const poner = (columna: string, valor: unknown) => {
    if (valor !== undefined) cambios.push([columna, valor]);
  };
  poner('nombre', d.nombre);
  poner('telefono', d.telefono);
  poner('idioma', d.idioma);
  poner('zona_id', d.zonaId);
  poner('direccion', d.direccion);
  poner('horario', d.horario);
  poner('tope_pago', d.topePago);
  poner('tope_dia', d.topeDia);
  poner('tope_venta', d.topeVenta);
  poner('tope_deuda', d.topeDeuda);
  poner('aviso_fondo', d.avisoFondo);
  poner('tope_venta_dia', d.topeVentaDia);
  poner('comision_bp', d.comisionBp);
  poner('lat', d.lat);
  poner('lng', d.lng);
  poner('estado', d.estado);
  const sentencias: D1PreparedStatement[] = [];
  if (cambios.length)
    sentencias.push(
      db
        .prepare(`UPDATE agentes SET ${cambios.map(([k]) => `${k} = ?`).join(', ')} WHERE id = ?`)
        .bind(...cambios.map(([, v]) => v), id),
    );
  if (d.desbloquearPagos)
    sentencias.push(
      db
        .prepare(
          'UPDATE agentes SET bloqueado_en = NULL, codigos_fallidos = 0, pin_fallidos = 0 WHERE id = ?',
        )
        .bind(id),
    );
  if (d.reiniciarPin)
    sentencias.push(
      db
        .prepare(
          'UPDATE agentes SET pin_hash = NULL, pin_fallidos = 0, bloqueado_en = NULL, codigos_fallidos = 0 WHERE id = ?',
        )
        .bind(id),
      // Las sesiones abiertas se cierran: quien tenga su celular sin él no sigue dentro.
      db.prepare('DELETE FROM agentes_sesiones WHERE agente_id = ?').bind(id),
    );
  // Suspender cierra sus sesiones en el mismo lote: el panel deja de servirle al instante.
  if (d.estado === 'suspendido')
    sentencias.push(db.prepare('DELETE FROM agentes_sesiones WHERE agente_id = ?').bind(id));
  if (!sentencias.length) throw new ErrorDatos('No hay nada que cambiar.', undefined, 422);
  sentencias.push(
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(u.id, 'agente.cambiar', `agente:${id}`, JSON.stringify(antes), JSON.stringify(d)),
  );
  await db.batch(sentencias);
  return c.json({ agente: (await listarAgentes(db, id))[0] });
});

/**
 * C-PALANCA-KYC: el superadministrador enciende o apaga «Puede verificar conductores (KYC)» de un
 * Gerente de Zona o de uno de sus gerentes de operaciones. Con auditoría de quién lo cambió.
 */
agentes.put('/admin/agentes/:id/kyc', async (c) => {
  const u = exigir(c, 'admin');
  const { puede } = await leerCuerpo(c, z.object({ puede: z.boolean() }));
  return c.json(await ponerKycGerente(base(c), u.id, c.req.param('id'), puede));
});

agentes.put('/admin/agentes/:id/operaciones/:operador/kyc', async (c) => {
  const u = exigir(c, 'admin');
  const { puede } = await leerCuerpo(c, z.object({ puede: z.boolean() }));
  return c.json(
    await ponerKycOperador(base(c), u.id, c.req.param('id'), c.req.param('operador'), puede),
  );
});

/** Mandarle de nuevo el enlace para crear su contraseña (cierra el acceso con la anterior al usarlo). */
agentes.post('/admin/agentes/:id/enlace', async (c) => {
  const u = exigir(c, 'admin');
  const db = base(c);
  const a = await db
    .prepare('SELECT id, nombre, correo, idioma FROM agentes WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{ id: string; nombre: string; correo: string; idioma: string }>();
  if (!a) throw new ErrorDatos('Ese Gerente de Zona no vende saldo.', undefined, 404);
  await auditar(db, u.id, 'agente.enlace', `agente:${a.id}`, {}).run();
  return c.json({ enlace: await mandarEnlaceClave(c, a) });
});

/**
 * C-OPERACIONES-DESDE-SUPERADMIN (10 dic 2026, orden de Richard) — todos los países. El equipo de
 * Divoox agrega un Gerente de Operaciones desde la ficha del Gerente de Zona, sin esperar a que el
 * Gerente entre a su panel. Mismas reglas que el alta del Gerente (`agregarOperador`): nombre y
 * apellido, celular con su tipo y sin repetir, la ciudad del Gerente, parte 0 % y sin topes si no se
 * dicen. El Gerente lo sigue pausando, quitando y editando desde su panel. Queda en la auditoría.
 */
agentes.post('/admin/agentes/:id/operaciones', limiteIntentos(20, 60_000), async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      nombre: zNombreCompleto(),
      telefono: zCelular().pipe(z.string().trim().min(7).max(30)),
      parteBp: z.number().int().min(0).max(5_000).default(0),
      topeVentaDia: zTopeDia.default(null),
      topePagoDia: zTopeDia.default(null),
      idioma: z.enum(['es', 'en']).optional(),
      vehiculo: z.enum(['', ...TIPOS_OPERADOR]).default(''),
    }),
  );
  const db = base(c);
  const g = await db
    .prepare(`SELECT ${COLUMNAS_AGENTE} FROM agentes a WHERE a.id = ?`)
    .bind(c.req.param('id'))
    .first<Agente>();
  if (!g) throw new ErrorDatos('Ese Gerente de Zona no vende saldo.', undefined, 404);
  if (g.estado !== 'activo')
    throw new ErrorDatos(
      'Ese Gerente de Zona está suspendido. Reactívalo antes de agregarle un Gerente de Operaciones.',
      undefined,
      409,
    );
  const n = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM gerentes_operaciones WHERE agente_id = ? AND estado <> 'quitado'",
    )
    .bind(g.id)
    .first<{ n: number }>();
  if (Number(n?.n ?? 0) >= MAX_OPERADORES_POR_GERENTE)
    throw new ErrorDatos(
      'Este Gerente de Zona ya tiene el máximo de Gerentes de Operaciones.',
      undefined,
      409,
    );
  const operador = await agregarOperador(
    db,
    { ...g, operador: null },
    { ...d, zonaId: g.zona_id, idioma: d.idioma ?? (await idiomaDeZona(db, g.zona_id)) },
  );
  await auditar(db, u.id, 'agente.operaciones.agregar', `agente:${g.id}`, {
    operador,
    nombre: d.nombre,
    telefonoFinal: d.telefono.replace(/\D/g, '').slice(-4),
    parteBp: d.parteBp,
    topeVentaDia: d.topeVentaDia,
    topePagoDia: d.topePagoDia,
  }).run();
  await bienvenidaAlOperador(c, db, g, operador);
  return c.json({ id: operador, operaciones: await operacionesParaElEquipo(db, g.id) }, 201);
});

/** El Gerente de Zona de la ficha (404 si no existe). */
async function gerenteDeFicha(db: D1Database, id: string) {
  const g = await db
    .prepare(`SELECT ${COLUMNAS_AGENTE} FROM agentes a WHERE a.id = ?`)
    .bind(id)
    .first<Agente>();
  if (!g) throw new ErrorDatos('Ese Gerente de Zona no vende saldo.', undefined, 404);
  return g;
}

/** C-OPERACIONES-BIENVENIDA: «¿Quisiste decir …?» en el superadmin (solo lee). */
agentes.post(
  '/admin/agentes/:id/operaciones/phone-check',
  limiteIntentos(40, 60_000),
  async (c) => {
    exigir(c, 'admin');
    const { telefono } = await leerCuerpo(c, z.object({ telefono: z.string().trim().max(30) }));
    const db = base(c);
    const g = await gerenteDeFicha(db, c.req.param('id'));
    const ciudad = await ciudadAgentes(db, g.zona_id);
    return c.json({ sugerencia: await sugerenciaCelular(db, g.zona_id, ciudad.pais, telefono) });
  },
);

/**
 * C-OPERACIONES-BIENVENIDA: el equipo de Divoox corrige el celular de un Gerente de Operaciones. El
 * motivo es obligatorio y queda en la auditoría (con los cuatro últimos números, nunca el número
 * entero). Cierra su sesión como cualquier cambio de celular y le manda la bienvenida al número nuevo.
 */
agentes.put(
  '/admin/agentes/:id/operaciones/:operador/telefono',
  limiteIntentos(20, 60_000),
  async (c) => {
    const u = exigir(c, 'admin');
    const d = await leerCuerpo(
      c,
      z.object({
        telefono: zCelular().pipe(z.string().trim().min(7).max(30)),
        motivo: z.string().trim().min(3, 'Escribe el motivo.').max(300),
      }),
    );
    const db = base(c);
    const g = await gerenteDeFicha(db, c.req.param('id'));
    const operador = c.req.param('operador');
    const antes = await db
      .prepare('SELECT telefono FROM gerentes_operaciones WHERE id = ? AND agente_id = ?')
      .bind(operador, g.id)
      .first<{ telefono: string }>();
    if (!antes)
      throw new ErrorDatos('Ese Gerente de Operaciones no es de este Gerente.', undefined, 404);
    const hecho = await cambiarOperador(db, { ...g, operador: null }, operador, {
      telefono: d.telefono,
    });
    await auditar(db, u.id, 'agente.operaciones.celular', `agente:${g.id}`, {
      operador,
      motivo: d.motivo,
      antesFinal: antes.telefono.replace(/\D/g, '').slice(-4),
      despuesFinal: hecho.telefono.replace(/\D/g, '').slice(-4),
    }).run();
    if (hecho.celularNuevo) await bienvenidaAlOperador(c, db, g, operador);
    return c.json({ operaciones: await operacionesParaElEquipo(db, g.id) });
  },
);

/** Anotar el fondo, una devolución, una entrega de lo vendido o una compensación. */
/**
 * C-CARGAR-SALDO-GERENTE (8 dic 2026, Richard: «cargar fondo a un Gerente está demasiado escondido») —
 * todos los países; los bolívares, solo donde hay tasa de referencia (Venezuela). Si el equipo le pagó
 * en bolívares, el monto en dólares sale de la tasa del día de SU país, calculado aquí (nunca el que
 * mande el panel). La captura, si la hay, tiene que ser una que el equipo subió para ESE Gerente.
 */
async function tasaDeAgente(db: D1Database, agenteId: string) {
  const ag = await db
    .prepare('SELECT z.pais FROM agentes a JOIN zonas z ON z.id = a.zona_id WHERE a.id = ?')
    .bind(agenteId)
    .first<{ pais: string }>();
  const t = ag ? await tasaVigente(db, ag.pais) : null;
  return t ? { tasa: t.tasa, fecha: t.fecha } : null;
}

/**
 * C-FONDO-PROPIO-GERENTE: ¿la ciudad admite fondo propio del Gerente? Con su tope por carga en céntimos
 * de bolívar: el máximo de la caja o el monto de la doble firma de la ciudad a la tasa de hoy, lo que
 * sea menor. Sin tasa del día no se puede medir la doble firma: no se anota.
 */
async function topeFondoPropio(db: D1Database, zonaId: string) {
  if (!ZONAS_FONDO_PROPIO.includes(zonaId)) return null;
  const t = await tasaVigente(db, 'VE');
  if (!t) return null;
  return {
    tope: Math.min(ANOTACION_BS_MAXIMA, Math.floor((await dobleFirmaDesde(db, zonaId)) * t.tasa)),
  };
}

async function extraDeFondo(
  db: D1Database,
  agenteId: string,
  d: { concepto: string; monto?: number; bolivares?: number; captura?: string },
): Promise<{ monto: number; extra: ExtraFondo }> {
  const captura = d.captura ? `agente-fondo/${agenteId}/${d.captura}` : null;
  // C-SALDO-VENDER-SIN-CAPTURA (9 dic 2026, Richard): el saldo para vender es digital, lo emite
  // Divoox. Su recarga es directa: sin comprobante ni captura. La captura sigue siendo obligatoria
  // solo en la caja «Para pagar conductores» (anotarEnCajaPagar), donde sí sale dinero real.
  if (d.bolivares == null) {
    if (!d.monto) throw new ErrorDatos('Escribe el monto.', 'monto', 400);
    return { monto: d.monto, extra: { captura } };
  }
  if (d.concepto !== 'fondo')
    throw new ErrorDatos('El monto en bolívares es solo para cargar saldo.', 'bolivares', 400);
  const ag = await db
    .prepare('SELECT z.pais FROM agentes a JOIN zonas z ON z.id = a.zona_id WHERE a.id = ?')
    .bind(agenteId)
    .first<{ pais: string }>();
  if (!ag) throw new ErrorDatos('Ese Gerente de Zona no vende saldo.', undefined, 404);
  const t = await tasaVigente(db, ag.pais);
  if (!t)
    throw new ErrorDatos(
      'Hoy no hay tasa del día para convertir los bolívares. Escribe el monto en dólares.',
      'bolivares',
      409,
    );
  const monto = Math.round(d.bolivares / t.tasa);
  if (monto < 1 || monto > TOPES_AGENTE.anotacionMaxima)
    throw new ErrorDatos(
      'Ese monto pasa el máximo permitido de Divoox por anotación.',
      'bolivares',
      422,
    );
  return { monto, extra: { captura, bolivares: d.bolivares, tasa: t.tasa } };
}

// La clave se asigna al subir la imagen. Una constancia interna nunca acredita un pago bancario.
const PREFIJO_CONSTANCIA = 'CONST-';
const claveImagenFondo = z.string().regex(/^[\w-]{8,64}$/);

async function validarImagenFondo(
  bucket: Env['BUCKET'],
  agenteId: string,
  archivo: string,
  uso: 'constancia' | 'captura',
) {
  if (archivo.startsWith(PREFIJO_CONSTANCIA) !== (uso === 'constancia'))
    throw new ErrorDatos('La imagen no corresponde a este tipo de carga.', uso, 400);
  if (!bucket || !(await bucket.head(`agente-fondo/${agenteId}/${archivo}`)))
    throw new ErrorDatos('No encontramos la imagen de este Gerente. Vuelve a subirla.', uso, 422);
}

/** C-CARGAR-SALDO-GERENTE: la captura bancaria o la constancia del aporte propio, siempre privada. */
agentes.post('/admin/agentes/:id/captura', limiteIntentos(20, 60_000), async (c) => {
  exigir(c, 'admin');
  const constancia = c.req.query('constancia');
  if (constancia !== undefined && constancia !== '1')
    throw new ErrorDatos('Indica si adjuntas una constancia interna.', 'constancia', 400);
  const id = c.req.param('id');
  const ag = await base(c).prepare('SELECT id FROM agentes WHERE id = ?').bind(id).first();
  if (!ag) throw new ErrorDatos('Ese Gerente de Zona no vende saldo.', undefined, 404);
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
  const archivo = constancia === '1' ? `${PREFIJO_CONSTANCIA}${nuevoId()}` : nuevoId();
  await guardarFoto(c.env.BUCKET, `agente-fondo/${id}/${archivo}`, bytes, tipo, {
    cacheControl: 'private, no-store',
  });
  return c.json({ captura: archivo }, 201);
});

agentes.get('/admin/agentes/:id/captura/:archivo', async (c) => {
  exigir(c, 'admin');
  const archivo = c.req.param('archivo');
  if (!claveImagenFondo.safeParse(archivo).success || !c.env.BUCKET)
    throw new ErrorDatos('No encontramos esa captura.', undefined, 404);
  const o = await c.env.BUCKET.get(`agente-fondo/${c.req.param('id')}/${archivo}`);
  if (!o) throw new ErrorDatos('No encontramos esa captura.', undefined, 404);
  return new Response(o.body, {
    headers: {
      'content-type': o.httpMetadata?.contentType ?? 'image/jpeg',
      'cache-control': 'private, no-store',
    },
  });
});

/**
 * C-CAJA-GERENTE: la caja de un Gerente (enviado, pagado válido, en revisión, en la mano), con cada
 * línea y su captura. `?formato=csv` la descarga.
 */
agentes.get('/admin/agentes/caja/alertas', async (c) => {
  exigir(c, 'admin');
  return c.json({ alertas: await alertasDeCaja(base(c)) });
});

/**
 * C-CAJA-SIN-NEGATIVO (9 dic 2026): «Avisarme cuando el fondo baje de», en bolívares (céntimos). null
 * vuelve al umbral en dólares a la tasa del día. El aviso llega a la campana del equipo.
 */
agentes.put('/admin/agentes/:id/aviso-fondo-bs', async (c) => {
  const u = exigir(c, 'admin');
  const { bolivares } = await leerCuerpo(
    c,
    z.object({ bolivares: z.number().int().min(0).max(ANOTACION_BS_MAXIMA).nullable() }),
  );
  const db = base(c);
  const id = c.req.param('id');
  const antes = await db
    .prepare('SELECT aviso_fondo_bs FROM agentes WHERE id = ?')
    .bind(id)
    .first<{ aviso_fondo_bs: number | null }>();
  if (!antes) throw new ErrorDatos('Ese Gerente de Zona no vende saldo.', undefined, 404);
  await db.batch([
    db.prepare('UPDATE agentes SET aviso_fondo_bs = ? WHERE id = ?').bind(bolivares, id),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        u.id,
        'agente.aviso_fondo_bs',
        `agente:${id}`,
        JSON.stringify(antes),
        JSON.stringify({ aviso_fondo_bs: bolivares }),
      ),
  ]);
  await avisarFondoBsBajo(db, id).catch((e: unknown) =>
    console.error('caja: aviso de fondo bajo en bolívares', e),
  );
  return c.json({ fondoBs: await fondoBsDelGerente(db, id) });
});

/** Solo en el historial del equipo. Una lectura por Gerente, sin abrir archivos ni tocar la caja compartida. */
async function cajaConConstancias(
  db: D1Database,
  id: string,
  caja: Awaited<ReturnType<typeof cajaDelGerente>>,
) {
  const { fondoBs } = caja;
  if (!fondoBs.movimientos.some((m) => m.propio)) return caja;
  const { results } = await db
    .prepare(
      `SELECT COALESCE(json_extract(a.despues_json, '$.movimiento'), json_extract(s.despues_json, '$.movimiento')) AS movimiento,
            json_extract(a.despues_json, '$.comprobante') AS comprobante,
            json_extract(a.despues_json, '$.bolivares') AS bolivares,
            json_extract(a.despues_json, '$.constancia') AS archivo
       FROM auditoria_admin a
       LEFT JOIN auditoria_admin s ON a.accion = 'agente.fondo_bs.pedir_firma'
           AND s.objeto = 'fondo:' || json_extract(a.despues_json, '$.fondo')
           AND s.accion = 'agente.fondo.firmar' AND json_valid(s.despues_json)
      WHERE a.objeto = ?1 AND json_valid(a.despues_json)
        AND json_extract(a.despues_json, '$.origen') = 'propio'
        AND json_extract(a.despues_json, '$.constancia') IS NOT NULL
        AND (a.accion = 'agente.fondo_bs.fondo' OR (a.accion = 'agente.fondo_bs.pedir_firma'
          AND EXISTS (SELECT 1 FROM agente_fondos_por_firmar f
                       WHERE f.id = json_extract(a.despues_json, '$.fondo')
                         AND f.agente_id = ?2 AND f.estado = 'firmado')))
      ORDER BY a.id`,
    )
    .bind(`agente:${id}`, id)
    .all<{ movimiento: string; comprobante: string; bolivares: number; archivo: string }>();
  const porMovimiento = new Map<
    string,
    { comprobante: string; bolivares: number; archivo: string }
  >();
  for (const r of results) {
    if (
      typeof r.comprobante === 'string' &&
      claveImagenFondo.safeParse(r.archivo).success &&
      r.archivo.startsWith(PREFIJO_CONSTANCIA)
    )
      porMovimiento.set(r.movimiento, r);
  }
  const movimientos = fondoBs.movimientos.map((m) => {
    const r = m.propio && porMovimiento.get(m.id);
    return r &&
      r.bolivares === m.bs &&
      r.comprobante.toUpperCase().replace(/\s+/g, '') === m.referencia
      ? { ...m, constancia: `/datos/admin/agentes/${encodeURIComponent(id)}/captura/${r.archivo}` }
      : m;
  });
  return { ...caja, fondoBs: { ...fondoBs, movimientos } };
}

agentes.get('/admin/agentes/:id/caja', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const id = c.req.param('id');
  const caja = await cajaDelGerente(db, id);
  if (c.req.query('formato') !== 'csv')
    return c.json(
      await cajaConConstancias(db, id, caja).catch((e: unknown) => {
        console.error('caja: no se pudieron leer las constancias del fondo propio', e);
        return caja;
      }),
    );
  const nombre = caja.agente.nombre
    .normalize('NFD')
    .replace(/[^\w]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  return new Response(`\uFEFF${cajaEnCsv(caja, new URL(c.req.url).origin)}`, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="caja-${nombre || 'gerente'}.csv"`,
      'cache-control': 'private, no-store',
    },
  });
});

/** C-CAJA-GERENTE: la captura de un envío anotado sin ella (los de antes de la regla). Una sola vez. */
agentes.post('/admin/agentes/:id/libro/:libro/captura', async (c) => {
  const u = exigir(c, 'admin');
  const { captura } = await leerCuerpo(c, z.object({ captura: claveImagenFondo }));
  const db = base(c);
  const id = c.req.param('id');
  const libro = c.req.param('libro');
  await validarImagenFondo(c.env.BUCKET, id, captura, 'captura');
  const r = await db
    .prepare(
      `UPDATE agente_libro SET captura = ? WHERE id = ? AND agente_id = ? AND concepto = 'fondo'
          AND captura IS NULL`,
    )
    .bind(`agente-fondo/${id}/${captura}`, libro, id)
    .run();
  if (!r.meta.changes)
    throw new ErrorDatos('Ese envío ya tiene su captura o no existe.', undefined, 409);
  await auditar(db, u.id, 'agente.libro.captura', `agente:${id}`, { libro, captura }).run();
  return c.json(await cajaDelGerente(db, id));
});

/**
 * C-GERENTE-DOS-CAJAS: anotar en el fondo para pagar (bolívares). Si Divoox le mandó dólares a esta
 * caja, se pasan a bolívares con la tasa BCV de hoy (calculado aquí). Un fondo grande (su equivalente
 * en dólares pasa la doble firma de la ciudad) espera la firma de otra persona, como el de dólares.
 * C-FONDO-PROPIO-GERENTE: con `origen: 'propio'` los bolívares los pone el Gerente de su cuenta: solo
 * monto y nota, con su clave `PROPIO-…` contra el doble toque, sin captura y con tope por carga.
 */
async function anotarEnCajaPagar(
  db: D1Database,
  agenteId: string,
  d: {
    concepto: string;
    monto?: number;
    bolivares?: number;
    comprobante?: string;
    motivo: string;
    captura?: string;
    constancia?: string;
    origen: 'divoox' | 'propio';
  },
  autorId: string,
) {
  const propio = d.origen === 'propio';
  if (propio && (d.concepto !== 'fondo' || d.bolivares == null || d.captura))
    throw new ErrorDatos(
      'El fondo propio del Gerente se carga en bolívares y sin captura.',
      'origen',
      400,
    );
  if (propio && d.motivo.length < 3)
    throw new ErrorDatos('Escribe la nota: por qué el Gerente pone este fondo.', 'motivo', 422);
  if (!d.comprobante || d.comprobante.length < 3)
    throw new ErrorDatos('Escribe el número del comprobante.', 'comprobante', 400);
  const comprobante = d.comprobante;
  const ag = await db
    .prepare(
      'SELECT a.zona_id, z.pais FROM agentes a JOIN zonas z ON z.id = a.zona_id WHERE a.id = ?',
    )
    .bind(agenteId)
    .first<{ zona_id: string; pais: string }>();
  if (!ag) throw new ErrorDatos('Ese Gerente de Zona no vende saldo.', undefined, 404);
  if (propio !== esClaveFondoPropio(comprobante))
    throw new ErrorDatos(
      'Ese número de comprobante no sirve para esta carga. Escribe el del pago.',
      'comprobante',
      400,
    );
  if (propio) {
    if (!ZONAS_FONDO_PROPIO.includes(ag.zona_id))
      throw new ErrorDatos(
        'En esa ciudad los bolívares los transfiere Divoox. Sube la captura del pago.',
        'origen',
        403,
      );
    const permitido = await topeFondoPropio(db, ag.zona_id);
    if (!permitido)
      throw new ErrorDatos(
        'Hoy no hay tasa del día para medir el tope del fondo propio. Inténtalo más tarde.',
        'bolivares',
        409,
      );
    if (Number(d.bolivares) > permitido.tope)
      throw new ErrorDatos(
        'Ese monto pasa el máximo por carga del fondo propio en esta ciudad.',
        'bolivares',
        422,
      );
  }
  const constancia = d.constancia ? { archivo: d.constancia, datos: d } : undefined;
  const t = await tasaVigente(db, ag.pais);
  let bolivares = d.bolivares ?? null;
  let usd: number | null = null;
  if (bolivares == null) {
    if (!d.monto) throw new ErrorDatos('Escribe el monto.', 'monto', 400);
    if (!t)
      throw new ErrorDatos(
        'Hoy no hay tasa del día para pasar los dólares a bolívares. Escribe el monto en bolívares.',
        'monto',
        409,
      );
    usd = d.monto;
    bolivares = Math.round(d.monto * t.tasa);
  }
  const captura = d.captura ? `agente-fondo/${agenteId}/${d.captura}` : null;
  const concepto = d.concepto === 'fondo' ? 'carga' : 'devolucion';
  // La doble firma de la ciudad está en dólares: el fondo en bolívares se compara por su equivalente.
  const equivalente = usd ?? (t ? Math.round(bolivares / t.tasa) : null);
  if (
    concepto === 'carga' &&
    equivalente != null &&
    equivalente >= (await dobleFirmaDesde(db, ag.zona_id))
  ) {
    if (!captura && !propio)
      throw new ErrorDatos(
        'Sube la captura del pago que le hiciste al Gerente. Sin captura no se anota.',
        'captura',
        422,
      );
    if (await comprobanteBsUsado(db, agenteId, comprobante)) throw comprobanteRepetido(propio);
    const fondo = await pedirFondoGrande(db, {
      agenteId,
      monto: equivalente,
      comprobante,
      motivo: d.motivo,
      autorId,
      extra: { captura, bolivares, tasa: t?.tasa ?? null },
      caja: 'pagar',
      constancia,
    });
    return { esperaFirma: true as const, fondo, bolivares };
  }
  return anotarFondoBs(db, {
    agenteId,
    concepto,
    bolivares,
    comprobante,
    motivo: d.motivo,
    autorId,
    captura,
    propio,
    constancia,
    usd,
    tasa: usd != null ? (t?.tasa ?? null) : null,
  });
}

agentes.post('/admin/agentes/:id/libro', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      concepto: z.enum(CONCEPTOS_EQUIPO),
      monto: z.number().int().min(1).max(TOPES_AGENTE.anotacionMaxima).optional(),
      // C-CARGAR-SALDO-GERENTE: pagó en bolívares (centavos). El servidor lo convierte con la tasa
      // del día de su país; el monto en dólares que mande el panel no cuenta.
      bolivares: z.number().int().min(1).max(1_000_000_000_00).optional(),
      // C-SALDO-VENDER-SIN-CAPTURA: la recarga del saldo para vender no lleva comprobante (el panel
      // manda una clave RECARGA-… para que un doble toque no la anote dos veces).
      comprobante: z.string().trim().min(3).max(60).optional(),
      motivo: z.string().trim().max(120).default(''),
      captura: claveImagenFondo.optional(),
      constancia: claveImagenFondo.optional(),
      // C-GERENTE-DOS-CAJAS: «pagar» (fondo en bolívares para pagar conductores) o «vender» (saldo en
      // dólares para vender). Sin elegir: bolívares van a pagar, dólares a vender.
      caja: z.enum(['pagar', 'vender']).optional(),
      // C-FONDO-PROPIO-GERENTE: quién pone los bolívares. Sin decirlo, los transfirió Divoox.
      origen: z.enum(['divoox', 'propio']).default('divoox'),
    }),
  );
  const db = base(c);
  const id = c.req.param('id');
  const caja = d.caja ?? (d.bolivares != null ? 'pagar' : 'vender');
  if (d.constancia) {
    if (d.origen !== 'propio' || caja !== 'pagar' || d.concepto !== 'fondo' || d.captura)
      throw new ErrorDatos(
        'La constancia solo sirve para una carga de fondo propio.',
        'constancia',
        400,
      );
    await validarImagenFondo(c.env.BUCKET, id, d.constancia, 'constancia');
  }
  if (d.captura && d.origen !== 'propio')
    await validarImagenFondo(c.env.BUCKET, id, d.captura, 'captura');
  if (caja === 'pagar') {
    if (d.concepto !== 'fondo' && d.concepto !== 'devolucion_fondo')
      throw new ErrorDatos(
        'El fondo para pagar conductores solo recibe cargas y devoluciones.',
        'caja',
        400,
      );
    const r = await anotarEnCajaPagar(db, id, d, u.id);
    if ('esperaFirma' in r) {
      if (!d.constancia)
        await auditar(db, u.id, 'agente.fondo_bs.pedir_firma', `agente:${id}`, {
          ...d,
          ...r,
        }).run();
      return c.json(
        {
          esperaFirma: true,
          porFirmar: await fondosPorFirmar(db),
          agente: (await listarAgentes(db, id))[0],
        },
        202,
      );
    }
    if (!d.constancia)
      await auditar(db, u.id, `agente.fondo_bs.${d.concepto}`, `agente:${id}`, {
        ...d,
        disponible: r.disponible,
      }).run();
    // C-FALTA-FONDO-CIUDAD: al cargarlo, el aviso «Falta cargar fondo» de su ciudad se va solo.
    await avisarRetirosSinFondo(db, correosRevisorExtra(c.env)).catch((e: unknown) =>
      console.error('caja: revisar la falta de fondo por ciudad', e),
    );
    return c.json({ agente: (await listarAgentes(db, id))[0], caja: 'pagar', fondoBs: r });
  }
  if (d.origen === 'propio')
    throw new ErrorDatos(
      'El fondo propio del Gerente es solo para la caja «Para pagar conductores».',
      'caja',
      400,
    );
  // C-SALDO-VENDER-SIN-CAPTURA: cargar saldo para vender es una recarga directa (saldo digital).
  const recargaDirecta = d.concepto === 'fondo';
  if (!d.comprobante && !recargaDirecta)
    throw new ErrorDatos('Escribe el número del comprobante.', 'comprobante', 400);
  // Sin comprobante, la recarga lleva su propia clave RECARGA-…; si llega una (el panel la manda para
  // que un doble toque no anote dos veces), se usa esa.
  const comprobante = d.comprobante ?? `${PREFIJO_RECARGA}${nuevoId()}`;
  const extra = await extraDeFondo(db, id, d);
  const monto = extra.monto;
  // C-AGENTE-DOBLE-FIRMA: un fondo grande espera la firma de otra persona del equipo.
  if (d.concepto === 'fondo') {
    const ag = await db
      .prepare('SELECT zona_id FROM agentes WHERE id = ?')
      .bind(id)
      .first<{ zona_id: string }>();
    if (!ag) throw new ErrorDatos('Ese Gerente de Zona no vende saldo.', undefined, 404);
    if (monto >= (await dobleFirmaDesde(db, ag.zona_id))) {
      const fid = await pedirFondoGrande(db, {
        agenteId: id,
        monto,
        comprobante,
        motivo: d.motivo,
        autorId: u.id,
        extra: extra.extra,
      });
      await auditar(db, u.id, 'agente.fondo.pedir_firma', `agente:${id}`, {
        ...d,
        comprobante,
        recargaDirecta,
        monto,
        ...extra.extra,
        fondo: fid,
      }).run();
      return c.json(
        {
          esperaFirma: true,
          porFirmar: await fondosPorFirmar(db),
          agente: (await listarAgentes(db, id))[0],
        },
        202,
      );
    }
  }
  const saldos = await anotarEnAgente(db, {
    agenteId: id,
    concepto: d.concepto,
    monto,
    comprobante,
    motivo: d.motivo,
    autorId: u.id,
    extra: extra.extra,
  });
  // C-SALDO-PREPAGO-GERENTE (c): con «descuento en la carga», su comisión llega junto con la carga.
  const bono =
    d.concepto === 'fondo'
      ? await bonoDeCarga(db, {
          agenteId: id,
          comprobante,
          pagado: monto,
          bp: await comisionBpDe(db, id),
          autorId: u.id,
        })
      : 0;
  await auditar(db, u.id, `agente.libro.${d.concepto}`, `agente:${id}`, {
    ...d,
    comprobante,
    recargaDirecta,
    monto,
    ...extra.extra,
    ...saldos,
    bono,
  }).run();
  return c.json({ agente: (await listarAgentes(db, id))[0], monto, bono, ...extra.extra });
});

/** El interruptor por ciudad: encendido, en qué se paga, el mínimo y el tope diario por conductor. */
agentes.put('/admin/agentes-ciudad/:zona', async (c) => {
  const u = exigir(c, 'admin');
  const d = await leerCuerpo(
    c,
    z.object({
      activo: z.boolean(),
      pagaEn: z.enum(['USD', 'VES']),
      minimo: z.number().int().min(100).max(TOPES_AGENTE.minimoMaximo),
      topeConductorDia: z.number().int().min(100).max(TOPES_AGENTE.conductorDiaMaximo),
      // C-AGENTE-COMISION: sin valor (null) hasta que Richard la decida. 1 a 2000 centésimas de punto.
      comisionBp: z.number().int().min(0).max(5_000).nullable().default(null),
      dobleFirmaDesde: z
        .number()
        .int()
        .min(1_000)
        .max(TOPES_AGENTE.anotacionMaxima)
        .nullable()
        .default(null),
      // C-SALDO-PREPAGO-GERENTE: cómo cobra su comisión el Gerente con saldo prepago.
      comisionSaldo: z.enum(MODOS_COMISION_SALDO).default(MODO_COMISION_FABRICA),
      // C-EFECTIVO-EN (9 dic 2026): en qué se entrega el efectivo del código de cobro. null = como
      // paga_en; sin el campo, queda como estaba.
      efectivoEn: z.enum(['USD', 'VES']).nullable().optional(),
      // C-VENTA-MINIMA-GERENTE: la venta mínima del Gerente (centavos). null = la de fábrica (2
      // dólares); sin el campo, queda como estaba.
      ventaMinima: z
        .number()
        .int()
        .min(VENTA_MINIMA)
        .max(TOPES_AGENTE.ventaMaxima)
        .nullable()
        .optional(),
    }),
  );
  const db = base(c);
  const zona = c.req.param('zona');
  const antes = await ciudadAgentes(db, zona);
  if (d.pagaEn === 'VES' && antes.pais !== 'VE')
    throw new ErrorDatos('Solo las ciudades de Venezuela pagan en bolívares.', 'pagaEn', 422);
  if (d.pagaEn === 'USD' && d.minimo % 100 !== 0)
    throw new ErrorDatos('En dólares el mínimo tiene que ser un número entero.', 'minimo', 422);
  if (d.efectivoEn === 'VES' && antes.pais !== 'VE')
    throw new ErrorDatos('Solo las ciudades de Venezuela pagan en bolívares.', 'efectivoEn', 422);
  await db.batch([
    db
      .prepare(
        `INSERT INTO agentes_ciudad (zona_id, activo, paga_en, minimo, tope_conductor_dia, actualizado_por, comision_bp, doble_firma_desde, comision_saldo, efectivo_en, venta_minima) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?12)
         ON CONFLICT(zona_id) DO UPDATE SET activo = excluded.activo, paga_en = excluded.paga_en, minimo = excluded.minimo,
           tope_conductor_dia = excluded.tope_conductor_dia, actualizado_por = excluded.actualizado_por, actualizado_en = datetime('now'),
           comision_bp = excluded.comision_bp, doble_firma_desde = excluded.doble_firma_desde, comision_saldo = excluded.comision_saldo,
           efectivo_en = CASE WHEN ?11 = 1 THEN excluded.efectivo_en ELSE agentes_ciudad.efectivo_en END,
           venta_minima = CASE WHEN ?13 = 1 THEN excluded.venta_minima ELSE agentes_ciudad.venta_minima END`,
      )
      .bind(
        zona,
        d.activo ? 1 : 0,
        d.pagaEn,
        d.minimo,
        d.topeConductorDia,
        u.id,
        d.comisionBp,
        d.dobleFirmaDesde,
        d.comisionSaldo,
        d.efectivoEn ?? null,
        d.efectivoEn === undefined ? 0 : 1,
        d.ventaMinima ?? null,
        d.ventaMinima === undefined ? 0 : 1,
      ),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(u.id, 'agente.ciudad', `zona:${zona}`, JSON.stringify(antes), JSON.stringify(d)),
  ]);
  return c.json({ ciudades: await ciudadesAgentes(db) });
});

// ───────────────────────────── C-RECARGA-PAGO-MOVIL ─────────────────────────────

/** Guarda la foto de un pago en el almacén privado y devuelve su llave. */
async function subirCaptura(c: C, prefijo: string) {
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.byteLength === 0) throw new ErrorDatos('No llegó ninguna foto.', 'captura', 400);
  if (bytes.byteLength > MAX_FOTO_BYTES)
    throw new ErrorDatos('La foto pesa demasiado. El máximo es 3 MB.', 'captura', 413);
  const tipo = tipoReal(bytes);
  if (!tipo) throw new ErrorDatos('Sube una foto en JPG, PNG o WebP.', 'captura', 415);
  if (!c.env.BUCKET)
    throw new ErrorDatos(
      'El almacén de fotos no está disponible en este momento. Intenta más tarde.',
      undefined,
      503,
    );
  const clave = `${prefijo}${nuevoId()}`;
  await guardarFoto(c.env.BUCKET, clave, bytes, tipo, { cacheControl: 'private, no-store' });
  return clave;
}

/** El conductor sube la captura del pago (privada). La solicitud la nombra después. */
agentes.post('/repartidor/recargas-pago-movil/captura', limiteIntentos(10, 60_000), async (c) => {
  const u = exigir(c, 'repartidor');
  return c.json({ captura: await subirCaptura(c, `${PREFIJO_CAPTURA}${u.id}/`) }, 201);
});

/** Lo que ve el conductor: a quién le paga, la tasa, los montos y sus solicitudes. */
agentes.get('/repartidor/recargas-pago-movil', async (c) => {
  const u = exigir(c, 'repartidor');
  c.header('Cache-Control', 'no-store');
  return c.json(await recargaDelConductor(base(c), u.id));
});

/** «Ya pagué». */
agentes.post('/repartidor/recargas-pago-movil', limiteIntentos(10, 60_000), async (c) => {
  const u = exigir(c, 'repartidor');
  const d = await leerCuerpo(
    c,
    z.object({
      monto: z.number().int().min(1).max(TOPES_AGENTE.ventaMaxima),
      pagadoEn: z.enum(['USD', 'VES']),
      tasaVista: z.number().positive().nullable().optional(),
      referencia: z.string().trim().min(1).max(60),
      bancoOrigen: z.string().trim().min(4).max(4),
      captura: z.string().trim().min(1).max(200),
    }),
  );
  const db = base(c);
  if (c.env.BUCKET && !(await c.env.BUCKET.head(d.captura)))
    throw new ErrorDatos('Adjunta la captura del pago.', 'captura', 422);
  return c.json({ recarga: await pedirRecarga(c.env, db, u.id, d) }, 201);
});

/** La bandeja «Recargas por confirmar» del responsable (y de sus Gerentes de Operaciones). */
agentes.get('/agent/recharges', async (c) => {
  const a = await exigirAgente(c);
  c.header('Cache-Control', 'no-store');
  const db = base(c);
  const [bandeja, sinComprobante] = await Promise.all([
    bandejaRecargas(db, a.id, Boolean(a.operador)),
    // Si esto falla, la bandeja de siempre sigue: solo no aparece el botón.
    opcionSinComprobante(db, a).catch((e: unknown) => {
      console.error('recargas: opción sin comprobante', String(e));
      return null;
    }),
  ]);
  return c.json({ ...bandeja, sinComprobante });
});

/** C-RECARGA-SIN-COMPROBANTE: la captura que sube el Gerente (privada, en la carpeta del conductor). */
agentes.post('/agent/recharges/missing/photo', limiteIntentos(10, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const conductorId = c.req.query('conductor') ?? '';
  await exigirCapturaSinComprobante(base(c), a, conductorId);
  return c.json({ captura: await subirCaptura(c, prefijoCapturaGerente(conductorId)) }, 201);
});

/** C-RECARGA-SIN-COMPROBANTE: «Un conductor me pagó y no aparece aquí», con su PIN. */
agentes.post('/agent/recharges/missing', limiteIntentos(10, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const { pin, ...d } = await leerCuerpo(
    c,
    z.object({
      idem: z.uuid(),
      conductorId: z.string().min(1).max(64),
      bs: z.number().int().min(1).max(1_000_000_000_000),
      tasaVista: z.number().positive(),
      referencia: z.string().trim().min(1).max(60),
      captura: z.string().trim().min(1).max(200),
      esOtroPago: z.boolean().optional(),
      pin: zPin,
    }),
  );
  const db = base(c);
  await exigirPinDeSesion(db, a, pin);
  await exigirPagoMovilParaVender(db, a);
  if (!c.env.BUCKET || !(await c.env.BUCKET.head(d.captura)))
    throw new ErrorDatos('Adjunta la captura del pago.', 'captura', 422);
  const hecho = await acreditarSinComprobante(c.env, db, a, d, {
    autorId: a.usuario_id ?? a.id,
    ip: ipDe(c),
  });
  if (hecho.nueva)
    await firmar(db, a, {
      tipo: 'venta',
      objeto: hecho.recibo.ventaId,
      persona: hecho.recibo.conductor,
      monto: hecho.recibo.monto,
      efectivo: 0,
    });
  return c.json({ recarga: hecho.recarga, recibo: reciboPara(a, hecho.recibo) }, 201);
});

/** La captura de una recarga de su bandeja. */
agentes.get('/agent/recharges/:id/photo', async (c) => {
  const a = await exigirAgente(c);
  const clave = await capturaDeRecarga(base(c), c.req.param('id'), a.id);
  const o = clave && c.env.BUCKET ? await c.env.BUCKET.get(clave) : null;
  if (!o) throw new ErrorDatos('No encontramos esa captura.', undefined, 404);
  return new Response(o.body, {
    headers: {
      'content-type': o.httpMetadata?.contentType ?? 'image/jpeg',
      'cache-control': 'private, no-store',
    },
  });
});

/**
 * «Sí llegó»: con su PIN, acredita con la venta de saldo de siempre (una sola vez).
 * C-RECARGA-MONTO-RECIBIDO: `recibido` es lo que llegó, en la unidad menor de la moneda en que pagó.
 */
agentes.post('/agent/recharges/:id/approve', limiteIntentos(20, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const { pin, recibido, confirmaMenos } = await leerCuerpo(
    c,
    z.object({ pin: zPin, recibido: z.number().optional(), confirmaMenos: z.boolean().optional() }),
  );
  const db = base(c);
  await exigirPinDeSesion(db, a, pin);
  await exigirPagoMovilParaVender(db, a);
  const hecho = await aprobarRecarga(c.env, db, a, c.req.param('id'), {
    autorId: a.operador?.id ?? a.usuario_id ?? a.id,
    ip: ipDe(c),
    recibido,
    confirmaMenos,
    revisarMonto: (monto) => exigirTopeOperador(db, a, 'venta', monto),
  });
  if (hecho.nueva)
    await firmar(db, a, {
      tipo: 'venta',
      objeto: hecho.recibo.ventaId,
      persona: hecho.recibo.conductor,
      monto: hecho.recibo.monto,
      efectivo: 0,
    });
  return c.json({ recarga: hecho.recarga, recibo: reciboPara(a, hecho.recibo) });
});

/** «No llegó», con su motivo. */
agentes.post('/agent/recharges/:id/reject', limiteIntentos(20, 60_000), async (c) => {
  const a = await exigirAgente(c);
  const { motivo } = await leerCuerpo(c, z.object({ motivo: z.string().trim().min(1).max(200) }));
  return c.json({
    recarga: await rechazarRecarga(c.env, base(c), a, c.req.param('id'), {
      motivo,
      autorId: a.operador?.id ?? a.usuario_id ?? a.id,
    }),
  });
});

/** Gerencia: lo que subió (más de una hora sin confirmar) en todas las ciudades. */
agentes.get('/admin/recargas-pago-movil', async (c) => {
  exigir(c, 'admin');
  c.header('Cache-Control', 'no-store');
  const db = base(c);
  const [recargas, atendidas] = await Promise.all([
    recargasParaGerencia(db),
    recargasAtendidas(db),
  ]);
  return c.json({ recargas, atendidas });
});

agentes.get('/admin/recargas-pago-movil/:id/captura', async (c) => {
  exigir(c, 'admin');
  const clave = await capturaDeRecarga(base(c), c.req.param('id'), null);
  const o = clave && c.env.BUCKET ? await c.env.BUCKET.get(clave) : null;
  if (!o) throw new ErrorDatos('No encontramos esa captura.', undefined, 404);
  return new Response(o.body, {
    headers: {
      'content-type': o.httpMetadata?.contentType ?? 'image/jpeg',
      'cache-control': 'private, no-store',
    },
  });
});

/** Gerencia confirma en nombre del responsable: con SU saldo para vender, una sola vez. */
agentes.post('/admin/recargas-pago-movil/:id/aprobar', async (c) => {
  const u = exigir(c, 'admin');
  const db = base(c);
  const a = await agenteDeRecarga(db, c.req.param('id'));
  if (!a) throw new ErrorDatos('Esa recarga no existe.', undefined, 404);
  // Sin cuerpo = llegó lo pedido (así llama el panel abierto antes de esta función).
  const { recibido, confirmaMenos } = (await c.req.text())
    ? await leerCuerpo(
        c,
        z.object({ recibido: z.number().optional(), confirmaMenos: z.boolean().optional() }),
      )
    : {};
  const hecho = await aprobarRecarga(c.env, db, a, c.req.param('id'), {
    autorId: u.id,
    ip: ipDe(c),
    recibido,
    confirmaMenos,
  });
  return c.json({ recarga: hecho.recarga });
});

agentes.post('/admin/recargas-pago-movil/:id/rechazar', async (c) => {
  const u = exigir(c, 'admin');
  const { motivo } = await leerCuerpo(c, z.object({ motivo: z.string().trim().min(1).max(200) }));
  const db = base(c);
  const a = await agenteDeRecarga(db, c.req.param('id'));
  if (!a) throw new ErrorDatos('Esa recarga no existe.', undefined, 404);
  return c.json({
    recarga: await rechazarRecarga(c.env, db, a, c.req.param('id'), { motivo, autorId: u.id }),
  });
});

/** El responsable de recargas de una ciudad (null = su Gerente de Zona). Lo elige Gerencia. */
agentes.put('/admin/agentes-ciudad/:zona/recargas', async (c) => {
  const u = exigir(c, 'admin');
  const { agenteId } = await leerCuerpo(
    c,
    z.object({ agenteId: z.string().min(1).max(64).nullable() }),
  );
  const db = base(c);
  const zona = c.req.param('zona');
  if (agenteId) {
    const a = await db
      .prepare("SELECT id FROM agentes WHERE id = ? AND zona_id = ? AND estado = 'activo'")
      .bind(agenteId, zona)
      .first();
    if (!a) throw new ErrorDatos('Elige a un Gerente activo de esa ciudad.', 'agenteId', 422);
  }
  const [r] = await db.batch([
    db
      .prepare('UPDATE agentes_ciudad SET recargas_agente_id = ? WHERE zona_id = ?')
      .bind(agenteId, zona),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(u.id, 'agente.ciudad.recargas', `zona:${zona}`, null, JSON.stringify({ agenteId })),
  ]);
  if (!r?.meta.changes)
    throw new ErrorDatos('Primero guarda el ajuste de esa ciudad.', undefined, 409);
  return c.json({ ciudades: await ciudadesAgentes(db) });
});

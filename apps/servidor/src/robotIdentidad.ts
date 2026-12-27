import { historialCompatible } from './patronIdentidad';
import { graciaDe } from './plazoPapeles';
import { CONFIANZA_VERDE } from './verificacionIa';
import { nuevoId } from './cripto';
import type { Env } from './env';
import {
  type ClaveAuto,
  type EntradaAuto,
  type MotivoAuto,
  type PlanAuto,
  TEXTO_PEDIR,
  planAuto,
  soloFaltaLaCara,
} from './kycAutoRegla';
import { type DocKyc, type FichaKyc, fichaKyc } from './kycSimple';
import { leerPapelesPendientes } from './lecturaPapeles';
import { notificar } from './notificaciones';
import { pedirDeNuevo } from './rutas/activacion';
import { decidirPapelConductor } from './rutas/conductorPapeles';
import { ACCION_CORRIGE_ROBOT, ROBOT_ID, consultaPagina } from './rutas/kycBandeja';
import { crucesDePagina, decidirKyc } from './rutas/kyc';
import { decidirDocumentoVehiculo } from './rutas/servicios';
import { avisoCertificadoMedico, sqlIphoneSinSi } from './verificacionIa';
import {
  type ModoSegunda,
  SEGUNDA,
  SEGUNDAS_POR_VUELTA,
  hacerSegundaMirada,
  leerModoSegunda,
} from './verificacionSegundaMirada';
import { enviarUno } from './whatsappFalta';
import { personaDe } from './rutas/whatsappFalta';

/**
 * C-ROBOT-IDENTIDAD (30 nov 2026) y C-KYC-AUTO (11 dic 2026, orden de Richard por Gerencia: «Sí,
 * constrúyela») — todos los países. La verificación automática de conductores.
 *
 * - Aprueba SOLO lo claro (la regla, pura, está en `kycAutoRegla.ts`): la cédula leída en verde y con
 *   confianza alta, la cara igual a la del documento, sin otra cuenta con la misma cédula o cara, y la
 *   licencia y el seguro vigentes. Todo lo amarillo, lo rojo y lo que no tiene lectura de la IA va a
 *   revisión del equipo. Nunca aprueba sin IA y NUNCA llama a la IA: decide con lo guardado.
 * - La foto mala (no se lee, o es otro documento) se le pide otra vez al conductor, sola, con el
 *   motivo en palabras simples. Una sola vez por documento: la segunda la mira una persona. Pedir
 *   la foto NO es rechazar: el sistema nunca rechaza a nadie (eso es de una persona).
 * - Corre al instante (al llegar cada envío) y cada hora en el reloj.
 * - Interruptor general, por país y por zona, y topes por hora y por día (Verificaciones →
 *   Configuración). Venezuela nace encendida dentro del interruptor general.
 * - Aprueba con su propia cuenta de sistema (rol del equipo, que nunca entra): la base exige que la
 *   identidad la apruebe alguien del equipo, y así queda su marca en cada decisión (`revisado_por`,
 *   `decidido_por`) y en la auditoría. El equipo puede quitar la aprobación en la ficha.
 * - Al aprobar: el MISMO camino que una persona (`decidirKyc`, `decidirPapelConductor`,
 *   `decidirDocumentoVehiculo`): correo, edad, requisito, activación con su regalo de arranque,
 *   avisos y grupo de su zona.
 */
export { ROBOT_ID };
export const ROBOT_NOMBRE = 'Robot de verificación';
const CLAVE_CONFIG = 'robot_identidad';

/**
 * C-KYC-AUTO: el interruptor general, y dentro de él cada país y cada zona. Una zona con su marca
 * propia manda sobre su país (se puede apagar una ciudad de un país encendido, o encender una sola
 * ciudad de un país apagado). Un país sin marca está APAGADO. Venezuela nace encendida.
 */
export type ConfigRobot = {
  activo: boolean;
  topeHora: number;
  /** Tope de conductores aprobados solos en 24 horas (todos los países juntos). */
  topeDia: number;
  muestraDia: number;
  paises: Record<string, boolean>;
  zonas: Record<string, boolean>;
  /** También aprueba las fotos del vehículo que están claras. */
  vehiculo: boolean;
  /** Le pide otra vez, solo, la foto mala al conductor. */
  pedirFotos: boolean;
  /** Avisa antes de que venzan la licencia y el seguro (30 y 7 días antes). */
  avisosVencimiento: boolean;
  /** Le recuerda sus fotos a quien empezó y no envió nada (al día siguiente y a los 3 días). */
  recordatorios: boolean;
  /** C-SEGUNDA-MIRADA: la segunda comparación de la cara. Nace en «observar»: mira y no aprueba. */
  segundaMirada: ModoSegunda;
};
export const CONFIG_ROBOT_DEFECTO: ConfigRobot = {
  activo: false,
  topeHora: 20,
  topeDia: 100,
  muestraDia: 5,
  paises: { VE: true },
  zonas: {},
  vehiculo: true,
  pedirFotos: true,
  avisosVencimiento: true,
  recordatorios: true,
  segundaMirada: 'observar',
};
export const TOPE_HORA_MAXIMO = 200;
export const TOPE_DIA_MAXIMO = 1000;

const entero = (v: unknown, defecto: number, maximo: number) =>
  Math.min(maximo, Math.max(1, Math.floor(Number(v ?? defecto)) || 1));
const marcas = (v: unknown, defecto: Record<string, boolean>): Record<string, boolean> =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? (Object.fromEntries(
        Object.entries(v as Record<string, unknown>)
          .filter(([k, x]) => typeof x === 'boolean' && k.length > 0 && k.length <= 60)
          .slice(0, 500),
      ) as Record<string, boolean>)
    : { ...defecto };

/** Deja una configuración (del panel o guardada de antes) completa y dentro de sus topes. */
export function normalizarConfigRobot(o: Partial<ConfigRobot>): ConfigRobot {
  const d = CONFIG_ROBOT_DEFECTO;
  return {
    activo: o.activo === true,
    topeHora: entero(o.topeHora, d.topeHora, TOPE_HORA_MAXIMO),
    topeDia: entero(o.topeDia, d.topeDia, TOPE_DIA_MAXIMO),
    muestraDia: entero(o.muestraDia, d.muestraDia, 50),
    paises: Object.fromEntries(
      Object.entries(marcas(o.paises, d.paises)).map(([k, v]) => [k.toUpperCase(), v]),
    ),
    zonas: marcas(o.zonas, d.zonas),
    vehiculo: o.vehiculo !== false,
    pedirFotos: o.pedirFotos !== false,
    avisosVencimiento: o.avisosVencimiento !== false,
    recordatorios: o.recordatorios !== false,
    segundaMirada: leerModoSegunda(o.segundaMirada),
  };
}

/** ¿La aprobación automática está encendida para un conductor de ese país y esa zona? */
export function encendidoPara(
  c: ConfigRobot,
  pais: string | null | undefined,
  zonaId: string | null | undefined,
): boolean {
  if (!c.activo) return false;
  // Por entradas, no por índice: un id raro nunca llega a una propiedad heredada del objeto.
  const deZona = zonaId ? new Map(Object.entries(c.zonas)).get(zonaId) : undefined;
  if (typeof deZona === 'boolean') return deZona;
  return pais ? c.paises[pais.toUpperCase()] === true : false;
}

export async function leerConfigRobot(db: D1Database): Promise<ConfigRobot> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_CONFIG)
    .first<{ valor: string }>();
  try {
    return normalizarConfigRobot(JSON.parse(f?.valor ?? '{}') as Partial<ConfigRobot>);
  } catch {
    return { ...CONFIG_ROBOT_DEFECTO };
  }
}

export async function guardarConfigRobot(
  db: D1Database,
  autorId: string,
  c: Partial<ConfigRobot>,
): Promise<ConfigRobot> {
  const antes = await leerConfigRobot(db);
  // Lo que el panel no manda (un panel de antes) se queda como estaba.
  const dados = Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined));
  const despues = normalizarConfigRobot({ ...antes, ...dados });
  await db.batch([
    db
      .prepare(
        `INSERT INTO config (clave, valor) VALUES (?, ?)
         ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = datetime('now')`,
      )
      .bind(CLAVE_CONFIG, JSON.stringify(despues)),
    db
      .prepare(
        'INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(
        autorId,
        'robot_identidad.config',
        CLAVE_CONFIG,
        JSON.stringify(antes),
        JSON.stringify(despues),
      ),
  ]);
  return despues;
}

/** La cuenta de sistema del robot: del equipo, inactiva (nunca entra) y sin clave usable. */
export async function asegurarCuentaRobot(db: D1Database): Promise<void> {
  await db
    .prepare(
      `INSERT OR IGNORE INTO usuarios (id, correo, nombre, rol, clave_hash, activo, es_prueba)
       VALUES (?, 'robot.verificacion@divoox.invalid', ?, 'admin', '-', 0, 0)`,
    )
    .bind(ROBOT_ID, ROBOT_NOMBRE)
    .run();
}

/**
 * Conductores DISTINTOS cuya identidad aprobó el robot desde hace `horas` (cuenta contra los topes).
 *
 * C-TOPE-ROBOT-POR-CONDUCTOR (16 dic 2026): antes contaba cada fila de decisiones, y la foto del
 * frente, la placa, la licencia o el seguro de alguien YA verificado gastaban el tope como si fueran
 * otro conductor. El 16 dic, a las 16:44, diez filas eran siete personas: el tope de diez por hora se
 * llenó y la identidad de Isaías Villanueva, toda en verde, se quedó esperando. El tope es de
 * conductores aprobados solos (identidades): los papeles de quien ya está verificado no lo gastan.
 */
export const SQL_TOPE_ROBOT = `SELECT COUNT(DISTINCT conductor_id) AS n FROM kyc_auto_decisiones
  WHERE que = 'aprobo' AND creado_en > datetime('now', ?) AND (',' || detalle || ',') LIKE '%,cedula,%'`;
async function aprobadosDesde(db: D1Database, horas: number): Promise<number> {
  const f = await db.prepare(SQL_TOPE_ROBOT).bind(`-${horas} hours`).first<{ n: number }>();
  return Number(f?.n ?? 0);
}

/**
 * «Marcado o bloqueado»: la cuenta desactivada, su correo o su celular en la lista de bloqueos del
 * equipo, un regalo suyo (como conductor o cliente) en revisión por sospecha, o sin el permiso de la
 * IA dado con el aviso de hoy (C-AVISO-IA-ROBOT). Nunca se aprueba solo.
 */
async function marcados(db: D1Database, ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const marcas = ids.map(() => '?').join(',');
  const { results } = await db
    .prepare(
      `SELECT u.id FROM usuarios u
        WHERE u.id IN (${marcas})
          AND (u.activo != 1
               OR EXISTS (SELECT 1 FROM bloqueos_identidad b
                           WHERE (b.tipo = 'correo' AND b.valor = u.correo)
                              OR (b.tipo = 'telefono' AND b.valor = u.telefono)
                              OR b.usuario_origen = u.id)
               OR EXISTS (SELECT 1 FROM regalos_en_revision r WHERE r.conductor_id = u.id OR r.cliente_id = u.id)
               -- C-CORREGIR-AL-ROBOT: a quien el equipo le quitó una aprobación, lo mira una persona.
               OR EXISTS (SELECT 1 FROM auditoria_admin aa
                           WHERE aa.objeto = 'usuario:' || u.id AND aa.accion = '${ACCION_CORRIGE_ROBOT}')
               -- C-LECTURA-SIN-CASILLA (12 dic 2026): la casilla ya no frena. Solo queda fuera quien
               -- eligió en la app «revisión solo por una persona»: a esa persona la mira una persona.
               OR EXISTS (SELECT 1 FROM verificacion_permiso_ia p
                           WHERE p.conductor_id = u.id AND p.acepto = 0)
               -- C-IPHONE-ESPERA-EL-SI: en iPhone, sin el «sí» del aviso, tampoco decide el robot.
               OR ${sqlIphoneSinSi('u.id')})`,
    )
    .bind(...ids)
    .all<{ id: string }>();
  return new Set(results.map((r) => r.id));
}

export type ResultadoRobot = {
  /** Conductores a los que se les aprobó algo solo. */
  aprobadas: string[];
  /** Conductores a los que se les pidió otra vez una foto mala. */
  pedidas: string[];
  revisadas: number;
  tope: boolean;
};

/** Cuántos conductores mira una vuelta (cada uno, la lectura de su ficha). */
export const CONDUCTORES_POR_VUELTA = 30;

/**
 * C-ROBOT-SIN-OLVIDADOS (17 dic 2026, Richard: «el robot no hace nada»): la vuelta miraba siempre a las 30
 * personas más nuevas. Con 42 en las dos bandejas, las 12 más viejas NUNCA entraban y su seguro en verde, ya
 * vigente, llevaba cinco días esperando a una persona. Ahora la mitad de la vuelta es lo más nuevo (lo que
 * acaba de llegar se decide al instante) y la otra mitad ROTA por el resto, una ventana distinta cada hora:
 * en un par de horas todos pasaron por el robot. Pura: lleva su prueba.
 */
export function escogerParaVuelta<T>(filas: readonly T[], cupo: number, vuelta: number): T[] {
  if (filas.length <= cupo) return [...filas];
  const fijos = Math.ceil(cupo / 2);
  const resto = filas.slice(fijos);
  const giran = cupo - fijos;
  const desde = (Math.max(0, Math.floor(vuelta)) * giran) % resto.length;
  const ventana = Array.from(
    { length: giran },
    (_, i) => resto.at((desde + i) % resto.length) as T,
  );
  return [...filas.slice(0, fijos), ...ventana];
}

const DECIDIBLE: ReadonlySet<string> = new Set(['identidad', 'papel', 'vehiculo_doc']);

/** La ficha del equipo, pasada a lo que mira la regla (pura; lleva su prueba). */
export function entradaDeFicha(
  ficha: Pick<FichaKyc, 'documentos'>,
  x: Omit<EntradaAuto, 'documentos'>,
): EntradaAuto {
  return {
    ...x,
    documentos: ficha.documentos.map((d) => ({
      // C-LECTURA-PAPELES: la licencia del otro vehículo la decide el robot con su propia clave.
      clave: esOtraLicencia(d) ? 'licencia_otra' : d.clave,
      estado: d.estado,
      opcional: esOtraLicencia(d) ? false : d.opcional,
      decidible: Boolean(d.accion && DECIDIBLE.has(d.accion.tipo)),
      ia: d.ia
        ? {
            color: d.ia.color,
            clase: d.ia.clase,
            numero: d.ia.numero,
            vence: d.ia.vence,
            confianza: d.ia.confianza,
          }
        : null,
      fotos: d.lecturas ?? [],
      segunda: d.segunda ?? null,
      placa: d.placa ?? null,
      titular: d.titular?.coincide ?? null,
      placaTitulo: d.placaTitulo ?? null,
    })),
  };
}

/** La licencia del otro vehículo: opcional, en revisión y con su fila de papel. */
const esOtraLicencia = (d: Pick<DocKyc, 'clave' | 'opcional' | 'accion'>) =>
  d.clave === 'licencia' && d.opcional && d.accion?.tipo === 'papel';

/** Mayúsculas y sin puntos, guiones ni espacios: «V-12.345.678» y «v12345678» son la misma cédula. */
export const normalizarCedula = (n: string | null | undefined): string =>
  (n ?? '').toUpperCase().replace(/[.\-\s]/g, '');

/** ¿Otra cuenta tiene esa misma cédula leída? (con y sin la letra de nacionalidad). */
async function cedulaRepetida(db: D1Database, id: string, numero: string | null): Promise<boolean> {
  const n = normalizarCedula(numero);
  const digitos = n.replace(/^[A-Z]+/, '');
  if (digitos.length < 5) return false;
  const formas = [...new Set([n, digitos, `V${digitos}`, `E${digitos}`])];
  const f = await db
    .prepare(
      `SELECT 1 AS si FROM datos_documento d
        WHERE d.usuario_id != ? AND d.numero != ''
          AND replace(replace(replace(upper(d.numero), '.', ''), '-', ''), ' ', '')
              IN (${formas.map(() => '?').join(',')}) LIMIT 1`,
    )
    .bind(id, ...formas)
    .first<{ si: number }>();
  return Boolean(f);
}

/** ¿La última comparación de su cara encontró una cara parecida en otra cuenta? */
async function caraParecida(db: D1Database, id: string): Promise<boolean> {
  const f = await db
    .prepare(
      'SELECT parecidas_json AS p FROM verificaciones_auto WHERE usuario_id = ? ORDER BY creada_en DESC LIMIT 1',
    )
    .bind(id)
    .first<{ p: string }>();
  try {
    const p: unknown = JSON.parse(f?.p ?? '[]');
    return Array.isArray(p) && p.length > 0;
  } catch {
    // Una lista ilegible es una duda: lo mira una persona.
    return true;
  }
}

/** Una frase del lector, como va después de «Motivo:» (sin mayúscula inicial ni punto final). */
export const comoMotivo = (t: string) =>
  `${t.charAt(0).toLowerCase()}${t.slice(1)}`.replace(/[.\s]+$/, '');

/**
 * Lo que ya se le pidió una vez, por el robot o por el equipo. C-PEDIDO-SE-SUBE: a quien contestó un
 * pedido no se lo vuelve a pedir una máquina; esa foto la mira una persona.
 */
async function yaPedidos(db: D1Database, id: string): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT clave FROM kyc_auto_decisiones WHERE conductor_id = ?1 AND que = 'pidio'
       UNION SELECT clave FROM pedidos_reemplazo WHERE conductor_id = ?1`,
    )
    .bind(id)
    .all<{ clave: string }>();
  return results.map((r) => r.clave);
}

/** El plan de UN conductor con lo guardado (solo lee). Lo usan el robot y la ficha del equipo. */
export async function planDeConductor(
  env: Env,
  db: D1Database,
  id: string,
  o: { cruces: number; conVehiculo: boolean; segundaActiva?: boolean },
): Promise<{ ficha: FichaKyc; plan: PlanAuto; soloCara: boolean }> {
  const ficha = await fichaKyc(db, id, env);
  const numero = ficha.documentos.find((d) => d.clave === 'cedula')?.ia?.numero ?? null;
  const [repetida, parecida, pedidos] = await Promise.all([
    cedulaRepetida(db, id, numero),
    caraParecida(db, id),
    yaPedidos(db, id),
  ]);
  const entrada = entradaDeFicha(ficha, {
    hoy: new Date().toISOString().slice(0, 10),
    cedulaRepetida: repetida,
    caraParecida: parecida,
    cruces: o.cruces,
    yaPedidos: pedidos,
    conVehiculo: o.conVehiculo,
    segundaActiva: o.segundaActiva === true,
  });
  const plan = planAuto(entrada);
  const soloCara = soloFaltaLaCara(entrada);
  // Solo consultar el historial si el único obstáculo de identidad es un papel aplazable.
  if (
    plan.aprobar.length ||
    !plan.motivos.some((m) => m.motivo === 'sin_fecha') ||
    ficha.plazo.estado !== 'en_plazo' ||
    !ficha.plazo.venceEn ||
    o.cruces ||
    repetida ||
    parecida ||
    !['cedula', 'cara'].every((clave) => {
      const d = entrada.documentos.find((x) => x.clave === clave);
      return (
        d?.estado === 'revision' &&
        d.ia?.color === 'verde' &&
        Number(d.ia.confianza) >= CONFIANZA_VERDE &&
        d.fotos.some((f) => !f.opcional && f.paso === (clave === 'cara' ? 'cara' : 'doc_frente')) &&
        d.fotos.every(
          (f) =>
            f.opcional ||
            (f.color === 'verde' &&
              Number(f.confianza) >= CONFIANZA_VERDE &&
              f.legible === true &&
              !f.otraClase),
        )
      );
    })
  )
    return { ficha, plan, soloCara };
  const g = await graciaDe(db, id);
  if (!g.activa || !g.venceEn || g.pais !== ficha.pais) return { ficha, plan, soloCara };
  const aplazables = (['licencia', 'seguro'] as const).filter(
    (p) => !g.politica.paraEmpezar.includes(p),
  );
  const alternativo = planAuto({ ...entrada, aplazables });
  if (!alternativo.aprobar.some((a) => a.clave === 'cedula')) return { ficha, plan, soloCara };
  if (await historialCompatible(db, g.pais, id)) return { ficha, plan: alternativo, soloCara };
  return { ficha, plan, soloCara };
}

const anotar = (db: D1Database, id: string, que: 'aprobo' | 'pidio', clave: string, d: string) =>
  db
    .prepare(
      'INSERT INTO kyc_auto_decisiones (id, conductor_id, que, clave, detalle) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(nuevoId(), id, que, clave, d)
    .run();

/** Aprueba o pide de nuevo UN documento por el MISMO camino que el botón de una persona. */
async function decidirDocumento(
  env: Env,
  db: D1Database,
  id: string,
  doc: DocKyc,
  d: { estado: 'aprobado' | 'rechazado'; motivo: string; venceEn?: string | null },
) {
  const a = doc.accion;
  if (a?.tipo === 'identidad') await decidirKyc(env, db, ROBOT_ID, id, d);
  else if (a?.tipo === 'papel') await decidirPapelConductor(env, db, ROBOT_ID, a.id, d);
  else if (a?.tipo === 'vehiculo_doc')
    await decidirDocumentoVehiculo(env, db, ROBOT_ID, a.vehiculoId, a.docId, d);
  else throw new Error(`sin con qué decidir ${doc.clave}`);
}

/**
 * Una vuelta del robot (al instante para una persona, o cada hora para todas las pendientes). Nunca
 * lanza: lo que falla con una persona se anota y sigue con la siguiente. Decide con lo guardado; la
 * única lectura de la IA que hace es la de los papeles que nadie leyó (C-LECTURA-PAPELES) y la segunda
 * mirada de una cara «dudoso» (C-SEGUNDA-MIRADA), con el tope de gasto de siempre. Sin lectura de la IA
 * (o con la IA caída) todo queda para el equipo. `sinSegunda`: hay alguien esperando la respuesta (el
 * conductor que sube su foto); la segunda mirada se deja para el trabajo de fondo.
 */
export async function correrRobotIdentidad(
  env: Env,
  db: D1Database,
  o: { soloId?: string; sinSegunda?: boolean } = {},
): Promise<ResultadoRobot> {
  const nada: ResultadoRobot = { aprobadas: [], pedidas: [], revisadas: 0, tope: false };
  // C-DOCUMENTOS-ESPERANDO: en la vuelta de la hora (no en la de una persona), los documentos de
  // vehículo con más de dos días sin decidir avisan al equipo y al conductor. Va antes del interruptor:
  // con el robot apagado todo espera a una persona, que es cuando más hace falta el aviso.
  if (!o.soloId) {
    const avisos = await import('./documentosEsperando');
    await avisos
      .avisarDocumentosEsperando(env, db)
      .catch((e: unknown) => console.error('robot de identidad: documentos esperando', String(e)));
    // C-RECORDAR-LO-PEDIDO: y a quien se le pidió algo hace más de dos días y no lo ha subido.
    await avisos
      .recordarLoPedido(env, db)
      .catch((e: unknown) => console.error('robot de identidad: recordar lo pedido', String(e)));
  }
  const cfg = await leerConfigRobot(db);
  if (!cfg.activo) return nada;
  const [enHora, enDia] = await Promise.all([aprobadosDesde(db, 1), aprobadosDesde(db, 24)]);
  let quedan = Math.min(cfg.topeHora - enHora, cfg.topeDia - enDia);
  // C-DOS-BANDEJAS (17 dic 2026): el equipo ve dos bandejas, pero el robot mira las DOS: las cuentas nuevas
  // primero y luego los documentos sueltos. Mirar una sola lo dejaba sin la mitad del trabajo.
  const resultados = await Promise.all(
    (['cuentas_nuevas', 'por_revisar'] as const).map((estado) => {
      const q = consultaPagina(
        {
          estado,
          // El robot sigue mirando primero lo último que llegó: lo viejo que quedó en la cola ya lo
          // miró y espera a una persona.
          orden: 'nuevo',
          tipo: 'conductores',
          zona: '',
          // Reales y de prueba: la cuenta de prueba pasa por el mismo camino (no gasta nada real).
          cuentas: 'todas',
          q: '',
          alcance: { sql: '', valores: [] },
          ...(o.soloId ? { soloId: o.soloId } : {}),
        },
        '',
      );
      return db
        .prepare(q.sql)
        .bind(...q.valores)
        .all<{ id: string; rol: string; pais?: string | null; zona_id?: string | null }>();
    }),
  );
  // Una persona sale una sola vez aunque esté en las dos bandejas.
  const vistos = new Set<string>();
  const results = resultados
    .flatMap((r) => r.results)
    .filter((r) => (vistos.has(r.id) ? false : Boolean(vistos.add(r.id))));
  // Solo conductores de un país o una zona con la aprobación automática encendida.
  const encendidas = results.filter(
    (r) => r.rol === 'repartidor' && encendidoPara(cfg, r.pais, r.zona_id),
  );
  // Una persona sola (al instante, tras su envío) se mira siempre; la vuelta de la hora rota por todos.
  const filas = o.soloId
    ? encendidas.slice(0, CONDUCTORES_POR_VUELTA)
    : escogerParaVuelta(encendidas, CONDUCTORES_POR_VUELTA, Math.floor(Date.now() / 3_600_000));
  const ids = filas.map((f) => f.id);
  const [cruces, conMarca] = await Promise.all([crucesDePagina(db, ids), marcados(db, ids)]);
  // C-LECTURA-PAPELES: antes de decidir, se leen los papeles de «Tus papeles» y el título que nadie
  // leyó (de estos mismos conductores, como mucho diez por vuelta, con el tope de gasto de siempre).
  await leerPapelesPendientes(
    env,
    db,
    ids.filter((id) => !conMarca.has(id)),
  ).catch((e: unknown) => console.error('robot de identidad: lectura de papeles', String(e)));
  const res: ResultadoRobot = { ...nada, revisadas: filas.length, tope: quedan <= 0 };
  if (ids.some((id) => !conMarca.has(id))) await asegurarCuentaRobot(db);
  let segundas = o.sinSegunda || cfg.segundaMirada === 'apagado' ? 0 : SEGUNDAS_POR_VUELTA;
  for (const id of ids) {
    if (conMarca.has(id)) continue;
    try {
      const mirar = () =>
        planDeConductor(env, db, id, {
          cruces: (cruces.get(id) ?? []).length,
          conVehiculo: cfg.vehiculo,
          segundaActiva: cfg.segundaMirada === 'activo',
        });
      let visto = await mirar();
      // C-SEGUNDA-MIRADA: lo único que la frena es una cara «dudoso»: se mira otra vez, una sola vez por
      // foto. En «observar» queda guardado y el plan no cambia; en «activo» se vuelve a decidir con ella.
      if (visto.soloCara && segundas > 0 && (await hacerSegundaMirada(env, db, id))) {
        segundas -= 1;
        if (cfg.segundaMirada === 'activo') visto = await mirar();
      }
      const { ficha, plan } = visto;
      const docDe = (c: ClaveAuto) =>
        c === 'licencia_otra'
          ? ficha.documentos.find(esOtraLicencia)
          : ficha.documentos.find((d) => d.clave === c && !d.opcional);
      // 1. La foto mala se le pide otra vez, con su motivo en palabras simples y en su idioma.
      if (cfg.pedirFotos && plan.pedir.length) {
        const idioma = await idiomaDe(db, id);
        let pidio = false;
        // Pedir la foto otra vez NO es rechazar: nada se rechaza aquí (una máquina nunca rechaza,
        // C-AVISO-IA). Es el mismo «Pedir de nuevo» del equipo: la foto queda en «repetir», con su
        // plazo, y el conductor sigue como estaba.
        for (const p of plan.pedir) {
          // La otra licencia nunca se pide sola (fotoMala no la devuelve): solo por si acaso.
          if (p.clave === 'licencia_otra') continue;
          const doc = docDe(p.clave);
          if (!doc?.accion || !DECIDIBLE.has(doc.accion.tipo)) continue;
          // C-SEGURO-NO-CERTIFICADO: el certificado médico se nombra como en su país (en Venezuela,
          // «certificado médico vial» y la póliza RCV), en una sola pieza con lo que dice el lector.
          const motivos =
            p.motivo === 'certificado_medico'
              ? {
                  es: comoMotivo(avisoCertificadoMedico(ficha.pais, false)),
                  en: comoMotivo(avisoCertificadoMedico(ficha.pais, true)),
                }
              : TEXTO_PEDIR[p.motivo];
          const motivo = idioma === 'en' ? motivos.en : motivos.es;
          await pedirDeNuevo(env, db, ROBOT_ID, id, {
            clave: p.clave,
            motivo,
            bloquear: false,
            motivos,
          });
          await anotar(db, id, 'pidio', p.clave, p.motivo);
          pidio = true;
        }
        if (pidio) res.pedidas.push(id);
      }
      // 2. Lo claro se aprueba: primero la identidad (con ella aprobada, su vehículo se aprueba solo).
      if (!plan.aprobar.length) continue;
      // C-TOPE-ROBOT-POR-CONDUCTOR: solo una identidad nueva gasta el tope; los papeles y las fotos
      // del vehículo de quien ya está verificado se deciden aunque el tope esté lleno.
      const gastaTope = plan.aprobar.some((a) => esIdentidad(a.clave));
      if (gastaTope && quedan <= 0) {
        res.tope = true;
        continue;
      }
      const hechas: string[] = [];
      let identidad = false;
      const orden = [...plan.aprobar].sort(
        (a, b) => Number(esIdentidad(b.clave)) - Number(esIdentidad(a.clave)),
      );
      for (const a of orden) {
        const doc = docDe(a.clave);
        if (!doc) continue;
        if (esIdentidad(a.clave)) {
          // La cédula y la cara se aprueban juntas, una sola vez.
          if (!identidad)
            await decidirDocumento(env, db, id, doc, { estado: 'aprobado', motivo: '' });
          identidad = true;
        } else
          await decidirDocumento(env, db, id, doc, {
            estado: 'aprobado',
            motivo: '',
            venceEn: a.venceEn,
          });
        hechas.push(a.clave);
      }
      if (!hechas.length) continue;
      // C-SEGUNDA-MIRADA: si la cara pasó por la segunda mirada, el registro lo dice.
      const porSegunda = identidad && docDe('cara')?.ia?.clase === 'dudoso' && visto.soloCara;
      await anotar(db, id, 'aprobo', '', [...hechas, ...(porSegunda ? [SEGUNDA] : [])].join(','));
      if (identidad) quedan -= 1;
      res.aprobadas.push(id);
      if (identidad)
        await avisarAprobada(env, db, id).catch((e: unknown) =>
          console.error('robot de identidad: aviso', id, String(e)),
        );
    } catch (e) {
      console.error('robot de identidad: no se pudo decidir', id, String(e));
    }
  }
  return res;
}

const esIdentidad = (c: string) => c === 'cedula' || c === 'cara';

async function idiomaDe(db: D1Database, id: string): Promise<'es' | 'en'> {
  const u = await db
    .prepare('SELECT idioma FROM usuarios WHERE id = ?')
    .bind(id)
    .first<{ idioma: string | null }>();
  return u?.idioma === 'en' ? 'en' : 'es';
}

/**
 * Por qué un conductor NO se aprueba solo, para la ficha del equipo (solo lee). `null` si la
 * aprobación automática no le toca (apagada para su país o su zona).
 */
export async function motivosDeConductor(
  env: Env,
  db: D1Database,
  id: string,
  donde: { pais: string | null; zonaId: string | null },
): Promise<{ clave: string; motivo: MotivoAuto | 'marcado' }[] | null> {
  const cfg = await leerConfigRobot(db);
  if (!encendidoPara(cfg, donde.pais, donde.zonaId)) return null;
  if ((await marcados(db, [id])).has(id)) return [{ clave: 'cuenta', motivo: 'marcado' }];
  const cruces = (await crucesDePagina(db, [id])).get(id) ?? [];
  const { plan } = await planDeConductor(env, db, id, {
    cruces: cruces.length,
    conVehiculo: cfg.vehiculo,
    segundaActiva: cfg.segundaMirada === 'activo',
  });
  return plan.motivos;
}

async function avisarAprobada(env: Env, db: D1Database, id: string) {
  await notificar(env, db, { id, app: 'repartidor' }, (i) => ({
    titulo: i === 'en' ? 'Your identity is verified' : 'Tu identidad quedó verificada',
    cuerpo:
      i === 'en'
        ? 'Open Divoox Driver to see what’s left to start getting trips.'
        : 'Abre Divoox Driver para ver qué te falta para empezar a recibir carreras.',
  }));
  // Si quedó activo, «Tu cuenta fue activada» ya salió por WhatsApp (decidirKyc). Si no, el de lo que
  // le falta, con todos los candados de siempre (consentimiento, plantilla aprobada, topes).
  const activo = await db
    .prepare('SELECT activacion_avisada_en AS en FROM repartidores WHERE usuario_id = ?')
    .bind(id)
    .first<{ en: string | null }>();
  if (!activo?.en) await enviarUno(env, db, await personaDe(db, id), { actorId: ROBOT_ID });
}

/**
 * La muestra del día para una persona del equipo: hasta `muestraDia` identidades que el robot aprobó en
 * las últimas 24 horas, elegidas por el día (la misma muestra todo el día). Solo lee.
 */
export async function muestraDelRobot(db: D1Database) {
  const cfg = await leerConfigRobot(db);
  const dia = new Date().toISOString().slice(0, 10);
  const [{ results }, enDia, enHora, pedidas] = await Promise.all([
    db
      .prepare(
        `SELECT a.conductor_id AS id, u.nombre, MAX(a.creado_en) AS aprobada, z.nombre AS ciudad,
                group_concat(a.detalle) AS que
           FROM kyc_auto_decisiones a JOIN usuarios u ON u.id = a.conductor_id
           LEFT JOIN repartidores d ON d.usuario_id = a.conductor_id
           LEFT JOIN zonas z ON z.id = d.zona_id
          WHERE a.que = 'aprobo' AND a.creado_en > datetime('now', '-1 day')
          GROUP BY a.conductor_id
          ORDER BY substr(hex(a.conductor_id || ?), 1, 16) LIMIT ?`,
      )
      .bind(dia, cfg.muestraDia)
      .all<{ id: string; nombre: string; aprobada: string; ciudad: string | null; que: string }>(),
    aprobadosDesde(db, 24),
    aprobadosDesde(db, 1),
    db
      .prepare(
        "SELECT COUNT(*) AS n FROM kyc_auto_decisiones WHERE que = 'pidio' AND creado_en > datetime('now', '-1 day')",
      )
      .first<{ n: number }>(),
  ]);
  return {
    config: cfg,
    aprobadas24h: enDia,
    aprobadasUltimaHora: enHora,
    pedidas24h: Number(pedidas?.n ?? 0),
    muestra: results,
  };
}

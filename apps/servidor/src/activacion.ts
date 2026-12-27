import { pedidosAbiertos as solicitudesZona } from './pedidosReemplazo';
import { sqlAptos } from './aprobadosNoElegibles';
import { type Veredicto, VACIO, veredictoTrabajo, veredictosTrabajo } from './puedeTrabajar';
import type { Env } from './env';
import { enviarCorreo } from './correo';
import { tieneTarjetaDeTimbre } from './timbreBienvenida';
import { correoYaPuedesTrabajar } from './correoYaPuedesTrabajar';
import { notificar } from './notificaciones';
import { avisarActivadoPorWhatsapp } from './whatsappFalta';
import { cobroComoCliente, darRegaloConductorNuevo } from './saldoConductores';
import { type ClaveFalta, type Falta, queTeFalta } from './queTeFalta';
import { type PapelQueFalta, papelesPaisQueFaltan } from './papelesPais';

/**
 * C-BARRA-ACTIVACION (23 nov 2026, Richard: «una barra del usuario, su barra verde, con los pasos
 * mínimos para que se active… al llegar al final, yo de mi lado estaría seguro que su moto ya puede
 * recibir carreras») — todos los países.
 *
 * UNA sola fuente de verdad para el panel (Verificaciones, la ficha y la lista de conductores) y para
 * Driver: los pasos salen de `queTeFalta` (la misma pieza que ve el conductor en Driver) y el
 * veredicto sale del MISMO texto de la vista `conductores_elegibles` que usa el reparto (`sqlAptos`: la
 * vista sin «conectado», o sea, quien recibiría viajes con solo abrir Driver). Nunca una lista aparte
 * que pueda mentir: si la barra dice «ya puede», el reparto lo toma; si el reparto no lo toma, la
 * barra nombra lo que falta.
 *
 * Solo LEE (mirar no escribe): queTeFalta + una lectura de su verificación + una de la vista.
 */

export type ClavePaso =
  | 'telefono'
  | 'cara'
  | 'documento'
  | 'identidad'
  | 'vehiculo'
  /** C-FOTO-VEHICULO-PARA-EMPEZAR: la foto del frente de su vehículo (la que ve el cliente). */
  | 'foto_vehiculo'
  | 'vehiculo_aprobado'
  | 'vehiculo_activo'
  | 'servicio'
  | 'zona'
  | 'saldo'
  | 'papeles'
  /** C-PAPELES-POR-PAIS: los papeles de su país que «solo se piden» (nunca frena; solo con la lista encendida). */
  | 'papeles_pais'
  | 'requisitos'
  | 'conectado'
  | 'pago_movil';

/** Quién tiene que hacerlo: el conductor, el equipo (con su botón en el panel) o el sistema solo. */
export type Quien = 'conductor' | 'equipo' | 'sistema';

export type Paso = {
  clave: ClavePaso;
  /** `hecho` en verde, `pendiente` en gris, `problema` en rojo (solo lo que de verdad está mal). */
  estado: 'hecho' | 'pendiente' | 'problema';
  quien: Quien;
  /** Un paso opcional («recibe más carreras») nunca impide activarse. */
  opcional: boolean;
  /** La falta de «qué te falta» que lo explica (la misma que ve el conductor en Driver). */
  falta?: ClaveFalta;
  vehiculoId?: string;
  reemplazo?: string;
  motivo?: string;
  /** C-PAPELES-POR-PAIS: en el paso `papeles_pais`, cuáles faltan o esperan revisión. */
  papelesPais?: PapelQueFalta[];
  /**
   * C-KYC-UN-SOLO-LUGAR: lo frenaría, pero ya trabaja dentro del plazo de papeles (Venezuela): sigue
   * faltando y la lista «Pueden trabajar» lo dice con los días que le quedan.
   */
  enPlazo?: boolean;
  /** C-REGALO-AL-APROBAR: en el paso `saldo`, el regalo de arranque de su ciudad lo está esperando. */
  regalo?: boolean;
};

export type Activacion = {
  pasos: Paso[];
  /** El reparto lo tomaría con solo abrir Driver y conectarse (misma vista del reparto). */
  listo: boolean;
  /** Está recibiendo carreras ahora mismo (conectado y elegible). */
  recibiendo: boolean;
  /** Los servicios que recibiría (o recibe): `moto`, `carro`, `comida`… */
  servicios: string[];
  /**
   * C-CARA-PARA-TRABAJAR: los servicios que el reparto le daría y hoy NO recibe porque no le alcanza el
   * saldo para la comisión. La luz lo dice («Sin saldo no recibe: Moto») en vez de un «Con Comida» a secas.
   */
  noRecibe: string[];
  /** El primer paso que falta (para la frase «Todavía no: falta X, le toca a Y»). */
  siguiente: Paso | null;
  hechos: number;
  total: number;
  /** El vehículo que se mira (activo o el mejor que tenga). */
  vehiculo: { id: string; tipo: string; estado: string; activo?: boolean } | null;
  /** C-REGISTRO-TODO-EL-PAIS: su ciudad todavía no abre (no recibe viajes aunque lo termine todo). */
  enEspera?: boolean;
  /**
   * C-REGALO-ARRANQUE-SIN-SALDO: el reparto lo tomaría si tuviera saldo (la vista sin el saldo). Es la
   * condición del regalo de arranque: exigir saldo para regalar saldo no se cumple nunca.
   */
  listoSinSaldo: boolean;
  /**
   * C-GERENTE-ZONA: tiene el cargo de Gerente de Zona. Sus pasos son SOLO los de identidad (celular,
   * cara, documento y aprobación); `listo` y `recibiendo` siguen siendo lo que haría el reparto.
   */
  gerente?: boolean;
};

/** C-GERENTE-ZONA: los únicos pasos que se le piden al Gerente de Zona. */
export const PASOS_GERENTE: ReadonlySet<ClavePaso> = new Set<ClavePaso>([
  'telefono',
  'cara',
  'documento',
  'identidad',
]);

/** El paso de la barra al que corresponde cada falta de «qué te falta». */
const PASO_DE_TABLA: Record<ClaveFalta, ClavePaso> = {
  telefono: 'telefono',
  cara: 'cara',
  documento: 'documento',
  identidad: 'identidad',
  sin_vehiculo: 'vehiculo',
  sin_placa: 'vehiculo',
  foto_vehiculo: 'foto_vehiculo',
  // C-BARRA-VEHICULO-COHERENTE: registrado con su placa pero sin enviar = lo que falta es mandarlo a
  // revisión (el paso de la aprobación, que le toca a él), no «registrarlo».
  vehiculo_sin_enviar: 'vehiculo_aprobado',
  vehiculo_rechazado: 'vehiculo_aprobado',
  vehiculo_en_revision: 'vehiculo_aprobado',
  vehiculo_sin_activar: 'vehiculo_activo',
  servicio_no_disponible: 'zona',
  sin_restaurantes: 'zona',
  sin_habilitacion: 'servicio',
  sin_servicio_encendido: 'conectado',
  sin_saldo: 'saldo',
  sin_pago_movil: 'pago_movil',
  pago_movil_en_revision: 'pago_movil',
  papeles_sin_enviar: 'papeles',
  ubicacion_vieja: 'conectado',
  desconectado: 'conectado',
};

/** El orden de la barra: lo primero es lo que hay que hacer primero. */
export const ORDEN_PASOS: readonly ClavePaso[] = [
  'telefono',
  'cara',
  'documento',
  'identidad',
  'vehiculo',
  'foto_vehiculo',
  'vehiculo_aprobado',
  'vehiculo_activo',
  'servicio',
  'zona',
  'saldo',
  'papeles',
  'papeles_pais',
  'requisitos',
  'conectado',
  'pago_movil',
];

/** De quién depende cada paso. */
const QUIEN_DE_TABLA: Record<ClavePaso, Quien> = {
  telefono: 'conductor',
  cara: 'conductor',
  documento: 'conductor',
  identidad: 'equipo',
  vehiculo: 'conductor',
  foto_vehiculo: 'conductor',
  vehiculo_aprobado: 'equipo',
  vehiculo_activo: 'sistema',
  servicio: 'equipo',
  zona: 'equipo',
  saldo: 'conductor',
  papeles: 'conductor',
  papeles_pais: 'conductor',
  requisitos: 'equipo',
  conectado: 'conductor',
  pago_movil: 'conductor',
};

const PASO_DE = new Map(Object.entries(PASO_DE_TABLA)) as Map<ClaveFalta, ClavePaso>;
const QUIEN_DE = new Map(Object.entries(QUIEN_DE_TABLA)) as Map<ClavePaso, Quien>;
const quienBase = (c: ClavePaso): Quien => QUIEN_DE.get(c) ?? 'equipo';

function quienDe(paso: ClavePaso, f: Falta): Quien {
  if (f.quien === 'conductor') return 'conductor';
  return quienBase(paso) === 'sistema' ? 'sistema' : 'equipo';
}

/** Los servicios que el reparto le daría a este conductor con solo conectarse (la vista sin «conectado»). */
export async function serviciosAptos(db: D1Database, id: string): Promise<string[]> {
  const { results } = await db
    .prepare(
      `WITH uno AS MATERIALIZED (SELECT ? AS id)
       SELECT DISTINCT servicio_id FROM (${sqlAptos(undefined, 'uno')}) ORDER BY servicio_id`,
    )
    .bind(id)
    .all<{ servicio_id: string }>();
  return results.map((r) => r.servicio_id);
}

/** Varios a la vez (la lista de conductores): UNA lectura por página, nunca una por fila. */
export async function aptosDeVarios(db: D1Database, ids: readonly string[]): Promise<Set<string>> {
  const lista = [...new Set(ids)].slice(0, 100);
  if (!lista.length) return new Set();
  const { results } = await db
    .prepare(
      `WITH pg AS MATERIALIZED (SELECT value AS id FROM json_each(?))
       SELECT DISTINCT conductor_id FROM (${sqlAptos(undefined, 'pg')})`,
    )
    .bind(JSON.stringify(lista))
    .all<{ conductor_id: string }>();
  return new Set(results.map((r) => r.conductor_id));
}

/** Los servicios que se reparten como operación (viaje o envío): ahí el saldo prepago frena la oferta. */
export { SERVICIOS_CON_SALDO } from './puedeTrabajar';

const bloquea = (p: Paso) => !p.opcional && p.clave !== 'conectado';

/**
 * C-CANARIO-BONO-SIN-BARRA (16 dic 2026, base saturada): «listo» y «listo sin saldo» de la barra salen
 * SOLO de la regla única (`veredictoTrabajo`) y de los servicios que tiene encendidos. Esta pieza es
 * la única que los calcula: la usan la barra y quien solo necesita esas dos respuestas.
 */
export const listosDe = (veredicto: Veredicto, encendidos: ReadonlySet<string>) => ({
  listo: veredicto.servicios.length > 0,
  // El regalo de arranque (regaloAlAprobar) mira lo mismo que antes de C-APTO-SIN-CONECTAR.
  listoSinSaldo: veredicto.aptos.some((sv) => encendidos.has(sv)),
});

/**
 * C-CANARIO-BONO-SIN-BARRA: «listo» y «listo sin saldo» de varios conductores a la vez, iguales a los
 * de su barra (`barraActivacion`), sin armar la barra entera (unas 2.800 filas por conductor en
 * producción): dos consultas en total, la regla única para todos y sus servicios encendidos.
 */
export async function listosParaTrabajar(
  db: D1Database,
  ids: readonly string[],
): Promise<Map<string, { listo: boolean; listoSinSaldo: boolean }>> {
  const lista = [...new Set(ids)];
  if (!lista.length) return new Map();
  const [veredictos, prefs] = await Promise.all([
    veredictosTrabajo(db, lista),
    db
      .prepare(
        `SELECT conductor_id, servicio_id FROM preferencias_servicio
          WHERE conductor_id IN (SELECT value FROM json_each(?)) AND activa = 1`,
      )
      .bind(JSON.stringify(lista))
      .all<{ conductor_id: string; servicio_id: string }>(),
  ]);
  const encendidos = new Map<string, Set<string>>();
  for (const f of prefs.results) {
    const e = encendidos.get(f.conductor_id) ?? new Set<string>();
    e.add(f.servicio_id);
    encendidos.set(f.conductor_id, e);
  }
  return new Map(
    lista.map((id) => [
      id,
      listosDe(veredictos.get(id) ?? VACIO, encendidos.get(id) ?? new Set<string>()),
    ]),
  );
}

export async function barraActivacion(db: D1Database, id: string, env?: Env): Promise<Activacion> {
  const [q, kyc, veredicto, delPais, encendidos] = await Promise.all([
    queTeFalta(db, id, env),
    db
      .prepare(
        // C-CELULAR-HONESTO: el celular confirmado sale de la misma lectura (LEFT JOIN: sin fila de kyc).
        `SELECT k.estado, k.motivo, k.doc_frente IS NOT NULL AS documento,
                u.telefono_verificado_en IS NOT NULL AS celular
           FROM usuarios u LEFT JOIN kyc k ON k.usuario_id = u.id WHERE u.id = ?`,
      )
      .bind(id)
      .first<{
        estado: string | null;
        motivo: string | null;
        documento: number;
        celular: number;
      }>(),
    // C-KYC-UN-SOLO-LUGAR: «listo» sale de la regla ÚNICA (la misma de las pestañas de Verificaciones).
    veredictoTrabajo(db, id),
    papelesPaisQueFaltan(db, id),
    // C-APTO-SIN-CONECTAR: los servicios que tiene encendidos (estar conectado a cada uno). «Apto» ya no
    // los mira; el regalo de arranque sí, igual que antes (es dinero: no cambia sin orden).
    db
      .prepare(
        'SELECT servicio_id FROM preferencias_servicio WHERE conductor_id = ? AND activa = 1',
      )
      .bind(id)
      .all<{ servicio_id: string }>()
      .then((r) => new Set(r.results.map((x) => x.servicio_id))),
  ]);
  // C-BARRA-SALDO (ensayo general, 24 nov 2026): donde rige el prepago, el reparto de viajes y envíos
  // salta a quien no le alcanza el saldo para la comisión (C-SALDO-OFERTAS, en operaciones.ts). La
  // vista no lo sabe: sin esto la barra decía «Ya puede recibir carreras» y «Saldo · No lo frena».
  // C-KYC-UN-SOLO-LUGAR: la comisión y el saldo salen de la regla única (`veredictoTrabajo`).
  const aptosDeVerdad = veredicto.servicios;
  const { listo, listoSinSaldo } = listosDe(veredicto, encendidos);
  const recibiendo = q.recibeViajes && listo;
  const porPaso = new Map<ClavePaso, Paso>();
  const poner = (p: Paso) => {
    if (!porPaso.has(p.clave)) porPaso.set(p.clave, p);
  };
  for (const f of q.faltas) {
    const clave = PASO_DE.get(f.clave) ?? 'requisitos';
    poner({
      clave,
      estado: f.clave === 'vehiculo_rechazado' ? 'problema' : 'pendiente',
      quien: quienDe(clave, f),
      // C-FOTO-VEHICULO-PARA-EMPEZAR: a quien ya trabajaba la foto se le pide, pero no lo frena.
      opcional: clave === 'pago_movil' || Boolean(f.noFrena),
      ...(f.noFrena ? { enPlazo: true } : {}),
      falta: f.clave,
      ...(f.vehiculoId ? { vehiculoId: f.vehiculoId } : {}),
      ...(f.motivo ? { motivo: f.motivo } : {}),
      ...(f.regalo ? { regalo: true } : {}),
    });
  }
  // C-AVISO-SIN-SERVICIO: espera su ciudad y además falta habilitarlo. Es del equipo y va en la barra,
  // de donde leen la ficha, la lista, «Mi equipo» y el vigilante de registros: el día que su ciudad abra
  // tiene que poder recibir viajes.
  if (q.porHabilitar)
    poner({
      clave: 'servicio',
      estado: 'pendiente',
      quien: 'equipo',
      opcional: false,
      falta: 'sin_habilitacion',
    });
  // La verificación de identidad: el documento lo sube él; aprobarla es del equipo.
  // C-CARA-PARA-TRABAJAR: dentro del plazo, y si su país no la pide para empezar, la identidad no es
  // lo que lo frena hoy (ni aunque le falte otra cosa): va como papel del plazo, nunca en «Le falta».
  const estadoKyc = kyc?.estado || 'sin_enviar';
  const delPlazo =
    q.identidadEnPlazo && !q.gerente ? ({ opcional: true, enPlazo: true } as const) : null;
  if (estadoKyc !== 'aprobado') {
    if (!Number(kyc?.documento))
      poner({
        clave: 'documento',
        estado: 'pendiente',
        quien: 'conductor',
        opcional: false,
        // C-CEDULA-PARA-EMPEZAR: a la cuenta nueva el documento sí la frena.
        ...(q.documentoExigido ? null : delPlazo),
      });
    poner({
      clave: 'identidad',
      estado: estadoKyc === 'rechazado' ? 'problema' : 'pendiente',
      quien: estadoKyc === 'pendiente' ? 'equipo' : 'conductor',
      opcional: false,
      // Enviada y por decidir sigue nombrándose: le toca al equipo (C-KYC-IGUAL-ARRIBA-Y-ABAJO).
      ...(estadoKyc === 'pendiente' ? null : delPlazo),
      ...(estadoKyc === 'rechazado' && kyc?.motivo ? { motivo: kyc.motivo } : {}),
    });
  }
  // El vehículo en revisión DENTRO del plazo no lo frena, pero el equipo todavía tiene que aprobarlo.
  if (q.vehiculo?.estado === 'en_revision')
    poner({
      clave: 'vehiculo_aprobado',
      estado: 'pendiente',
      quien: 'equipo',
      opcional: false,
      vehiculoId: q.vehiculo.id,
    });
  // C-BARRA-VEHICULO-COHERENTE (25 nov 2026, Richard en la ficha de un conductor de Tucaní: «Vehículo
  // registrado: le toca al conductor» en gris y «Vehículo aprobado» y «Vehículo en uso» en verde) —
  // todos los países. «Aprobado» y «en uso» son verdes SOLO si su vehículo lo está de verdad: un paso
  // sin falta ya no se da por hecho. La barra y los estados del vehículo dicen lo mismo.
  const v = q.vehiculo;
  if (v?.estado !== 'aprobado')
    poner({
      clave: 'vehiculo_aprobado',
      estado: v?.estado === 'vencido' ? 'problema' : 'pendiente',
      quien: v?.estado === 'en_revision' ? 'equipo' : 'conductor',
      opcional: false,
      ...(v ? { vehiculoId: v.id } : {}),
      ...(v?.estado === 'registrado' ? { falta: 'vehiculo_sin_enviar' as const } : {}),
    });
  if (!v?.activo)
    poner({
      clave: 'vehiculo_activo',
      estado: 'pendiente',
      // Aprobado y sin usar lo elige él; si no está aprobado, queda en uso solo al aprobarlo.
      quien: v?.estado === 'aprobado' ? 'conductor' : 'sistema',
      opcional: false,
      ...(v ? { vehiculoId: v.id } : {}),
    });
  // C-PAPELES-POR-PAIS: con la lista de su país encendida, sus papeles que «solo se piden». Nunca frena
  // (el reparto no los mira): es opcional y la frase del final sigue saliendo del reparto.
  if (delPais)
    poner(
      delPais.length
        ? {
            clave: 'papeles_pais',
            estado: 'pendiente',
            quien: delPais.some((p) => p.estado === 'falta') ? 'conductor' : 'equipo',
            opcional: true,
            papelesPais: delPais,
          }
        : { clave: 'papeles_pais', estado: 'hecho', quien: 'conductor', opcional: true },
    );
  // Ningún paso nombrado lo frena y aun así el reparto no lo toma: un requisito de su servicio (un
  // papel del vehículo o la habilitación) sigue sin aprobar. Nunca «todo en verde» y «todavía no».
  // C-WHATSAPP-FALTA-COHERENTE: a quien espera su ciudad no se le inventa un requisito del equipo: lo
  // que lo frena es que su ciudad no abre, y eso ya lo dice `enEspera`. Si no le falta nada de su
  // registro, la ficha dice «En espera de su ciudad», no «le falta aprobar un requisito».
  if (!q.enEspera && !listo && ![...porPaso.values()].some(bloquea)) {
    const pedido = (await solicitudesZona(db, id)).find((x) => x.bloquea);
    poner(
      pedido
        ? {
            clave: 'requisitos',
            estado: 'problema',
            quien: 'conductor',
            opcional: false,
            reemplazo: pedido.clave,
            motivo: pedido.motivo,
          }
        : { clave: 'requisitos', estado: 'pendiente', quien: 'equipo', opcional: false },
    );
  }

  const pasos: Paso[] = ORDEN_PASOS.filter(
    (c) => (c !== 'requisitos' && c !== 'papeles_pais') || porPaso.has(c),
  )
    // C-GERENTE-ZONA: al Gerente de Zona solo se le enumeran los pasos de identidad.
    .filter((c) => !q.gerente || PASOS_GERENTE.has(c))
    .map((c): Paso => {
      const p = porPaso.get(c);
      if (c === 'conectado')
        return recibiendo
          ? { clave: c, estado: 'hecho', quien: 'conductor', opcional: false }
          : (p ?? {
              clave: c,
              estado: 'pendiente',
              quien: 'conductor',
              opcional: false,
              falta: 'desconectado',
            });
      // C-CELULAR-HONESTO (29 nov 2026): donde hoy no se exige el código, el celular nunca confirmado ya
      // no sale «Celular confirmado» en verde: sale pendiente y sin frenar (opcional).
      if (!p && c === 'telefono' && !Number(kyc?.celular))
        return { clave: c, estado: 'pendiente', quien: 'conductor', opcional: true };
      if (!p)
        return { clave: c, estado: 'hecho', quien: quienBase(c), opcional: c === 'pago_movil' };
      // El reparto ya lo toma (p. ej. dentro del plazo de papeles): lo pendiente no lo frena.
      return listo && bloquea(p) ? { ...p, opcional: true, enPlazo: true } : p;
    });
  const siguiente = recibiendo
    ? null
    : (pasos.find((p) => p.estado !== 'hecho' && bloquea(p)) ??
      pasos.find((p) => p.clave === 'conectado') ??
      null);
  const cuentan = pasos.filter((p) => !p.opcional || p.estado === 'hecho');
  return {
    pasos,
    listo,
    recibiendo,
    servicios: aptosDeVerdad,
    noRecibe: veredicto.noRecibe,
    siguiente,
    hechos: cuentan.filter((p) => p.estado === 'hecho').length,
    total: cuentan.length,
    vehiculo: q.vehiculo,
    enEspera: q.enEspera,
    // El regalo de arranque (regaloAlAprobar) mira lo mismo que antes de C-APTO-SIN-CONECTAR.
    listoSinSaldo,
    ...(q.gerente ? { gerente: true } : {}),
  };
}

/**
 * C-REGALO-AL-APROBAR (10 dic 2026, El Vigía: seis conductores cargados a mano en un día) — todos los
 * países. El regalo de arranque se entrega en cuanto queda aprobado (el reparto lo tomaría con saldo),
 * aunque algún servicio suyo ya funcione sin saldo. Antes (C-REGALO-ARRANQUE-SIN-SALDO) se negaba a quien ya salía «listo» y con
 * Comida abierta en la ciudad salía listo sin un centavo: Comida no pide saldo, Moto y Envíos sí. Una vez
 * en la vida, con el presupuesto y el tope del día de su ciudad (darRegaloConductorNuevo). Nunca lanza.
 */
export async function regaloAlAprobar(
  env: Env | undefined,
  db: D1Database,
  id: string,
  barra?: Activacion,
): Promise<number> {
  try {
    const b = barra ?? (await barraActivacion(db, id, env));
    if (!b.listoSinSaldo) return 0;
    return await darRegaloConductorNuevo(db, id, env);
  } catch (e) {
    console.error('regalo de arranque al aprobar', String(e));
    return 0;
  }
}

/** Cuántos revisa la vuelta de cada hora (cada uno cuesta una barra). */
export const LOTE_REGALOS_ATRASADOS = 25;
/**
 * La vuelta mira solo las cuentas de estos días, para que su costo no crezca sin fin. Una más vieja lo
 * recibe igual al aprobarse algo, al abrir Driver o al conectarse.
 */
export const DIAS_VUELTA_REGALOS = 60;

/**
 * La vuelta de cada hora y la reparación de lo que quedó atrás: los conductores NUEVOS de una ciudad
 * con el regalo encendido (cuentas creadas desde que se encendió) que todavía no lo tienen y ya están
 * aprobados (la vista del reparto sin «conectado», y algún servicio encendido). El lote se corta DESPUÉS de mirar quién está aprobado: cortándolo antes, las 25 cuentas
 * más viejas a medio registro lo ocupaban para siempre. Solo lee si no hay nadie; escribe solo lo que
 * entrega.
 */
export async function regalosAtrasados(env: Env | undefined, db: D1Database): Promise<string[]> {
  const { results } = await db
    .prepare(
      `WITH pg AS MATERIALIZED (
         -- Entra por las ciudades con el regalo y sus cuentas NUEVAS (índice rol + fecha): nunca
         -- recorre a todos los conductores cada hora (regla de la nube: lecturas con tope).
         SELECT u.id FROM regalo_conductor_nuevo g
           CROSS JOIN usuarios u ON u.rol = 'repartidor'
                  AND u.creado_en >= MAX(COALESCE(g.encendido_en, g.actualizado_en),
                                         datetime('now', '-${DIAS_VUELTA_REGALOS} days'))
           CROSS JOIN repartidores r ON r.usuario_id = u.id AND r.zona_id = g.zona_id
          WHERE g.activo = 1 AND u.activo = 1 AND COALESCE(u.es_prueba, 0) = 0
            AND NOT EXISTS (SELECT 1 FROM cargas_saldo_conductor c
                             WHERE c.conductor_id = u.id AND c.tipo = 'regalo_nuevo')
            AND NOT ${cobroComoCliente('u.id')}
            AND EXISTS (SELECT 1 FROM preferencias_servicio p
                         WHERE p.conductor_id = u.id AND p.activa = 1))
       SELECT a.conductor_id AS id
         FROM (SELECT DISTINCT conductor_id FROM (${sqlAptos(undefined, 'pg')})) a
         CROSS JOIN usuarios x ON x.id = a.conductor_id
        ORDER BY x.creado_en LIMIT ${LOTE_REGALOS_ATRASADOS}`,
    )
    .all<{ id: string }>();
  const dados: string[] = [];
  for (const f of results) if ((await regaloAlAprobar(env, db, f.id)) > 0) dados.push(f.id);
  return dados;
}

/**
 * C-BARRA-ACTIVACION, el aviso: cuando una decisión del equipo deja al conductor listo para recibir
 * carreras, le llega UNA vez en la vida «Ya puedes recibir carreras» (y, si no tiene su pago móvil
 * donde rige, que por ahora solo le llegan en efectivo). Una sola escritura: la marca, tomada antes de
 * avisar para que dos decisiones a la vez no lo avisen dos veces. Nunca rompe la decisión que lo llamó.
 */
export async function avisarSiQuedoActivo(env: Env, db: D1Database, id: string): Promise<boolean> {
  // C-PLAZO-HABILITA-SOLO: aquí llegan TODAS las decisiones del equipo sobre sus papeles y su vehículo. Si
  // con esta quedó completo, se le escribe la habilitación (así no sale del reparto al vencer su plazo).
  // Import diferido: arrastra las rutas de servicios y aquí formaría un ciclo al cargar el reloj.
  const { habilitarConPapelesCompletos } = await import('./plazoPapelesHabilita');
  await habilitarConPapelesCompletos(db, id);
  try {
    const ya = await db
      .prepare('SELECT activacion_avisada_en AS en FROM repartidores WHERE usuario_id = ?')
      .bind(id)
      .first<{ en: string | null }>();
    if (!ya) return false;
    if (ya.en) {
      // Ya se le avisó la activación: el regalo, si le toca, igual se le da.
      await regaloAlAprobar(env, db, id);
      return false;
    }
    // C-KYC-SIMPLE: el MISMO veredicto que la luz del panel (la barra, con el saldo incluido).
    let barra = await barraActivacion(db, id, env);
    // C-REGALO-AL-APROBAR: quedó aprobado y su ciudad regala el arranque: se le da ahora, y si solo le
    // faltaba el saldo, con eso queda activo.
    if (await regaloAlAprobar(env, db, id, barra)) barra = await barraActivacion(db, id, env);
    if (!barra.listo) return false;
    const marca = await db
      .prepare(
        "UPDATE repartidores SET activacion_avisada_en = datetime('now') WHERE usuario_id = ? AND activacion_avisada_en IS NULL",
      )
      .bind(id)
      .run();
    if (!Number(marca.meta?.changes ?? 0)) return false;
    const soloEfectivo = barra.pasos.some((p) => p.clave === 'pago_movil' && p.estado !== 'hecho');
    // C-KYC-ACTIVADO (28 nov 2026, Richard): «Tu cuenta fue activada, ya puedes trabajar».
    // C-TIMBRE-BIENVENIDA (18 dic 2026, Richard): «Tu cuenta está lista. Abre Divoox Driver para hacer la
    // prueba de timbre». Solo a quien tiene una app que la sabe hacer (lo dice con su capacidad); a los
    // demás les llega el aviso de siempre. La prueba sale estando conectado.
    const conTimbre = await tieneTarjetaDeTimbre(db, id);
    await notificar(env, db, { id: id, app: 'repartidor' }, (i) => ({
      titulo:
        conTimbre && i === 'en'
          ? 'Your account is ready'
          : conTimbre
            ? 'Tu cuenta está lista'
            : i === 'en'
              ? 'Your account is active'
              : 'Tu cuenta fue activada',
      cuerpo: conTimbre
        ? i === 'en'
          ? `You can start working now. Open Divoox Driver, go online and do the ring test: that is how you know trips reach you.${soloEfectivo ? ' For now you only get cash trips: add your mobile payment account to get more.' : ''}`
          : `Ya puedes trabajar. Abre Divoox Driver, conéctate y haz la prueba de timbre: así sabes que te llegan los viajes.${soloEfectivo ? ' Por ahora solo recibes carreras en efectivo: agrega tu pago móvil para recibir más.' : ''}`
        : soloEfectivo
          ? i === 'en'
            ? 'You can start working now. Open Divoox Driver and swipe to go online. For now you only get cash trips: add your mobile payment account to get more.'
            : 'Ya puedes trabajar. Abre Divoox Driver y desliza para conectarte. Por ahora solo recibes carreras en efectivo: agrega tu pago móvil para recibir más.'
          : i === 'en'
            ? 'You can start working now. Open Divoox Driver and swipe to go online.'
            : 'Ya puedes trabajar. Abre Divoox Driver y desliza para conectarte.',
      datos: { tipo: 'conductor_activado' },
    }));
    await avisarActivadoPorWhatsapp(env, db, id, barra.servicios);
    await correoActivado(env, db, id);
    return true;
  } catch (e) {
    console.error('activación: aviso al conductor', String(e));
    return false;
  }
}

/**
 * C-WHATSAPP-PLANTILLAS-SYNC (29 nov 2026, caso Ruben Mendoza): quien quedó activado mientras la
 * plantilla «tu cuenta fue activada» figuraba como pendiente se quedó sin su WhatsApp (la notificación
 * sí salió). Cada hora, después de leer las plantillas de Meta, se le manda a los activados de los
 * últimos 7 días que no tienen su fila de WhatsApp. Hasta 10 por vuelta; los mismos candados de
 * siempre (consentimiento, país, tope). Solo escribe la fila del mensaje que sale.
 */
export async function activadosSinWhatsapp(env: Env, db: D1Database): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT r.usuario_id AS id FROM repartidores r
        WHERE r.activacion_avisada_en > datetime('now', '-7 days')
          AND NOT EXISTS (SELECT 1 FROM rezagados_mensajes m
                           WHERE m.usuario_id = r.usuario_id AND m.paso = 'activado' AND m.canal = 'whatsapp')
        ORDER BY r.activacion_avisada_en DESC LIMIT 10`,
    )
    .all<{ id: string }>();
  let enviados = 0;
  for (const { id } of results) {
    const barra = await barraActivacion(db, id, env);
    const r = await avisarActivadoPorWhatsapp(env, db, id, barra.servicios);
    if (r.motivo === 'plantilla_no_aprobada' || r.motivo === 'sin_credenciales') break;
    if (r.enviado) enviados++;
  }
  return enviados;
}

/** La hora de cada país para la fecha límite del correo (la del plazo vence a medianoche UTC). */
const ZONA_HORARIA_PAIS = new Map([
  ['VE', 'America/Caracas'],
  ['PE', 'America/Lima'],
  ['CO', 'America/Bogota'],
  ['US', 'America/Detroit'],
]);

/**
 * C-CORREO-YA-PUEDES-TRABAJAR: el correo «¡Ya puedes trabajar!», UNA vez, al quedar activa la cuenta
 * (lo llama `avisarSiQuedoActivo` después de tomar su marca única). Lo aprobado en verde y lo que falta
 * en amarillo con su fecha exacta. Prioridad normal: el aviso en el celular y el WhatsApp ya le llegaron
 * al momento; si el cupo del día va alto, el correo sale al día siguiente. Nunca rompe la activación.
 */
export async function correoActivado(env: Env, db: D1Database, id: string): Promise<boolean> {
  try {
    const u = await db
      .prepare('SELECT nombre, correo, idioma FROM usuarios WHERE id = ?')
      .bind(id)
      .first<{ nombre: string | null; correo: string | null; idioma: string | null }>();
    if (!u?.correo) return false;
    const { fichaKyc } = await import('./kycSimple');
    const f = await fichaKyc(db, id, env);
    const idioma = u.idioma === 'en' ? 'en' : 'es';
    const c = correoYaPuedesTrabajar({
      nombre: u.nombre ?? '',
      idioma,
      documentos: f.documentos,
      venceEn: f.plazo.estado === 'en_plazo' ? f.plazo.venceEn : null,
      zonaHoraria: ZONA_HORARIA_PAIS.get(f.pais) ?? 'America/Caracas',
    });
    const r = await enviarCorreo(env, {
      de: 'avisos',
      para: u.correo,
      asunto: c.asunto,
      texto: c.texto,
      html: c.html,
      idioma,
      prioridad: 'normal',
      tipo: 'ya puedes trabajar',
    });
    return r.ok;
  } catch (e) {
    console.error('activación: correo «ya puedes trabajar»', String(e));
    return false;
  }
}

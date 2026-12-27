import { poderParaComision } from './creditoConductor';
import { esGerenteSql } from './gerentesZona';
import { cuentasQueReciben, esPagoACelular, perfilPasajeros } from '@tumbite/compartido';
import type { Env } from './env';
import {
  sinNadaQueConectar,
  sqlServiciosAbiertosDe,
  sqlServiciosSoloDePrueba,
} from './ciudadSinAbrir';
import { ZONA_CONDUCTOR_SQL, ZONA_REAL_SQL } from './cuentaPais';
import { cuentaCobroVigenteSql } from './internacional/cuentasCobro';
import { MINUTOS_UBICACION_VIGENTE } from './operaciones';
import { empezarPlazo, fotoVehiculoDe, graciaDe } from './plazoPapeles';
import { comisionPrepago, leFaltaSaldo, veredictoTrabajo } from './puedeTrabajar';
import { esCuentaPrueba } from './rutas/cuentaPrueba';
import { estadoVerificacion } from './rutas/verificacionConductor';
import { puertaTelefono } from './telefonoVuelta';
import { regaloConductorPorDar } from './saldoConductores';
import { sqlHayCartaEnZona } from './servicioSinOferta';
import { SERVICIO_PASAJEROS_DE } from './vehiculoQueDaTrabajo';

/**
 * C-QUE-TE-FALTA (23 nov 2026, conductor real de Venezuela con su moto guardada sin placa) — todos los
 * países. «Qué te falta para recibir carreras», calculado UNA sola vez aquí con las mismas reglas que
 * usa el reparto para ofrecer un viaje (la vista `conductores_elegibles`, la ubicación vigente de
 * `candidatosParaOperacion`, el saldo para la comisión y la cuenta de pago a celular de
 * `operaciones.ts`). Lo usan Driver (el bloque de arriba del inicio y el motivo al deslizar) y la
 * ficha del conductor en el panel. La app no lo adivina.
 *
 * Solo LEE (nunca escribe por mirar): una consulta grande con todo lo del conductor, más el saldo y el
 * teléfono donde rigen. Va en orden de importancia: lo primero de la lista es lo que hay que hacer ya.
 */
export type ClaveFalta =
  | 'cara'
  | 'documento'
  | 'identidad'
  | 'telefono'
  | 'sin_vehiculo'
  | 'sin_placa'
  | 'foto_vehiculo'
  | 'vehiculo_rechazado'
  | 'vehiculo_sin_enviar'
  | 'vehiculo_en_revision'
  | 'vehiculo_sin_activar'
  | 'servicio_no_disponible'
  | 'sin_habilitacion'
  | 'sin_servicio_encendido'
  | 'sin_saldo'
  | 'sin_pago_movil'
  | 'pago_movil_en_revision'
  | 'ubicacion_vieja'
  | 'papeles_sin_enviar'
  | 'sin_restaurantes'
  | 'desconectado';

export type Falta = {
  clave: ClaveFalta;
  /** «conductor»: lo hace él (lleva botón). «divoox»: lo hacemos nosotros (sin botón). */
  quien: 'conductor' | 'divoox';
  vehiculoId?: string;
  vehiculoTipo?: string;
  /** El motivo que escribió el equipo (vehículo rechazado). */
  motivo?: string;
  /** C-REGALO-ESPERA: en «sin_saldo», el regalo de arranque que le llega al quedar listo (centavos). */
  regalo?: number;
  moneda?: string;
  /** C-PEDIDO-SE-SUBE: lo que se le pidió de nuevo (la app nueva abre directo esa foto). */
  pedido?: { clave: string; claves: string[] };
  /** C-FOTO-VEHICULO-PARA-EMPEZAR: se le pide con aviso, pero no le impide trabajar (ya trabajaba). */
  noFrena?: boolean;
};

const MOTORIZADOS = new Set(['carro', 'moto', 'scooter']);
const PASAJEROS = new Set(['moto', 'carro']);
/**
 * C-REGISTRO-TODO-EL-PAIS (26 nov 2026; Venezuela y Estados Unidos): lo único que se le dice a quien
 * ESPERA su ciudad. Es lo de su registro (lo que deja su cuenta lista para el día que abramos); lo de
 * recibir carreras hoy (servicio, aprobación, encendido, saldo, pago móvil, ubicación, conectarse) no
 * aplica: en su ciudad todavía no hay viajes, y decírselo lo contradecía.
 */
const FALTAS_EN_ESPERA: ReadonlySet<ClaveFalta> = new Set<ClaveFalta>([
  'cara',
  'documento',
  'identidad',
  'telefono',
  'sin_vehiculo',
  'sin_placa',
  'foto_vehiculo',
  'vehiculo_rechazado',
  'vehiculo_sin_enviar',
  'vehiculo_en_revision',
  'vehiculo_sin_activar',
  'papeles_sin_enviar',
]);

/**
 * C-GERENTE-ZONA (30 nov 2026): lo único que se le pide al Gerente de Zona es su identidad (el celular y
 * la cara aquí; el documento y la aprobación los pone la barra). No recibe viajes por ser gerente.
 */
const FALTAS_GERENTE: ReadonlySet<ClaveFalta> = new Set<ClaveFalta>(['cara', 'telefono']);

/** El orden en que se elige «el» vehículo cuando no tiene uno activo. */
const RANGO_VEHICULO = ['aprobado', 'en_revision', 'registrado', 'rechazado'];

type FilaVehiculo = {
  carroceria: string | null;
  id: string;
  tipo: string;
  placa: string;
  placa_estado: string;
  estado: string;
  motivo: string;
};

export async function queTeFalta(
  db: D1Database,
  id: string,
  env?: Env,
): Promise<{
  recibeViajes: boolean;
  /** C-REGISTRO-TODO-EL-PAIS: su ciudad todavía no abre (sin zona real y con dónde vive). */
  enEspera: boolean;
  /**
   * C-AVISO-SIN-SERVICIO: tiene ciudad, pero todavía no abre, y el equipo no lo ha habilitado para ningún
   * servicio. A él no se le nombra (no es un paso suyo); en la barra del equipo sí va: sin habilitarlo, el día
   * que su ciudad abra no recibiría viajes.
   */
  porHabilitar: boolean;
  faltas: Falta[];
  /** El vehículo que se mira (el activo o el mejor que tenga): lo usa la barra de activación. */
  vehiculo: { id: string; tipo: string; estado: string; activo: boolean } | null;
  /** C-GERENTE-ZONA: tiene el cargo; solo se le pide identidad (celular y cara aquí). */
  gerente: boolean;
  /**
   * C-CARA-PARA-TRABAJAR: está dentro de su plazo y su país NO pide la identidad para empezar: el
   * documento y su aprobación siguen pendientes, pero hoy no lo frenan (la barra no los nombra como
   * lo que le falta para trabajar).
   */
  identidadEnPlazo: boolean;
  /** C-CEDULA-PARA-EMPEZAR: a esta cuenta sí se le pide el documento subido para empezar. */
  documentoExigido: boolean;
}> {
  // La cuenta nueva de un país con plazo nace con él (una sola escritura en su vida, como al leer
  // «Tus papeles»): sin esto, la primera lectura no sabía que la cara era lo que faltaba.
  if (env) await empezarPlazo(env, db, id, 'registro');
  const [g, filas] = await Promise.all([
    graciaDe(db, id),
    db.batch([
      db
        .prepare(
          `SELECT d.conectado, d.vehiculo_activo_id AS activo, z.pais, z.moneda, d.zona_id AS zona,
             (d.ubicacion_en IS NOT NULL AND d.ubicacion_en > datetime('now', '-${MINUTOS_UBICACION_VIGENTE} minutes')) AS ubicacion,
             (SELECT MAX(CASE WHEN e.servicio_id != 'comida' THEN 2 ELSE 1 END) FROM conductores_elegibles e
               WHERE e.conductor_id = d.usuario_id) AS nivel_elegible,
             ${sqlHayCartaEnZona('d.zona_id')} AS restaurantes,
             EXISTS (SELECT 1 FROM kyc k WHERE k.usuario_id = d.usuario_id AND k.selfie IS NOT NULL) AS cara,
             (SELECT k.estado FROM kyc k WHERE k.usuario_id = d.usuario_id) AS identidad,
             EXISTS (SELECT 1 FROM kyc k WHERE k.usuario_id = d.usuario_id AND k.doc_frente IS NOT NULL) AS documento,
             EXISTS (SELECT 1 FROM preferencias_servicio p WHERE p.conductor_id = d.usuario_id AND p.activa = 1) AS encendido,
             EXISTS (SELECT 1 FROM habilitaciones h WHERE h.conductor_id = d.usuario_id AND h.estado = 'aprobada') AS habilitado,
             EXISTS (SELECT 1 FROM servicios_zona sz WHERE sz.zona_id = d.zona_id AND sz.estado = 'disponible') AS abierto,
             (SELECT group_concat(sz.servicio_id) FROM servicios_zona sz
               WHERE sz.zona_id = d.zona_id AND sz.estado = 'disponible') AS abiertos
             FROM repartidores d LEFT JOIN zonas z ON z.id = d.zona_id
            WHERE d.usuario_id = ?`,
        )
        .bind(id),
      db
        .prepare(
          "SELECT id, tipo, placa, placa_estado, estado, motivo, carroceria FROM vehiculos WHERE conductor_id = ? AND estado != 'retirado' ORDER BY creado_en",
        )
        .bind(id),
      db
        .prepare(
          // C-PAGO-MOVIL-VALE-YA: las activas, con la regla única de «vigente» (la pendiente de un
          // reemplazo dice «en revisión», nunca «solo efectivo»).
          `SELECT k.tipo, k.pais, ${cuentaCobroVigenteSql('k')} AS vigente FROM cuentas_cobro k
            WHERE k.usuario_id = ? AND k.activa = 1`,
        )
        .bind(id),
      // C-REGISTRO-TODO-EL-PAIS: ¿espera su ciudad? (sin zona real y con dónde vive). Va por la cuenta,
      // no por la ficha de conductor: recién registrado todavía puede no tenerla.
      db
        .prepare(
          `SELECT ${ZONA_REAL_SQL} IS NULL AND u.lugar_pais IS NOT NULL AS en_espera,
                  ${ZONA_REAL_SQL} IS NOT NULL AS con_ciudad,
                  ${sqlServiciosAbiertosDe(ZONA_CONDUCTOR_SQL)} AS abiertos_hoy,
                  ${sqlServiciosSoloDePrueba(ZONA_CONDUCTOR_SQL)} AS solo_prueba
             FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?`,
        )
        .bind(id),
      // C-GERENTE-ZONA: ¿tiene el cargo activo?
      db.prepare(`SELECT ${esGerenteSql('?')} AS g`).bind(id),
    ]),
  ]);
  // C-SONDEO-LIVIANO: la vista de elegibles se prepara UNA vez (antes iba dos veces en la misma
  // consulta, unos 3,4 ms por lectura en D1). Nivel 1: solo comida; 2: algún otro servicio.
  const leida = filas[0]?.results.at(0) as
    (Record<string, unknown> & { nivel_elegible: number | null }) | undefined;
  const nivel = Number(leida?.nivel_elegible ?? 0);
  const f = (leida && {
    ...leida,
    elegible: nivel >= 1 ? 1 : 0,
    elegible_sin_comida: nivel === 2 ? 1 : 0,
  }) as
    | {
        conectado: number;
        activo: string | null;
        pais: string | null;
        moneda: string | null;
        zona: string | null;
        ubicacion: number;
        elegible: number;
        elegible_sin_comida: number;
        restaurantes: number;
        cara: number;
        identidad: string | null;
        documento: number;
        encendido: number;
        habilitado: number;
        abierto: number;
        abiertos: string | null;
      }
    | undefined;
  const vehiculos = (filas[1]?.results ?? []) as FilaVehiculo[];
  const cuentas = (filas[2]?.results ?? []) as { tipo: string; pais: string; vigente: number }[];
  const faltas: Falta[] = [];
  const poner = (x: Falta) => faltas.push(x);
  const enEspera =
    Number((filas[3]?.results.at(0) as { en_espera: number } | undefined)?.en_espera) === 1;
  // Sin ciudad real (la de fábrica de la ficha), de su ciudad no se dice nada todavía.
  const conCiudad =
    Number((filas[3]?.results.at(0) as { con_ciudad: number } | undefined)?.con_ciudad) === 1;
  // C-AVISO-SIN-SERVICIO: de la misma ciudad que sus tarjetas (la real), no la de la ficha a secas.
  const deSuCiudad = filas[3]?.results.at(0) as
    { abiertos_hoy: string | null; solo_prueba: string | null } | undefined;
  const lista = (x: string | null | undefined) => (x ?? '').split(',').filter(Boolean);
  const abiertosHoy = lista(deSuCiudad?.abiertos_hoy);
  const soloPrueba = lista(deSuCiudad?.solo_prueba);
  const gerente = Number((filas[4]?.results.at(0) as { g: number } | undefined)?.g) === 1;
  // En espera, su país es el de donde vive (el de su fila sería el de la ciudad por defecto).
  const pais = (enEspera ? g.pais : f?.pais) ?? g.pais ?? 'US';
  const perfil = perfilPasajeros(pais);

  // 1. La cara, donde su país la pide para empezar (la tarjeta de la cara).
  if (g.activa && g.politica.paraEmpezar.includes('cara') && !Number(f?.cara))
    poner({ clave: 'cara', quien: 'conductor' });
  // C-CEDULA-PARA-EMPEZAR: la cuenta nueva (plazo desde la fecha de corte) sube su documento.
  if (g.documentoExigido && !Number(f?.documento))
    poner({ clave: 'documento', quien: 'conductor' });
  // C-CARA-PARA-TRABAJAR: donde su país pide la identidad aprobada para empezar (apagado de fábrica en
  // Venezuela). Enviada y sin decidir le toca a Divoox; si no, a él.
  if (g.activa && g.politica.paraEmpezar.includes('identidad') && f?.identidad !== 'aprobado')
    poner({ clave: 'identidad', quien: f?.identidad === 'pendiente' ? 'divoox' : 'conductor' });
  // 2. El celular, donde se exige confirmarlo para conectarse.
  if (env && (await puertaTelefono(env, db, id).catch(() => null))?.obligatorio)
    poner({ clave: 'telefono', quien: 'conductor' });

  // 3. El vehículo: el activo, o el mejor que tenga.
  const activo = vehiculos.find((v) => v.id === f?.activo) ?? null;
  const elegido =
    activo ??
    [...vehiculos].sort(
      (a, b) => RANGO_VEHICULO.indexOf(a.estado) - RANGO_VEHICULO.indexOf(b.estado),
    )[0] ??
    null;
  let enviarDespues: { vehiculoId: string; vehiculoTipo: string } | null = null;
  const enPlazo = (estado: string) =>
    g.activa && estado !== 'rechazado' && estado !== 'suspendido' && estado !== 'retirado';
  if (!elegido) poner({ clave: 'sin_vehiculo', quien: 'conductor' });
  else {
    const de = { vehiculoId: elegido.id, vehiculoTipo: elegido.tipo };
    const editable = elegido.estado === 'registrado' || elegido.estado === 'rechazado';
    const sinPlaca =
      MOTORIZADOS.has(elegido.tipo) &&
      (!elegido.placa || (!perfil.placaNacional && !elegido.placa_estado));
    if (sinPlaca && editable) poner({ clave: 'sin_placa', quien: 'conductor', ...de });
    // C-FOTO-VEHICULO-PARA-EMPEZAR: la foto del frente (la que ve el cliente) no entra en el plazo. A
    // quien ya trabajaba antes del corte no lo frena, pero se le sigue pidiendo (`noFrena`).
    const foto = await fotoVehiculoDe(db, id, g, elegido);
    if (foto.falta)
      poner({
        clave: 'foto_vehiculo',
        quien: 'conductor',
        ...de,
        ...(foto.frena ? {} : { noFrena: true }),
      });
    if (elegido.estado === 'rechazado')
      poner({ clave: 'vehiculo_rechazado', quien: 'conductor', motivo: elegido.motivo, ...de });
    else if (elegido.estado === 'suspendido')
      poner({ clave: 'vehiculo_rechazado', quien: 'divoox', motivo: elegido.motivo, ...de });
    else if (elegido.estado === 'registrado' && !g.activa)
      poner({ clave: 'vehiculo_sin_enviar', quien: 'conductor', ...de });
    // C-PAPEL-DICE-LA-VERDAD: dentro del plazo trabaja con ella, pero nadie la revisa hasta enviarla.
    else if (elegido.estado === 'registrado') enviarDespues = { ...de };
    else if (elegido.estado === 'en_revision' && !g.activa)
      poner({ clave: 'vehiculo_en_revision', quien: 'divoox', ...de });
    // Se puede activar: aprobado, o dentro del plazo (regla de `PUT /conductor/vehiculo-activo`).
    if (!activo && (elegido.estado === 'aprobado' || enPlazo(elegido.estado)))
      poner({ clave: 'vehiculo_sin_activar', quien: 'conductor', ...de });
  }

  // 4. Los servicios de su ciudad, su aprobación y su encendido.
  if (f && !Number(f.abierto) && !Number(f.elegible))
    poner({ clave: 'servicio_no_disponible', quien: 'divoox' });
  else if (f && !Number(f.habilitado) && !g.activa && !Number(f.elegible))
    poner({ clave: 'sin_habilitacion', quien: 'divoox' });
  // Al deslizar «Conectarme» se encienden todos los aprobados: solo falta si ya está conectado.
  if (f && Number(f.conectado) && !Number(f.encendido))
    poner({ clave: 'sin_servicio_encendido', quien: 'conductor' });

  // C-SERVICIO-SIN-OFERTA: solo podría hacer Comida y su zona no tiene restaurantes todavía.
  // C-CIUDAD-SIN-OFERTA (13 dic 2026, fallo real: conductores de una ciudad donde solo está abierta
  // Comida y no hay ningún comercio salían «le falta aprobar un requisito de su servicio · el equipo»)
  // — todos los países. `elegible` exige estar conectado: al desconectado se le pregunta qué recibiría
  // con solo conectarse (la regla única). Si es solo Comida y su ciudad no tiene comercios, lo que lo
  // frena es su ciudad, no un papel suyo ni una aprobación del equipo.
  const sinOfertaAlConectarse =
    Boolean(f) && !Number(f?.elegible) && !Number(f?.restaurantes)
      ? await veredictoTrabajo(db, id).then(
          (v) => v.sinComercios && v.aptos.length > 0 && v.aptos.every((x) => x === 'comida'),
        )
      : false;
  const soloComidaVacia =
    sinOfertaAlConectarse ||
    (Boolean(f) &&
      Number(f?.elegible) === 1 &&
      !Number(f?.elegible_sin_comida) &&
      !Number(f?.restaurantes));
  // C-VEHICULO-QUE-DA-TRABAJO (20 dic 2026, conductor real de Valencia): su ciudad SÍ tiene abierto un
  // servicio de pasajeros y él tiene aprobado un vehículo que lo da (su moto), pero tiene en uso otro
  // que solo sirve para Comida. Lo que le falta es usar ese vehículo, no que el equipo abra su ciudad.
  const abiertos = new Set((f?.abiertos ?? '').split(',').filter(Boolean));
  const queDaTrabajo = soloComidaVacia
    ? vehiculos.find(
        (v) =>
          v.id !== activo?.id &&
          v.estado === 'aprobado' &&
          abiertos.has(SERVICIO_PASAJEROS_DE.get(v.tipo) ?? ''),
      )
    : undefined;
  if (queDaTrabajo)
    poner({
      clave: 'vehiculo_sin_activar',
      quien: 'conductor',
      vehiculoId: queDaTrabajo.id,
      vehiculoTipo: queDaTrabajo.tipo,
    });
  else if (soloComidaVacia) poner({ clave: 'sin_restaurantes', quien: 'divoox' });
  // C-CIUDAD-SIN-ABRIR y C-AVISO-SIN-SERVICIO: si en su ciudad no tiene nada que conectar (el panel de
  // Driver sale sin tarjetas ni barra), para él su ciudad aún no abre: queda en espera, como quien vive
  // donde no hay zona (su cuenta lista, le avisamos). Lo decide su ciudad, le falten papeles o no.
  const nadaCon = (abiertos: string[]) =>
    sinNadaQueConectar({
      abiertos: new Set(abiertos),
      hayCarta: Number(f?.restaurantes) === 1,
      carrocerias: vehiculos.map((v) => v.carroceria),
    });
  // Lo encendido solo para pruebas le cuenta a la cuenta de prueba, y lo dice la misma pieza de las
  // tarjetas (`esCuentaPrueba`). Se pregunta solo si cambiaría la respuesta.
  const ciudadSinAbrir =
    Boolean(f?.zona) &&
    conCiudad &&
    nadaCon(abiertosHoy) &&
    (nadaCon([...abiertosHoy, ...soloPrueba]) || !(await esCuentaPrueba(db, id)));
  const espera = enEspera || ciudadSinAbrir;

  // 5. Lo subido que todavía nadie revisa porque falta enviarlo (C-PAPEL-DICE-LA-VERDAD). Va ANTES del
  // dinero (C-REGALO-ESPERA, 30 nov 2026): Driver muestra una cosa a la vez, y pedir saldo primero
  // escondía lo que de verdad lo frenaba (y el regalo de arranque cubre ese saldo al quedar listo).
  if (enviarDespues)
    poner({ clave: 'vehiculo_sin_enviar', quien: 'conductor', ...(enviarDespues as object) });
  if (g.politica.asistente) {
    const v = await estadoVerificacion(db, id);
    const todas = v.pasos.every((p) => v.fotos.get(p)?.estado === 'vigente');
    if (todas && v.papeles.some((p) => p.estado === 'por_enviar'))
      poner({ clave: 'papeles_sin_enviar', quien: 'conductor' });
  }

  // 6. El dinero: saldo para la comisión y la cuenta donde le pagan los pasajeros a celular.
  if (f?.zona && f.moneda) {
    // C-KYC-UN-SOLO-LUGAR: la misma comisión y la misma comparación que la regla única de «puede trabajar».
    const comision = await comisionPrepago(db, { id: f.zona, pais, moneda: f.moneda });
    if (
      comision > 0 &&
      // C-CREDITO-CONDUCTOR: su saldo, sus ganancias y el crédito de su ciudad.
      leFaltaSaldo((await poderParaComision(db, [id], pais, f.moneda)).get(id) ?? 0, comision)
    ) {
      // C-REGALO-ESPERA: si su ciudad le regala el arranque, se le dice que lo espera.
      const regalo = await regaloConductorPorDar(db, id).catch(() => 0);
      poner({
        clave: 'sin_saldo',
        quien: 'conductor',
        ...(regalo > 0 ? { regalo, moneda: f.moneda } : {}),
      });
    }
  }
  const aCelular = perfil.metodosPago.filter((m) => esPagoACelular(m));
  const llevaPasajeros = vehiculos.some((v) => PASAJEROS.has(v.tipo));
  const recibeACelular = (c: { tipo: string; pais: string }) =>
    c.pais === pais && aCelular.some((m) => cuentasQueReciben(m).includes(c.tipo));
  if (
    aCelular.length &&
    llevaPasajeros &&
    !cuentas.some((c) => Number(c.vigente) === 1 && recibeACelular(c))
  )
    // C-PAGO-MOVIL-VALE-YA: si tiene una cargada que espera su hora (reemplazó una que valía), se dice
    // «en revisión». Una app vieja no conoce esta clave y no la muestra: nunca «solo efectivo».
    poner(
      cuentas.some(recibeACelular)
        ? { clave: 'pago_movil_en_revision', quien: 'divoox' }
        : { clave: 'sin_pago_movil', quien: 'conductor' },
    );

  // 7. Conectado, pero sin ubicación reciente (GPS apagado o sin señal): no le llegan ofertas.
  if (f && Number(f.conectado) && Number(f.elegible) && !Number(f.ubicacion))
    poner({ clave: 'ubicacion_vieja', quien: 'conductor' });
  if (f && !Number(f.conectado) && !faltas.some((x) => x.quien === 'conductor'))
    poner({ clave: 'desconectado', quien: 'conductor' });

  // «Recibe viajes» = la misma regla del reparto (C-EN-LINEA-DE-VERDAD), con la ubicación reciente que
  // el reparto exige para ofrecer (C-BARRA-IGUAL-REPARTO): conectado con la señal de hace horas no recibe.
  return {
    recibeViajes:
      !espera && Boolean(f && Number(f.elegible) && Number(f.ubicacion)) && !soloComidaVacia,
    enEspera: espera,
    // Aparte de las faltas: con todo cerrado en su ciudad, ahí solo sale «servicio no disponible».
    porHabilitar: ciudadSinAbrir && !gerente && !Number(f?.habilitado) && !g.activa,
    // C-GERENTE-ZONA: al Gerente de Zona solo se le pide identidad (nunca vehículo, papeles ni saldo).
    faltas: gerente
      ? faltas.filter((x) => FALTAS_GERENTE.has(x.clave))
      : espera
        ? faltas.filter((x) => FALTAS_EN_ESPERA.has(x.clave))
        : faltas,
    gerente,
    identidadEnPlazo: g.activa && !g.politica.paraEmpezar.includes('identidad'),
    documentoExigido: g.documentoExigido,
    vehiculo: elegido
      ? { id: elegido.id, tipo: elegido.tipo, estado: elegido.estado, activo: elegido === activo }
      : null,
  };
}

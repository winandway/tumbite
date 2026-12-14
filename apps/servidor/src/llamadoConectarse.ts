import { TOPE_AVISOS_GENERALES_DIA, distanciaKm } from '@tumbite/compartido';
import { z } from 'zod';
import { sqlAptos } from './aprobadosNoElegibles';
import { CREADO_POR_LLAMADO, conCelularDriver, encolarAviso } from './avisosGenerales';
import { avisarPorWhatsapp, primerNombre } from './avisosWhatsapp';
import { gerenteDeLaZona } from './ciudadDeSuGerente';
import { sqlNoConectadoReal } from './conectadosReales';
import { zonaRealSql } from './cuentaPais';
import { nuevoId } from './cripto';
import type { Env } from './env';
import { SQL_PUNTOS_ESPERA_MONTO } from './esperaPuntos';
import { comisionConductor } from './finanzas/conductor';
import { SQL_TARIFA_SERVICIO } from './finanzas/quienPaga';
import { notificar } from './notificaciones';
import { AVISO } from './whatsappPlantillasAvisos';

/**
 * C-LLAMADO-AUTOMATICO (14 dic 2026, Richard por Gerencia: «debería de haber un cerebro que piense a
 * dónde enviar cuando hay muchas cancelaciones o cuando hay mucha gente pidiendo, pero no hay motos
 * conectadas») — todos los países, cada ciudad con su interruptor en el superadmin. Nació de Guayana:
 * 21 pedidos en un día, 14 sin conductor (11 de 15 de carro) con seis conductores conectados, y el aviso
 * a los desconectados lo tuvo que mandar Gerencia a mano. Mejora el llamado a conectarse del 30 nov
 * (0.5b-2), que solo saltaba con la ciudad «en rojo» frente a los libres y no miraba lo que ya se había
 * perdido.
 *
 * - Disparo (por ciudad y servicio): `sinConductorMinimo` pedidos sin conductor en `minutosVentana`
 *   (los que siguen buscando hace más de un minuto y los que terminaron sin conductor), o un pedido
 *   buscando hace más de `minutosBuscando` (si sigue buscando, nadie lo aceptó). Una ciudad y servicio
 *   no se vuelve a disparar antes de `MINUTOS_ENTRE_DISPAROS`.
 * - A quién: conductores APROBADOS de ese servicio (la MISMA vista del reparto, sin «conectado»; deja
 *   fuera bloqueados y papeles vencidos), desconectados, que no están en pausa, con saldo para la
 *   comisión donde rige el prepago (la MISMA regla del despacho), de esa ciudad, nunca cuentas de prueba
 *   ni del equipo. Primero los más cerca de los pedidos según su última ubicación de las últimas
 *   `horasUbicacion` horas; los que no tienen, después (son de la ciudad). Como mucho `maxPorDisparo`.
 * - Para no molestar: uno cada `horasEntre` horas y `porPersonaDia` al día por conductor, y nunca a quien
 *   ya llegó al tope de avisos generales de 24 horas (este llamado no es urgente: no lo salta). Nunca
 *   entre `horaHasta` y `horaDesde`, hora de la ciudad, salvo las ciudades de `zonasMadrugada`. Quien no
 *   los quiere los apaga en su perfil de Driver (`llamados_bajas`).
 * - El aviso dice la verdad, con números de la base: «Hay 3 clientes pidiendo carro cerca de ti en San
 *   Félix», solo «cerca de ti» si su última ubicación está a `KM_CERCA` de un pedido, y si ya nadie está
 *   buscando, cuántos se quedaron sin conductor. Al tocarlo, Driver abre el inicio con «Desliza para
 *   conectarte».
 * - El Gerente de Zona lo sabe en su celular y en su panel: «Faltan carros en San Félix: 3 pedidos sin
 *   conductor; llamamos a 18 conductores».
 * - Se mide: llamados, cuántos se conectaron dentro de `MINUTOS_CUENTA_CONEXION` y cuántos pedidos se
 *   salvaron (los que estaban buscando en el disparo y los tomó un conductor llamado en ese disparo).
 * Mirar no escribe: una vuelta sin disparo solo lee.
 */

export const CLAVE_AJUSTES_LLAMADO = 'llamado_conectarse';
/** C-LLAMADO-AUTOMATICO: se cuenta como respuesta si se conectó dentro de los 15 minutos. */
export const MINUTOS_CUENTA_CONEXION = 15;
/** Una misma ciudad y servicio no se vuelve a disparar antes de esto. */
export const MINUTOS_ENTRE_DISPAROS = 15;
/** «Cerca de ti» solo si su última ubicación está a esto de un pedido. */
export const KM_CERCA = 10;
/** Un pedido que sigue buscando cuenta como «sin conductor» desde este segundo. */
export const SEGUNDOS_CUENTA_SIN_CONDUCTOR = 60;
/** Mientras dura el llamado, Camila se lo dice al pasajero (C-ASISTENTE-BUSQUEDA). */
export const MINUTOS_LLAMADO_EN_CURSO = 15;
/** Servicios cuyo pedido espera a un conductor libre en la calle. */
export const SERVICIOS_LLAMADO = ['moto', 'carro', 'envios'] as const;

export const esquemaAjustesLlamado = z.object({
  /** Versión de los ajustes: los guardados antes del 14 dic se pasan a los nuevos números. */
  version: z.literal(2),
  encendido: z.boolean(),
  sinConductorMinimo: z.number().int().min(1).max(50),
  minutosVentana: z.number().int().min(5).max(120),
  minutosBuscando: z.number().int().min(1).max(30),
  maxPorDisparo: z.number().int().min(1).max(100),
  porPersonaDia: z.number().int().min(0).max(10),
  horasEntre: z.number().int().min(1).max(24),
  horaDesde: z.number().int().min(0).max(23),
  horaHasta: z.number().int().min(1).max(24),
  horasUbicacion: z.number().int().min(1).max(168),
  /** Ciudades donde NO se llama. */
  zonasApagadas: z.array(z.string().min(1).max(64)).max(300),
  /** Ciudades que sí llaman de madrugada (fuera del horario). */
  zonasMadrugada: z.array(z.string().min(1).max(64)).max(300),
});
export type AjustesLlamado = z.infer<typeof esquemaAjustesLlamado>;

/** Los números de la orden de Richard (14 dic 2026). */
export const AJUSTES_LLAMADO_DE_FABRICA: AjustesLlamado = {
  version: 2,
  encendido: true,
  sinConductorMinimo: 2,
  minutosVentana: 20,
  minutosBuscando: 4,
  maxPorDisparo: 30,
  porPersonaDia: 3,
  horasEntre: 2,
  horaDesde: 6,
  horaHasta: 23,
  horasUbicacion: 48,
  zonasApagadas: [],
  zonasMadrugada: [],
};

/** Lo guardado: si es de antes (versión 1), los números nuevos con su interruptor y sus ciudades. */
export function ajustesDeLoGuardado(crudo: unknown): AjustesLlamado {
  const r = esquemaAjustesLlamado.safeParse(crudo);
  if (r.success) return r.data;
  const viejo = z
    .object({ encendido: z.boolean(), zonasApagadas: z.array(z.string().min(1).max(64)).max(300) })
    .safeParse(crudo);
  return viejo.success
    ? {
        ...AJUSTES_LLAMADO_DE_FABRICA,
        encendido: viejo.data.encendido,
        zonasApagadas: viejo.data.zonasApagadas,
      }
    : AJUSTES_LLAMADO_DE_FABRICA;
}

export async function leerAjustesLlamado(db: D1Database): Promise<AjustesLlamado> {
  const f = await db
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_AJUSTES_LLAMADO)
    .first<{ valor: string }>();
  if (!f) return AJUSTES_LLAMADO_DE_FABRICA;
  try {
    return ajustesDeLoGuardado(JSON.parse(f.valor));
  } catch (e) {
    console.error('llamado: ajustes ilegibles, van los de fábrica', String(e));
    return AJUSTES_LLAMADO_DE_FABRICA;
  }
}

export async function guardarAjustesLlamado(db: D1Database, a: AjustesLlamado) {
  await db
    .prepare(
      `INSERT INTO config (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
    )
    .bind(CLAVE_AJUSTES_LLAMADO, JSON.stringify(esquemaAjustesLlamado.parse(a)))
    .run();
}

/** La hora de la ciudad (0 a 23). */
export function horaDeCiudad(zonaHoraria: string, ahora = new Date()) {
  try {
    return (
      Number(
        new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: false, timeZone: zonaHoraria })
          .format(ahora)
          .replace(/\D/g, ''),
      ) % 24
    );
  } catch {
    return ahora.getUTCHours();
  }
}

/** ¿Se puede llamar a esta hora en esta ciudad? De madrugada, solo si la ciudad lo activó. */
export function puedeLlamarALaHora(a: AjustesLlamado, zonaId: string, hora: number) {
  if (a.zonasMadrugada.includes(zonaId)) return true;
  return a.horaDesde < a.horaHasta
    ? hora >= a.horaDesde && hora < a.horaHasta
    : hora >= a.horaDesde || hora < a.horaHasta;
}

export type Medida = {
  /** Pedidos que siguen buscando (de cualquier edad). */
  buscando: number;
  /** Los que siguen buscando hace más de un minuto más los que terminaron sin conductor en la ventana. */
  sinConductor: number;
  /** Alguno lleva buscando más de `minutosBuscando`. */
  largo: boolean;
};

/** El disparo: muchos sin conductor en la ventana, o uno que ya lleva demasiado buscando. */
export const debeDisparar = (a: AjustesLlamado, m: Medida) =>
  m.sinConductor >= a.sinConductorMinimo || m.largo;

type Servicio = (typeof SERVICIOS_LLAMADO)[number] | string;
const NOMBRE_ES = new Map<string, [uno: string, varios: string]>([
  ['carro', ['carro', 'carros']],
  ['moto', ['moto', 'motos']],
  ['envios', ['envío', 'envíos']],
]);
const NOMBRE_EN = new Map<string, string>([
  ['carro', 'a car'],
  ['moto', 'a motorcycle'],
  ['envios', 'a delivery'],
]);
const CONDUCTORES_EN = new Map<string, string>([
  ['carro', 'car drivers'],
  ['moto', 'motorcycle drivers'],
  ['envios', 'delivery drivers'],
]);

/**
 * El aviso al conductor, con números reales. `buscando` > 0: gente pidiendo AHORA; si no, cuántos se
 * quedaron sin conductor en la ventana. «Cerca de ti» solo si es verdad.
 */
export function textoLlamado(
  idioma: 'es' | 'en',
  p: {
    servicio: Servicio;
    zona: string;
    buscando: number;
    sinConductor: number;
    minutos: number;
    cerca: boolean;
  },
): { titulo: string; cuerpo: string } {
  if (idioma === 'en') {
    const que = NOMBRE_EN.get(p.servicio) ?? 'a ride';
    const donde = p.cerca ? `near you in ${p.zona}` : `in ${p.zona}`;
    return {
      titulo: `You’re needed in ${p.zona}`,
      cuerpo:
        p.buscando > 0
          ? `${p.buscando === 1 ? '1 customer is' : `${p.buscando} customers are`} requesting ${que} ${donde}. Go online now.`
          : `In the last ${p.minutos} minutes, ${p.sinConductor === 1 ? '1 customer' : `${p.sinConductor} customers`} requested ${que} ${donde} and couldn’t find a driver. Go online now.`,
    };
  }
  const [uno] = NOMBRE_ES.get(p.servicio) ?? ['viaje', 'viajes'];
  const donde = p.cerca ? `cerca de ti en ${p.zona}` : `en ${p.zona}`;
  return {
    titulo: `Te necesitan en ${p.zona}`,
    cuerpo:
      p.buscando > 0
        ? `Hay ${p.buscando === 1 ? '1 cliente' : `${p.buscando} clientes`} pidiendo ${uno} ${donde}. Conéctate ahora.`
        : `En los últimos ${p.minutos} minutos, ${p.sinConductor === 1 ? '1 cliente pidió' : `${p.sinConductor} clientes pidieron`} ${uno} ${donde} y no encontraron conductor. Conéctate ahora.`,
  };
}

/** El aviso al Gerente de Zona (celular y panel). */
export function textoGerente(
  idioma: 'es' | 'en',
  p: { servicio: Servicio; zona: string; sinConductor: number; llamados: number },
): { titulo: string; cuerpo: string } {
  if (idioma === 'en') {
    const quienes = CONDUCTORES_EN.get(p.servicio) ?? 'drivers';
    const pedidos = p.sinConductor === 1 ? '1 request' : `${p.sinConductor} requests`;
    const llamados =
      p.llamados === 0
        ? 'there are no approved offline drivers to call right now'
        : `we called ${p.llamados === 1 ? '1 driver' : `${p.llamados} drivers`}`;
    return {
      titulo: `More ${quienes} needed in ${p.zona}`,
      cuerpo: `More ${quienes} needed in ${p.zona}: ${pedidos} without a driver; ${llamados}.`,
    };
  }
  const [, varios] = NOMBRE_ES.get(p.servicio) ?? ['viaje', 'conductores'];
  const que = p.servicio === 'envios' ? 'conductores para envíos' : varios;
  const pedidos = p.sinConductor === 1 ? '1 pedido' : `${p.sinConductor} pedidos`;
  const llamados =
    p.llamados === 0
      ? 'no hay conductores aprobados desconectados para llamar ahora'
      : `llamamos a ${p.llamados === 1 ? '1 conductor' : `${p.llamados} conductores`}`;
  return {
    titulo: `Faltan ${que} en ${p.zona}`,
    cuerpo: `Faltan ${que} en ${p.zona}: ${pedidos} sin conductor; ${llamados}.`,
  };
}

type Pedido = {
  id: string;
  zona_id: string;
  servicio_id: string;
  estado: string;
  segundos: number;
  lat: number | null;
  lng: number | null;
  total: number | null;
  tarifa_servicio: number | null;
  puntos_monto: number | null;
  moneda: string | null;
  pais: string | null;
};

const SERVICIOS_SQL = SERVICIOS_LLAMADO.map((s) => `'${s}'`).join(', ');

/**
 * Los pedidos que cuentan: los que siguen buscando (índice de la búsqueda) y los que terminaron sin
 * conductor en la ventana después de buscar al menos un minuto (índice parcial de los recientes).
 */
async function pedidosSinConductor(db: D1Database, a: AjustesLlamado): Promise<Pedido[]> {
  const columnas = `o.id, o.zona_id, o.servicio_id, o.estado_general AS estado,
              CAST((julianday('now') - julianday(o.creado_en)) * 86400 AS INTEGER) AS segundos,
              v.origen_lat AS lat, v.origen_lng AS lng, q.total, q.moneda, z.pais,
              ${SQL_TARIFA_SERVICIO} AS tarifa_servicio, ${SQL_PUNTOS_ESPERA_MONTO} AS puntos_monto
         FROM operaciones o
         LEFT JOIN viajes v ON v.operacion_id = o.id
         LEFT JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
         LEFT JOIN zonas z ON z.id = o.zona_id`;
  // Dos lecturas, cada una por su índice parcial: los que buscan y los que terminaron sin conductor.
  const [buscando, terminados] = await Promise.all([
    db
      .prepare(
        `SELECT ${columnas}
          WHERE o.estado_general = 'buscando' AND o.servicio_id IN (${SERVICIOS_SQL})
          LIMIT 300`,
      )
      .all<Pedido>(),
    db
      .prepare(
        `SELECT ${columnas}
          WHERE o.conductor_id IS NULL AND o.estado_general IN ('sin_conductor', 'cancelada')
            AND o.actualizado_en > datetime('now', ?1) AND o.servicio_id IN (${SERVICIOS_SQL})
            AND (julianday(o.actualizado_en) - julianday(o.creado_en)) * 86400 >= ?2
          LIMIT 300`,
      )
      .bind(`-${a.minutosVentana} minutes`, SEGUNDOS_CUENTA_SIN_CONDUCTOR)
      .all<Pedido>(),
  ]);
  return [...buscando.results, ...terminados.results];
}

export function medir(a: AjustesLlamado, pedidos: readonly Pedido[]): Medida {
  let buscando = 0;
  let sinConductor = 0;
  let largo = false;
  for (const p of pedidos) {
    if (p.estado === 'buscando') {
      buscando++;
      if (p.segundos >= SEGUNDOS_CUENTA_SIN_CONDUCTOR) sinConductor++;
      if (p.segundos >= a.minutosBuscando * 60) largo = true;
    } else sinConductor++;
  }
  return { buscando, sinConductor, largo };
}

type Candidato = {
  conductor_id: string;
  nombre: string;
  lat: number | null;
  lng: number | null;
  ubicacion_reciente: number;
};

/**
 * Los que se pueden llamar en esta ciudad y servicio, con sus topes (una lectura acotada). Los que no
 * tienen saldo para la comisión se quitan después, con la MISMA regla del despacho.
 */
async function candidatos(
  db: D1Database,
  a: AjustesLlamado,
  zonaId: string,
  servicioId: string,
): Promise<Candidato[]> {
  const { CUENTA_REAL } = await import('./sinConductoresCerca');
  const { results } = await db
    .prepare(
      `WITH de_la_zona(id) AS MATERIALIZED (
         SELECT usuario_id FROM repartidores WHERE zona_id = ?1
         UNION SELECT id FROM usuarios WHERE rol = 'repartidor' AND zona_id = ?1)
       SELECT DISTINCT a.conductor_id, u.nombre, d.lat, d.lng,
              (d.ubicacion_en IS NOT NULL AND d.ubicacion_en > datetime('now', ?3)) AS ubicacion_reciente
         FROM (${sqlAptos(undefined, 'de_la_zona')}) a
         JOIN repartidores d ON d.usuario_id = a.conductor_id
         JOIN usuarios u ON u.id = a.conductor_id
        WHERE a.servicio_id = ?2 AND ${zonaRealSql('d', 'u')} = ?1
          AND ${sqlNoConectadoReal('d')} AND d.pausado = 0
          AND ${CUENTA_REAL('u')}
          AND NOT EXISTS (SELECT 1 FROM llamados_bajas b WHERE b.usuario_id = a.conductor_id)
          AND NOT EXISTS (SELECT 1 FROM llamados_conectarse l WHERE l.conductor_id = a.conductor_id
                AND l.creado_en > datetime('now', ?4))
          AND (SELECT COUNT(*) FROM llamados_conectarse l WHERE l.conductor_id = a.conductor_id
                AND l.creado_en > datetime('now', '-24 hours')) < ?5
          AND (SELECT COUNT(*) FROM avisos_generales_destinos g WHERE g.usuario_id = a.conductor_id
                AND g.estado = 'enviado' AND g.enviado_en > datetime('now', '-24 hours')) < ?6
        LIMIT 400`,
    )
    .bind(
      zonaId,
      servicioId,
      `-${a.horasUbicacion} hours`,
      `-${a.horasEntre} hours`,
      a.porPersonaDia,
      TOPE_AVISOS_GENERALES_DIA,
    )
    .all<Candidato>();
  return results;
}

/** La comisión más chica que el despacho le pediría por uno de estos pedidos (0 si no rige). */
async function comisionMinima(db: D1Database, pedidos: readonly Pedido[]): Promise<number> {
  const { SERVICIO_FINANCIERO } = await import('./operaciones');
  let min: number | null = null;
  for (const p of pedidos.filter((x) => x.total != null && x.moneda && x.pais).slice(0, 5)) {
    const c = await comisionConductor(db, {
      servicio: SERVICIO_FINANCIERO.get(p.servicio_id) ?? 'ride',
      pais: p.pais ?? '',
      ciudad: p.zona_id,
      moneda: p.moneda ?? '',
      valor: Number(p.total) - Number(p.tarifa_servicio ?? 0),
    }).catch((e: unknown) => {
      console.error('llamado: comisión', String(e));
      return null;
    });
    const n = Math.max(0, Number(c?.monto ?? 0) - Number(p.puntos_monto ?? 0));
    min = min == null ? n : Math.min(min, n);
  }
  return min ?? 0;
}

/** Ordena por cercanía al pedido más cercano (los sin ubicación reciente, al final). */
export function ordenarPorCercania<
  T extends { id: string; lat: number | null; lng: number | null; reciente: boolean },
>(
  lista: readonly T[],
  puntos: readonly { lat: number; lng: number }[],
): (T & { km: number | null })[] {
  return lista
    .map((c) => {
      const km =
        c.reciente && c.lat != null && c.lng != null && puntos.length
          ? Math.min(
              ...puntos.map((p) => distanciaKm({ lat: Number(c.lat), lng: Number(c.lng) }, p)),
            )
          : null;
      return { ...c, km };
    })
    .sort((a, b) =>
      a.km == null && b.km == null
        ? a.id.localeCompare(b.id)
        : a.km == null
          ? 1
          : b.km == null
            ? -1
            : a.km - b.km || a.id.localeCompare(b.id),
    );
}

export type Disparo = {
  id: string;
  zonaId: string;
  servicioId: string;
  sinConductor: number;
  buscando: number;
  llamados: number;
};

/** Una vuelta del reloj: el llamado automático en cada ciudad y servicio que lo necesita. */
export async function vueltaLlamadoConectarse(
  env: Env | undefined,
  db: D1Database,
  ahora = new Date(),
): Promise<{ llamados: number; disparos: Disparo[] }> {
  const a = await leerAjustesLlamado(db);
  const r = { llamados: 0, disparos: [] as Disparo[] };
  if (!a.encendido || a.porPersonaDia === 0) return r;
  const pedidos = await pedidosSinConductor(db, a);
  if (!pedidos.length) return r;
  const grupos = new Map<string, Pedido[]>();
  for (const p of pedidos) {
    const k = `${p.zona_id}\u0000${p.servicio_id}`;
    grupos.set(k, [...(grupos.get(k) ?? []), p]);
  }
  for (const lista of grupos.values()) {
    const { zona_id: zonaId, servicio_id: servicioId } = lista[0] ?? {
      zona_id: '',
      servicio_id: '',
    };
    if (!zonaId || a.zonasApagadas.includes(zonaId)) continue;
    const m = medir(a, lista);
    if (!debeDisparar(a, m)) continue;
    const zona = await db
      .prepare('SELECT nombre, zona_horaria FROM zonas WHERE id = ?')
      .bind(zonaId)
      .first<{ nombre: string; zona_horaria: string | null }>();
    if (!zona) continue;
    if (!puedeLlamarALaHora(a, zonaId, horaDeCiudad(zona.zona_horaria ?? 'UTC', ahora))) continue;
    const reciente = await db
      .prepare(
        `SELECT 1 AS si FROM llamados_disparos WHERE zona_id = ? AND servicio_id = ?
            AND creado_en > datetime('now', ?) LIMIT 1`,
      )
      .bind(zonaId, servicioId, `-${MINUTOS_ENTRE_DISPAROS} minutes`)
      .first();
    if (reciente) continue;
    // Quiénes: cerca primero; los que no tienen saldo para la comisión, fuera.
    const todos = await candidatos(db, a, zonaId, servicioId);
    const comision = todos.length ? await comisionMinima(db, lista) : 0;
    const pais = lista.find((p) => p.pais)?.pais;
    const moneda = lista.find((p) => p.moneda)?.moneda;
    const { sinSaldoPara } = await import('./operaciones');
    const sinSaldo =
      comision > 0 && pais && moneda && todos.length
        ? await sinSaldoPara(
            db,
            todos.map((c) => c.conductor_id),
            pais,
            moneda,
            comision,
          )
        : new Set<string>();
    const puntos = lista
      .filter((p) => p.lat != null && p.lng != null)
      .map((p) => ({ lat: Number(p.lat), lng: Number(p.lng) }));
    const elegidos = ordenarPorCercania(
      todos
        .filter((c) => !sinSaldo.has(c.conductor_id))
        .map((c) => ({
          id: c.conductor_id,
          nombre: c.nombre,
          lat: c.lat,
          lng: c.lng,
          reciente: Number(c.ubicacion_reciente) === 1,
        })),
      puntos,
    ).slice(0, a.maxPorDisparo);
    const disparo: Disparo = {
      id: nuevoId(),
      zonaId,
      servicioId,
      sinConductor: m.sinConductor,
      buscando: m.buscando,
      llamados: elegidos.length,
    };
    const buscandoIds = lista.filter((p) => p.estado === 'buscando').map((p) => p.id);
    // C-LLAMADO-AUTOMATICO + C-AVISOS-ESCALONADOS: nada sale de golpe. Cada llamado entra a la cola de
    // los avisos generales (un aviso para los que están cerca y otro para el resto de la ciudad, cada
    // uno con su texto verdadero) y el reloj lo reparte por tandas, junto con los demás avisos.
    const textos = (cerca: boolean) => {
      const t = (i: 'es' | 'en') =>
        textoLlamado(i, {
          servicio: servicioId,
          zona: zona.nombre,
          buscando: m.buscando,
          sinConductor: m.sinConductor,
          minutos: a.minutosVentana,
          cerca,
        });
      const es = t('es');
      const en = t('en');
      return { tituloEs: es.titulo, cuerpoEs: es.cuerpo, tituloEn: en.titulo, cuerpoEn: en.cuerpo };
    };
    const esCerca = (c: (typeof elegidos)[number]) => c.km != null && c.km <= KM_CERCA;
    const colas = [true, false]
      .map((cerca) => ({
        cerca,
        ids: elegidos.filter((c) => esCerca(c) === cerca).map((c) => c.id),
      }))
      .filter((g) => g.ids.length);
    await db.batch([
      db
        .prepare(
          `INSERT INTO llamados_disparos (id, zona_id, servicio_id, sin_conductor, buscando, llamados, pedidos_json)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          disparo.id,
          zonaId,
          servicioId,
          m.sinConductor,
          m.buscando,
          elegidos.length,
          JSON.stringify(buscandoIds),
        ),
      ...elegidos.map((c) =>
        db
          .prepare(
            'INSERT INTO llamados_conectarse (id, conductor_id, zona_id, servicio_id, disparo_id) VALUES (?, ?, ?, ?, ?)',
          )
          .bind(nuevoId(), c.id, zonaId, servicioId, disparo.id),
      ),
      ...colas.flatMap((g) =>
        encolarAviso(db, {
          id: nuevoId(),
          clave: `llamado:${disparo.id}:${g.cerca ? 'cerca' : 'ciudad'}`,
          textos: textos(g.cerca),
          boton: 'inicio',
          pais: pais ?? '',
          zonaId,
          creadoPor: CREADO_POR_LLAMADO,
          ids: g.ids,
        }),
      ),
    ]);
    r.disparos.push(disparo);
    r.llamados += elegidos.length;
    if (!env) continue;
    // Quien no tiene Driver con avisos en ningún teléfono solo lo vería en su bandeja: a ese, por
    // WhatsApp (pocos, y su WhatsApp no abre la app por sí solo).
    const conCelular = await conCelularDriver(
      db,
      elegidos.map((c) => c.id),
    );
    for (const c of elegidos.filter((x) => !conCelular.has(x.id)))
      await avisarPorWhatsapp(env, db, {
        usuarioId: c.id,
        aviso: AVISO.llamadoConectarse,
        evento: `llamado:${disparo.id}:${c.id}`,
        zonaId,
        valores: () => [primerNombre(c.nombre), zona.nombre],
      }).catch((e: unknown) => console.error('llamado: WhatsApp', String(e)));
    // El Gerente de Zona lo sabe en su celular (y en su panel, que lee `llamados_disparos`).
    const gerente = await gerenteDeLaZona(db, zonaId).catch(() => null);
    if (gerente)
      await notificar(env, db, { id: gerente.usuarioId, app: 'repartidor' }, (i) => ({
        ...textoGerente(i === 'en' ? 'en' : 'es', {
          servicio: servicioId,
          zona: zona.nombre,
          sinConductor: m.sinConductor,
          llamados: elegidos.length,
        }),
        datos: { tipo: 'gerente_llamado', ruta: '/panel' },
      })).catch((e: unknown) => console.error('llamado: aviso al Gerente', String(e)));
  }
  return r;
}

/** Al conectarse: si lo llamamos en los últimos 15 minutos, ese llamado cuenta como respondido. */
export async function anotarConexionPorLlamado(db: D1Database, conductorId: string) {
  await db
    .prepare(
      `UPDATE llamados_conectarse SET conectado_en = datetime('now')
        WHERE id = (SELECT id FROM llamados_conectarse WHERE conductor_id = ?1 AND conectado_en IS NULL
                     AND creado_en > datetime('now', ?2) ORDER BY creado_en DESC LIMIT 1)`,
    )
    .bind(conductorId, `-${MINUTOS_CUENTA_CONEXION} minutes`)
    .run();
}

/** Los pedidos salvados: buscaban en el disparo y los tomó un conductor llamado en ese disparo. */
const SQL_SALVADOS = `(SELECT COUNT(*) FROM json_each(d.pedidos_json) p
   JOIN operaciones o ON o.id = p.value
   WHERE o.conductor_id IS NOT NULL AND EXISTS (SELECT 1 FROM llamados_conectarse l
     WHERE l.disparo_id = d.id AND l.conductor_id = o.conductor_id))`;

/** Lo que ve el equipo: llamados, conectados dentro de 15 minutos y pedidos salvados. */
export async function resumenLlamados(db: D1Database) {
  const l = await db
    .prepare(
      `SELECT SUM(creado_en >= date('now')) AS hoy,
              SUM(creado_en >= date('now') AND conectado_en IS NOT NULL) AS hoy_conectados,
              COUNT(*) AS semana, SUM(conectado_en IS NOT NULL) AS semana_conectados
         FROM llamados_conectarse WHERE creado_en > datetime('now', '-7 days')`,
    )
    .first<{ hoy: number; hoy_conectados: number; semana: number; semana_conectados: number }>();
  const d = await db
    .prepare(
      `SELECT SUM(d.creado_en >= date('now')) AS disparos_hoy, COUNT(*) AS disparos_semana,
              SUM(CASE WHEN d.creado_en >= date('now') THEN ${SQL_SALVADOS} ELSE 0 END) AS salvados_hoy,
              SUM(${SQL_SALVADOS}) AS salvados_semana
         FROM llamados_disparos d WHERE d.creado_en > datetime('now', '-7 days')`,
    )
    .first<{
      disparos_hoy: number;
      disparos_semana: number;
      salvados_hoy: number;
      salvados_semana: number;
    }>();
  const n = (x: unknown) => Number(x ?? 0);
  return {
    hoy: n(l?.hoy),
    hoyConectados: n(l?.hoy_conectados),
    semana: n(l?.semana),
    semanaConectados: n(l?.semana_conectados),
    disparosHoy: n(d?.disparos_hoy),
    disparosSemana: n(d?.disparos_semana),
    salvadosHoy: n(d?.salvados_hoy),
    salvadosSemana: n(d?.salvados_semana),
  };
}

export type DisparoDeZona = {
  id: string;
  servicio: string;
  creadoEn: string;
  sinConductor: number;
  llamados: number;
  conectados: number;
  salvados: number;
};

/** Los disparos de una ciudad en las últimas 24 horas (panel del Gerente de Zona y superadmin). */
export async function disparosDeZona(db: D1Database, zonaId: string): Promise<DisparoDeZona[]> {
  const { results } = await db
    .prepare(
      `SELECT d.id, d.servicio_id, d.creado_en, d.sin_conductor, d.llamados,
              (SELECT COUNT(*) FROM llamados_conectarse l WHERE l.disparo_id = d.id
                  AND l.conectado_en IS NOT NULL) AS conectados,
              ${SQL_SALVADOS} AS salvados
         FROM llamados_disparos d
        WHERE d.zona_id = ? AND d.creado_en > datetime('now', '-24 hours')
        ORDER BY d.creado_en DESC LIMIT 20`,
    )
    .bind(zonaId)
    .all<{
      id: string;
      servicio_id: string;
      creado_en: string;
      sin_conductor: number;
      llamados: number;
      conectados: number;
      salvados: number;
    }>();
  return results.map((f) => ({
    id: f.id,
    servicio: f.servicio_id,
    creadoEn: f.creado_en,
    sinConductor: Number(f.sin_conductor),
    llamados: Number(f.llamados),
    conectados: Number(f.conectados),
    salvados: Number(f.salvados),
  }));
}

/** Las ciudades abiertas, con sus disparos y llamados de 24 horas (los interruptores del superadmin). */
export async function zonasDelLlamado(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT z.id, z.nombre, z.pais,
              (SELECT COUNT(*) FROM llamados_disparos d WHERE d.zona_id = z.id
                  AND d.creado_en > datetime('now', '-24 hours')) AS disparos,
              (SELECT COALESCE(SUM(d.llamados), 0) FROM llamados_disparos d WHERE d.zona_id = z.id
                  AND d.creado_en > datetime('now', '-24 hours')) AS llamados
         FROM zonas z WHERE z.activa = 1 ORDER BY z.pais, z.nombre LIMIT 300`,
    )
    .all<{ id: string; nombre: string; pais: string; disparos: number; llamados: number }>();
  return results.map((z) => ({
    id: z.id,
    nombre: z.nombre,
    pais: z.pais,
    disparos: Number(z.disparos),
    llamados: Number(z.llamados),
  }));
}

/** C-ASISTENTE-BUSQUEDA: ¿hay un llamado en curso (con alguien llamado) para esta ciudad y servicio? */
export async function llamadoEnCurso(db: D1Database, zonaId: string, servicioId: string) {
  const f = await db
    .prepare(
      `SELECT 1 AS si FROM llamados_disparos WHERE zona_id = ? AND servicio_id = ? AND llamados > 0
          AND creado_en > datetime('now', ?) LIMIT 1`,
    )
    .bind(zonaId, servicioId, `-${MINUTOS_LLAMADO_EN_CURSO} minutes`)
    .first();
  return Boolean(f);
}

/**
 * Canario: apagado, o cómo le fue en 24 horas. «sin_a_quien» si hubo disparos y ninguno pudo llamar a
 * nadie (la ciudad no tiene conductores aprobados desconectados: hay que sumar conductores ahí).
 */
export async function saludLlamado(db: D1Database) {
  const a = await leerAjustesLlamado(db);
  const f = await db
    .prepare(
      `SELECT COUNT(*) AS disparos, COALESCE(SUM(llamados), 0) AS llamados
         FROM llamados_disparos WHERE creado_en > datetime('now', '-24 hours')`,
    )
    .first<{ disparos: number; llamados: number }>();
  const disparos = Number(f?.disparos ?? 0);
  const llamados = Number(f?.llamados ?? 0);
  return {
    estado: !a.encendido ? 'apagado' : disparos > 0 && llamados === 0 ? 'sin_a_quien' : 'ok',
    disparos24h: disparos,
    llamados24h: llamados,
  } as const;
}

/** La pieza del canario: «pendiente» apagado, «espera» sin a quién llamar, «ok» funcionando. */
export const piezaCanarioLlamado = (s: Awaited<ReturnType<typeof saludLlamado>>) =>
  s.estado === 'apagado'
    ? ('pendiente' as const)
    : s.estado === 'sin_a_quien'
      ? ('espera' as const)
      : ('ok' as const);

/** El conductor elige si recibe los llamados (perfil de Driver). */
export async function recibeLlamados(db: D1Database, usuarioId: string) {
  const b = await db
    .prepare('SELECT 1 AS si FROM llamados_bajas WHERE usuario_id = ?')
    .bind(usuarioId)
    .first();
  return !b;
}
export async function guardarRecibeLlamados(db: D1Database, usuarioId: string, recibir: boolean) {
  await db
    .prepare(
      recibir
        ? 'DELETE FROM llamados_bajas WHERE usuario_id = ?'
        : 'INSERT OR IGNORE INTO llamados_bajas (usuario_id) VALUES (?)',
    )
    .bind(usuarioId)
    .run();
}

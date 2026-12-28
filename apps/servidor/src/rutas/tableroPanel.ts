import { alcanceEsTotal } from '@tumbite/compartido';
import { DIAS_AUTORIZACION_TARJETA } from '../cobroRetenido';
import { Hono } from 'hono';
import type { Env } from '../env';
import { zonaRealSql } from '../cuentaPais';
import {
  REAL,
  SQL_COMERCIO_POR_APROBAR,
  SQL_COMERCIO_POR_APROBAR_VIEJO,
  SQL_TICKET_ABIERTO,
} from '../pendientesUnicos';
import { type Variables, base, exigir } from '../sesion';
import { SQL_TRABADA_NECESITA_PERSONA } from '../trabadasAuto';
import { SUBIDAS_SQL } from './kycBandeja';
import { correosRevisorExtra, sqlRetiroAtrasado } from '../retirosPagoMovil';
import {
  accesoDe,
  alcanceObjetoSql,
  alcancePedidos,
  filtroAlcance,
  servicioOperacionSql,
} from '../accesoInterno';
import { avisosRestaurante, avisosSuperadmin, campanaDe } from '../campana';
import { operacionesPorCuentas, pedidosPorCuentas, usuarioPorCuentas } from '../cuentasPruebaSql';

/**
 * C-PANEL-ARMAZON (14 nov 2026): lo que leen los tableros del panel web. SOLO LECTURA: ninguna de
 * estas rutas escribe en la base (regla «prohibido escribir por mirar»). Las cuentas son de
 * cantidades, nunca de dinero, así no se mezclan monedas de países distintos.
 */
export const tableroPanel = new Hono<{ Bindings: Env; Variables: Variables }>();

const DIAS = 14;
const dia = (hoy: Date, atras: number) =>
  new Date(hoy.getTime() - atras * 86_400_000).toISOString().slice(0, 10);

type Fila = { dia: string; estado: string; n: number };

/** Suma las filas (día, estado, cantidad) que cumplen una condición. */
const suma = (filas: Fila[], cumple: (f: Fila) => boolean) =>
  filas.reduce((s, f) => (cumple(f) ? s + Number(f.n) : s), 0);

tableroPanel.get('/admin/tablero', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  // C-PERMISOS-FINOS: con alcance limitado, todo el tablero cuenta solo su zona y sus servicios.
  const acceso = accesoDe(c);
  // C-CUENTA-PRUEBA: por defecto solo cuentas reales; ?cuentas=prueba|todas lo cambia.
  const cuentas = c.req.query('cuentas');
  const alP0 = alcancePedidos(c);
  const alP = { sql: alP0.sql + pedidosPorCuentas(cuentas), valores: alP0.valores };
  const alV0 = filtroAlcance(acceso, {
    zona: '+o.zona_id',
    servicio: servicioOperacionSql('o.servicio_id'),
  });
  const alV = { sql: alV0.sql + operacionesPorCuentas(cuentas), valores: alV0.valores };
  const alC0 = alcanceObjetoSql(acceso, 'cliente', 'u.id');
  const alC = { sql: alC0.sql + usuarioPorCuentas(cuentas, 'u.id'), valores: alC0.valores };
  const alR0 = alcanceObjetoSql(acceso, 'restaurante', 'r.id');
  const alR = { sql: alR0.sql + usuarioPorCuentas(cuentas, 'r.dueno_id'), valores: alR0.valores };
  const alD0 = alcanceObjetoSql(acceso, 'repartidor', 'd.usuario_id');
  const alD = { sql: alD0.sql + usuarioPorCuentas(cuentas, 'd.usuario_id'), valores: alD0.valores };
  const alT = alcanceObjetoSql(acceso, 'ticket', 't.id');
  // UNA lectura por tabla, por el índice de la fecha (pedidos_creado y operaciones_viaje_creado):
  // 30 días agrupados por día y estado; de ahí salen la serie, los estados y la comparación.
  const { results: pedidos } = await db
    .prepare(
      `SELECT date(p.creado_en) AS dia, p.estado, COUNT(*) AS n FROM pedidos p
        WHERE p.creado_en >= datetime('now', 'start of day', '-29 days') AND p.estado <> 'pago_pendiente'${alP.sql}
        GROUP BY date(p.creado_en), p.estado`,
    )
    .bind(...alP.valores)
    .all<Fila>();
  const { results: viajes } = await db
    .prepare(
      `SELECT date(o.creado_en) AS dia, o.estado_general AS estado, COUNT(*) AS n FROM operaciones o
        WHERE o.tipo_operacion = 'viaje_pasajero'
          AND o.creado_en >= datetime('now', 'start of day', '-29 days')
          AND o.estado_general <> 'pago_pendiente'${alV.sql}
        GROUP BY date(o.creado_en), o.estado_general`,
    )
    .bind(...alV.valores)
    .all<Fila>();
  const gente = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM usuarios u WHERE u.rol = 'cliente' AND u.activo = 1${alC.sql}) AS clientes,
         (SELECT COUNT(*) FROM restaurantes r WHERE r.estado = 'aprobado'${alR.sql}) AS restaurantes,
         (SELECT COUNT(*) FROM restaurantes r WHERE r.estado = 'aprobado' AND r.abierto = 1${alR.sql}) AS abiertos,
         -- C-PENDIENTE-UNA-FUENTE: la MISMA cuenta que el número del menú «Comercios».
         (SELECT COUNT(*) FROM restaurantes r WHERE ${SQL_COMERCIO_POR_APROBAR}${alR0.sql}) AS por_aprobar,
         (SELECT COUNT(*) FROM repartidores d WHERE 1${alD.sql}) AS repartidores,
         (SELECT COUNT(*) FROM repartidores d WHERE d.conectado = 1${alD.sql}) AS conectados`,
    )
    .bind(
      ...alC.valores,
      ...alR.valores,
      ...alR.valores,
      ...alR0.valores,
      ...alD.valores,
      ...alD.valores,
    )
    .first<Record<string, number | null>>();
  // Los últimos tickets: ocho por estado por el índice (estado, actualizado_en) y se mezclan aquí.
  type Ticket = {
    id: string;
    codigo: string;
    tipo: string;
    estado: string;
    asunto: string;
    fecha: string;
  };
  const ultimos: Ticket[] = [];
  for (const estado of ['abierto', 'respondido', 'cerrado']) {
    const { results } = await db
      .prepare(
        `SELECT t.id, t.codigo, t.tipo, t.estado, t.asunto, t.actualizado_en AS fecha FROM tickets t
          WHERE t.estado = ?${alT.sql} ORDER BY t.actualizado_en DESC LIMIT 8`,
      )
      .bind(estado, ...alT.valores)
      .all<Ticket>();
    ultimos.push(...results);
  }
  ultimos.sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0));

  const hoy = new Date();
  const desdeSemana = dia(hoy, 6);
  const desdeAnterior = dia(hoy, 13);
  const n = (x: number | null | undefined) => Number(x ?? 0);
  const EN_CURSO = ['pagado', 'aceptado', 'listo', 'en_camino'];
  // Las respuestas de un tablero se pueden guardar un minuto en el navegador de quien las pidió.
  c.header('Cache-Control', 'private, max-age=60');
  return c.json({
    tablero: {
      porDia: Array.from({ length: DIAS }, (_, i) => {
        const d = dia(hoy, DIAS - 1 - i);
        return {
          dia: d,
          pedidos: suma(pedidos, (f) => f.dia === d),
          viajes: suma(viajes, (f) => f.dia === d),
        };
      }),
      pedidos30: {
        entregados: suma(pedidos, (f) => f.estado === 'entregado'),
        enCurso: suma(pedidos, (f) => EN_CURSO.includes(f.estado)),
        cancelados: suma(pedidos, (f) => f.estado === 'cancelado'),
      },
      semana: {
        pedidos: suma(pedidos, (f) => f.dia >= desdeSemana),
        anterior: suma(pedidos, (f) => f.dia >= desdeAnterior && f.dia < desdeSemana),
      },
      viajes30: {
        terminados: suma(viajes, (f) => f.estado === 'terminada'),
        enCurso: suma(viajes, (f) => ['buscando', 'asignada', 'en_curso'].includes(f.estado)),
        cancelados: suma(viajes, (f) => ['cancelada', 'sin_conductor'].includes(f.estado)),
      },
      personas: {
        clientes: n(gente?.clientes),
        restaurantes: n(gente?.restaurantes),
        restaurantesAbiertos: n(gente?.abiertos),
        restaurantesPorAprobar: n(gente?.por_aprobar),
        repartidores: n(gente?.repartidores),
        repartidoresConectados: n(gente?.conectados),
      },
      actividad: ultimos.slice(0, 8),
    },
  });
});

/**
 * C-AVISOS-MENU (21 nov 2026, Gerencia) — todos los países. Lo que espera en cada sección del menú
 * del superadmin: el número y el tono del punto (`trabajo` verde, `urgente` rojo). Solo cuentas
 * reales (nunca las marcadas de prueba) y solo de la zona de trabajo de quien mira. Es UNA lectura
 * de solo conteos: mirar no escribe nada en la base (regla de la nube). La clave es la del menú.
 */
export type PendienteMenu = {
  clave: string;
  cantidad: number;
  tono: 'trabajo' | 'urgente';
  /** Cuántas de esas pasaron su límite (lo que vuelve rojo el punto); se dice en el texto. */
  urgentes?: number;
};
// C-VERIFICACION-UNICA: «Verificaciones» cuenta conductores con algo por decidir (identidad, vehículo
// o un papel), con la MISMA condición que la pestaña Pendientes; baja al decidirlo.
/**
 * Las personas con algo por decidir y desde cuándo espera lo más viejo: su identidad enviada, un
 * vehículo en revisión o un papel suyo pendiente. Cada parte va por su índice de estado.
 * C-ESPERANDO-AL-CONDUCTOR (18 dic 2026, Richard): SOLO cuenta lo que espera una decisión del EQUIPO (un
 * botón verde por tocar). Lo que ya se pidió de nuevo y espera al conductor no suma al número del menú.
 */
export const POR_DECIDIR_PERSONAS = `SELECT id, MIN(en) AS desde FROM (${SUBIDAS_SQL}) GROUP BY id`;
/** Horas que una verificación enviada puede esperar antes de volverse urgente. */
export const HORAS_VERIFICACION_URGENTE = 24;
export async function pendientesDelMenu(
  db: D1Database,
  acceso: Parameters<typeof alcanceObjetoSql>[0],
  /** Los correos de revisión de las tiendas de la variable del sitio (sus retiros nunca se atrasan). */
  correosRevision = '[]',
): Promise<PendienteMenu[]> {
  // C-VERIFICACIONES-VEHICULOS: un pendiente por PERSONA con algo por decidir (su identidad, un vehículo
  // en revisión o un papel), tenga o no su verificación de identidad empezada. Baja al decidirlo.
  const total = !acceso || alcanceEsTotal(acceso.alcance);
  const conductor = alcanceObjetoSql(acceso, 'repartidor', 'p.id');
  const conductorD = alcanceObjetoSql(acceso, 'repartidor', 'u.id');
  const cambioFotoAlcance = alcanceObjetoSql(acceso, 'repartidor', 'p.usuario_id');
  const ticket = alcanceObjetoSql(acceso, 'ticket', 't.id');
  const restaurante = alcanceObjetoSql(acceso, 'restaurante', 'r.id');
  const viaje = alcanceObjetoSql(acceso, 'viaje', 'e.operacion_id');
  const retiro = alcanceObjetoSql(acceso, 'repartidor', 'r.conductor_id');
  // C-CUENTAS-TRABADAS: conductores que pueden trabajar y no trabajan (rojo: viaje trabado u ofertas
  // que no ve).
  const trabada = alcanceObjetoSql(acceso, 'repartidor', 't.conductor_id');
  // C-KYC-UN-SOLO-LUGAR: el número de Verificaciones es el de «Por revisar»: toda persona con algo subido
  // y sin revisar, pueda o no trabajar ya (baja al revisarlo).
  const f = await db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM tickets t WHERE ${SQL_TICKET_ABIERTO}${ticket.sql}) AS tickets,
        (SELECT COUNT(*) FROM camila_casos cc JOIN camila_personas cp ON cp.id = cc.persona_id
           WHERE cc.estado = 'abierto' AND (cp.usuario_id IS NULL OR ${REAL('cp.usuario_id')})) AS camila,
        -- C-CAMILA-AVISA-PROBLEMAS: los problemas que Camila anotó y nadie ha cerrado (en rojo, los de
        -- más de un día). Son de toda la empresa: solo los cuenta quien los puede abrir.
        ${
          total
            ? `(SELECT COUNT(*) FROM camila_fallos WHERE estado = 'nuevo' AND reportes > 0)`
            : '0'
        } AS problemas,
        ${
          total
            ? `(SELECT COUNT(*) FROM camila_fallos WHERE estado = 'nuevo' AND reportes > 0
           AND primera_vez <= datetime('now', '-1 day'))`
            : '0'
        } AS problemas_viejos,
        (SELECT COUNT(*) FROM reportes_contenido rc WHERE rc.estado = 'abierto') AS moderacion,
        (SELECT COUNT(*) FROM aprobaciones_dinero a WHERE a.estado = 'pendiente') AS aprobaciones,
        (SELECT COUNT(*) FROM (${POR_DECIDIR_PERSONAS}) p WHERE ${REAL('p.id')}${conductor.sql}) AS verificaciones,
        (SELECT COUNT(*) FROM (${POR_DECIDIR_PERSONAS}) p WHERE ${REAL('p.id')}${conductor.sql}
           AND p.desde <= datetime('now', '-${HORAS_VERIFICACION_URGENTE} hours')) AS verificaciones_viejas,
        (SELECT COUNT(*) FROM cambios_foto p WHERE p.estado = 'pendiente'
           AND ${REAL('p.usuario_id')}${cambioFotoAlcance.sql}) AS fotos_nuevas,
        (SELECT COUNT(*) FROM restaurantes r WHERE ${SQL_COMERCIO_POR_APROBAR}${restaurante.sql}) AS restaurantes,
        (SELECT COUNT(*) FROM restaurantes r WHERE ${SQL_COMERCIO_POR_APROBAR_VIEJO}${restaurante.sql}) AS restaurantes_viejos,
        (SELECT COUNT(*) FROM solicitudes_linea s WHERE s.estado = 'pendiente') AS lineas,
        (SELECT COUNT(*) FROM postulaciones_gerente pg WHERE pg.estado = 'nueva' AND pg.es_prueba = 0) AS postulaciones_gerente,
        (SELECT COUNT(*) FROM usuarios u JOIN repartidores d ON d.usuario_id = u.id
           WHERE u.rol = 'repartidor' AND u.activo = 1 AND u.es_prueba = 0
             AND ${zonaRealSql('d', 'u')} IS NULL AND u.lugar_id IS NULL${conductorD.sql}) AS sin_zona,
        -- C-TRABADAS-AUTO: el número del menú cuenta SOLO lo que necesita a una persona.
        -- C-VEHICULO-SIN-FOTOS: quien solo tiene el vehículo sin fotos va en su lista, abajo, y no sube
        -- este número (la pantalla tampoco lo cuenta arriba).
        (SELECT COUNT(DISTINCT t.conductor_id) FROM cuentas_trabadas t WHERE t.resuelta_en IS NULL
           AND t.motivo <> 'vehiculo_sin_fotos'
           AND ${SQL_TRABADA_NECESITA_PERSONA}
           AND ${REAL('t.conductor_id')}${trabada.sql}) AS trabadas,
        (SELECT COUNT(DISTINCT t.conductor_id) FROM cuentas_trabadas t WHERE t.resuelta_en IS NULL
           AND t.motivo IN ('viaje_trabado', 'ofertas_sin_respuesta')
           AND ${SQL_TRABADA_NECESITA_PERSONA}
           AND ${REAL('t.conductor_id')}${trabada.sql}) AS trabadas_urgentes,
        (SELECT COUNT(*) FROM emergencias_viaje e WHERE e.atendida_en IS NULL
           AND ${REAL('e.actor_id')}${viaje.sql}) AS emergencias,
        -- C-INICIO-IMPOSIBLE-DE-OLVIDAR: los cobros de viajes que esperan al equipo; en rojo si a la
        -- tarjeta le quedan dos días o menos de autorización.
        (SELECT COUNT(*) FROM cobros_viaje_revision e WHERE e.estado = 'pendiente'
           AND ${REAL('e.cliente_id')} AND ${REAL('e.conductor_id')}${viaje.sql}) AS cobros_viaje,
        (SELECT COUNT(*) FROM cobros_viaje_revision e JOIN cobros_viaje cv ON cv.operacion_id = e.operacion_id
           WHERE e.estado = 'pendiente' AND cv.estado = 'autorizado'
           AND cv.creado_en <= datetime('now', '-${DIAS_AUTORIZACION_TARJETA - 2} days')
           AND ${REAL('e.cliente_id')} AND ${REAL('e.conductor_id')}${viaje.sql}) AS cobros_viaje_urgentes,
        -- C-PENDIENTE-UNA-FUENTE: los retiros atrasados que el Resumen avisa (los mismos en rojo de su lista).
        (SELECT COUNT(*) FROM retiros_pago_movil r JOIN usuarios u ON u.id = r.conductor_id
           WHERE ${sqlRetiroAtrasado('?')}${retiro.sql}) AS retiros_atrasados`,
    )
    .bind(
      ...ticket.valores,
      ...conductor.valores,
      ...conductor.valores,
      ...cambioFotoAlcance.valores,
      ...restaurante.valores,
      ...restaurante.valores,
      ...conductorD.valores,
      ...trabada.valores,
      ...trabada.valores,
      ...viaje.valores,
      ...viaje.valores,
      ...viaje.valores,
      correosRevision,
      ...retiro.valores,
    )
    .first<Record<string, number>>();
  const cuentas = new Map(Object.entries(f ?? {}));
  const n = (k: string) => Number(cuentas.get(k) ?? 0);
  const lista: PendienteMenu[] = [
    { clave: 'tickets', cantidad: n('tickets'), tono: 'trabajo' },
    {
      clave: 'camila',
      cantidad: n('camila') + n('problemas'),
      tono: n('problemas_viejos') > 0 ? 'urgente' : 'trabajo',
      urgentes: n('problemas_viejos'),
    },
    { clave: 'moderation', cantidad: n('moderacion'), tono: 'trabajo' },
    { clave: 'approvals', cantidad: n('aprobaciones'), tono: 'trabajo' },
    {
      clave: 'verifications',
      // C-CAMBIAR-FOTO-PERFIL: las fotos nuevas por decidir se revisan en la misma sección.
      cantidad: n('verificaciones') + n('fotos_nuevas'),
      tono: n('verificaciones_viejas') > 0 ? 'urgente' : 'trabajo',
      urgentes: n('verificaciones_viejas'),
    },
    // C-PENDIENTE-UNA-FUENTE (12 dic 2026, Richard): TODOS los comercios por aprobar, la misma cuenta
    // del Resumen (antes solo los que el revisor pasó a una persona y Richard no se enteraba); rojo si
    // alguno lleva más de 24 h esperando.
    {
      clave: 'restaurants',
      cantidad: n('restaurantes'),
      tono: n('restaurantes_viejos') > 0 ? 'urgente' : 'trabajo',
      urgentes: n('restaurantes_viejos'),
    },
    { clave: 'lines', cantidad: n('lineas'), tono: 'trabajo' },
    // C-POSTULACION-GERENTE: las postulaciones nuevas (no las de prueba); baja al revisarlas.
    {
      clave: 'zone-manager-applications',
      cantidad: n('postulaciones_gerente'),
      tono: 'trabajo',
    },
    { clave: 'drivers', cantidad: n('sin_zona'), tono: 'trabajo' },
    {
      clave: 'stuck-accounts',
      cantidad: n('trabadas'),
      tono: n('trabadas_urgentes') > 0 ? 'urgente' : 'trabajo',
      urgentes: n('trabadas_urgentes'),
    },
    // C-PENDIENTE-UNA-FUENTE: un retiro de un conductor que lleva 72 horas sin pagar es urgente.
    {
      clave: 'mobile-payouts',
      cantidad: n('retiros_atrasados'),
      tono: 'urgente',
      urgentes: n('retiros_atrasados'),
    },
    {
      clave: 'gift-codes',
      cantidad: n('cobros_viaje'),
      tono: n('cobros_viaje_urgentes') > 0 ? 'urgente' : 'trabajo',
      urgentes: n('cobros_viaje_urgentes'),
    },
    // Una emergencia de viaje sin atender es lo más urgente del panel.
    {
      clave: 'rides',
      cantidad: n('emergencias'),
      tono: 'urgente',
      urgentes: n('emergencias'),
    },
  ];
  return lista.filter((x) => x.cantidad > 0);
}

/**
 * La cabecera del panel, en UNA lectura cada vez: la CAMPANA (lo que llegó y si esa persona ya lo vio,
 * C-CAMPANA-SE-VACIA) y los números del MENÚ (lo que espera una acción, C-CONTADORES-DE-TAREA). Son
 * cosas distintas: abrir la campana la deja en cero; los números del menú bajan solo al hacer la tarea.
 * Solo lectura: mirar no escribe nada.
 */
tableroPanel.get('/panel/avisos', async (c) => {
  const u = exigir(c);
  const db = base(c);
  if (u.rol === 'admin') {
    const acceso = accesoDe(c);
    const [menu, lista] = await Promise.all([
      pendientesDelMenu(db, acceso, correosRevisorExtra(c.env)),
      avisosSuperadmin(db, acceso),
    ]);
    return c.json({ campana: await campanaDe(db, u.id, 'superadmin', lista), menu });
  }
  if (u.rol === 'restaurante') {
    const [f, lista] = await Promise.all([
      db
        .prepare(
          `SELECT COUNT(*) AS n FROM pedidos WHERE estado = 'pagado' AND restaurante_id IN (
             SELECT id FROM restaurantes WHERE dueno_id = ?1
             UNION SELECT restaurante_id FROM miembros_restaurante WHERE usuario_id = ?1)`,
        )
        .bind(u.id)
        .first<{ n: number }>(),
      avisosRestaurante(db, u.id),
    ]);
    const porAceptar = Number(f?.n ?? 0);
    const menu: PendienteMenu[] =
      porAceptar > 0 ? [{ clave: 'orders', cantidad: porAceptar, tono: 'trabajo' }] : [];
    return c.json({ campana: await campanaDe(db, u.id, 'restaurante', lista), menu });
  }
  return c.json({ campana: { avisos: [], sinLeer: 0 } });
});

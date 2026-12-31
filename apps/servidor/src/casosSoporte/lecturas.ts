import {
  centavosATexto,
  formatearFechaHora,
  pagaEnMano,
  textoRechazoConexion,
} from '@tumbite/compartido';
import { paisDeZona } from '../internacional/paises';
import { UMBRAL_PRECIO_ZONA_PB } from '../precioZona';
import type { Afectado } from './consultas';
import { EN_REVISION, NO_CUADRA, NO_SE_PUDO_LEER } from './explicarDinero';

/**
 * C-CASOS-SOPORTE-LECTURAS (31 dic 2026, Richard: qué falta para lanzar el soporte automático de Gerentes)
 * — todos los países. Lo que el equipo miraba a mano para contestarle a una gerencia y la IA no veía: la
 * cuenta de cada viaje, los movimientos de la billetera, los intentos de conexión, los avisos de señal, las
 * cuentas trabadas y qué hay abierto en su ciudad.
 * - SOLO LEE, y solo de una cuenta que ya pasó por `afectadoEnAlcance` o `buscarAfectados`.
 * - Nunca el nombre, el celular ni la dirección de la otra persona del viaje, ni notas internas.
 * - Es para el borrador. Con esto puede explicar una cuenta de dinero, nunca decidir sobre ella.
 */
const DIAS = 7;
type Texto = (centavos: number) => string;
const enMoneda =
  (moneda: string): Texto =>
  (c) =>
    `${centavosATexto(c)} ${moneda}`;
const corto = (id: string) => id.slice(0, 6).toUpperCase();
const enPalabras = (t: string) => t.replace(/[_:]/g, ' ');

const METODO: Record<string, string> = {
  efectivo: 'efectivo',
  pago_movil: 'pago móvil al conductor',
  tarjeta: 'tarjeta',
};

type FilaLibro = {
  bolsillo: string;
  moneda: string;
  monto: number;
  concepto: string;
  referencia: string | null;
  creado_en: string;
};
/** «reserva_viaje:<viaje>:<conductor>:…» → el viaje. */
const viajeDe = (f: { referencia: string | null }) =>
  f.referencia?.startsWith('reserva_viaje:') ? (f.referencia.split(':')[1] ?? '') : '';
/** Lo que Divoox se quedó de lo apartado al terminar el viaje (`cobrarReservaViaje`), con sus dos nombres. */
const esCobro = (f: FilaLibro) =>
  f.bolsillo === 'reservado' &&
  (f.concepto === 'comision_viaje' || f.concepto === 'tarifa_servicio_viaje');
/** Un viaje cerrado no deja nada apartado, y solo hay cobro si antes se apartó. Si falta el principio, no se sabe. */
const cuadra = (libro: FilaLibro[], viaje: string) => {
  const suyas = libro.filter((f) => f.bolsillo === 'reservado' && viajeDe(f) === viaje);
  return suyas.reduce((s, f) => s + f.monto, 0) === 0;
};
/** Cuántas filas de la billetera se leen: cada viaje gasta tres o cuatro. */
const FILAS_LIBRO = 160;

const CARGA: Record<string, string> = {
  carga_regalo_nuevo: 'Regalo de bienvenida',
  carga_diferencia_bienvenida: 'Diferencia del regalo de bienvenida',
  carga_manual: 'Carga del equipo de Divoox',
  recarga_agente: 'Recarga que le vendió su Gerente',
  recarga_agente_anulada: 'Recarga de su Gerente, anulada',
  regalo_cancelacion: 'Compensación por una cancelación',
};
/** Las formas de `cancelacionCredito.ts`. La que cobró es dinero que él ya recibió en la mano. */
const DEUDA: [string, string][] = [
  [
    ':cobrador',
    'Cancelación que cobraste para Divoox (así sale en su app): el pasajero la debía de otro viaje, se la pagó a él dentro de un viaje en efectivo, y por eso se le descuenta',
  ],
  [':rechazada', 'El equipo rechazó aquel cobro y se le devolvió lo descontado'],
  [':anulada', 'Se anuló la cancelación que debía un pasajero'],
];
const nombre = (tabla: Record<string, string>, clave: string) =>
  new Map(Object.entries(tabla)).get(clave) ?? enPalabras(clave);

const leerLibro = async (db: D1Database, id: string) =>
  (
    await db
      .prepare(
        `SELECT bolsillo, moneda, monto, concepto, referencia, creado_en FROM libro
          WHERE cuenta_id = ? AND bolsillo IN ('prepago', 'reservado')
          ORDER BY creado_en DESC, rowid DESC LIMIT ${FILAS_LIBRO}`,
      )
      .bind(id)
      .all<FilaLibro>()
  ).results;

type Cuando = (utc: string | null) => string;

async function billetera(db: D1Database, p: Afectado, libro: FilaLibro[], cuando: Cuando) {
  const { moneda: suya } = await paisDeZona(db, p.zonaId);
  const moneda = enMoneda(suya);
  // Con cuánto quedó después de cada uno: es el número que ve el conductor y por el que preguntan.
  const { results: ganancias } = await db
    .prepare(
      `SELECT monto, concepto, referencia, creado_en,
              SUM(monto) OVER (ORDER BY creado_en, rowid ROWS UNBOUNDED PRECEDING) AS quedo
         FROM movimientos WHERE usuario_id = ? ORDER BY creado_en DESC, rowid DESC LIMIT 8`,
    )
    .bind(p.id)
    .all<{
      monto: number;
      concepto: string;
      referencia: string | null;
      creado_en: string;
      quedo: number;
    }>();
  const cargas = libro.filter((f) => f.bolsillo === 'prepago' && !viajeDe(f)).slice(0, 8);
  const comisiones = libro.filter(esCobro).slice(0, 8);
  // Lo apartado para un viaje que no se hizo vuelve entero: se dice cuántas veces, no una por una.
  const vueltas = libro.filter(
    (f) => f.bolsillo === 'prepago' && f.concepto.startsWith('devolucion_viaje'),
  );
  // El cobro que rechazó el equipo puede ser de un viaje terminado: no es «un viaje que no se hizo».
  const rechazados = vueltas.filter((f) => f.concepto.endsWith('_rechazado'));
  const devueltos = new Set(vueltas.filter((f) => !rechazados.includes(f)).map(viajeDe));
  return [
    ...cargas.map(
      (f) =>
        `${cuando(f.creado_en)}: ${nombre(CARGA, f.concepto)}, ${enMoneda(f.moneda)(f.monto)}.`,
    ),
    ...comisiones.map(
      (f) =>
        `${cuando(f.creado_en)}: ${f.concepto === 'comision_viaje' ? 'comisión' : 'tarifa de servicio'} de Divoox por el viaje ${corto(viajeDe(f))}, ${enMoneda(f.moneda)(f.monto)}.`,
    ),
    ...rechazados.map(
      (f) =>
        `${cuando(f.creado_en)}: el equipo rechazó el cobro del viaje ${corto(viajeDe(f))} y la comisión volvió a su saldo, ${enMoneda(f.moneda)(f.monto)}.`,
    ),
    devueltos.size
      ? `En ${devueltos.size} viajes que no terminaron con este conductor se le apartó la comisión y se le devolvió completa.`
      : '',
    libro.length >= FILAS_LIBRO
      ? 'Aquí solo están sus movimientos más recientes: puede haber otros antes, no digas que no existen.'
      : '',
    ...ganancias.map((g) => {
      const ref = g.referencia ?? '';
      const que = ref.startsWith('saldo-divoox:')
        ? `Divoox le abonó lo que el pasajero pagó con su Saldo Divoox en el viaje ${corto(ref.slice(13))}`
        : ref.startsWith('deuda-viaje:')
          ? (DEUDA.find(([fin]) => ref.endsWith(fin))?.[1] ??
            'Movimiento por la cancelación de otro viaje que debía un pasajero')
          : `Ganancias, ${enPalabras(g.concepto)}`;
      return `${cuando(g.creado_en)}: ${que}, ${moneda(g.monto)}. Sus ganancias quedaron en ${moneda(g.quedo)}.`;
    }),
  ].filter(Boolean);
}

async function cuentaDeViajes(
  db: D1Database,
  p: Afectado,
  libro: FilaLibro[],
  cuando: Cuando,
): Promise<string[]> {
  const conductor = p.rol === 'repartidor';
  const { results } = await db
    .prepare(
      `SELECT o.id, v.estado, v.metodo_pago, v.total_final_centavos AS final, v.asignado_en, v.llego_en,
              v.iniciado_en, v.terminado_en, v.distancia_m_real AS metros, v.ref_monto,
              COALESCE(v.saldo_divoox, 0) AS saldo, q.total AS pedido, q.moneda, q.distancia_m AS previstos,
              COALESCE(CAST(json_extract(q.desglose_json, '$.tarifaServicio') AS INTEGER), 0) AS tarifa,
              COALESCE((SELECT g.monto FROM usos_cupon_divoox g WHERE g.operacion_id = o.id
                 AND g.estado <> 'liberado'), 0)
                + COALESCE((SELECT f.cubre FROM fundador_viajes f WHERE f.operacion_id = o.id
                 AND f.estado <> 'liberado'), 0) AS regalo,
              l.distancia_m AS lejos, l.cargo_monto, l.cargo_estado, r.estado AS revision
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
         LEFT JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
         LEFT JOIN llegadas_viaje l ON l.operacion_id = o.id
         LEFT JOIN cobros_viaje_revision r ON r.operacion_id = o.id
        WHERE ${conductor ? 'o.conductor_id' : 'o.cliente_id'} = ? AND o.zona_id = ? ORDER BY o.creado_en DESC LIMIT 4`,
    )
    .bind(p.id, p.zonaId)
    .all<{
      id: string;
      estado: string;
      metodo_pago: string;
      final: number | null;
      asignado_en: string | null;
      llego_en: string | null;
      iniciado_en: string | null;
      terminado_en: string | null;
      metros: number | null;
      ref_monto: number | null;
      saldo: number;
      pedido: number | null;
      moneda: string | null;
      previstos: number | null;
      tarifa: number;
      regalo: number;
      lejos: number | null;
      cargo_monto: number | null;
      cargo_estado: string | null;
      revision: string | null;
    }>();
  return results.map((v) => {
    const m = enMoneda(v.moneda ?? 'USD');
    const km = (x: number | null) => (x == null ? '' : ` (${(x / 1000).toFixed(1)} km)`);
    const comision = libro
      .filter((f) => esCobro(f) && viajeDe(f) === v.id)
      .reduce((s, f) => s - f.monto, 0);
    // C-QUIEN-PAGA-VIAJES: la tarifa de servicio la puso el pasajero dentro del precio.
    const suya = Math.min(v.tarifa, comision);
    return [
      `Viaje ${corto(v.id)}: se pidió con pago en ${nombre(METODO, v.metodo_pago)}.`,
      v.pedido == null ? '' : `Precio al pedirlo ${m(v.pedido)}${km(v.previstos)}.`,
      v.final == null ? '' : `Precio al terminar ${m(v.final)}${km(v.metros)}.`,
      v.regalo ? `Un regalo cubrió ${m(v.regalo)}.` : '',
      v.saldo ? `El Saldo Divoox del pasajero cubrió ${m(v.saldo)}.` : '',
      v.final != null && v.metodo_pago !== 'tarjeta'
        ? `Al conductor le tocaba recibir en mano ${m(pagaEnMano(v.final, { monto: v.regalo }, v.saldo))}${v.ref_monto ? ` (${enMoneda('Bs')(v.ref_monto)})` : ''}. La app no comprueba si el pasajero se lo pagó.`
        : '',
      conductor && comision ? `A Divoox le tocaron ${m(comision)}, que salen de su saldo.` : '',
      conductor && suya
        ? `De eso, ${m(suya)} son la tarifa de servicio que pagó el pasajero dentro del precio${v.metodo_pago === 'tarjeta' ? '' : ' y que él recibe en la mano'}.`
        : '',
      ...(
        [
          ['Aceptado', v.asignado_en],
          ['Llegó', v.llego_en],
          ['Empezó', v.iniciado_en],
          [v.estado === 'terminado' ? 'Terminó' : 'Se cerró', v.terminado_en],
        ] as const
      ).map(([paso, en]) => (en ? `${paso} ${cuando(en)}.` : '')),
      v.lejos != null && v.lejos > 200 ? `Marcó «Llegué» a ${v.lejos} metros del punto.` : '',
      v.cargo_monto ? `Cargo de ${m(v.cargo_monto)}: ${enPalabras(v.cargo_estado ?? '')}.` : '',
      conductor && v.terminado_en && !cuadra(libro, v.id) ? NO_CUADRA : '',
      v.revision === 'pendiente' ? EN_REVISION : '',
    ]
      .filter(Boolean)
      .join(' ');
  });
}

const CORTE: Record<string, string> = {
  conductor: 'él mismo tocó desconectarse',
  sin_senal: 'el sistema dejó de recibir su señal',
  ofertas_sin_respuesta: 'dejó pasar varias solicitudes seguidas',
  equipo: 'lo desconectó el equipo',
};

async function conexion(db: D1Database, p: Afectado, cuando: Cuando): Promise<string[]> {
  const desde = `-${DIAS} days`;
  const [intentos, cortes] = await Promise.all([
    db
      .prepare(
        `SELECT evento, motivo, SUM(veces) AS n, MAX(en) AS ultimo FROM conexion_intentos
          WHERE conductor_id = ? AND en > datetime('now', ?) GROUP BY evento, motivo ORDER BY ultimo DESC LIMIT 8`,
      )
      .bind(p.id, desde)
      .all<{ evento: string; motivo: string; n: number; ultimo: string }>(),
    db
      .prepare(
        `SELECT evento, motivo, COUNT(*) AS n, MAX(en) AS ultimo FROM historial_conexion
          WHERE conductor_id = ? AND en > datetime('now', ?) GROUP BY evento, motivo ORDER BY ultimo DESC LIMIT 8`,
      )
      .bind(p.id, desde)
      .all<{ evento: string; motivo: string; n: number; ultimo: string }>(),
  ]);
  const lineas = [
    ...intentos.results.map((f) =>
      f.evento === 'conectado'
        ? `Se conectó bien ${f.n} veces; la última, ${cuando(f.ultimo)}.`
        : `La app no lo dejó conectarse ${f.n} veces; la última, ${cuando(f.ultimo)}. Motivo: ${textoRechazoConexion(f.motivo, 'es')}.`,
    ),
    ...cortes.results.map((f) =>
      f.evento === 'aviso_senal'
        ? `Se le avisó ${f.n} veces que no llegaba su señal; la última, ${cuando(f.ultimo)}.`
        : `Quedó desconectado ${f.n} veces porque ${nombre(CORTE, f.motivo)}; la última, ${cuando(f.ultimo)}.`,
    ),
  ];
  return lineas.length
    ? [
        ...lineas,
        'Esto dice qué pasó, no por qué: la causa de una señal perdida no se ve desde aquí.',
      ]
    : [`Sin intentos de conectarse en los últimos ${DIAS} días.`];
}

const TRABADA: Record<string, string> = {
  viaje_trabado: 'tiene un viaje sin finalizar',
  ofertas_sin_respuesta: 'se le vencen solicitudes sin respuesta',
  sin_avisos: 'su celular no está registrado para recibir avisos',
  vehiculo_sin_fotos: 'le falta la foto del frente de su vehículo',
  nunca_conectado: 'aprobado, pero nunca se ha conectado',
  sin_conectarse: 'lleva días sin conectarse',
};

async function trabada(db: D1Database, p: Afectado, cuando: Cuando): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT c.motivo, c.desde, (SELECT s.avisos FROM trabadas_seguimiento s
                WHERE s.conductor_id = c.conductor_id AND s.cerrado_en IS NULL LIMIT 1) AS avisos
         FROM cuentas_trabadas c WHERE c.conductor_id = ? AND c.resuelta_en IS NULL LIMIT 6`,
    )
    .bind(p.id)
    .all<{ motivo: string; desde: string; avisos: number | null }>();
  return results.length
    ? results.map(
        (f) =>
          `Sale en la lista de seguimiento: ${nombre(TRABADA, f.motivo)}, desde ${cuando(f.desde)}.${f.avisos ? ` Divoox ya le mandó ${f.avisos} avisos.` : ''}`,
      )
    : ['No está en la lista de seguimiento.'];
}

const horaDe = async (db: D1Database, zonaId: string): Promise<Cuando> => {
  const zona = await db
    .prepare('SELECT zona_horaria FROM zonas WHERE id = ?')
    .bind(zonaId)
    .first<string>('zona_horaria');
  return (utc) =>
    utc
      ? formatearFechaHora(Date.parse(`${utc.replace(' ', 'T').slice(0, 19)}Z`), {
          idioma: 'es',
          formato: '12',
          zona: zona ?? 'UTC',
        })
      : '';
};

/** Una lectura que falla no tumba el borrador, pero se dice: sin eso parecería que no hay nada. */
async function parte(titulo: string, leer: () => Promise<string[]>) {
  let lineas: string[];
  try {
    lineas = await leer();
  } catch (e) {
    console.error(`casos de soporte: la lectura de ${titulo} falló`, String(e));
    lineas = [NO_SE_PUDO_LEER];
  }
  return lineas.length ? `${titulo}\n${lineas.map((l) => `- ${l}`).join('\n')}` : '';
}

/** Lo que se ve de esa cuenta además de `consultar`. La cuenta ya viene comprobada como de su ciudad. */
export async function lecturasDeCuenta(db: D1Database, p: Afectado): Promise<string> {
  if (p.rol === 'restaurante') return '';
  const cuando = await horaDe(db, p.zonaId);
  const conductor = p.rol === 'repartidor';
  let libro: FilaLibro[] = [];
  let sinLibro = false;
  if (conductor)
    try {
      libro = await leerLibro(db, p.id);
    } catch (e) {
      sinLibro = true;
      console.error('casos de soporte: la billetera no se pudo leer', String(e));
    }
  const partes = await Promise.all([
    parte('La cuenta de sus últimos viajes (hora de su ciudad)', async () => [
      ...(await cuentaDeViajes(db, p, libro, cuando)),
      ...(sinLibro ? [`La comisión: ${NO_SE_PUDO_LEER}`] : []),
    ]),
    ...(conductor
      ? [
          parte('Movimientos de su billetera', async () => {
            if (sinLibro) throw new Error('sin libro');
            const lineas = await billetera(db, p, libro, cuando);
            return lineas.length ? lineas : ['Sin movimientos.'];
          }),
          parte(`Conexiones de los últimos ${DIAS} días`, () => conexion(db, p, cuando)),
          parte('Cuenta trabada', () => trabada(db, p, cuando)),
        ]
      : []),
  ]);
  return partes.filter(Boolean).join('\n');
}

/** Lo que hay abierto en la ciudad del caso y con qué tarifa. Es lo mismo que ve cualquiera en la app. */
export async function lecturasDeCiudad(db: D1Database, zonaId: string): Promise<string> {
  return parte('SU CIUDAD HOY', async () => {
    const { results } = await db
      .prepare(
        `SELECT s.nombre_es AS servicio, sz.estado, t.moneda, t.base, t.por_km, t.por_minuto, t.minimo,
                t.cancelacion_gratis_s, t.cargo_cancelacion, t.cargo_no_se_presento, t.umbral_precio_zona_pb
           FROM servicios_zona sz JOIN servicios s ON s.id = sz.servicio_id
           LEFT JOIN tarifas_viaje t ON t.zona_id = sz.zona_id AND t.servicio_id = sz.servicio_id AND t.activa = 1
          WHERE sz.zona_id = ? AND s.estado <> 'oculto' ORDER BY s.orden, s.nombre_es`,
      )
      .bind(zonaId)
      .all<{
        servicio: string;
        estado: string;
        moneda: string | null;
        base: number;
        por_km: number;
        por_minuto: number;
        minimo: number;
        cancelacion_gratis_s: number;
        cargo_cancelacion: number;
        cargo_no_se_presento: number;
        umbral_precio_zona_pb: number | null;
      }>();
    const abiertos = results.filter((f) => f.estado === 'disponible');
    const conTarifa = abiertos.filter((f) => f.moneda);
    const cerrados = results.filter((f) => f.estado !== 'disponible').map((f) => f.servicio);
    return [
      `Servicios abiertos: ${abiertos.map((f) => f.servicio).join(', ') || 'ninguno'}.`,
      cerrados.length
        ? `No abiertos (no prometas fecha; abrirlos lo decide el equipo): ${cerrados.join(', ')}.`
        : '',
      ...conTarifa.map((f) => {
        const m = enMoneda(f.moneda ?? 'USD');
        return `Tarifa de ${f.servicio}: base ${m(f.base)}, más ${m(f.por_km)} por kilómetro y ${m(f.por_minuto)} por minuto; mínimo ${m(f.minimo)}. Si el pasajero cancela pasados ${Math.round(f.cancelacion_gratis_s / 60)} minutos, ${m(f.cargo_cancelacion)}; si no se presenta, ${m(f.cargo_no_se_presento)}. El precio fijo de un sector se usa solo si es más barato que este cálculo por al menos ${(f.umbral_precio_zona_pb ?? UMBRAL_PRECIO_ZONA_PB) / 100} %.`;
      }),
    ].filter(Boolean);
  });
}

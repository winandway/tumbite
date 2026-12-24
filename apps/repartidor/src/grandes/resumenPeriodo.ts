import { type Idioma, contar, diaDelTelefono } from '@tumbite/compartido';

/**
 * C-GANANCIAS-COHERENTES (18 nov 2026, tercera auditoría de tiendas): la tarjeta «Total de hoy» de
 * Ganancias. El total suma todo lo ganado (entregas, propinas, bonos y regalos de Divoox); las
 * entregas son los pedidos de comida entregados, como en la tarjeta de Hoy del inicio y en el
 * desglose de abajo. Un regalo de Divoox no es una entrega: decía «1 entregas» con «Total · 0
 * entregas» debajo.
 *
 * C-GANANCIAS-CARRERAS (revisor, 18 nov 2026): lo que pagó con tarjeta el pasajero de un viaje de
 * Moto, Carro o Envíos llega como «entrega» SIN pedido (viajesCobro.ts). Antes del arreglo anterior
 * contaba por `pedidoId ?? id`; con «solo con pedido» un conductor de viajes veía «Total $X · 0
 * entregas». Ahora cada uno cuenta como lo que es: entregas (pedidos) y carreras (viajes), como Uber
 * Driver («trips») y DoorDash («deliveries»).
 *
 * La billetera es siempre en USD: la tabla de movimientos no lleva moneda y todo lo que escribe en
 * ella es en dólares (Stripe de EE. UU. y los regalos de Divoox, también en Venezuela).
 */
export type MovimientoGanancia = {
  id: string;
  monto: number;
  concepto: string;
  pedidoId?: string | null;
  /**
   * El viaje (Moto, Carro, Envíos) al que pertenece el movimiento: su cobro con tarjeta o el regalo
   * de Divoox que lo pagó. Un viaje es UNA carrera aunque tenga varios movimientos.
   */
  operacionId?: string | null;
  /** De dónde salió, según el servidor (`saldo_divoox`, `cobro_efectivo`…; null si no se sabe). */
  origen?: string | null;
};

/**
 * C-RESUMEN-SALDO-DIVOOX (9 dic 2026, Gerencia): lo que pagaron los pasajeros con su Saldo Divoox se
 * dice así, aparte de los cupones de regalo de Divoox (que también llegan con concepto `regalo`). Un
 * servidor viejo que no manda `origen` cuenta todo como Saldo Divoox, como antes.
 */
const esSaldoDivoox = (m: MovimientoGanancia) =>
  m.origen === undefined || m.origen === 'saldo_divoox';

// Las devoluciones figuran en Movimientos, pero no son ingresos nuevos.
export const esIngreso = (m: Pick<MovimientoGanancia, 'concepto' | 'monto' | 'origen'>) =>
  m.concepto !== 'retiro' &&
  m.monto > 0 &&
  m.origen !== 'saldo_a_ganancias' &&
  m.origen !== 'anulacion_cancelacion';

// La ruta entrega primero lo más nuevo y limita la lista a 100, incluidos retiros.
export function periodoIncompleto(
  movs: { fecha: string }[],
  enFecha: (m: { fecha: string }) => boolean,
) {
  const ultima = movs.at(-1);
  return movs.length >= 100 && !!ultima && enFecha(ultima);
}
export function avisoParcial(idioma: Idioma) {
  return idioma === 'en'
    ? 'Partial total. Only the latest 100 wallet transactions are available for this period.'
    : 'Total parcial. Solo se muestran los últimos 100 movimientos de la billetera para este periodo.';
}

export function resumenPeriodo(movs: MovimientoGanancia[]): {
  total: number;
  entregas: number;
  carreras: number;
  regalos: number;
  cupones: number;
} {
  const ganado = movs.filter(esIngreso);
  const deTrabajo = ganado.filter((m) => m.concepto === 'entrega');
  const entregados = new Set(deTrabajo.filter((m) => m.pedidoId).map((m) => m.pedidoId));
  // Robot (18 nov 2026): un viaje pagado entero con regalo no tiene «entrega»; su regalo dice el
  // viaje. Cada viaje cuenta una vez; una «entrega» sin pedido ni viaje (servidor viejo), por su id.
  const carreras = new Set([
    ...ganado
      .filter((m) => (m.concepto === 'entrega' || m.concepto === 'regalo') && m.operacionId)
      .map((m) => `v:${m.operacionId}`),
    ...deTrabajo.filter((m) => !m.pedidoId && !m.operacionId).map((m) => `m:${m.id}`),
  ]);
  return {
    total: ganado.reduce((x, m) => x + m.monto, 0),
    entregas: entregados.size,
    carreras: carreras.size,
    regalos: ganado
      .filter((m) => m.concepto === 'regalo' && esSaldoDivoox(m))
      .reduce((x, m) => x + m.monto, 0),
    cupones: ganado
      .filter((m) => m.concepto === 'regalo' && !esSaldoDivoox(m))
      .reduce((x, m) => x + m.monto, 0),
  };
}

/** «3 entregas», «1 carrera» o, si el periodo mezcla, «2 entregas · 1 carrera». */
export function textoTrabajos(entregas: number, carreras: number, idioma: Idioma): string {
  if (!carreras) return contar(entregas, 'entrega', idioma);
  if (!entregas) return contar(carreras, 'carrera', idioma);
  return `${contar(entregas, 'entrega', idioma)} · ${contar(carreras, 'carrera', idioma)}`;
}

/**
 * C-GANANCIAS-EN-MANO (19 nov 2026, Venezuela y Perú — Gerencia): el total del día del conductor no
 * sumaba lo cobrado en mano (efectivo, pago móvil, Yape, Plin), que no pasa por la billetera. En el
 * piloto de Venezuela TODO se cobra en mano: el conductor veía «$0.00» después de trabajar el día.
 * El total junta la billetera (siempre dólares) con lo cobrado en mano, cada moneda por separado
 * (nunca se suman monedas distintas), y los bolívares cobrados con la tasa fijada de cada viaje.
 */
export type CobroEnMano = {
  /** «p:<pedido>» o «v:<viaje>». */
  id: string;
  tipo: 'entrega' | 'carrera';
  /** Fecha del servidor (UTC, «AAAA-MM-DD HH:MM:SS»). */
  fecha: string;
  monto: number;
  moneda: string;
  /** Bolívares cobrados con la tasa fijada del viaje (solo Venezuela). */
  montoLocal?: number | null;
};

export function resumenConEnMano(
  movs: MovimientoGanancia[],
  cobros: CobroEnMano[],
): {
  /** Un total por moneda, los dólares primero. Siempre hay al menos una parte. */
  partes: { monto: number; moneda: string }[];
  /** Lo cobrado en mano, por moneda (para la línea «incluye … cobrado en mano»). */
  enMano: { monto: number; moneda: string }[];
  /** Bolívares cobrados en mano (suma de lo fijado en cada viaje); 0 si no hubo. */
  bolivares: number;
  entregas: number;
  carreras: number;
  regalos: number;
  cupones: number;
} {
  const b = resumenPeriodo(movs);
  const porMoneda = new Map<string, number>();
  for (const c of cobros) porMoneda.set(c.moneda, (porMoneda.get(c.moneda) ?? 0) + c.monto);
  const orden = (x: string, y: string) => (x === 'USD' ? -1 : y === 'USD' ? 1 : x.localeCompare(y));
  const enMano = [...porMoneda.entries()]
    .filter(([, monto]) => monto > 0)
    .sort(([x], [y]) => orden(x, y))
    .map(([moneda, monto]) => ({ moneda, monto }));
  const total = new Map(porMoneda);
  if (b.total > 0 || !enMano.length) total.set('USD', (total.get('USD') ?? 0) + b.total);
  const partes = [...total.entries()]
    .filter(([, monto], _i, lista) => monto > 0 || lista.length === 1)
    .sort(([x], [y]) => orden(x, y))
    .map(([moneda, monto]) => ({ moneda, monto }));
  // Un viaje con regalo ya cuenta como carrera por su regalo en la billetera: no se cuenta dos veces.
  const yaContados = new Set(
    movs.filter((m) => esIngreso(m) && m.operacionId).map((m) => `v:${m.operacionId}`),
  );
  const pedidosBilletera = new Set(
    movs.filter((m) => esIngreso(m) && m.pedidoId).map((m) => `p:${m.pedidoId}`),
  );
  return {
    partes: partes.length ? partes : [{ moneda: 'USD', monto: 0 }],
    enMano,
    bolivares: cobros.reduce((x, c) => x + (c.moneda === 'USD' ? (c.montoLocal ?? 0) : 0), 0),
    entregas:
      b.entregas +
      new Set(
        cobros.filter((c) => c.tipo === 'entrega' && !pedidosBilletera.has(c.id)).map((c) => c.id),
      ).size,
    carreras:
      b.carreras +
      new Set(cobros.filter((c) => c.tipo === 'carrera' && !yaContados.has(c.id)).map((c) => c.id))
        .size,
    regalos: b.regalos,
    cupones: b.cupones,
  };
}

/** Los cobros en mano que caen en el periodo, con la fecha local del conductor. */
export function cobrosDelPeriodo(
  cobros: CobroEnMano[],
  periodo: 'hoy' | 'semana' | 'mes',
  ahora: Date,
): CobroEnMano[] {
  const fechaDe = (c: CobroEnMano) => new Date(`${c.fecha.replace(' ', 'T')}Z`);
  const inicioSemana = new Date(ahora);
  inicioSemana.setDate(ahora.getDate() - ((ahora.getDay() + 6) % 7));
  inicioSemana.setHours(0, 0, 0, 0);
  const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
  const hoy = diaDelTelefono(ahora);
  return cobros.filter((c) =>
    periodo === 'hoy'
      ? diaDelTelefono(fechaDe(c)) === hoy
      : periodo === 'semana'
        ? fechaDe(c) >= inicioSemana
        : fechaDe(c) >= inicioMes,
  );
}

// C-DRIVER-EMULADOR. La planilla por pedido es un detalle, no un ingreso adicional.
// Usar exactamente los mismos movimientos y cobros que la tarjeta, nunca el saldo de comisiones.
export function desgloseCobrado(movs: MovimientoGanancia[], cobros: CobroEnMano[]) {
  const fila = (moneda: string) => ({
    moneda,
    carrerasApp: 0,
    carrerasMano: 0,
    entregas: 0,
    propinas: 0,
    otros: 0,
  });
  const filas = new Map<string, ReturnType<typeof fila>>();
  function de(moneda: string) {
    const f = filas.get(moneda) ?? fila(moneda);
    filas.set(moneda, f);
    return f;
  }
  for (const m of movs) {
    if (!esIngreso(m)) continue;
    const f = de('USD');
    if (m.concepto === 'propina' || m.origen === 'propina_extra') f.propinas += m.monto;
    else if (
      (m.concepto === 'entrega' && !m.pedidoId) ||
      (m.concepto === 'regalo' && m.operacionId)
    )
      f.carrerasApp += m.monto;
    else if (m.concepto === 'entrega') f.entregas += m.monto;
    else f.otros += m.monto;
  }
  for (const c of cobros) {
    const f = de(c.moneda);
    if (c.tipo === 'carrera') f.carrerasMano += c.monto;
    else f.entregas += c.monto;
  }
  return [...filas.values()].sort((a, b) =>
    a.moneda === 'USD' ? -1 : b.moneda === 'USD' ? 1 : a.moneda.localeCompare(b.moneda),
  );
}
export function textoBruto(idioma: Idioma) {
  return idioma === 'en'
    ? 'Gross amount collected. Trip fees are deducted separately from your balance.'
    : 'Cobrado bruto. Las comisiones se descuentan aparte del saldo para viajes.';
}

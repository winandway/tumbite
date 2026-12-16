import { formatearMonto } from './dinero';

/**
 * C-BONO-VISIBLE (1 dic 2026, pedido de Richard por Gerencia): en la ficha de cada conductor y en
 * Verificaciones, donde se aprueba, se ve el bono de bienvenida de su ciudad (el «regalo de arranque»):
 * entregado con su fecha, pendiente con su motivo, o por qué no le toca. Solo describe: quien lo da es
 * `darRegaloConductorNuevo` en el servidor. El servidor arma el estado y aquí viven sus palabras.
 */
export type BonoBienvenida =
  | { estado: 'entregado'; monto: number; moneda: string; fecha: string; manual: boolean }
  | {
      estado: 'pendiente';
      // C-CLIENTES-PANEL: el cliente lo recibe al confirmar su celular («falta_celular»); confirmado y
      // sin regalo todavía, lo entrega el reloj en el minuto siguiente («en_camino»).
      // C-BONO-UNA-VEZ: a quien se le prometió el bono nunca se le dice «no le toca»; si quedó sin
      // entregar por el tope del día cuando confirmó, está pendiente («tope_ciudad»).
      motivo:
        | 'falta_listo'
        | 'tope_del_dia'
        | 'falta_celular'
        | 'en_camino'
        | 'en_espera'
        | 'tope_ciudad';
      monto: number;
      moneda: string;
    }
  | {
      estado: 'sin_derecho';
      motivo:
        | 'ciudad_sin_bono'
        | 'cuenta_anterior'
        | 'presupuesto_agotado'
        | 'sin_ciudad'
        | 'celular_ya_usado'
        | 'regalo_apagado'
        // C-BONO-PASA-A-CONDUCTOR: recibió sus 5 $ como cliente y ya los usó (o se le vencieron).
        | 'cobrado_como_cliente'
        // C-FIN-BONO-12DIC: cuenta creada desde el 12 dic 2026 (00:00 de Venezuela), o de antes con el
        // plazo para reclamarlo ya vencido.
        | 'bono_terminado'
        | 'plazo_vencido'
        // C-FLOTA-REGIMEN: está en la flota de un Socio de Flota (trabaja sin recargar).
        | 'en_flota';
      monto?: number;
      moneda?: string;
    };

const MESES = {
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
} as const;

/** «2026-12-01 15:55:00» (UTC, como lo guarda la base) → «1 dic 2026» / «Dec 1, 2026». */
function fechaCorta(fecha: string, idioma: 'es' | 'en'): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha);
  if (!m) return fecha;
  const [, a, mes, d] = m;
  const nombre = (idioma === 'en' ? MESES.en : MESES.es).at(Number(mes) - 1) ?? mes;
  return idioma === 'en' ? `${nombre} ${Number(d)}, ${a}` : `${Number(d)} ${nombre} ${a}`;
}

/** 500 USD-centavos → «5 USD»; otra moneda, con su formato. */
function cuanto(monto: number, moneda: string, idioma: 'es' | 'en'): string {
  if (moneda.toUpperCase() === 'USD')
    return `${monto % 100 === 0 ? monto / 100 : (monto / 100).toFixed(2)} USD`;
  return formatearMonto(monto, moneda, idioma);
}

/**
 * Las dos partes que se ven: la cabeza corta (la insignia: «Bono de bienvenida: 5 USD entregado») y
 * el detalle (la fecha o el motivo). `tono` es el color: verde entregado, ámbar pendiente, gris si no
 * le toca.
 */
export function partesBono(
  b: BonoBienvenida,
  idioma: 'es' | 'en',
): { cabeza: string; detalle: string; tono: 'hecho' | 'pendiente' | 'apagado' } {
  const en = idioma === 'en';
  const titulo = en ? 'Welcome bonus' : 'Bono de bienvenida';
  const valor = b.monto != null && b.moneda ? `${cuanto(b.monto, b.moneda, idioma)} ` : '';
  if (b.estado === 'entregado')
    return {
      tono: 'hecho',
      cabeza: en ? `${titulo}: ${valor}delivered` : `${titulo}: ${valor}entregado`,
      detalle:
        (en ? `on ${fechaCorta(b.fecha, idioma)}` : `el ${fechaCorta(b.fecha, idioma)}`) +
        (b.manual ? (en ? ' (given by the team)' : ' (dado a mano por el equipo)') : ''),
    };
  // C-BONO-FALTA-CELULAR (2 dic 2026, Richard por Gerencia): junto al saldo en cero se dice por qué,
  // con sus palabras: «Bono de 5 USD pendiente: falta confirmar su celular».
  if (b.estado === 'pendiente' && b.motivo === 'falta_celular') {
    const v = valor.trim();
    return {
      tono: 'pendiente',
      cabeza: en
        ? `${v ? `${v} bonus` : 'Bonus'} pending: phone not confirmed yet`
        : `Bono ${v ? `de ${v} ` : ''}pendiente: falta confirmar su celular`,
      detalle: en
        ? 'It arrives as soon as they confirm their phone with the code.'
        : 'Le llega apenas confirme su celular con el código.',
    };
  }
  if (b.estado === 'pendiente')
    return {
      tono: 'pendiente',
      cabeza: en ? `${titulo}: ${valor}pending` : `${titulo}: ${valor}pendiente`,
      detalle:
        b.motivo === 'falta_celular'
          ? en
            ? 'It arrives as soon as they confirm their phone with the code.'
            : 'Le llega apenas confirme su celular con el código.'
          : b.motivo === 'tope_ciudad'
            ? en
              ? 'Their city’s daily gift limit was full when they confirmed their phone; it hasn’t been delivered yet.'
              : 'Cuando confirmó su celular se había llenado el tope del día de su ciudad; todavía no se le entrega.'
            : b.motivo === 'en_espera'
              ? en
                ? 'Their city’s daily gift limit was full: they’re on the waiting list and it arrives on its own as soon as it fits.'
                : 'El tope del día de su ciudad estaba lleno: queda en espera y le llega solo apenas vuelva a caber.'
              : b.motivo === 'en_camino'
                ? en
                  ? 'Phone confirmed: it arrives within the next minute.'
                  : 'Celular confirmado: le llega en el próximo minuto.'
                : b.motivo === 'tope_del_dia'
                  ? en
                    ? 'Today’s limit for the city is full; it arrives when they go online once it fits again.'
                    : 'Hoy se llenó el tope diario de su ciudad; le llega al conectarse cuando vuelva a caber.'
                  : en
                    ? 'It arrives on its own once they’re ready to work (identity, license and vehicle approved) or when they go online.'
                    : 'Le llega solo cuando quede listo para trabajar (identidad, licencia y vehículo aprobados) o al conectarse.',
    };
  const detalle = {
    cuenta_anterior: en
      ? 'Their account is older than the city’s bonus. The team can give it with «Give the starter gift».'
      : 'Su cuenta es de antes de que su ciudad encendiera el bono. El equipo puede darlo a mano con «Dar regalo de arranque».',
    presupuesto_agotado: en
      ? 'The city’s bonus budget ran out.'
      : 'Se acabó el presupuesto del bono de su ciudad.',
    sin_ciudad: en ? 'Waiting for their city.' : 'Espera a que tenga su ciudad.',
    celular_ya_usado: en
      ? 'That phone number already received it on another account (one per phone).'
      : 'Ese celular ya lo recibió en otra cuenta (uno por número).',
    cobrado_como_cliente: en
      ? 'They already received it as a customer and used it (one per person).'
      : 'Ya lo recibió como cliente y lo usó (es uno solo por persona).',
    regalo_apagado: en
      ? 'The welcome gift for customers is turned off.'
      : 'El regalo de bienvenida de los clientes está apagado.',
    ciudad_sin_bono: en
      ? 'Their city has no welcome bonus turned on.'
      : 'Su ciudad no tiene el bono encendido.',
    bono_terminado: en
      ? 'The welcome gift has ended: this account was created afterwards.'
      : 'El regalo de bienvenida ya terminó: esta cuenta se creó después.',
    plazo_vencido: en
      ? 'The welcome gift has ended and the deadline to claim it has passed.'
      : 'El regalo de bienvenida ya terminó y venció el plazo para reclamarlo.',
    en_flota: en
      ? 'They are part of a Fleet Partner’s fleet: they work without topping up and pay each week.'
      : 'Está en la flota de un Socio de Flota: trabaja sin recargar y paga cada semana.',
  }[b.motivo];
  const cabeza =
    b.motivo === 'presupuesto_agotado'
      ? en
        ? `${titulo}: not delivered`
        : `${titulo}: no se entregó`
      : b.motivo === 'cobrado_como_cliente'
        ? en
          ? `${titulo}: received as a customer`
          : `${titulo}: recibido como cliente`
        : b.motivo === 'en_flota'
          ? en
            ? `${titulo}: in a fleet`
            : `${titulo}: en una flota`
          : b.motivo === 'bono_terminado' || b.motivo === 'plazo_vencido'
            ? en
              ? `${titulo}: ended`
              : `${titulo}: terminado`
            : en
              ? `${titulo}: not included`
              : `${titulo}: no le toca`;
  return { tono: 'apagado', cabeza, detalle };
}

/** La línea entera: «Bono de bienvenida: 5 USD entregado el 1 dic 2026», etc. */
export function textoBono(b: BonoBienvenida, idioma: 'es' | 'en'): string {
  const p = partesBono(b, idioma);
  return b.estado === 'entregado' ? `${p.cabeza} ${p.detalle}` : `${p.cabeza}. ${p.detalle}`;
}

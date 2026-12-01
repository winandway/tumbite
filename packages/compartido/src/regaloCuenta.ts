/**
 * C-REGALO-TODAS (1 dic 2026, decisión de Richard: «todas las cuentas deben de tener $5… la del cliente
 * y la de los conductores… independientemente si está activa o no… le debe salir una tarjeta regalo.
 * Y algo bonito allí»). La tarjeta regalo de Inicio y de Cuenta, en las dos apps. El servidor dice el
 * estado; aquí viven las palabras (es y en). Todos los países.
 */
export type PasoRegalo =
  | 'confirmar_celular'
  | 'ciudad'
  | 'telefono'
  | 'cara'
  | 'documento'
  | 'identidad'
  | 'vehiculo'
  | 'vehiculo_aprobado'
  | 'vehiculo_activo'
  | 'servicio'
  | 'zona'
  | 'papeles'
  | 'requisitos';

export type RegaloCuenta = {
  monto: number;
  moneda: string;
  /**
   * listo: ya está en su saldo y lo puede usar. por_usar: ya está en su saldo, pero le falta algo para
   * usarlo (el conductor que todavía no puede trabajar). por_recibir: le toca, le falta algo para
   * recibirlo (confirmar su celular).
   */
  estado: 'listo' | 'por_usar' | 'por_recibir';
  falta: PasoRegalo[];
  /** Hasta cuándo vale (si vence). */
  venceEn?: string | null;
};

const PASOS: Record<'es' | 'en', Record<PasoRegalo, string>> = {
  es: {
    confirmar_celular: 'confirmar tu celular',
    ciudad: 'elegir tu ciudad',
    telefono: 'confirmar tu celular',
    cara: 'tomarte la foto de la cara',
    documento: 'subir tu documento',
    identidad: 'que aprobemos tu identidad',
    vehiculo: 'registrar tu vehículo',
    vehiculo_aprobado: 'que aprobemos tu vehículo',
    vehiculo_activo: 'elegir tu vehículo en uso',
    servicio: 'que te habilitemos para un servicio',
    zona: 'elegir tu ciudad',
    papeles: 'subir tus papeles',
    requisitos: 'completar los requisitos de tu servicio',
  },
  en: {
    confirmar_celular: 'confirm your phone',
    ciudad: 'choose your city',
    telefono: 'confirm your phone',
    cara: 'take your face photo',
    documento: 'upload your ID',
    identidad: 'have us approve your identity',
    vehiculo: 'add your vehicle',
    vehiculo_aprobado: 'have us approve your vehicle',
    vehiculo_activo: 'choose the vehicle you’ll use',
    servicio: 'get enabled for a service',
    zona: 'choose your city',
    papeles: 'upload your documents',
    requisitos: 'complete your service requirements',
  },
};

/** 500 USD-centavos → «5 USD». */
export function montoRegalo(monto: number, moneda: string): string {
  const n = monto / 100;
  return `${Number.isInteger(n) ? n : n.toFixed(2)} ${moneda.toUpperCase()}`;
}

/** Lo que dice la tarjeta: el título grande y la línea de abajo. */
export function textosRegalo(
  r: RegaloCuenta,
  idioma: 'es' | 'en',
  quien: 'cliente' | 'conductor',
): { titulo: string; detalle: string; etiqueta: string } {
  const en = idioma === 'en';
  const valor = montoRegalo(r.monto, r.moneda);
  const nombres = new Map(Object.entries(en ? PASOS.en : PASOS.es));
  const pasos = [...new Set(r.falta.map((p) => nombres.get(p) ?? p))];
  const lista =
    pasos.length <= 1
      ? (pasos[0] ?? '')
      : `${pasos.slice(0, -1).join(', ')} ${en ? 'and' : 'y'} ${pasos.at(-1)}`;
  const titulo = en ? `You have ${valor} as a gift` : `Tienes ${valor} de regalo`;
  const etiqueta = en ? 'Divoox gift card' : 'Tarjeta regalo Divoox';
  if (r.estado === 'listo')
    return {
      titulo,
      etiqueta,
      detalle:
        quien === 'conductor'
          ? en
            ? 'It’s already in your balance: it covers the Divoox fee on your next trips.'
            : 'Ya está en tu saldo: cubre la comisión de Divoox de tus próximas carreras.'
          : en
            ? 'It’s already in your balance: use it on your next order or ride.'
            : 'Ya está en tu saldo: úsalo en tu próximo pedido o viaje.',
    };
  if (r.estado === 'por_usar')
    return {
      titulo,
      etiqueta,
      detalle: en
        ? `It’s already in your balance. To use it you still need to ${lista}.`
        : `Ya está en tu saldo. Para usarlo te falta ${lista}.`,
    };
  return {
    titulo,
    etiqueta,
    detalle: en
      ? `It’s waiting for you. To receive it you still need to ${lista}.`
      : `Te está esperando. Para recibirlo te falta ${lista}.`,
  };
}

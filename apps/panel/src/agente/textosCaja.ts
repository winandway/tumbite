/**
 * Paquete E (30 nov 2026): los textos nuevos del panel del Agente Divoox (PIN, caja, cierre del día,
 * liquidación semanal y anular una venta), en español e inglés.
 */
export const TEXTOS_CAJA = {
  es: {
    // C-BILLETERA-GANANCIAS
    irBilletera: 'Ver lo cobrado por tus ventas en «Mi billetera»',
    // PIN
    pinTitulo: 'Crea tu PIN de 4 números',
    pinAyuda:
      'Lo vas a escribir cada vez que pagues, vendas saldo, anules una venta o cierres el día. No lo compartas con nadie, ni con tus empleados.',
    pin: 'PIN',
    pinRepite: 'Repite el PIN',
    pinNoCoincide: 'Los dos PIN no coinciden.',
    pinGuardar: 'Guardar mi PIN',
    pinListo: 'Listo. Tu PIN quedó guardado.',
    pinConfirma: 'Escribe tu PIN para confirmar',
    // Medio de pago de la venta
    medio: '¿Cómo te pagó el conductor?',
    efectivo: 'Efectivo',
    pagoMovil: 'Pago móvil',
    // C-VENTA-DOS-MONEDAS: en qué moneda le pagó esta venta.
    moneda: '¿En qué moneda te pagó?',
    enDolares: 'Dólares',
    enBolivares: 'Bolívares',
    tasaDelDia: (tasa: string) =>
      `Tasa BCV de hoy: ${tasa} Bs por dólar. Queda fijada con esta venta.`,
    sinTasa: 'Todavía no hay tasa BCV de hoy. Cobra en dólares o espera unos minutos.',
    // Caja
    caja: 'Mi caja',
    cajaTitulo: 'Mi caja',
    hoy: 'Hoy',
    semana: 'Esta semana',
    mes: 'Este mes',
    vendido: 'Saldo vendido',
    ventas: (n: number) => (n === 1 ? '1 venta' : `${n} ventas`),
    pagado: 'Ganancias pagadas',
    pagos: (n: number) => (n === 1 ? '1 pago' : `${n} pagos`),
    enEfectivo: 'En efectivo',
    enPagoMovil: 'Por pago móvil',
    anulado: 'Anulado',
    fondo: 'Fondo para pagar',
    comision: 'Tu comisión ganada esta semana',
    comisionPorcentaje: (p: string) => `${p} de lo vendido`,
    porLiquidar: 'Por liquidar a Divoox',
    porLiquidarAyuda: 'Lo vendido que todavía no entregaste, menos tu comisión.',
    cerrarDia: 'Cerrar el día',
    cerrarDiaAyuda:
      'Guarda la foto de tu caja de hoy: lo vendido, lo pagado, el efectivo y el pago móvil. Cuenta tu efectivo y compáralo con esta foto.',
    cerrando: 'Cerrando…',
    diaCerrado: 'Día cerrado',
    diaCerradoAyuda: (h: string) =>
      `Cerraste el día a las ${h}. Lo que vendas después cuenta para mañana en tu caja de la semana.`,
    cierres: 'Tus últimos cierres',
    liquidaciones: 'Liquidaciones semanales',
    liquidacionesAyuda:
      'Cada lunes se arma la liquidación de la semana anterior (lunes a domingo). Divoox la marca pagada con la referencia de tu entrega.',
    semanaDel: (d: string) => `Semana del ${d}`,
    pendiente: 'Por pagar',
    pagada: 'Pagada',
    referencia: (r: string) => `Referencia ${r}`,
    sinLiquidaciones: 'Todavía no tienes liquidaciones.',
    sinCierres: 'Todavía no has cerrado ningún día.',
    // Anular
    anular: 'Anular',
    anularTitulo: 'Anular esta venta',
    anularAyuda:
      'Solo en los primeros 10 minutos y si el conductor no usó ese saldo. Devuélvele su dinero en la mano. Si la venta viene de un pago reportado en «Recargas», la recarga vuelve a esperar allí para que la confirmes con el monto correcto.',
    anularConfirma: 'Sí, anular la venta',
    anulando: 'Anulando…',
    anulada: 'Anulada',
    volver: 'Volver',
    // Guía
    guia: [
      {
        titulo: 'Tu PIN',
        pasos: [
          'La primera vez que entras, crea tu PIN de 4 números.',
          'Lo escribes al pagar, al vender saldo, al anular una venta y al cerrar el día.',
          'Si te equivocas cinco veces seguidas, tu panel se bloquea. Divoox lo reactiva.',
        ],
      },
      {
        titulo: 'Anular una venta',
        pasos: [
          'Abre Historial y toca Anular en la venta.',
          'Solo se puede en los primeros 10 minutos y si el conductor no usó el saldo.',
          'Escribe tu PIN. El saldo sale de su cuenta y le devuelves su dinero.',
        ],
      },
      {
        titulo: 'Tu caja y el cierre del día',
        pasos: [
          'En Mi caja ves lo vendido hoy, esta semana y este mes, en efectivo y por pago móvil.',
          'Al terminar el día toca Cerrar el día y escribe tu PIN.',
          'Cada lunes se arma tu liquidación de la semana. Entrega lo vendido y Divoox la marca pagada con su referencia.',
        ],
      },
    ],
  },
  en: {
    irBilletera: 'See what you collected from your sales in “My wallet”',
    pinTitulo: 'Create your 4-digit PIN',
    pinAyuda:
      'You will type it every time you pay out, sell balance, reverse a sale or close the day. Do not share it with anyone, not even your staff.',
    pin: 'PIN',
    pinRepite: 'Repeat the PIN',
    pinNoCoincide: 'The two PINs do not match.',
    pinGuardar: 'Save my PIN',
    pinListo: 'Done. Your PIN is saved.',
    pinConfirma: 'Type your PIN to confirm',
    medio: 'How did the driver pay you?',
    efectivo: 'Cash',
    pagoMovil: 'Mobile payment',
    moneda: 'Which currency did they pay in?',
    enDolares: 'Dollars',
    enBolivares: 'Bolívares',
    tasaDelDia: (tasa: string) =>
      `Today's BCV rate: ${tasa} Bs per dollar. It is locked in with this sale.`,
    sinTasa: "Today's BCV rate is not in yet. Take dollars or wait a few minutes.",
    caja: 'My register',
    cajaTitulo: 'My register',
    hoy: 'Today',
    semana: 'This week',
    mes: 'This month',
    vendido: 'Balance sold',
    ventas: (n: number) => (n === 1 ? '1 sale' : `${n} sales`),
    pagado: 'Earnings paid out',
    pagos: (n: number) => (n === 1 ? '1 payout' : `${n} payouts`),
    enEfectivo: 'In cash',
    enPagoMovil: 'By mobile payment',
    anulado: 'Reversed',
    fondo: 'Payout float',
    comision: 'Commission earned this week',
    comisionPorcentaje: (p: string) => `${p} of sales`,
    porLiquidar: 'To settle with Divoox',
    porLiquidarAyuda: 'What you sold and have not handed over yet, minus your commission.',
    cerrarDia: 'Close the day',
    cerrarDiaAyuda:
      'Saves a snapshot of today’s register: sales, payouts, cash and mobile payments. Count your cash and compare it with this snapshot.',
    cerrando: 'Closing…',
    diaCerrado: 'Day closed',
    diaCerradoAyuda: (h: string) =>
      `You closed the day at ${h}. Anything you sell afterwards counts in this week’s register.`,
    cierres: 'Your latest day closings',
    liquidaciones: 'Weekly settlements',
    liquidacionesAyuda:
      'Every Monday the settlement for the previous week (Monday to Sunday) is created. Divoox marks it paid with your hand-over reference.',
    semanaDel: (d: string) => `Week of ${d}`,
    pendiente: 'Pending',
    pagada: 'Paid',
    referencia: (r: string) => `Reference ${r}`,
    sinLiquidaciones: 'You have no settlements yet.',
    sinCierres: 'You have not closed any day yet.',
    anular: 'Reverse',
    anularTitulo: 'Reverse this sale',
    anularAyuda:
      'Only within the first 10 minutes and if the driver has not used that balance. Give the driver their money back. If the sale comes from a payment reported in “Top-ups”, the top-up goes back there so you can confirm it with the right amount.',
    anularConfirma: 'Yes, reverse the sale',
    anulando: 'Reversing…',
    anulada: 'Reversed',
    volver: 'Back',
    guia: [
      {
        titulo: 'Your PIN',
        pasos: [
          'The first time you sign in, create your 4-digit PIN.',
          'You type it to pay out, sell balance, reverse a sale and close the day.',
          'Five wrong PINs in a row lock your panel. Divoox unlocks it.',
        ],
      },
      {
        titulo: 'Reverse a sale',
        pasos: [
          'Open History and tap Reverse on the sale.',
          'Only within the first 10 minutes and if the driver has not used the balance.',
          'Type your PIN. The balance leaves the driver’s account and you give their money back.',
        ],
      },
      {
        titulo: 'Your register and closing the day',
        pasos: [
          'My register shows what you sold today, this week and this month, in cash and by mobile payment.',
          'At the end of the day tap Close the day and type your PIN.',
          'Every Monday your weekly settlement is created. Hand over what you sold and Divoox marks it paid with its reference.',
        ],
      },
    ],
  },
};

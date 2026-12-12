import type { Idioma } from '@tumbite/compartido';

/** Textos de las pantallas «como los grandes» del repartidor (18 oct 2026). */
const es = {
  oferta: {
    titulo: 'Nueva oferta',
    garantizado: 'Ganancia garantizada',
    // C-PRECIO-PROTAGONISTA: la etiqueta de lo que cobra en mano, arriba de la cifra grande.
    enEfectivo: 'Cobras en efectivo al cliente',
    porTransferencia: 'El cliente te paga por transferencia',
    propinaAparte: 'Sin la propina: la propina en efectivo es tuya y va aparte.',
    adelantas: 'Pagas {monto} en el local con tu dinero y lo recuperas al cobrar.',
    conPropina: 'incluye propina de',
    bono: 'Incluye un bono de',
    bonoPico: 'Incluye pago por hora pico de',
    alLocal: 'hasta el local',
    total: 'viaje total',
    minutos: 'min aprox.',
    articulos: 'artículos',
    articulo: 'artículo',
    listoEn: 'listo en',
    listoYa: 'ya está listo',
    recoger: 'Recoger en',
    entregar: 'Entregar en',
    aceptar: 'Aceptar',
    rechazar: 'No, gracias',
    segundos: 's para decidir',
    vence: 'Si no respondes, pasa al siguiente conductor.',
    sinCastigo: 'Rechazar no te baja de nivel.',
  },
  calif: {
    titulo: 'Mis calificaciones',
    clientes: 'Calificación de clientes',
    clientesAyuda: 'Promedio de estrellas de tus últimas 100 entregas calificadas.',
    aceptacion: 'Tasa de aceptación',
    aceptacionAyuda: 'Ofertas aceptadas de las últimas 100 (dejar vencer cuenta como rechazo).',
    finalizacion: 'Tasa de finalización',
    finalizacionAyuda: 'Pedidos entregados de los que aceptaste (soltar uno cuenta en contra).',
    puntualidad: 'Puntualidad',
    puntualidadAyuda: 'Entregas dentro de la hora prometida al cliente.',
    treinta: 'Entregas en 30 días',
    totales: 'Entregas totales',
    sinDatos: 'Todavía no hay datos: empieza con tu primera entrega.',
    referencia: 'Referencia del mercado',
    minimoEstrellas: 'Las grandes apps piden 4,2 o más.',
    minimoFinalizacion: 'Las grandes apps piden 90 % o más.',
    sinMinimo: 'Sin mínimo; cuenta para tu nivel.',
    de: 'de',
    calificadas: 'calificadas',
  },
  gan: {
    titulo: 'Ganancias',
    base: 'Pago base',
    bonos: 'Bonos',
    propinas: 'Propinas',
    propinaPosterior: 'propina después de entregar',
    total: 'Total',
    entregas: 'entregas',
    detalle: 'Ver desglose',
    cerrar: 'Cerrar',
    sin: 'Todavía no hay entregas en este periodo.',
    garantia: 'El pago base nunca cambia por la propina.',
    planilla: 'Exportar en planilla (CSV)',
    enMano: 'Carreras cobradas en mano',
    enManoAyuda: 'Lo que te pagó el pasajero directamente. No pasa por tu billetera.',
  },
  avisos: {
    titulo: 'Tus avisos',
    sin: 'No tienes avisos por ahora. Aquí verás pedidos listos, cancelaciones, cambios de dirección y propinas.',
    pedido_listo: 'Pedido listo para recoger',
    cancelado_por_restaurante: 'El restaurante canceló el pedido',
    cancelado_por_cliente: 'El cliente canceló el pedido',
    direccion_cambiada: 'Cambió la dirección de entrega',
    excepcion_autorizada: 'Soporte autorizó tu entrega sin GPS',
    propina_posterior: 'Propina después de entregar',
    saldo_recargado: 'Te recargamos saldo',
    ofertas_vencidas: 'Ofertas que se te vencieron hoy',
    foto_control: 'Te toca la foto de control',
    quedasLibre: 'Quedas libre para el siguiente pedido.',
  },
  pausa: {
    pausar: 'Pausar ofertas',
    reanudar: 'Reanudar ofertas',
    // C-CONECTAR-DESLIZANDO: volver de la pausa también se desliza.
    deslizarReanudar: 'Desliza para reanudar ofertas',
    confirmarReanudar: '¿Reanudar? Te volverán a llegar ofertas.',
    enPausa: 'En pausa: conectado, sin recibir ofertas',
    fueraZona:
      'Estás fuera de nuestra zona de cobertura. Quedaste conectado, pero aquí no llegan ofertas.',
  },
  pedido: {
    llegue: 'Llegué al restaurante',
    // C-PASOS-DESLIZANDO: llegar al restaurante se desliza (como DoorDash Dasher).
    deslizarLlegue: 'Desliza al llegar al restaurante',
    confirmarLlegue: { pregunta: '¿Llegaste al restaurante?', si: 'Llegué', no: 'Cancelar' },
    llegueOk: 'Llegada registrada. El restaurante ya sabe que estás aquí.',
    llegueLejos: 'Todavía estás a {m} m del local. El botón funciona a menos de 200 m.',
    noListo: 'El pedido no está listo',
    noListoOk: 'Avisamos al restaurante y quedó registrado: la espera no cuenta en tu contra.',
    ayuda: 'Ayuda con este pedido',
    emergencia: 'Emergencia',
    emergenciaAyuda: 'Llama al 911. Divoox queda avisado.',
    cobrar: 'Cobra al cliente',
    cobrarEfectivo: 'El cliente paga en efectivo. Sin la propina, debe darte:',
    cobrarTransfer:
      'El cliente te transfiere a tu cuenta publicada. Sin la propina, debe llegarte:',
    recibi: 'Lo que recibiste (sin la propina)',
    cobre: 'Cobré',
    noPago: 'El cliente no pagó',
    sinLugarSeguro:
      'Este pedido se cobra en mano: no se deja en un lugar seguro. Si el cliente no aparece, toca «El cliente no pagó».',
    noPagoConfirmar:
      '¿Seguro? El pedido se cancela, el cliente queda con deuda y tu comisión apartada vuelve a tu saldo. Lleva la comida de vuelta al restaurante.',
    cobroOk: 'Cobro registrado. Lo confirmaste tú; si fue transferencia, revísala en tu banco.',
    propinaAparte: 'La propina en efectivo es tuya y no se cuenta aquí.',
    // C-CUPON-DIVOOX: el cliente usó un regalo que paga Divoox (el monto a cobrar ya lo descuenta).
    divooxTePaga:
      'Divoox te paga {monto} por el regalo del cliente. Va a tus ganancias al cerrar el cobro.',
    // C-PAGO-DIVIDIDO: el cliente pagó parte con su Saldo Divoox y divide el resto.
    saldoTePaga:
      'El cliente pagó {monto} con su Saldo Divoox: Divoox te lo paga. Va a tus ganancias al cerrar el cobro.',
    partePagoMovil: 'Por Pago Móvil · confírmalo primero',
    parteMovilOk: 'Pago Móvil confirmado. Ahora escribe lo que recibiste en efectivo.',
    parteMovilNo:
      'Anotamos que no llegó el Pago Móvil. Ahora escribe lo que recibiste en efectivo.',
    parteEfectivo: 'En efectivo',
    transferPendiente: 'La transferencia aún no me llega',
    transferPendienteOk:
      'Quedó anotado. Puedes entregar; cuando la veas en tu banco, confirma lo que llegó (o 0 si no llegó).',
    // C-COMIDA-VE-CIRCUITO (13 nov 2026): pago móvil, igual que en los viajes.
    pagoMovilSi: 'Sí, me llegó el pago móvil',
    pagoMovilNo: 'No me llegó',
    pagoMovilNoOk:
      'Abrimos un caso para soporte. Si te llega en los próximos 30 minutos, toca «Sí, me llegó».',
  },
  local: {
    titulo: 'Paga la comida en el restaurante',
    paga: 'Paga en el mostrador:',
    explica:
      'Es la comida ({comida}) menos la comisión de Divoox. La pagas con tu dinero; el cliente te la devuelve al recibir.',
    efectivo: 'Efectivo',
    tarjeta: 'Mi tarjeta',
    cuantoPagaste: 'Lo que pagaste',
    importeTicket: 'Total del ticket del restaurante',
    registrar: 'Registrar el pago',
    registrado: 'Pago registrado.',
    resumen: 'Pagaste {pagado} con {metodo}. El ticket dice {ticket}.',
    conDiferencia: 'Hay una diferencia con lo que esperaba la app: soporte la revisará.',
    entregaTicket: 'Entrega el ticket al cliente junto con el pedido.',
    tuDinero: 'Divoox no presta ni pone este dinero: es tu capital de trabajo.',
    montoInvalido: 'Escribe los dos montos.',
    fotoTicket: 'Tomar foto del ticket (opcional)',
    fotoTicketOk: 'Foto del ticket guardada.',
  },
  fondo: {
    titulo: 'Divoox está activo',
    cuerpo: 'Seguimos mandando tu ubicación mientras estás conectado.',
    explicacion: {
      titulo: 'Usamos tu ubicación',
      cuerpo:
        'Para ofrecerte pedidos y viajes cerca y para que el cliente vea por dónde vas, Divoox usa tu ubicación mientras estás conectado o tienes una entrega en curso, también con la pantalla apagada. Verás un aviso fijo mientras esté activa. Al desconectarte, deja de usarse.',
      seguir: 'Continuar',
      ahoraNo: 'Ahora no',
    },
  },
  edad: {
    documentos: { licencia: 'Licencia', pasaporte: 'Pasaporte', otro: 'Otro documento' } as Record<
      string,
      string
    >,
    ultimos4: 'Últimos 4 dígitos del documento',
    nombre: 'Nombre de quien recibe (como en el documento)',
    ayuda:
      'Queda en la evidencia de la entrega. Si la persona es menor o no muestra documento, no entregues.',
  },
  prepago: {
    titulo: 'Saldo para comisiones',
    // C-SALDO-EN-INICIO (19 nov 2026): la tarjeta del saldo en el inicio de Driver.
    inicioTitulo: 'Tu saldo para comisiones',
    inicioRecargar: 'Recargar saldo',
    inicioVer: 'Ver mi saldo',
    inicioRegalo: (m: string, f: string) => `Incluye ${m} de regalo de Divoox · vence el ${f}`,
    inicioBajo: 'Tu saldo se está acabando. Recarga para seguir recibiendo trabajo.',
    inicioSin:
      'Sin saldo no te llegan carreras ni pedidos que se cobran en mano. Recarga para volver a recibirlos.',
    // C-COMIDA-VE-QUIEN-PAGA (23 nov 2026): cuando la comida no le cobra nada del saldo.
    inicioSinCarreras: 'Sin saldo no te llegan carreras. Recarga para volver a recibirlas.',
    comidaEnvioEntero:
      'En los pedidos de comida cobras el envío entero: Divoox no te descuenta nada y no necesitas saldo para recibirlos.',
    ayuda:
      'La comisión de Divoox de las carreras y los pedidos que cobras en mano sale de este saldo. Se aparta al aceptar y se cobra al terminar; sin saldo no te llegan. Recarga con un código de un punto de venta o con el equipo de Divoox de tu ciudad.',
    disponible: 'Disponible',
    reservado: 'Apartado en carreras y pedidos',
    codigo: 'Código de recarga',
    canjear: 'Recargar con el código',
    // C-SALDO-CONDUCTOR: el historial de saldo. Pasar ganancias al saldo vive en pasarASaldo (C-GANANCIAS-A-SALDO).
    // C-CREDITO-CONDUCTOR: lo que Divoox presta es la comisión, nunca el precio del viaje.
    creditoAyuda: (m: string) =>
      `Si tu saldo no alcanza, Divoox te presta la comisión de tus carreras (no el precio del viaje) hasta ${m}. Tus ganancias la pagan primero.`,
    regalosEnRevision: 'Divoox está revisando este regalo',
    regalosEnRevisionAyuda:
      'No pudimos comprobar el recorrido de un viaje con regalo. Nuestro equipo lo revisa y te avisamos; no tienes que hacer nada.',
    cargasTitulo: 'Cargas y regalos de saldo',
    tipoCarga: {
      manual: 'Carga del equipo de Divoox',
      regalo_nuevo: 'Regalo de arranque',
      regalo_a_saldo: 'Carreras pagadas con promoción, pasadas a tu saldo',
      // C-AGENTE-DIVOOX: saldo comprado en efectivo a un Agente Divoox.
      agente: 'Recarga con tu Gerente de Zona',
    } as Record<string, string>,
    canjeado: 'Recarga acreditada.',
    sinSaldo: 'Sin saldo no recibes pedidos en efectivo.',
    // C-SALDO-CARRERAS (13 nov 2026): el aproximado se dice como aproximado.
    carreras: (n: number) =>
      n === 1 ? 'Te alcanza para más o menos 1 carrera.' : `Te alcanza para unas ${n} carreras.`,
    carrerasAyuda: (comision: string) =>
      `Calculado con la comisión de un viaje típico de 5 km (${comision}). Es un aproximado.`,
    saldoBajo: 'Tu saldo se está acabando. Recarga para seguir recibiendo carreras.',
    sinSaldoViajes: 'Sin saldo no recibes carreras. Recarga en un punto de venta autorizado.',
    // C-COMIDA-VE-CIRCUITO (13 nov 2026): lo mismo para los pedidos de comida cobrados en mano.
    pedidos: (n: number) =>
      n === 1 ? 'Te alcanza para más o menos 1 pedido.' : `Te alcanza para unos ${n} pedidos.`,
    pedidosAyuda: (comision: string) =>
      `Calculado con la comisión de un pedido típico de comida (${comision}). Es un aproximado.`,
    sinSaldoPedidos:
      'Sin saldo no recibes pedidos en efectivo ni por pago móvil. Recarga en un punto de venta autorizado.',
  },
  ayuda: {
    titulo: '¿Qué pasa?',
    motivos: {
      local_cerrado: 'El restaurante está cerrado',
      pedido_incorrecto: 'El pedido está incorrecto o incompleto',
      no_encuentro: 'No encuentro la dirección',
      accidente: 'Tuve un accidente o un problema con el vehículo',
      otro: 'Otro problema',
    } as Record<string, string>,
    detalle: 'Cuéntanos más (opcional)',
    enviar: 'Enviar a soporte',
    listo: 'Soporte recibió tu reporte y te responde en tu conversación.',
    cancelar: 'Cancelar',
  },
  alta: {
    titulo: 'Empieza a repartir',
    intro: 'Cuatro pasos y recibes tu primera oferta.',
    pasos: {
      datos: 'Tus datos y tu vehículo',
      documentos: 'Tu documento y tu foto',
      antecedentes: 'Verificación de antecedentes',
      banco: 'Tu cuenta para cobrar',
    } as Record<string, string>,
    estado: {
      listo: 'Listo',
      pendiente: 'Pendiente',
      revision: 'En revisión',
      rechazado: 'Revisar',
      pronto: 'Se activa pronto',
    } as Record<string, string>,
    completo: '¡Todo listo! Conéctate y te llegará la primera oferta.',
    ir: 'Ir',
  },
};
type T = typeof es;
const en: T = {
  oferta: {
    titulo: 'New offer',
    garantizado: 'Guaranteed earnings',
    enEfectivo: 'Collect in cash from the customer',
    porTransferencia: 'The customer pays you by transfer',
    propinaAparte: 'Tip not included: a cash tip is yours and comes on top.',
    adelantas: 'You pay {monto} at the store with your own money and get it back when you collect.',
    conPropina: 'includes a tip of',
    bono: 'Includes a bonus of',
    bonoPico: 'Includes Peak Pay of',
    alLocal: 'to the store',
    total: 'total trip',
    minutos: 'min approx.',
    articulos: 'items',
    articulo: 'item',
    listoEn: 'ready in',
    listoYa: 'ready now',
    recoger: 'Pick up at',
    entregar: 'Deliver to',
    aceptar: 'Accept',
    rechazar: 'No, thanks',
    segundos: 's to decide',
    vence: 'If you don’t answer, it goes to the next driver.',
    sinCastigo: 'Declining doesn’t lower your level.',
  },
  calif: {
    titulo: 'My ratings',
    clientes: 'Customer rating',
    clientesAyuda: 'Average stars from your last 100 rated deliveries.',
    aceptacion: 'Acceptance rate',
    aceptacionAyuda:
      'Offers accepted out of the last 100 (letting one expire counts as a decline).',
    finalizacion: 'Completion rate',
    finalizacionAyuda:
      'Orders delivered out of the ones you accepted (dropping one counts against you).',
    puntualidad: 'On-time rate',
    puntualidadAyuda: 'Deliveries within the time promised to the customer.',
    treinta: 'Deliveries in 30 days',
    totales: 'Lifetime deliveries',
    sinDatos: 'No data yet: it starts with your first delivery.',
    referencia: 'Market reference',
    minimoEstrellas: 'The big apps ask for 4.2 or higher.',
    minimoFinalizacion: 'The big apps ask for 90% or higher.',
    sinMinimo: 'No minimum; it counts toward your level.',
    de: 'of',
    calificadas: 'rated',
  },
  gan: {
    titulo: 'Earnings',
    base: 'Base pay',
    bonos: 'Bonuses',
    propinas: 'Tips',
    propinaPosterior: 'tip after delivery',
    total: 'Total',
    entregas: 'deliveries',
    detalle: 'See breakdown',
    cerrar: 'Close',
    sin: 'No deliveries in this period yet.',
    garantia: 'Base pay never changes because of the tip.',
    planilla: 'Export as a spreadsheet (CSV)',
    enMano: 'Trips collected in hand',
    enManoAyuda: 'What the passenger paid you directly. It does not go through your wallet.',
  },
  avisos: {
    titulo: 'Your notifications',
    sin: 'No notifications right now. Ready orders, cancellations, address changes, and tips will show up here.',
    pedido_listo: 'Order ready for pickup',
    cancelado_por_restaurante: 'The restaurant canceled the order',
    cancelado_por_cliente: 'The customer canceled the order',
    direccion_cambiada: 'Delivery address changed',
    excepcion_autorizada: 'Support approved your delivery without GPS',
    propina_posterior: 'Tip after delivery',
    saldo_recargado: 'Balance added',
    ofertas_vencidas: 'Offers that expired on you today',
    foto_control: 'Time for your check-in photo',
    quedasLibre: 'You’re free for the next order.',
  },
  pausa: {
    pausar: 'Pause offers',
    reanudar: 'Resume offers',
    deslizarReanudar: 'Slide to resume offers',
    confirmarReanudar: 'Resume? Offers will start coming in again.',
    enPausa: 'Paused: online, not receiving offers',
    fueraZona: 'You’re outside our coverage area. You’re online, but no offers arrive here.',
  },
  pedido: {
    llegue: 'I’m at the restaurant',
    deslizarLlegue: 'Slide when you reach the restaurant',
    confirmarLlegue: { pregunta: 'Are you at the restaurant?', si: 'I’m here', no: 'Cancel' },
    llegueOk: 'Arrival recorded. The restaurant knows you’re here.',
    llegueLejos: 'You’re still {m} m from the store. The button works within 200 m.',
    noListo: 'Order isn’t ready',
    noListoOk: 'We told the restaurant and it’s on record: the wait doesn’t count against you.',
    ayuda: 'Help with this order',
    emergencia: 'Emergency',
    emergenciaAyuda: 'Calls 911. Divoox is notified.',
    cobrar: 'Collect from the customer',
    cobrarEfectivo: 'The customer pays in cash. Without the tip, they owe you:',
    cobrarTransfer:
      'The customer transfers to your published account. Without the tip, you should receive:',
    recibi: 'What you received (without the tip)',
    cobre: 'Collected',
    noPago: 'The customer didn’t pay',
    sinLugarSeguro:
      'This order is paid in person, so it can’t be left in a safe place. If the customer doesn’t show up, tap “The customer didn’t pay.”',
    noPagoConfirmar:
      'Are you sure? The order is canceled, the customer gets a debt and your reserved fee goes back to your balance. Take the food back to the restaurant.',
    cobroOk: 'Payment recorded. You confirmed it; if it was a transfer, check it in your bank.',
    propinaAparte: 'A cash tip is yours and isn’t counted here.',
    divooxTePaga:
      'Divoox pays you {monto} for the customer’s gift. It goes to your earnings once the payment is closed.',
    // C-PAGO-DIVIDIDO
    saldoTePaga:
      'The customer paid {monto} with their Divoox Balance: Divoox pays it to you. It goes to your earnings once the payment is closed.',
    partePagoMovil: 'By Pago Móvil · confirm it first',
    parteMovilOk: 'Pago Móvil confirmed. Now enter what you got in cash.',
    parteMovilNo: 'We noted the Pago Móvil didn’t arrive. Now enter what you got in cash.',
    parteEfectivo: 'In cash',
    transferPendiente: 'The transfer hasn’t reached me yet',
    transferPendienteOk:
      'Noted. You can deliver; when you see it in your bank, confirm what arrived (or 0 if it didn’t).',
    pagoMovilSi: 'Yes, the mobile payment arrived',
    pagoMovilNo: 'It didn’t arrive',
    pagoMovilNoOk:
      'We opened a case for support. If it arrives in the next 30 minutes, tap «Yes, it arrived».',
  },
  local: {
    titulo: 'Pay for the food at the restaurant',
    paga: 'Pay at the counter:',
    explica:
      'It’s the food ({comida}) minus Divoox’s fee. You pay with your own money; the customer pays you back on delivery.',
    efectivo: 'Cash',
    tarjeta: 'My card',
    cuantoPagaste: 'What you paid',
    importeTicket: 'Restaurant receipt total',
    registrar: 'Record the payment',
    registrado: 'Payment recorded.',
    resumen: 'You paid {pagado} by {metodo}. The receipt says {ticket}.',
    conDiferencia: 'There’s a difference from what the app expected: support will review it.',
    entregaTicket: 'Hand the receipt to the customer with the order.',
    tuDinero: 'Divoox doesn’t lend or put up this money: it’s your working capital.',
    montoInvalido: 'Enter both amounts.',
    fotoTicket: 'Take a photo of the receipt (optional)',
    fotoTicketOk: 'Receipt photo saved.',
  },
  fondo: {
    titulo: 'Divoox is active',
    cuerpo: 'We keep sending your location while you’re online.',
    explicacion: {
      titulo: 'We use your location',
      cuerpo:
        'To offer you nearby orders and rides and to let the customer see where you are, Divoox uses your location while you’re online or have a delivery in progress, even with the screen off. You’ll see an ongoing notification while it’s active. When you go offline, it stops.',
      seguir: 'Continue',
      ahoraNo: 'Not now',
    },
  },
  edad: {
    documentos: { licencia: 'Driver’s license', pasaporte: 'Passport', otro: 'Other ID' } as Record<
      string,
      string
    >,
    ultimos4: 'Last 4 digits of the ID',
    nombre: 'Name of the person receiving (as on the ID)',
    ayuda:
      'It stays in the delivery evidence. If the person is underage or shows no ID, don’t deliver.',
  },
  prepago: {
    titulo: 'Balance for fees',
    inicioTitulo: 'Your balance for fees',
    inicioRecargar: 'Top up balance',
    inicioVer: 'View my balance',
    inicioRegalo: (m: string, f: string) => `Includes ${m} Divoox gift · expires ${f}`,
    inicioBajo: 'Your balance is running low. Top up to keep getting work.',
    inicioSin:
      'Without balance you won’t get trips or orders paid in person. Top up to start receiving them again.',
    inicioSinCarreras: 'Without balance you won’t get trips. Top up to start receiving them again.',
    comidaEnvioEntero:
      'On food orders you keep the whole delivery fee: Divoox takes nothing and you need no balance to receive them.',
    ayuda:
      'The Divoox fee for the trips and orders you collect in person comes out of this balance. It’s set aside when you accept and charged when you finish; without balance you don’t get them. Top up with a sales point code or through the Divoox team in your city.',
    disponible: 'Available',
    reservado: 'Set aside in trips and orders',
    codigo: 'Top-up code',
    canjear: 'Top up with the code',
    creditoAyuda: (m: string) =>
      `If your balance runs short, Divoox covers the fee for your rides (not the trip price) up to ${m}. Your earnings pay it back first.`,
    regalosEnRevision: 'Divoox is reviewing this gift',
    regalosEnRevisionAyuda:
      'We couldn’t confirm the route of a trip with a gift. Our team is reviewing it and will let you know; there’s nothing you need to do.',
    cargasTitulo: 'Balance top-ups and gifts',
    tipoCarga: {
      manual: 'Top-up from the Divoox team',
      regalo_nuevo: 'Starter gift',
      regalo_a_saldo: 'Trips paid with a promotion, moved to your balance',
      agente: 'Top-up with your Zone Manager',
    } as Record<string, string>,
    canjeado: 'Top-up credited.',
    sinSaldo: 'Without balance you won’t get cash orders.',
    carreras: (n: number) =>
      n === 1 ? 'Enough for about 1 ride.' : `Enough for about ${n} rides.`,
    carrerasAyuda: (comision: string) =>
      `Based on the fee for a typical 5 km ride (${comision}). It’s an estimate.`,
    saldoBajo: 'Your balance is running low. Top up to keep getting rides.',
    sinSaldoViajes: 'Without balance you won’t get rides. Top up at an authorized sales point.',
    pedidos: (n: number) =>
      n === 1 ? 'Enough for about 1 order.' : `Enough for about ${n} orders.`,
    pedidosAyuda: (comision: string) =>
      `Based on the fee for a typical food order (${comision}). It’s an estimate.`,
    sinSaldoPedidos:
      'Without balance you won’t get cash or mobile payment orders. Top up at an authorized sales point.',
  },
  ayuda: {
    titulo: 'What’s going on?',
    motivos: {
      local_cerrado: 'The restaurant is closed',
      pedido_incorrecto: 'The order is wrong or incomplete',
      no_encuentro: 'I can’t find the address',
      accidente: 'I had an accident or a vehicle problem',
      otro: 'Something else',
    },
    detalle: 'Tell us more (optional)',
    enviar: 'Send to support',
    listo: 'Support got your report and will reply in your conversation.',
    cancelar: 'Cancel',
  },
  alta: {
    titulo: 'Start delivering',
    intro: 'Four steps and you get your first offer.',
    pasos: {
      datos: 'Your details and vehicle',
      documentos: 'Your ID and photo',
      antecedentes: 'Background check',
      banco: 'Your payout account',
    },
    estado: {
      listo: 'Done',
      pendiente: 'Pending',
      revision: 'In review',
      rechazado: 'Review',
      pronto: 'Coming soon',
    },
    completo: 'All set! Go online and your first offer will come.',
    ir: 'Go',
  },
};
export const textosGrandes = (i: Idioma): T => (i === 'en' ? en : es);

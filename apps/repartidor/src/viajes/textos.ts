/** Textos de los viajes de Moto en Divoox Driver (M4), en español e inglés. */
export const TEXTOS_VIAJE = {
  es: {
    oferta: {
      titulo: 'Nuevo viaje en Moto',
      tituloCarro: 'Nuevo viaje en Carro',
      // C-CARRO-CATEGORIAS, C-CARRO-DINAMICA y C-VIAJE-PARADAS (14 nov 2026).
      tituloCategoria: {
        comfort: 'Nuevo viaje en Carro Comfort',
        premium: 'Nuevo viaje en Carro Premium',
        xl: 'Nuevo viaje en Camioneta',
      } as Record<string, string>,
      dinamica: 'Tarifa dinámica',
      dinamicaAyuda: 'Ya está incluida en lo que ganas.',
      // C-PRECIO-ZONA
      precioZona: 'Precio de la zona',
      precioZonaAyuda: 'El precio fijo que se cobra en la zona para este trayecto.',
      idaVuelta: 'Ida y vuelta: esperas en el destino y vuelves al punto de recogida.',
      conParadas: (n: number) => (n === 1 ? 'Con 1 parada' : `Con ${n} paradas`),
      // C-VIAJE-PROGRAMADO: la oferta de una reserva dice para cuándo.
      programado: 'Viaje programado para',
      ganas: 'Ganas',
      recogida: 'hasta la recogida',
      viaje: 'de viaje',
      minutos: 'min',
      enEfectivo: 'Cobras en efectivo al terminar',
      // C-PAGO-DIVIDIDO: el cobro en dos partes.
      partePagoMovil: 'Por Pago Móvil',
      parteEfectivo: 'En efectivo',
      // C-OFERTA-SIN-COBRO: el regalo de Divoox cubre todo el viaje.
      noCobrasEnMano: 'No cobras nada en mano: este viaje lo paga Divoox.',
      regaloOfertaTodo: 'Regalo de Divoox para el pasajero: Divoox te paga {monto}.',
      // C-BS-EN-MANO: lo que cobra en mano, en dólares y en bolívares.
      cobraEnMano: 'Cobras en mano',
      // C-CUPON-DIVOOX: el pasajero trae un regalo que paga Divoox.
      regaloOferta:
        'Con regalo de Divoox: el pasajero paga menos en mano y Divoox te paga {monto}.',
      // C-SALDO-CLIENTE: el pasajero paga (parte o todo) con su Saldo Divoox.
      saldoOferta:
        'Paga en parte con su Saldo Divoox: cobras en mano solo el resto y Divoox te paga {monto}.',
      saldoOfertaTodo: 'Paga con su Saldo Divoox: no cobras en mano y Divoox te paga {monto}.',
      recoger: 'Recoger en',
      llevar: 'Llevar a',
      // C-SECTOR-EN-OFERTA: «Recoger: San Félix · El Tubo» en grande (la calle va debajo).
      rotuloRecoger: 'Recoger',
      rotuloLlevar: 'Llevar',
      rotuloParada: 'Parada',
      aceptar: 'Aceptar viaje',
      rechazar: 'Rechazar',
      segundos: 's',
      sinCastigo: 'Si no respondes, pasa al siguiente conductor.',
    },
    // C-ENVIO-TEXTOS (14 nov 2026, todos los países): la oferta y el viaje de un envío hablan del paquete.
    ofertaEnvio: {
      titulo: 'Nuevo envío de paquete',
      programado: 'Envío programado para',
      viaje: 'de recorrido',
      enEfectivo: 'Cobras en efectivo a quien envía',
      recoger: 'Recoger el paquete en',
      llevar: 'Entregar en',
      rotuloLlevar: 'Entregar',
      aceptar: 'Aceptar envío',
    },
    activoEnvio: {
      irARecoger: 'Ve a recoger el paquete de',
      pasajero: 'quien envía',
      soltar: 'Soltar el envío',
      noSePresento: 'Quien envía no se presentó',
      codigo: 'Código de quien envía',
      codigoAyuda: 'Pídele a quien envía el código de 4 dígitos que ve en su app.',
      avisoCodigo: 'Pídele el código a quien envía',
      iniciar: 'Recogí el paquete',
      deslizarIniciar: 'Desliza: recogí el paquete',
      confirmarIniciar: { pregunta: '¿Recogiste el paquete?', si: 'Sí, lo recogí', no: 'Cancelar' },
      mensajesPasajero: 'Escribirle a quien envía',
      pagoMovilPregunta: '¿Te llegó el pago móvil de quien envía? Monto del envío:',
      celularPregunta: (medio: string) => `¿Te llegó el ${medio} de quien envía? Monto del envío:`,
      pagoMovilAviso: 'Anotamos que no te llegó. Nuestro equipo lo revisa con quien envía.',
      terminado: 'Envío entregado',
      noShow: 'Envío cerrado: quien envía no se presentó',
      califica: 'Califica a quien envía',
      // C-PRECIO-PROTAGONISTA: con regalo, el envío cobra la diferencia a quien envía.
      cobraAlPasajero: 'Cobra a quien envía',
      sinCobroEnMano: 'No cobras nada en mano: este envío lo paga Divoox.',
      divooxPagaAyuda: 'Por el regalo de quien envía. Va a tus ganancias al terminar.',
      pagaConTarjeta: 'Precio del envío · lo paga con tarjeta, no cobras en mano',
    },
    // C-CARGA (8 dic 2026, todos los países): un pedido de Carga y mudanzas habla de la carga, nunca
    // del paquete. Se aplica encima de los textos del envío (mismo ciclo: foto al recoger y PIN).
    // C-MOTOCARGA (13 dic 2026, Venezuela): un pedido de Motocarga es una carga; la oferta lo
    // nombra por su servicio. Se aplica encima de los textos de la carga.
    ofertaMotocarga: {
      titulo: 'Nuevo pedido de Motocarga',
    },
    ofertaCarga: {
      titulo: 'Nueva carga',
      programado: 'Carga programada para',
      recoger: 'Recoger la carga en',
      aceptar: 'Aceptar carga',
      noCobrasEnMano: 'No cobras nada en mano: esta carga la paga Divoox.',
    },
    activoCarga: {
      irARecoger: 'Ve a recoger la carga de',
      soltar: 'Soltar esta carga',
      iniciar: 'Recogí la carga',
      deslizarIniciar: 'Desliza: recogí la carga',
      confirmarIniciar: { pregunta: '¿Recogiste la carga?', si: 'Sí, la recogí', no: 'Cancelar' },
      pagoMovilPregunta: '¿Te llegó el pago móvil de quien envía? Monto de la carga:',
      celularPregunta: (medio: string) =>
        `¿Te llegó el ${medio} de quien envía? Monto de la carga:`,
      terminado: 'Carga entregada',
      noShow: 'Carga cerrada: quien envía no se presentó',
      sinCobroEnMano: 'No cobras nada en mano: esta carga la paga Divoox.',
      pagaConTarjeta: 'Precio de la carga · lo paga con tarjeta, no cobras en mano',
      llevandoPaquete: 'Llevando la carga a',
      confirmarEntregar: { pregunta: '¿Entregar la carga?', si: 'Entregar', no: 'Cancelar' },
      fotoPaquete: 'Tomar la foto de la carga',
      fotoPaqueteLista: 'Foto de la carga lista · tomar otra',
      pinEntregaAyuda: 'Pídeselo a quien recibe la carga.',
      entregar: 'Desliza para entregar la carga',
    },
    activo: {
      irARecoger: 'Ve a recoger a',
      esperando: 'Esperando a',
      llevando: 'Llevando a',
      llevandoPaquete: 'Llevando el paquete a',
      pasajero: 'tu pasajero',
      navegar: 'Abrir navegación',
      // C-MAPA-VIAJE-DRIVER: los puntos del mapa del viaje y de la oferta.
      mapaYo: 'Tú',
      mapaAmpliar: 'Agrandar el mapa',
      mapaReducir: 'Achicar el mapa',
      mapaRecogida: 'Recogida',
      mapaDestino: 'Destino',
      llegue: 'Llegué',
      // C-PASOS-DESLIZANDO: los pasos del viaje se deslizan (como Uber Driver).
      deslizarLlegue: 'Desliza al llegar',
      confirmarLlegue: { pregunta: '¿Llegaste a la recogida?', si: 'Llegué', no: 'Cancelar' },
      // C-LLEGUE-LEJOS-HONESTO (17 dic 2026): lejos del punto, se pregunta antes de avisarle al pasajero.
      confirmarLlegueLejos: (d: string) => ({
        pregunta: `Estás a ${d} del punto. ¿Llegaste?`,
        si: 'Sí, llegué',
        no: 'No',
      }),
      // C-VIAJE-PARADAS (14 nov 2026).
      irAParada: (n: number, de: number) => `Ve a la parada ${n} de ${de}`,
      enParada: (n: number) => `Esperando en la parada ${n}`,
      llegueParada: 'Llegué a la parada',
      seguir: 'Seguir el viaje',
      deslizarLlegueParada: 'Desliza al llegar a la parada',
      deslizarSeguir: 'Desliza para seguir el viaje',
      confirmarLlegueParada: { pregunta: '¿Llegaste a la parada?', si: 'Llegué', no: 'Cancelar' },
      confirmarSeguir: { pregunta: '¿Seguir el viaje?', si: 'Seguir', no: 'Cancelar' },
      saltarParada: 'Saltar parada',
      // C-PRECIO-ZONA: en un viaje con precio de la zona no se saltan paradas.
      sinCambiosParadas: 'Viaje con precio de la zona: no admite cambios de paradas.',
      saltarConfirmar: 'Si tu pasajero ya no va a parar, toca de nuevo para saltarla',
      esperaParada: 'Espera gratis en la parada',
      esperaParadaTerminada: 'La espera gratis terminó: ya se cobra la espera',
      despues: 'Después',
      destinoFinal: 'Destino',
      // C-CAMBIAR-DESTINO (2 dic 2026): el pasajero cambió el destino con el viaje en curso.
      destinoCambiadoTitulo: 'El pasajero cambió el destino',
      destinoCambiadoNuevo: 'Destino nuevo',
      destinoCambiadoAntes: 'Antes',
      destinoCambiadoPrecio: 'Precio nuevo del viaje',
      destinoCambiadoEntendido: 'Entendido',
      // C-MOVER-RECOGIDA
      recogidaCambiadaTitulo: 'Tu pasajero movió el punto de recogida',
      recogidaCambiadaNueva: 'Recogida nueva',
      recogidaCambiadaAntes: 'Antes',
      recogidaCambiadaMapa: 'Tu mapa y «Navegar» ya van al punto nuevo.',
      recogidaCambiadaEntendido: 'Entendido',
      llamarPasajero: 'Llamar al pasajero',
      llamando: 'Te estamos llamando para conectarte.',
      soltar: 'Soltar el viaje',
      esperaGratis: 'Espera gratis',
      esperaTerminada: 'La espera gratis terminó',
      noSePresento: 'El pasajero no se presentó',
      codigo: 'Código del pasajero',
      codigoAyuda: 'Pídele a tu pasajero el código de 4 dígitos que ve en su app.',
      intentos: 'intentos',
      // C-PIN-MATA-MAPA (8 dic 2026): lejos del punto, el PIN del pasajero basta para empezar.
      pinLejosTitulo: '¿Ya estás con el pasajero? Pídele su PIN',
      pinLejosAyuda:
        'Si no te dejan entrar (universidad, residencia o conjunto), espera en la entrada. Con su PIN empiezas desde donde están.',
      pinLejosBoton: '¿Ya estás con el pasajero? Empieza con su PIN',
      // C-CODIGO-A-LA-VISTA (24 nov 2026).
      avisoCodigo: 'Pídele el código al pasajero',
      avisoCodigoEntrega: 'Pídele el código de entrega',
      quedanIntentos: (n: number) =>
        n === 1
          ? 'Te queda 1 intento.'
          : n === 0
            ? 'Pídele a tu pasajero que toque «Ya estoy con mi conductor» en su app.'
            : `Te quedan ${n} intentos.`,
      // C-PIN-CON-SALIDA (20 dic 2026).
      abordajeConfirmado:
        'Tu pasajero confirmó que está contigo. Desliza para iniciar, sin código.',
      iniciar: 'Iniciar viaje',
      deslizarIniciar: 'Desliza para iniciar el viaje',
      confirmarIniciar: { pregunta: '¿Iniciar el viaje?', si: 'Iniciar', no: 'Cancelar' },
      // C-VIAJE-SIN-PIN (21 dic 2026, orden de Richard): sin código, el conductor empieza con su botón.
      iniciarSinCodigo: 'Ya tengo al pasajero · Iniciar viaje',
      deslizarIniciarSinCodigo: 'Ya tengo al pasajero · Desliza para iniciar',
      confirmarIniciarSinCodigo: {
        pregunta: '¿Ya tienes al pasajero contigo? Se inicia el viaje.',
        si: 'Iniciar viaje',
        no: 'Cancelar',
      },
      confirmarLejos: (distancia: string) => ({
        pregunta: `Estás a más de ${distancia} del punto de recogida. ¿Tu pasajero ya va contigo en el vehículo?`,
        si: 'Sí, va conmigo',
        no: 'No, todavía no',
      }),
      terminar: 'Desliza para terminar el viaje',
      confirmarTerminar: { pregunta: '¿Terminar el viaje?', si: 'Terminar', no: 'Cancelar' },
      // C-VIAJE-DESTINO-TOLERANTE: fuera del destino, terminar pregunta en vez de dar error.
      bajoAntes: {
        titulo: '¿El pasajero se bajó antes del destino?',
        texto:
          'Todavía no estás en el destino. Si tu pasajero ya se bajó, termina el viaje aquí. El precio no cambia.',
        si: 'Sí, se bajó aquí',
        deslizar: 'Desliza: se bajó aquí',
        no: 'No, sigo al destino',
      },
      confirmarEntregar: { pregunta: '¿Entregar el paquete?', si: 'Entregar', no: 'Cancelar' },
      para: 'para',
      // C-ENVIO-A-NOMBRE-DE: lo que se dice en la tienda al recoger.
      aNombreDe: 'Recoge a nombre de',
      fotoPaquete: 'Tomar la foto del paquete',
      fotoPaqueteLista: 'Foto del paquete lista · tomar otra',
      pinEntrega: 'PIN de entrega',
      pinEntregaAyuda: 'Pídeselo a quien recibe el paquete.',
      // C-ENVIO-FOTO-ENTREGA (14 nov 2026).
      fotoEntrega: 'Foto de la entrega (opcional)',
      fotoEntregaLista: 'Foto de la entrega guardada',
      fotoEntregaBoton: 'Agregar foto de la entrega',
      // C-CHAT-VIAJE (14 nov 2026).
      mensajesPasajero: 'Escribirle al pasajero',
      ocultarMensajes: 'Ocultar mensajes',
      fotoEntregaOtra: 'Cambiar la foto de la entrega',
      entregar: 'Desliza para entregar el paquete',
      permisoCamara: 'Necesitamos permiso para usar la cámara.',
      cobra: 'Cobra en efectivo',
      // C-COBRO-EFECTIVO-CLARO: al terminar en efectivo, la orden en grande y la pregunta.
      cobraAhora: 'Cóbrale al pasajero ahora',
      cobraAhoraEnvio: 'Cobra el envío ahora',
      cobraAhoraAyuda: 'Te paga a ti, en la mano. Divoox no te lo abona.',
      yaMePago: 'Ya me pagó',
      noMePagoAviso: 'Anotamos que no te pagó. Nuestro equipo lo revisa.',
      noMePagoFallo: 'No pudimos anotarlo. Vuelve a tocar «No me pagó» o escríbenos desde Ayuda.',
      // C-PRECIO-PROTAGONISTA: la tarjeta del precio del viaje (cifra grande, regalo aparte en verde).
      cobraAlPasajero: 'Cobra al pasajero',
      sinCobroEnMano: 'No cobras nada en mano: este viaje lo paga Divoox.',
      divooxPagaCorto: 'Divoox te paga {monto}',
      divooxPagaAyuda: 'Por el regalo del pasajero. Va a tus ganancias al terminar.',
      // C-SALDO-CLIENTE: con Saldo Divoox del pasajero.
      divooxPagaSaldoAyuda: 'Por el Saldo Divoox del pasajero. Va a tus ganancias al terminar.',
      regaloEnRevision: 'Divoox está revisando este regalo',
      // C-SALDO-CLIENTE: el pago con Saldo Divoox del pasajero en revisión.
      pagoEnRevision: 'Divoox está revisando este pago',
      regaloEnRevisionAyuda: 'Nuestro equipo lo revisa y te avisa. No tienes que hacer nada.',
      pagaConTarjeta: 'Precio del viaje · lo paga con tarjeta, no cobras en mano',
      pagoMovilPregunta: '¿Te llegó el pago móvil del pasajero? Monto del viaje:',
      // C-PAGO-A-CELULAR (Perú): Yape y Plin, con el mismo «sí me llegó» o «no me llegó».
      celularPregunta: (medio: string) => `¿Te llegó el ${medio} del pasajero? Monto del viaje:`,
      celularRecibido: (medio: string) => `${medio} confirmado.`,
      cobraCelular: (medio: string) => `Monto del ${medio}`,
      pagoMovilSi: 'Sí, me llegó',
      pagoMovilNo: 'No me llegó',
      // C-PAGO-DIVIDIDO: el pasajero paga una parte por Pago Móvil y el resto en efectivo.
      partePagoMovil: 'Por Pago Móvil',
      parteEfectivo: 'En efectivo',
      efectivoPregunta: '¿Te pagó la parte en efectivo? Monto en efectivo:',
      efectivoSi: 'Sí, me pagó',
      efectivoNo: 'No me pagó',
      efectivoRecibido: 'Efectivo confirmado.',
      efectivoAviso:
        'Anotamos que no te pagó el efectivo. Nuestro equipo lo revisa con el pasajero.',
      pagoMovilRecibido: 'Pago móvil confirmado.',
      pagoMovilAviso: 'Anotamos que no te llegó. Nuestro equipo lo revisa con el pasajero.',
      pagoMovilCorregir: 'Me equivoqué: sí me llegó',
      cobraPagoMovil: 'Monto del pago móvil',
      terminado: 'Viaje terminado',
      noShow: 'Viaje cerrado: el pasajero no se presentó',
      listo: 'Listo',
      soporte: '¿Problemas? Llama a soporte desde Ayuda.',
      emergencia: 'Emergencia',
      califica: 'Califica a tu pasajero',
      estrellas: 'estrellas',
    },
  },
  en: {
    oferta: {
      titulo: 'New Moto ride',
      tituloCarro: 'New Car ride',
      // C-CARRO-CATEGORIAS, C-CARRO-DINAMICA and C-VIAJE-PARADAS (Nov 14, 2026).
      tituloCategoria: {
        comfort: 'New Car Comfort ride',
        premium: 'New Car Premium ride',
        xl: 'New SUV ride',
      } as Record<string, string>,
      dinamica: 'Dynamic pricing',
      dinamicaAyuda: 'Already included in what you earn.',
      precioZona: 'Local fixed price',
      precioZonaAyuda: 'The usual fixed price in this area for this trip.',
      idaVuelta: 'Round trip: you wait at the drop-off and come back to the pickup spot.',
      conParadas: (n: number) => (n === 1 ? 'With 1 stop' : `With ${n} stops`),
      programado: 'Scheduled ride for',
      ganas: 'You earn',
      recogida: 'to pickup',
      viaje: 'trip',
      minutos: 'min',
      enEfectivo: 'You collect cash at the end',
      // C-PAGO-DIVIDIDO
      partePagoMovil: 'By Pago Móvil',
      parteEfectivo: 'In cash',
      noCobrasEnMano: 'Nothing to collect in hand: Divoox pays for this ride.',
      regaloOfertaTodo: 'Divoox gift for the rider: Divoox pays you {monto}.',
      cobraEnMano: 'You collect in hand',
      regaloOferta:
        'With a Divoox gift: the rider pays less in person and Divoox pays you {monto}.',
      saldoOferta:
        'Paying partly with their Divoox Balance: you collect only the rest in hand and Divoox pays you {monto}.',
      saldoOfertaTodo:
        'Paying with their Divoox Balance: nothing to collect in hand and Divoox pays you {monto}.',
      recoger: 'Pick up at',
      llevar: 'Drop off at',
      rotuloRecoger: 'Pick up',
      rotuloLlevar: 'Drop off',
      rotuloParada: 'Stop',
      aceptar: 'Accept ride',
      rechazar: 'Decline',
      segundos: 's',
      sinCastigo: 'If you don’t respond, it goes to the next driver.',
    },
    ofertaEnvio: {
      titulo: 'New package delivery',
      programado: 'Scheduled delivery for',
      viaje: 'trip',
      enEfectivo: 'You collect cash from the sender',
      recoger: 'Pick up the package at',
      llevar: 'Deliver to',
      rotuloLlevar: 'Deliver',
      aceptar: 'Accept delivery',
    },
    activoEnvio: {
      irARecoger: 'Go pick up the package from',
      pasajero: 'the sender',
      soltar: 'Unassign this delivery',
      noSePresento: 'Sender didn’t show up',
      codigo: 'Sender’s code',
      codigoAyuda: 'Ask the sender for the 4-digit code shown in their app.',
      avisoCodigo: 'Ask the sender for their code',
      iniciar: 'I picked up the package',
      deslizarIniciar: 'Slide: I picked up the package',
      confirmarIniciar: {
        pregunta: 'Did you pick up the package?',
        si: 'Yes, picked up',
        no: 'Cancel',
      },
      mensajesPasajero: 'Message the sender',
      pagoMovilPregunta: 'Did the sender’s mobile payment arrive? Delivery amount:',
      celularPregunta: (medio: string) =>
        `Did the sender’s ${medio} payment arrive? Delivery amount:`,
      pagoMovilAviso: 'We noted it didn’t arrive. Our team will look into it with the sender.',
      terminado: 'Delivery completed',
      noShow: 'Delivery closed: the sender didn’t show up',
      califica: 'Rate the sender',
      cobraAlPasajero: 'Collect from the sender',
      sinCobroEnMano: 'Nothing to collect in hand: Divoox pays for this delivery.',
      divooxPagaAyuda: 'For the sender’s gift. It goes to your earnings when you finish.',
      pagaConTarjeta: 'Delivery fare · paid by card, nothing to collect',
    },
    // C-CARGA (Dec 8, 2026, all countries): a Cargo & moving job talks about the cargo, never a package.
    ofertaMotocarga: {
      titulo: 'New Cargo trike job',
    },
    ofertaCarga: {
      titulo: 'New cargo job',
      programado: 'Scheduled cargo job for',
      recoger: 'Pick up the cargo at',
      aceptar: 'Accept cargo job',
      noCobrasEnMano: 'Nothing to collect in hand: Divoox pays for this cargo job.',
    },
    activoCarga: {
      irARecoger: 'Go pick up the cargo from',
      soltar: 'Unassign this cargo job',
      iniciar: 'I picked up the cargo',
      deslizarIniciar: 'Slide: I picked up the cargo',
      confirmarIniciar: {
        pregunta: 'Did you pick up the cargo?',
        si: 'Yes, picked up',
        no: 'Cancel',
      },
      pagoMovilPregunta: 'Did the sender’s mobile payment arrive? Cargo job amount:',
      celularPregunta: (medio: string) =>
        `Did the sender’s ${medio} payment arrive? Cargo job amount:`,
      terminado: 'Cargo delivered',
      noShow: 'Cargo job closed: the sender didn’t show up',
      sinCobroEnMano: 'Nothing to collect in hand: Divoox pays for this cargo job.',
      pagaConTarjeta: 'Cargo job fare · paid by card, nothing to collect',
      llevandoPaquete: 'Taking the cargo to',
      confirmarEntregar: { pregunta: 'Deliver the cargo?', si: 'Deliver', no: 'Cancel' },
      fotoPaquete: 'Take a photo of the cargo',
      fotoPaqueteLista: 'Cargo photo ready · retake',
      pinEntregaAyuda: 'Ask the person receiving the cargo for it.',
      entregar: 'Slide to deliver the cargo',
    },
    activo: {
      irARecoger: 'Go pick up',
      esperando: 'Waiting for',
      llevando: 'Riding with',
      llevandoPaquete: 'Taking the package to',
      pasajero: 'your rider',
      navegar: 'Open navigation',
      mapaYo: 'You',
      mapaAmpliar: 'Enlarge the map',
      mapaReducir: 'Shrink the map',
      mapaRecogida: 'Pickup',
      mapaDestino: 'Drop-off',
      llegue: 'I’ve arrived',
      deslizarLlegue: 'Slide when you arrive',
      confirmarLlegue: { pregunta: 'Are you at the pickup?', si: 'I’m here', no: 'Cancel' },
      confirmarLlegueLejos: (d: string) => ({
        pregunta: `You’re ${d} from the pickup point. Did you arrive?`,
        si: 'Yes, I’m here',
        no: 'No',
      }),
      // C-VIAJE-PARADAS (Nov 14, 2026).
      irAParada: (n: number, de: number) => `Go to stop ${n} of ${de}`,
      enParada: (n: number) => `Waiting at stop ${n}`,
      llegueParada: 'I’m at the stop',
      seguir: 'Continue the ride',
      deslizarLlegueParada: 'Slide when you reach the stop',
      deslizarSeguir: 'Slide to continue the ride',
      confirmarLlegueParada: { pregunta: 'Are you at the stop?', si: 'I’m here', no: 'Cancel' },
      confirmarSeguir: { pregunta: 'Continue the ride?', si: 'Continue', no: 'Cancel' },
      saltarParada: 'Skip stop',
      sinCambiosParadas: 'Ride with a local fixed price: stops can’t be changed.',
      saltarConfirmar: 'If your rider no longer wants to stop, tap again to skip it',
      esperaParada: 'Free wait at the stop',
      esperaParadaTerminada: 'Free wait is over: wait time is now charged',
      despues: 'Next',
      destinoFinal: 'Destination',
      // C-CAMBIAR-DESTINO (2 dic 2026): the rider changed the destination during the ride.
      destinoCambiadoTitulo: 'The rider changed the destination',
      destinoCambiadoNuevo: 'New destination',
      destinoCambiadoAntes: 'Before',
      destinoCambiadoPrecio: 'New ride price',
      destinoCambiadoEntendido: 'Got it',
      // C-MOVER-RECOGIDA
      recogidaCambiadaTitulo: 'Your rider moved the pickup point',
      recogidaCambiadaNueva: 'New pickup',
      recogidaCambiadaAntes: 'Before',
      recogidaCambiadaMapa: 'Your map and “Navigate” already go to the new point.',
      recogidaCambiadaEntendido: 'Got it',
      llamarPasajero: 'Call the rider',
      llamando: 'We’re calling you to connect the call.',
      soltar: 'Unassign this ride',
      esperaGratis: 'Free waiting time',
      esperaTerminada: 'Free waiting time is over',
      noSePresento: 'Rider didn’t show up',
      codigo: 'Rider’s code',
      codigoAyuda: 'Ask your rider for the 4-digit code shown in their app.',
      intentos: 'attempts left',
      // C-PIN-MATA-MAPA (8 dic 2026).
      pinLejosTitulo: 'Already with your rider? Ask for their PIN',
      pinLejosAyuda:
        'If you can’t get in (campus, dorm or gated community), wait at the entrance. With their PIN you start from where you are.',
      pinLejosBoton: 'Already with your rider? Start with their PIN',
      // C-CODIGO-A-LA-VISTA (24 nov 2026).
      avisoCodigo: 'Ask your rider for their code',
      avisoCodigoEntrega: 'Ask for the delivery code',
      quedanIntentos: (n: number) =>
        n === 1
          ? '1 attempt left.'
          : n === 0
            ? 'Ask your rider to tap “I’m with my driver” in their app.'
            : `${n} attempts left.`,
      // C-PIN-CON-SALIDA (20 dic 2026).
      abordajeConfirmado: 'Your rider confirmed they’re with you. Slide to start, no code needed.',
      iniciar: 'Start ride',
      deslizarIniciar: 'Slide to start the ride',
      confirmarIniciar: { pregunta: 'Start the ride?', si: 'Start', no: 'Cancel' },
      // C-VIAJE-SIN-PIN (21 dic 2026).
      iniciarSinCodigo: 'Rider on board · Start ride',
      deslizarIniciarSinCodigo: 'Rider on board · Slide to start',
      confirmarIniciarSinCodigo: {
        pregunta: 'Is your rider with you? The ride will start.',
        si: 'Start ride',
        no: 'Cancel',
      },
      confirmarLejos: (distancia: string) => ({
        pregunta: `You’re more than ${distancia} from the pickup point. Is your rider in the vehicle with you?`,
        si: 'Yes, they’re with me',
        no: 'Not yet',
      }),
      terminar: 'Slide to end the ride',
      confirmarTerminar: { pregunta: 'End the ride?', si: 'End ride', no: 'Cancel' },
      bajoAntes: {
        titulo: 'Did the rider get off before the drop-off?',
        texto:
          'You’re not at the drop-off yet. If your rider already got off, end the ride here. The fare doesn’t change.',
        si: 'Yes, they got off here',
        deslizar: 'Slide: they got off here',
        no: 'No, keep driving',
      },
      confirmarEntregar: { pregunta: 'Deliver the package?', si: 'Deliver', no: 'Cancel' },
      para: 'for',
      aNombreDe: 'Pick up under the name',
      fotoPaquete: 'Take a photo of the package',
      fotoPaqueteLista: 'Package photo ready · retake',
      pinEntrega: 'Delivery PIN',
      pinEntregaAyuda: 'Ask the recipient for it.',
      fotoEntrega: 'Delivery photo (optional)',
      fotoEntregaLista: 'Delivery photo saved',
      fotoEntregaBoton: 'Add a delivery photo',
      mensajesPasajero: 'Message the rider',
      ocultarMensajes: 'Hide messages',
      fotoEntregaOtra: 'Change the delivery photo',
      entregar: 'Slide to deliver the package',
      permisoCamara: 'We need permission to use the camera.',
      cobra: 'Collect in cash',
      cobraAhora: 'Collect from the rider now',
      cobraAhoraEnvio: 'Collect for the delivery now',
      cobraAhoraAyuda: 'They pay you by hand. Divoox doesn’t add it to your balance.',
      yaMePago: 'They paid me',
      noMePagoAviso: 'We noted that they didn’t pay you. Our team will look into it.',
      noMePagoFallo: 'We couldn’t save it. Tap “They didn’t pay” again or write to us from Help.',
      cobraAlPasajero: 'Collect from the rider',
      sinCobroEnMano: 'Nothing to collect in hand: Divoox pays for this ride.',
      divooxPagaCorto: 'Divoox pays you {monto}',
      divooxPagaAyuda: 'For the rider’s gift. It goes to your earnings when you finish.',
      divooxPagaSaldoAyuda:
        'For the rider’s Divoox Balance. It goes to your earnings when you finish.',
      regaloEnRevision: 'Divoox is reviewing this gift',
      pagoEnRevision: 'Divoox is reviewing this payment',
      regaloEnRevisionAyuda:
        'Our team is reviewing it and will let you know. There’s nothing you need to do.',
      pagaConTarjeta: 'Ride fare · paid by card, nothing to collect',
      pagoMovilPregunta: 'Did the rider’s mobile payment arrive? Ride amount:',
      celularPregunta: (medio: string) => `Did the rider’s ${medio} payment arrive? Ride amount:`,
      celularRecibido: (medio: string) => `${medio} payment confirmed.`,
      cobraCelular: (medio: string) => `${medio} amount`,
      pagoMovilSi: 'Yes, it arrived',
      pagoMovilNo: 'It didn’t arrive',
      // C-PAGO-DIVIDIDO
      partePagoMovil: 'By Pago Móvil',
      parteEfectivo: 'In cash',
      efectivoPregunta: 'Did they pay the cash part? Cash amount:',
      efectivoSi: 'Yes, they paid',
      efectivoNo: 'They didn’t pay',
      efectivoRecibido: 'Cash confirmed.',
      efectivoAviso:
        'We noted they didn’t pay the cash. Our team will look into it with the rider.',
      pagoMovilRecibido: 'Mobile payment confirmed.',
      pagoMovilAviso: 'We noted it didn’t arrive. Our team will look into it with the rider.',
      pagoMovilCorregir: 'My mistake: it did arrive',
      cobraPagoMovil: 'Mobile payment amount',
      terminado: 'Ride completed',
      noShow: 'Ride closed: the rider didn’t show up',
      listo: 'Done',
      soporte: 'Having trouble? Call support from Help.',
      emergencia: 'Emergency',
      califica: 'Rate your rider',
      estrellas: 'stars',
    },
  },
};

/**
 * C-QUIEN-PAGA-VIAJES (23 nov 2026): cuando el pasajero paga la tarifa de servicio de Divoox (toda o
 * la mitad), el conductor la cobra en mano junto con el viaje y la entrega a Divoox desde su saldo.
 * Se le dice sin dejar duda: cuánto cobra, cuánto es suyo y cuánto es de Divoox.
 */
export const TEXTOS_TARIFA_SERVICIO = {
  es: {
    cobras: 'Cobras',
    elViajeVale: 'El viaje vale',
    tuyos: 'son tuyos',
    deDivoox: 'son de Divoox',
    cliente: (tarifa: string) =>
      `Incluye ${tarifa} de tarifa de servicio que pagó el pasajero. Al terminar, esa parte sale de tu saldo para Divoox: no es una comisión sobre tu ganancia.`,
    mitad: (tarifa: string, comision: string) =>
      `Incluye ${tarifa} de tarifa de servicio que pagó el pasajero y ${comision} de comisión de Divoox. Al terminar, las dos salen de tu saldo.`,
  },
  en: {
    cobras: 'You collect',
    elViajeVale: 'The ride is',
    tuyos: 'is yours',
    deDivoox: 'goes to Divoox',
    cliente: (tarifa: string) =>
      `Includes a ${tarifa} service fee paid by the rider. When the ride ends, that part comes out of your balance for Divoox: it is not a fee on your earnings.`,
    mitad: (tarifa: string, comision: string) =>
      `Includes a ${tarifa} service fee paid by the rider and a ${comision} Divoox fee. When the ride ends, both come out of your balance.`,
  },
};

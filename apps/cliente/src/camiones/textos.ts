import {
  type Idioma,
  type MomentoPago,
  type PasoCamion,
  conHora,
  pesoConUnidad,
} from '@tumbite/compartido';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, dictado por Richard) — Venezuela, visible desde cualquier país.
 * Los textos de Camiones en la app del cliente, en español y en inglés. Sin «acepto», sin casillas y
 * sin pasos de más: la persona entra, publica su carga y escoge.
 *
 * C-CAMIONES-DISENO-APROBADO: los textos en español son, palabra por palabra, los de la demostración
 * que aprobó Richard (docs/disenos/camiones-demo/referencia.json).
 */

/** «Una sala» → «una sala» en medio de una frase; «TV» se queda como está. */
export const enMinuscula = (x: string) =>
  /^\p{Lu}(?!\p{Lu})/u.test(x) ? x.charAt(0).toLowerCase() + x.slice(1) : x;

const ES = {
  titulo: 'Camiones',
  volver: 'Volver',
  ayuda: 'Ayuda',
  cargando: 'Cargando…',
  reintentar: 'Volver a intentar',
  noSeCerro: 'No pudimos cerrar tu carga. Revisa tu conexión y vuelve a tocar.',
  sinRed: 'No pudimos cargar esto. Revisa tu conexión y vuelve a intentar.',
  // Elegir la ciudad
  enQueCiudad: '¿En qué ciudad necesitas el camión?',
  enQueCiudadSub: 'Puedes contratar un camión en cualquier ciudad donde Divoox tenga camiones.',
  /** Solo a quien está fuera de Venezuela (C-CAMIONES-DICE-VENEZUELA). */
  enVenezuela: 'Los camiones están en Venezuela. Contrata el tuyo desde donde estés.',
  ciudadCon: (estado: string, n: number) =>
    [estado, n === 0 ? 'sin camiones por ahora' : n === 1 ? '1 camión' : `${n} camiones`]
      .filter(Boolean)
      .join(' · '),
  sinCiudades: 'Todavía no hay camiones publicados. Te avisamos apenas abramos en tu ciudad.',
  // Portada de Camiones
  publicaTitulo: 'Publica tu carga una sola vez',
  publicaSub: (ciudad: string) =>
    `Les avisamos a todos los camiones de ${ciudad} y te contestan con su precio.`,
  publicar: 'Publicar mi carga',
  eligeTu: 'O elige tú un camión. ¿En qué ciudad?',
  carga: (capacidad: string) => capacidad.replace(/^Hasta /, 'Carga hasta '),
  cuantos: (n: number, ciudad: string, conectados: number) =>
    `${n === 1 ? '1 camión' : `${n} camiones`} en ${ciudad}, ${
      conectados === 1 ? '1 conectado' : `${conectados} conectados`
    } ahora`,
  tusCargas: 'Tus cargas',
  vencio: 'Venció. Publícala otra vez.',
  respuestas: (n: number) =>
    n === 0 ? 'Esperando precios' : n === 1 ? '1 precio recibido' : `${n} precios recibidos`,
  mensajesNuevos: (n: number) => (n === 1 ? '1 mensaje nuevo' : `${n} mensajes nuevos`),
  sinCamiones: 'Todavía no hay camiones publicados en esta ciudad. Publica tu carga y te avisamos.',
  conectado: 'Conectado',
  desconectado: 'Desconectado',
  viajes: (n: number) => (n === 1 ? '1 flete' : `${n} fletes`),
  // Ficha del camión
  conductorDe: 'Conductor de este camión',
  estaDesconectado: 'Desconectado. Está disponible para que lo contactes.',
  siConectado: 'Está conectado ahora. Le llega tu carga y te contesta con su precio por el chat.',
  siDesconectado:
    'Le llega un aviso al conductor. Cuando se conecte, acuerdan el precio por el chat.',
  avisarle: 'Avisarle que lo necesito',
  pedirEste: 'Pedir este camión',
  // Pedir un camión
  queLlevas: 'Qué llevas',
  queLlevasEjemplo: 'Una sala, una nevera y diez cajas',
  peso: 'Cuánto pesa, más o menos (kg)',
  tipoDeCarga: 'Tipo de carga',
  comoVaLaGuia: 'Cómo va tu permiso o guía',
  guias: { tengo: 'Ya la tengo', sacando: 'La estoy sacando', no_se: 'No sé' },
  yoCargo: 'Yo me encargo',
  queLleveAyudantes: 'Que lleve ayudantes',
  cargaYPisos: 'Ayudantes y pisos',
  documentosTitulo: 'Permisos y guías del viaje',
  documentosSub: 'Son opcionales. Solo los ve tu conductor contratado.',
  documentosNinguno: 'Agrega un PDF o una foto para tu conductor',
  documentosHay: (n: number) => `${n} de 5`,
  documentosLlenos: 'Ya subiste cinco. Toca uno para quitarlo.',
  adjuntar: (n: number) =>
    n ? `Adjuntar PDF o foto (${n} de 5)` : 'Adjuntar PDF o foto (hasta 5)',
  subiendo: (n: number, total: number) => (total > 1 ? `Subiendo ${n} de ${total}…` : 'Subiendo…'),
  reintentarSubida: (n: number) => (n === 1 ? 'Falta uno: subirlo' : `Faltan ${n}: subirlos`),
  elegirPdf: 'Elegir un PDF',
  elegirFoto: 'Elegir una foto',
  tomarFoto: 'Tomar una foto',
  datosGuia: 'Datos para la guía',
  conductor: 'Conductor',
  modelo: 'Modelo',
  placa: 'Placa',
  copiarDatos: 'Copiar datos',
  datosCopiados: 'Copiados',
  noSeCopio: 'No se pudieron copiar.',
  abrirDocumento: 'Abrir',
  quitarDocumento: 'Quitar',
  listo: 'Listo',
  recoger: 'Recoger en',
  entregar: 'Entregar en',
  dia: 'Qué día',
  diaEnHora: (ciudad: string) => `Día en la hora de ${ciudad}`,
  faltaQue: 'Cuéntanos qué vas a llevar.',
  faltaRecoger: 'Escribe dónde se recoge la carga.',
  faltaEntregar: 'Escribe dónde se entrega la carga.',
  faltaDia: 'Elige el día del viaje: hoy o más adelante.',
  hora: 'A qué hora (opcional)',
  horaMala: 'Escribe la hora así: 8:00.',
  creditoBarrios: 'Barrios: © colaboradores de OpenStreetMap',
  usarEscrito: (texto: string) => `Usar «${texto}» y marcarlo en el mapa`,
  quienRecibeSub: 'Solo lo ve el conductor que contrates.',
  pesoMalo: 'Escribe los kilos en números, hasta 60.000.',
  // C-CAMIONES-ASISTENTE: el pedido, pregunta por pregunta (lámina aprobada por Richard el 27 dic 2026)
  pedirUnCamion: 'Pedir un camión',
  yaTienes: 'Ya tienes un pedido hecho',
  avisadosYPrecios: (avisados: number, respuestas: number): string =>
    [
      avisados === 1 ? '1 camión avisado' : `${avisados} camiones avisados`,
      respuestas === 0
        ? 'ninguno ha contestado'
        : respuestas === 1
          ? '1 te contestó'
          : `${respuestas} te contestaron`,
    ].join(' · '),
  seguirPedido: 'Seguir mi pedido',
  seEnteran: 'Los camiones avisados se enteran del cambio.',
  nadieLoVe: 'Se cancela y ningún camión lo ve más.',
  pedirOtro: 'Pedir otro camión',
  siguiente: 'Siguiente',
  preguntaQue: '¿Qué vas a llevar?',
  preguntaRecoger: '¿Dónde se recoge?',
  preguntaEntregar: '¿Dónde se entrega?',
  soloElSector: 'El conductor ve solo el sector hasta que lo contrates.',
  sinMarcar: 'Seguir sin marcarlo en el mapa',
  sinPunto: 'Sin marcar en el mapa',
  preguntaCuando: '¿Qué día y a qué hora?',
  hoy: 'Hoy',
  manana: 'Mañana',
  otroDia: 'Otro día',
  horaDe: (ciudad: string) => (ciudad ? `Hora de ${ciudad}` : 'Hora'),
  cualquierHora: 'Cualquier hora',
  faltaHora: 'Escribe la hora o toca «Cualquier hora».',
  revisa: 'Revisa tu pedido',
  diaYHora: 'Día y hora',
  cambiarFila: 'Cambiar',
  agregar: 'Agregar',
  siQuieres: 'Si quieres, agrega',
  fotos: 'Fotos',
  cuantasFotos: (n: number): string => (n === 1 ? '1 foto' : `${n} fotos`),
  comoEsLaCarga: '¿Cómo es la carga?',
  tomar: 'Tomar foto',
  elegir: 'Elegir foto',
  quienVeFotos: 'Las ven solo los camiones que pueden llevar tu carga.',
  fotoNoSubio: 'No pudimos subir esa foto. Revisa tu conexión y vuelve a elegirla.',
  subiendoFoto: 'Subiendo tu foto…',
  quitarFoto: (n: number): string => `Quitar la foto ${n}`,
  tipoDeCamion: 'Tipo de camión',
  queCamion: '¿Qué camión necesitas?',
  cualquierCamion: 'Cualquier camión',
  ayudantes: 'Ayudantes',
  cuantosAyudantes: '¿Cuántos ayudantes?',
  ninguno: 'Ninguno',
  pisoYAscensor: 'Piso y ascensor',
  enQuePiso: '¿En qué piso es?',
  dondeSeRecoge: 'Donde se recoge',
  dondeSeEntrega: 'Donde se entrega',
  conAscensor: 'Con ascensor',
  sinAscensor: 'Sin ascensor',
  puntoDeReferencia: 'Punto de referencia',
  comoLlega: '¿Cómo llega el camión?',
  quienRecibeFila: 'Quién recibe al camión',
  aQuienBusca: '¿A quién busca el conductor?',
  nombre: 'Nombre',
  numero: 'Teléfono',
  laMisma: 'La misma persona',
  otraPersona: 'Otra persona',
  pesoYTipo: 'Peso y tipo de carga',
  cuantoPesa: '¿Cuánto pesa y qué es?',
  queTipo: '¿Qué tipo de carga es?',
  enviarA: (n: number | null): string =>
    !n ? 'Enviar mi pedido' : n === 1 ? 'Enviar a 1 camión' : `Enviar a los ${n} camiones`,
  contestanLosQueQuieran: 'Contestan los que quieran, cada uno con su precio, y tú escoges.',
  sinDeEseTipo: (n: number): string =>
    `Ahora no hay camiones de ese tipo. Con «Cualquier camión» les llega a ${n}.`,
  sinCamionesAhora: 'Ahora no hay camiones para esta carga. La verán los que entren.',
  // Cambiarla
  cambiarTitulo: 'Cambiar mi carga',
  cambiarCarga: 'Cambiar el día, la hora o la ruta',
  siCambiaTodo:
    'Los camiones avisados se enteran del cambio. Si ya había un acuerdo, te lo mandan otra vez.',
  guardarCambios: 'Guardar los cambios',
  siCambias: 'Los camiones que ya te contestaron se enteran del cambio y revisan su precio.',
  // La carga publicada
  tuCarga: 'Tu carga',
  // «de {ciudad}» solo cuando TODOS son de esa ciudad: con camiones cercanos o del destino, sin ciudad.
  avisados: (n: number, ciudad: string, fuera = 0) =>
    n === 0
      ? `Listo, tu carga quedó publicada en ${ciudad}`
      : fuera > 0
        ? n === 1
          ? 'Listo, le avisamos a 1 camión'
          : `Listo, les avisamos a ${n} camiones`
        : n === 1
          ? `Listo, le avisamos a 1 camión de ${ciudad}`
          : `Listo, les avisamos a ${n} camiones de ${ciudad}`,
  cuandoContesten: 'Te avisamos cuando contesten',
  cuandoContestenSub:
    'No tienes que quedarte en esta pantalla. Cada respuesta te llega como un aviso al celular.',
  ruta: 'Ruta',
  deA: (recoger: string, entregar: string) => `${recoger} a ${entregar}`,
  diaCorto: 'Día',
  publicadaEn: (ciudad: string) => `La publicamos en ${ciudad}, donde se recoge.`,
  sinCamionesEn: (ciudad: string) => `Todavía no hay camiones en ${ciudad} para esta carga`,
  sinCamionesCerca: 'Estas ciudades cercanas sí tienen. Entra a una y avísale a un camión.',
  sinCamionesSola: (ciudad: string) =>
    `Tu carga sigue publicada: la ven los camiones que entren en ${ciudad}.`,
  publicarOtraVez: 'Publicarla otra vez',
  diaNuevo: 'Nuevo día del viaje',
  abrirATodos: 'Abrirla a todos los camiones',
  // La hoja antes de avisar a los demás (el aviso no se puede recoger)
  aCuantosMas: (n: number, nombre: string, ciudad: string): string =>
    n === 0
      ? `Ahora no hay más camiones para esta carga. Si la abres, la verán los que entren en ${ciudad}.`
      : `${n === 1 ? 'Le llega a 1 camión más' : `Les llega a ${n} camiones más`}${
          nombre ? `, además de ${nombre}` : ''
        }. ${n === 1 ? 'Te contesta' : 'Cada uno te contesta'} con su precio, y tú escoges.`,
  avisarles: (n: number): string => (n === 0 ? 'Abrirla' : n === 1 ? 'Avisarle' : 'Avisarles'),
  dejarlaSolo: (nombre: string): string =>
    nombre ? `Dejarla solo con ${nombre}` : 'Dejarla como está',
  otraCarga: 'Publicar otra carga',
  // El día, desde su fila
  cambiarDia: 'Cambiar',
  guardarDia: 'Guardar el cambio',
  retiraAcuerdo: 'El acuerdo que te mandaron se retira y te envían otro con el cambio.',
  cerrada: 'Cerraste esta carga. Los camiones ya no la ven.',
  vencida: 'Esta carga ya venció. Publícala otra vez con un día nuevo.',
  contratada: 'Ya contrataste un camión para esta carga.',
  cerrarCarga: 'Cancelar este pedido',
  siCierras: 'Si lo cancelas, tu carga se cierra y ningún camión la ve más.',
  cerrarCargaSeguro: '¿Cancelar este pedido? Tu carga se cierra y ningún camión la ve más.',
  siCerrar: 'Sí, cancelar',
  no: 'No',
  // Los precios que contestaron
  // Sin punto final: la hora ya termina en «p. m.».
  publicadaHasta: (cuando: string) => `Tu carga queda publicada hasta el ${cuando}`,
  preciosHasta: (cuando: string) => `Estos precios valen hasta el ${cuando}`,
  preciosVencidos: 'Estos precios ya vencieron.',
  contestaron: (n: number) => (n === 1 ? '1 camión te contestó' : `${n} camiones te contestaron`),
  acuerdoEspera: (nombre: string) => `${nombre} te mandó el acuerdo`,
  acuerdoEsperaSub: 'Tócalo para revisarlo y contratar el camión.',
  calificaciones: (n: number) => (n === 1 ? '1 calificación' : `${n} calificaciones`),
  deQuien: (conductor: string, capacidad: string) =>
    `${conductor} · ${capacidad.replace(/^Hasta /, 'hasta ')}`,
  noContesta: (camion: string) =>
    `${/^(camioneta|van|pick|mudanza)/i.test(camion) ? 'La' : 'El'} ${camion} todavía no contesta.`,
  // El aviso a un solo camión
  leAvisamos: (nombre: string) => `Listo, le avisamos a ${nombre}`,
  leDejamosElAviso: 'Le dejamos el aviso; lo ve cuando abra Driver.',
  seConecto: (nombre: string) => `${nombre} se conectó. Ya puedes hablar con él.`,
  apenasSeConecte: 'Te avisamos apenas se conecte',
  enLinea: 'Tu conductor está en línea',
  apenasSeConecteSub: 'No tienes que quedarte en esta pantalla. Te llega un aviso al celular.',
  enLineaSub: 'Cuéntale qué vas a llevar y acuerden el precio.',
  verOtros: 'Ver otros camiones',
  abrirElChat: 'Abrir el chat',
  escribirle: (nombre: string) => `Escribirle a ${nombre}`,
  // Chat
  escribe: 'Escribe un mensaje…',
  enviar: 'Enviar',
  sinMensajes: 'Escríbele aquí para acordar los detalles.',
  // Acuerdo
  acuerdoDe: (nombre: string) => `Acuerdo que propone ${nombre}`,
  queSeLleva: 'Qué se lleva',
  diaDelViaje: 'Día del viaje',
  precio: 'Precio',
  cuandoPagas: 'Cuándo pagas',
  aceptar: 'Aceptar precio',
  pedirCambio: 'Pedir un cambio',
  queCambiar: '¿Qué quieres cambiar?',
  queCambiarEjemplo: 'Prefiero salir más temprano',
  otraDireccion: 'Si es la dirección, corrígela tú en «Cambiar el día, la hora o la ruta».',
  enviarCambio: (nombre: string) => `Enviar el cambio a ${nombre}`,
  cambioPedido: (nombre: string) => `Le pediste un cambio a ${nombre}. Te enviará otro acuerdo.`,
  acordado: 'Acuerdo aceptado',
  acordadoSub: (cuando: MomentoPago, seLlaman: boolean) =>
    `${seLlaman ? 'Desde ahora pueden llamarse por la app. ' : ''}Los datos para pagar aparecen ${
      cuando === 'al_cargar'
        ? 'al cargar'
        : cuando === 'mitad'
          ? 'al cargar y al entregar'
          : 'al entregar'
    }.`,
  verFlete: 'Ver mi camión contratado',
  // Tarjeta viva y «Tu camión»
  contrataste: 'Contrataste un camión',
  lleva: (nombre: string, queLleva: string) => `${nombre} lleva ${enMinuscula(queLleva)}`,
  desdeHasta: (recoger: string, entregar: string) => `De ${recoger} a ${entregar}`,
  tuCamion: 'Tu camión',
  pasos: {
    contratado: 'Contratado',
    recogida: 'Carga recogida',
    en_viaje: 'En viaje',
    entregado: 'Entregado',
    pagado: 'Pagado',
  } satisfies Record<PasoCamion, string>,
  faltan: (dias: number) =>
    dias < 0
      ? ''
      : dias === 0
        ? 'El viaje es hoy'
        : dias === 1
          ? 'Falta 1 día para el viaje'
          : `Faltan ${dias} días para el viaje`,
  yaRecogio: (nombre: string) => `${nombre} ya recogió tu carga`,
  saleDe: (queLleva: string, recoger: string, entregar: string) =>
    `${queLleva}. Sale de ${recoger} hacia ${entregar}.`,
  vaEnCamino: 'Tu carga va en camino',
  entregadaEn: (entregar: string) => `Carga entregada en ${entregar}`,
  precioCon: (nombre: string) => `Precio acordado con ${nombre}`,
  pagaPor: (monto: string) => `Paga ${monto} por pago móvil a`,
  tuPago: 'Tu pago',
  pagaras: (p: { nombre: string; carga: string; entrega: string; dia: string }) =>
    p.carga
      ? `Pagas ${p.carga}${p.dia && ` ${p.dia}`}, cuando ${p.nombre} recoja tu carga${p.entrega && `, y ${p.entrega} cuando la entregue`}.`
      : `Pagas ${p.entrega} cuando ${p.nombre} entregue tu carga.`,
  diaDePago: (dias: number, escrito: string) =>
    dias < 0 ? '' : dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : `el ${enMinuscula(escrito)}`,
  cuandoSalePagar: (nombre: string, alCargar: boolean) =>
    `Apenas ${nombre} marque que ${alCargar ? 'recogió' : 'entregó'} la carga, aquí te salen sus datos para pagarle y el botón «Ya pagué».`,
  banco: 'Banco',
  titular: 'Titular',
  pagoMovil: 'Pago móvil',
  pagaSub:
    'Paga a estos datos el equivalente en bolívares a la tasa oficial del día. Tu conductor confirma que le llegó.',
  yaPague: 'Ya pagué',
  leAvisamosPago: (nombre: string) => `Le avisamos a ${nombre} que ya pagaste.`,
  esperandoConfirme: (nombre: string) => `Esperando que ${nombre} confirme que recibió tu pago.`,
  sinPagoMovil: (nombre: string) => `Pídele a ${nombre} por el chat a dónde pagarle.`,
  confirmoPago: (nombre: string) => `${nombre} confirmó que recibió tu pago`,
  recibo: 'Recibo del viaje',
  camion: 'Camión',
  queSeLlevo: 'Qué se llevó',
  precioAcordado: 'Precio acordado',
  pago: 'Pago',
  pagoConfirmado: (porPagoMovil: boolean): string =>
    porPagoMovil ? 'Pago móvil, confirmado' : 'Confirmado',
  califica: (nombre: string) => `¿Cómo te fue con ${nombre}?`,
  calificaste: (nombre: string) => `Calificaste a ${nombre}`,
  tambienTeCalifico: (nombre: string, n: number) =>
    `${nombre} también te calificó a ti: ${n === 1 ? '1 estrella' : `${n} estrellas`}.`,
  quedaEnPedidos: 'Este viaje queda guardado en Pedidos, con su acuerdo y su recibo.',
  // Un problema con el flete
  problema: 'Tengo un problema con este flete',
  quePaso: '¿Qué pasó?',
  quePasoEjemplo: 'La nevera llegó con un golpe',
  faltaQuePaso: 'Cuéntanos qué pasó con tu flete.',
  enviarProblema: 'Enviar a soporte',
  problemaRecibido: 'Recibimos tu reporte. El equipo de soporte te escribe.',
  problemaDelOtro: (nombre: string) =>
    `${nombre} contó un problema con este flete. El equipo de soporte lo está viendo.`,
  enDisputa: 'El equipo de soporte está revisando este flete.',
  // En la pestaña Pedidos
  tusFletes: 'Tus camiones',
  estrellas: (n: number) => (n === 1 ? '1 estrella' : `${n} estrellas`),
  comentario: 'Cuéntanos más (opcional)',
  calificar: (nombre: string) => `Calificar a ${nombre}`,
  cancelarFlete: 'Cancelar este flete',
  cancelarSeguro: (nombre: string) => `¿Cancelar tu flete con ${nombre}?`,
  siCancelar: 'Sí, cancelar',
  abrirChat: (nombre: string) => `Chat con ${nombre}`,
  fotoRecogida: 'Foto de la carga al recogerla',
};

const EN: typeof ES = {
  titulo: 'Trucks',
  volver: 'Back',
  ayuda: 'Help',
  cargando: 'Loading…',
  reintentar: 'Try again',
  noSeCerro: 'We could not close your load. Check your connection and tap again.',
  sinRed: 'We couldn’t load this. Check your connection and try again.',
  enQueCiudad: 'Which city do you need the truck in?',
  enQueCiudadSub: 'You can hire a truck in any city where Divoox has trucks.',
  enVenezuela: 'The trucks are in Venezuela. Hire yours from wherever you are.',
  ciudadCon: (estado: string, n: number) =>
    [estado, n === 0 ? 'no trucks for now' : n === 1 ? '1 truck' : `${n} trucks`]
      .filter(Boolean)
      .join(' · '),
  sinCiudades: 'No trucks are listed yet. We’ll let you know as soon as we open in your city.',
  publicaTitulo: 'Post your load just once',
  publicaSub: (ciudad: string) =>
    `We notify every truck in ${ciudad} and they reply with their price.`,
  publicar: 'Post my load',
  eligeTu: 'Or pick a truck yourself. In which city?',
  carga: (capacidad: string) => capacidad.replace(/^Up to /, 'Carries up to '),
  cuantos: (n: number, ciudad: string, conectados: number) =>
    `${n === 1 ? '1 truck' : `${n} trucks`} in ${ciudad}, ${conectados} online now`,
  tusCargas: 'Your loads',
  vencio: 'Expired. Post it again.',
  respuestas: (n: number) =>
    n === 0 ? 'Waiting for prices' : n === 1 ? '1 price received' : `${n} prices received`,
  mensajesNuevos: (n: number) => (n === 1 ? '1 new message' : `${n} new messages`),
  sinCamiones: 'No trucks are listed in this city yet. Post your load and we’ll notify you.',
  conectado: 'Online',
  desconectado: 'Offline',
  viajes: (n: number) => (n === 1 ? '1 haul' : `${n} hauls`),
  conductorDe: 'Driver of this truck',
  estaDesconectado: 'Offline. You can still reach out.',
  siConectado: 'Online now. They get your load and reply with their price in the chat.',
  siDesconectado:
    'The driver gets a notification. Once they’re online, you agree on the price in the chat.',
  avisarle: 'Let them know I need it',
  pedirEste: 'Request this truck',
  queLlevas: 'What you’re hauling',
  queLlevasEjemplo: 'A living room set, a fridge and ten boxes',
  peso: 'About how much it weighs (lb)',
  tipoDeCarga: 'Type of load',
  comoVaLaGuia: 'Where your permit stands',
  guias: { tengo: 'I have it', sacando: 'I’m getting it', no_se: 'I don’t know' },
  yoCargo: 'I’ll take care of it',
  queLleveAyudantes: 'Bring helpers',
  cargaYPisos: 'Helpers and floors',
  documentosTitulo: 'Haul permits and waybills',
  documentosSub: 'They’re optional. Only the driver you hired sees them.',
  documentosNinguno: 'Add a PDF or a photo for your driver',
  documentosHay: (n: number) => `${n} of 5`,
  documentosLlenos: 'You’ve uploaded five. Tap one to remove it.',
  adjuntar: (n: number) =>
    n ? `Attach PDF or photo (${n} of 5)` : 'Attach PDF or photo (up to 5)',
  subiendo: (n: number, total: number) =>
    total > 1 ? `Uploading ${n} of ${total}…` : 'Uploading…',
  reintentarSubida: (n: number) => (n === 1 ? 'One left: upload it' : `${n} left: upload them`),
  elegirPdf: 'Choose a PDF',
  elegirFoto: 'Choose a photo',
  tomarFoto: 'Take a photo',
  datosGuia: 'Details for the permit',
  conductor: 'Driver',
  modelo: 'Model',
  placa: 'License plate',
  copiarDatos: 'Copy details',
  datosCopiados: 'Copied',
  noSeCopio: 'Couldn’t copy.',
  abrirDocumento: 'Open',
  quitarDocumento: 'Remove',
  listo: 'Done',
  recoger: 'Pick up at',
  entregar: 'Deliver to',
  dia: 'Which day',
  diaEnHora: (ciudad: string) => `Day in ${ciudad} local time`,
  faltaQue: 'Tell us what you are hauling.',
  faltaRecoger: 'Enter where the load is picked up.',
  faltaEntregar: 'Enter where the load is dropped off.',
  faltaDia: 'Choose the day of the haul: today or later.',
  hora: 'What time (optional)',
  horaMala: 'Type the time like this: 8:00.',
  creditoBarrios: 'Neighborhoods: © OpenStreetMap contributors',
  usarEscrito: (texto: string) => `Use “${texto}” and mark it on the map`,
  quienRecibeSub: 'Only the driver you hire sees it.',
  pesoMalo: 'Enter the weight in pounds, up to 132,277.',
  pedirUnCamion: 'Request a truck',
  yaTienes: 'You already have a request',
  avisadosYPrecios: (avisados, respuestas) =>
    [
      avisados === 1 ? '1 truck notified' : `${avisados} trucks notified`,
      respuestas === 0
        ? 'no replies yet'
        : respuestas === 1
          ? '1 replied'
          : `${respuestas} replied`,
    ].join(' · '),
  seguirPedido: 'View my request',
  seEnteran: 'The trucks we notified hear about the change.',
  nadieLoVe: 'It’s canceled and no truck sees it anymore.',
  pedirOtro: 'Request another truck',
  siguiente: 'Next',
  preguntaQue: 'What are you hauling?',
  preguntaRecoger: 'Where is the pickup?',
  preguntaEntregar: 'Where is the delivery?',
  soloElSector: 'Drivers see only the area until you hire one.',
  sinMarcar: 'Continue without marking it on the map',
  sinPunto: 'Not marked on the map',
  preguntaCuando: 'What day and what time?',
  hoy: 'Today',
  manana: 'Tomorrow',
  otroDia: 'Another day',
  horaDe: (ciudad) => (ciudad ? `Time in ${ciudad}` : 'Time'),
  cualquierHora: 'Any time',
  faltaHora: 'Type the time or tap “Any time”.',
  revisa: 'Review your request',
  diaYHora: 'Day and time',
  cambiarFila: 'Change',
  agregar: 'Add',
  siQuieres: 'If you want, add',
  fotos: 'Photos',
  cuantasFotos: (n) => (n === 1 ? '1 photo' : `${n} photos`),
  comoEsLaCarga: 'What does the load look like?',
  tomar: 'Take photo',
  elegir: 'Choose photo',
  quienVeFotos: 'Only the trucks that can take your load see them.',
  fotoNoSubio: 'We couldn’t upload that photo. Check your connection and choose it again.',
  subiendoFoto: 'Uploading your photo…',
  quitarFoto: (n) => `Remove photo ${n}`,
  tipoDeCamion: 'Type of truck',
  queCamion: 'What truck do you need?',
  cualquierCamion: 'Any truck',
  ayudantes: 'Helpers',
  cuantosAyudantes: 'How many helpers?',
  ninguno: 'None',
  pisoYAscensor: 'Floor and elevator',
  enQuePiso: 'What floor is it on?',
  dondeSeRecoge: 'At pickup',
  dondeSeEntrega: 'At delivery',
  conAscensor: 'Elevator',
  sinAscensor: 'No elevator',
  puntoDeReferencia: 'Landmark',
  comoLlega: 'How does the truck get there?',
  quienRecibeFila: 'Who meets the truck',
  aQuienBusca: 'Who should the driver look for?',
  nombre: 'Name',
  numero: 'Phone',
  laMisma: 'The same person',
  otraPersona: 'Someone else',
  pesoYTipo: 'Weight and type of load',
  cuantoPesa: 'How heavy is it, and what is it?',
  queTipo: 'What type of load is it?',
  enviarA: (n) =>
    !n ? 'Send my request' : n === 1 ? 'Send to 1 truck' : `Send to all ${n} trucks`,
  contestanLosQueQuieran: 'Whoever wants it replies with their own price, and you choose.',
  sinDeEseTipo: (n) =>
    `There are no trucks of that type right now. With “Any truck” it goes to ${n}.`,
  sinCamionesAhora:
    'There are no trucks for this load right now. Trucks that join later will see it.',
  cambiarTitulo: 'Change my load',
  cambiarCarga: 'Change the day, time, or route',
  siCambiaTodo:
    'The trucks we notified hear about the change. If you already had an agreement, they send it again.',
  guardarCambios: 'Save changes',
  siCambias: 'Trucks that already replied hear about the change and check their price.',
  tuCarga: 'Your load',
  avisados: (n: number, ciudad: string, fuera = 0) =>
    n === 0
      ? `Done, your load is posted in ${ciudad}`
      : fuera > 0
        ? n === 1
          ? 'Done, we notified 1 truck'
          : `Done, we notified ${n} trucks`
        : n === 1
          ? `Done, we notified 1 truck in ${ciudad}`
          : `Done, we notified ${n} trucks in ${ciudad}`,
  cuandoContesten: 'We’ll let you know when they reply',
  cuandoContestenSub:
    'You don’t have to stay on this screen. Every reply reaches your phone as a notification.',
  ruta: 'Route',
  deA: (recoger: string, entregar: string) => `${recoger} to ${entregar}`,
  diaCorto: 'Day',
  publicadaEn: (ciudad: string) => `We posted it in ${ciudad}, where it gets picked up.`,
  sinCamionesEn: (ciudad: string) => `There are no trucks in ${ciudad} for this load yet`,
  sinCamionesCerca: 'These nearby cities do have some. Open one and let a truck know.',
  sinCamionesSola: (ciudad: string) =>
    `Your load stays posted: trucks that join in ${ciudad} will see it.`,
  publicarOtraVez: 'Post it again',
  diaNuevo: 'New day of the haul',
  abrirATodos: 'Open it to every truck',
  aCuantosMas: (n: number, nombre: string, ciudad: string): string =>
    n === 0
      ? `There are no more trucks for this load right now. If you open it, trucks that join in ${ciudad} will see it.`
      : `It goes to ${n === 1 ? '1 more truck' : `${n} more trucks`}${
          nombre ? `, besides ${nombre}` : ''
        }. ${n === 1 ? 'They reply' : 'Each one replies'} with their price, and you choose.`,
  avisarles: (n: number) => (n === 0 ? 'Open it' : 'Notify them'),
  dejarlaSolo: (nombre: string): string =>
    nombre ? `Keep it with ${nombre} only` : 'Leave it as it is',
  otraCarga: 'Post another load',
  cambiarDia: 'Change',
  guardarDia: 'Save the change',
  retiraAcuerdo:
    'The agreement you received is withdrawn, and you’ll get a new one with the change.',
  cerrada: 'You closed this load. Trucks no longer see it.',
  vencida: 'This load has expired. Post it again with a new day.',
  contratada: 'You already booked a truck for this load.',
  cerrarCarga: 'Cancel this request',
  siCierras: 'If you cancel, your load closes and no truck sees it anymore.',
  cerrarCargaSeguro: 'Cancel this request? Your load closes and no truck sees it anymore.',
  siCerrar: 'Yes, cancel',
  no: 'No',
  publicadaHasta: (cuando: string) => `Your load stays posted until ${cuando}.`,
  preciosHasta: (cuando: string) => `These prices are good until ${cuando}.`,
  preciosVencidos: 'These prices have expired.',
  contestaron: (n: number) => (n === 1 ? '1 truck replied' : `${n} trucks replied`),
  acuerdoEspera: (nombre: string) => `${nombre} sent you the deal`,
  acuerdoEsperaSub: 'Tap to check it and book the truck.',
  calificaciones: (n: number) => (n === 1 ? '1 rating' : `${n} ratings`),
  deQuien: (conductor: string, capacidad: string) =>
    `${conductor} · ${capacidad.replace(/^Up to /, 'up to ')}`,
  noContesta: (camion: string) => `${camion}: no reply yet.`,
  leAvisamos: (nombre: string) => `Done, we notified ${nombre}`,
  leDejamosElAviso: 'We left them the notice; they see it when they open Driver.',
  seConecto: (nombre: string) => `${nombre} is online. You can talk now.`,
  apenasSeConecte: 'We’ll let you know once they’re online',
  enLinea: 'Your driver is online',
  apenasSeConecteSub: 'You don’t have to stay on this screen. You’ll get a notification.',
  enLineaSub: 'Tell them what you’re hauling and agree on the price.',
  verOtros: 'See other trucks',
  abrirElChat: 'Open the chat',
  escribirle: (nombre: string) => `Message ${nombre}`,
  escribe: 'Write a message…',
  enviar: 'Send',
  sinMensajes: 'Message them here to agree on the details.',
  acuerdoDe: (nombre: string) => `Deal proposed by ${nombre}`,
  queSeLleva: 'What’s being hauled',
  diaDelViaje: 'Day of the haul',
  precio: 'Price',
  cuandoPagas: 'When you pay',
  aceptar: 'Accept price',
  pedirCambio: 'Ask for a change',
  queCambiar: 'What would you like to change?',
  queCambiarEjemplo: 'I’d rather leave earlier',
  otraDireccion: 'If it’s the address, update it yourself in “Change the day, time, or route”.',
  enviarCambio: (nombre: string) => `Send the change to ${nombre}`,
  cambioPedido: (nombre: string) => `You asked ${nombre} for a change. They’ll send a new deal.`,
  acordado: 'Deal accepted',
  acordadoSub: (cuando: MomentoPago, seLlaman: boolean) =>
    `${seLlaman ? 'From now on you can call each other in the app. ' : ''}The payment details show up ${
      cuando === 'al_cargar'
        ? 'at pickup'
        : cuando === 'mitad'
          ? 'at pickup and on delivery'
          : 'on delivery'
    }.`,
  verFlete: 'See my booked truck',
  contrataste: 'You booked a truck',
  lleva: (nombre: string, queLleva: string) => `${nombre} is hauling ${enMinuscula(queLleva)}`,
  desdeHasta: (recoger: string, entregar: string) => `From ${recoger} to ${entregar}`,
  tuCamion: 'Your truck',
  pasos: {
    contratado: 'Booked',
    recogida: 'Load picked up',
    en_viaje: 'On the way',
    entregado: 'Delivered',
    pagado: 'Paid',
  },
  faltan: (dias: number) =>
    dias < 0
      ? ''
      : dias === 0
        ? 'The haul is today'
        : dias === 1
          ? '1 day until the haul'
          : `${dias} days until the haul`,
  yaRecogio: (nombre: string) => `${nombre} picked up your load`,
  saleDe: (queLleva: string, recoger: string, entregar: string) =>
    `${queLleva}. Leaving ${recoger} for ${entregar}.`,
  vaEnCamino: 'Your load is on its way',
  entregadaEn: (entregar: string) => `Load delivered to ${entregar}`,
  precioCon: (nombre: string) => `Price agreed with ${nombre}`,
  pagaPor: (monto: string) => `Pay ${monto} by pago móvil (Venezuelan mobile payment) to`,
  tuPago: 'Your payment',
  pagaras: (p: { nombre: string; carga: string; entrega: string; dia: string }) =>
    p.carga
      ? `You pay ${p.carga}${p.dia && ` ${p.dia}`}, when ${p.nombre} picks up your load${p.entrega && `, and ${p.entrega} when they deliver it`}.`
      : `You pay ${p.entrega} when ${p.nombre} delivers your load.`,
  diaDePago: (dias: number, escrito: string) =>
    dias < 0 ? '' : dias === 0 ? 'today' : dias === 1 ? 'tomorrow' : `on ${escrito}`,
  cuandoSalePagar: (nombre: string, alCargar: boolean) =>
    `As soon as ${nombre} marks the load as ${alCargar ? 'picked up' : 'delivered'}, their payment details and the “I paid” button show up here.`,
  banco: 'Bank',
  titular: 'Account holder',
  pagoMovil: 'Pago móvil',
  pagaSub:
    'Pay these details the equivalent in bolívares at the official rate of the day. Your driver confirms it arrived.',
  yaPague: 'I paid',
  leAvisamosPago: (nombre: string) => `We told ${nombre} that you paid.`,
  esperandoConfirme: (nombre: string) => `Waiting for ${nombre} to confirm they got your payment.`,
  sinPagoMovil: (nombre: string) => `Ask ${nombre} in the chat where to pay them.`,
  confirmoPago: (nombre: string) => `${nombre} confirmed they got your payment`,
  recibo: 'Haul receipt',
  camion: 'Truck',
  queSeLlevo: 'What was hauled',
  precioAcordado: 'Agreed price',
  pago: 'Payment',
  pagoConfirmado: (porPagoMovil: boolean): string =>
    porPagoMovil ? 'Pago móvil, confirmed' : 'Confirmed',
  califica: (nombre: string) => `How did it go with ${nombre}?`,
  calificaste: (nombre: string) => `You rated ${nombre}`,
  tambienTeCalifico: (nombre: string, n: number) =>
    `${nombre} rated you too: ${n === 1 ? '1 star' : `${n} stars`}.`,
  quedaEnPedidos: 'This haul stays in Orders, with its deal and its receipt.',
  problema: 'I have a problem with this haul',
  quePaso: 'What happened?',
  quePasoEjemplo: 'The fridge arrived with a dent',
  faltaQuePaso: 'Tell us what happened with your haul.',
  enviarProblema: 'Send to support',
  problemaRecibido: 'We got your report. The support team will write to you.',
  problemaDelOtro: (nombre: string) =>
    `${nombre} reported a problem with this haul. The support team is on it.`,
  enDisputa: 'The support team is reviewing this haul.',
  tusFletes: 'Your trucks',
  estrellas: (n: number) => (n === 1 ? '1 star' : `${n} stars`),
  comentario: 'Tell us more (optional)',
  calificar: (nombre: string) => `Rate ${nombre}`,
  cancelarFlete: 'Cancel this haul',
  cancelarSeguro: (nombre: string) => `Cancel your haul with ${nombre}?`,
  siCancelar: 'Yes, cancel',
  abrirChat: (nombre: string) => `Chat with ${nombre}`,
  fotoRecogida: 'Photo of the load at pickup',
};

export const textosCamiones = (idioma: Idioma) => (idioma === 'en' ? EN : ES);

/** El nombre de un paso del flete («Carga recogida», «En viaje»…). */
export const nombreDePaso = (idioma: Idioma, paso: PasoCamion): string =>
  new Map(Object.entries(textosCamiones(idioma).pasos)).get(paso) ?? '';

/** «2026-12-28» → «lunes 28 de diciembre» / «Monday, December 28». Sin zona: el día es el que es. */
export function diaLargo(dia: string, idioma: Idioma): string {
  const [a, m, d] = dia.split('-').map(Number);
  if (!a || !m || !d) return dia;
  const texto = new Intl.DateTimeFormat(idioma === 'en' ? 'en-US' : 'es-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(a, m - 1, d)));
  // En español, como en la demostración aprobada: sin la coma después del día de la semana.
  return idioma === 'en' ? texto : texto.replace(', ', ' ');
}

/** El día al empezar un renglón: «Lunes 28 de diciembre». */
export function diaTitulo(dia: string, idioma: Idioma, hora?: string | null): string {
  const d = conHora(diaLargo(dia, idioma), hora, idioma === 'en' ? 'en' : 'es');
  return d.charAt(0).toUpperCase() + d.slice(1);
}

/** Lo que pesa la carga, si el cliente lo dijo: «Unos 5.000 kg» / «About 11,023 lb». */
export function textoPeso(kg: number | null | undefined, idioma: Idioma): string {
  if (!kg || kg <= 0) return '';
  return `${idioma === 'en' ? 'About' : 'Unos'} ${pesoConUnidad(kg, idioma === 'en' ? 'en' : 'es')}`;
}

/** Lo que lleva, con su peso al lado si lo trae. */
export const cargaConPeso = (
  c: { queLleva: string; pesoKg?: number | null },
  idioma: Idioma,
): string => [c.queLleva, textoPeso(c.pesoKg, idioma)].filter(Boolean).join(' · ');

/** El día de hoy del teléfono, «AAAA-MM-DD» (solo si no se sabe la hora de la ciudad de recogida). */
export function hoyDelTelefono(ahora = new Date(), masDias = 0): string {
  const d = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + masDias);
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

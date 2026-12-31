import type { Guia } from './guias';

/**
 * C-GUIA-GERENTE (6 dic 2026, orden de Richard por Gerencia) — todos los países. El manual del Gerente de
 * Zona en Docs, en un solo enlace para mandárselo a todos: una portada con el índice y una guía por parte.
 * Todo sale del código de verdad (panel del Gerente de Zona en /manager, Driver y servidor), no de memoria.
 * Las partes que ya tenían guía («Mi equipo», el tabulador) se enlazan desde el índice, no se copian.
 * Modelo: docs/MODELO-GERENTE-DE-ZONA.md (un Gerente por zona, «equipo», acuerdo sin vencimiento).
 *
 * Enlaces cortos para compartir: divoox.com/docs/gerente-de-zona (español, ver `enlaceCortoDocs` en
 * packages/compartido/src/rutasPublicas.ts) y divoox.com/docs/zone-manager-handbook (inglés).
 */

/** La portada y su índice: las partes del manual en orden («seccion/guia»). */
export const PORTADA_MANUAL_GERENTE = 'zone-manager-handbook';
export const INDICE_MANUAL_GERENTE = [
  'business/zone-manager',
  'business/zone-manager-live-team',
  'business/zone-manager-register-driver',
  'business/zone-manager-complete-verification',
  'business/zone-manager-forgot-pin',
  'business/zone-manager-several-zones',
  'business/zone-manager-sign-ups',
  'business/zone-manager-businesses',
  'business/zone-manager-food-coupons',
  'business/zone-manager-support-inbox',
  'business/zone-manager-settle-with-divoox',
  'business/zone-manager-sell-balance',
  'business/zone-manager-confirm-top-ups',
  'business/zone-manager-pay-cash-outs',
  'business/zone-manager-withdrawals',
  'business/zone-manager-earnings',
  'business/zone-manager-promotional-balance',
  'business/zone-manager-operations-managers',
  'drivers/invite-drivers-and-teams',
  'drivers/zone-price-list',
  'business/zone-manager-panic-alerts',
  'business/zone-manager-support-and-safety',
];

/**
 * Los datos de la cuenta de Divoox donde el Gerente de Zona hace su entrega semanal, por país. Los da
 * Richard (banco, titular, RIF o número de cuenta, pago móvil). Mientras falten, la guía dice que la
 * Gerencia de Divoox se los da al nombrarlo; cuando se anoten aquí, la guía los muestra tal cual.
 */
export const DATOS_ENTREGA_DIVOOX: { es: string | null; en: string | null } = {
  es: null,
  en: null,
};

const entregaEs =
  DATOS_ENTREGA_DIVOOX.es ??
  'La Gerencia de Divoox te da, al nombrarte, los datos de la cuenta donde haces tu entrega. Usa siempre esos datos y ningún otro.';
const entregaEn =
  DATOS_ENTREGA_DIVOOX.en ??
  'When you are appointed, Divoox management gives you the details of the account where you hand over your settlement. Always use those details and no others.';

const es: Guia[] = [
  {
    id: PORTADA_MANUAL_GERENTE,
    titulo: 'Manual del Gerente de Zona',
    resumen:
      'Todo lo que hace un Gerente de Zona de Divoox, en un solo lugar: tu cargo, cómo vendes saldo y pagas ganancias en efectivo, cómo entregas lo vendido a Divoox, cuánto ganas, el saldo promocional que repartes, tu equipo, el tabulador, los avisos de pánico y las reglas de seguridad.',
    indice: INDICE_MANUAL_GERENTE,
    explicacion: [
      'Como Gerente de Zona trabajas con dos herramientas. La primera es tu panel de Gerente de Zona, en divoox.com/es/gerente: ahí ves a tu equipo en vivo, registras y verificas a conductores nuevos, vendes saldo, pagas ganancias en efectivo y llevas tu caja. Entras con tu celular y un código que te llega por WhatsApp, y cada operación se confirma con tu PIN de 4 números.',
      'La segunda es Divoox Driver, la app de los conductores. En «Mi equipo» ves a tu gente, le compartes la app, la contactas con un toque y sigues tus ganancias de Gerente de Zona.',
      'Lee las partes en orden la primera vez. Después, vuelve a la que necesites: cada una tiene sus pasos y capturas de la pantalla real.',
    ],
    capturas: [
      {
        src: '/docs/gerente-manual-panel-es.webp',
        alt: 'El panel de Gerente de Zona de Divoox en el celular, con los botones Pagar y Vender saldo, el fondo para pagar y lo que se debe a Divoox por saldo vendido.',
        pie: 'Tu panel de Gerente de Zona: pagar ganancias, vender saldo y tu caja, en una sola pantalla. Los nombres y montos de la imagen son de ejemplo.',
      },
      {
        src: '/docs/invitar-mi-equipo-es.webp',
        alt: '«Mi equipo» en Divoox Driver con las cifras del equipo y la lista de la gente, cada una con lo que le falta.',
        pie: '«Mi equipo» en Divoox Driver: tu gente, en vivo. Los datos de la imagen son de ejemplo.',
      },
    ],
    preguntas: [
      '¿Dónde está la guía completa del Gerente de Zona?',
      '¿Qué herramientas usa un Gerente de Zona?',
      '¿Cómo entro a mi panel de Gerente de Zona?',
    ],
    pasos: [
      'Abre divoox.com/es/gerente en tu celular o tu computadora.',
      'Escribe tu celular y toca «Recibir mi código». Escribe el código que te llega por WhatsApp y toca «Confirmar».',
      'La primera vez, crea tu PIN de 4 números y toca «Guardar mi PIN». Lo vas a escribir en cada venta, cada pago y al cerrar el día.',
      'Abre Divoox Driver y entra a «Mi equipo» para ver a tu gente y tus ganancias.',
      'Sigue el índice de arriba, parte por parte.',
    ],
    nota: 'Comparte este manual con el enlace corto divoox.com/docs/gerente-de-zona.',
  },
  {
    id: 'zone-manager-live-team',
    titulo: 'En vivo: tu equipo ahora mismo',
    resumen:
      'Al entrar a tu panel ves primero «En vivo»: cuántos de tu equipo están conectados ahora, cuántos están en una carrera, cuántos pueden trabajar y cuántos son en total. En «Ver mi equipo» está cada persona con lo que le falta y un botón para escribirle o llamarla.',
    explicacion: [
      'En vivo muestra el total de la zona por vehículo y cuántos están conectados o en viaje. Conectados ahora cuenta a quienes tienen señal reciente, incluidos los que están en pausa o en viaje. Se actualiza cada minuto. La lista individual muestra hasta 200 personas del equipo.',
      'En «Ver mi equipo», o en la pestaña «En vivo», está el botón para compartir la app y la lista de tu gente (todo el que se registra en tu ciudad entra solo): primero los conectados. Cada persona trae su vehículo y su placa, cómo está («En una carrera», «Conectado ahora», «Puede trabajar») o, en rojo, lo que le falta para trabajar.',
      'En Pendientes verás por qué conviene hablar con cada conductor. Si ya le escribiste, pulsa «Ya lo contacté», incluso si lo hiciste antes de esta actualización. Abrir WhatsApp o recibir un aviso automático no registra un contacto personal.',
      'Debajo, «Vehículo sin fotos» junta a quienes guardaron su vehículo en Divoox Driver y no subieron la foto del frente y todavía no han hecho ningún viaje: les falta ese paso para terminar su registro. Cada persona sale en su tarjeta, con su celular y desde cuándo. «Escribirle por WhatsApp a…» abre tu WhatsApp con el mensaje ya escrito: solo tienes que enviarlo. Dile que abra Divoox Driver: la app la lleva directo a tomar la foto. Apenas la sube, sale de la lista. Si no hay nadie así en tu ciudad, la lista no aparece.',
      'En Contactados verás a quién atendió tu equipo. Cuando desaparezcan todos los motivos, el conductor pasará a Resueltos durante siete días. Si surge un motivo nuevo volverá a Pendientes. Marcar el contacto no cierra un viaje.',
      'Con los filtros ves solo a los conectados o solo a quienes les falta algo, y con el buscador encuentras a alguien por su nombre o su placa. Los botones «WhatsApp» y «Llamar» abren la conversación o la llamada con esa persona.',
      'Arriba, en «Buscar en tu zona» (Ctrl o ⌘ + K), escribe el nombre, correo, últimos cuatro dígitos del celular, placa, cédula o código. Los resultados separan conductores, clientes y comercios. Solo se abre la ficha del conductor. Con permiso de revisión, «Revisar documentos» te permite aprobar, rechazar o pedir otra foto. Abre el resultado para ver qué debe reenviar el conductor y qué debe revisar Divoox. Un viaje en pausa y un retiro pendiente son asuntos distintos. Si no hay solicitud y la ficha permite retirarlo, el conductor debe pedir el retiro en Driver. Con permiso puedes consultar fotos o pedir una corrección con motivo y plazo.',
    ],
    capturas: [
      {
        src: '/docs/gerente-en-vivo-es.webp',
        alt: 'El inicio del panel de Gerente de Zona con la franja En vivo: conectados ahora en verde, en carrera, pueden trabajar y en tu equipo, con los botones Ver mi equipo y Registrar conductor.',
        pie: '«En vivo», lo primero de tu panel. Nombres y números de ejemplo.',
      },
      {
        src: '/docs/gerente-mi-equipo-es.webp',
        alt: 'La lista de tu equipo con las cifras, el botón para compartir la app, los filtros y cada persona con su vehículo, su estado y los botones WhatsApp y Llamar.',
        pie: 'Tu equipo: primero los conectados, con WhatsApp y llamar a un toque. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-vehiculo-sin-fotos-es.webp',
        alt: 'La lista Vehículo sin fotos del panel del Gerente de Zona: cada conductor en su tarjeta con su vehículo, su celular y los botones Escribirle por WhatsApp y Llamar con su nombre.',
        pie: '«Vehículo sin fotos»: escríbeles con un toque para que suban la foto. Datos de ejemplo.',
      },
    ],
    preguntas: [
      '¿Cuántos conductores de mi equipo están conectados ahora?',
      '¿Dónde veo a mi equipo en el panel de Gerente de Zona?',
      '¿Cómo le escribo a alguien de mi equipo?',
      '¿Quiénes de mi ciudad guardaron su vehículo y no subieron la foto?',
    ],
    pasos: [
      'Entra a tu panel de Gerente de Zona: «En vivo» es lo primero que ves.',
      'Toca «Ver mi equipo» para ver a cada persona.',
      'Usa «Conectados» o «Les falta algo» para filtrar, o busca por nombre o placa.',
      'Toca «WhatsApp» o «Llamar» para hablar con esa persona.',
      'Toca «Compartir enlace» para invitar a alguien nuevo a tu equipo.',
    ],
  },
  {
    id: 'zone-manager-register-driver',
    titulo: 'Registrar y verificar a un conductor',
    resumen:
      'Cuando alguien quiere trabajar contigo, lo registras tú mismo desde tu panel, en persona: sus datos como están en su cédula, las fotos de su cédula, su cara y su moto. Queda en tu equipo y el equipo de Divoox revisa las fotos y activa su cuenta.',
    explicacion: [
      'Tú haces la verificación en persona: tienes delante a la persona y su cédula. Escribe su nombre y apellido exactamente como en la cédula, su celular, su fecha de nacimiento y el número de cédula. La ciudad es la tuya y ya viene puesta.',
      'Después, los datos de la moto (marca, color, año y placa) y las fotos: la cédula de frente, la cara de la persona, la moto de frente, la placa y el título o carnet de circulación. Tómalas con «Tomar foto» o elige una que ya tengas.',
      'Marca la casilla solo si la persona aceptó los términos de Divoox, que la registres con esos datos y recibir mensajes de Divoox por WhatsApp. Lo que escribes se guarda solo en tu navegador mientras terminas.',
      'Al tocar «Registrar y enviar a Divoox», la persona entra a tu equipo y sus fotos llegan al equipo de Divoox, que las revisa y activa la cuenta. Tú ves lo que le falta y el mensaje listo para mandarle por WhatsApp con cómo entrar a Divoox Driver.',
      'Si el celular ya tiene una cuenta, el panel te lo dice y no crea otra: la misma persona nunca tiene dos cuentas.',
      'Registrar y verificar conductores es un permiso que Divoox da a cada persona. Si en tu panel no ves «Registrar conductor» ni el botón «Verificación», tu cuenta no lo tiene activo: todo lo demás (vender saldo, pagar, «En vivo» y tu equipo) funciona igual. Si lo necesitas, pídeselo al equipo de Divoox.',
    ],
    capturas: [
      {
        src: '/docs/gerente-registrar-datos-es.webp',
        alt: 'El formulario Registrar conductor con el nombre, el celular, la ciudad ya puesta y la fecha de nacimiento.',
        pie: 'Los datos de la persona, como en su cédula. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-registrar-fotos-es.webp',
        alt: 'Las casillas de las fotos: cédula, cara, moto de frente, placa y título, cada una con Elegir foto y Tomar foto.',
        pie: 'Las fotos se toman con la cámara del celular o la computadora.',
      },
      {
        src: '/docs/gerente-registro-hecho-es.webp',
        alt: 'Conductor registrado: ya está en tu equipo, el equipo de Divoox revisa sus fotos, con lo que le falta y el mensaje para mandarle por WhatsApp.',
        pie: 'Listo: está en tu equipo y Divoox revisa sus fotos. Datos de ejemplo.',
      },
    ],
    preguntas: [
      '¿Cómo registro a un conductor desde mi panel de Gerente de Zona?',
      '¿Quién aprueba a los conductores que registro?',
      '¿Qué fotos necesito para registrar a un conductor?',
    ],
    pasos: [
      'En tu inicio, toca «Registrar conductor».',
      'Escribe los datos de la persona como están en su cédula.',
      'Escribe los datos de la moto y toma las fotos que se piden.',
      'Marca la casilla de consentimiento y toca «Registrar y enviar a Divoox».',
      'Toca «Mandarle el aviso por WhatsApp» para que sepa cómo entrar a Divoox Driver.',
    ],
    nota: 'Nunca registres a alguien sin tenerlo delante con su cédula, ni con datos o fotos de otra persona.',
  },
  {
    id: 'zone-manager-complete-verification',
    titulo: 'Ver en qué va cada conductor y completar su verificación',
    resumen:
      'En «Mi equipo», cada conductor tiene el botón «Verificación». Ahí ves en qué va su identidad y su vehículo: falta, en revisión de Divoox, aprobado o Divoox pidió una foto nueva. Si le falta algo, se lo completas en persona con las fotos que faltan, también si se registró solo desde Divoox Driver.',
    explicacion: [
      'Abre «Mi equipo» y toca «Verificación» en la persona. Arriba ves dos pasos, su identidad y su vehículo, cada uno con su estado: «Falta», «En revisión de Divoox», «Aprobado» o «Divoox pidió una foto nueva».',
      'Si Divoox pidió una foto de nuevo, el panel te dice cuál y por qué, por ejemplo «la foto de la cara (salió borrosa)».',
      'Abajo aparecen solo las fotos que faltan o que Divoox pidió de nuevo. Con la persona a tu lado, tómalas con la cámara. Si todavía no tiene vehículo registrado, el panel te pide los datos de la moto.',
      'Marca la casilla de consentimiento y toca «Enviar a revisión de Divoox». Las fotos llegan al equipo de Divoox, que decide y le avisa por WhatsApp. Tú nunca apruebas: verificas en persona.',
      'Si en «Registrar conductor» escribes un celular que ya tiene cuenta de conductor, el panel no crea otra: te ofrece «Completar su verificación» para esa misma cuenta.',
    ],
    capturas: [
      {
        src: '/docs/gerente-verificacion-es.webp',
        alt: 'La verificación de un conductor: identidad con Divoox pidió una foto nueva, vehículo en revisión de Divoox, y la casilla para tomar la foto de la cara.',
        pie: 'Cada paso con su estado y solo la foto que falta. Datos de ejemplo.',
      },
    ],
    preguntas: [
      '¿Cómo veo en qué va la verificación de un conductor de mi equipo?',
      '¿Cómo completo la verificación de un conductor que se registró solo?',
      '¿Qué hago si Divoox pidió una foto nueva de un conductor?',
    ],
    pasos: [
      'Abre «Mi equipo» y toca «Verificación» en la persona.',
      'Mira el estado de su identidad y de su vehículo.',
      'Toma, con la persona a tu lado, las fotos que se piden.',
      'Marca la casilla y toca «Enviar a revisión de Divoox».',
    ],
    nota: 'Toma las fotos solo con la persona delante y con sus documentos originales.',
  },
  {
    id: 'zone-manager-several-zones',
    titulo: 'Si diriges varias zonas',
    resumen:
      'Si Divoox te nombra Gerente de más de una zona, todo sigue en un solo panel. Arriba aparece el selector de zona: eliges la zona en la que trabajas, o «Todas mis zonas» para ver el resumen de cada una y la suma. En cada zona tienes tu propio equipo y tu propio código.',
    explicacion: [
      'Cada zona es tuya por separado: tiene su equipo (quien se registra en esa ciudad) y sus ganancias. Tu 15 % de lo que Divoox gana con tu equipo se cuenta zona por zona, y el saldo que vendes cuenta en la zona donde lo vendiste.',
      'Arriba del panel, toca el selector de zona y elige una. Desde ese momento todo lo que ves y haces es de esa zona: «En vivo», «Mi equipo», registrar y verificar conductores, vender saldo, pagar ganancias y los retiros por pagar.',
      'Elige «Todas mis zonas» para ver, de cada zona, cuántas personas tienes en tu equipo, cuántas están conectadas, cuántas en carrera y cuántos retiros esperan pago, con el total abajo. Toca «Abrir» en una zona para trabajar en ella.',
      'El dinero de Divoox que tienes en la mano es uno solo para todas tus zonas: aparece una vez, arriba del resumen.',
      'Solo ves tus zonas. Ninguna otra zona aparece en tu panel, aunque tenga su propio Gerente de Zona.',
    ],
    capturas: [
      {
        src: '/docs/gerente-zonas-selector-es.webp',
        alt: 'El panel del Gerente de Zona con el selector de zona arriba, en la Zona Norte, y la franja En vivo de esa zona.',
        pie: 'El selector de zona arriba del panel: todo lo de abajo es de la zona elegida. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-zonas-todas-es.webp',
        alt: 'Todas mis zonas: el dinero de Divoox en tu mano y una tarjeta por zona con su equipo, conectados, en carrera y retiros por pagar.',
        pie: '«Todas mis zonas»: cada zona con sus números y el botón «Abrir». Datos de ejemplo.',
      },
    ],
    preguntas: [
      '¿Cómo cambio de zona en mi panel de Gerente?',
      'Soy Gerente de dos zonas, ¿cómo veo las dos?',
      '¿Tengo un código distinto en cada zona?',
    ],
    pasos: [
      'Toca el selector de zona arriba del panel.',
      'Elige la zona en la que vas a trabajar.',
      'Para ver todas juntas, elige «Todas mis zonas».',
      'Toca «Abrir» en una zona para volver a trabajar en ella.',
    ],
    nota: 'Antes de vender saldo o pagar, mira en el selector que estás en la zona correcta.',
  },
  {
    // C-PALANCAS-GERENTE (12 dic 2026): la pestaña «Registros», que Divoox habilita gerente por gerente.
    id: 'zone-manager-sign-ups',
    titulo: 'Registros: cuánta gente se registra en tu ciudad',
    resumen:
      'En la pestaña «Registros» de tu panel ves cuántos clientes, conductores y comercios crearon su cuenta en tu ciudad: hoy, ayer, en los últimos siete y treinta días y en total. También ves la curva día por día, cuántos confirmaron su celular y cuántos conductores ya están aprobados para trabajar.',
    explicacion: [
      'La pestaña «Registros» aparece en tu panel cuando Divoox la habilita para tu cuenta. Si no la ves y la necesitas para tu trabajo, pídesela a la Gerencia de Divoox.',
      'Arriba hay una tarjeta por cada tipo de cuenta: clientes, conductores y comercios. El número grande es lo de hoy. Debajo van ayer, los últimos siete días, los últimos treinta y el total desde el primer día.',
      '«Confirmaron su celular» te dice cuántas de esas personas ya pusieron el código que les llegó a su teléfono. En conductores ves además «Aprobados para trabajar»: los que ya pasaron su verificación.',
      '«Registros por día» es la curva de los últimos treinta días. Elige «Todos», «Clientes», «Conductores» o «Comercios» y toca una barra para ver el número de ese día. Si prefieres leerlo en números, abre «Ver los días como tabla».',
      '«Últimos registros» es la lista de las cuentas más nuevas, con el nombre, el tipo de cuenta, si confirmó su celular y la fecha.',
      'Ves solo tu ciudad. Si diriges varias, ves la suma y el detalle de cada una. Los días van con la hora de tu ciudad: tu «hoy» empieza a tu medianoche.',
    ],
    capturas: [
      {
        src: '/docs/gerente-registros-pestana-es.webp',
        alt: 'El panel del Gerente de Zona con las pestañas Inicio, En vivo, Operaciones, Registros y Retiros.',
        pie: 'La pestaña «Registros», arriba de tu panel. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-registros-cifras-es.webp',
        alt: 'La pestaña Registros con la tarjeta de clientes: los de hoy, ayer, los últimos siete y treinta días, el total y cuántos confirmaron su celular.',
        pie: 'Una tarjeta por tipo de cuenta: hoy en grande y, debajo, el resto. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-registros-curva-es.webp',
        alt: 'Registros por día de los últimos treinta días, en barras, con los botones Todos, Clientes, Conductores y Comercios.',
        pie: 'La curva día por día. Toca una barra para ver ese día. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-registros-lista-es.webp',
        alt: 'La lista Últimos registros con el nombre de cada persona, su tipo de cuenta, si confirmó su celular y la fecha.',
        pie: '«Últimos registros»: las cuentas más nuevas de tu ciudad. Nombres de ejemplo.',
      },
    ],
    preguntas: [
      '¿Cómo veo cuánta gente se registró hoy en mi ciudad?',
      '¿Por qué no me aparece la pestaña Registros en mi panel?',
      '¿Puedo ver cuántos conductores están aprobados en mi ciudad?',
    ],
    pasos: [
      'Abre tu panel de Gerente de Zona.',
      'Toca la pestaña «Registros».',
      'Mira las tarjetas de clientes, conductores y comercios.',
      'Baja a «Registros por día» y toca una barra para ver ese día.',
      'Baja a «Últimos registros» para ver las cuentas más nuevas.',
    ],
    nota: 'Estos números son para tu trabajo en tu zona. No los compartas fuera de tu equipo.',
  },
  {
    // C-COMERCIOS-DEL-GERENTE (25 dic 2026): los comercios de su ciudad y cuáles no han subido su carta.
    id: 'zone-manager-businesses',
    titulo: 'Comercios: ayuda a los de tu ciudad a subir su carta',
    resumen:
      'En la pestaña «Comercios» de tu panel ves los comercios registrados en tu ciudad y en qué va cada uno. Arriba salen los que ya fueron aprobados y todavía no cargaron ningún producto: esos son los que necesitan tu visita, porque sin productos los clientes no los ven.',
    explicacion: [
      'La pestaña «Comercios» aparece en tu panel cuando Divoox la habilita para tu cuenta. Si no la ves y la necesitas para tu trabajo, pídesela a la Gerencia de Divoox.',
      'Arriba hay un aviso con cuántos comercios aprobados no tienen carta. Un comercio aprobado ya puede vender, pero si no cargó productos, los clientes no lo encuentran en la app.',
      'Cada comercio lleva una etiqueta con su paso. «Aprobado, sin carta»: no cargó nada. «Le faltan productos»: ya cargó algo y con eso ya puede vender, pero todavía no llega a los tres productos que le pedimos para arrancar con buena carta. «En revisión»: Divoox todavía está revisando su cuenta. «Listo para vender»: ya tiene su carta. «En pausa»: está en pausa y por ahora no vende.',
      'Debajo del nombre ves lo que importa en su paso. Si no tiene carta o le faltan productos: cuántos tiene, hace cuántos días fue aprobado y cuántos recordatorios le envió Divoox. Si está en revisión: el día en que se registró. Si está listo: si está abierto o cerrado en este momento. Mientras más días lleva sin carta, más arriba sale.',
      'Con los botones de arriba de la lista ves un solo grupo: todos, los que no tienen carta, los que tienen pocos productos, los que están en revisión o los que ya están listos.',
      'Cómo ayudas: visita el comercio y acompáñalo a subir sus primeros tres productos desde la app Divoox Merchant. Puede cargarlos uno por uno, con una foto de su carta o con una planilla.',
      'Ves solo tu ciudad. Si diriges varias, ves los comercios de todas. El teléfono del comercio aparece solo si Divoox te habilitó ver los datos de contacto.',
    ],
    capturas: [
      {
        src: '/docs/gerente-comercios-pestana-es.webp',
        alt: 'El panel del Gerente de Zona con sus pestañas; entre ellas, Comercios.',
        pie: 'La pestaña «Comercios», arriba de tu panel. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-comercios-aviso-es.webp',
        alt: 'La pestaña Comercios con el aviso de dos comercios aprobados que no tienen carta y los botones para ver cada grupo.',
        pie: 'Arriba, los que necesitan tu visita. Debajo, los botones para ver cada grupo. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-comercios-lista-es.webp',
        alt: 'La lista de comercios con la etiqueta de cada uno: aprobado sin carta, le faltan productos, en revisión y listo para vender.',
        pie: 'Cada comercio con su paso, sus productos y los recordatorios que ya recibió. Nombres de ejemplo.',
      },
    ],
    preguntas: [
      '¿Cómo sé qué comercios de mi ciudad no han subido su carta?',
      '¿Por qué un comercio aprobado no aparece en la app de los clientes?',
      '¿Cuántos productos necesita un comercio para empezar a vender?',
      '¿Por qué no me aparece la pestaña Comercios en mi panel?',
    ],
    pasos: [
      'Abre tu panel de Gerente de Zona.',
      'Toca la pestaña «Comercios».',
      'Lee el aviso de arriba: te dice cuántos comercios aprobados no tienen carta.',
      'Toca «Aprobado, sin carta» para ver solo esos.',
      'Visita cada uno y ayúdalo a subir sus primeros tres productos desde Divoox Merchant.',
      'Vuelve a la pestaña: cuando tenga su carta, pasa a «Listo para vender».',
    ],
    nota: 'Esta lista es para tu trabajo en tu zona. No la compartas fuera de tu equipo.',
  },
  {
    // C-CUPON-COMIDA-GERENTE (26 dic 2026): los cupones de los combos que le compró a un comercio.
    id: 'zone-manager-food-coupons',
    titulo: 'Cupones de comida: regala los combos que le compraste a un comercio',
    resumen:
      'Cuando le compras combos a un comercio de tu ciudad para regalarlos, los anotas en tu panel y sacas un cupón por cada combo. Cada cupón es un tique con el combo, el comercio y su código, listo para WhatsApp o para imprimir. Quien lo usa no paga la comida, porque ya está pagada, y le paga al conductor la carrera y el servicio.',
    explicacion: [
      '«Cupones de comida» aparece debajo de la lista de comercios, en la pestaña «Comercios», cuando Divoox lo habilita para tu cuenta. Si no lo ves y lo necesitas para tu trabajo, pídeselo a la Gerencia de Divoox.',
      'Primero llegas a un acuerdo con el comercio y le pagas tú los combos. Divoox no mueve dinero con estos cupones: solo deja anotado cuántos combos compraste, a qué precio y a quién.',
      'Después llenas los datos: el comercio, qué combo lleva el cupón (escríbelo como lo va a leer la persona), el precio de cada combo, cuántos compraste y hasta qué día sirven.',
      'La captura del pago al comercio es obligatoria. El comercio recibe un aviso con cuántos combos le compraste y cuánto fue, para que sepa que van a llegar esos pedidos.',
      'Solo aparecen los comercios de tu ciudad que ya están aprobados, tienen productos en su carta y cargaron su cuenta para recibir pagos. Si a un comercio le falta la carta o esa cuenta, la pantalla te lo dice: ayúdalo primero a cargarla en Divoox Merchant y después cómprale los combos.',
      'Al generar, sale un cupón por cada combo, cada uno con su código. El tique dice qué combo lleva, en qué comercio, que la comida ya está pagada y que quien lo usa le paga al conductor la carrera y el servicio cuando llega el pedido.',
      'Cada cupón sirve una sola vez y solo en ese comercio, hasta el final del día que elegiste. Si la persona pide algo más caro que el combo, paga la diferencia. Al recibir el pedido le paga al conductor la carrera y el servicio que la app le muestra al pedir.',
      'En «Tus cupones» ves cada compra con cuántos cupones quedan sin usar, cuántos ya se usaron y cuántos vencieron. Puedes imprimir los tiques o mandar uno por WhatsApp.',
      'Si no vas a entregar los que quedan, puedes anularlos. La pantalla te pide confirmar, porque no se puede deshacer: la captura de ese pago no sirve para otra compra y el comercio recibe un aviso.',
      'La captura es una por compra. La misma imagen no sirve para dos compras, aunque la subas otra vez.',
      'Hay un máximo de cupones por vez y por día, y un precio máximo por combo. La pantalla te dice cuántos puedes generar hoy.',
    ],
    capturas: [
      {
        src: '/docs/gerente-cupones-formulario-es.webp',
        alt: 'La sección Cupones de comida con el comercio elegido, el nombre del combo, el precio y la cantidad.',
        pie: 'Anota el combo como lo va a leer la persona, su precio y cuántos compraste. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-cupones-lote-es.webp',
        alt: 'El final del formulario con la captura del pago al comercio, el total y el botón Generar cupones; debajo, Tus cupones con la compra y cuántos quedan sin usar.',
        pie: 'Sube la captura del pago y revisa el total antes de generar. Debajo queda cada compra con sus cupones. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-cupones-tique-es.webp',
        alt: 'Los tiques de una compra: cada uno con el combo, el comercio, el código, el aviso de que la comida ya está pagada y lo que se le paga al conductor: la carrera y el servicio.',
        pie: 'Cada cupón es un tique para imprimir o mandar por WhatsApp. Códigos de ejemplo.',
      },
    ],
    preguntas: [
      '¿Cómo regalo comida de un comercio de mi ciudad con un cupón?',
      '¿Quién le paga al comercio los combos de los cupones?',
      '¿Qué paga la persona que usa un cupón de comida?',
      '¿Puedo anular los cupones que no entregué?',
      '¿Por qué un comercio de mi ciudad no aparece para comprarle combos?',
    ],
    pasos: [
      'Acuerda el combo y su precio con el comercio, y págale.',
      'Abre tu panel, toca «Comercios» y baja a «Cupones de comida».',
      'Elige el comercio y escribe qué combo lleva el cupón.',
      'Escribe el precio de cada combo y cuántos compraste.',
      'Elige hasta qué día sirven y sube la captura del pago al comercio.',
      'Toca «Generar cupones».',
      'En «Tus cupones», toca «Ver los tiques» para imprimirlos o mandarlos por WhatsApp.',
    ],
    nota: 'Entrega cada cupón a una persona distinta: cada código sirve una sola vez.',
  },
  {
    // C-SOPORTE-GERENTE (13 dic 2026): qué es automático y qué atiendes tú (soporte y verificación).
    id: 'zone-manager-support-inbox',
    titulo: 'Tu panel de gerente: qué es automático y qué atiendes tú',
    resumen:
      'En tu ciudad, Camila responde sola, de forma automática, todo lo que puede, y la revisión de documentos de los conductores también es automática. A ti te quedan solo los casos que necesitan a una persona: los ves en la pestaña «Soporte» y en la tarea de verificación de tu inicio, los respondes desde ahí y los marcas resueltos.',
    explicacion: [
      'Lo automático: Camila contesta las preguntas de clientes y conductores de tu ciudad por WhatsApp, por correo, en la web y en la app, a cualquier hora. Cuando un caso necesita a una persona, Camila lo deja abierto y te llega a ti. La revisión de cédulas, licencias y fotos de los conductores también es automática: el sistema aprueba lo que está claro.',
      'Lo que atiendes tú, en soporte: la pestaña «Soporte» aparece en tu panel cuando Divoox la habilita para tu cuenta. El número rojo es cuántas personas esperan tu respuesta. Arriba siempre ves la franja que te recuerda qué hace Camila sola.',
      'Toca una conversación para abrirla. Ves lo que pidió la persona y todo lo que escribió, con las respuestas de Camila. Escribe tu respuesta y toca «Enviar respuesta»: le llega por la misma vía por la que escribió (WhatsApp, correo, web o app), firmada como Soporte Divoox. Mientras atiendes, Camila no contesta en esa conversación.',
      'En los mensajes nuevos de WhatsApp, toca Abrir para ver una foto, escuchar un audio, reproducir un video o descargar un PDF compatible de hasta 5 MB. Las reacciones muestran el emoji y las ubicaciones, sus coordenadas. Si el contenido no está disponible, pide que lo reenvíen o lo describan por escrito. Las verificaciones privadas se tramitan por separado.',
      'Cuando el caso queda resuelto, toca «Marcar resuelto». El caso se cierra y, si la persona vuelve a escribir, Camila le contesta de nuevo.',
      'Si una persona lleva más de tres horas esperando tu respuesta, el caso pasa también al equipo de Divoox, que lo ve marcado. Puedes seguir respondiéndolo tú.',
      'Con permiso de revisión, abre «Verificaciones». Primero aparecen las cuentas nuevas y luego los documentos pendientes. Dentro de cada grupo, atiende primero a quien lleva más tiempo esperando. Una identidad aprobada puede tener papeles pendientes. Confirma el vencimiento antes de aprobar un papel y pide otra foto si no se lee.',
      'Lo que atiendes tú, en verificación: en tu inicio, la tarea «Conductores nuevos sin completar su verificación» te muestra solo a los que el sistema no pudo aprobar solo (le falta una foto o el equipo pidió una nueva). Toca «Completar» y termina la verificación en persona.',
      'Ves solo tu ciudad. No ves el celular ni el correo de la persona: respondes desde tu panel.',
    ],
    capturas: [
      {
        src: '/docs/gerente-soporte-verificacion-es.webp',
        alt: 'El inicio del panel del Gerente de Zona con la tarea de verificación, la franja que dice que la revisión de documentos es automática y dos conductores con el botón Completar.',
        pie: 'En tu inicio, solo los conductores que el sistema no pudo aprobar solo. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-soporte-bandeja-es.webp',
        alt: 'La pestaña Soporte con la franja de Camila arriba, el aviso de que dos personas esperan respuesta y la lista de conversaciones.',
        pie: 'La pestaña «Soporte»: el número rojo son las personas que esperan. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-soporte-responder-es.webp',
        alt: 'Una conversación abierta: lo que pidió la persona, sus mensajes, la respuesta de Camila y la casilla Tu respuesta.',
        pie: 'Abres la conversación y escribes tu respuesta. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-soporte-enviado-es.webp',
        alt: 'La respuesta enviada, con los botones Enviar respuesta y Marcar resuelto.',
        pie: 'Respuesta enviada por la misma vía. Al terminar, «Marcar resuelto». Datos de ejemplo.',
      },
    ],
    preguntas: [
      '¿Qué responde Camila sola y qué me toca a mí?',
      '¿Cómo respondo a una persona que pidió soporte en mi ciudad?',
      '¿Por qué no me aparece la pestaña Soporte en mi panel?',
      '¿Qué pasa si no respondo un caso a tiempo?',
    ],
    pasos: [
      'Abre tu panel de Gerente de Zona.',
      'Toca la pestaña «Soporte».',
      'Toca la conversación que espera respuesta.',
      'Escribe tu respuesta y toca «Enviar respuesta».',
      'Cuando quede resuelto, toca «Marcar resuelto».',
    ],
    nota: 'Responde siempre con respeto y sin prometer lo que no depende de ti. Si no sabes la respuesta, dilo y el equipo de Divoox lo revisa.',
  },
  {
    id: 'zone-manager-forgot-pin',
    titulo: 'Entrar a tu panel y qué hacer si olvidaste tu PIN',
    resumen:
      'Entras a tu panel con tu celular, un código que te llega por WhatsApp y tu PIN de 4 números. No hay contraseña que recordar. Si olvidaste tu PIN, le escribes a Divoox por WhatsApp desde la misma pantalla: confirmamos que eres tú, lo reiniciamos y al entrar creas uno nuevo.',
    explicacion: [
      'Abre divoox.com/es/gerente, escribe tu celular y toca «Recibir mi código». Te llega un código de 6 números por WhatsApp: sirve una vez y vence en 10 minutos.',
      'Escribe el código y tu PIN de 4 números y toca «Confirmar». La primera vez no hay PIN: el panel te pide crearlo antes de mover dinero.',
      'Si olvidaste tu PIN, toca «Escribir a Divoox por WhatsApp» debajo de «Confirmar». El equipo de Divoox confirma que eres tú con el celular de tu ficha y reinicia tu PIN. Cuando vuelvas a entrar con tu celular y tu código, creas un PIN nuevo.',
      'Cinco PIN equivocados seguidos bloquean los pagos y las ventas. También se desbloquean escribiéndole a Divoox.',
      'Si cambias de celular, avísale a Divoox antes: el código llega siempre al número de tu ficha.',
    ],
    capturas: [
      {
        src: '/docs/gerente-codigo-pin-es.webp',
        alt: 'La pantalla Escribe el código que te mandamos, con el código de 6 números, el PIN y el enlace Escribir a Divoox por WhatsApp si olvidaste tu PIN.',
        pie: 'El código de WhatsApp y tu PIN; debajo, la ayuda si olvidaste tu PIN.',
      },
    ],
    preguntas: [
      '¿Cómo entro a mi panel de Gerente de Zona?',
      'Olvidé mi PIN de Gerente de Zona, ¿qué hago?',
      '¿Cómo recupero el acceso a mi panel?',
    ],
    pasos: [
      'Abre divoox.com/es/gerente y escribe tu celular.',
      'Escribe el código que te llega por WhatsApp y tu PIN, y toca «Confirmar».',
      'Si olvidaste tu PIN, toca «Escribir a Divoox por WhatsApp».',
      'Cuando Divoox lo reinicie, entra otra vez y crea tu PIN nuevo.',
    ],
    nota: 'Nadie de Divoox te va a pedir tu PIN ni tu código. No se los des a nadie.',
  },
  {
    id: 'zone-manager-settle-with-divoox',
    titulo: 'Cómo consigues el saldo que vendes y cómo entregas a Divoox',
    resumen:
      'No compras saldo por adelantado: cada venta se acredita al conductor en el momento y queda anotada en «Debes a Divoox». Cada lunes se arma tu liquidación de la semana anterior y entregas lo vendido menos tu 10 %.',
    explicacion: [
      'Cuando vendes saldo, el conductor lo recibe al instante y tú te quedas con el dinero que te pagó. Ese dinero es de Divoox, salvo tu comisión: por eso cada venta suma en «Debes a Divoox por saldo vendido», en el inicio de tu panel.',
      'Cada lunes se arma la liquidación de la semana anterior, de lunes a domingo. Lo que entregas es lo que vendiste menos tu comisión del 10 %: tu comisión no se paga aparte, te la quedas al entregar. En «Mi caja» lo ves como «Por liquidar a Divoox».',
      entregaEs,
      'Cuando hagas la entrega, guarda la referencia o el número de la operación y mándasela a la Gerencia de Divoox. El equipo de Divoox marca la liquidación como pagada con esa referencia, y desde ese momento lo debido vuelve a bajar en tu panel.',
      'Tienes un tope de saldo vendido sin entregar; debajo de «Debes a Divoox» ves hasta cuánto. Si llegas al tope, el panel te avisa «Llegaste al tope de saldo vendido sin entregar a Divoox» y no deja vender más hasta que entregues. Por eso conviene entregar cada semana, sin dejar que se acumule.',
      'El fondo para pagar es otra cosa: es el dinero que Divoox te transfiere para que pagues en efectivo las ganancias de los conductores. Divoox lo anota en tu panel y lo ves en «Tu fondo para pagar». Si tu acuerdo dice que ese fondo lo pones tú, pagas desde tu propia cuenta: Divoox anota cuánto pusiste y en tu panel sale como «Fondo propio del Gerente, sin captura».',
    ],
    capturas: [
      {
        src: '/docs/gerente-manual-panel-es.webp',
        alt: 'El inicio del panel de Gerente de Zona con «Tu fondo para pagar» y «Debes a Divoox por saldo vendido» con su tope debajo.',
        pie: '«Debes a Divoox» sube con cada venta; debajo, el tope de lo que puedes vender sin entregar. Montos de ejemplo.',
      },
      {
        src: '/docs/gerente-manual-caja-liquidar-es.webp',
        alt: '«Mi caja» con tu comisión ganada esta semana, el 10 % de lo vendido, y lo que queda por liquidar a Divoox.',
        pie: 'En «Mi caja» ves tu comisión de la semana y lo que te toca entregar. Montos de ejemplo.',
      },
    ],
    preguntas: [
      '¿Cómo consigo el saldo que vendo?',
      '¿Cuánto le entrego a Divoox cada semana?',
      '¿Cuándo se marca pagada mi liquidación?',
      '¿Por qué no me deja vender más saldo?',
    ],
    pasos: [
      'Vende saldo como siempre: cada venta suma en «Debes a Divoox».',
      'Cada lunes, abre «Mi caja» y mira «Por liquidar a Divoox»: es lo vendido menos tu 10 %.',
      'Haz la entrega a la cuenta que te dio la Gerencia de Divoox y guarda la referencia.',
      'Manda la referencia a la Gerencia de Divoox. Cuando el equipo la anota, tu liquidación queda pagada y lo debido baja.',
    ],
    nota: 'Nunca entregues a otra cuenta ni a otra persona, aunque te lo pidan en nombre de Divoox.',
  },
  {
    id: 'zone-manager-sell-balance',
    titulo: 'Vender saldo a un conductor, paso a paso',
    resumen:
      'El conductor viene a recargar su saldo y te paga. Lo buscas por su teléfono o su código, cobras el monto a la tasa del día, confirmas con tu PIN y el saldo le llega en el momento, con su recibo.',
    explicacion: [
      'Los conductores usan su saldo para pagar la comisión de Divoox de cada viaje. Cuando se les acaba, vienen contigo a recargarlo y te pagan.',
      'Buscas al conductor por su número de teléfono completo o por su código de invitación. Solo aparecen los conductores de tu ciudad. Antes de cobrar, comprueba que la persona es la de la foto y pídele su documento de identidad. Si el conductor no tiene foto, compara el nombre del documento con el de la pantalla.',
      'Eliges el monto en dólares, con los botones rápidos o escribiéndolo. La venta mínima es de 2 dólares; debajo de la casilla ves el mínimo y el máximo, y si el monto no entra, el panel te dice por qué.',
      'Antes de confirmar, eliges en qué moneda te pagó: dólares o bolívares. En bolívares, el panel muestra el monto exacto a la tasa BCV del día, y esa tasa queda fija en la venta. También eliges cómo te pagó: en efectivo o por pago móvil. Al tocar «Ya cobré: acreditar el saldo» con tu PIN, el saldo le llega al conductor en el momento, recibe el aviso en su app y tú ves el recibo, que puedes imprimir.',
      'Si te equivocaste, puedes anular la venta desde «Historial» en los primeros 10 minutos, siempre que el conductor no haya usado ese saldo.',
      'En «Mi caja» está tu «Billetera de ventas»: lo que tienes en tu poder en dólares y en bolívares por lo que vendiste, lo que ya entregaste a Divoox y cada venta con su moneda, su tasa y cómo te pagaron. Divoox ve lo mismo.',
    ],
    capturas: [
      {
        src: '/docs/gerente-manual-vender-buscar-es.webp',
        alt: 'La pantalla Vender saldo a un conductor con la casilla del teléfono del conductor, la de su código de invitación y el botón Buscar.',
        pie: 'Buscas al conductor por su teléfono o su código. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-manual-vender-monto-es.webp',
        alt: 'El monto del saldo en dólares con los botones rápidos y lo que le cobras en bolívares.',
        pie: 'El monto en dólares y lo que cobras en bolívares a la tasa del día. Montos de ejemplo.',
      },
      {
        src: '/docs/gerente-manual-vender-confirmar-es.webp',
        alt: 'La confirmación de la venta con cuánto cobrar, si te pagó en efectivo o por pago móvil, la casilla del PIN y el botón Ya cobré: acreditar el saldo.',
        pie: 'Confirmas cómo te pagó y escribes tu PIN. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-manual-vender-recibo-es.webp',
        alt: 'El recibo Saldo acreditado con la fecha, el saldo nuevo del conductor y lo que debes a Divoox.',
        pie: 'El recibo: el saldo ya está en la cuenta del conductor. Datos de ejemplo.',
      },
    ],
    preguntas: [
      '¿Cómo le vendo saldo a un conductor?',
      '¿A qué tasa cobro el saldo en bolívares?',
      '¿Puedo anular una venta de saldo?',
      '¿Qué hago si el conductor no tiene foto?',
    ],
    pasos: [
      'En el inicio de tu panel, toca «Vender saldo».',
      'Escribe el teléfono del conductor o su código de invitación y toca «Buscar».',
      'Comprueba que es la persona de la foto y pídele su documento de identidad.',
      'Elige el monto en dólares (desde 2 dólares).',
      'Toca «Revisar la venta» y elige si te pagó en dólares o en bolívares. En bolívares, cobra el monto exacto que muestra la pantalla.',
      'Elige si te pagó en efectivo o por pago móvil.',
      'Escribe tu PIN y toca «Ya cobré: acreditar el saldo». Entrégale el recibo o tócalo para imprimirlo.',
    ],
    nota: 'Cobra siempre primero y acredita después: una venta confirmada no se puede deshacer pasados 10 minutos.',
  },
  {
    id: 'zone-manager-confirm-top-ups',
    titulo: 'Cómo confirmar recargas por pago móvil',
    resumen:
      'Un conductor te paga por pago móvil y toca «Ya pagué» con la captura. Te llega el aviso, revisas tu banco y tocas «Sí llegó» con tu PIN: el saldo le llega al instante, una sola vez.',
    explicacion: [
      'En Recargas revisa primero los pagos reportados. Si ya está el pago, confírmalo una sola vez desde esa lista. Si es una venta nueva, toca Vender saldo. El código que se canjea en la app viene de un punto de venta autorizado y no se necesita para una venta directa. Si faltan datos de cobro, entra a Mi perfil.',
      'Los conductores de tu ciudad pueden recargar su saldo sin ir a tu punto: te pagan a tu pago móvil y, en su app o en la web, tocan «Ya pagué». Escriben el saldo que recargan, si pagaron en bolívares o en dólares, la referencia, el banco desde donde pagaron y adjuntan la captura del pago.',
      'En ese momento te llega un aviso al celular y la solicitud aparece en la pestaña «Recargas» de tu panel, con su número. Ves la captura, el saldo que vas a acreditar, lo que te pagó (en bolívares, el monto exacto a la tasa BCV que quedó fija al pedir), la referencia y el banco.',
      'Revisa en tu banco que el pago llegó con esa referencia. Si llegó, toca «Sí llegó», mira que «Monto que llegó» sea lo que ves en tu banco y confirma con tu PIN: el saldo sale de tu saldo para vender, le llega al conductor y queda en tu «Billetera de ventas» como una venta por pago móvil. Aunque toques dos veces, se acredita una sola vez.',
      'A veces el conductor transfiere un monto distinto, casi siempre redondo. En ese caso no toques «No llegó»: corrige «Monto que llegó» con lo que ves en tu banco. La pantalla te dice al momento cuánto saldo se acredita, a la tasa BCV que quedó fija al pedir. Por ejemplo, si pidió 5 dólares a una tasa de 400 y llegaron Bs 2.200,00, se acreditan 5,50 dólares. En tu «Billetera de ventas» quedan los bolívares que de verdad llegaron, y al conductor le llega el aviso con lo pedido y lo acreditado.',
      'Si lo que llegó no alcanza para la recarga mínima de tu ciudad, no se acredita nada: pídele al conductor lo que falta y confirma con el total. Si escribes mucho más de lo que él reportó, la pantalla te pide revisar los ceros. Si llegó menos de lo pedido, marcas una casilla aparte que dice cuánto se acredita en vez de cuánto, y después escribes tu PIN. En «Últimas atendidas» ves lo pedido y lo que llegó cuando fueron distintos.',
      'Si confirmaste con un monto equivocado, anula la venta desde «Historial» en los primeros 10 minutos, siempre que el conductor no haya usado ese saldo. La recarga vuelve a esperar en «Recargas» y la confirmas de nuevo con el monto correcto, a la misma tasa.',
      'Si un conductor te pagó por pago móvil y no pudo enviar su comprobante, su pago no aparece en la lista. Cuando ya lo veas en tu banco, toca «Un conductor me pagó y no aparece aquí»: lo buscas por su celular, escribes los bolívares y la referencia completa, adjuntas la captura de tu banco y confirmas con tu PIN. El saldo sale de tu cuenta, como en cualquier venta. Puedes acreditar hasta 6 dólares por recarga y 20 dólares en 24 horas. Cada referencia sirve una sola vez.',
      'Si ese conductor ya tiene un pago esperando en «Pagos reportados», atiende primero esa tarjeta. Si hace poco le vendiste el mismo monto en efectivo, la pantalla te pregunta si es otro pago: acéptalo solo si de verdad te pagó dos veces.',
      'Anular la venta no cierra ese pago. Vuelve a «Pagos reportados» como pendiente. Si lo registraste por error, toca «No llegó» en su tarjeta para cerrarlo. Si el pago es bueno, confírmalo otra vez con «Sí llegó».',
      'Si no llegó, toca «No llegó» y elige el motivo. El conductor lo ve en su app y puede corregir la solicitud y enviarla de nuevo. Una misma referencia no se puede usar dos veces contigo.',
      'Si una recarga lleva media hora esperando, te llega un recordatorio. A la hora, la ve la Gerencia de Divoox, que puede confirmarla en tu nombre. Para recibir recargas tienes que tener cargado tu pago móvil en «Datos para mi equipo» y saldo para vender: si te falta alguno, a tus conductores no les aparece «Ya pagué» y a ti te llega el aviso.',
    ],
    capturas: [
      {
        src: '/docs/recarga-pm-bandeja-es.webp',
        alt: 'La pestaña Recargas del panel del Gerente de Zona con dos recargas por confirmar, cada una con la captura del pago, el saldo a acreditar, lo pagado en bolívares, la referencia y el banco.',
        pie: 'La bandeja «Recargas por confirmar». Datos de ejemplo.',
      },
      {
        src: '/docs/recarga-pm-confirmar-es.webp',
        alt: 'La recarga abierta con la casilla Monto que llegó, el saldo que se va a acreditar en verde, la casilla del PIN y el botón Acreditar el saldo.',
        pie: 'Corriges el monto si llegó otro y confirmas con tu PIN. Datos de ejemplo.',
      },
      {
        src: '/docs/recarga-pm-aprobada-es.webp',
        alt: 'La lista Últimas atendidas con la recarga aprobada: el saldo acreditado, lo que pidió el conductor y lo que llegó en bolívares.',
        pie: 'La recarga aprobada, con lo pedido y lo que llegó. Datos de ejemplo.',
      },
      {
        src: '/docs/recarga-pm-no-llego-es.webp',
        alt: 'La lista de motivos para decir que el pago no llegó y el botón Avisar al conductor.',
        pie: '«No llegó» lleva su motivo. Datos de ejemplo.',
      },
      {
        src: '/docs/recarga-sc-boton-es.webp',
        alt: 'La pestaña Recargas con el botón Un conductor me pagó y no aparece aquí, encima de Recarga directa.',
        pie: 'El botón para un pago que ya está en tu banco y no aparece en la lista. Datos de ejemplo.',
      },
      {
        src: '/docs/recarga-sc-pago-es.webp',
        alt: 'El segundo paso con el conductor encontrado, los bolívares que llegaron, el saldo que recibe en verde, el número de referencia y la captura lista.',
        pie: 'Escribes lo que ves en tu banco y adjuntas la captura. Datos de ejemplo.',
      },
      {
        src: '/docs/recarga-sc-confirmar-es.webp',
        alt: 'El tercer paso con el conductor, el saldo, los bolívares, la referencia, la casilla del PIN y el botón verde para acreditar.',
        pie: 'Revisas y confirmas con tu PIN. Datos de ejemplo.',
      },
      {
        src: '/docs/recarga-sc-acreditada-es.webp',
        alt: 'El aviso verde que dice que el saldo ya está en la cuenta del conductor.',
        pie: 'El saldo ya está en la cuenta del conductor. Datos de ejemplo.',
      },
      {
        src: '/docs/recarga-sc-deshecha-es.webp',
        alt: 'La tarjeta de un pago anulado, otra vez pendiente, con los botones Sí llegó y No llegó.',
        pie: 'Un pago anulado vuelve a esperar. Si fue un error, ciérralo con «No llegó». Datos de ejemplo.',
      },
    ],
    preguntas: [
      '¿Cómo confirmo una recarga por pago móvil?',
      '¿Qué hago si el conductor me mandó otro monto?',
      '¿Qué hago si el pago no llegó a mi banco?',
      '¿Qué hago si un conductor me pagó y su pago no aparece?',
      '¿Cómo cierro un pago que registré por error?',
      '¿Por qué mis conductores no ven «Ya pagué»?',
    ],
    pasos: [
      'Cuando te llegue el aviso «Recarga por confirmar», abre tu panel en la pestaña «Recargas».',
      'Toca «Ver la captura» para ampliarla sin salir del panel. Toca «Cerrar» para volver a la solicitud. Compara el monto y la referencia con el ingreso en tu banco.',
      'Si llegó, toca «Sí llegó», deja en «Monto que llegó» lo que ves en tu banco, escribe tu PIN y toca «Acreditar el saldo».',
      'Si no llegó, toca «No llegó», elige el motivo y toca «Avisar al conductor».',
      'Si el pago está en tu banco y no aparece en la lista, toca «Un conductor me pagó y no aparece aquí», busca al conductor por su celular y toca «Seguir».',
      'Escribe los bolívares y la referencia completa, adjunta la captura de tu banco y toca «Seguir». Revisa, escribe tu PIN y toca «Acreditar».',
      'Si lo registraste por error, anula la venta desde «Historial» en los primeros 10 minutos y después toca «No llegó» en la tarjeta que vuelve a «Pagos reportados».',
    ],
    nota: 'Acredita solo lo que ya ves en tu banco. Una captura no es el pago.',
  },
  {
    id: 'zone-manager-pay-cash-outs',
    titulo: 'Pagar a un conductor sus ganancias en efectivo',
    resumen:
      'El conductor pide en su app un código de cobro de 6 números. Tú lo escribes o lo escaneas, compruebas que es la persona de la foto, le entregas el efectivo y deslizas para marcarlo pagado.',
    explicacion: [
      'Los conductores pueden cobrar sus ganancias en efectivo contigo. En Divoox Driver abren «Ganancias», tocan «Cobrar en efectivo», eligen el monto y piden su código. El código dura 24 horas.',
      'Le pagas con tu fondo para pagar, el dinero que Divoox te transfiere para esto. Si el fondo no alcanza, el panel te avisa «Tu fondo no alcanza para este pago».',
      'Antes de entregar el dinero, comprueba que la persona es la de la foto y pídele su documento de identidad. Si no coincide, no pagues.',
      'Primero entregas el efectivo y después lo marcas pagado deslizando. El pago no se puede deshacer. Por seguridad, si se escriben varios códigos equivocados seguidos, los pagos se bloquean.',
    ],
    capturas: [
      {
        src: '/docs/gerente-manual-pagar-codigo-es.webp',
        alt: 'La pantalla Pagar a un conductor con la casilla del código de cobro de 6 números, el botón para escanear el código y el botón Buscar.',
        pie: 'Escribes o escaneas el código de cobro del conductor. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-manual-pagar-ficha-es.webp',
        alt: 'El conductor encontrado con su foto o su nombre, lo que le entregas y el aviso de comprobar su documento de identidad.',
        pie: 'Compruebas que es la persona correcta antes de pagar. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-manual-pagar-deslizar-es.webp',
        alt: 'El botón para deslizar y marcar pagado, después de entregar el efectivo.',
        pie: 'Entregas el efectivo y deslizas para marcarlo pagado. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-manual-pagar-recibo-es.webp',
        alt: 'El recibo Pago hecho con el monto entregado al conductor.',
        pie: 'El recibo del pago. Datos de ejemplo.',
      },
    ],
    preguntas: [
      '¿Cómo le pago a un conductor sus ganancias en efectivo?',
      '¿Qué hago si mi fondo no alcanza?',
      '¿Cuánto dura el código de cobro del conductor?',
    ],
    pasos: [
      'Pídele al conductor su código de cobro: lo ve en su app, en «Ganancias», «Cobrar en efectivo».',
      'En el inicio de tu panel, toca «Pagar».',
      'Escribe el código de 6 números o toca «Escanear el código», y toca «Buscar».',
      'Comprueba que es la persona de la foto y pídele su documento de identidad.',
      'Entrégale el efectivo que dice «Le entregas» y toca «Ya le entregué el efectivo».',
      'Escribe tu PIN y desliza para marcar pagado. Verás el recibo «Pago hecho».',
    ],
    nota: 'Nunca pagues sin el código de cobro, aunque conozcas al conductor.',
  },
  {
    id: 'zone-manager-earnings',
    titulo: 'Tus ganancias de Gerente de Zona',
    resumen:
      'Ganas el 10 % del saldo que vendes y el 15 % de lo que Divoox gana con los conductores de tu equipo, mientras seas Gerente de Zona y sin fecha de vencimiento. Se calcula solo y se liquida cada semana.',
    explicacion: [
      'Por el saldo que vendes: el 10 % de cada venta es tuyo. No se paga aparte: te lo quedas al hacer tu entrega semanal a Divoox, que es lo vendido menos tu comisión. En «Mi caja» ves «Tu comisión ganada esta semana».',
      'Por tu equipo: el 15 % de lo que Divoox gana con los conductores de tu equipo, es decir, de la comisión de Divoox en sus viajes y pedidos, desde el día en que cada uno entró a tu equipo. Si Divoox devuelve una comisión, se descuenta. El saldo promocional no genera comisión: la parte de una comisión que un conductor paga con saldo promocional no cuenta, porque es un regalo de Divoox y no una ganancia.',
      'Todo se calcula solo y lo ves en «Mi billetera», en tu panel y en Divoox Driver («Mi equipo»). Arriba, en grande, está tu «Total por cobrar»: todo lo que has ganado y todavía no te han pagado, sin cortes de semana. Lo de esta semana se suma al momento.',
      'Debajo ves lo que ya cobraste, cada mes con cuánto salió de la venta de saldo y cuánto de lo que Divoox gana con tu equipo, y tus liquidaciones. Cada semana cierra el domingo a la medianoche de la hora de tu ciudad. Va «En curso» mientras pasa; al cerrar queda «Calculando» unas horas, luego «Por pagar» hasta que Divoox te la paga, y entonces «Pagado». Lo ganado nunca sale de tu total por cobrar hasta que te lo pagan. Donde se cobra en bolívares, debajo de cada total ves cuánto es en bolívares a la tasa BCV del día.',
      'Al final de «Mi billetera» está el dinero de tus ventas de saldo: lo que cobraste, lo que entregaste a Divoox y lo que tienes en tu poder, venta por venta.',
      'Para cobrar tienes que aceptar el acuerdo del Gerente de Zona: aparece en «Mi equipo» y lo aceptas con «Acepto». Lo que ganas es tuyo y siempre se te paga. Mientras más gente trabaje en tu equipo y más se mueva, más crece lo que ganas.',
    ],
    capturas: [
      {
        src: '/docs/billetera-gz-arriba-es.webp',
        alt: '«Mi billetera» del Gerente de Zona: arriba, en grande, el total por cobrar, con lo de esta semana y lo por pagar; debajo, lo ya cobrado y lo ganado en total.',
        pie: 'Tu total por cobrar, en grande y al momento. Montos de ejemplo.',
      },
      {
        src: '/docs/billetera-gz-meses-es.webp',
        alt: 'Cada mes con su total y una barra: en rojo la venta de saldo (10 %) y en azul lo que Divoox gana con tu equipo (15 %).',
        pie: 'Por mes: de dónde salió lo que ganaste. Montos de ejemplo.',
      },
      {
        src: '/docs/billetera-gz-liquidaciones-es.webp',
        alt: 'Las liquidaciones por semana con su estado: En curso, Calculando, Por pagar y Pagado.',
        pie: 'Tus liquidaciones y en qué va cada una. Montos de ejemplo.',
      },
    ],
    preguntas: [
      '¿Cuánto gana un Gerente de Zona?',
      '¿Cuándo me pagan mis ganancias de Gerente de Zona?',
      '¿Dónde veo cuánto he ganado?',
    ],
    pasos: [
      'En Divoox Driver, abre «Mi equipo».',
      'Si aparece el acuerdo del Gerente de Zona, léelo y toca «Acepto».',
      'Abre «Mi billetera» (en tu panel, la pestaña con la billetera; en Driver, dentro de «Mi equipo»).',
      'Mira arriba tu «Total por cobrar», y debajo cada mes y tus liquidaciones.',
    ],
  },
  {
    id: 'zone-manager-panic-alerts',
    titulo: 'Ser responsable de los avisos de pánico de tu zona',
    resumen:
      'Si eres el responsable de tu zona, cuando un conductor o un pasajero toca el botón de emergencia te llega un mensaje de texto y un aviso fuerte en el celular, con su nombre, su teléfono y dónde está. Lo primero es llamarlo.',
    explicacion: [
      'Cada zona puede tener una persona responsable que recibe los avisos de pánico. Para serlo, pídeselo a la Gerencia de Divoox: el equipo de Divoox anota tu nombre y tu celular en tu zona.',
      'Cuando alguien toca el botón de emergencia en su app, te llega un mensaje de texto con su nombre, su teléfono, un enlace al mapa con su ubicación y su viaje o pedido.',
      'Si usas Divoox en ese mismo celular, también te llega el aviso «PÁNICO en» y el nombre de tu zona. Suena fuerte y distinto a todos, pasa aunque tengas «no molestar» donde el teléfono lo permite y se repite a los 2, 4 y 6 minutos hasta que lo abres.',
      'Si tu zona todavía no tiene responsable, el aviso le llega al equipo central de Divoox.',
    ],
    capturas: [
      {
        src: '/docs/driver-seguridad-es.webp',
        alt: 'La pantalla Seguridad de Divoox Driver con el botón de emergencia, compartir el recorrido y reportar un incidente.',
        pie: 'Este es el botón que toca tu gente cuando necesita ayuda: el aviso te llega a ti.',
      },
    ],
    preguntas: [
      '¿Qué hago si me llega un aviso de pánico?',
      '¿Cómo me hago responsable de los avisos de pánico de mi zona?',
      '¿Por qué el aviso de pánico se repite?',
    ],
    pasos: [
      'Llama ya a la persona que pidió ayuda, al teléfono del aviso.',
      'Abre el enlace del mapa para ver dónde está.',
      'Abre el aviso en tu celular: así deja de repetirse.',
      'Si hay peligro, llama a los servicios de emergencia de tu país y quédate en contacto con la persona.',
      'Cuéntale a la Gerencia de Divoox lo que pasó.',
    ],
    nota: 'Mantén tu celular cargado y con el sonido de Divoox permitido: el aviso de pánico es el más importante que vas a recibir.',
  },
  {
    id: 'zone-manager-support-and-safety',
    titulo: 'Soporte y reglas de seguridad del Gerente de Zona',
    resumen:
      'Las reglas que protegen tu dinero y el de tu gente: tu contraseña y tu PIN no se comparten con nadie, nunca pagas sin el código de cobro, siempre compruebas la identidad, y Divoox nunca te pide tu contraseña.',
    explicacion: [
      'Tu contraseña y el código que te llega por WhatsApp o por correo no se comparten con nadie. Tu PIN de 4 números tampoco, ni con tus empleados: con él se mueve dinero.',
      'Nunca pagues sin el código de cobro. Si se escriben varios códigos equivocados seguidos, los pagos se bloquean por seguridad.',
      'Antes de pagar o de vender, comprueba que la persona es la de la foto y pídele su documento de identidad. Si no coincide, no pagues ni vendas.',
      'Tu panel cierra la sesión sola después de 30 minutos sin uso. Si entras desde una computadora compartida, toca «Salir» al terminar.',
      'Divoox nunca te pide tu contraseña, tu PIN ni tus códigos, ni por teléfono, ni por WhatsApp, ni por correo. Tú tampoco se los pides a tu gente.',
      'Para cualquier duda, en Divoox Driver abre «Ayuda» y toca «Habla con soporte»: te responde el equipo de soporte de Divoox. En tu panel, la pestaña «Ayuda» explica cada pantalla.',
    ],
    capturas: [
      {
        src: '/docs/gerente-manual-pin-es.webp',
        alt: 'La pantalla Crea tu PIN de 4 números del panel de Gerente de Zona.',
        pie: 'Tu PIN confirma cada venta, cada pago y el cierre del día: no lo compartas.',
      },
      {
        src: '/docs/gerente-manual-pagar-ficha-es.webp',
        alt: 'La ficha del conductor con el aviso de comprobar que es la persona de la foto y pedirle su documento de identidad.',
        pie: 'Siempre compruebas la identidad antes de entregar dinero. Datos de ejemplo.',
      },
    ],
    preguntas: [
      '¿Puedo compartir mi PIN con mis empleados?',
      '¿Divoox me puede pedir mi contraseña?',
      '¿Dónde pido ayuda como Gerente de Zona?',
    ],
    pasos: [
      'Guarda tu contraseña y tu PIN solo para ti.',
      'Pide siempre el código de cobro y el documento de identidad antes de pagar.',
      'Toca «Salir» al terminar si usas una computadora compartida.',
      'Para soporte, abre «Ayuda» en Divoox Driver y toca «Habla con soporte».',
    ],
  },
  {
    id: 'zone-manager-promotional-balance',
    titulo: 'Dar saldo promocional',
    resumen:
      'Divoox te carga un saldo promocional, aparte de tu saldo de venta, para premiar a quien ayuda a la marca: un video, una carrera de prueba, publicidad en sus redes o ayuda en un evento. Así lo das, paso a paso.',
    explicacion: [
      'El saldo promocional es un regalo de Divoox que tú repartes. No lo cobras, no lo vendes y no cuenta para tu entrega a Divoox: va aparte, en su propia tarjeta.',
      'El saldo promocional no genera comisión, para ningún Gerente de Zona: lo que un conductor paga con él no suma a tu 15 % del equipo, porque Divoox no gana nada con su propio regalo.',
      'Se lo puedes dar a un conductor o a un cliente. Al conductor le llega a su saldo para comisiones y al cliente a su Saldo Divoox. Ninguno de los dos lo puede retirar en efectivo ni pasarlo a sus ganancias.',
      'Cada entrega lleva un motivo y, si quieres, una foto o un enlace de prueba. La persona recibe un aviso con el monto y el motivo. Divoox ve en su reporte todo lo que diste, a quién y por qué.',
      'Reglas: no te lo puedes dar a ti mismo ni a otra cuenta con tu celular; cada persona tiene un tope por día; y si das varias veces a la misma persona en pocos días, nuestro equipo lo revisa.',
    ],
    capturas: [
      {
        src: '/docs/gerente-manual-promo-tarjeta-es.webp',
        alt: 'La tarjeta Saldo promocional disponible en el inicio del panel de Gerente de Zona, con el botón Dar saldo promocional.',
        pie: 'Tu saldo promocional va en su propia tarjeta, aparte de tu caja. Montos de ejemplo.',
      },
      {
        src: '/docs/gerente-manual-promo-buscar-es.webp',
        alt: 'La pantalla Dar saldo promocional con la elección entre Conductor y Cliente, la casilla del celular y el botón Buscar.',
        pie: 'Eliges a quién se lo das y lo buscas por su celular o su código. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-manual-promo-monto-es.webp',
        alt: 'La ficha del conductor con el monto, los motivos de ejemplo y las casillas de prueba opcionales.',
        pie: 'El monto y el motivo. La prueba es opcional. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-manual-promo-confirmar-es.webp',
        alt: 'La confirmación con el monto, el nombre del conductor, el motivo y la casilla del PIN.',
        pie: 'Revisas y confirmas con tu PIN. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-manual-promo-listo-es.webp',
        alt: 'El aviso de que el saldo promocional se entregó, con el monto, el nombre y el motivo.',
        pie: 'Listo: la persona ya tiene el saldo y su aviso. Datos de ejemplo.',
      },
    ],
    preguntas: [
      '¿Qué es el saldo promocional del Gerente de Zona?',
      '¿Cómo doy saldo promocional a un conductor o a un cliente?',
      '¿El saldo promocional genera comisión?',
      '¿Se puede retirar el saldo promocional?',
    ],
    pasos: [
      'En el inicio de tu panel, mira la tarjeta «Saldo promocional disponible» y toca «Dar saldo promocional».',
      'Elige «Conductor» o «Cliente», escribe su celular o su código y toca «Buscar».',
      'Revisa el nombre y el final del teléfono. Escribe el monto.',
      'Toca un motivo de ejemplo o escribe el tuyo (mínimo 10 letras). Si quieres, pega un enlace o sube una foto de prueba.',
      'Toca «Revisar», escribe tu PIN y toca «Dar el saldo». La persona recibe su aviso al momento.',
    ],
    nota: 'El saldo promocional es para premiar ayuda real a la marca. No lo vendas ni lo cambies por dinero.',
  },
  {
    id: 'zone-manager-operations-managers',
    titulo: 'Agregar un Gerente de Operaciones',
    resumen:
      'Un Gerente de Operaciones es la persona de tu confianza que atiende tu zona contigo, con las mismas herramientas de tu panel, sin ver tu dinero. Así lo agregas, cómo trabaja y cómo se calcula su parte.',
    explicacion: [
      'En Retiros revisa el total pendiente y el plazo de 72 horas. El Gerente de Zona ve la diferencia con el dinero disponible cuando los montos son comparables. Operaciones debe confirmar los fondos asignados antes de transferir. No uses dinero personal. Comprueba el historial, paga una sola vez y adjunta la captura del pago confirmado. Mi caja muestra operaciones realizadas y puede estar en cero aunque queden retiros pendientes.',
      'Tu Gerente de Operaciones trabaja con las mismas herramientas que tú: vende saldo, paga ganancias en efectivo, paga los retiros por pago móvil con su captura (y corrige sus datos o los devuelve, con su PIN), da saldo promocional, ve a tu equipo en vivo y atiende el soporte. Verificar conductores, ver los registros y atender el soporte son herramientas aparte: uno nuevo empieza sin ellas. Tú se las das o se las quitas, una por una, en «Operaciones», en «Herramientas de tu equipo»: solo puedes darle las que tú tienes encendidas. Lo de dinero (ganancias, porcentajes y comisiones) y los datos de contacto de los registros solo los da Divoox.',
      'Nunca ve tu dinero: ni tus ganancias, ni tu porcentaje, ni lo que entra a la zona, ni lo que debes a Divoox, ni tu entrega semanal, ni las comisiones. En su panel solo ve «Tu parte esta semana», el monto, sin la base del cálculo.',
      'Su parte es un porcentaje de tus ganancias que tú eliges con «Cambiar» en su tarjeta; al agregarlo empieza en 0 %. Divoox la calcula y se la muestra a los dos cada semana. Se la pagas tú, de tu bolsillo: Divoox no mueve dinero nuevo ni cambia tu liquidación.',
      'Los conductores que registra entran a tu equipo: en cada zona manda un solo Gerente de Zona y el equipo se arma por la ciudad, sin códigos.',
      'Para agregarlo te pide solo lo mínimo: su nombre y apellido, su WhatsApp (el número que ya usa, sin sacar una línea nueva) y la ciudad donde atiende. Entra a su propio panel con ese celular: le llega un código por WhatsApp y crea su propio PIN. Arriba ve «Gerente de Operaciones» y el nombre de tu equipo.',
      'Apenas lo agregas, le llega por WhatsApp un mensaje de bienvenida con el enlace de su panel. En su tarjeta ves si ese mensaje le llegó y si lo leyó; si no le llegó, el botón «Mandársela desde mi WhatsApp» te abre el chat con el mensaje ya escrito. Mientras escribes su celular, si en tu ciudad hay una cuenta confirmada con los mismos siete números finales y otro prefijo, te preguntamos «¿Quisiste decir …?»: con un toque usas ese número, o sigues con el que escribiste.',
      'Si pasa un día y todavía no ha entrado, lo ves arriba de «Operaciones» con el aviso «Aún no ha entrado» y el número que guardaste. Casi siempre es un número mal escrito: corrígelo con «Cambiar» y le sale una bienvenida nueva al número correcto.',
      'Lo demás lo llena él mismo, en su panel, en «Mi perfil»: su foto, la foto de su cédula y de su RIF, su correo, la dirección donde atiende, su horario y su pago móvil para cobrar el saldo que vende (banco, teléfono afiliado, cédula y nombre del titular). En su inicio ve la tarjeta «Completa tu perfil» con su avance, por ejemplo 3 de 7. Cada foto se toma con la cámara o se elige de la galería, y lo que escribe se guarda solo mientras escribe.',
      'Nada de eso le impide entrar ni trabajar. Lo único que necesita es el pago móvil para vender saldo: sin él, todo lo demás sí lo puede hacer. En su tarjeta ves cuánto lleva, por ejemplo «Perfil 3 de 7», y en su ficha ves sus datos, sus fotos y lo que le falta. Sus fotos son privadas: solo las ven él y tú.',
      'Todo lo que hace queda firmado con su nombre. En tu Historial ves quién hizo cada cosa, por ejemplo «Carlos E. · Operaciones». Tu Gerente de Operaciones solo ve lo suyo. Cada uno lleva su caja: cuando te entrega el efectivo que cobró, lo anotas con «Recibí su efectivo» y queda registrado.',
      'Puedes ponerle topes propios por día, uno para ventas de saldo y otro para pagos. Si los dejas vacíos, no tiene tope propio y rigen los tuyos. Puedes pausarlo o quitarlo cuando quieras: su sesión se cierra en ese mismo momento.',
      'Lo administras tú, sin llamar a Divoox. Con «Cambiar» le corriges el nombre y el celular, su parte y sus topes; si le cambias el celular, su sesión se cierra y entra con el número nuevo. Si olvidó su PIN o perdió el acceso, toca «Que cree un PIN nuevo»: su sesión se cierra y, al entrar con su celular, crea uno nuevo. Cada cambio queda anotado.',
      'En su tarjeta ves si está conectado ahora, con un punto verde, o cuándo usó el panel por última vez.',
      'Debajo de tu equipo está «Actividad de tu equipo»: todo lo que hizo cada uno, con fecha y hora. Ventas de saldo, pagos de ganancias, retiros por pago móvil con un enlace a su captura, conductores registrados y verificados, saldo promocional y el efectivo que te entregó. Con «Mostrar» ves solo a una persona.',
      'Al tocar su nombre se abre su ficha: el efectivo que tiene en mano, lo que te debe de sus ventas en efectivo y todavía no te entregó, y lo que vendió, pagó y te entregó hoy y en la semana. Debajo, día por día de la última semana, sus horas de entrada y de salida y su dinero de ese día, y al final toda su actividad.',
      'Nada de esto lo ve tu Gerente de Operaciones: ni la ficha de otros, ni la actividad del equipo, ni tus ganancias.',
    ],
    capturas: [
      {
        src: '/docs/gerente-operaciones-agregar-es.webp',
        alt: 'El formulario Agregar Gerente de Operaciones con solo el nombre y apellido, su WhatsApp, la ciudad donde atiende y el PIN para confirmar.',
        pie: 'Para agregarlo basta su nombre, su WhatsApp y la ciudad. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-operaciones-lista-es.webp',
        alt: 'La pestaña Operaciones del Gerente de Zona con la tarjeta de un Gerente de Operaciones activo: su parte, lo vendido y pagado hoy, el efectivo en mano y los botones para recibir efectivo, cambiar, pausar y quitar.',
        pie: 'En «Operaciones» ves a cada uno: si está conectado, lo de hoy, el efectivo en mano y su parte de la semana. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-bienvenida-aviso-es.webp',
        alt: 'La pestaña Operaciones con el aviso «Aún no ha entrado», el número guardado y, en su tarjeta, «Bienvenida por WhatsApp: no le llegó» con el botón «Mandársela desde mi WhatsApp».',
        pie: 'Si pasa un día sin que entre, lo ves arriba con el número que guardaste. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-bienvenida-quisiste-es.webp',
        alt: 'El formulario para agregar un Gerente de Operaciones con el celular escrito y debajo «¿Quisiste decir …?» con el botón «Usar este número».',
        pie: 'Mientras escribes su celular, te avisamos si parece mal escrito. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-operaciones-editar-es.webp',
        alt: 'La tarjeta de un Gerente de Operaciones abierta en Cambiar, con su nombre, el celular nuevo, su parte, los topes del día y el PIN para confirmar.',
        pie: 'Con «Cambiar» corriges su nombre, su celular, su parte y sus topes. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-operaciones-actividad-es.webp',
        alt: 'Actividad de tu equipo con el filtro Mostrar y cada movimiento con quién lo hizo, qué hizo, la hora y el monto.',
        pie: 'Todo lo que hizo cada uno, con fecha y hora. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-operaciones-ficha-es.webp',
        alt: 'La ficha de un Gerente de Operaciones: conectado ahora, efectivo en mano, lo que te debe, su parte, lo de hoy y de la semana, y día por día sus horas de entrada y salida.',
        pie: 'Su ficha: conexión, dinero por día y por semana, horarios y actividad. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-operaciones-ficha-perfil-es.webp',
        alt: 'Su perfil en la ficha: Perfil por completar, 5 de 7, lo que le falta, su correo, su horario, su pago móvil y los enlaces para ver sus fotos.',
        pie: 'En su ficha ves lo que llenó y lo que le falta. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-operaciones-perfil-tarjeta-es.webp',
        alt: 'La tarjeta Completa tu perfil en el inicio del Gerente de Operaciones, con 0 de 7, lo que le falta, el aviso de que para vender saldo necesita su pago móvil y el botón Completar mi perfil.',
        pie: 'En su inicio, la tarjeta «Completa tu perfil» con su avance.',
      },
      {
        src: '/docs/gerente-operaciones-perfil-es.webp',
        alt: 'Mi perfil del Gerente de Operaciones: su avance, las fotos con Tomar foto y Subir desde archivos, la ciudad, el correo, la dirección, el horario y su pago móvil.',
        pie: '«Mi perfil»: él mismo llena sus fotos, sus datos y su pago móvil. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-operaciones-inicio-es.webp',
        alt: 'El panel del Gerente de Operaciones con la cabecera Gerente de Operaciones, Equipo de María E., los botones para pagar y vender saldo, el efectivo en mano y Tu parte esta semana.',
        pie: 'Así ve su panel tu Gerente de Operaciones: las mismas herramientas y solo su parte. Datos de ejemplo.',
      },
      {
        src: '/docs/gerente-operaciones-caja-es.webp',
        alt: 'Mi caja del Gerente de Operaciones con el efectivo en mano, su parte de la semana y lo vendido y pagado hoy.',
        pie: 'Su caja: el efectivo que tiene en mano para entregarte. Datos de ejemplo.',
      },
    ],
    preguntas: [
      '¿Qué es un Gerente de Operaciones?',
      '¿Cómo agrego a un Gerente de Operaciones a mi zona?',
      '¿Mi Gerente de Operaciones ve mis ganancias?',
      '¿Quién le paga su parte al Gerente de Operaciones?',
      '¿Cómo quito o pauso a un Gerente de Operaciones?',
      '¿Qué hago si mi Gerente de Operaciones olvidó su PIN?',
      '¿Cómo veo lo que hizo mi Gerente de Operaciones y a qué hora entró?',
      '¿Cuánto efectivo me debe mi Gerente de Operaciones?',
      '¿Qué datos pide el alta de un Gerente de Operaciones?',
      '¿Qué le falta al perfil de mi Gerente de Operaciones?',
      '¿Por qué mi Gerente de Operaciones no puede vender saldo?',
    ],
    pasos: [
      'En tu panel de Gerente de Zona, toca la pestaña «Operaciones».',
      'Toca «Agregar Gerente de Operaciones».',
      'Escribe su nombre y apellido y su WhatsApp, el número que ya usa.',
      'Revisa la ciudad donde atiende, escribe tu PIN y toca «Agregar».',
      'Mándale el enlace de su panel. Entra con su celular, le llega su código por WhatsApp y crea su PIN.',
      'Pídele que entre a «Mi perfil» y complete sus datos. Para vender saldo necesita su pago móvil.',
      'Para ponerle su parte o sus topes del día, toca «Cambiar» en su tarjeta.',
      'Cuando te entregue efectivo, toca «Recibí su efectivo» en su tarjeta, escribe el monto y tu PIN.',
      'Para ver todo lo suyo, toca su nombre: se abre su ficha con su dinero, sus horarios y su actividad.',
      'Si olvidó su PIN, toca «Que cree un PIN nuevo» y confirma con tu PIN. Entra de nuevo con su celular y crea otro.',
    ],
    nota: 'Su parte se la pagas tú, de tu bolsillo. Divoox solo la calcula y se la muestra; tu liquidación con Divoox no cambia.',
  },
];

const en: Guia[] = [
  {
    id: PORTADA_MANUAL_GERENTE,
    titulo: 'Zone Manager handbook',
    resumen:
      'Everything a Divoox Zone Manager does, in one place: your role, how you sell balance and pay out earnings in cash, how you hand over what you sold to Divoox, how much you earn, the promotional balance you hand out, your team, the zone price list, panic alerts and the safety rules.',
    indice: INDICE_MANUAL_GERENTE,
    explicacion: [
      'As a Zone Manager you work with two tools. The first is your Zone Manager panel, at divoox.com/manager: there you see your team live, register and verify new drivers, sell balance, pay out earnings in cash and keep your register. You sign in with your phone and a code sent to you on WhatsApp, and you confirm every transaction with your 4-digit PIN.',
      'The second is Divoox Driver, the drivers’ app. In “My team” you see your people, share the app with them, reach them with one tap and follow your Zone Manager earnings.',
      'Read the parts in order the first time. After that, go back to the one you need: each has its steps and screenshots of the real screen.',
    ],
    capturas: [
      {
        src: '/docs/gerente-manual-panel-en.webp',
        alt: 'The Divoox Zone Manager panel on a phone, with the Pay and Sell balance buttons, the fund for payouts and what you owe Divoox for balance sold.',
        pie: 'Your Zone Manager panel: pay out earnings, sell balance and your register, on one screen. Names and amounts in the image are examples.',
      },
      {
        src: '/docs/invitar-mi-equipo-en.webp',
        alt: '“My team” in Divoox Driver with the team numbers and the list of people, each with what they still need.',
        pie: '“My team” in Divoox Driver: your people, live. The details in the image are examples.',
      },
    ],
    preguntas: [
      'Where is the complete Zone Manager guide?',
      'Which tools does a Zone Manager use?',
      'How do I sign in to my Zone Manager panel?',
    ],
    pasos: [
      'Open divoox.com/manager on your phone or computer.',
      'Enter your phone number and tap “Get my code.” Enter the code you get on WhatsApp and tap “Confirm.”',
      'The first time, create your 4-digit PIN and tap “Save my PIN.” You will enter it for every sale, every payout and when you close the day.',
      'Open Divoox Driver and go to “My team” to see your people and your earnings.',
      'Follow the table of contents above, part by part.',
    ],
    nota: 'Share this handbook with the short link divoox.com/docs/zone-manager-handbook.',
  },
  {
    id: 'zone-manager-live-team',
    titulo: 'Live: your team right now',
    resumen:
      'When you open your panel you first see “Live”: how many people on your team are online now, how many are on a trip, how many are ready to work and how many there are in total. “See my team” shows each person, what they are missing and a button to message or call them.',
    explicacion: [
      'Live shows drivers in your zone by vehicle, including how many are online and on a trip. Online drivers have a recent signal and may be on a break or on a trip. Counts refresh every minute. The directory lists up to 200 team members.',
      'In “See my team,” or the “Live” tab, you have the button to share the app and the list of your people (everyone who signs up in your city joins on their own): online first. Each person shows their vehicle and plate, their status (“On a trip,” “Online now,” “Ready to work”) or, in red, what they still need to work.',
      'Pending shows why a driver may need help. If you reached out before or after this update, select “Already contacted”. Opening WhatsApp or receiving an automated alert does not record personal contact.',
      'Below, “Vehicle with no photos” gathers the people who saved their vehicle in Divoox Driver but never uploaded the front photo and haven’t done a trip yet: that step is missing to finish their sign-up. Each person has their own card, with their phone and since when. “Message … on WhatsApp” opens your WhatsApp with the message already written: you only have to send it. Tell them to open Divoox Driver: the app takes them straight to the photo. As soon as they upload it, they leave the list. If nobody in your city is in that situation, the list doesn’t show.',
      'Contacted shows who your team has reached. Once all issues clear, the driver appears in Resolved for seven days. New issues return to Pending. Recording a contact does not close a trip.',
      'Use the filters to see only those online or only those missing something, and the search box to find someone by name or plate. The “WhatsApp” and “Call” buttons open the chat or the call with that person.',
      'At the top, use “Search your zone” (Ctrl or ⌘ + K) to search by name, email, last four phone digits, license plate, ID or code. Results identify drivers, customers and merchants. Only drivers have a profile you can open. With review access, select “Review documents” to approve, reject or request another photo. Open the result to see what the driver must resubmit and what Divoox must review. A trip restriction and a pending withdrawal are separate issues. If no request is pending and the driver is eligible, they can request a withdrawal in Driver. With permission, you can view photos or request a correction with a reason and deadline.',
    ],
    capturas: [
      {
        src: '/docs/gerente-en-vivo-en.webp',
        alt: 'The Zone Manager panel home with the Live band: online now in green, on a trip, ready to work and on your team, with the See my team and Register driver buttons.',
        pie: '“Live,” the first thing on your panel. Sample names and numbers.',
      },
      {
        src: '/docs/gerente-mi-equipo-en.webp',
        alt: 'Your team list with the figures, the button to share the app, the filters and each person with their vehicle, status and the WhatsApp and Call buttons.',
        pie: 'Your team: online first, with WhatsApp and call in one tap. Sample details.',
      },
      {
        src: '/docs/gerente-vehiculo-sin-fotos-en.webp',
        alt: 'The Vehicle with no photos list on the Zone Manager panel: each driver on their own card with their vehicle, phone and the Message on WhatsApp and Call buttons with their name.',
        pie: '“Vehicle with no photos”: message them in one tap so they upload the photo. Sample details.',
      },
    ],
    preguntas: [
      'How many drivers on my team are online now?',
      'Where do I see my team on the Zone Manager panel?',
      'How do I message someone on my team?',
      'Who in my city saved their vehicle but never uploaded the photo?',
    ],
    pasos: [
      'Sign in to your Zone Manager panel: “Live” is the first thing you see.',
      'Tap “See my team” to see each person.',
      'Use “Online” or “Missing something” to filter, or search by name or plate.',
      'Tap “WhatsApp” or “Call” to reach that person.',
      'Tap “Share link” to invite someone new to your team.',
    ],
  },
  {
    id: 'zone-manager-register-driver',
    titulo: 'Register and verify a driver',
    resumen:
      'When someone wants to work with you, you register them yourself from your panel, face to face: their details exactly as on their ID, and photos of their ID, their face and their motorcycle. They join your team and the Divoox team reviews the photos and activates their account.',
    explicacion: [
      'You do the verification in person: the person and their ID are right in front of you. Type their first and last name exactly as on the ID, their phone, their date of birth and their ID number. The city is yours and is already filled in.',
      'Then the motorcycle details (make, color, year and plate) and the photos: the front of the ID, the person’s face, the motorcycle from the front, the plate and the title or registration card. Take them with “Take photo” or choose one you already have.',
      'Check the box only if the person accepted the Divoox terms, agreed to be registered with those details and to get messages from Divoox on WhatsApp. What you type is saved in your browser while you finish.',
      'When you tap “Register and send to Divoox,” the person joins your team and their photos reach the Divoox team, who reviews them and activates the account. You see what they still need and a ready-made WhatsApp message telling them how to sign in to Divoox Driver.',
      'If the phone already has an account, the panel tells you and does not create another one: the same person never has two accounts.',
      'Registering and verifying drivers is a permission Divoox gives to each person. If your panel shows neither “Register driver” nor the “Verification” button, your account does not have it turned on: everything else (selling balance, paying, “Live” and your team) works the same. If you need it, ask the Divoox team.',
    ],
    capturas: [
      {
        src: '/docs/gerente-registrar-datos-en.webp',
        alt: 'The Register driver form with the name, the phone, the city already filled in and the date of birth.',
        pie: 'The person’s details, as on their ID. Sample details.',
      },
      {
        src: '/docs/gerente-registrar-fotos-en.webp',
        alt: 'The photo boxes: ID, face, motorcycle front, plate and title, each with Choose photo and Take photo.',
        pie: 'Take the photos with your phone or computer camera.',
      },
      {
        src: '/docs/gerente-registro-hecho-en.webp',
        alt: 'Driver registered: they are already on your team, the Divoox team reviews their photos, with what they still need and the message to send them on WhatsApp.',
        pie: 'Done: they are on your team and Divoox reviews their photos. Sample details.',
      },
    ],
    preguntas: [
      'How do I register a driver from my Zone Manager panel?',
      'Who approves the drivers I register?',
      'Which photos do I need to register a driver?',
    ],
    pasos: [
      'On your home screen, tap “Register driver.”',
      'Type the person’s details as they appear on their ID.',
      'Type the motorcycle details and take the photos requested.',
      'Check the consent box and tap “Register and send to Divoox.”',
      'Tap “Send the message on WhatsApp” so they know how to sign in to Divoox Driver.',
    ],
    nota: 'Never register someone who is not in front of you with their ID, or with another person’s details or photos.',
  },
  {
    id: 'zone-manager-complete-verification',
    titulo: 'See where each driver stands and complete their verification',
    resumen:
      'In «My team», every driver has a «Verification» button. It shows where their identity and their vehicle stand: missing, in review by Divoox, approved, or Divoox asked for a new photo. If something is missing, you complete it in person with the missing photos, even if they signed up on their own in Divoox Driver.',
    explicacion: [
      'Open «My team» and tap «Verification» on the person. At the top you see two steps, their identity and their vehicle, each with its status: «Missing», «In review by Divoox», «Approved» or «Divoox asked for a new photo».',
      'If Divoox asked for a photo again, the panel tells you which one and why, for example «the photo of their face (it was blurry)».',
      'Below, only the photos that are missing or that Divoox asked for again show up. With the person next to you, take them with the camera. If they have no vehicle on file yet, the panel asks for the motorcycle details.',
      'Check the consent box and tap «Send to Divoox for review». The photos go to the Divoox team, which decides and lets them know on WhatsApp. You never approve: you verify in person.',
      'If, in «Register driver», you type a phone number that already has a driver account, the panel does not create another one: it offers «Complete their verification» for that same account.',
    ],
    capturas: [
      {
        src: '/docs/gerente-verificacion-en.webp',
        alt: 'A driver verification: identity with Divoox asked for a new photo, vehicle in review by Divoox, and the box to take the photo of their face.',
        pie: 'Each step with its status and only the missing photo. Sample data.',
      },
    ],
    preguntas: [
      'How do I see where a driver on my team stands with verification?',
      'How do I complete the verification of a driver who signed up on their own?',
      'What do I do if Divoox asked for a new photo of a driver?',
    ],
    pasos: [
      'Open «My team» and tap «Verification» on the person.',
      'Check the status of their identity and their vehicle.',
      'With the person next to you, take the photos it asks for.',
      'Check the box and tap «Send to Divoox for review».',
    ],
    nota: 'Only take the photos with the person in front of you and their original documents.',
  },
  {
    id: 'zone-manager-several-zones',
    titulo: 'If you run several zones',
    resumen:
      'If Divoox appoints you Zone Manager of more than one zone, everything stays in one panel. The zone picker shows up at the top: pick the zone you are working in, or “All my zones” to see each zone’s summary and the total. In each zone you have your own team.',
    explicacion: [
      'Each zone is yours separately: it has its team (whoever signs up in that city) and its earnings. Your 15% of what Divoox earns with your team is counted zone by zone, and the balance you sell counts in the zone where you sold it.',
      'At the top of the panel, tap the zone picker and choose one. From then on everything you see and do belongs to that zone: “Live,” “My team,” registering and verifying drivers, selling balance, paying out earnings and the payouts waiting to be paid.',
      'Choose “All my zones” to see, for each zone, how many people are on your team, how many are online, how many are on a trip and how many payouts are waiting, with the total at the bottom. Tap “Open” on a zone to work in it.',
      'The Divoox money in your hands is one amount for all your zones: it shows once, above the summary.',
      'You only see your zones. No other zone shows up in your panel, even if it has its own Zone Manager.',
    ],
    capturas: [
      {
        src: '/docs/gerente-zonas-selector-en.webp',
        alt: 'The Zone Manager panel with the zone picker at the top, on North Zone, and that zone’s Live card.',
        pie: 'The zone picker at the top of the panel: everything below belongs to the chosen zone. Sample data.',
      },
      {
        src: '/docs/gerente-zonas-todas-en.webp',
        alt: 'All my zones: the Divoox money in your hands and one card per zone with its team, online, on a trip and payouts to pay.',
        pie: '“All my zones”: each zone with its numbers and the “Open” button. Sample data.',
      },
    ],
    preguntas: [
      'How do I switch zones in my Zone Manager panel?',
      'I manage two zones. How do I see both?',
      'Do I have a different code in each zone?',
    ],
    pasos: [
      'Tap the zone picker at the top of the panel.',
      'Choose the zone you are going to work in.',
      'To see them all together, choose “All my zones.”',
      'Tap “Open” on a zone to go back to working in it.',
    ],
    nota: 'Before you sell balance or pay out, check the picker to make sure you are in the right zone.',
  },
  {
    // C-PALANCAS-GERENTE (Dec 12, 2026): the "Sign-ups" tab, which Divoox enables manager by manager.
    id: 'zone-manager-sign-ups',
    titulo: 'Sign-ups: how many people are joining in your city',
    resumen:
      'The "Sign-ups" tab of your panel shows how many customers, drivers and businesses created their account in your city: today, yesterday, in the last seven and thirty days, and in total. You also see the day-by-day curve, how many confirmed their phone and how many drivers are already approved to work.',
    explicacion: [
      'The "Sign-ups" tab appears in your panel when Divoox enables it for your account. If you do not see it and you need it for your work, ask Divoox management for it.',
      'At the top there is one card per type of account: customers, drivers and businesses. The big number is today. Below it you see yesterday, the last seven days, the last thirty and the total since day one.',
      '"Confirmed their phone" tells you how many of those people already entered the code sent to their phone. For drivers you also see "Approved to work": the ones who already passed their verification.',
      '"Sign-ups per day" is the curve of the last thirty days. Choose "All", "Customers", "Drivers" or "Businesses" and tap a bar to see the number for that day. If you prefer numbers, open "See the days as a table".',
      '"Latest sign-ups" is the list of the newest accounts, with the name, the type of account, whether the phone is confirmed and the date.',
      'You only see your city. If you manage several, you see the sum and the detail of each one. Days follow the time of your city: your "today" starts at your midnight.',
    ],
    capturas: [
      {
        src: '/docs/gerente-registros-pestana-en.webp',
        alt: 'The Zone Manager panel with its tabs at the top, including Sign-ups.',
        pie: 'The "Sign-ups" tab, at the top of your panel. Sample data.',
      },
      {
        src: '/docs/gerente-registros-cifras-en.webp',
        alt: 'The Sign-ups tab with the customers card: today, yesterday, the last seven and thirty days, the total and how many confirmed their phone.',
        pie: 'One card per type of account: today in large type and the rest below. Sample data.',
      },
      {
        src: '/docs/gerente-registros-curva-en.webp',
        alt: 'Sign-ups per day for the last thirty days, as bars, with the buttons All, Customers, Drivers and Businesses.',
        pie: 'The day-by-day curve. Tap a bar to see that day. Sample data.',
      },
      {
        src: '/docs/gerente-registros-lista-en.webp',
        alt: "The Latest sign-ups list with each person's name, type of account, whether the phone is confirmed and the date.",
        pie: '"Latest sign-ups": the newest accounts in your city. Sample names.',
      },
    ],
    preguntas: [
      'How do I see how many people signed up today in my city?',
      'Why is the Sign-ups tab missing from my panel?',
      'Can I see how many drivers are approved in my city?',
    ],
    pasos: [
      'Open your Zone Manager panel.',
      'Tap the "Sign-ups" tab.',
      'Look at the customers, drivers and businesses cards.',
      'Scroll to "Sign-ups per day" and tap a bar to see that day.',
      'Scroll to "Latest sign-ups" to see the newest accounts.',
    ],
    nota: 'These numbers are for your work in your zone. Do not share them outside your team.',
  },
  {
    // C-COMERCIOS-DEL-GERENTE (25 dic 2026): the businesses in their city and which have no menu yet.
    id: 'zone-manager-businesses',
    titulo: 'Businesses: help the ones in your city add their menu',
    resumen:
      'In the “Businesses” tab of your panel you see the businesses that signed up in your city and where each one stands. At the top are the ones that were approved and have not added any items yet: those are the ones that need your visit, because without items customers cannot see them.',
    explicacion: [
      'The “Businesses” tab appears in your panel when Divoox enables it for your account. If you do not see it and you need it for your work, ask Divoox management.',
      'At the top there is a notice with how many approved businesses have no menu. An approved business can already sell, but if it has not added items, customers cannot find it in the app.',
      'Each business has a label with its step. “Approved, no menu”: it added nothing. “Needs more items”: it already added something and can sell with that, but it has not reached the three items we ask for to start with a good menu. “Under review”: Divoox is still reviewing its account. “Ready to sell”: it has its menu. “Paused”: it is paused and is not selling for now.',
      'Under the name you see what matters for its step. With no menu or with few items: how many it has, how many days ago it was approved and how many reminders Divoox sent it. Under review: the day it signed up. Ready: whether it is open or closed right now. The longer it has gone without a menu, the higher it appears.',
      'With the buttons above the list you see one group at a time: all, the ones with no menu, the ones with few items, the ones under review or the ones that are ready.',
      'How you help: visit the business and help it add its first three items from the Divoox Merchant app. It can add them one by one, with a photo of its menu or with a spreadsheet.',
      'You only see your city. If you run several, you see the businesses in all of them. The business phone number appears only if Divoox enabled contact details for you.',
    ],
    capturas: [
      {
        src: '/docs/gerente-comercios-pestana-en.webp',
        alt: 'The Zone Manager panel with its tabs, including Businesses.',
        pie: 'The “Businesses” tab, at the top of your panel. Sample data.',
      },
      {
        src: '/docs/gerente-comercios-aviso-en.webp',
        alt: 'The Businesses tab with the notice that two approved businesses have no menu and the buttons to see each group.',
        pie: 'At the top, the ones that need your visit. Below, the buttons to see each group. Sample data.',
      },
      {
        src: '/docs/gerente-comercios-lista-en.webp',
        alt: 'The list of businesses with each one’s label: approved with no menu, needs more items, under review and ready to sell.',
        pie: 'Each business with its step, its items and the reminders it already received. Sample names.',
      },
    ],
    preguntas: [
      'How do I know which businesses in my city have not added their menu?',
      'Why does an approved business not show up in the customer app?',
      'How many items does a business need to start selling?',
      'Why do I not see the Businesses tab in my panel?',
    ],
    pasos: [
      'Open your Zone Manager panel.',
      'Tap the “Businesses” tab.',
      'Read the notice at the top: it tells you how many approved businesses have no menu.',
      'Tap “Approved, no menu” to see only those.',
      'Visit each one and help it add its first three items from Divoox Merchant.',
      'Come back to the tab: once it has its menu, it moves to “Ready to sell”.',
    ],
    nota: 'This list is for your work in your zone. Do not share it outside your team.',
  },
  {
    // C-CUPON-COMIDA-GERENTE (26 dic 2026): los cupones de los combos que le compró a un comercio.
    id: 'zone-manager-food-coupons',
    titulo: 'Food coupons: give away the combos you bought from a business',
    resumen:
      'When you buy combos from a business in your city to give away, you record them in your panel and get one coupon per combo. Each coupon is a ticket with the combo, the business and its code, ready for WhatsApp or printing. Whoever uses it does not pay for the food, because it is already paid for, and pays the driver the delivery and the service.',
    explicacion: [
      '“Food coupons” appears below the list of businesses, in the “Businesses” tab, when Divoox enables it for your account. If you do not see it and you need it for your work, ask Divoox Management.',
      'First you reach an agreement with the business and you pay it for the combos. Divoox moves no money with these coupons: it only records how many combos you bought, at what price and from whom.',
      'Then you fill in the details: the business, which combo the coupon is for (write it as the person will read it), the price of each combo, how many you bought and until which day they are valid.',
      'The proof of payment to the business is required. The business gets a notice with how many combos you bought and the total, so it knows those orders are coming.',
      'Only businesses in your city that are approved, have items on their menu and have added their account to receive payments appear. If a business is missing its menu or that account, the screen tells you: help it add it in Divoox Merchant first and then buy the combos from it.',
      'When you generate, you get one coupon per combo, each with its own code. The ticket says which combo it is for, at which business, that the food is already paid for and that whoever uses it pays the driver the delivery and the service when the order arrives.',
      'Each coupon works once and only at that business, until the end of the day you chose. If the person orders something more expensive than the combo, they pay the difference. When the order arrives they pay the driver the delivery and the service the app shows when ordering.',
      'Under “Your coupons” you see each purchase with how many coupons are unused, how many were used and how many expired. You can print the tickets or send one on WhatsApp.',
      'If you will not hand out the remaining ones, you can void them. The screen asks you to confirm, because it cannot be undone: the proof of that payment cannot be used for another purchase and the business gets a notice.',
      'One proof per purchase. The same image cannot back two purchases, even if you upload it again.',
      'There is a maximum number of coupons at a time and per day, and a maximum price per combo. The screen tells you how many you can generate today.',
    ],
    capturas: [
      {
        src: '/docs/gerente-cupones-formulario-en.webp',
        alt: 'The Food coupons section with the business chosen, the combo name, the price and the quantity.',
        pie: 'Write the combo as the person will read it, its price and how many you bought. Sample data.',
      },
      {
        src: '/docs/gerente-cupones-lote-en.webp',
        alt: 'The end of the form with the proof of payment to the business, the total and the Generate coupons button; below, Your coupons with the purchase and how many are unused.',
        pie: 'Upload the proof of payment and check the total before generating. Below, each purchase with its coupons. Sample data.',
      },
      {
        src: '/docs/gerente-cupones-tique-en.webp',
        alt: 'The tickets of a purchase: each with the combo, the business, the code, the note that the food is already paid for and what is paid to the driver: the delivery and the service.',
        pie: 'Each coupon is a ticket to print or send on WhatsApp. Sample codes.',
      },
    ],
    preguntas: [
      'How do I give away food from a business in my city with a coupon?',
      'Who pays the business for the combos on the coupons?',
      'What does the person who uses a food coupon pay?',
      'Can I void the coupons I did not hand out?',
      'Why does a business in my city not appear so I can buy combos from it?',
    ],
    pasos: [
      'Agree on the combo and its price with the business, and pay it.',
      'Open your panel, tap “Businesses” and scroll down to “Food coupons”.',
      'Choose the business and write which combo the coupon is for.',
      'Write the price of each combo and how many you bought.',
      'Choose until which day they are valid and upload the proof of payment to the business.',
      'Tap “Generate coupons”.',
      'Under “Your coupons”, tap “See the tickets” to print them or send them on WhatsApp.',
    ],
    nota: 'Give each coupon to a different person: each code works only once.',
  },
  {
    // C-SOPORTE-GERENTE (Dec 13, 2026): what is automatic and what you handle (support and verification).
    id: 'zone-manager-support-inbox',
    titulo: 'Your manager panel: what is automatic and what you handle',
    resumen:
      'In your city, Camila answers automatically, on her own, whatever she can, and the review of driver documents is automatic too. You only get the cases that need a person: you see them in the "Support" tab and in the verification task on your home screen, you reply from there and you mark them solved.',
    explicacion: [
      'What is automatic: Camila answers questions from customers and drivers in your city on WhatsApp, by email, on the web and in the app, at any time. When a case needs a person, Camila leaves it open and it comes to you. The review of driver IDs, licenses and photos is automatic too: the system approves whatever is clear.',
      'What you handle, in support: the "Support" tab appears in your panel when Divoox enables it for your account. The red number is how many people are waiting for your reply. At the top you always see the banner that reminds you what Camila does on her own.',
      'Tap a conversation to open it. You see what the person asked for and everything they wrote, with Camila\'s answers. Write your reply and tap "Send reply": it reaches them through the same channel they used (WhatsApp, email, web or app), signed as Divoox Support. While you handle it, Camila does not answer in that conversation.',
      'When the case is solved, tap "Mark as solved". The case closes and, if the person writes again, Camila answers again.',
      'If someone waits more than three hours for your reply, the case also goes to the Divoox team, who see it flagged. You can still reply to it.',
      'With review access, open Verifications. New accounts come first, followed by pending documents. Within each group, help those who have waited longest first. A verified driver may still have outstanding documents. Check the expiration date before approving a document and request another photo if it is unreadable.',
      'What you handle, in verification: on your home screen, the task "New drivers with an unfinished verification" only shows the ones the system could not approve on its own (a photo is missing or the team asked for a new one). Tap "Complete" and finish the verification in person.',
      "You only see your city. You do not see the person's phone or email: you reply from your panel.",
    ],
    capturas: [
      {
        src: '/docs/gerente-soporte-verificacion-en.webp',
        alt: 'The Zone Manager home screen with the verification task, the banner saying document review is automatic and two drivers with the Complete button.',
        pie: 'On your home screen, only the drivers the system could not approve on its own. Sample data.',
      },
      {
        src: '/docs/gerente-soporte-bandeja-en.webp',
        alt: 'The Support tab with the Camila banner at the top, the notice that two people are waiting for a reply and the list of conversations.',
        pie: 'The "Support" tab: the red number is the people waiting. Sample data.',
      },
      {
        src: '/docs/gerente-soporte-responder-en.webp',
        alt: "An open conversation: what the person asked for, their messages, Camila's answer and the Your reply box.",
        pie: 'You open the conversation and write your reply. Sample data.',
      },
      {
        src: '/docs/gerente-soporte-enviado-en.webp',
        alt: 'The reply sent, with the Send reply and Mark as solved buttons.',
        pie: 'Reply sent through the same channel. When you are done, "Mark as solved". Sample data.',
      },
    ],
    preguntas: [
      'What does Camila answer on her own and what do I handle?',
      'How do I reply to someone who asked for support in my city?',
      'Why is the Support tab missing from my panel?',
      'What happens if I do not reply to a case in time?',
    ],
    pasos: [
      'Open your Zone Manager panel.',
      'Tap the "Support" tab.',
      'Tap the conversation that is waiting for a reply.',
      'Write your reply and tap "Send reply".',
      'When it is solved, tap "Mark as solved".',
    ],
    nota: 'Always reply with respect and do not promise what does not depend on you. If you do not know the answer, say so and the Divoox team will check it.',
  },
  {
    id: 'zone-manager-forgot-pin',
    titulo: 'Signing in to your panel and what to do if you forgot your PIN',
    resumen:
      'You sign in to your panel with your phone, a code we send you on WhatsApp and your 4-digit PIN. There is no password to remember. If you forgot your PIN, message Divoox on WhatsApp from that same screen: we confirm it is you, reset it, and you create a new one when you sign in.',
    explicacion: [
      'Open divoox.com/manager, type your phone number and tap “Get my code.” A 6-digit code arrives on WhatsApp: it works once and expires in 10 minutes.',
      'Type the code and your 4-digit PIN and tap “Confirm.” The first time there is no PIN: the panel asks you to create one before moving any money.',
      'If you forgot your PIN, tap “Message Divoox on WhatsApp” below “Confirm.” The Divoox team confirms it is you using the phone on your profile and resets your PIN. When you sign in again with your phone and code, you create a new PIN.',
      'Five wrong PINs in a row lock payouts and sales. Divoox also unlocks them when you write to us.',
      'If you change your phone number, tell Divoox first: the code always goes to the number on your profile.',
    ],
    capturas: [
      {
        src: '/docs/gerente-codigo-pin-en.webp',
        alt: 'The Enter the code we sent you screen, with the 6-digit code, the PIN and the Message Divoox on WhatsApp link if you forgot your PIN.',
        pie: 'The WhatsApp code and your PIN; below, help if you forgot your PIN.',
      },
    ],
    preguntas: [
      'How do I sign in to my Zone Manager panel?',
      'I forgot my Zone Manager PIN. What do I do?',
      'How do I get back into my panel?',
    ],
    pasos: [
      'Open divoox.com/manager and type your phone number.',
      'Type the code you get on WhatsApp and your PIN, and tap “Confirm.”',
      'If you forgot your PIN, tap “Message Divoox on WhatsApp.”',
      'Once Divoox resets it, sign in again and create your new PIN.',
    ],
    nota: 'Nobody from Divoox will ever ask for your PIN or your code. Do not give them to anyone.',
  },
  {
    id: 'zone-manager-settle-with-divoox',
    titulo: 'How you get the balance you sell and how you settle with Divoox',
    resumen:
      'You don’t buy balance in advance: each sale is credited to the driver right away and recorded under “You owe Divoox.” Every Monday your settlement for the previous week is prepared, and you hand over what you sold minus your 10%.',
    explicacion: [
      'When you sell balance, the driver gets it instantly and you keep the money they paid you. That money belongs to Divoox, except for your commission: that is why each sale adds to “You owe Divoox for balance sold” on your panel’s home screen.',
      'Every Monday the settlement for the previous week, Monday through Sunday, is prepared. What you hand over is what you sold minus your 10% commission: your commission is not paid separately, you keep it when you settle. In “My register” it shows as “To settle with Divoox.”',
      entregaEn,
      'When you make the handover, keep the reference or transaction number and send it to Divoox management. The Divoox team marks the settlement as paid with that reference, and from then on what you owe goes back down on your panel.',
      'There is a limit on balance sold and not yet handed over; you see it under “You owe Divoox.” If you reach it, the panel tells you “You reached the limit of balance sold and not yet handed over to Divoox” and won’t let you sell more until you settle. That is why it pays to settle every week instead of letting it pile up.',
      'The fund for payouts is something else: it is the money Divoox transfers to you so you can pay drivers their earnings in cash. Divoox records it on your panel and you see it under “Your fund for payouts.” If your agreement says you provide that fund, you pay from your own account: Divoox records how much you put in and your panel shows it as “Manager’s own fund, no screenshot.”',
    ],
    capturas: [
      {
        src: '/docs/gerente-manual-panel-en.webp',
        alt: 'The Zone Manager panel home with “Your fund for payouts” and “You owe Divoox for balance sold” with its limit underneath.',
        pie: '“You owe Divoox” goes up with each sale; underneath, the limit on what you can sell before settling. Sample amounts.',
      },
      {
        src: '/docs/gerente-manual-caja-liquidar-en.webp',
        alt: '“My register” with your commission earned this week, 10% of what you sold, and what is left to settle with Divoox.',
        pie: 'In “My register” you see your commission for the week and what you need to hand over. Sample amounts.',
      },
    ],
    preguntas: [
      'How do I get the balance I sell?',
      'How much do I hand over to Divoox each week?',
      'When is my settlement marked as paid?',
      'Why won’t it let me sell more balance?',
    ],
    pasos: [
      'Sell balance as usual: each sale adds to “You owe Divoox.”',
      'Every Monday, open “My register” and check “To settle with Divoox”: it is what you sold minus your 10%.',
      'Make the handover to the account Divoox management gave you and keep the reference.',
      'Send the reference to Divoox management. Once the team records it, your settlement is paid and what you owe goes down.',
    ],
    nota: 'Never hand over money to another account or another person, even if someone asks in Divoox’s name.',
  },
  {
    id: 'zone-manager-sell-balance',
    titulo: 'Sell balance to a driver, step by step',
    resumen:
      'A driver comes to top up their balance and pays you. You find them by phone number or code, collect the amount, confirm with your PIN and the balance reaches them right away, with a receipt.',
    explicacion: [
      'Drivers use their balance to pay the Divoox commission on each trip. When it runs out, they come to you to top it up and pay you.',
      'You find the driver by their full phone number or by their invite code. Only drivers in your city show up. Before you collect, check that the person matches the photo and ask for their ID. If the driver has no photo, compare the name on the ID with the one on the screen.',
      'You choose the amount with the quick buttons or by typing it. The minimum sale is 2 dollars; under the field you see the minimum and the maximum, and if the amount doesn’t fit, the panel tells you why. Where drivers pay in another currency, the panel shows “You collect” with the amount already converted at the day’s rate, which stays fixed for that sale.',
      'When you tap “I collected: credit the balance” with your PIN, the balance reaches the driver right away, they get a notification in their app and you see the receipt, which you can print.',
      'If you made a mistake, you can void the sale from “History” within the first 10 minutes, as long as the driver hasn’t used that balance.',
      'Under “My register” you have your “Sales wallet”: what you hold from your sales, what you already handed to Divoox and every sale with how they paid you. Divoox sees the same.',
    ],
    capturas: [
      {
        src: '/docs/gerente-manual-vender-buscar-en.webp',
        alt: 'The Sell balance to a driver screen with the driver’s phone field, the invite code field and the Search button.',
        pie: 'You find the driver by phone number or code. Sample details.',
      },
      {
        src: '/docs/gerente-manual-vender-monto-en.webp',
        alt: 'The balance amount in dollars with the quick buttons and what you collect.',
        pie: 'The amount and what you collect. Sample amounts.',
      },
      {
        src: '/docs/gerente-manual-vender-confirmar-en.webp',
        alt: 'The sale confirmation with how much to collect, the PIN field and the I collected: credit the balance button.',
        pie: 'You enter your PIN to confirm. Sample details.',
      },
      {
        src: '/docs/gerente-manual-vender-recibo-en.webp',
        alt: 'The Balance credited receipt with the date, the driver’s new balance and what you owe Divoox.',
        pie: 'The receipt: the balance is already in the driver’s account. Sample details.',
      },
    ],
    preguntas: [
      'How do I sell balance to a driver?',
      'What exchange rate do I use when I collect in another currency?',
      'Can I void a balance sale?',
      'What if the driver has no photo?',
    ],
    pasos: [
      'On your panel’s home screen, tap “Sell balance.”',
      'Enter the driver’s phone number or invite code and tap “Search.”',
      'Check that they match the photo and ask for their ID.',
      'Choose the amount. If you collect in another currency, check “You collect”: it is already converted at the day’s rate.',
      'Tap “Review the sale” and collect the amount.',
      'Enter your PIN and tap “I collected: credit the balance.” Give them the receipt or tap it to print.',
    ],
    nota: 'Always collect first and credit after: a confirmed sale can’t be undone after 10 minutes.',
  },
  {
    id: 'zone-manager-confirm-top-ups',
    titulo: 'Confirming remote top-ups: not used in the United States',
    resumen:
      'In the United States drivers don’t keep a fee balance, so there are no top-ups for you to confirm. This tool is used only in countries where drivers pay the Divoox fee from a prepaid balance.',
    explicacion: [
      'In countries where drivers collect orders in person, the Divoox fee comes out of a prepaid balance. There, a driver can pay their Zone Manager from a distance and send the receipt; the Zone Manager checks it in their bank, enters the amount that actually arrived and credits that balance with their PIN, only once.',
      'There, if a driver paid but couldn’t send the receipt, the Zone Manager can register the payment once it is in their bank, with the reference and a screenshot. Reversing that sale does not close the payment: it goes back to “Reported payments,” and if it was a mistake it has to be marked as not received.',
      'In the United States customers pay by card in the app and drivers are paid out by Stripe Connect, so there is no balance to top up and nothing to confirm.',
    ],
    capturas: [
      {
        src: '/docs/recorrido-repartidor-ganancias-en.webp',
        alt: 'The Earnings tab in Divoox Driver: today’s total with base pay, bonuses and tips, in US dollars.',
        pie: 'In the United States drivers see their earnings; there is no balance to top up.',
      },
    ],
    preguntas: ['Do I confirm driver top-ups in the United States?'],
    pasos: ['Nothing to do in the United States: drivers are paid in the app.'],
  },
  {
    id: 'zone-manager-pay-cash-outs',
    titulo: 'Pay a driver their earnings in cash',
    resumen:
      'The driver requests a 6-digit cash-out code in their app. You type or scan it, check that they match the photo, hand over the cash and slide to mark it paid.',
    explicacion: [
      'Drivers can cash out their earnings with you. In Divoox Driver they open “Earnings,” tap “Cash out,” choose the amount and request their code. The code lasts 24 hours.',
      'You pay from your fund for payouts, the money Divoox transfers to you for this. If the fund isn’t enough, the panel tells you “Your fund isn’t enough for this payout.”',
      'Before you hand over the money, check that the person matches the photo and ask for their ID. If it doesn’t match, don’t pay.',
      'You hand over the cash first and then slide to mark it paid. The payout can’t be undone. For security, if several wrong codes are entered in a row, payouts are blocked.',
    ],
    capturas: [
      {
        src: '/docs/gerente-manual-pagar-codigo-en.webp',
        alt: 'The Pay a driver screen with the 6-digit cash-out code field, the button to scan the code and the Search button.',
        pie: 'You type or scan the driver’s cash-out code. Sample details.',
      },
      {
        src: '/docs/gerente-manual-pagar-ficha-en.webp',
        alt: 'The driver found, with their photo or name, what you hand over and the reminder to check their ID.',
        pie: 'You check it’s the right person before paying. Sample details.',
      },
      {
        src: '/docs/gerente-manual-pagar-deslizar-en.webp',
        alt: 'The slider to mark the payout as paid, after handing over the cash.',
        pie: 'You hand over the cash and slide to mark it paid. Sample details.',
      },
      {
        src: '/docs/gerente-manual-pagar-recibo-en.webp',
        alt: 'The Payout done receipt with the amount handed to the driver.',
        pie: 'The payout receipt. Sample details.',
      },
    ],
    preguntas: [
      'How do I pay a driver their earnings in cash?',
      'What if my fund isn’t enough?',
      'How long does a driver’s cash-out code last?',
    ],
    pasos: [
      'Ask the driver for their cash-out code: they see it in their app, under “Earnings,” “Cash out.”',
      'On your panel’s home screen, tap “Pay.”',
      'Type the 6-digit code or tap “Scan the code,” then tap “Search.”',
      'Check that they match the photo and ask for their ID.',
      'Hand over the cash shown under “You hand over” and tap “I handed over the cash.”',
      'Enter your PIN and slide to mark it paid. You’ll see the “Payout done” receipt.',
    ],
    nota: 'Never pay without the cash-out code, even if you know the driver.',
  },
  {
    id: 'zone-manager-earnings',
    titulo: 'Your Zone Manager earnings',
    resumen:
      'You earn 10% of the balance you sell and 15% of what Divoox earns from the drivers on your team, for as long as you are Zone Manager and with no end date. It is calculated automatically and settled every week.',
    explicacion: [
      'From the balance you sell: 10% of each sale is yours. It isn’t paid separately: you keep it when you make your weekly handover to Divoox, which is what you sold minus your commission. In “My register” you see “Your commission earned this week.”',
      'From your team: 15% of what Divoox earns from the drivers on your team, meaning the Divoox commission on their trips and orders, starting the day each of them joined your team. If Divoox refunds a commission, it is deducted. Promotional balance does not generate commission: the part of a commission a driver pays with promotional balance does not count, because it is a Divoox gift and not earnings.',
      'Everything is calculated automatically and you see it in “My wallet,” on your panel and in Divoox Driver (“My team”). At the top, in large type, is your “Total to collect”: everything you’ve earned and haven’t been paid yet, with no weekly cutoffs. This week’s earnings add up right away.',
      'Below it you see what you’ve already collected, each month with how much came from balance sales and how much from what Divoox earns with your team, and your payouts. Each week closes at midnight on Sunday, in your city’s time zone. It shows “In progress” while it runs; when it closes it shows “Calculating” for a few hours, then “To be paid” until Divoox pays it, and then “Paid.” What you earned never leaves your total to collect until you are paid.',
      'At the bottom of “My wallet” is the money from your balance sales: what you collected, what you handed over to Divoox and what is still with you, sale by sale.',
      'To get paid you need to accept the Zone Manager agreement: it shows in “My team” and you accept it with “I accept.” What you earn is yours and is always paid to you. The more people work on your team and the more they move, the more you earn.',
    ],
    capturas: [
      {
        src: '/docs/billetera-gz-arriba-en.webp',
        alt: 'The Zone Manager’s “My wallet”: at the top, in large type, the total to collect, with this week’s amount and what is to be paid; below, what was already collected and the total earned.',
        pie: 'Your total to collect, large and up to the minute. Sample amounts.',
      },
      {
        src: '/docs/billetera-gz-meses-en.webp',
        alt: 'Each month with its total and a bar: red for balance sales (10%) and blue for what Divoox earns with your team (15%).',
        pie: 'By month: where your earnings came from. Sample amounts.',
      },
      {
        src: '/docs/billetera-gz-liquidaciones-en.webp',
        alt: 'Payouts by week with their status: In progress, Calculating, To be paid and Paid.',
        pie: 'Your payouts and where each one stands. Sample amounts.',
      },
    ],
    preguntas: [
      'How much does a Zone Manager earn?',
      'When are my Zone Manager earnings paid?',
      'Where do I see how much I’ve earned?',
    ],
    pasos: [
      'In Divoox Driver, open “My team.”',
      'If the Zone Manager agreement shows up, read it and tap “I accept.”',
      'Open “My wallet” (on your panel, the wallet tab; in Driver, inside “My team”).',
      'Check your “Total to collect” at the top, and each month and your payouts below it.',
    ],
  },
  {
    id: 'zone-manager-panic-alerts',
    titulo: 'Be the person who gets your zone’s panic alerts',
    resumen:
      'If you are your zone’s responsible person, when a driver or a rider taps the emergency button you get a text message and a loud alert on your phone, with their name, phone number and location. The first thing to do is call them.',
    explicacion: [
      'Each zone can have one responsible person who gets the panic alerts. To be that person, ask Divoox management: the Divoox team records your name and phone number for your zone.',
      'When someone taps the emergency button in their app, you get a text message with their name, phone number, a map link with their location and their trip or order.',
      'If you use Divoox on that same phone, you also get the alert “PANIC in” followed by your zone’s name. It sounds loud and unlike any other, comes through even on “do not disturb” where the phone allows it, and repeats at 2, 4 and 6 minutes until you open it.',
      'If your zone doesn’t have a responsible person yet, the alert goes to the Divoox central team.',
    ],
    capturas: [
      {
        src: '/docs/driver-seguridad-en.webp',
        alt: 'The Safety screen in Divoox Driver with the emergency button, share your trip and report an incident.',
        pie: 'This is the button your people tap when they need help: the alert comes to you.',
      },
    ],
    preguntas: [
      'What do I do if I get a panic alert?',
      'How do I become the person who gets my zone’s panic alerts?',
      'Why does the panic alert repeat?',
    ],
    pasos: [
      'Call the person who asked for help right away, at the phone number in the alert.',
      'Open the map link to see where they are.',
      'Open the alert on your phone: that stops it from repeating.',
      'If there is danger, call your country’s emergency services and stay in touch with the person.',
      'Tell Divoox management what happened.',
    ],
    nota: 'Keep your phone charged and Divoox sounds allowed: the panic alert is the most important one you will get.',
  },
  {
    id: 'zone-manager-support-and-safety',
    titulo: 'Zone Manager support and safety rules',
    resumen:
      'The rules that protect your money and your people’s: you never share your password or PIN, you never pay without the cash-out code, you always check ID, and Divoox never asks for your password.',
    explicacion: [
      'Don’t share your password or the code you get on WhatsApp or by email with anyone. Not your 4-digit PIN either, not even with your employees: it moves money.',
      'Never pay without the cash-out code. If several wrong codes are entered in a row, payouts are blocked for security.',
      'Before you pay or sell, check that the person matches the photo and ask for their ID. If it doesn’t match, don’t pay or sell.',
      'Your panel signs you out on its own after 30 minutes without use. If you sign in on a shared computer, tap “Sign out” when you finish.',
      'Divoox never asks for your password, PIN or codes, not by phone, WhatsApp or email. You don’t ask your people for theirs either.',
      'For any question, open “Help” in Divoox Driver and tap “Talk to support”: the Divoox support team answers. On your panel, the “Help” tab explains each screen.',
    ],
    capturas: [
      {
        src: '/docs/gerente-manual-pin-en.webp',
        alt: 'The Create your 4-digit PIN screen on the Zone Manager panel.',
        pie: 'Your PIN confirms every sale, every payout and closing the day: don’t share it.',
      },
      {
        src: '/docs/gerente-manual-pagar-ficha-en.webp',
        alt: 'The driver’s details with the reminder to check they match the photo and ask for their ID.',
        pie: 'You always check ID before handing over money. Sample details.',
      },
    ],
    preguntas: [
      'Can I share my PIN with my employees?',
      'Can Divoox ask for my password?',
      'Where do I get help as a Zone Manager?',
    ],
    pasos: [
      'Keep your password and your PIN to yourself.',
      'Always ask for the cash-out code and an ID before paying.',
      'Tap “Sign out” when you finish if you use a shared computer.',
      'For support, open “Help” in Divoox Driver and tap “Talk to support.”',
    ],
  },
  {
    id: 'zone-manager-promotional-balance',
    titulo: 'Give promotional balance',
    resumen:
      'Divoox loads you a promotional balance, separate from your sales balance, to reward people who help the brand: a video, a test ride, a social media post or help at an event. Here is how to give it, step by step.',
    explicacion: [
      'Promotional balance is a Divoox gift that you hand out. You do not charge for it or sell it, and it does not count toward your settlement with Divoox: it has its own card.',
      'Promotional balance does not generate commission, for any Zone Manager: what a driver pays with it does not add to your 15% team share, because Divoox earns nothing from its own gift.',
      'You can give it to a driver or a customer. Drivers get it in their commission balance and customers in their Divoox Balance. Neither can withdraw it as cash or move it to their earnings.',
      'Every grant has a reason and, if you want, a proof photo or link. The person gets a notice with the amount and the reason. Divoox sees in its report everything you gave, to whom and why.',
      'Rules: you cannot give it to yourself or to another account with your phone number; each person has a daily limit; and if you give to the same person several times in a few days, our team reviews it.',
    ],
    capturas: [
      {
        src: '/docs/gerente-manual-promo-tarjeta-en.webp',
        alt: 'The Promotional balance available card on the Zone Manager panel home, with the Give promotional balance button.',
        pie: 'Your promotional balance has its own card, separate from your register. Sample amounts.',
      },
      {
        src: '/docs/gerente-manual-promo-buscar-en.webp',
        alt: 'The Give promotional balance screen with the Driver or Customer choice, the phone number box and the Look up button.',
        pie: 'Choose who gets it and look them up by phone number or code. Sample details.',
      },
      {
        src: '/docs/gerente-manual-promo-monto-en.webp',
        alt: 'The driver details with the amount, the example reasons and the optional proof boxes.',
        pie: 'The amount and the reason. Proof is optional. Sample details.',
      },
      {
        src: '/docs/gerente-manual-promo-confirmar-en.webp',
        alt: 'The confirmation with the amount, the driver name, the reason and the PIN box.',
        pie: 'Review and confirm with your PIN. Sample details.',
      },
      {
        src: '/docs/gerente-manual-promo-listo-en.webp',
        alt: 'The notice that the promotional balance was given, with the amount, the name and the reason.',
        pie: 'Done: the person already has the balance and their notice. Sample details.',
      },
    ],
    preguntas: [
      'What is the Zone Manager promotional balance?',
      'How do I give promotional balance to a driver or a customer?',
      'Does promotional balance generate commission?',
      'Can promotional balance be withdrawn?',
    ],
    pasos: [
      'On your panel home, check the “Promotional balance available” card and tap “Give promotional balance.”',
      'Choose “Driver” or “Customer,” type their phone number or code and tap “Look up.”',
      'Check the name and the last digits of the phone. Type the amount.',
      'Tap an example reason or write your own (at least 10 letters). If you want, paste a link or upload a proof photo.',
      'Tap “Review,” type your PIN and tap “Give the balance.” The person gets their notice right away.',
    ],
    nota: 'Promotional balance is for rewarding real help to the brand. Do not sell it or trade it for cash.',
  },
  {
    id: 'zone-manager-operations-managers',
    titulo: 'Add an Operations Manager',
    resumen:
      'An Operations Manager is someone you trust who runs your zone with you, with the same tools as your panel, without seeing your money. Here is how to add one, how they work and how their share is calculated.',
    explicacion: [
      'Your Operations Manager works with the same tools you do: they sell balance, pay out earnings in cash, pay withdrawals with the transfer screenshot (and correct the details or return them, with their own PIN), give promotional balance, see your team live and handle support. Verifying drivers, seeing sign-ups and handling support are separate tools: a new one starts without them. You give them or take them away, one by one, in “Operations”, under “Your team’s tools”: you can only give the ones you have turned on. Money matters (earnings, percentages and fees) and sign-up contact details are only granted by Divoox.',
      'They never see your money: not your earnings, your percentage, what comes into the zone, what you owe Divoox, your weekly settlement or the commissions. In their panel they only see “Your share this week”, the amount, without the base of the calculation.',
      'Their share is a percentage of your earnings that you set with “Edit” on their card; it starts at 0% when you add them. Divoox calculates it and shows it to both of you every week. You pay it, out of your own pocket: Divoox moves no new money and your settlement does not change.',
      'The drivers they register join your team: each zone has one Zone Manager and the team is built from the city, with no codes.',
      'Adding them takes only the basics: their first and last name, their WhatsApp (the number they already use, no new line needed) and the city where they work. They sign in to their own panel with that number: they get a code on WhatsApp and create their own PIN. At the top they see “Operations Manager” and the name of your team.',
      'As soon as you add them, they get a welcome message on WhatsApp with the link to their panel. Their card shows whether it was delivered and read; if it wasn’t delivered, “Send it from my WhatsApp” opens the chat with the message already written. While you type their number, if there’s a confirmed account in your city with the same last seven digits and a different area code, we ask “Did you mean …?”: one tap uses that number, or you keep the one you typed.',
      'If a day goes by and they still haven’t signed in, you see it at the top of Operations with the “Hasn’t signed in yet” alert and the number you saved. It’s almost always a mistyped number: fix it with “Edit” and a new welcome goes to the right number.',
      'They fill in everything else themselves, in their panel, under “My profile”: their photo, a photo of their ID, their email, the address where they work and their hours. On their home screen they see the “Complete your profile” card with their progress, for example 2 of 5. Each photo can be taken with the camera or picked from the gallery, and what they type is saved as they type.',
      'None of this stops them from signing in or working. On their card you see how far along they are, for example “Profile 4 of 5”, and in their profile you see their details, their photos and what’s missing. Their photos are private: only they and you can see them.',
      'Everything they do is signed with their name. In your History you see who did each thing, for example “Mike S. · Operations”. Your Operations Manager only sees their own activity. Each of you keeps your own register: when they hand you the cash they collected, you record it with “I got their cash” and it stays on file.',
      'You can set daily limits of their own, one for balance sales and one for payouts. Leave them empty and they have no limit of their own, and yours apply. You can pause or remove them at any time: their session closes right away.',
      'You manage them yourself, without calling Divoox. With “Edit” you fix their name and mobile number, their share and their limits; if you change their number, they’re signed out and sign in with the new one. If they forgot their PIN or lost access, tap “New PIN”: they’re signed out and create a new one when they sign in with their mobile number. Every change is recorded.',
      'Their card shows whether they’re online now, with a green dot, or when they last used the panel.',
      'Below your team is “Your team’s activity”: everything each one did, with date and time. Balance sales, earnings payouts, drivers registered and verified, promotional balance and the cash they handed to you. With “Show” you see just one person.',
      'Tap their name to open their profile: the cash they have on hand, what they owe you from cash sales and haven’t handed over yet, and what they sold, paid out and handed to you today and this week. Below, day by day for the last week, their sign-in and sign-out times and that day’s money, and at the end all their activity.',
      'Your Operations Manager sees none of this: not other people’s profiles, not the team’s activity, not your earnings.',
    ],
    capturas: [
      {
        src: '/docs/gerente-operaciones-agregar-en.webp',
        alt: 'The Add an Operations Manager form with only their first and last name, their WhatsApp, the city where they work and the PIN to confirm.',
        pie: 'All it takes to add them is their name, their WhatsApp and the city. Sample details.',
      },
      {
        src: '/docs/gerente-operaciones-lista-en.webp',
        alt: 'The Zone Manager’s Operations tab with the card of an active Operations Manager: their share, sales and payouts today, cash on hand and the buttons to record cash, edit, pause and remove.',
        pie: 'In “Operations” you see each one: whether they’re online, today’s activity, cash on hand and their share this week. Sample details.',
      },
      {
        src: '/docs/gerente-bienvenida-aviso-en.webp',
        alt: 'The Operations tab with the “Hasn’t signed in yet” alert, the saved number and, on their card, “WhatsApp welcome: not delivered” with the “Send it from my WhatsApp” button.',
        pie: 'If a day goes by without them signing in, you see it at the top with the number you saved. Sample details.',
      },
      {
        src: '/docs/gerente-bienvenida-quisiste-en.webp',
        alt: 'The form to add an Operations Manager with the mobile number typed and below it “Did you mean …?” with the “Use this number” button.',
        pie: 'While you type their number, we let you know if it looks mistyped. Sample details.',
      },
      {
        src: '/docs/gerente-operaciones-editar-en.webp',
        alt: 'An Operations Manager’s card open in Edit, with their name, the new mobile number, their share, the daily limits and the PIN to confirm.',
        pie: 'With “Edit” you fix their name, mobile number, share and limits. Sample details.',
      },
      {
        src: '/docs/gerente-operaciones-actividad-en.webp',
        alt: 'Your team’s activity with the Show filter and each entry with who did it, what they did, the time and the amount.',
        pie: 'Everything each one did, with date and time. Sample details.',
      },
      {
        src: '/docs/gerente-operaciones-ficha-en.webp',
        alt: 'An Operations Manager’s profile: online now, cash on hand, what they owe you, their share, today and this week, and day by day their sign-in and sign-out times.',
        pie: 'Their profile: connection, money by day and by week, hours and activity. Sample details.',
      },
      {
        src: '/docs/gerente-operaciones-ficha-perfil-en.webp',
        alt: 'Their profile details: Profile not complete yet, 4 of 5, what’s missing, their email, their hours and the links to view their photos.',
        pie: 'In their profile you see what they filled in and what’s missing. Sample details.',
      },
      {
        src: '/docs/gerente-operaciones-perfil-tarjeta-en.webp',
        alt: 'The Complete your profile card on the Operations Manager’s home screen, with 0 of 5, what’s missing and the Complete my profile button.',
        pie: 'On their home screen, the “Complete your profile” card with their progress.',
      },
      {
        src: '/docs/gerente-operaciones-perfil-en.webp',
        alt: 'The Operations Manager’s My profile: their progress, the photos with Take photo and Upload from files, the city, email, address and hours.',
        pie: '“My profile”: they fill in their own photos and details. Sample details.',
      },
      {
        src: '/docs/gerente-operaciones-inicio-en.webp',
        alt: 'The Operations Manager panel with the header Operations Manager, Mary S.’s team, the pay out and sell balance buttons, cash on hand and Your share this week.',
        pie: 'This is how your Operations Manager sees their panel: the same tools and only their share. Sample details.',
      },
      {
        src: '/docs/gerente-operaciones-caja-en.webp',
        alt: 'The Operations Manager’s register with cash on hand, their share this week and today’s sales and payouts.',
        pie: 'Their register: the cash they hold to hand over to you. Sample details.',
      },
    ],
    preguntas: [
      'What is an Operations Manager?',
      'How do I add an Operations Manager to my zone?',
      'Can my Operations Manager see my earnings?',
      'Who pays the Operations Manager their share?',
      'How do I pause or remove an Operations Manager?',
      'What do I do if my Operations Manager forgot their PIN?',
      'How do I see what my Operations Manager did and when they signed in?',
      'How much cash does my Operations Manager owe me?',
      'What details do I need to add an Operations Manager?',
      'What is missing from my Operations Manager’s profile?',
    ],
    pasos: [
      'In your Zone Manager panel, tap the “Operations” tab.',
      'Tap “Add Operations Manager”.',
      'Enter their first and last name and their WhatsApp, the number they already use.',
      'Check the city where they work, enter your PIN and tap “Add”.',
      'Send them the link to their panel. They sign in with their mobile number, get their code on WhatsApp and create their PIN.',
      'Ask them to open “My profile” and complete their details.',
      'To set their share or daily limits, tap “Edit” on their card.',
      'When they hand you cash, tap “I got their cash” on their card and enter the amount and your PIN.',
      'To see everything about them, tap their name: their profile opens with their money, their hours and their activity.',
      'If they forgot their PIN, tap “New PIN” and confirm with your PIN. They sign in again with their mobile number and create a new one.',
    ],
    nota: 'You pay their share out of your own pocket. Divoox only calculates it and shows it; your settlement with Divoox does not change.',
  },
];

export const GUIAS_MANUAL_GERENTE = { es, en };

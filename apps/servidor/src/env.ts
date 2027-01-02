import { z } from 'zod';

/**
 * Variables de entorno validadas. Si falta algo obligatorio, la ruta de salud lo
 * dice en rojo en vez de fallar en silencio. Los secretos de Stripe se vuelven
 * obligatorios en el paso de cobros.
 */
export const esquemaEnv = z.object({
  STRIPE_SECRET_KEY: z.string().startsWith('sk_').optional(),
  STRIPE_WEBHOOK_SECRET: z.string().startsWith('whsec_').optional(),
  /** Secreto del SEGUNDO endpoint de Stripe, el de «cuentas conectadas» (account.updated, payout.failed). */
  STRIPE_WEBHOOK_SECRET_CONECTADAS: z.string().startsWith('whsec_').optional(),
  TURNSTILE_SECRET_KEY: z.string().min(10).optional(),
  /** Versión mínima de las apps: «cliente=0.2.0,repartidor=0.1.5» o «0.2.0» para todas. Vacío = nada. */
  APP_VERSION_MINIMA: z.string().optional(),
  /** Clave PÚBLICA del escudo (la pintan la web y las apps). Va junto con la secreta o nada. */
  TURNSTILE_SITE_KEY: z.string().min(10).optional(),
  /** Correos (separados por coma) que PUEDEN volverse administradores con la semilla. */
  ADMIN_CORREOS: z.string().optional(),
  /** C-GERENTE-CAMILA: llave propia de la puerta de hilos de Camila (si falta, la del gerente). */
  GERENCIA_CAMILA_SECRETO: z.string().min(32).optional(),
  /** Secreto largo para /datos/cuentas/hacer-admin. Va solo en el panel de YaDominios. */
  ADMIN_SEMILLA: z.string().min(24).optional(),
  /** «1» = sin KYC aprobado, el repartidor no se conecta y el restaurante no se aprueba. Lo decide Richard. */
  KYC_OBLIGATORIO: z.enum(['0', '1']).optional(),
  /** Token del sitio en YaDominios Cloud: manda correos desde tumbite.com. Solo en el panel. */
  YAD_TOKEN: z.string().min(32).optional(),
  /** C-GERENTE-TICKETS: el secreto del gerente de correo (variable del panel, nunca en el código). */
  GERENTE_SECRETO: z.string().min(40).optional(),
  /** C-CAMILA-DEEPSEEK: llave (prepago) de la IA (Camila, fotos y catálogo). Sin ella todo sigue sin IA. */
  DEEPSEEK_API_KEY: z.string().min(20).optional(),
  /** C-CAMILA-FALLOS: el token con el que las sesiones de desarrollo leen los fallos reportados. */
  /** C-CAMILA-RAFAGA: cuánto espera Camila antes de contestar un WhatsApp (ms; de fábrica 8000). */
  CAMILA_RAFAGA_MS: z
    .string()
    .regex(/^\d{1,5}$/)
    .optional(),
  /**
   * C-CAMILA-ESCUCHA: qué motor pasa los audios a texto. Sin este ajuste la escucha está apagada:
   * encenderla es el sí de Richard. `voz-del-texto` usa la llave del texto, sin cuenta nueva. Otro motor
   * de la lista cerrada MOTORES_ESCUCHA necesita además su propia llave prepago.
   */
  CAMILA_ESCUCHA_MOTOR: z.string().max(40).optional(),
  CAMILA_ESCUCHA_LLAVE: z.string().min(20).optional(),
  CAMILA_FALLOS_TOKEN: z.string().min(40).optional(),
  /** C-CASOS-SOPORTE: el token con el que las sesiones de trabajo abren, anotan y cierran casos de soporte. */
  CASOS_SOPORTE_TOKEN: z.string().min(40).optional(),
  /** C-CASOS-CAPTURAS: llave para firmar los enlaces de las capturas de los casos de ayuda. */
  ARCHIVOS_FIRMA: z.string().min(40).optional(),
  /** Llave publicable de Stripe (pk_…): la usa la app para el pago dentro de la pantalla. */
  STRIPE_PUBLISHABLE_KEY: z.string().startsWith('pk_').optional(),
  /** Número de WhatsApp de soporte (con prefijo, solo dígitos). Vacío = el botón no se muestra. */
  WHATSAPP_SOPORTE: z
    .string()
    .regex(/^\d{8,15}$/)
    .optional(),
  /** WhatsApp de ventas de franquicias (solo dígitos): sale SOLO después del formulario. */
  WHATSAPP_VENTAS: z
    .string()
    .regex(/^\d{8,15}$/)
    .optional(),
  /**
   * C-AVISOS-WEB: llaves VAPID de los avisos de las apps instaladas desde el navegador. La pública
   * (variable del sitio, la misma que EXPO_PUBLIC_VAPID_PUBLIC_KEY de la compilación) y la privada
   * (secreto del sitio). Sin las dos, los avisos web quedan apagados.
   */
  VAPID_PUBLIC_KEY: z
    .string()
    .regex(/^[A-Za-z0-9_-]{86,88}$/)
    .optional(),
  VAPID_PRIVATE_KEY: z
    .string()
    .regex(/^[A-Za-z0-9_-]{42,44}$/)
    .optional(),
  /** C-TASA-BCV-AUTO: cuánto (en %) puede moverse la tasa oficial de un día a otro sin retenerla. */
  TASA_BCV_SALTO_PCT: z
    .string()
    .regex(/^\d{1,3}$/)
    .optional(),
  /** Contacto que va en la firma VAPID («mailto:…»). Por defecto, el buzón de soporte. */
  VAPID_SUBJECT: z.string().startsWith('mailto:').optional(),
  /** Token de acceso de Expo para los avisos al celular (opcional; sube el límite). */
  EXPO_ACCESS_TOKEN: z.string().min(10).optional(),
  /**
   * Flex · Fase 3: llave con la que se CIFRAN los secretos de los destinos de integración (avisos
   * firmados a los sistemas de las empresas). Sin ella se deriva una del secreto del reloj (provisional).
   */
  FLEX_LLAVE_WEBHOOKS: z.string().min(32).optional(),
  /**
   * Llave de Google Places (API nueva) para buscar direcciones. Vive SOLO en el servidor; sin ella la
   * búsqueda se apaga y se usa el pin en el mapa (C-FLEX-UBICACION).
   */
  GOOGLE_PLACES_KEY: z.string().min(20).optional(),
  /**
   * C-RUTA-POR-CALLES: llave de Google Routes API para la distancia por calles del precio de un
   * viaje. Si falta, se usa GOOGLE_PLACES_KEY (la misma llave del servidor con Routes habilitada).
   */
  GOOGLE_ROUTES_KEY: z.string().min(20).optional(),
  /**
   * C-BANNERS: llave de fal.ai para generar opciones de imagen de los banners (solo el modelo barato
   * aprobado, por modeloGuard). Sin ella, «Generar con IA» se apaga y se sube la imagen a mano.
   */
  FAL_KEY: z.string().min(20).optional(),
  /**
   * C-GASTOS-CONECTADOS (1 ene 2027): llaves de SOLO LECTURA de facturación para la pantalla «Gastos».
   * Sin ellas, ese proveedor dice «falta permiso». Ninguna sirve para pagar.
   * fal: llave con `billing:usage:read`. ElevenLabs: la de las voces. Meta: token con `ads_read` y el
   * número de la cuenta de anuncios. Cloudflare: token con «Billing Read» y sus cuentas, separadas por
   * comas. Google: la cuenta de servicio (JSON) y la tabla de la exportación de facturación a BigQuery.
   */
  FAL_FACTURACION_KEY: z.string().min(20).optional(),
  ELEVENLABS_API_KEY: z.string().min(20).optional(),
  EXPO_FACTURACION_TOKEN: z.string().min(20).optional(),
  META_ADS_TOKEN: z.string().min(40).optional(),
  META_ADS_CUENTA: z
    .string()
    .regex(/^\d{5,20}$/)
    .optional(),
  CLOUDFLARE_FACTURACION_TOKEN: z.string().min(20).optional(),
  CLOUDFLARE_FACTURACION_CUENTAS: z
    .string()
    .refine((s) => s.split(',').every((x) => /^[0-9a-f]{32}$/.test(x)))
    .optional(),
  GOOGLE_FACTURACION_CUENTA: z.string().min(100).optional(),
  GOOGLE_FACTURACION_TABLA: z
    .string()
    .regex(/^[a-z0-9-]+\.\w+\.gcp_billing_export_\w+$/)
    .optional(),
  /** C-VERIFICACION-IA: tope diario de la verificación de fotos con IA, en centavos (200; máximo 1000). */
  TOPE_VERIFICACION_IA_CENTAVOS: z
    .string()
    .regex(/^\d{1,4}$/)
    .optional(),
  /** C-CATALOGO-FOTO: tope diario de la lectura de productos con IA, en centavos (200; máximo 500). */
  TOPE_CATALOGO_IA_CENTAVOS: z
    .string()
    .regex(/^\d{1,4}$/)
    .optional(),
  /** C-BANNERS: tope propio de imágenes con IA por día (por defecto y como máximo 30). */
  TOPE_BANNERS_IA_DIA: z
    .string()
    .regex(/^\d{1,3}$/)
    .optional(),
  /** C-RUTA-POR-CALLES: tope propio de consultas a Google Routes por día (por defecto 320). */
  TOPE_RUTAS_CALLES_DIA: z
    .string()
    .regex(/^\d{1,6}$/)
    .optional(),
  /** C-HORA-LLEGADA: tope de cálculos de la hora de llegada con tráfico por día (por defecto 160). */
  TOPE_LLEGADA_DIA: z
    .string()
    .regex(/^\d{1,6}$/)
    .optional(),
  /** C-BUSCADOR-CUOTA: tope diario de sugerencias puesto en Google Cloud (por defecto o vacía, 8000; 0 = sin aviso). */
  TOPE_SUGERENCIAS_DIA: z
    .string()
    .trim()
    .regex(/^\d{0,6}$/)
    .optional(),
  /** Secreto del reloj externo (GitHub Actions llama a /datos/reloj con él cada 5 min). */
  RELOJ_SECRETO: z.string().min(24).optional(),
  /**
   * C-BASE-POR-PAIS fase 3: secreto de la ruta de mudanza de un estado (/datos/interno/mudanza). Sin él,
   * la ruta no existe para nadie. Solo lo tiene el guion de la Mac que conduce la mudanza.
   */
  MUDANZA_SECRETO: z.string().min(32).optional(),
  // Cuentas de prueba para los revisores de Apple y Google (correos separados por coma): prueban
  // desde otra ciudad, así que no se les exige estar a 200 m. La foto sí se les pide igual.
  CORREOS_REVISOR: z.string().optional(),
  // C-ENTREGA-CON-REPARTIDOR: '0' apaga la exigencia de repartidor disponible al pedir (pruebas).
  EXIGIR_REPARTIDOR_AL_PEDIR: z.string().optional(),
  /** Dirección pública del sitio, para las vueltas desde Stripe. */
  SITIO_URL: z.url().optional(),
  /**
   * C-DOMINIO-DIVISIONES: dirección del sitio aparte del panel de Divoox Flex (https://flex.divoox.com).
   * Vacía: las invitaciones al panel van a divoox.com/panel/business. Ponerla enciende el sitio aparte.
   */
  FLEX_SITIO_URL: z.string().optional(),
  /** C-FLOTA-PROPIA: «1» enciende la flota propia fuera del sitio de pruebas (decisión de Richard). */
  FLOTA_PROPIA: z.string().optional(),
  /** Twilio (SMS de respaldo y llamadas con número oculto). Sin esto, se apagan solos. */
  TWILIO_ACCOUNT_SID: z.string().startsWith('AC').optional(),
  TWILIO_AUTH_TOKEN: z.string().min(16).optional(),
  /**
   * Llave de API de Twilio (SK…) en vez del Auth Token: con ella se manda y se llama (la usuaria es la
   * llave y la clave su secreto). El Auth Token sigue haciendo falta solo para firmar los enlaces de
   * las llamadas con número oculto.
   */
  TWILIO_API_KEY: z.string().startsWith('SK').optional(),
  TWILIO_API_SECRET: z.string().min(16).optional(),
  /** El número de Divoox en Twilio, en formato internacional (+1…). */
  TWILIO_FROM: z
    .string()
    .regex(/^\+\d{8,15}$/)
    .optional(),
  /**
   * C-PANICO-ZONA: número de Twilio para los SMS fuera de EE. UU. y Canadá (el gratuito +1 866 solo
   * llega a +1). Sin valor, se usa TWILIO_FROM para todo.
   */
  TWILIO_FROM_INTERNACIONAL: z
    .string()
    .regex(/^\+\d{8,15}$/)
    .optional(),
  /** Solo para el recorrido: Twilio simulado en localhost (en producción se ignora). */
  TWILIO_API_URL: z.string().optional(),
  /** C-SMS-PROVEEDOR: por dónde salen los SMS («twilio», el único hoy). */
  SMS_PROVEEDOR: z.string().optional(),
  /**
   * C-SMS-VENEZUELA: SMS Masivo Venezuela para los celulares +58. Solo manda con la llave Y
   * SMSMASIVO_ENCENDIDO=si. SMSMASIVO_TOPE_DIA: máximo de SMS en 24 horas (de fábrica 150).
   */
  SMSMASIVO_API_KEY: z.string().min(16).optional(),
  SMSMASIVO_ENCENDIDO: z.string().optional(),
  /** C-REZAGADOS: «si» deja salir por SMS el segundo recordatorio de registro y el SMS de «Enviar mensaje». Lo enciende Gerencia. */
  REZAGADOS_SMS: z.string().optional(),
  SMSMASIVO_TOPE_DIA: z.string().optional(),
  /**
   * C-TELEFONO-TOPES y C-SMS-GASTO (22 nov 2026): máximo de códigos por SMS en 24 horas (de fábrica 300)
   * y presupuesto diario de todos los SMS en dólares (de fábrica 15, a 0,045 cada uno). Al llegar al
   * presupuesto, el código deja de exigirse y el canario marca «tope».
   */
  TELEFONO_CODIGO_TOPE_DIA: z.string().optional(),
  SMS_PRESUPUESTO_DIA_USD: z.string().optional(),
  /**
   * C-CODIGO-WHATSAPP (23 nov 2026, decisión de Richard por Gerencia): el código de verificación sale
   * PRIMERO por WhatsApp y el SMS queda de respaldo. Nace APAGADO: solo con WHATSAPP_ENCENDIDO=si y las
   * credenciales del proveedor elegido (WHATSAPP_PROVEEDOR: «meta», la API de la nube de Meta, o
   * «twilio», WhatsApp por Twilio). WHATSAPP_PREFIJOS: a qué países (de fábrica «+1,+58»).
   * WHATSAPP_PRESUPUESTO_DIA_USD: presupuesto diario del canal (de fábrica 10).
   * META_WHATSAPP_TOKEN es secreto (token permanente de usuario del sistema); los identificadores no.
   */
  WHATSAPP_ENCENDIDO: z.string().optional(),
  WHATSAPP_PROVEEDOR: z.string().optional(),
  WHATSAPP_PREFIJOS: z.string().optional(),
  WHATSAPP_PRESUPUESTO_DIA_USD: z.string().optional(),
  META_WHATSAPP_TOKEN: z.string().optional(),
  META_WHATSAPP_PHONE_ID: z.string().optional(),
  /** C-WHATSAPP-PLANTILLAS-SYNC: la cuenta de WhatsApp Business (no es secreta; hay una por defecto). */
  META_WHATSAPP_WABA_ID: z.string().optional(),
  META_WHATSAPP_VERSION: z.string().optional(),
  META_WHATSAPP_PLANTILLA: z.string().optional(),
  /** C-RECUPERAR-WHATSAPP: plantilla de autenticación propia para recuperar la cuenta (vacía = la de siempre). */
  META_WHATSAPP_PLANTILLA_RECUPERAR: z.string().optional(),
  /** Solo localhost (el simulador del recorrido); en producción se ignora. */
  META_WHATSAPP_API_URL: z.string().optional(),
  /**
   * C-WHATSAPP-ENTREGA: el aviso de estados de Meta (webhook) en /datos/whatsapp/aviso. El token de
   * verificación lo elige Divoox (se carga igual en la consola de Meta); el secreto de la app firma
   * cada aviso (X-Hub-Signature-256). Los dos son secretos.
   */
  META_WHATSAPP_VERIFY_TOKEN: z.string().optional(),
  META_APP_SECRET: z.string().optional(),
  /**
   * C-WHATSAPP-ENTRANTE: el secreto con que se saca la huella (HMAC) del número de quien nos escribe por
   * WhatsApp, para el tope por número sin guardar el número. Secreto, de 32 caracteres o más; sin él no
   * se guarda huella (rige un tope general) y la pieza `whatsappEntrante` del canario lo dice.
   */
  WHATSAPP_HUELLA_SECRETO: z.string().optional(),
  /**
   * C-CODIGO-LLEGA: el número oficial de WhatsApp de Divoox (solo dígitos, con prefijo), el que recibe los
   * mensajes del aviso de Meta. Vacío = se lee de Meta (display_phone_number del número de envío).
   */
  WHATSAPP_NUMERO_OFICIAL: z
    .string()
    .regex(/^\d{8,15}$/)
    .optional(),
  TWILIO_WHATSAPP_FROM: z.string().optional(),
  TWILIO_WHATSAPP_PLANTILLA_ES: z.string().optional(),
  TWILIO_WHATSAPP_PLANTILLA_EN: z.string().optional(),
  /**
   * C-LLAMADA-APP (16 dic 2026): la llamada por internet de app a app (LiveKit Cloud). La dirección
   * del proyecto (wss://…) y la llave y el secreto con que el servidor firma el permiso de cada
   * llamada. Secretos del panel del sitio, nunca en el repositorio. Sin los tres, no hay llamada.
   */
  LIVEKIT_URL: z.string().startsWith('wss://').optional(),
  LIVEKIT_API_KEY: z.string().min(3).optional(),
  LIVEKIT_API_SECRET: z.string().min(16).optional(),
  /**
   * C-SMS-PROVEEDOR-POR-PAIS: el proveedor de SMS de cada país («VE:labsmobile,US:twilio»); sin
   * entrada, SMS_PROVEEDOR o Twilio. LabsMobile (API REST con usuario y token) queda listo y apagado
   * hasta tener cuenta: LABSMOBILE_USUARIO, LABSMOBILE_TOKEN (secreto), LABSMOBILE_REMITENTE.
   */
  SMS_PROVEEDORES_POR_PAIS: z.string().optional(),
  LABSMOBILE_USUARIO: z.string().optional(),
  LABSMOBILE_TOKEN: z.string().optional(),
  LABSMOBILE_REMITENTE: z.string().optional(),
  LABSMOBILE_API_URL: z.string().optional(),
  /** Solo para el recorrido y las pruebas: el proveedor simulado en localhost. */
  SMSMASIVO_API_URL: z.string().optional(),
  /**
   * C-BOLIVAR-CONNECT-SOLO-PRUEBAS (17 dic 2026): el adaptador de Bolívar Connect (cobrar y dispersar en
   * bolívares). Nace APAGADO y SOLO en el ambiente de pruebas de ellos: exige BOLIVAR_CONNECT_ENCENDIDO=si Y una
   * llave `sk_test_` (una `sk_live_` se rechaza siempre) y nunca corre en producción. Las dos llaves son
   * SECRETOS de la variable del servidor, jamás del repositorio. BOLIVAR_CONNECT_API_URL: solo localhost, para
   * el simulador de las pruebas.
   */
  BOLIVAR_CONNECT_ENCENDIDO: z.string().optional(),
  BOLIVAR_CONNECT_API_KEY: z.string().optional(),
  BOLIVAR_CONNECT_WEBHOOK_SECRET: z.string().optional(),
  BOLIVAR_CONNECT_API_URL: z.string().optional(),
  /** Prefijos a los que salen SMS y llamadas (C-SMS-PAISES). Sin valor: solo «+1». */
  SMS_PREFIJOS: z.string().optional(),
  /**
   * C-CLIENTE-AUSENTE: minutos que el repartidor espera en la puerta, después de avisar que el
   * cliente no aparece, antes de poder dejarlo en lugar seguro o cerrar como «cliente no apareció».
   * Sin valor: 5 (DoorDash). Uber Eats usa 8. Entre 2 y 15.
   */
  ESPERA_CLIENTE_AUSENTE_MIN: z
    .string()
    .regex(/^\d{1,2}$/)
    .optional(),
  /** Checkr (antecedentes de repartidores). Sin la llave, el botón dice que se activa pronto. */
  CHECKR_API_KEY: z.string().min(16).optional(),
  /** Solo para el recorrido: Checkr simulado en localhost (en producción se ignora). */
  CHECKR_API_URL: z.string().optional(),
  /**
   * Motor propio de verificación de identidad (apps/verificador). Con las dos, la verificación del
   * repartidor se decide al instante; sin ellas, la revisa el equipo como siempre. C-KYC-AUTO.
   */
  VERIFICADOR_URL: z.url().optional(),
  VERIFICADOR_CLAVE: z.string().min(32).optional(),
  /** «1» = apagar los retiros de inmediato, sin tocar la base (emergencia). Manda sobre la bandera. */
  RETIROS_APAGADOS: z.enum(['0', '1']).optional(),
  /**
   * C-CONNECT-APAGADO: «1» cuando Stripe Connect esté activado en la cuenta de Windoce. Sin ella, con
   * la llave real no se crea ninguna cuenta conectada (Stripe lo marcó como sospechoso el 5 nov 2026).
   */
  STRIPE_CONNECT_ACTIVO: z.enum(['0', '1']).optional(),
  /**
   * C-AUTORIZACION-VENCIDA (16 nov 2026): «1» enciende «Volver a cobrar» (cobrar la tarjeta guardada
   * cuando la autorización de un pedido entregado venció). APAGADO por defecto, también en pruebas,
   * hasta que Richard confirme que los términos y la pantalla de pago lo cubren (PENDIENTES.md).
   * «Cerrar sin cobro» no depende de esta variable.
   */
  TARIFAS_ESPECIALES_NACIONAL: z.enum(['0', '1']).optional(),
  TARIFAS_ESPECIALES_ZONA: z.enum(['0', '1']).optional(),
  RECOBRO_TARJETA_ACTIVO: z.enum(['0', '1']).optional(),
  // Fase 2 · Tiempo real (docs/FASE-2-TIEMPO-REAL.md). Sin estas variables todo sigue como hoy:
  // las apps consultan al servidor y mandan la ubicación por la ruta actual.
  /** Llave con la que los Workers externos firman lo que mandan aquí (actual y anterior). */
  INTERNO_LLAVE_ID: z.string().min(1).max(32).optional(),
  INTERNO_SECRETO_ACTUAL: z.string().min(32).optional(),
  INTERNO_LLAVE_ID_ANTERIOR: z.string().min(1).max(32).optional(),
  INTERNO_SECRETO_ANTERIOR: z.string().min(32).optional(),
  /** Llave con la que este servidor firma lo que le manda al Worker de tiempo real. */
  AVISOS_LLAVE_ID: z.string().min(1).max(32).optional(),
  AVISOS_SECRETO: z.string().min(32).optional(),
  /** Llave de los pases cortos (15 min) para el WebSocket (actual y anterior). */
  PASE_LLAVE_ID: z.string().min(1).max(32).optional(),
  PASE_SECRETO_ACTUAL: z.string().min(32).optional(),
  PASE_LLAVE_ID_ANTERIOR: z.string().min(1).max(32).optional(),
  PASE_SECRETO_ANTERIOR: z.string().min(32).optional(),
  /** Dirección del Worker de tiempo real (https://…). Vacía = tiempo real apagado. */
  TIEMPO_REAL_URL: z.url().optional(),
  /** C-CAMILA-CORREO-HILO: el Worker «divoox-correo», por donde salen las respuestas en hilo. */
  CORREO_HILO_URL: z.url().optional(),
  /** «1» = la selfie de control se pide en cada conexión (pruebas y recorrido). */
  SELFIE_CONTROL_SIEMPRE: z.enum(['0', '1']).optional(),
  /** C-CIUDAD-NACE-CON-REGALOS: «0» = la ciudad nueva NO nace con los tres regalos (solo las pruebas). */
  REGALOS_CIUDAD_NUEVA: z.enum(['0', '1']).optional(),
  /** C-TIENDAS-VITRINA: «1» enciende las tiendas en el servidor LOCAL del recorrido (nunca en un sitio publicado). */
  TIENDAS_LOCAL: z.enum(['0', '1']).optional(),
  /** C-SERVICIOS-RECORRIDO-LOCAL: «1» hace que el servidor LOCAL del recorrido declare los mismos
   * servicios en prueba que el sitio de pruebas (nunca cambia nada en un sitio publicado). */
  SERVICIOS_PRUEBA_LOCAL: z.enum(['0', '1']).optional(),
  /**
   * C-BASE-POR-PAIS (9 dic 2026): las celdas (su base aparte) que atienden, separadas por coma
   * («US,VE-MER,VE-BOL,VE-ARA,VE-CAR»). Sin la variable, todo va a la base principal (celdas.ts).
   */
  CELDAS_ENCENDIDAS: z
    .string()
    .max(80)
    .refine((v) =>
      v.split(',').every((p) => {
        const c = p.trim();
        return !c || /^[A-Za-z]{2}$/.test(c) || /^[A-Za-z]{2}-[A-Za-z]{3}$/.test(c);
      }),
    )
    .optional(),
  /** C-ALCOHOL-HORARIO: solo el recorrido local salta la hora legal del alcohol. */
  ALCOHOL_SIN_HORARIO: z.enum(['0', '1']).optional(),
  /**
   * C-META-MEDICION (30 nov 2026): el píxel de Meta («Divoox.com - Windoce»). Sin la variable, la
   * web no carga el píxel (sí guarda el origen de la visita y marca los enlaces de Google Play).
   */
  META_PIXEL_ID: z
    .string()
    .regex(/^\d{10,20}$/)
    .optional(),
  /** Token de la API de Conversiones (lo genera Richard en el Administrador de eventos). Solo aquí. */
  META_CAPI_TOKEN: z.string().min(40).optional(),
  /** Código de «Probar eventos» (TEST…). Solo en el sitio de pruebas; en producción, vacío. */
  META_TEST_EVENT_CODE: z
    .string()
    .regex(/^TEST\w{1,20}$/)
    .optional(),
});

export type Variables = z.infer<typeof esquemaEnv>;

export interface Env extends Variables {
  DB?: D1Database;
  /** C-BASE-POR-PAIS: las celdas (bases aparte del sitio, con ese nombre en el panel). */
  DB_US?: D1Database;
  /** C-TERRITORIOS-VE: una base por cada uno de los 25 territorios de Venezuela (territorios.ts). */
  DB_VE_DISTRITO_CAPITAL?: D1Database;
  DB_VE_ANZOATEGUI?: D1Database;
  DB_VE_APURE?: D1Database;
  DB_VE_ARAGUA?: D1Database;
  DB_VE_BARINAS?: D1Database;
  DB_VE_BOLIVAR?: D1Database;
  DB_VE_CARABOBO?: D1Database;
  DB_VE_COJEDES?: D1Database;
  DB_VE_FALCON?: D1Database;
  DB_VE_GUARICO?: D1Database;
  DB_VE_LARA?: D1Database;
  DB_VE_MERIDA?: D1Database;
  DB_VE_MIRANDA?: D1Database;
  DB_VE_MONAGAS?: D1Database;
  DB_VE_NUEVA_ESPARTA?: D1Database;
  DB_VE_PORTUGUESA?: D1Database;
  DB_VE_SUCRE?: D1Database;
  DB_VE_TACHIRA?: D1Database;
  DB_VE_TRUJILLO?: D1Database;
  DB_VE_YARACUY?: D1Database;
  DB_VE_ZULIA?: D1Database;
  DB_VE_DEPENDENCIAS_FEDERALES?: D1Database;
  DB_VE_LA_GUAIRA?: D1Database;
  DB_VE_DELTA_AMACURO?: D1Database;
  DB_VE_AMAZONAS?: D1Database;
  /** C-BASE-POR-PAIS: la base central cuando la petición la atiende una celda (lo pone celdas.ts). */
  DB_CENTRAL?: D1Database;
  /**
   * C-BASE-POR-PAIS: la celda que atiende la petición («US», «VE-MER»…; lo pone celdas.ts, nunca el
   * panel). Sin valor, la petición la atiende la base principal.
   */
  CELDA?: string;
  /**
   * C-BASE-POR-PAIS (fase 2): la base y la celda donde vive la SESIÓN de la petición (la de su token).
   * Iguales a DB y CELDA salvo en la mirada del equipo (el superadmin o un Gerente que mira otra celda).
   */
  DB_SESION?: D1Database;
  CELDA_SESION?: string;
  /**
   * C-COMIDA-DEL-VISITANTE: '1' cuando la petición LEE el catálogo de otro estado (la sesión vive en una
   * base y los comercios que mira, en otra). No es una mirada del equipo: solo rutas de lectura, y el
   * «rechazar» de una oferta de otra base (C-DESPACHO-VISITANTE), que no mueve dinero.
   */
  LECTURA_DEL_LUGAR?: string;
  /**
   * C-AVISOS-WEB: el waitUntil del contexto de ejecución de la petición (lo pone app.ts). Con él,
   * el trabajo que no hace falta para responder (los avisos web) va después de la respuesta.
   */
  ESPERAR_DESPUES?: (p: Promise<unknown>) => void;
  BUCKET?: R2Bucket;
  ASSETS?: Fetcher;
  /**
   * C-GUIONES-SIN-CODIGO-REAL: «si» SOLO cuando la petición la sirve el sitio de pruebas. No es una
   * variable del panel: la pone (y la quita) `marcarSitioDePruebas` en cada petición según el dominio.
   */
  SITIO_DE_PRUEBAS?: string;
  /**
   * C-VISTA-PREVIA-RAMA: el nombre de la base D1 de la vista previa de una rama («divoox-preview-…»).
   * Lo pone el guion de vistas previas; en producción y en el sitio compartido no existe.
   */
  VISTA_PREVIA_BASE?: string;
}

export function revisarEnv(env: Record<string, unknown>) {
  const r = esquemaEnv.safeParse(env);
  return r.success
    ? { ok: true as const }
    : { ok: false as const, faltan: r.error.issues.map((i) => i.path.join('.')) };
}

import { SOLO_VIAJES } from './variante';

/**
 * C-ENLACES-ABREN-APP (29 nov 2026, orden de Richard): todo enlace de Divoox que llega por WhatsApp,
 * correo o SMS abre la APP si está instalada, en esa misma pantalla, y la web si no lo está. Como
 * Uber y DoorDash: Universal Links en iPhone (archivo apple-app-site-association) y App Links
 * verificados en Android (archivo assetlinks.json + autoVerify en las apps).
 *
 * Una sola pieza decide de qué app es cada ruta. De aquí salen:
 * - los dos archivos de asociación que sirve el servidor en /.well-known/;
 * - los filtros de Android y los dominios asociados de iPhone de cada app (app.config.js);
 * - la ruta interna a la que entra cada app (`+native-intent` de expo-router);
 * - el aviso «Abrir en la app» de la web en el celular.
 *
 * Regla: una ruta pertenece a UNA sola app (si dos la reclamaran, Android preguntaría con cuál abrir).
 * El panel, Docs y los datos nunca abren una app.
 */

export type AppEnlace = 'cliente' | 'repartidor' | 'restaurante';

/** Equipo de Apple de Windoce LLC (Apple Developer). */
export const EQUIPO_APPLE = '7KM9P6R682';

/** Dominios que abren las apps: el público y el sitio de pruebas (las apps de prueba lo usan). */
export const DOMINIOS_ENLACES = ['divoox.com', 'staging.tumbite.com'] as const;

type Regla = { exacta?: string; prefijo?: string };

/**
 * C-IPHONE-SOLO-VIAJES (12 dic 2026, condición del auditor de tiendas) — todos los países. Las únicas
 * pantallas del cliente de iPhone, que lleva solo viajes en Moto y Carro. De aquí salen las rutas que
 * la app de iPhone reconoce (`apps/cliente/src/soloViajes/rutas.ts`) y las que el archivo de Apple le
 * entrega: un enlace de comida, de una tienda o de un paquete NO abre la app en el iPhone, lo abre la
 * web, que sí lo sabe mostrar. Android y la web siguen con todas.
 */
export const PANTALLAS_VIAJES_IPHONE = [
  '/ride',
  '/rides',
  '/fixed-ride',
  '/fixed-rides',
  '/trusted-drivers',
  '/account',
  '/wallet',
  '/notifications',
  '/sign-in',
] as const;

/** Lo que el cliente de iPhone abre: su inicio, sus pantallas y el seguimiento compartido de un viaje. */
const REGLAS_APPLE_CLIENTE: Regla[] = [
  { exacta: '/app' },
  ...PANTALLAS_VIAJES_IPHONE.map((p) => ({ exacta: `/app${p}` })),
  { prefijo: '/ride/' },
  { prefijo: '/driver-trip/' },
];

type DatosApp = {
  paquete: string;
  /** Número de la app en el App Store (aviso de Safari «Abrir»). */
  appStoreId: string;
  /**
   * Huellas SHA-256 de los certificados que firman la app en Android: la de Google Play (firma de
   * la tienda) y la de subida de Expo (APK de prueba e instalación directa).
   */
  huellas: string[];
  reglas: Regla[];
};

export const APPS_ENLACES: Record<AppEnlace, DatosApp> = {
  cliente: {
    paquete: 'com.windoce.tumbite',
    appStoreId: '6829108108',
    huellas: [
      'EB:13:DF:49:80:3B:C2:90:2A:37:EC:DC:CF:BB:3F:48:86:75:B4:A1:90:7E:E4:45:B8:F8:31:CD:47:BC:6D:A5',
      '43:1C:A8:0B:2A:C2:59:13:FE:36:F3:4D:42:7B:25:6A:FA:F8:64:2C:8F:52:53:AF:ED:6C:60:15:2E:01:AE:77',
    ],
    reglas: [
      // La app del cliente (en la web vive en /app): seguimiento del pedido, viajes, cuenta…
      { exacta: '/app' },
      { prefijo: '/app/' },
      // Seguimientos compartidos: el pedido, el viaje, el viaje del conductor, el paquete de Flex y
      // la entrega de Flex donde el destinatario fija su punto.
      ...(SOLO_VIAJES ? [] : [{ prefijo: '/order-status/' }]),
      { prefijo: '/ride/' },
      { prefijo: '/driver-trip/' },
      // C-FLEX-COMPRADOR: el mensaje en español al comprador lleva /es/track/<número>.
      // C-PAQUETE-SIN-PIEZAS-AJENAS: la app de solo viajes no abre paquetes (ni lleva sus rutas).
      ...(SOLO_VIAJES
        ? []
        : [{ prefijo: '/track/' }, { prefijo: '/es/track/' }, { prefijo: '/deliver/' }]),
    ],
  },
  repartidor: {
    paquete: 'com.windoce.tumbite.driver',
    appStoreId: '6829108327',
    huellas: [
      '64:1A:A2:A7:FF:01:AF:18:5C:24:48:6E:5C:D5:71:AE:9A:6C:7C:95:46:D2:BE:81:81:87:FF:69:75:EA:4B:D1',
      '94:0F:C0:A8:83:2A:46:A2:05:9B:45:C1:95:CF:76:60:2D:51:FD:DA:50:79:7B:9B:4E:FA:F7:6B:1B:ED:A2:79',
    ],
    reglas: [
      // Driver (en la web vive en /driver) y sus invitaciones: empresa de Flex, flota de un
      // restaurante y líder de una línea.
      { exacta: '/driver' },
      { prefijo: '/driver/' },
      // Invitación a un equipo o a una línea (/join/<código>): el código queda puesto al registrarse.
      { prefijo: '/join/' },
    ],
  },
  restaurante: {
    paquete: 'com.windoce.tumbite.restaurants',
    appStoreId: '6829108322',
    huellas: [
      '5C:B2:0F:53:E1:19:51:62:7A:1D:DE:0C:4B:1B:A7:6C:E7:54:3B:36:AB:B5:E7:F4:FB:62:40:7F:F2:F7:46:0B',
    ],
    reglas: SOLO_VIAJES ? [] : [{ exacta: '/restaurant' }, { prefijo: '/restaurant/' }],
  },
};

const ORDEN: AppEnlace[] = ['cliente', 'repartidor', 'restaurante'];

/** Los datos de una app (sin índices dinámicos sobre el objeto). */
function datosDe(app: AppEnlace): DatosApp {
  switch (app) {
    case 'cliente':
      return APPS_ENLACES.cliente;
    case 'repartidor':
      return APPS_ENLACES.repartidor;
    default:
      return APPS_ENLACES.restaurante;
  }
}

const cumple = (ruta: string, r: Regla) =>
  r.exacta !== undefined ? ruta === r.exacta : ruta.startsWith(r.prefijo!);

/** De qué app es una ruta (`/app/order/5` → cliente). Null: la abre la web. */
export function appDeRuta(ruta: string): AppEnlace | null {
  const limpia = ruta.replace(/[?#].*$/, '').replace(/\/+$/, '') || '/';
  const conBarra = ruta.replace(/[?#].*$/, '');
  for (const app of ORDEN)
    if (datosDe(app).reglas.some((r) => cumple(limpia, r) || cumple(conBarra, r))) return app;
  return null;
}

/** Las rutas que cada app abre en iPhone: las del cliente son solo las de viajes. */
const reglasApple = (app: AppEnlace): Regla[] =>
  app === 'cliente' ? REGLAS_APPLE_CLIENTE : datosDe(app).reglas;

/**
 * ¿La app de iPhone abre esta ruta? (`/app/ride` sí; `/app/order/5` y `/order-status/…` no: en el
 * iPhone esas las muestra la web.) Para Driver y Restaurants es lo mismo que en Android.
 */
export function appleAbreRuta(ruta: string): boolean {
  const app = appDeRuta(ruta);
  if (!app) return false;
  const limpia = ruta.replace(/[?#].*$/, '').replace(/\/+$/, '') || '/';
  const conBarra = ruta.replace(/[?#].*$/, '');
  return reglasApple(app).some((r) => cumple(limpia, r) || cumple(conBarra, r));
}

/**
 * El archivo apple-app-site-association (Universal Links de las tres apps). C-SESION-SOBREVIVE-
 * ACTUALIZACION (21 dic 2026): con `webcredentials`, el llavero del iPhone guarda la clave de cada app
 * como de divoox.com: la ofrece al entrar en la app y en la web, y sobrevive a reinstalar.
 */
export function asociacionApple() {
  return {
    webcredentials: {
      apps: ORDEN.map((app) => `${EQUIPO_APPLE}.${datosDe(app).paquete}`),
    },
    applinks: {
      details: ORDEN.map((app) => ({
        appIDs: [`${EQUIPO_APPLE}.${datosDe(app).paquete}`],
        components: reglasApple(app).map((r) =>
          r.exacta !== undefined ? { '/': r.exacta } : { '/': `${r.prefijo}*` },
        ),
      })),
    },
  };
}

/**
 * El archivo assetlinks.json (App Links verificados de las tres apps). C-SESION-SOBREVIVE-
 * ACTUALIZACION (21 dic 2026): `get_login_creds` deja que el Administrador de contraseñas de Google
 * comparta la clave guardada entre divoox.com y la app (la rellena en las dos).
 */
export function asociacionAndroid() {
  return ORDEN.map((app) => ({
    relation: [
      'delegate_permission/common.handle_all_urls',
      'delegate_permission/common.get_login_creds',
    ],
    target: {
      namespace: 'android_app',
      package_name: datosDe(app).paquete,
      sha256_cert_fingerprints: datosDe(app).huellas,
    },
  }));
}

/** Los filtros de Android (app.json → android.intentFilters) de una app. */
export function filtrosAndroid(app: AppEnlace) {
  return [
    {
      action: 'VIEW',
      autoVerify: true,
      category: ['BROWSABLE', 'DEFAULT'],
      data: DOMINIOS_ENLACES.flatMap((host) =>
        datosDe(app).reglas.map((r) =>
          r.exacta !== undefined
            ? { scheme: 'https', host, path: r.exacta }
            : { scheme: 'https', host, pathPrefix: r.prefijo },
        ),
      ),
    },
  ];
}

/** Los dominios asociados de iPhone (ios.associatedDomains) de una app. */
export function dominiosApple(): string[] {
  // C-SESION-SOBREVIVE-ACTUALIZACION: las claves del llavero, como de divoox.com.
  return DOMINIOS_ENLACES.flatMap((d) => [`applinks:${d}`, `webcredentials:${d}`]);
}

/**
 * La ruta interna de expo-router a la que entra la app con un enlace. `/app/order/5` → `/order/5`
 * en el cliente; los seguimientos compartidos se abren dentro de la app en `/pagina?ruta=…`.
 * En Driver y Restaurants todo entra a su pantalla única («/») y la pantalla lee el enlace.
 * Si el enlace no es de esta app (o es el esquema propio), se deja como venía.
 */
export function rutaInternaDeEnlace(app: AppEnlace, enlace: string): string {
  let ruta: string;
  let consulta: string;
  try {
    const u = new URL(enlace, 'https://divoox.com');
    if (!/^https?:$/.test(u.protocol)) return enlace;
    ruta = u.pathname;
    consulta = u.search;
  } catch {
    return enlace;
  }
  if (appDeRuta(ruta) !== app) return enlace;
  if (app === 'cliente') {
    // C-FLEX-COMPRADOR: el número de seguimiento abre la ficha del paquete en la app, no la web.
    const paquete = /^\/(?:es\/)?track\/([A-Za-z0-9-]{5,40})\/?$/.exec(ruta);
    if (!SOLO_VIAJES && paquete) return `/package/${paquete[1]!.toUpperCase()}`;
    if (ruta === '/app' || ruta.startsWith('/app/')) {
      const interna = ruta.slice('/app'.length).replace(/\/+$/, '');
      return `${interna || '/'}${consulta}`;
    }
    return `/pagina?ruta=${encodeURIComponent(ruta + consulta)}`;
  }
  return `/${consulta}`;
}

/** Datos del aviso «Abrir en la app» de la web para una ruta (null si la ruta es solo de la web). */
export function aperturaEnApp(ruta: string) {
  // C-CAMIONES-AVISO-DICE-DONDE: la app instalada puede no traer Camiones; aquí no se ofrece.
  if (cargaDeEnlace(ruta)) return null;
  const app = appDeRuta(ruta);
  if (!app) return null;
  const d = datosDe(app);
  // C-IPHONE-SOLO-VIAJES: el aviso de Safari solo sale si la app de iPhone abre esa ruta.
  return { app, paquete: d.paquete, appStoreId: d.appStoreId, enIphone: appleAbreRuta(ruta) };
}

/** Lo que cada app.config.js pone en su app nativa (archivo generado enlaces-apps.json). */
export function configNativaEnlaces() {
  return Object.fromEntries(
    ORDEN.map((app) => [
      app,
      { associatedDomains: dominiosApple(), intentFilters: filtrosAndroid(app) },
    ]),
  ) as Record<
    AppEnlace,
    { associatedDomains: string[]; intentFilters: ReturnType<typeof filtrosAndroid> }
  >;
}

/**
 * C-ENLACE-MI-EQUIPO (30 nov 2026, orden de Richard por Gerencia): el clic directo que se le manda al
 * Gerente de Zona por WhatsApp. `divoox.com/driver/equipo` (o `/driver/team`) abre Divoox Driver en
 * «Mi equipo»: la app instalada (el enlace es de Driver) o la web; sin sesión, primero pide entrar.
 * C-ANUNCIO-FLOTA-PESADA (9 dic 2026): `divoox.com/driver/camion` (o `/driver/truck`) abre el registro
 * del vehículo con el camión de mudanza ya elegido (el botón «Registrar mi camión» del anuncio).
 */
export function pantallaDeEnlaceDriver(
  enlace: string | null | undefined,
): 'miEquipo' | 'agregarCarga' | null {
  if (!enlace) return null;
  let ruta: string;
  try {
    const u = new URL(enlace, 'https://divoox.com');
    if (!/^https?:$/.test(u.protocol)) return null;
    ruta = u.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
  if (ruta === '/driver/equipo' || ruta === '/driver/team') return 'miEquipo';
  if (ruta === '/driver/camion' || ruta === '/driver/truck') return 'agregarCarga';
  return null;
}

/**
 * C-CAMIONES-AVISO-DICE-DONDE (27 dic 2026) — Venezuela. El enlace del correo de una carga
 * (`divoox.com/carga/<id>`) y el sitio que nombran los avisos (`divoox.com/cargas`): Driver en la web,
 * directo en Camiones. NO son de la app instalada (no están en sus reglas): una Driver sin Camiones se
 * los quedaría y no abriría nada. Ya dentro, la web les pone /driver delante. `null`: no es de cargas.
 */
export function cargaDeEnlace(enlace: string | null | undefined): { cargaId?: string } | null {
  if (!enlace) return null;
  let ruta: string;
  try {
    const u = new URL(enlace, 'https://divoox.com');
    if (!/^https?:$/.test(u.protocol)) return null;
    ruta = u.pathname.replace(/\/+$/, '').replace(/^\/driver(?=\/)/, '');
  } catch {
    return null;
  }
  if (ruta === '/cargas' || ruta === '/carga') return {};
  const id = /^\/carga\/([\w-]{1,64})$/.exec(ruta)?.[1];
  return id ? { cargaId: id } : null;
}

import {
  Activity,
  RadioTower,
  Gauge,
  UserX,
  BellRing,
  Flag,
  BadgePercent,
  Bike,
  BookOpen,
  Building,
  Building2,
  ChartColumn,
  ChartPie,
  Filter,
  ClipboardCheck,
  ClipboardList,
  FileUp,
  FileSignature,
  FlaskConical,
  Gift,
  GalleryHorizontal,
  Globe,
  HandCoins,
  Handshake,
  Hourglass,
  IdCard,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LifeBuoy,
  MessagesSquare,
  Map as IconoMapa,
  MapPin,
  MapPinned,
  Megaphone,
  Navigation,
  Package,
  PiggyBank,
  UserPlus,
  Plug,
  Rocket,
  Route,
  Send,
  Settings,
  SlidersHorizontal,
  Calculator,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Star,
  Store,
  Tag,
  ToggleRight,
  TriangleAlert,
  Trophy,
  Truck,
  Undo2,
  UserCog,
  Users,
  Wallet,
  Warehouse,
  type LucideIcon,
  Banknote,
} from 'lucide-react';
import { createElement } from 'react';
import { type Idioma, conMenu, palabrasComercio } from '@tumbite/compartido';
import type { TEXTOS_PANEL } from '../textos';

/**
 * C-PANEL-ARMAZON: el ícono de cada sección de cualquier panel web. Un ítem de menú sin ícono no
 * existe: la clave que no está aquí cae en el ícono general y la prueba del candado lo delata.
 */
export const ICONOS_MENU = {
  // Comunes
  inicio: LayoutDashboard,
  home: LayoutDashboard,
  settings: Settings,
  flex: Truck,
  app: Smartphone,
  franchise: Building2,
  // Superadmin
  tickets: LifeBuoy,
  // C-CASOS-SOPORTE: lo que piden las gerencias, con su número.
  cases: ClipboardList,
  moderation: Flag,
  orders: ShoppingBag,
  franchises: Building2,
  cities: MapPinned,
  verifications: ShieldCheck,
  cash: HandCoins,
  customers: Users,
  // C-GERENTE-CONTACTO: «Datos para mi equipo» del Gerente de Zona.
  myteam: Users,
  // C-SOCIO-FLOTA: «Mi flota» del Socio de Flota.
  myfleet: Bike,
  restaurants: Store,
  money: Wallet,
  flexfinance: Landmark,
  // C-FLEX-ALTA-POR-EQUIPO: las empresas de Divoox Flex (crear la cuenta de un tercero).
  'flex-businesses': Warehouse,
  // C-CUPON-DIVOOX: los regalos que paga Divoox.
  'gift-codes': Gift,
  // C-SALDO-CONDUCTOR: el saldo de los conductores por ciudad.
  'driver-balance': PiggyBank,
  // C-SALDO-CLIENTE: el Saldo Divoox de los clientes.
  'customer-balance': Wallet,
  // C-AGENTE-DIVOOX: los agentes que pagan en efectivo y venden saldo.
  agents: Handshake,
  // C-RETIRO-PAGO-MOVIL: los retiros que pagan los Gerentes de Zona por pago móvil.
  'mobile-payouts': Banknote,
  // C-REFERIDOS-EQUIPOS: referidos y equipos.
  referrals: UserPlus,
  // C-POSTULACION-GERENTE
  'zone-manager-applications': ClipboardCheck,
  // C-GERENTE-ZONA: los Gerentes de Zona (antes «Equipos de zona»).
  'zone-managers': Route,
  // C-CAMILA-BUZON: el buzón de Camila, la asistente de soporte.
  camila: MessagesSquare,
  // C-REZAGADOS: los recordatorios de registro que manda Camila.
  'signup-reminders': BellRing,
  // C-EN-VIVO-ZONA: el tablero en vivo por zona.
  live: Activity,
  // C-OPERACION-CIUDAD: la flota de una ciudad ahora.
  'city-operations': RadioTower,
  // C-CUENTAS-TRABADAS: los conductores que pueden trabajar y no trabajan.
  'stuck-accounts': UserX,
  approvals: ClipboardCheck,
  rides: Navigation,
  // C-MENU-POR-USO: abre y cierra países y servicios (antes «Moto · Abrir y aprobar»).
  moto: Globe,
  drivers: IdCard,
  zones: IconoMapa,
  waitlist: Hourglass,
  reports: ChartColumn,
  // C-MARKETING-AVISOS: los avisos al celular por grupos.
  marketing: Megaphone,
  // C-RASTRO: el embudo del registro.
  signups: Filter,
  // C-CAMPANA-PANEL: cómo va la campaña.
  campaign: Rocket,
  // C-REGISTRO-TODO-EL-PAIS: la lista de espera por ciudad.
  'city-waitlist': MapPin,
  // C-CIUDADES-MUNICIPIOS: las ciudades con su penetración.
  'cities-catalog': ChartPie,
  team: UserCog,
  pilot: FlaskConical,
  'test-city': Building,
  rewards: Trophy,
  // C-BANNERS: los banners del inicio de la app.
  banners: GalleryHorizontal,
  configuration: SlidersHorizontal,
  // C-GASTOS-ENVIOS: el calculador de lo que se gasta en envíos.
  costs: Calculator,
  // C-CONTRATO-FIRMA: los contratos de zona que el Gerente de Zona firma en línea.
  contracts: FileSignature,
  // C-PALANCAS-GERENTE: qué ve cada gerente en su panel.
  'manager-permissions': ToggleRight,
  'driver-notices': Send,
  // C-PAGINA-ESTADO: la página pública de estado.
  'public-status': Gauge,
  // Restaurante
  restaurant: Store,
  company: Building2,
  menu: BookOpen,
  products: Package,
  earnings: Wallet,
  gifts: Gift,
  reviews: Star,
  ads: Megaphone,
  promotions: BadgePercent,
  fleet: Bike,
  // Divoox Flex
  shipments: Send,
  operativas: Route,
  labels: Tag,
  // C-FLEX-MANIFIESTO: los manifiestos de carga de la empresa.
  manifests: ClipboardList,
  returns: Undo2,
  incidents: TriangleAlert,
  hubs: Warehouse,
  vehicles: Truck,
  profile: Building2,
  packages: Package,
  import: FileUp,
  operations: ChartColumn,
  integrations: Plug,
  wallet: Wallet,
  keys: KeyRound,
  // Franquicia
  territory: MapPinned,
  complaints: LifeBuoy,
} satisfies Record<string, LucideIcon>;

export type ClaveIcono = keyof typeof ICONOS_MENU;

export function iconoDe(clave: string): LucideIcon {
  return new Map<string, LucideIcon>(Object.entries(ICONOS_MENU)).get(clave) ?? LayoutDashboard;
}

/** El ícono de una sección, por su clave (un solo lugar para todos los menús y tarjetas). */
export function IconoDe({
  clave,
  tamano = 20,
  grosor = 1.9,
}: {
  clave: string;
  tamano?: number;
  grosor?: number;
}) {
  return createElement(iconoDe(clave), { size: tamano, strokeWidth: grosor, 'aria-hidden': true });
}

/**
 * C-AVISOS-MENU: lo que espera en esa sección (el número) y el tono del punto que palpita:
 * `trabajo` verde, `urgente` rojo. Sin pendientes, no se dibuja nada.
 */
export type PendienteItem = {
  cantidad: number;
  tono: 'trabajo' | 'urgente';
  /** Cuántas pasaron su límite (por qué el punto está rojo). */
  urgentes?: number;
};
export type ItemMenu = {
  clave: string;
  texto: string;
  a: string;
  activo?: boolean;
  pendiente?: PendienteItem;
};

/** Pone a cada ítem lo que espera en su sección (por su clave). */
/**
 * C-CONTADORES-DE-TAREA (23 nov 2026, Richard): con tareas esperando, tocar el ítem lleva a ESAS
 * tareas ya filtradas (la dirección de la sección más su filtro). Sin tareas, la sección de siempre.
 */
export const filtrosPendientes: Readonly<Record<string, string>> = {
  tickets: '?estado=abierto',
  drivers: '?zona=sin_zona',
};

export function conPendientes(
  grupos: GrupoMenu[],
  menu: ({ clave: string } & PendienteItem)[],
  filtros: Readonly<Record<string, string>> = {},
): GrupoMenu[] {
  if (!menu.length) return grupos;
  const por = new Map(menu.map((m) => [m.clave, m]));
  const filtroDe = new Map(Object.entries(filtros));
  return grupos.map((g) => ({
    ...g,
    items: g.items.map((i) => {
      const m = por.get(i.clave);
      return m && m.cantidad > 0
        ? {
            ...i,
            a: `${i.a}${filtroDe.get(i.clave) ?? ''}`,
            pendiente: { cantidad: m.cantidad, tono: m.tono, urgentes: m.urgentes },
          }
        : i;
    }),
  }));
}
export type GrupoMenu = { titulo: string; items: ItemMenu[] };

type Textos = (typeof TEXTOS_PANEL)['es'];

const TITULOS = {
  es: {
    operacion: 'Operación',
    personas: 'Personas',
    dinero: 'Dinero',
    servicios: 'Servicios',
    territorio: 'Territorio',
    sistema: 'Sistema',
    configuracion: 'Sistema y configuración',
    negocio: 'Mi negocio',
    crecer: 'Ventas y marketing',
    ajustes: 'Ajustes',
    cuenta: 'Mi cuenta',
  },
  en: {
    operacion: 'Operations',
    personas: 'People',
    dinero: 'Money',
    servicios: 'Services',
    territorio: 'Territory',
    sistema: 'System',
    configuracion: 'System and settings',
    negocio: 'My business',
    crecer: 'Sales and marketing',
    ajustes: 'Settings',
    cuenta: 'My account',
  },
};
export const titulosGrupo = (idioma: Idioma) => (idioma === 'en' ? TITULOS.en : TITULOS.es);

/** Activo también en las fichas de detalle (/tickets/<id> deja resaltado «Tickets»). */
const activoEn = (ruta: string, destino: string, esInicio: boolean) =>
  ruta === destino || (!esInicio && ruta.startsWith(`${destino}/`));

function armar(
  orden: [string, string[]][],
  textos: Record<string, string>,
  raiz: string,
  ruta: string,
  oculto: (clave: string) => boolean,
): GrupoMenu[] {
  const mapa = new Map(Object.entries(textos));
  return orden
    .map(([titulo, claves]) => ({
      titulo,
      items: claves
        .filter((clave) => mapa.has(clave) && !oculto(clave))
        .map((clave) => {
          const a = clave === 'inicio' ? raiz : `${raiz}/${clave}`;
          return {
            clave,
            texto: mapa.get(clave) ?? clave,
            a,
            activo: activoEn(ruta, a, clave === 'inicio'),
          };
        }),
    }))
    .filter((g) => g.items.length > 0);
}

const ajustes = (t: Textos, idioma: Idioma, ruta: string): GrupoMenu => ({
  titulo: titulosGrupo(idioma).ajustes,
  items: [
    {
      clave: 'settings',
      texto: t.configuracion,
      a: '/panel/settings',
      activo: ruta === '/panel/settings',
    },
  ],
});

/**
 * Menú del superadmin. C-MENU-POR-USO (25 nov 2026, Richard: «todo lo que se usa del día a día debe
 * estar allí… todo lo que sea configuración, metido en configuración… Verificaciones debería estar
 * abajo de Resumen porque es el botón que uno más usa»). Tres partes, en este orden:
 * 1. OPERACIÓN, lo del día por frecuencia de uso: Resumen y justo debajo Verificaciones.
 * 2. PERSONAS, y después el dinero, los servicios y el marketing.
 * 3. Al final SISTEMA Y CONFIGURACIÓN: lo que se toca cada mes o casi nunca (países y servicios,
 *    ciudades, zonas, franquicias, ajustes, equipo) y «Para aprobar» (la segunda firma del dinero,
 *    con su número solo cuando hay algo esperando).
 */
export const ORDEN_MENU_ADMIN = (g: ReturnType<typeof titulosGrupo>): [string, string[]][] => [
  [
    g.operacion,
    [
      'inicio',
      'verifications',
      // C-CLIENTES-PANEL (1 dic 2026, Richard por Gerencia): con la campaña de clientes corriendo,
      // «Clientes» va justo debajo de Verificaciones.
      'customers',
      // C-COMERCIOS-REVISOR (2 dic 2026, Richard por Gerencia: «los comercios están como abandonados,
      // el botón está muy abajo»): «Comercios» va justo debajo de «Clientes».
      'restaurants',
      // C-CAMPANA-PANEL (1 dic 2026): durante la campaña se mira varias veces al día.
      'campaign',
      // C-OPERACION-CIUDAD (6 dic 2026, Richard por Gerencia, apertura de Guayana): la flota de una
      // ciudad ahora, quién recibe avisos y los pedidos de hoy. Se mira varias veces al día.
      'city-operations',
      // C-CUENTAS-TRABADAS (8 dic 2026, emergencia de Fabián en Guayana): quién puede trabajar y no
      // trabaja. Va junto a la flota de la ciudad: se revisa varias veces al día.
      'stuck-accounts',
      // C-EN-VIVO-ZONA (0.5b-1) y C-PILOTO-TABLERO (P4): cada zona ahora, con su semáforo y su prueba.
      'live',
      'orders',
      'tickets',
      // C-CASOS-SOPORTE (25 dic 2026, Richard): los casos de las gerencias, justo debajo de Tickets.
      'cases',
      'camila',
      'rides',
      'moderation',
      'signup-reminders',
      // C-PAGINA-ESTADO (15 dic 2026, Richard por Gerencia): lo que ve el público en divoox.com/status.
      // Va en Operación: en un incidente se usa varias veces por hora (cada actualización).
      'public-status',
    ],
  ],
  // C-REGISTRO-TODO-EL-PAIS: «Ciudades por abrir» es un dato para decidir dónde abrir, sin número.
  [
    g.personas,
    [
      'drivers',
      // C-AVISOS-GENERALES (13 dic 2026): las novedades para todos los conductores. Va junto a
      // «Conductores»: se usa con cada tren que cambia algo para ellos.
      'driver-notices',
      // C-GERENTE-ZONA: un Gerente de Zona por zona, con su equipo y sus ganancias.
      'zone-managers',
      // C-POSTULACION-GERENTE: quienes se postulan como Gerente de Zona desde la web.
      'zone-manager-applications',
      // C-FLEX-ALTA-POR-EQUIPO (21 dic 2026, importadora de China): las cuentas de empresas de Divoox Flex.
      'flex-businesses',
      'signups',
      // C-CIUDADES-MUNICIPIOS (8 dic 2026): la penetración por ciudad y municipio se mira a diario
      // durante la apertura de Aragua: justo debajo del Embudo de registro.
      'cities-catalog',
      'city-waitlist',
    ],
  ],
  [
    g.dinero,
    [
      'money',
      // C-CARGAR-SALDO-GERENTE (8 dic 2026, Richard): cargar saldo a los Gerentes es tarea del día;
      // sube al principio de Dinero.
      'agents',
      'cash',
      // C-RETIRO-PAGO-MOVIL: lo que los Gerentes pagan por pago móvil (y lo atrasado en rojo).
      'mobile-payouts',
      'driver-balance',
      'customer-balance',
      'referrals',
      'gift-codes',
      'flexfinance',
      'reports',
    ],
  ],
  [g.servicios, ['rewards', 'pilot', 'test-city']],
  [g.crecer, ['marketing', 'banners']],
  // C-HORARIO-EMPLEADO / C-PERMISOS-FINOS: Configuración (horario, límites) y «Equipo interno».
  [
    g.configuracion,
    // C-GASTOS-ENVIOS (2 dic 2026, Richard): «Gastos» junto a la Configuración (se mira, no se toca a diario).
    [
      'configuration',
      'costs',
      // C-CONTRATO-FIRMA: se usa poco (un contrato por zona), junto a la configuración.
      'contracts',
      // C-PALANCAS-GERENTE (12 dic 2026): qué ve cada gerente. Es configuración: se toca al nombrar a
      // alguien o al abrir una ciudad, no a diario. Va junto a los contratos de los Gerentes.
      'manager-permissions',
      'moto',
      'cities',
      'zones',
      'franchises',
      'waitlist',
      'team',
      'approvals',
    ],
  ],
];

export function gruposAdmin(
  t: Textos,
  idioma: Idioma,
  raiz: string,
  ruta: string,
  conCiudadDePruebas: boolean,
): GrupoMenu[] {
  const grupos = armar(
    ORDEN_MENU_ADMIN(titulosGrupo(idioma)),
    t.menuAdmin,
    raiz,
    ruta,
    (clave) => clave === 'test-city' && !conCiudadDePruebas,
  );
  // C-MENU-UNA-CONFIGURACION (25 nov 2026, Gerencia): una sola «Configuración» (la del sistema, dentro de
  // «Sistema y configuración»). Los ajustes de la propia cuenta van al final de ese mismo grupo como
  // «Mi cuenta», sin un grupo «Ajustes» aparte; «Cerrar sesión» queda debajo de todo el menú.
  const miCuenta: ItemMenu = {
    clave: 'settings',
    texto: idioma === 'en' ? 'My account' : 'Mi cuenta',
    a: '/panel/settings',
    activo: ruta === '/panel/settings',
  };
  const ultimo = grupos[grupos.length - 1];
  if (ultimo && ultimo.titulo === titulosGrupo(idioma).configuracion)
    return [...grupos.slice(0, -1), { ...ultimo, items: [...ultimo.items, miCuenta] }];
  return [...grupos, { titulo: titulosGrupo(idioma).configuracion, items: [miCuenta] }];
}

/** Menú del restaurante: el día a día, su negocio, su dinero y lo que le trae más ventas. */
export function gruposRestaurante(
  t: Textos,
  idioma: Idioma,
  ruta: string,
  conFlota: boolean,
  /** C-MERCHANT-PALABRAS: con el tipo, el restaurante ve «Menú» y la tienda «Catálogo» (nunca los dos). */
  tipoComercio?: string,
): GrupoMenu[] {
  const g = titulosGrupo(idioma);
  const w = tipoComercio === undefined ? null : palabrasComercio(tipoComercio, idioma);
  const textos = w ? { ...t.menuRest, restaurant: w.miNegocio, products: w.menu } : t.menuRest;
  return [
    ...armar(
      [
        [g.operacion, ['inicio', 'orders']],
        [g.negocio, ['restaurant', 'company', 'menu', 'products', 'team', 'fleet']],
        [g.dinero, ['earnings']],
        [g.crecer, ['promotions', 'ads', 'gifts', 'reviews']],
      ],
      textos,
      '/panel',
      ruta,
      (clave) =>
        (clave === 'fleet' && !conFlota) ||
        (tipoComercio !== undefined &&
          ((clave === 'menu' && !conMenu(tipoComercio)) ||
            (clave === 'products' && conMenu(tipoComercio)))),
    ),
    ajustes(t, idioma, ruta),
  ];
}

/** Menú de una cuenta sin panel propio (cliente, repartidor): su cuenta y la puerta a Divoox Flex. */
export function gruposCuenta(
  t: Textos,
  idioma: Idioma,
  ruta: string,
  miFranquicia: string | null,
  /** C-TABULADOR-SERVIDOR: la persona es Gerente de Zona hoy. */
  esGerenteZona = false,
  /** C-SOCIO-FLOTA: la persona es Socio de Flota. */
  esSocioFlota = false,
  conTabulador = esGerenteZona,
): GrupoMenu[] {
  const items: ItemMenu[] = [
    { clave: 'inicio', texto: t.menuRest.inicio, a: '/panel', activo: ruta === '/panel' },
  ];
  if (conTabulador)
    items.push({
      clave: 'rides',
      texto: t.tabuladorZona,
      a: '/panel/zone-prices',
      activo: ruta === '/panel/zone-prices',
    });
  if (esGerenteZona)
    items.push({
      clave: 'myteam',
      texto: t.datosEquipo,
      a: '/panel/team-details',
      activo: ruta === '/panel/team-details',
    });
  if (esSocioFlota)
    items.push({
      clave: 'myfleet',
      texto: t.miFlota,
      a: '/panel/fleet',
      activo: ruta === '/panel/fleet',
    });
  if (miFranquicia)
    items.push({ clave: 'franchise', texto: t.miFranquicia, a: miFranquicia, activo: false });
  items.push({ clave: 'flex', texto: t.flex, a: '/panel/business', activo: false });
  return [{ titulo: titulosGrupo(idioma).cuenta, items }, ajustes(t, idioma, ruta)];
}

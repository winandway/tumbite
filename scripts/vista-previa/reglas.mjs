// C-VISTA-PREVIA-RAMA (26 nov 2026) — reglas fijas de las vistas previas por rama.
// Lo usan el guion (vista-previa.mjs) y su prueba (scripts/vista-previa/reglas.test.ts).

/** Cuenta de Cloudflare de Divoox (windoce1). Nunca otra. */
export const CUENTA = '4d9e131f2c18bc10ac4700d689d5556c';
/** Worker conocido de Divoox en esa cuenta: si no aparece, la sesión está en otra cuenta. */
export const WORKER_CONOCIDO = 'tumbite-reloj';
export const SUBDOMINIO = 'windoce1.workers.dev';
export const PREFIJO = 'divoox-preview-';
/** Un solo almacén de archivos para todas las vistas previas (las llaves son al azar; se vacía solo). */
export const ALMACEN = 'divoox-preview-archivos';

/**
 * Bases que una vista previa JAMÁS puede usar, ni crear con su nombre, ni borrar:
 * producción (site-tumbite-db) y el sitio de pruebas compartido (site-tumbite-pruebas-db).
 */
export const BASES_PROHIBIDAS = [
  { nombre: 'site-tumbite-db', id: '6f8a4025-29cb-4624-a382-6c742f41fb52' },
  { nombre: 'site-tumbite-pruebas-db', id: 'b19e69cb-ba02-4d12-a37c-4486275dfc3c' },
];

/** Igual que nombreVistaPrevia de packages/compartido/src/entornos.ts (la prueba exige que coincidan). */
export function nombreVistaPrevia(rama) {
  const limpio = String(rama)
    .toLowerCase()
    .replace(/^refs\/heads\//, '')
    .replace(/^fase-/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  if (!limpio) throw new Error(`La rama «${rama}» no da un nombre de vista previa`);
  return `${PREFIJO}${limpio}`;
}

export function urlVistaPrevia(nombre) {
  return `https://${nombre}.${SUBDOMINIO}`;
}

/**
 * El candado del lado del guion: lanza un error si la base no es una base de vista previa o si es
 * (por nombre o por id) la de producción o la del sitio compartido.
 */
export function validarBaseVistaPrevia({ nombre, id }) {
  if (typeof nombre !== 'string' || !nombre.startsWith(PREFIJO))
    throw new Error(
      `«${nombre}» no es una base de vista previa (tiene que empezar por ${PREFIJO})`,
    );
  for (const p of BASES_PROHIBIDAS)
    if (p.nombre === nombre || (id && p.id === String(id).toLowerCase()))
      throw new Error(
        `PROHIBIDO: «${nombre}» es la base de ${p.nombre}; una vista previa nunca la toca`,
      );
  if (/tumbite-db|tumbite-pruebas|^site-/.test(nombre))
    throw new Error(`PROHIBIDO: «${nombre}» parece una base de un sitio publicado`);
  return true;
}

/**
 * C-BASE-POR-PAIS (9 dic 2026): con la variable de GitHub VISTA_PREVIA_CELDAS=si, cada vista previa abre
 * también la celda de EE. UU.: una segunda base «<nombre>-us», conectada como DB_US, con su propia marca
 * y borrada con la rama. Sin la variable, nada cambia (una sola base). Las celdas: apps/servidor/src/celdas.ts.
 */
// Las mismas celdas que apps/servidor/src/celdas.ts (una prueba lo exige).
export const CELDAS_VISTA_PREVIA = new Map([
  ['US', 'DB_US'],
  ['VE-DCA', 'DB_VE_DISTRITO_CAPITAL'],
  ['VE-ANZ', 'DB_VE_ANZOATEGUI'],
  ['VE-APU', 'DB_VE_APURE'],
  ['VE-ARA', 'DB_VE_ARAGUA'],
  ['VE-BAR', 'DB_VE_BARINAS'],
  ['VE-BOL', 'DB_VE_BOLIVAR'],
  ['VE-CAR', 'DB_VE_CARABOBO'],
  ['VE-COJ', 'DB_VE_COJEDES'],
  ['VE-FAL', 'DB_VE_FALCON'],
  ['VE-GUA', 'DB_VE_GUARICO'],
  ['VE-LAR', 'DB_VE_LARA'],
  ['VE-MER', 'DB_VE_MERIDA'],
  ['VE-MIR', 'DB_VE_MIRANDA'],
  ['VE-MON', 'DB_VE_MONAGAS'],
  ['VE-NES', 'DB_VE_NUEVA_ESPARTA'],
  ['VE-POR', 'DB_VE_PORTUGUESA'],
  ['VE-SUC', 'DB_VE_SUCRE'],
  ['VE-TAC', 'DB_VE_TACHIRA'],
  ['VE-TRU', 'DB_VE_TRUJILLO'],
  ['VE-YAR', 'DB_VE_YARACUY'],
  ['VE-ZUL', 'DB_VE_ZULIA'],
  ['VE-DFE', 'DB_VE_DEPENDENCIAS_FEDERALES'],
  ['VE-LGU', 'DB_VE_LA_GUAIRA'],
  ['VE-DEL', 'DB_VE_DELTA_AMACURO'],
  ['VE-AMA', 'DB_VE_AMAZONAS'],
]);

/** «<nombre>-us», «<nombre>-vemer»: el mismo prefijo que la marca del servidor (celdas.ts). */
export function nombreBaseCelda(nombre, celda) {
  const base = `${nombre}-${String(celda).replace('-', '').toLowerCase()}`;
  validarBaseVistaPrevia({ nombre: base });
  return base;
}

/**
 * C-TERRITORIOS-VE: «si» abre las 26 celdas (EE. UU. y los 25 territorios); una lista («VE-MER,VE-CAR»)
 * abre solo esas, para no crear veintiséis bases por rama cuando basta con dos. Lo que no es una
 * celda conocida se ignora.
 */
export function celdasEncendidas(variable) {
  const v = String(variable ?? '').trim();
  if (v === 'si') return [...CELDAS_VISTA_PREVIA.keys()];
  return v
    .split(',')
    .map((x) => x.trim().toUpperCase())
    .filter((x, i, xs) => CELDAS_VISTA_PREVIA.has(x) && xs.indexOf(x) === i);
}

/** La configuración del worker de la vista previa (wrangler.json). Sin variables de producción. */
export function configWorker({ nombre, idBase, paquete, commit, celdas = {}, encendidas }) {
  validarBaseVistaPrevia({ nombre, id: idBase });
  const extra = Object.entries(celdas).map(([pais, id]) => {
    const binding = CELDAS_VISTA_PREVIA.get(pais);
    if (!binding) throw new Error(`El país ${pais} no tiene celda en las vistas previas`);
    const database_name = nombreBaseCelda(nombre, pais);
    validarBaseVistaPrevia({ nombre: database_name, id });
    return { binding, database_name, database_id: id };
  });
  return {
    name: nombre,
    main: `${paquete}/_worker.js`,
    compatibility_date: '2026-09-01',
    compatibility_flags: ['nodejs_compat'],
    account_id: CUENTA,
    workers_dev: true,
    preview_urls: false,
    assets: { directory: paquete, binding: 'ASSETS', run_worker_first: true },
    d1_databases: [{ binding: 'DB', database_name: nombre, database_id: idBase }, ...extra],
    r2_buckets: [{ binding: 'BUCKET', bucket_name: ALMACEN }],
    observability: { enabled: true },
    vars: {
      SITIO_URL: urlVistaPrevia(nombre),
      VISTA_PREVIA_BASE: nombre,
      VISTA_PREVIA_COMMIT: commit,
      // C-BASE-POR-PAIS: de fábrica, todas las celdas abiertas quedan encendidas. Para ensayar una
      // mudanza (V4), `encendidas` elige cuáles: '' las deja conectadas pero apagadas (todo en la central).
      ...(extra.length
        ? {
            CELDAS_ENCENDIDAS:
              typeof encendidas === 'string'
                ? celdasEncendidas(encendidas)
                    .filter((c) => Object.hasOwn(celdas, c))
                    .join(',')
                : Object.keys(celdas).join(','),
          }
        : {}),
      // Sin envíos reales: los guiones usan números y correos ficticios.
      WHATSAPP_PRESUPUESTO_DIA_USD: '0',
      RETIROS_APAGADOS: '1',
      // Como el sitio de pruebas compartido (y el recorrido local, scripts/recorrido/preparar.mjs): la
      // foto de control se pide siempre, la flota propia está encendida y el alcohol no tiene horario.
      SELFIE_CONTROL_SIEMPRE: '1',
      FLOTA_PROPIA: '1',
      ALCOHOL_SIN_HORARIO: '1',
    },
  };
}

/**
 * Los eventos del aviso de Stripe de cada vista previa: los mismos del aviso PRINCIPAL del servidor
 * (EVENTOS_PRINCIPAL de apps/servidor/src/rutas/stripeAvisos.ts; la prueba exige que coincidan).
 */
export const EVENTOS_STRIPE = [
  'checkout.session.completed',
  'payment_intent.amount_capturable_updated',
  'payment_intent.succeeded',
  'payment_intent.payment_failed',
  'payment_intent.canceled',
  'charge.refunded',
  'charge.dispute.created',
  'charge.dispute.updated',
  'charge.dispute.closed',
  'transfer.created',
  'transfer.reversed',
  'invoice.paid',
  'customer.subscription.deleted',
];

export function urlAvisoStripe(nombre) {
  return `${urlVistaPrevia(nombre)}/datos/stripe/aviso`;
}

/**
 * La siembra de ajustes (`config`) de una vista previa: los interruptores que el sitio de pruebas
 * compartido tiene encendidos desde el panel y que los guiones dan por hechos (promociones, recargas
 * con tarjeta en EE. UU., etc.). Solo se escriben si faltan: lo que una prueba cambie, se queda.
 * Nada de dinero real ni secretos: son ajustes de pruebas (scripts/vista-previa/semilla-config.json).
 */
export function sqlSemillaConfig(semilla) {
  const comillas = (t) => `'${String(t).replace(/'/g, "''")}'`;
  return Object.entries(semilla)
    .map(
      ([clave, valor]) =>
        `INSERT OR IGNORE INTO config (clave, valor) VALUES (${comillas(clave)}, ${comillas(JSON.stringify(valor))});`,
    )
    .join('\n');
}

/**
 * C-STRIPE-AVISOS-PODA (1 dic 2026): Stripe de prueba admite 16 avisos (webhooks) por cuenta y cada
 * vista previa crea el suyo. Al abrir una vista previa y cada día se borran los avisos de vistas
 * previas cuya rama ya no existe o ya está entera en main (`vivas` = nombres de las que siguen
 * abiertas); el de la rama que se abre (`propio`) no, porque se rehace aparte. Si después quedan
 * menos de `margen` lugares libres, `alarma`. Los avisos que no son de vistas previas no se tocan.
 */
export const TOPE_AVISOS_STRIPE = 16;
export const MARGEN_AVISOS_STRIPE = 3;
// La dirección del aviso de una vista previa (prefijo y subdominio fijos de este archivo).
const AVISO_DE_VISTA_PREVIA =
  /^https:\/\/(divoox-preview-[a-z0-9-]+)\.windoce1\.workers\.dev\/datos\/stripe\/aviso$/;

export function nombreDeAviso(url) {
  return AVISO_DE_VISTA_PREVIA.exec(String(url))?.[1] ?? null;
}

/**
 * Un aviso de menos de TRES HORAS de una rama que sigue existiendo no se borra, aunque la rama ya esté
 * entera en main: su vuelta puede estar corriendo (el 1 dic 2026 una poda le borró el aviso a una vista
 * previa recién abierta). Una vuelta dura menos de una hora. Antes eran dos días, y las ramas fusionadas
 * que nadie borra guardaban su aviso: Stripe volvió a 16 de 16 el 3 dic (C-STRIPE-AVISOS-PODA).
 */
export const GRACIA_AVISOS_STRIPE_S = 3 * 3600;

/**
 * C-STRIPE-AVISOS-PODA (3 dic 2026, autorizado por Gerencia): una rama abierta que lleva más de 2
 * horas sin subir nada (24 hasta el 6 dic) suelta su aviso de Stripe de PRUEBA; se rehace solo en su próxima subida
 * (`avisoStripe` lo crea en cada publicación). Los avisos que no son de vistas previas (los de otros
 * proyectos de la misma cuenta) nunca se tocan.
 */
export const QUIETA_S = 2 * 3600;

/**
 * C-VISTAS-PREVIAS-QUIETA-2H (6 dic 2026, Gerencia): bajó de 24 a 2 horas, porque con 13 ramas abiertas
 * a la vez el cupo de 16 se llenaba. Una vuelta de vista previa dura menos de una hora: el aviso de una
 * rama quieta se suelta cuando tiene más de una hora (nunca en plena vuelta), sin esperar las tres horas
 * de gracia de las ramas fusionadas.
 */
export const VUELTA_S = 3600;

/**
 * C-VISTAS-PREVIAS-PODADAS (6 dic 2026, Gerencia): main recibe las ramas REBASADAS (otros códigos de
 * commit, mismos cambios), así que «adelante de main» de GitHub nunca daba 0 para una rama fusionada y
 * su aviso no se soltaba: la poda salía en rojo sin borrar nada y Stripe llegó a 16 de 16. Una rama
 * está entera en main cuando «git cherry main rama» no tiene ninguna línea «+» (cada cambio suyo ya
 * está en main, aunque con otro código).
 */
export function ramaEnteraEnMain(salidaCherry) {
  return !String(salidaCherry)
    .split('\n')
    .some((l) => l.startsWith('+'));
}

/**
 * C-VISTAS-PREVIAS-PODADAS: con 14 de los 16 lugares ocupados (aviso temprano), la poda ya no espera
 * las tres horas de gracia para las ramas enteras en main: suelta sus avisos antes de que una vista
 * previa nueva no pueda abrirse. Con lugar de sobra, la gracia sigue igual.
 */
export const UMBRAL_PODA_APRETADA = TOPE_AVISOS_STRIPE - 2;

export function planPodaAvisos(
  avisos,
  {
    vivas,
    existentes = null,
    quietas = [],
    propio = null,
    tope = TOPE_AVISOS_STRIPE,
    margen = MARGEN_AVISOS_STRIPE,
    ahora = Math.floor(Date.now() / 1000),
  },
) {
  const abiertas = new Set(vivas);
  // C-STRIPE-AVISOS-PODA (2 dic 2026): la gracia de dos días protege a una vista previa recién abierta
  // de una rama que SIGUE existiendo (aunque ya esté entera en main). Si la rama ya se borró, su aviso
  // se va enseguida: las ramas se fusionan y se borran en horas, y con la gracia para todas Stripe
  // llegó a 16 de 16 sin que la poda borrara ninguno.
  const siguen = existentes ? new Set(existentes) : null;
  const sinSubir = new Set(quietas);
  const apretado = avisos.length >= tope - 2;
  const borrar = avisos
    .filter((a) => {
      const nombre = nombreDeAviso(a.url);
      if (nombre === null || nombre === propio) return false;
      // C-STRIPE-AVISO-EN-VUELTA (16 dic 2026): una vista previa abierta hace menos de una vuelta
      // sigue probando, aunque su rama ya haya entrado a main o se haya borrado, o Stripe esté
      // apretado. Borrar su aviso la tumbaba en el paso de Stripe («el aviso real deja el pedido
      // pagado»). Su aviso se suelta en la próxima poda.
      if (Number(a.created ?? 0) > ahora - VUELTA_S) return false;
      const reciente = Number(a.created ?? 0) > ahora - GRACIA_AVISOS_STRIPE_S;
      // Abierta: solo si lleva más de 2 horas sin subir nada (su aviso se rehace al volver a subir).
      if (abiertas.has(nombre))
        return sinSubir.has(nombre) && Number(a.created ?? 0) < ahora - VUELTA_S;
      return apretado || !reciente || (siguen !== null && !siguen.has(nombre));
    })
    .map((a) => a.id);
  // C-STRIPE-AVISOS-POR-ANTIGUEDAD (6 dic 2026): si aun así faltan lugares (muchas ramas vivas a la vez
  // y avisos de otros servicios que nunca se tocan), se sueltan los avisos de vistas previas más viejos,
  // de uno en uno, hasta dejar el margen. Nunca el propio ni uno de menos de tres horas: el aviso se
  // rehace en la próxima subida de su rama.
  const yaSale = new Set(borrar);
  const sueltos = avisos
    .filter((a) => {
      const nombre = nombreDeAviso(a.url);
      if (nombre === null || nombre === propio || yaSale.has(a.id)) return false;
      return Number(a.created ?? 0) <= ahora - GRACIA_AVISOS_STRIPE_S;
    })
    .sort((x, y) => Number(x.created ?? 0) - Number(y.created ?? 0));
  for (const a of sueltos) {
    if (tope - (avisos.length - borrar.length) >= margen) break;
    borrar.push(a.id);
  }
  const libres = tope - (avisos.length - borrar.length);
  return { borrar, libres, alarma: libres < margen };
}

/**
 * C-STRIPE-AVISO-YA-BORRADO (16 dic 2026, sesión DevEx): varias vistas previas se abren a la vez y
 * todas podan los avisos viejos. Si otra borró uno un instante antes, Stripe contesta «No such webhook
 * endpoint» (404, resource_missing) y la vista previa entera caía sin haber probado nada. Borrar lo que
 * ya no existe es lo que se quería: cuenta como hecho. Pura: la prueba la recorre.
 */
export function avisoYaBorrado(estado, codigo) {
  return estado === 404 || codigo === 'resource_missing';
}

/**
 * C-VISTAS-PREVIAS-CERRADAS (22 dic 2026, Gerencia): la cuenta de Cloudflare admite 500 Workers y cada
 * rama abre el suyo (divoox-preview-<rama>). vista-previa-cerrar solo corre cuando alguien BORRA la
 * rama, y los trenes fusionan sin borrar: el 22 dic había 500 de 500 (477 vistas previas, 403 de ramas
 * ya enteras en main) y ninguna vista previa nueva podía abrir. La poda (cada 3 horas y en cada subida
 * a main) cierra el Worker y las bases de toda vista previa cuya rama ya no existe o ya está entera en
 * main. Nunca un Worker que no empiece por divoox-preview-.
 */
export const TOPE_WORKERS = 500;
/** Con menos lugares libres que esto, la poda queda en ROJO (la alarma). */
export const MARGEN_WORKERS = 50;
/** Cierres por vuelta de la poda: cada uno tarda unos segundos; lo que sobre va en la vuelta siguiente. */
export const CIERRES_POR_VUELTA = 40;

/**
 * Qué Workers de vista previa se cierran. Rama borrada: se cierra ya. Rama entera en main: solo si el
 * Worker lleva más de QUIETA_S sin publicarse (una rama recién creada todavía no tiene cambios propios).
 * Rama abierta, fecha desconocida o un Worker que no es de vista previa: nunca. Los más viejos primero.
 */
export function planCierreVistas(
  workers,
  {
    vivas,
    existentes,
    ahora = Date.now(),
    tope = TOPE_WORKERS,
    margen = MARGEN_WORKERS,
    maximo = CIERRES_POR_VUELTA,
  },
) {
  const abiertas = new Set(vivas);
  const conRama = new Set(existentes);
  const fecha = (w) => Date.parse(w.modified_on ?? '');
  const candidatas = workers
    .filter((w) => typeof w.id === 'string' && w.id.startsWith(PREFIJO) && w.id !== ALMACEN)
    .filter((w) => {
      if (abiertas.has(w.id)) return false;
      if (!conRama.has(w.id)) return true;
      return fecha(w) < ahora - QUIETA_S * 1000;
    })
    .sort((a, b) => (fecha(a) || 0) - (fecha(b) || 0));
  const cerrar = candidatas.slice(0, maximo).map((w) => w.id);
  const libres = tope - workers.length + cerrar.length;
  return { cerrar, pendientes: candidatas.length - cerrar.length, libres, alarma: libres < margen };
}

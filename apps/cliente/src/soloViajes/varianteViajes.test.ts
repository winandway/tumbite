import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { paginaDeViaje, rutaDeViajes } from './rutas';
import { entornoDeVariante, varianteDe } from '../../../../scripts/tiendas/variante.mjs';
import {
  LISTA_REVISADAS,
  faltasDelPaqueteViajes,
  puedeIrAApple,
  revisarIpaAntesDeEnviar,
} from '../../../../scripts/tiendas/revisar-paquete-viajes.mjs';
import { literales } from '../../../../scripts/tiendas/literalesAjenos.mjs';
import { textosRegalo } from '@tumbite/compartido';

// Recorre todo el código de la app: dos segundos en la Mac, hasta veinticinco en la nube con cobertura.
vi.setConfig({ testTimeout: 120_000 });

/**
 * C-IPHONE-SOLO-VIAJES (11 dic 2026, Richard por Gerencia; condiciones del auditor de tiendas) —
 * todos los países. La compilación de iPhone de la app de clientes es la variante «viajes»: solo Moto
 * y Carro. Comida, tiendas, Plus, tarjetas de regalo, referidos y envíos NO viajan dentro del paquete,
 * ningún enlace ni aviso los abre, y nada se decide por aparato, tienda ni cuenta: la variante se
 * elige al compilar. Aquí se revisa el código; el paquete ya armado lo revisa
 * `scripts/tiendas/revisar-paquete-viajes.mjs` con las mismas marcas.
 */
const SRC = resolve(__dirname, '..');
const CLIENTE = resolve(SRC, '..');
const REPO = resolve(CLIENTE, '..', '..');
const viajes = createRequire(import.meta.url)('../../variante-viajes.cjs') as {
  MARCAS_PROHIBIDAS: string[];
  MARCA_OBLIGATORIA: string;
  PERMISOS_VIAJES: Record<string, string>;
  RAIZ_RUTAS_VIAJES: string;
  COMPLEMENTOS_FUERA: string[];
  aplicarVarianteViajes: (c: Record<string, unknown>, env: Record<string, string>) => any;
  exigirVarianteDeIphone: (env: Record<string, string>, argv?: string[]) => void;
  armaParaIphone: (env: Record<string, string>, argv: string[]) => boolean;
};
const poda = createRequire(import.meta.url)('../../../../plugins/poda-variante.cjs') as {
  analizar: (plataforma: string) => { vivos: Map<string, Set<string>> };
  leer: (codigo: string) => unknown;
  plegar: (programa: unknown) => void;
  podar: (programa: unknown, nombres: Set<string>) => void;
};
const leer = (f: string) => readFileSync(f, 'utf8');
/** El código sin comentarios: un comentario no viaja en el paquete. */
const codigo = (f: string) =>
  leer(f)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
const rel = (f: string) => relative(SRC, f);

/** Los archivos de código de una carpeta (sin pruebas ni la versión web). */
function archivos(dir: string): string[] {
  const l: string[] = [];
  for (const n of readdirSync(dir)) {
    const f = join(dir, n);
    if (statSync(f).isDirectory()) l.push(...archivos(f));
    else if (/\.tsx?$/.test(n) && !/\.(test|web)\.tsx?$/.test(n) && !n.endsWith('.d.ts')) l.push(f);
  }
  return l;
}

/** A qué archivo del proyecto apunta un `import` relativo, como lo resuelve el iPhone. */
function resolver(desde: string, spec: string): string | null {
  if (!spec.startsWith('.')) return null;
  const base = resolve(dirname(desde), spec);
  for (const e of ['', '.ios.tsx', '.native.tsx', '.tsx', '.ts', '/index.tsx', '/index.ts']) {
    const f = base + e;
    if (existsSync(f) && statSync(f).isFile()) return /\.tsx?$/.test(f) ? f : null;
  }
  return null;
}

/**
 * Lo que la compilación carga de verdad con un `require` condicional a la variable de compilación:
 * en la variante «viajes» el empaquetador descarta esa rama (lo comprueba el revisor del paquete con
 * la marca «carga-y-mudanzas»), así que sus dependencias no se siguen.
 */
const CARGA_CONDICIONAL = new Set(['viajes/cargaOpcional.ts', 'viajes/motocarroOpcional.ts']);
/** Divoox One lo importa la pantalla de pedir detrás de `SOLO_VIAJES`: la poda lo quita. */
const LO_QUITA_LA_PODA = /^one\//;

/** Todo lo que la variante «viajes» arrastra desde sus rutas. */
function cierreDeViajes(): string[] {
  const visto = new Set<string>();
  const cola = archivos(join(SRC, 'app-viajes'));
  while (cola.length) {
    const f = cola.pop() as string;
    if (visto.has(f)) continue;
    visto.add(f);
    if (CARGA_CONDICIONAL.has(rel(f))) continue;
    for (const m of leer(f).matchAll(
      /(?:from\s+|import\s+|import\s*\(\s*|require\(\s*)['"]([^'"]+)['"]/g,
    )) {
      const r = resolver(f, m[1] ?? '');
      if (r && !LO_QUITA_LA_PODA.test(rel(r))) cola.push(r);
    }
  }
  return [...visto].sort();
}
const CIERRE = cierreDeViajes();
const CIERRE_REL = CIERRE.map(rel);

/** Los módulos que la variante «viajes» no puede cargar: pantallas y piezas de lo que no lleva. */
const PROHIBIDOS: [RegExp, string][] = [
  [
    /^app\/(?!ride\.tsx$|fixed-rides?\.tsx$|trusted-drivers\.tsx$|wallet\.tsx$|sign-in\.tsx$)/,
    'una pantalla de la variante completa',
  ],
  [/^Inicio\.tsx$/, 'la portada con restaurantes'],
  [
    /^(carrito|carritoGuardado|pedirOtraVez|pedidoAlRecibir)\.tsx?$/,
    'el carrito y los pedidos de comida',
  ],
  [/^(PagoComida|PagoDividido)\.tsx$/, 'el pago de comida'],
  [/^RastrearPaquete\.tsx$/, 'los envíos'],
  [/^tiendas\//, 'las tiendas'],
  [
    /^comida\/(?!piezas\.tsx$|recursos\.ts$)/,
    'comida (solo se comparten las piezas de diseño y tres íconos)',
  ],
  [
    /^inicio\/(?!HojaAbajo\.tsx$|RepetirUltimoViaje\.tsx$|useAvisos\.ts$|useServicios\.ts$)/,
    'la portada completa',
  ],
  [/^viajes\/CargaYMudanzas\.tsx$/, 'carga y mudanzas'],
  [/^AbrirAvisos\.tsx$/, 'los avisos que abren pedidos y paquetes'],
];

describe('C-IPHONE-SOLO-VIAJES: lo que viaja en el paquete', () => {
  it('las rutas de la variante son solo las de viajes, la cuenta y el Wallet', () => {
    expect(
      archivos(join(SRC, 'app-viajes'))
        .map((f) => relative(join(SRC, 'app-viajes'), f))
        .sort(),
    ).toEqual(
      [
        '+native-intent.tsx',
        '+not-found.tsx',
        '_layout.tsx',
        'account.tsx',
        'fixed-ride.tsx',
        'fixed-rides.tsx',
        'index.tsx',
        'notifications.tsx',
        'pagina.tsx',
        'ride.tsx',
        'rides.tsx',
        'sign-in.tsx',
        'trusted-drivers.tsx',
        'wallet.tsx',
      ].sort(),
    );
    expect(viajes.RAIZ_RUTAS_VIAJES).toBe('src/app-viajes');
  });

  it('exige una revisión nueva: las compilaciones que llevaban Divoox One no valen', () => {
    expect(LISTA_REVISADAS.endsWith('/ios-cliente-solo-viajes-v3')).toBe(true);
  });

  it('Divoox One no viaja en el iPhone: ni su pantalla, ni su botón, ni el dictado (30 dic 2026)', () => {
    // Manda lo que la persona escribe a una IA externa; Android y la web lo conservan.
    expect(existsSync(join(SRC, 'app-viajes', 'one.tsx'))).toBe(false);
    expect(existsSync(join(SRC, 'app', 'one.tsx'))).toBe(true);
    const viajan = [...poda.analizar('ios').vivos.keys()].map((f) => relative(REPO, f));
    expect(viajan.filter((f) => f.includes('/one/') || f.endsWith('/divooxOne.ts'))).toEqual([]);
    expect(rutaDeViajes('/one?servicio=carro')).toBe('/');
    for (const m of ['one-entrada', 'one-pantalla'])
      expect(faltasDelPaqueteViajes([Buffer.from(`portada-viajes ${m}`)])).toEqual([
        `viaja «${m}»`,
      ]);
  });

  it('desde esas rutas no se carga ningún módulo de comida, tiendas, Plus, regalos, referidos ni envíos', () => {
    const cargados = CIERRE_REL.flatMap((f) =>
      PROHIBIDOS.filter(([patron]) => patron.test(f)).map(([, que]) => `${f} (${que})`),
    );
    expect(cargados).toEqual([]);
    // La revisión vale: el cierre es grande y llega hasta el formulario de viaje.
    expect(CIERRE_REL.length).toBeGreaterThan(60);
    expect(CIERRE_REL).toContain('viajes/PedirMoto.tsx');
  });

  it('la variante completa sí los carga: la lista de prohibidos no está vacía de sentido', () => {
    for (const f of [
      'Inicio.tsx',
      'carrito.tsx',
      'app/cart.tsx',
      'app/plus.tsx',
      'app/gift-cards.tsx',
      'app/invite.tsx',
      'app/packages.tsx',
      'app/stores.tsx',
      'viajes/CargaYMudanzas.tsx',
    ])
      expect(
        PROHIBIDOS.some(([patron]) => patron.test(f)),
        f,
      ).toBe(true);
  });

  it('cada marca prohibida existe en la variante completa y en ningún archivo que la variante «viajes» carga', () => {
    const completa = archivos(SRC).filter((f) => !CIERRE.includes(f));
    const compartido = [
      ...archivos(join(REPO, 'packages', 'movil', 'src')),
      ...archivos(join(REPO, 'packages', 'compartido', 'src')),
    ];
    for (const marca of viajes.MARCAS_PROHIBIDAS) {
      expect(
        completa.some((f) => leer(f).includes(marca)),
        `«${marca}» no existe`,
      ).toBe(true);
      const dentro = [
        ...CIERRE.filter((f) => !CARGA_CONDICIONAL.has(rel(f))),
        ...compartido,
      ].filter((f) => codigo(f).includes(marca));
      expect(
        dentro.map((f) => relative(REPO, f)),
        `«${marca}» viajaría`,
      ).toEqual([]);
    }
    expect(leer(join(SRC, 'soloViajes', 'InicioViajes.tsx'))).toContain(
      `testID="${viajes.MARCA_OBLIGATORIA}"`,
    );
  });

  it('el revisor del paquete rechaza uno con comida, uno sin la portada de viajes, y acepta el limpio', () => {
    const b = (t: string) => Buffer.from(t, 'utf8');
    expect(faltasDelPaqueteViajes([b('…portada-viajes…')])).toEqual([]);
    expect(faltasDelPaqueteViajes([b('…portada-viajes…lista-restaurantes…')])).toEqual([
      'viaja «lista-restaurantes»',
    ]);
    expect(faltasDelPaqueteViajes([b('…portada-viajes…'), b('…ir-divoox-plus…')])).toEqual([
      'viaja «ir-divoox-plus»',
    ]);
    expect(faltasDelPaqueteViajes([b('nada')])).toEqual(['falta «portada-viajes»']);
  });
});

describe('C-IPHONE-SOLO-VIAJES: ningún enlace, aviso ni página abre comida', () => {
  const AJENAS =
    /['"`]\/(restaurants|restaurant\/|stores|store\/|cart|order\/|orders|search|favorites|group\/|gift-cards|plus|invite|packages|business)\b/;

  it('lo que la variante carga no navega a pantallas que no lleva (salvo dos pasos que no se alcanzan)', () => {
    const conEnlace = CIERRE.filter(
      (f) => !CARGA_CONDICIONAL.has(rel(f)) && AJENAS.test(leer(f)),
    ).map(rel);
    // El Wallet enlaza las tarjetas de regalo solo si están encendidas, y la variante ni lo pregunta;
    // el formulario de viaje enlaza empresas y paquetes solo dentro de Envíos, y la variante no deja
    // pedir Envíos. Si aparece otro archivo aquí, hay un enlace nuevo que revisar.
    expect(conEnlace.sort()).toEqual(['app/wallet.tsx', 'viajes/PedirMoto.tsx']);
    expect(leer(join(SRC, 'app', 'wallet.tsx'))).toMatch(/SOLO_VIAJES\s*\?\s*\{ activas: false \}/);
    const viaje = leer(join(SRC, 'app', 'ride.tsx'));
    expect(viaje).toMatch(
      /const servicio = SOLO_VIAJES\s*\?\s*pedido === 'carro'\s*\?\s*'carro'\s*:\s*'moto'/,
    );
    const formulario = leer(join(SRC, 'viajes', 'PedirMoto.tsx'));
    for (const m of formulario.matchAll(/router\.push\('\/(business|packages)'\)/g)) {
      const antes = formulario.slice(Math.max(0, (m.index ?? 0) - 900), m.index);
      expect(antes).toMatch(/esEnvios/);
    }
    // `esEnvios` no se puede dar en la variante: la poda borra esos botones del paquete.
    expect(formulario).toContain("const esEnvios = !SOLO_VIAJES && servicio === 'envios';");
    for (const ruta of ['/business', '/packages', '/gift-cards'])
      expect(literales().propios.has(ruta), ruta).toBe(false);
  });

  it('una dirección que la variante no tiene lleva al inicio', () => {
    expect(leer(join(SRC, 'app-viajes', '+not-found.tsx'))).toContain('<Redirect href="/" />');
  });

  it('el enlace con que se abre la app entra a su pantalla solo si es de viajes', () => {
    expect(rutaDeViajes('/')).toBe('/');
    expect(rutaDeViajes('/ride?servicio=carro')).toBe('/ride?servicio=carro');
    expect(rutaDeViajes('/rides')).toBe('/rides');
    expect(rutaDeViajes('/account/')).toBe('/account/');
    for (const ajena of [
      '/order/abc12345',
      '/restaurant/abc',
      '/restaurants',
      '/stores?servicio=mercado',
      '/cart',
      '/packages',
      '/gift-cards',
      '/plus',
      '/invite',
      '/business',
      '/search',
      '/orders',
      '/service/comida',
    ])
      expect(rutaDeViajes(ajena), ajena).toBe('/');
    expect(rutaDeViajes(`/pagina?ruta=${encodeURIComponent('/ride/abc12345')}`)).toContain(
      '/pagina?ruta=',
    );
    expect(rutaDeViajes(`/pagina?ruta=${encodeURIComponent('/order-status/abc12345')}`)).toBe('/');
    expect(rutaDeViajes(`/pagina?ruta=${encodeURIComponent('/track/abc12345')}`)).toBe('/');
    expect(leer(join(SRC, 'app-viajes', '+native-intent.tsx'))).toContain(
      "rutaDeViajes(rutaInternaDeEnlace('cliente', path))",
    );
  });

  it('dentro de la app solo se ve la página de seguimiento de un viaje', () => {
    expect(paginaDeViaje('/ride/abc12345')).toBe(true);
    expect(paginaDeViaje('/driver-trip/abc12345?x=1')).toBe(true);
    for (const otra of [
      '/order-status/abc12345',
      '/track/abc12345',
      '/deliver/abc12345',
      '/restaurants',
      '',
      undefined,
      null,
    ])
      expect(paginaDeViaje(otra)).toBe(false);
    expect(leer(join(SRC, 'app-viajes', 'pagina.tsx'))).toContain('!paginaDeViaje(ruta)');
  });

  it('al tocar un aviso solo se abre un viaje en moto o en carro', () => {
    const f = leer(join(SRC, 'soloViajes', 'AbrirAvisosViajes.tsx'));
    expect(f).toContain("viaje.params.servicio === 'moto' || viaje.params.servicio === 'carro'");
    expect(f).not.toMatch(/pedidoId|flex_paquete/);
  });
});

describe('C-IPHONE-SOLO-VIAJES: la variante se elige al compilar, nunca por aparato ni por cuenta', () => {
  it('ni la variante ni sus pantallas preguntan por el aparato', () => {
    const propios = [
      join(SRC, 'variante.ts'),
      ...archivos(join(SRC, 'soloViajes')),
      ...archivos(join(SRC, 'app-viajes')),
    ];
    for (const f of propios)
      expect(leer(f), rel(f)).not.toMatch(/Platform\.OS|Platform\.select|esRevisor|revisor/i);
    const v = leer(join(SRC, 'variante.ts'));
    expect(v).toContain("process.env.EXPO_PUBLIC_DIVOOX_VARIANTE === 'viajes'");
    expect(v).toContain("SOLO_VIAJES ? ['moto', 'carro'] : null");
  });

  it('la app declara al servidor lo que pinta en el catálogo y en la campana', () => {
    expect(leer(join(SRC, 'inicio', 'useServicios.ts'))).toContain(
      'conLoQuePinta(`/datos/servicios${q}`)',
    );
    expect(leer(join(SRC, 'inicio', 'useAvisos.ts'))).toContain('conLoQuePinta(');
  });

  it('el iPhone de la app de clientes se compila siempre en la variante «viajes»; lo demás, en la completa', () => {
    expect(varianteDe('cliente', 'ios')).toBe('viajes');
    expect(entornoDeVariante('cliente', 'ios')).toEqual({ EXPO_PUBLIC_DIVOOX_VARIANTE: 'viajes' });
    for (const [app, plataforma] of [
      ['cliente', 'android'],
      ['repartidor', 'ios'],
      ['restaurante', 'ios'],
      ['repartidor', 'android'],
    ])
      expect(entornoDeVariante(app, plataforma)).toEqual({});
    for (const guion of ['compilar.mjs', 'compilar-ios.mjs'])
      expect(leer(join(REPO, 'scripts', 'tiendas', guion)), guion).toContain(
        'entornoDeVariante(app, ',
      );
    expect(leer(join(REPO, 'scripts', 'tiendas', 'simulador-ios.sh'))).toContain(
      'EXPO_PUBLIC_DIVOOX_VARIANTE',
    );
  });

  it('una compilación de iPhone sin la variante se para; la de Android no', () => {
    expect(() => viajes.exigirVarianteDeIphone({ EAS_BUILD_PLATFORM: 'ios' })).toThrow(
      /C-IPHONE-SOLO-VIAJES/,
    );
    expect(() =>
      viajes.exigirVarianteDeIphone({
        EAS_BUILD_PLATFORM: 'ios',
        EXPO_PUBLIC_DIVOOX_VARIANTE: 'viajes',
      }),
    ).not.toThrow();
    expect(() => viajes.exigirVarianteDeIphone({ EAS_BUILD_PLATFORM: 'android' })).not.toThrow();
    expect(leer(join(CLIENTE, 'app.config.js'))).toMatch(
      /exigirVarianteDeIphone\(\);\s*const config = aplicarVarianteViajes\(completa\);/,
    );
  });

  it('la configuración de la variante cambia las rutas y los textos de permisos; la completa no se toca', () => {
    const base = JSON.parse(leer(join(CLIENTE, 'app.json'))).expo as Record<string, unknown>;
    expect(viajes.aplicarVarianteViajes(base, {})).toBe(base);
    const c = viajes.aplicarVarianteViajes(base, { EXPO_PUBLIC_DIVOOX_VARIANTE: 'viajes' });
    expect(c.extra.router.root).toBe('src/app-viajes');
    const permiso = (nombre: string, llave: string) => {
      const p = c.plugins.find((x: unknown) => Array.isArray(x) && x[0] === nombre) as [
        string,
        Record<string, unknown>,
      ];
      return String(new Map(Object.entries(p[1])).get(llave));
    };
    const textos: string[] = [
      c.ios.infoPlist.NSLocationWhenInUseUsageDescription,
      permiso('expo-location', 'locationWhenInUsePermission'),
      permiso('expo-image-picker', 'photosPermission'),
      permiso('expo-image-picker', 'cameraPermission'),
      leer(join(CLIENTE, 'idiomas', 'es-viajes.json')),
    ];
    expect(c.locales.es).toBe('./idiomas/es-viajes.json');
    for (const t of textos)
      expect(t).not.toMatch(
        /restaurant|courier|order|package|deliver|pedido|entreg|paquete|repartidor/i,
      );
    expect(textos.join(' ')).toMatch(/pickup/);
  });

  it('la declaración de privacidad dice todo lo que la app guarda: también el chat, las reseñas y los fallos', () => {
    const { ios } = JSON.parse(leer(join(CLIENTE, 'app.json'))).expo;
    const tipos = ios.privacyManifests.NSPrivacyCollectedDataTypes.map(
      (d: Record<string, string>) =>
        String(d.NSPrivacyCollectedDataType).replace('NSPrivacyCollectedDataType', ''),
    );
    expect(ios.privacyManifests.NSPrivacyTracking).toBe(false);
    expect(tipos.sort()).toEqual([
      'CrashData',
      'CustomerSupport',
      'DeviceID',
      'EmailAddress',
      'EmailsOrTextMessages',
      'Name',
      'OtherUserContent',
      'PhoneNumber',
      'PhotosorVideos',
      'PhysicalAddress',
      'PreciseLocation',
      'PurchaseHistory',
      'UserID',
    ]);
  });

  it('los permisos dicen todo su uso y no prometen esconder el número (auditor, 30 dic 2026)', () => {
    const es = JSON.parse(leer(join(CLIENTE, 'idiomas', 'es-viajes.json'))).ios;
    const { ubicacion, microfono } = viajes.PERMISOS_VIAJES;
    expect(ubicacion).toMatch(/ride credit or Divoox balance/);
    expect(ubicacion).toMatch(/emergency button/);
    expect(es.NSLocationWhenInUseUsageDescription).toMatch(/crédito de viaje o saldo Divoox/);
    expect(es.NSLocationWhenInUseUsageDescription).toMatch(/botón de emergencia/);
    expect(`${microfono} ${es.NSMicrophoneUsageDescription}`).not.toMatch(/number|número/i);
  });

  it('no viaja nada que se encienda desde el servidor sin compilar ni la fecha de nacimiento (auditor, 30 dic 2026)', () => {
    const { vivos } = poda.analizar('ios');
    const usado = [...vivos].filter(([, n]) => n.size).map(([f]) => f);
    const hay = (nombre: string) => usado.some((f) => f.endsWith(nombre));
    expect(hay('packages/movil/src/Acceso.tsx')).toBe(true);
    for (const f of ['VerVideo.tsx', 'CampoFecha.tsx'])
      expect(hay(`packages/movil/src/${f}`), f).toBe(false);
    // Los textos de esas piezas tampoco viajan: ni la pista de la app de pruebas, ni los pedidos al
    // borrar la cuenta, ni los botones de WhatsApp que salían si el servidor daba un número.
    const ajenos = literales().ajenos as string[];
    for (const x of ['Birthday (optional)', 'Support on WhatsApp', 'Contact support on WhatsApp'])
      expect(ajenos, x).toContain(x);
    for (const x of [
      'tap «Add balance»',
      'I’d like to add to my Divoox Balance',
      'This is the TEST app',
      'Test price (test site)',
      'We sent your receipt on WhatsApp',
      'Send to my WhatsApp',
      'Get it on WhatsApp',
      'Your treated first ride is waiting',
      'Test accounts only work',
      'Amounts of past orders',
      'Los importes de pedidos ya hechos',
    ])
      expect(
        ajenos.some((a) => a.includes(x)),
        x,
      ).toBe(true);
    for (const x of ['Amounts of past rides', 'Los importes de viajes ya hechos'])
      expect(
        ajenos.some((a) => a.includes(x)),
        x,
      ).toBe(false);
  });

  it('después de la poda ningún archivo dibuja los botones que encendía el servidor, uno por uno', () => {
    const requerir = createRequire(import.meta.url);
    const { default: recorrer } = requerir('@babel/traverse');
    const { vivos } = poda.analizar('ios');
    /** Lo que el archivo, ya podado, lee o llama (`x.algo`) y sus textos sueltos. */
    const usa = (archivo: string) => {
      const [f, nombres] = [...vivos].find(([x]) => x.endsWith(archivo))!;
      const ast = poda.leer(leer(f));
      const usos = new Set<string>();
      recorrer(ast, {
        Program(p: unknown) {
          poda.plegar(p);
          poda.podar(p, nombres);
          (p as { traverse: (v: object) => void }).traverse({
            MemberExpression: (c: { node: { property: { name?: string } } }) =>
              void usos.add(c.node.property.name ?? ''),
            StringLiteral: (c: { node: { value: string } }) => void usos.add(c.node.value),
          });
          (p as { stop: () => void }).stop();
        },
      });
      return usos;
    };
    for (const [archivo, sigue, fuera] of [
      ['packages/movil/src/soporte.ts', 'https://wa.me/', ['/datos/publico']],
      ['cliente/src/viajes/MetodoPago.tsx', 'pago-como-pagar', ['pago-saldo-recargar', 'recargar']],
      ['packages/movil/src/BorrarCuenta.tsx', 'configuracion', ['soporteWhatsapp']],
      ['packages/movil/src/PuertaTelefono.tsx', 'correo', ['abrirWhatsapp']],
      [
        'cliente/src/viajes/ReciboEntrega.tsx',
        'recibo-pdf',
        ['recibo-por-whatsapp', 'recibo-enviar-whatsapp'],
      ],
      [
        'cliente/src/viajes/PedirMoto.tsx',
        'moto-precio',
        ['precioPrueba', 'primera-carrera-espera'],
      ],
    ] as const) {
      const usos = usa(archivo);
      expect(usos.has(sigue), `${archivo}: ${sigue}`).toBe(true);
      for (const x of fuera) expect(usos.has(x), `${archivo}: ${x}`).toBe(false);
    }
  });

  it('ningún permiso de la variante habla de otro servicio, en ningún complemento, y el dictado no va', () => {
    const base = JSON.parse(leer(join(CLIENTE, 'app.json'))).expo as Record<string, unknown>;
    const c = viajes.aplicarVarianteViajes(base, { EXPO_PUBLIC_DIVOOX_VARIANTE: 'viajes' });
    const nombres = c.plugins.map((p: unknown) => (Array.isArray(p) ? p[0] : p));
    for (const fuera of viajes.COMPLEMENTOS_FUERA) expect(nombres).not.toContain(fuera);
    const permisos = c.plugins
      .filter((p: unknown) => Array.isArray(p))
      .flatMap((p: [string, Record<string, unknown>]) =>
        Object.entries(p[1] ?? {}).filter(([k, v]) => /Permission$/.test(k) && v),
      )
      .map(([, v]: [string, unknown]) => String(v));
    expect(permisos.length).toBeGreaterThan(6);
    for (const p of permisos)
      expect(p).not.toMatch(
        /restaurant|courier|package|order|deliver|voice note|Divoox One|speech/i,
      );
    // Las librerías tampoco: el iPhone se arma sin ellas y Android las conserva.
    const { autolinking } = JSON.parse(leer(join(CLIENTE, 'package.json'))).expo;
    expect(autolinking.ios.exclude).toEqual([
      'expo-camera',
      'expo-document-picker',
      'expo-speech',
      'expo-speech-recognition',
      'expo-video',
    ]);
    expect(autolinking.android.exclude).toBeUndefined();
    const es = JSON.parse(leer(join(CLIENTE, 'idiomas', 'es-viajes.json'))).ios;
    expect(Object.keys(es).sort()).toEqual([
      'NSCameraUsageDescription',
      'NSLocationWhenInUseUsageDescription',
      'NSMicrophoneUsageDescription',
      'NSMotionUsageDescription',
      'NSPhotoLibraryUsageDescription',
    ]);
  });
});

describe('C-IPHONE-SOLO-VIAJES: el armazón de la variante no se separa del de siempre', () => {
  it('monta las mismas piezas, sin el carrito ni el anuncio de carga, y con los avisos que solo abren viajes', () => {
    const piezas = (f: string) =>
      [...new Set([...leer(f).matchAll(/<([A-Z]\w+)/g)].map((m) => m[1]))].sort();
    const completa = piezas(join(SRC, 'app', '_layout.tsx')).filter(
      (p) => p !== 'CarritoProvider' && p !== 'AbrirAvisos' && p !== 'AnuncioInterno',
    );
    const deViajes = piezas(join(SRC, 'app-viajes', '_layout.tsx')).filter(
      (p) => p !== 'AbrirAvisosViajes',
    );
    expect(deViajes).toEqual(completa);
    // El anuncio interno de hoy es de camiones de carga y lleva fuera de la app: no se monta.
    expect(leer(join(SRC, 'app-viajes', '_layout.tsx'))).not.toMatch(
      /<AnuncioInterno|<CarritoProvider/,
    );
    const sinJsx = (f: string) =>
      leer(f)
        .split('export default function Raiz')[0]
        ?.replace(/import[^;]+;/g, '')
        .replace(/\/\*\*[\s\S]*?\*\//g, '')
        .trim();
    expect(sinJsx(join(SRC, 'app-viajes', '_layout.tsx'))).toBe(
      sinJsx(join(SRC, 'app', '_layout.tsx')),
    );
  });
});

describe('C-IPHONE-SOLO-VIAJES: dentro de las pantallas de viajes tampoco asoman los envíos', () => {
  it('un viaje fijo solo se crea y se lista en Moto o en Carro', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    vi.stubEnv('EXPO_PUBLIC_DIVOOX_VARIANTE', 'viajes');
    const deViajes = await import('../variante');
    expect([...deViajes.SERVICIOS_FIJOS]).toEqual(['moto', 'carro']);
    vi.resetModules();
    vi.stubEnv('EXPO_PUBLIC_DIVOOX_VARIANTE', '');
    const completa = await import('../variante');
    expect([...completa.SERVICIOS_FIJOS]).toEqual(['moto', 'carro', 'envios']);
    vi.unstubAllEnvs();
    vi.resetModules();

    // El formulario y la lista toman los servicios de esa única pieza, nunca de una lista propia.
    const formulario = codigo(join(SRC, 'viajes', 'FormularioViajeFijo.tsx'));
    expect(formulario).toMatch(/SERVICIOS_FIJOS\.map\(/);
    expect(formulario).not.toMatch(/\[[^\]]*'envios'[^\]]*\]/);
    const lista = codigo(join(SRC, 'viajes', 'ViajesFijos.tsx'));
    expect(lista).toMatch(/rutinas\.filter\([\s\S]*SERVICIOS_FIJOS/);
    expect(lista).toMatch(/SOLO_VIAJES \? t\.fijosVacioSoloViajes/);
  });

  it('la cuenta no presenta los viajes fijos con el texto que habla de entregas', () => {
    expect(codigo(join(SRC, 'soloViajes', 'CuentaViajes.tsx'))).not.toMatch(/entradaFijosDetalle/);
  });

  it('el Wallet es una pestaña más: lleva la barra de la variante', () => {
    expect(codigo(join(SRC, 'app-viajes', 'wallet.tsx'))).toMatch(
      /<BarraViajes[^>]*activa="wallet"/,
    );
  });
});

/**
 * Dictamen del auditor de tiendas (11 dic 2026, tarde): lo que faltaba para el APTO del código.
 */
describe('C-IPHONE-SOLO-VIAJES: la variante no abre las guías ni el panel con su menú', () => {
  const deLaVariante = [...archivos(join(SRC, 'soloViajes')), ...archivos(join(SRC, 'app-viajes'))];

  it('ninguna pantalla de la variante abre /docs ni una página del panel escrita a mano', () => {
    expect(deLaVariante.length).toBeGreaterThan(10);
    for (const f of deLaVariante) {
      const c = codigo(f);
      expect(c, rel(f)).not.toMatch(/\/docs\b/);
      expect(c, rel(f)).not.toMatch(/['"`]\/panel/);
    }
  });

  it('toda apertura del panel es la configuración sin menú, y ninguna pantalla abre una página por su cuenta', () => {
    let aperturas = 0;
    for (const f of deLaVariante) {
      const c = codigo(f);
      // Las páginas (legales, ayuda) las abren las piezas compartidas, dentro del visor de una sola página.
      expect(c, rel(f)).not.toMatch(/\babrirPagina\b/);
      expect(c, rel(f)).not.toMatch(/Linking\.openURL\(/);
      for (const m of c.matchAll(/abrirPanel\(([^)]*)\)/g)) {
        aperturas += 1;
        // C-PANEL-EN-IDIOMA-DE-LA-APP: después de la ruta va el idioma de la app.
        expect(
          m[1]
            ?.split(',')
            .map((x) => x.trim())
            .slice(2),
          rel(f),
        ).toEqual(['RUTA_AJUSTES_SIN_MENU', 'idioma']);
      }
    }
    expect(aperturas).toBeGreaterThan(0);
  });

  it('la variante pide el visor de una sola página; la app completa no', () => {
    expect(codigo(join(SRC, 'app-viajes', '_layout.tsx'))).toMatch(
      /<SesionProvider[^>]*\bvisorSoloLaPagina\b[^>]*>/,
    );
    expect(codigo(join(SRC, 'app', '_layout.tsx'))).not.toMatch(/visorSoloLaPagina/);
  });

  it('la cuenta abre la configuración sin menú y pide el menú de tres puntos sin guías', () => {
    const cuenta = codigo(join(SRC, 'soloViajes', 'CuentaViajes.tsx'));
    expect(cuenta).toMatch(/<MenuCuenta soloAjustes \/>/);
    expect(cuenta).toMatch(/abrirPanel\(api, URL_SERVIDOR, RUTA_AJUSTES_SIN_MENU, idioma\)/);
    const menu = codigo(join(REPO, 'packages', 'movil', 'src', 'BorrarCuenta.tsx'));
    expect(menu).toMatch(/RUTA_AJUSTES_SIN_MENU = '\/panel\/settings\?vista=app'/);
    // Las guías solo salen cuando la app no declaró «soloAjustes».
    expect(menu).toMatch(/abierto && !soloAjustes \? \([\s\S]{0,200}'\/docs'/);
    expect(menu).toMatch(/soloAjustes \? RUTA_AJUSTES_SIN_MENU : '\/panel\/settings'/);
    // Nunca por aparato: el menú no mira la plataforma.
    expect(menu).not.toMatch(/Platform\.OS/);
  });

  it('en la web, esa vista dibuja la configuración sola: sin armazón, sin acceso y sin cerrar sesión', () => {
    const panel = codigo(join(REPO, 'apps', 'panel', 'src', 'panel', 'PanelApp.tsx'));
    const sola = panel.indexOf('if (vistaApp)\n    return (');
    expect(sola).toBeGreaterThan(0);
    expect(sola).toBeLessThan(panel.indexOf('grupos={gruposConAvisos}'));
    expect(panel.indexOf('if (vistaApp && (estado.cargando || !usuario))')).toBeLessThan(
      panel.indexOf('<Acceso'),
    );
    expect(panel).toMatch(/alSalir=\{vistaApp \? undefined :/);
  });
});

describe('C-IPHONE-SOLO-VIAJES: el regalo y el código hablan solo de viajes', () => {
  const regalo = { monto: 200, moneda: 'usd', estado: 'listo', falta: [] } as never;

  it('la tarjeta del pasajero es un crédito de viaje y no nombra la comida', () => {
    const en = textosRegalo(regalo, 'en', 'pasajero');
    expect(en.etiqueta).toBe('Ride credit');
    expect(en.uso).toBe('Use it to pay for your next ride.');
    const es = textosRegalo(regalo, 'es', 'pasajero');
    expect(es.etiqueta).toBe('Crédito de viaje');
    expect(es.uso).toBe('Úsalo para pagar tu próximo viaje.');
    expect(JSON.stringify([en, es])).not.toMatch(/food|comida|deliver|envío/i);
    // La app completa conserva su texto.
    expect(textosRegalo(regalo, 'en', 'cliente').uso).toMatch(/food delivery fee/);
  });

  it('las dos pantallas de la variante piden la tarjeta como pasajero', () => {
    for (const f of ['InicioViajes.tsx', 'CuentaViajes.tsx']) {
      const c = codigo(join(SRC, 'soloViajes', f));
      expect(c, f).toMatch(/<TarjetaRegaloCuenta quien="pasajero" \/>/);
      expect(c, f).not.toMatch(/quien="cliente"/);
    }
  });

  it('en la variante el saldo que da Divoox es crédito de viaje y su código es promocional', async () => {
    const { vi } = await import('vitest');
    const saldo = {
      habilitado: true,
      moneda: 'USD',
      disponible: 500,
      regalo: 300,
      prepago: 200,
      proximoVence: { monto: 300, venceEn: '2027-01-10T12:00:00Z' },
      movimientos: [{ id: 'a', monto: 300, concepto: 'regalo', creadoEn: '2026-12-20T12:00:00Z' }],
    } as never;
    const con = async (variante: string) => {
      vi.resetModules();
      vi.stubEnv('EXPO_PUBLIC_DIVOOX_VARIANTE', variante);
      const { resumenWallet } = await import('../wallet/resumenWallet');
      return JSON.stringify([resumenWallet(saldo, 'es'), resumenWallet(saldo, 'en')]);
    };
    const deViajes = await con('viajes');
    expect(deViajes).toMatch(/crédito de viaje/);
    expect(deViajes).toMatch(/ride credit/);
    expect(deViajes).not.toMatch(/regalo|gift/i);
    const completa = await con('');
    expect(completa).toMatch(/de regalo/);
    expect(completa).not.toMatch(/crédito de viaje|ride credit/);
    vi.unstubAllEnvs();
    vi.resetModules();
    const { propios } = literales();
    expect(
      [...propios].filter((x) => /c[oó]digo de regalo|gift code|tarjeta regalo|gift card/i.test(x)),
    ).toEqual([]);
    expect(propios.has('Have a promo code?')).toBe(true);
  });
});

describe('C-IPHONE-SOLO-VIAJES: nada sale hacia Apple sin revisar el paquete', () => {
  it('armar el iPhone sin la variante se para también con prebuild, run y el empaquetado de Xcode', () => {
    const sin = {};
    const con = { EXPO_PUBLIC_DIVOOX_VARIANTE: 'viajes' };
    const deIphone = [
      ['node', 'expo', 'prebuild', '-p', 'ios'],
      ['node', 'expo', 'prebuild', '--platform=ios', '--clean'],
      ['node', 'expo', 'prebuild'],
      ['node', 'expo', 'run:ios'],
      ['node', 'expo', 'export:embed', '--platform', 'ios'],
      ['node', 'expo', 'export', '--platform', 'all'],
    ];
    for (const argv of deIphone) {
      expect(viajes.armaParaIphone(sin, argv), argv.join(' ')).toBe(true);
      expect(() => viajes.exigirVarianteDeIphone(sin, argv), argv.join(' ')).toThrow(
        /C-IPHONE-SOLO-VIAJES/,
      );
      expect(() => viajes.exigirVarianteDeIphone(con, argv)).not.toThrow();
    }
    const deOtros = [
      ['node', 'expo', 'prebuild', '-p', 'android'],
      ['node', 'expo', 'export:embed', '--platform', 'android'],
      ['node', 'expo', 'export', '--platform', 'web'],
      ['node', 'expo', 'start'],
      ['node', 'vitest', 'run'],
    ];
    for (const argv of deOtros)
      expect(() => viajes.exigirVarianteDeIphone(sin, argv), argv.join(' ')).not.toThrow();
  });

  it('solo la app de clientes tiene la puerta, y solo pasa una compilación ya revisada', () => {
    const revisados = new Set(['70']);
    expect(puedeIrAApple('cliente', '70', revisados)).toBe(true);
    expect(puedeIrAApple('cliente', 70, revisados)).toBe(true);
    expect(puedeIrAApple('cliente', '66', revisados)).toBe(false);
    expect(puedeIrAApple('cliente', undefined, revisados)).toBe(false);
    expect(puedeIrAApple('repartidor', '66', revisados)).toBe(true);
    expect(() => revisarIpaAntesDeEnviar(join(REPO, 'no-existe.ipa'), '/dev/null')).toThrow(
      /C-IPHONE-SOLO-VIAJES/,
    );
  });

  it('el guion que envía revisa el archivo antes de «submit», también con --solo-enviar', () => {
    const enviar = codigo(join(REPO, 'scripts', 'tiendas', 'compilar-ios.mjs'));
    const puerta = enviar.indexOf("if (app === 'cliente') {");
    expect(puerta).toBeGreaterThan(0);
    expect(puerta).toBeLessThan(enviar.indexOf("'submit'"));
    const tramo = enviar.slice(puerta, enviar.indexOf("'submit'"));
    expect(tramo).toMatch(/revisarIpaAntesDeEnviar\(archivo\(app\)\)/);
    expect(tramo).toMatch(/if \(!local\) \{[\s\S]*process\.exit\(1\)/);
    // La puerta no cuelga de «soloEnviar»: corre siempre.
    expect(tramo).not.toMatch(/soloEnviar/);
    const revision = codigo(join(REPO, 'scripts', 'tiendas', 'enviar-revision-ios.mjs'));
    const parada = revision.indexOf('puedeIrAApple(nombre, build.attributes?.version');
    expect(parada).toBeGreaterThan(0);
    expect(parada).toBeLessThan(revision.indexOf("'/v1/reviewSubmissions'"));
  });

  it('las notas del cliente dicen que el iPhone lleva solo viajes y cómo se paga de verdad', () => {
    const notas = leer(join(REPO, 'scripts', 'tiendas', 'notas-revision-apple.mjs'));
    const cliente = notas.slice(notas.indexOf('6829108108: `'), notas.indexOf('6829108327: `'));
    expect(cliente).toMatch(/The iOS build includes ride services only \(Moto and Car\)/);
    expect(cliente).toMatch(
      /paid in cash, by Pago Movil \(local bank transfer\) or with the Divoox balance/,
    );
    expect(cliente).toMatch(/"Have a promo code\?"/);
    expect(cliente).not.toMatch(/restaurant|food|practice delivery/i);
  });

  it('el guion de las notas escribe solo la app que se nombra; sin nombre, nada', () => {
    const notas = codigo(join(REPO, 'scripts', 'tiendas', 'notas-revision-apple.mjs'));
    expect(notas).toMatch(/if \(desconocida \|\| !pedidas\.length\) \{[\s\S]*?process\.exit\(2\);/);
    expect(notas).toMatch(/for \(const \[app, texto\] of elegidas\) \{/);
    expect(notas).not.toMatch(/of Object\.entries\(notas\)\) \{/);
  });
});

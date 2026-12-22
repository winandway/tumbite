import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-MERCHANT-NOMBRE (27 nov 2026, Richard, todos los países): la app de TODOS los comercios
 * (restaurantes, mercados, farmacias, licorerías, ferreterías, tiendas) se llama «Divoox Merchant»;
 * antes se llamaba «Divoox Restaurants». La identidad interna no cambia (paquete
 * com.windoce.tumbite.restaurants, slug, rutas, carpetas, claves `restaurante`/`restaurantes`).
 * Solo cambia lo que ve una persona: el nombre viejo no puede volver a código visible.
 *
 * Única excepción: las claves que son el NOMBRE DE LA CARPETA de capturas
 * («Divoox Restaurants (restaurante)»): renombrar carpetas rompería las rutas de docs/capturas.
 */
const RAIZ = join(__dirname, '../../..');
const VIEJO = 'Divoox Restaurants';
const CARPETA_DE_CAPTURAS = 'Divoox Restaurants (restaurante)';

function archivos(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre === 'dist' || nombre === '.expo') continue;
    const ruta = join(dir, nombre);
    const st = statSync(ruta);
    if (st.isDirectory()) archivos(ruta, salida);
    else if (/\.(tsx?|jsx?|mjs|json|html)$/.test(nombre)) salida.push(ruta);
  }
  return salida;
}

function aRevisar(): string[] {
  const lista: string[] = [];
  for (const grupo of ['apps', 'packages']) {
    for (const p of readdirSync(join(RAIZ, grupo))) {
      const src = join(RAIZ, grupo, p, 'src');
      try {
        if (statSync(src).isDirectory()) archivos(src, lista);
      } catch {
        /* esa carpeta no tiene src */
      }
    }
  }
  lista.push(join(RAIZ, 'apps/restaurante/app.json'));
  // Lo que sirve la web tal cual (la página «abrir en la app» decía «Divoox Restaurants»).
  archivos(join(RAIZ, 'apps/panel/public'), lista);
  for (const f of readdirSync(join(RAIZ, 'progreso'))) {
    if (f.endsWith('.json')) lista.push(join(RAIZ, 'progreso', f));
  }
  return lista;
}

/**
 * C-MERCHANT-EN-TODAS-PARTES (30 nov 2026, orden de Richard por Gerencia, todos los países): el panel
 * seguía diciendo «Restaurantes» en el menú, en la lista y en el tipo de cuenta, y la app de comercios
 * decía «Restaurante» bajo el logo. El tipo de CUENTA es «Comercio» / «Merchant»; «Restaurante» solo
 * queda como categoría de comercio (`palabrasComercio`) y en lo que ve el cliente de Comida.
 * Se revisan las pantallas del comercio y del equipo, los mensajes del servidor que lee el comercio
 * y la web; las líneas de comentario no cuentan.
 */
const DONDE_SE_NOMBRA_LA_CUENTA = [
  'apps/panel/src/panel',
  // C-DOMINIO-DIVISIONES: el panel de empresas de Divoox Flex vive aparte.
  'apps/flex/src',
  'apps/restaurante/src',
  'packages/movil/src',
  'packages/compartido/src/appDeCuenta.ts',
  'packages/compartido/src/masRestaurante.ts',
  'packages/compartido/src/idiomas.ts',
  'apps/servidor/src/mensajesEn.ts',
  'apps/servidor/src/mensajesEnPapeles.ts',
  'apps/servidor/src/avisos.ts',
  'apps/panel/src/sitio/textos.ts',
  'apps/panel/src/sitio/docs/cuentaUnica.ts',
];
export const NOMBRE_VIEJO_DE_LA_CUENTA =
  /'Restaurantes'|'Restaurants'|Restaurantes y tiendas|Restaurants and stores|Términos para restaurantes|Restaurant [Tt]erms|cuenta de restaurante|restaurant account|Mis restaurantes|My restaurants|Registrar mi restaurante|Register my restaurant|'Mi restaurante'|'My restaurant'|«Mi restaurante»|“My restaurant”|Panel de restaurantes|Restaurant dashboard|Restaurantes (aprobados|abiertos)|(Approved|Open) restaurants|Saldo de restaurantes|Restaurant balance|Restaurante nuevo|New restaurant to approve/;

function conCodigoVisible(ruta: string): string[] {
  return readFileSync(ruta, 'utf8')
    .split('\n')
    .filter((l) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l));
}

describe('C-MERCHANT-NOMBRE', () => {
  it('la app de comercios se llama «Divoox Merchant» en el nombre de la app', () => {
    const app = JSON.parse(readFileSync(join(RAIZ, 'apps/restaurante/app.json'), 'utf8'));
    expect(app.expo.name).toBe('Divoox Merchant');
  });

  it('«Divoox Restaurants» no aparece en código visible (salvo la carpeta de capturas)', () => {
    const culpables: string[] = [];
    for (const ruta of aRevisar()) {
      if (ruta.endsWith('candadoMerchantNombre.test.ts')) continue;
      const texto = readFileSync(ruta, 'utf8').split(CARPETA_DE_CAPTURAS).join('');
      if (texto.includes(VIEJO)) culpables.push(relative(RAIZ, ruta));
    }
    expect(culpables).toEqual([]);
  });

  it('C-MERCHANT-EN-TODAS-PARTES: ninguna pantalla nombra la cuenta del comercio «Restaurante»', () => {
    const culpables: string[] = [];
    for (const donde of DONDE_SE_NOMBRA_LA_CUENTA) {
      const ruta = join(RAIZ, donde);
      const lista = statSync(ruta).isDirectory() ? archivos(ruta) : [ruta];
      for (const f of lista) {
        if (/\.test\.tsx?$/.test(f)) continue;
        conCodigoVisible(f).forEach((l, i) => {
          if (NOMBRE_VIEJO_DE_LA_CUENTA.test(l))
            culpables.push(`${relative(RAIZ, f)}:${i + 1}: ${l.trim().slice(0, 90)}`);
        });
      }
    }
    expect(culpables).toEqual([]);
  });

  it('C-MERCHANT-EN-TODAS-PARTES: la ficha de Google Play se llama «Divoox Merchant» y habla de todos los comercios', () => {
    const fichas = JSON.parse(
      readFileSync(join(RAIZ, 'scripts/tiendas/fichas-google-play.json'), 'utf8'),
    );
    const merchant = fichas['com.windoce.tumbite.restaurants'];
    for (const idioma of ['en-US', 'es-419']) {
      expect(merchant[idioma].title).toBe('Divoox Merchant');
      expect(merchant[idioma].fullDescription).toMatch(/pharmacies|farmacias/);
    }
  });

  it('C-MERCHANT-EN-TODAS-PARTES: lo que va DENTRO de la app (nombre bajo el ícono, permisos, idiomas) dice Divoox Merchant y habla de productos', () => {
    const crudo = readFileSync(join(RAIZ, 'apps/restaurante/app.json'), 'utf8');
    const es = readFileSync(join(RAIZ, 'apps/restaurante/idiomas/es.json'), 'utf8');
    const config = readFileSync(join(RAIZ, 'apps/restaurante/app.config.js'), 'utf8');
    // El nombre de la app (Android e iPhone) sale de expo.name; el del iPhone en español, de es.json.
    expect(JSON.parse(crudo).expo.name).toBe('Divoox Merchant');
    expect(JSON.parse(es).ios.CFBundleDisplayName).toBe('Divoox Merchant');
    expect(config).not.toMatch(/name:\s*['"`][^'"`]*Restaurant/);
    for (const [archivo, texto] of [
      ['app.json', crudo],
      ['idiomas/es.json', es],
    ] as const) {
      // Fuera del paquete y del esquema interno (com.windoce.tumbite.restaurants, tumbite-restaurante).
      const visible = texto.replace(
        /com\.windoce\.tumbite\.restaurants|tumbite-restaurante|"\/restaurant"/g,
        '',
      );
      expect(visible, archivo).not.toMatch(/Restaurants|Restaurante|\bdish|\bplato/i);
    }
  });
});

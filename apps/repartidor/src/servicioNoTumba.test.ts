import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** C-SERVICIO-NO-TUMBA (28 dic 2026): lo que hace Driver cuando Android niega el servicio. */
const leer = (r: string) => readFileSync(join(__dirname, r), 'utf8');
const fondo = leer('ubicacionFondo.ts');
const servicio = leer('servicioUbicacion.ts');
const trozo = (t: string, desde: string, hasta: string) => {
  const i = t.indexOf(desde);
  expect(i, desde).toBeGreaterThan(-1);
  return t.slice(i, t.indexOf(hasta, i + desde.length));
};

describe('C-SERVICIO-NO-TUMBA en Driver', () => {
  it('nunca da el servicio por armado sin que Android lo confirme', () => {
    const asignaciones = [...fondo.matchAll(/armadaEnEsteProceso = (.+);/g)].map((m) => m[1]);
    expect(asignaciones.filter((a) => a?.startsWith('await confirmarServicio('))).toHaveLength(2);
    // Las otras veces que dice que sí (al volver y tras una negativa) son con el servicio vivo a la vista.
    expect(asignaciones.filter((a) => a === 'true')).toHaveLength(2);
    expect(
      fondo.match(/estadoDelServicio\(\)\?\.vivo\) \{\s*armadaEnEsteProceso = true;/g),
    ).toHaveLength(2);
  });

  it('con una negativa reciente no lo apaga ni lo vuelve a armar', () => {
    const inicio = trozo(fondo, 'async function iniciarInterno', '\n/**');
    const freno = inicio.indexOf('if (!tocaIntentar(await permisoDeFondo()))');
    expect(freno).toBeGreaterThan(-1);
    expect(inicio.indexOf('stopLocationUpdatesAsync')).toBeGreaterThan(freno);
    expect(trozo(fondo, 'function reintentarConPausa', '\n}\n')).toContain(
      'if (reintento) return;',
    );
  });

  it('desde atrás espera a la pantalla: nunca dos a la vez', () => {
    const atras = trozo(fondo, 'export async function rearmarDesdeFondo', 'defineTask');
    expect(atras.indexOf('if (iniciando) await iniciando;')).toBeGreaterThan(-1);
    expect(atras.indexOf('startLocationUpdatesAsync')).toBeGreaterThan(
      atras.indexOf('if (iniciando) await iniciando;'),
    );
  });

  it('los puntos que llegan juntos en un viaje van a la cola antes que el último', () => {
    const tarea = trozo(fondo, 'TaskManager.defineTask(TAREA_UBICACION', '\n});');
    // Las que el servidor no admite se apartan ANTES de juntar, y tampoco entran solas a la cola.
    const filtro = tarea.indexOf('locations.filter((l) => ubicacionAdmisible(');
    expect(filtro).toBeGreaterThan(-1);
    expect(tarea.indexOf('anterioresDelLote(buenas, ultimaUsada)')).toBeGreaterThan(filtro);
    const enviar = trozo(fondo, 'export async function enviarUbicacionConCola', 'cola.tamano()');
    expect(enviar).toContain('if (!ubicacionAdmisible(cuerpo)) return;');
    const cola = tarea.indexOf('for (const l of anteriores) cola.agregar(');
    expect(cola).toBeGreaterThan(-1);
    expect(tarea.indexOf('enviarUbicacionConCola(')).toBeGreaterThan(cola);
  });

  it('la constancia se anota antes de salir, con tope de tiempo, y no lleva cuenta ni sesión', () => {
    const f = trozo(servicio, 'async function contarNegativa', '\n}\n');
    expect(f.indexOf('await anotar(false)')).toBeGreaterThan(f.indexOf('tocaContarNegativa('));
    expect(f.indexOf('fetch(')).toBeGreaterThan(f.indexOf('await anotar(false)'));
    expect(f).toContain('conCorte(');
    expect(f).not.toMatch(/authorization|token|coords|lat\b/i);
    expect(servicio).toMatch(/void contarNegativa\(m, estado!\.detalle\)/);
  });

  it('el aviso solo sale conectado, con su botón y en los dos idiomas', () => {
    expect(leer('Inicio.tsx')).toMatch(
      /estado\?\.conectado \? <AvisoServicioUbicacion idioma=\{idioma\} \/> : null/,
    );
    const aviso = leer('piezas/AvisoServicioUbicacion.tsx');
    expect(aviso).toContain('asegurarUbicacionFondo()');
    expect(aviso).toContain('Linking.openSettings()');
  });

  it('una librería que se compila desde su código trae también las que su código pide', () => {
    const raiz = join(__dirname, '../../..');
    const app = JSON.parse(readFileSync(join(raiz, 'apps/repartidor/package.json'), 'utf8')) as {
      expo: { autolinking: { android: { buildFromSource: string[] } } };
    };
    const lista = app.expo.autolinking.android.buildFromSource;
    // Sin esto Gradle para antes del Kotlin: «Project with path ':unimodules-app-loader' could not be found».
    for (const libreria of lista) {
      const gradle = readFileSync(
        join(raiz, 'node_modules', libreria, 'android/build.gradle'),
        'utf8',
      );
      for (const [, pedida] of gradle.matchAll(
        /^\s*(?:implementation|api) project\(['"]:([\w-]+)['"]\)/gm,
      ))
        expect(lista, `${libreria} pide ${pedida}`).toContain(pedida);
    }
  });
});

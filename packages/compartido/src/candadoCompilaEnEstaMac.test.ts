import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// C-COMPILA-EN-ESTA-MAC (18 nov 2026) — todos los países. Expo marcó 317 dólares en compilaciones
// en un período contra 45 incluidos. Toda compilación se hace en esta Mac; la nube de Expo solo con
// la bandera explícita `--nube`. La puerta única es `scripts/tiendas/guardia-nube.mjs`.
const RAIZ = join(__dirname, '..', '..', '..');
const GUIONES = join(RAIZ, 'scripts', 'tiendas');

interface Guardia {
  autorizarCompilacion(p: {
    donde: string;
    app: string;
    plataforma: string;
    perfil: string;
    argumentos?: string[];
    ahora?: Date;
  }): { local: number; nube: number; total: number };
  contarDelDia(ahora?: Date): { local: number; nube: number; total: number };
  entornoLocal(base?: Record<string, string | undefined>): Record<string, string | undefined>;
  llevaRelleno(bytes: Uint8Array): boolean;
  faltaSdkMeta(app: string, dexes: Uint8Array[]): boolean;
  CLASE_SDK_META: string;
  RELLENO_MAPA: string;
}
const cargar = async (): Promise<Guardia> => {
  const ruta = join(GUIONES, 'guardia-nube.mjs');
  return (await import(/* @vite-ignore */ ruta)) as Guardia;
};
const pedido = { app: 'cliente', plataforma: 'android', perfil: 'production' };
const dia = new Date(2026, 10, 18, 9, 0, 0);

describe('C-COMPILA-EN-ESTA-MAC', () => {
  const antes = process.env.DIVOOX_COMPILACIONES_DIR;
  beforeEach(() => {
    process.env.DIVOOX_COMPILACIONES_DIR = mkdtempSync(join(tmpdir(), 'divoox-compila-'));
  });
  afterEach(() => {
    if (antes === undefined) delete process.env.DIVOOX_COMPILACIONES_DIR;
    else process.env.DIVOOX_COMPILACIONES_DIR = antes;
  });

  it('la nube de Expo se niega sin la bandera, y no cuenta nada', async () => {
    const g = await cargar();
    expect(() =>
      g.autorizarCompilacion({ ...pedido, donde: 'nube', argumentos: [], ahora: dia }),
    ).toThrow(/NEGADA/);
    expect(() =>
      g.autorizarCompilacion({ ...pedido, donde: 'nube', argumentos: ['--local'], ahora: dia }),
    ).toThrow(/NEGADA/);
    expect(g.contarDelDia(dia).total).toBe(0);
  });

  it('en esta Mac pasa siempre, y con la bandera pasa la nube: las dos se cuentan por día', async () => {
    const g = await cargar();
    g.autorizarCompilacion({ ...pedido, donde: 'local', argumentos: [], ahora: dia });
    g.autorizarCompilacion({ ...pedido, donde: 'local', argumentos: [], ahora: dia });
    const cuenta = g.autorizarCompilacion({
      ...pedido,
      donde: 'nube',
      argumentos: ['--nube'],
      ahora: dia,
    });
    expect(cuenta).toEqual({ local: 2, nube: 1, total: 3 });
    // Otro día empieza en cero.
    expect(g.contarDelDia(new Date(2026, 10, 19, 9, 0, 0)).total).toBe(0);
  });

  it('ningún guion de tiendas lanza una compilación sin pasar por la puerta', () => {
    const lanzan = readdirSync(GUIONES)
      .filter((f) => /\.(mjs|sh)$/.test(f) && f !== 'guardia-nube.mjs')
      .filter((f) => {
        const texto = readFileSync(join(GUIONES, f), 'utf8');
        // Lanza una compilación si llama a eas con la orden «build» (no «build:view» ni «submit»).
        return /eas-cli[\s\S]{0,80}?['"\s]build['"\s,]/.test(texto);
      });
    expect(lanzan.length).toBeGreaterThan(0);
    for (const f of lanzan)
      expect(readFileSync(join(GUIONES, f), 'utf8'), f).toContain('autorizarCompilacion');
  });

  // El 18 nov las primeras compilaciones locales salieron SIN mapa y SIN avisos: la nube de Expo
  // ponía sola la llave del mapa y el archivo de avisos, y esta Mac no.
  it('en esta Mac no se compila sin la llave del mapa y el archivo de avisos', async () => {
    const g = await cargar();
    const dir = mkdtempSync(join(tmpdir(), 'divoox-config-'));
    expect(() => g.entornoLocal({ DIVOOX_CONFIG_DIR: dir })).toThrow(/No se compila/);
    writeFileSync(join(dir, 'expo-token'), 'ficha-de-prueba');
    writeFileSync(join(dir, 'google-services.json'), '{}');
    writeFileSync(join(dir, 'google-maps-android-key'), 'no-es-una-llave');
    expect(() => g.entornoLocal({ DIVOOX_CONFIG_DIR: dir })).toThrow(/no parece una llave/);
    writeFileSync(join(dir, 'google-maps-android-key'), `AIza${'x'.repeat(35)}\n`);
    const env = g.entornoLocal({ DIVOOX_CONFIG_DIR: dir });
    expect(env.GOOGLE_MAPS_ANDROID_KEY).toBe(`AIza${'x'.repeat(35)}`);
    expect(env.GOOGLE_SERVICES_JSON).toBe(join(dir, 'google-services.json'));
    expect(env.EXPO_TOKEN).toBe('ficha-de-prueba');
  });

  it('reconoce un archivo compilado que salió con el relleno en vez de la llave', async () => {
    const g = await cargar();
    expect(g.llevaRelleno(Buffer.from(`<meta ${g.RELLENO_MAPA}>`, 'utf8'))).toBe(true);
    expect(g.llevaRelleno(Buffer.from(`<meta ${g.RELLENO_MAPA}>`, 'utf16le'))).toBe(true);
    expect(g.llevaRelleno(Buffer.from('<meta AIzaLlaveDeVerdad>', 'utf16le'))).toBe(false);
  });

  it('reconoce una compilación de Divoox o Driver que salió sin el SDK de Meta (C-EAS-SIN-IGNORADOS)', async () => {
    const g = await cargar();
    const conMeta = Buffer.from(`dex\0${g.CLASE_SDK_META}\0`, 'utf8');
    const sinMeta = Buffer.from('dex\0Lcom/facebook/react/ReactActivity;\0', 'utf8');
    for (const app of ['cliente', 'repartidor']) {
      expect(g.faltaSdkMeta(app, [sinMeta])).toBe(true);
      expect(g.faltaSdkMeta(app, [sinMeta, conMeta])).toBe(false);
    }
    // Restaurants no lleva Meta: nunca se le exige.
    expect(g.faltaSdkMeta('restaurante', [sinMeta])).toBe(false);
  });

  it('los guiones que compilan aquí usan ese entorno y comprueban el archivo', () => {
    const general = readFileSync(join(GUIONES, 'compilar.mjs'), 'utf8');
    expect(general).toContain('entornoLocal()');
    // C-COMPILA-CON-LLAVE-REAL: compilar.mjs revisa el archivo con faltasDelPaquete, que usa llevaRelleno.
    expect(general).toMatch(/llevaRelleno\(|faltasDelPaquete\(/);
    expect(general).toContain('archivoSinSdkMeta(app, salida)');
    const android = readFileSync(join(GUIONES, 'compilar-local-y-subir.sh'), 'utf8');
    expect(android).toContain('GOOGLE_MAPS_ANDROID_KEY');
    expect(android).toContain('GOOGLE_SERVICES_JSON');
    expect(android).toContain('PON_AQUI_LA_LLAVE');
    expect(android).toContain('archivoSinSdkMeta(');
  });

  // 23 dic 2026 (Gerencia): el AGENTS.md de cada app traía la plantilla de Expo («Use EAS to build…
  // in the cloud»), que contradice este candado y la leen los agentes (Claude y Astra). Esa noche
  // salieron dos compilaciones en la nube a mano, saltándose la puerta. Cada AGENTS.md dice la regla.
  it('el AGENTS.md de cada app manda a compilar aquí y prohíbe la nube de Expo', () => {
    for (const app of ['cliente', 'repartidor', 'restaurante']) {
      const texto = readFileSync(join(RAIZ, 'apps', app, 'AGENTS.md'), 'utf8');
      expect(texto, app).toContain('scripts/tiendas/compilar.mjs');
      expect(texto, app).toContain('docs/candados/C-COMPILA-EN-ESTA-MAC.md');
      expect(texto, app).toMatch(/Expo cloud is forbidden/);
      expect(texto, app).not.toMatch(/in the cloud \(`eas build`/);
      expect(texto, app).not.toMatch(/`eas build --profile development`/);
    }
  });
});

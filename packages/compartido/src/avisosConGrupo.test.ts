import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-AVISO-CON-GRUPO (27 dic 2026; todos los países · Android, Divoox y Driver): la primera edición de
 * Android 16 calla el aviso suelto que llega cuando ya hay otro nuestro en la bandeja. Ningún aviso que
 * suene sale sin su grupo.
 */
const raiz = join(__dirname, '../../..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');
const requerir = createRequire(__filename);
type Cambio = { ancla: string; nuevo: string };
const parche = requerir(join(raiz, 'scripts/parches/expoNotificationsGrupo.cjs')) as {
  MARCA_GRUPO: string;
  RUTA_SERVICIO: string;
  RUTA_CONSTRUCTOR: string;
  CAMBIOS_SERVICIO: Cambio[];
  CAMBIOS_CONSTRUCTOR: Cambio[];
  aplicarParcheGrupo: (raiz: string) => string[];
};
const plugin = requerir(join(raiz, 'plugins/avisos-con-grupo-android.js')) as {
  exigirDesdeElCodigo: (p: unknown) => void;
};
const LIBRERIA = 'node_modules/expo-notifications';

/** Una copia de la librería tal como viene de npm, en una carpeta temporal. */
function libreriaOriginal() {
  const dir = mkdtempSync(join(tmpdir(), 'grupo-'));
  for (const [ruta, cambios] of [
    [parche.RUTA_SERVICIO, parche.CAMBIOS_SERVICIO],
    [parche.RUTA_CONSTRUCTOR, parche.CAMBIOS_CONSTRUCTOR],
  ] as const) {
    let texto = leer(join(LIBRERIA, ruta));
    for (const c of cambios) texto = texto.replace(c.nuevo, () => c.ancla);
    expect(texto).not.toContain(parche.MARCA_GRUPO);
    const f = join(dir, LIBRERIA, ruta);
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, texto);
  }
  return dir;
}

describe('C-AVISO-CON-GRUPO: ningún aviso que suene sale sin grupo', () => {
  it('la librería instalada lleva el parche, y al instalar se aplica solo', () => {
    for (const c of parche.CAMBIOS_SERVICIO)
      expect(leer(join(LIBRERIA, parche.RUTA_SERVICIO))).toContain(c.nuevo);
    for (const c of parche.CAMBIOS_CONSTRUCTOR)
      expect(leer(join(LIBRERIA, parche.RUTA_CONSTRUCTOR))).toContain(c.nuevo);
    expect(leer('package.json')).toMatch(/scripts\/parches\/aplicar\.cjs/);
    expect(leer('scripts/parches/aplicar.cjs')).toMatch(/aplicarParcheGrupo/);
  });

  it('sobre la librería original pone el grupo antes de publicar, una sola vez', () => {
    const dir = libreriaOriginal();
    expect(parche.aplicarParcheGrupo(dir)).toHaveLength(1);
    expect(parche.aplicarParcheGrupo(dir)).toHaveLength(0);
    const servicio = readFileSync(join(dir, LIBRERIA, parche.RUTA_SERVICIO), 'utf8');
    // El grupo sale de la etiqueta: «Llamada perdida» sigue reemplazando a la que suena.
    expect(servicio).toMatch(/\.setGroup\("divoox-aviso-" \+ \(aviso\.tag \?:/);
    expect(servicio).toMatch(/\.notify\(aviso\.tag, aviso\.id, armado\)/);
    expect(servicio.indexOf('.setGroup(')).toBeLessThan(servicio.indexOf('.notify('));
    const constructor = readFileSync(join(dir, LIBRERIA, parche.RUTA_CONSTRUCTOR), 'utf8');
    expect(constructor).toMatch(/builder\.setGroup\([^\n]+\)\s*\}\s*return builder\.build\(\)/);
  });

  it('ni se pierde ni sale dos veces: solo tras publicarlo se le dice a Firebase que no pinte', () => {
    const codigo = parche.CAMBIOS_SERVICIO.map((c) => c.nuevo).join('\n');
    expect(codigo).toMatch(/catch \(e: Throwable\) \{[^}]*false\s*\}/);
    expect(codigo).toMatch(
      /if \(pintado\) intent\.putExtra\("gcm\.n\.noui", "1"\)\s*super\.handleIntent\(intent\)/,
    );
    // Los de solo datos (la oferta sobre el bloqueo, el despertar) y con la app delante: como siempre.
    expect(codigo).toMatch(/if \(!NotificationParams\.isNotification\(datos\)\) return false/);
    expect(codigo).toMatch(/if \(divooxAppDelante\(\)\) return false/);
    // Por debajo de Android 16 nada cambia. Nunca se mira la compilación: la primera edición no
    // siempre empieza por BP2A.
    expect(codigo).toMatch(/if \(Build\.VERSION\.SDK_INT < 36\) return false/);
    expect(codigo).not.toMatch(/Build\.(ID|DISPLAY|FINGERPRINT)/);
  });

  it('Divoox y Driver lo llevan y compilan la librería desde su código; Merchant todavía no', () => {
    const app = (n: string) => ({
      plugins: JSON.parse(leer(`apps/${n}/app.json`)).expo.plugins as unknown[],
      paquete: JSON.parse(leer(`apps/${n}/package.json`)),
    });
    for (const n of ['cliente', 'repartidor']) {
      const { plugins, paquete } = app(n);
      expect(plugins).toContain('../../plugins/avisos-con-grupo-android');
      expect(() => {
        plugin.exigirDesdeElCodigo(paquete);
      }).not.toThrow();
    }
    expect(() => {
      plugin.exigirDesdeElCodigo({});
    }).toThrow(/buildFromSource/);
    expect(app('restaurante').plugins).not.toContain('../../plugins/avisos-con-grupo-android');
  });

  it('todo aviso nativo nuestro (Kotlin) lleva su grupo', () => {
    const archivos = execFileSync('git', ['ls-files', 'packages', 'plugins', 'apps'], {
      cwd: raiz,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    })
      .split('\n')
      .filter((f) => /\.(kt|java)$|^plugins\/.*\.js$/.test(f));
    const conAviso = archivos.filter((f) => /Notification(Compat)?\.Builder\(/.test(leer(f)));
    expect(conAviso.length).toBeGreaterThan(0);
    for (const f of conAviso) {
      const t = leer(f);
      const armados = t.match(/Notification(Compat)?\.Builder\(/g) ?? [];
      expect((t.match(/\.setGroup\(/g) ?? []).length, f).toBeGreaterThanOrEqual(armados.length);
    }
  });
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Punto 23: GPS en segundo plano en la app del repartidor (C-GPS-FONDO). Candado de archivos. */
describe('GPS en segundo plano del repartidor (C-GPS-FONDO)', () => {
  const raiz = join(__dirname, '..', '..', '..');
  const leer = (x: string) => readFileSync(join(raiz, x), 'utf8');
  it('la app declara el permiso de fondo en iOS y Android, define la tarea y la enciende al conectarse', () => {
    const app = JSON.parse(leer('apps/repartidor/app.json')) as {
      expo: {
        ios: { infoPlist: Record<string, unknown> };
        android: { permissions: string[]; blockedPermissions: string[] };
        plugins: unknown[];
      };
    };
    expect(app.expo.ios.infoPlist.UIBackgroundModes).toEqual(['location']);
    // Android: desde el 15 dic 2026 (C-RASTREO-NO-SE-APAGA) SÍ lleva «todo el tiempo», con la
    // divulgación destacada antes del permiso y la declaración y el video de Google Play. Reemplaza
    // la regla del 27 oct («sin el permiso de fondo»), que dejaba al conductor desconectado al
    // apagar la pantalla.
    expect(app.expo.android.permissions).toContain('ACCESS_BACKGROUND_LOCATION');
    expect(app.expo.android.blockedPermissions).not.toContain(
      'android.permission.ACCESS_BACKGROUND_LOCATION',
    );
    expect(app.expo.android.permissions).toEqual(
      expect.arrayContaining(['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_LOCATION']),
    );
    const loc = app.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-location') as [
      string,
      Record<string, unknown>,
    ];
    expect(loc[1].isAndroidBackgroundLocationEnabled).toBe(true);
    expect(loc[1].isAndroidForegroundServiceEnabled).toBe(true);
    const tarea = leer('apps/repartidor/src/ubicacionFondo.ts');
    expect(tarea).toContain('TaskManager.defineTask(TAREA_UBICACION');
    expect(tarea).toContain('startLocationUpdatesAsync');
    // iPhone pide el permiso de fondo al encender; Android solo tras la divulgación (C-RASTREO-NO-SE-APAGA).
    expect(tarea).toContain("if (Platform.OS === 'ios') {");
    expect(tarea).toContain(
      "if (accion === 'pedir') await Location.requestBackgroundPermissionsAsync()",
    );
    expect(tarea).toContain('foregroundService: {');
    expect(tarea).toContain('/datos/repartidor/ubicacion');
    // Sin sesión o con la sesión vencida, el servicio se apaga solo (no queda encendido tras salir).
    expect(tarea).toContain('if (!token) return detenerUbicacionFondo();');
    // C-SESION-TERMINADA: con la marca de sesión terminada se apaga y queda apagada.
    expect(tarea).toMatch(
      /esSesionTerminada\(r, datos\)\)[\s\S]{0,250}fijarModoRastreo\('apagado'\);\s*await detenerUbicacionFondo\(\);/,
    );
    const inicio = leer('apps/repartidor/src/Inicio.tsx');
    expect(inicio).toContain('iniciarUbicacionFondo(');
    expect(inicio).toContain('detenerUbicacionFondo()');
    expect(inicio).toMatch(
      // C-APP-NO-APAGA-EL-RASTREO (12 dic 2026): al desmontarse solo se apaga si ya no hay sesión
      // (Android destruye la pantalla con la app detrás de otra y el conductor sigue conectado).
      /if \(!apagarRastreoAlSalir\(Boolean\(token\)\)\) return;\s*fijarModoRastreo\('apagado'\);\s*void detenerUbicacionFondo\(\);/,
    );
    expect(
      JSON.parse(leer('apps/repartidor/package.json')).dependencies['expo-task-manager'],
    ).toBeTruthy();
  });
});

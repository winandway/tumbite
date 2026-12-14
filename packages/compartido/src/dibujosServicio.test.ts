import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DIBUJOS_SERVICIO,
  archivoDibujoServicio,
  dibujoServicio,
  urlDibujoServicio,
} from './dibujosServicio';

/**
 * Candado C-DIBUJO-DEL-SERVIDOR (14 dic 2026, orden de Richard por Gerencia): un servicio nunca se
 * dibuja con la caja de Envíos ni con la comida. El servidor manda el dibujo (el mismo archivo de la
 * app) y la app lo usa primero; sin dibujo, un vehículo genérico.
 */
const raiz = join(import.meta.dirname, '..', '..', '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');

describe('C-DIBUJO-DEL-SERVIDOR', () => {
  it('cada dibujo de la lista es un archivo que trae su app', () => {
    for (const app of ['driver', 'cliente'] as const)
      for (const [id, ruta] of Object.entries(DIBUJOS_SERVICIO[app])) {
        expect(existsSync(join(raiz, ruta)), `${app}/${id}: ${ruta}`).toBe(true);
        expect(ruta.startsWith(app === 'driver' ? 'apps/repartidor/' : 'apps/cliente/')).toBe(true);
      }
  });

  it('la lista de Driver es la misma que dibuja Driver (mismo servicio, mismo archivo)', () => {
    const icono = leer('apps/repartidor/src/servicios/IconoServicio.tsx');
    const imports = new Map(
      [...icono.matchAll(/import (\w+) from '\.\.\/\.\.\/(assets\/[^']+)';/g)].map((m) => [
        m[1],
        `apps/repartidor/${m[2]}`,
      ]),
    );
    const pares = [...icono.matchAll(/\['(\w+)', (\w+)\]/g)];
    expect(pares.length).toBeGreaterThanOrEqual(8);
    for (const [, id, variable] of pares)
      expect(DIBUJOS_SERVICIO.driver[id as keyof typeof DIBUJOS_SERVICIO.driver], id).toBe(
        imports.get(variable ?? ''),
      );
  });

  it('Motocarro y Motocarga tienen dibujo del servidor en las dos apps', () => {
    for (const app of ['driver', 'cliente'] as const)
      for (const id of ['motocarro', 'motocarga']) {
        expect(dibujoServicio(app, id)).toMatch(
          /^\/datos\/servicios\/dibujo\/[a-z]+-\w+\.(webp|png)$/,
        );
        expect(archivoDibujoServicio(app, id)).toContain(id);
      }
    expect(dibujoServicio('driver', 'inexistente')).toBeNull();
  });

  it('la app solo acepta direcciones de la ruta de dibujos', () => {
    expect(
      urlDibujoServicio('https://divoox.com', '/datos/servicios/dibujo/driver-motocarro.webp'),
    ).toBe('https://divoox.com/datos/servicios/dibujo/driver-motocarro.webp');
    expect(urlDibujoServicio('', '/datos/servicios/dibujo/cliente-agua.webp')).toBe(
      '/datos/servicios/dibujo/cliente-agua.webp',
    );
    expect(urlDibujoServicio('https://divoox.com', 'https://otro.com/x.webp')).toBeNull();
    expect(urlDibujoServicio('https://divoox.com', '/datos/servicios/dibujo/../x.webp')).toBeNull();
    expect(urlDibujoServicio('https://divoox.com', null)).toBeNull();
  });

  it('ninguna app cae a la caja de Envíos, a la comida ni a «Más»', () => {
    const driver = leer('apps/repartidor/src/servicios/IconoServicio.tsx');
    expect(driver).not.toMatch(/\?\?\s*envios/);
    expect(driver).toContain('<DibujoServicio');
    const grilla = leer('apps/cliente/src/inicio/PiezasInicio.tsx');
    expect(grilla).not.toMatch(/\?\?\s*IMG_NUEVO\.servicios\.comida/);
    expect(grilla).toContain('dibujo={s.dibujo}');
    const mas = leer('apps/cliente/src/inicio/Servicios.tsx');
    expect(mas).not.toMatch(/\?\?\s*IMG\.servicios\.mas/);
    expect(mas).toContain('<DibujoServicio');
    const pieza = leer('packages/movil/src/DibujoServicio.tsx');
    expect(pieza).toContain('<VehiculoGenerico');
  });

  it('el servidor manda el dibujo con cada servicio y lo sirve del almacén', () => {
    expect(leer('apps/servidor/src/rutas/serviciosConectados.ts')).toContain(
      "dibujo: dibujoServicio('driver', s.servicioId)",
    );
    expect(leer('apps/servidor/src/rutas/servicios.ts')).toContain(
      "dibujo: dibujoServicio('cliente', s.id)",
    );
    const fotos = leer('apps/servidor/src/rutas/fotos.ts');
    expect(fotos).toContain("'/datos/servicios/dibujo/:archivo'");
    expect(fotos).toContain('PREFIJO_ALMACEN_DIBUJOS');
  });
});

describe('C-AVISO-ACTUALIZAR · la versión instalada de verdad', () => {
  it('el aviso y el registro comparan 0.1.<compilación>, no la de app.json (siempre 0.1.0)', () => {
    expect(leer('packages/movil/src/AvisoVersion.tsx')).toContain('instalada: VERSION_INSTALADA');
    expect(leer('packages/movil/src/avisos.ts')).toContain('version: VERSION_INSTALADA');
    expect(leer('packages/movil/src/versionInstalada.ts')).toContain(
      'Application.nativeBuildVersion',
    );
    expect(leer('apps/servidor/src/rutas/cuentas.ts')).toContain('const version = d.version ??');
  });

  it('las tres apps, Merchant incluida, muestran el aviso «Hay una versión nueva»', () => {
    for (const app of ['restaurante', 'repartidor', 'cliente'])
      expect(leer(`apps/${app}/src/app/_layout.tsx`), app).toContain('<AvisoVersion');
  });
});

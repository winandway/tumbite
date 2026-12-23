import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('Driver informa del uso de la cámara para comprobantes en iOS y en todos los complementos', () => {
  const leer = (archivo: string) =>
    JSON.parse(readFileSync(new URL('../../' + archivo, import.meta.url), 'utf8'));
  const app = leer('app.json').expo;
  const permiso = app.ios.infoPlist.NSCameraUsageDescription;
  expect(permiso).toMatch(/payment receipt/i);
  expect(leer('idiomas/es.json').ios.NSCameraUsageDescription).toMatch(/comprobantes de pago/i);
  for (const plugin of app.plugins) {
    if (Array.isArray(plugin) && typeof plugin[1]?.cameraPermission === 'string')
      expect(plugin[1].cameraPermission).toBe(permiso);
  }
});

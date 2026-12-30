import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-ENVIO-A-NOMBRE-DE (17 dic 2026, todos los países): el formulario de Envíos pide el nombre y
 * apellido de la persona a cuyo nombre está la compra y Driver se lo enseña al conductor en la
 * recogida («vengo a buscar la lámpara de María Molina»). Estándar: DoorDash Drive y Uber Connect.
 */
const RAIZ = join(__dirname, '..', '..', '..');
const leer = (...p: string[]) => readFileSync(join(RAIZ, ...p), 'utf8');

describe('C-ENVIO-A-NOMBRE-DE: del formulario al conductor', () => {
  const pedir = leer('apps', 'cliente', 'src', 'viajes', 'PedirMoto.tsx');
  const textos = leer('apps', 'cliente', 'src', 'viajes', 'textosEnvio.ts');
  const driver = leer('apps', 'repartidor', 'src', 'viajes', 'ViajeActivo.tsx');
  const textosDriver = leer('apps', 'repartidor', 'src', 'viajes', 'textos.ts');

  it('el paso «Tu paquete» pide nombre y apellido de la compra y avisa si falta', () => {
    expect(pedir).toContain('testID="envio-a-nombre-de"');
    expect(pedir).toContain("casillas: ['paqueteDescripcion', 'paqueteValor', 'aNombreDe'");
    expect(pedir).toMatch(/f\.set\('aNombreDe'/);
    // Solo en Envíos: la carga y las mudanzas no tienen «compra a nombre de».
    expect(pedir).toMatch(/aNombreDe: v\.aNombreDe/);
    expect(textos).toContain('aNombreDe:');
    expect(textos.match(/aNombreDe:/g)?.length).toBe(2); // español e inglés
  });

  it('Driver enseña el nombre en la recogida, antes de iniciar el viaje', () => {
    expect(driver).toContain('paquete_a_nombre_de');
    expect(driver).toContain('testID="viaje-a-nombre-de"');
    expect(textosDriver.match(/aNombreDe:/g)?.length).toBe(2); // español e inglés
  });
});

import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

type Copia = { motor: string; nombre: string; paquete: string } | null;
const { copiaDePrueba } = createRequire(import.meta.url)(
  '../../../../plugins/prueba-motor-android.js',
) as { copiaDePrueba: (e: Record<string, string | undefined>) => Copia };

const transistor = {
  DIVOOX_MOTOR_PRUEBA: 'transistor',
  EXPO_PUBLIC_MOTOR_PRUEBA: 'transistor',
  DIVOOX_MOTOR_NATIVO: '0',
  EXPO_PUBLIC_API_URL: 'https://staging.tumbite.com',
};

describe('prueba de Transistor · la copia que se compila', () => {
  it('sin la variable, Driver sale como siempre', () => {
    expect(copiaDePrueba({ EXPO_PUBLIC_API_URL: 'https://divoox.com' })).toBeNull();
  });

  it('se instala junto a la publicada, con su propio nombre', () => {
    const c = copiaDePrueba(transistor);
    expect(c?.paquete).toBe('com.windoce.tumbite.driver.dev');
    expect(c?.nombre).toContain('PRUEBAS');
  });

  it('nunca contra producción, ni sin decir contra qué', () => {
    for (const url of ['https://divoox.com', undefined])
      expect(() => copiaDePrueba({ ...transistor, EXPO_PUBLIC_API_URL: url })).toThrow(/staging/);
  });

  it('nunca con dos motores', () => {
    // Sin decirlo manda motor-nativo.json, que trae el nuestro encendido.
    for (const nativo of ['1', undefined])
      expect(() => copiaDePrueba({ ...transistor, DIVOOX_MOTOR_NATIVO: nativo })).toThrow(
        /Un solo motor/,
      );
  });
});

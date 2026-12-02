import { describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';

/**
 * C-LISTAS-MAS-NUEVO-ARRIBA (1 dic 2026, Richard por Gerencia: «arriba sale una cuenta del 23 nov y los
 * del 1 dic quedan abajo») — todos los países. Clientes y Repartidores van del más nuevo al más viejo,
 * también al pedir la página siguiente.
 */
const NOMBRES = ['Vieja', 'Nueva', 'Media'];

describe('C-LISTAS-MAS-NUEVO-ARRIBA', () => {
  it.each([
    ['cliente', '/datos/admin/clientes', 'clientes'],
    ['repartidor', '/datos/admin/repartidores', 'repartidores'],
  ] as const)(
    '%s: el más nuevo arriba y la página siguiente sigue el orden',
    async (rol, ruta, clave) => {
      const m = mundo();
      const admin = await m.cuenta('admin', 'Soporte Divoox');
      const fechas = ['2026-11-23 10:00:00', '2026-12-01 21:00:00', '2026-11-28 08:00:00'];
      const ids: string[] = [];
      for (const [i, f] of fechas.entries()) {
        const c = await m.cuenta(rol, `Persona ${NOMBRES[i]}`);
        await m.DB.prepare('UPDATE usuarios SET creado_en = ? WHERE id = ?').bind(f, c.id).run();
        ids.push(c.id);
      }
      const r = await m.llamar('GET', `${ruta}?cuentas=todas`, undefined, admin.token);
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      const nombres = (r.datos[clave] as { nombre: string }[])
        .map((x) => x.nombre)
        .filter((n) => n.startsWith('Persona'));
      expect(nombres).toEqual(['Persona Nueva', 'Persona Media', 'Persona Vieja']);
    },
  );
});

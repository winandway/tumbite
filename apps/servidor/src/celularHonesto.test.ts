import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { barraActivacion } from './activacion';

/**
 * C-CELULAR-HONESTO (29 nov 2026, encargo de Gerencia) — todos los países. El panel decía «Celular
 * confirmado» en verde a un conductor que nunca confirmó su celular: donde no se exige el código, la
 * barra daba el paso por hecho. Ahora sale pendiente (sin frenar) hasta que de verdad se confirme.
 */
describe('C-CELULAR-HONESTO', () => {
  it('sin confirmar no sale en verde; confirmado sí', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const rep = await m.cuenta('repartidor', 'Marina Ejemplo');
    await m.DB.prepare('UPDATE usuarios SET telefono_verificado_en = NULL WHERE id = ?')
      .bind(rep.id)
      .run();
    const antes = (await barraActivacion(m.DB, rep.id)).pasos.find((p) => p.clave === 'telefono');
    expect(antes?.estado).toBe('pendiente');
    expect(antes?.opcional).toBe(true);
    await m.DB.prepare("UPDATE usuarios SET telefono_verificado_en = datetime('now') WHERE id = ?")
      .bind(rep.id)
      .run();
    const despues = (await barraActivacion(m.DB, rep.id)).pasos.find((p) => p.clave === 'telefono');
    expect(despues?.estado).toBe('hecho');
  });
});

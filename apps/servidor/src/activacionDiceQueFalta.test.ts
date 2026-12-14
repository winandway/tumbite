import { describe, expect, it } from 'vitest';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';

/**
 * C-ACTIVACION-DICE-QUE-FALTA (14 dic 2026, Richard por Gerencia, tras ver el aviso rojo en Villa
 * Recarga; todos los países). Al intentar abrir sin la lista completa, el aviso dice exactamente qué
 * falta, con las palabras de su tipo de negocio, en su idioma. Nunca «te falta algo (mírala…)».
 */
async function aprobadoSinHorario(tipo?: string) {
  const m = mundo();
  const dueno = await m.cuenta('restaurante');
  const admin = await m.cuenta('admin');
  const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
  const rid = r.datos.restaurante.id as string;
  if (tipo)
    await m.DB.prepare('UPDATE restaurantes SET tipo_comercio = ? WHERE id = ?')
      .bind(tipo, rid)
      .run();
  await m.llamar('PATCH', `/datos/admin/restaurantes/${rid}`, { estado: 'aprobado' }, admin.token);
  const abrir = (idioma: 'es' | 'en') =>
    m.llamar('PATCH', '/datos/mi-restaurante/abierto', { abierto: true }, dueno.token, {
      'x-idioma': idioma,
    });
  return { abrir };
}

describe('C-ACTIVACION-DICE-QUE-FALTA', () => {
  it('restaurante sin horario ni platos: nombra las dos cosas', async () => {
    const p = await aprobadoSinHorario();
    const r = await p.abrir('es');
    expect(r.estado).toBe(409);
    expect(r.datos.error).toBe(
      'Antes de abrir te falta: horario cargado (al menos un turno) y al menos un plato disponible con precio.',
    );
    expect(r.datos.error).not.toMatch(/algo/);
    const en = await p.abrir('en');
    expect(en.datos.error).toBe(
      'Before opening you still need: hours set (at least one shift) and at least one available dish with a price.',
    );
  });

  it('una tienda (agua, mercado…) habla de productos, no de platos', async () => {
    const p = await aprobadoSinHorario('agua');
    const r = await p.abrir('es');
    expect(r.datos.error).toMatch(/al menos un producto disponible con precio\.$/);
    expect(r.datos.error).not.toMatch(/plato/);
  });
});

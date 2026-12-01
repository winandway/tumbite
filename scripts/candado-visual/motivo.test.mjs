import { describe, expect, it } from 'vitest';
import { motivoDe, sinMotivo } from './motivo.mjs';

describe('C-CANDADO-VISUAL · motivo de una referencia cambiada', () => {
  const ref = 'e2e/visual/referencias/driver-inicio-chico-es.png';

  it('un commit que cambia una referencia sin motivo se rechaza', () => {
    expect(sinMotivo([{ sha: 'a1', mensaje: 'fix: botón', archivos: [ref] }])).toHaveLength(1);
  });

  it('con «[referencias-visuales: motivo]» pasa', () => {
    expect(
      sinMotivo([
        {
          sha: 'a2',
          mensaje: 'fix: botón\n\n[referencias-visuales: el botón de Driver pasa a verde]',
          archivos: [ref],
        },
      ]),
    ).toEqual([]);
  });

  it('un motivo vacío o de relleno no cuenta', () => {
    expect(motivoDe('[referencias-visuales: ]')).toBeNull();
    expect(motivoDe('[referencias-visuales: x]')).toBeNull();
    expect(motivoDe('nada')).toBeNull();
  });

  it('los commits que no tocan referencias no se revisan', () => {
    expect(sinMotivo([{ sha: 'a3', mensaje: 'fix', archivos: ['apps/x.ts'] }])).toEqual([]);
  });

  it('una referencia privada (cifrada) del superadmin también exige motivo', () => {
    const privada =
      'e2e/visual/referencias-privadas/super-ficha-verificacion-super-chico-es.png.cifrada';
    expect(sinMotivo([{ sha: 'a4', mensaje: 'fix: ficha', archivos: [privada] }])).toHaveLength(1);
  });
});

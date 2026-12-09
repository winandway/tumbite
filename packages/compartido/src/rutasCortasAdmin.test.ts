import { describe, expect, it } from 'vitest';
import { llevaABaseAdmin } from './rutasCortasAdmin';

/** C-CAMILA-ENLACES-RICHARD: las direcciones cortas llevan a la privada; nada más lo hace. */
describe('llevaABaseAdmin', () => {
  it('las cortas y la ficha de verificación del correo, sí; lo demás, no', () => {
    for (const r of ['/panel/zones', '/panel/moto', '/panel/cities', '/panel/agents'])
      expect(llevaABaseAdmin(r)).toBe(true);
    expect(llevaABaseAdmin('/panel/zone-managers')).toBe(true);
    expect(llevaABaseAdmin('/panel/contracts')).toBe(true);
    expect(llevaABaseAdmin('/panel/verifications/u-123')).toBe(true);
    expect(llevaABaseAdmin('/panel/zones/x')).toBe(false);
    expect(llevaABaseAdmin('/panel/control-abc/zones')).toBe(false);
    expect(llevaABaseAdmin('/panel/settings')).toBe(false);
  });
});

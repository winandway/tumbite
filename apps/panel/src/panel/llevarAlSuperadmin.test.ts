import { describe, expect, it } from 'vitest';
import { llevarAlSuperadmin } from './llevarAlSuperadmin';

/** C-SUPERADMIN-SIN-NO-EXISTE: comprobado en ROJO sin la pieza (la dirección corta daba «no existe»). */
const BASE = '/panel/x9secreta';
const admin = (sub: string) => sub === '/agents' || sub === '/drivers';
const comun = (r: string) => r === '/panel/settings';

describe('C-SUPERADMIN-SIN-NO-EXISTE', () => {
  it('un admin que abre /panel/agents va a su dirección secreta', () => {
    expect(llevarAlSuperadmin('/panel/agents', BASE, admin, comun)).toBe(`${BASE}/agents`);
  });
  it('lo que ya está en la dirección secreta, las pantallas comunes y lo que no existe se quedan', () => {
    expect(llevarAlSuperadmin(`${BASE}/agents`, BASE, admin, comun)).toBeNull();
    expect(llevarAlSuperadmin('/panel/settings', BASE, admin, comun)).toBeNull();
    expect(llevarAlSuperadmin('/panel/no-hay', BASE, admin, comun)).toBeNull();
    expect(llevarAlSuperadmin('/panel', BASE, admin, comun)).toBeNull();
  });
  it('sin dirección secreta (no es admin) nadie es llevado a ninguna parte', () => {
    expect(llevarAlSuperadmin('/panel/agents', null, admin, comun)).toBeNull();
  });
});

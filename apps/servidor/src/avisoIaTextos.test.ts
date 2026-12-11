import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-AVISO-IA-ROBOT (1 dic 2026, Gerencia por orden de Richard; dictamen del auditor de tiendas del
 * 30 nov). Desde que el robot de identidad aprueba solo lo que sale todo en verde, ningún texto puede
 * prometer que «la decisión siempre la toma una persona» ni que las fotos «no las revisa una máquina».
 * Lo veraz: si todo cuadra, una revisión automática puede aprobar sin una persona; nunca rechaza una
 * máquina; lo que no cuadra lo revisa una persona. En Driver, la web, Docs (es y en) y Camila.
 */
const raiz = join(__dirname, '..', '..', '..');
const leer = (ruta: string) => readFileSync(join(raiz, ruta), 'utf8');
const ARCHIVOS = [
  'apps/repartidor/src/papeles/textosAvisoIa.ts',
  'apps/repartidor/src/soporte/AjusteIaChat.tsx',
  'apps/panel/src/sitio/docs/fotoCara.ts',
  'apps/panel/src/sitio/docs/guias.ts',
  'apps/panel/src/sitio/legales.ts',
  'apps/servidor/src/camila/docsPublicos.ts',
  // La cabecera de Verificaciones del superadmin: el equipo tiene que saber que puede aprobar sola.
  'apps/panel/src/panel/KycPiezas.tsx',
];
const PROMESAS_VIEJAS = [
  /la decisi[oó]n (siempre la toma|la toma siempre) una persona/i,
  /always makes the decision/i,
  /decision is always made by a person/i,
  /no una m[aá]quina\./i,
  /not a machine\./i,
  /siempre decide una persona/i,
  /a person always decides/i,
];

describe('C-AVISO-IA-ROBOT: ningún texto promete que siempre decide una persona', () => {
  it('ni Driver, ni la web, ni Docs, ni Camila', () => {
    for (const a of ARCHIVOS)
      for (const p of PROMESAS_VIEJAS) expect(leer(a), `${a}: ${p}`).not.toMatch(p);
  });

  it('el aviso y la política dicen que la revisión automática puede aprobar y que nunca rechaza', () => {
    const aviso = leer('apps/repartidor/src/papeles/textosAvisoIa.ts');
    expect(aviso).toContain(
      'una revisión automática puede aprobar tu verificación sin una persona',
    );
    expect(aviso).toContain('an automated check can approve your verification without a person');
    expect(aviso).toContain('Nunca te rechaza una máquina');
    const politica = leer('apps/panel/src/sitio/legales.ts');
    expect(politica).toContain('puede aprobar tu verificación sin que intervenga una persona');
    expect(politica).toContain('can approve your verification without a person being involved');
  });
});

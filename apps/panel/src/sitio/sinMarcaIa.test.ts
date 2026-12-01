import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-IA-SIN-MARCA (1 dic 2026, orden de Richard: «no considero que deba de aparecer su marca… dentro de
 * mi sistema»). Lo que lee la gente dice «inteligencia artificial» y, donde la ley pide decir que es de
 * otra empresa, «un proveedor externo»: nunca la marca del proveedor de IA (ni «Google (Gemini)» ni
 * «Gemini»). Vale para el aviso de Driver, su ajuste, el chat de ayuda, Docs, la política de privacidad
 * y lo que sabe Camila. Los comentarios del código pueden nombrar el modelo (es el equipo, no la gente).
 */
const RAIZ = join(__dirname, '..', '..', '..', '..');
const TEXTOS = [
  'apps/repartidor/src/papeles/textosAvisoIa.ts',
  'apps/repartidor/src/soporte/AjusteIaChat.tsx',
  'packages/compartido/src/permisoIaPorPlataforma.ts',
  'packages/compartido/src/camilaChat.ts',
  'apps/panel/src/sitio/legales.ts',
  'apps/panel/src/sitio/docs/guias.ts',
  'apps/servidor/src/camila/docsPublicos.ts',
];
const sinComentarios = (fuente: string) =>
  fuente
    .split('\n')
    .filter((l) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l))
    .join('\n');

describe('C-IA-SIN-MARCA · la gente no lee la marca del proveedor de IA', () => {
  it.each(TEXTOS)('%s no nombra Gemini', (archivo) => {
    const texto = sinComentarios(readFileSync(join(RAIZ, archivo), 'utf8'));
    expect(texto).not.toMatch(/Gemini/);
  });

  it('el aviso de Driver sigue diciendo que es inteligencia artificial de un proveedor externo y que nunca rechaza una máquina', () => {
    const aviso = readFileSync(join(RAIZ, 'apps/repartidor/src/papeles/textosAvisoIa.ts'), 'utf8');
    expect(aviso).toMatch(/inteligencia artificial de un proveedor externo/);
    expect(aviso).toMatch(/Nunca te rechaza una máquina/);
    expect(aviso).toMatch(/from an outside provider/);
  });
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEXTOS_MOVIL } from './textos';

/**
 * C-REGISTRO-SIN-CODIGO (14 dic 2026, Richard por Gerencia: «tú no has quitado la parte de donde dice
 * código de invitación. La gente pregunta mucho por esa… acortar los pasos para que sea un registro
 * claro, limpio y rápido») — todos los países · Divoox, Driver y Merchant en iOS, Android y web, y el
 * registro web del panel. Ningún registro lleva casilla ni texto de código de invitación: la invitación
 * llega sola por el enlace (C-ENLACE-INVITA-SOLO). El registro de las apps tiene un paso menos: los
 * términos van con la contraseña. Esta prueba falla si la casilla o su texto vuelven.
 */
const raiz = join(import.meta.dirname, '..', '..', '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');
const REGISTROS = ['packages/movil/src/Acceso.tsx', 'apps/panel/src/panel/Acceso.tsx'];
const PROHIBIDO =
  /Código de invitación|Invitation code|Código de tu Gerente|Zone Manager’s code|registro-invitacion|codigoGerente|escribe su código|enter their code/i;

describe('C-REGISTRO-SIN-CODIGO · ningún registro pide un código de invitación', () => {
  it('ni las apps ni el panel tienen la casilla, su texto o su ayuda', () => {
    for (const r of REGISTROS) expect(leer(r), r).not.toMatch(PROHIBIDO);
    expect(leer('apps/panel/src/panel/textos.ts')).not.toMatch(PROHIBIDO);
    for (const idioma of ['es', 'en'] as const)
      expect(JSON.stringify(TEXTOS_MOVIL[idioma])).not.toMatch(PROHIBIDO);
  });
  it('el registro por pasos no tiene el paso del código: los términos van con la contraseña', () => {
    const s = leer('packages/movil/src/Acceso.tsx');
    expect(s).not.toMatch(/clave: 'final'/);
    expect(s).not.toMatch(/casillas: \['invitacion'\]/);
    expect(s).toMatch(/\{campoClave\}\s*\{terminos\}/);
  });
  it('el código del enlace con que se abre la app viaja aparte, sin casilla y sin frenar el registro', () => {
    const s = leer('packages/movil/src/Acceso.tsx');
    expect(s).toContain('invitacionSola: v.invitacion.trim().toUpperCase()');
    expect(s).not.toMatch(/\{ invitacion: v\.invitacion/);
  });
});

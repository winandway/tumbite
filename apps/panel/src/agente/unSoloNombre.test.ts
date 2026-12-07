import { describe, expect, it } from 'vitest';
import { TEXTOS_PANEL } from '../panel/textos';
import { DOCS } from '../sitio/docs/guias';
import { TEXTOS_SUPER_AGENTES } from '../panel/SuperAgentes';
import { textosExtra } from '../panel/SuperAgentesExtra';
import { TEXTOS_BIENVENIDA } from '../panel/BienvenidaAgente';
import { TEXTOS_AGENTE } from './textos';
import { TEXTOS_CAJA } from './textosCaja';

/**
 * C-UN-SOLO-NOMBRE (Richard, 30 nov 2026: «hablar un solo lenguaje entre todos»): quien vende saldo
 * es el «Gerente de Zona» («Zone Manager»). La palabra «Agente»/«Agent» no aparece en nada que vea
 * la gente (por dentro, el código y las tablas siguen diciendo agente). Comprobado en ROJO con los
 * textos de antes.
 */
export const PALABRA_PROHIBIDA = /\bagent(e|es|s)?\b/i;

/** Todos los textos de un objeto de textos (las funciones, con valores de ejemplo). */
export function textosDe(x: unknown, ruta = ''): [string, string][] {
  if (typeof x === 'string') return [[ruta, x]];
  if (typeof x === 'function') {
    const f = x as (...a: unknown[]) => unknown;
    return textosDe(f('Ejemplo', 'Ejemplo', 'Ejemplo'), ruta);
  }
  if (Array.isArray(x)) return x.flatMap((v, i) => textosDe(v, `${ruta}[${i}]`));
  if (x && typeof x === 'object')
    return (
      Object.entries(x)
        // Lo que no se lee: identificadores, direcciones de guías y nombres de archivo de capturas.
        .filter(([k]) => !['id', 'slug', 'src', 'archivo', 'icono'].includes(k))
        .flatMap(([k, v]) => textosDe(v, ruta ? `${ruta}.${k}` : k))
    );
  return [];
}

const conPalabra = (fuente: unknown) =>
  textosDe(fuente)
    .filter(([, t]) => PALABRA_PROHIBIDA.test(t))
    .map(([r, t]) => `${r}: ${t}`);

describe('C-UN-SOLO-NOMBRE · nada visible dice «Agente» ni «Agent»', () => {
  it('el panel del Gerente de Zona, su caja y la bienvenida', () => {
    expect(conPalabra(TEXTOS_AGENTE)).toEqual([]);
    expect(conPalabra(TEXTOS_CAJA)).toEqual([]);
    expect(conPalabra(TEXTOS_BIENVENIDA)).toEqual([]);
  });
  it('el panel del equipo: la pantalla, sus extras y el menú', () => {
    expect(conPalabra(TEXTOS_SUPER_AGENTES)).toEqual([]);
    expect(conPalabra({ es: textosExtra('es'), en: textosExtra('en') })).toEqual([]);
    expect(conPalabra(TEXTOS_PANEL)).toEqual([]);
  });
  it('Docs, en español y en inglés', () => {
    expect(conPalabra(DOCS)).toEqual([]);
  });
  it('la palabra se detecta (el candado no está ciego)', () => {
    expect(
      conPalabra({ a: 'Agente Divoox', b: 'Divoox Agent', c: 'Gerente de Zona' }),
    ).toHaveLength(2);
  });
});

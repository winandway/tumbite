import { describe, expect, it } from 'vitest';
import { AYUDA_INTERNA } from './ayudaInterna/guias';
import { MENSAJES_EN_AGENTES } from './mensajesEnAgentes';
import { AVISO, plantillaAviso } from './whatsappPlantillasAvisos';
import { mensajeBienvenida } from './agentesEntrada';

/**
 * C-UN-SOLO-NOMBRE (Richard, 30 nov 2026: «hablar un solo lenguaje entre todos»): quien vende saldo
 * es el «Gerente de Zona» («Zone Manager»). Nada que vea la gente dice «Agente»/«Agent»: los mensajes
 * del servidor, la bienvenida por WhatsApp y las guías de la ayuda del equipo. Por dentro (código,
 * tablas, rutas de la API) sigue diciendo agente. Comprobado en ROJO con los textos de antes.
 */
const PALABRA = /\bagent(e|es|s)?\b/i;

/** Todos los textos de un objeto (los nombres de archivo de capturas e ids no cuentan). */
function textos(x: unknown, ruta = ''): [string, string][] {
  if (typeof x === 'string') return [[ruta, x]];
  if (Array.isArray(x)) return x.flatMap((v, i) => textos(v, `${ruta}[${i}]`));
  if (x && typeof x === 'object')
    return Object.entries(x)
      .filter(([k]) => k !== 'archivo' && k !== 'id' && k !== 'slug' && k !== 'src')
      .flatMap(([k, v]) => textos(v, ruta ? `${ruta}.${k}` : k));
  return [];
}
const conPalabra = (x: unknown) =>
  textos(x)
    .filter(([, t]) => PALABRA.test(t))
    .map(([r, t]) => `${r}: ${t.slice(0, 120)}`);

describe('C-UN-SOLO-NOMBRE · el servidor no dice «Agente» en nada visible', () => {
  it('los mensajes de error y avisos, en español y en inglés', () => {
    expect(conPalabra(MENSAJES_EN_AGENTES)).toEqual([]);
  });
  it('la bienvenida por WhatsApp (plantilla y texto para mandar a mano)', () => {
    for (const i of ['es', 'en'] as const) {
      expect(plantillaAviso(AVISO.agenteBienvenida, i).cuerpo).not.toMatch(PALABRA);
      expect(mensajeBienvenida('María', 'El Vigía', i)).not.toMatch(PALABRA);
    }
    expect(mensajeBienvenida('María', 'El Vigía', 'es')).toContain('divoox.com/es/gerente');
    expect(mensajeBienvenida('Maria', 'Novi', 'en')).toContain('divoox.com/manager');
  });
  it('la ayuda interna del equipo', () => {
    expect(conPalabra(AYUDA_INTERNA)).toEqual([]);
  });
  it('el candado ve la palabra (no está ciego)', () => {
    expect(
      conPalabra({ a: 'Agente Divoox', b: 'Divoox Agent', c: 'agentes', d: 'Gerente' }),
    ).toHaveLength(3);
  });
});

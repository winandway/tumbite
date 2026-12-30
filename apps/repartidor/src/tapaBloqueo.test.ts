import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TOPE_SIN_OFERTA_MS } from './ofertaBloqueoLogica';
import { debeTapar, enPantalla } from './tapaBloqueoLogica';

/**
 * C-OFERTA-SOBRE-BLOQUEO (27 dic 2026, revisor) — todos los países · Driver Android. Mientras la oferta
 * carga encima del bloqueo, el inicio entero (ganancias, mapa, cuenta) se veía y se tocaba sin desbloquear.
 */
const leer = (p: string) => readFileSync(join(__dirname, p), 'utf8');

describe('la tapa encima del bloqueo', () => {
  afterEach(() => enPantalla.poner({ hayOferta: false, conViaje: false }));

  it('tapa solo encima del bloqueo, con el teléfono bloqueado y sin oferta a la vista', () => {
    const espera = { sobreBloqueo: true, bloqueado: true, hayOferta: false };
    expect(debeTapar(espera)).toBe(true);
    expect(debeTapar({ ...espera, hayOferta: true })).toBe(false);
    expect(debeTapar({ ...espera, bloqueado: false })).toBe(false);
    expect(debeTapar({ ...espera, sobreBloqueo: false })).toBe(false);
  });

  it('arranca sin oferta (tapada) y avisa solo cuando algo cambia', () => {
    expect(enPantalla.leer()).toEqual({ hayOferta: false, conViaje: false });
    const oyente = vi.fn();
    const salir = enPantalla.oir(oyente);
    enPantalla.poner({ hayOferta: false, conViaje: false });
    expect(oyente).not.toHaveBeenCalled();
    enPantalla.poner({ hayOferta: true, conViaje: false });
    expect(oyente).toHaveBeenCalledTimes(1);
    salir();
  });

  it('cubre toda la app, también lo que sale antes del inicio, y no deja pasar ventanas ni toques', () => {
    const raiz = leer('app/_layout.tsx');
    const dentro = /<ConTapaBloqueo>([\s\S]*)<\/ConTapaBloqueo>/.exec(raiz)?.[1] ?? '';
    for (const pieza of [
      '<Stack ',
      '<AvisoVersionDriver />',
      '<HojaFoto />',
      '<Permisos />',
      '<DivulgacionFondo />',
      '<RegionNoDisponible />',
    ])
      expect(dentro, pieza).toContain(pieza);
    const tapa = leer('TapaBloqueo.tsx');
    expect(tapa).toMatch(/<VentanasEnEspera\.Provider value=\{tapada\}>\s*\{children\}/);
    expect(tapa).toMatch(/<Modal\s+visible=\{tapada\}/);
    expect(tapa).not.toMatch(/pointerEvents|transparent/);
    expect(tapa).toMatch(/setTimeout\(soltarBloqueo, TOPE_SIN_OFERTA_MS/);
    expect(leer('Inicio.tsx')).toMatch(/enPantalla\.poner\(\{ hayOferta: hayOfertaAVista/);
  });

  it('abierta por una oferta: pide las ofertas ya, sin la pregunta corta, y solo en esa apertura', () => {
    const inicio = leer('Inicio.tsx');
    expect(inicio).toMatch(/const \[abiertaPorOferta\] = useState\(sobreBloqueo\);/);
    expect(inicio).toMatch(/const libreAntes = useRef\(abiertaPorOferta\);/);
    expect(inicio).toMatch(
      /const cargaDeOferta = useRef\(abiertaPorOferta\);\s*useEffect\(\(\) => \{\s*if \(!cargaDeOferta\.current\) return;\s*cargaDeOferta\.current = false;\s*void cargar\('critico'\);\s*\}, \[cargar\]\);/,
    );
  });

  it('el tope cubre lo que dura la oferta', () => {
    expect(TOPE_SIN_OFERTA_MS).toBeGreaterThanOrEqual(35_000);
  });
});

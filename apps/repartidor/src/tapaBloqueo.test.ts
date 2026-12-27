import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
    const entrada = leer('app/index.tsx');
    expect(entrada).toMatch(/<ConTapaBloqueo[\s\S]*<PuertaTelefono[\s\S]*<\/ConTapaBloqueo>/);
    const tapa = leer('TapaBloqueo.tsx');
    expect(tapa).toMatch(/<VentanasEnEspera\.Provider value=\{tapada\}>\s*\{children\}/);
    expect(tapa).toMatch(/<Modal\s+visible=\{tapada\}/);
    expect(tapa).not.toMatch(/pointerEvents|transparent/);
    expect(tapa).toMatch(/setTimeout\(soltarBloqueo, TOPE_SIN_OFERTA_MS/);
    expect(leer('Inicio.tsx')).toMatch(/enPantalla\.poner\(\{ hayOferta: hayOfertaAVista/);
  });
});

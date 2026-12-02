import { readFileSync } from 'node:fs';
import { join } from 'node:path';
// @ts-expect-error jsdom no trae sus tipos en este proyecto (lo usa vitest por dentro).
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

/**
 * Tabulador de precios (2 dic 2026, Richard por Gerencia): el tabulador todavía guarda solo en el
 * celular, y los precios que subió el equipo de Guayana no llegaban a Divoox. «Mandar mis precios a
 * Divoox» abre WhatsApp al número de Divoox con la tabla de la ciudad abierta ya escrita.
 */
const HTML = readFileSync(
  join(__dirname, '..', '..', '..', '..', 'progreso', 'tabulador-precios', 'index.html'),
  'utf8',
);

describe('Tabulador · Mandar mis precios a Divoox', () => {
  it('abre WhatsApp al número de Divoox con los recorridos de la ciudad abierta', () => {
    const dom = new JSDOM(HTML, {
      runScripts: 'dangerously',
      url: 'https://divoox-progreso.sitios.dev/tabulador-precios/#ciudad-guayana',
      pretendToBeVisual: true,
      // jsdom no trae matchMedia ni fetch de verdad: la página los usa al abrir.
      beforeParse(win: Window) {
        Object.assign(win, {
          matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
          fetch: () => Promise.reject(new Error('sin red en la prueba')),
        });
      },
    });
    const w = dom.window as Window;
    const abiertas: string[] = [];
    (w as unknown as { open: (u: string) => void }).open = (u: string) => {
      abiertas.push(u);
    };
    const boton = w.document.getElementById('mandarPrecios');
    // El aviso de arriba va en una línea y corta lo que sobra: el botón tiene que poder bajar de renglón,
    // o a 375 queda fuera de la vista y no se puede tocar (pasó el 2 dic).
    const aviso = boton?.closest('.aviso');
    expect(aviso && w.getComputedStyle(aviso).whiteSpace).toBe('normal');
    expect(aviso && w.getComputedStyle(aviso).flexWrap).toBe('wrap');
    expect(boton?.textContent?.trim()).toBe('Mandar mis precios a Divoox');
    boton?.click();
    expect(abiertas).toHaveLength(1);
    const url = new URL(abiertas[0] ?? '');
    expect(url.origin + url.pathname).toBe('https://wa.me/18665695258');
    const texto = url.searchParams.get('text') ?? '';
    expect(texto).toContain('Precios del tabulador de Puerto Ordaz y San Félix');
    expect(texto).toContain('(26 recorridos');
    expect(texto).toMatch(/Alta Vista · Zona 1 · hasta 4 km · moto .* · carro /);
    dom.window.close();
  });
});

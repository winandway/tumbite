import { describe, expect, it } from 'vitest';
import { TEXTOS_GRUPO_ZONA } from './grupoZonaTextos';

/**
 * C-BIENVENIDA-GRUPO-ZONA (9 dic 2026): la bienvenida habla como empresa grande y con el modelo del
 * Gerente de Zona. Nada de «beta», «pronto», «estamos empezando», «piloto» ni «línea» (Richard;
 * docs/MODELO-GERENTE-DE-ZONA.md). Dice la ciudad y que el grupo es donde se explica cómo empezar.
 */
const PROHIBIDAS =
  /\b(beta|pronto|soon|empezando|estamos empezando|piloto|pilot|startup|línea|linea|line)\b/i;

describe('C-BIENVENIDA-GRUPO-ZONA: textos de la bienvenida', () => {
  for (const idioma of ['es', 'en'] as const) {
    const t = TEXTOS_GRUPO_ZONA[idioma];
    it(`en ${idioma}: sin palabras de empresa pequeña ni de líneas`, () => {
      const todos = [
        t.titulo('Valencia'),
        t.texto('Valencia', 'cliente'),
        t.texto('Valencia', 'repartidor'),
        t.entrar,
        t.ahoraNo,
        t.despues,
        t.fila,
        t.filaDetalle('Valencia'),
      ];
      for (const x of todos) expect(x).not.toMatch(PROHIBIDAS);
    });
    it(`en ${idioma}: dice la ciudad, invita al grupo y el conductor oye al Gerente de Zona`, () => {
      expect(t.titulo('Maracay')).toContain('Maracay');
      expect(t.texto('Maracay', 'cliente')).toContain('Maracay');
      expect(t.texto('Maracay', 'repartidor')).toMatch(/Gerente de Zona|Zone Manager/);
    });
  }
  it('el botón dice «Entrar al grupo», como lo pidió Richard', () => {
    expect(TEXTOS_GRUPO_ZONA.es.entrar).toBe('Entrar al grupo');
    expect(TEXTOS_GRUPO_ZONA.es.fila).toBe('Grupo de tu zona');
  });
});

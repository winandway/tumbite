import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * C-CONTACTO-DE-ATENCION (15 dic 2026): cuando quien atiende es un Gerente de Operaciones, la tarjeta de
 * Driver lo dice con su cargo, en los dos idiomas (el nombre y el WhatsApp ya llegan del servidor). La
 * pantalla es de React Native y no se dibuja aquí: se comprueba su código.
 */
const fuente = readFileSync(new URL('./TuGerente.tsx', import.meta.url), 'utf8');

describe('C-CONTACTO-DE-ATENCION: la tarjeta de Driver dice el cargo de quien atiende', () => {
  it('el Gerente de operaciones tiene su título y su subtítulo, en español e inglés', () => {
    expect(fuente).toContain("tuGerenteOperaciones: 'Tu Gerente de operaciones'");
    expect(fuente).toContain("tuGerenteOperaciones: 'Your Operations Manager'");
    expect(fuente).toContain('Gerente de operaciones · ');
    expect(fuente).toContain('Operations Manager · ');
  });

  it('la cabecera elige el título y el subtítulo según el cargo que manda el servidor', () => {
    expect(fuente).toContain("g.cargo === 'operaciones' ? t.tuGerenteOperaciones : t.tuGerente");
    expect(fuente).toContain("g.cargo === 'operaciones'");
    expect(fuente).toContain('t.gerenteOperacionesDe(g.conductores)');
  });
});

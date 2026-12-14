import { describe, expect, it } from 'vitest';
import { TEXTOS_GRUPO_ZONA, textosDelGrupo } from './grupoZonaTextos';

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

describe('C-GRUPO-SOPORTE-ZONA: el grupo con nombre propio de la zona', () => {
  const conNombre = {
    grupoNombre: 'Grupo de soporte de Valencia · Gerente de Operaciones',
    grupoNombreEn: 'Valencia support group · Operations Manager',
    ciudad: 'Valencia',
  };
  it('en español dice el nombre, la invitación y el botón que pidió Richard', () => {
    const t = textosDelGrupo(conNombre, 'es', 'cliente');
    expect(t.titulo).toBe(conNombre.grupoNombre);
    expect(t.fila).toBe(conNombre.grupoNombre);
    expect(t.texto).toBe('Únete para recibir ayuda y novedades.');
    expect(t.boton).toBe('Unirme al grupo de WhatsApp');
  });
  it('en inglés usa el nombre en inglés', () => {
    const t = textosDelGrupo(conNombre, 'en', 'repartidor');
    expect(t.titulo).toBe(conNombre.grupoNombreEn);
    expect(t.boton).toBe('Join the WhatsApp group');
  });
  it('sin nombre sigue la bienvenida de siempre con la ciudad', () => {
    const t = textosDelGrupo(
      { grupoNombre: null, grupoNombreEn: null, ciudad: 'Maracay' },
      'es',
      'cliente',
    );
    expect(t.titulo).toContain('Maracay');
    expect(t.boton).toBe('Entrar al grupo');
    // C-GRUPOS-POR-PUBLICO: cada app nombra su grupo (el de clientes, en la app Divoox).
    expect(t.fila).toBe('Grupo de clientes');
    expect(
      textosDelGrupo(
        { grupoNombre: null, grupoNombreEn: null, ciudad: 'Maracay' },
        'es',
        'repartidor',
      ).fila,
    ).toBe('Grupo de tu zona');
    expect(
      textosDelGrupo(
        { grupoNombre: null, grupoNombreEn: null, ciudad: 'Maracay' },
        'es',
        'restaurante',
      ).fila,
    ).toBe('Grupo de comercios');
  });
  for (const idioma of ['es', 'en'] as const)
    it(`en ${idioma}: sin palabras de empresa pequeña`, () => {
      const t = textosDelGrupo(conNombre, idioma, 'cliente');
      for (const x of Object.values(t)) expect(String(x)).not.toMatch(PROHIBIDAS);
    });
});

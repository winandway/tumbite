import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-OFERTA-EN-CUALQUIER-PANTALLA (24 nov 2026, primera carrera real en Tucaní; todos los países):
 * la oferta de un cliente fijo llegó en silencio y sin pantalla de oferta, y el minuto exclusivo se
 * perdió. Causa confirmada en el código: la hoja de la oferta (y su alarma, que vive dentro de ella)
 * solo se pintaba en el Inicio y sobre «Viaje terminado». Con Driver abierto en «Clientes fijos»,
 * «Avisos», «Ganancias», «Perfil», «Ayuda»… la oferta llegaba por el sondeo pero no se veía ni sonaba.
 * Ahora las hojas (viaje, envío y comida) salen sobre TODAS las pantallas de Driver.
 */
const leer = (r: string) => readFileSync(join(import.meta.dirname, '..', r), 'utf8');

describe('la oferta se ve y suena en cualquier pantalla de Driver', () => {
  const inicio = leer('Inicio.tsx');
  const lienzo = inicio.slice(inicio.indexOf('const lienzo = ('), inicio.indexOf('<BarraInferior'));

  it('el lienzo común (todas las pantallas con cabecera) pinta las hojas de oferta', () => {
    expect(lienzo).toMatch(/\{hojasVisibles\}/);
  });

  it('las hojas se arman ANTES del lienzo (si no, las pantallas que salen antes no las tienen)', () => {
    expect(inicio.indexOf('const hojasDeOferta = (')).toBeGreaterThan(0);
    expect(inicio.indexOf('const hojasDeOferta = (')).toBeLessThan(
      inicio.indexOf('const lienzo = ('),
    );
  });

  it('se pintan en un solo sitio por pantalla (dos hojas = dos alarmas)', () => {
    expect(inicio.match(/\{hojasDeOferta\}/g) ?? []).toHaveLength(0);
    expect(inicio.match(/\{hojasVisibles\}/g) ?? []).toHaveLength(5);
  });

  it('las pantallas completas sin cabecera (asistente de papeles) también las llevan', () => {
    const papeles = inicio.slice(inicio.indexOf("if (vista === 'papeles' && papeles.v)"));
    expect(papeles.slice(0, papeles.indexOf("if (vista === 'alta')"))).toMatch(/\{hojasVisibles\}/);
  });

  it('el aviso de IA también las lleva, sin cambiar cuándo sale', () => {
    const [antes = '', resto = ''] = inicio.split('<AvisoIa\n');
    // En la misma pantalla que el aviso, no en la siguiente.
    expect(resto.slice(0, resto.indexOf('\n    );'))).toMatch(
      /^\s+\/>\s*\{\/\*[^*]*\*\/\}\s*\{hojasVisibles\}\s*<\/>$/m,
    );
    expect(antes.slice(antes.lastIndexOf('  if ('))).toMatch(
      /^ {2}if \(\s*hayQueMostrarAvisoIa\(papeles\.v\) &&\s*hojaLugar === 'cerrada' &&\s*!estado\?\.activo &&\s*!viajeActivo &&\s*\/\/ C-COBRO-EFECTIVO-CLARO[^\n]*\n\s*!cierreAbierto &&\s*vista !== 'ayuda' &&\s*vista !== 'papeles'\s*\)/,
    );
  });

  it('con un viaje en curso no salen (solo sobre el cierre «Viaje terminado»)', () => {
    expect(inicio).toMatch(
      /const hojasVisibles = viajeMostrado && !ofertasSobreCierre \? null : hojasDeOferta;/,
    );
  });

  it('un aviso de oferta con la app abierta trae la oferta YA (no espera el sondeo de 5 s)', () => {
    expect(inicio).toMatch(/useAvisosPrimerPlano\(\s*'repartidor'/);
  });

  // 23 dic 2026 (visto en el emulador): el conductor aceptaba desde «Avisos», el viaje quedaba suyo y la
  // app seguía en «Avisos»: no veía ni la dirección ni el botón de llegada.
  it('al aceptar un viaje o una comida desde otra pantalla, la app lo lleva a su viaje', () => {
    const inicio = readFileSync(join(import.meta.dirname, '..', 'Inicio.tsx'), 'utf8');
    const trozo = (desde: string) => {
      const a = inicio.indexOf(desde);
      expect(a).toBeGreaterThan(0);
      return inicio.slice(a, inicio.indexOf('\n  }\n', a));
    };
    // C-ACEPTAR-NO-SE-PEGA (28 dic 2026): ya no se espera a recargar todo. La hoja se quita y la pantalla
    // cambia en el MISMO cuadro (sin ninguna espera de por medio): con ella abierta, mudarse haría sonar
    // la alarma otra vez.
    const cuerpo = trozo('async function aceptarOferta(');
    const mudanzas = [...cuerpo.matchAll(/irAlInicio\(\);/g)].map((m) => m.index);
    expect(mudanzas).toHaveLength(2);
    for (const en of mudanzas) {
      const quita = cuerpo.lastIndexOf('setAceptando(', en);
      expect(quita).toBeGreaterThan(-1);
      expect(cuerpo.slice(quita, en)).toContain('vencer(clave);');
      expect(cuerpo.slice(quita, en)).not.toContain('await');
    }
    const ir = inicio.indexOf('const irAlInicio = useCallback(');
    expect(ir).toBeGreaterThan(0);
    expect(inicio.slice(ir, inicio.indexOf('}, []);', ir))).toContain("setVista('inicio')");
  });
});

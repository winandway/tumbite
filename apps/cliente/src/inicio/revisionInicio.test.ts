import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Revisión de calidad del 18 nov (C-INICIO-NUEVO). Las pantallas de React Native no se pintan en
 * node: se revisa su código.
 */
const leer = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8');

describe('revisión del inicio nuevo', () => {
  it('borrar un lugar que falla dice «no se pudo borrar» y no deja la hoja muda', () => {
    const f = leer('viajes', 'LugaresFila.tsx');
    expect(f).not.toMatch(/void borrar\(\)\.then\(salir\)/);
    expect(f).toContain('t.noSeBorro');
    expect(leer('viajes', 'textosLugares.ts')).toMatch(/noSeBorro:/);
  });

  it('la portada se pide una sola vez, con la ciudad ya conocida', () => {
    const f = leer('Inicio.tsx');
    expect(f).toMatch(/if \(!servicios\) return;[\s\S]{0,900}rutaBanners\('cabecera'/);
  });

  it('la hoja se cierra con su botón propio y con el gesto de escape de VoiceOver', () => {
    const f = leer('inicio', 'HojaAbajo.tsx');
    expect(f).not.toContain('accessibilityLabel="Cerrar"');
    expect(f).toContain('onAccessibilityEscape={alCerrar}');
    expect(f).toMatch(/testID="hoja-cerrar"/);
    // C-CAMIONES-CLASIFICADOS (26 dic 2026): «Más servicios» ya no es una hoja; despliega sus cuadros
    // debajo y otro toque los recoge. Eso lo prueba el recorrido en e2e/recorrido/mas.spec.ts, en
    // español y en inglés. La hoja sigue viva en «aún no hay» y en «Ver todos».
    const recorrido = readFileSync(
      join(__dirname, '..', '..', '..', '..', 'e2e', 'recorrido', 'mas.spec.ts'),
      'utf8',
    );
    expect(recorrido).toMatch(
      /getByTestId\('mas-servicios-filas'\)\)\.toBeVisible\(\);\s+await p\.getByTestId\('servicio-mas'\)\.click\(\);\s+await expect\(p\.getByTestId\('mas-regalos'\)\)\.toBeHidden/,
    );
  });

  it('volver al viaje se reintenta si no hubo red al abrir', () => {
    const f = leer('viajes', 'useVolverAlViaje.ts');
    expect(f).toMatch(/yaRevisado = false/);
    expect(f).toContain('setTimeout');
    // Segunda revisión: si el inicio se desmonta antes de la primera respuesta, se vuelve a revisar.
    expect(f).toMatch(/if \(!terminado\) yaRevisado = false/);
  });

  // 26 dic 2026, visto en el emulador en español: «regalo en» (blanco) se montaba sobre la foto blanca.
  it('la oferta del día: el texto y el código terminan antes de donde empieza la foto', () => {
    const f = leer('inicio', 'PiezasInicio.tsx');
    const estilo = (n: string) => {
      const desde = f.indexOf(`\n  ${n}: {`);
      expect(desde, n).toBeGreaterThan(0);
      return f.slice(desde, f.indexOf('}', desde));
    };
    const pct = (s: string, c: string) => parseInt(s.split(`${c}: '`)[1] ?? '', 10);
    const relleno = Number(/paddingHorizontal: (\d+)/.exec(estilo('promo'))?.[1]);
    for (const ancho of [288, 328, 380, 608]) {
      const foto = (ancho * pct(estilo('promoFoto'), 'left')) / 100;
      for (const n of ['promoEtiqueta', 'promoTitulo', 'promoCodigo'])
        expect(
          relleno + ((ancho - 2 * relleno) * pct(estilo(n), 'maxWidth')) / 100,
          `${n} a ${ancho}`,
        ).toBeLessThan(foto);
    }
  });

  // C-PORTADA-FUNDIDA (18 nov 2026): la imagen del banner no es un cuadro pegado a la derecha: ocupa
  // la mitad derecha a sangre, de arriba abajo, y se desvanece hacia la izquierda en el degradado.
  it('la imagen de la portada va a sangre en la mitad derecha y se funde con el degradado', () => {
    const f = leer('inicio', 'PiezasInicio.tsx');
    expect(f).toContain('testID="portada-imagen"');
    expect(f).toMatch(/imagenPortada: \{ position: 'absolute', top: 0, right: 0, bottom: 0/);
    expect(f).toMatch(/LinearGradient id="fundido" x1="0" y1="0" x2="1" y2="0"/);
    expect(f).not.toMatch(/heroeFoto/);
  });

  // Ningún texto se corta: «Más servicios» salía «Más servic…» (web y teléfono angosto). Desde
  // C-OCHO-ICONOS-SIEMPRE (18 nov) va en UN renglón como el borrador: el teléfono achica la letra
  // para que quepa; la web, que no sabe achicarla, deja un segundo renglón antes que cortar.
  it('el nombre del servicio no se corta: sin puntos suspensivos ni alto fijo', () => {
    const f = leer('inicio', 'PiezasInicio.tsx');
    const mosaico = f.slice(
      f.indexOf('style={p.servNombre}') - 260,
      f.indexOf('style={p.servNombre}'),
    );
    expect(mosaico).not.toMatch(/numberOfLines=\{1\}/);
    expect(mosaico).toMatch(/adjustsFontSizeToFit/);
    expect(mosaico).toMatch(/Platform\.OS === 'web' \? 2 : 1/);
    expect(f).toMatch(/serv: \{[^}]*minHeight: 88/);
    expect(f).not.toMatch(/serv: \{[^}]*\n {4}height: 88/);
  });
});

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ESPACIO_GRANDE, FOTOS_ESPACIOS } from '@tumbite/compartido';

/**
 * C-INICIO-ESPACIOS-GRATIS (Richard, 9 dic 2026): debajo de «Restaurantes cerca de ti», filas de
 * cuadritos con foto real; libres con bombillo gris y «Disponible · Gratis», ocupados por comercios
 * reales con bombillo verde. Las pantallas de React Native no se pintan en node: se revisa su código.
 */
const leer = (...p: string[]) => readFileSync(join(__dirname, ...p), 'utf8');
const FOTOS = join(__dirname, '..', '..', 'assets', 'inicio', 'espacios');

describe('C-INICIO-ESPACIOS-GRATIS · el inicio del cliente', () => {
  it('cada foto del catálogo existe, es WebP y pesa poco (la web y la app no engordan)', () => {
    const recursos = leer('recursosEspacios.ts');
    for (const f of [...FOTOS_ESPACIOS, ESPACIO_GRANDE.foto]) {
      const archivo = join(FOTOS, `${f}.webp`);
      expect(existsSync(archivo), `falta la foto ${f}.webp`).toBe(true);
      expect(statSync(archivo).size).toBeLessThan(40_000);
      expect(recursos).toContain(`assets/inicio/espacios/${f}.webp'`);
    }
  });

  it('el inicio arma las filas con la pieza única y las pone en la lista virtualizada', () => {
    const inicio = leer('..', 'Inicio.tsx');
    expect(inicio).toContain('filasDelInicio(comerciosReales)');
    expect(inicio).toContain('<FilaEspacios');
    expect(inicio).toContain('<BannerGrande');
    expect(inicio).toContain('<HojaEspacio');
    // Las filas viajan como datos de la FlatList, no montadas de golpe en la cabecera.
    expect(inicio).toMatch(/data=\{items\}/);
    expect(inicio.indexOf('<FilaEspacios')).toBeGreaterThan(inicio.indexOf('ListHeaderComponent'));
  });

  it('cada fila se desliza de lado en una lista virtualizada (C-NO-RESPONDE-ANR)', () => {
    const f = leer('EspaciosInicio.tsx');
    expect(f).toMatch(/<FlatList\s+horizontal/);
    expect(f).toContain('initialNumToRender={4}');
    expect(f).toContain('getItemLayout');
  });

  it('los banners grandes van repartidos y sus fotos existen', () => {
    const recursos = leer('recursosEspacios.ts');
    for (const k of ['menu', 'hamburguesa', 'pollo', 'sushi', 'cafeteria']) {
      const archivo = join(FOTOS, `banner-${k}.webp`);
      expect(existsSync(archivo), `falta banner-${k}.webp`).toBe(true);
      expect(statSync(archivo).size).toBeLessThan(90_000);
      expect(recursos).toContain(`'banner-${k}'`);
    }
    expect(leer('..', 'Inicio.tsx')).toContain('bannersDelInicio(comerciosReales)');
  });

  it('ninguna foto se repite: ni dos archivos iguales ni pizza fuera de su cuadrito', () => {
    const huellas = readdirSync(FOTOS).map((a) =>
      createHash('sha256')
        .update(readFileSync(join(FOTOS, a)))
        .digest('hex'),
    );
    expect(new Set(huellas).size).toBe(huellas.length);
    expect(leer('recursosNuevo.ts')).not.toMatch(
      /(inicio-nuevo\/comida|heroe-comida|oferta-pizza|comida-pizza)\.(webp|png)/,
    );
    expect(leer('PiezasInicio.tsx')).not.toContain('ofertaPizza');
    const inicio = leer('..', 'Inicio.tsx');
    expect(inicio).toContain('fotos={fotos}');
    expect(inicio).toContain('const fotos = useMemo(() => fotosDeCuadritos(filas), [filas]);');
    expect(inicio).toContain('conFoto.slice(0, cuantos)');
    // «Te puede gustar» y las tarjetas grandes del inicio nunca usan la foto de relleno.
    expect(inicio).toMatch(/lista=\{recomendados\}\s+sinRelleno/);
    expect(inicio).toMatch(/<TarjetaRestaurante\s+sinRelleno/);
    expect(leer('Restaurantes.tsx')).toContain('sinRelleno && !r.imagen');
  });

  it('la foto del banner grande llena su cuadro (no se dibuja a tamaño original)', () => {
    const piezas = leer('EspaciosInicio.tsx');
    expect(piezas).toContain('style={e.grandeFoto}');
    expect(piezas).toMatch(/grandeFoto: \{[^}]*width: '100%', height: '100%'/);
  });

  it('un comercio registrado ocupa su espacio aunque esté cerrado ahora', () => {
    const inicio = leer('..', 'Inicio.tsx');
    expect(inicio).toContain("disponible('comida') ? todosCerca : []");
    expect(inicio).toContain("'Cerrado ahora'");
  });

  it('bombillo gris para el libre y verde para el ocupado', () => {
    const f = leer('EspaciosInicio.tsx');
    expect(f).toContain("testID={ocupado ? 'bombillo-verde' : 'bombillo-gris'}");
    expect(f).toMatch(/<Bombillo ocupado \/>/);
    expect(f).toMatch(/<Bombillo ocupado=\{false\} \/>/);
  });

  it('mirar el inicio no escribe nada en la base', () => {
    const f = leer('EspaciosInicio.tsx');
    expect(f).not.toMatch(/'(POST|PUT|PATCH|DELETE)'/);
    const inicio = leer('..', 'Inicio.tsx');
    const bloque = inicio.slice(
      inicio.indexOf('C-INICIO-ESPACIOS-GRATIS (Richard'),
      inicio.indexOf('const carritoCentavos'),
    );
    expect(bloque).not.toMatch(/'(POST|PUT|PATCH|DELETE)'/);
  });

  it('el aviso de «todavía no llegamos» va arriba, no enterrado bajo los espacios', () => {
    // La lista es virtualizada: lo que queda al final no se monta y quien está fuera de cobertura
    // nunca veía «Avísame cuando llegue» (main en rojo, 10 dic).
    const inicio = leer('..', 'Inicio.tsx');
    const cabecera = inicio.indexOf('ListHeaderComponent={');
    const filas = inicio.indexOf('renderItem={');
    const aviso = inicio.indexOf('<EstadoCatalogo ');
    expect(aviso).toBeGreaterThan(cabecera);
    expect(aviso).toBeLessThan(filas);
    expect(inicio.match(/<EstadoCatalogo /g)).toHaveLength(1);
  });
});

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { avisoViajeLargo } from './viajeLargo';

const RAIZ = join(__dirname, '..');
const leer = (ruta: string) => readFileSync(join(RAIZ, ruta), 'utf8');

/**
 * C-OFERTA-EN-MILLAS (20 dic 2026) — Estados Unidos. Visto en el emulador, en Detroit, con Driver en
 * español: el letrero del viaje decía millas y la tarjeta de la oferta, kilómetros. La oferta, el
 * aviso de viaje largo y «Mis viajes» elegían la unidad por el IDIOMA y no por el país. La regla es
 * C-DISTANCIA-POR-PAIS: la unidad la decide el país del servicio (y lo que eligió el conductor).
 */
describe('C-OFERTA-EN-MILLAS: en Driver la distancia va por país, nunca por idioma', () => {
  it('el aviso de viaje largo habla el idioma del conductor y usa la unidad de su país', () => {
    expect(avisoViajeLargo(45_000, 'Ann Arbor', 'es', true)?.titulo).toBe('Viaje largo: 28 mi');
    expect(avisoViajeLargo(45_000, 'Caja Seca', 'en', false)?.titulo).toBe('Long trip: 45 km');
    expect(avisoViajeLargo(45_000, 'Caja Seca', 'es', false)?.titulo).toBe('Viaje largo: 45 km');
    expect(avisoViajeLargo(45_000, 'Ann Arbor', 'en', true)?.titulo).toBe('Long trip: 28 mi');
  });

  it('la oferta del viaje y «Mis viajes» reciben el país de la zona del conductor', () => {
    const oferta = leer('viajes/OfertaViaje.tsx');
    expect(oferta).toContain('textoDistancia(');
    expect(oferta).toContain('usaMillas(pais, idioma)');
    const viajes = leer('viajes/MisViajesConductor.tsx');
    expect(viajes).toContain('textoDistancia(');
    // «Mi código para pasajeros»: «a 200 m» o «within 656 ft» según el país, no según el idioma.
    expect(leer('grandes/MiCodigoPasajeros.tsx')).toContain(
      'textoDistanciaCorta(datos.metros, idioma, pais)',
    );
    const inicio = leer('Inicio.tsx');
    expect(inicio).toMatch(
      /<OfertaViajeModal[\s\S]{0,700}?pais=\{paisDelCodigoZona\(estado\?\.zonaId\)\}/,
    );
    expect(inicio).toContain('<MisViajesConductor pais={paisDelCodigoZona(estado?.zonaId)} />');
  });

  it('«Llegué» lejos y la pregunta de iniciar lejos hablan la unidad del país (26 dic 2026)', () => {
    const viaje = leer('viajes/ViajeActivo.tsx');
    expect(viaje.match(/textoDistanciaLlegada\(llegueLejosM, idioma, pais\)/g)).toHaveLength(2);
    expect(viaje).toContain('t.confirmarLejos(umbralInicioLejos(idiomaCorto, pais))');
    const textos = leer('viajes/textos.ts');
    expect(textos).not.toMatch(/más de 1 km|more than 1 km/);
  });

  it('ningún archivo de Driver convierte a millas sin preguntar por el país', () => {
    const archivos: string[] = [];
    const andar = (dir: string) => {
      for (const n of readdirSync(dir)) {
        const ruta = join(dir, n);
        if (statSync(ruta).isDirectory()) andar(ruta);
        else if (/\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n)) archivos.push(ruta);
      }
    };
    andar(RAIZ);
    const sinPais = archivos.filter((a) => {
      const s = readFileSync(a, 'utf8');
      return /0\.621371|1609\.3|3\.28084/.test(s) && !/usaMillas|millas\b/.test(s);
    });
    expect(sinPais.map((a) => a.replace(RAIZ, ''))).toEqual([]);
  });
});

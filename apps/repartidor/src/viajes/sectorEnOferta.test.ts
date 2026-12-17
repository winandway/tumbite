import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { rotuloDelPunto, zonaDelPunto } from './sectorPunto';
import { TEXTOS_VIAJE } from './textos';

/**
 * C-SECTOR-EN-OFERTA (16 dic 2026, Richard por Gerencia) — todos los países. En San Félix hay barrios
 * donde los conductores no entran en diciembre y la oferta solo decía la calle que escribió el cliente.
 * Ahora cada punto dice en grande «Recoger: San Félix · El Tubo» (ciudad y sector sacados del punto del
 * mapa por el servidor) y la calle debajo, más pequeña, en la oferta y en el viaje activo. Lo que gana
 * sigue arriba de todo (C-PRECIO-PROTAGONISTA). En ROJO antes del cambio: no existían ni la pieza ni
 * los campos.
 */
const oferta = readFileSync(join(import.meta.dirname, 'OfertaViaje.tsx'), 'utf8');
const activo = readFileSync(join(import.meta.dirname, 'ViajeActivo.tsx'), 'utf8');
const kit = readFileSync(
  join(import.meta.dirname, '..', '..', '..', '..', 'packages', 'movil', 'src', 'driverKit.tsx'),
  'utf8',
);

describe('C-SECTOR-EN-OFERTA · «Recoger: San Félix · El Tubo»', () => {
  it('arma la línea con la ciudad y el sector, sin repetir ni dejar huecos', () => {
    expect(rotuloDelPunto('Recoger', { ciudad: 'San Félix', sector: 'El Tubo' })).toBe(
      'Recoger: San Félix · El Tubo',
    );
    expect(rotuloDelPunto('Drop off', { ciudad: 'Novi', sector: null })).toBe('Drop off: Novi');
    expect(rotuloDelPunto('Llevar', { ciudad: null, sector: 'Upata' })).toBe('Llevar: Upata');
    expect(zonaDelPunto({ ciudad: 'Upata', sector: 'Upata' })).toBe('Upata');
    // Servidor viejo: nada (la ruta se ve como antes).
    expect(rotuloDelPunto('Recoger', undefined)).toBeNull();
    expect(rotuloDelPunto('Recoger', { ciudad: ' ', sector: null })).toBeNull();
  });

  it('los rótulos existen en español y en inglés', () => {
    expect(TEXTOS_VIAJE.es.oferta.rotuloRecoger).toBe('Recoger');
    expect(TEXTOS_VIAJE.es.oferta.rotuloLlevar).toBe('Llevar');
    expect(TEXTOS_VIAJE.en.oferta.rotuloRecoger).toBe('Pick up');
    expect(TEXTOS_VIAJE.en.oferta.rotuloLlevar).toBe('Drop off');
    expect(TEXTOS_VIAJE.es.ofertaEnvio.rotuloLlevar).toBe('Entregar');
    expect(TEXTOS_VIAJE.en.ofertaEnvio.rotuloLlevar).toBe('Deliver');
  });

  it('la oferta manda el sector de cada punto a la ruta (recogida, paradas y destino)', () => {
    expect(oferta).toMatch(/origenSector\?: SectorDelPunto/);
    expect(oferta).toMatch(/destinoSector\?: SectorDelPunto/);
    expect(oferta).toMatch(/zona: zonaDelPunto\(oferta\.origenSector\)/);
    expect(oferta).toMatch(/zona: zonaDelPunto\(oferta\.destinoSector\)/);
    expect(oferta).toMatch(/zonaDelPunto\(oferta\.paradasSector\?\.at\(i\)\)/);
    // Lo que gana sigue antes que la ruta (C-PRECIO-PROTAGONISTA).
    expect(oferta.indexOf('oferta-viaje-ganancia')).toBeLessThan(
      oferta.indexOf('oferta-viaje-paradas-y-ruta'),
    );
  });

  it('la ruta pinta la zona en grande, en un solo renglón, y la calle debajo más pequeña', () => {
    const ruta = kit.slice(kit.indexOf('export function RutaDriver'));
    expect(ruta).toMatch(/zona\?: string \| null/);
    expect(ruta).toMatch(/numberOfLines=\{1\}\s+adjustsFontSizeToFit/);
    expect(ruta).toMatch(/`\$\{p\.etiqueta\}: \$\{p\.zona\}`/);
  });

  it('el viaje activo dice la zona del punto al que va, en grande, con la calle debajo', () => {
    expect(activo).toMatch(/origen_sector\?: SectorDelPunto/);
    expect(activo).toMatch(/destino_sector\?: SectorDelPunto/);
    expect(activo).toMatch(/testID="viaje-zona"/);
    expect(activo).toMatch(/rotuloDelPunto\(/);
  });
});

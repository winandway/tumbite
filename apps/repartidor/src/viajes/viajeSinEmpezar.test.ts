import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEXTOS_VIAJE as textos } from './textos';

/**
 * C-VIAJE-SIN-EMPEZAR (14 dic 2026, orden de Gerencia) — todos los países; Moto, Carro, Envíos y
 * Camiones. Caso real (Valencia): el conductor se encontró con el pasajero y viajaron sin meter el código
 * ni deslizar «Iniciar»; el viaje no se registró. Además creyó que no tenía destino: antes de empezar,
 * la pantalla solo escribía la recogida.
 */
const viaje = readFileSync(join(__dirname, 'ViajeActivo.tsx'), 'utf8');

describe('C-VIAJE-SIN-EMPEZAR en Driver', () => {
  it('en «asignado» y en «llegó» el destino va escrito; la navegación sigue a la recogida', () => {
    const i = viaje.indexOf('testID="viaje-destino-antes"');
    expect(i).toBeGreaterThan(0);
    const antes = viaje.slice(i - 200, i);
    expect(antes).toContain("viaje.estado === 'asignado' || viaje.estado === 'conductor_llego'");
    expect(viaje.slice(i, i + 700)).toContain('{viaje.destino_direccion}');
    // «Navegar» (tocar el mapa) sigue yendo al punto de recogida antes de empezar.
    expect(viaje).toContain(
      "viaje.estado === 'en_curso'\n      ? { lat: viaje.destino_lat, lng: viaje.destino_lng }\n      : { lat: viaje.origen_lat, lng: viaje.origen_lng };",
    );
  });

  it('sin el código (o sin el casco) la pantalla dice qué falta para iniciar, y que sin eso no cobra', () => {
    expect(viaje.split('testID="viaje-falta-para-iniciar"').length - 1).toBe(2);
    expect(viaje).toContain('{pidePin && pin.length < 4 ? (');
    for (const idioma of ['es', 'en'] as const) {
      const t = textos[idioma].activo;
      expect(t.faltaCodigo.length).toBeGreaterThan(30);
      expect(t.faltaCasco.length).toBeGreaterThan(10);
      expect(t.llevasA.length).toBeGreaterThan(5);
      expect(t.codigoAyuda).toMatch(idioma === 'es' ? /no quedan registrados/ : /aren’t recorded/);
    }
    expect(textos.es.activoEnvio.llevasA).toBe('Llevas el paquete a');
    expect(textos.en.activoCarga.llevasA).toBe('You’re taking the cargo to');
  });

  it('la casilla del código de la recogida es la más grande de la pantalla', () => {
    expect(viaje).toContain('style={[estiloCasillaCodigo, { fontSize: 34, minHeight: 68 }]}');
  });
});

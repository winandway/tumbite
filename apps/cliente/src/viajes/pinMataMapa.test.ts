import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-PIN-MATA-MAPA (8 dic 2026, orden de Richard) — todos los países. El viaje empieza sin
 * código (C-INICIO-IMPOSIBLE-DE-OLVIDAR); el pasajero avisa con un toque «Estoy afuera» o «Voy a la entrada» (aviso
 * de la app, sin SMS) y acepta el precio desde el punto real cuando el viaje empieza a más de 1 km.
 */
const pantalla = readFileSync(join(__dirname, 'ViajeEnCurso.tsx'), 'utf8');
const textos = readFileSync(join(__dirname, 'textos.ts'), 'utf8');

describe('C-PIN-MATA-MAPA en la app del pasajero', () => {
  it('el PIN va con la ayuda para cuando no dejan entrar al conductor, y los dos avisos', () => {
    const tarjeta = pantalla.indexOf('testID="viaje-codigo"');
    expect(tarjeta).toBeGreaterThan(0);
    const bloque = pantalla.slice(tarjeta, pantalla.indexOf('</Tarjeta>', tarjeta));
    expect(bloque).toContain('t.pinLejosAyuda');
    // C-VIAJE-SIN-PIN: los dos avisos al conductor viven en su propia tarjeta, para que también
    // los tenga quien viaja sin código.
    const avisos = pantalla.indexOf('testID="viaje-avisar-conductor"');
    expect(avisos).toBeGreaterThan(0);
    const bloqueAvisos = pantalla.slice(avisos, pantalla.indexOf('</Tarjeta>', avisos));
    expect(bloqueAvisos).toContain("avisarConductor('afuera')");
    expect(bloqueAvisos).toContain("avisarConductor('voy_a_la_entrada')");
    expect(pantalla).toContain('`/datos/viajes/${viaje.id}/aviso-conductor`');
  });

  it('el precio desde el punto real se acepta con el total que se vio', () => {
    expect(pantalla).toContain('testID="viaje-recogida-real"');
    expect(pantalla).toContain('`/datos/viajes/${viaje.id}/recogida-real`');
    expect(pantalla).toContain('totalVisto: viaje.recogidaReal?.totalNuevo');
  });

  it('los textos existen en español y en inglés', () => {
    for (const x of ["estoyAfuera: 'Estoy afuera'", "estoyAfuera: 'I’m outside'"])
      expect(textos).toContain(x);
    expect(textos.match(/pinLejosAyuda:/g)).toHaveLength(2);
    expect(textos.match(/recogidaRealTexto:/g)).toHaveLength(2);
  });

  // C-LLEGUE-LEJOS (9 dic 2026, orden de Richard): con el conductor en el punto, la cuenta regresiva.
  it('con el conductor en el punto se ve la cuenta regresiva de la espera', () => {
    expect(pantalla).toContain("viaje.espera && viaje.estado === 'conductor_llego'");
    expect(pantalla).toContain('testID="viaje-espera-reloj"');
    expect(textos.match(/esperaGratisQueda:/g)).toHaveLength(2);
    expect(textos.match(/esperaCobrando:/g)).toHaveLength(2);
  });
});

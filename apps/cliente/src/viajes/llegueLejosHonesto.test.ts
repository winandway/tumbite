import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEXTOS_MOTO } from './textos';
import { conductorLlegando, textoDistancia } from './distanciaConductor';

/**
 * C-LLEGUE-LEJOS-HONESTO y C-VOZ-DEL-CLIENTE (17 dic 2026, un pasajero de Guayana vio «Tu conductor
 * llegó» y «Se está cobrando la espera» con el conductor a varias cuadras). Con «Llegué» lejos, la
 * pantalla dice «dice que llegó · está a N m», deja confirmar «Ya lo veo» y NO muestra la cuenta de la
 * espera. Además, con el conductor en camino, la distancia y «está llegando».
 */
const pantalla = readFileSync(join(__dirname, 'ViajeEnCurso.tsx'), 'utf8');

describe('C-LLEGUE-LEJOS-HONESTO en la app del pasajero', () => {
  it('con «Llegué» lejos: título «dice que llegó», sin cuenta de la espera y con «Ya lo veo»', () => {
    expect(pantalla).toMatch(/const titulo = llegadaLejos\s*\?\s*t\.llegoLejos/);
    expect(pantalla).toMatch(
      /viaje\.espera && viaje\.estado === 'conductor_llego' && !llegadaLejos\s*\?\s*\(\s*<CuentaEspera/,
    );
    const tarjeta = pantalla.indexOf('testID="viaje-llegada-lejos"');
    expect(tarjeta).toBeGreaterThan(0);
    const bloque = pantalla.slice(tarjeta, pantalla.indexOf('</Tarjeta>', tarjeta));
    expect(bloque).toContain('t.llegoLejosDistancia(');
    expect(bloque).toContain('testID="viaje-ya-lo-veo"');
    expect(pantalla).toContain('`/datos/viajes/${viaje.id}/confirmar-llegada`');
  });

  it('el estado y la distancia a la vista: «está llegando» y «A 1,2 km de tu punto»', () => {
    expect(pantalla).toContain('testID="viaje-distancia"');
    expect(pantalla).toContain('t.aDistanciaRecogida');
    expect(pantalla).toContain('t.llegando');
  });

  it('los textos existen en español y en inglés y ninguno dice que llegó ni que se cobra', () => {
    for (const idioma of ['es', 'en'] as const) {
      const t = TEXTOS_MOTO[idioma];
      expect(t.llegoLejos).toBeTruthy();
      expect(t.yaLoVeo).toBeTruthy();
      expect(t.llegando).toBeTruthy();
      expect(t.llegoLejosDistancia('450 m')).toContain('450 m');
      expect(t.aDistanciaRecogida('1,2 km')).toContain('1,2 km');
      expect(t.llegoLejos).not.toMatch(/^(Tu conductor llegó|Your driver has arrived)$/);
      expect(t.llegoLejosAyuda.toLowerCase()).not.toMatch(/se está cobrando|is being charged/);
    }
  });

  it('la distancia se escribe en metros (redondeada a 10) y en kilómetros desde 1 km', () => {
    expect(textoDistancia(452, 'es', 'VE')).toBe('450 m');
    expect(textoDistancia(4, 'es', 'VE')).toBe('10 m');
    expect(textoDistancia(1234, 'es', 'VE')).toBe('1,2 km');
    expect(textoDistancia(1234, 'en', 'VE')).toBe('1.2 km');
    expect(textoDistancia(1234, 'es', 'US')).toBe('0.8 mi');
  });

  // 26 dic 2026, emulador en Michigan: «¿Ya vas en el viaje?» decía «1.8 km».
  it('ninguna distancia del viaje en curso se escribe sin el país', () => {
    for (const f of ['ViajeEnCurso.tsx', 'PreguntaVasEnElViaje.tsx']) {
      const s = readFileSync(join(import.meta.dirname, f), 'utf8');
      // Que ninguna llamada olvide el país lo cuidan el tipo (obligatorio) y distanciaPorPais.test.ts.
      expect(s, f).toMatch(/textoDistancia\([^,]+, idioma, viaje\.pais\)/);
      expect(s, f).not.toMatch(/distanciaM \/ 1000/);
    }
  });

  it('«está llegando» solo en camino y a 300 m o menos', () => {
    expect(conductorLlegando('asignado', 280)).toBe(true);
    expect(conductorLlegando('asignado', 450)).toBe(false);
    expect(conductorLlegando('asignado', null)).toBe(false);
    expect(conductorLlegando('en_curso', 100)).toBe(false);
  });
});

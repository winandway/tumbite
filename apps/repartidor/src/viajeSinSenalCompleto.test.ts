import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { alCambiarRed, estaSinRed, marcarRed } from './estadoRed';

/**
 * C-VIAJE-SIN-SENAL-COMPLETO (22 dic 2026, carrera de Richard en Novi sin internet) — todos los países.
 * La fila guardó el «terminar» y lo mandó al volver la red, pero (1) los puntos del GPS de esos minutos
 * salían DESPUÉS del «terminar» y el viaje se cerraba sin su camino, (2) la cola botaba lo más viejo
 * pasados unos 25 minutos y (3) el conductor no veía «Sin conexión» mientras manejaba sin internet.
 * Comprobado en ROJO contra la rama sin el arreglo.
 */
const leer = (ruta: string) => readFileSync(join(__dirname, ruta), 'utf8');

describe('C-VIAJE-SIN-SENAL-COMPLETO · Driver sin internet', () => {
  it('el estado de la red cambia con el envío de la ubicación y avisa a la pantalla', () => {
    let avisos = 0;
    const soltar = alCambiarRed(() => avisos++);
    marcarRed(false);
    expect(estaSinRed()).toBe(true);
    marcarRed(false);
    expect(avisos).toBe(1);
    marcarRed(true);
    expect(estaSinRed()).toBe(false);
    expect(avisos).toBe(2);
    soltar();
  });

  it('la tarea de ubicación marca sin red cuando el envío no llega y con red con cualquier respuesta', () => {
    const f = leer('ubicacionFondo.ts');
    // Una respuesta de otra sesión no puede cambiar la señal que ve el conductor de ahora.
    expect(f).toMatch(
      /\} catch \(e\) \{\s*if \(turno !== generacion\) return;\s*marcarRed\(false\);/,
    );
    expect(f).toMatch(/if \(turno !== generacion\) return;\s*marcarRed\(true\);/);
  });

  it('los puntos guardados salen ANTES que los pasos guardados', () => {
    expect(leer('ubicacionFondo.ts')).toContain('fijarAntesDeLosPasos(vaciarColaGps);');
    const fila = leer('viajes/pasosSinSenal.ts');
    const antes = fila.indexOf('await conTope(antes, TOPE_ANTES_DE_LOS_PASOS_MS');
    expect(antes).toBeGreaterThan(-1);
    expect(antes).toBeLessThan(fila.indexOf('await enviarPasosGuardados(fila'));
  });

  it('C-PASO-GUARDADO-ANTES: la subida de los puntos tiene tope (colgada, frenaba la fila de pasos)', () => {
    const f = leer('ubicacionFondo.ts');
    // El único `fetch` del archivo es el de la pieza con tope.
    expect(f.match(/\bfetch\(/g)).toHaveLength(1);
    // C-UBICACION-NO-ENMUDECE: el tope cubre también el cuerpo de la respuesta.
    expect(f).toContain(
      'conCorte(async (signal) => leer(await fetch(url, { ...init, signal })), tope, cancelar)',
    );
    expect(f).toContain('tope = TOPE_ENVIO_MS');
  });

  it('la pantalla del viaje muestra «Sin conexión» mientras no hay red', () => {
    const v = leer('viajes/ViajeActivo.tsx');
    expect(v).toContain('const sinRed = useSinRed();');
    expect(v).toContain('(sinSenal?.pendientes ?? 0) > 0 || sinRed ? (');
  });

  it('el pasajero ve «Tu conductor está sin señal»', () => {
    const t = readFileSync(
      join(__dirname, '..', '..', 'cliente', 'src', 'viajes', 'SenalDebilConductor.tsx'),
      'utf8',
    );
    expect(t).toContain("titulo: 'Tu conductor está sin señal'");
    expect(t).toContain("titulo: 'Your driver has no signal'");
  });
});

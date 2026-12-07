import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-UN-VIAJE-UN-CONDUCTOR (6 dic 2026, orden de Richard) — todos los países. Lo que ve el pasajero:
 * «señal débil» con el último punto y «Buscar otro conductor» (nunca se lo quitamos por silencio), y
 * «Ya tienes una carrera en camino con …» en vez de un pedido repetido. Comprobado en ROJO con las
 * pantallas anteriores (sin el aviso ni la hoja).
 */
const leer = (f: string) => readFileSync(join(__dirname, f), 'utf8');

describe('C-UN-VIAJE-UN-CONDUCTOR · el pasajero', () => {
  it('ve «señal débil» en su viaje, con los minutos y «Buscar otro conductor» (que llama a la ruta nueva)', () => {
    const viaje = leer('ViajeEnCurso.tsx');
    expect(viaje).toContain('<SenalDebilConductor');
    expect(viaje).toContain('`/datos/viajes/${viaje.id}/otro-conductor`');
    const aviso = leer('SenalDebilConductor.tsx');
    expect(aviso).toContain("titulo: 'Tu conductor tiene señal débil'");
    expect(aviso).toContain('Sigue en camino · última ubicación hace');
    expect(aviso).toContain("buscarOtro: 'Buscar otro conductor'");
    expect(aviso).toContain("titulo: 'Your driver has a weak signal'");
    expect(aviso).toContain("buscarOtro: 'Find another driver'");
    // Pide confirmación antes de soltar al conductor.
    expect(aviso).toContain('viaje-confirmar-otro-conductor');
  });

  it('al pedir con una carrera activa ve «Ya tienes una carrera en camino» con «Ver mi carrera», en las dos formas de pedir', () => {
    for (const f of ['PedirMoto.tsx', 'ConfirmarMismaRuta.tsx']) {
      const s = leer(f);
      expect(s).toContain('carreraActivaDe(x)');
      expect(s).toContain('<AvisoCarreraActiva');
    }
    const hoja = leer('AvisoCarreraActiva.tsx');
    expect(hoja).toContain("'Ya tienes una carrera en camino'");
    expect(hoja).toContain("'Ver mi carrera'");
    expect(hoja).toContain("'You already have a ride on the way'");
    expect(hoja).toContain("'View my ride'");
    expect(hoja).toContain('d?.codigo === CODIGO_CARRERA_ACTIVA');
  });
});

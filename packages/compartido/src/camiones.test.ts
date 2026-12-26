import { describe, expect, it } from 'vitest';
import {
  CARROCERIAS_CAMION,
  CONFIG_CAMIONES_FABRICA,
  PASOS_CAMION,
  calificacionPublicada,
  capacidadDeCamion,
  cargaVigente,
  carroceriaEsCamion,
  configCamiones,
  diasParaElViaje,
  enSilencio,
  esDia,
  nombreDeCamion,
  numeroDePaso,
  pasoSiguienteDeCamion,
  primerNombre,
  rangoDeReferencia,
  repartoDeAcuerdo,
} from './camiones';

/** C-CAMIONES-CLASIFICADOS (26 dic 2026) — Venezuela. Las reglas que comparten servidor y apps. */
const DIA = 86_400_000;

describe('C-CAMIONES-CLASIFICADOS: la pieza compartida', () => {
  it('la franja tiene cinco pasos, en orden', () => {
    expect(PASOS_CAMION).toEqual(['contratado', 'recogida', 'en_viaje', 'entregado', 'pagado']);
    expect(numeroDePaso('contratado')).toBe(1);
    expect(numeroDePaso('pagado')).toBe(5);
    expect(pasoSiguienteDeCamion('en_viaje')).toBe('entregado');
    expect(pasoSiguienteDeCamion('pagado')).toBeNull();
  });

  it('entran al directorio las carrocerías de carga; un auto o una ambulancia, no', () => {
    expect([...CARROCERIAS_CAMION].sort()).toEqual(
      [
        'camion_350',
        'camion_cerrado',
        'camion_mudanza',
        'camion_refrigerado',
        'pickup',
        'pickup_doble',
        'van',
      ].sort(),
    );
    for (const no of ['auto', 'camioneta', 'ambulancia', '', null, undefined])
      expect(carroceriaEsCamion(no)).toBe(false);
  });

  it('la capacidad es la que puso el conductor; si no puso, la de su tipo; cada idioma con sus unidades', () => {
    expect(capacidadDeCamion('camion_350', 3500, 'es')).toBe('Hasta 3.500 kg');
    expect(capacidadDeCamion('camion_350', 3500, 'en')).toBe('Up to 7,716 lb');
    expect(capacidadDeCamion('camion_350', 0, 'es')).not.toBe('');
    expect(nombreDeCamion('camion_mudanza', 'es')).not.toBe('');
    expect(nombreDeCamion('auto', 'es')).toBe('Camión');
    expect(nombreDeCamion('auto', 'en')).toBe('Truck');
  });

  it('antes del acuerdo la otra parte solo ve el nombre de pila', () => {
    expect(primerNombre('  Ana María Rojas ')).toBe('Ana');
    expect(primerNombre(null)).toBe('');
  });

  it('la configuración guardada se acota a su rango y lo que falte sale de fábrica', () => {
    expect(configCamiones(null)).toEqual(CONFIG_CAMIONES_FABRICA);
    const c = configCamiones({
      smsPorCamionDia: 999,
      diasAbierta: -3,
      smsActivo: true,
      taparCelular: 'sí',
      inventado: 1,
    });
    expect(c.smsPorCamionDia).toBe(20);
    expect(c.diasAbierta).toBe(1);
    expect(c.smsActivo).toBe(true);
    expect(c.taparCelular).toBe(false);
    expect('inventado' in c).toBe(false);
    // De fábrica: sin mensajes de texto, sin tapar, sin celular tras el acuerdo y sin precio de referencia.
    expect(CONFIG_CAMIONES_FABRICA).toMatchObject({
      smsActivo: false,
      taparCelular: false,
      compartirCelularTrasAcuerdo: false,
      referenciaActiva: false,
    });
  });

  it('las horas de silencio cruzan la medianoche', () => {
    const cfg = { ...CONFIG_CAMIONES_FABRICA, silencioDesde: 21, silencioHasta: 7 };
    expect([20, 21, 23, 0, 6, 7].map((h) => enSilencio(h, cfg))).toEqual([
      false,
      true,
      true,
      true,
      true,
      false,
    ]);
    expect(enSilencio(3, { ...cfg, silencioDesde: 0, silencioHasta: 0 })).toBe(false);
    expect(enSilencio(13, { ...cfg, silencioDesde: 12, silencioHasta: 14 })).toBe(true);
  });

  it('una carga se cierra sola al pasar su día o sus días de vigencia', () => {
    expect(esDia('2026-12-31')).toBe(true);
    expect(esDia('2026-02-30')).toBe(false);
    expect(esDia('mañana')).toBe(false);
    expect(diasParaElViaje('2026-12-28', '2026-12-26')).toBe(2);
    const ahora = Date.parse('2026-12-26T12:00:00Z');
    const cfg = CONFIG_CAMIONES_FABRICA;
    expect(
      cargaVigente({ dia: '2026-12-26', creadaMs: ahora - DIA }, ahora, '2026-12-26', cfg),
    ).toBe(true);
    expect(
      cargaVigente({ dia: '2026-12-25', creadaMs: ahora - DIA }, ahora, '2026-12-26', cfg),
    ).toBe(false);
    expect(
      cargaVigente({ dia: '2027-01-30', creadaMs: ahora - 8 * DIA }, ahora, '2026-12-26', cfg),
    ).toBe(false);
  });

  it('la ganancia del conductor es el precio menos la comisión, y la comisión nunca pasa del precio', () => {
    expect(repartoDeAcuerdo(40_000, 6_000)).toEqual({
      precio: 40_000,
      comision: 6_000,
      ganancia: 34_000,
    });
    expect(repartoDeAcuerdo(1_000, 5_000).ganancia).toBe(0);
    expect(repartoDeAcuerdo(1_000, -5).comision).toBe(0);
  });

  it('el precio de referencia no se inventa: apagado, o con pocos acuerdos o pocos conductores, no hay rango', () => {
    const acuerdos = Array.from({ length: 12 }, (_, i) => ({
      precio: 30_000 + i * 1_000,
      conductorId: `c${i % 4}`,
    }));
    expect(rangoDeReferencia(acuerdos, CONFIG_CAMIONES_FABRICA)).toBeNull();
    const encendido = { ...CONFIG_CAMIONES_FABRICA, referenciaActiva: true };
    expect(rangoDeReferencia(acuerdos.slice(0, 9), encendido)).toBeNull();
    expect(
      rangoDeReferencia(
        acuerdos.map((a) => ({ ...a, conductorId: 'uno' })),
        encendido,
      ),
    ).toBeNull();
    const rango = rangoDeReferencia(acuerdos, encendido);
    expect(rango).toMatchObject({ acuerdos: 12 });
    expect(rango!.desde).toBeGreaterThan(30_000);
    expect(rango!.hasta).toBeLessThan(41_000);
    expect(rango!.desde).toBeLessThan(rango!.hasta);
  });

  it('la calificación es a ciegas: se ve cuando calificaron los dos o al pasar los días de espera', () => {
    const cfg = CONFIG_CAMIONES_FABRICA;
    const ahora = Date.now();
    expect(
      calificacionPublicada({ calificaronLosDos: false, creadaMs: ahora - DIA }, ahora, cfg),
    ).toBe(false);
    expect(calificacionPublicada({ calificaronLosDos: true, creadaMs: ahora }, ahora, cfg)).toBe(
      true,
    );
    expect(
      calificacionPublicada({ calificaronLosDos: false, creadaMs: ahora - 15 * DIA }, ahora, cfg),
    ).toBe(true);
  });
});

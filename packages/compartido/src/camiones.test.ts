import { describe, expect, it } from 'vitest';
import {
  CARROCERIAS_CAMION,
  CONFIG_CAMIONES_FABRICA,
  PASOS_CAMION,
  calificacionPublicada,
  capacidadDeCamion,
  capacidadKgDeCamion,
  cargaVigente,
  carroceriaEsCamion,
  configCamiones,
  diaLegible,
  diasParaElViaje,
  enSilencio,
  esDia,
  kilosDe,
  pesoConUnidad,
  pesoEnUnidad,
  nombreDeCamion,
  numeroDePaso,
  pasoSiguienteDeCamion,
  primerNombre,
  repartoDeAcuerdo,
  textoMudanza,
  volumenDeCamion,
  precioDeReferencia,
  referenciaDelConductor,
  textoValeHasta,
  textoPrecioReferencia,
  textoTeQuedaReferencia,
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
    // De fábrica: sin mensajes de texto y sin tapar.
    expect(CONFIG_CAMIONES_FABRICA).toMatchObject({ smsActivo: false, taparCelular: false });
    // Lo que no está construido no tiene interruptor, y uno guardado de antes se ignora.
    const viejo = configCamiones({ compartirCelularTrasAcuerdo: true, referenciaActiva: true });
    expect(viejo).toEqual(CONFIG_CAMIONES_FABRICA);
    expect(Object.keys(CONFIG_CAMIONES_FABRICA).sort()).toEqual(
      [
        'avisarDestino',
        'bannerInicio',
        'cambiosDePrecio',
        'cargasAbiertasPorCliente',
        'radioCercaKm',
        'calificacionDiasCiega',
        'cargasPorClienteDia',
        'diasAbierta',
        'silencioDesde',
        'silencioHasta',
        'smsActivo',
        'smsPorCamionDia',
        'smsPorCiudadDia',
        'smsPorClienteDia',
        'taparCelular',
        'precioReferencia',
        'refDesde',
        'refHasta',
      ].sort(),
    );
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

  it('la capacidad en kilos es la que ya se muestra de cada carrocería, o la que declaró el conductor', () => {
    for (const c of CARROCERIAS_CAMION) {
      const kg = capacidadKgDeCamion(c, 0);
      expect(kg, c).toBeGreaterThan(0);
      expect(capacidadDeCamion(c, 0, 'es'), c).toBe(capacidadDeCamion(c, kg, 'es'));
    }
    expect(capacidadKgDeCamion('pickup', 1_200)).toBe(1_200);
    expect(capacidadKgDeCamion('sedan', 0)).toBe(0);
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

  it('el día de los avisos se lee como se dice, en cada idioma', () => {
    expect(diaLegible('2026-12-28', 'es')).toBe('lunes 28 de diciembre');
    expect(diaLegible('2026-12-28', 'en')).toBe('Monday, December 28');
  });

  it('los topes nuevos nacen en 5, 3 y 100 km, y se acotan a su rango', () => {
    const topes = { cargasAbiertasPorCliente: 5, cambiosDePrecio: 3, radioCercaKm: 100 };
    expect(CONFIG_CAMIONES_FABRICA).toMatchObject({ ...topes, avisarDestino: true });
    expect(
      configCamiones({ cargasAbiertasPorCliente: 0, cambiosDePrecio: -1, radioCercaKm: 9_000 }),
    ).toMatchObject({ cargasAbiertasPorCliente: 1, cambiosDePrecio: 0, radioCercaKm: 500 });
    expect(configCamiones({ radioCercaKm: 0, avisarDestino: false })).toMatchObject({
      radioCercaKm: 0,
      avisarDestino: false,
    });
  });
});

describe('C-CAMIONES-MUDANZA · quién carga, en qué piso y los metros cúbicos', () => {
  it('dice lo que contestó el cliente, a cada uno en sus palabras; sin contestar, nada', () => {
    const m = { quienCarga: 'conductor', pisoRecoger: 0, pisoEntregar: 2 } as const;
    expect(textoMudanza(m, 'conductor', 'es')).toBe('Que lleves ayudantes · de planta baja al 2');
    expect(textoMudanza(m, 'cliente', 'es')).toBe(
      'El conductor lleva ayudantes · de planta baja al 2',
    );
    expect(textoMudanza(m, 'conductor', 'en')).toBe('Bring helpers · from ground floor to floor 2');
    expect(textoMudanza({ pisoRecoger: 3, pisoEntregar: 4 }, 'conductor', 'es')).toBe(
      'Del 3 al 4 o más',
    );
    expect(textoMudanza({ pisoRecoger: 4 }, 'conductor', 'es')).toBe('Se recoge en piso 4 o más');
    expect(textoMudanza({ pisoEntregar: 0 }, 'conductor', 'es')).toBe('Se entrega en planta baja');
    expect(textoMudanza({ quienCarga: 'cliente' }, 'conductor', 'es')).toBe(
      'El cliente carga y descarga',
    );
    expect(
      textoMudanza({ quienCarga: null, pisoRecoger: null, pisoEntregar: null }, 'cliente', 'es'),
    ).toBe('');
  });
  it('los metros cúbicos, en pies cúbicos en inglés; sin ellos, nada', () => {
    expect(volumenDeCamion(27, 'es')).toBe('27 m³');
    expect(volumenDeCamion(27, 'en')).toBe('953 cu ft');
    expect(volumenDeCamion(0, 'es')).toBe('');
    expect(volumenDeCamion(null, 'es')).toBe('');
  });
});

describe('C-CAMIONES-REFERENCIA', () => {
  const cfg = CONFIG_CAMIONES_FABRICA;
  const a = { metros: 120_400, comisionPb: 1500, moneda: 'USD' };

  it('nace apagado, con un solo rango de 2 a 3 dólares, y la pickup y la van no tienen', () => {
    expect(cfg).toMatchObject({ precioReferencia: false, refDesde: 200, refHasta: 300 });
    for (const carroceria of ['pickup', 'pickup_doble', 'van', 'sedan'])
      expect(precioDeReferencia({ ...a, carroceria }, cfg), carroceria).toBeNull();
    const uno = precioDeReferencia(a, cfg);
    for (const carroceria of [
      'camion_350',
      'camion_cerrado',
      'camion_refrigerado',
      'camion_mudanza',
    ])
      expect(precioDeReferencia({ ...a, carroceria }, cfg), carroceria).toEqual(uno);
  });

  it('el cliente ve lo que paga y al conductor le quedan de 2 a 3 dólares por kilómetro', () => {
    const r = precioDeReferencia(a, cfg);
    if (!r) throw new Error('falta el rango');
    // 120 km: él recibe 240 a 360; con el 15 % de comisión, el cliente paga 282 a 424.
    expect(r).toEqual({ km: 120, desde: 28_200, hasta: 42_400, moneda: 'USD' });
    expect(referenciaDelConductor(r, 1500).recibes).toEqual({ desde: 24_000, hasta: 36_000 });
    // Su comisión puede ser otra: el cliente paga lo mismo y a él le queda otra cosa.
    expect(referenciaDelConductor(r, 0).recibes).toEqual({ desde: 28_200, hasta: 42_400 });
  });

  it('sin ruta, sin camión que pueda con el peso o con una comisión imposible, nada', () => {
    expect(precioDeReferencia({ ...a, pesoKg: 50_000 }, cfg)).toBeNull();
    expect(precioDeReferencia({ ...a, metros: null }, cfg)).toBeNull();
    expect(precioDeReferencia({ ...a, comisionPb: 10_000 }, cfg)).toBeNull();
  });

  it('dice que es una guía, y al cliente no le habla de comisión', () => {
    const r = precioDeReferencia(a, cfg);
    if (!r) throw new Error('falta el rango');
    const suyo = referenciaDelConductor(r, 1500);
    const cliente = textoPrecioReferencia(r, 'cliente', 'es');
    expect(cliente).toContain('Precio de referencia en camión para 120 km: entre ');
    expect(cliente).toContain('en total. El precio final lo acuerdan ustedes.');
    expect(textoPrecioReferencia(suyo, 'conductor', 'es')).toMatch(
      /que paga el cliente\. El precio lo pones tú\.$/,
    );
    expect(textoPrecioReferencia(suyo, 'conductor', 'en')).toMatch(/for 75 mi/);
    // Lo que le queda va aparte, porque se pinta en verde.
    expect(textoTeQuedaReferencia(suyo, 'es')).toMatch(/^Te quedan entre .*240.* y .*360/);
    expect(textoTeQuedaReferencia(suyo, 'en')).toMatch(/^You keep between .*240.* and .*360/);
    expect(textoTeQuedaReferencia(r, 'es')).toBeNull();
    for (const idioma of ['es', 'en'] as const)
      expect(textoPrecioReferencia(suyo, 'cliente', idioma)).not.toMatch(
        /comisi|commission|quedan|keep/i,
      );
  });
});

describe('C-CAMIONES-CLASIFICADOS: hasta cuándo vale un precio', () => {
  it('lo dice con la hora de la ciudad; el que vence a medianoche, a las 11:59 de ese día', () => {
    const vale = (iso: string, idioma: 'es' | 'en') =>
      textoValeHasta(iso, 'America/Caracas', idioma);
    expect(vale('2026-12-29T04:00:00.000Z', 'es')).toMatch(/28 .*11:59 p\. m\./);
    expect(vale('2026-12-29T04:00:00.000Z', 'en')).toMatch(/28.*11:59 PM/);
    expect(vale('2026-12-29T19:31:00.000Z', 'es')).toMatch(/29 .*3:30 p\. m\./);
  });
});

describe('C-CAMIONES-CLASIFICADOS: el peso en la unidad de quien lo escribe', () => {
  it('6,000 lb se guardan como 2.722 kg, y cada quien lee la misma carga en lo suyo', () => {
    expect(kilosDe(6_000, 'lb')).toBe(2_722);
    expect(kilosDe(6_000, 'kg')).toBe(6_000);
    expect(pesoConUnidad(2_722, 'en')).toBe('6,000 lb');
    expect(pesoConUnidad(2_722, 'es')).toBe('2.722 kg');
    expect(pesoConUnidad(800, 'es')).toBe('800 kg');
    expect(capacidadDeCamion('camion_350', 2_722, 'en')).toBe('Up to 6,000 lb');
    expect(kilosDe(0, 'lb')).toBe(0);
    expect(kilosDe(1, 'lb')).toBe(1);
  });
  it('leer y volver a guardar nunca cambia los kilos, hasta el tope', () => {
    for (let kg = 1; kg <= 60_000; kg++)
      if (kilosDe(pesoEnUnidad(kg, 'lb'), 'lb') !== kg) throw new Error(`se movió: ${kg}`);
    expect(pesoEnUnidad(60_000, 'lb')).toBeLessThanOrEqual(132_277);
    expect(kilosDe(132_277, 'lb')).toBe(60_000);
  });
});
